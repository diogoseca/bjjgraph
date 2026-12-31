// ONE LINE OF MARKS ALONG EVERY EDGE OF THE MAP (EDGE1, v1.428.0; only the ways out since v1.434.1): a move you can make from here whose dot
// is out of sight stands on the edge its line leaves by; dots that would touch are one number (edge-line.src.js, a file that comes after the first hand and hangs
// itself on the app; `_edge` and `pin` in app.src.jsx are its places in a frame). The real wire through the real
// ingest and the real `draw()`, on a recording context: what is held to the rule is what the frame DREW, at rest and in every frame of
// a drag and of a zoom. In the page itself, under a real hand: e2e/journeys/edge-line.spec.ts.
//
// MUTANTS of the source, each run through EDGE_LINE_APP or EDGE_LINE_FILE after a neutral control that stayed green, 24 Dec 2026; all 80 RED (seven of them on 25 Dec):
//   where: the nearest edge wrong · the cards' top no edge · the drawer's edge taken as the screen's, or as the eased one · an edge kept under
//     a page scrolled over the map · the index taken for a card · a control, a corner button or the place's name not kept clear, or the
//     name on its usual side alone
//   what: kinds in one number · every move called yours, or every listed one · your likeliest lost in a number · a number led by any of its dots · its count
//     off by one · its dots drawn under it · a line for each of its dots · a base line to a held dot · rings on a mark (your moves, a lit
//     set, a session) · a mark as big as its dot, or drawn so
//   when: held while a move travels, over a film, or while the opening flies · at once under a hand · sliding under reduced motion, or by the
//     frame · not packed again on the way, or in the order they are in · no frames asked for on the way, or for ever
//   names and light: a move's name over a mark · a mark reported as a name · the numbers over the light · the light at the marks, or nothing
//     lent after it · the lights on a way as many as before, under a control, dealt anew by a drag, out and in swapped, to the true place ·
//     a number's arrowheads after the light to its strongest dot alone
//   (v1.434.1: the ways in and their numbers are gone, and with them the mutants of the two kinds in one number, of the floor under a number's line
//   and of the way its lights run. New, each RED on 28 Dec: a mark for every linked dot, for a listed move without a card, for the places a move is
//   played from · a number's line as strong as its strongest move alone · over a dot in the gap above the cards · beside the question's row)
//   the graph: places not given back, nor after a frame that threw, nor size and strength · the stand-in of a held dot left behind, or
//     made with the dot as its prototype · the press picks at the true place
//   the boxes over the map: kept until the next frame · measured twice a frame
//   the hover: a hovered place's lines to the marks, or from the ground · the way to a star on the left lost, or its orb not told
//   the press: a number lights as a dot · its edge given to a dot lying under it · the second tap goes on · a number shuts the drawer ·
//     where it was: forgotten, or kept only when it showed more map · the half second for ever, on the map's clock, or anywhere on the map ·
//     a control under the finger hears the second tap, gets its click, or loses a key's or its own next one · a link there is followed ·
//     asked before the map is there · past the wheel's limit · not twice the map · away from its dots · not held
//   the page scrolled (v1.437.1, all 21 RED on 30 Dec after a clean control): the edges, or the names' places, read from the cards as they are now · the hand's ✕ left behind ·
//     the index taken where it is · the boxes of the first scrolled frame kept · asked before the map is there · a name under a card not let go, or its star kept, or only
//     the line of it that is covered let go · the heading over the moves, or the index, covering nothing, or the heading from the very top of its row · a name let go under the empty part of a row · at once, or at once
//     after a sleep, or slowly under reduced motion · the map not kept awake for it, or for ever · the pointer's name, or a played move's, asking the page at its top · a number let go as a name is
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIRE = JSON.parse(readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8"));
const src = readFileSync(process.env.EDGE_LINE_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
const { installEdgeLine } = await import(pathToFileURL(process.env.EDGE_LINE_FILE ? resolve(process.env.EDGE_LINE_FILE) : resolve(HERE, "../neural/src/edge-line.src.js")));
globalThis.cancelAnimationFrame ??= () => {};

/** a context that keeps, in order, what was stroked, filled and written; paths in the units they were given in */
function recorder(log) {
  let path = [];
  return new Proxy({ globalAlpha: 1 }, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === "beginPath") return () => { path = []; };
      if (key === "moveTo" || key === "lineTo") return (x, y) => { path.push([x, y]); };
      if (key === "arc") return (x, y, r) => { path.push([x, y, r]); };
      if (key === "fill" || key === "stroke") return () => { log.push({ op: key, path: path.slice(), style: t[key + "Style"], width: t.lineWidth }); };
      if (key === "fillText") return (s, x, y) => { log.push({ op: "text", s: String(s), x, y, a: t.globalAlpha }); };
      if (key === "measureText") return (s) => ({ width: String(s).length * 6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(s).length * 6, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3, fontBoundingBoxAscent: 9, fontBoundingBoxDescent: 3 });
      if (key === "createLinearGradient") return (...ends) => ({ ends, stops: [], addColorStop(_at, c) { this.stops.push(+/,\s*([\d.e-]+)\)$/.exec(c)[1]); } });
      if (key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, key, v) { t[key] = v; return true; },
  });
}
/** a context that measures and keeps nothing: for the long runs, which read the marks and not the ink */
const blank = () => { const no = () => {}, g = { addColorStop: no }, known = { globalAlpha: 1, createLinearGradient: () => g, createRadialGradient: () => g, measureText: (s) => ({ width: s.length * 6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: s.length * 6, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3, fontBoundingBoxAscent: 9, fontBoundingBoxDescent: 3 }) }; return new Proxy(known, { get: (t, k) => (k in t ? t[k] : no), set: (t, k, v) => { t[k] = v; return true; } }); };
const B = (l, t, r, b) => ({ l, t, r, b });
// the page over the map as measured at a place's page: the cards (one under the other, down past the foot), two corner buttons, the player
const SCREENS = {
  "390x631": [390, 631, [B(12, 266, 378, 490), B(11, 497, 369, 523), B(12, 539, 378, 763)]],
  "390x691": [390, 691, [B(12, 296, 378, 520), B(11, 527, 369, 553), B(12, 569, 378, 793)]],
  "1280x800": [1280, 800, [B(360, 330, 930, 560), B(360, 575, 930, 1200)]],
};
// three places whose hand is large: most of its moves are out of sight, some of them in numbers, some alone
const PLACES = [["side-control", "top"], ["closed-guard", "bottom"], ["half-guard", "top"]];

let GRAPH = null;   // the wire ingested once: every stand below has its own app on the same nodes (a frame gives their places back: tested)
function stand(slug, role, size, more = () => {}, install = installEdgeLine) {
  const [W, H, cards] = typeof size === "string" ? SCREENS[size] : size, a = new Component({}), map = [], first = !GRAPH;
  Object.assign(a, GRAPH || {}, { W, H, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => !!a.calm, requestFrame() {} });
  a._hides = () => true;
  a.small = [B(10, 10, 44, 44), B(W - 44, 10, W - 10, 44)]; a.cards = cards; a.pane = 0;
  // (the boxes as the app gives them: each with its element, the cards' inside the reader's; `l` eased, as the names read it)
  a._readerEl = { contains: (e) => e === "card" };
  a._nameBlocks = () => ({ blocks: [...a.small.map((b) => ({ el: "corner", ...b })), ...(a.over || []), ...a.cards.map((b) => ({ ...b, el: "card", cv: { left: 0, top: 0 } }))], l: a._paneLayout().left, r: W, b: H, v: "" });
  if (first) { a.ingest(structuredClone(WIRE)); GRAPH = Object.fromEntries(["nodes", "links", "adj", "_edgeW", "_maxW", "graphW", "graphR", "gcx", "gcy", "_hasGround", "_giMode", "_rsOk", "_rsFrame"].filter((k) => k in a).map((k) => [k, a[k]])); }
  const n = a.nodes.find((q) => q.ty === "positions" && q.role === role && String(q.posId).toLowerCase() === slug); assert.ok(n, "premise: the place is in the wire");
  Object.assign(a, { ctx: recorder(map), dpr: 1, alpha: 1, now: 10, startTime: 0, focusIdx: n.idx, currentPos: n.idx, playerRole: "top", paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [], _mdt: 1 / 60 });
  const vw = a.graphW * a.ROLL_ZOOM, band = cards.length ? cards[0].t : H;
  a.cam = { cx: n.x, cy: n.y + (H - band) / 2 * vw / W, vw };   // the place in the middle of the band over the cards, as the app frames it
  more(a, n); install(a);
  const f = { a, n, W, H, map, frame(dt = 1 / 60) { a._mdt = dt; a.now += dt; map.length = 0; a.draw(); return read(f); }, rest() { let r; for (let i = 0; i < 90; i++) r = f.frame(); return r; } };
  return f;
}
/** the drawer open beside the map: 360 px of the screen at once, the app's own measure of it (`_paneLayout`) eased, `u` of the way there */
const drawer = (a, u) => { a.pane = a._paneWidth = 360; a.deckShown = true; a.uiShift = u; };
/** the marks of the last frame as drawn, and every linked dot by where it truly is */
function read(f) {
  const { a, n, W, H } = f, sc = W / a.cam.vw, px = (q) => [(q.x - a.cam.cx) * sc + W / 2, (a._LY(q) - a.cam.cy) * sc + H / 2], rs = a._rulesetMask();
  const linked = [...new Set(a.adj[n.idx])].filter((k) => rs[k] && k !== n.pi).map((k) => a.nodes[k]);
  const marks = [...new Set((a._pins || new Map()).values())].map((m) => {
    const s = String(m.of.length), q = a.nodes[m.k], d = Math.min(q.r * a._nodeK * sc, 24 / 1.24) * (q.ty === "submissions" ? 1.242 : q.ty === "positions" ? 1 : 1.18);   // (never bigger than 24 px: tested below)
    const [w, h] = m.of.length < 2 ? [d, d] : [Math.max(24, 7 * s.length + 14) / 2, 10];
    return { ...m, m, v: !m.e.i, c: m.e.c, id: m.e.id, count: m.of.length, box: B(m.x - w, m.y - h, m.x + w, m.y + h) };
  });
  return { marks, linked, px, me: px(n) };
}
const hit = (p, q, m = 0) => p.l < q.r - m && q.l < p.r - m && p.t < q.b - m && q.t < p.b - m;
/** two marks touch: a number is its box, a mark of one is round */
const touch = (m, q) => { const R = (z) => (z.box.r - z.box.l) / 2, [one, two] = m.count < 2 ? [m, q] : [q, m]; if (one.count > 1) return hit(m.box, q.box); if (two.count < 2) return Math.hypot(m.x - q.x, m.y - q.y) < R(m) + R(q);
  const b = two.box; return Math.hypot(one.x - Math.max(b.l, Math.min(b.r, one.x)), one.y - Math.max(b.t, Math.min(b.b, one.y))) < R(one); };
/** what the player sees of the map: the screen without the pane and without the cards, which are ONE box down to the foot */
function region(f) {
  const { a, W, H } = f, c = a.cards; let x = a.pane, y = W, t = H;
  if (c.length) { x = Math.min(...c.map((b) => b.l)); y = Math.max(...c.map((b) => b.r)); t = Math.min(...c.map((b) => b.t)) - 11; if (x - a.pane < 60) x = a.pane; if (W - y < 60) y = W; }
  const seen = (X, Y) => X >= a.pane && X <= W && Y >= 0 && Y <= (X > x && X < y ? t : H);
  return { seen, x, y, t: Math.max(0, t), lines: { v: [a.pane, W, x, y], h: [0, H, Math.max(0, t)] } };
}
/** the ways out of the place, which alone have marks: the moves its hand deals; of a move, where it can lead, by the wire's own shares (a place it is
 *  played from and led back to is a way in) */
