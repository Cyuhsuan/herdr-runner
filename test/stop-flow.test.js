// The stop flow script (mods/runner/stop-flow.sh) run for real under /bin/bash, with a fake `hc` that keeps its state in a folder.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const FLOW = join(dirname(fileURLToPath(import.meta.url)), "../mods/runner/stop-flow.sh");

// fake hc: `get` prints the terminal's state (or fails while `get-fail` has a count), `interrupt` ends it unless
// `ignore-interrupt` exists, `kill` ends it. Every call is appended to `log`.
const FAKE_HC = `#!/bin/bash
S="$STATE"
echo "$*" >> "$S/log"
cmd=$1; shift
t=\${!#}
case "$cmd" in
  get)
    if [ -f "$S/get-fail" ]; then echo "hc: busy" >&2; exit 1; fi
    if [ -f "$S/$t.kept" ]; then
      echo "{\\"address\\":\\"$t\\",\\"labels\\":{\\"runner.pid\\":\\"55\\"},\\"state\\":\\"$(cat "$S/$t.state")\\",\\"foreground\\":{\\"name\\":\\"zsh\\",\\"pid\\":$(cat "$S/$t.kept")}}"
    else
      echo "{\\"address\\":\\"$t\\",\\"state\\":\\"$(cat "$S/$t.state")\\"}"
    fi ;;
  interrupt)
    if [ -f "$S/ignore-interrupt" ]; then echo '{"key":"ctrl+c","outcome":"unknown"}'; else echo finished > "$S/$t.state"; echo '{"key":"ctrl+c","outcome":"exited"}'; fi ;;
  kill)
    echo finished > "$S/$t.state"; echo '{}' ;;
esac
`;

