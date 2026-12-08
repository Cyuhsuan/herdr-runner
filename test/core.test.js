import test from "node:test";
import assert from "node:assert/strict";
import { createRunner, endResult, projectFromCommonDir, parseGitPaths, runningCount, personalPluginEnabled, entryMode, setupAction } from "../mods/runner/core.js";
import { makeWorld, SCRIPTS, ROOT, ctx, STOP_FLOW, ENV_WRAP, READY_CHECK, runner, labelled, current } from "./fake-world.js";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("a repo without a script folder is unconfigured", async () => {
  const w = makeWorld();
  const view = await current(w);
  assert.equal(view.configured, false);
  assert.deepEqual(view.commands, []);
});

test("a script folder with no command folders is unconfigured", async () => {
  const w = makeWorld({ folders: { api: [] } });
  assert.equal((await current(w)).configured, false);
});

test("commands are listed sorted by folder name, numeric prefixes in numeric order", async () => {
  const w = makeWorld({ folders: { api: ["20-api", "5-db", "100-web"] } });
  const view = await current(w);
  assert.equal(view.repo, "api");
  assert.equal(view.configured, true);
  assert.deepEqual(view.commands.map((c) => c.name), ["5-db", "20-api", "100-web"]);
});

test("a command that was never started is idle and can be started", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const [c] = (await current(w)).commands;
  assert.equal(c.status, "idle");
  assert.deepEqual(c.actions, { start: true, stop: false });
});

test("a live terminal whose foreground pid matches runner.pid is starting and can be stopped", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const [c] = (await current(w)).commands;
  assert.equal(c.status, "starting");
  assert.deepEqual(c.actions, { start: false, stop: true });
});

test("a live terminal whose foreground pid differs from runner.pid counts as ended", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55, fgPid: 999 });
  const [c] = (await current(w)).commands;
  assert.equal(c.status, "crashed");
});

test("a finished terminal with runner.stopping is stopped whatever its exit code or signal", async () => {
  for (const over of [{ signal: 2, exit_code: null }, { signal: 1, exit_code: null }, { exit_code: 0 }, { exit_code: 7 }]) {
    const w = makeWorld({ folders: { api: ["10-db"] } });
    const t = labelled(w, "10-db", { "runner.pid": "55", "runner.stopping": "1" });
    w.finish(t, over);
    const [c] = (await current(w)).commands;
    assert.equal(c.status, "stopped", JSON.stringify(over));
  }
});

test("a finished terminal without runner.stopping is crashed and carries its exit code or signal", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  w.finish(labelled(w, "10-db", { "runner.pid": "55" }), { exit_code: 3 });
  w.finish(labelled(w, "20-api", { "runner.pid": "56" }), { exit_code: null, signal: 9 });
  const [a, b] = (await current(w)).commands;
  assert.deepEqual([a.status, a.exitCode, a.signal], ["crashed", 3, null]);
  assert.deepEqual([b.status, b.exitCode, b.signal], ["crashed", null, 9]);
});

test("terminals of other worktrees or other repos are not shown on this command", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.root": "/work/api-wt2", "runner.pid": "5" }, { pid: 5 });
  labelled(w, "10-db", { "runner.repo": "web", "runner.pid": "6" }, { pid: 6 });
  w.add({ labels: {} }); // somebody's own terminal
  const [c] = (await current(w)).commands;
  assert.equal(c.status, "idle");
});

test("projectFromCommonDir and parseGitPaths find the main worktree folder name and this worktree root", () => {
  assert.equal(projectFromCommonDir("/Users/x/Desktop/home/.git\n"), "home");
  assert.equal(projectFromCommonDir("/Users/x/foo.git"), "foo");
  assert.equal(projectFromCommonDir("/Users/x/home/.git/modules/m"), null);
  assert.deepEqual(parseGitPaths("/Users/x/home/.git\n/Users/x/home-wt-07\n"), { repo: "home", root: "/Users/x/home-wt-07", mainRoot: "/Users/x/home" });
  assert.equal(parseGitPaths("fatal"), null);
});

// --- start ---

const hcCalls = (w, verb) => w.calls.filter((c) => c[0] === "hc" && c[1] === verb);
const verbsOf = (w) => w.calls.filter((c) => c[0] === "hc").map((c) => c[1]);

test("start opens a background hc terminal running bash start.sh from the worktree root, with runner labels and no Herdr labels", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).start(ctx, "10-db");
  assert.equal(r.ok, true);
  const [run] = hcCalls(w, "run");
  assert.deepEqual(run.slice(0, 6), ["hc", "run", "--bg", "--no-parent", "--no-notify", "--json"]);
  assert.equal(run[run.indexOf("--cwd") + 1], ROOT);
  // The wrapper gets only file paths (repo env, command env, start.sh), never a value.
  assert.deepEqual(run.slice(run.indexOf("--") + 1), ["bash", ENV_WRAP, `${SCRIPTS}/api/env`, `${SCRIPTS}/api/10-db/env`, `${SCRIPTS}/api/10-db/start.sh`]);
  const labels = run.filter((_, i) => run[i - 1] === "--label");
  assert.deepEqual(labels, ["runner.repo=api", "runner.command=10-db", `runner.root=${ROOT}`]);
});

