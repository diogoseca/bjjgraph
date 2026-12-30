// THREE MOTIONS OF A ROLL (v1.427.0): the needle is thrown and settles, a landing's ways out light up as one, the opponent's turn is
// drawn in the order it happens. The real wire, the real `draw()`, `tensionSweep`, `startLandRipple` and `_drawChain`, on a recording
// context: what is asserted is what a frame drew. The clocks and the dice are the app's own and are asserted unmoved.
// What a player sees and may press meanwhile is e2e/journeys/roll-motions.spec.ts.
// Mutants of the source run through ROLL_MOTIONS_APP: tests/artifacts/roll_motions_mutants.mjs, one row a claim.
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const WIRE = JSON.parse(read("../source/quartz/static/neural/graph-data.json"));
const src = process.env.ROLL_MOTIONS_APP ? readFileSync(process.env.ROLL_MOTIONS_APP, "utf8") : read("../neural/src/app.src.jsx");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
globalThis.window ??= { __NEURAL_TEST__: true };
globalThis.cancelAnimationFrame ??= () => {};
const SIZES = [["390x631", 390, 631], ["1280x800", 1280, 800], ["1440x900", 1440, 900]];

/** a context that keeps every stroke and fill: its path in the coordinates it was given, its colour, width, dash and alpha */
function recorder(log) {
  let path = [], sub = [], dash = []; const kept = [];
  return new Proxy({ globalAlpha: 1 }, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === "beginPath") return () => { path = []; };
      if (key === "moveTo") return (x, y) => { path.push((sub = [[x, y]])); };
      if (key === "lineTo") return (x, y) => { sub.push([x, y]); };
      if (key === "arc") return (x, y, r, from, to) => { path.push({ x, y, r, from, to }); };
      if (key === "setLineDash") return (d) => { dash = d; };
      if (key === "save") return () => { kept.push(t.globalAlpha); };
      if (key === "restore") return () => { t.globalAlpha = kept.pop() ?? 1; };
      if (key === "fill" || key === "stroke") return () => { log.push({ op: key, path: path.slice(), style: t[key + "Style"], alpha: t.globalAlpha, dash: dash.length, w: t.lineWidth }); };
      if (key === "measureText") return (s) => ({ width: String(s).length * 6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(s).length * 6, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 });
      if (key === "createLinearGradient" || key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, key, v) { t[key] = v; return true; },
  });
}
/** the app standing at Mount, top, with a real clock of its own (`advance` runs its timers) */
function stand({ size = SIZES[1], calm = false, zoom = 1 } = {}) {
  const a = new Component({}), map = [], lights = [], beats = [], [, W, H] = size;
  Object.assign(a, { W, H, props: {}, settings: {}, track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => calm });
  a._hides = () => false; a._nameBlocks = () => ({ blocks: [], l: 0, r: W, b: H, v: "" });
  a.ingest(structuredClone(WIRE));
  const n = a.nodes.find((q) => q.ty === "positions" && q.t === "Mount Top"); assert.ok(n, "premise: Mount is in the wire");
  Object.assign(a, { ctx: recorder(map), _wayG: recorder(lights), dpr: 1, alpha: 1, now: 10, startTime: 0, focusIdx: n.idx, currentPos: n.idx, playerRole: "top", paused: false, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [] });
  a.cam = { cx: n.x, cy: n.y, vw: a.graphW * a.ROLL_ZOOM * zoom };
  a.fx = (beat, d) => beats.push({ beat, ...d });
  a._tick = (t) => { a.now = t; };   // the frame clock alone; each frame is drawn by `frame()`
  const frame = (now) => { if (now != null) a.now = now; map.length = lights.length = 0; a.draw(); return { map: map.slice(), lights: lights.slice() }; };
  return { a, n, frame, beats, scale: W / a.cam.vw };
}

