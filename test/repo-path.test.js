// Side-panel ticket 02: the repo path (the `root` file, ADR 0006) and starting or stopping other repos from any space.
import test from "node:test";
import assert from "node:assert/strict";
import { makeWorld, SCRIPTS, ctx, runner, ENV_WRAP } from "./fake-world.js";

const lab = (repo, command, root, extra = {}, over = {}) => ({ labels: { "runner.repo": repo, "runner.command": command, "runner.root": root, ...extra }, ...over });
const ROOT_FILE = (repo) => `${SCRIPTS}/${repo}/root`;
const setRoot = (w, repo, root, exists = true) => { w.texts[ROOT_FILE(repo)] = `${root}\n`; if (exists) w.scripts.add(root); };
const shop = async (w, c = ctx, opts) => (await runner(w).list(c, opts)).groups.find((g) => g.repo === "shop");
const gitOut = (common, top) => `${common}\n${top}\n`;
const withMain = { ...ctx, mainRoot: "/work/api" };

// ---- writing the root file ----

test("a configured current repo writes its main worktree to `root` when the file is missing", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  await runner(w).list(withMain);
  assert.equal(w.texts[ROOT_FILE("api")], "/work/api\n");
});

test("the root file is rewritten when its content differs, and left alone when it is the same", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  w.texts[ROOT_FILE("api")] = "/old/api\n";
  await runner(w).list(withMain);
  assert.equal(w.texts[ROOT_FILE("api")], "/work/api\n");
  let writes = 0;
  const write = w.files.writeText;
  w.files.writeText = async (...a) => { writes++; return write(...a); };
  await runner(w).list(withMain);
  assert.equal(writes, 0);
});

test("no root file for a bare repo (no main worktree) or an unconfigured repo", async () => {
  const bare = makeWorld({ folders: { api: ["1-db"] } });
  await runner(bare).list({ ...ctx, mainRoot: null });
  assert.equal(bare.texts[ROOT_FILE("api")], undefined);
  const unconfigured = makeWorld({ folders: { shop: ["5-web"] } });
  await runner(unconfigured).list(withMain);
  assert.equal(unconfigured.texts[ROOT_FILE("api")], undefined);
});

// ---- starting from another repo's group ----

test("starting from another repo's group runs in the repo path", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  const g = await shop(w);
  assert.equal(g.root, "/work/shop");
  assert.equal(g.commands[0].actions.start, true);
  const r = await runner(w).start({ repo: "shop", root: g.root }, "5-web");
  assert.equal(r.ok, true);
  assert.equal(w.terminals.get(r.terminal).cwd, "/work/shop");
  assert.equal(w.terminals.get(r.terminal).labels["runner.root"], "/work/shop");
  assert.ok(w.terminals.get(r.terminal).argv.includes(ENV_WRAP));
});

test("another repo's group blocks a second start, and reports a worktree conflict with stop-then-start", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(w, "shop", "/work/shop");
  const away = w.add(lab("shop", "5-web", "/wt/shop-2", { "runner.pid": "9" }, { pid: 9 }));
  const g = await shop(w);
  assert.deepEqual(g.commands[0].conflict, { root: "/wt/shop-2", terminal: away.address });
  const r = runner(w);
  assert.equal((await r.start({ repo: "shop", root: g.root }, "5-web")).reason, "worktree-conflict");
  const swapped = await r.stopThenStart({ repo: "shop", root: g.root }, "5-web");
  assert.equal(swapped.ok, true);
  assert.equal(away.state, "finished");
  assert.equal(w.terminals.get(swapped.terminal).cwd, "/work/shop");
  assert.equal((await r.start({ repo: "shop", root: g.root }, "5-web")).reason, "already-running");
});

test("start all of another repo goes in command order and skips running ones", async () => {
  const w = makeWorld({ folders: { shop: ["1-db", "2-api", "3-web"] } });
  setRoot(w, "shop", "/work/shop");
  w.add(lab("shop", "2-api", "/work/shop", { "runner.pid": "9" }, { pid: 9 }));
  const results = await runner(w).startAll({ repo: "shop", root: "/work/shop" });
  assert.deepEqual(results.map((r) => [r.name, r.ok, r.skipped]), [["1-db", true, false], ["2-api", false, true], ["3-web", true, false]]);
  const cwds = [...w.terminals.values()].filter((t) => t.argv.includes(ENV_WRAP) && t.labels["runner.command"]).map((t) => `${t.labels["runner.command"]}@${t.cwd}`);
  assert.deepEqual(cwds, ["1-db@/work/shop", "3-web@/work/shop"]);
});

// ---- a stale or missing repo path ----

test("a root that no longer exists is worked out from an open space, without writing it back", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  setRoot(w, "shop", "/old/shop", false);
  w.gitAt["/work/shop/src"] = gitOut("/work/shop/.git", "/work/shop");
  const g = await shop(w, ctx, { folders: ["/nowhere", "/work/shop/src"] });
  assert.equal(g.root, "/work/shop");
  assert.equal(g.missingRoot, null);
  assert.equal(g.commands[0].actions.start, true);
  assert.equal(w.texts[ROOT_FILE("shop")], "/old/shop\n");
});