test("once runner.pid is set, start hands the target's address and pid to a ready-check terminal run through the env wrapper, with no runner.* label", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).start(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.equal(r.readyCheck, undefined);
  const [, check] = hcCalls(w, "run");
  assert.deepEqual(check.slice(0, 7), ["hc", "run", "--bg", "--no-parent", "--no-notify", "--rm", "--json"]);
  assert.equal(check[check.indexOf("--cwd") + 1], ROOT);
  const t = w.terminals.get(r.terminal);
  assert.deepEqual(check.slice(check.indexOf("--") + 1), ["bash", ENV_WRAP, `${SCRIPTS}/api/env`, `${SCRIPTS}/api/10-db/env`, READY_CHECK, r.terminal, String(t.pid)]);
  assert.equal(check.includes("--label"), false);
  assert.equal(check.some((a) => a.startsWith("runner.")), false);
  // the label call came first: the check never sees a target without runner.pid
  assert.ok(w.calls.findIndex((c) => c[1] === "label") < w.calls.indexOf(check));
  // the check terminal is not a run
  assert.deepEqual((await current(w)).commands.map((c) => [c.name, c.status]), [["10-db", "starting"]]);
});

test("when the ready-check terminal cannot be started, start still succeeds and carries the reason back", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.readyCheckRunFails = true;
  const r = await runner(w).start(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.match(r.readyCheck.message, /spawn/);
  assert.equal((await current(w)).commands[0].status, "starting");
});

test("when the mod has no ready-check script, start still succeeds and says which file is missing", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.scripts.delete(READY_CHECK);
  const r = await runner(w).start(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.equal(r.readyCheck.message, READY_CHECK);
  assert.equal(hcCalls(w, "run").length, 1);
});

test("start-all hands each started command its own ready check", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  const results = await runner(w).startAll(ctx);
  assert.deepEqual(results.map((r) => r.ok), [true, true]);
  const checks = hcCalls(w, "run").filter((c) => c.includes(READY_CHECK));
  assert.deepEqual(checks.map((c) => c[c.length - 2]), results.map((r) => r.terminal));
});

test("start adds runner.pid after the run, from the terminal's pid", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).start(ctx, "10-db");
  const t = w.terminals.get(r.terminal);
  assert.equal(t.labels["runner.pid"], String(t.pid));
  assert.deepEqual(verbsOf(w), ["run", "get", "label", "run"]);
  assert.equal((await current(w)).commands[0].status, "starting");
});

test("start removes the previous finished run of the same command and worktree, and leaves other worktrees' alone", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const old = labelled(w, "10-db", { "runner.pid": "1" });
  w.finish(old, { exit_code: 1 });
  const other = labelled(w, "10-db", { "runner.root": "/work/api-wt2", "runner.pid": "2" });
  w.finish(other, { exit_code: 1 });
  await runner(w).start(ctx, "10-db");
  assert.equal(w.terminals.has(old.address), false);
  assert.equal(w.terminals.has(other.address), true);
  assert.ok(verbsOf(w).indexOf("rm") < verbsOf(w).indexOf("run"));
});

test("start refuses a command that is already running and starts nothing", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const r = await runner(w).start(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "already-running"]);
  assert.equal(hcCalls(w, "run").length, 0);
});

test("start of a command with no start.sh reports a missing script", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.scripts.delete(`${SCRIPTS}/api/10-db/start.sh`);
  const r = await runner(w).start(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "missing-script"]);
  assert.equal(hcCalls(w, "run").length, 0);
});

// --- stop ---

const running = (w, command = "10-db") => labelled(w, command, { "runner.pid": "55" }, { pid: 55 });
const kinds = (w) => w.calls.map((c) => (c[0] === "hc" ? c[1] : `exec:${c[1]}`));

test("stop labels the terminal runner.stopping, then hands the whole flow to a background hc terminal with the RUNNER_* variables", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = running(w);
  const r = await runner(w).stop(ctx, "10-db");
  assert.equal(r.ok, true);
  const k = kinds(w);
  assert.ok(k.indexOf("label") < k.indexOf("run"));
  const [s] = w.stoppers;
  assert.deepEqual(s.env, {
    RUNNER_TERMINAL: t.address,
    RUNNER_PID: "55",
    RUNNER_ROOT: ROOT,
    RUNNER_REPO: "api",
    RUNNER_COMMAND: "10-db",
    RUNNER_STOP_SCRIPT: `${SCRIPTS}/api/10-db/stop.sh`,
    RUNNER_ENV_REPO: `${SCRIPTS}/api/env`,
    RUNNER_ENV_COMMAND: `${SCRIPTS}/api/10-db/env`,
  });
  assert.deepEqual(s.argv.slice(-2), ["bash", STOP_FLOW]);
  assert.equal(s.cwd, ROOT);
  assert.equal(t.labels["runner.stopping"], "1");
});

test("the stop flow's terminal is a background one with no parent and no runner labels, so it is never listed as a run", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  running(w);
  await runner(w).stop(ctx, "10-db");
  const run = hcCalls(w, "run").at(-1);
  for (const flag of ["--bg", "--no-parent", "--no-notify"]) assert.ok(run.includes(flag), flag);
  assert.equal(run.includes("--label"), false);
  const view = await runner(w).list(ctx);
  assert.equal(view.runningTotal, 0);
  assert.equal((await runner(w).list(ctx)).groups.length, 1);
});

