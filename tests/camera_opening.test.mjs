// THE DIRECTED ARRIVAL (v1.237.0, owner U48 → U50 d: S2 · Z2), as source behaviour: who gets it, the
// zoom curve, the path (pick hand-over, hold, rise, landing, bounds), the integrator's pose branch, the
// board, reduced motion and the gesture hand-over. The same claims are measured in a real browser
// through draw()'s transform by e2e/journeys/opening-camera.spec.ts.
// Since v1.422.0 two laws: a RESTART keeps the one above; the FIRST opening (the front page's, and a place's own page's) glides the
// whole map once and then turns about its lit place, and its board comes once, whole, where it stands (NG_CAM_OPEN_GLIDE), read frame
// by frame on the real pages by e2e/journeys/opening-once.spec.ts. Gone with the old first law, and not only from here: the anchor on
// the node's drift, the node's rise, and the landing that slowed down for its rows (OPEN2; the board waits by itself now, below).
// MUTANTS (v1.422.0, 23 Dec 2026), 24 of the source, each red here at the claim it breaks: a linear glide, the place 3% off its point,
// a flight a second longer; a stall skipped, one that ends on the pick's own frame, the light not moved on with it; the board let in as
// soon as its rows are mounted, whole for one frame only, the count not started again, its article, its question's file, that file's
// list or the hand's own hold not waited for, a file waited for only once it is asked for, a place with no questions waited for, no
// bound to the wait, a failed reader waited for (front page, own page), late rows that take taps; a submission's choices not waited
// for, or choices that failed keeping Retry out of sight; reduced motion ignored; the own page's seat ending its own opening; a drag that drops a board not up yet.
// Four more of v1.425.0, on the map coming up over the page's outline: by the number of frames again, all at once after a stall, backwards on
// a clock that steps back; and the brake on a late second frame tied to the fade, which steps the map away from the outline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const source = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const evalApp = (tail) => new Function("DCLogic", "React", `${knowledgeSource}\n${source}\n${tail}`)(class {}, { createRef: () => ({ current: null }) });
const Component = evalApp("return Component;");
const K = evalApp("return { ngOpenZoom, ngBezier, NG_CAM_OPEN_EASE, NG_CAM_OPEN_LAND, NG_CAM_OPEN_RISE, NG_CAM_OPEN_GLIDE, NG_CAM_OPEN_HOLD, NG_CAM_OPEN_LOST, NG_CAM_OPEN_V0, NG_CAM_OPEN_OUT, NG_CAM_OPEN_OUT_SPEED, NG_CAM_OPEN_PICK, NG_CAM_OPEN_STALL_MS, NG_CAM_OPEN_FAINT, NG_READER_FIRST_LAYOUT_MS };");
// the app's own kicker (an instance field, which Object.create skips): the reveal is this long after the pick (OPEN1: 0.8 s)
const KICK = Number(/\n  NG_ARRIVE_KICKER = ([\d.]+);/.exec(source)[1]);
const make = () => Object.assign(Object.create(Component.prototype), {
  W: 1440, H: 900, graphW: 1600, gcx: 0, gcy: 0, now: 0, alpha: 1, NG_ARRIVE_KICKER: KICK,
  cam: { cx: 0, cy: 0, vw: 3680 }, camTarget: { cx: 0, cy: 0, vw: 1600 },
});
const dt = 1 / 60;

test("the first opening is directed unless something else owns the board or the camera, and it is considered once", () => {
  for (const [state, directed] of [
    [{}, true], [{ user: { id: "u" }, _authUserId: "u" }, true],   // no longer a guest-only preview
    [{ _urlSeeded: true }, false], [{ _refPage: "principle" }, false], [{ _staged: 0 }, false],
    [{ introDone: true }, false], [{ currentPos: 3 }, false], [{ _camHoldUntil: 1e9, _camHoldTarget: {} }, false],
  ]) {
    const a = Object.assign(make(), state);
    assert.equal(!!a._firstOpening(), directed, JSON.stringify(state));
    a._retireCamOpen();
    assert.equal(a._firstOpening(), null, "never re-enters: later rolls mint their own token in startRoll");
  }
  const a = Object.assign(make(), { _legalHold: true });
  assert.equal(a._firstOpening(), null, "a legal page's box is up: not yet");
  a._legalHold = false;
  assert.ok(a._firstOpening(), "...and it plays once the box closes");
});

test("the zoom curve: endpoints, monotone, starts at v0, touches down at rest on its peak", () => {
  const N = 2000, h = 1e-6, d = (f, u) => (f(Math.min(1, u + h)) - f(Math.max(0, u - h))) / (Math.min(1, u + h) - Math.max(0, u - h));
  for (const v0 of [0, 0.15]) {
    for (const up of [0.34, 0.5, 0.632, 0.66]) {
      const z = (u) => K.ngOpenZoom(u, v0, up);
      assert.ok(Math.abs(z(0)) < 1e-12 && Math.abs(z(1) - 1) < 1e-9, `endpoints v0=${v0} up=${up}`);
      let prev = 0, peak = 0, at = 0;
      for (let i = 1; i <= N; i++) {
        const u = i / N, v = z(u);
        assert.ok(v >= prev - 1e-12, `monotone at ${u}`); prev = v;
        const s = d(z, u - 0.5 / N); if (s > peak) { peak = s; at = u; }
      }
      assert.ok(Math.abs(at - up) < 0.01, `peaks at up (${at} vs ${up})`);
      assert.ok(Math.abs(d(z, 0) - v0) < 2e-3 && d(z, 1) < 2e-3, "starts at v0, lands at rest");
    }
  }
  const e = (x) => K.ngBezier(K.NG_CAM_OPEN_EASE, x);
  assert.equal(e(0), 0); assert.equal(e(1), 1);
  assert.ok(e(1e-3) < 1e-4 && 1 - e(1 - 1e-3) < 1e-4, "the rise departs and settles at rest");
});