// ── the needle ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const TOP = -Math.PI / 2, deg = (r) => (r * 180) / Math.PI;
/** a roll of the dice under way on a move of Mount, `resolve` never reached: the clock is the app's own timer */
function throwIt(opts, roll) {
  const f = stand(opts), { a, n } = f, opt = a.optionsFor(n.idx)[0], draws = [];
  a.rng = (tag) => { draws.push(tag); return roll; };
  a.moveChance = () => 0.6;
  a.resolve = (_o, ok) => { f.resolved = ok; };
  let left = 1080;
  a.after = (s, fn) => { assert.equal(s, 1.08, "the verdict's clock is 1.08 s"); f.land = fn; return { id: null, get remaining() { return left; } }; };
  a.flare = (i) => { f.flared = i; };
  a.tensionSweep(opt);
  /** the gauge as the frame `t` seconds after the throw drew it: arcs round the move's orb, and the needle's line */
  f.gauge = (t, now = 10 + t) => {
    left = 1080 - t * 1000;
    const m = a.nodes[opt.idx], y = a._LY ? a._LY(m) : null, d = f.frame(now).map, cy = a._LY(m);
    const arcs = d.filter((q) => q.op === "stroke" && q.path.length === 1 && q.path[0].r && q.path[0].x === m.x && q.path[0].y === cy && /126,224,168|255,110,110/.test(q.style));
    const line = d.filter((q) => q.op === "stroke" && q.path.length === 1 && q.path[0].length === 2 && /^rgba\((255,255,255,.92|255,110,110,.95)\)$/.test(q.style)).map((q) => { const [p, e] = q.path[0]; return { ...q, in: Math.hypot(p[0] - m.x, p[1] - cy), out: Math.hypot(e[0] - m.x, e[1] - cy), at: Math.atan2(e[1] - cy, e[0] - m.x) }; });
    return { arcs, line: line[0], lines: line.length };
  };
  return Object.assign(f, { opt, draws });
}
/** the needle's turn from 12 o'clock in degrees, nearest to `near` (a line's angle knows no whole turns) */
const turn = (g, near) => { const d = deg(g.line.at - TOP); return d + 360 * Math.round((near - d) / 360); };

test("the needle is drawn back 14 degrees while the move waits, slowing, then thrown: past the roll by a fiftieth of its way, 1 to 7 degrees, and exactly on it at the verdict", () => {
  const f = throwIt({}, 0.5), wait = [], swing = [];
  for (let t = 0; t <= 0.3801; t += 0.038) wait.push(turn(f.gauge(t), 0));
  assert.ok(Math.abs(wait[0]) < 1e-6 && Math.abs(turn(f.gauge(0.38), 0) + 14) < 1e-6, `from 0 to -14 (${wait[0]}, ${wait.at(-1)})`);
  for (let i = 1; i < wait.length; i++) assert.ok(wait[i] < wait[i - 1], "back all the way, never forward");
  assert.ok(wait[1] - wait[0] < 3 * (wait.at(-1) - wait.at(-2)), "slowing: the first step is the longest by far");
  for (let t = 0.38; t < 1.0801; t += 0.01) swing.push(turn(f.gauge(t), 90));
  const over = (roll) => { const g = throwIt({}, roll), end = roll * 360; let far = -99, d = -14; for (let t = 0.38; t < 1.0801; t += 0.005) { d = turn(g.gauge(t), d); far = Math.max(far, d - end); } return far; };   // (each frame's angle next to the last one's)
  for (const [roll, least, most] of [[0.1, 0.8, 1.2], [0.5, 3.6, 4.2], [0.99, 7, 7.6]]) { const past = over(roll); assert.ok(past > least && past < most, `at ${roll} past the roll by ${past.toFixed(2)} degrees`); }
  assert.ok(Math.abs(turn(f.gauge(1.08), 180) - 180) < 1e-6, "on the roll at the verdict");
  for (const roll of [0.004, 0.21, 0.599, 0.6, 0.601, 0.93, 0.999]) assert.ok(Math.abs(turn(throwIt({}, roll).gauge(1.08), roll * 360) - roll * 360) < 1e-6, `on ${roll}`);
});

test("the ring is 22 map units, 44 px out at least and 72 at most at every size and zoom; the needle reaches no further than 99", () => {
  let capped = 0, whole = 0, raised = 0;
  for (const size of SIZES) for (const zoom of [0.3, 1, 2.5]) {
    const f = throwIt({ size, zoom }, 0.5), g = f.gauge(0.2), r = g.arcs[0].path[0].r;
    assert.equal(g.arcs.length, 1); assert.equal(g.lines, 1);
    assert.ok(Math.abs(r * f.scale - Math.max(44, Math.min(72, 22 * f.scale))) < 1e-6, `${size[0]} zoom ${zoom}: ${(r * f.scale).toFixed(1)} px`);
    assert.ok(g.line.out * f.scale < 99 && Math.abs(g.line.out / r - 30 / 22) < 1e-9 && Math.abs(g.line.in / r - 14 / 22) < 1e-9);
    if (r < 21.99) capped++; else if (r > 22.01) raised++; else whole++;
  }
  assert.ok(capped && whole && raised, `premise: all three cases met (${capped} capped, ${whole} whole, ${raised} raised)`);
});

