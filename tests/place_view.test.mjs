// A PLACE STANDS ON THE MAP WITH ITS OWN MOVES (v1.439.0, neural/src/place-view.src.js, a file that hangs itself on the app). The real wire through the
// real ingest, the real camera and the real `draw()` on a recording context: a name counts when the frame WROTE it. In the page itself, under a hand, on
// a flight: e2e/journeys/place-view.spec.ts.
//
// MUTANTS of the source, each run through PLACE_VIEW_FILE, PLACE_VIEW_APP or EDGE_LINE_FILE after a neutral control that stayed green, 30 Dec 2026; RED:
//   the framing: looked for at every asking · kept by the cards as they lie · not by the window · a late file frames the place that stands · a move on its
//     way, or the shot ahead of it, framed too · today's framing no candidate and no floor · the floor not asked for · the place's star not claimed · its
//     name's side read from the padded index · the controls at the top left not asked for, or a scrolled page's own parts taken for them · not asked again after the shift · refused framings use up the tries
//   the dimming: the rest, a way in, or the lines at full strength · not drawn · kept when the place has left the picture, from afar, under a lit set, in
//     danger · going on when the same instant is drawn once more (31 Dec) · the ball under the mouse, or a move's path, dim · at once · softly under reduced motion · frames asked for for ever, or never
//   the sizes: none for the seat, none for a move · kept after the frame, or after one that threw
//   the names' order: another one for any name more, for the last digit of the same sum, or never, though today names more by some deal of the cards · the place's own name cut to the room of a frame in flight
//   today's sizes: the larger balls whatever they cost · today's only where a move is lost, or only where a name is cut · a framing that names fewer, or that
//     cuts the name, accepted · larger balls where nothing is framed · today's picture drawn with the larger balls
//   the marks: there at once · never where the file did not come · a hand remembered at the next place
//   the hand (31 Dec): on a move's page the places it leads to for own moves, or for the names framed for; a way out of a catch not counted as a move; a hand dealt anew not
//     looked at; the page's own move left out of its hand · the framing of a page whose hand is no hand
//   the drawer (31 Dec): not reckoned with; its name's room not; the controls that go with its edge not
//   between two places (31 Dec): not held during the exchange; the place that is on its way counted as gone; held at the round's end, or for a map drawn far out by hand
//   caught (31 Dec): the strengths of the place before kept under the catch's own light; full, or the strengths of the place before, when it ends; held at the round's end
//   under a story (31 Dec): the width its own page would give the place; where it stands when the story is gone, not in the strip the story leaves
//   a late file (31 Dec): takes the marks; dims
//   the place's own name (in app.src.jsx): cut by the rounding of its room · written to 12 px from the window's edge where it is placed to 4
//   under the first line (31 Dec): the line over the cards not reckoned with
//   under a catch's line (31 Dec): not reckoned with; today's framing the one to beat, though it writes the name across that line
// NOT RED, by the data alone: no room kept from balls beyond the picture's edge (the frame does; at no side of today's graph does it change a name).
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url)), WIRE = readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8");
const src = readFileSync(process.env.PLACE_VIEW_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
const { installPlaceView, NG_SEAT } = await import(pathToFileURL(process.env.PLACE_VIEW_FILE ? resolve(process.env.PLACE_VIEW_FILE) : resolve(HERE, "../neural/src/place-view.src.js")));
globalThis.cancelAnimationFrame ??= () => {};
/** letters by the size of their font, about as wide as the page's own two families are */
let WIDE = 0.55;
const size = (font, s) => { const px = +/([\d.]+)px/.exec(font || "")?.[1] || 12, w = String(s).length * px * WIDE; return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, actualBoundingBoxAscent: px * 0.74, actualBoundingBoxDescent: px * 0.22, fontBoundingBoxAscent: px * 0.9, fontBoundingBoxDescent: px * 0.25 }; };
/** a context that measures; `log`: and keeps what was filled, stroked and written */
const context = (log) => { let path = []; const no = () => {}, g = { addColorStop: no }, own = { createLinearGradient: () => g, createRadialGradient: () => g };
  if (log) Object.assign(own, { beginPath: () => { path = []; }, moveTo: (x, y) => path.push([x, y]), lineTo: (x, y) => path.push([x, y]), arc: (x, y, r) => path.push([x, y, r]) });
  const t = { ...own, measureText: (s) => size(t.font, s) }; for (const k of log ? ["fill", "stroke"] : []) t[k] = () => log.push({ op: k, path: path.slice(), style: t[k + "Style"] });
  return new Proxy(t, { get: (o, k) => k in o ? o[k] : no, set: (o, k, v) => { o[k] = v; return true; } }); };
const B = (l, t, r, b) => ({ l, t, r, b }), SIZES = [[1232, 748], [1440, 900], [1920, 1000], [390, 691], [390, 631]];
const graphs = {};
/** the app on one ruleset's graph, the page over the map as it stands at a place: two buttons, the cards, on a wide window the index */
function stand([W, H], frame, install = true, log) {
  const a = new Component({}); graphs[frame] ||= (() => { const g = new Component({}); g._giMode = frame; g.settings = {}; g.props = {}; g.get = (_k, f) => f; g.ingest(JSON.parse(WIRE)); return g; })();
  Object.assign(a, graphs[frame], { W, H, dpr: 1, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => !!a.calmly, requestFrame() {}, _hides: () => true, _giMode: frame,
    ctx: context(log), _measCtx: context(), alpha: 1, now: 10, startTime: 0, focusIdx: -1, currentPos: null, playerRole: "top", paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [], _mdt: 1 / 60, _optionCards: [], _nm: null, _camPrev: null, _dims: null });
  a.cam = { cx: a.gcx, cy: a.gcy, vw: a.graphW }; a._liftNow(); const b = a._readerBand().bottom;
  a.over = [B(10, 20, 44, 54), B(10, 66, 44, 100), B(W < 700 ? 0 : 60, b, W, H), ...(W >= 1350 && H > 500 ? [B(W - 224, 60, W - 24, H)] : [])]; a.b = b;
  a._nameBlocks = () => ({ blocks: a.over, l: 0, r: W, b: H, v: "" });
  if (install) installPlaceView(a); return a;
}
const deals = (a, n) => [...new Set((a._dealtOpts(n.idx, n.role === "bottom" ? "bottom" : "top") || []).map((o) => o.action === "escape" ? o.res : o.idx))].filter((k) => a.nodes[k] && k !== n.pi && a.rsAllowsIdx(k));
/** `n` stood on: the camera at rest where the app wants it, and drawn there */
function at(a, n, ks = deals(a, n)) {
  Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, playerRole: n.role === "bottom" ? "bottom" : "top" });
  Object.assign(a, { optionIdxs: ks, _nm: null, _camPrev: null, _lastOptLabels: null });
  for (let i = 0; i < 2; i++) { Object.assign(a.cam, a.rollCamTarget(a.pairMid(n), false, n.idx)); a._liftNow(); }
  // (two frames: in the first the camera has just come from elsewhere, and a name in flight is whole whatever room it has, `_fitText`. Read there, no name was ever cut)
  for (let i = 0; i < 2; i++) { a.now += 1; a.draw(); } const s = a.W / a.cam.vw, seen = (k) => { const q = a.nodes[k], x = (q.x - a.cam.cx) * s + a.W / 2, y = (a._LY(q) - a.cam.cy) * s + a.H / 2; return x > 0 && x < a.W && y > 0 && y < a.b; };
  return { ks, seen: ks.filter(seen), named: ks.filter((k) => seen(k) && a._lastOptLabels?.includes(k)), s };
}
const places = (a) => a.nodes.filter((n) => n.ty === "positions" && a.rsAllowsIdx(n.idx) && deals(a, n).length), say = (n) => n.id.replace("Positions/", "") + " " + n.role;