// A phone-sized world: a Mount-like node left of centre; the band frames it at (163, 171).
const world = () => {
  const a = Object.assign(make(), { W: 390, H: 844, graphW: 1724, ROLL_ZOOM: 0.085, _mdt: dt, currentPos: 0 });
  a.cam = { cx: 0, cy: 0, vw: 1724 * 2.3 }; a.camTarget = { cx: 0, cy: 0, vw: 1724 * 2.3 };
  const q = { x: -265, y: -120 }, Fw = 146.5;
  a.nodes = [{ idx: 0 }, { idx: 1 }]; a.pairMid = (n) => (n.idx === 0 ? q : { x: 300, y: 200 });
  a.rollCamTarget = () => ({ cx: q.x + 32 * Fw / 390, cy: q.y + 251 * Fw / 390, vw: Fw, _paneFraction: 0 });
  a._reducedMotion = () => false;
  // a reader in place with nothing to adopt (no card or hand mounted in this world): the rows are placed (OPEN2)
  a._reader = { on: () => true }; a.optionsRef = { current: null }; a._handShown = () => false;
  return { a, q };
};
const fly = (a, q, op, frames, start = 0, onFrame = () => {}) => {
  const out = [];
  for (let i = 0; i < frames; i++) {
    a.now = start + i * dt; onFrame(a.now);
    const pose = a._openingPose(op);
    if (!pose) { out.push(null); continue; }
    a.cam = { cx: pose.x, cy: pose.y, vw: pose.w };
    const s = a.W / pose.w;
    out.push({ t: a.now, pose, rise: op.rise, node: { x: (q.x - pose.x) * s + 195, y: (q.y - pose.y) * s + 422 } });
  }
  return out;
};
const bounds = (live) => {
  let pc = { x: 0, y: 0 }, kick = 0, move = 0, jerk = 0, prevRate = null; const J = [];
  for (let i = 1; i < live.length; i++) {
    const p = live[i - 1].pose, f = live[i].pose, s0 = 390 / p.w, s1 = 390 / f.w;
    const c = { x: (p.x - f.x) * s1, y: (p.y - f.y) * s1 };
    kick = Math.max(kick, Math.hypot(c.x - pc.x, c.y - pc.y)); pc = c;
    move = Math.max(move, ...[[0, 0], [390, 0], [0, 844], [390, 844]].map(([x, y]) => Math.hypot(c.x + (x - 195) * (s1 / s0 - 1), c.y + (y - 422) * (s1 / s0 - 1))));
    const rate = Math.log(f.w / p.w) / dt;
    if (prevRate != null && !f.last) { jerk = Math.max(jerk, Math.abs(rate - prevRate)); J.push(Math.abs(rate - prevRate)); } prevRate = rate;
  }
  // a STEP in the zoom rate is one frame whose change stands out from both its neighbours'; a smooth acceleration or braking
  // changes it by about the same each frame (OPEN1: at x0.4 the braking into the landing is 0.037 a frame, all of it smooth)
  // (against the frames TWO away: a one-frame jump of the width is two equal changes of the rate, up then down)
  let spike = 0;
  for (let i = 2; i + 2 < J.length; i++) spike = Math.max(spike, J[i] - 1.5 * Math.max(J[i - 2], J[i + 2]));
  return { kick, move, jerk, spike };
};

// `at`: when the place is drawn (null: a place's own page, known on its first frame)
const firstFlight = (at) => {
  const { a, q } = world(), op = a._camOpen = { pick: null, cancelled: false, ...(at == null && { url: true, idx: 0 }) };
  if (at == null) { a.currentPos = null; a.focusIdx = -1; }
  const live = fly(a, q, op, 600, 0, (t) => { if (at != null && op.pick == null && t >= at) op.pick = t; }).filter(Boolean);
  return { a, op, live, q };
};
for (const [name, at] of [["the front page, its place drawn at once", 0], ["the front page, its place drawn late", K.NG_CAM_OPEN_PICK], ["a place's own page", null]])
  test(`the first opening, ${name}: one glide, then only the distance changes, landing softly on the band framing`, () => {
    const { op, live } = firstFlight(at), last = live.at(-1), lit = live.filter((f) => f.t >= op.pick + K.NG_CAM_OPEN_GLIDE);
    assert.ok(last.pose.last && Math.abs(last.t - op.pick - K.NG_CAM_OPEN_LAND) < dt + 1e-9, `lands ${K.NG_CAM_OPEN_LAND} s after the pick (${(last.t - op.pick).toFixed(3)})`);
    assert.ok(last.t - live[0].t <= 3.75, "and never later than the opening it replaces: 3.7 s from the first frame");
    assert.ok(Math.abs(last.node.x - 163) < 1e-6 && Math.abs(last.node.y - 171) < 1e-6, "lands on the band framing");
    assert.ok(lit.length > 60 && lit.every((f) => Math.hypot(f.node.x - 163, f.node.y - 171) < 1e-6), "from the glide's end the place stands at its one point of the screen");
    for (let i = 1; i < live.length; i++) assert.ok(live[i].pose.w <= live[i - 1].pose.w + 1e-9, "the zoom never reverses");
    assert.ok(Math.log(lit[0].pose.w / last.pose.w) > 0.6 * Math.log(live[0].pose.w / last.pose.w) - (at || 0) * 0.3, "most of the zoom is still to come when it lights");
    if (at) for (const f of live.filter((f) => f.t < op.pick)) assert.ok(Math.abs(f.pose.x) < 1e-9 && Math.abs(f.pose.y) < 1e-9, "before there is a place the whole map comes closer about its centre");
    const dv = (i) => [live[i].node.x - live[i - 1].node.x, live[i].node.y - live[i - 1].node.y], rate = (i) => Math.log(live[i - 1].pose.w / live[i].pose.w) / dt;
    const k = Math.max(2, live.findIndex((f) => f.t >= op.pick));
    for (const i of [k, k + 1]) {
      assert.ok(Math.hypot(dv(i)[0] - dv(i - 1)[0], dv(i)[1] - dv(i - 1)[1]) < 0.6, `the place takes no step at the pick (frame ${i - k}): a glide at one speed would start at 4 px a frame`);
      assert.ok(Math.abs(rate(i) - rate(i - 1)) < 0.05, `and the zoom none (frame ${i - k}: ${(rate(i) - rate(i - 1)).toFixed(3)})`);
    }
    assert.ok(rate(2) > 0.05, "the zoom is already moving on the first frames");
    const rates = live.slice(1).map((_, i) => rate(i + 1));
    assert.ok(Math.max(...rates.slice(-3)) < 0.08 * Math.max(...rates), `touches down at rest (its last three frames: ${rates.slice(-3).map((x) => x.toFixed(3))}, its peak ${Math.max(...rates).toFixed(2)})`);
    const b = bounds(live);
    assert.ok(b.kick < 6 && b.move < 48, `camera-continuity's phone bounds: kick ${b.kick} move ${b.move}`);
    assert.ok(b.spike < 0.005, `the zoom rate is continuous frame to frame: no step (${b.spike.toFixed(4)})`);
  });

