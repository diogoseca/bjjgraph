// THE MAP SHOWS ITS DIRECTION (MAPL1, v1.417.0): small lights run outward on the ways out of the place you stand on and inward on
// the ways in; at rest, under reduced motion and under a page, arrowheads stand on the same lines (the end of `draw()`, app.src.jsx).
// The real wire through the real ingest and the real `draw()`, the lights' own layer and the map each on a recording context.
// WHICH ways lead out and in is judged against the WIRE (a place's `ew` for the side its move is played from; a move's outcomes),
// never against the app's `_edgeW`; WHERE a light stands, against the line the same frame drew on the map; WHICH WAY it runs, by two
// frames 50 ms apart. What a player sees (pixels, the sleep, the page over the map) is e2e/journeys/map-lights.spec.ts.
//
// MUTANTS of the source, each run through MAP_LIGHTS_APP after a neutral control that stayed green, 23 Dec 2026; all 25 RED:
//   which way: always outward · out and in swapped · a two-way edge read from either end · a light on every line · arrowheads
//     pointing back
//   when: lit while a move travels · never at rest · at rest after 40 s · reduced motion ignored · a window not in front ignored ·
//     a page over the place ignored · not faded with a lit page
//   where: lines without the lift · the whole line instead of the stretch in view · the cards not its end · under a control · under
//     a name · arrowheads in a ring · dealt out anew by a drag · as many on every way
//   the loop: a picture every frame · one loop more for each frame of the map · running with nothing to show · the layer not
//     wiped · the scale not set
// (24 Dec, with the dots out of sight on the map's edge, EDGE1: as many on every way · under a control · dealt out anew · out and in
//  swapped, run again: RED)
// ONE LIGHT IN FROM EACH DIRECTION (v1.434.1): of more than twelve ways in only the busiest of each 15 degrees carries lights, and every line stays.
//  Eight mutants, 28 Dec, all RED: a light on every way in · the rule at small places too · the least busy instead · the rare ways out dark too ·
//  no light under a resting mouse · the slices by the camera · the slice round 0 degrees twice as wide · none in from anywhere)
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { installEdgeLine } from "../neural/src/edge-line.src.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIRE = JSON.parse(readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8"));
const src = readFileSync(process.env.MAP_LIGHTS_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
globalThis.cancelAnimationFrame ??= () => {};   // (no frame loop here: `_fr` is null, as in test mode, so the layer is painted by `draw()` alone)
const SIZES = [[390, 691], [1280, 800]];

/** a context that keeps every path filled or stroked, and every rect cleared, in order */
function recorder(log, sets) {
  let path = [], sub = null, m = [1, 0, 0, 1, 0, 0]; const kept = [], pt = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];   // (corners on the page, through the canvas's own transform)
  return new Proxy({}, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === "beginPath") return () => { path = []; };
      if (key === "moveTo") return (x, y) => { path.push((sub = [pt(x, y)])); };
      if (key === "lineTo") return (x, y) => { sub.push(pt(x, y)); };
      if (sets && key === "setTransform") return (...q) => { m = q; };   // (the lights' layer; the map's own is kept in the world's units)
      if (key === "save") return () => { kept.push(m); };
      if (key === "restore") return () => { m = kept.pop() || m; };
      if (key === "translate") return (x, y) => { m = [m[0], m[1], m[2], m[3], ...pt(x, y)]; };
      if (key === "rotate") return (r) => { const c = Math.cos(r), s = Math.sin(r), [a, b, d, e] = m; m = [a * c + d * s, b * c + e * s, d * c - a * s, e * c - b * s, m[4], m[5]]; };
      if (key === "fill" || key === "stroke") return () => { log.push({ op: key, path: path.slice(), style: t[key + "Style"] }); };
      if (key === "clearRect") return (...box) => { log.push({ op: "clear", box }); };
      if (key === "measureText") return (s) => ({ width: String(s).length * 6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(s).length * 6, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 });
      if (key === "createLinearGradient") return (...ends) => ({ ends, addColorStop() {} });
      if (key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, key, v) { t[key] = v; return true; },
  });
}

