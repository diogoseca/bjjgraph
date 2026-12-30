// The introduction's core (v1.430.0), neural/src/intro.src.js: when a story begins, and that a telling's file which fails or kills its
// page is given up. No browser: the app is a stand-in with the few fields `ngIntro` asks, and a telling's file is a `data:` module, so it
// runs for real when it is fetched. What is seen and pressed is e2e/journeys/introduction.spec.ts.
//   1. a try is counted before the file runs   2. a file that does not load   3. when the group is drawn, and over whom not   4. the story is
//   the first thing that lands, or there is none   5. an article is not stopped: the line, for whom, what its press does, and a reload
//   6. what a move does is said in one short line   7. a story that breaks gives the page back   8. a slow file, and what was begun meanwhile
//   9. a card played or a question answered where no story stands ends the one left in the middle   10. a telling that has left the test (`light`,
//   `film`, `map`), or no group's name at all: asked for in the address, and held by a device, the app opens as it always does
//   11. the front page waits (v1.437.0): whom no story is meant for gets the map at rest, asked for from here; the stand-in's app begins at once, as in test mode
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Intro, ngFront, ngIntro, ngIntroLine } from "../neural/src/intro.src.js";
import { IntroDevice } from "../neural/src/intro-draw.src.js";

const PLAY = Intro.prototype.play;   // (`device` lays a stand-in over it)
const KEY = "bjj_onboarding", tick = (ms) => new Promise((ok) => setTimeout(ok, ms));
const node = (tag) => ({ tag, dataset: {}, style: {}, kids: [], append(...k) { this.kids.push(...k); }, setAttribute(k, v) { this[k] = v; }, prepend(k) { this.kids.unshift(k); }, remove() { this.gone = true; } });
globalThis.innerWidth = 390; globalThis.innerHeight = 631; let files = 0;
const seen = []; globalThis.MutationObserver = class { constructor(cb) { Object.assign(this, { cb, on: false }); seen.push(this); } observe(at, of) { Object.assign(this, { at, of, on: true }); } disconnect() { this.on = false; } };
const HANGS = "await new Promise(() => {})";   // the file never comes to its end, as on a page that is gone: nothing after it runs
function device() {
  const rows = new Map(), store = { get length() { return rows.size; }, key: (i) => [...rows.keys()][i], getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: (k) => rows.delete(k) };
  const d = { store, sent: [], fetched: [], ahead: [], lines: [], played: [], get key() { return JSON.parse(store.getItem(KEY)); },
    /** One page: its app, and the introduction asked for, by the app at its start on the front page and by the reader elsewhere. `file`: what the
     *  telling's file does when it runs. `frame(t)`: the app's own question at the end of its opening's first part, t s after the map stood. */
    page({ file = HANGS, slug = "index", rng = 0.6, app = {}, look = null, now, reload = false, nav } = {}) {
      const w = { navigator: nav, localStorage: store, location: { search: "" }, posthog: { __loaded: true, capture: (e, p) => d.sent.push([e.replace("neural_onboarding_", ""), p.step, p.why].filter((x) => x != null).join(" ")), register() {}, set_config() {}, config: {} } };
      globalThis.window = w; globalThis.localStorage = store; globalThis.location = { search: look == null ? "" : "?onboarding=" + look, pathname: slug === "index" ? "/" : "/" + slug };
      globalThis.document = { createElement: node, body: { dataset: { slug } }, head: { append: (l) => d.ahead.push([l.rel, l.href]) } };
      performance.getEntriesByType = () => [{ type: reload ? "reload" : "navigate" }];
      globalThis.__fetched = (name) => { d.fetched.push([name, d.key?.r]); };
      const a = { get: (key, v) => v, isTest: () => true, _returningVisitor: () => false, _auth: () => null, rng: () => rng, _reducedMotion: () => false, posNodeForId: () => 0, nodes: [{}], wrapRef: { current: { dataset: {} } }, modalRef: { current: { style: {} } }, _introHold: (t) => t < 1.3, __ngRoot: { append: (l) => d.lines.push(l) },
        track(e, p) { w.posthog.capture(e, p); }, _appAsset: (f) => "data:text/javascript," + encodeURIComponent(`globalThis.__fetched("${f}");${file};//${++files}`), ...app };
      const p = { a, rolled: null, frame(t) { if (!a.introDone && !a._introHold?.(t)) { a.introDone = true; p.rolled = t; } return p.rolled; } };
      Intro.prototype.play = async function (make, passed, first) { d.played.push([make, passed, first, a.introDone, a._introHold]); d.story = this; };   // what it shows is the journey's
      p.done = slug === "index" && !now ? ngFront(a) : ngIntro(a, look, now);
      return p;
    } };
  return d;
}

