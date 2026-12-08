// The env window's writing side (env-window ticket 02): quoting a value, rewriting only the touched line, and saving files.
import test from "node:test";
import assert from "node:assert/strict";
import { parseEnvFile, quoteEnvValue, applyEnvEdits } from "../mods/runner/core.js";
import { makeWorld, SCRIPTS, runner } from "./fake-world.js";

const SHARED = `${SCRIPTS}/api/env`;
const envOf = (cmd) => `${SCRIPTS}/api/${cmd}/env`;

test("quoteEnvValue leaves plain values bare, single-quotes the rest, escapes single quotes and drops newlines", () => {
  assert.equal(quoteEnvValue("a_b.c/d:e,f@g%h+i-1"), "a_b.c/d:e,f@g%h+i-1");
  assert.equal(quoteEnvValue(""), "");
  assert.equal(quoteEnvValue("a b"), "'a b'");
  assert.equal(quoteEnvValue("it's"), "'it'\\''s'");
  assert.equal(quoteEnvValue("a\nb\r\nc"), "abc");
  assert.equal(quoteEnvValue("a\nb c"), "'ab c'");
});

test("a value with U+2028 or U+2029 is written without them, so the variable is still read back", () => {
  assert.equal(quoteEnvValue("a b c"), "abc");
  const next = applyEnvEdits("K=1\n", [{ line: 0, value: "x y" }]);
  assert.deepEqual(parseEnvFile(next).map((v) => [v.name, v.value]), [["K", "xy"]]);
});

test("applyEnvEdits does nothing to a line inside a multi-line value", () => {
  const text = "MSG='a\nFOO=bar\nb'\n";
  assert.equal(applyEnvEdits(text, [{ line: 1, value: "x y" }]), text);
});

test("applyEnvEdits changes only the touched line and keeps every other line, quote style and the final newline as is", () => {
  const text = "# note\nA='old val'\n\nexport X=1\nB=2\nsource ./x\nC=\"c c\"\n";
  assert.equal(applyEnvEdits(text, [{ line: 4, value: "9" }]), "# note\nA='old val'\n\nexport X=1\nB=9\nsource ./x\nC=\"c c\"\n");
  assert.equal(applyEnvEdits("A=1\nB=2", [{ line: 0, value: "" }]), "A=\nB=2", "no trailing newline stays absent");
  assert.equal(applyEnvEdits(text, [{ line: 1, value: "old val" }]), text, "an unchanged value leaves the line, even its quotes");
});

test("applyEnvEdits keeps a disabled variable disabled and round-trips tricky values", () => {
  assert.equal(applyEnvEdits("# A=1\n", [{ line: 0, value: "2" }]), "# A=2\n");
  for (const value of ["a b", "x#y", "$HOME", "it's", 'say "hi"', "`id`", "a\\b", "", "a;b"]) {
    const out = applyEnvEdits("A=1\n", [{ line: 0, value }]);
    assert.equal(parseEnvFile(out)[0].value, value, JSON.stringify(value));
  }
});

const saveWorld = () => {
  const w = makeWorld({ folders: { api: ["10-db"] } });
  w.texts[`${SCRIPTS}/api/name`] = "API Shop\n";
  w.texts[SHARED] = "PORT=1\n";
  w.texts[envOf("10-db")] = "DB=5432\n";
  return w;
};

test("saveEnvWindow writes only the files with a change, and nothing when there is no change", async () => {
  const w = saveWorld();
  const r = runner(w);
  const { sections } = await r.readEnvWindow("api");
  const writes = [];
  const orig = w.files.writeText;
  w.files.writeText = async (...a) => {
    writes.push(a[0]);
    return orig(...a);
  };
  assert.deepEqual(await r.saveEnvWindow(sections, []), { saved: [], stale: [] });
  assert.deepEqual(await r.saveEnvWindow(sections, [{ file: SHARED, line: 0, value: "1" }]), { saved: [], stale: [] });
  assert.deepEqual(writes, []);
  const res = await r.saveEnvWindow(sections, [{ file: envOf("10-db"), line: 0, value: "6000" }]);
  assert.deepEqual(res, { saved: ["10-db"], stale: [] });
  assert.deepEqual(writes, [envOf("10-db")]);
  assert.equal(w.texts[envOf("10-db")], "DB=6000\n");
  assert.equal(w.texts[SHARED], "PORT=1\n");
});