test("stop waits, polling the terminal, until the background flow has ended the process", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] }, stopFlow: () => {} });
  const t = running(w);
  let polls = 0;
  w.onSleep = () => {
    if (++polls === 3) t.finish();
  };
  const r = await runner(w).stop(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.equal(polls, 3);
  assert.equal(t.state, "finished");
});

test("a hc get that fails while waiting is not taken for the process being gone", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] }, stopFlow: () => {} });
  const t = running(w);
  w.getFailures = 2;
  let polls = 0;
  w.onSleep = () => {
    if (++polls === 4) t.finish();
  };
  await runner(w).stop(ctx, "10-db");
  assert.equal(polls, 4);
});

test("the command shows stopped after the flow ended it, whatever signal it ended with", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  running(w);
  await runner(w).stop(ctx, "10-db");
  const [c] = (await current(w)).commands;
  assert.deepEqual([c.status, c.signal, c.exitCode], ["stopped", 2, null]);
});

test("a command without stop.sh is handed off with no stop script", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.scripts.delete(`${SCRIPTS}/api/10-db/stop.sh`);
  running(w);
  await runner(w).stop(ctx, "10-db");
  assert.equal(w.stoppers[0].env.RUNNER_STOP_SCRIPT, "");
});

test("stop on a command that is not running does nothing", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).stop(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "not-running"]);
  assert.equal(kinds(w).includes("label"), false);
});

test("when the background flow cannot be started, the stopping label is taken back and the failure is reported", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.stopperRunFails = true;
  const t = running(w);
  const r = await runner(w).stop(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "stop-failed"]);
  assert.equal(t.labels["runner.stopping"], undefined);
  assert.equal((await current(w)).commands[0].status, "starting");
});

test("when the stop flow script is missing, nothing is labelled", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  running(w);
  const noFlow = createRunner({ hc: w.hc, exec: w.exec, files: w.files, sleep: w.sleep, scriptsRoot: SCRIPTS, stopFlowScript: "/mod/missing.sh" });
  const r = await noFlow.stop(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "missing-stop-flow"]);
  assert.equal(kinds(w).includes("label"), false);
});

// ---- start all, stop all, other repos, running total ----

const other = (w, repo, command, over = {}) =>
  w.add({ labels: { "runner.repo": repo, "runner.command": command, "runner.root": `/work/${repo}` }, ...over });
const startsOf = (w) => w.calls.filter((c) => c[0] === "hc" && c[1] === "run" && !c.includes(READY_CHECK)).map((c) => c[c.length - 1].split("/").slice(-2)[0]);

test("start all starts commands in folder order and skips the one already running", async () => {
  const w = makeWorld({ folders: { api: ["20-api", "5-db", "30-web"] } });
  labelled(w, "20-api");
  const results = await runner(w).startAll(ctx);
  assert.deepEqual(startsOf(w), ["5-db", "30-web"]);
  assert.deepEqual(results.map((r) => [r.name, r.skipped]), [["5-db", false], ["20-api", true], ["30-web", false]]);
});

test("start all does not wait between commands", async () => {
  const w = makeWorld({ folders: { api: ["1-a", "2-b"] } });
  await runner(w).startAll(ctx);
  assert.deepEqual(w.sleeps, []);
});

test("stop all hands off running commands in reverse order, each flow waiting for the one before it, and skips the ones not running", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-api", "3-web"] } });
  const db = labelled(w, "1-db");
  labelled(w, "2-api", {}, { state: "finished" });
  const web = labelled(w, "3-web");
  const results = await runner(w).stopAll(ctx);
  assert.deepEqual(w.stoppers.map((s) => [s.env.RUNNER_TERMINAL, s.env.RUNNER_AFTER]), [[web.address, undefined], [db.address, web.address]]);
  assert.deepEqual(results.map((r) => [r.name, r.skipped]), [["3-web", false], ["2-api", true], ["1-db", false]]);
});

test("stop all hands every flow off before it waits, so closing the popup cannot cut the later ones", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"] }, stopFlow: () => {} });
  const db = labelled(w, "1-db");
  const web = labelled(w, "2-web");
  w.onSleep = () => {
    if (w.stoppers.length === 2 && web.state === "live") web.finish();
    else if (web.state === "finished") db.finish();
  };
  await runner(w).stopAll(ctx);
  assert.equal(w.stoppers.length, 2);
  assert.ok(w.sleeps.length > 0);
  assert.equal(db.state, "finished");
});

test("stop all also stops a run whose command folder was removed", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const db = labelled(w, "10-db");
  const gone = labelled(w, "20-gone");
  const results = await runner(w).stopAll(ctx);
  assert.deepEqual(w.stoppers.map((s) => s.env.RUNNER_TERMINAL), [gone.address, db.address]);
  assert.deepEqual(results.map((r) => [r.name, r.ok]), [["20-gone", true], ["10-db", true]]);
  assert.equal(w.stoppers[0].env.RUNNER_STOP_SCRIPT, "");
});

test("the view model lists running runs of other repos with repo, command and root", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  labelled(w, "1-db");
  const t = other(w, "shop", "5-web");
  other(w, "shop", "6-old", { state: "finished" });
  const [, shop, ...rest] = (await runner(w).list(ctx)).groups;
  assert.equal(rest.length, 0);
  assert.equal(shop.runningCount, 1);
  assert.deepEqual(shop.runs, [{ command: "5-web", root: "/work/shop", terminal: t.address, status: "starting" }]);
});