test("a frame the machine could not draw is not skipped: the first opening goes on where it stood", () => {
  // the reader and the article are built on the main thread while the map flies: 1.4 s without a frame, measured on a place's own page
  const run = (stall) => {
    const { a, q } = world(), op = a._camOpen = { url: true, idx: 0, pick: null, cancelled: false }; a.currentPos = null; a.focusIdx = -1;
    const live = fly(a, q, op, 20).concat(fly(a, q, op, 300, 19 * dt + stall)).filter(Boolean);
    return { a, live, step: Math.log(live[19].pose.w / live[20].pose.w), lasted: live.at(-1).t - live[0].t };
  };
  const smooth = run(dt), held = run(1.4);
  assert.ok(held.step < 0.35 * Math.log(held.live[19].pose.w / held.live.at(-1).pose.w), `the zoom does not jump over the stall (${held.step.toFixed(2)} of the ln-width)`);
  assert.ok(Math.abs(held.lasted - smooth.lasted - (1.4 - 0.25)) < 2 * dt, `...it plays out after it (${held.lasted.toFixed(2)} s against ${smooth.lasted.toFixed(2)})`);
  assert.ok(Math.abs(held.a._arriveLabelT - smooth.a._arriveLabelT - 1.15) < 1e-9, "and the place still lights when the glide ends, not before");
  assert.ok(Math.abs(run(0.2).lasted - smooth.lasted) < 2 * dt, "a merely slow frame stretches nothing");
  // the front page's place drawn on the very frame that ends a stall: its flight starts there
  const { a, q } = world(), op = a._camOpen = { pick: null, cancelled: false };
  fly(a, q, op, 20); const live = fly(a, q, op, 300, 2, (t) => { op.pick ??= t; }).filter(Boolean);
  assert.ok(live.at(-1).pose.last && Math.abs(live.at(-1).t - 2 - K.NG_CAM_OPEN_LAND) < 2 * dt, `it lands ${K.NG_CAM_OPEN_LAND} s after its pick (${live.at(-1).t - 2})`);
});

test("the frame after the first comes late: the map does not step away from the outline the page showed until then", () => {
  // the graph is read in and the reader asked for between the two: 0.33 s of the app's clock, measured on both entrances and at both sizes
  for (const url of [true, false]) {
    const run = (gap) => {
      const { a, q } = world(), op = a._camOpen = { url, pick: null, cancelled: false, ...(url && { idx: 0 }) };
      if (url) { a.currentPos = null; a.focusIdx = -1; }
      let was = 0; a.alpha = 0;   // (the map comes up before the camera moves, as in `_tick`)
      const fade = (t) => { a._mapComesUp(t - was); was = t; if (!url && t > 0) op.pick ??= t; };
      const live = fly(a, q, op, 1, 0, fade).concat(fly(a, q, op, 300, gap, fade)).filter(Boolean);
      return { step: Math.log(live[0].pose.w / live[1].pose.w), lands: live.findIndex((f) => f.pose.last) };
    };
    const [onTime, late] = [run(dt), run(0.34)], who = url ? "a place's own page" : "the front page";
    assert.ok(late.step > 0 && late.step < 0.02, `${who}: the late frame brings the map ${(100 * late.step).toFixed(1)} % closer (${(100 * onTime.step).toFixed(1)} on time)`);
    assert.ok(onTime.lands > 100 && Math.abs(late.lands - onTime.lands) <= 3, `${who}: and it lands as many frames later as on time (${late.lands}, ${onTime.lands})`);
  }
});

test("the outline leaves by the opening's own clock: on a slow machine it is not left standing over a map that has come close", () => {
  // `draw` draws it at 1 - alpha. The fade counted at most 0.05 s of a frame and the zoom up to 0.25: at 5 frames a second the fade took
  // 5.2 s and the zoom 2.4, and discs as wide as a dot is on the whole map grew over the one being opened
  const run = (fps, url, size) => {
    const { a, q } = world(), op = a._camOpen = { url, pick: null, cancelled: false, ...(url && { idx: 0 }) }, seen = [];
    Object.assign(a, size); if (url) { a.currentPos = null; a.focusIdx = -1; } a.alpha = 0;
    for (let i = 0; i < 12 * fps && !op.landed; i++) {   // (as `_tick` does: the map comes up, then the camera moves)
      a.now = i / fps; a._mdt = i ? Math.min(0.05, 1 / fps) : 0; a._mapComesUp(i ? 1 / fps : 0);
      if (!url && i) op.pick ??= a.now;
      const pose = a._openingPose(op); a.cam = { cx: pose.x, cy: pose.y, vw: pose.w };
      seen.push({ t: a.now, near: Math.log(3965.2 / pose.w), left: 1 - a.alpha });
    }
    return { seen, landed: op.landed };
  };
  for (const url of [true, false]) for (const size of [{ W: 390, H: 691 }, { W: 1280, H: 800 }]) {
    const fast = run(60, url, size).seen, at60 = (near) => (fast.find((f) => f.near >= near) || fast.at(-1)).left;
    for (const fps of [10, 5, 2]) {
      const { seen, landed } = run(fps, url, size), who = `${url ? "a place's own page" : "the front page"}, ${size.W} wide, ${fps} frames a second`;
      assert.ok(landed, `premise: ${who}: it lands`);
      const over = seen.map((f) => ({ ...f, more: f.left - at60(f.near) })).sort((x, y) => y.more - x.more)[0];
      assert.ok(over.more < 0.05, `${who}: at ${over.t.toFixed(1)} s, the map ${Math.exp(over.near).toFixed(1)} times as close, the outline stands at ${over.left.toFixed(2)} of its strength (${at60(over.near).toFixed(2)} on a fast machine)`);
      assert.equal(seen.at(-1).left, 0, `${who}: none of it is left when the map lands`);
    }
  }
  // ...and so when a hand has taken the camera, and there is no opening left to go by
  const a = Object.assign(make(), { alpha: 0 }); let frames = 0; while (a.alpha < 1 && frames < 99) { a._mapComesUp(0.2); frames++; }
  assert.equal(frames, 7, "1.3 s at 5 frames a second");
  a.alpha = 0; a._mapComesUp(9); assert.ok(a.alpha < 0.2, "but a tab that comes back after 9 s does not have it all at once"); a.alpha = 0; a._mapComesUp(-0.01); assert.equal(a.alpha, 0);
});

test("a place's own page follows the seat its reader takes: the place it lights is the one the board stands on", () => {
  const { a, q } = world(), op = a._camOpen = { url: true, idx: 1, pick: null, cancelled: false };
  a.currentPos = null; a.focusIdx = -1; const asked = []; const target = a.rollCamTarget;
  a.rollCamTarget = (p, travel, idx) => { asked.push(idx); return target(); };
  fly(a, q, op, 5); a.focusIdx = 0; fly(a, q, op, 5, 5 * dt);
  assert.deepEqual([...new Set(asked)], [1, 0], "the address's place, then the seat");
  assert.ok(Math.abs(a._arriveLabelT - K.NG_CAM_OPEN_GLIDE) < 1e-9, "and its light waits for the glide");
});