test("a missing root file is also worked out from an open space; a linked worktree gives its main worktree", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  w.gitAt["/wt/shop-2"] = gitOut("/work/shop/.git", "/wt/shop-2");
  const g = await shop(w, ctx, { folders: ["/wt/shop-2"] });
  assert.equal(g.root, "/work/shop");
});

test("a folder of another repo does not count as this repo", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  w.gitAt["/work/blog"] = gitOut("/work/blog/.git", "/work/blog");
  const g = await shop(w, ctx, { folders: ["/work/blog"] });
  assert.equal(g.root, null);
});

test("when no root can be found, starting is off with a hint carrying the old path; stop, output and folder stay", async () => {
  const w = makeWorld({ folders: { shop: ["5-web", "6-job"] } });
  setRoot(w, "shop", "/old/shop", false);
  const t = w.add(lab("shop", "6-job", "/old/shop"));
  const g = await shop(w, ctx, { folders: [] });
  assert.deepEqual(g.missingRoot, { path: "/old/shop" });
  assert.deepEqual(g.actions, { start: false, stop: true, viewOutput: true, openFolder: true, editEnv: false, reconfigure: false });
  assert.deepEqual(g.commands.map((c) => [c.name, c.status, c.actions.start, c.actions.stop]), [["5-web", "idle", false, false], ["6-job", "starting", false, true]]);
  assert.equal(g.commands[1].terminal, t.address);
  assert.equal((await runner(w).start({ repo: "shop", root: g.root }, "5-web")).ok, false);
  assert.equal((await runner(w).stop({ repo: "shop", root: "/old/shop" }, "6-job")).ok, true);
});

test("with no root file the hint has no path", async () => {
  const w = makeWorld({ folders: { shop: ["5-web"] } });
  assert.deepEqual((await shop(w)).missingRoot, { path: null });
});

// ---- stopping ----

test("stop all of another repo stops every worktree's runs in reverse command order", async () => {
  const w = makeWorld({ folders: { shop: ["1-db", "2-api", "3-web"] } });
  setRoot(w, "shop", "/work/shop");
  const a = w.add(lab("shop", "1-db", "/work/shop", { "runner.pid": "1" }, { pid: 1 }));
  const b = w.add(lab("shop", "3-web", "/wt/shop-2", { "runner.pid": "3" }, { pid: 3 }));
  const c = w.add(lab("shop", "2-api", "/work/shop", { "runner.pid": "2" }, { pid: 2 }));
  const results = await runner(w).stopAll({ repo: "shop", root: "/work/shop" }, { allWorktrees: true });
  assert.deepEqual(results.map((r) => [r.name, r.ok]), [["3-web", true], ["2-api", true], ["1-db", true]]);
  assert.deepEqual(w.stoppers.map((s) => [s.env.RUNNER_COMMAND, s.env.RUNNER_ROOT]), [["3-web", "/wt/shop-2"], ["2-api", "/work/shop"], ["1-db", "/work/shop"]]);
  assert.equal(w.stoppers[1].env.RUNNER_AFTER, b.address);
  assert.equal(w.stoppers[2].env.RUNNER_AFTER, c.address);
  for (const t of [a, b, c]) assert.equal(t.state, "finished");
});

test("another repo's stop all leaves every other repo's runs alone", async () => {
  const w = makeWorld({ folders: { api: ["1-db"], shop: ["1-db"] } });
  const theirs = w.add(lab("shop", "1-db", "/work/shop", { "runner.pid": "1" }, { pid: 1 }));
  const mine = w.add(lab("api", "1-db", "/work/api", { "runner.pid": "2" }, { pid: 2 }));
  const results = await runner(w).stopAll({ repo: "shop", root: "/work/shop" }, { allWorktrees: true });
  assert.deepEqual(results.map((r) => r.name), ["1-db"]);
  assert.equal(theirs.state, "finished");
  assert.equal(mine.state, "live");
});

test("the current repo's stop all still stops only this worktree", async () => {
  const w = makeWorld({ folders: { api: ["1-db", "2-web"] } });
  const mine = w.add(lab("api", "1-db", "/work/api", { "runner.pid": "1" }, { pid: 1 }));
  const theirs = w.add(lab("api", "2-web", "/wt/api-2", { "runner.pid": "2" }, { pid: 2 }));
  await runner(w).stopAll(ctx);
  assert.equal(mine.state, "finished");
  assert.equal(theirs.state, "live");
});

test("a root file that changed under the list does not break it", async () => {
  const w = makeWorld({ folders: { api: ["1-db"] } });
  w.texts[ROOT_FILE("api")] = "/old/api\n";
  // another list rewrites the file between this one's read and write
  const read = w.files.readText;
  w.files.readText = async (path) => {
    const text = await read(path);
    if (path === ROOT_FILE("api")) w.texts[path] = "/other/api\n";
    return text;
  };
  const view = await runner(w).list(withMain);
  assert.equal(view.groups[0].repo, "api");
});