const outs = (f) => { const { a, n } = f, w = (x, y) => a._edgeW.get(x * a.nodes.length + y) > 0; return new Set(n.ty === "positions" ? a.optionsFor(n.idx, n.role).map((o) => o.idx) : a.adj[n.idx].filter((k) => w(n.idx, k) && !w(k, n.idx))); };
/** THE RULE, on one frame: every fault it finds, in words */
function faults(f, r) {
  const { a } = f, g = region(f), out = [], mine = f.mine ||= outs(f), hidden = r.linked.filter((n) => mine.has(n.idx) && !g.seen(...r.px(n))), held = new Set(r.marks.flatMap((m) => m.of.map((q) => q.k)));
  if (!r.marks.length) return hidden.length ? ["no mark at all"] : [];
  if ([...held].some((k) => !mine.has(k))) out.push("a mark for what is no way out");
  const said = r.marks.reduce((s, m) => s + m.count, 0); if (said !== hidden.length || hidden.some((n) => !held.has(n.idx))) out.push(`the marks stand for ${said} of ${hidden.length}`);
  r.marks.forEach((m, i) => {
    if (!(m.v ? g.lines.v : g.lines.h).some((c) => Math.abs(m.c - c) < 0.01)) out.push(`a mark on no edge (${m.v ? "x" : "y"} ${m.c})`);
    const on = m.count > 1 ? (m.v ? Math.abs(m.x - m.c) - (m.box.r - m.box.l) / 2 : Math.abs(m.y - m.c) - (m.c === g.t && g.t < f.H ? 0 : 10)) : (m.v ? m.x : m.y) - m.c;
    if (Math.abs(on) > 0.01) out.push(`a mark off its line by ${on.toFixed(2)}`);
    for (const q of r.marks.slice(i + 1)) if (touch(m, q)) out.push(`two marks touch: ${[m, q].map((z) => Object.values(z.box).map(Math.round)).join(" / ")}`);
    for (const b of a.small) if (hit(m.box, b)) out.push("a mark on a button");
    if (m.count > 1) for (const b of a.cards) if (hit(m.box, b, 0.6)) out.push("a number under a card");
    // (in the frame a name comes back onto the screen with its place, nobody knows its box yet: as since v1.428.0)
    const c = a._lastPosCand; if (c?.at && f.named && hit(m.box, c[c.at])) out.push("a mark on the place's own name");
    for (const b of a._lastNameBoxes || []) if (b.w !== "star" && hit(m.box, b)) out.push(`a mark on a name (${b.w})`);
    for (const n of r.linked) { const [x, y] = r.px(n); if (!held.has(n.idx) && x > m.box.l && x < m.box.r && y > m.box.t && y < m.box.b && x > a.pane && x < f.W && y > 0 && y < f.H && !a.cards.some((b) => x > b.l && x < b.r && y > b.t)) out.push("a mark over a dot that is on the screen"); }
  });
  f.named = !!a._lastPosCand?.at;
  return out;
}
const tally = (all) => Object.entries(all.reduce((m, s) => ((m[s.replace(/-?\d+(\.\d+)?/g, "#")] ??= [0, s])[0]++, m), {})).map(([, [n, s]]) => `${n}x ${s}`);

for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
  test(`${size}, ${slug} ${role}: at rest one line of marks on each edge, every move out of sight counted once, nothing else`, () => {
    const f = stand(slug, role, size), r = f.rest();
    assert.ok(r.marks.length > 2 && r.marks.some((m) => m.count > 1), "premise: dots are out of sight here, and some share a number");
    assert.deepEqual(tally(faults(f, r)), []);
  });
  test(`${size}, ${slug} ${role}: the same in every frame of a drag and of a zoom`, () => {
    const f = stand(slug, role, size), { a } = f, home = { ...a.cam }, bad = []; f.rest(); let moved = 0, seen = 0;
    for (let i = 0; i < 160; i++) { const u = i / 160 * 6.283, k = f.W / a.cam.vw; a.cam.cx += Math.cos(u) * (f.W < 500 ? 13 : 30) / k; a.cam.cy += Math.sin(2 * u) * 5 / k; const r = f.frame(); seen += r.marks.length; moved = Math.max(moved, Math.abs(a.cam.cx - home.cx) * k); bad.push(...faults(f, r)); }
    a.cam = { ...home }; f.rest();
    for (let i = 0; i < 120; i++) { a.cam.vw = home.vw * Math.exp(0.9 * Math.sin(i / 19)); const r = f.frame(); seen += r.marks.length; bad.push(...faults(f, r)); }
    assert.ok(moved > 200 && seen > 500, `premise: the hand carried the map ${moved.toFixed(0)} px and ${seen} marks were read`);
    assert.deepEqual(tally(bad), []);
  });
}