test("the verdict stays on the gauge 0.45 s: in the band a ring leaves it, outside band and needle turn red; the dice and the clock are untouched", () => {
  for (const [roll, hit] of [[0.3, true], [0.8, false]]) {
    const f = throwIt({}, roll), { a } = f;
    f.gauge(1.08); a.now = 11.08; f.land();
    assert.deepEqual([f.draws, f.resolved, a._sweep], [["resolve"], hit, null], "one draw, its verdict, the live sweep over");
    assert.deepEqual(f.beats.map((b) => b.beat), hit ? ["sweep_start", "sweep_land", "detonation"] : ["sweep_start", "sweep_land", "hit_stop"]);
    const at = (v) => f.gauge(1.08, 11.08 + v), g = at(0.1);
    assert.ok(Math.abs(turn(g, roll * 360) - roll * 360) < 1e-6, "it stands where it stopped");
    if (hit) {
      assert.equal(g.arcs.length, 2, "the band, and the ring that leaves it"); assert.match(g.arcs[0].style, /126,224,168,\.95/);
      const later = at(0.3); assert.ok(later.arcs[1].path[0].r > g.arcs[1].path[0].r && g.arcs[1].path[0].r > g.arcs[0].path[0].r && later.arcs[1].alpha < g.arcs[1].alpha, "outward, fading");
      assert.ok(later.arcs[1].path[0].r * f.scale < 98, "and never further out than the needle"); assert.match(g.line.style, /255,255,255/);
    } else { assert.equal(g.arcs.length, 1); assert.match(g.arcs[0].style, /255,110,110/); assert.match(g.line.style, /255,110,110/); assert.ok(a._shake, "the map's own shake, as before"); }
    assert.equal(at(0.44).lines, 1, "still there at 0.44 s"); assert.ok(at(0.44).line.alpha < 0.2, "on its way out");
    assert.deepEqual([at(0.46).lines, at(0.46).arcs.length], [0, 0], "gone at 0.46 s");
    const g2 = throwIt({}, roll); g2.gauge(1.08); g2.a.now = 11.08; g2.land(); g2.a.clearEngagement();
    assert.deepEqual([g2.gauge(1.08, 11.1).lines, g2.a._swept], [0, null], "and gone at once when the board is taken away");
  }
});

test("reduced motion: the needle is never anywhere but on the roll, it and the band fade in, no ring leaves and the map does not shake", () => {
  for (const roll of [0.3, 0.8]) {
    const f = throwIt({ calm: true }, roll), seen = [];
    for (let t = 0; t <= 1.0801; t += 0.04) { const g = f.gauge(t); seen.push([g.arcs[0].alpha, g.line.alpha]); assert.ok(Math.abs(turn(g, roll * 360) - roll * 360) < 1e-6, "on the roll at " + t.toFixed(2)); }
    assert.ok(seen[0][0] === 0 && seen.find((s) => s[0] === 1) && seen.every((s, i) => !i || (s[0] >= seen[i - 1][0] && s[1] >= seen[i - 1][1])), "both come in and stay");
    assert.ok(seen[15][1] === 0 && Math.abs(f.gauge(1.08).line.alpha - 1) < 1e-9, "the needle only before the verdict, whole at it");
    f.a.now = 11.08; f.land(); assert.equal(f.gauge(1.08, 11.2).arcs.length, 1, "no ring"); assert.ok(!f.a._shake, "no shake");
  }
});

// ── the landing ────────────────────────────────────────────────────────────────────────────────────────────────────────────
test("a landing's lights leave 0.04 s apart, all within 0.2 s however big the hand, and each takes 0.5 s", () => {
  const { a, n } = stand(), many = a.nodes.filter((q) => q.ty === "transitions").map((q) => q.idx);
  for (const size of [1, 2, 4, 6, 7, 31, 60]) {
    a.startLandRipple(n.idx, many.slice(0, size));
    const t0 = a.ripples.map((r) => r.t0 - a.now), gap = Math.min(0.04, 0.2 / (size - 1));
    assert.equal(a.ripples.length, size); assert.ok(a.ripples.every((r) => r.dur === 0.5 && r.a === n.idx));
    t0.forEach((t, i) => assert.ok(Math.abs(t - i * gap) < 1e-9, `light ${i} of ${size}`));
    assert.ok(t0.at(-1) <= 0.2 + 1e-9); assert.ok(Math.abs(a._wayT - a.now - 0.6) < 1e-9, "the arrowheads' turn comes 0.6 s after the landing");
  }
});