test("a restart breathes out to the overview, dives in from rest, holds until the board, lands exactly", () => {
  const { a, q } = world();
  a.cam = { cx: 300, cy: 200, vw: 146.5 }; a.currentPos = 0;   // settled on another node, at roll zoom
  const op = { pick: 10, cancelled: false, restart: true, from: 1, land: 10 + K.NG_CAM_OPEN_LAND };
  const live = fly(a, q, op, 420, 10).filter(Boolean);
  const E = op.pick + op.kick, out = live.filter((f) => f.t < op.tin), last = live.at(-1);
  assert.ok(op.tin - op.pick >= K.NG_CAM_OPEN_OUT - 1e-9, "the breath out takes at least NG_CAM_OPEN_OUT");
  // OPEN1: from a landing the breath out is held to its zoom speed, longer than the scaled kicker; the board waits for it,
  // and the landing with it, so the dive, the rise and the landing keep their own times
  assert.ok(op.tin - op.pick > KICK, `premise: from a landing the breath out (${(op.tin - op.pick).toFixed(2)} s) outlasts the kicker`);
  assert.ok(Math.abs(op.kick - (op.tin - op.pick)) < 1e-9, "the board mounts when the breath out is done, not before");
  assert.ok(Math.abs(op.land - (op.pick + op.kick) - (K.NG_CAM_OPEN_LAND - KICK)) < 1e-9, "the landing waits as long as the board did");
  const pk = Math.max(...out.map((f, i) => (i ? Math.abs(Math.log(f.pose.w / out[i - 1].pose.w)) / dt : 0)));
  assert.ok(pk <= K.NG_CAM_OPEN_OUT_SPEED + 0.05, `the breath out's zoom stays at or under its speed (${pk.toFixed(2)} ln-width/s)`);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].pose.w >= out[i - 1].pose.w - 1e-9, "the breath out only widens");
  const dive = live.filter((f) => f.t >= op.tin);
  for (let i = 1; i < dive.length; i++) assert.ok(dive[i].pose.w <= dive[i - 1].pose.w + 1e-9, "then the dive only narrows");
  // no hold here: the board mounts the moment the breath out is done (above), so the claim is that nothing rises before it
  assert.ok(live.filter((f) => f.t < E - 1e-9).every((f) => !f.rise), "no rise before the board");
  assert.ok(live.some((f) => f.t > E && f.rise > 0), "premise: it rises after");
  assert.ok(last.pose.last && Math.abs(last.node.x - 163) < 1e-6 && Math.abs(last.node.y - 171) < 1e-6, "lands on the band framing");
  const b = bounds(live);
  assert.ok(b.kick < 6 && b.move < 48, `camera-continuity's phone bounds: kick ${b.kick} move ${b.move}`);
});

test("the integrator records a directed pose and hands over at rest", () => {
  const a = make();
  a._camStep(dt, { pose: { x: 10, y: 20, w: 1000 } });
  a._camStep(dt, { pose: { x: 12, y: 21, w: 990 } });
  assert.equal(a.cam.cx, 12); assert.equal(a.cam.cy, 21); assert.equal(a.cam.vw, 990);
  assert.ok(a._cm.v.x > 0 && a._cm.v.l < 0, "the chord is its velocity");
  a._camStep(dt, { pose: { x: 13, y: 21, w: 985, last: true } });
  assert.deepEqual(a._cm.v, { x: 0, y: 0, l: 0 });
  assert.equal(a._camFlights ?? 0, 0, "a directed pose never starts a flight");
});

// The board is state on the app wrap (NG_CAM_OPEN_CSS), never a style on a row: a stub wrap and document.
const stubWrap = () => {
  const w = { dataset: {}, listeners: {}, props: {}, fading: [],
    querySelectorAll: () => w.fading,
    addEventListener(type, fn) { (w.listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) { w.listeners[type] = (w.listeners[type] || []).filter((f) => f !== fn); } };
  w.style = { setProperty: (k, v) => { w.props[k] = v; }, removeProperty: (k) => { delete w.props[k]; } };
  return w;
};
globalThis.getComputedStyle ||= (el) => ({ opacity: el._opacity ?? "1" });
const withDocument = (fn) => {
  const old = globalThis.document, nodes = {};
  globalThis.document = { getElementById: (id) => nodes[id] || null, createElement: () => ({}), head: { appendChild: (el) => { nodes[el.id] = el; } } };
  let out;
  try { out = fn(nodes); } finally { if (!(out instanceof Promise)) globalThis.document = old; }
  return out instanceof Promise ? out.finally(() => { globalThis.document = old; }) : out;
};
const boardApp = (state = {}) => {
  const a = make(), wrap = stubWrap();
  Object.assign(a, { wrapRef: { current: wrap }, _reducedMotion: () => false, get: (k, d) => (k in state ? state[k] : d), paintChoiceValues() {} });
  return { a, wrap };
};

test("the board is wrap state the CSS turns into styles; a row is styled by where it stands, so adoption needs no frame", () => {
  const css = evalApp("return NG_CAM_OPEN_CSS;");
  assert.match(css, /:not\(\[data-reader-game-part\],\[data-reader-game-media\],\[data-reader-media\]\)\{opacity:var\(--ng-open-o\)!important\}/,
    "a loose row fades by the reader's own marks: adopted, or the film in its media home or slot (re-review F1/F2)");
  assert.match(css, /\[data-ng-open=faint\][^{]*\{visibility:hidden\}/, "a faint board hides its rows");
  assert.match(css, /\[data-ng-open=faint\] \.ng-reader :is\(\[data-reader-media\],\[data-reader-game-media\]\)\{visibility:hidden!important\}/, "...the homed film too, over reading.css (F3)");
  const hides = css.split("}").filter((r) => /visibility/.test(r));
  // ...and the arrival's centre block, whose name and role lines paint nothing: the map's label is the one name (OPEN1)
  // ...and the hand's own ✕, which stands beside the hand, outside every row: it comes when the board is whole (v1.425.0)
  const more = ["[data-ng-name] :is(.ng-evc-name,.ng-evc-sub){visibility:hidden", "[data-ng-open] [data-hand-close]{visibility:hidden!important"];
  assert.ok(more.every((r) => hides.includes(r)) && hides.every((r) => r.startsWith("[data-ng-open=faint]") || more.includes(r)),
    "and only a faint board, the arrival's name lines and the hand's ✕ hide: " + hides.join(" | "));
  withDocument((nodes) => {
    const { a, wrap } = boardApp(); a.now = 2.5;
    const op = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.4, riseDy: 120 };
    a._openingBoard(op);
    assert.ok(nodes["ng-open-css"], "the rule set is injected once");
    // v1.253.0 (U114 a): data-ng-book is gone with the article-away view; its one rule ([data-ng-book=off]) was that view's.
    assert.deepEqual([wrap.dataset.ngOpen, wrap.props["--ng-open-o"], wrap.props["--ng-open-y"], wrap.dataset.ngBook], ["board", "0.4", "120.00px", undefined]);
    op.rise = 0.05; a.now = 2.1; a._openingBoard(op);
    assert.equal(wrap.dataset.ngOpen, "faint", "below NG_CAM_OPEN_FAINT the rows take no tap");
    a.now = 4.1; op.rise = 1; op.riseDy = 0; a._openingBoard(op);
    assert.equal(wrap.dataset.ngOpen, undefined); assert.equal(wrap.props["--ng-open-o"], undefined); assert.equal(op.boardDone, true);
    clearTimeout(a._openStall);
  });
});

test("the board's two values never inherit: they are stamped on the parts that read them, and taken off at the end (CAM2548)", () => {
  const css = evalApp("return NG_CAM_OPEN_CSS;");
  assert.match(css, /@property --ng-open-o\{[^}]*inherits:false[^}]*initial-value:1\}/, "the opacity is registered, not inherited, shown by default");
  assert.match(css, /@property --ng-open-y\{[^}]*inherits:false[^}]*initial-value:0px\}/, "and so is the ride");
  withDocument(() => {
    const { a, wrap } = boardApp(), part = () => { const e = { props: {} }; e.style = { setProperty: (k, v) => { e.props[k] = v; }, removeProperty: (k) => { delete e.props[k]; }, getPropertyValue: (k) => e.props[k] ?? "" }; return e; };
    const sec = part(), shelf = part(), card = part(), hand = part();
    Object.assign(a, { _readerEl: sec, _layerDockEl: shelf, _landEl: card, optionsRef: { current: hand }, _landFilmEl: null });
    const op = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.4, riseDy: 120 };
    a.now = 2.5; a._openingBoard(op);
    for (const [name, e] of [["section", sec], ["shelf", shelf], ["card", card], ["hand", hand]])
      assert.deepEqual([e.props["--ng-open-o"], e.props["--ng-open-y"]], ["0.4", "120.00px"], name + " reads its own stamp: an inherited value on the wrap restyled its whole subtree every frame");
    a._openBoardEnd(false);
    for (const e of [sec, shelf, card, hand]) assert.deepEqual(e.props, {}, "every stamp comes off with the board");
    clearTimeout(a._openStall);
  });
});