test("a dot on the visible map is where it is, and only a dot out of sight is held", () => {
  const f = stand("rubber-guard", "bottom", "1280x800"), r = f.rest(), g = region(f), shown = r.linked.filter((n) => g.seen(...r.px(n)));
  assert.ok(shown.length > 2, "premise: linked dots are on the screen");
  assert.deepEqual(shown.filter((n) => f.a._pins.has(n.idx)).map((n) => n.t), []);
});
test("your likeliest move there keeps a dot of its own", () => {
  let looked = 0;   // (Rubber Guard, bottom, on a phone: every move its hand deals is on the screen)
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of [...PLACES, ["closed-guard", "bottom"], ["half-guard", "top"]]) {
    const f = stand(slug, role, size), r = f.rest(), lines = new Map(); for (const m of r.marks) for (const q of m.of) { const k = `${m.v} ${m.c} ${m.id}`, b = lines.get(k); if (!b || q.w > b.w) lines.set(k, { w: q.w, count: m.count }); }
    looked += lines.size;
    for (const [k, b] of lines) assert.equal(b.count, 1, `${size} ${slug}: on the line ${k} the likeliest move shares a number`);
  }
  assert.ok(looked > 25, `premise: ${looked} lines hold moves of yours`);
});
test("only a move the hand deals has a mark, on every edge: none for a way in, nor for a listed move without a card", () => {
  // (Triangle Escape Position, bottom: five moves listed, one card. The wire's own shares say what is listed, the hand what is dealt. Until v1.434.1 the two
  // others had a number too, outlined: read as moves you can make, and in the way of those)
  let dealt = 0, listed = 0, into = 0; const bad = [];
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of [...PLACES, ["triangle-escape-position", "bottom"], ["mount", "bottom"], ["back-control", "bottom"]]) {
    const f = stand(slug, role, size), { a, n } = f, hand = new Set(a.optionsFor(n.idx, role).map((o) => o.idx)); f.a.cam.vw /= 2.5; const r = f.rest(), g = region(f); assert.ok(hand.size, `premise: ${slug} has a hand`);
    for (const q of r.linked.filter((q) => !g.seen(...r.px(q)))) { const card = hand.has(q.idx), share = a._edgeW.get(n.idx * a.nodes.length + q.idx) > 0; if (card) dealt++; else if (share) listed++; else into++;
      if (a._pins.has(q.idx) !== card) bad.push(`${size} ${slug}: ${q.t}, ${card ? "a card, without a mark" : share ? "listed without a card, and a mark" : "no move from here, and a mark"}`); }
  }
  assert.ok(dealt > 60 && listed > 20 && into > 500, `premise: ${dealt} dealt, ${listed} listed without a card and ${into} others are out of sight`); assert.deepEqual(tally(bad), []);
});
test("a way in keeps its line to its own dot off the screen, its strength and its lights, as in a map without marks", () => {
  let into = 0; const bad = [];
  // (Rubber Guard, bottom: on a phone every move of its hand is on the screen, so nothing at all is held there)
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of [...PLACES, ["rubber-guard", "bottom"], ["mount", "bottom"]]) {
    const [f, g] = [installEdgeLine, () => {}].map((install) => stand(slug, role, size, undefined, install)), mine = outs(f), see = region(f), r = f.rest(); g.rest();
    const said = (z) => { const { a } = z, ends = z.map.filter((d) => d.op === "stroke" && d.style?.ends); return (q) => { const L = ends.find((d) => Math.hypot(d.path[1][0] - q.x, d.path[1][1] - a._LY(q)) < 1e-6), w = a._ways.find((w) => w.n.idx === q.idx); return JSON.stringify([L && [L.width, L.style.stops], w && [w.x, w.y, w.k, w.r]]); }; }, [one, two] = [said(f), said(g)];
    for (const q of r.linked.filter((q) => !mine.has(q.idx) && !see.seen(...r.px(q)))) { into++; if (one(q) !== two(q) || !one(q).startsWith("[[")) bad.push(`${size} ${slug}: ${q.t}: ${one(q)}, without marks ${two(q)}`); }
  }
  assert.ok(into > 500, `premise: ${into} of them out of sight`); assert.deepEqual(tally(bad), []);
});
test("on a move's own page the marks are for where it leads, and for no place it is played from", () => {
  let held = 0, from = 0, pages = 0; const bad = [];
  for (const size of Object.keys(SCREENS)) {
    const f = stand("side-control", "top", size, (a) => { a.ctx = blank(); }), { a } = f, moves = a.nodes.filter((q) => q.ty !== "positions" && a._rulesetMask()[q.idx] && a.adj[q.idx].length > 3).filter((_, i) => i % 40 === 0);
    for (const n of moves) { Object.assign(a, { focusIdx: n.idx }); f.n = n; f.mine = null; a.cam = { ...a.cam, cx: n.x, cy: n.y + (f.H - a.cards[0].t) / 2 * a.cam.vw / f.W }; for (let i = 0; i < 6; i++) f.frame(0.4); const r = f.frame(0.4), see = region(f); pages++;
      held += a._pins.size; from += r.linked.filter((q) => !outs(f).has(q.idx) && !see.seen(...r.px(q))).length; bad.push(...faults(f, r).map((s) => `${size} ${n.t}: ${s}`)); }
  }
  assert.ok(pages > 60 && held > 30 && from > 20, `premise: ${pages} pages, ${held} landings held, ${from} others out of sight`); assert.deepEqual(tally(bad), []);
});
test("the graph's own places are given back, also after a frame that failed", () => {
  const f = stand("side-control", "top", "390x631"), { a } = f, at = () => a.nodes.map((n) => [n.x, n.y, n.r, n.rep, n.rSite, n.pin || 0, n.was || 0]), was = at(); f.rest();
  assert.ok(a._pins.size > 10, `premise: ${a._pins.size} dots are held`); assert.deepEqual(at(), was);
  const draw = a._drawLight; a._drawLight = () => { throw Error("a frame that fails"); }; assert.throws(() => f.frame(), /a frame that fails/); a._drawLight = draw; f.frame();
  assert.deepEqual(at(), was);
});
test("each mark has one line from the place, and no line runs on past it to where its dots are", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), { a, n } = f, me = [n.x, a._LY(n)], same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
  const lit = f.map.filter((d) => d.op === "stroke" && d.style?.ends).map((d) => d.path[1]), world = (m) => [(m.x - f.W / 2) * a.cam.vw / f.W + a.cam.cx, (m.y - f.H / 2) * a.cam.vw / f.W + a.cam.cy];
  for (const m of r.marks) assert.equal(lit.filter((p) => same(p, world(m))).length, 1, "a line to every mark, once");
  const far = r.linked.filter((q) => a._pins.has(q.idx)).map((q) => [q.x, a._LY(q)]);
  const base = f.map.find((d) => d.op === "stroke" && d.path.length > 2000), pairs = []; for (let i = 0; i < base.path.length; i += 2) pairs.push([base.path[i], base.path[i + 1]]);
  assert.ok(pairs.length > 1000, "premise: the map's own lines are drawn");
  assert.equal(pairs.filter(([p, q]) => same(p, me) && far.some((z) => same(z, q)) || same(q, me) && far.some((z) => same(z, p))).length, 0, "a base line from the place to a held dot");
  assert.equal(a._ways.length, new Set(a._ways.map((w) => w.n.idx)).size); assert.ok(a._ways.every((w) => !a._pins.has(w.n.idx) || a._pins.get(w.n.idx).k === w.n.idx), "the lights run to a number once");
});
test("after a landing a number's arrowheads wait for the last light on its line, whichever of its dots that light runs to", () => {
  // (a landing sends each move of the hand a light of its own, up to 0.2 s apart; those to the dots of one number run along one line)
  const lights = [], f = stand("side-control", "top", "390x631", (a) => { a._wayG = recorder(lights); }), { a, n } = f; f.rest(); a.now = 20; a.startLandRipple(n.idx, a.optionsFor(n.idx, "top").map((o) => o.idx));
  let under = 0, whole = 0;
  for (let t = 0; t < 1.05; t += 0.02) {
    a.now = 20 + t; lights.length = f.map.length = 0; a.draw(); const fills = lights.filter((d) => d.op === "fill"); assert.equal(fills.length, a._ways.length);
    a._ways.forEach((w, i) => { const m = a._pins.get(w.n.idx); if (!m?.of[1] || !fills[i].path.length) return; const ink = +/,\s*([\d.e-]+)\)$/.exec(fills[i].style)[1], on = a.ripples.filter((r) => m.of.some((q) => q.k === r.b));
      assert.ok(on.length === m.of.length, "premise: a light to each of its dots"); const run = on.filter((r) => a.now < r.t0 + r.dur - 1e-9).length;
      if (run && t > 0.6) under++; if (run) assert.equal(ink, 0, `${run} of ${on.length} lights on the line of ${m.of.length} at ${t.toFixed(2)} s, and arrowheads`); else if (t > 1.01 && ink > 0.3) whole++; });
  }
  assert.ok(under > 2 && whole, `premise: read with a light still under way after 0.6 s (${under}), and whole in the end (${whole})`);
});
test("a number's line stands for all its moves: their shares together, whichever of them it runs to, and lights that run out along it", () => {
  // (the strength is the line's own: its width in px and the ink at its two ends, against a line's law of one share in the likeliest's, `rel`)
  const WIDE = [1440, 900, [B(277, 420, 1244, 640), B(277, 650, 1244, 1200)]]; let seen = 0, more = 0; const bad = [];
  for (const size of [WIDE, "390x691", "1280x800"]) for (const [slug, role] of [...PLACES, ["mount", "top"], ["standing-position", "top"], ["closed-guard", "top"], ["back-control", "bottom"]]) {
    const f = stand(slug, role, size), { a, n } = f, r = f.rest(), hand = a._plays(n.idx), where = `${f.W} ${slug}`;
    for (const m of r.marks.filter((q) => q.count > 1)) {
      const x = (m.x - f.W / 2) * a.cam.vw / f.W + a.cam.cx, y = (m.y - f.H / 2) * a.cam.vw / f.W + a.cam.cy, d = f.map.find((d) => d.op === "stroke" && d.style?.ends && Math.hypot(d.path[1][0] - x, d.path[1][1] - y) < 1e-6), own = m.of.map((q) => hand.get(q.k) / hand.top);
      const rel = Math.min(1, own.reduce((t, v) => t + v, 0)), w = a._ways.find((q) => q.n.idx === m.k); seen++; if (rel > Math.max(...own) + 0.02) more++;
      if (!d || Math.abs(d.width * f.W / a.cam.vw - (0.8 + 1.4 * rel)) > 1e-6 || Math.abs(d.style.stops[1] - (0.10 + 0.28 * rel)) > 1e-3) bad.push(`${where}: the line of ${m.count} is ${d && (d.width * f.W / a.cam.vw).toFixed(2)} px, its moves ${rel.toFixed(2)}`);
      if (w?.k !== 1 || Math.abs(w.r - Math.sqrt(rel)) > 1e-9) bad.push(`${where}: the lights of ${m.count} run ${w ? `${w.k}, ${w.r.toFixed(2)} busy` : "nowhere"}`);
    }
  }
  assert.ok(seen > 12 && more > 8, `premise: ${seen} numbers, ${more} of them stronger than their strongest move`); assert.deepEqual(tally(bad), []);
});
test("the place's own name is written where it is without the marks, in every frame of a drag and of a zoom", () => {
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const [f, g] = [installEdgeLine, () => {}].map((install) => stand(slug, role, size, undefined, install)), bad = []; f.rest(); g.rest();
    let held = 0, both = new Set(); const same = (what) => { f.frame(); g.map.length = 0; g.a.now = f.a.now; g.a.draw(); held += f.a._pins.size; const [p, q] = [f, g].map((z) => z.a._lastPosCand?.at); both.add(q); if (p !== q) bad.push(`${what}: ${p}, without ${q}`); };
    const home = { ...f.a.cam };
    for (let i = 0; i < 160; i++) { const u = i / 160 * 6.283, k = f.W / home.vw; for (const { a } of [f, g]) { a.cam.cx += Math.cos(u) * (f.W < 500 ? 13 : 30) / k; a.cam.cy += Math.sin(2 * u) * 5 / k; } same("drag " + i); }
    for (const { a } of [f, g]) a.cam = { ...home };
    for (let i = 0; i < 120; i++) { for (const { a } of [f, g]) a.cam.vw = home.vw * Math.exp(0.9 * Math.sin(i / 19)); same("zoom " + i); }
    assert.ok(held > 1000 && both.size > 1, "premise: dots are held, and the name changes sides under the hand"); assert.deepEqual(bad, [], `${size} ${slug}`);
  }
});
test("the numbers are written, each on its own mark", () => {
  const f = stand("side-control", "top", "390x691"), r = f.rest(); assert.ok(r.marks.some((m) => m.count > 9), "premise: numbers here"); const said = f.map.filter((d) => d.op === "text" && /^\d+$/.test(d.s));
  assert.deepEqual(said.map((d) => +d.s).sort((p, q) => p - q), r.marks.filter((m) => m.count > 1).map((m) => m.count).sort((p, q) => p - q));
  for (const d of said) assert.ok(r.marks.some((m) => m.count === +d.s && Math.abs(m.x - d.x) < 1 && Math.abs(m.y - d.y) < 6), `${d.s} stands on its mark`);
});
test("a number is drawn alone: none of its dots under it; a mark of one is its dot", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), k = f.a.cam.vw / f.W, world = (m) => [(m.x - f.W / 2) * k + f.a.cam.cx, (m.y - f.H / 2) * k + f.a.cam.cy];
  const orbs = f.map.filter((d) => d.op === "fill" && d.path.length).map((d) => (d.path[0].length > 2 ? d.path[0] : d.path.reduce((s, q) => [s[0] + q[0] / d.path.length, s[1] + q[1] / d.path.length], [0, 0])));
  assert.ok(r.marks.some((m) => m.count < 2) && r.marks.some((m) => m.count > 1), "premise: both kinds");
  for (const m of r.marks) { const [x, y] = world(m), n = orbs.filter((o) => Math.hypot(o[0] - x, o[1] - y) < 3 * k).length; assert.ok(m.count > 1 ? n === 0 : n > 0, `${m.count} at ${Math.round(m.x)}, ${Math.round(m.y)}: ${n} orbs drawn there`); }
});
test("a mark stands where the line of what it stands for leaves the map, and speaks for the strongest of them", () => {
  let looked = 0;
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const f = stand(slug, role, size), r = f.rest(), g = region(f), { a, n } = f, w = (k) => a._way(n.idx, k);
    for (const m of r.marks) {
      assert.equal(w(m.k), Math.max(...m.of.map((q) => w(q.k))), `${size} ${slug}: the strongest of ${m.count} leads`);
      // where each line leaves the visible map, by a walk in thousandths (beside the cards of a computer a line may pass under them, come out and leave again)
      const d = Math.min(...m.of.map((q) => {
        const [x, y] = r.px(a.nodes[q.k]), at = (u) => [r.me[0] + (x - r.me[0]) * u, r.me[1] + (y - r.me[1]) * u]; let near = 1e9;
        for (let u = 0; u < 1; u += 1e-3) if (g.seen(...at(u)) && !g.seen(...at(u + 1e-3))) near = Math.min(near, Math.hypot(at(u)[0] - m.x, at(u)[1] - m.y));
        return near; })); looked++;
      assert.ok(d < 125, `${size} ${slug}: ${m.count} at ${Math.round(m.x)}, ${Math.round(m.y)}, ${Math.round(d)} px from where a line of its own leaves`);
    }
  }
  assert.ok(looked > 90, `premise: ${looked} marks looked at`);
});
test("a move's name keeps clear of the marks", () => {
  let names = 0; const bad = [];
  for (const size of Object.keys(SCREENS)) {
    const f = stand("side-control", "top", size, (a) => { a.small = []; }), { a } = f, home = { ...a.cam }, r0 = f.rest();
    for (let i = 0; i < 24; i++) {
      const u = i / 24 * 6.283, k = f.W / home.vw; a.cam = { ...home, cx: home.cx + Math.cos(u) * f.W * 0.28 / k, cy: home.cy + Math.sin(u) * 60 / k }; f.rest();
      const g = region(f); a.optionIdxs = r0.linked.filter((n) => { const q = read(f).px(n); return g.seen(...q); }).slice(0, 8).map((n) => n.idx); const r = f.rest();
      for (const b of a._lastNameBoxes) { if (b.w === "position" || b.w === "star") continue; names++; for (const m of r.marks) if (hit(m.box, b)) bad.push(`${size}, ${i}: ${b.w} on ${m.count}`); }
    }
  }
  assert.ok(names > 60, `premise: ${names} names of moves written`); assert.deepEqual(tally(bad), []);
});
test("a dot held on the edge wears no ring, and one in plain sight wears its own", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), { a } = f, kinds = [["your moves", 2.4, (s) => { a.optionIdxs = s; }], ["a lit set", 2.7, (s) => { a._focusIdxSet = new Set(s); }], ["a session's", 3, (s) => { a._sessionRings = () => new Set(s); }]];
  const held = r.marks.filter((m) => m.count < 2).map((m) => m.k), shown = r.linked.filter((n) => !a._pins.has(n.idx)).map((n) => n.idx); assert.ok(held.length > 2 && shown.length > 2, "premise: dots of both kinds");
  for (const [what, size, wear] of kinds) {
    wear([...held, ...shown]); f.frame();
    const rings = (k) => { const n = a.nodes[k], m = a._pins.get(k), [x, y] = m ? [m.wx, m.wy] : [n.x, a._LY(n)]; return f.map.filter((d) => d.op === "stroke" && d.path.length === 1 && Math.abs(d.path[0][2] - n.r * a._nodeK * size) < 1e-6 && Math.hypot(d.path[0][0] - x, d.path[0][1] - y) < 1e-6).length; };
    assert.deepEqual(held.map(rings), held.map(() => 0), `${what}: on the edge`); assert.ok(shown.some((k) => rings(k) > 0), `${what}: in plain sight`);
    a.optionIdxs = []; a._focusIdxSet = null; a._sessionRings = () => null;
  }
});
test("without its file the map draws as ever: no mark, and a line to every linked dot where it is", () => {
  const f = stand("side-control", "top", "1280x800", undefined, () => {}), r = f.rest(), { a } = f;
  assert.equal(r.marks.length, 0); assert.ok(!f.map.some((d) => d.op === "text" && /^\d+$/.test(d.s)), "no number");
  const lit = f.map.filter((d) => d.op === "stroke" && d.style?.ends).map((d) => d.path[1]), far = r.linked.filter((n) => !region(f).seen(...r.px(n))); assert.ok(far.length > 20, "premise: dots are out of sight");
  assert.deepEqual(far.filter((n) => !lit.some((p) => Math.hypot(p[0] - n.x, p[1] - a._LY(n)) < 1e-6)).map((n) => n.t), []);
});
test("a press on a mark picks its dot; on a number, all it stands for", () => {
  for (const size of ["390x631", "1280x800"]) {
    const f = stand("side-control", "top", size), r = f.rest(), { a } = f; assert.ok(r.marks.some((m) => m.count > 1) && r.marks.some((m) => m.count < 2), "premise: dots and numbers"); a.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
    for (const m of r.marks) { const k = a._pickAt(m.x, m.y)[0]; assert.ok(m.of.some((q) => q.k === k), "the mark under the press"); }
    // the hover says which: a dot lights as a dot does, a number hands itself back and lights nothing
    Object.assign(a, { _graphInputOn: () => true, _pressSelects: () => true, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) } });
    for (const m of r.marks) { const got = a._updateHover({ type: "pointerup", pointerType: "touch", clientX: m.x, clientY: m.y }); if (m.count > 1) { assert.equal(got, m.m); assert.equal(a._hover, null); } else { assert.equal(got ?? null, null); assert.equal(a._hover.idx, m.k); } }
  }
});
test("all of a number takes a press, whatever dot lies under it", () => {
  let looked = 0, under = 0; const bad = [];
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const f = stand(slug, role, size), r = f.rest(), { a } = f, box = { left: 0, top: 0, width: f.W, height: f.H }; a.canvas = { getBoundingClientRect: () => box };
    const free = a.nodes.filter((n) => a._rulesetMask()[n.idx] && !a._pins.has(n.idx)).map((n) => r.px(n));
    for (const m of r.marks.filter((q) => q.count > 1)) for (const [x, y] of [[m.x, m.y], [m.box.l + 1, m.box.t + 1], [m.box.r - 1, m.box.t + 1], [m.box.l + 1, m.box.b - 1], [m.box.r - 1, m.box.b - 1], [m.x, m.box.b - 1], [m.x, m.box.t + 1]]) {
      looked++; if (free.some((p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(m.x - x, m.y - y))) under++;
      if (a._pins.get(a._pickAt(x, y)[0]) !== m.m) bad.push(`${size} ${slug}: ${m.count}`);
    }
  }
  assert.ok(looked > 150 && under > 5, `premise: ${looked} presses, ${under} with another dot nearer than the number's middle`); assert.deepEqual(tally(bad), []);
});
test("a pointer on the bare map, on a dot of its own and on a number: nothing, the dot, the number", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), { a } = f; a.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: f.W, height: f.H }) }; a._starAt = () => null;
  for (const type of ["pointermove", "pointerup"]) {
    const at = (x, y) => { a._hover = null; return a._updateHover({ type, target: a.canvas, clientX: x, clientY: y, pointerType: "mouse" }); };
    let bare = null; for (let x = 40; x < f.W && !bare; x += 30) for (let y = 40; y < 320 && !bare; y += 30) if (a._pickAt(x, y)[0] < 0) bare = [x, y];
    assert.ok(bare, "premise: some of the map is bare"); assert.ok(!at(...bare), "no number there"); assert.equal(a._hover, null);
    const dot = r.marks.find((m) => m.count < 2), num = r.marks.find((m) => m.count > 1);
    assert.ok(!at(dot.x, dot.y)); assert.equal(a._hover.idx, dot.k, "the dot lights as it did"); assert.equal(at(num.x, num.y), num.m); assert.equal(a._hover, null, "a number lights nothing");
  }
});
test("a number pressed: twice as much map, the place still in view, toward the dots it stands for", () => {
  for (const size of Object.keys(SCREENS)) {
    const f = stand("side-control", "top", size), r = f.rest(), { a, n } = f, [, , cards] = SCREENS[size], top = cards[0].t, vw = a.cam.vw, home = { ...a.cam };
    a._viewRect = () => ({ left: 0, right: f.W, width: f.W, top: 16, bottom: top - 12, height: top - 28 }); a.holdCamera = () => { a.held = 1; };
    assert.ok(r.marks.some((m) => m.count > 1), "premise: numbers here");
    for (const m of r.marks.filter((q) => q.count > 1)) {
      a.cam = { ...home }; a.held = 0; a._edgeShow(m.m); const t = a.camTarget, k = f.W / t.vw, X = (q) => (q.x - t.cx) * k + f.W / 2, Y = (q) => (a._LY(q) - t.cy) * k + f.H / 2;
      assert.ok(Math.abs(t.vw / vw - 2) < 1e-9 && a.held, "twice as much map, and the camera held there");
      assert.ok(X(n) > 0 && X(n) < f.W && Y(n) > 0 && Y(n) < top, `${size}: the place is in view (${X(n).toFixed(0)}, ${Y(n).toFixed(0)})`);
      const q = a.nodes[m.k], toward = (X(n) - f.W / 2) * (q.x - n.x) + (Y(n) - (top + 4) / 2) * (a._LY(q) - a._LY(n)); assert.ok(toward < 0, `${size}: the room is on the dots' side`);
    }
  }
});
test("under a hand a mark slides along its line; under reduced motion it is there at once", () => {
  const jump = (calm) => { const f = stand("side-control", "top", "1280x800", (a) => { a.calm = calm; }); f.rest(); f.a.cam.cy += 60 * f.a.cam.vw / f.W; const one = f.frame().marks, end = f.rest().marks;
    return one.filter((m) => { const e = end.find((q) => q.k === m.k && q.id === m.id); return e && Math.hypot(e.x - m.x, e.y - m.y) > 1; }).length; };
  assert.ok(jump(false) > 2, "on its way one frame after the map moved"); assert.equal(jump(true), 0);
});
test("the map asks for frames while a mark slides, and for none once they stand", () => {
  const f = stand("side-control", "top", "1280x800"), why = []; f.a._live = (w) => why.push(w); f.rest(); why.length = 0; f.frame(); assert.ok(!why.includes("edge"), "at rest");
  f.a.cam.cy += 60 * f.a.cam.vw / f.W; f.frame(); assert.ok(why.includes("edge"), "on the way");
});
const T = { path: [0, 1], seg: 0, t: 0, t0: 9, done: false };
for (const [name, set] of [["a move travels", (a) => { a.pulse = { ...T, path: [a.focusIdx, a.adj[a.focusIdx][0]] }; a.headPos = () => ({ x: 0, y: 0, col: { r: 1, g: 1, b: 1 } }); }], ["a film plays", (a) => { a._replay = { }; }], ["the opening flies", (a) => { a._camOpen = { url: 1, idx: a.focusIdx }; }], ["nothing is stood on", (a) => { a.focusIdx = -1; }]])
  test(`while ${name} no dot is held`, () => { const f = stand("side-control", "top", "390x691"); f.rest(); assert.ok(f.a._pins.size, "premise: dots are held before"); set(f.a); f.frame(); assert.equal(f.a._pins.size, 0); });
