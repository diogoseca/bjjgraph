// THE APP'S OWN COPY OF THE GRAPH SAYS NOTHING TWICE (v1.438.1). static/neural/graph-data.json is what it always was, at its address: the scripts,
// the solver, the digest and every app of before read it. Beside it, in app/ under the same last name, stands the LEAN file the app of now asks
// for: where a strength's second side is the exact opposite of the first (every technique) one number is said, under a NEW key, `sa`, and
// `ngWireStrength` makes the pair in `ingest`; and a whole number is written 40, never 40.0. It is made from the full file's own text in the step
// that writes that one, and scripts/check_lean_graph.mjs builds the full one again from it, node by node, in every CI and both deploys.
// THREE THINGS THAT MAY NOT BECOME ONE ANOTHER: a strength of nothing (0), one that is null, and none at all. A node without one gets none here:
// the app then guesses by the name (`dominance`), as it always did, so a strength lost on the way would read as a believable colour.
// TWO FILES, TWO HASHES: the app compares the hash of what it fetched with the file its sums were made from, so the build binds both; the full
// one stays the identity. The address, the way back to the full one, and the study's own reading: tests/game_value_graph.test.mjs and
// tests/game_study_sources.test.mjs; that an ordinary start never asks for the full one: e2e/journeys/lean-graph.spec.ts.
// MUTANTS, each red here: the reader turns no sign, takes a null for a zero, writes over a pair that is there, or does nothing; the emitter
// shortens a pair that is no opposite, or leaves -0; the numbers keep their .0; `ingest` does not call the reader, or calls it after the split; the
// gate passes a missing copy, an older one, one with a node changed, one with nothing said once; a hand's sum knows one hash alone; the gate's step
// taken out of ci-validate.yml, softened, given a condition, or set before the file is written (the other workflows: scripts/check_build_chains.py).
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import * as W from "../neural/src/wire-keys.src.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), DATA = "source/quartz/static/neural/", read = (p) => readFileSync(join(ROOT, p), "utf8");
const full = read(DATA + "graph-data.json"), text = read(DATA + "app/graph-data.json"), wire = () => JSON.parse(text);
const whole = new Map(JSON.parse(full).nodes.map((n) => [n.id, n])), plain = (v) => JSON.parse(JSON.stringify(v));   // (the full file says -0 in three places, two strengths and a height on the map; JSON has one zero)
const py = (code, input) => JSON.parse(execFileSync("python3", ["-B", "-c", `import sys, json\nsys.path.insert(0, "scripts")\n${code}`], { cwd: new URL("..", import.meta.url), input: JSON.stringify(input), encoding: "utf8", maxBuffer: 1 << 28 }));

test("the full file is what it was; the lean one says a strength once where the other side is its opposite, and gives every node its own pair back", () => {
  assert.ok([...whole.values()].every((n) => !("sa" in n) && Array.isArray(n.s)), "the full file says every pair in full, and never the new key");
  const nodes = wire().nodes, short = nodes.filter((n) => "sa" in n), long = nodes.filter((n) => "s" in n);
  assert.equal(short.length + long.length, nodes.length, "every node says its strength in one of the two ways"); assert.ok(!short.some((n) => "s" in n), "and none in both");
  assert.ok(short.length > 1200 && long.length > 100, `both ways are there: ${short.length} once, ${long.length} as a pair`);
  assert.ok(!long.some((n) => n.s[1] === 0 - n.s[0]), "a pair of opposites is never written out");
  assert.equal(W.ngWireStrength(nodes), short.length, "the reader says how many it made");
  let same = 0; for (const n of nodes) { assert.deepEqual(plain(n), plain(whole.get(n.id)), n.id); assert.ok(!("sa" in n)); same++; }
  assert.equal(same, whole.size); assert.ok(same > 1400, `${same} compared`);
});