/** An article that stands, for the reader's side. */
const article = (more) => { const r = { root: Object.assign(node("section"), { dataset: { readerReady: "true" } }), game: node("div"), body: Object.assign(node("div"), { isConnected: true }), left: 0, leaveReading() { this.left++; }, layouts: 0, layout() { this.layouts++; }, ...more }; return { r, app: { _readerIntent: true, _reader: r, requestFrame() {} } }; };

test("1. a try is counted before the telling's file runs: one that kills its page while it loads comes three times, then never", async () => {
  const d = device();
  for (let i = 0; i < 8; i++) { const p = d.page(); await tick(5); p.frame(1); await tick(30); }
  assert.deepEqual(d.fetched, [["intro-film.js", 1], ["intro-film.js", 2], ["intro-film.js", 3]]); assert.deepEqual(d.sent, ["drawn", "left 1 failed"]); assert.equal(d.key.d, 1);
});

test("2. a telling's file that does not load is told, the app is not touched, and its opening goes on at once", async () => {
  for (const file of ["throw new Error('gone')", "export const other = 1"]) {
    const d = device(), p = d.page({ file, app: { rollFromPosition() { throw new Error("touched"); }, setPaused() { throw new Error("touched"); } } }); await tick(5); assert.equal(p.frame(1), null); await p.done;
    assert.deepEqual(d.sent, ["drawn", "left 1 failed"], file); assert.equal(d.key.d, 1); assert.ok(!Object.hasOwn(p.a, "fx")); assert.equal(p.frame(1.1), 1.1, "long before the limit"); assert.deepEqual(d.played, []);
    const q = d.page(); await q.done; assert.equal(q.frame(0.1), 0.1, "and the next page waits for nothing"); assert.equal(d.fetched.length, 1);
  }
});

test("3. drawn when the app is ready to choose its first place, in every group alike, and over nobody who has begun something of their own", async () => {
  for (const [g, rng, file] of [["today", 0.1], ["watch", 0.6, "intro-film.js"], ["pick", 0.9, "intro-film.js"]]) {
    const d = device(), p = d.page({ rng }); await tick(20);
    assert.deepEqual([d.sent, d.store.getItem(KEY), d.fetched], [[], null, []], g + ": nothing is drawn, kept or run while the map is on its way");
    assert.deepEqual(d.ahead.map(([rel, href]) => [rel, href.includes(file)]), file ? [["modulepreload", true]] : [], g + ": its file is fetched ahead, `today` has none");
    assert.equal(p.frame(0.4), null, "the opening waits"); await tick(20); assert.deepEqual([d.sent, d.key.g], [["drawn"], g]); assert.deepEqual(d.fetched.map((f) => f[0]), file ? [file] : []);
    if (!file) { await p.done; assert.equal(p.frame(0.5), 0.5, "`today`: the opening goes on by the next frame"); assert.equal(p.a._introHold, null); }
  }
  for (const app of [{ _refPage: true }, { _sharedIncoming: { items: [] } }, { _staged: 3 }, { currentPos: 3 }, { deckShown: true }, { _readerIntent: true }, { modalRef: { current: { style: { display: "flex" } } } }]) {
    const e = device(), p = e.page({ app }); await tick(5); p.frame(1); await p.done; assert.deepEqual([e.sent, e.store.getItem(KEY), p.frame(1.1)], [[], null, 1.1], JSON.stringify(app));
  }
  const gone = device(), q = gone.page({ app: { __ngDestroyed: true } }); await q.done; assert.deepEqual([gone.sent, gone.ahead], [[], []]);
  const l = device(), x = l.page({ look: "nonsense" }); await x.done; const y = l.page({ look: "today" }); await tick(5); y.frame(1); await y.done; assert.deepEqual([x.frame(0), y.frame(1.1), l.sent, l.ahead, l.store.getItem(KEY)], [0, 1.1, [], [], null]);
});