const place = (a, slug, role) => a.nodes.find((n) => n.ty === "positions" && n.role === role && String(n.posId).toLowerCase() === slug);
const RUBBER = (a) => place(a, "rubber-guard", "bottom"), SIDE = (a) => place(a, "side-control", "top");
/** the app standing on a node; `at(now)` draws a frame and gives back what the map and the lights' layer were told */
function stand(pick, [W, H] = SIZES[1], more = () => {}) {
  const a = new Component({}), map = [], lights = [];
  Object.assign(a, { W, H, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => false });
  a._hides = () => false;   // (no DOM: `covers` stand over the map as boxes only)
  a._nameBlocks = () => ({ blocks: a.covers || [], l: 0, r: a.W, b: a.H, v: "" });
  a.ingest(structuredClone(WIRE));
  const n = pick(a); assert.ok(n, "premise: the place is in the wire");
  Object.assign(a, { ctx: recorder(map), _wayG: recorder(lights, true), dpr: 1, alpha: 1, now: 10, startTime: 0, focusIdx: n.idx, currentPos: n.idx, playerRole: "top", paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [] });
  const vw = a.graphW * a.ROLL_ZOOM;
  a.cam = { cx: n.x, cy: n.y, vw };
  more(a, n);
  if (!a.bare) installEdgeLine(a); a._mdt = 10; a.draw();   // (the dots out of sight stand on the map's edge from a place's second frame, and go there at once after a long gap: EDGE1)
  const at = (now) => { a.now = now; map.length = lights.length = 0; a.draw(); return { map: map.slice(), lights: lights.slice() }; };
  return { a, n, at };
}
/** what the wire says of a place and a side: the moves played from it, and the moves that land on it. A listed move that starts
 *  elsewhere is dealt no card here, so it is no way out (v1.427.1, tests/lit_moves.test.mjs); where a miss of it lands here, it is a way in */
function wire(a, slug, role, hand) {
  const rs = a._rulesetMask(), src = WIRE.nodes, at = new Map(a.nodes.map((n) => [n.id, n])), out = new Set(), into = new Map();
  const hub = src.find((h) => h.ty === "positions" && String(h.posId || "").toLowerCase() === slug);
  const starts = (m) => (!m.fromPositionId || m.fromPositionId === hub.posId || (m.alsoFrom || []).includes(hub.posId)) && !(m.absentAt?.gi || []).includes(hub.posId);
  if (hand) for (const o of hand) out.add(a.nodes[o.idx].id);   // (over all places: some deal a move that has no share in the wire)
  else for (const [i] of hub.cal.ew) if (starts(src[i]) && (src[i].fromRole === "bottom" ? "bottom" : "top") === role && rs[at.get(src[i].id).idx]) out.add(src[i].id);
  for (const h of src) for (const o of h.cal?.outcomes || []) if (o[1] > 0 && WIRE.toTab[o[0]] === slug + "/" + role && rs[at.get(h.id).idx] && !out.has(h.id)) into.set(h.id, Math.max(o[1], into.get(h.id) || 0));   // (and how often it leads here)
  return { out, into };
}
/** the neighbours the map drew a lit line to this frame (419 of the graph's 6,089 directed edges have no line on the map, 7 of them ways
 *  into Side Control Top: a line that is not drawn carries nothing) */
const drawn = (f, frame) => { const ends = frame.map.filter((d) => d.op === "stroke" && d.style?.ends).map((d) => d.path[0][1]);
  return new Set(f.a.adj[f.n.idx].map((i) => f.a.nodes[i]).filter((m) => ends.some((e) => meets(e, standsAt(f.a, m)))).map((m) => m.id)); };
/** where a node stands in the frame just drawn: on its mark at the map's edge when it is out of sight (EDGE1: tests/edge_line.test.mjs), else its own
 *  place; and everything a line speaks for: a number's dots have one line between them (it counts dots linked by a line that is no way, too) */