test("a page that stands over the whole map at its top: no edge, no mark", () => { const f = stand("side-control", "top", "390x691", (a) => { a.cards = [B(12, -40, 378, 900)]; }); f.rest(); assert.equal(f.a._pins.size, 0); });
// ── THE PAGE SCROLLED (v1.437.1): the map is drawn as if it stood at its top ──
/** the page `y` px down: its cards are that much higher in the window, the hand's ✕ with them (on the row, but outside the column; hidden once the row's top is off the window), and the article's index has gone up as far as it goes (to 118), its foot
 *  staying where it was. `at`: what the reader says of the index at rest, its top and its foot */
const scrolled = (a, y) => {
  a._readerEl.scrollTop = y; a._handCloseEl = "close"; const at = a.indexAt; a._reader = at && { indexAt: at }; a._readerTocEl = at ? "index" : null;
  a._nameBlocks = () => { const cv = { left: 0, top: 0 }, t = at && Math.max(118, at[0] - y), blocks = [...a.small.map((b) => ({ el: "corner", ...b, cv })), ...a.cards.map((b) => ({ ...b, t: b.t - y, b: b.b - y, el: "card", cv })), ...(a.cards[0].t + 10 >= y ? [{ ...B(a.cards[0].r - 28, a.cards[0].t + 10 - y, a.cards[0].r - 4, a.cards[0].t + 34 - y), el: "close", cv }] : []), ...(at ? [{ ...B(a.W - 224, t, a.W - 24, Math.min(t + 700, at[1])), el: "index", cv }] : [])]; return { blocks, l: a._paneLayout().left, r: a.W, b: a.H, v: blocks.map((b) => [b.l, b.t, b.r, b.b].join()).join(";") }; };
};
/** the page scrolled on an app the marks' file already hangs on: its own reading of the boxes is taken over the harness's, as in the page */
const slide = (slug, role, size, more = () => {}) => { const f = stand(slug, role, size, (a, n) => { more(a, n); scrolled(a, 0); const boxes = () => read0(a); const read0 = (q) => q.boxes(); a.boxes = a._nameBlocks; a._nameBlocks = boxes; a.to = (y) => { const was = a._nameBlocks; scrolled(a, y); a.boxes = a._nameBlocks; a._nameBlocks = was; }; }); return f; };
const drawn = (f) => { let r; for (let i = 0; i < 12; i++) r = f.frame(0.4); return { marks: r.marks.map((m) => [m.k, m.count, +m.x.toFixed(3), +m.y.toFixed(3)]).sort((p, q) => p[0] - q[0]), text: f.map.filter((d) => d.op === "text").map((d) => [d.s, +d.x.toFixed(3), +d.y.toFixed(3)]).sort() }; };
const TALL = { "390x691": SCREENS["390x691"], "1280x800": SCREENS["1280x800"], "1440x900": null, "1920x1080": null };
const page = (size) => TALL[size] || (([W, H]) => { const l = (W - 902) / 2, top = Math.round(H * 0.45); return [W, H, [B(l, top, l + 902, top + 230), B(l, top + 245, l + 902, H * 4)]]; })(size.split("x").map(Number));
test("the page scrolled: every mark, every number and every name stands as at its top", () => {
  let names = 0, marks = 0; const bad = [];
  for (const size of Object.keys(TALL)) for (const [slug, role] of [...PLACES, ["outside-ashi-garami", "top"]]) {
    const wide = !TALL[size], [W, H, cards] = page(size), f = slide(slug, role, [W, H, cards], (a) => { a.optionIdxs = []; if (wide) a.indexAt = [cards[0].t + 10, H - 12]; }), { a } = f;
    a.optionIdxs = a.optionsFor(f.n.idx, role).map((o) => o.idx); const rest = drawn(f); names += rest.text.length; marks += rest.marks.length;
    for (const y of [1, 40, 150, 400, 900, 5000]) { a.to(y); const now = drawn(f); if (JSON.stringify(now.marks) !== JSON.stringify(rest.marks)) bad.push(`${size} ${slug} at ${y} px: ${now.marks.length} marks for ${rest.marks.length}, or elsewhere`);
      // (none is written anew, and none elsewhere; which are let go, and for what: the next test)
      const more = now.text.filter((t) => !rest.text.some((q) => q.join() === t.join())), gone = rest.text.filter((t) => /^\d+$/.test(t[0]) && !now.text.some((q) => q.join() === t.join()));
      if (more.length) bad.push(`${size} ${slug} at ${y} px: written where it did not stand: ${more[0][0]}`);
      if (gone.length) bad.push(`${size} ${slug} at ${y} px: a number gone: ${gone[0][0]}`); }
  }
  assert.ok(names > 60 && marks > 60, `premise: ${names} texts and ${marks} marks at rest`); assert.deepEqual(bad, []);
});
/** every label of the last frame, whole: the place's name with its role and its star, each move's name; its box, what was written of it, and how much. The page's own boxes where they are now: a card paints
 *  everywhere, the row of moves (`upto`) from 32 px under its top, for its heading stands there, one line from 8 px on, both only as far as its last card; the index writes, and paints nothing */