test("the arrowheads that show direction come in from 0.6 s, on each line only once its own light is there, and are whole within 1 s", () => {
  const f = stand(), { a, n } = f, hand = a.optionsFor(n.idx).map((o) => o.idx);
  const ink = (d) => d.lights.filter((q) => q.op === "fill" && q.path.length).map((q) => +q.style.match(/,\s*([\d.e-]+)\)$/)[1]);
  const full = ink(f.frame(10)); assert.ok(full.length > 5 && Math.min(...full) > 0.3, `premise: ${full.length} ways lit before`);
  // one fill a way, in the ways' order: each with its own line's light, if the landing sent one along it
  const by = (t) => { const d = f.frame(10 + t).lights.filter((q) => q.op === "fill"); assert.equal(d.length, a._ways.length); return d.map((q, i) => ({ x: ink({ lights: [q] })[0], light: a.ripples.find((r) => r.b === a._ways[i].n.idx) })).filter((q) => q.x != null); };
  a.now = 10; a.startLandRipple(n.idx, hand); let shared = 0, late = 0, first = null;
  for (let t = 0; t < 1.0001; t += 0.02) for (const { x, light } of by(t)) {
    if (t < 0.6 - 1e-9) assert.equal(x, 0, "none before 0.6 s, at " + t.toFixed(2));
    if (light && 10 + t < light.t0 + light.dur - 1e-9) { shared++; if (t > 0.6) late++; assert.equal(x, 0, "never on a line whose light is under way, at " + t.toFixed(2)); }
    if (x > 0) first ??= t;
  }
  assert.ok(shared > 50 && late > 0, `premise: lines with a light under way were read (${shared}), some after 0.6 s (${late})`); assert.ok(first < 0.65, "from 0.6 s on: " + first);
  const end = by(1.001).map((q) => q.x); assert.ok(end.length > 5); end.forEach((x, i) => assert.ok(Math.abs(x - full[i]) < 0.02, "every line whole 1 s after the landing"));
  // a first opening's lights leave as its camera lands: until then the arrowheads wait, and never for ever (a drag cancels the opening)
  const g = stand(), op = (g.a._camOpen = { rip: [n.idx, hand], landed: false, cancelled: false });
  assert.ok(ink(g.frame(10)).every((x) => x === 0), "none before the camera lands"); op.cancelled = true;
  assert.ok(Math.min(...ink(g.frame(10.05))) > 0.3, "there once the opening is cancelled");
});

test("a landing whose place lies under a card in its first frames: the arrowheads wait for the lights there too", () => {
  // the picked move's card still lies over the place the move leads to for a frame or three, and the arrowheads stand still under it
  const f = stand(), { a, n } = f, y = a.H / 2, hand = a.optionsFor(n.idx).map((o) => o.idx);
  const ink = () => f.frame().lights.filter((q) => q.op === "fill" && q.path.length).map((q) => +q.style.match(/,\s*([\d.e-]+)\)$/)[1]);
  a._nameBlocks = () => ({ blocks: [{ l: 0, r: a.W, t: y - 60, b: y + 60 }], l: 0, r: a.W, b: a.H, v: "" });
  a.now = 10; const before = ink(); assert.ok(before.length > 5 && Math.min(...before) > 0.3, `premise: ${before.length} arrowheads stand round the card at rest`);
  a.startLandRipple(n.idx, hand); let read = 0;
  for (let t = 0; t < 0.59; t += 0.03) { a.now = 10 + t; for (const x of ink()) { read++; assert.equal(x, 0, "none before 0.6 s, at " + t.toFixed(2)); } }
  assert.ok(read > 100, `premise: lines read (${read})`);
  a.now = 11.01; assert.ok(Math.min(...ink()) > 0.3, "whole 1 s after the landing, though the card still lies there");
});

// ── the word at the move under way ──────────────────────────────────────────────────────────────────────────────
test("your own move is an attempt, and an attack only where it is a submission: in the roll, and in its replay", () => {
  const said = {};
  for (const ty of ["transitions", "submissions"]) {
    const { a, n } = stand(), opt = a.optionsFor(n.idx).find((o) => o.node.ty === ty); assert.ok(opt, "premise: Mount deals one of " + ty);
    for (const k of ["releaseCamera", "startExecution", "_flushLandSkipDebt", "_disarmLandClock", "executionEvent", "_prefetchLandDeck", "_askOnTheWay", "startTravel", "setEvent", "_replayAim", "_renderReplayBar"]) a[k] = () => {};
    a._hideMoves = () => false; a.after = () => null; a.enterAttempt(opt, null); assert.ok(a.activeMove, "premise: the move is under way"); said[ty] = [a.activeMove.verb];
    for (const actor of ["you", "opp"]) { a.activeMove = null; a._replay = { i: -1, steps: [{ kind: "move", from: n.idx, via: opt.idx, to: n.idx, actor, name: "x" }] }; a._replayStep(); said[ty].push(a.activeMove.verb); }
  }
  assert.deepEqual(said, { transitions: ["Attempting", "Attempting", "Defending"], submissions: ["Attacking", "Attacking", "Defending"] });
});

