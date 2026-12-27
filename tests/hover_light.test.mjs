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
//   Q1  the clock carried while the node was unlit (`_updateHover` without `lit`)  → "a rest that was unlit…"
//   Q2  the star's light tested on its whole box again (`_hoverLit`)               → "on the star's own button…"
//   RP2 over a roll, the pulse to any node under the mouse (no `optionIdxs`)       → "over a running roll…"
//   RP4 over a roll, the pulse with the clock held (no `paused`)                   → "over a running roll…"
//   RP6 in the seat's star box, the box's own pair asked (`h.idx` for `p`)        → "over a running roll…"
//   RP7 the roll's pulse carries no clock (`lit` without `_lastRollPulse`)         → "over a running roll…"
//   RP8 a pointer that is not a mouse sent the roll's pulse (no `m`)              → "over a running roll…"
//   M1  in the box over a roll, the clock carried by the pair (`star.idx`), not by `p` → "over a running roll…" (a jitter in the box)
//   M1b out of the box on its pick's orb, the clock carried by `idx` alone            → "over a running roll…" (out of the box)
//   G   `best >= 0` dropped from the box's carry (-1, nothing pulsed, counts as pulsed) → "over a running roll…" (no orb in reach)
// `frame` publishes what draw() publishes for the next move to read (`_lastHoverLit`, then `_lastRollPulse` where nothing is
// lit), with no canvas: the two lines of draw() that write them, asked of the app's own `_hoverLit` and `_rollPulseIdx`.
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
const frame = (a) => { a._lastHoverLit = lit(a); a._lastRollPulse = a._lastHoverLit < 0 ? a._rollPulseIdx(a._LY, SC) : -1; };
const rolling = (a, dealt) => { a._roam = false; a.paused = false; a._played = true; a.currentPos = 0; a.optionIdxs = dealt; };   // a roll in play at X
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

// THE OTHER SIDE OF THE PLACE A ROLL BEGINS AT (v1.430.2): X and Y are the pair, Z another place.
test("in a roll nothing was played in, the pair's other side is lit and pressed; the own orb and another place are not", () => {
  const first = (more = {}) => { const a = app(); a.nodes[0].pi = 1; a.nodes[1].pi = 0; a._seatStarAnchors = []; rolling(a, []); return Object.assign(a, { rollLog: [{}], _rollActed: false, _lastOutcome: null }, more); };
  const asks = (a) => [0, 1, 2].map((i) => !!a._pressSelects(i));
  const a = first();
  assert.ok(a._played && !a.paused && !a._roam, "premise: the clock has run over the dealt hand");
  assert.deepEqual(asks(a), [false, true, false], "standing on X: Y alone");
  move(a, 433, 428);
  assert.deepEqual([lit(a), press(a, 433, 428)], [1, 1], "a mouse resting on Y lights it, and a press there selects it");
  move(a, 530, 470);
  assert.deepEqual([lit(a), press(a, 530, 470)], [-1, -1], "on Z nothing is lit, and a press there leaves");
  assert.deepEqual(asks(first({ currentPos: 1 })), [true, false, false], "standing on Y: X alone");
  assert.deepEqual(asks(first({ rollLog: [] })), [false, true, false], "on the way in, before the hand is dealt");
  for (const [what, more] of [["a move was committed, though it left the player where they stood", { _rollActed: true }], ["a second place was reached", { rollLog: [{}, {}] }],
    ["the roll has its verdict", { _lastOutcome: "win" }], ["the drawer is open", { deckShown: true, _paneAutoPaused: true, paused: true, _keepDrawer: () => false }],
    ["the pair is drawn as one orb", { _lodK: 0.2 }], ["no place is chosen yet", { currentPos: null }]])
    assert.deepEqual(asks(first(more)), [false, false, false], what + ": nothing is selected");
});

test("a 1 px jitter on the same node keeps the pulses' clock; leaving and coming back starts it again (R3)", () => {
  const a = app();
  move(a, 400, 400); frame(a);
  assert.deepEqual([a._hover.pt, a._lastHoverLit], [10, 0], "premise: the rest's clock, the node lit");
  a.now = 17; move(a, 401, 400); frame(a);
  assert.deepEqual([a._hover.idx, a._hover.pt, a._hover.t], [0, 10, 17], "a jitter: the same node, its pulses' clock kept (the name's rest moves)");
  a.now = 17.5; move(a, 420, 410); frame(a);
  assert.deepEqual([a._hover.idx, !!a._hover.star, a._hover.pt], [0, true, 10], "into its star box: the same pair, the clock kept");
  a.now = 18; move(a, 530, 470); frame(a);
  assert.deepEqual([a._hover.idx, a._hover.pt], [2, 18], "another node: its own clock");
  a.now = 19; move(a, 400, 400); frame(a);
  assert.deepEqual([a._hover.idx, a._hover.pt], [0, 19], "back on the first: a new rest, a new clock");
});

