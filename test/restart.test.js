// Restart ticket 01: restarting one command (stop flow, then start in the same worktree).
import test from "node:test";
import assert from "node:assert/strict";
import { makeWorld, SCRIPTS, STOP_FLOW, ctx, ROOT, runner, labelled, current, READY_CHECK, lab, setRoot } from "./fake-world.js";

const shopGroup = async (w) => (await runner(w).list(ctx)).groups.find((g) => g.repo === "shop");
const startRuns = (w) => w.calls.filter((c) => c[0] === "hc" && c[1] === "run" && !c.includes(READY_CHECK) && String(c.at(-1)).endsWith("start.sh"));

// ---- when it is available ----

test("restart is available for starting and running commands, not for idle, stopped or crashed ones", async () => {
  const w = makeWorld({ folders: { api: ["1-idle", "2-starting", "3-running", "4-stopped", "5-crashed"] } });
  labelled(w, "2-starting", { "runner.pid": "55" }, { pid: 55 });
  labelled(w, "3-running", { "runner.pid": "56", "runner.ready": "1" }, { pid: 56 });
  w.finish(labelled(w, "4-stopped", { "runner.stopping": "1" }), { exit_code: null, signal: 2 });
  w.finish(labelled(w, "5-crashed"), { exit_code: 3 });
  const view = await current(w);
  assert.deepEqual(view.commands.map((c) => [c.name, c.actions.restart]), [["1-idle", false], ["2-starting", true], ["3-running", true], ["4-stopped", false], ["5-crashed", false]]);
});

test("a removed command's row has no restart", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  labelled(w, "9-gone", { "runner.pid": "55" }, { pid: 55 });
  const removed = (await current(w)).commands.find((c) => c.status === "removed");
  assert.equal(removed.actions.stop, true);
  assert.equal(removed.actions.restart, false);
});

test("another repo's group: restart on the main worktree's runs, not on rows away from it, and none without a repo path", async () => {
  const w = makeWorld({ folders: { shop: ["5-web", "6-job"] } });
  setRoot(w, "shop", "/work/shop");
  w.add(lab("shop", "5-web", "/work/shop"));
  w.add(lab("shop", "6-job", "/wt/shop-2"));
  let g = await shopGroup(w);
  assert.deepEqual(g.commands.map((c) => [c.name, c.actions.restart]), [["5-web", true], ["6-job", false]]);
  assert.equal(g.runs.length, 1);
  assert.equal("restart" in g.runs[0], false);

  const lost = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(lost, "shop", "/gone/shop", false);
  lost.add(lab("shop", "5-web", "/gone/shop"));
  g = await shopGroup(lost);
  assert.equal(g.root, null);
  assert.equal(g.commands[0].actions.restart, false);
});

// ---- doing it ----

test("restart stops first, starts only after the run has ended, in the same worktree", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const old = labelled(w, "10-db", { "runner.pid": "55", "runner.ready": "1" }, { pid: 55 });
  const r = await runner(w).restart(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.equal(old.state, "finished");
  assert.equal(old.labels["runner.stopping"], "1");
  assert.equal(w.stoppers.length, 1);
  assert.equal(w.stoppers[0].env.RUNNER_ROOT, ROOT);
  const runs = startRuns(w);
  assert.equal(runs.length, 1);
  assert.equal(runs[0].at(-1), `${SCRIPTS}/api/10-db/start.sh`);
  assert.equal(w.terminals.get(r.terminal).cwd, ROOT);
  assert.notEqual(r.terminal, old.address);
  const [c] = (await current(w)).commands;
  assert.equal(c.status, "starting");
});

test("restart from another repo's group starts in the repo path", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  w.add(lab("shop", "5-web", "/work/shop"));
  const g = await shopGroup(w);
  const r = await runner(w).restart({ repo: "shop", root: g.root }, "5-web");
  assert.equal(r.ok, true);
  assert.equal(w.terminals.get(r.terminal).cwd, "/work/shop");
});

test("a stop that fails or times out does not start, and reports the stop's reason", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] }, stopFlow: () => {} });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const r = await runner(w).restart(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "stop-timeout"]);
  assert.equal(startRuns(w).length, 0);
});

test("a command that is not running is not started by restart", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).restart(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "not-running"]);
  assert.equal(startRuns(w).length, 0);
});