// ── the place a move leaves ─────────────────────────────────────────────────────────────────────────────────────
test("the place you leave goes out with the light and stays out until the exchange leads back to it; the camera's hold changes nothing", () => {
  const f = stand(), { a, n } = f, move = a.optionsFor(n.idx).find((o) => o.node.ty === "transitions").idx, dest = a.nodes.find((q) => q.ty === "positions" && q.t === "Side Control Top").idx;
  // the resting glow: one filled disc round the place, at least 44 px, in a gradient (its strength is in the gradient's first colour; the
  // travelling light is a disc too, white, and stands there as it leaves)
  let stops = []; const make = a.ctx.createRadialGradient; assert.ok(make);
  a.ctx.createRadialGradient = (x, y) => ({ at: [x, y], addColorStop(k, c) { if (k === 0) this.white = /255,\s*255,\s*255/.test(c), this.first = +c.match(/,\s*([\d.e-]+)\)$/)[1]; } });
  const glow = () => { const r = Math.max(44 / f.scale, 0) - 1e-9; stops = f.frame().map.filter((q) => q.op === "fill" && q.style?.at && !q.style.white && q.path.length === 1 && q.path[0].r >= r && q.path[0].x === n.x && q.path[0].y === a._LY(n)); assert.ok(stops.length < 2, "one glow"); return stops[0]?.style.first ?? 0; };
  a.now = 20; const rest = glow(); assert.ok(rest > 0.05, `premise: the place glows at rest (${rest})`);
  for (const camera of [true, false]) {
    a._execution = { idx: move, card: null, camera, result: false }; a.activeMove = { idx: move, verb: "Attempting", col: { r: 94, g: 149, b: 255 } };
    a.pulse = { path: [n.idx, move], seg: 0, t: 0, done: false }; assert.ok(glow() > 0.9 * rest, "it streams into the light as that leaves");
    a.pulse.t = 0.35; const half = glow(); assert.ok(half > 0.3 * rest && half < 0.7 * rest, "half way out");
    a.pulse.t = 0.8; assert.equal(glow(), 0, "out: the light has left");
    Object.assign(a.pulse, { seg: 1, t: 0, done: true }); assert.equal(glow(), 0, "out while the move is decided");
    a._execution.result = true; a.pulse = { path: [move, dest], seg: 0, t: 0.5, done: false, onArrive() {} }; assert.equal(glow(), 0, "out on the way to the landing");
    a.pulse.done = true; assert.equal(glow(), 0, "out in the frame the light arrives, a frame before the place is yours");
    a.pulse.onArrive = null; a.currentPos = dest; assert.equal(glow(), 0, "out until the landing has the map");
    const ex = a._execution; a._execution = null; assert.equal(glow(), 0, "out while the landing waits for its own choices, the exchange already over"); a._execution = ex;
    // a miss that leaves you where you stood: it is your place again
    a.currentPos = n.idx; a.pulse = { path: [n.idx, move], seg: 1, t: 0, done: true }; assert.ok(glow() > 0.9 * rest, "lit again when the exchange leads back");
    a.pulse.path = [move, move]; assert.equal(a._exchangeAt(), n.idx, "a staged move that fails leaves you where you stood");
    a._execution = a.activeMove = a.pulse = null; assert.ok(glow() > 0.9 * rest, "and at rest");
  }
});

/** the app's own timers on this file's clock, a frame at a time: the light goes on, `each` reads the picture (until it says so), then the timers run: as in
 *  the app, where a light's arrival is drawn once before its callback */