const standsAt = (a, m) => { const e = a._pins?.get(m.idx); return e ? [e.wx, e.wy] : [m.x, a._LY(m)]; }, meets = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
const speaksFor = (a, w) => (a._pins?.get(w.n.idx)?.of.filter((q) => q.w > 0).map((q) => a.nodes[q.k]) ?? [w.n]).map((m) => m.id);
/** the ways in that ought to carry lights, by the wire's shares and the graph's own places: up to twelve, each; of more, the busiest from each 15 degrees
 *  (`best`: its share there; two may be equally busy) */
function sectors(f, into) {
  const { a, n } = f, at = new Map(a.nodes.map((m) => [m.id, m])), by = new Map(), of = (id) => (into.size > 12 ? Math.floor(Math.atan2(at.get(id).y - n.y, at.get(id).x - n.x) * 12 / Math.PI) : id);
  for (const [id, share] of into) by.set(of(id), Math.max(share, by.get(of(id)) || 0));
  return { by, of };
}
/** what is wrong with the ways in that carry lights, in words */
function lightsIn(f, into) {
  const lit = f.a._ways.filter((w) => w.k < 0).map((w) => w.n.id), { by, of } = sectors(f, into), bad = [], got = new Map();
  for (const id of lit) { if (!into.has(id)) bad.push(`${id}: a light in, and no way in`); else { got.set(of(id), (got.get(of(id)) || 0) + 1); if (into.get(id) !== by.get(of(id))) bad.push(`${id}: a busier way in comes from there`); } }
  for (const k of by.keys()) if (got.get(k) !== 1) bad.push(`${got.get(k) || "no"} lights in from ${into.size > 12 ? `${15 * k} degrees on` : k}`);
  return bad;
}
/** each way's shapes on the layer: the fills in order against the ways in order (one fill a way; a way too short to see has none),
 *  each shape by its middle's distance along the line THE MAP drew this frame to that neighbour, and where its point points */
function along(f, frame) {
  const { a, n } = f, sc = a.W / a.cam.vw, px = ([x, y]) => [(x - a.cam.cx) * sc + a.W / 2, (y - a.cam.cy) * sc + a.H / 2];
  const lit = frame.map.filter((d) => d.op === "stroke" && d.style?.ends), fills = frame.lights.filter((d) => d.op === "fill"), got = new Map();
  let w = 0;
  for (const d of fills) {
    let hit = null;
    for (; w < a._ways.length && !hit; w++) {
      const m = a._ways[w].n, line = lit.map((l) => l.path[0]).find(([, q]) => meets(q, standsAt(a, m)));
      if (!line) continue;
      const [p, q] = line.map(px), L = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L;
      const marks = d.path.map((s) => { const cx = (s[0][0] + s[1][0] + s[2][0]) / 3 - p[0], cy = (s[0][1] + s[1][1] + s[2][1]) / 3 - p[1];
        return { d: cx * ux + cy * uy, off: Math.abs(cx * uy - cy * ux), tip: Math.sign((s[0][0] - p[0]) * ux + (s[0][1] - p[1]) * uy - (cx * ux + cy * uy)), x: p[0] + cx, y: p[1] + cy }; });
      if (marks.every((k) => k.off < 1e-6 && k.d > 0 && k.d < L)) hit = { L, ux, uy, marks };
    }
    assert.ok(hit, "every shape on the layer stands on a line the map drew to one of the ways");
    got.set(a._ways[w - 1].n.id, { ...hit, out: a._ways[w - 1].k > 0 });
  }
  return got;
}
/** +1 when the shapes of a way moved away from the place between two frames, -1 toward it, 0 when nothing moved, NaN when unclear */
function ran(p, q) {
  const s = p.marks.map((k) => { const b = q.marks.reduce((m, o) => (Math.abs(o.d - k.d) < Math.abs(m.d - k.d) ? o : m)); return b.d - k.d; }).filter((d) => Math.abs(d) < 2);
  const dirs = new Set(s.map((d) => (Math.abs(d) < 1e-6 ? 0 : Math.sign(d))));
  return dirs.size === 1 ? [...dirs][0] : NaN;
}