test("a stop that works but a start that fails reports the start's reason", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const old = labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  w.scripts.delete(`${SCRIPTS}/api/10-db/start.sh`);
  const r = await runner(w).restart(ctx, "10-db");
  assert.equal(old.state, "finished");
  assert.deepEqual([r.ok, r.reason], [false, "missing-script"]);
});

// ---- restart all (ticket 02) ----

const startedNames = (w) => startRuns(w).map((c) => c.at(-1).split("/").at(-2));

test("restart all touches only commands running when pressed; idle, stopped and crashed ones are not started", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-idle", "3-stopped", "4-crashed", "5-web"] } });
  labelled(w, "1-db", { "runner.pid": "1", "runner.ready": "1" }, { pid: 1 });
  w.finish(labelled(w, "3-stopped", { "runner.stopping": "1" }), { exit_code: null, signal: 2 });
  w.finish(labelled(w, "4-crashed"), { exit_code: 3 });
  labelled(w, "5-web", { "runner.pid": "5" }, { pid: 5 });
  const results = await runner(w).restartAll(ctx);
  assert.deepEqual(startedNames(w), ["1-db", "5-web"]);
  assert.deepEqual(results.map((r) => [r.name, r.ok]), [["1-db", true], ["5-web", true]]);
});

test("restart all in the current repo leaves a conflicting run in another worktree alone", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"] } });
  labelled(w, "1-db", { "runner.pid": "1" }, { pid: 1 });
  const other = w.add(lab("api", "2-web", "/wt/api-2"));
  await runner(w).restartAll(ctx);
  assert.equal(other.state, "live");
  assert.deepEqual(startedNames(w), ["1-db"]);
  assert.equal(w.stoppers.length, 1);
});

test("restart all from another repo's group touches the main worktree's runs only", async () => {
  const w = makeWorld({ folders: { shop: ["5-web", "6-job"] } });
  setRoot(w, "shop", "/work/shop");
  const web = w.add(lab("shop", "5-web", "/work/shop"));
  const job = w.add(lab("shop", "6-job", "/wt/shop-2"));
  const g = await shopGroup(w);
  const results = await runner(w).restartAll({ repo: "shop", root: g.root });
  assert.equal(web.state, "finished");
  assert.equal(job.state, "live");
  assert.deepEqual(results.map((r) => [r.name, r.ok]), [["5-web", true]]);
  assert.deepEqual(startedNames(w), ["5-web"]);
  assert.equal(w.terminals.get(results[0].terminal).cwd, "/work/shop");
});

test("restart all does not stop a removed command's row", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  labelled(w, "1-db", { "runner.pid": "1" }, { pid: 1 });
  const gone = labelled(w, "9-gone", { "runner.pid": "9" }, { pid: 9 });
  await runner(w).restartAll(ctx);
  assert.equal(gone.state, "live");
  assert.equal(w.stoppers.length, 1);
});

test("restart all stops in reverse order, finishes every stop before the first start, then starts in order", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-api", "3-web"] } });
  const db = labelled(w, "1-db", {}, { pid: 1 });
  const api = labelled(w, "2-api", {}, { pid: 2 });
  const web = labelled(w, "3-web", {}, { pid: 3 });
  w.onSleep = () => {};
  const out = await runner(w).restartAll(ctx);
  assert.deepEqual(w.stoppers.map((s) => [s.env.RUNNER_TERMINAL, s.env.RUNNER_AFTER]), [[web.address, undefined], [api.address, web.address], [db.address, api.address]]);
  assert.deepEqual([db.state, api.state, web.state], ["finished", "finished", "finished"]);
  assert.deepEqual(startedNames(w), ["1-db", "2-api", "3-web"]);
  assert.equal(out.length, 3);
  // no start before the last stop flow was handed off
  const lastStopAt = Math.max(...w.calls.map((c, i) => (c[0] === "hc" && c[1] === "run" && c.includes(STOP_FLOW) ? i : -1)));
  const firstStartAt = w.calls.findIndex((c) => c[0] === "hc" && c[1] === "run" && String(c.at(-1)).endsWith("start.sh"));
  assert.ok(firstStartAt > lastStopAt);
});

test("restart all: a failed start is reported and the next command still starts", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-api", "3-web"] } });
  for (const [i, n] of ["1-db", "2-api", "3-web"].entries()) labelled(w, n, {}, { pid: i + 1 });
  w.scripts.delete(`${SCRIPTS}/api/1-db/start.sh`);
  const out = await runner(w).restartAll(ctx);
  assert.deepEqual(out.map((r) => [r.name, r.ok, r.reason]), [["1-db", false, "missing-script"], ["2-api", true, undefined], ["3-web", true, undefined]]);
  assert.deepEqual(startedNames(w), ["2-api", "3-web"]);
});

