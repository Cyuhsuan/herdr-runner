// The env-loading wrapper (mods/runner/run-with-env.sh) run for real under /bin/bash, the way runner starts a run:
// `bash run-with-env.sh <repo env> <command env> <start.sh>`.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const WRAP = join(dirname(fileURLToPath(import.meta.url)), "../mods/runner/run-with-env.sh");

// Files: { repoEnv, commandEnv } contents (undefined = no such file). start.sh records its pid and the variables it sees.
function run({ repoEnv, commandEnv, extraEnv = {} }) {
  const dir = mkdtempSync(join(tmpdir(), "run-with-env-"));
  try {
    const paths = { repo: join(dir, "env"), command: join(dir, "cmd-env"), script: join(dir, "start.sh") };
    if (repoEnv !== undefined) writeFileSync(paths.repo, repoEnv);
    if (commandEnv !== undefined) writeFileSync(paths.command, commandEnv);
    writeFileSync(paths.script, `echo "$$|\${A-unset}|\${B-unset}|\${RUNNER_COMMAND-unset}" > "${dir}/seen"\n`);
    const r = spawnSync("/bin/bash", [WRAP, paths.repo, paths.command, paths.script], { env: { PATH: process.env.PATH, ...extraEnv }, encoding: "utf8" });
    const [pid, a, b, command] = readFileSync(join(dir, "seen"), "utf8").trim().split("|");
    return { r, pid, a, b, command };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("both files are loaded, the command's over the repo's, and # comments are ignored", () => {
  const x = run({ repoEnv: "# note\nA=repo\nB=repo-b\n", commandEnv: "A=command\n" });
  assert.equal(x.r.status, 0);
  assert.equal(x.a, "command");
  assert.equal(x.b, "repo-b");
});

test("a missing file is skipped, whichever of the two it is", () => {
  assert.equal(run({ repoEnv: "A=repo\n" }).a, "repo");
  assert.equal(run({ commandEnv: "A=command\n" }).a, "command");
  const none = run({});
  assert.equal(none.r.status, 0);
  assert.equal(none.a, "unset");
});

test("the start script is exec'd: its pid is the wrapper's own pid, so runner.pid still matches the foreground process", () => {
  // spawnSync does not expose the child's pid, so the wrapper reports its own via a script that execs through it.
  const dir = mkdtempSync(join(tmpdir(), "run-with-env-pid-"));
  try {
    const script = join(dir, "start.sh");
    writeFileSync(script, `echo "$$" > "${dir}/script-pid"\n`);
    writeFileSync(join(dir, "outer.sh"), `echo "$$" > "${dir}/wrapper-pid"\nexec bash "${WRAP}" "" "" "${script}"\n`);
    spawnSync("/bin/bash", [join(dir, "outer.sh")], { env: { PATH: process.env.PATH } });
    assert.equal(readFileSync(join(dir, "script-pid"), "utf8"), readFileSync(join(dir, "wrapper-pid"), "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a syntax error in a file ends non-zero with the error on stderr, and the start script never runs", () => {
  const dir = mkdtempSync(join(tmpdir(), "run-with-env-bad-"));
  try {
    const bad = join(dir, "env");
    writeFileSync(bad, "A=(\n");
    writeFileSync(join(dir, "start.sh"), `touch "${dir}/ran"\n`);
    const r = spawnSync("/bin/bash", [WRAP, bad, "", join(dir, "start.sh")], { env: { PATH: process.env.PATH }, encoding: "utf8" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /cannot load .*env/);
    assert.equal(spawnSync("test", ["-e", join(dir, "ran")]).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("RUNNER_* set by runner win over a file that sets the same name", () => {
  const x = run({ repoEnv: "RUNNER_COMMAND=from-file\nA=1\n", extraEnv: { RUNNER_COMMAND: "10-db" } });
  assert.equal(x.command, "10-db");
  assert.equal(x.a, "1");
});

test("an error on a middle line stops the run too, not only one on the last line", () => {
  const dir = mkdtempSync(join(tmpdir(), "run-with-env-mid-"));
  try {
    const bad = join(dir, "env");
    writeFileSync(bad, "A = 1\nB=2\n");
    writeFileSync(join(dir, "start.sh"), `touch "${dir}/ran"\n`);
    const r = spawnSync("/bin/bash", [WRAP, bad, "", join(dir, "start.sh")], { env: { PATH: process.env.PATH }, encoding: "utf8" });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /cannot load .*env/);
    assert.equal(spawnSync("test", ["-e", join(dir, "ran")]).status, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a value with ; or & works once it is single-quoted", () => {
  const x = run({ repoEnv: "A='Server=x;Database=y'\nB='http://h/?a=1&b=2'\n" });
  assert.equal(x.r.status, 0);
  assert.equal(x.a, "Server=x;Database=y");
  assert.equal(x.b, "http://h/?a=1&b=2");
});

test("arguments after the script are passed on to it", () => {
  const dir = mkdtempSync(join(tmpdir(), "run-with-env-args-"));
  try {
    const script = join(dir, "start.sh");
    writeFileSync(script, `echo "$1|$2|$#" > "${dir}/seen"\n`);
    const r = spawnSync("/bin/bash", [WRAP, "", "", script, "t5", "123"], { env: { PATH: process.env.PATH }, encoding: "utf8" });
    assert.equal(r.status, 0);
    assert.equal(readFileSync(join(dir, "seen"), "utf8").trim(), "t5|123|2");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