test("4. the story's place is the first thing that lands, or the visit has no story", async () => {
  const MAKES = "export const tell = 7", SLOW = "await new Promise((ok) => setTimeout(ok, 1800)); export const tell = 7", SOON = "await new Promise((ok) => setTimeout(ok, 80)); export const tell = 7";
  const d = device(), p = d.page({ file: MAKES }); await tick(5); p.frame(1); await p.done;
  assert.deepEqual(d.played, [[7, 0, true, true, null]], "it begins as the first landing, the app's own opening told that it is over"); assert.equal(p.frame(1.1), null, "and the app lands nowhere by itself");
  // left in the middle, the page loaded again: the same, from the step after the last one passed
  d.store.setItem(KEY, JSON.stringify({ ...d.key, s: 2 })); const again = d.page({ file: MAKES, rng: 0.1 }); await tick(5); assert.match(d.ahead.at(-1)[1], /intro-film/, "its own group's file, whatever a new draw would say"); again.frame(1); await again.done; assert.deepEqual(d.played.at(-1).slice(1, 3), [2, true]); assert.deepEqual(d.sent, ["drawn"]);
  // its file is late: the opening is held to its limit and no longer, with a word on the map, and what comes after that begins nothing
  const e = device(), late = e.page({ file: SLOW }); await tick(5); assert.equal(late.frame(0.2), null); await tick(200); assert.deepEqual([e.lines, late.frame(0.4)], [[], null], "a short wait says nothing");
  await tick(400); assert.deepEqual([e.lines.map((l) => [l.role, l.innerHTML, !!l.gone]), late.frame(0.8)], [[["status", "Setting up your first roll\u2026", false]], null], "a longer one has a word");
  await tick(600); assert.equal(late.frame(9), null, "1.2 s of the clock, whatever the app's says"); await late.done; assert.equal(late.frame(9.1), 9.1); assert.deepEqual([e.sent, e.lines[0].gone], [["drawn", "left 1 late"], true]);
  await tick(500); assert.deepEqual([e.fetched.length, e.played, e.key.d], [1, [], 1], "no second beginning"); const next = e.page({ file: MAKES }); await next.done; assert.equal(next.frame(0), 0, "nor on a later visit");
  const k = device(), lock = k.page({ nav: { locks: { request: () => new Promise(() => {}) } } }); await tick(5); lock.frame(1);   // nor does a browser that never answers whether another tab is drawing
  const h = device(), hangs = h.page(); await tick(5); hangs.frame(1); await hangs.done; assert.deepEqual([h.sent, hangs.frame(1.1)], [["drawn", "left 1 late"], 1.1], "one that never comes is told at the limit"); assert.deepEqual([k.sent, k.fetched, lock.frame(1.1)], [[], [], 1.1]);
  assert.deepEqual(d.lines, [], "nothing was said where the file was there");
  // the introduction's own file is late: nobody is drawn, whatever their group would have been
  const n = device(), slow = n.page({ app: { introDone: true } }); await slow.done; assert.deepEqual([n.sent, n.store.getItem(KEY), n.ahead], [[], null, []]);
  // somebody opens the drawer while the file is on its way: their game is not stopped
  const o = device(), own = o.page({ file: SOON }); await tick(5); own.frame(1); await tick(20); own.a.deckShown = true; await own.done; assert.deepEqual([o.sent, o.played, own.frame(1.2)], [["drawn", "left 1 busy"], [], 1.2], "...and it is not told as a skip: they saw no story");
  // on request: anywhere from Settings, at once, and nothing is kept
  const m = device(), s = m.page({ look: "pick", now: true, slug: "Systems/x", file: MAKES }); await s.done; assert.deepEqual([m.played.map((q) => q.slice(0, 3)), m.sent, m.store.getItem(KEY)], [[[7, 0, undefined]], [], null]);
  const t = device(); await t.page({ look: "today", now: true, slug: "Systems/x" }).done; assert.deepEqual(t.fetched, []);
  const f = device(), fa = f.page({ file: MAKES, app: article().app }).a; await ngIntro(fa, null); assert.deepEqual([f.sent, f.played], [[], []], "the reader's own question on the front page begins nothing");
});