function world(stopScript) {
  const dir = mkdtempSync(join(tmpdir(), "stop-flow-"));
  writeFileSync(join(dir, "hc"), FAKE_HC);
  chmodSync(join(dir, "hc"), 0o755);
  writeFileSync(join(dir, "t1.state"), "live\n");
  writeFileSync(join(dir, "t0.state"), "finished\n");
  let script = "";
  if (stopScript !== undefined) {
    script = join(dir, "stop.sh");
    writeFileSync(script, `echo "stop.sh $RUNNER_TERMINAL $RUNNER_PID $RUNNER_ROOT $RUNNER_REPO $RUNNER_COMMAND|\${RUNNER_STOP_SCRIPT-unset}|\${RUNNER_AFTER-unset}" >> "$STATE/log"\n${stopScript}\n`);
  }
  const w = {
    dir,
    state: (t, v) => writeFileSync(join(dir, `${t}.state`), `${v}\n`),
    flag: (name) => writeFileSync(join(dir, name), ""),
    log: () => (existsSync(join(dir, "log")) ? readFileSync(join(dir, "log"), "utf8").trim().split("\n") : []),
    run(extra = {}) {
      const env = {
        PATH: process.env.PATH, STATE: dir, RUNNER_HC: join(dir, "hc"),
        RUNNER_TERMINAL: "t1", RUNNER_PID: "55", RUNNER_ROOT: "/work/api", RUNNER_REPO: "api", RUNNER_COMMAND: "10-db",
        RUNNER_STOP_SCRIPT: script, RUNNER_STOP_POLL: "0.1", RUNNER_STOP_GRACE: "1", RUNNER_STOP_SCRIPT_LIMIT: "1", RUNNER_STOP_INTERRUPT_WAIT: "3",
        ...extra,
      };
      const child = spawn("/bin/bash", [FLOW], { env, cwd: dir, stdio: "ignore" });
      const done = new Promise((resolve) => child.on("exit", (code) => resolve(code)));
      return { child, done };
    },
    verbs: () => w.log().map((l) => l.split(" ")[0]),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
  return w;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("when stop.sh ends the process, no Ctrl-C and no kill are sent; stop.sh gets the five RUNNER_* variables and nothing of the flow's own", async () => {
  const w = world('echo finished > "$STATE/t1.state"');
  try {
    assert.equal(await w.run().done, 0);
    assert.ok(w.log().includes("stop.sh t1 55 /work/api api 10-db|unset|unset"));
    assert.equal(w.verbs().some((v) => v === "interrupt" || v === "kill"), false);
  } finally {
    w.cleanup();
  }
});

test("when the process outlives stop.sh by the grace time it gets Ctrl-C with a 10 s watch, and no kill when that ends it", async () => {
  const w = world("true");
  try {
    assert.equal(await w.run({ RUNNER_STOP_INTERRUPT_WAIT: "10" }).done, 0);
    const verbs = w.verbs();
    assert.ok(verbs.indexOf("stop.sh") < verbs.indexOf("interrupt"));
    assert.ok(w.log().some((l) => l === "interrupt --json --timeout 10 t1"));
    assert.equal(verbs.includes("kill"), false);
  } finally {
    w.cleanup();
  }
});

test("when Ctrl-C does not end it, it is killed afterwards", async () => {
  const w = world("true");
  try {
    w.flag("ignore-interrupt");
    assert.equal(await w.run().done, 0);
    const verbs = w.verbs();
    assert.ok(verbs.indexOf("interrupt") < verbs.indexOf("kill"));
  } finally {
    w.cleanup();
  }
});

test("a stop.sh that hangs is cut off at its limit and the flow goes on to Ctrl-C", async () => {
  const w = world("sleep 30");
  try {
    const t0 = Date.now();
    assert.equal(await w.run().done, 0);
    assert.ok(Date.now() - t0 < 10000);
    assert.ok(w.verbs().includes("interrupt"));
  } finally {
    w.cleanup();
  }
});

test("with no stop script the flow goes straight to Ctrl-C without waiting", async () => {
  const w = world();
  try {
    const t0 = Date.now();
    assert.equal(await w.run().done, 0);
    assert.deepEqual(w.verbs().filter((v) => v !== "get"), ["interrupt"]);
    assert.ok(Date.now() - t0 < 1000);
  } finally {
    w.cleanup();
  }
});

test("a hc get that keeps failing is not taken for the process being gone", async () => {
  const w = world("true");
  try {
    w.flag("get-fail");
    assert.equal(await w.run().done, 0);
    assert.ok(w.verbs().includes("interrupt"));
  } finally {
    w.cleanup();
  }
});

test("stop.sh gets both env files as they are when the flow runs, and RUNNER_* from a file never win", async () => {
  const w = world('echo "env $FROM_REPO $FROM_BOTH $RUNNER_COMMAND" >> "$STATE/log"; echo finished > "$STATE/t1.state"');
  try {
    writeFileSync(join(w.dir, "repo-env"), "FROM_REPO=r\nFROM_BOTH=repo\nRUNNER_COMMAND=from-file\n");
    writeFileSync(join(w.dir, "command-env"), "FROM_BOTH=command\n");
    const env = { RUNNER_ENV_REPO: join(w.dir, "repo-env"), RUNNER_ENV_COMMAND: join(w.dir, "command-env") };
    assert.equal(await w.run(env).done, 0);
    assert.ok(w.log().includes("env r command 10-db"));
  } finally {
    w.cleanup();
  }
});

test("RUNNER_AFTER holds the flow back until that terminal has ended", async () => {
  const w = world("true");
  try {
    w.state("t0", "live");
    const { done } = w.run({ RUNNER_AFTER: "t0" });
    await sleep(500);
    assert.equal(w.verbs().some((v) => v === "stop.sh" || v === "interrupt"), false);
    w.state("t0", "finished");
    assert.equal(await done, 0);
    assert.ok(w.verbs().includes("interrupt"));
  } finally {
    w.cleanup();
  }
});

// A run kept as a tab: still live, but the foreground is a shell with another pid than runner.pid (55).

test("RUNNER_AFTER on a terminal kept as a tab counts as ended: asked once, no waiting for the limit", async () => {
  const w = world("true");
  try {
    w.state("t0", "live");
    writeFileSync(join(w.dir, "t0.kept"), "777\n");
    assert.equal(await w.run({ RUNNER_AFTER: "t0", RUNNER_STOP_AFTER_LIMIT: "5" }).done, 0);
    assert.equal(w.log().filter((l) => l === "get --json t0").length, 1);
    assert.ok(w.verbs().includes("interrupt"));
  } finally {
    w.cleanup();
  }
});

test("a target kept as a tab after stop.sh counts as gone: no Ctrl-C and no kill", async () => {
  const w = world('echo 777 > "$STATE/t1.kept"');
  try {
    assert.equal(await w.run().done, 0);
    assert.equal(w.verbs().some((v) => v === "interrupt" || v === "kill"), false);
  } finally {
    w.cleanup();
  }
});

test("a live target whose foreground is still the run is not gone", async () => {
  const w = world('echo 55 > "$STATE/t1.kept"');
  try {
    assert.equal(await w.run().done, 0);
    assert.ok(w.verbs().includes("interrupt"));
  } finally {
    w.cleanup();
  }
});