for (const size of SIZES) for (const [slug, role] of [["rubber-guard", "bottom"], ["side-control", "top"], ["mount", "bottom"]])
  test(`${size.join("x")}, ${slug} ${role}: lights run out on the wire's ways out, in on its ways in, and stand on no other line`, () => {
    const f = stand((a) => place(a, slug, role), size), want = wire(f.a, slug, role), one = f.at(10), lines = drawn(f, one);
    want.out = new Set([...want.out].filter((id) => lines.has(id))); want.into = new Map([...want.into].filter(([id]) => lines.has(id)));
    assert.ok(want.out.size && want.into.size, "premise: the wire has ways out and ways in here, and the map draws them");
    const p = along(f, one), q = along(f, f.at(10.05));
    assert.deepEqual([...f.a._ways.filter((w) => w.k > 0).flatMap((w) => speaksFor(f.a, w))].sort(), [...want.out].sort(), "the ways out");
    assert.deepEqual(lightsIn(f, want.into), [], "the ways in");
    for (const id of new Set([...want.out, ...want.into.keys()])) {
      const s = p.get(id); if (!s) continue;
      assert.ok(q.has(id), "it is lit on the next frame too");
      if (s.L > 60) assert.equal(ran(s, q.get(id)), want.out.has(id) ? 1 : -1, `${id}: the lights run ${want.out.has(id) ? "out" : "in"}`);
    }
    // every way whose line shows at least 60 px of the canvas is lit
    const missing = f.a._ways.filter((w) => !p.has(w.n.id)).map((w) => w.n.t);
    assert.deepEqual(missing, [], "a way drawn on the map with no light on it");
    assert.ok(f.a.adj[f.n.idx].length > want.out.size + want.into.size, "premise: some lines are neither, and none of those is in the ways");
  });

test("every place: a light on each way in where there are up to twelve, one from every direction where there are more; and on each way out", () => {
  const f = stand(SIDE, SIZES[0]), { a } = f, bad = []; let few = 0, many = 0, spared = 0, most = 0;
  for (const n of a.nodes.filter((m) => m.ty === "positions" && (m.role === "top" || m.role === "bottom") && a._rulesetMask()[m.idx])) {
    f.n = n; Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, playerRole: n.role }); a.cam = { ...a.cam, cx: n.x, cy: n.y }; f.at(a.now + 10); const lines = drawn(f, f.at(a.now + 10));
    const want = wire(a, String(n.posId).toLowerCase(), n.role, a.optionsFor(n.idx, n.role)), into = new Map([...want.into].filter(([id]) => lines.has(id))), out = a._ways.filter((w) => w.k > 0).flatMap((w) => speaksFor(a, w));
    if (into.size > 12) { many++; spared += into.size - a._ways.filter((w) => w.k < 0).length; } else if (into.size) few++; most = Math.max(most, a._ways.filter((w) => w.k < 0).length);
    bad.push(...lightsIn(f, into).map((s) => `${n.t}: ${s}`)); if (String([...want.out].filter((id) => lines.has(id)).sort()) !== String(out.sort())) bad.push(`${n.t}: the ways out`);
  }
  assert.deepEqual(bad.slice(0, 20), []); assert.ok(most <= 24, `${most} lights in at once`); assert.ok(few > 100 && many > 15 && spared > 1000, `premise: ${few} places with few ways in, ${many} with many, ${spared} lines at rest`);
});
test("which ways in carry lights stays as it is while the map stands, under a slow drag and over a zoom", () => {
  for (const [slug, role] of [["side-control", "top"], ["half-guard", "bottom"], ["mount", "bottom"]]) for (const size of SIZES) {
    const f = stand((a) => place(a, slug, role), size), { a } = f, lit = () => a._ways.filter((w) => w.k < 0).map((w) => w.n.idx).sort().join(), home = a.cam.vw, px = home / a.W, first = (f.at(10), lit()), other = new Set(); let t = 10;
    assert.ok(first.split(",").length > 10, "premise: more than ten of them");
    for (let i = 0; i < 40; i++) { f.at(t += 0.7); if (lit() !== first) other.add("the map stands"); }
    for (let i = 0; i < 80; i++) { a.cam.cx += Math.cos(i / 13) * 2 * px; a.cam.cy += Math.sin(i / 9) * px; f.at(t += 1 / 60); if (lit() !== first) other.add("a drag"); }
    for (let i = 0; i < 80; i++) { a.cam.vw = home * Math.exp(1.2 * Math.sin(i / 13)); f.at(t += 1 / 60); if (lit() !== first) other.add("a zoom"); }
    assert.deepEqual([...other], [], `${size.join("x")} ${slug} ${role}`);
  }
});
test("a resting mouse on a dot gives the way in from it its own lights, beside the others", () => {
  const f = stand(SIDE), { a } = f; f.at(10); const lit = () => new Set(a._ways.filter((w) => w.k < 0).map((w) => w.n.idx)), was = lit();
  const n = a.nodes[a.adj[f.n.idx].find((k) => a._rulesetMask()[k] && !was.has(k) && a._way(k, f.n.idx) > 0 && !(a._way(f.n.idx, k) > 0))]; assert.ok(n, "premise: a way in without a light");
  a._hoverLit = () => n.idx; f.at(11); assert.deepEqual([...lit()].filter((k) => !was.has(k)), [n.idx]); assert.equal(lit().size, was.size + 1); a._hoverLit = () => -1; f.at(12); assert.deepEqual(lit(), was);
});

