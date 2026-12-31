// Exercise the actual reader layout and shared execution gate without a browser.
// Rectangles are fixture inputs; actual mouse reachability and the <=2px flight
// contract remain in card-click-contract.spec.ts and require a built browser run.
// Seven unit controls failed at assertions: missing label clearance, native snapshot,
// row reservation, height reservation, release gate, late adoption and bottom-writer guard.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const appSource = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
// METER1 (v1.338.0): reader.src.js imports the meter module, which imports the deck-name helper. `new Function` takes no import,
// so they are inlined here in import order (with the line above the cards, v1.439.0), their import lines removed, and a line that only passes a name on (the bundle does the same joining).
const readerSource = ["../neural/src/wire-keys.src.js", "../neural/src/meter.src.js", "../neural/src/first-line.src.js", "../neural/src/reader.src.js"]
  .map((p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/^(import |export \{).*$/gm, "")).join("\n");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${appSource}\nreturn Component;`)(class {}, { createRef: () => ({ current: null }) });
const Reader = new Function(readerSource.replace(/^export /gm, "") + "\nreturn Reader;")();
const wrapper = readerSource.match(/  const execution = app.executionCard;[\s\S]*?\n  };/)?.[0];
assert.ok(wrapper, "exercise the installed execution wrapper, not a test-side formula");

test("execution framing clears a top-scrolled card and announcer without moving the card or accumulating a correction", () => {
  globalThis.getComputedStyle = el => el.style;
  const surface = (left, top, width, height) => ({ isConnected: true, style: { opacity: "1" },
    getBoundingClientRect: () => ({ left, right: left + width, top, bottom: top + height, width, height }) });
  for (const [cardX, cardY] of [[978, 68], [0, 68], [978, 620]]) for (const reward of [false, true]) {
    const n = { idx: 0, pi: 1, x: 0, y: 0 }, partner = { idx: 1, x: 0, y: 32 };
    const card = surface(cardX, cardY, 150, 144), toast = surface(450, 30, 540, 40.59375);
    const r = Object.create(Reader.prototype), a = r.app = { W: 1440, H: 900, graphW: 16000, nodes: [n, partner],
      _execution: { card }, evRef: { current: toast }, accountRef: {}, shareCueRef: {},
      // Rewards portal outside the fixed wrap; querying wrap descendants misses them.
      _challengeRewardEl: reward ? surface(620, 90, 300, 100) : null,
      wrapRef: { current: { querySelectorAll: () => [] } }, _LY: q => q.y,
      _nodeHalfW: () => 17, _labelWidthPx: () => 110, pairMid: () => ({ x: 0, y: 16 }), _paneLayout: () => ({ left: 0 }) };
    r.root = { getBoundingClientRect: () => ({ top: 68, bottom: 800 }), contains: () => false };
    r.articleEl = surface(380, cardY + 158, 680, 800); r.contents = surface(1216, 68, 200, 600); r.gameSections = [];
    const target = { cx: 86.4, cy: 375.4, vw: 1440, _paneFraction: 0 }, before = card.getBoundingClientRect();
    const fixed = r.frameExecution(target, n), point = { x: 720 - fixed.cx, y: 450 - fixed.cy };
    assert.ok(point.y - 17 > toast.getBoundingClientRect().bottom, "the whole upper orb clears the announcer");
    assert.ok(point.y + 49 < r.articleEl.getBoundingClientRect().top, "both orbs clear the article");
    assert.ok(point.x > 17 && point.x + 17 + 11 + 110 < 1216, "the whole name clears the index");
    if (reward) assert.ok(point.x + 138 <= 620 || point.x - 17 >= 920 || point.y + 49 <= 90 || point.y - 17 >= 190,
      "the portal-owned reward is occupied even though it is not in the wrap");
    if (cardY > 70.59375) assert.ok(point.y < cardY, "the original above-card bound survives wherever its band exists");
    assert.deepEqual(card.getBoundingClientRect(), before, "camera composition never moves the clicked card");
    assert.deepEqual(r.frameExecution(fixed, n), fixed, "a second pass cannot accumulate the correction");
    assert.equal(fixed.vw, target.vw, "the existing execution zoom and pane stamp survive");
    assert.equal(fixed._paneFraction, target._paneFraction);
  }
});

test("D-329: reading-view execution framing stays inside the node band the landing rows mount below", () => {
  // camera-continuity:287 at 390px: D-322 fitted the pair under the card (y323); the landing's rows
  // then mounted from y269 over it. The band is where the reading view frames the node anyway.
  globalThis.getComputedStyle = el => el.style;
  const surface = (left, top, width, height) => ({ isConnected: true, style: { opacity: "1" },
    getBoundingClientRect: () => ({ left, right: left + width, top, bottom: top + height, width, height }) });
  const n = { idx: 0, pi: 1, x: 0, y: 0 }, partner = { idx: 1, x: 0, y: 32 };
  const card = surface(0, 78, 150, 144), toast = surface(27, 30, 336, 37);
  const r = Object.create(Reader.prototype), a = r.app = { W: 390, H: 844, graphW: 16000, nodes: [n, partner],
    _execution: { card }, evRef: { current: toast }, accountRef: {}, shareCueRef: {}, _challengeRewardEl: null,
    wrapRef: { current: { querySelectorAll: () => [] } }, _LY: q => q.y, get: (key, fallback) => fallback,
    _nodeHalfW: () => 17, _labelWidthPx: () => 110, pairMid: () => ({ x: 0, y: 16 }), _paneLayout: () => ({ left: 0 }), _viewRect: () => ({ left: 0, right: 390, ...r.nodeBand, ...bars }) };
  let bars = null;
  r.root = { getBoundingClientRect: () => ({ top: 78, bottom: 754 }), contains: () => false };
  r.articleEl = surface(12, 234, 366, 520); r.contents = null; r.gameSections = [];
  r.nodeBand = { top: 78, bottom: 214, height: 136 };
  const fixed = r.frameExecution({ cx: 0, cy: 0, vw: 390, _paneFraction: 0 }, n), p = { x: 195 - fixed.cx, y: 422 - fixed.cy };
  assert.ok(p.y - 36 >= 78 && p.y + 56 <= 214, "the reserved pair box sits inside the node band: " + JSON.stringify(p));
  assert.ok(p.x - 17 >= 150 + 4, "and beside the card, never under it");
  // v1.437.3: the ring of the chance (44 px here, and its line) is part of what has to fit, and the band is the one that is to be seen: a story lays its bars over it
  assert.ok(p.x - 48 >= 150 + 4 && p.y - 48 >= 78 && p.y + 48 <= 214, "with the whole ring of its chance: " + JSON.stringify(p));
  bars = { top: 78, bottom: 190 };   // (the pair stands at the band's foot: that is where a bar bites)
  const told = 422 - r.frameExecution({ cx: 0, cy: 0, vw: 390, _paneFraction: 0 }, n).cy;
  assert.ok(told - 48 >= 78 && told + 56 <= 190, "and between a story's bars, where it has some: " + told);
  bars = null;
  r.nodeBand = null;
  const free = r.frameExecution({ cx: 0, cy: 0, vw: 390, _paneFraction: 0 }, n);
  assert.notDeepEqual(free, fixed, "without the band the free-space search answers differently (the control)");
});

test("execution framing before the first frame keeps the target instead of throwing", () => {
  // CI 48be3a910: 15 defending journeys threw "t._LY is not a function" from the frame
  // loop. updateCamera runs before draw, and a pumped advance draws only at its end.
  const r = Object.create(Reader.prototype);
  r.app = { W: 390, H: 844, graphW: 16000, nodes: [], _execution: { card: null } };
  const target = { cx: 12, cy: 34, vw: 390, _paneFraction: 0 };
  let framed;
  assert.doesNotThrow(() => { framed = r.frameExecution(target, { idx: 0, pi: -1, x: 0, y: 0 }); });
  assert.equal(framed, target, "no painted pair yet, so nothing to fit");
});

class Style {
  constructor(values = {}) { Object.assign(this, values); this.priorities = {}; }
  getPropertyValue(key) { return this[key] || ""; }
  getPropertyPriority(key) { return this.priorities[key] || ""; }
  setProperty(key, value, priority = "") { this[key] = value; this.priorities[key] = priority; }
}
function node(values = {}) {
  const attrs = new Set();
  return { style: new Style(values), dataset: {}, isConnected: true,
    setAttribute: key => attrs.add(key), hasAttribute: key => attrs.has(key), getAttribute: key => attrs.has(key) ? "" : null,
    removeAttribute: key => attrs.delete(key),
    toggleAttribute(key, on) { if (on) attrs.add(key); else attrs.delete(key); },
    // U59 c: a grid-width change looks for the first text block at the reader's top; these fixtures hold none.
    querySelectorAll: () => [],
    // v1.435.0: the reader puts the page's parts in the order they stand in, so these know theirs: a box keeps its list, and one of them asks it.
    kids: [],
    put(el, at) { const from = el.parentElement?.kids; if (from?.includes(el)) from.splice(from.indexOf(el), 1); el.parentElement = this; this.kids.splice(at(), 0, el); },
    append(el) { this.put(el, () => this.kids.length); }, appendChild(el) { this.append(el); },
    before(el) { const box = this.parentElement; if (box?.kids) box.put(el, () => box.kids.indexOf(this)); else el.parentElement = box; },
    after(el) { const box = this.parentElement; if (box?.kids) box.put(el, () => box.kids.indexOf(this) + 1); else el.parentElement = box; },
    contains: () => false,
    compareDocumentPosition(el) { const kids = this.parentElement?.kids || [], i = kids.indexOf(this), j = kids.indexOf(el); return i < 0 || j < 0 ? 1 : j > i ? 4 : 2; },
    remove() { this.isConnected = false; },
  };
}
function fixture(adopted = true) {
  globalThis.window = { innerWidth: 390, innerHeight: 844 }; globalThis.innerHeight = 844; globalThis.document = { activeElement: null };
  globalThis.getComputedStyle = el => el.style;
  const a = new Component({}), r = a._reader = Object.create(Reader.prototype);
  // HIDESEC2: noticeMap is a constructor field (a closed part's messages), so a reader built without its constructor names it, as gameHomes.
  Object.assign(r, { app: a, path: "/Positions/Mount/Bottom", gameTop: 180, gameHomes: new Map(), noticeMap: new Map(),
    resize: { observe() {}, unobserve() {} }, on: part => part !== "book" });
  r.root = node({ top: "68px", height: "682px" }); r.root.scrollTop = 50;
  r.root.getBoundingClientRect = () => ({ top: +parseFloat(r.root.style.top), bottom: 750 });
  r.game = node({ height: adopted ? "626.75px" : "0px" });
  r.game.getBoundingClientRect = () => ({ top: parseFloat(r.root.style.top) - r.root.scrollTop, height: parseFloat(r.game.style.height) });
  r.articleEl = node(); r.mediaHome = node(); r.ground = node(); r.sections = [];
  r.articleEl.getBoundingClientRect = () => ({ left: 12, right: 378, width: 366 });
  // D-338: the closed-part labels, Moves first; an open part hides its label.
  // v1.253.0 (#354's round-7 review): every layout pass paints a part's label, row and aria from one answer, so each carries its toggle.
  r.gameSections = [{ part: "hand", title: "Moves", card: node(), toggle: node() }, { part: "card", title: "Questions", card: node(), toggle: node() }];
  for (const s of r.gameSections) r.game.append(s.card);
  r.game.append(r.mediaHome);
  // v1.253.0 (U114 a): the shelf is retired; the reader lays out once installed (`hooked`), and ends where the fixture's
  // retired dock used to end it, at 750 (`_readerReserve` below), so every coordinate here keeps its meaning.
  r.hooked = true;
  const wrap = node(); wrap.querySelector = () => null; a.wrapRef.current = wrap;
  const row = a.optionsRef.current = node({ top: "430.5px", bottom: "auto", paddingTop: "8px" });
  row.parentElement = adopted ? r.game : wrap; row.fixtureHeight = 196.25;
  if (adopted) { row.setAttribute("data-reader-game-part"); r.gameHomes.set(row, {}); }
  row.getBoundingClientRect = () => {
    if (row.parentElement !== r.game) return { top: 520, bottom: 716.25, height: 196.25 };
    const top = r.game.getBoundingClientRect().top + parseFloat(row.style.top);
    return { top, bottom: top + row.fixtureHeight, height: row.fixtureHeight };
  };
  Object.assign(a, { W: 390, H: 844, _paneLayout: () => ({ width: window.innerWidth, center: window.innerWidth / 2 }),
    // D-351's hold is the app's decision (journeys pin it); these units lay out a published landing.
    _readerReserve: () => window.innerHeight - 750, _handShown: () => true, isMobile: () => true, _readerHold: () => 0 });
  return { a, r, row };
}
function choose(f) {
  const { a, r, row } = f, opt = {};
  const stand = node(); stand._ngDock = { w: 390, h: 844, bottom: NaN };
  a._optionCards = [{ opt, card: { getBoundingClientRect: () => ({ top: 492.75 }) } }];
  a.executionCard = () => stand;
  new Function("app", "reader", "const rect = el => el.getBoundingClientRect();\n" + wrapper)(a, r);
  assert.equal(a.executionCard(opt), stand);
  a._execution = { card: stand, result: false };
  return stand;
}

test("native capture measures label clearance and replaces container bottom with the shared viewport datum", () => {
  const f = fixture(), card = choose(f);
  assert.equal(card.style.marginTop, "36.25px");
  assert.equal(f.a._landDatum().tray, 199.25);
  assert.deepEqual(card._ngDock.reader, { rowTop: 430.5, height: 626.75, rowHeight: 196.25 });
});

test("teardown and result display keep the same native row and article reservation", () => {
  const f = fixture(); choose(f);
  f.row.fixtureHeight = 180; // removing taller siblings must not pull the article over the choice
  for (const result of [false, true]) {
    f.a._execution.result = result;
    f.r.gameTop = 32;
    f.r.layoutNow();
    assert.equal(f.row.style.top, "430.5px");
    // v1.253.0: the fixture lays out the article's flow, its only layout now (U114 a), which ends one 8px phone step under the
    // hand: the reservation never shrinks below the snapshot (626.75), and the flow adds its step (16px since v1.435.0, 634.75 before).
    assert.equal(f.r.game.style.height, "642.75px");
    assert.equal(f.row.getBoundingClientRect().top, 448.5);
  }
});

test("native layout leaves Inspect's horizontal animation to its own writer", () => {
  const f = fixture();
  for (const transform of ["translateX(-846px)", "translateX(24px)", "none"]) {
    f.row.style.transform = transform;
    f.r.layoutNow();
    f.r.layoutNow();
    assert.equal(f.row.style.transform, transform);
    assert.equal(f.row.style.getPropertyPriority("transform"), "");
  }
});

// STALE CONTRACT (D-338, owner): no header names Moves or Questions, and Moves leads the flow under
// the node band; an open part's label is hidden. The reservation and the snapshot claims are kept.
// STALE CONTRACT (D-368, 2abde91be): layout C removed the lifted Videos section and gives Moves
// the parts' 8px phone step below the band. Keep the exact band, hidden-label, end-gap and snapshot
// claims; only the two zero-gap coordinates migrate (186 -> 194, 390.25 -> 398.25).
// v1.435.0: the map has all but the moves and the video's edge (`NG_SPACE`: 844 - 302 = 542, from the reader's top at 68: 474, WAS 186), and the
// parts' step is 16px at every width (WAS 8 on a phone): 474 + 16 = 490, and 490 + the row's 196.25 + 16 = 702.25.
test("Book reserves its node band, with no part header, without changing an execution snapshot", () => {
  const f = fixture();
  f.r.on = () => true;
  f.r.layoutNow();
  assert.deepEqual(f.r.nodeBand, { top: 68, bottom: 542, height: 474 }, "D-349: a phone band holds a move's execution box");
  assert.deepEqual(f.r.gameSections.map(s => s.card.hidden), [true, true], "an open part shows no label");
  assert.equal(f.row.style.top, "490px", "Moves follows the node band at the parts' step");
  assert.equal(f.r.game.style.height, "702.25px", "the flow ends one gap below the hand");
  choose(f);
  const snapshot = f.a._execution.card._ngDock.reader;
  f.r.gameTop = 6;
  f.r.layoutNow();
  assert.equal(parseFloat(f.row.style.top), snapshot.rowTop);
  assert.equal(parseFloat(f.r.game.style.height), snapshot.height);
});

// D-433 (2026-10-26), D-370 adapted to U35: question-first lets the phone
// reveal/answer without scrolling. Native handoff and result restoration survive.
for (const height of [844, 631]) test(`a live phone catch at ${height} puts its question first and holds its band through the pick`, () => {
  const f = fixture(), { a, r, row } = f;
  window.innerHeight = a.H = height;
  r.on = () => true; a._layerOn = () => true;
  a._defensePressure = true; a._landMode = "defense";
  const card = a._landEl = node(); card.parentElement = r.game; r.gameHomes.set(card, {});
  card.querySelector = () => null; // v1.253.0: the layout asks the card for its Answer for Points and its ✕ (#354's review, finding 3)
  card.classList = { contains: () => true };
  card.getBoundingClientRect = () => ({ top: parseFloat(card.style.top) || 0, width: 286, height: 352.25 });
  r.layoutNow();
  const band = height < 700 ? 80 : 144;
  assert.equal(r.nodeBand.height, band, "D-433: the live band fits the phone question");
  assert.equal(parseFloat(card.style.top), band + 16, "the question leads directly after the band");
  assert.ok(parseFloat(row.style.top) >= parseFloat(card.style.top) + 352.25 + 16, "native Moves follows the question without overlap");
  a._landMode = null; a._landEl = null; // clearLandCard at the pick must not end the live catch.
  r.layoutNow();
  assert.equal(r.nodeBand.height, band, "the pick retains the small band");
  a._defensePressure = false;
  r.layoutNow();
  assert.equal(r.nodeBand.height, height - 302 - 68, "the result restores the usual band");
  assert.equal(a.wrapRef.current.hasAttribute("data-phone-catch"), false, "the live-catch marker ends with the result");
});

for (const release of ["resize", "reading", "arrival"]) {
  test(`${release} releases the native reservation through the existing execution owner`, () => {
    const f = fixture(); choose(f);
    if (release === "resize") window.innerWidth = 500;
    if (release === "reading") f.r.interacting = true;
    if (release === "arrival") f.a.clearExecution();
    assert.equal(f.a._executionDock(), null);
    f.r.layoutNow();
    // v1.253.0: released into the article's flow (its only layout, U114 a): Moves under the node band, as "Book reserves its node band".
    assert.equal(f.row.style.top, "490px");
    assert.equal(f.r.game.style.height, "702.25px");
  });
}

test("adoption during an existing fixed execution translates its measured rectangle once", () => {
  const f = fixture(false), card = node();
  card._ngDock = { w: 390, h: 844, bottom: 127.75 };
  f.a._execution = { card };
  f.r.layoutNow();
  assert.equal(f.row.parentElement, f.r.game);
  assert.equal(f.row.id, "reader-hand-body", "adoption publishes the named eye's actual target");
  assert.deepEqual(card._ngDock.reader, { rowTop: 502, height: 698.25, rowHeight: 196.25 });
  assert.equal(f.row.getBoundingClientRect().top, 520);
  const snapshot = card._ngDock.reader;
  f.r.layoutNow();
  assert.equal(card._ngDock.reader, snapshot, "later passes cannot recapture the reservation");
  assert.equal(f.row.getBoundingClientRect().top, 520);
});

test("startExecution uses the shared bottom only for the fixed home", () => {
  for (const adopted of [false, true]) {
    const { a, row } = fixture(adopted), card = node(); card._ngDock = {};
    let reads = 0;
    a._landDatum = () => { reads++; return { tray: 199.25 }; };
    a._placeOnTable = () => {};
    a.startExecution({ idx: 1 }, card);
    assert.equal(row.style.bottom, adopted ? "auto" : "199.25px");
    assert.equal(reads, adopted ? 0 : 1);
  }
});

// v1.253.0 (U114 a): the shelf is retired, so the article is the reader's one frame writer; the replay bar keeps its own.
test("the article has one frame writer while fixed replay keeps its own writer", () => {
  const { a, r } = fixture();
  window.innerWidth = a.W = 1440;
  a.isMobile = () => false; a._compactLandDeck = () => false;
  let center = 800;
  a._paneLayout = () => ({ center, width: 2 * (1440 - center) });
  const replay = a._replayEl = node(); replay.offsetWidth = 360;
  let pending, queued = 0;
  const original = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = callback => { pending = callback; queued++; return 1; };
  try {
    for (let i = 0; i < 4; i++) a._layoutLandHorizontal();
    assert.equal(replay.style.left, "800px", "fixed replay still follows the pane immediately");
    assert.equal(queued, 1, "one coalesced native layout");
    pending();
    assert.equal(parseFloat(r.articleEl.style["margin-left"]) + parseFloat(r.articleEl.style.width) / 2, center);
    // With no legacy writer left at all, the article still schedules its own layout.
    a._replayEl = null; center = 860;
    a._layoutLandHorizontal();
    assert.equal(queued, 2);
    pending();
    assert.equal(parseFloat(r.articleEl.style["margin-left"]) + parseFloat(r.articleEl.style.width) / 2, center);
  } finally {
    if (original) globalThis.requestAnimationFrame = original;
    else delete globalThis.requestAnimationFrame;
  }
});

console.log("reader handoff: layout, band and reservation cases; real browser geometry is pinned separately");

// v1.434.0: _landFilmMoved came here from the app's file. Since v1.282.0 a film plays in the theater, so no journey has one playing in the box that
// moves; where a browser has no moveBefore, the move still has to stop the old document and forget its player (row fallback-stale-player).
test("a film's box moved without moveBefore stops what plays in it, and marks it to be bound anew", () => {
  const calls = [], frame = { src: "https://player.example/embed", removeAttribute: (name) => calls.push("no " + name) };
  const playing = { _expanded: true, _player: {}, _loop: setInterval(() => {}, 1e6).unref(), _mediaGeneration: 3, querySelector: () => frame }, idle = { _expanded: false, _player: null, querySelector: () => { throw Error("a clip that is not open is left alone"); } };
  const target = { isConnected: true, appendChild: () => calls.push("moved") }, host = { isConnected: true, parentElement: {}, toggleAttribute() {}, querySelectorAll: () => [playing, idle] };
  const reader = Object.create(Reader.prototype); Object.assign(reader, { media: host, app: { _landFilmEl: host, pauseLandFilm: () => calls.push("paused"), _dockLandFilm: () => calls.push("docked") } });
  reader.place(target);
  assert.deepEqual(calls, ["paused", "moved", "no srcdoc", "docked"]);
  assert.deepEqual([playing._mediaPaused, playing._mediaStale, playing._mediaGeneration, playing._player, playing._loop, frame.src], [true, true, 4, null, null, "about:blank"]);
  assert.equal(idle._mediaStale, undefined);
});