test("5. an article is not stopped: one quiet line for a newcomer whose group has a story, once, and its press begins that story", async () => {
  const open = async (d, o = {}, more = {}) => { const { r, app } = article(more); await d.page({ slug: "Positions/Mount", ...o, app: { ...app, ...o.app } }).done; return r; };
  const d = device(), r = await open(d), leave = Object.getOwnPropertyDescriptor(article().r, "leaveReading").value, [line] = r.game.kids; assert.equal(line.kids[0].innerHTML, "Show me how it works");
  assert.match(line.style.cssText, /position:absolute/, "it takes no room"); assert.deepEqual([r.body.kids, r.layouts, r.meterEl], [[], 0, undefined], "and the article is not touched");
  assert.deepEqual([d.sent, d.key.how, d.key.b, d.fetched], [["drawn"], "asked", 0, []], "drawn as asked for, and nothing has begun");
  line.kids[0].onclick(); await tick(30); assert.deepEqual([line.gone, d.key.b, d.fetched], [true, 1, [["intro-film.js", 1]]]); assert.equal(String(r.leaveReading), String(leave), "the reader has its own again"); assert.equal(seen.at(-1).on, false);
  const again = device(); await open(again); assert.deepEqual((await open(again)).game.kids, [], "one page only"); assert.deepEqual(again.sent, ["drawn"]);
  const t = device(); assert.deepEqual((await open(t, { rng: 0.1 })).game.kids, [], "`today` has no line"); assert.deepEqual([t.sent, t.key.how, t.key.d], [["drawn"], "asked", 1]);
  for (const [o, more] of [[{ app: { _returningVisitor: () => true } }], [{ app: { _sharedIncoming: { items: [] } } }], [{ app: { _readerIntent: false } }], [{ app: { _reader: null } }], [{}, { body: null }]]) {
    const e = device(), q = await open(e, o, more); assert.deepEqual([e.sent, e.store.getItem(KEY), q.game.kids], [[], null, []], JSON.stringify([o, Object.keys(more || {})]));
  }
  // the reading ends, or another page comes: the line goes, nothing begins, and the reader's own way out has run, once
  const roll = device(), a = await open(roll); a.leaveReading(); assert.deepEqual([a.game.kids[0].gone, a.left, roll.key.b, roll.fetched], [true, 1, 0, []], "a roll was begun"); a.leaveReading(); assert.equal(a.left, 2);
  const turn = device(), b = await open(turn), w = seen.at(-1); assert.deepEqual([w.at, w.of, w.on], [b.root, { attributeFilter: ["data-reader-path"] }, true]); w.cb(); assert.deepEqual([b.game.kids[0].gone, w.on, b.left], [true, false, 0], "another page came");
  for (const [wait, what] of [[{ ready: "false" }, "not before the article stands"], [{ ready: "true", op: { boardDone: false } }, "nor while the opening runs"]]) {
    const late = device(), slow = article(); slow.r.root.dataset.readerReady = wait.ready; if (wait.op) slow.app._camOpen = wait.op;
    const p = late.page({ slug: "Positions/Mount", app: slow.app }); await tick(250); assert.deepEqual(late.sent, [], what);
    slow.r.root.dataset.readerReady = "true"; if (wait.op) Object.assign(wait.op, { boardDone: true, landed: true }); await p.done; assert.equal(slow.r.game.kids.length, 1);
  }
  // asked for and left in the middle: loaded again, the page has its line once more, and it goes on where it was. No other page has it
  const half = device(), h = await open(half); h.game.kids[0].kids[0].onclick(); await tick(20); half.store.setItem(KEY, JSON.stringify({ ...half.key, s: 3 }));
  assert.deepEqual((await open(half)).game.kids, [], "another article"); const back = (await open(half, { reload: true, file: "export const tell = 7" })).game.kids; assert.equal(back.length, 1); back[0].kids[0].onclick(); await tick(30); assert.deepEqual(half.played, [[7, 3, undefined, undefined, half.played[0][4]]]); assert.deepEqual(half.sent, ["drawn"]);
  // asked for in the address: the line of that telling, and nothing is kept; a name that is no group draws nobody
  const look = device(), named = (await open(look, { look: "pick", file: "export const tell = 7" })).game.kids; named[0].kids[0].onclick(); await tick(20); assert.deepEqual([look.fetched[0][0], look.played.length, look.sent, look.store.getItem(KEY)], ["intro-film.js", 1, [], null]); assert.equal(look.story.group, "pick");
  const odd = device(); assert.deepEqual([(await open(odd, { look: "nonsense" })).game.kids, odd.sent], [[], []]);
  const unasked = device(); await open(unasked); assert.deepEqual((await open(unasked, { reload: true })).game.kids, [], "never pressed: once is once");
  const auto = device(), fp = auto.page(); await tick(5); fp.frame(1); await tick(20); assert.equal(auto.key.b, 1); assert.deepEqual((await open(auto, { reload: true })).game.kids, [], "the front page's story is gone on with there, not on an article");
  const gone = device(), old = article(), q = gone.page({ slug: "Positions/Mount", app: { ...old.app, rng() { old.r.body = Object.assign(node("div"), { isConnected: true }); return 0.6; } } }); await q.done;
  assert.deepEqual(old.r.game.kids, [], "another page was opened meanwhile: it does not get it");
});