function clock(a) {
  let q = []; a.after = (s, fn) => { q.push([a.now + s, fn]); return { id: null, remaining: 0 }; };
  return (each, frames = 1200) => { for (let i = 1; i <= frames; i++) { a.now += 1 / 60; a.updateTravel(1 / 60); if (each(i)) return i; const due = q.filter((e) => e[0] <= a.now); q = q.filter((e) => e[0] > a.now); for (const [, fn] of due) fn(); } return frames; };
}
/** the resting glow of a place in the frame drawn now: 0 to 1 of its strength */
function glows(f) {
  const { a } = f; a.ctx.createRadialGradient = (x, y) => ({ at: [x, y], addColorStop(k, c) { if (k === 0) this.white = /255,\s*255,\s*255/.test(c), this.first = +(c.match(/,\s*([\d.e-]+)\)$/)?.[1] ?? 0); } });
  // (`litK` 0 for the read: the bloom of a node just lit is a disc there too, and not what is asked)
  return (m) => { const lit = a.nodes.map((z) => z.lit); for (const z of a.nodes) z.lit = -99; const s = f.frame().map.filter((z) => z.op === "fill" && z.style?.at && !z.style.white && z.path.length === 1 && z.path[0].r >= 44 / f.scale - 1e-9 && z.path[0].x === m.x && z.path[0].y === a._LY(m)); a.nodes.forEach((z, i) => { z.lit = lit[i]; }); return s.reduce((t, z) => t + z.style.first, 0); };
}
/** standing at Mount, top, with the parts of an exchange that are no light put away */
function exchange() {
  const f = stand(), { a } = f; for (const k of ["setEvent", "executionEvent", "clearOptions", "_chainArticle", "_chainLine", "_chainBack", "flashFx", "_ensureGameplanRuntime", "requestFrame", "_live", "showCenter", "_endBoard", "ladderMove", "clearTimers", "applyDeckVisibility"]) a[k] = () => {};
  a.evRef = { current: null }; a.belts = {}; a.rollLog = []; a.maxMoves = 99; a.moveCount = 1; a.now = 20;
  return Object.assign(f, { run: clock(a), glow: glows(f), at: (t) => a.nodes.find((z) => z.ty === "positions" && z.t === t), move: a.optionsFor(f.n.idx).find((o) => o.node.ty === "transitions") });
}

test("a roll that ends on its last move: the place that move landed on is the lit one, and the place it left stays out", () => {
  const { a, n, run, glow, move } = exchange(), rest = glow(n), end = a.endRound; let over = 0; a.maxMoves = 2; assert.ok(rest > 0.05);
  a.endRound = function (...x) { end.apply(this, x); over = a.now; };
  a._execution = { idx: move.idx, card: null, camera: true, result: true }; a.enterSuccessCal(move, null); const dest = a.nodes[a.pulse.path[1]]; assert.notEqual(dest.idx, n.idx, "premise: it leads elsewhere");
  let read = 0, after = 0;
  run(() => { read++; assert.equal(glow(n), 0, `the place it left, ${over ? "after the round's end" : "before it"}`); if (over) { after++; assert.ok(glow(dest) > 0.7 * rest, "the place it landed on"); } return over && a.now > over + 1; });
  assert.ok(read > 60 && after > 30, `read ${read}, ${after} after the end`);
});

test("a finish: the submission is the lit one at the round's end, not the place it was played from", () => {
  const { a, n, glow } = exchange(), sub = a.optionsFor(n.idx).find((o) => o.node.ty === "submissions"), m = a.nodes[sub.idx], rest = glow(n);
  a._execution = { idx: sub.idx, card: null, camera: true, result: true }; a.pulse = { path: [n.idx, sub.idx], seg: 1, t: 0, done: true }; a.enterSuccessCal(sub, null);
  assert.equal(a._lastFinish.idx, sub.idx, "premise: the round is over"); a.now += 1.2;   // (the map is dim for 1.1 s while a finish burns)
  assert.equal(glow(n), 0, "the place it was played from"); assert.ok(glow(m) > 0.7 * rest, "the finish");
});

test("the opponent's move that lands elsewhere: the place you stood does not flash in the frame his light arrives", () => {
  const { a, n, run, glow, at } = exchange(), dest = at("Side Control Top"); let landed = 0, done = 0; a.enterLand = () => { landed = 1; };
  a.rng = (tag) => (tag === "opp-finish" ? 0.999 : 0.01); a.drawOutcome = () => ({ to: "x", result: "success" }); a.resolveOutcomeTo = () => ({ idx: dest.idx, role: "bottom" });   // (his move leads to Side Control: any other place would do)
  a.pulse = { path: [n.idx, n.idx], seg: 1, t: 0, done: true }; a.opponentDefend(); const last = a.nodes[a.pulse.path.at(-1)]; assert.ok(a.pulse.path.length === 3 && last.idx !== n.idx, "premise: his move leads elsewhere");
  run(() => { if (a.pulse.done) { done++; assert.equal(glow(n), 0, `frame ${done} of his light's arrival`); } return landed; });
  assert.ok(landed && done > 20, `read ${done} frames from the arrival to the landing`);
});