const labels = (f) => {
  const { a } = f, by = new Map(), text = f.map.filter((d) => d.op === "text" && !/^\d+$/.test(d.s)); for (const q of a._lastNameBoxes) by.set(q.g, [...(by.get(q.g) || []), q]);
  const all = a.boxes().blocks.filter((b) => b.el === "card" || b.el === "index" || b.el === "close"), page = all.flatMap((b) => b.upto ? [{ ...b, t: b.t + 8, r: b.upto }] : [b]), near = (q, m) => page.some((b) => q.l < b.r + m && q.r > b.l - m && q.t < b.b + m && q.b > b.t - m);
  return [...by.values()].map((L) => ({ what: L[0].w, i: L[0].i, cut: L.some((q) => near(q, 0)), close: L.some((q) => near(q, 8)), air: L.some((q) => all.some((b) => b.upto && q.l > b.upto && q.r < b.r && q.t > b.t && q.b < b.b)), said: text.filter((d) => L.some((q) => q.w !== "star" && d.x > q.l - 1 && d.x < q.r + 1 && d.y > q.t - 1 && d.y < q.b + 1)), star: L.find((q) => q.w === "star") }));
};
const shown = (f, l) => [...l.said.map((d) => d.a), ...(l.star ? [f.a.stars.find((q) => q.idx === l.star.i)?.alpha ?? 0] : [])];
const starred = (a) => { a.stars = []; a._syncSeatStars = (S) => { a.stars = S.filter((q) => q.alpha >= 0.15); }; a._hides = (q, o) => q.el !== "index" && (!q.upto || o.b > q.t + 32 && o.l < q.upto); };
test("the page scrolled: no name in pieces. One that a card, a line of the page or its index covers in part is let go whole, its star too, and no other", () => {
  let cut = 0, big = 0, clear = 0, air = 0; const bad = [];
  for (const size of ["390x691", "1440x900"]) for (const [slug, role] of [...PLACES, ["outside-ashi-garami", "top"]]) {
    const wide = !TALL[size], [W, H, [row, ...more]] = page(size), cards = [{ ...row, upto: (row.l + row.r) / 2 }, ...more], f = slide(slug, role, [W, H, cards], (a) => { starred(a); if (wide) a.indexAt = [cards[0].t + 10, H - 12]; }), { a } = f;
    a.optionIdxs = a.optionsFor(f.n.idx, role).map((o) => o.idx); drawn(f);
    for (let y = 10; y <= 900; y += 10) { a.to(y); drawn(f); for (const l of labels(f)) {
      const much = shown(f, l), at = `${size} ${slug} at ${y} px: ${l.what} ${a.graphName(a.nodes[l.i])}`;
      if (l.cut) { cut++; if (l.what === "position") big++; if (much.some((v) => v > 0)) bad.push(`${at}: in pieces (${much})`); } else if (!l.close) { clear++; if (l.air) air++; if (!much.length || much.some((v) => v < 0.8)) bad.push(`${at}: gone, and nothing covers it (${much})`); }
    } }
  }
  assert.ok(cut > 300 && big > 100 && clear > 300 && air > 10, `premise: ${cut} labels covered in part, ${big} of them the place's own, ${clear} clear, ${air} in the empty part of the row`); assert.deepEqual(tally(bad), []);
});
test("the page scrolled: a name goes and comes calmly, a fifth of a second each way, the map awake for it and no longer; with less motion at once", () => {
  for (const calm of [false, true]) {
    const [W, H, cards] = page("390x691"), f = slide("side-control", "top", [W, H, cards], (a) => { starred(a); a.calm = calm; }), { a } = f, why = []; a._live = (w) => why.push(w); drawn(f);
    const place = () => { const l = labels(f).find((q) => q.what === "position"); return Math.max(0, ...shown(f, l)); }, full = place(); assert.ok(full > 0.8, "premise: the place's name is written");
    for (const [y, end] of [[120, 0], [0, full]]) {
      a.to(y); const seen = [], awake = []; for (let i = 0; i < 40; i++) { why.length = 0; f.frame(); seen.push(place()); awake.push(why.includes("names")); }
      const way = seen.filter((v) => v > 0.01 && v < full - 0.01).length, up = end > 0; assert.equal(seen.at(-1), end, `at ${y} px, in the end`);
      assert.ok(seen.every((v, i) => !i || (up ? v >= seen[i - 1] : v <= seen[i - 1])), "one way, without a flicker"); assert.ok(calm ? way < 1 : way > 6 && way < 15, `${way} frames on the way, less motion: ${calm}`);
      assert.ok(!awake.slice(20).includes(true), "then the map may sleep"); if (!calm) assert.ok(awake.slice(0, way).every(Boolean), "awake to the end of it");
    }
    // a map that has slept: its clock stood still, and the first frame of the wake is no jump
    if (!calm) { a.to(120); a.now += 30; f.frame(); f.frame(); assert.ok(place() > full * 0.5, "calmly after a sleep too"); }
  }
});
test("the page scrolled: the pointer's name takes the side the cards leave free, where they are now", () => {
  let turned = 0; const bad = [];
  for (const [slug, role] of [...PLACES, ["outside-ashi-garami", "top"]]) {
    const [W, H, cards] = page("1440x900"), f = slide(slug, role, [W, H, cards], starred), { a } = f; f.rest(); const sc = W / a.cam.vw;
    for (const y of [200, 400]) { a.to(y); const live = a.boxes().blocks.filter((b) => b.el === "card"), free = (l, r, Y) => l > 6 && r < W - 6 && !live.some((b) => l < b.r + 8 && r > b.l - 8 && Y - 40 < b.b && Y + 30 > b.t);
      for (const n of a.nodes) { const x = (n.x - a.cam.cx) * sc + W / 2, Y = (a._LY(n) - a.cam.cy) * sc + H / 2; if (!a._rulesetMask()[n.idx] || n.pi >= 0 && !n.rep || x < 20 || x > W - 20 || Y < 50 || Y > H - 70) continue;
        const w = Math.max(90, a.graphName(n).length * 6) + 40; a._hover = null; f.frame(); if (free(x + 4, x + w, Y) || !free(x - w, x - 4, Y) || a._lastNameBoxes.some((q) => q.l < x && q.r > x - w && q.t < Y + 30 && q.b > Y - 40)) continue;
        a._hover = { idx: n.idx, t: a.now }; f.frame(); f.frame(); const said = f.map.filter((d) => d.op === "text" && d.s === a.graphName(n) && Math.abs(d.y - Y) < 40); if (!a._lastNameBoxes.some((q) => q.w === "hover")) continue;
        turned++; if (!said.some((d) => d.x < x && d.a > 0.8)) bad.push(`${slug} at ${y} px: ${a.graphName(n)}`); a._hover = null; } }
  }
  assert.ok(turned > 5, `premise: ${turned} dots whose usual side is under a card, the other free`); assert.deepEqual(bad, []);
});
test("the page scrolled: a name the article's index passes over is not written while it does, and comes back where it stood", () => {
  let aside = 0; const bad = [];
  for (const size of ["1440x900", "1920x1080"]) for (const [slug, role] of [...PLACES, ["outside-ashi-garami", "top"], ["rubber-guard", "bottom"], ["mount", "top"]]) {
    const [W, H, cards] = page(size), f = slide(slug, role, [W, H, cards], (a) => { a.indexAt = [cards[0].t + 10, H - 12]; }), { a } = f; a.optionIdxs = a.optionsFor(f.n.idx, role).map((o) => o.idx); const rest = drawn(f);
    for (const y of [60, 200, 900]) { a.to(y); const top = Math.max(118, a.indexAt[0] - y), now = drawn(f); aside += rest.text.length - now.text.length;
      for (const [s, x, Y] of now.text) if (x + s.length * 6 > W - 224 && x < W - 24 && Y > top && Y - 9 < H - 12 && !/^\d+$/.test(s)) bad.push(`${size} ${slug} at ${y} px: ${s} under the index`); }
    a.to(0); assert.deepEqual(drawn(f), rest, `${size} ${slug}: the page at its top again`);
  }
  assert.ok(aside > 0, "premise: the index passes over a name somewhere"); assert.deepEqual(bad, []);
});
test("the page scrolled: while a move is played its names are placed for the page as it stands now, as its camera is, and written", () => {
  // (`_nm`: the app's plan lets a name that is written keep its spot, so every picture here is planned from nothing, once the marks have slid to their places)
  let moved = 0; const bad = [], fresh = (q) => { q.a._nm = null; return drawn(q); }, names = (r) => r.text.filter((t) => !/^\d+$/.test(t[0]));
  for (const [slug, role] of [...PLACES, ["outside-ashi-garami", "top"]]) for (const y of [150, 240, 400]) {
    const [W, H, cards] = page("390x691"), f = slide(slug, role, [W, H, cards]), { a } = f; a.optionIdxs = a.optionsFor(f.n.idx, role).map((o) => o.idx); fresh(f); const rest = fresh(f);
    // the same page, but laid out there, with nothing scrolled: where the names stand if nobody asks for its top
    const g = slide(slug, role, [W, H, cards.map((b) => ({ ...b, t: b.t - y, b: b.b - y }))]); g.a.cam = { ...a.cam }; g.a.optionIdxs = a.optionIdxs; for (const q of [f, g]) q.a._execution = { idx: a.optionIdxs[0] };
    a.to(y); fresh(f); fresh(g); const now = names(fresh(f)), want = names(fresh(g));
    if (JSON.stringify(want) !== JSON.stringify(names(rest))) moved++; if (JSON.stringify(now) !== JSON.stringify(want)) bad.push(`${slug} at ${y} px: ${now.length} names for ${want.length}, or elsewhere`);
    a._execution = null; a.to(0); assert.deepEqual(fresh(f), rest, `${slug}: the move over and the page at its top again`);
  }
  assert.ok(moved > 5, `premise: ${moved} pages whose names stand elsewhere there`); assert.deepEqual(bad, []);
});
test("the page scrolled: what changes the page itself moves the map all the same: a part put away above it", () => {
  for (const y of [150, 900]) {
    const one = slide("closed-guard", "bottom", "1280x800"), two = slide("closed-guard", "bottom", "1280x800"), was = drawn(one); one.a.to(y); drawn(one);
    for (const f of [one, two]) f.a.cards = [B(360, 460, 930, 1330)];   // the first card put away: the page begins lower
    one.a.to(y); const now = drawn(one), top = drawn(two); assert.deepEqual(now.marks, top.marks, `at ${y} px: as the same page at its top`); assert.deepEqual(now.text.filter((t) => !top.text.some((q) => q.join() === t.join())), [], `at ${y} px: no name elsewhere`); assert.notDeepEqual(now.marks, was.marks, "premise: that is another map");
  }
});
test("beside an open drawer the map's left edge is the drawer's", () => {
  const f = stand("side-control", "top", "1280x800", (a) => { drawer(a, 1); a.cards = [B(560, 330, 1130, 560), B(560, 575, 1130, 1200)]; const was = a._nameBlocks; a._nameBlocks = () => { const nb = was(); nb.blocks.push(B(0, 0, 360, 800)); return nb; }; }), r = f.rest();
  assert.ok(r.marks.some((m) => m.v && m.c === 360), "marks along the drawer"); assert.deepEqual(tally(faults(f, r)), []);
});