for (const [W, H] of SIZES) for (const frame of ["nogi", "gi"]) test(`${W}x${H}, ${frame}: no place names fewer of its moves than the app's own framing, and most name more`, () => {
  const old = stand([W, H], frame, false), now = stand([W, H], frame), all = places(old), fewer = [], other = [], lone = []; let was = 0, is = 0, none = 0;
  for (const n of all) { const p = at(old, n), q = at(now, now.nodes[n.idx]); was += p.named.length; is += q.named.length; none += !q.named.length; if (!now._lastPairLabel) lone.push(say(n)); const said = now._placeView(now.nodes[n.idx]).n; if (said !== q.named.length) other.push(`${say(n)} ${said}, written ${q.named.length}`); if (q.named.length < p.named.length) fewer.push(`${say(n)} ${q.named.length} of ${q.ks.length}, was ${p.named.length}`); }
  assert.ok(all.length > 200, `premise: every side of the ruleset (${all.length})`);
  if (process.env.PLACE_VIEW_SAY) console.log(`${W}x${H} ${frame}: ${all.length} sides, named ${was} -> ${is}, none ${none}, fewer ${fewer.length}: ${fewer.join(" · ")} | counted otherwise ${other.length}: ${other.slice(0, 8).join(" · ")}`);
  assert.deepEqual(lone, [], "the place's own name is not written"); assert.deepEqual(other, [], "THE JUDGE AND THE FRAME count the same names"); assert.deepEqual(fewer, [], "a place names fewer moves than before"); assert.ok(is > was * 1.2, `named ${was} -> ${is}`);
});

const slug = (a, s) => { const [p, role] = s.split("/"), n = a.nodes.find((q) => q.ty === "positions" && q.role === role && String(q.posId).toLowerCase() === p); assert.ok(n, "premise: " + s + " is in the wire"); return n; }, PLACE = "closed-guard/top";
/** how often the planner is asked about framings */
const counting = (a) => { const plan = a._planNames, c = { n: 0 }; a._planNames = function (pass, ...r) { if (pass === "view") c.n++; return plan.call(this, pass, ...r); }; return c; };
const frames = (a, k = 6, dt = 0.5) => { for (let i = 0; i < k; i++) { a._mdt = dt; a.now += dt; a.draw(); } };

test("FRAMED ONCE: nothing that happens at a place moves its framing; another place, another ruleset or another window does", () => {
  const a = stand([1440, 900], "nogi"), asked = counting(a), n = slug(a, PLACE), want = () => { const { cx, cy, vw } = a.rollCamTarget(a.pairMid(n), false, n.idx); return [cx, cy, vw]; };
  at(a, n); const first = want(), after = asked.n; assert.ok(after > 0, "premise: a framing was looked for");
  const card = (k) => ({ opt: { idx: k } }), ks = deals(a, n); a._optionCards = ks.map(card); assert.deepEqual(want(), first, "the cards are dealt"); a._optionCards = ks.slice().reverse().map(card); assert.deepEqual(want(), first, "the cards sort themselves");
  a._optionCards = []; assert.deepEqual(want(), first, "a question covers the cards"); frames(a, 5); a._mapHand = 1; assert.deepEqual(want(), first, "a hand has moved the map"); assert.equal(asked.n, after, "and nobody asked for a framing again");
  const m = slug(a, "mount/top"); at(a, m); assert.ok(asked.n > after, "another place is framed"); const then = asked.n; at(a, m); assert.equal(asked.n, then, "once");
  at(a, n); a.W = 1232; a.H = 748; const small = want(); assert.notDeepEqual(small, first, "a window of another size is framed anew"); assert.deepEqual(want(), small);
});
test("THE SAME PLACE, THE SAME PICTURE, however its moves are dealt (the order is drawn anew for every roll), and the same names as the cards lie another way", () => {
  for (const size of [[1440, 900], [390, 691]]) {
    const a = stand(size, "nogi"), b = stand(size, "nogi"), deal = b._dealtOpts; b._dealtOpts = function (...q) { const o = deal.apply(this, q); return o && [...o].reverse(); }; let turned = 0;
    for (const n of places(a).filter((_, i) => i % 5 === 0)) {
      const p = at(a, n), q = at(b, b.nodes[n.idx]); turned += p.ks.length > 1 && p.ks[0] !== q.ks[0]; assert.deepEqual({ ...b.camTarget, ...b.rollCamTarget(b.pairMid(n), false, n.idx) }, { ...a.camTarget, ...a.rollCamTarget(a.pairMid(n), false, n.idx) }, say(n)); assert.deepEqual(q.named.sort(), p.named.sort(), say(n) + ": names");
    }
    assert.ok(turned > 30, "premise: another order (" + turned + ")");
  }
});
test("ON A PHONE the place keeps the app's own margin to the left edge, and its name is cut nowhere that it could stand whole", () => {
  for (const size of [[390, 691], [320, 568]]) {
    const a = stand(size, "nogi"), wide = a.nodes.filter((n) => n.ty !== "positions" && a.rsAllowsIdx(n.idx)).sort((p, q) => a._labelWidthPx(q) - a._labelWidthPx(p)).slice(0, 60), old = stand(size, "nogi", false); let near = 0, moved = 0, same = 0;
    for (const n of [...places(a), ...wide]) {
      at(a, n);
      // (a page with no move to frame, and a place where the larger balls would cost a name, stand as they do without this file: the camera and the ball, to a hundredth of a unit)
      if (a._placeView(n)?.plain ?? 1) { at(old, old.nodes[n.idx]); const has = (b) => [b.cam.cx, b.cam.cy, b.cam.vw, b._nodeHalfW(b.nodes[n.idx], b.W / b.cam.vw, b._nodeK, b._lodK, true)]; has(a).forEach((v, i) => assert.ok(Math.abs(v - has(old)[i]) < 0.01, `${say(n)}: ${has(a)} for ${has(old)}`)); same++; continue; }
      const s = a.W / a.cam.vw, m = a.pairMid(n), x = (m.x - a.cam.cx) * s + a.W / 2, r = a._nodeHalfW(n, s, a._nodeK, a._lodK, true) * 1.28, own = Component.prototype._nodeHalfW.call(a, n, s, a._nodeK, a._lodK, true) * 1.28; const h = a._nodeHalfW(n, s, a._nodeK, a._lodK) + 23, whole = a._labelWidthPx(n), least = a.NG_LABEL_LEFT_MIN;
      assert.ok(x - own >= least - 1, `${say(n)}: ${(x - own).toFixed(1)} of ${least.toFixed(1)}`); near += x - r < a.NG_LABEL_LEFT_MIN + 8; moved++;
      // (the room on the better side, against what the name asks for and what there is from the margin: r is the focus mark, 11 and 12 the name's air)
      const room = Math.max(a.W - x - h, x - h), most = a.W - least - r - h; assert.ok(room >= Math.min(whole, most) - 1.5, `${say(n)}: ${room.toFixed(0)} px for a name of ${whole.toFixed(0)}, ${most.toFixed(0)} to be had`);
    }
    assert.ok(moved > 200 && near > 3, `premise: places at the margin (${near} of ${moved})`); assert.ok(same > 0 && same < 90, `premise: ${same} as they were`); if (process.env.PLACE_VIEW_SAY) console.log(`${size}: ${moved} framed, ${same} as they were`);
  }
});
test("THE SAME INSTANT, drawn once more: the strengths stand as they were, however long the machine took between the two; the next frame goes on from there", () => {
  const a = stand([1440, 900], "nogi"), n = slug(a, PLACE); at(a, n); const o = kinds(a, n).other[0], K = () => [...a._dims.K, a._dims.line], frame = () => { a._mdt = 1 / 60; a.now += 1 / 60; a._dims.wall = performance.now() - 16; a.draw(); };
  a._dims.K.fill(1); a._dims.line = 1; frame(); const once = K(); assert.ok(once[o] < 1 && once[o] > 0.5, `premise: on its way (${once[o]})`);
  a._dims.wall -= 40; a.draw(); assert.deepEqual(K(), once, "another picture of the same instant");
  frame(); assert.ok(K()[o] < once[o], "the next frame goes on");
});