test("6. what a move does is said in one short line, ten words at most, for every move there is", () => {
  const say = (t) => ngIntroLine("the line before it", t, true);
  assert.equal(ngIntroLine("You go for", "Americana from Side Control", undefined), "You go for Americana"); assert.equal(ngIntroLine("Opponent goes for", "Side Control Escape"), "Opponent goes for Side Control Escape");
  assert.equal(say("Your Americana from Side Control failed"), "Your Americana failed"); assert.equal(say("Your Kimura from Closed Guard was countered: you go to Mount"), "Your Kimura was countered");
  assert.equal(say("Opponent goes for Rear Naked Choke from Back Control"), "Opponent goes for Rear Naked Choke"); assert.equal(say("Your Mount to Armbar failed"), "Your Mount to Armbar failed");
  for (const [k, t, whole] of [["Opponent goes for Kimura", "It lands: you are in Mount, bottom", true], ["Answer", "3\u2026"], ["Caught", "Armbar locked in"], ["Transition lands", "Knee Slice Pass"], ["", ""]]) assert.equal(ngIntroLine(k, t, whole), "", "not the exchange, or told by the story itself: " + t);
  const graph = JSON.parse(readFileSync(new URL("../graph.json", import.meta.url), "utf8")), names = [...new Set([graph.transitions, graph.submissions].flatMap((d) => Object.values(d)).map((n) => n.name))].filter(Boolean); assert.ok(names.length > 1000, names.length + " names");
  const bad = names.flatMap((n) => [ngIntroLine("You go for", n), say("Your " + n + " failed"), say("Your " + n + " was countered: you go to Mount"), say("Opponent goes for " + n)]).filter((t) => t.split(/\s+/).length > 10 || / from |:/i.test(t) || !/^(You go for|Opponent goes for) \S|^Your \S.* (failed|was countered)$/.test(t)); assert.deepEqual(bad, []);
});