// THE FIRST OPENING'S BOARD COMES ONCE, WHOLE, WHERE IT STANDS (v1.422.0; in place of "rows that mount before the clock are faint at
// once" and of the landing that waited for its rows): faint from the first frame, before there is anything to show, until the rows
// are mounted, placed by the reader and published, and the article is in; then one fade, with no ride. Each wait has its bound
const firstBoard = (op = {}) => {
  const { a, wrap } = boardApp(), hand = { held: false, hasAttribute: (k) => k === "data-reader-pending" && hand.held, style: { setProperty() {}, removeProperty() {} } };
  Object.assign(a, { flashcards: { decks: { "Mount|Top": { n: 1, cards: [{}] } } }, _landIdx: 0, nodes: [{ idx: 0 }], deckKeyFor: () => ({ key: "Mount|Top" }), _placed: false, _rowsPlaced: () => a._placed, optionsRef: { current: hand }, _reader: { root: { dataset: { readerReady: "false" }, style: hand.style } } });
  a._camOpen = { pick: 0, cancelled: false, ...op };
  const seen = [], step = (t) => { a.now = t; a._openingBoard(a._camOpen); seen.push([t, wrap.dataset.ngOpen, +(wrap.props["--ng-open-o"] ?? 1), wrap.props["--ng-open-y"]]); return seen.at(-1); };
  const steps = (t) => { step(t); step(t + 0.001); return step(t + 0.002); };   // three frames of one state: whole on all three, it is let in
  return { a, wrap, hand, step, steps, op: a._camOpen, seen };
};
test("the first opening's board: out of sight from the first frame, then in once, whole, with one fade and no ride", () => {
  withDocument(() => {
    const { a, wrap, hand, step, steps, op } = firstBoard();
    const waits = [["nothing is mounted yet", () => {}], ["the rows are mounted, not placed", () => { op.mounted = true; }], ["placed, but the article is not in", () => { a._placed = true; }],
      ["the article in, the hand still held for its film", () => { a._reader.root.dataset.readerReady = "true"; hand.held = true; }],
      // a question that comes as a deck stands 8 px further from the band than none (reader.src.js `step`): late, it moved the whole board
      ["published, the question's file on its way", () => { hand.held = false; a.flashcards = { decks: { "Mount|Top": { n: 1 } } }; a._deckWaits = { "Mount|Top": 1 }; }],
      ["...or its list in and the file not asked for yet", () => { a._deckWaits = {}; }],
      ["...or not even its list", () => { a._deckWaits = {}; a.flashcards = undefined; }]];
    waits.forEach(([why, then], i) => { then(); assert.deepEqual(steps(0.1 + i * 0.08).slice(1), ["faint", 0, "0.00px"], why); assert.equal(op.E, undefined, why + ": not allowed in yet"); });
    a.flashcards = { decks: { "Mount|Top": { n: 1, cards: [{}] } } };
    // the reader lays a card that just became a deck out up to two frames later: whole for one frame, or two, is not yet still
    step(0.65); step(0.66); assert.equal(op.E, undefined, "whole for two frames"); hand.held = true; step(0.67); hand.held = false;
    step(0.68); step(0.69); assert.equal(op.E, undefined, "...and the count starts again when it is not");
    const T = 0.7, up = []; for (let i = 0; i <= 60; i++) up.push(step(T + i * dt));
    assert.ok(up.every((f, i) => !i || !op.boardDone && f[2] >= up[i - 1][2] || op.boardDone), "then it only grows clearer");
    assert.ok(up.filter((f) => f[1] === "board").every((f) => f[3] === "0.00px"), "standing still: it rides nothing");
    assert.equal(op.boardDone, true); assert.equal(wrap.dataset.ngOpen, undefined, "and is the player's when it has come");
    clearTimeout(a._openStall);
  });
});
test("the first opening's board waits no longer than its bounds: a placed board for its article, mounted rows for the reader", () => {
  withDocument(() => {
    const slow = firstBoard({ mounted: true }); slow.a._placed = true;   // the article never comes
    slow.steps(1); slow.steps(1 + K.NG_CAM_OPEN_HOLD - 0.05); assert.equal(slow.op.E, undefined, "inside the hold: not yet");
    slow.steps(1 + K.NG_CAM_OPEN_HOLD + 0.05); assert.ok(slow.op.E > 1, "past it the hand comes, the article's room empty");
    const deck = firstBoard({ mounted: true }); deck.a._placed = true; deck.a._reader.root.dataset.readerReady = "true"; deck.a.flashcards = { decks: { "Mount|Top": { n: 1 } } }; deck.a._deckWaits = { "Mount|Top": 1 };   // the question's file never comes
    deck.steps(1); deck.steps(1 + K.NG_CAM_OPEN_HOLD - 0.05); assert.equal(deck.op.E, undefined); deck.steps(1 + K.NG_CAM_OPEN_HOLD + 0.05); assert.ok(deck.op.E > 1, "nor is the question's file waited for longer than the article");
    const bare = firstBoard({ mounted: true }); bare.a._placed = true; bare.a._reader.root.dataset.readerReady = "true"; bare.a.flashcards = { decks: {} };   // a place with no deck at all
    bare.steps(1); assert.equal(bare.op.E, 1.002, "a place without questions has none to wait for");
    const none = firstBoard({ mounted: true });   // the reader never comes
    none.steps(1); none.steps(1 + K.NG_CAM_OPEN_LAND - 0.05); assert.equal(none.op.E, undefined); assert.ok(!none.a._rowsLate);
    none.steps(1 + K.NG_CAM_OPEN_LAND + 0.05); assert.ok(none.op.E > 1, "rows nobody places show as they are");
    assert.equal(none.a._rowsLate, true, "...and refuse taps until they are placed (OPEN2)");
    const fail = firstBoard({ mounted: true }); fail.a._readerFailed = true; fail.a._placed = true;
    fail.steps(1); assert.equal(fail.op.E, 1.002, "a reader that failed is not waited for");
    const page = firstBoard({ url: true }); page.a._readerFailed = true; page.a._placed = true;
    page.steps(1); assert.equal(page.op.E, 1.002, "...nor on a place's own page, which it never seated");
    for (const b of [slow, deck, none, fail, page]) clearTimeout(b.a._openStall);
  });
});
test("a place's own page: its seat is part of its opening, and the next one ends it", () => {
  withDocument(() => {
    const { a, op, step, steps } = firstBoard({ url: true, idx: 0 }); a._placed = true; a._reader.root.dataset.readerReady = "true"; a._arriveLabelT = 0.9;
    step(0.1); assert.equal(op.E, undefined, "no seat yet: no board");
    op.mine = true; a._endArrival(); a.clearTimers();   // (`rollFromPosition` marks its own seat; the real one is e2e/journeys/opening-once.spec.ts's)
    assert.equal(a._camOpen, op, "the reader's own seat clears the timers and ends arrivals, but not the one it is part of");
    assert.equal(op.cancelled, false); assert.equal(a._arriveLabelT, 0.9, "its light still waits for the glide");
    op.mine = false; op.mounted = true; steps(0.2); assert.equal(op.E, 0.202, "seated, placed, its article in: the board comes");
    a._endArrival();
    assert.equal(a._camOpen, null, "another page's seat ends it");
    clearTimeout(a._openStall);
  });
});

