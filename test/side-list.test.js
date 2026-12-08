// Side-panel ticket 04: the list as a side-panel block: which group is open when the current repo changes, and what 編輯環境變數 does.
import test from "node:test";
import assert from "node:assert/strict";
import { createGroupFolds } from "../mods/runner/core.js";
import { makeWorld, ctx, runner } from "./fake-world.js";

// A stand-in for shared("runner.collapsed"): the saved list of collapsed repo ids.
const store = (initial) => {
  const s = { value: initial, read: () => s.value, write: (v) => { s.value = v; } };
  return s;
};

test("a repo that becomes the current repo is open and the old one goes back to the saved record", () => {
  const s = store(["api", "shop"]);
  const folds = createGroupFolds(s);
  folds.setCurrent("api");
  assert.equal(folds.isOpen("api"), true, "recorded as collapsed, but current repos open");
  assert.equal(folds.isOpen("shop"), false);
  folds.setCurrent("shop");
  assert.equal(folds.isOpen("shop"), true);
  assert.equal(folds.isOpen("api"), false, "back to the record");
  assert.deepEqual(s.value, ["api", "shop"], "becoming current writes nothing");
});

test("a current repo the user folded opens again the next time it becomes the current repo", () => {
  const s = store([]);
  const folds = createGroupFolds(s);
  folds.setCurrent("api");
  folds.toggle("api");
  assert.equal(folds.isOpen("api"), false);
  folds.setCurrent("api");
  assert.equal(folds.isOpen("api"), false, "same repo: the list was only read again");
  folds.setCurrent("shop");
  folds.setCurrent("api");
  assert.equal(folds.isOpen("api"), true);
  assert.deepEqual(s.value, [], "folding the current repo is not recorded");
});

test("another repo's fold is recorded, and a repo with no record is open", () => {
  const s = store(undefined);
  const folds = createGroupFolds(s);
  folds.setCurrent("api");
  assert.equal(folds.isOpen("shop"), true);
  folds.toggle("shop");
  assert.deepEqual(s.value, ["shop"]);
  assert.equal(folds.isOpen("shop"), false);
  folds.toggle("shop");
  assert.deepEqual(s.value, []);
});

test("with no current repo every group follows the record", () => {
  const folds = createGroupFolds(store(["shop"]));
  folds.setCurrent("api");
  folds.setCurrent(null);
  assert.equal(folds.isOpen("api"), true);
  assert.equal(folds.isOpen("shop"), false);
});

const space = { id: "s1", tabs: [] };

test("editEnv in the pop-up list asks for the list to close; in the side panel it does not", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const popup = await runner(w).editEnv(ctx, { space, panes: [] });
  const side = await runner(w).editEnv(ctx, { space, panes: [], side: true });
  assert.equal(popup.closeList, true);
  assert.equal(side.closeList, false);
  assert.deepEqual(side.actions, popup.actions, "the editor's tab opens the same way");
  assert.equal(side.ok, true);
});

test("editEnv hands the keyboard to the editor's tab: its Herdr commands do not ask to stay in the background", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const r = await runner(w).editEnv(ctx, { space, panes: [], side: true });
  assert.ok(r.actions.every((a) => a.args.focus !== false));
});
