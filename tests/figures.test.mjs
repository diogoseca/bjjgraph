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

// ───── the real app, with a store of this file's own and a clock that only `frames` moves ─────
const WIRE = readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8");
const src = readFileSync(process.env.FIGURES_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
const { installPlaceView } = await import(pathToFileURL(at("place-view.src.js", "PLACE_VIEW_FILE")));
const later = setImmediate, settle = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => later(r)); };
const context = (log) => { const no = () => {}, g = { addColorStop: no }, t = { createLinearGradient: () => g, createRadialGradient: (...a) => (log?.push(["glow", ...a]), g), measureText: (s) => { const px = +/([\d.]+)px/.exec(t.font || "")?.[1] || 12, w = String(s).length * px * 0.55; return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, actualBoundingBoxAscent: px * 0.74, actualBoundingBoxDescent: px * 0.22 }; } };
  return new Proxy(t, { get: (o, k) => k in o ? o[k] : typeof k === "string" && log ? (...a) => void log.push([k, ...a]) : no, set: (o, k, v) => { o[k] = v; if (log && /Style|Width|Alpha|Operation/.test(k)) log.push([k, typeof v === "string" || typeof v === "number" ? v : "a gradient"]); return true; } }); };
const clock = { t: 0, q: [], raf: [], id: 0 }; let world;
class Page extends EventTarget { hidden = false; createElement() { return world.small = canvas(world.ink); } elementFromPoint(x, y) { return world.over(x, y) || world.app.canvas; } }
const canvas = (log) => { const g = context(log); return { style: {}, width: 0, height: 0, setAttribute() {}, getContext: () => g, after(el) { this.next = el; }, remove() { this.gone = true; }, getBoundingClientRect: () => ({ left: 0, top: 0 }) }; };
Object.assign(globalThis, { window: new EventTarget(), document: new Page(), cancelAnimationFrame: (i) => { clock.raf = clock.raf.filter((r) => r.i !== i); }, requestAnimationFrame: (f) => { clock.raf.push({ f, i: ++clock.id }); return clock.id; }, clearTimeout: (i) => { clock.q = clock.q.filter((r) => r.i !== i); }, setTimeout: (f, ms = 0) => { clock.q.push({ f, at: clock.t + ms, i: ++clock.id }); return clock.id; } });
window.requestIdleCallback = (f) => setTimeout(f, 50); performance.now = () => clock.t;
globalThis.fetch = async (url, o) => { url = String(url); world.asked.push(url.replace(BASE, "")); world.how.push(o); const a = await world.answer(url.replace(BASE, ""), o.signal); if (o.signal?.aborted) throw new DOMException("gone", "AbortError"); return a; };
globalThis.createImageBitmap = async (b) => { await world.opens; if (!b.w) throw new Error("no picture"); const p = { width: b.w, height: b.h, of: b.of, close() { assert.ok(!this.shut, "closed once"); this.shut = true; world.open.delete(this); } }; world.open.add(p); world.most = Math.max(world.most, [...world.open].filter((q) => q.width > 200).length); return p; };
const PLACES = ["Positions/Mount/Top", "Positions/Mount/Bottom", "Positions/Closed-Guard/Bottom"], LIST = { version: 1, places: Object.fromEntries(PLACES.map((k) => [k, MANIFEST.places["Positions/Example-Place/Top"]])) };
const good = async (f) => f === "manifest.json" ? { ok: true, json: async () => LIST } : (() => { const s = +/in-(\d+)/.exec(f)[1], ring = /-120\./.test(f); return { ok: true, blob: async () => ({ of: f, w: ring ? 12 * s : s, h: ring ? 10 * s : s }) }; })();
let graph, visit = 0;
/** the app at rest on its graph, the figures' file in it, in a visit of its own (`FILE?n`: the list is kept by the file) */
async function app({ size = [390, 691], install = true, less = false, answer = good, log } = {}) {
  const [W, H] = size, a = new Component({}); graph ||= (() => { const g = new Component({}); g._giMode = "nogi"; g.settings = {}; g.props = {}; g.get = (_k, f) => f; g.ingest(JSON.parse(WIRE)); return g; })();
  Object.assign(a, graph, { nodes: graph.nodes.map((n) => ({ ...n })), W, H, dpr: 2, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => world.less, requestFrame(w) { world.woke.push(w); }, _hides: () => true, _giMode: "nogi",
    ctx: context(log), _measCtx: context(), alpha: 1, now: 10, startTime: 0, focusIdx: -1, currentPos: null, playerRole: "top", paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [], _mdt: 1 / 60, _optionCards: [], _fr: {}, _dueT: Infinity, _firstHandDone: true, canvas: canvas(), _cancelGraphInput() { world.let++; }, _mapDown(e) { world.back.push(e); } });
  a.wrapRef = { current: { clientWidth: W, clientHeight: H, style: {}, setPointerCapture() {}, querySelector: () => null, contains: () => false } }; a.cam = { cx: a.gcx, cy: a.gcy, vw: a.graphW }; a._liftNow();
  world = { app: a, asked: [], how: [], woke: [], ink: [], open: new Set(), most: 0, answer, less, over: () => null, let: 0, back: [], opens: null }; clock.t = 1e4; clock.q = []; clock.raf = []; window.dispatchEvent(new Event("none"));
  const b = a._readerBand().bottom; a.over = [{ l: 0, t: b, r: W, b: H, el: {} }]; a._nameBlocks = () => ({ blocks: world.small ? [...a.over, { l: 1, r: 2, t: 1, b: 2, el: world.small }] : a.over, l: 0, r: W, b: H, v: "" });
  installPlaceView(a); if (install) { const m = await import(FILE + "?" + ++visit); m.installFigures(a, BASE); } return a;
}
const node = (a, key) => a.nodes.find((n) => a._nodeUrlPath(n.idx) === "/" + key);
/** stand on a place, the camera where the app wants it */
const stand = (a, key) => { const n = node(a, key); assert.ok(n, "premise: " + key); Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, playerRole: n.role, optionIdxs: [...new Set((a._dealtOpts(n.idx, n.role) || []).map((o) => o.idx))], _nm: null, _camPrev: null }); for (let i = 0; i < 2; i++) { Object.assign(a.cam, a.rollCamTarget(a.pairMid(n), false, n.idx)); a._liftNow(); } return n; };
/** `s` seconds: the map's frames (`map` false: it sleeps, and only the small canvas's own clock runs), and every answer that came */
async function run(a, s, map = true, fps = 60) { for (const end = clock.t + s * 1000; clock.t < end - 1e-6;) { clock.t += 1000 / fps; for (const q of clock.q.filter((q) => q.at <= clock.t)) { clock.q = clock.q.filter((r) => r !== q); q.f(); } const now = clock.raf; clock.raf = []; for (const r of now) r.f(clock.t); if (map) { a.now = clock.t / 1000; a._lv = null; a.draw(); } await settle(); } }
const press = (type, x, y, o = {}) => { const e = Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, pointerType: "touch", ...o }); let heard = true; e.stopPropagation = () => { heard = false; }; window.dispatchEvent(e); return heard; };
const where = (a, n) => { const k = a.W / a.cam.vw; return [(n.x - a.cam.cx) * k + a.W / 2, (a._LY(n) - a.cam.cy) * k + a.H / 2]; };
const LISTED = "manifest.json", STILL = "stand-in/stand-in-128.webp", RING = "stand-in/stand-in-128-120.webp";