test("a submission's page: the board waits for its choices, a file of their own, and choices that never load end the opening", async () => {
  await withDocument(async () => {
    const page = (load) => {
      const b = firstBoard({ url: true, idx: 0, mounted: true }), { a, hand } = b; a._placed = true; a._reader.root.dataset.readerReady = "true";
      Object.assign(hand, { innerHTML: "", retry: {}, querySelector: (q) => (q === "[data-retry-choices]" && hand.innerHTML.includes("data-retry-choices") ? hand.retry : null) });
      Object.assign(a, { clearOptions() {}, loadSubmissionChoices: () => load }); return b;
    };
    let come; const { a, op, steps } = page(new Promise((r) => { come = r; }));
    let landed = 0; assert.equal(a.waitForSubmissionChoices({ cal: {} }, () => { landed++; }), true);
    steps(0.2); assert.equal(op.E, undefined, "the choices on their way: no board, and no loading line");
    come(); await new Promise((r) => setTimeout(r)); assert.equal(landed, 1, "premise: they came");
    steps(0.3); assert.equal(op.E, 0.302, "in: the board comes"); assert.equal(a._camOpen, op, "in the same opening");
    const bad = page(Promise.reject(new Error("offline"))); bad.a.waitForSubmissionChoices({ cal: {} }, () => {});
    await new Promise((r) => setTimeout(r));
    assert.match(bad.hand.innerHTML, /data-retry-choices/, "premise: the page offers Retry"); assert.equal(typeof bad.hand.retry.onclick, "function");
    assert.equal(bad.a._camOpen, null, "...and no opening keeps it out of sight");
    clearTimeout(a._openStall); clearTimeout(bad.a._openStall);
  });
});
test("no board stays out of sight without a limit: choices held, a seat refused, a reader that never answers (v1.422.0)", async () => {
  await withDocument(async () => {
    const LAND = K.NG_CAM_OPEN_LAND, LOST = K.NG_CAM_OPEN_LOST, all = [];
    const at = (b, from, limit, why) => {
      all.push(b.a); b.steps(from); b.steps(from + limit - 0.05); assert.equal(b.op.E, undefined, why + ": not yet");
      b.steps(from + limit + 0.05); assert.ok(b.op.E > from + limit - 0.01, why + ": the board comes at its limit");
    };
    const page = (load, o = {}) => {
      const b = firstBoard({ url: true, idx: 0, mounted: true, ...o }); b.a._placed = true; b.a._reader.root.dataset.readerReady = "true";
      Object.assign(b.hand, { innerHTML: "", retry: {}, querySelector: (q) => (q === "[data-retry-choices]" && b.hand.innerHTML.includes("data-retry-choices") ? b.hand.retry : null) });
      Object.assign(b.a, { clearOptions() {}, loadSubmissionChoices: () => load }); return b;
    };
    let fail; const held = page(new Promise((_, r) => { fail = r; })); held.a.waitForSubmissionChoices({ cal: {} }, () => {});
    at(held, 0.2, LAND, "a submission's choices held");
    assert.match(held.hand.innerHTML, /Loading submission choices/, "...with the line that says what is missing");
    fail(new Error("offline")); await new Promise((r) => setTimeout(r));
    assert.match(held.hand.innerHTML, /data-retry-choices/, "choices that fail after the limit offer Retry"); assert.equal(held.a._camOpen, null, "...in reach");
    // choices that come before the limit do not use up the time the reader has to place their rows
    let come; const slow = page(new Promise((r) => { come = r; })); slow.a.waitForSubmissionChoices({ cal: {} }, () => { slow.a._placed = false; });
    slow.steps(0.2); slow.steps(2); come(); await new Promise((r) => setTimeout(r));
    at(slow, 2.02, LAND, "rows that come late");
    at(page(null, { mounted: false }), 0.2, LAND, "a seat refused");
    const front = firstBoard({ mounted: true }); front.a._reader = null; at(front, 1, LOST, "the front page's reader never answers");
    assert.equal(front.a._rowsLate, true, "...and its rows refuse taps, as nobody has placed them");
    const own = firstBoard({ url: true, idx: 0 }); own.a._reader = null; at(own, 0.2, LOST, "a place's page whose reader never answers");
    const dark = firstBoard({}); dark.a._reader = null; dark.steps(0.2); dark.steps(3 * LOST); assert.equal(dark.op.E, undefined, "a front page with no hand yet has nothing to show");
    for (const a of [...all, dark.a]) clearTimeout(a._openStall);
  });
});
test("retiring the arrival also ends beat 1's wide view (re-review m-a)", () => {
  withDocument(() => {
    const { a } = boardApp();
    a._camOpen = { pick: 0, cancelled: false }; a._arriveWide = true; a._openHandOff = false;
    a._retireCamOpen();
    assert.equal(a._arriveWide, false, "a pause between the pick and the reveal runs no zoom-out-and-back");
  });
});