test("a rest that was unlit carries no clock: once lit, its pulses count from the light (Q1)", () => {
  const a = app();
  rolling(a, []);   // a roll in play, nothing dealt under the mouse: no light, no roll's pulse
  move(a, 400, 400); frame(a);
  assert.deepEqual([a._hover.idx, a._hover.pt, a._lastHoverLit, a._lastRollPulse], [0, 10, -1, -1], "premise: the mouse rests on X, nothing lit, no pulse");
  a.now = 17; move(a, 401, 400); frame(a);
  assert.equal(a._hover.pt, 17, "a jitter on the unlit node: a new clock (the old rest's pulses would be spent when it lights)");
  a._roam = true;   // the roll left: a press on X selects it
  a.now = 18; move(a, 401, 401); frame(a);
  assert.deepEqual([a._hover.pt, a._lastHoverLit], [18, 0], "the first move where it lights: its clock from there");
  a.now = 25; move(a, 400, 400); frame(a);
  assert.equal(a._hover.pt, 18, "lit, a jitter keeps it (R3)");
});

test("on the star's own button: lit only while the button is under the mouse, its own square, not the label's box (Q2)", () => {
  const a = app();
  move(a, 466, 420, STAR);
  assert.equal(lit(a), 0, "premise: on the star's own button, the pair lit");
  a._seatStarAnchors = [{ idx: 0, roleX: 421, x: 476, y: 420 }];   // the camera carried the label 10 px right: the button still under the mouse
  assert.equal(lit(a), 0, "the button 10 px off, still under the mouse (its half is 14 px): lit");
  a._seatStarAnchors = [{ idx: 0, roleX: 431, x: 486, y: 420 }];   // 20 px: the mouse on the label, inside its box, off the button
  assert.equal(lit(a), -1, "the button 20 px off, the mouse on the label's box (a press there is the map's): nothing lit");
});

test("over a running roll: a dealt move under the mouse is sent the roll's pulse, nothing lit; none to a move not dealt, with the clock held, or for a touch", () => {
  const a = app();
  rolling(a, [2]);   // Z dealt
  move(a, 530, 470); frame(a);
  assert.deepEqual([a._hover.idx, a._lastHoverLit, a._lastRollPulse], [2, -1, 2], "a mouse on Z, dealt: nothing lit, the roll's pulse to Z");
  a.now = 12; move(a, 531, 470); frame(a);
  assert.deepEqual([a._lastRollPulse, a._hover.pt], [2, 10], "a jitter on it: its pulses' clock kept (Q1's `lit` counts the roll's pulse)");
  a.optionIdxs = [1]; frame(a);
  assert.equal(a._lastRollPulse, -1, "Z not dealt (the hand is Y): none");
  a.optionIdxs = [2]; a.paused = true; frame(a);
  assert.equal(a._lastRollPulse, -1, "the clock held (the drawer open over the roll): none");
  a.paused = false;
  a._updateHover({ type: "pointermove", target: a.canvas, clientX: 530, clientY: 470, pointerType: "touch" }); frame(a);
  assert.deepEqual([a._hover.idx, a._lastRollPulse], [2, -1], "a touch over Z: none");
  a._hover = null; a.optionIdxs = [1];
  move(a, 433, 428); frame(a);
  assert.deepEqual([a._hover.idx, a._hover.p, a._lastHoverLit, a._lastRollPulse], [0, 1, -1, 1], "Y in X's star box (X where you stand): the box keeps X's hover, and Y, the orb a press there picks, is sent the pulse");
  const pt = a._hover.pt;
  a.now = 14; move(a, 434, 428); frame(a);
  assert.deepEqual([a._hover.idx, a._hover.p, a._lastRollPulse, a._hover.pt], [0, 1, 1, pt], "a jitter in the box: Y's pulses' clock kept (the reader's M1 of PR #540)");
  a.now = 16; move(a, 433, 444); frame(a);
  assert.deepEqual([!!a._hover.star, a._hover.idx, a._lastRollPulse, a._hover.pt], [false, 1, 1, pt], "out of the box, still on Y's orb: Y's clock kept");
  a.now = 18; move(a, 433, 440); frame(a);
  assert.deepEqual([!!a._hover.star, a._hover.p, a._lastRollPulse, a._hover.pt], [true, 1, 1, pt], "back into the box on Y: Y's clock kept");
  a._hover = null; a.now = 20; a.optionIdxs = [2];
  move(a, 433, 428); frame(a); a.now = 22; move(a, 434, 428); frame(a);
  assert.deepEqual([a._hover.p, a._lastRollPulse, a._hover.pt], [1, -1, 22], "Y in the box but not dealt: no pulse, so no clock carried (Q1)");
  a._hover = null; a.now = 30;
  move(a, 480, 440); frame(a); a.now = 32; move(a, 481, 440); frame(a);
  assert.deepEqual([a._hover.p, a._lastHoverLit, a._lastRollPulse, a._hover.pt], [-1, -1, -1, 32], "in the box with no orb in reach: nothing lit or pulsed, so no clock carried (Q1)");
});