test("NOTHING IS ASKED FOR before a place is opened, nor for any other node; then the list, the still and the ring, one after the other", async () => {
  const a = await app(); await run(a, 3); assert.deepEqual(world.asked, [], "THE WHOLE MAP asks for nothing");
  const t = a.nodes.find((n) => n.ty === "transitions" && a.rsAllowsIdx(n.idx)); a.focusIdx = t.idx; await run(a, 2); assert.deepEqual(world.asked, [], "A MOVE asks for nothing");
  const n = stand(a, PLACES[0]); a._afterStory = () => {}; await run(a, 2); assert.deepEqual(world.asked, [], "UNDER A STORY nothing"); a._afterStory = null;
  for (let i = 0; i < 90; i++) { a.cam.cx += 0.5; await run(a, 1 / 60); } assert.deepEqual(world.asked, [], "WHILE THE CAMERA MOVES nothing"); stand(a, PLACES[0]);
  await run(a, 0.4); assert.deepEqual(world.asked, [], "nor as it comes to rest"); await run(a, 0.3); assert.deepEqual(world.asked.slice(0, 2), [LISTED, STILL]); assert.ok(!world.asked.includes(RING), "THE RING WAITS for the ball that grows"); await run(a, 1);
  assert.deepEqual(world.asked, [LISTED, STILL, RING]); assert.ok(a._figure.ring && a._figure.grow === 1); assert.ok(world.how.every((h) => h.priority === "low" && h.credentials === "omit" && h.redirect === "error"), "what matters least, without a name, and to no other address");
  await run(a, 3); assert.equal(world.asked.length, 3, "ONCE"); stand(a, PLACES[2]); await run(a, 2); assert.deepEqual(world.asked.slice(3), [STILL, RING], "THE LIST once a visit"); assert.equal(n.r, graph.nodes[n.idx].r, "what was lent is given back");
});
