// The ready-check script (mods/runner/ready-check.sh) run for real under /bin/bash, with a fake `hc`, `ps` and `lsof` on PATH
// that read their world from a state folder: t1.json (what `hc get` prints), procs (pid ppid lines), listen (pids that listen).
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, chmodSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const CHECK = join(dirname(fileURLToPath(import.meta.url)), "../mods/runner/ready-check.sh");

const FAKE_HC = `#!/bin/bash
echo "$*" >> "$STATE/log"
cmd=$1; shift
t=\${!#}
case "$cmd" in
  get) if [ -f "$STATE/$t.json" ]; then cat "$STATE/$t.json"; else echo '{"error":{"kind":"not_found"}}'; exit 3; fi ;;
  label) if [ -f "$STATE/label-fail" ]; then rm "$STATE/label-fail"; exit 1; fi; echo '{}' ;;
esac
`;
const FAKE_PS = `#!/bin/bash
cat "$STATE/procs"
`;
const FAKE_LSOF = `#!/bin/bash
[ -f "$STATE/listen" ] && sed 's/^/p/' "$STATE/listen"
exit 0
`;

const live = (name, pid) => JSON.stringify({ address: "t1", state: "live", pid: 55, foreground: { argv: [name], cwd: "/w", name, pid } });

function world() {
  const dir = mkdtempSync(join(tmpdir(), "ready-check-"));
  const bin = join(dir, "bin");
  mkdirSync(bin);
  for (const [n, body] of [["hc", FAKE_HC], ["ps", FAKE_PS], ["lsof", FAKE_LSOF]]) {
    writeFileSync(join(bin, n), body);
    chmodSync(join(bin, n), 0o755);
  }
  writeFileSync(join(dir, "procs"), "1 0\n55 1\n");
  const w = {
    dir,
    target: (json) => writeFileSync(join(dir, "t1.json"), json + "\n"),
    gone: () => rmSync(join(dir, "t1.json"), { force: true }),
    procs: (text) => writeFileSync(join(dir, "procs"), text),
    listen: (pids) => writeFileSync(join(dir, "listen"), pids.join("\n") + "\n"),
    log: () => (existsSync(join(dir, "log")) ? readFileSync(join(dir, "log"), "utf8").trim().split("\n") : []),
    labelled: () => w.log().filter((l) => l.startsWith("label")),
    run(extra = {}, args = ["t1", "55"]) {
      const env = { PATH: `${bin}:${process.env.PATH}`, STATE: dir, RUNNER_HC: join(bin, "hc"), RUNNER_READY_POLL: "0.1", ...extra };
      const child = spawn("/bin/bash", [CHECK, ...args], { env, cwd: dir, stdio: "ignore" });
      // A script that never ends fails the test instead of hanging the suite: killed after 10 s, done resolves to null.
      const guard = setTimeout(() => child.kill("SIGKILL"), 10000);
      const done = new Promise((resolve) => child.on("exit", (code) => { clearTimeout(guard); resolve(code); }));
      return { child, done };
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
  return w;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const READY = "label --json t1 runner.ready=1";

test("a descendant of the foreground listening adds runner.ready=1 and ends", async () => {
  const w = world();
  try {
    w.target(live("dotnet", 55));
    w.procs("1 0\n55 1\n70 55\n71 70\n99 1\n");
    w.listen([71]);
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.labelled(), [READY]);
  } finally {
    w.cleanup();
  }
});

test("a listener deep in the family counts, however the pids are ordered", async () => {
  const w = world();
  try {
    w.target(live("dotnet", 55));
    w.procs("1 0\n55 1\n90 55\n80 90\n70 80\n60 70\n99 1\n");
    w.listen([60]);
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.labelled(), [READY]);
  } finally {
    w.cleanup();
  }
});

test("while nothing of the run listens, it keeps waiting without a label; a listener elsewhere does not count; it ends once one appears", async () => {
  const w = world();
  try {
    w.target(live("dotnet", 55));
    w.procs("1 0\n55 1\n70 55\n99 1\n");
    w.listen([99]);
    const { child, done } = w.run();
    await sleep(600);
    assert.equal(child.exitCode, null);
    assert.deepEqual(w.labelled(), []);
    w.listen([99, 70]);
    assert.equal(await done, 0);
    assert.deepEqual(w.labelled(), [READY]);
  } finally {
    w.cleanup();
  }
});

test("when the label call fails it keeps waiting and labels again on the next round", async () => {
  const w = world();
  try {
    w.target(live("docker", 55));
    writeFileSync(join(w.dir, "label-fail"), "");
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.labelled(), [READY, READY]);
  } finally {
    w.cleanup();
  }
});

test("a docker foreground labels at once, without any listener", async () => {
  const w = world();
  try {
    w.target(live("docker", 55));
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.labelled(), [READY]);
  } finally {
    w.cleanup();
  }
});

test("READY_WHEN=exec labels once the foreground is no longer a shell", async () => {
  const w = world();
  try {
    w.target(live("worker", 55));
    assert.equal(await w.run({ READY_WHEN: "exec" }).done, 0);
    assert.deepEqual(w.labelled(), [READY]);
  } finally {
    w.cleanup();
  }
});

test("READY_WHEN=exec while the foreground is still a shell adds nothing; it labels after the exec", async () => {
  const w = world();
  try {
    w.target(live("bash", 55));
    const { child, done } = w.run({ READY_WHEN: "exec" });
    await sleep(600);
    assert.equal(child.exitCode, null);
    assert.deepEqual(w.labelled(), []);
    w.target(live("worker", 55));
    assert.equal(await done, 0);
    assert.deepEqual(w.labelled(), [READY]);
  } finally {
    w.cleanup();
  }
});

test("without READY_WHEN a non-shell, non-docker foreground that does not listen stays unlabelled", async () => {
  const w = world();
  try {
    w.target(live("worker", 55));
    const { child } = w.run();
    await sleep(600);
    assert.equal(child.exitCode, null);
    assert.deepEqual(w.labelled(), []);
    child.kill();
  } finally {
    w.cleanup();
  }
});

test("a target that is gone, or finished, ends it without a label", async () => {
  const w = world();
  try {
    assert.equal(await w.run().done, 0);
    w.target(JSON.stringify({ address: "t1", state: "finished", pid: 55 }));
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.labelled(), []);
  } finally {
    w.cleanup();
  }
});

test("a foreground pid that is not the pid it was given ends it without a label, even if that process listens", async () => {
  const w = world();
  try {
    w.target(live("docker", 77));
    w.listen([77]);
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.labelled(), []);
  } finally {
    w.cleanup();
  }
});

test("there is no time limit: it is still waiting after many polls", async () => {
  const w = world();
  try {
    w.target(live("bash", 55));
    const { child } = w.run({ RUNNER_READY_POLL: "0.05" });
    await sleep(1500);
    assert.equal(child.exitCode, null);
    assert.ok(w.log().filter((l) => l.startsWith("get")).length > 10);
    child.kill();
  } finally {
    w.cleanup();
  }
});

test("a failing hc get says nothing: it keeps waiting", async () => {
  const w = world();
  try {
    writeFileSync(join(w.dir, "t1.json"), "");
    const { child } = w.run();
    await sleep(500);
    assert.equal(child.exitCode, null);
    child.kill();
  } finally {
    w.cleanup();
  }
});