test("7. a story that breaks, as it starts or later, is told and taken down; where nothing had landed yet the page has its own opening after all", async () => {
  const boom = (at) => () => { throw new Error(at); }, warn = console.warn; console.warn = () => {};
  try {
    for (const [what, { mount = () => {}, make = () => ({}), steps = async () => {}, land }, first, done] of [
      ["the layer", { mount: boom("mount") }, true, false], ["the telling", { make: boom("make") }, true, false], ["the first step, before the roll", { steps: async () => boom("open")() }, true, false],
      ["later, at the place", { steps: async function () { this.app.currentPos = 4; throw new Error("say"); } }, true, true], ["asked for, on a bare map", { make: boom("make") }, false, true],
    ]) {
      const told = [], app = { _reducedMotion: () => false, introDone: true, _edge: {}, releaseCamera() {}, setPaused(p) { app.paused = p; }, requestFrame() { app.frames = (app.frames || 0) + 1; } };
      const s = Object.assign(new Intro(app, { leave: (why) => told.push(why) }), { mount, steps }); s.undo.push(() => told.push("undone"));
      await PLAY.call(s, make, 0, first); assert.deepEqual([told, s.on, app.paused, app.frames], [["failed", "undone"], false, false, 1], what); assert.equal(app.introDone, done, what + (done ? ": the game stays where it is" : ": the opening is the app's again"));
    }
  } finally { console.warn = warn; }
});

test("8. asked for, and its file slow: a page opened, a place or a move begun meanwhile is not taken away", async () => {
  const SOON = "await new Promise((ok) => setTimeout(ok, 60)); export const tell = 7";
  for (const [what, act, plays] of [["nothing", () => {}, 1], ["the drawer closed", (a) => { a.deckShown = false; }, 1], ["a place", (a) => { a.currentPos = 5; }, 0], ["a place staged", (a) => { a._staged = 5; }, 0], ["a move", (a) => { a._execution = { idx: 9 }; }, 0], ["another page", () => { globalThis.location.pathname = "/Positions/Mount"; }, 0]]) {
    const d = device(), p = d.page({ look: "pick", now: true, slug: "Systems/x", file: SOON, app: { deckShown: true, currentPos: 3 } }); await tick(20); act(p.a); await p.done; assert.equal(d.played.length, plays, what);
  }
  const d = device(), { r, app } = article(), p = d.page({ slug: "Positions/Mount", file: SOON, app }); await p.done; r.game.kids[0].kids[0].onclick(); await tick(20); p.a._staged = 5; await tick(80); assert.deepEqual([d.played, d.sent, d.key.d], [[], ["drawn", "left 1 busy"], 1]);
});

test("9. a story left in the middle is over with the first card played or question answered where none stands, an attack too, and without a word", async () => {
  const left = async () => { const d = device(), p = d.page(); await tick(5); p.frame(1); await tick(30); assert.deepEqual([d.key.b, d.key.d], [1, 0], "premise: begun, and not over"); return d; };
  const other = async (d, more = {}) => { const heard = [], { app } = article(), fx = (b, q) => { heard.push([b, q]); return "said"; }, p = d.page({ slug: "Positions/Mount/Top", app: { ...app, fx }, ...more }); await p.done; return { ...p, heard, fx }; };
  for (const beat of ["commit", "land_q_answered"]) {
    const d = await left(), { a, heard, fx } = await other(d); assert.notEqual(a.fx, fx, "premise: it listens"); a.fx("options_dealt"); a.fx("land_q_shown"); assert.equal(d.key.d, 0, "a place looked at is not play");
    assert.equal(a.fx(beat, { technique: "Kimura" }), "said"); assert.deepEqual(heard.at(-1), [beat, { technique: "Kimura" }], "the app hears its own beat as before"); assert.equal(d.key.d, 1, beat); assert.deepEqual(d.sent, ["drawn"]); assert.equal(a.fx, fx, "and hears no more of it");
    const front = d.page(); await front.done; assert.deepEqual([front.frame(0), d.fetched.length], [0, 1], beat + ": and the front page tells nothing more");
  }
  // on the front page too, where no story could stand: the drawer was open, or this file came when the app had its own opening already
  for (const app of [{ deckShown: true }, { introDone: true }]) { const d = await left(), p = d.page({ app: { fx() {}, ...app } }); await tick(5); p.frame(1); await p.done; assert.equal(d.key.d, 0); p.a.fx("commit"); assert.equal(d.key.d, 1, JSON.stringify(app)); }
  // a story that stands is not ended by its own card, asked for once more on its article or gone on with on the front page
  const d = device(), one = await other(d); one.a._reader.game.kids[0].kids[0].onclick(); await tick(20); d.store.setItem(KEY, JSON.stringify({ ...d.key, s: 3 })); const two = await other(d, { reload: true, file: "export const tell = 7" }); two.a._reader.game.kids[0].kids[0].onclick(); await tick(5);
  await tick(30); assert.equal(d.played.length, 1, "premise: gone on with"); assert.notEqual(two.a.fx, two.fx); d.story.dev.stand(true); assert.equal(two.a.fx, two.fx, "it listens no more once the story stands"); two.a.fx("commit"); assert.equal(d.key.d, 0, "its own move");
  // a story asked for in Settings lies over it: its beats are not taken from it
  const e = await left(), r = await other(e), below = r.a.fx, over = (b) => below.call(r.a, b); r.a.fx = over; r.a.fx("commit"); assert.equal(r.a.fx, over); assert.equal(e.key.d, 1);
  // nothing is laid over an app whose device owes no story
  const none = device(), fx = () => {}, p = none.page({ slug: "Positions/Mount/Top", app: { ...article().app, fx } }); await p.done; assert.equal(p.a.fx, fx);
});