test("while the reader is awaited the hand reads preparing, never unavailable (re-review m-c)", () => {
  const a = make();
  Object.assign(a, { choiceValueRuntime: () => null, choiceValueRecord: () => ({ immediateExecutionChance: 0.5, kind: "move" }),
    choiceImmediateFallback: () => ({}), _gameValueState: "idle", _choiceRuntimeState: "unavailable" });
  a._readerAwaited = () => true;
  const v = a.choiceValueView({});
  assert.deepEqual([v.status, v.state], ["pending", "Preparing…"], "the reader's first layout is still coming");
  a._readerAwaited = () => false;
  assert.equal(a.choiceValueView({}).state, "Unavailable", "and once it is not, the old honest answer");
});

test("a release fades to full in 0.2s and its own transitionend clears it, leaving nothing behind", () => {
  withDocument(() => {
    const { a, wrap } = boardApp(); a.now = 2.5;
    const op = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.3, riseDy: 90 };
    a._openingBoard(op); wrap.fading = [{ offsetHeight: 300, _opacity: "0.3" }]; a._openBoardEnd(true);
    assert.deepEqual([wrap.dataset.ngOpen, wrap.props["--ng-open-o"], wrap.props["--ng-open-y"]], ["release", "1", "0px"]);
    const fire = (propertyName, target) => (wrap.listeners.transitionend || []).slice().forEach((f) => f({ propertyName, target }));
    fire("opacity", { matches: () => false });
    assert.equal(wrap.dataset.ngOpen, "release", "an unrelated element's transition is not the board's");
    fire("opacity", { matches: () => true });
    assert.equal(wrap.dataset.ngOpen, undefined); assert.equal(wrap.props["--ng-open-o"], undefined);
    assert.equal((wrap.listeners.transitionend || []).length, 0, "and the listener goes with it");
    clearTimeout(a._openStall);
  });
});

test("a staged restart takes the board over where it stands; any other retirement releases it", () => {
  withDocument(() => {
    const { a, wrap } = boardApp(); a.now = 2.5;
    a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.44, riseDy: 193 };
    a._openingBoard(a._camOpen);
    a._openHandOff = true; a._retireCamOpen();
    assert.equal(wrap.dataset.ngOpen, "board", "two quick restarts: the old board is not popped back to full");
    assert.deepEqual([a._openO, a._openY], [0.44, 193], "the new token inherits what the board shows");
    wrap.fading = [{ offsetHeight: 300, _opacity: "0.44" }];
    a._openHandOff = false; a._camOpen = { pick: 0, restart: true, cancelled: false }; a._retireCamOpen();
    assert.equal(wrap.dataset.ngOpen, "release");
    wrap.fading = []; a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.5 }; a.now = 2.6; a._openingBoard(a._camOpen); a._retireCamOpen();
    assert.equal(wrap.dataset.ngOpen, undefined, "nothing fading: cleared at once, never a release that no transitionend would end");
    clearTimeout(a._openStall);
  });
});

test("the last resort: a faint board whose clock stops brings its rows back; a live clock never trips it", async () => {
  await withDocument(async () => {
    const { a, wrap } = boardApp(); a.now = 2.05;
    const op = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.02, riseDy: 200 };
    a._openingBoard(op);
    assert.equal(wrap.dataset.ngOpen, "faint");
    await new Promise((r) => setTimeout(r, K.NG_CAM_OPEN_STALL_MS + 150));
    assert.equal(wrap.dataset.ngOpen, "board", "never hidden, only faint");
    assert.equal(wrap.props["--ng-open-o"], "0.02", "and the clock that stopped is not overruled: it shows what it showed");
    const live = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.02, riseDy: 200 };
    for (let i = 0; i < 4; i++) { a.now = 2.1 + i * 0.01; a._openingBoard(live); await new Promise((r) => setTimeout(r, K.NG_CAM_OPEN_STALL_MS * 0.6)); }
    assert.equal(wrap.dataset.ngOpen, "faint", "frames keep coming: the faint window is the rise's own");
    clearTimeout(a._openStall);
  });
});

test("the Win chance is asked again when the board shows and when it ends: a refusal while faint is never final (D-354)", () => {
  withDocument(() => {
    const { a, wrap } = boardApp(); let asked = 0; const said = []; a._ensureGameValues = () => { asked++; }; a.paintChoiceValues = () => said.push(asked);
    const op = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.05, riseDy: 200 };
    a.now = 2.05; a._openingBoard(op);
    assert.equal(wrap.dataset.ngOpen, "faint"); assert.equal(asked, 0, "a faint board's hand is hidden: nothing to ask yet");
    op.rise = 0.06; a.now = 2.06; a._openingBoard(op); assert.equal(asked, 0, "still faint");
    op.rise = 0.3; a.now = 2.3; a._openingBoard(op);
    assert.equal(asked, 1, "the frame the hand shows, the activation refused while it was hidden is asked again");
    op.rise = 0.4; a.now = 2.4; a._openingBoard(op); assert.equal(asked, 1, "once, on the transition");
    a._openBoardEnd(false);
    assert.equal(asked, 2, "and when the board is the player's");
    assert.deepEqual(said, [1, 2], "each time its line is painted after the asking: painted while hidden, it says a file nobody asked for is unavailable (v1.422.0)");
    clearTimeout(a._openStall);
  });
});

