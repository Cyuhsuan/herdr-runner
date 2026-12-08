// Side-panel ticket 01: the list holds every configured repo, not only the ones with something running.
import test from "node:test";
import assert from "node:assert/strict";
import { makeWorld, SCRIPTS, ctx, runner, labelled } from "./fake-world.js";

const lab = (repo, command, root, extra = {}, over = {}) => ({ labels: { "runner.repo": repo, "runner.command": command, "runner.root": root, ...extra }, ...over });
// The `root` file (ADR 0006): one line, the repo's main worktree.
const setRoot = (w, repo, root) => { w.texts[`${SCRIPTS}/${repo}/root`] = `${root}\n`; w.scripts.add(root); };
const groupsOf = async (w, c = ctx) => (await runner(w).list(c)).groups;

test("every configured repo is a group, even with nothing running", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["5-web"], blog: ["2-web"] } });
  const groups = await groupsOf(w);
  assert.deepEqual(groups.map((g) => g.repo), ["api", "blog", "shop"]);
  assert.deepEqual(groups[2].commands.map((c) => [c.name, c.status]), [["5-web", "idle"]]);
  assert.equal(groups[2].runningCount, 0);
});

test("the current repo is first, the others follow by display name and do not move with runs", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], zed: ["1-a"], amy: ["1-a"], mid: ["1-a"] } });
  w.texts[`${SCRIPTS}/zed/name`] = "Alpha";
  w.texts[`${SCRIPTS}/amy/name`] = "Zulu";
  w.add(lab("mid", "1-a", "/work/mid"));
  w.add(lab("amy", "1-a", "/work/amy"));
  const groups = await groupsOf(w);
  assert.deepEqual(groups.map((g) => g.repo), ["api", "zed", "mid", "amy"]);
});

test("no current repo is not an error: only the other repo groups are listed", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["5-web"] } });
  const view = await runner(w).list(null);
  assert.deepEqual(view.groups.map((g) => [g.repo, g.current]), [["api", false], ["shop", false]]);
});

test("an unconfigured current repo keeps its setup group first and the other groups follow", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  const groups = await groupsOf(w);
  assert.deepEqual(groups.map((g) => [g.repo, g.current, g.configured]), [["api", true, false], ["shop", false, true]]);
});

test("another repo's group lists the main worktree's commands with its status and conflict", async () => {
  const w = makeWorld({ folders: { shop: ["5-web", "6-job"] } });
  setRoot(w, "shop", "/work/shop");
  const t = w.add(lab("shop", "5-web", "/work/shop", { "runner.ready": "1" }));
  const away = w.add(lab("shop", "6-job", "/wt/shop-2"));
  const shop = (await groupsOf(w)).find((g) => g.repo === "shop");
  assert.deepEqual(shop.commands.map((c) => [c.name, c.status, c.terminal]), [["5-web", "running", t.address], ["6-job", "idle", null]]);
  assert.deepEqual(shop.commands[1].conflict, { root: "/wt/shop-2", terminal: away.address });
  assert.equal(shop.commands[0].conflict, null);
});

test("a run outside the main worktree is its own row with its worktree, stoppable", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  const t = w.add(lab("shop", "5-web", "/wt/shop-2"));
  const r = runner(w);
  const shop = (await r.list(ctx)).groups.find((g) => g.repo === "shop");
  assert.deepEqual(shop.runs, [{ command: "5-web", root: "/wt/shop-2", terminal: t.address, status: "starting" }]);
  assert.equal((await r.stop({ repo: "shop", root: "/wt/shop-2" }, "5-web")).ok, true);
  assert.equal(w.terminals.get(t.address).state, "finished");
});

test("a repo no longer configured is listed with only its running runs", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  const t = w.add(lab("old", "9-x", "/work/old"));
  w.add(lab("old", "8-y", "/work/old", {}, { state: "finished" }));
  w.add(lab("gone", "1-z", "/work/gone", {}, { state: "finished" }));
  const groups = await groupsOf(w);
  assert.deepEqual(groups.map((g) => g.repo), ["api", "old"]);
  assert.equal(groups[1].configured, false);
  assert.deepEqual(groups[1].commands, []);
  assert.deepEqual(groups[1].runs.map((x) => x.terminal), [t.address]);
});

test("another repo group can stop, view output and open its folder, but not edit env or reconfigure", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  w.add(lab("shop", "5-web", "/work/shop"));
  const [mine, shop] = await groupsOf(w);
  assert.deepEqual(shop.actions, { start: true, stop: true, viewOutput: true, openFolder: true, editEnv: false, reconfigure: false });
  assert.equal(shop.commands[0].actions.start, false); // it is running already
  assert.equal(shop.commands[0].actions.stop, true);
  assert.equal(mine.commands[0].actions.start, true);
  assert.equal(mine.actions.editEnv, true);
});

test("running counts per group and the running total keep their rules", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  labelled(w, "1-db");
  w.add(lab("shop", "5-web", "/work/shop"));
  w.add(lab("shop", "5-web", "/wt/other"));
  w.add(lab("shop", "6-old", "/work/shop", {}, { state: "finished" }));
  const view = await runner(w).list(ctx);
  assert.deepEqual(view.groups.map((g) => [g.repo, g.runningCount]), [["api", 1], ["shop", 2]]);
  assert.equal(view.runningTotal, 3);
});

// Side-panel ticket 03: when 全部啟動 / 全部停止 have something to do.
test("current repo: 全部啟動 needs a startable command, 全部停止 a running one in this worktree", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"] } });
  assert.deepEqual((await groupsOf(w))[0].bulk, { start: true, stop: false });
  labelled(w, "1-db");
  assert.deepEqual((await groupsOf(w))[0].bulk, { start: true, stop: true });
  labelled(w, "2-web");
  assert.deepEqual((await groupsOf(w))[0].bulk, { start: false, stop: true });
});

test("an unconfigured current repo has neither bulk action", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  assert.deepEqual((await groupsOf(w))[0].bulk, { start: false, stop: false });
});

test("another repo: 全部停止 covers a run in any worktree, 全部啟動 needs a usable root and an idle command", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  assert.deepEqual((await groupsOf(w))[1].bulk, { start: true, stop: false });
  w.add(lab("shop", "5-web", "/wt/other"));
  assert.equal((await groupsOf(w))[1].bulk.stop, true);
  w.add(lab("shop", "5-web", "/work/shop"));
  assert.deepEqual((await groupsOf(w))[1].bulk, { start: false, stop: true });
});

test("全部啟動 is off when every idle command is already running in another worktree", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"], shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  labelled(w, "1-db");
  labelled(w, "2-web", { "runner.root": "/work/api-wt2", "runner.pid": "77" }, { pid: 77 });
  assert.deepEqual((await groupsOf(w))[0].bulk, { start: false, stop: true });
  w.add(lab("shop", "5-web", "/wt/other", { "runner.pid": "9" }, { pid: 9 }));
  assert.deepEqual((await groupsOf(w))[1].bulk, { start: false, stop: true });
});

test("the current repo's reconfigure action needs the plugin, like the pop-up's 「⋯」 does", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  const mine = async (pluginEnabled) => (await runner(w).list(ctx, { pluginEnabled })).groups[0].actions;
  assert.equal((await mine(true)).reconfigure, true);
  assert.equal((await mine(false)).reconfigure, false);
  assert.equal((await mine(undefined)).reconfigure, false);
});

test("another repo whose root is not found cannot start all", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["5-web"] } });
  assert.deepEqual((await groupsOf(w))[1].bulk, { start: false, stop: false });
});
