// The env window's reading side (env-window ticket 01): how an env file is read, which sections the window lists, and who gets the entry.
import test from "node:test";
import assert from "node:assert/strict";
import { parseEnvFile } from "../mods/runner/core.js";
import { makeWorld, SCRIPTS, ctx, runner, labelled } from "./fake-world.js";

const vars = (text) => parseEnvFile(text).map((v) => [v.name, v.value, v.enabled]);

test("parseEnvFile reads KEY=VALUE as a variable and a #-commented KEY=VALUE as a disabled one", () => {
  assert.deepEqual(vars("PORT=8080\n# DEBUG=1\n#TOKEN=x\n"), [["PORT", "8080", true], ["DEBUG", "1", false], ["TOKEN", "x", false]]);
});

test("parseEnvFile reads unquoted, single-quoted and plain double-quoted values as the literal without quotes", () => {
  assert.deepEqual(vars("A=plain\nB='a b;c $x'\nC=\"a b\"\nD=\nE=''\n"), [["A", "plain", true], ["B", "a b;c $x", true], ["C", "a b", true], ["D", "", true], ["E", "", true]]);
});

test("parseEnvFile leaves out export lines, expansions, trailing text, source and other lines it cannot read", () => {
  const text = ["export A=1", "B=$HOME", "C=`id`", 'D="a$b"', 'E="a\\b"', "F=1 # note", "G=1; H=2", "source ./x.sh", "I=a b", "J K=1", "  L=1", "OK=1", "'J=1"].join("\n");
  assert.deepEqual(vars(text), [["OK", "1", true]]);
});

test("parseEnvFile gives a variable the comment lines right above it, stopping at a blank or other line", () => {
  const text = "# far\n\n# first\n#   second\nA=1\n# DISABLED=0\nB=2\nX=1\n# note\n# KEY=VALUE\n# C=3\n";
  assert.deepEqual(parseEnvFile(text).map((v) => [v.name, v.comment]), [["A", ["first", "  second"]], ["DISABLED", []], ["B", []], ["X", []], ["KEY", ["note"]], ["C", []]]);
});

test("parseEnvFile lists a repeated name once per occurrence, in file order, and remembers each line", () => {
  const r = parseEnvFile("A=1\nB=2\nA=3\n");
  assert.deepEqual(r.map((v) => [v.name, v.value, v.line, v.raw]), [["A", "1", 0, "A=1"], ["B", "2", 1, "B=2"], ["A", "3", 2, "A=3"]]);
});

const SHARED = `${SCRIPTS}/api/env`;
const envOf = (cmd) => `${SCRIPTS}/api/${cmd}/env`;

test("readEnvWindow lists the repo's shared section first, then each command in list order, skipping files with no variable", async () => {
  const w = makeWorld({ folders: { api: ["10-db", "20-web", "30-job"] } });
  w.texts[`${SCRIPTS}/api/name`] = "API Shop\n";
  w.texts[SHARED] = "# shared port\nPORT=1\n";
  w.texts[envOf("20-web")] = "# only comments\n";
  w.texts[envOf("10-db")] = "# DB_PORT=5432\n";
  const r = await runner(w).readEnvWindow("api");
  assert.deepEqual(r.sections.map((s) => [s.title, s.file, s.variables.map((v) => [v.name, v.value, v.enabled, v.comment])]), [
    ["API Shop共用", SHARED, [["PORT", "1", true, ["shared port"]]]],
    ["10-db", envOf("10-db"), [["DB_PORT", "5432", false, []]]],
  ]);
  assert.equal(r.sections[0].text, "# shared port\nPORT=1\n", "the text read stays for the save to compare against");
});

test("readEnvWindow gives no sections when no file has a variable, and creates no file", async () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  const before = { ...w.texts };
  assert.deepEqual(await runner(w).readEnvWindow("api"), { sections: [] });
  assert.deepEqual(w.texts, before);
});

test("editEnv is offered for the current repo, other configured repos and a repo whose path is gone, not for an unconfigured running one", async () => {
  const w = makeWorld({ folders: { api: ["10-db"], shop: ["10-web"] } });
  w.texts[`${SCRIPTS}/shop/root`] = "/nowhere/shop\n";
  w.add({ labels: { "runner.repo": "ghost", "runner.command": "x", "runner.root": "/g" } });
  const groups = (await runner(w).list(ctx)).groups;
  assert.deepEqual(Object.fromEntries(groups.map((g) => [g.repo, g.actions.editEnv])), { api: true, shop: true, ghost: false });
});

test("editEnv is not offered for the current repo when only a removed run is left", async () => {
  const w = makeWorld({ folders: { api: [] } });
  labelled(w, "gone", { "runner.pid": "5" }, { pid: 5 });
  const g = (await runner(w).list(ctx)).groups.find((x) => x.repo === "api");
  assert.equal(g.actions.editEnv, false);
});

test("parseEnvFile leaves out the lines inside a multi-line quoted value, comment-looking ones too", () => {
  const text = "A=1\nMSG='line1\nFOO=bar\n# BAZ=1\nline3'\nB=2\nM2=\"x\nPORT=1\n\"\nC=3\n";
  assert.deepEqual(vars(text), [["A", "1", true], ["B", "2", true], ["C", "3", true]]);
});

test("parseEnvFile leaves out the line after a trailing backslash; an apostrophe in a comment opens nothing", () => {
  assert.deepEqual(vars("X=a\\\nFOO=bar\nY=1\n# don't\nW=3\n"), [["Y", "1", true], ["W", "3", true]]);
});