test("other repos are listed even when this repo is unconfigured, and can be stopped", async () => {
  const w = makeWorld();
  const t = other(w, "shop", "5-web");
  const r = runner(w);
  const [, { runs: [o], repo }] = (await r.list(ctx)).groups;
  o.repo = repo;
  assert.equal(o.command, "5-web");
  const res = await r.stop({ repo: o.repo, root: o.root }, o.command);
  assert.equal(res.ok, true);
  assert.equal(w.terminals.get(t.address).state, "finished");
  assert.equal((await r.list(ctx)).groups.length, 1);
});

test("the running total counts live runner terminals of every repo, not finished, mismatched-pid or unlabelled ones", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  labelled(w, "1-db");
  other(w, "shop", "5-web");
  other(w, "shop", "6-old", { state: "finished" });
  other(w, "shop", "7-swapped").labels["runner.pid"] = "999999";
  w.add({ labels: {} });
  assert.equal((await runner(w).list(ctx)).runningTotal, 2);
});

test("runningCount is a pure function of a terminal list", () => {
  const live = (labels, pid = 5) => ({ state: "live", labels, foreground: { pid } });
  assert.equal(runningCount([live({ "runner.repo": "a" }), live({ "runner.repo": "b", "runner.pid": "5" }), live({ "runner.repo": "c", "runner.pid": "6" }), live({}), { state: "finished", labels: { "runner.repo": "a" } }]), 2);
  assert.equal(runningCount([]), 0);
});

// --- worktree conflict ---

const WT2 = "/work/api-wt2";
const otherRunning = (w, command = "10-db") => labelled(w, command, { "runner.root": WT2, "runner.pid": "77" }, { pid: 77 });

test("start all reports a worktree conflict as that command's failure and does not stop the other worktree", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  const theirs = otherRunning(w, "10-db");
  const results = await runner(w).startAll(ctx);
  assert.equal(results[0].reason, "worktree-conflict");
  assert.equal(results[0].skipped, false);
  assert.ok(results[0].conflict);
  assert.equal(results[1].ok, true);
  assert.equal(w.terminals.get(theirs.address).state, "live");
});

test("start is refused while another worktree of the repo runs the same command, and starts nothing", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const other = otherRunning(w);
  const r = await runner(w).start(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "worktree-conflict"]);
  assert.deepEqual(r.conflict, { root: WT2, terminal: other.address });
  assert.equal(hcCalls(w, "run").length, 0);
});

test("the view model names the conflicting worktree on a command that is not running here", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  const other = otherRunning(w);
  const [a, b] = (await current(w)).commands;
  assert.deepEqual(a.conflict, { root: WT2, terminal: other.address });
  assert.equal(b.conflict, null);
});

test("another worktree's finished run, another command, or another repo is no conflict", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  w.finish(otherRunning(w), { exit_code: 1 });
  otherRunning(w, "20-api");
  labelled(w, "10-db", { "runner.repo": "web", "runner.root": "/work/web", "runner.pid": "8" }, { pid: 8 });
  const [a] = (await current(w)).commands;
  assert.equal(a.conflict, null);
  assert.equal((await runner(w).start(ctx, "10-db")).ok, true);
});

test("stopThenStart finishes the other worktree's stop flow before it starts this one", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const other = otherRunning(w);
  const r = await runner(w).stopThenStart(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.equal(other.state, "finished");
  assert.equal(other.labels["runner.stopping"], "1");
  assert.equal(w.stoppers[0].env.RUNNER_ROOT, WT2);
  const runs = hcCalls(w, "run").filter((c) => !c.includes(READY_CHECK));
  assert.equal(runs.length, 2);
  assert.equal(runs[1].at(-1), `${SCRIPTS}/api/10-db/start.sh`);
  const [c] = (await current(w)).commands;
  assert.deepEqual([c.status, c.conflict], ["starting", null]);
});

test("stopThenStart with no conflict just starts", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).stopThenStart(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.equal(w.stoppers.length, 0);
});

test("view output of a running command is a peek of its terminal", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const out = await runner(w).viewOutput(ctx, "10-db");
  assert.deepEqual(out, { kind: "peek", terminal: t.address });
  assert.equal(w.calls.some((c) => c[0] === "hc" && c[1] === "read"), false);
});

test("view output of an ended command reads the last screen and heads it with exit code and end time", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "10-db", { "runner.pid": "55" }, { screen: "boom\nstack trace" });
  w.finish(t, { exit_code: 7, finished_ms: new Date(2026, 0, 2, 3, 4, 5).getTime() });
  const out = await runner(w).viewOutput(ctx, "10-db");
  assert.equal(out.kind, "output");
  assert.equal(out.terminal, t.address);
  assert.equal(out.text, "boom\nstack trace");
  assert.deepEqual(out.header, { result: "結束碼 7", finishedAt: "2026-01-02 03:04:05" });
  assert.ok(w.calls.some((c) => c[0] === "hc" && c[1] === "read" && c.includes(t.address)));
});

