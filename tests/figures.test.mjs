// A FIGURE IN THE BALL YOU STAND ON (v1.441.0): which store is asked, how its list is read, what is asked for and when, what is given back, and how a turn goes. The
// real app on the real graph with a recording context (as tests/place_view.test.mjs has it), a store that lives in this file, and a clock of its own. Under a real hand,
// with real pictures: e2e/journeys/figures.spec.ts.
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)), at = (f, env) => process.env[env] ? resolve(process.env[env]) : resolve(HERE, "../neural/src/" + f);
const { figuresAt, NG_FIGURES } = await import(pathToFileURL(at("figures-store.src.js", "FIGURES_STORE_FILE")));
const FILE = pathToFileURL(at("figures.src.js", "FIGURES_FILE")).href, { readList, pickSize, between, dragged, paced, NG_FIGURE_HALF, NG_FIGURE_ROUND } = await import(FILE);
const MANIFEST = JSON.parse(readFileSync(resolve(HERE, "../e2e/fixtures/figures/manifest.json"), "utf8")), BASE = "https://store.example/f/";

test("THE ADDRESS: empty is silent, and no link can name a foreign store", () => {
  const page = "https://bjjgraph.org/Positions/Mount/Top", own = "https://figures.example/v1/", ask = (word, p = page) => p + "?figures=" + encodeURIComponent(word);
  assert.equal(NG_FIGURES, "", "EMPTY: the constant, until the store stands");
  assert.equal(figuresAt(page), "", "no address, no store"); assert.equal(figuresAt(page, own), own); assert.equal(figuresAt(page, own.slice(0, -1)), own, "a folder ends with a stroke");
  // refused: as if the word were not there
  const foreign = ["https://evil.example/f/", "http://localhost:9000/", "http://127.0.0.1:9000/", "//evil.example/", "https://bjjgraph.org.evil.example/", "https://bjjgraph.org@evil.example/", "https://evil.example/?bjjgraph.org", "https://dev.bjjgraph.org/", "data:application/json,{}", "javascript:0", "blob:https://bjjgraph.org/1", "on", "/static/"];
  for (const w of foreign) { assert.equal(figuresAt(ask(w), ""), "", "REFUSED: " + w); assert.equal(figuresAt(ask(w), own), own, "REFUSED, and the store stays: " + w); }
  for (const w of ["http://figures.example/v1/", "https://figures.example:444/", "https://a.figures.example/"]) assert.equal(figuresAt(ask(w), own), own, "another origin than the constant's: " + w);
  // taken
  assert.equal(figuresAt(ask("https://figures.example/v2"), own), "https://figures.example/v2/", "another folder of the constant's own host");
  assert.equal(figuresAt(ask("http://box:9300/f?x=1#y", "http://box:9214/Positions/Mount/Top")), "http://box:9300/f/", "the machine the page comes from, any port");
  assert.equal(figuresAt(ask("http://localhost:8133/f/", "http://localhost:8133/")), "http://localhost:8133/f/");
  for (const p of ["about:blank?figures=about:blank", "not an address", "data:text/html,x?figures=data:x"]) assert.equal(figuresAt(p, ""), "", p);
});

test("THE LIST: the store's own reads whole, a broken place is left out, a broken list is none", () => {
  const m = readList(MANIFEST, BASE), top = m.get("Positions/Example-Place/Top"); assert.equal(m.size, 2);
  assert.deepEqual([top.sides, top.columns, top.sizes.map((s) => s.size)], [120, 12, [128, 144]]); assert.equal(top.sizes[1].ring, BASE + "stand-in/stand-in-144-120.webp");
  const good = MANIFEST.places["Positions/Example-Place/Top"], one = (p) => readList({ version: 1, places: { good, bad: { ...good, ...p } } }, BASE), size = good.sizes[0];
  const bad = { "no sides": { sides: undefined }, "half a side": { sides: 1.5 }, "no column": { columns: 0 }, "more columns than sides": { columns: 121 }, "no size": { sizes: [] }, "sizes that are none": { sizes: 3 }, "a size that is none": { sizes: [{ ...size, size: "128" }] },
    "a file on another host": { sizes: [{ ...size, still: "https://evil.example/x.webp" }] }, "a file above the folder": { sizes: [{ ...size, ring: "../x.webp" }] }, "a file that is none": { sizes: [{ ...size, still: undefined }] }, "a ring of 64 MB": { sizes: [{ ...size, size: 400 }] } };
  for (const [what, p] of Object.entries(bad)) assert.deepEqual([...one(p).keys()], ["good"], what.toUpperCase() + " is left out, the other stays");
  for (const j of [null, {}, [], "x", { version: 2, places: {} }, { version: 1 }, { version: 1, places: null }]) assert.throws(() => readList(j, BASE), "no list: " + JSON.stringify(j));
  assert.equal(pickSize(top.sizes, 128).size, 128); assert.equal(pickSize(top.sizes, 129).size, 144); assert.equal(pickSize(top.sizes, 72).size, 128); assert.equal(pickSize(top.sizes, 400).size, 144, "the largest there is");
});

test("A TURN: between two sides, across the last one, by a drag, and back to its own pace", () => {
  assert.deepEqual(between(3.25, 120), { i: 3, j: 4, f: 0.25 }); assert.deepEqual(between(119.5, 120), { i: 119, j: 0, f: 0.5 }); assert.deepEqual(between(-1, 120), { i: 119, j: 0, f: 0 }); assert.deepEqual(between(120, 120), { i: 0, j: 1, f: 0 });
  for (const t of [-1e-17, -120, 240]) { const { i, f } = between(t, 120); assert.ok(i >= 0 && i < 120 && f >= 0 && f < 1, String(t)); }
  assert.equal(dragged(64, 64, 120), 60, "as wide as the ball: half a round"); assert.equal(dragged(-32, 64, 120), -30);
  const own = 120 / NG_FIGURE_ROUND; assert.equal(own, 6, "a round in twenty seconds");
  let v = 60; const way = []; for (let i = 0; i < 180; i++) way.push(v = paced(v, own, 1 / 60)); assert.ok(way[6] > 40, "it runs on"); assert.ok(way[59] < 15, "a little"); assert.ok(Math.abs(way[179] - own) < 0.2, "and has its own pace again"); assert.ok(way.every((q, i) => !i || q < way[i - 1]), "without a jolt");
});