test("a move that misses and leaves you where you stood: your place is the lit one, not the move, from the hand and staged", () => {
  for (const staged of [false, true]) for (const cal of [false, true]) {
    const { a, n, run, glow, move } = exchange(), rest = glow(n), m = a.nodes[move.idx]; let his = 0, missed = 0, read = 0; a.opponentDefend = () => { his = 1; };
    if (staged) a.focusIdx = move.idx; a.resolveOutcomeTo = () => ({ idx: n.idx, role: "top" }); a._execution = { idx: move.idx, card: null, camera: true, result: false };
    a.startTravel([staged ? move.idx : n.idx, move.idx], () => { missed = 1; a._execution.result = true; if (cal) a.enterFailCal(move, { to: "x", result: "failure" }); else a.enterFail(move); });
    run(() => { if (missed && !his) { read++; assert.ok(glow(n) > 0.7 * rest, `the place you stand on (${staged ? "staged" : "from the hand"})`); assert.equal(glow(m), 0, "the move"); } return his; });
    assert.ok(his && read > 30, `read ${read} frames until the opponent's turn`);
  }
});

test("reduced motion: nothing travels and nothing waits, every move's orb is lit in the landing's own frame and the arrowheads stand", () => {
  const f = stand({ calm: true }), { a, n } = f, hand = a.optionsFor(n.idx).map((o) => o.idx);
  a.startLandRipple(n.idx, hand);
  assert.equal(a.ripples.length, 0); assert.ok(hand.length > 5 && hand.every((i) => a.nodes[i].lit === a.now));
  const fills = f.frame(10.05).lights.filter((q) => q.op === "fill" && q.path.length);
  assert.ok(fills.length > 5 && fills.every((q) => !/,\s*0\)$/.test(q.style)), "arrowheads at once");
});

// ── the opponent's turn ────────────────────────────────────────────────────────────────────────────────────────────────────
/** the chain's marks this frame drew: lines and heads by colour, crosses by theirs (this pass draws in screen px) */
function chain(f, now) {
  const d = f.frame(now).map, is = (q, c) => typeof q.style === "string" && q.style.replace(/\s/g, "").startsWith("rgba(" + c);
  return { legs: f.a._lastChain ? f.a._lastChain.legs : [], yours: d.filter((q) => q.op === "stroke" && q.dash && is(q, "94,149,255")), his: d.filter((q) => q.op === "stroke" && is(q, "255,140,100") && q.w === 2.4),
    cross: d.filter((q) => q.op === "stroke" && is(q, "255,110,110") && q.path.length === 2 && q.w === 1.8).map((q) => q.path[0][1][0] - q.path[0][0][0]) };
}
function turnOf(opts) {
  const f = stand({ zoom: 6, ...opts }), { a, n } = f, own = a.optionsFor(n.idx).filter((o) => o.res >= 0), far = (i, j) => Math.hypot(a.nodes[i].x - a.nodes[j].x, a.nodes[i].y - a.nodes[j].y);
  const miss = own.reduce((m, o) => (far(n.idx, o.idx) > far(n.idx, m.idx) ? o : m)), def = own.filter((o) => o.idx !== miss.idx).reduce((m, o) => (far(n.idx, o.idx) > far(n.idx, m.idx) ? o : m));
  a._chainArticle = () => {}; a._ensureGameplanRuntime = () => {};
  a.pulse = { path: [n.idx, miss.idx], seg: 1, t: 0, done: true };   // (as at a real miss: his travel to the move is over, and still there)
  a._chainOn([{ a: n.idx, b: miss.idx, who: "you", res: "failure" }]);
  return Object.assign(f, { P: n.idx, miss: miss.idx, def: def.idx });
}
const len = (L) => Math.hypot(L.x2 - L.x1, L.y2 - L.y1);

test("his failed arrow is drawn out in 0.3 s, and only then is the cross stamped on it, from 2.2 times its size", () => {
  const f = turnOf(), at = (t) => chain(f, 10 + t), lens = [0.05, 0.1, 0.15, 0.2, 0.25, 0.31].map((t) => { const c = at(t); if (t < 0.3) assert.equal(c.cross.length, 0, "no cross yet at " + t); return len(c.legs[0]); });
  for (let i = 1; i < lens.length; i++) assert.ok(lens[i] > lens[i - 1], "the tip only goes on: " + lens.map((x) => x.toFixed(0)));
  assert.ok(lens[2] < 0.7 * lens[5], "half way in time is not the whole arrow");
  const sizes = []; for (let t = 0.32; t < 1.2; t += 0.02) sizes.push(at(t).cross[0]);
  assert.ok(sizes[0] > 1.7 * 7 && Math.min(...sizes) < 7 && Math.abs(sizes.at(-1) - 7) < 0.05, `from ${sizes[0].toFixed(1)} px to 7 (${Math.min(...sizes).toFixed(2)} on the way)`);
});