test("10. a telling that has left the test, or a name nobody knows: in the address or in a device's key, the app opens as it always does, no file of it is asked for, and nobody is told or drawn", async () => {
  for (const g of ["light", "film", "map", "nonsense", ""]) {
    // an old link: the front page, an article and Settings' own way in
    const front = device(), p = front.page({ look: g }); await p.done; assert.equal(p.frame(0), 0, g + ": the opening waits for nothing"); assert.deepEqual([front.sent, front.ahead, front.fetched, front.lines, front.store.getItem(KEY)], [[], [], [], [], null], g);
    const read = device(), { r, app } = article(); await read.page({ look: g, slug: "Positions/Mount", app }).done; assert.deepEqual([r.game.kids, read.sent, read.store.getItem(KEY)], [[], [], null], g + ": an article has no line");
    const set = device(); await set.page({ look: g, now: true, slug: "Systems/x" }).done; assert.deepEqual([set.fetched, set.played, set.sent], [[], [], []], g);
    const later = front.page(); await tick(5); later.frame(1); await tick(20); assert.deepEqual([front.sent, front.key.g], [["drawn"], "watch"], g + ": and the next visit is a newcomer's as ever");
    // a device in the middle of it, just drawn, or asked and never begun
    for (const more of [{}, { s: 3, r: 1 }, { how: "asked", b: 0 }, { how: "asked", s: 1, r: 1 }, { s: 6, r: 1 }]) {
      const d = device(), what = g + " " + JSON.stringify(more); d.store.setItem(KEY, JSON.stringify({ g, how: "auto", s: 0, b: 1, r: 0, c: 2, l: 0, d: 0, p: "0000000", ...more }));
      const q = d.page({ file: "export const tell = 7" }); await tick(5); assert.equal(q.frame(0), 0, what + ": the opening goes on at once"); await q.done; assert.deepEqual([d.sent, d.ahead, d.fetched, d.played, d.lines], [[], [], [], [], []], what); assert.equal(d.key.d, 1, what);
      d.store.setItem(KEY, JSON.stringify({ ...d.key, d: 0 })); const a = article(), fx = () => {}; await d.page({ slug: "Positions/Mount", reload: true, app: { ...a.app, fx } }).done; assert.deepEqual([a.r.game.kids, d.sent, d.key.d], [[], [], 1], what + ": no line on an article, a reload neither"); assert.equal(Object.hasOwn(d, "story"), false);
    }
  }
});