test("restart all: a start that throws is reported by name and the next command still starts", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-api", "3-web"] } });
  for (const [i, n] of ["1-db", "2-api", "3-web"].entries()) labelled(w, n, {}, { pid: i + 1 });
  // the terminal list fails once, right after the first command is started
  const hc = w.hc;
  w.hc = async (args) => {
    const r = await hc(args);
    if (args[0] === "run" && String(args.at(-1)).endsWith("1-db/start.sh")) w.connectResult = { code: 1, stdout: "", stderr: "hc: core busy" };
    return r;
  };
  const exec = w.exec;
  w.exec = async (...a) => {
    const r = await exec(...a);
    if (w.connectResult && a[0] === "sh") w.connectResult = null;
    return r;
  };
  const out = await runner(w).restartAll(ctx);
  assert.deepEqual(out.map((r) => [r.name, r.ok]), [["1-db", true], ["2-api", false], ["3-web", true]]);
  assert.equal(out[1].reason, "hc: core busy");
  assert.deepEqual(startedNames(w), ["1-db", "3-web"]);
});

test("restart all: a stop that does not finish is reported and not started, the others still start", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"] }, stopFlow: (_env, target) => { if (target.labels["runner.command"] !== "2-web") target.finish(); } });
  labelled(w, "1-db", {}, { pid: 1 });
  labelled(w, "2-web", {}, { pid: 2 });
  const out = await runner(w).restartAll(ctx);
  assert.deepEqual(out.map((r) => [r.name, r.ok, r.reason]), [["1-db", true, undefined], ["2-web", false, "stop-timeout"]]);
  assert.deepEqual(startedNames(w), ["1-db"]);
});

test("the group's bulk restart: true with something to restart, false without, false for another repo without a repo path", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  assert.equal((await current(w)).bulk.restart, false);
  labelled(w, "1-db", { "runner.pid": "1" }, { pid: 1 });
  assert.equal((await current(w)).bulk.restart, true);

  const s = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(s, "shop", "/work/shop");
  assert.equal((await shopGroup(s)).bulk.restart, false);
  s.add(lab("shop", "5-web", "/work/shop"));
  assert.equal((await shopGroup(s)).bulk.restart, true);

  const lost = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(lost, "shop", "/gone/shop", false);
  lost.add(lab("shop", "5-web", "/gone/shop"));
  assert.equal((await shopGroup(lost)).bulk.restart, false);

  const away = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(away, "shop", "/work/shop");
  away.add(lab("shop", "5-web", "/wt/shop-2"));
  assert.equal((await shopGroup(away)).bulk.restart, false);
});

// ---- a run kept as a tab: the program ended, the terminal stays live as a shell with another foreground pid ----

const keptAsTab = (_env, target) => { target.fgPid = 777; };

test("restart of a run kept as a tab does not wait for the time limit: it counts as gone and starts again", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] }, stopFlow: keptAsTab });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const r = await runner(w).restart(ctx, "10-db");
  assert.equal(r.ok, true);
  assert.ok(w.clock < 10000, `waited ${w.clock} ms`);
  assert.equal(startRuns(w).length, 1);
});

test("stop of a run kept as a tab is done once the foreground is not the run any more", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] }, stopFlow: keptAsTab });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  assert.deepEqual(await runner(w).stop(ctx, "10-db"), { ok: true });
  assert.ok(w.clock < 10000, `waited ${w.clock} ms`);
});

test("restart all with one run kept as a tab: no long wait, every command starts again", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"] }, stopFlow: (_env, target) => { if (target.labels["runner.command"] === "2-web") target.fgPid = 777; else target.finish(); } });
  labelled(w, "1-db", { "runner.pid": "1" }, { pid: 1 });
  labelled(w, "2-web", { "runner.pid": "2" }, { pid: 2 });
  const out = await runner(w).restartAll(ctx);
  assert.deepEqual(out.map((r) => [r.name, r.ok]), [["1-db", true], ["2-web", true]]);
  assert.ok(w.clock < 10000, `waited ${w.clock} ms`);
});

test("a live run without a runner.pid label still counts as running, so a stop that leaves it live times out", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] }, stopFlow: keptAsTab });
  labelled(w, "10-db", {}, { pid: 55 });
  const r = await runner(w).restart(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "stop-timeout"]);
});