test("an ended command killed by a signal is headed with the signal, and a stopped one is read too", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "10-db", { "runner.stopping": "1" }, { screen: "^C" });
  w.finish(t, { exit_code: null, signal: 2 });
  const out = await runner(w).viewOutput(ctx, "10-db");
  assert.equal(out.kind, "output");
  assert.equal(out.header.result, "訊號 2（無結束碼）");
});

test("view output of a never-started command is none", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  assert.deepEqual(await runner(w).viewOutput(ctx, "10-db"), { kind: "none" });
});

// Reopening the app, keep-as-tab, removed command folders

test("a brand new runner with no earlier state lists running runs from hc alone", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  labelled(w, "20-api", { "runner.pid": "66" }, { pid: 66 });
  const view = await current(w);
  assert.deepEqual(view.commands.map((c) => c.status), ["starting", "starting"]);
});

test("kept as a tab and now a shell with another pid: stopped if it was stopping", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55", "runner.stopping": "1" }, { pid: 55, fgPid: 777 });
  assert.equal((await current(w)).commands[0].status, "stopped");
});

test("kept as a tab and now a shell, without runner.stopping, is crashed and not running", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55, fgPid: 777 });
  const [c] = (await current(w)).commands;
  assert.equal(c.status, "crashed");
  assert.deepEqual(c.actions, { start: true, stop: false });
});

test("a terminal that no longer exists leaves no running row", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  w.terminals.delete(t.address);
  assert.equal((await current(w)).commands[0].status, "idle");
});

test("a deleted command folder with a live run shows removed and can still be stopped", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  labelled(w, "20-gone", { "runner.pid": "66" }, { pid: 66 });
  const view = await current(w);
  assert.deepEqual(view.commands.map((c) => [c.name, c.status]), [["10-db", "starting"], ["20-gone", "removed"]]);
  assert.deepEqual(view.commands[1].actions, { start: false, stop: true });
});

test("a deleted command folder with only a finished run is not listed", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.finish(labelled(w, "20-gone", { "runner.pid": "66" }), { exit_code: 0 });
  assert.deepEqual((await current(w)).commands.map((c) => c.name), ["10-db"]);
});

test("stopping a removed command hands off no stop script, even if a stale file is reachable", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "20-gone", { "runner.pid": "66" }, { pid: 66 });
  w.scripts.add(`${SCRIPTS}/api/20-gone/stop.sh`);
  const r = await runner(w).stop(ctx, "20-gone");
  assert.equal(r.ok, true);
  assert.equal(w.stoppers[0].env.RUNNER_STOP_SCRIPT, "");
  assert.equal(w.terminals.get(t.address).state, "finished");
});

test("every command folder removed but a run still alive: still configured, with the removed row", async () => {
  const w = makeWorld({ folders: { api: [] } });
  labelled(w, "20-gone", { "runner.pid": "66" }, { pid: 66 });
  const view = await current(w);
  assert.equal(view.configured, true);
  assert.equal(view.commands[0].status, "removed");
});

// --- 09: setup and edit buttons ---

test("personalPluginEnabled reads enabledPlugins[home@home-local] from the settings text", () => {
  assert.equal(personalPluginEnabled('{"enabledPlugins":{"home@home-local":true}}'), true);
  assert.equal(personalPluginEnabled('{"enabledPlugins":{"home@home-local":false}}'), false);
  assert.equal(personalPluginEnabled('{"enabledPlugins":{"other@x":true}}'), false);
  assert.equal(personalPluginEnabled("{}"), false);
  assert.equal(personalPluginEnabled("not json"), false);
  assert.equal(personalPluginEnabled(null), false);
});

test("entryMode: unconfigured shows setup (plugin) or the install hint (no plugin); configured shows the list with edit buttons", () => {
  assert.deepEqual(entryMode({ configured: false, pluginEnabled: true }), { mode: "setup", reconfigure: false, openFolder: false });
  assert.deepEqual(entryMode({ configured: false, pluginEnabled: false }), { mode: "install-hint", reconfigure: false, openFolder: false });
  assert.deepEqual(entryMode({ configured: true, pluginEnabled: true }), { mode: "list", reconfigure: true, openFolder: true });
  assert.deepEqual(entryMode({ configured: true, pluginEnabled: false }), { mode: "list", reconfigure: false, openFolder: true });
});

test("setupAction switches to an existing runner-setup tab, else opens a new one running claude with /home:runner-setup", () => {
  const space = { id: "s1", tabs: [{ id: "a", named: true, name: "api" }, { id: "b", named: true, name: "runner-setup" }] };
  assert.deepEqual(setupAction(space, "/work/api"), { name: "tab.select", args: { id: "b" } });
  const none = { id: "s1", tabs: [{ id: "a", named: true, name: "api" }, { id: "c", named: false, name: "runner-setup" }] };
  assert.deepEqual(setupAction(none, "/work/api"), {
    name: "tab.new",
    args: { name: "runner-setup", space: "s1", folder: "/work/api", argv: ["claude"], task: "/home:runner-setup" },
  });
});

