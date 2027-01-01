// A FIGURE IN THE BALL YOU STAND ON (v1.441.0): which store is asked, how its list is read, what is asked for and when, what is given back, and how a turn goes. The
// real app on the real graph with a recording context (as tests/place_view.test.mjs has it), a store that lives in this file, and a clock of its own. Under a real hand,
// with real pictures: e2e/journeys/figures.spec.ts.
// MUTANTS of the source, each run through FIGURES_FILE, FIGURES_STORE_FILE or PLACE_VIEW_FILE: tests/artifacts/figures_mutants.mjs, one row a claim, each red by its test's name.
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
  const a = await app(); await run(a, 3, true, 20); assert.deepEqual(world.asked, [], "THE WHOLE MAP asks for nothing");
  const t = a.nodes.find((n) => n.ty === "transitions" && a.rsAllowsIdx(n.idx)); a.focusIdx = t.idx; await run(a, 2, true, 20); assert.deepEqual(world.asked, [], "A MOVE asks for nothing");
  const n = stand(a, PLACES[0]); a._afterStory = () => {}; await run(a, 2, true, 20); assert.deepEqual(world.asked, [], "UNDER A STORY nothing"); a._afterStory = null;
  for (let i = 0; i < 30; i++) { a.cam.cx += 0.5; await run(a, 1 / 20, true, 20); } assert.deepEqual(world.asked, [], "WHILE THE CAMERA MOVES nothing"); stand(a, PLACES[0]);
  await run(a, 0.4); assert.deepEqual(world.asked, [], "nor as it comes to rest"); await run(a, 0.3); assert.deepEqual(world.asked.slice(0, 2), [LISTED, STILL]); assert.ok(!world.asked.includes(RING), "THE RING WAITS for the ball that grows"); await run(a, 1, true, 20);
  assert.deepEqual(world.asked, [LISTED, STILL, RING]); assert.ok(a._figure.ring && a._figure.grow === 1); assert.ok(world.how.every((h) => h.priority === "low" && h.credentials === "omit" && h.redirect === "error"), "what matters least, without a name, and to no other address");
  await run(a, 3, true, 20); assert.equal(world.asked.length, 3, "ONCE"); stand(a, PLACES[2]); await run(a, 2, true, 20); assert.deepEqual(world.asked.slice(3), [STILL, RING], "THE LIST once a visit"); assert.equal(n.r, graph.nodes[n.idx].r, "what was lent is given back");
});