test("saveEnvWindow skips a file changed outside since it was read, names its section, and still writes the others", async () => {
  const w = saveWorld();
  const r = runner(w);
  const { sections } = await r.readEnvWindow("api");
  w.texts[SHARED] = "PORT=1\nEXTRA=1\n";
  const res = await r.saveEnvWindow(sections, [{ file: SHARED, line: 0, value: "2" }, { file: envOf("10-db"), line: 0, value: "7" }]);
  assert.deepEqual(res, { saved: ["10-db"], stale: ["API Shop共用"] });
  assert.equal(w.texts[SHARED], "PORT=1\nEXTRA=1\n");
  assert.equal(w.texts[envOf("10-db")], "DB=7\n");
});

test("saveEnvWindow passes on a write error when the file was not changed outside, instead of calling it stale", async () => {
  const w = saveWorld();
  const r = runner(w);
  const { sections } = await r.readEnvWindow("api");
  w.files.writeText = async () => {
    throw new Error("disk full");
  };
  await assert.rejects(r.saveEnvWindow(sections, [{ file: SHARED, line: 0, value: "2" }]), /disk full/);
  assert.equal(w.texts[SHARED], "PORT=1\n");
});

test("saveEnvWindow starts, stops and shows nothing", async () => {
  const w = saveWorld();
  const r = runner(w);
  const { sections } = await r.readEnvWindow("api");
  const before = w.calls.length;
  await r.saveEnvWindow(sections, [{ file: SHARED, line: 0, value: "2" }]);
  assert.equal(w.calls.length, before);
});

// Ticket 03: turning variables on and off.
test("applyEnvEdits enables a disabled variable and disables an enabled one, leaving every other line as is", () => {
  const text = "# why\n# A=1\nB=2\n# keep\nC='c c'\n";
  assert.equal(applyEnvEdits(text, [{ line: 1, value: "1", enabled: true }]), "# why\nA=1\nB=2\n# keep\nC='c c'\n");
  assert.equal(applyEnvEdits(text, [{ line: 2, value: "2", enabled: false }]), "# why\n# A=1\n# B=2\n# keep\nC='c c'\n");
  assert.equal(applyEnvEdits(text, [{ line: 4, value: "c c", enabled: false }]), "# why\n# A=1\nB=2\n# keep\n# C='c c'\n", "the original quoting stays when only the state changes");
});

test("applyEnvEdits writes the new value and the new state together, with the same quoting as ticket 02", () => {
  assert.equal(applyEnvEdits("# A=1\n", [{ line: 0, value: "a b", enabled: true }]), "A='a b'\n");
  assert.equal(applyEnvEdits("A=1\n", [{ line: 0, value: "it's", enabled: false }]), "# A='it'\\''s'\n");
});

test("applyEnvEdits keeps a disabled variable disabled when only the value changes", () => {
  assert.equal(applyEnvEdits("# A=1\n", [{ line: 0, value: "2", enabled: false }]), "# A=2\n");
  assert.equal(applyEnvEdits("# A=1\n", [{ line: 0, value: "2" }]), "# A=2\n");
});

test("enabled with an empty value is KEY=, which differs from a disabled variable", () => {
  const on = applyEnvEdits("# A=1\n", [{ line: 0, value: "", enabled: true }]);
  const off = applyEnvEdits("A=1\n", [{ line: 0, value: "", enabled: false }]);
  assert.equal(on, "A=\n");
  assert.equal(off, "# A=\n");
  assert.equal(parseEnvFile(on)[0].enabled, true);
  assert.equal(parseEnvFile(off)[0].enabled, false);
});

test("turning a variable off and on again keeps its value and its comment", () => {
  const text = "# the port\nPORT=8080\n";
  const off = applyEnvEdits(text, [{ line: 1, value: "8080", enabled: false }]);
  const back = applyEnvEdits(off, [{ line: 1, value: "8080", enabled: true }]);
  assert.equal(back, text);
  const v = parseEnvFile(off)[0];
  assert.deepEqual([v.value, v.comment, v.enabled], ["8080", ["the port"], false]);
});

test("saveEnvWindow writes a file when only a variable's state changed", async () => {
  const w = saveWorld();
  const r = runner(w);
  const { sections } = await r.readEnvWindow("api");
  const res = await r.saveEnvWindow(sections, [{ file: SHARED, line: 0, value: "1", enabled: false }]);
  assert.deepEqual(res, { saved: ["API Shop共用"], stale: [] });
  assert.equal(w.texts[SHARED], "# PORT=1\n");
});