test("openScriptDir opens the repo's script folder in Finder; a missing folder is reported and nothing is opened", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const opened = [];
  const exec = async (c, a, o) => (c === "open" ? (opened.push(a), { code: 0, stdout: "", stderr: "" }) : w.exec(c, a, o));
  const files = { ...w.files, exists: async (p) => p === `${SCRIPTS}/api` || w.files.exists(p) };
  const r = createRunner({ hc: w.hc, exec, files, sleep: w.sleep, scriptsRoot: SCRIPTS });
  assert.deepEqual(await r.openScriptDir(ctx), { ok: true });
  assert.deepEqual(opened, [[`${SCRIPTS}/api`]]);
  const missing = await runner(makeWorld()).openScriptDir(ctx);
  assert.deepEqual(missing, { ok: false, reason: "no-folder", path: `${SCRIPTS}/api` });
});

// --- review fixes ---

test("a hc connect that fails is an error, not an empty list", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  running(w);
  w.connectResult = { code: 127, stdout: "", stderr: "sh: hc: not found" };
  await assert.rejects(runner(w).list(ctx), /hc: not found/);
  await assert.rejects(runner(w).start(ctx, "10-db"), /hc: not found/);
  assert.equal(hcCalls(w, "run").length, 0);
});

test("a hc connect answer with no terminal list is an error", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.connectResult = { code: 0, stdout: "hello\n", stderr: "" };
  await assert.rejects(runner(w).list(ctx), /hc connect/);
});

test("an old live shell left by keep-as-tab does not hide the newest run of the same command", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const shell = labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55, fgPid: 777, screen: "$ " });
  const newer = labelled(w, "10-db", { "runner.pid": "66", "runner.stopping": "1" }, { screen: "server log" });
  newer.finish();
  const [c] = (await current(w)).commands;
  assert.deepEqual([c.status, c.terminal, c.signal], ["stopped", newer.address, 2]);
  const out = await runner(w).viewOutput(ctx, "10-db");
  assert.equal(out.terminal, newer.address);
  assert.notEqual(out.terminal, shell.address);
});

test("a running run wins over a newer finished one", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const live = running(w);
  labelled(w, "10-db", {}, { screen: "x" }).finish({ exit_code: 1 });
  const [c] = (await current(w)).commands;
  assert.deepEqual([c.status, c.terminal], ["starting", live.address]);
});

test("start asks for the pid again while the run is still spawning, and reports no-pid when it never shows", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-api"] } });
  w.pidLag = 2;
  const ok = await runner(w).start(ctx, "10-db");
  assert.equal(ok.ok, true);
  assert.equal(w.terminals.get(ok.terminal).labels["runner.pid"], String(w.terminals.get(ok.terminal).pid));
  w.pidLag = 99;
  const bad = await runner(w).start(ctx, "20-api");
  assert.deepEqual([bad.ok, bad.reason], [false, "no-pid"]);
});

test("endResult words an exit code, else a signal, else neither, the same everywhere", () => {
  assert.equal(endResult(7, null), "結束碼 7");
  assert.equal(endResult(null, 2), "訊號 2（無結束碼）");
  assert.equal(endResult(null, null), "無結束碼");
  assert.equal(endResult(0, 2), "結束碼 0");
});

test("the display name is the first line of the repo's name file, trimmed", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  w.texts[`${SCRIPTS}/api/name`] = "  Reno  \nsecond line\n";
  assert.equal((await current(w)).displayName, "Reno");
});

test("a missing or blank name file falls back to the repo id", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  assert.equal((await current(w)).displayName, "api");
  w.texts[`${SCRIPTS}/api/name`] = "  \n";
  assert.equal((await current(w)).displayName, "api");
});

test("an unconfigured repo still carries its display name", async () => {
  const w = makeWorld();
  w.texts[`${SCRIPTS}/api/name`] = "Reno";
  assert.equal((await current(w)).displayName, "Reno");
});

test("runs of other repos carry each repo's own display name", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  w.texts[`${SCRIPTS}/shop/name`] = "Shop";
  other(w, "shop", "5-web");
  other(w, "blog", "2-web");
  const view = await runner(w).list(ctx);
  assert.deepEqual(view.groups.slice(1).map((g) => [g.repo, g.displayName]).sort(), [["blog", "blog"], ["shop", "Shop"]]);
});

test("the name file is a file, so it is not a command", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  w.texts[`${SCRIPTS}/api/name`] = "Reno";
  const view = await current(w);
  assert.deepEqual(view.commands.map((c) => c.name), ["1-db"]);
});

test("the current repo's group comes first, the other repos follow by name, newest run first within a group", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  other(w, "blog", "2-web");
  other(w, "shop", "5-web");
  labelled(w, "1-db");
  other(w, "blog", "3-api");
  const groups = (await runner(w).list(ctx)).groups;
  assert.deepEqual(groups.map((g) => [g.repo, g.current]), [["api", true], ["blog", false], ["shop", false]]);
  assert.deepEqual(groups[1].runs.map((x) => x.command), ["3-api", "2-web"]);
});

test("a repo without command folders shows only its running runs: no ended runs, and no group when nothing runs", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  other(w, "shop", "5-web");
  other(w, "shop", "6-old", { state: "finished" });
  other(w, "blog", "2-web", { state: "finished" });
  const groups = (await runner(w).list(ctx)).groups;
  assert.deepEqual(groups.map((g) => g.repo), ["api", "shop"]);
  assert.deepEqual(groups[1].commands, []);
  assert.deepEqual(groups[1].runs.map((x) => x.command), ["5-web"]);
});

