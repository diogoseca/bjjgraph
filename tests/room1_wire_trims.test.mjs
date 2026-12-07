// ROOM1 (v1.373.0) — three payload fields stopped being shipped and are rebuilt by the reader. Each test below
// compares the WHOLE decoded structure against a truth built on a path that never passes through the new encoding,
// plus a non-triviality floor, so an empty-on-both-sides result cannot pass (CLAUDE.md §6.6, an index-keyed join):
//
//   links     graph-data.json `linkRuns` -> ngWireLinks -> the [a, b] pairs. Truth: the committed layout's own
//             {source, target} links (source/quartz/static/globalGraphLayout.json, the emitter's INPUT) mapped
//             through the emitted node list by id, dropping what the emitter drops. Order included: the app's pair
//             split and the MDP mechanics both keep the first of a duplicate.
//   concepts  concepts.json rows -> ngWireConcepts -> `url` and `key`. Truth: the concept bodies in the content/
//             chunks, written from the emitter's own name-keyed dict, each carrying its `url`, `name` and `cat`.
//   aliases   pinned in tests/neural_dossier_content.test.mjs ("deferred aliases have exact site IDs…"), which
//             decodes format 2 with ngWireAliases and compares every site against the authored content files;
//             tests/neural_alias_search.test.mjs pins the app's own fetch path on a format-2 fixture.
//
// MUTANTS (v1.373.0), each red here unless named otherwise:
//   L1 ngWireLinks reads a run from its third slot -> "links:" red
//   C1 ngWireConcepts builds the key as cat|name -> "concepts:" red
//   A1 ngWireAliases drops the family's aka -> red in neural_dossier_content ("deferred aliases…")
// NOT COVERED here: the Python twin (scripts/_wire_links.py) is exercised by the emitter's own round trip and by the
// MDP corpus test (tests/mdp_data_corpus.test.mjs), which produces the mechanics from the emitted file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { ngWireConcepts, ngWireLinks } from "../neural/src/wire-keys.src.js";

const R = (p) => new URL("../" + p, import.meta.url);
const read = (p) => JSON.parse(readFileSync(R(p), "utf8"));
const DATA = "source/quartz/static/neural/";

test("links: graph-data.json ships runs, and they decode to exactly the layout's pairs, in order", () => {
  const wire = read(DATA + "graph-data.json");
  assert.equal(wire.links, undefined, "the file carries no `links` key (a reader that was not moved must fail, not misread)");
  assert.ok(Array.isArray(wire.linkRuns) && wire.linkRuns.length > 100, "linkRuns present and non-trivial");
  const idx = new Map(wire.nodes.map((n, i) => [n.id, i]));
  const truth = [];
  for (const l of read("source/quartz/static/globalGraphLayout.json").links) {
    const a = idx.get(l.source), b = idx.get(l.target);
    if (a === undefined || b === undefined || a === b) continue;
    truth.push([a, b]);
  }
  assert.ok(truth.length > 5000, `non-trivial truth: ${truth.length} pairs`);
  assert.deepEqual(ngWireLinks(wire), truth);
  assert.ok(wire.linkRuns.every((run, i) => run.length >= 2 && (i === 0 || wire.linkRuns[i - 1][0] !== run[0])),
    "every run is maximal: no two consecutive runs share a source");
  const older = { links: [[1, 2]] };
  assert.equal(ngWireLinks(older), older.links, "a wire that still carries `links` passes through as it is");
});

test("concepts: the index ships no url or key, and the rebuilt ones address every concept's own body", () => {
  const rows = read(DATA + "concepts.json").concepts;
  assert.ok(rows.every((c) => !("url" in c) && !("key" in c)), "url and key are not shipped");
  assert.equal(ngWireConcepts(rows), rows.length, "every row rebuilt");
  assert.ok(rows.length >= 80, `non-trivial: ${rows.length} concepts`);
  const bodies = new Map();
  const dir = DATA + "content/";
  if (existsSync(R(dir))) for (const f of readdirSync(R(dir)).filter((f) => f.endsWith(".json")))
    for (const [k, v] of Object.entries(read(dir + f))) bodies.set(k, v);
  let matched = 0;
  for (const c of rows) {
    const body = bodies.get(c.key);
    assert.ok(body, `${c.id}: a body is filed under the rebuilt key ${c.key}`);
    assert.deepEqual([body.url, body.name, body.cat], [c.url, c.name, c.cat], `${c.id}: the body's own url, name and cat`);
    matched++;
  }
  assert.equal(matched, rows.length);
  const fixture = [{ id: "Principles/X", name: "X", cat: "Principle", key: "Kept|Principle", url: "/kept" }];
  ngWireConcepts(fixture);
  assert.deepEqual([fixture[0].key, fixture[0].url], ["Kept|Principle", "/kept"], "a row that carries either keeps it");
});