test("a strength of nothing, a null and none at all stay three things, and a pair that is there is left alone", () => {
  const rows = [{ sa: 0.25 }, { sa: -0.25 }, { sa: 0 }, { sa: null }, {}, { s: null }, { s: [0.1, -0.4] }, { s: [0.5, -0.5] }, { s: [0, -0.468], sa: 9 }, { sa: "0.2" }, null];
  assert.equal(W.ngWireStrength(rows), 3);
  assert.deepStrictEqual(rows.slice(0, 3).map((n) => n.s), [[0.25, -0.25], [-0.25, 0.25], [0, 0]], "no minus nothing among them");
  assert.deepStrictEqual(rows.slice(3, 6).map((n) => n.s), [undefined, undefined, null]); assert.deepStrictEqual(rows.slice(6, 9).map((n) => n.s), [[0.1, -0.4], [0.5, -0.5], [0, -0.468]]);
  assert.equal(rows[9].s, undefined, "a word is no number"); assert.equal(W.ngWireStrength(undefined), 0);
});

test("the emitter shortens the exact opposite alone, and its two readers give the same", () => {
  const nodes = [{ id: "a", s: [0.5, -0.5] }, { id: "b", s: [0.5, -0.4] }, { id: "c", s: [-0.7, 0.7], t: "40.0" }, { id: "d", s: [0, 0] }, { id: "e", s: null }, { id: "f" }, { id: "g", s: [0.3] }, { id: "h", s: [0.1, 0.1] }, { id: "i", ok: true, s: [-1, 1] }];
  const got = py(`from _wire_links import with_strength_once, with_strength_pairs, whole_numbers
wire = json.load(sys.stdin); wire["nodes"][3]["s"] = [-0.0, 0.0]; before = json.dumps(wire); once = with_strength_once(wire); back = with_strength_pairs(whole_numbers(once))
print(json.dumps({"once": whole_numbers(once), "text": json.dumps(whole_numbers({"n": once["nodes"], "x": [40.0, -0.0, 0.1, True, None, "40.0", 1e300]})), "back": back["nodes"], "untouched": json.dumps(wire) == before, "old": with_strength_pairs(wire)["nodes"] == wire["nodes"]}))`, { nodes });
  assert.deepEqual(got.once.nodes, [{ id: "a", sa: 0.5 }, { id: "b", s: [0.5, -0.4] }, { id: "c", sa: -0.7, t: "40.0" }, { id: "d", sa: 0 }, { id: "e", s: null }, { id: "f" }, { id: "g", s: [0.3] }, { id: "h", s: [0.1, 0.1] }, { id: "i", ok: true, sa: -1 }]);
  assert.match(got.text, /"x": \[40, 0, 0\.1, true, null, "40\.0", 1e\+300\]/); assert.ok(got.untouched, "the graph in memory keeps its pairs and its numbers"); assert.ok(got.old, "a file of before passes as it is");
  const js = structuredClone(got.once.nodes); W.ngWireStrength(js); assert.deepEqual(js, got.back); assert.deepEqual(got.back, nodes);
});

test("a whole number is written whole: no .0 in the file, and no minus nothing", () => {
  const nums = text.match(/(?<=[[:,])-?\d[\d.eE+-]*(?=[\],}])/g); assert.ok(nums.length > 20000, `${nums.length} numbers read`);
  assert.deepEqual(nums.filter((n) => /\.0+$/.test(n) || /^-0(\.0*)?$/.test(n)), []);
});

test("the app takes the lean file and the full one to the same nodes", () => {
  const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${read("neural/src/app.src.jsx")}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
  const boot = (data) => { const a = Object.create(Component.prototype); Object.assign(a, { settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, d) => d, set() {} }); a.ingest(data); return a.nodes; };
  const now = boot(wire()), then = boot(JSON.parse(full)); assert.ok(now.length > 2800, `${now.length} nodes`);
  const say = (n) => JSON.stringify([n.id, n.s, n.dom, n.col]);   // node by node: one assertion over all of them works out its message for minutes
  assert.equal(now.length, then.length); now.forEach((n, i) => assert.equal(say(n), say(then[i]))); assert.ok(now.every((n) => Array.isArray(n.s)), "each with its strength");
});