test("each group carries its running count, and the running total still counts every repo", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web", "3-idle"] } });
  labelled(w, "1-db");
  labelled(w, "2-web");
  labelled(w, "9-old", {}, { state: "finished" });
  other(w, "shop", "5-web");
  other(w, "shop", "6-web");
  other(w, "shop", "7-web", { state: "finished" });
  const view = await runner(w).list(ctx);
  assert.deepEqual(view.groups.map((g) => [g.repo, g.runningCount]), [["api", 2], ["shop", 2]]);
  assert.equal(view.runningTotal, 4);
});

test("an unconfigured current repo is still the first group, with no commands, before the other repos", async () => {
  const w = makeWorld();
  other(w, "shop", "5-web");
  const groups = (await runner(w).list(ctx)).groups;
  assert.deepEqual(groups.map((g) => [g.repo, g.configured]), [["api", false], ["shop", false]]);
  assert.deepEqual(groups[0].commands, []);
  assert.equal(groups[0].runningCount, 0);
});

test("the current group keeps the removed-command row and its running count", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db");
  labelled(w, "20-gone");
  const g = await current(w);
  assert.deepEqual(g.commands.map((c) => [c.name, c.status]), [["10-db", "starting"], ["20-gone", "removed"]]);
  assert.equal(g.runningCount, 2);
});

// --- review fix: removed commands of other worktrees ---

test("a removed command still running in another worktree is listed with that worktree's path, and the count matches the rows", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "20-gone", { "runner.root": WT2, "runner.pid": "66" }, { pid: 66 });
  const g = await current(w);
  assert.deepEqual(g.commands.map((c) => [c.name, c.status, c.root ?? null]), [["10-db", "idle", null], ["20-gone", "removed", WT2]]);
  assert.deepEqual(g.commands[1].actions, { start: false, stop: true });
  assert.equal(g.runningCount, g.commands.filter((c) => c.status === "starting" || c.status === "running" || c.status === "removed").length);
});

test("every command folder removed, the only run in another worktree: the group is still configured with that row", async () => {
  const w = makeWorld({ folders: { api: [] } });
  labelled(w, "20-gone", { "runner.root": WT2, "runner.pid": "66" }, { pid: 66 });
  const g = await current(w);
  assert.equal(g.configured, true);
  assert.equal(g.runningCount, 1);
  assert.equal(g.commands[0].root, WT2);
});

test("a removed command running in two worktrees gets one row each", async () => {
  const w = makeWorld({ folders: { api: [] } });
  labelled(w, "20-gone", { "runner.pid": "66" }, { pid: 66 });
  labelled(w, "20-gone", { "runner.root": WT2, "runner.pid": "67" }, { pid: 67 });
  const g = await current(w);
  assert.deepEqual(g.commands.map((c) => c.root ?? null), [null, WT2]);
  assert.equal(g.runningCount, 2);
});

test("stopping the other worktree's removed run uses that worktree's root and no stop script", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "20-gone", { "runner.root": WT2, "runner.pid": "66" }, { pid: 66 });
  const row = (await current(w)).commands.find((c) => c.name === "20-gone");
  const r = await runner(w).stop({ repo: "api", root: row.root }, row.name);
  assert.equal(r.ok, true);
  assert.equal(w.stoppers[0].env.RUNNER_ROOT, WT2);
  assert.equal(w.stoppers[0].env.RUNNER_STOP_SCRIPT, "");
  assert.equal(w.terminals.get(t.address).state, "finished");
});

// --- edit env (groups-env ticket 04) ---

const ENV_FILE = `${SCRIPTS}/api/env`;
const SPACE = (tabs) => ({ id: "s1", tabs });
const envTab = { id: "tb", named: true, name: "runner-env" };
// The login shell is the user's own when it is sh, bash or zsh; anything else (fish, tcsh, csh) is only asked for the login
// environment through /bin/zsh (else /bin/sh), and the editor is started by that shell's POSIX `eval`.
const EDITOR_SCRIPT =
  's=${SHELL:-/bin/sh}; case "${s##*/}" in sh|bash|zsh) ;; *) s=/bin/zsh; [ -x "$s" ] || s=/bin/sh ;; esac; ' +
  'exec "$s" -lc \'eval "exec $0 \\"\\$1\\""\' "$1" "$2"';
const editorArgv = (editor) => ["sh", "-c", EDITOR_SCRIPT, "sh", editor, ENV_FILE];
const tabNew = (editor) => ({
  name: "tab.new",
  args: { name: "runner-env", space: "s1", folder: `${SCRIPTS}/api`, argv: editorArgv(editor) },
});
const none = { space: SPACE([]), panes: [] };

test("editEnv writes a comment-only repo env file when none exists, and leaves an existing one alone", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  await runner(w).editEnv(ctx, none);
  const text = w.texts[ENV_FILE];
  assert.ok(text.split("\n").filter(Boolean).every((l) => l.startsWith("#")), "only comments");
  assert.match(text, /KEY=VALUE/);
  w.texts[ENV_FILE] = "FOO=1\n";
  await runner(w).editEnv(ctx, none);
  assert.equal(w.texts[ENV_FILE], "FOO=1\n");
});