test("THE LINE OVER THE CARDS, for whoever has never played (first-line.src.js): where it takes two rows it reaches 18 px over the end of the map's share, and the place and its whole name stand above it on every side; where it takes one, and for whoever has played, nothing stands otherwise", () => {
  const media = globalThis.matchMedia; globalThis.matchMedia = () => ({ matches: true }); WIDE = 0.45; try {   // (a phone, and letters as wide as the page's own: the line is 343 px)
    const news = (a) => Object.assign(a, { _readerIntent: true, tut: { done: {} } }), camera = (a, n) => { at(a, a.nodes[n.idx]); return [a.cam.cx, a.cam.cy, a.cam.vw].join(); }; let two = 0, one = 0;
    for (const [W, H] of [[320, 568], [360, 572], [375, 553], [390, 631], [390, 691]]) for (const frame of ["nogi", "gi"]) {
      // (every side where the line takes two rows, one of nine where it takes one: there the framing is asked nothing else)
      const a = news(stand([W, H], frame)), old = stand([W, H], frame), under = [], moved = [];
      places(a).forEach((n, i) => {
        if (n.role === "bottom" && !/^standing (?!guard)|clinch/i.test(n.t) && W < 375) {
          at(a, n); two++; const s = a.W / a.cam.vw, ball = (a._LY(n) - a.cam.cy) * s + a.H / 2 + NG_SEAT, name = a._lastNameBoxes.find((q) => q.w === "position")?.b ?? 999, by = Math.max(ball, name) - (a.b - 18); if (by > 0) under.push(`${say(n)} ${Math.round(by)} px`);
        } else if (i % 9 === 0) { one++; if (camera(a, n) !== camera(old, n)) moved.push(say(n)); }
      });
      assert.deepEqual(under, [], `${W}x${H} ${frame}: a place, or its name, under the line`); assert.deepEqual(moved, [], `${W}x${H} ${frame}: framed otherwise though the line takes one row`);
    }
    assert.ok(two > 300 && one > 100, `premise: two rows on ${two} sides, one on ${one}`);
  } finally { WIDE = 0.55; globalThis.matchMedia = media; }
});

test("NOTHING THAT STANDS TODAY IS LOST to the larger balls: however wide the letters are, no place names fewer of its moves on a phone, and the name of no place and of no move is written shorter", () => {
  // (the letters of the page are not those of this file, and how much room is left is a matter of some px: Half Guard, bottom, named 4 for 5 at 390x691 and "50-50 Guard to
  // Outside Ashi" lost its last word, both in the browser alone. Today's framing stood there, and under it the new sizes)
  const whole = (a, n) => a._lastPairLabel?.main === a.graphName(n), said = (a, n) => whole(a, n) ? 99 : a._lastPairLabel?.main?.length || 0, fewer = [], cut = [], by = new Map(), page = (a, n) => { const q = by.get(n.idx); q ? onMove(a, a.nodes[n.idx], a.nodes[q.idx]) : at(a, a.nodes[n.idx], []); }; let sides = 0, long = 0, paged = 0;
  { const a = stand([390, 691], "nogi", false); for (const [n, p] of moves(a, 1)) by.set(n.idx, p); }
  try { for (WIDE of [0.5, 0.52, 0.54, 0.55, 0.57, 0.6, 0.63]) for (const H of [691, 844]) {
    const old = stand([390, H], "nogi", false), now = stand([390, H], "nogi");
    for (const n of places(old)) { const p = at(old, n), w = said(old, n), q = at(now, now.nodes[n.idx]); sides++; if (q.named.length < p.named.length) fewer.push(`${WIDE} ${H} ${say(n)}: ${q.named.length}, was ${p.named.length}`); if (said(now, now.nodes[n.idx]) < w) cut.push(`${WIDE} ${H} ${say(n)}`); }
    for (const n of old.nodes.filter((n) => n.ty !== "positions" && old.rsAllowsIdx(n.idx)).sort((p, q) => old._labelWidthPx(q) - old._labelWidthPx(p)).slice(0, 150)) { page(old, n); const w = said(old, n); page(now, n); paged += by.has(n.idx); long += w === 99; if (said(now, now.nodes[n.idx]) < w) cut.push(`${WIDE} ${H} ${n.id}`); }
  }
    // ...and one that is cut today, but whole with the balls of today's size, is written whole
    WIDE = 0.6; const a = stand([390, 691], "nogi"), b = stand([390, 691], "nogi", false), n = a.nodes.find((n) => n.id === "Transitions/Closed-Guard-to-Overhook-Guard/Defender"); page(a, n); page(b, n); assert.deepEqual([whole(b, b.nodes[n.idx]), whole(a, n)], [false, true], "a long name with room is whole");
  } finally { WIDE = 0.55; }
  if (process.env.PLACE_VIEW_SAY) console.log(`sides ${sides}, long names whole today ${long}; fewer ${fewer.length}: ${fewer.slice(0, 12).join(" · ")} | cut ${cut.length}: ${cut.slice(0, 12).join(" · ")}`);
  assert.ok(sides > 2000 && long > 100 && paged > 1000, `premise: ${sides} sides, ${long} long names whole today, ${paged} on a page with its hand`); assert.deepEqual(fewer, [], "fewer moves named"); assert.deepEqual(cut, [], "names cut, or cut shorter");
});

// (today's count: the most it names however its cards lie, for they are dealt anew for every roll)
const today = (old, m) => { const ks = deals(old, m), y = (k) => old.nodes[k].y, x = (k) => old.nodes[k].x; return Math.max(...[ks, [...ks].reverse(), ks.toSorted((p, q) => y(p) - y(q)), ks.toSorted((p, q) => x(p) - x(q))].map((row) => at(old, m, row).named.length)); };
for (const size of [[390, 691], [390, 631], [1440, 900]]) test(`${size.join("x")}: THE LIKELIEST MOVES COME FIRST: the names take their room in another order only where that names what is played more, or where the place would name fewer than today, however its cards lie`, () => {
  const a = stand(size, "nogi"), old = stand(size, "nogi", false), lost = [], fewer = []; let other = 0;
  for (const n of places(a)) {
    const r = at(a, n), v = a._placeView(n), by = v.by, was = today(old, old.nodes[n.idx]); if (r.named.length < was) fewer.push(`${say(n)} ${r.named.length}, was ${was}`); if (!by) continue; other++;
    v.by = undefined; a._nm = null; frames(a, 2, 1); v.by = by; const first = r.seen.filter((k) => a._lastOptLabels?.includes(k)); if (first.length < was) continue;
    const gone = v.ks.slice(0, 3).filter((k) => first.includes(k) && !r.named.includes(k)); if (gone.length) lost.push(`${say(n)}: ${gone.map((k) => a.graphName(a.nodes[k]))}, for ${r.named.filter((k) => !first.includes(k)).map((k) => `the ${v.ks.indexOf(k) + 1}th`)}`);
  }
  assert.ok(other > 0 && other < 20, `premise: a few places take another order (${other})`); assert.deepEqual(lost, [], "a move of the three likeliest gives its name up for less likely ones"); assert.deepEqual(fewer, [], "a place names fewer than today does by some deal of its cards");
});

test("IN FLIGHT the place's name is whole in every frame, whatever stands beside it on the way", () => {
  const a = stand([390, 691], "nogi"), all = places(a), cut = []; let read = 0;
  for (let j = 0; j + 1 < all.length; j += 3) {
    at(a, all[j]); const c = { ...a.cam }, n = all[(j * 7 + 1) % all.length]; Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, playerRole: n.role === "bottom" ? "bottom" : "top", optionIdxs: deals(a, n), _nm: null }); const to = a.rollCamTarget(a.pairMid(n), false, n.idx);
    for (let i = 1; i <= 12; i++) { const u = i / 12, e = u * u * (3 - 2 * u); Object.assign(a.cam, { cx: c.cx + (to.cx - c.cx) * e, cy: c.cy + (to.cy - c.cy) * e, vw: c.vw * (to.vw / c.vw) ** e }); frames(a, 1, 1 / 30); const s = a._lastPairLabel?.main; if (!s) continue; read++; if (s !== a.graphName(n)) cut.push(`${say(n)}, ${i} of 12: ${s}`); }
  }
  assert.ok(read > 300, `premise: names read on the way (${read})`); assert.deepEqual(cut, []);
});