test("each of the opponent's arrows grows at the pulse that runs it: the tip is the pulse, the next leg is not there before its turn", () => {
  const f = turnOf(), { a, P, def, miss } = f, path = [P, def, P]; a.now = 12;
  a._chainOn([{ a: P, b: def, who: "opp" }, { a: def, b: P, who: "opp" }]); a._chain.opp = 12;
  a.pulse = { path, seg: 0, t: 0, done: false };
  assert.equal(chain(f, 12.3).legs.filter((L) => L.who === "opp").length, 0, "nothing of his before the pulse leaves");
  const sc = f.scale, px = (h) => [(h.x - a.cam.cx) * sc + a.W / 2, (h.y - a.cam.cy) * sc + a.H / 2]; let met = 0, last = 0;
  for (const seg of [0, 1]) for (let t = 0.1; t < 1; t += 0.1) {
    Object.assign(a.pulse, { seg, t }); const legs = chain(f, 12.5 + seg + t).legs.filter((L) => L.who === "opp"), L = legs.at(-1), h = px(a.headPos());
    assert.equal(legs.length, seg + 1, "one leg a seg"); const off = Math.hypot(L.x2 - h[0], L.y2 - h[1]);
    if (t > 0.35 && t < 0.65) { assert.ok(off < 1.5, `the tip is the pulse (${off.toFixed(1)} px off at ${seg}/${t.toFixed(1)})`); met++; }
    if (seg) assert.equal(Math.round(len(legs[0])), last, "the first leg stays whole"); else last = Math.round(len(L));
  }
  assert.ok(met >= 4, "premise: the tip was read under way");
  Object.assign(a.pulse, { seg: 2, t: 0, done: true });
  const whole = chain(f, 15).legs; assert.equal(whole.length, 3); a.pulse = { path: [P, miss], seg: 0, t: 0.1, done: false };
  assert.deepEqual(chain(f, 15.1).legs, whole, "a later pulse over the same two places takes nothing back");
});

test("a turn that stands still lets the map sleep: an arrow asks for no picture of its own while a light runs on it; his own arrow and its cross ask until they stand", () => {
  const f = turnOf(), { a, P, def } = f, asks = (t) => { const why = [], was = a._live; a._live = (w) => why.push(w); chain(f, t); a._live = was; return why.filter((w) => w === "chain").length; };
  a.paused = true;   // (both run on the wall clock, paused or not: a picture less and they would stop half way)
  for (const [t, what] of [[10.27, "his own arrow under way, the path itself faded in (0.25 s)"], [10.35, "the cross landing"]]) assert.ok(asks(t) > 0, what);
  assert.equal(asks(11.5), 0, "both stand");
  a._chainOn([{ a: P, b: def, who: "opp" }, { a: def, b: P, who: "opp" }]); a._chain.opp = 12;
  for (const [seg, t] of [[0, 0], [0, 0.4], [1, 0.4]]) { a.pulse = { path: [P, def, P], seg, t, done: false }; assert.equal(asks(14), 0, `the light stands at ${seg}/${t}: it is kept awake by the light alone (updateTravel)`); }
});

test("a turn that is left grows no further: what was drawn fades as it stood; one that lands stays whole", () => {
  for (const [way, landed] of [["left", false], ["landed", true]]) {
    const f = turnOf(), { a, P, def } = f, his = (t) => chain(f, t).legs.filter((L) => L.who === "opp");
    a._chainOn([{ a: P, b: def, who: "opp" }, { a: def, b: P, who: "opp" }]); a._chain.opp = 12; a.pulse = { path: [P, def, P], seg: 0, t: 0.35, done: false };
    const under = his(13); assert.equal(under.length, 1, "premise: his first arrow is under way, the second not begun");
    if (landed) { Object.assign(a.pulse, { seg: 2, t: 0, done: true }); assert.equal(his(14).length, 2, "premise: the light is there, both are whole"); }
    const last = landed ? his(14) : under; a.now = 14; a.pulse = null; a._chainEnd(landed);
    for (const t of [14.02, 14.2, 14.5]) assert.deepEqual(his(t), last, `${way}, ${(t - 14).toFixed(2)} s later`);
  }
});

test("reduced motion: the whole path is there at once, its cross at its own size", () => {
  const f = turnOf({ calm: true }), { a, P, def } = f;
  const c = chain(f, 10.02); assert.equal(c.legs.length, 1); assert.ok(Math.abs(c.cross[0] - 7) < 1e-6);
  const L0 = len(c.legs[0]); a._chainOn([{ a: P, b: def, who: "opp" }, { a: def, b: P, who: "opp" }]); a._chain.opp = 10.02; a.pulse = { path: [P, def, P], seg: 0, t: 0, done: false };
  const d = chain(f, 10.04); assert.equal(d.legs.length, 3, "both of his legs before the pulse leaves"); assert.equal(len(d.legs[0]), L0);
});