test("the hand's sum takes the graph under either of its two hashes, and under no other", () => {
  // (that the BUILT file carries both is lean-graph.spec.ts's, in a browser: this suite runs where no bundle is built)
  const sha = (t) => createHash("sha256").update(t).digest("hex");
  const src = read("neural/src/hand-odds.src.js"), line = /const file = \(\) => \{.*?\};/.exec(src)[0];
  const file = new Function("app", "graph", `${line} return file();`), of = (status, hash) => file({ _gameValueGraph: { status, hash } }, `${sha(full)} ${sha(text)}`);
  assert.deepEqual([of("verified", sha(full)), of("verified", sha(text)), of("verified", "0".repeat(64)), of("unavailable", null), of("pending", null)], [true, true, false, false, null]);
});

test("the gate builds the full file again from every copy of the lean one, and says no to a missing, an older, a changed and an unshortened one", (t) => {
  const root = mkdtempSync(join(tmpdir(), "lean-graph-")); t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (p, v) => { mkdirSync(join(root, p, ".."), { recursive: true }); writeFileSync(join(root, p), v); }, copies = [DATA + "app/graph-data.json", "neural/dist/graph-data.json"];
  const good = () => { put(DATA + "graph-data.json", full); copies.forEach((c) => put(c, text)); }; for (const f of ["neural/src/wire-keys.src.js", "neural/build/lean-graph.mjs", "scripts/check_lean_graph.mjs"]) put(f, read(f));
  const run = (...args) => { const r = spawnSync("node", [join(root, "scripts/check_lean_graph.mjs"), ...args], { encoding: "utf8" }); return [r.status, r.stdout + r.stderr]; };
  good(); const [ok, said] = run(); assert.equal(ok, 0, said); assert.match(said, /2 cop(y|ies).*1431 nodes.*1298 pairs/, "it says what it compared");
  const red = (why, change, args = []) => { good(); change(); const [code, out] = run(...args); assert.equal(code, 1, `${why}: ${out}`); assert.match(out, /graph-data\.json/); };
  for (const c of copies) red(`missing: ${c}`, () => rmSync(join(root, c)));
  const older = JSON.parse(full); older.nodes[7].t = "Another name"; red("older: the full file has moved on", () => put(DATA + "graph-data.json", JSON.stringify(older)));
  const one = wire(); one.nodes.find((n) => "sa" in n).sa += 0.001; red("one strength moved", () => put(copies[0], JSON.stringify(one)));
  const gone = wire(); gone.nodes.pop(); red("one node gone", () => put(copies[0], JSON.stringify(gone)));
  const more = wire(); more.nodes.push({ ...more.nodes[0], id: "One/More" }); red("one node too many", () => put(copies[0], JSON.stringify(more)));
  const tab = wire(); tab.toTab = tab.toTab.slice(1); red("something beside the nodes", () => put(copies[0], JSON.stringify(tab)));
  red("nothing said once", () => copies.forEach((c) => put(c, full))); red("no built site", () => {}, ["--built"]);
  good(); put("source/public/static/neural/graph-data.json", full); put("source/public/static/neural/app/graph-data.json", text); assert.equal(run("--built")[0], 0, run("--built")[1]);
});

/** the lines of a workflow's step, its name and all it says, comments left out; `at`: where it stands among the steps */
const step = (yml, name) => { const all = yml.split(/\n(?= {6}- )/).slice(1), at = all.findIndex((s) => s.startsWith("      - name: " + name + "\n")); return { at, lines: (all[at] || "").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#")) }; };
test("ci-validate runs the gate, as a step of its own that nothing softens, once both files are written", () => {
  const yml = read(".github/workflows/ci-validate.yml"), name = "The lean graph gives the full one back", emit = step(yml, "Emit the neural payload (input to the unit suites and the MC gate)"), gate = step(yml, name);
  assert.ok(emit.at > 0, "premise: the step that writes them"); assert.deepEqual(gate.lines, ["- name: " + name, "run: node scripts/check_lean_graph.mjs"]); assert.ok(gate.at > emit.at, "after it");
});