// ── what the first form of the file got wrong (24 Dec 2026): each of these was red on it ──
/** a computer's page as it stands from 1350 px of free width: the cards in their column, the article's index beside them, 24 px inside the edge */
const wide = (W, H, top = Math.round(H * 0.4)) => { const l = (W - 570) / 2; return [W, H, [B(l, top, l + 570, top + 230), B(l, top + 245, l + 570, H * 2)]]; };
const INDEX = (W) => ({ ...B(W - 224, 118, W - 24, 568), el: "index" });
test("the article's index beside the cards is no card: every dot in plain sight stays where it is", () => {
  for (const [W, H] of [[1366, 768], [1440, 900], [1536, 864], [1920, 950]]) for (const [slug, role] of PLACES) {
    const f = stand(slug, role, wide(W, H), (a) => { a.ctx = blank(); a.small.push(INDEX(W)); }), r = f.rest(), g = region(f), shown = r.linked.filter((n) => g.seen(...r.px(n)));
    assert.ok(shown.length > 2 && r.marks.length > 2, "premise: dots on the screen and marks on its edges");
    assert.deepEqual(shown.filter((n) => f.a._pins.has(n.idx)).map((n) => n.t), [], `${W}x${H} ${slug}`); assert.deepEqual(tally(faults(f, r)), [], `${W}x${H} ${slug}`);
  }
});
test("beside the cards no mark stands at the row between two of them: its button sticks out over the map", () => {
  // (the question's row, 1 px left of the cards at both ends; its ✕ is 24 px wide and 4 px of it lie beyond their right side: a dot stood under it.
  // Each mark beside the cards is looked for first, and the row laid just there)
  let found = 0; const bad = [];
  for (const size of [[1440, 900, [B(236, 443, 1204, 617), B(236, 654, 1204, 1800)]], [1920, 950, [B(236, 452, 1684, 700), B(236, 714, 1684, 5205)]]]) for (const [slug, role] of [["closed-guard", "bottom"], ["half-guard", "top"], ["standing-position", "top"], ["back-control", "top"]]) for (const [dx, dy] of [[0, 200], [-600, 100]]) {
    const [W, H, [c]] = size, beside = (r) => r.marks.filter((m) => m.v && m.c === c.r && m.y > c.t), f = stand(slug, role, size, (a) => { a.ctx = blank(); }); f.a.cam.cx += dx * f.a.cam.vw / W; f.a.cam.cy += dy * f.a.cam.vw / W;
    for (const m of beside(f.rest()).slice(0, 3)) { found++; const row = { l: c.l - 1, r: c.r - 1, t: m.y - 13, b: m.y + 13, el: "row" }; f.a.small.push(row); if (beside(f.rest()).some((q) => q.box.t < row.b && q.box.b > row.t)) bad.push(`${W}x${H} ${slug}`); f.a.small.pop(); }
  }
  assert.ok(found > 5, `premise: marks beside the cards (${found})`); assert.deepEqual(tally(bad), []);
});
test("the drawer opens and shuts beside the map: the marks are right from the first frame", () => {
  for (const [W, H] of [[1280, 800], [1920, 950]]) for (const [slug, role] of PLACES) for (const open of [true, false]) {
    const f = stand(slug, role, wide(W, H), (a) => { a.ctx = blank(); }), { a } = f, bad = []; if (!open) drawer(a, 1); f.rest(); let seen = 0;
    if (open) { drawer(a, 0); a.over = [{ ...B(0, 0, 360, H), el: "drawer" }]; } else { a.deckShown = false; a.pane = 0; }
    for (let i = 0; i < 90; i++) { a.uiShift += ((open ? 1 : 0) - a.uiShift) * (1 - Math.exp(-1 / 24)); const r = f.frame(); seen += r.marks.length; bad.push(...faults(f, r)); }
    assert.ok(seen > 200, `premise: ${seen} marks read`); assert.deepEqual(tally(bad), [], `${W}x${H} ${slug}, ${open ? "opened" : "shut"}`);
  }
});
/** the app's own frame loop at 60 a second, on a clock of its own: `run(n)` draws up to n frames and says how many were drawn; none once it sleeps */
function loop(f) {
  const { a, W, H } = f; let t = 100, next = null;
  Object.assign(a, { wrapRef: { current: { clientWidth: W, clientHeight: H, style: {}, dataset: {} } }, _on() {}, isTest: () => false, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: W, height: H }) }, camTarget: { ...a.cam }, _stagedCamFree: false, updateUiShift() {}, rollCamTarget: () => ({ ...a.camTarget }), alpha: 1, introDone: true, startTime: 0, lastT: t });
  delete a.requestFrame; globalThis.window ??= globalThis; globalThis.document ??= { body: null }; const was = [globalThis.requestAnimationFrame, performance.now];
  globalThis.requestAnimationFrame = (fn) => { next = fn; return 1; }; performance.now = () => t * 1000;
  a.startLoop();
  return { run(n) { let i = 0; for (; i < n && next; i++) { const fn = next; next = null; t += 1 / 60; fn(t * 1000); } return i; }, wake() { t += 1 / 60; a.requestFrame("input"); }, end() { [globalThis.requestAnimationFrame, performance.now] = was; clearTimeout(a._zzTo); a._fr = null; }, get asleep() { return !next; } };
}
test("after any drag every mark stands within a second, and the map sleeps", () => {
  for (const size of ["390x691", "1280x800"]) {
    const f = stand("side-control", "top", size), { a } = f, rnd = seeded(7), home = { ...a.cam }, late = [], error = console.error; let worst = 0, moved = 0; const said = []; console.error = (...p) => said.push(p.map((q) => q?.stack || q).join(" "));
    a.ctx = blank(); const go = loop(f); go.run(300); assert.ok(go.asleep, "premise: at rest the map sleeps"); assert.ok(a._pins.size > 5, "premise: dots are held");
    try { for (let d = 0; d < 30; d++) {
      const k = f.W / home.vw, [dx, dy] = [rnd() - 0.5, rnd() - 0.5].map((v) => v * 240 / k), n = 10 + Math.floor(rnd() * 15), at = { ...a.cam }; if (Math.hypot(at.cx + dx - home.cx, at.cy + dy - home.cy) * k > 260) { at.cx = home.cx; at.cy = home.cy; }
      for (let i = 1; i <= n; i++) { a.cam.cx = at.cx + dx * i / n; a.cam.cy = at.cy + dy * i / n; a.camTarget = { cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw }; go.wake(); go.run(1); }
      const left = go.run(100), marks = read(f).marks; moved += marks.length; worst = Math.max(worst, left); if (!go.asleep) late.push(`drag ${d}: still drawing after 1.7 s (${a._fr.why})`); else if (left > 60) late.push(`drag ${d}: ${left} frames`);
    } } finally { go.end(); console.error = error; }
    assert.deepEqual(said, [], "no frame failed"); assert.ok(moved > 90, `premise: ${moved} marks were there`); assert.deepEqual(late, [], size);
  }
});
/** the map's own input on a wrap that is no page: `press(type, x, y)`, a finger on the map (its target the canvas) */
function hand(f, live = true) {
  let stamp = 0; const { a, W, H } = f, on = { pointerdown: [], pointerup: [], pointermove: [], click: [] }, did = [], box = { left: 0, top: 0, width: W, height: H };
  const el = { style: {}, dataset: {}, addEventListener: (n, fn, o) => { (on[n] ||= [])[o === true || o?.capture ? "unshift" : "push"](fn); }, setPointerCapture() {}, releasePointerCapture() {}, closest: () => null };
  a.canvas = { getBoundingClientRect: () => box, closest: () => null }; a.wrapRef = { current: el }; globalThis.document = { addEventListener() {}, elementFromPoint: () => a.canvas };
  Object.assign(a, { _on: (t, n, fn, o) => { if (t === el) el.addEventListener(n, fn, o); }, _engage() {}, holdCamera() {}, releaseCamera() {}, _cancelCamOpen() {}, _lookEnd() {}, _landTapGuard: () => false, _handHeld: () => false, _landSurfaces: () => [], _trackExplore() {},
    closeDeckIfStudying() {}, _keepDrawer: () => false, camTarget: { ...a.cam }, _viewRect: () => ({ left: a._paneLayout().left, right: W, width: W - a._paneLayout().left, top: 16, bottom: 280, height: 264 }),
    stageRollAt: (i) => did.push("a roll at " + a.nodes[i].t), openDossier: (i) => did.push("opened " + a.nodes[i].t), _tapBackground: () => did.push("the bare map's press"), setDeckOpen: (v) => did.push(v ? "drawer open" : "drawer shut") });
  if (live) Object.assign(a, { paused: false, _played: true, _roam: false, optionIdxs: [] });
  a.attachInput();
  return { did, on, press: (type, x, y, more = {}) => { for (const fn of on[type]) fn({ type, clientX: x, clientY: y, pointerId: 1, pointerType: "touch", timeStamp: stamp = Math.max(stamp + 1, a.now * 1000), target: a.canvas, button: 0, preventDefault() {}, stopPropagation() {}, ...more }); } };
}
// (the map moves from the first tap on, so the second finger often comes down where the number has gone: that is the case, not one to skip)
test("a double tap on a number deals nothing and starts no roll, in a live roll or at rest, wherever the first tap has carried the map", () => {
  let taps = 0, gone = 0, off = 0, early = 0, nth = 0; const bad = [];
  for (const size of ["390x691", "1280x800"]) for (const [slug, role] of PLACES) for (const live of [true, false]) {
    let h; const f = stand(slug, role, size, (a) => { a.ctx = blank(); h = hand({ a, W: SCREENS[size][0], H: SCREENS[size][1] }, live); }), { a } = f, home = { ...a.cam };
    for (const m of f.rest().marks.filter((q) => q.count > 1)) for (const ms of nth++ % 2 ? [30, 220] : [120, 300]) {
      a.cam = { ...home }; a.camTarget = { ...home }; for (let i = 0; i < 6; i++) f.frame(0.3); h.did.length = 0; if (!a._pins.get(m.k)?.of[1]) continue;
      const step = (n) => { for (let i = 0; i < n; i++) { const u = 1 - Math.exp(-6 / 60); for (const k of ["cx", "cy", "vw"]) a.cam[k] += (a.camTarget[k] - a.cam[k]) * u; f.frame(); } };
      const there = () => a._marks.some((q) => q.of[1] && m.x > q.l && m.x < q.r && m.y > q.t && m.y < q.b), flying = nth % 3 === 0;
      // (every third number is pressed while the map still flies from something else, and is often gone when the first finger is lifted)
      h.press("pointerdown", m.x, m.y); if (flying) a.camTarget = { ...home, vw: 3 * home.vw }; step(4); if (!there()) early++; h.press("pointerup", m.x, m.y); assert.deepEqual(h.did, [], "one tap shows more map, and that is all"); step(Math.round(ms * 0.06));
      const on = there(); if (!on) off++;
      h.press("pointerdown", m.x, m.y); step(6); taps++; if (!there()) gone++;
      h.press("pointerup", m.x, m.y); if (h.did.length) bad.push(`${size} ${slug}${live ? ", live" : ""}, ${ms} ms, ${on ? "on a number" : "the number gone"}: ${h.did.join(", ")}`);
    }
  }
  assert.ok(taps > 60 && gone > 20 && off > 15 && early > 9, `premise: ${taps} double taps, the number gone at ${early} first lifts, under ${off} second fingers and at ${gone} of their lifts`); assert.deepEqual(tally(bad), []);
});
test("the place where a number was pressed is the map's own again: half a second later, and beside it at once", () => {
  // (a busy page draws no frame for a while, and the map's clock stands at the last one: the half second is the finger's, read from the event)
  let h; const f = stand("side-control", "top", "390x691", (a) => { a.ctx = blank(); h = hand({ a, W: 390, H: 691 }, false); }), { a } = f, m = f.rest().marks.find((q) => q.count > 1), t = a.now * 1000;
  const tap = (x, y, at) => { h.did.length = 0; h.press("pointerdown", x, y, { timeStamp: at }); h.press("pointerup", x, y, { timeStamp: at + 50 }); return h.did.length; };
  const first = () => { a._edgeShow = () => { a._pins.clear(); a._marks = []; }; };   // (the number is gone, and no frame is drawn)
  first(); assert.equal(tap(m.x, m.y, t), 0, "the number's own press"); assert.equal(a._marks.length, 0, "premise: it is gone");
  assert.equal(tap(m.x, m.y, t + 450), 0, "0.4 s after its lift: still the number's");
  assert.equal(tap(m.x, m.y, t + 600), 0, "a third quick tap: too"); assert.equal(tap(m.x, m.y, t + 1200), 1, "0.55 s after the last of them: a press on the map"); f.frame();
  const n = f.rest().marks.find((q) => q.count > 1), u = a.now * 1000; assert.ok(n, "premise: a number again"); assert.equal(tap(n.x, n.y, u), 0);
  assert.equal(tap(n.x, n.y - 40, u + 200), 1, "40 px beside it: a press on the map");
});
test("a finger on a number that the browser gives to a control is the number's whole: the control sees neither the press nor its click", () => {
  let h; const f = stand("side-control", "top", "390x691", (a) => { a.ctx = blank(); h = hand({ a, W: 390, H: 691 }, false); }), { a } = f, m = f.rest().marks.find((q) => q.count > 1), t = a.now * 1000, control = { closest: () => null };
  const seen = (type, y, at, detail) => { let on = true, goes = true; h.press(type, m.x, y, { target: control, timeStamp: at, detail, stopPropagation() { on = false; }, preventDefault() { goes = false; } }); return type === "click" && on !== goes ? "a link is followed all the same" : on; };
  const tap = (y, at) => { const down = seen("pointerdown", y, at), up = h.press("pointerup", m.x, y, { timeStamp: at + 50 }); return [down, seen("click", y, at + 52, 1)]; };
  let shown = 0; a._edgeShow = () => { shown++; a._pins.clear(); a._marks = []; a._pickAt = () => [-1, 0]; };   // (the number is gone, and nothing lies there)
  assert.deepEqual(tap(m.y, t), [false, false], "the press on the number, and its click"); assert.equal(shown, 1, "it was heard");
  assert.equal(seen("click", m.y, t + 100, 0), true, "a key on the control right after it is the control's");
  assert.deepEqual(tap(m.y + 9, t + 300), [false, false], "the second tap where the number was"); assert.equal(shown, 1); assert.deepEqual(h.did, [], "no roll, no page");
  assert.deepEqual(tap(m.y + 40, t + 500), [true, true], "a tap on the control itself, 40 px away"); assert.deepEqual(tap(m.y, t + 1200), [true, true], "and at the same point later");
});
test("before the map is there nothing asks it of the edge line: every way in is walked, and once it has landed a number takes a press", () => {
  // The first press of a visit fetches this file, so on a slow line it is here before the graph's data: a second press there threw. The app alone, without the file, says what
  // may be asked in that state: whatever it answers, it answers with the file too. The ways in are read, not listed: every listener on the wrap, and every function the file
  // puts on the app; one that is in neither table fails the test
  const map = ["nodes", "links", "adj", "cam", "camTarget"], STATES = { "no map": map, "no camera": ["cam", "camTarget"], "no nodes": ["nodes", "links", "adj"] }, box = { closest: () => null }; let walked = 0; const bad = [];
  const ASKS = { draw: (a) => a.draw(), _pickAt: (a) => a._pickAt(200, 200), _pressSelects: (a) => a._pressSelects(3), _updateHover: (a) => [a._updateHover({ clientX: 200, clientY: 200, target: a.canvas, pointerType: "mouse" }), a._updateHover({ clientX: 200, clientY: 200, target: a.canvas, pointerType: "touch" }, 1)],
    _nameBlocks: (a) => a._nameBlocks(), _hides: (a) => a._hides({ el: a.canvas, cv: { left: 0, top: 0 } }, { l: 0, t: 0, r: 4, b: 4 }, 3), _planNames: (a) => a._planNames("dealt", a.ctx, [], [], [], "", true, { blocks: [], v: "", l: 0, r: 390, b: 691 }), _nodeHalfW: (a) => a._nodeHalfW({ r: 4, ty: "positions" }, 1, 1, 0, true), _drawLight: (a) => a._drawLight(a.ctx, { LY: (n) => n.y }), _syncSeatStars: (a) => a._syncSeatStars([]),
    "draw, a page that comes scrolled": (a) => { a._readerEl.scrollTop = 400; try { a.draw(); a.draw(); } finally { a._readerEl.scrollTop = 0; } a.draw(); } };
  const INSIDE = ["_edge", "_edgeShow"];   // (asked by a frame that has nodes, and by a press on a number: neither is there before the map)
  for (const [state, gone] of Object.entries(STATES)) {
    let kept, own; const [alone, both] = [() => {}, (a) => { const was = new Map(Object.entries(a)); installEdgeLine(a); own = Object.keys(a).filter((k) => typeof a[k] === "function" && a[k] !== was.get(k)); }].map((install) => { let h; const f = stand("side-control", "top", "390x691", (a) => { a.ctx = blank(); h = hand({ a, W: 390, H: 691 }, false); kept = Object.fromEntries(map.map((k) => [k, a[k]])); for (const k of gone) a[k] = undefined; }, install); return { f, a: f.a, h }; });
    assert.deepEqual(own.filter((k) => !ASKS[k] && !INSIDE.includes(k)), [], "a function of the file's that is not walked");
    const can = (fn) => { try { fn(); return ""; } catch (e) { return e.message; } }, ask = (what, fn) => { const [p, q] = [alone, both].map((z) => can(() => fn(z))); if (!p) walked++; if (!p && q) bad.push(`${state}, ${what}: ${q}`); if (p && state === "no map" && !what.startsWith("_")) bad.push(`premise: the app alone fails at ${what}: ${p}`); };
    for (const type of new Set([alone, both].flatMap((z) => Object.keys(z.h.on)))) for (const pointerType of ["touch", "mouse"]) for (const target of ["canvas", "control"])
      ask(`${type}, ${pointerType} on the ${target}`, ({ a, h }) => { h.press(type, 200, 200, { pointerType, target: target === "canvas" ? a.canvas : box, deltaY: 40, deltaMode: 0, detail: 1, touches: [], changedTouches: [] }); });
    for (const pointerType of ["touch", "mouse"]) for (const [what, hands] of [["a drag", [1]], ["a pinch", [1, 2]]]) ask(`${what}, ${pointerType}`, ({ a, h }) => { for (const [type, d] of [["pointerdown", 0], ["pointermove", 9], ["pointermove", 40], ["pointerup", 40]]) for (const pointerId of hands) h.press(type, 150 * pointerId + d, 200, { pointerType, pointerId }); a.draw(); });
    ask("resize", ({ a }) => a.resize()); for (const [k, fn] of Object.entries(ASKS)) ask(k, ({ a }) => fn(a));
    // ...and it lands
    const { a, f, h } = both; Object.assign(a, kept); a._cancelGraphInput(); let shown = 0; a._edgeShow = () => { shown++; }; const m = f.rest().marks.find((q) => q.count > 1); assert.ok(m, `${state}: the marks come with the map`);
    a.now += 2; h.press("pointerdown", m.x, m.y); h.press("pointerup", m.x, m.y); assert.equal(shown, 1, `${state}: then a number takes a press`);
  }
  assert.ok(walked > 80, `premise: ${walked} ways in that the app alone answers`); assert.deepEqual(bad, []);
});
test("a number pressed beside the open drawer leaves it open", () => {
  let h; const f = stand("side-control", "top", "1280x800", (a) => { drawer(a, 1); a.cards = [B(560, 330, 1130, 560), B(560, 575, 1130, 1200)]; h = hand({ a, W: 1280, H: 800 }, false); }), { a } = f, m = f.rest().marks.find((q) => q.count > 1); assert.ok(m, "premise: a number");
  const vw = a.cam.vw; h.press("pointerdown", m.x, m.y, { pointerType: "mouse" }); h.press("pointerup", m.x, m.y, { pointerType: "mouse" });
  assert.equal(a.camTarget.vw, 2 * vw, "it shows more map"); assert.deepEqual(h.did, [], "and nothing else");
  a.camTarget = { ...a.cam }; let bare = null; for (let x = 380; x < 1260 && !bare; x += 20) for (let y = 60; y < 300 && !bare; y += 20) if (a._pickAt(x, y)[0] < 0) bare = [x, y];
  h.press("pointerdown", ...bare, { pointerType: "mouse" }); h.press("pointerup", ...bare, { pointerType: "mouse" }); assert.deepEqual(h.did, ["drawer shut"], "a press on the bare map shuts it, as ever");
});
test("numbers pressed one after the other never show more map than the wheel does", () => {
  let most = 0, stop = 0;
  for (const [slug, role] of [...PLACES, ["back-control", "bottom"]]) {
    const f = stand(slug, role, "1280x800"), { a } = f; a._viewRect = () => ({ left: 0, right: f.W, width: f.W, top: 16, bottom: 318, height: 302 }); a.holdCamera = () => {};
    for (let i = 0; i < 12; i++) { const m = f.rest().marks.find((q) => q.count > 1); if (!m) break; const vw = a.cam.vw; a._edgeShow(m.m); assert.ok(a.camTarget.vw >= vw - 1e-9, "never less map than before"); a.cam = { ...a.camTarget }; most = Math.max(most, a.cam.vw / a.graphW); if (a.cam.vw < 2 * vw - 1e-9) stop++; }
    // (so far out every move is on the screen, unless the place stands at its side: there the limit is met)
    for (const dx of [-0.49, 0.49]) { a.cam = { vw: 1.6 * a.graphW, cx: f.n.x + dx * 1.6 * a.graphW, cy: a._LY(f.n) + 250 * 1.6 * a.graphW / f.W }; for (const m of f.rest().marks.filter((q) => q.count > 1)) { a._edgeShow(m.m); most = Math.max(most, a.camTarget.vw / a.graphW); if (a.camTarget.vw < 3.2 * a.graphW - 1e-9) stop++; } }
  }
  assert.ok(most <= 2.6 + 1e-9, `${most.toFixed(2)} graph widths`); assert.ok(stop, "premise: a press came where twice as much map is past the limit");
});
/** numbers that look random and are the same in every run */
function seeded(n) { return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
test("any camera on any screen: no dot out of sight without a mark, no mark on the place's name or on another", () => {
  const rnd = seeded(11), all = [], per = +process.env.EDGE_CAMERAS || 40, much = { "390x691": per, "1280x800": per, "1920x1080": per, "3440x1440": per }; let looked = 0, near = 0;
  for (const [size, n] of Object.entries(much)) for (const [slug, role] of PLACES) {
    const [W, H] = size.split("x").map(Number), f = stand(slug, role, SCREENS[size] || wide(W, H)), { a, n: me } = f, home = a.cam.vw, ways = a.adj[me.idx].filter((k) => a._rulesetMask()[k]); a.ctx = blank();
    for (let i = 0; i < n; i++) {
      // from the widest map the wheel shows to the closest, the place anywhere on the visible map and a little beyond
      const on = i % 4 === 3, vw = a.graphW * 0.006 * Math.exp(rnd() * Math.log(on ? 10 : 2.6 / 0.006)), v = i % 2 && !on ? home * (0.6 + rnd()) : vw, k = W / v, x = W * (rnd() * 1.1 - 0.05), y = H * (rnd() * 0.45 - 0.03); if (home / v > 4) near++;
      const o = on ? a.nodes[ways[Math.floor(rnd() * ways.length)]] : me;   // (every fourth one stands close on a linked dot: it can fill the screen)
      a.cam = { vw: v, cx: o.x - (x - W / 2) / k, cy: a._LY ? a._LY(o) - (y - H / 2) / k : o.y }; for (let j = 0; j < 3; j++) f.frame(0.4); const r = f.frame(0.4); looked++; all.push(...faults(f, r).map((s) => `${size}: ${s}`));
    }
  }
  assert.ok(looked >= 12 * per && near > per, `premise: ${looked} cameras, ${near} close`); assert.deepEqual(tally(all), []);
});
test("a mark of one is never bigger than 24 px in half, however close the map, and is drawn at that size", () => {
  const f = stand("side-control", "top", wide(1920, 1080)), { a } = f; let most = 0, big = 0, ink = 0;
  for (const z of [1, 2, 4, 8]) { a.cam.vw = a.graphW * a.ROLL_ZOOM / z; const r = f.rest(); for (const m of r.marks.filter((q) => q.count < 2)) { const n = a.nodes[m.k]; big = Math.max(big, n.r * a._nodeK * f.W / a.cam.vw); most = Math.max(most, (m.m.r - m.m.l) / 2);
    const k = a.cam.vw / f.W, [x, y] = [m.m.wx, m.m.wy];   // (its orb as the frame filled it: a circle's radius, or half the width of its shape)
    for (const d of f.map) if (d.op === "fill" && d.path.length) { const p = d.path, mid = [0, 1].map((i) => p.reduce((v, q) => v + q[i], 0) / p.length); if (Math.hypot(mid[0] - x, mid[1] - y) < 3 * k) ink = Math.max(ink, Math.max(...p.map((q) => (q.length > 2 ? q[2] : Math.abs(q[0] - x)))) / k); } } }
  assert.ok(big > 40, `premise: a dot ${big.toFixed(0)} px in half`); assert.ok(most <= 24 + 1e-9, `${most.toFixed(1)} px`); assert.ok(ink > 12 && ink <= 24.1, `drawn ${ink.toFixed(1)} px`);
});
test("a frame drawn again at the same instant is the same picture: a mark slides by the clock, not by the frame", () => {
  for (const size of ["390x691", "1280x800"]) {
    const f = stand("side-control", "top", size), { a } = f; f.rest(); a.cam.cy += 60 * a.cam.vw / f.W; f.frame();
    const at = () => a._marks.map((m) => [m.x, m.y]), one = at(), sliding = a._marks.filter((m) => Math.abs(m.s - m.u) > 0.4).length; a.draw(); a.draw();
    assert.ok(one.length > 3, "premise: marks"); assert.deepEqual(at(), one, size);
    const end = f.rest().marks; assert.ok(end.some((m, i) => !one[i] || Math.hypot(m.x - one[i][0], m.y - one[i][1]) > 3), `premise: they were on their way (${sliding})`);
  }
});
test("a held dot's true place is kept in a plain object: a dot that is another object's prototype is slow to read in the whole frame", () => {
  const f = stand("side-control", "top", "390x691", (a) => { a._drawChain = () => { kept = a.nodes.filter((n) => n.was).map((n) => n.was); }; }); let kept = []; f.rest();
  assert.ok(kept.length > 10, `premise: ${kept.length} kept`); assert.deepEqual([...new Set(kept.map((w) => Object.getPrototypeOf(w) === Object.prototype))], [true]);
});
test("the light lies over the numbers, and stands clear where the dots truly are, not at their marks", () => {
  for (const size of ["390x691", "1280x800"]) {
    let f, seen; f = stand("side-control", "top", size, (a) => { a._drawLight = (_ctx, F) => { seen = { at: f?.map.length, held: [...a._pins].map(([k, m]) => [k, a.nodes[k].x, F.LY(a.nodes[k]), m.wx, m.wy, a.nodes[k].pin || 0]) }; }; a._drawChain = (_ctx, F) => { seen.after = [...a._pins].filter(([k, m]) => Math.hypot(a.nodes[k].x - m.wx, F.LY(a.nodes[k]) - m.wy) > 1e-6).length; }; });
    f.rest(); f.frame(); const { a } = f, texts = f.map.map((d, i) => [d, i]).filter(([d]) => d.op === "text" && a._marks.some((m) => m.of[1] && String(m.of.length) === d.s && Math.abs(m.x - d.x) < 1e-6));
    assert.ok(texts.length > 1 && seen.held.length > 10, `premise: ${texts.length} numbers, ${seen.held.length} dots held`);
    assert.deepEqual(texts.filter(([, i]) => i >= seen.at).map(([d]) => d.s), [], `${size}: numbers written over the light`);
    assert.deepEqual(seen.held.filter(([k, x, y, , , pin]) => { const n = a.nodes[k]; return pin || Math.hypot(n.x - x, a._LY(n) - y) > 1e-9; }).length, 0, `${size}: dots the light would look for at their marks`);
    assert.equal(seen.after, 0, `${size}: dots that what is written after the light no longer finds at their marks`);
  }
});
test("the controls over the map are measured once for a frame's marks and names, and anew for whoever asks after it", () => {
  let asked = 0; const f = stand("side-control", "top", "1280x800", (a) => { const own = a._nameBlocks; a._nameBlocks = () => { asked++; return own(); }; }), { a } = f; f.rest();
  asked = 0; f.frame(); assert.equal(asked, 1, "a frame"); a.over = [B(500, 60, 772, 172)]; assert.ok(a._nameBlocks().blocks.includes(a.over[0]), "a menu opened since the last frame is there");
});
test("the way from a pair under the mouse to its star keeps the pair, on whichever side a mark sends its label", () => {
  const said = [], lost = [], [W, H] = [1440, 900], l = (W - 570) / 2, f = stand("side-control", "top", [W, H, [B(l, 330, l + 570, 560), B(l, 575, l + 570, 1200)]]), { a } = f;
  Object.assign(a, { canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) }, _graphInputOn: () => true, _pressSelects: () => false, _syncSeatStars(L) { a._seatStarAnchors = L.filter((q) => q.alpha >= 0.15 && q.x > 14 && q.x < W - 14); } });
  f.rest(); const g = region(f), r = f.frame(), mv = (x, y) => a._updateHover({ type: "pointermove", target: a.canvas, clientX: x, clientY: y, pointerType: "mouse" });
  for (const n of a.nodes) {
    const [x, y] = r.px(n); if (n.pi < 0 || n.idx === a.focusIdx || n.pi === a.focusIdx || !a._rulesetMask()[n.idx] || !g.seen(x, y) || y < 60 || x > W - 60) continue;
    a._hover = null; mv(x, y); if (a._hover?.idx !== n.idx) continue; f.frame(); f.frame(0.1); const s = a._seatStarAnchors.find((q) => q.idx === n.idx); if (!s) continue; said.push(s.x < x ? "left" : "right");
    for (let i = 1; i <= 20; i++) { mv(x + (s.x - x) * i / 20, y + (s.y - y) * i / 20); f.frame(); if (a._hover?.idx !== n.idx) { lost.push(`${n.t}, ${said.at(-1)}, step ${i}`); break; } }
  }
  assert.ok(said.includes("left") && said.includes("right"), `premise: labels on both sides (${said})`); assert.deepEqual(lost, []);
});
test("resting on another place loses none of its lit lines, and each runs to where its dot is", () => {
  let places = 0, held = 0;
  for (const size of ["390x691", "1280x800"]) for (const [slug, role] of PLACES) {
    const [f, g] = [installEdgeLine, () => {}].map((install) => stand(slug, role, size, undefined, install)), r = f.rest(); g.rest(); const see = region(f);
    for (const n of f.a.nodes.filter((q) => q.idx !== f.n.idx && f.a._rulesetMask()[q.idx] && (q.ty === "positions" || f.a.adj[f.n.idx].includes(q.idx)) && see.seen(...r.px(q)))) {
      const lines = [f, g].map((z) => { const { a } = z, [x, y] = r.px(n); a._pressSelects = () => true; a._hover = { idx: n.idx, m: true, s: true, x, y, t: a.now, pt: a.now }; z.frame(); const o = [n.x, a._LY(n)];
        return z.map.filter((d) => d.op === "stroke" && d.style?.ends && Math.hypot(d.style.ends[0] - o[0], d.style.ends[1] - o[1]) < 1e-6).map((d) => d.style.ends.slice(2).map((v) => v.toFixed(4)).join()).sort(); });
      if (!lines[1].length) continue; places++; held += f.a.adj[n.idx].filter((k) => f.a._pins.has(k)).length; assert.deepEqual(lines[0], lines[1], `${size} ${slug}: resting on ${n.t}`);
    }
  }
  assert.ok(places > 40 && held > 30, `premise: ${places} places rested on, ${held} of their lines to a dot held for the place stood on`);
});
