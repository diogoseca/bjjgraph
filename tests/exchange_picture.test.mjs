// THE PICTURE OF AN EXCHANGE, by itself (`shot`, `compose`, `NG_SHOT`: reader.src.js; its owner is `_shot`, app.src.jsx). How calm the camera is over it, frame by
// frame and from real presses, is e2e/journeys/exchange-camera.spec.ts. Here are the four things it promises whatever the map looks like, on a map of
// a few dots, for in the app's own exchanges three of them are seldom needed: a drawn case that needs them today need not need them tomorrow.
// MUTANTS, each red here by name: the width beginning at the rest; the width of a way composed without the one before; no limit; a drawer nobody asks about;
// the limit asked of a picture that begins wider; no limit there; the limit worked out anew for each way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = ["../neural/src/wire-keys.src.js", "../neural/src/meter.src.js", "../neural/src/first-line.src.js", "../neural/src/reader.src.js"]
  .map((p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/^(import |export \{).*$/gm, "")).join("\n");
const { Reader, NG_SHOT } = new Function(source.replace(/^export /gm, "") + "\nreturn { Reader, NG_SHOT };")();

const REST = 1724 * 0.085, W = 390;
/** A reader over a map whose dots stand at `at`, the camera at rest on the first one, `drawer` px of the window behind the drawer. */
function reader(at, vw = REST) {
  const nodes = at.map(([x, y], idx) => ({ idx, pi: -1, x, y, r: 6 })), a = { W, H: 691, graphW: 1724, ROLL_ZOOM: 0.085, now: 0, nodes, drawer: 0,
    cam: { cx: at[0][0], cy: at[0][1], vw }, camTarget: { cx: at[0][0], cy: at[0][1], vw, _paneFraction: 0 }, pulse: null, _execution: null,
    pairMid: (n) => n, _paneLayout: () => ({ left: a.drawer, shift: a.drawer / 2 }), _viewRect: () => ({ left: a.drawer, right: W, top: 78, bottom: 264 }),
    rollCamTarget: (p) => ({ cx: p.x, cy: p.y, vw: REST }), _paneCameraTarget: (t) => t };
  return Object.assign(Object.create(Reader.prototype), { app: a, root: { scrollTop: 0 } });
}
const go = (r, s, ...path) => { r.app.pulse = { path, done: true }; return r.shot(s); };   // a light has set out on a way of its own
const near = [[0, 0], [30, 10], [-20, 15]], far = [[0, 0], [300, 0], [330, 0], [5000, 0]];

test("it begins no closer than the camera stands: who presses while it is still wide sees it go in once, not in, out and in", () => {
  assert.ok(Math.abs(go(reader(near), {}, 0, 1).vw - REST) < 1, "premise: from rest these places fit as one stands");
  assert.equal(Math.round(go(reader(near, 300), {}, 0, 1).vw), 300, "the width the camera had");
});

test("the next way of the same exchange is never closer than the one before, also where not every place fits any more", () => {
  const r = reader(far), s = {}, first = go(r, s, 0, 3).vw;   // (from here on they never all fit: only the present way is asked for)
  assert.ok(first > 2 * REST, `premise: the first way needs room (${first})`);
  assert.ok(go(reader(far), {}, 1, 2).vw < first / 1.3, "premise: the second by itself would not");
  assert.equal(go(r, s, 1, 2).vw, first, "it is kept for the second");
});

test("it is never wider than three times the roll's own zoom, however far the places lie apart", () => {
  const w = go(reader(far), {}, 0, 3).vw;
  assert.equal(NG_SHOT.max, 3); assert.ok(w <= 3 * REST + 1e-6 && w > 2.9 * REST, `${w / REST} times the rest`);
});

test("...but it does not go in to that limit from a place that stands wider (each has its own width, up to 0.42 of the map): in to three times, and out again to the next place, was a turn too many", () => {
  for (const [from, to] of [[0.38, 0.38], [0.42, 0.42], [0.9, 0.42]]) { const r = reader(near, 1724 * from); assert.ok(Math.abs(go(r, {}, 0, 1).vw / 1724 - to) < 1e-9, `begun at ${from} of the map: ${(go(reader(near, 1724 * from), {}, 0, 1).vw / 1724).toFixed(3)}, not ${to}`); }
  const place = readFileSync(new URL("../neural/src/place-view.src.js", import.meta.url), "utf8"); assert.equal(+place.match(/const VIEW = \{[^}]*far: ([\d.]+)/)[1], NG_SHOT.far, "as far out as a place may stand");
});

test("...and the limit is the one the exchange began with: a place it only passes through, which would stand wider by itself, does not raise it, and is not framed for that", () => {
  const r = reader(far), asked = [], s = {}; r.app.rollCamTarget = (p) => { asked.push(p.idx); return { cx: p.x, cy: p.y, vw: p.idx === 1 ? 3.6 * REST : REST }; };
  assert.ok(go(reader(far), {}, 0, 3).vw > 2.9 * REST, "premise: the way asks for all there is"); go(r, s, 0, 1); const w = go(r, s, 1, 3).vw;
  assert.ok(w <= 3 * REST + 1e-6, `${(w / REST).toFixed(2)} times the rest on the way`); assert.ok(Math.abs(s.max - 3 * REST) < 1e-6, `nor for the flight home (${(s.max / REST).toFixed(2)})`); assert.deepEqual([...new Set(asked)], [0], "one place is asked for: the one it began in");
});

test("a drawer that opens in the middle of a way: the picture is composed again, for the room beside it", () => {
  const r = reader(near), s = {}, before = go(r, s, 0, 1); r.app.drawer = 190;
  const after = r.shot(s), x = (t, i) => W / 2 + ((near[i][0] - t.cx) * W) / t.vw;   // (where it is drawn: the drawer's shift is in `cx`)
  assert.deepEqual([before._paneFraction, after._paneFraction], [0, 190 / 2 / W], "composed for the drawer as it will stand");
  for (const i of [0, 1]) assert.ok(x(after, i) > 190 && x(after, i) < W, `place ${i} stands beside the drawer (${x(after, i)})`);
});