test("editEnv picks the login $EDITOR, else nvim, else opens Finder with a 找不到 nvim hint", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.login = { editor: "code -w", nvim: "/opt/homebrew/bin/nvim" };
  assert.deepEqual(await runner(w).editEnv(ctx, none), { ok: true, closeList: true, actions: [tabNew("code -w")] });
  w.login = { editor: "", nvim: "/opt/homebrew/bin/nvim" };
  assert.deepEqual((await runner(w).editEnv(ctx, none)).actions, [tabNew("nvim")]);
  w.login = { editor: "", nvim: "" };
  const before = w.calls.length;
  const r = await runner(w).editEnv(ctx, none);
  assert.deepEqual(r, { ok: false, reason: "找不到 nvim" });
  assert.deepEqual(w.calls.slice(before).filter((c) => c[0] === "exec" && c[1] === "open"), [["exec", "open", `${SCRIPTS}/api`]]);
});

test("editEnv: a runner-env tab whose editor is still running is switched to", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = w.add({});
  t.fgName = "nvim";
  const r = await runner(w).editEnv(ctx, { space: SPACE([envTab]), panes: [{ tab: "tb", terminal: t.address }] });
  assert.deepEqual(r, { ok: true, closeList: true, actions: [{ name: "tab.select", args: { id: "tb" } }] });
});

test("editEnv: a runner-env tab left with only a shell or a finished terminal is replaced by a new one", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const shell = w.add({});
  shell.fgName = "-zsh";
  const replaced = [tabNew("nvim"), { name: "tab.close", args: { id: "tb", confirmed: true } }];
  const r = await runner(w).editEnv(ctx, { space: SPACE([envTab]), panes: [{ tab: "tb", terminal: shell.address }] });
  assert.deepEqual(r.actions, replaced);
  shell.finish({ exit_code: 0, signal: null, reason: "exited" });
  const r2 = await runner(w).editEnv(ctx, { space: SPACE([envTab]), panes: [{ tab: "tb", terminal: shell.address }] });
  assert.deepEqual(r2.actions, replaced);
});

test("the editor argv really opens the env file with the login shell's $EDITOR", async () => {
  const { execFileSync } = await import("node:child_process");
  const argv = editorArgv("echo opened");
  const out = execFileSync(argv[0], argv.slice(1), { env: { ...process.env, SHELL: "/bin/sh" }, encoding: "utf8" });
  assert.equal(out.trim(), `opened ${ENV_FILE}`);
});

// --- review fixes: the editor under shells that are not POSIX, rc noise, a failed foreground query ---

// A runner whose exec really runs `sh -c`, in an environment we choose, to see what the login-shell lookup reports.
const realLookupRunner = (w, env) =>
  createRunner({
    hc: w.hc,
    exec: async (c, a) => {
      if (c !== "sh") return w.exec(c, a);
      const r = spawnSync(c, a, { env, encoding: "utf8" });
      return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
    },
    files: w.files,
    sleep: w.sleep,
    scriptsRoot: SCRIPTS,
    stopFlowScript: STOP_FLOW,
    envWrapScript: ENV_WRAP,
    readyCheckScript: READY_CHECK,
  });

test("the editor argv opens the file even when the login shell is tcsh (or a fish that is not there)", () => {
  const argv = editorArgv("echo opened");
  for (const SHELL of ["/bin/tcsh", "/bin/csh", "/nonexistent/fish"]) {
    const home = mkdtempSync(join(tmpdir(), "login-"));
    try {
      const out = execFileSync(argv[0], argv.slice(1), { env: { PATH: process.env.PATH, HOME: home, SHELL }, encoding: "utf8" });
      assert.equal(out.trim(), `opened ${ENV_FILE}`, SHELL);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }
});

test("the login lookup finds $EDITOR under tcsh as well", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const home = mkdtempSync(join(tmpdir(), "login-"));
  try {
    const r = await realLookupRunner(w, { PATH: process.env.PATH, HOME: home, SHELL: "/bin/tcsh", EDITOR: "code -w" }).editEnv(ctx, none);
    assert.equal(r.actions[0].args.argv[4], "code -w");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("rc output without a trailing newline does not hide $EDITOR", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const home = mkdtempSync(join(tmpdir(), "login-"));
  try {
    writeFileSync(join(home, ".zprofile"), 'printf "hi"\nexport EDITOR="code -w"\n');
    const r = await realLookupRunner(w, { PATH: process.env.PATH, HOME: home, ZDOTDIR: home, SHELL: "/bin/zsh" }).editEnv(ctx, none);
    assert.equal(r.actions[0].args.argv[4], "code -w");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("editEnv: when hc cannot tell what the runner-env tab runs, it switches to the tab instead of closing it", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = w.add({});
  t.fgName = "nvim";
  w.getFailures = 1;
  const r = await runner(w).editEnv(ctx, { space: SPACE([envTab]), panes: [{ tab: "tb", terminal: t.address }] });
  assert.deepEqual(r, { ok: true, closeList: true, actions: [{ name: "tab.select", args: { id: "tb" } }] });
});

test("the env template says the file is bash, and which run reads which values", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  await runner(w).editEnv(ctx, none);
  const text = w.texts[ENV_FILE];
  assert.match(text, /bash/);
  assert.match(text, /單引號/);
  assert.match(text, /啟動腳本讀啟動時的值，停止腳本讀停止當下的值/);
});
