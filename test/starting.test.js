// 啟動中 (ADR 0005): a running run without runner.ready is starting; everything else treats it as running.
import test from "node:test";
import assert from "node:assert/strict";
import { makeWorld, ctx, runner, labelled, current } from "./fake-world.js";

test("a running run without runner.ready is starting, with runner.ready it is running", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-web"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  labelled(w, "20-web", { "runner.pid": "56", "runner.ready": "1" }, { pid: 56 });
  const [db, web] = (await current(w)).commands;
  assert.equal(db.status, "starting");
  assert.equal(web.status, "running");
});

test("an ended run is stopped or crashed whether or not it has runner.ready", async () => {
  const w = makeWorld({ folders: { api: ["1-a", "2-b", "3-c"] } });
  labelled(w, "1-a", { "runner.stopping": "1" }, { state: "finished", signal: 2 });
  labelled(w, "2-b", { "runner.ready": "1" }, { state: "finished", exit_code: 1 });
  labelled(w, "3-c", {}, { state: "finished", exit_code: 1 });
  const cmds = (await current(w)).commands;
  assert.deepEqual(cmds.map((c) => c.status), ["stopped", "crashed", "crashed"]);
});

test("a starting run can be stopped but not started", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const [c] = (await current(w)).commands;
  assert.deepEqual(c.actions, { start: false, stop: true, restart: true });
  assert.equal(c.terminal, t.address);
});

test("start is refused while the run is still starting", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  const r = await runner(w).start(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "already-running"]);
});

test("a starting run in another worktree is a worktree conflict", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  labelled(w, "10-db", { "runner.pid": "55", "runner.root": "/work/api-2" }, { pid: 55 });
  const [c] = (await current(w)).commands;
  assert.equal(c.conflict?.root, "/work/api-2");
  const r = await runner(w).start(ctx, "10-db");
  assert.deepEqual([r.ok, r.reason], [false, "worktree-conflict"]);
});

test("a starting run counts in the group's running count and the total", async () => {
  const w = makeWorld({ folders: { api: ["1-a", "2-b"] } });
  labelled(w, "1-a", { "runner.pid": "55" }, { pid: 55 });
  labelled(w, "2-b", { "runner.ready": "1", "runner.pid": "56" }, { pid: 56 });
  const v = await runner(w).list(ctx);
  assert.equal(v.groups[0].runningCount, 2);
  assert.equal(v.runningTotal, 2);
});

test("a starting run can be peeked at and stopped", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const t = labelled(w, "10-db", { "runner.pid": "55" }, { pid: 55 });
  assert.deepEqual(await runner(w).viewOutput(ctx, "10-db"), { kind: "peek", terminal: t.address });
  const r = await runner(w).stop(ctx, "10-db");
  assert.notEqual(r.reason, "not-running");
});

test("runs of other repo groups carry starting or running", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  labelled(w, "1-db");
  const lab = (command, extra = {}) => ({ labels: { "runner.repo": "shop", "runner.command": command, "runner.root": "/work/shop", ...extra } });
  w.add(lab("5-web"));
  w.add(lab("6-web", { "runner.ready": "1" }));
  const shop = (await runner(w).list(ctx)).groups[1];
  assert.deepEqual(shop.runs.map((r) => [r.command, r.status]).sort(), [["5-web", "starting"], ["6-web", "running"]]);
  assert.equal(shop.runningCount, 2);
});