const drawn = async (o, key = PLACES[0], s = 2) => { const log = [], a = await app({ ...o, log }); stand(a, key); const out = []; for (let i = 0; i < s * 10; i++) { log.length = 0; await run(a, 0.1, true, 10); out.push(JSON.stringify(log)); } return { a, out }; };
const never = () => new Promise(() => {}), json = (j) => async (f) => f === LISTED ? { ok: true, json: async () => j } : good(f);
const FAILS = {
  "NO STORE": async () => { throw new TypeError("Failed to fetch"); }, "A STORE THAT ANSWERS 404": async (f) => ({ ...await good(f), ok: false, status: 404 }), "A SLOW ONE": never,
  "A BROKEN LIST": async () => ({ ok: true, json: async () => JSON.parse("{") }), "A LIST OF ANOTHER VERSION": json({ version: 2, places: LIST.places }), "A PLACE THAT IS NOT IN IT": json({ version: 1, places: { [PLACES[2]]: LIST.places[PLACES[2]] } }),
  "A PICTURE THAT DOES NOT COME": async (f) => f === LISTED ? good(f) : { ...await good(f), ok: false, status: 404 }, "A PICTURE THAT IS NONE": async (f) => f === LISTED ? good(f) : { ok: true, blob: async () => ({}) }, "A PICTURE OF ANOTHER SIZE": async (f) => f === LISTED ? good(f) : { ok: true, blob: async () => ({ w: 300, h: 300 }) },
};
test("EVERY WAY TO FAIL IS TODAY'S MAP, line for line, in every frame, without a word and without a second try", async () => {
  const today = (await drawn({ install: false })).out, said = [], { error, warn } = console; assert.ok(today[5].length > 5000, "premise: a whole map is drawn"); const lost = (e) => said.push("unhandled: " + e); process.on("unhandledRejection", lost); console.error = console.warn = (...a) => said.push(a.join(" "));
  try {
    for (const [how, answer] of Object.entries(FAILS)) {
      const { a, out } = await drawn({ answer }); const i = out.findIndex((q, i) => q !== today[i]); assert.equal(i, -1, how + ": another picture, from frame " + i); assert.equal(a._figure.grow, 0, how); assert.equal(world.small.style.visibility, "hidden", how);
      const asked = world.asked.length; assert.ok(asked >= 1 && asked <= 2, `${how}: asked ${world.asked}`); await run(a, 1, true, 10); assert.equal(world.asked.length, asked, how + ": NO SECOND TRY"); assert.equal(world.open.size, 0, how + ": nothing stays open");
    }
    assert.deepEqual(said, [], "NOT A WORD");
  } finally { console.error = error; console.warn = warn; process.off("unhandledRejection", lost); }
});
test("A RING THAT DOES NOT COME leaves the still figure standing, and no finger turns it", async () => {
  const a = await app({ answer: async (f) => f === RING ? { ok: false, status: 500 } : good(f) }), n = stand(a, PLACES[0]); await run(a, 3, true, 20);
  assert.deepEqual([a._figure.still, a._figure.ring, a._figure.grow], [true, false, 1]); assert.deepEqual(world.asked, [LISTED, STILL, RING]); press("pointerdown", ...where(a, n)); assert.equal(a._figure.held, false); assert.ok(press("pointermove", where(a, n)[0] + 30, where(a, n)[1]), "the map hears the drag");
});
test("THE BALL GROWS WITH ITS FIGURE, its middle where it was; the other one steps aside, the camera does not hear of it, and all of it goes back", async () => {
  for (const [size, half] of [[[390, 691], NG_FIGURE_HALF[0]], [[1440, 900], NG_FIGURE_HALF[1]]]) {
    let free; const a = await app({ size, answer: async (f) => { if (f === STILL || /144\.webp/.test(f)) await new Promise((r) => free = r); return good(f); } }), n = stand(a, PLACES[0]), p = a.nodes[n.pi], wide = (q = n) => a._nodeHalfW(q, a.W / a.cam.vw, a._nodeK, a._lodK, true), at = (q) => where(a, q);
    await run(a, 1.5, true, 20); const was = { w: wide(), n: at(n), p: at(p), mid: a.pairMid(n), goes: a.rollCamTarget(a.pairMid(n), false, n.idx), near: a._pickAt(...at(n).map((v, i) => v + 29 * (1 - i))) }; assert.ok(was.w < 20, "AS IT WAS until its figure is there"); assert.equal(was.near[0] === n.idx, false, "premise: 29 px beside the middle was no press on it");
    free(); await settle(); const way = []; for (let i = 0; i < 20; i++) { await run(a, 1 / 60); way.push(a._figure.r); } assert.ok(way.filter((r) => r > was.w * 1.28 + 1 && r < half - 1).length > 5, "SOFTLY: " + way.map((r) => r.toFixed(1))); assert.ok(way.every((r, i) => !i || r >= way[i - 1] - 1e-9));
    assert.ok(Math.abs(a._figure.r - half) < 1e-6, "as wide as it is meant to be"); assert.ok(Math.abs(wide() - half) < 1e-6, "and the names know it"); assert.deepEqual(at(n), was.n, "its middle"); assert.deepEqual(a.pairMid(n), was.mid, "THE CAMERA'S POINT"); assert.deepEqual(a.rollCamTarget(a.pairMid(n), false, n.idx), was.goes, "and where it goes");
    const d = Math.hypot(at(p)[0] - at(n)[0], at(p)[1] - at(n)[1]); assert.ok(d - half - wide(p) > 2.9, "ASIDE: the other ball stands clear of it"); assert.equal(a._pickAt(...at(p))[0], p.idx, "and is pressed there"); assert.equal(a._pickAt(at(n)[0] + half - 1, at(n)[1])[0], n.idx, "a press on its rim is the place's"); assert.equal(world.small.width, half * 4, "a dot for a dot");
    a.pulse = { path: [n.idx, a.optionIdxs[0]], seg: 0, t: 0, dur: 9, t0: a.now }; await run(a, 1 / 60); assert.ok(a._figure.r > half * 0.7, "going back softly"); await run(a, 0.5); assert.deepEqual([a._figure.r, a._figure.grow, wide(), at(p)], [0, 0, was.w, was.p], "AS IT WAS when a move has begun"); assert.equal(world.small.style.visibility, "hidden");
  }
});
test("THE PLACE'S NAME IS WHOLE beside the larger ball on a phone", async () => {
  let asked = 0; for (const key of ["Positions/Feet-on-Hips-Guard/Bottom", "Positions/Williams-Guard/Top", "Positions/Inside-Sankaku/Top"]) {
    LIST.places[key] = LIST.places[PLACES[0]]; const log = [], a = await app({ log }), n = stand(a, key), name = a.graphName(n), whole = () => log.some((l) => l[0] === "fillText" && l[1] === name); await run(a, 0.3, true, 10); assert.ok(whole(), "premise: whole before"); await run(a, 2.5, true, 20); log.length = 0; await run(a, 0.1, true, 10); assert.equal(a._figure.grow, 1); assert.ok(whole(), "WHOLE: " + name + ", not " + log.filter((l) => /…/.test(l[1])).map((l) => l[1])); asked++; delete LIST.places[key];
  } assert.equal(asked, 3);
});
test("LESS MOTION: the still and nothing else, at once as wide as it is, and the finger is the map's", async () => {
  const a = await app({ less: true }), n = stand(a, PLACES[0]); await run(a, 4, true, 20); assert.deepEqual(world.asked, [LISTED, STILL], "NO RING"); assert.equal(a._figure.grow, 1); const k = a._figure.painted; await run(a, 3, true, 20); assert.equal(a._figure.painted, k, "STILL: painted once");
  press("pointerdown", ...where(a, n)); assert.equal(a._figure.held, false); press("pointerup", ...where(a, n)); world.less = false; await run(a, 2, true, 20); assert.ok(a._figure.ring, "asked for otherwise, it turns"); world.less = true; await run(a, 0.1); assert.equal(a._figure.ring, false); assert.equal([...world.open].filter((p) => p.width > 200).length, 0, "and stands again, its ring given back"); assert.equal(a._figure.grow, 1);
});
test("IT TURNS BY ITSELF while the map sleeps: a round in twenty seconds, some twenty pictures a second, one side fading into the next", async () => {
  const a = await app(); stand(a, PLACES[0]); await run(a, 3, true, 20); assert.ok(a._figure.ring); const s0 = a._figure.side, k0 = a._figure.painted, woke = world.woke.length; world.ink.length = 0; await run(a, 5, false);
  const went = (a._figure.side - s0 + 120) % 120; assert.ok(Math.abs(went - 30) < 1, "A QUARTER in five seconds: " + went); const n = a._figure.painted - k0; assert.ok(n > 80 && n < 130, "pictures in five seconds: " + n); assert.equal(world.woke.length, woke, "THE MAP IS NOT WOKEN");
  // the strengths of the two sides make one, in every picture of them
  const q = []; let now = 1; for (const [op, v] of world.ink) { if (op === "clearRect") q.push([]); else if (op === "globalAlpha") now = v; else if (op === "drawImage" && q.length) q.at(-1).push(now); } assert.ok(q.length > 80 && q.every((v) => v.length && v.length < 3 && Math.abs(v.reduce((x, y) => x + y, 0) - 1) < 1e-9), "ONE STRENGTH"); assert.ok(q.some((v) => v.length === 2 && v[1] > 0.3 && v[1] < 0.7), "premise: seen between two sides");
});
test("A FINGER ON THE BALL turns it by what it is dragged, the map hears none of it; let go it runs on a little; beside the ball, and for a tap, the map has its own", async () => {
  const a = await app(), n = stand(a, PLACES[0]); await run(a, 3, true, 20); const [x, y] = where(a, n), R = a._figure.r, F = a._figure;
  assert.ok(press("pointerdown", x + 5, y + 3), "the map hears the press, for it may be a tap"); assert.ok(F.held); const from = F.side; assert.equal(from % 1, 0, "one whole side under a finger"); await run(a, 1, false); assert.equal(F.side, from, "HELD, it stands"); assert.equal(press("pointermove", x + 7, y + 3), false, "no move of it is the map's"); assert.equal(world.let, 0, "a tap may still tremble");
  for (let i = 1; i <= 8; i++) { assert.equal(press("pointermove", x + 5 + 4 * i, y + 3 + i), false, "THE MAP HEARS NO DRAG"); await run(a, 1 / 60, false); } assert.equal(world.let, 1, "the map let go of it, once"); assert.equal((F.side - from + 120) % 120, 32 / (2 * R) * 60, "BY ITS WIDTH: half a ball, a quarter round");
  const at = F.side; press("pointerup", x + 37, y + 11); assert.equal(F.held, false); await run(a, 0.25, false); const on = (F.side - at + 120) % 120; assert.ok(on > 8, "IT RUNS ON: " + on); await run(a, 4, false); const s = F.side; await run(a, 1, false); assert.ok(Math.abs((F.side - s + 120) % 120 - 6) < 0.5, "and turns by itself again");
  // a tap; a finger that rested before it was lifted; beside the ball; the other button
  press("pointerdown", x, y); press("pointermove", x + 2, y + 1); assert.ok(press("pointerup", x + 2, y + 1), "A TAP is the map's"); assert.equal(world.let, 1);
  press("pointerdown", x, y); for (let i = 1; i <= 6; i++) { press("pointermove", x + 5 * i, y); await run(a, 1 / 60, false); } await run(a, 0.3, false); const held = F.side; press("pointerup", x + 30, y); await run(a, 0.1, false); assert.ok((F.side - held + 120) % 120 < 0.5, "rested, it is not thrown"); await run(a, 1, false);
  for (const [dx, o, what] of [[R + 2, {}, "BESIDE THE BALL"], [0, { button: 2 }, "the other button"]]) { press("pointerdown", x + dx, y, o); assert.equal(F.held, false, what); assert.ok(press("pointermove", x + dx + 40, y), what + ": the map drags"); press("pointerup", x + dx + 40, y); }
  // a second finger is a pinch, and the map gets both
  press("pointerdown", x, y); press("pointermove", x + 20, y); assert.ok(press("pointerdown", x + 90, y, { pointerId: 2, isPrimary: false })); assert.equal(F.held, false, "A PINCH"); assert.deepEqual(world.back.map((e) => [e.pointerId, e.clientX]), [[1, x + 20]], "the first finger handed back where it is"); assert.ok(press("pointermove", x + 25, y), "and heard by the map");
});
test("ONE RING AT MOST: leaving gives it back at once, also one that is still on its way or being opened", async () => {
  const a = await app(), rings = () => [...world.open].filter((p) => p.width > 200).length; for (const k of [0, 2, 1, 0]) { stand(a, PLACES[k]); await run(a, 2.5, true, 20); assert.ok(a._figure.ring, "premise: it came"); assert.equal(world.open.size, 2, "its still and its ring"); } assert.equal(world.most, 1, "NEVER TWO"); a.focusIdx = -1; await run(a, 1 / 60); assert.equal(world.open.size, 0, "GIVEN BACK in the next frame");
  let free; const slow = await app({ answer: async (f, s) => { if (f === RING) { world.signal = s; await new Promise((r) => free = r); } return good(f); } }); stand(slow, PLACES[0]); await run(slow, 2, true, 20); assert.ok(free, "premise: on its way"); slow.focusIdx = -1; await run(slow, 1 / 60); assert.ok(world.signal.aborted, "ON ITS WAY: called off"); free(); await settle(); assert.equal(rings(), 0);
  let opened; const b = await app({ answer: async (f) => { if (f === RING) world.opens = new Promise((r) => opened = r); return good(f); } }); stand(b, PLACES[0]); await run(b, 2, true, 20); assert.ok(opened && !b._figure.ring && world.open.size === 1, "premise: come, and not open yet"); b.focusIdx = -1; await run(b, 1 / 60); opened(); await settle(); assert.deepEqual([world.open.size, b._figure.ring], [0, false], "BEING OPENED: closed as it comes");
  const c = await app(); stand(c, PLACES[0]); await run(c, 2.5, true, 20); assert.equal(world.open.size, 2); c._life.abort(); assert.equal(world.open.size, 0, "THE APP GONE"); assert.ok(world.small.gone);
});
test("NOT FOR A MAP THAT SPEAKS OF SOMETHING ELSE: a catch, a film, a round's end, a lit page, a session", async () => {
  const a = await app(); stand(a, PLACES[0]); await run(a, 2.5, true, 20); let n = 0; for (const [k, v] of Object.entries({ _dangerSet: new Set([1]), _replay: {}, endZoom: 1, _focusIdxSet: new Set([3]), _sessionNodes: [3] })) { const was = a[k]; try { a[k] = v; await run(a, 1 / 60); } catch { /* (the map itself may want more of a state than its name) */ } assert.equal(world.open.size, 0, k); a[k] = was; await run(a, 2.5, true, 20); assert.ok(a._figure.ring, "and back after " + k); n++; } assert.equal(n, 5);
});
test("NOTHING IS PAINTED THAT NOBODY SEES: a hidden page, the article or a box over the ball; part of it seen is seen", async () => {
  const a = await app(), n = stand(a, PLACES[0]); await run(a, 3, true, 20); const [x, y] = where(a, n), R = a._figure.r, still = async (what) => { const k = a._figure.painted; await run(a, 2, false); assert.equal(a._figure.painted, k, what); assert.deepEqual([clock.raf.length, clock.q.length], [0, 0], what + ": NO FRAME ASKED FOR"); }, goes = async (what) => { await run(a, 1 / 60); const k = a._figure.painted; await run(a, 1, false); assert.ok(a._figure.painted > k + 10, what); };
  await goes("premise: it turns"); world.over = () => ({}); await run(a, 1 / 60); await still("COVERED"); world.over = (px, py) => py > y - R * 0.4 ? {} : null; await goes("its upper part is seen"); world.over = () => null;
  a._playConfirmClose = () => {}; await run(a, 1 / 60); await still("UNDER A BOX"); a._playConfirmClose = null; await goes("and on"); document.hidden = true; document.dispatchEvent(new Event("visibilitychange")); await still("THE PAGE HIDDEN"); document.hidden = false; document.dispatchEvent(new Event("visibilitychange")); await goes("and on again");
  a.cam.cx += a.cam.vw * 2; world.over = (px) => px < 0 || px > a.W ? {} : null; await run(a, 1 / 60); await still("OUT OF THE PICTURE");
});
test("THE MAP IS NOT WOKEN FOR NOTHING: no moment is named under a move or a finger, nor where there is nothing more to ask for", async () => {
  const a = await app({ answer: json({ version: 1, places: {} }) }), named = () => { a.now = (clock.t += 50) / 1000; a._lv = null; a._dueT = Infinity; a.draw(); return a._dueT - a.now; }; const n = stand(a, PLACES[0]); await run(a, 0.1, true, 20); assert.ok(named() < 0.6, "premise: at first the quiet moment is named"); await run(a, 2, true, 20); assert.deepEqual(world.asked, [LISTED]); assert.equal(named(), Infinity, "NOTHING MORE TO ASK FOR");
  const b = await app(), next = () => { b.now = (clock.t += 50) / 1000; b._lv = null; b._dueT = Infinity; b.draw(); return b._dueT - b.now; }; stand(b, PLACES[0]); b.activeMove = { idx: b.optionIdxs[0], verb: "", col: { r: 1, g: 1, b: 1 } }; for (let i = 0; i < 40; i++) assert.equal(next(), Infinity, "UNDER A MOVE"); assert.deepEqual(world.asked, []); b.activeMove = null;
  press("pointerdown", 5, 5); for (let i = 0; i < 40; i++) assert.equal(next(), Infinity, "UNDER A FINGER"); assert.deepEqual(world.asked, []); press("pointerup", 5, 5); await run(b, 2, true, 20); assert.ok(b._figure.ring, "and after both it comes"); assert.ok(n);
});
test("FROM AFAR it is the map one knows", async () => { const a = await app(), n = stand(a, PLACES[0]); await run(a, 2.5, true, 20); a.cam.vw = a.graphW; await run(a, 1 / 60); assert.equal(a._figure.r, 0); assert.ok(a._nodeHalfW(n, a.W / a.cam.vw, a._nodeK, a._lodK, true) < NG_FIGURE_HALF[0] / 2); });
test("THE FILE ITSELF is asked for only where the store has an address, and only once a place is stood on with its hand", async () => {
  const visitAt = async (href) => { globalThis.location = { href }; try { const a = await app({ install: false }); a.files = []; a._appAsset = (f) => (a.files.push(f), "data:text/javascript," + encodeURIComponent("export const installFigures = (app, base) => { app.base = base; }")); return a; } finally { delete globalThis.location; } };
  const none = await visitAt("http://box:9214/Positions/Mount/Top"); stand(none, PLACES[0]); await run(none, 6, true, 10); assert.deepEqual(none.files, [], "EMPTY: never");
  const foreign = await visitAt("http://box:9214/Positions/Mount/Top?figures=https://evil.example/f/"); stand(foreign, PLACES[0]); await run(foreign, 6, true, 10); assert.deepEqual(foreign.files, [], "FOREIGN: never");
  const a = await visitAt("http://box:9214/?figures=http://box:9300/f/"); await run(a, 2, true, 10); assert.deepEqual(a.files, [], "ON THE WHOLE MAP: not yet"); a._afterStory = () => {}; stand(a, PLACES[0]); await run(a, 1, true, 10); assert.deepEqual(a.files, [], "UNDER A STORY: not yet"); a._afterStory = null;
  a._firstHandDone = false; await run(a, 1, true, 10); assert.deepEqual(a.files, [], "BEFORE THE HAND LIES: not yet"); a._firstHandDone = true; await run(a, 2, true, 10); assert.deepEqual(a.files, ["figures.js"], "ONCE"); assert.equal(a.base, "http://box:9300/f/");
  const late = await visitAt("http://box:9214/?figures=http://box:9300/f/"); late._firstHandDone = false; stand(late, PLACES[0]); await run(late, 5, true, 10); assert.deepEqual(late.files, ["figures.js"], "a place without a hand: after four seconds");
});
