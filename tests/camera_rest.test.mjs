// THE CAMERA ARRIVES, AND STILL SHOWS WHAT MOVES (SLEEP1, v1.388.0), without a browser: `_camStep` driven directly at 60 fps
// in PRODUCTION mode (`_fr` set, as `startLoop` sets it; in test mode it is null and the arrival hold is off, which is why no
// journey could see these) and, where it makes a control, in test mode too. Adapted from the probes the independent reader of
// PR #518 wrote (H1, H2, M1 of reports/review-pr518.md). The browser halves are e2e/journeys/map-sleeps.spec.ts ("the drawer
// opened at rest", "the opening's zoom"); the motion law itself is tests/camera_motion.test.mjs.
//
// MUTANTS (each applied alone to neural/src/app.src.jsx on a scratch copy, red where named, 8 Dec; the clean file green before
// and after, and the test-mode controls green under every one of them):
//   R1 the hold returns before the display write (as first shipped)   → "H1 the drawer opened at rest", "H1 ... closed" (production)
//   R2 `off` without the camera's own step (as first shipped)         → "H2 a directed pose" (production)
//   R3 `want = L.o` gone from the paused branch (as first shipped)    → "M1 paused", "M1 a staged flight" at y 260 and 290 (at 200
//                                                                       the lift never engaged: the control)
//   R4 NG_CAM_REST_PX = 0 (the camera never arrives)                  → "the camera arrives", "H1 ... still holds", all four M1
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const source = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${source}\nreturn Component;`)(
  class {}, { createRef: () => ({ current: null }) },
);
const DT = 1 / 60;
const PROD = { drawn: 0, slept: 0, woke: {}, why: null };

function app(W, H, production) {
  const a = Object.create(Component.prototype);
  a.W = W; a.H = H; a.graphW = 16000; a.now = 0; a._fr = production ? { ...PROD, woke: {} } : null;
  a._paneLayout = () => ({ left: 0, shift: 0 });
  return a;
}
/** one frame as `_tick` runs the camera: the movers' flag cleared, the clock on, the step; returns whether it moved */
const frame = (a, ctx) => { a.now += DT; a._lv = null; a._camStep(DT, ctx); return a._lv === "camera"; };

// ── H1: the pane's inset reaches the screen only through the display write ───────────────────────────────────────────────
/** a camera at rest on a subject at 1440, then the desktop drawer (360 px) eased open by `updateUiShift`'s law: the subject's
 *  screen x on every frame of it, then on three frames after any half-pixel retarget */
function drawer(production, open = true) {
  const a = app(1440, 900, production);
  let ui = open ? 0 : 1; a._paneLayout = () => ({ left: 360 * ui, shift: 360 * ui / 2 });
  const subject = { x: 2000, y: 0 };
  a.cam = { cx: subject.x, cy: 0, vw: 1360 }; a.camTarget = { ...a.cam };
  const sx = () => a.W / 2 + (subject.x - a.cam.cx) * a.W / a.cam.vw;
  const step = () => { a.camTarget = a._paneCameraTarget(a.camTarget); return frame(a); };
  for (let i = 0; i < 180; i++) step();                                    // at rest
  const xs = [sx()];
  const goal = open ? 1 : 0;
  for (let i = 0; i < 300; i++) { ui += (goal - ui) * (1 - Math.exp(-DT / 0.4)); if (Math.abs(goal - ui) < 0.001) ui = goal; step(); xs.push(sx()); }
  let still = 0; for (let i = 0; i < 60; i++) still += step() ? 1 : 0;      // the drawer still: does the camera say it moves?
  a.camTarget.cx += 0.5 * a.cam.vw / a.W;                                  // then any half-pixel retarget
  const after = []; for (let i = 0; i < 3; i++) { step(); after.push(sx()); }
  let jump = 0; for (let i = 1; i < xs.length; i++) jump = Math.max(jump, Math.abs(xs[i] - xs[i - 1]));
  return { start: xs[0], end: xs[xs.length - 1], jump, still, after };
}
for (const production of [true, false]) {
  const mode = production ? "production" : "test mode (the control: no hold there)";
  test(`H1 the drawer opened at rest: the map slides with it, every frame, and no retarget jumps after (${mode})`, () => {
    const r = drawer(production);
    assert.ok(Math.abs(r.end - r.start - 180) < 0.5, "slid by half the pane: " + JSON.stringify(r));
    assert.ok(r.jump < 20, "no frame of the slide jumps: " + JSON.stringify(r));
    assert.ok(r.after.every((x) => Math.abs(x - r.end) < 2), "the next retarget does not jump: " + JSON.stringify(r));
  });
  test(`H1 the drawer closed at rest: the map slides back (${mode})`, () => {
    const r = drawer(production, false);
    assert.ok(Math.abs(r.start - r.end - 180) < 0.5, "slid back by half the pane: " + JSON.stringify(r));
    assert.ok(r.jump < 20 && r.after.every((x) => Math.abs(x - r.end) < 2), JSON.stringify(r));
  });
}
test("H1 the hold still holds: once the drawer is still, the camera says it moves on no frame (production)", () => {
  const r = drawer(true);
  assert.equal(r.still, 0, "frames the resting camera declared live after the slide: " + JSON.stringify(r));
});

// ── H2: a directed pose hands a target equal to itself ───────────────────────────────────────────────────────────────────
/** the opening before its pick: a pose about the graph's centre AND a target of the same centre at the pose's own width
 *  (`_openingFrame`), zooming in as `ngOpenZoom` does, for 1.3 s (NG_CAM_OPEN_PICK) */
for (const production of [true, false]) test(`H2 a directed pose is shown on every frame of it (${production ? "production" : "test mode"})`, () => {
  const a = app(1440, 900, production);
  const gcx = 500, gcy = -200, w0 = 16000 * 2.3, w1 = 16000 * 0.3;
  a.cam = { cx: gcx, cy: gcy, vw: w0, lvw: Math.log(w0) }; a.camTarget = { cx: gcx, cy: gcy, vw: w0 };
  const missed = [];
  for (let i = 0; i < 78; i++) {
    const w = Math.exp(Math.log(w0) + (Math.log(w1) - Math.log(w0)) * (i + 1) / 160);
    Object.assign(a.camTarget, a._paneCameraTarget({ cx: gcx, cy: gcy, vw: w }));
    const live = frame(a, { pose: { x: gcx, y: gcy, w } });
    if (Math.abs(a.cam.vw / w - 1) > 1e-12 || (production && !live)) missed.push({ i, shown: a.cam.vw, pose: w, live });
  }
  assert.deepEqual(missed.slice(0, 4), [], `frames where the camera did not show the pose, or called it still (${missed.length} of 78)`);
});

// ── M1: a frozen lift is its own target ──────────────────────────────────────────────────────────────────────────────────
test("M1 paused with the lift engaged: the camera arrives, so the map can sleep (production)", () => {
  const a = app(390, 631, true);
  const n = { idx: 0, pi: -1, x: 0, y: 0, r: 12, ty: "positions" }; a.nodes = [n]; a._LY = (q) => q.y;
  a.cam = { cx: 0, cy: 0, vw: 1360 }; a.camTarget = { ...a.cam };
  const lift = { f: { x: 0, y: 0 }, n, top: 16, bottom: 260, active: true };
  for (let i = 0; i < 60; i++) frame(a, { lift: { ...lift, bottom: 620 } });   // no row yet
  for (let i = 0; i < 400; i++) frame(a, { lift });                              // a row mounts: the lift holds the node up
  const L = a._cm.lift.o;
  assert.ok(Math.abs(L) > 1, "premise: the lift is engaged, " + L);
  // paused (the drawer opened): no lift handed in, `holdLift` freezes it
  let live = 0; for (let i = 0; i < 600; i++) live += frame(a, { holdLift: true }) ? 1 : 0;
  assert.ok(live < 30, `frames that declared the camera live while paused: ${live} of 600 (lift ${L.toFixed(2)} -> ${a._cm.lift.o.toFixed(2)} px)`);
  assert.equal(a._cm.lift.o, L, "the paused framing keeps its lift exactly");
});
for (const destY of [200, 260, 290]) test(`M1 a staged flight whose lift engaged arrives (band bottom 300, the node lands at y ${destY}; production)`, () => {
  const a = app(390, 631, true);
  const B = { idx: 0, pi: -1, x: 3000, y: 900, r: 12, ty: "positions" }; a.nodes = [B]; a._LY = (q) => q.y;
  const vw = 16000 * 0.085;
  a.cam = { cx: 0, cy: 0, vw, lvw: Math.log(vw) };
  a.camTarget = { cx: B.x, cy: B.y - (destY - a.H / 2) * vw / a.W, vw };
  let live = 0;
  for (let i = 0; i < 900; i++) {
    // a staged board is paused from birth; `updateCamera` hands the lift only while a flight runs
    const ctx = { holdLift: true };
    if (a._cm?.flight || i === 0) ctx.lift = { f: B, n: B, top: 64, bottom: 300, active: true };
    if (frame(a, ctx) && i > 300) live++;
  }
  assert.equal(live, 0, `frames live after 5 s (lift ${a._cm.lift.o.toFixed(2)} px)`);
});

// ── and it still arrives ─────────────────────────────────────────────────────────────────────────────────────────────────
test("the camera arrives: after a retarget it stops saying it moves, then holds exactly where it is (production)", () => {
  const a = app(1440, 900, true);
  a.cam = { cx: 0, cy: 0, vw: 1360 }; a.camTarget = { cx: 0, cy: 0, vw: 1360 };
  for (let i = 0; i < 60; i++) frame(a);
  a.camTarget = { cx: 400, cy: -150, vw: 1600 };
  let last = -1; for (let i = 0; i < 1200; i++) if (frame(a)) last = i;
  assert.ok(last >= 0 && last < 600, "the last frame that moved, of 1200: " + last);
  const c = { ...a.cam }; for (let i = 0; i < 120; i++) frame(a);
  assert.deepEqual({ cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw }, { cx: c.cx, cy: c.cy, vw: c.vw }, "held exactly");
});