test("11. the front page waits: `today` gets the map at rest and is drawn at its own moment, a story never does, and without that file all goes on as before", async () => {
  const waits = (rest = "globalThis.__rest.push(ready)", more) => { globalThis.__rest = []; const asked = []; return { asked, get: () => false, _appAsset: (f) => (asked.push(f), "data:text/javascript," + encodeURIComponent(f === "opening.js" ? `export const ngFront = (app, ready) => { ${rest} };//${++files}` : HANGS + "//" + ++files)), ...more }; };
  const d = device(), w = waits(), p = d.page({ rng: 0.1, app: w }); await tick(20);
  assert.deepEqual([w.asked, d.sent, d.store.getItem(KEY)], [["opening.js"], [], null], "asked for at once; nobody is drawn while the map is on its way"); assert.equal(__rest.length, 1);
  __rest[0](); await p.done; assert.deepEqual([d.sent, d.key.g, d.key.d], [["drawn"], "today", 1]);
  // (the button pressed before that moment: the roll begins in the same breath, and they are drawn all the same)
  const b = device(), q = b.page({ rng: 0.1, app: waits("globalThis.__rest.push(() => { ready(); app.currentPos = 3; })") }); await tick(20); __rest[0](); await q.done; assert.deepEqual(b.sent, ["drawn"]);
  const o = device(), r = o.page({ rng: 0.1, app: waits(undefined, { deckShown: true }) }); await tick(20); __rest[0](); await r.done; assert.deepEqual([o.sent, o.store.getItem(KEY)], [[], null], "nor one who has begun something of their own");
  // the visit after it: the introduction is over, and the map rests again
  const w2 = waits(), again = d.page({ app: w2 }); await tick(20); await again.done; assert.deepEqual([w2.asked, __rest.length, d.sent], [["opening.js"], 1, ["drawn"]]);
  for (const rng of [0.6, 0.9]) { const e = device(), v = waits(), s = e.page({ rng, app: v }); await tick(5); s.frame(1); await tick(20); assert.deepEqual([v.asked.includes("opening.js"), e.sent], [false, ["drawn"]], "a story comes instead of it"); }
  // a name nobody knows in the address: the map waits as for everybody, and nobody is drawn; a story left in the middle stays as it was
  for (const look of ["nonsense", "film", ""]) for (const key of [null, { g: "watch", how: "auto", s: 3, b: 1, r: 1, c: 2, l: 0, d: 0, p: "0000000" }]) {
    const x = device(), v = waits(); if (key) x.store.setItem(KEY, JSON.stringify(key)); await x.page({ look, app: v }).done;
    assert.deepEqual([v.asked, __rest.length, x.sent, x.store.getItem(KEY)], [["opening.js"], 1, [], key && JSON.stringify(key)], JSON.stringify(look) + ": as with no name at all, and no roll by itself");
  }
  const n = device(), gone = n.page({ rng: 0.1, app: waits("throw new Error('gone')") }); await tick(20); assert.equal(gone.frame(0.4), null); await tick(20); await gone.done; assert.deepEqual([n.sent, gone.frame(0.5)], [["drawn"], 0.5], "no such file: the roll starts by itself");
});

test("12. what a file of the app's lays over one of its methods while a story stands is there after it, and the story's own part of it is not", () => {
  // (place-view.js comes on a slow line in the middle of a story, and lays itself over `draw`: the story's end took it away again, and the map had its framings without its light)
  class App { draw(x) { return ["app", x]; } get() { return "app"; } }
  const app = new App(), told = Object.assign(Object.create(Intro.prototype), { app, undo: [] }), end = () => { for (const f of told.undo.reverse()) f(); told.undo = []; };
  told.over("draw", (was) => (x) => ["story", ...was.call(app, x)]); told.over("get", (was) => () => "story");
  assert.deepEqual([app.draw(1), app.get()], [["story", "app", 1], "story"], "premise: the story lies over both");
  const under = app.draw, late = app.draw = (x) => ["late", ...under(x)]; assert.deepEqual(app.draw(2), ["late", "story", "app", 2]);
  end(); assert.equal(app.draw, late, "what came later stays"); assert.deepEqual(app.draw(3), ["late", "app", 3], "and nothing of the story is in it");
  assert.equal(app.get(), "app"); assert.equal(Object.hasOwn(app, "get"), false, "what nobody laid over is the app's own again");
  // what stood there before the story is put back as it was
  told.over("draw", (was) => (x) => ["story", ...was(x)]); assert.deepEqual(app.draw(4), ["story", "late", "app", 4]); end(); assert.equal(app.draw, late);
});