/** how far along a way, from the place, the screen goes (or the line ends) */
const reach = (f, s) => Math.min(s.L, ...[[s.ux, f.a.W / 2], [s.uy, f.a.H / 2]].map(([u, half]) => half / Math.abs(u)));
/** arrowheads: on every way, pointing the way it runs, and the same two seconds later */
function stands(f, now, why) {
  const p = along(f, f.at(now)), q = along(f, f.at(now + 2));
  assert.ok(f.a._ways.length && p.size === f.a._ways.length, `${why}: an arrowhead stands on every way (${p.size} of ${f.a._ways.length})`);
  for (const [id, s] of p) {
    assert.ok(s.marks.every((m) => m.tip === (s.out ? 1 : -1)), `${why}: ${id} points ${s.out ? "out" : "in"}`);
    assert.deepEqual(q.get(id).marks, s.marks, `${why}: nothing moves`);
  }
  return p;
}
/** every way with room for it (its line longer than 60 px; four at least: Rubber Guard on a phone) runs its own way */
const runs = (f, now) => { const p = along(f, f.at(now)), q = along(f, f.at(now + 0.05)); const far = [...p].filter(([, s]) => s.L > 60); return far.length >= 4 && far.every(([id, s]) => ran(s, q.get(id)) === (s.out ? 1 : -1)); };