test("A LINE THAT SAYS NOTHING takes no room from the names: the app's message line is let go when it is emptied, and there again with its next word", () => {
  // (at the top of a phone it stood 262 px wide and empty: a page opened by its address starts with an empty word. The map keeps names off whatever is not faded
  // out, `_nameBlocks`, and Half Guard, bottom, named one move fewer than the framing had counted)
  const part = () => ({ style: {}, textContent: "", innerHTML: "" }), a = Object.assign(new Component({}), { evRef: { current: part() }, evTextRef: { current: part() }, evKickerRef: { current: part() } }), line = () => String(a.evRef.current.style.opacity);
  a.setEvent("", "Mount", "muted"); assert.equal(line(), "1", "it speaks"); a.setEvent("", "", "muted"); assert.equal(line(), "0", "emptied"); a.setEvent("Your turn", "", "muted"); assert.equal(line(), "1", "a heading alone is a word too");
});
test("A PAGE SCROLLED OVER THE MAP frames nothing otherwise: a part of it that stands under the two buttons just now (edge-line.src.js marks it `now`) is no control", () => {
  let near = 0; const other = [];
  for (const [W, H] of [[390, 691], [1232, 748]]) { const a = stand([W, H], "nogi"), b = stand([W, H], "nogi"), over = { l: 12, t: 104, r: 74, b: 126 }; b.over = [...b.over, { ...over, now: 2 }]; const c = stand([W, H], "nogi"); c.over = [...c.over, over];
    for (const n of places(a).filter((_, i) => i % 3 === 0)) { const [p, q, z] = [a, b, c].map((x) => { at(x, x.nodes[n.idx]); return [x.cam.cx, x.cam.cy, x.cam.vw].map((v) => v.toFixed(3)).join(); }); near += p !== z; if (p !== q) other.push(`${W} ${say(n)}`); } }
  assert.ok(near > 0, `premise: a control there does count (${near})`); assert.deepEqual(other, []);
});

test("A FILM has the app's own camera, and the place that is live keeps its framing under it", () => {
  const a = stand([390, 691], "nogi"), b = stand([390, 691], "nogi", false), n = slug(a, PLACE), m = slug(a, "mount/top"); at(a, n); const live = { ...a.rollCamTarget(a.pairMid(n), false, n.idx) };
  a._replay = { }; a.focusIdx = b.focusIdx = m.idx; Object.assign(b.cam, a.cam); b._liftNow(); a._liftNow(); assert.deepEqual({ ...a.rollCamTarget(a.pairMid(m), false, m.idx) }, { ...b.rollCamTarget(b.pairMid(m), false, m.idx) }, "the film");
  a._replay = null; a.focusIdx = n.idx; assert.deepEqual({ ...a.rollCamTarget(a.pairMid(n), false, n.idx) }, live, "and after it");
});
test("A FILE THAT COMES LATE leaves the place that stands as it is, and frames the next one", () => {
  const a = stand([1440, 900], "nogi", false), n = slug(a, PLACE); at(a, n); a.camTarget = a.rollCamTarget(a.pairMid(n), false, n.idx); const was = { ...a.camTarget };
  installPlaceView(a); assert.deepEqual({ ...a.rollCamTarget(a.pairMid(n), false, n.idx) }, was, "nothing moves by itself");
  const m = slug(a, "mount/top"), old = stand([1440, 900], "nogi", false), theirs = at(old, slug(old, "mount/top")); assert.ok(at(a, m).named.length > theirs.named.length, "the next place has its moves"); const now = a.rollCamTarget(a.pairMid(m), false, m.idx); assert.ok(now.vw !== was.vw || now.cx !== was.cx);
});
test("A MOVE ON ITS WAY and the shot ahead of it have the app's own camera", () => {
  const a = stand([1440, 900], "nogi"), b = stand([1440, 900], "nogi", false), n = slug(a, PLACE); at(a, n); at(b, b.nodes[n.idx]); Object.assign(b.cam, a.cam); a._liftNow(); b._liftNow();   // (the app's own reads the lift of the camera it stands at)
  for (const args of [[true], [false, n.idx, true]]) assert.deepEqual({ ...a.rollCamTarget(a.pairMid(n), ...args) }, { ...b.rollCamTarget(b.pairMid(n), ...args) });
});

/** the strength of every ball at rest, by what it is to `n` */
const kinds = (a, n) => { const out = new Set(deals(a, n)), into = new Set(); for (const p of [n, a.nodes[n.pi]]) for (const k of a.adj[p.idx]) if (!out.has(k) && k !== n.idx && k !== n.pi && a._way(k, n.idx) > 0) into.add(k);
  const other = a.nodes.map((q) => q.idx).filter((k) => a.rsAllowsIdx(k) && !out.has(k) && !into.has(k) && k !== n.idx && k !== n.pi && ![...out].some((o) => a.nodes[o].pi === k) && !a.adj[n.pi]?.includes(k)); return { out: [...out], into: [...into], other }; };
