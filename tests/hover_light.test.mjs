// THE HOVER'S LIGHT AGREES WITH THE PRESS (HOVER2's rule: a node is lit only where a press would select it), run on the app's
// own `_updateHover`, `_hoverLit` and `_pressSelects` in node, with no browser (the pattern of PR #511's independent reader,
// whose probe found HOVER6's star box lighting one pair where a press selected another: R1 of the re-check, 9 Dec 2026).
// The geometry is the reader's: reading zoom (vw 200 on a 1440x900 canvas, scale 7.2, `_nodeK` 0.4), orbs of r 4 (drawn
// half-width 11.5 px), one label's star box. What a press selects is asked of the app, as the tap router asks it: the pick
// again on the pointerup (`_updateHover`, no box there), then `_pressSelects`.
// MUTANTS (scratch/practice-ux/hover3/mutate3.py, each run against this file):
//   H6  `_hoverLit` without `_pressSelects`                       → "the rule turned under a still mouse"
//   G1  `_hoverLit` without the star box's press pick (`p`)      → "every step of the way…" (lit where a neighbour is pressed)
//   L1o HOVER6's rule back: G1, and the box lit anywhere in it    → both of the first two (on a held page, the label lit too)
//   J1  the pulses' clock not carried (`pt` stamped on every move) → "a 1 px jitter…"
// The journeys (hover-lights.spec.ts, map-sleeps.spec.ts) read the same claims as pixels and frames in a browser.
import { test, after } from "node:test";
import nodeAssert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

let assertions = 0;
const assert = new Proxy(nodeAssert, { get: (target, key) => typeof target[key] === "function"
  ? (...args) => { assertions++; return target[key](...args); } : target[key] });
after(() => { console.log(`asserted hover_light: ${assertions} assertions`); nodeAssert.ok(assertions > 0); });

const source = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const Component = new Function("DCLogic", "React", knowledgeSource + "\n" + source + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });

const W = 1440, H = 900, VW = 200, SC = W / VW;
const toW = (sx, sy) => ({ x: (sx - W / 2) / SC, y: (sy - H / 2) / SC });
// X = orb 0 at (400,400), its label's star box roleX 411, star x 466, y 420 (the box x 375..488, y 398..442).
// Y = orb 1 at (433,428), inside X's box. Z = orb 2 at (530,470), outside it.
function app({ held = false } = {}) {
  const a = Object.create(Component.prototype);
  a.W = W; a.H = H; a.now = 10; a.cam = { cx: 0, cy: 0, vw: VW };
  a.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  a.nodes = [[400, 400], [433, 428], [530, 470]].map(([sx, sy], i) => ({ idx: i, pi: -1, r: 4, ty: "positions", ...toW(sx, sy) }));
  a._rsOk = new Uint8Array(a.nodes.length).fill(1);
  a._LY = (n) => n.y; a._nodeK = 0.4; a._lodK = 1;
  if (held) { a._roam = false; a.paused = true; a._played = false; } else a._roam = true;   // a page's board held, or free roam
  a._seatStarAnchors = [{ idx: 0, roleX: 411, x: 466, y: 420 }];
  return a;
}
const STAR = { closest: () => ({}) };   // the star's own button (`[data-seat-star]`), not the canvas
const move = (a, x, y, target = a.canvas) => a._updateHover({ type: "pointermove", target, clientX: x, clientY: y, pointerType: "mouse" });
const lit = (a) => a._hoverLit(-1, a._LY, SC);
function press(a, x, y) {
  const keep = a._hover;
  try { a._updateHover({ type: "pointerup", target: a.canvas, clientX: x, clientY: y, pointerType: "mouse" }); const i = a._hover ? a._hover.idx : -1; return i >= 0 && a._pressSelects(i) ? i : -1; }
  finally { a._hover = keep; }
}
const line = (x0, y0, x1, y1, n) => Array.from({ length: n + 1 }, (_, s) => [x0 + (x1 - x0) * s / n, y0 + (y1 - y0) * s / n]);

test("every step of the way from a pair's orb to its star, and on to a neighbour's orb in its box: lit only where a press selects it", () => {
  const a = app();
  const steps = [...line(400, 400, 466, 420, 20), ...line(466, 420, 433, 428, 6)];
  let litX = 0, pressY = 0;
  for (const [x, y] of steps) {
    move(a, x, y);
    assert.equal(a._hover?.idx, 0, `(${x.toFixed(0)},${y.toFixed(0)}): the pair keeps the hover the whole way (M1)`);
    const L = lit(a), P = press(a, x, y);
    assert.equal(L, P === 0 ? 0 : -1, `(${x.toFixed(0)},${y.toFixed(0)}): lit ${L}, a press here selects ${P}`);
    if (L === 0) litX++;
    if (P === 1) pressY++;
  }
  assert.ok(litX > 0 && pressY > 0, `premise: the way lit the pair near its orb (${litX}) and crossed a neighbour a press picks (${pressY})`);
  move(a, 433, 428);
  assert.deepEqual([a._hover.idx, lit(a), press(a, 433, 428)], [0, -1, 1], "stopped on the neighbour's orb: the pair keeps the hover, nothing lit, a press selects the neighbour");
  move(a, 466, 420, STAR);
  assert.deepEqual([a._hover.idx, lit(a)], [0, 0], "on the star's own button: the pair lit (a press there is the pair's own)");
});

test("on a held page, the label with no orb in reach lights nothing (a press there would close the page)", () => {
  const a = app({ held: true });
  move(a, 400, 400);
  assert.equal(lit(a), 0, "premise: the pair lit on its orb, a press there selecting it");
  for (const [x, y] of line(400, 400, 462, 405, 10)) move(a, x, y);
  assert.deepEqual([a._hover.idx, press(a, 462, 405), lit(a)], [0, -1, -1], "on its label, no orb in reach: the pair hovered, a press selects nothing, nothing lit");
});

test("the rule turned under a still mouse: the rest's light goes with it (H6)", () => {
  const a = app();
  move(a, 400, 400);
  assert.equal(lit(a), 0, "premise: lit in free roam");
  a._roam = false; a.paused = false;   // a roll in play: a press there leaves it
  assert.deepEqual([!!a._pressSelects(0), lit(a)], [false, -1], "the same rest, the rule turned: nothing lit");
});

test("a 1 px jitter on the same node keeps the pulses' clock; leaving and coming back starts it again (R3)", () => {
  const a = app();
  move(a, 400, 400);
  assert.equal(a._hover.pt, 10, "premise: the rest's clock");
  a.now = 17; move(a, 401, 400);
  assert.deepEqual([a._hover.idx, a._hover.pt, a._hover.t], [0, 10, 17], "a jitter: the same node, its pulses' clock kept (the name's rest moves)");
  a.now = 17.5; move(a, 420, 410);
  assert.deepEqual([a._hover.idx, !!a._hover.star, a._hover.pt], [0, true, 10], "into its star box: the same pair, the clock kept");
  a.now = 18; move(a, 530, 470);
  assert.deepEqual([a._hover.idx, a._hover.pt], [2, 18], "another node: its own clock");
  a.now = 19; move(a, 400, 400);
  assert.deepEqual([a._hover.idx, a._hover.pt], [0, 19], "back on the first: a new rest, a new clock");
});
