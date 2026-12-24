// The introduction's core (v1.427.0), neural/src/intro.src.js: when a story begins, and that a telling's file which fails or kills its
// page is given up. No browser: the app is a stand-in with the few fields `ngIntro` asks, and a telling's file is a `data:` module, so it
// runs for real when it is fetched. What is seen and pressed is e2e/journeys/introduction.spec.ts.
//   1. a try is counted before the file is fetched   2. a file that does not load   3. not before the landing stands, never over a
//   player who has begun something   4. on which pages   5. an article is not stopped: the line, for whom, and what its press does
import { test } from "node:test";
import assert from "node:assert/strict";
import { ngIntro } from "../neural/src/intro.src.js";

const KEY = "bjj_onboarding", tick = (ms) => new Promise((ok) => setTimeout(ok, ms));
const node = (tag) => ({ tag, dataset: {}, style: {}, kids: [], append(...k) { this.kids.push(...k); }, prepend(k) { this.kids.unshift(k); }, remove() { this.gone = true; } });
globalThis.innerWidth = 390; globalThis.innerHeight = 631; let files = 0;
const seen = []; globalThis.MutationObserver = class { constructor(cb) { Object.assign(this, { cb, on: false }); seen.push(this); } observe(at, of) { Object.assign(this, { at, of, on: true }); } disconnect() { this.on = false; } };
const HANGS = "await new Promise(() => {})";   // the file never comes to its end, as on a page that is gone: nothing after it runs
function device() {
  const rows = new Map(), store = { get length() { return rows.size; }, key: (i) => [...rows.keys()][i], getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: (k) => rows.delete(k) };
  const d = { store, sent: [], fetched: [], get key() { return JSON.parse(store.getItem(KEY)); },
    /** One page: its app, and the story asked for. `file`: what the telling's file does when it runs. */
    page({ file = HANGS, slug = "index", rng = 0.6, app = {}, look = null, now, reload = false } = {}) {
      const w = { localStorage: store, location: { search: "" }, posthog: { __loaded: true, capture: (e, p) => d.sent.push([e.replace("neural_onboarding_", ""), p.step, p.why].filter((x) => x != null).join(" ")), register() {}, set_config() {}, config: {} } };
      globalThis.window = w; globalThis.localStorage = store; globalThis.document = { createElement: node, body: { dataset: { slug } }, visibilityState: "visible" };
      performance.getEntriesByType = () => [{ type: reload ? "reload" : "navigate" }];
      globalThis.__fetched = (name) => { d.fetched.push([name, d.key?.r]); };
      const a = { _returningVisitor: () => false, _auth: () => null, rng: () => rng, _reducedMotion: () => false, posNodeForId: () => 0, nodes: [{}], _optList: [{}], wrapRef: { current: { dataset: {} } }, modalRef: { current: { style: {} } },
        track(e, p) { w.posthog.capture(e, p); }, _appAsset: (f) => "data:text/javascript," + encodeURIComponent(`globalThis.__fetched("${f}");${file};//${++files}`), ...app };
      return { a, done: ngIntro(a, look, now) };
    } };
  return d;
}

test("1. a try is counted before the telling's file is fetched: one that kills its page while it loads comes three times, then never", async () => {
  const d = device();
  for (let i = 0; i < 8; i++) { d.page(); await tick(30); }
  assert.deepEqual(d.fetched, [["intro-film.js", 1], ["intro-film.js", 2], ["intro-film.js", 3]]); assert.deepEqual(d.sent, ["drawn", "left 1 failed"]); assert.equal(d.key.d, 1);
});

test("2. a telling's file that does not load is told, and the app is not touched", async () => {
  for (const file of ["throw new Error('gone')", "export const other = 1"]) {
    const d = device(), p = d.page({ file, app: { rollFromPosition() { throw new Error("touched"); }, setPaused() { throw new Error("touched"); } } }); await p.done;
    assert.deepEqual(d.sent, ["drawn", "left 1 failed"], file); assert.equal(d.key.d, 1); assert.ok(!Object.hasOwn(p.a, "fx"));
    await d.page().done; assert.equal(d.fetched.length, 1, "and it is not asked for again");
  }
});

test("3. nothing is drawn before the landing stands, nor over a player who has begun something of their own", async () => {
  const d = device(), p = d.page({ app: { _camOpen: { boardDone: false } } }); await tick(450); assert.deepEqual(d.sent, [], "the opening still runs");
  Object.assign(p.a._camOpen, { boardDone: true, landed: true }); await tick(250); assert.equal(d.sent[0], "drawn");
  for (const app of [{ _rollActed: true }, { _execution: {} }, { deckShown: true }, { _readerIntent: true }, { _landQ: { seen: true }, _landAsk: false }, { modalRef: { current: { style: { display: "flex" } } } }, { __ngDestroyed: true }]) {
    const e = device(); await e.page({ app }).done; assert.deepEqual([e.sent, e.store.getItem(KEY)], [[], null], JSON.stringify(app));
  }
  const s = device(); s.page({ app: { _landQ: { seen: true }, _landAsk: true } }); await tick(30); assert.equal(s.sent[0], "drawn", "a question that only stands there is nobody's act");
  const t = device(); await t.page({ rng: 0.1 }).done; assert.deepEqual([t.sent, t.fetched], [["drawn"], []], "`today`: drawn, and no file is fetched");
});

test("4. a story left in the middle goes on on the front page, or where it was reloaded, and on no other page", async () => {
  const d = device(); d.page(); await tick(30); assert.equal(d.fetched.length, 1);
  await d.page({ slug: "Positions/Mount" }).done; assert.equal(d.fetched.length, 1, "somebody came to read"); assert.equal(d.key.r, 1, "and that is no try");
  d.page({ slug: "Positions/Mount", reload: true }); await tick(30); assert.equal(d.fetched.length, 2);
  const e = device(); await e.page({ app: { _sharedIncoming: { items: [] } } }).done; assert.deepEqual(e.sent, [], "a shared class is met first");
  const l = device(); await l.page({ look: "nonsense" }).done; await l.page({ look: "today" }).done; assert.deepEqual([l.sent, l.fetched, l.store.getItem(KEY)], [[], [], null]);
  const m = device(); m.page({ look: "map", slug: "Positions/Mount" }); await tick(30); assert.deepEqual([m.sent, m.fetched.map((f) => f[0]), m.store.getItem(KEY)], [[], ["intro-map.js"], null], "on request: anywhere, and nothing is kept");
  const n = device(), np = n.page({ look: "map", now: true, slug: "Systems/x", app: { _optList: [] } }); await tick(30); np.a.__ngDestroyed = true;   // (or a wait that should not be there runs its whole minute)
  assert.deepEqual(n.fetched.map((f) => f[0]), ["intro-map.js"], "from Settings also where no hand is dealt");
});

test("5. an article is not stopped: one quiet line for a newcomer whose group has a story, once, and its press begins that story", async () => {
  const article = (more) => { const r = { root: Object.assign(node("section"), { dataset: { readerReady: "true" } }), game: node("div"), body: Object.assign(node("div"), { isConnected: true }), left: 0, leaveReading() { this.left++; }, layouts: 0, layout() { this.layouts++; }, ...more }; return { r, app: { _readerIntent: true, _reader: r, requestFrame() {} } }; };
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
  const gone = device(), old = article(), q = gone.page({ slug: "Positions/Mount", app: { ...old.app, rng() { old.r.body = Object.assign(node("div"), { isConnected: true }); return 0.6; } } }); await q.done;
  assert.deepEqual(old.r.game.kids, [], "another page was opened meanwhile: it does not get it");
});