test("AT A PLACE its moves are full, a way in is clearly weaker, the rest is a hint; no line and no shadow of the rest is as strong as before", () => {
  const log = [], a = stand([1440, 900], "nogi", true, log), n = slug(a, PLACE); at(a, n); frames(a); const K = a._dims.K, k = kinds(a, n); assert.ok(k.into.length > 2 && k.other.length > 500, "premise");
  assert.ok(k.out.every((i) => K[i] >= 1), "a move of yours"); assert.ok(K[n.idx] === 1 && K[n.pi] === 1, "the place"); assert.ok(k.into.every((i) => K[i] > 0.3 && K[i] < 0.5), "a way in: " + k.into.map((i) => K[i])); assert.ok(k.other.every((i) => K[i] > 0.1 && K[i] < 0.2), "the rest"); assert.ok(a._dims.line < 0.3);
  // and so it is drawn: the same frame with and without, ball for ball
  const alpha = (s) => +/,\s*([\d.e-]+)\)$/.exec(s)?.[1], fills = () => { log.length = 0; a.draw(); return log.filter((o) => o.op === "fill" && typeof o.style === "string"); }, one = fills(), T = a._dims.T, on = a._lightOf; a._lightOf = () => 1; frames(a); const all = fills(); a._lightOf = on;
  assert.ok(T); const sum = (z) => z.reduce((s, o) => s + (alpha(o.style) || 0), 0); assert.ok(sum(one) < 0.5 * sum(all), `the ink of a frame ${sum(all).toFixed(0)} -> ${sum(one).toFixed(0)}`);
});
test("THE DIMMING ENDS where the player looks around: the place out of the picture, the map from afar; and where something else lights the map", () => {
  const a = stand([1440, 900], "nogi"), n = slug(a, PLACE), full = () => a._dims.K.every((v) => v === 1) && a._dims.line > 0.99, dim = () => a._dims.K.some((v) => v < 0.2); at(a, n); frames(a); assert.ok(dim(), "premise"); const cam = { ...a.cam };
  a._mapHand = 1; a.cam.cx += a.cam.vw * 0.1; frames(a); assert.ok(dim(), "a little way off it holds");
  a.cam.cx += a.cam.vw * 1.2; frames(a); assert.ok(full(), "the place has left the picture"); Object.assign(a.cam, cam); frames(a); assert.ok(dim(), "and back at the place it is there again");
  a.cam.vw = a.graphW * 0.7; frames(a); assert.ok(full(), "the map from afar"); Object.assign(a.cam, cam); frames(a);
  for (const [k, v] of [["_focusIdxSet", new Set([1])], ["_dangerSet", new Set([1])], ["_pathDim", 1]]) { const was = a[k]; a[k] = v; frames(a); assert.ok(full(), k); a[k] = was; frames(a); assert.ok(dim()); }
});
test("NO PLACE, NO DIMMING: the whole map of the front page", () => { const a = stand([1440, 900], "nogi"); a.focusIdx = -1; a.cam = { cx: a.gcx, cy: a.gcy, vw: a.graphW * 1.3 }; frames(a); assert.ok(a._dims.K.every((v) => v === 1) && a._dims.line === 1); });
test("WHAT IS PRESSED OR POINTED AT is never dim: the ball under the mouse at once, a move's whole path", () => {
  const a = stand([1440, 900], "nogi"), n = slug(a, PLACE); at(a, n); frames(a); const far = kinds(a, n).other.slice(0, 3); assert.ok(a._dims.K[far[0]] < 0.2, "premise");
  a._hover = a.nodes[far[0]]; a.now += 1 / 60; a.draw(); assert.equal(a._dims.K[far[0]], 1, "the mouse"); a._hover = null; frames(a); assert.ok(a._dims.K[far[0]] < 0.2, "and away again");
  a.pulse = { path: far, seg: 0, t: 0, dur: 1, done: false, pts: far.map((i) => a.nodes[i]) }; try { a.draw(); } catch {} assert.ok(far.every((i) => a._dims.K[i] === 1), "the path of a move"); a.pulse = null;
});
test("THE DIMMING COMES AND GOES SOFTLY, at once with reduced motion, and then asks for no more frames", () => {
  const a = stand([1440, 900], "nogi"), n = slug(a, PLACE), live = []; a._live = (w) => { live.push(w); }; at(a, n); const k = kinds(a, n).other[0]; a._dims.K.fill(1); a._mdt = 1 / 60; a.now += 1 / 60; a._dims.wall = performance.now(); a.draw(); assert.ok(a._dims.K[k] > 0.7 && a._dims.K[k] < 1, "a step: " + a._dims.K[k]); assert.ok(live.includes("calm"), "asks for the next frame");
  frames(a); live.length = 0; a.now += 1 / 60; a.draw(); assert.ok(!live.includes("calm"), "the map may sleep"); a._dims.K.fill(1); a.calmly = 1; a.now += 1 / 60; a.draw(); assert.ok(a._dims.K[k] < 0.2, "reduced motion: at once");
});
test("THE PICTURE THE MAP SLEEPS ON is the last one: a frame drawn after it, however slow the machine was, changes no strength (map-sleeps.spec.ts, on a slow runner)", () => {
  const a = stand([1440, 900], "nogi"), n = slug(a, PLACE), live = []; a._live = (w) => { live.push(w); }; at(a, n); const bad = []; let slept = 0;
  for (let ms = 16; ms <= 1000; ms += 7) for (const from of [1, 0]) {
    a._hover = from ? null : a.nodes[kinds(a, n).other[0]];   // (and with a mouse resting on a dim ball)
    frames(a); a._dims.K.fill(from); a._dims.line = from; let i = 0;
    do { live.length = 0; a.now += ms / 1000; a.draw(); } while (live.includes("calm") && ++i < 400);
    assert.ok(i < 400, `${ms} ms a frame: it falls asleep`); slept++; const K = [...a._dims.K], line = a._dims.line; a.now += 1; a.draw();
    const off = Math.max(Math.abs(line - a._dims.line), ...K.map((v, k) => Math.abs(v - a._dims.K[k]))); if (off > 1e-6) bad.push(`${ms} ms from ${from}: ${off.toFixed(4)}`);
  }
  a._hover = null; assert.ok(slept > 250, "premise"); assert.deepEqual(bad, [], "strengths that still changed after the last frame that was asked for");
});
test("THE LEAST SIZES: the ball you stand on is never under its one size, a move of yours never under 5 px, on every screen; and the map has its own sizes back after the frame, also when it threw", () => {
  for (const [W, H] of SIZES) { const a = stand([W, H], "nogi"), n = slug(a, "back-control/top") , was = a.nodes.map((q) => [q.r, q.rSite]); at(a, n); frames(a, 2);
    const s = a.W / a.cam.vw, seen = []; const half = a._nodeHalfW; let R; const arrive = a._liftNow; assert.ok(NG_SEAT >= 10 && NG_SEAT <= 14);
    R = half.call(a, n, s, a._nodeK, a._lodK, true); assert.ok(R * 1.28 >= NG_SEAT - 0.01, `${W}: the seat ${(R * 1.28).toFixed(1)} px`); for (const k of deals(a, n)) { const r = half.call(a, a.nodes[k], s, a._nodeK, a._lodK, true); seen.push(r); assert.ok(r >= 4.9, `${W}: ${a.nodes[k].id} ${r.toFixed(1)} px`); } assert.ok(seen.length > 4 && arrive);
    assert.deepEqual(a.nodes.map((q) => [q.r, q.rSite]), was, "given back"); const ctx = a.ctx; a.ctx = new Proxy({}, { get: () => () => { throw new Error("torn"); }, set: () => true }); assert.throws(() => a.draw(), /torn/); a.ctx = ctx; assert.deepEqual(a.nodes.map((q) => [q.r, q.rSite]), was, "after a frame that threw"); }
});
test("NO MARKS AT THE EDGE until a hand has moved the map; gone again at the next place; and where this file did not come they stand as before", async () => {
  const { installEdgeLine } = await import(pathToFileURL(process.env.EDGE_LINE_FILE ? resolve(process.env.EDGE_LINE_FILE) : resolve(HERE, "../neural/src/edge-line.src.js")));
  const both = (view) => { const a = stand([1440, 900], "nogi", view); a._readerEl = { contains: (e) => e === "card" }; const over = a.over; a._nameBlocks = () => ({ blocks: over.map((b, i) => i < 2 ? b : { ...b, el: "card" }), l: 0, r: a.W, b: a.H, v: "" }); a.small = []; installEdgeLine(a); return a; };
  const marks = (a) => new Set((a._pins || new Map()).values()).size, a = both(true), n = slug(a, "side-control/top"); at(a, n); frames(a); assert.ok(deals(a, n).length > 10, "premise: many moves out of sight");
  assert.equal(marks(a), 0, "at rest"); a._mapHand = 1; frames(a); assert.ok(marks(a) > 2, "after a hand: " + marks(a)); at(a, slug(a, "closed-guard/bottom")); frames(a); assert.equal(marks(a), 0, "at the next place");
  const b = both(false); at(b, slug(b, "side-control/top")); frames(b); assert.ok(marks(b) > 2, "without the file: " + marks(b));
});
/** a move's own page, opened from its place: the technique is what the map stands on, the hand on the table is the place's */
const moves = (a, every) => a.nodes.filter((n) => n.ty !== "positions" && a.rsAllowsIdx(n.idx)).flatMap((n) => { const m = n.role === "defender" ? a.nodes[n.pi] : n, q = m && [...a.adj[m.idx]].map((k) => a.nodes[k]).find((q) => q.ty === "positions" && a._way(q.idx, m.idx) > 0), p = m === n ? q : a.nodes[q?.pi]; return p && deals(a, p).length > 1 ? [[n, p]] : []; }).filter((_, i) => i % every === 0);
function onMove(a, n, p, ks = deals(a, p)) {
  Object.assign(a, { focusIdx: n.idx, currentPos: p.idx, playerRole: p.role === "bottom" ? "bottom" : "top", _stagedTech: { idx: n.idx }, optionIdxs: ks, _nm: null, _camPrev: null, _lastOptLabels: null });
  for (let i = 0; i < 2; i++) { Object.assign(a.cam, a.rollCamTarget(a.pairMid(n), false, n.idx)); a._liftNow(); } for (let i = 0; i < 8; i++) { a.now += 0.5; a.draw(); }
  const s = a.W / a.cam.vw, seen = (k) => { const q = a.nodes[k], x = (q.x - a.cam.cx) * s + a.W / 2, y = (a._LY(q) - a.cam.cy) * s + a.H / 2; return x > 0 && x < a.W && y > 0 && y < a.b; };
  return { ks, named: ks.filter((k) => seen(k) && a._lastOptLabels?.includes(k)) };
}
test("THE HAND ON THE TABLE IS THE HAND: on a move's own page, from either side, its balls are the own moves and full; and so is each ball a card leads to when you are caught, near or far", () => {
  const a = stand([1440, 900], "nogi"), dim = [], roles = new Set(); let read = 0;
  for (const [n, p] of moves(a, 12)) { const { ks } = onMove(a, n, p), K = a._dims.K; roles.add(n.role); read += ks.length; for (const k of ks) if (K[k] < 1) dim.push(`${n.id}: ${a.nodes[k].id} ${K[k].toFixed(2)}`); assert.ok(K[p.idx] === 1, `${n.id}: the place you play from`); if (n.pi >= 0) assert.ok(K[n.idx] === 1 && K[n.pi] === 1); assert.ok(K.some((v) => v < 0.2), "premise: the rest is dim"); }
  assert.ok(read > 400 && roles.size > 1, `premise: ${read} moves, sides ${[...roles]}`); assert.deepEqual(dim.slice(0, 6), [], `${dim.length} of ${read} moves of the hand are dimmed`);
  let far = 0, caught = 0; a._stagedTech = null;
  for (const n of a.nodes.filter((n) => n.ty === "submissions" && a.rsAllowsIdx(n.idx) && n.role === "defender").filter((_, i) => i % 6 === 0)) {
    const sub = a.submissionNode(n); sub.cal.defenses ||= JSON.parse(readFileSync(resolve(HERE, `../source/quartz/static/neural/submission-details/${a.qhash(sub.t)}.json`), "utf8"))[sub.t].choices;   // (as the page loads them)
    const ks = [...new Set((a.submissionDefenses(n) || []).map((e) => e.res))].filter((k) => a.nodes[k]); if (!ks.length) continue; Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, optionIdxs: ks }); Object.assign(a.cam, a.rollCamTarget(a.pairMid(n), false, n.idx)); a._liftNow(); frames(a, 8);
    caught++; for (const k of ks) { far += !a.adj[n.idx].includes(k); assert.ok(a._dims.K[k] >= 1, `caught at ${n.id}: ${a.nodes[k].id} ${a._dims.K[k].toFixed(2)}`); }
  }
  assert.ok(caught > 10 && far > 0, `premise: caught at ${caught}, ${far} of the ways out are no neighbours`);
  const n = slug(a, PLACE), ks = deals(a, n); at(a, n, ks.slice(0, 2)); frames(a); a.optionIdxs = ks.slice(2); frames(a); assert.ok(ks.slice(2).every((k) => a._dims.K[k] >= 1), "a hand dealt anew at the same place");
});
for (const size of [[1440, 900], [390, 691]]) test(`${size.join("x")}: ON A MOVE'S PAGE the framing counts the names the frame writes, the cards', and where it writes none the map stands as it does without this file`, () => {
  const a = stand(size, "nogi"), old = stand(size, "nogi", false), other = [], moved = []; let framed = 0, more = 0, none = 0, asked = 0;
  for (const [n, p] of moves(a, 9)) {
    const q = onMove(a, n, p), v = a._placeView(n), o = onMove(old, old.nodes[n.idx], old.nodes[p.idx]); framed++; more += q.named.length - o.named.length; if (v?.n !== q.named.length) other.push(`${n.id}: ${v?.n}, written ${q.named.length}`); if (q.named.length < o.named.length) other.push(`${n.id}: ${q.named.length}, without the file ${o.named.length}`);
    // the same page before its hand is dealt: framed for the hand that will lie there (both asked from the same spot: the app's own framing reads the camera it stands at)
    if (framed % 8 === 0) { const [t, w] = [[], q.ks].map((ks) => { const b = stand(size, "nogi"); Object.assign(b, { focusIdx: n.idx, currentPos: p.idx, playerRole: p.role === "bottom" ? "bottom" : "top", _stagedTech: { idx: n.idx }, optionIdxs: ks }); return b.rollCamTarget(b.pairMid(b.nodes[n.idx]), false, n.idx); }); asked++; if (t.vw !== w.vw || t.cx !== w.cx || t.cy !== w.cy) moved.push(n.id); }
  }
  assert.ok(framed > 60 && asked > 7, `premise: ${framed} pages, ${asked} asked before`); assert.deepEqual(other.slice(0, 6), [], `${other.length} of ${framed}`); assert.deepEqual(moved, [], "the hand that comes moves the map"); assert.ok(more > framed / 2, `names won: ${more} on ${framed} pages`);
  for (const [n, p] of moves(a, 40)) for (const [ks, held] of [[[n.idx], 0], [[], 1]]) {   // an attack whose one card is the move itself; a page whose hand waits for play
    for (const z of [a, old]) { onMove(z, z.nodes[n.idx], z.nodes[p.idx], ks); } const b = stand(size, "nogi"), c = stand(size, "nogi", false); for (const z of [b, c]) { Object.assign(z, { focusIdx: n.idx, currentPos: p.idx, optionIdxs: ks, _stagedTech: held ? { idx: n.idx } : null, _stagedDefense: held ? 1 : null }); }
    const t = b.rollCamTarget(b.pairMid(b.nodes[n.idx]), false, n.idx), w = c.rollCamTarget(c.pairMid(c.nodes[n.idx]), false, n.idx); none++; assert.deepEqual([t.cx, t.cy, t.vw], [w.cx, w.cy, w.vw], `${n.id}: nothing to name, nothing framed`);
  }
  assert.ok(none > 10, "premise: " + none);
});
for (const size of [[1440, 900], [1232, 748], [1048, 700]]) test(`${size.join("x")}: THE DRAWER covers neither the place nor its name, whether it opens over a framed place or stood open when the place was reached; and the dimming stays`, () => {
  for (const frame of ["nogi", "gi"]) {
    const a = stand(size, frame), under = [], other = []; let sides = 0, near = 0; const W = a.W, shut = () => { a.deckShown = false; a.uiShift = 0; over(0); }, open = () => { a.deckShown = true; a.uiShift = 1; over(360); };
    const all = a.over, wide = all.filter((b) => b.t !== 60 && b.t !== a.b), over = (l) => { a.over = [...wide.map((b) => ({ ...b, l: b.l + l, r: b.r + l })), B(60, a.b, W, a.H), ...(W - l >= 1350 ? [B(W - 224, 60, W - 24, a.H)] : [])]; };   // (as the page has it: the controls go with the drawer's edge, the index stands only beside room enough)
    const read = (n, l) => { const s = W / a.cam.vw, x = (n.x - a.cam.cx) * s + W / 2, r = a._nodeHalfW(n, s, a._nodeK, a._lodK, true) * 1.28, box = (a._lastNameBoxes || []).find((b) => b.i === n.idx || b.i === n.pi); near += x - r < l + 60; if (x - r < l || !box || box.l < l || box.r > W) under.push(`${say(n)}: the ball from ${(x - r).toFixed(0)}, the name ${box ? box.l.toFixed(0) + " to " + box.r.toFixed(0) : "gone"}`); };
    for (const n of places(a)) {
      shut(); at(a, n); frames(a, 4); const was = [a.cam.cx, a.cam.cy, a.cam.vw]; read(n, 0); open(); Object.assign(a.cam, a.rollCamTarget(a.pairMid(n), false, n.idx)); a._liftNow(); frames(a, 4); read(n, 360); sides++; if (!a._dims.K.some((v) => v < 0.2)) other.push(say(n) + ": all full");
      shut(); const t = a.rollCamTarget(a.pairMid(n), false, n.idx); if (Math.hypot(t.cx - was[0], t.cy - was[1]) > 1e-3 * t.vw || Math.abs(t.vw / was[2] - 1) > 1e-6) other.push(say(n) + ": shut again, another picture");
    }
    const b = stand(size, frame); Object.assign(b, { deckShown: true, uiShift: 1 }); for (const n of places(b).filter((_, i) => i % 4 === 0)) { at(b, n); frames(b, 3); const s = W / b.cam.vw, x = (n.x - b.cam.cx) * s + W / 2, r = b._nodeHalfW(n, s, b._nodeK, b._lodK, true) * 1.28; if (x - r < 360) under.push(say(n) + " reached with the drawer open"); }
    if (process.env.PLACE_VIEW_SAY) console.log(`${size} ${frame}: ${sides} sides, ${near} near the edge, under ${under.length}: ${under.slice(0, 9).join(" · ")}`);
    assert.ok(sides > 200, "premise"); assert.deepEqual(under.slice(0, 9), [], `${under.length} of ${sides}, ${frame}`); assert.deepEqual(other.slice(0, 5), []);
  }
});
test("NO FLASH: from the press until the next place stands framed the strengths hold, and go from the one place's to the next in one fade, never through full; so does a walk to another place", () => {
  for (const size of [[390, 691], [1440, 900]]) for (const walk of [0, 1]) {
    const a = stand(size, "nogi"), n = slug(a, "half-guard/top"), m = slug(a, "side-control/top"); at(a, n); frames(a); const rest = a.camTarget = { ...a.rollCamTarget(a.pairMid(n), false, n.idx) }, K0 = [...a._dims.K], sum = () => a._dims.K.reduce((x, v) => x + v, 0), full = a.nodes.length, was = sum(), all = []; let way = [n.idx, m.idx];
    const step = (k, dt = 1 / 60) => { for (let i = 0; i < k; i++) { a._mdt = dt; a.now += dt; a._dims.wall = performance.now(); const c = a.cam, t = a.camTarget; c.cx += (t.cx - c.cx) * 0.08; c.cy += (t.cy - c.cy) * 0.08; c.vw += (t.vw - c.vw) * 0.08; a._liftNow(); a.draw(); all.push([sum(), a._dims.line]); } };
    if (!walk) {
      const wide = { cx: m.x + rest.vw * 2, cy: m.y, vw: rest.vw * 2.6 };   // (the exchange's picture: wider, and its middle where the light goes)
      Object.assign(a, { _shot: { ids: way }, optionIdxs: [], camTarget: wide, pulse: { path: way, seg: 0, t: 0, dur: 9, done: false, pts: way.map((i) => a.nodes[i]) } }); const draw = a.draw; a.draw = () => { try { draw.call(a); } catch { /* (this pulse is no whole one) */ } }; step(60); a.pulse.done = true; step(60); a.pulse = null; step(90); a.draw = draw; assert.deepEqual(way.map((i) => a._dims.K[i]), [1, 1], "the places of the exchange stay lit between two lights");
      K0.forEach((v, i) => way.includes(i) || assert.ok(Math.abs(a._dims.K[i] - v) < 0.02, `${size}: during the exchange ${a.nodes[i].id} goes from ${v.toFixed(2)} to ${a._dims.K[i].toFixed(2)}`));
      // (where it ends is known before one stands there: a way out of a catch is walked first, the camera ahead of it)
      a._shot = { home: m.idx, until: a.now + 1.5 }; const held = [...a._dims.K]; a.camTarget = { ...a.rollCamTarget(a.pairMid(m), false, m.idx) }; step(30); assert.deepEqual(a.nodes.filter((q) => !way.includes(q.idx) && Math.abs(a._dims.K[q.idx] - held[q.idx]) > 0.02).map((q) => q.id).slice(0, 3), [], `${size}: on the way to where it ends`);
    }
    Object.assign(a, { focusIdx: m.idx, currentPos: m.idx, optionIdxs: deals(a, m) }); a.camTarget = { ...a.rollCamTarget(a.pairMid(m), false, m.idx) }; const from = [...a._dims.K], line = []; for (let i = 0; i < 160; i++) { step(1); line.push([...a._dims.K]); }
    const end = line.at(-1), back = end.flatMap((v, i) => { const [lo, hi] = [Math.min(from[i], v) - 0.02, Math.max(from[i], v) + 0.02]; return way.includes(i) || line.every((z) => z[i] >= lo && z[i] <= hi) ? [] : [a.nodes[i].id]; });
    assert.ok(end.some((v, i) => v !== K0[i]) && was < 0.4 * full, "premise: another place, other moves, a dim map"); assert.deepEqual(back.slice(0, 5), [], `${size}${walk ? ", a walk" : ""}: ${back.length} balls take a way round between the two places`); assert.ok(Math.max(...all.map(([v]) => v)) < 0.45 * full && Math.max(...all.map(([, l]) => l)) < 0.4, `${size}: the map lights up on the way (${Math.max(...all.map(([v]) => v / full)).toFixed(2)} of full)`);
  }
  // ...and what is full stays full: a map a hand has drawn far out keeps its light through the exchange, a round's end shows all of it
  const a = stand([1440, 900], "nogi"), n = slug(a, PLACE); at(a, n); frames(a); a._mapHand = 1; a.cam.vw = a.graphW * 0.7; frames(a); a._shot = null; frames(a); assert.ok(a._dims.K.every((v) => v === 1), "by hand, from afar"); a._mapHand = 0; at(a, n); frames(a); Object.assign(a, { _shot: {}, endZoom: 1, camTarget: { cx: a.gcx, cy: a.gcy, vw: a.graphW * 1.55 } }); Object.assign(a.cam, a.camTarget); frames(a); assert.ok(a._dims.K.every((v) => v === 1), "the round's end");
});
test("A CATCH has a light of its own (the rest at 0.3, from one frame to the next): the strengths hand over to it and take over from it, so that nothing on the way to the next place is brighter, or darker, than on either side", () => {
  for (const size of [[390, 691], [1440, 900]]) for (const far of [0.3, 0.9]) {
    const a = stand(size, "nogi"), n = slug(a, "half-guard/bottom"), h = slug(a, "closed-guard/bottom"), m = a.nodes.find((q) => q.id === "Submissions/Kimura/from-Guard/Defender"), sub = a.submissionNode(m); at(a, n); frames(a);
    sub.cal.defenses ||= JSON.parse(readFileSync(resolve(HERE, `../source/quartz/static/neural/submission-details/${a.qhash(sub.t)}.json`), "utf8"))[sub.t].choices; const ks = [...new Set(a.submissionDefenses(m).map((e) => e.res))];
    const drawn = (i) => a._dims.K[i] * (a._dangerSet && !a._dangerSet.has(i) ? a._fogLow : 1), all = [], step = (k, on) => { for (let i = 0; i < k; i++) { a._mdt = 1 / 60; a.now += 1 / 60; a._dims.wall = performance.now(); a._liftNow(); a.draw(); all.push([on, a.nodes.map((_, i) => drawn(i))]); } };
    step(20, "before"); Object.assign(a, { focusIdx: m.idx, currentPos: m.idx, optionIdxs: ks, _dangerSet: new Set([m.idx, ...ks]) }); Object.assign(a.cam, { cx: m.x, cy: m.y, vw: a.graphW * far }); a.camTarget = { ...a.cam }; step(90, "caught");
    Object.assign(a, { optionIdxs: [], _dangerSet: null }); step(42, "out of it"); at(a, h); a.camTarget = { ...a.cam }; step(90, "the next place");
    const rest = a.nodes.filter((q) => [all[0], all.at(-1)].every(([, v]) => v[q.idx] < 0.2) && ![m.idx, m.pi, ...ks, ...ks.map((k) => a.nodes[k].pi)].includes(q.idx) && !a.adj[m.idx].includes(q.idx) && !a.adj[m.pi].includes(q.idx)); assert.ok(rest.length > 1000, "premise: balls that are the rest all along: " + rest.length);
    assert.ok(all.filter(([on]) => on === "caught").at(-1)[1][rest[0].idx] > 0.28, "premise: the catch's own light");
    for (const [on, v] of all) { const hi = Math.max(...rest.map((q) => v[q.idx])), lo = Math.min(...rest.map((q) => v[q.idx])); assert.ok(hi < 0.32, `${size}, the map ${far} wide, ${on}: the rest lights up to ${hi.toFixed(2)}`); assert.ok(lo > 0.12, `${size}, the map ${far} wide, ${on}: the rest goes out, ${lo.toFixed(2)}`); if (on === "out of it") assert.ok(ks.every((k) => v[k] > 0.98), `${on}: the ways out stay full`); }
    // ...and a round that ends there shows the whole map
    Object.assign(a, { focusIdx: m.idx, currentPos: m.idx, optionIdxs: ks, _dangerSet: new Set([m.idx, ...ks]) }); step(30, ""); Object.assign(a, { _dangerSet: null, endZoom: 1, camTarget: { cx: a.gcx, cy: a.gcy, vw: a.graphW * 1.55 } }); Object.assign(a.cam, a.camTarget); step(120, ""); assert.ok(a._dims.K.every((v) => v === 1), "the round's end");
  }
});
test("CAUGHT, the place stands clear of the line that says so: it is written over the map for as long as the catch lasts, and any other place's line goes", () => {
  // (the free map and the line as the page has them in a catch: the line's box 86 % of a phone, 128 px less at most, 540 px on a computer; the cards with their question over them)
  for (const [W, H, b, foot] of [[320, 568, 152, 67], [375, 553, 152, 67], [390, 691, 152, 67], [1166, 790, 276, 71], [1440, 900, 386, 71]]) for (const frame of ["nogi", "gi"]) {
    const a = stand([W, H], frame), w = W < 700 ? Math.min(0.86 * W, W - 128) : 540, line = { l: (W - w) / 2, t: 30, r: (W + w) / 2, b: foot }, under = [], room = [], lone = []; let n = 0;
    a._readerBand = () => ({ top: 8, bottom: b, height: b - 8 }); a.b = b; a.over = [...a.over.slice(0, 2), B(W < 700 ? 0 : 60, b, W, H), ...a.over.slice(3), line];
    a._hides = (q) => q !== line;   // (it paints nothing: the frame writes a name across it)
    a.evRef = { current: line.el = {} };
    for (const m of a.nodes.filter((q) => q.ty === "submissions" && /\/Defender$/.test(q.id) && a.rsAllowsIdx(q.idx))) {
      const sub = a.submissionNode(m), file = resolve(HERE, `../source/quartz/static/neural/submission-details/${a.qhash(sub.t)}.json`); let ks = [];
      try { sub.cal.defenses ||= JSON.parse(readFileSync(file, "utf8"))[sub.t].choices; ks = [...new Set(a.submissionDefenses(m).map((e) => e.res))]; } catch { continue; } if (!ks.length) continue;
      a._dangerSet = new Set([m.idx, ...ks]); at(a, m, ks); n++;
      const s = a.W / a.cam.vw, x = (m.x - a.cam.cx) * s + W / 2, y = (a._LY(m) - a.cam.cy) * s + H / 2, r = a._nodeHalfW(m, s, a._nodeK, a._lodK, true) * 1.28, own = a._lastNameBoxes.find((q) => q.w === "position"), on = (q) => q.l < line.r && q.r > line.l && q.t < line.b && q.b > line.t;
      if (!own) { lone.push(m.id); continue; } if (on(own) || on({ l: x - r, r: x + r, t: y - r, b: y + r })) under.push(`${m.id} ${Math.round(own.t)}`); if (y + r > b || x - r < 0 || x + r > W) room.push(m.id);
    }
    if (process.env.PLACE_VIEW_SAY) console.log(`caught, ${W}x${H} ${frame}: ${n} finishes, under the line ${under.length}, out of the free map ${room.length}, no name ${lone.length}: ${under.slice(0, 4).join(" · ")}`);
    assert.ok(n > 100, `premise: the finishes one can be caught in (${n})`); assert.deepEqual([under.slice(0, 6), under.length, room, lone], [[], 0, [], []], `${W}x${H}, ${frame}: under the line that says who is caught, out of the free map, without a name`);
  }
});
test("UNDER A STORY, whose page leaves the map less room, the place a move leads to has the width it will have when the story is gone: the zoom goes in to it once, and at the end the map only shifts", () => {
  for (const size of [[390, 691], [1440, 900]]) {
    const a = stand(size, "nogi"), band = a._readerBand, rect = a._viewRect, low = { top: 68, bottom: 258, height: 190 }, other = []; let told = true;
    a._readerBand = function (...q) { return told ? low : band.apply(this, q); }; a._viewRect = function (o) { return told ? { left: 0, right: a.W, width: a.W, ...low, band: true } : rect.call(this, o); };
    const want = (n) => a.rollCamTarget(a.pairMid(n), false, n.idx), y = (n, t) => (a.pairMid(n).y - t.cy) * a.W / t.vw + a.H / 2;
    for (const n of places(a).filter((_, i) => i % 9 === 0)) {
      Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, optionIdxs: deals(a, n) }); a._afterStory = (frame) => { told = false; try { return frame(); } finally { told = true; } };
      const there = want(n); assert.ok(y(n, there) > low.top && y(n, there) < low.bottom, `${say(n)}: in the strip the story leaves, ${y(n, there).toFixed(0)}`);
      told = false; a._afterStory = null; const then = want(n); told = true; if (Math.abs(there.vw / then.vw - 1) > 1e-6) other.push(`${say(n)} ${(there.vw / a.graphW).toFixed(3)}, then ${(then.vw / a.graphW).toFixed(3)}`);
    }
    assert.deepEqual(other, [], `${size}: another width when the story is gone`); a._afterStory = null;
  }
});
test("A FILE THAT COMES LATE takes nothing away: names, marks and strengths are what they were until the next place, or until a hand moves the map", async () => {
  const { installEdgeLine } = await import(pathToFileURL(process.env.EDGE_LINE_FILE ? resolve(process.env.EDGE_LINE_FILE) : resolve(HERE, "../neural/src/edge-line.src.js")));
  for (const hand of [0, 1]) for (const edgeFirst of [0, 1]) {
    const a = stand([1440, 900], "nogi", false); a._readerEl = { contains: (e) => e === "card" }; const over = a.over; a._nameBlocks = () => ({ blocks: over.map((b, i) => i < 2 ? b : { ...b, el: "card" }), l: 0, r: a.W, b: a.H, v: "" }); a.small = [];
    const n = slug(a, "side-control/top"), marks = () => new Set((a._pins || new Map()).values()).size, full = () => !a._dims || a._dims.K.every((v) => v === 1); at(a, n); a.camTarget = { ...a.rollCamTarget(a.pairMid(n), false, n.idx) };
    if (edgeFirst) { installEdgeLine(a); frames(a); } const was = marks(), names = [...(a._lastOptLabels || [])]; installPlaceView(a); if (!edgeFirst) installEdgeLine(a); frames(a);
    assert.ok(marks() > 2 && (!edgeFirst || marks() === was), `the marks stand: ${was}, ${marks()}`); assert.ok(full(), "the map is as light as it was"); if (edgeFirst) assert.deepEqual([...(a._lastOptLabels || [])], names, "the names"); assert.ok(a._lastOptLabels?.length > 0, "premise: names");
    if (hand) { a._mapHand = 1; frames(a); assert.ok(!full() && marks() > 2, "a hand: dim, and marked"); } else { at(a, slug(a, PLACE)); frames(a); assert.ok(!full() && marks() === 0, "the next place"); }
  }
});
test("ITS OWN WORDS: what this file writes on the app nobody else there writes. (Its table once had the name of the app's own count of quiet frames, `_calm`: the app set it to 0, every picture threw, and the map was empty)", () => {
  const file = readFileSync(process.env.PLACE_VIEW_FILE ? resolve(process.env.PLACE_VIEW_FILE) : resolve(HERE, "../neural/src/place-view.src.js"), "utf8"), words = [...new Set([...file.matchAll(/\bapp\.(\w+) = /g)].map((m) => m[1]))];
  // shared on purpose: a hand has moved the map (the app sets it), the context that measures (whoever comes first makes it), the hand's moves (lent for one question)
  const shared = ["_mapHand", "_measCtx", "optionIdxs"], own = words.filter((w) => !shared.includes(w)); assert.ok(own.length >= 5 && shared.every((w) => words.includes(w)), "premise: " + words);
  assert.deepEqual(own.filter((w) => new RegExp(`this\\.${w}\\s*(=[^=]|\\+\\+|--|[-+*/|&?]{1,2}=)|(\\+\\+|--)this\\.${w}\\b`).test(src)), []);
});
