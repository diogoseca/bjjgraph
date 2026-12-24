// THREE MOTIONS OF A ROLL (v1.428.0): the needle is thrown and settles, a landing's ways out light up as one, the opponent's turn is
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

test("the needle is drawn back 14 degrees while the move waits, slowing, then thrown: past the roll by 3 to 4 degrees, and exactly on it at the verdict", () => {
  const f = throwIt({}, 0.5), wait = [], swing = [];
  for (let t = 0; t <= 0.3801; t += 0.038) wait.push(turn(f.gauge(t), 0));
  assert.ok(Math.abs(wait[0]) < 1e-6 && Math.abs(turn(f.gauge(0.38), 0) + 14) < 1e-6, `from 0 to -14 (${wait[0]}, ${wait.at(-1)})`);
  for (let i = 1; i < wait.length; i++) assert.ok(wait[i] < wait[i - 1], "back all the way, never forward");
  assert.ok(wait[1] - wait[0] < 3 * (wait.at(-1) - wait.at(-2)), "slowing: the first step is the longest by far");
  for (let t = 0.38; t < 1.0801; t += 0.01) swing.push(turn(f.gauge(t), 90));
  const past = Math.max(...swing) - 180;
  assert.ok(past > 3 && past < 4.5, `past the roll by ${past.toFixed(2)} degrees`);
  assert.ok(Math.abs(turn(f.gauge(1.08), 180) - 180) < 1e-6, "on the roll at the verdict");
  for (const roll of [0.004, 0.21, 0.599, 0.6, 0.601, 0.93, 0.999]) assert.ok(Math.abs(turn(throwIt({}, roll).gauge(1.08), roll * 360) - roll * 360) < 1e-6, `on ${roll}`);
});

test("the ring is 22 map units, and at most 72 px out at every size and zoom; the needle reaches no further than 99", () => {
  let capped = 0, whole = 0;
  for (const size of SIZES) for (const zoom of [0.4, 1, 2.5]) {
    const f = throwIt({ size, zoom }, 0.5), g = f.gauge(0.2), r = g.arcs[0].path[0].r;
    assert.equal(g.arcs.length, 1); assert.equal(g.lines, 1);
    assert.ok(Math.abs(r * f.scale - Math.min(72, 22 * f.scale)) < 1e-6, `${size[0]} zoom ${zoom}: ${(r * f.scale).toFixed(1)} px`);
    assert.ok(g.line.out * f.scale < 99 && Math.abs(g.line.out / r - 30 / 22) < 1e-9 && Math.abs(g.line.in / r - 14 / 22) < 1e-9);
    if (r < 21.99) capped++; else whole++;
  }
  assert.ok(capped && whole, `premise: both cases met (${capped} capped, ${whole} whole)`);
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