test("a landing's hand waits for the reader's first layout of it, and that layout asks again (D-354 + D-351 as an order)", async () => {
  const a = make(); let asked = 0; a._ensureGameValues = () => { asked++; }; a.paintChoiceValues = () => {};
  a._landIdx = 7; a._readerQueued = { path: "/Positions/Mount/Top", idx: 7, t0: performance.now() };
  assert.equal(a._readerAwaited(), true, "asked for its article, not yet laid out: not playable");
  a._readerQueued.skip = true; assert.equal(a._readerAwaited(), false, "a skipped article releases it"); delete a._readerQueued.skip;
  a._readerFailed = true; assert.equal(a._readerAwaited(), false, "so does a reader that failed to load"); a._readerFailed = false;
  a._readerQueued.t0 = performance.now() - K.NG_READER_FIRST_LAYOUT_MS - 1;
  assert.equal(a._readerAwaited(), false, "and the bound: a reader that never lays it out is not waited for forever");
  a._readerQueued = { path: "/Positions/Mount/Top", idx: 7, t0: performance.now() };
  Object.assign(a, { optionsRef: { current: { hasAttribute: () => false, toggleAttribute: () => {} } }, _landStackEl: null, _landNavEl: null, _handCloseEl: null,
    _landEl: null, _readerPin: null, _handShown: () => true, _layerOn: () => true, _filmPending: () => false });
  const loc = globalThis.location; globalThis.location = { href: "http://localhost/" };
  try { a._readerHold({ root: { dataset: {} }, path: "/x", layout: () => {} }, 390, 844); } finally { globalThis.location = loc; }
  assert.equal(a._readerQueued.laid, true, "the reader's first layout of the landing marks it");
  assert.equal(a._readerAwaited(), false);
  await Promise.resolve();
  assert.equal(asked, 1, "and asks the Win chance again once that layout has adopted (and held, or not) the hand");
});

test("reduced motion: a restart shows the whole graph until its board, one cut; its board is never styled", () => {
  withDocument(() => {
    const { a } = world(); a._reducedMotion = () => true; const wrap = stubWrap(); a.wrapRef = { current: wrap };
    const op = { pick: 1.3, restart: true, cancelled: false }; a.now = op.pick + KICK - 0.1;
    assert.deepEqual(a._openingFrame(op), { snap: true, target: { cx: 0, cy: 0, vw: 1724 } });
    a.now = op.pick + KICK + 0.01; assert.equal(a._openingFrame(op).target.vw, 146.5, "then it is the one change of view");
    a._openingBoard(op); assert.equal(wrap.dataset.ngOpen, undefined, "reduced motion never styles a restart's board");
  });
});
test("reduced motion: a first opening never flies: the map stays out of sight until its place is known, then stands at its landing", () => {
  const { a } = world(); a._reducedMotion = () => true; a.alpha = 0.2;
  const op = { pick: null, cancelled: false }; a.now = 0.1; a._openingFrame(op);
  assert.equal(a.alpha, 0, "no place yet: no map, so no change of view is ever seen");
  a.alpha = 0.2; op.pick = a.now = 0.4;
  assert.deepEqual([a._openingFrame(op).snap, a._openingFrame(op).target.vw, a.alpha], [true, 146.5, 0.2], "at the pick it stands at the landing, and fades in");
  a.focusIdx = -1; a.alpha = 0.1;
  const page = { url: true, idx: 0, pick: null, cancelled: false };
  assert.deepEqual([a._openingFrame(page).target.vw, a.alpha], [146.5, 0.1], "a place's own page from its first frame");
});

test("a pause ends the flight without taking the camera; the follow-cam resumes with the game; a first opening's board still comes", () => {
  withDocument(() => {
    for (const restart of [true, false]) {
      const { a } = world(); const wrap = stubWrap(); a.wrapRef = { current: wrap }; a.paused = true;
      const op = a._camOpen = { pick: 3.2, restart, cancelled: false };
      assert.equal(a._openingFrame(op), null);
      assert.equal(op.cancelled, true); assert.equal(a._camOpen, restart ? null : op, "a restart is retired; a first opening keeps its token for its board");
      assert.equal(a._camOpenManual ?? false, false, "a pause is not a gesture: nothing holds the camera after it");
    }
    // a place's own page stands paused from its birth: only a look there takes the camera
    const { a } = world(); a.paused = true; a.now = 0; a.focusIdx = -1; a._czAt = () => null;
    const page = a._camOpen = { url: true, idx: 0, pick: null, cancelled: false };
    assert.ok(a._openingFrame(page).pose, "paused, and it flies");
    a._shown = { by: "hover" }; assert.equal(a._openingFrame(page), null); assert.equal(page.cancelled, true, "a look takes the camera");
  });
});

test("a gesture cancels the arrival at once, releases the board, and completion cannot reclaim its camera", () => {
  withDocument(() => {
    const { a, wrap } = boardApp(); a.now = 2.5; a.evCenterRef = { current: { style: {} } };
    const op = a._camOpen = { pick: 0, restart: true, cancelled: false, rise: 0.3, riseDy: 90 };
    a._openingBoard(op); wrap.fading = [{ offsetHeight: 300, _opacity: "0.3" }];
    a.cam.cx = 200; a._cancelCamOpen();
    assert.equal(a.camTarget.cx, 200, "the camera is where the hand left it");
    assert.equal(wrap.dataset.ngOpen, "release", "the board finishes in 0.2s, not a pop");
    assert.equal(a._openingFrame(op), null, "a cancelled arrival directs nothing");
    a._endArrival();
    assert.equal(a._camOpen, null);
    assert.equal(a._camOpenManual, true, "the arrival's own end does not take the camera back");
    a.clearTimers();
    assert.equal(a._camOpenManual, false, "the player's next deliberate act releases the hold");
    clearTimeout(a._openStall);
  });
});

test("a gesture during the first opening takes the camera at once, and the board not up yet still comes whole", () => {
  withDocument(() => {
    const { a, wrap, op, step, steps } = firstBoard({ mounted: true }); a.evCenterRef = { current: { style: {} } };
    step(1); a.cam.cx = 200; a._cancelCamOpen();
    assert.equal(a.camTarget.cx, 200); assert.equal(a._camOpenManual, true);
    assert.equal(wrap.dataset.ngOpen, "faint", "a board that is not there yet does not pop in half built");
    a._placed = true; a._reader.root.dataset.readerReady = "true"; steps(1.1);
    assert.equal(op.E, 1.102, "it comes when it is whole");
    clearTimeout(a._openStall);
  });
});

console.log("camera opening: scope, zoom curve, the first opening (three entrances, its seat, its board and the board's bounds), restart, integrator, board state, release, restart hand-off, last resort, reduced motion, pause, gesture");