for (const [name, pick] of [["Rubber Guard bottom", RUBBER], ["Side Control top", SIDE]]) for (const size of SIZES) {
  test(`${name}, ${size.join("x")}: 45 s after the last touch arrowheads stand on every way, at once, and a touch sets the lights off again`, () => {
    const f = stand(pick, size); f.a._touchT = 10;
    assert.ok(runs(f, 54.9), "44.9 s after the last touch the lights run");
    stands(f, 55.01, "45 s untouched");
    f.a._touchT = 60; assert.ok(runs(f, 60), "touched: they run");
  });
  test(`${name}, ${size.join("x")}: arrowheads under reduced motion, and in a window that is not in front`, () => {
    const f = stand(pick, size); f.a._reducedMotion = () => true; stands(f, 10, "reduced motion");
    f.a._reducedMotion = () => false; assert.ok(runs(f, 12)); f.a._winBlur = true; stands(f, 13, "not in front");
  });
}
test("a page over the place: arrowheads, nothing moves; a page below it: the lights keep to the map above it", () => {
  const f = stand(SIDE, SIZES[0]); f.a.covers = [{ l: 12, r: 378, t: 90, b: 7000 }]; stands(f, 10, "covered");
  const foot = f.a.H / 2 + 60; f.a.covers = [{ l: 12, r: 378, t: foot, b: 7000 }];
  assert.ok(runs(f, 12), "the lights run");
  for (const [id, s] of along(f, f.at(14))) for (const m of s.marks) assert.ok(m.y <= foot, `${id}: a light under the page's edge`);
  f.a.covers = []; f.a._touchT = -99; const mid = [...along(f, f.at(18)).values()].flatMap((s) => s.marks).filter((m) => Math.min(m.x, f.a.W - m.x, m.y, f.a.H - m.y) > 70 && Math.hypot(m.x - f.a.W / 2, m.y - f.a.H / 2) > 80)[0]; f.a._touchT = 0;
  assert.ok(mid, "premise: an arrowhead stands clear of the edges and of the place"); const button = { l: mid.x - 24, r: mid.x + 24, t: mid.y - 24, b: mid.y + 24 }, under = (now) => [...along(f, f.at(now)).values()].flatMap((s) => s.marks).filter((m) => m.x > button.l && m.x < button.r && m.y > button.t && m.y < button.b).length;
  let lights = 0; for (let t = 18; t < 28; t++) lights += under(t); f.a._touchT = -99; const heads = under(18); assert.ok(lights > 3 && heads > 0, `premise: without the button lights (${lights} in ten looks) and arrowheads (${heads}) stand there`);
  f.a.covers = [button]; assert.equal(under(18), 0, "no arrowhead under a control"); assert.equal(along(f, f.at(18)).size, f.a._ways.length, "its way has one beside it");
  f.a._touchT = 0; for (let t = 18; t < 28; t++) assert.equal(under(t), 0, "no light under a control"); assert.ok(runs(f, 16), "a control that does not stand over the place stops nothing");
});
test("at rest every arrowhead stands WHOLE beside what covers its line, not half under its edge", () => {
  // (v1.439.0: a framed place can stand beside the hand, and its lines run on under it: an arrowhead's middle came to lie half a pixel off the row's edge)
  let heads = 0, near = 0; const cut = [];
  for (const pick of [SIDE, RUBBER]) for (const size of SIZES) for (let k = 0; k < 24; k++) {
    const f = stand(pick, size), { W, H } = f.a, box = { l: 0, r: W / 2 - 24 - 3 * k, t: H / 2 + 20 + 2.5 * k, b: H - 40 }; f.a.covers = [box]; f.a._touchT = -99;
    const p = along(f, f.at(10)); assert.equal(p.size, f.a._ways.length, "every way has one");
    f.at(10); for (const d of f.at(10).lights) if (d.op === "fill") for (const tri of d.path) { heads++; const inside = tri.filter(([x, y]) => x > box.l && x < box.r && y > box.t && y < box.b).length; near += tri.some(([x, y]) => x > box.l - 9 && x < box.r + 9 && y > box.t - 9 && y < box.b + 9); if (inside) cut.push(`${size} ${k}: ${tri.map((c) => c.map((v) => v.toFixed(1))).join(" ")}`); }
  }
  assert.ok(heads > 1500 && near > 20, `premise: arrowheads (${heads}), some of them near the edge (${near})`); assert.deepEqual(cut.slice(0, 5), [], `${cut.length} arrowheads half under it`);
});
test("while a move travels there is neither light nor arrowhead, and the layer is wiped", () => {
  const f = stand(RUBBER); assert.ok(runs(f, 10)); f.a.activeMove = { idx: f.a._ways[0].n.idx, col: { r: 1, g: 1, b: 1 } };
  const d = f.at(11).lights; assert.deepEqual(d.map((x) => x.op), ["clear"]); assert.deepEqual(d[0].box, [0, 0, f.a.W, f.a.H]);
});
for (const size of SIZES) {
  test(`${size.join("x")}: no light and no arrowhead stands on a name`, () => {
    const f = stand(SIDE, size), on = (now) => { const p = along(f, f.at(now)), B = f.a._lastNameBoxes; assert.ok(B.length >= 2, "premise: names are written"); return [...p.values()].flatMap((s) => s.marks).filter((m) => B.some((b) => m.x > b.l && m.x < b.r && m.y > b.t && m.y < b.b)).length; };
    for (const now of [10, 11.3, 12.9]) assert.equal(on(now), 0, "lights"); f.a._touchT = -99; assert.equal(on(13), 0, "arrowheads");
  });
  test(`${size.join("x")}: a way often taken carries more lights than a rare one`, () => {
    // (the lights' own rule, so each way on a line of its own: a number's line stands for all its ways, EDGE1, and the five rarest would be numbers)
    const f = stand(SIDE, size, (a) => { a.bare = true; }), p = along(f, f.at(10)), out = f.a._ways.filter((w) => w.k > 0).sort((u, v) => v.r - u.r), dense = (ws) => { const s = ws.map((w) => p.get(w.n.id)); return s.reduce((n, x) => n + x.marks.length, 0) / s.reduce((n, x) => n + reach(f, x), 0); };
    assert.ok(out[0].r > 0.99 && out[out.length - 1].r < 0.5, "premise: a likely and a rare way");
    assert.ok(dense(out.slice(0, 5)) > 1.5 * dense(out.slice(-5)), `lights a px: ${dense(out.slice(0, 5)).toFixed(3)} on the five likeliest, ${dense(out.slice(-5)).toFixed(3)} on the five rarest`);
  });
  test(`${size.join("x")}: arrowheads spread along their lines, no ring of them`, () => {
    const f = stand(SIDE, size); f.a._touchT = -99; const at = [...along(f, f.at(10)).values()].map((s) => s.marks[0].d / reach(f, s)).sort((u, v) => u - v);
    assert.ok(at[Math.floor(at.length * 0.9)] - at[Math.floor(at.length * 0.1)] > 0.4, `a tenth of them stands before ${at[Math.floor(at.length * 0.1)].toFixed(2)} of its stretch and a tenth past ${at[Math.floor(at.length * 0.9)].toFixed(2)}`);
  });
  test(`${size.join("x")}: a drag carries the lights with the map, it does not deal them out anew`, () => {
    const f = stand(SIDE, size), p = along(f, f.at(10)); f.a.cam.cx += 5 * f.a.cam.vw / f.a.W; const q = along(f, f.at(10)); let all = 0, kept = 0;
    for (const [id, s] of p) for (const m of s.marks) { all++; if (q.get(id)?.marks.some((o) => Math.abs(o.d - m.d) < 0.01)) kept++; }
    assert.ok(all > 100 && kept / all > 0.85, `${kept} of ${all} lights kept their place on the line under a drag of 5 px`);
  });
}
test("a lit page fades the lights with the rest of the map", () => {
  const f = stand(SIDE), strength = (now) => { const s = f.at(now).lights.filter((x) => x.op === "fill").map((x) => +/,([\d.]+)\)$/.exec(x.style.replace(/\s/g, ""))[1]); return Math.max(...s); };
  const bare = strength(10); assert.ok(bare > 0.7, `premise: the likeliest way's lights are strong (${bare})`);
  f.a._focusIdxSet = new Set([f.a._ways[3].n.idx]); f.a._fogMix = 1; const faded = strength(11);
  assert.ok(faded < 0.25 * bare && faded > 0, `with a set lit they are at a fifth (${bare} to ${faded})`);
});
test("each picture sets the layer's scale itself, as the map's frame does: a canvas the GPU lost and gave back has none", () => {
  const f = stand(RUBBER), corners = (now) => f.at(now).lights.filter((x) => x.op === "fill").flatMap((x) => x.path.flat(2)), one = corners(10);
  f.a.dpr = 2; const two = corners(10);
  assert.ok(one.length > 100); assert.deepEqual(two.map((v) => +v.toFixed(3)), one.map((v) => +(2 * v).toFixed(3)), "at two pixels a point every corner is twice as far");
});
test("gi and no-gi: a way the ruleset hides has no light", () => {
  // (a place with fewer than thirteen ways in, each with its light: elsewhere a line may lose it to a busier one of the other ruleset)
  const f = stand((a) => { a._giMode = "gi"; a._hydrateGiMode = () => {}; return place(a, "de-la-riva-guard", "bottom"); }), ids = () => { f.at(10); return new Set(f.a._ways.flatMap((w) => speaksFor(f.a, w))); };
  const gi = ids(); f.a._giMode = "nogi"; const no = ids(), gone = [...gi].filter((id) => !no.has(id));
  assert.ok(gone.length >= 3, `premise: ways only the gi has (${gone.length})`);
  for (const id of gone) assert.equal(WIRE.nodes.find((n) => n.id === id).cal.avail.nogi, false, `${id} is not in the no-gi game`);
  for (const id of no) assert.ok(f.a.rsAllows(f.a.nodes.find((n) => n.id === id)), id);
});
test("standing on a move: from the place it is played from, in; to the places it leads to, out", () => {
  const f = stand((a) => a.nodes.find((n) => n.id === "Transitions/Rubber-Guard-Clear-to-Pass")), p = along(f, f.at(10)), out = (id) => p.get(id)?.out;
  const from = f.a.nodes[f.a.techniqueOrigin(f.n).idx ?? f.a.techniqueOrigin(f.n)].id;
  assert.equal(out(from), false, `from ${from}: in, though a miss leads back there`);
  assert.ok([...p.values()].some((s) => s.out), "and a way out");
});
test("the loop: at most 30 pictures a second, none where no way leads or once they rest, and one loop however often the map draws", () => {
  const f = stand(RUBBER), asked = new Map(); let id = 0, wiped = 0;
  const g = f.a._wayG; Object.defineProperty(g, "clearRect", { value: (x, y, w) => { if (w === f.a.W) wiped++; }, configurable: true });
  const was = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame];
  globalThis.requestAnimationFrame = (fn) => { asked.set(++id, fn); return id; }; globalThis.cancelAnimationFrame = (i) => asked.delete(i);
  try {
    f.a._fr = {}; const t0 = performance.now(), spin = (ms, hz) => { wiped = 0; for (let t = spin.t; t < spin.t + ms; t += 1000 / hz) { const q = [...asked.values()]; asked.clear(); f.a.now = t / 1000; for (const fn of q) fn(t); } spin.t += ms; return wiped; }; spin.t = t0 + 40;
    f.a._touchT = t0 / 1000;
    for (let i = 0; i < 5; i++) f.a.draw();
    assert.equal(asked.size, 1, "five frames of the map, one loop");
    for (const hz of [60, 120, 144]) { const n = spin(2000, hz); assert.ok(n >= 48 && n <= 61, `${hz} Hz: ${n} pictures in 2 s (60, and the one it may start with)`); }
    f.a._touchT = -99; spin(100, 60); assert.equal(asked.size, 0, "at rest: no frame asked for");
    f.a._touchT = spin.t / 1000; f.a.now = spin.t / 1000; f.a.draw(); assert.equal(asked.size, 1, "touched: it runs");
    f.a.focusIdx = f.a.nodes.find((n) => n.ty === "submissions" && n.role === "defender").idx; f.a.draw();
    assert.equal(f.a._ways.length, 0, "premise: no way leads out of a catch or into it"); assert.equal(asked.size, 0, "nothing to show: no frame asked for");
  } finally { [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame] = was; }
});
