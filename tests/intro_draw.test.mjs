// The introduction's draw and its events (v1.430.0): neural/src/intro-draw.src.js, bundled into the introduction's later file.
// The app is the real class where it matters: `rng`, `track`, `_returningVisitor`, and in test 11 the real progress host. The
// statistics library is a model of posthog-js 1.447.12's order (`Library` below): the page's snippet is an array that queues; on landing
// a pushed function runs first, with the library as `this`, then every other call, then every `capture`; `window.posthog` becomes the
// library only after that; registered properties are kept on the device; `before_send` sees every event; `set_config` leaves an
// undefined value alone. The model was compared with the real file once in a browser; nothing here is fetched.
//   1. equal shares over 4,000 seeded draws, for both ways in, and the exact edges   2. drawn once: again, a reload, another tab, two at once
//   3. whom it never draws   4. the four events, exact, in order, once   5. nothing without a counted draw   6. a reload in the middle
//   7. the group on every other event   8. `in_story` on the first and the last event of a story, and on none beside it
//   9. a group shown on request   10. the end of the test   11. the key stays on the device, through a real sign-in and sync
//   12. storage that refuses, forgets, is cleared or damaged   13. the story on a page of its own   14. one module names the key
//   15. `drawn` says whether the library was there   16. a drawn device names its group on every page this runs on   17. a story that kills
//   its page, and an end that cannot be written   18. the app taken down in the middle   19. two tabs, the library late in the first
//   20. an account in the middle   21. a filter somebody else sets meanwhile   22. on which pages the file is fetched at all
//   23. what Settings can show once more   24. `drawn` does not wait in the library   25. six steps passed is done
//   26. a storage that has filled up since   30. a device that holds `light`, `film` or `map`, which left the test in v1.436.3: over in every state, without a word
//   28. somebody who has played since the story was left is told no more of it. That a try is counted before the telling's file is fetched is tests/intro_core.test.mjs
// Mutants: tests/artifacts/intro_draw_mutants.mjs, each red at the claim it names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as D from "../neural/src/intro-draw.src.js";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const { IntroDevice, ngIntroNewcomer, NG_INTRO_KEY, NG_INTRO_GROUPS, NG_INTRO_WINNER, NG_INTRO_STEPS } = D;
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = (s) => s.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const src = (name) => strip(rd("neural/src/" + name));
const SOURCE = [knowledgeSource, ...["gameplan-debt.src.js", "progress-owner.src.js", "lists-codec.src.js", "lists.src.js"].map(src),
  ...["challenge-definitions.src.js", "challenge-engine.src.js", "app.src.jsx", "challenge-ui.src.js"].map((n) => rd("neural/src/" + n)), src("flow.src.js")].join("\n");
const C = new Function("DCLogic", "React", SOURCE + "\nreturn { Component, ngProgressCreateHost };")(class DCLogic {}, { createRef: () => ({ current: null }) });
const clone = (x) => JSON.parse(JSON.stringify(x));

function memory(init = {}) {
  const rows = new Map(Object.entries(init));
  return { rows, get length() { return rows.size; }, key: (i) => [...rows.keys()][i] ?? null,
    getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => { rows.set(k, String(v)); }, removeItem: (k) => { rows.delete(k); } };
}
/** The page's snippet: an array whose methods queue themselves. */
function snippet() {
  const q = [];
  for (const m of ["capture", "register", "set_config", "has_opted_out_capturing"]) q[m] = (...a) => { q.push([m, ...a]); };
  return q;
}
class Library {
  constructor(kept) { this.kept = kept; this.out = []; this.config = { before_send: undefined }; this.__loaded = true; }
  register(p) { Object.assign(this.kept, p); }
  set_config(c) { for (const k in c) if (c[k] !== undefined) this.config[k] = c[k]; }
  has_opted_out_capturing() { return !!this.optedOut; }
  capture(event, props, options) {
    if (options) this.options = [...(this.options || []), [event, options]];
    let e = { event, properties: { ...this.kept, ...props } };
    for (const f of [].concat(this.config.before_send ?? [])) { e = f(e); if (!e) return; }
    this.out.push(e);
  }
  static land(win, kept) {
    const q = win.posthog, lib = new Library(kept), other = [], captures = [];
    for (const item of q) { if (typeof item === "function") item.call(lib); else (item[0] === "capture" ? captures : other).push(item); }
    for (const [m, ...a] of [...other, ...captures]) lib[m](...a);
    win.posthog = lib;
    return lib;
  }
}
/** One device: its storage, what the library keeps on it, and pages opened on it one after the other. */
function device(init) {
  const store = memory(init), kept = {};
  return { store, kept, get key() { return JSON.parse(store.getItem(NG_INTRO_KEY)); },
    /** `stats`: "here" (loaded), "coming" (the snippet's queue), "none". `same`: another app in that page, the one before it gone */
    page({ stats = "here", u = [], search = "", app = {}, win = {}, same, ...opts } = {}) {
      const w = same ? same.w : { NG_APP_VERSION: "1.2.3", localStorage: store, location: { search }, posthog: stats === "none" ? undefined : stats === "coming" ? snippet() : new Library(kept), ...win };
      const a = Object.assign(Object.create(C.Component.prototype), { _auth: () => null, _progressLocalKey: (f) => "bjj-neural-owner:guest:" + f }, app);
      if (u.length) a.rig("onboarding", u);
      // the app reads the page's own globals: they are this page's while it acts
      const own = (fn) => (...args) => { globalThis.window = w; globalThis.localStorage = store; return fn(...args); };
      own(() => a._returningVisitor())();   // fixed at the app's start (`_csInit`)
      const intro = own(() => new IntroDevice(a, { win: w, ...opts }))();
      const p = { a, w, intro, land: () => Library.land(w, kept), get out() { return w.posthog?.out || []; },
        send: own((e, props) => a.track(e, props)), press: own(() => w.posthog.capture("$autocapture", { $event_type: "click" })) };
      p.gone = own(() => a.componentWillUnmount());
      for (const m of ["draw", "take", "coming", "owed", "begin", "pass", "leave", "done", "stand"]) p[m] = own((...args) => intro[m](...args));
      return p;
    } };
}
const U = { today: 0.1, watch: 0.6, pick: 0.9 };
const names = (out) => out.map((e) => e.event.replace("neural_onboarding_", ""));
const four = (out) => out.filter((e) => /^neural_onboarding_/.test(e.event));
const bare = (e) => { assert.equal(e.properties.app_version, "1.2.3", e.event + " names its release"); const { variant, app_version, onboarding, onboarding_how, in_story, ...rest } = e.properties; return { event: e.event, ...rest }; };
function seeded(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("1. three equal groups: 4,000 seeded draws for each way in, and the exact edges", async () => {
  assert.deepEqual(NG_INTRO_GROUPS, ["today", "watch", "pick"]);
  assert.equal(NG_INTRO_WINNER, "", "the test is running");
  for (const [how, seed] of [["auto", 1427], ["asked", 2026]]) {
    const next = seeded(seed), n = { today: 0, watch: 0, pick: 0 };
    for (let i = 0; i < 4000; i++) n[(await device().page({ stats: "none", u: [next()] }).draw(how)).g]++;
    assert.equal(n.today + n.watch + n.pick, 4000);
    // a share of a third over 4,000 draws has a standard deviation of 29.8: four of them either way
    for (const g of NG_INTRO_GROUPS) assert.ok(Math.abs(n[g] - 4000 / 3) <= 119, how + ": " + JSON.stringify(n));
  }
  for (const [u, g] of [[0, "today"], [0.3333, "today"], [0.3334, "watch"], [0.6666, "watch"], [0.6667, "pick"], [0.999999, "pick"]])
    assert.equal((await device().page({ u: [u] }).draw("auto")).g, g, String(u));
});

test("2. a device is drawn once: asked again, after a reload, in another tab, and in two tabs at once", async () => {
  const d = device(), p = d.page({ u: [U.watch, U.pick] });
  assert.deepEqual(await p.draw("auto"), { g: "watch", how: "auto", s: 0 });
  const kept = d.store.getItem(NG_INTRO_KEY);
  assert.equal(await p.draw("auto"), null, "the same page"); assert.equal(await p.draw("asked"), null, "the other way in");
  const q = d.page({ u: [U.pick] });
  assert.equal(await q.draw("auto"), null, "another page");
  assert.equal(d.store.getItem(NG_INTRO_KEY), kept, "and the key is as it was");
  assert.deepEqual(names(four([...p.out, ...q.out])), ["drawn"]);
  // `today` is a draw like the others: once
  const t = device(); await t.page({ u: [U.today] }).draw("auto"); const t2 = t.page({ u: [U.pick] });
  assert.equal(await t2.draw("auto"), null); assert.equal(t2.out.length, 0); assert.equal(t.key.g, "today");
  // two tabs at once: the browser's lock lets one in after the other, whichever asks first
  let turn = Promise.resolve(); const asked = [];
  const locks = { request: (name, fn) => { asked.push(name); return (turn = turn.then(() => new Promise((ok) => setTimeout(ok, 1))).then(fn)); } };
  const two = device(), one = two.page({ u: [U.watch], win: { navigator: { locks } } }), other = two.page({ u: [U.pick], win: { navigator: { locks } } });
  assert.deepEqual((await Promise.all([one.draw("auto"), other.draw("auto")])).map((g) => g?.g), ["watch", undefined]);
  assert.deepEqual(asked, [NG_INTRO_KEY, NG_INTRO_KEY]); assert.deepEqual(names(four([...one.out, ...other.out])), ["drawn"]);
  // a browser that refuses the lock still draws, once
  const refused = device(), r = refused.page({ u: [U.pick], win: { navigator: { locks: { request: async () => { throw new Error("no"); } } } } });
  assert.equal((await r.draw("auto")).g, "pick"); assert.deepEqual(names(four(r.out)), ["drawn"]);
});

test("3. a device that has been played on is never drawn: nothing stored, nothing sent, no draw taken", async () => {
  const G = "bjj-neural-owner:guest:", A = "bjj-neural-owner:account:0b1c:";
  const cases = {
    "saved progress": { init: { [G + "progress"]: "{}" } }, "the coach was seen": { init: { [G + "coached"]: "1" } }, "a first roll was given": { init: { [G + "firstroll"]: "1" } },
    "an account signed out of here": { init: { [A + "progress"]: "{}" } }, "signed in": { page: { app: { user: { id: "x" } } } },
    "a stored session, not read yet": { page: { app: { _auth: () => ({ isAuthenticated: () => true }) } } }, "the auth part fails": { page: { app: { _auth: () => ({ isAuthenticated: () => { throw new Error("no"); } }) } } },
    "an account played offline": { page: { app: { _progressLocalOnly: true } } }, "coming back from a sign-in": { page: { search: "?code=abc" } }, "coming back from a refused one": { page: { search: "?x=1&error=denied" } },
  };
  for (const [what, { init, page }] of Object.entries(cases)) for (const how of ["auto", "asked"]) {
    const d = device(init), p = d.page({ u: [U.watch], ...page });
    assert.equal(await p.draw(how), null, what); assert.equal(d.store.getItem(NG_INTRO_KEY), null, what); assert.equal(p.out.length, 0, what);
    assert.equal(p.a._rig.onboarding.length, 1, what + ": no draw was taken");
  }
  // the page's own first roll is not an earlier visit: "newcomer" was fixed when the app began
  const d = device(), p = d.page({ u: [U.watch] }); d.store.setItem(G + "firstroll", "1");
  assert.equal((await p.draw("auto")).g, "watch");
  assert.equal((await device({ [G + "firstroll"]: "owed", bjj_gi_mode: "gi" }).page({ u: [U.pick], app: { _auth: () => ({ isAuthenticated: () => false }) }, search: "?utm_source=x" }).draw("auto")).g, "pick", "a visit that was given nothing");
});

const whole = async (g, how = "auto", opts = {}) => {
  const d = device(), p = d.page({ u: [U[g]], ...opts }); await p.draw(how); p.begin(); p.stand(true);
  for (let n = 1; n <= NG_INTRO_STEPS; n++) { p.pass(n); p.pass(n); p.pass(1); }
  p.done(); p.stand(false); return { d, p };
};
test("4. the four events: exact, in order, each once", async () => {
  for (const how of ["auto", "asked"]) for (const g of ["watch", "pick"]) {
    const { d, p } = await whole(g, how);
    assert.deepEqual(four(p.out).map(bare), [{ event: "neural_onboarding_drawn", group: g, how, loaded: true, ...(how === "auto" && { "$feature/onboarding": g }) },
      ...[1, 2, 3, 4, 5, 6].map((step) => ({ event: "neural_onboarding_step", group: g, step, how })), { event: "neural_onboarding_done", group: g, how }]);
    const n = p.out.length; p.pass(3); p.pass(6); p.done(); p.leave("skip"); p.leave("closed");
    assert.equal(p.out.length, n, "none of them twice, and nothing after the end"); assert.equal(d.key.d, 1);
  }
  const t = device().page({ u: [U.today] }); await t.draw("auto"); t.pass(1); t.leave("closed"); t.done();
  assert.deepEqual(four(t.out).map(bare), [{ event: "neural_onboarding_drawn", group: "today", how: "auto", loaded: true, "$feature/onboarding": "today" }], "`today` is counted, and is only ever drawn");
  // left: with the step the player was in, whatever the reason; then it is over
  for (const why of ["skip", "failed"]) {
    const p = device().page({ u: [U.pick] }); await p.draw("auto"); p.stand(true); if (why === "skip") { p.pass(1); p.pass(2); } p.leave(why); p.pass(4); p.done(); p.leave("closed");
    assert.deepEqual(four(p.out).map(bare).at(-1), { event: "neural_onboarding_left", group: "pick", step: why === "skip" ? 3 : 1, why, how: "auto" }); assert.equal(names(four(p.out)).filter((n) => n !== "step").join(), "drawn,left");
  }
  // each is written before it is sent: a page that dies in between loses one and never doubles one
  const d = device(), p = d.page({ u: [U.watch] }), at = []; const cap = p.w.posthog.capture; p.w.posthog.capture = function (e, x) { at.push([e, d.key?.s, d.key?.l, d.key?.d]); return cap.call(this, e, x); };
  await p.draw("auto"); p.pass(1); p.leave("closed"); p.pass(2); p.done();
  assert.deepEqual(at.map((x) => x.slice(1)), [[0, 0, 0], [1, 0, 0], [1, 1, 0], [2, 1, 0], [2, 1, 1]]);
});

test("5. no step, left or done of a device whose draw was never counted; the story runs all the same", async () => {
  const out = [];
  // blocked, and opted out: nothing at all, also when a later page has the statistics
  for (const first of [{ stats: "none" }, { win: { posthog: Object.assign(new Library({}), { optedOut: true }) } }]) {
    const d = device(), p = d.page({ u: [U.watch], ...first }); assert.equal((await p.draw("auto")).g, "watch"); p.stand(true); p.pass(1); assert.equal(d.key.s, 1, "the step is kept"); out.push(...p.out);
    const q = d.page(); assert.equal(q.owed().s, 1, "and the story goes on"); q.stand(true); q.pass(2); q.leave("skip"); out.push(...q.out); assert.deepEqual(q.w.posthog.kept, {}, "no group either");
  }
  // the library never came: the queue, `drawn` in it, went with the page
  const d = device(), p = d.page({ stats: "coming", u: [U.watch] }); await p.draw("auto"); p.stand(true); p.pass(1); assert.equal(d.key.c, 1);
  const q = d.page(); q.owed(); q.stand(true); q.pass(2); q.done(); out.push(...q.out); assert.equal(d.key.s, 2, "the story goes on");
  assert.deepEqual(names(four(out)), []);
  // it came in the middle: the queue was taken, so the next page counts on
  const e = device(), r = e.page({ stats: "coming", u: [U.watch] }); await r.draw("auto"); r.stand(true); r.pass(1); const lib = r.land(); assert.equal(e.key.c, 2);
  const s = e.page(); s.owed(); s.stand(true); s.pass(2);
  assert.deepEqual(names(four([...lib.out, ...s.out])), ["drawn", "step", "step"]);
  // a statistics part that throws stops nothing
  const bad = device(), b = bad.page({ u: [U.pick] }); for (const m of ["register", "set_config", "capture"]) b.w.posthog[m] = () => { throw new Error("no"); };
  assert.equal((await b.draw("auto")).g, "pick"); b.stand(true); b.pass(1); b.stand(false); assert.equal(bad.key.s, 1);
});

test("6. a reload in the middle: the story goes on where it was, the draw and what was sent stay", async () => {
  const d = device(), p = d.page({ u: [U.watch] }); await p.draw("auto"); p.stand(true); p.pass(1); p.pass(2); p.pass(3); p.leave("closed");
  d.store.setItem("bjj-neural-owner:guest:progress", "{}"); const q = d.page({ u: [U.pick] });
  assert.deepEqual(q.owed(), { g: "watch", how: "auto", s: 3, begun: true }, "also once its question has been saved as progress");
  q.stand(true); q.pass(3); q.pass(4); q.leave("closed"); q.pass(5); q.pass(6); q.done();
  assert.deepEqual(four([...p.out, ...q.out]).map((e) => [names([e])[0], e.properties.step, e.properties.why].filter((x) => x != null).join(" ")),
    ["drawn", "step 1", "step 2", "step 3", "left 4 closed", "step 4", "step 5", "step 6", "done"]);
  assert.equal(d.page().owed(), null, "finished: nothing is owed"); assert.equal(q.a._rig.onboarding.length, 1, "and nobody was drawn again");
  const s = device(), t = s.page({ u: [U.pick] }); await t.draw("auto"); t.leave("closed"); const u = s.page(); u.owed(); u.leave("skip");
  assert.deepEqual(names(four([...t.out, ...u.out])), ["drawn", "left"], "left once, though it was closed and then skipped"); assert.equal(s.page().owed(), null, "skipped: nothing is owed");
  const f = device(); await f.page({ u: [U.today] }).draw("auto"); assert.equal(f.page().owed(), null, "`today` owes nothing"); assert.equal(device().page().owed(), null, "nor does a device never drawn");
});

test("7. every other event of the device carries the group from the draw on", async () => {
  for (const [g, how] of [["today", "auto"], ["watch", "auto"], ["pick", "asked"]]) {
    const d = device(), p = d.page({ u: [U[g]] }); p.send("neural_roll_started", { a: 1 }); await p.draw(how); p.send("neural_move_picked", { technique: "Armbar" }); p.press();
    const q = d.page(); q.send("neural_card_answered"); q.press();   // another visit: the library kept it
    const [before, drawn, ...rest] = [...p.out, ...q.out];
    assert.equal("onboarding" in before.properties, false, "not what came before it"); assert.equal(drawn.event, "neural_onboarding_drawn");
    assert.equal(rest.length, 4); for (const e of rest) assert.deepEqual([e.properties.onboarding, e.properties.onboarding_how], [g, how], e.event);
    assert.equal(rest[0].properties.technique, "Armbar", "and keeps its own"); assert.equal(rest[0].properties.variant, "neural");
  }
  // the library still on its way: the same, once it lands
  const d = device(), p = d.page({ stats: "coming", u: [U.watch] }); await p.draw("auto"); p.send("neural_move_picked"); const lib = p.land(); p.press(); p.send("neural_card_answered");
  assert.deepEqual(lib.out.map((e) => e.properties.onboarding), ["watch", "watch", "watch", "watch"]);
});

test("8. `in_story` is on the first and the last event of a story, the app's and the library's, and on none beside it", async () => {
  for (const stats of ["here", "coming"]) {
    const d = device(), p = d.page({ stats, u: [U.watch] }), wasThere = []; let lib = p.w.posthog;
    if (stats === "here") { lib.config.before_send = (e) => { wasThere.push(e.event); return e; }; }
    p.send("before"); await p.draw("auto"); p.send("between");
    p.stand(true); p.send("first"); if (stats === "coming") lib = p.land(); p.press(); p.pass(1); p.send("last"); p.press();
    p.stand(false); p.send("after"); p.press();
    assert.deepEqual(lib.out.map((e) => [e.event, e.properties.in_story === true]), [["before", false], ["neural_onboarding_drawn", false], ["between", false], ["first", true], ["$autocapture", true],
      ["neural_onboarding_step", true], ["last", true], ["$autocapture", true], ["after", false], ["$autocapture", false]], stats);
    assert.ok(lib.out.every((e) => e.properties.in_story === true || !("in_story" in e.properties)));
    assert.ok(!("in_story" in d.kept), "it is never kept on the device: a page killed in the middle marks nothing of the next visit");
    if (stats === "here") { assert.equal(wasThere.length, 10, "a filter that was there still sees every event"); assert.equal(typeof lib.config.before_send, "function", "and is what is left"); } else assert.equal(lib.config.before_send, null, "nothing of ours is left on the library");
    p.stand(false); p.stand(true); p.press(); assert.equal(lib.out.at(-1).properties.in_story, true, "a story seen again is marked again"); p.stand(false); p.press(); assert.ok(!("in_story" in lib.out.at(-1).properties));
  }
  // the library lands after the story has given everything back
  const p = device().page({ stats: "coming", u: [U.pick] }); await p.draw("auto"); p.stand(true); p.send("in"); p.stand(false); const lib = p.land(); p.press();
  assert.deepEqual(lib.out.map((e) => !!e.properties.in_story), [false, true, false]);
});

test("9. a group shown on request draws nothing, stores nothing and counts nothing", async () => {
  for (const g of NG_INTRO_GROUPS) for (const init of [{}, { "bjj-neural-owner:guest:progress": "{}" }]) {
    const d = device(init), was = [...d.store.rows], p = d.page({ look: g, u: [U.watch] });
    assert.deepEqual(await p.draw("auto"), { g, how: "look", s: 0 }); p.begin(); p.stand(true); for (let n = 1; n <= 6; n++) p.pass(n); p.leave("skip"); p.done(); p.stand(false);
    assert.equal(p.out.length, 0, g); assert.deepEqual([...d.store.rows], was, g); assert.deepEqual(d.kept, {}); assert.equal(p.a._rig.onboarding.length, 1, "no draw was taken"); assert.equal(p.owed(), null);
  }
  // on a device in the middle of its own story: that one is untouched
  const d = device(), p = d.page({ u: [U.watch] }); await p.draw("auto"); p.pass(1); const key = d.store.getItem(NG_INTRO_KEY), q = d.page({ look: "pick" }); assert.equal(q.owed(), null, "and not gone on with here"); await q.draw("auto"); q.pass(1); q.pass(2); q.done();
  assert.equal(d.store.getItem(NG_INTRO_KEY), key); assert.equal(q.out.length, 0);
  assert.equal(new IntroDevice({}, { look: "other", store: d.store, win: {} }).look, "", "a name that is no group is no request");
});

test("10. the end of the test: every newcomer gets the winner, nothing is drawn or counted, no other story goes on", async () => {
  for (const winner of NG_INTRO_GROUPS) {
    const d = device(), p = d.page({ winner, u: [U.watch] }); assert.equal((await p.draw("auto")).g, winner); assert.equal(p.a._rig.onboarding.length, 1, "nothing is drawn");
    p.stand(true); p.pass(1); assert.equal(p.out.length, 0, "nothing is counted"); assert.deepEqual(d.kept, {}); assert.equal(await d.page({ winner }).draw("auto"), null, "and it comes once");
    assert.deepEqual(d.page({ winner }).owed()?.s ?? null, winner === "today" ? null : 1);
  }
  const l = device(), lost = l.page({ u: [U.pick] }); await lost.draw("auto"); lost.pass(1);
  assert.equal(l.page({ winner: "watch" }).owed(), null, "a losing story in the middle is not gone on with"); assert.equal(l.key.d, 1, "and is over");
  const d = device(), p = d.page({ u: [U.pick] }); await p.draw("auto"); p.pass(1);
  const q = d.page({ winner: "pick" }); assert.equal(q.owed().s, 1); q.pass(2); q.done(); assert.equal(q.out.length, 0, "the winning one is, uncounted");
  assert.equal(await device({ "bjj-neural-owner:guest:progress": "{}" }).page({ winner: "watch" }).draw("auto"), null, "nor does a player meet it now");
});

test("11. the key is this browser's: a real sign-in, sync and sign-out neither move it nor carry it", async () => {
  const d = device(), cloud = new Map([["A", { v: 2, prep: { "Mount|Top": 2 }, settings: { dailyGoal: 20 }, settingsAt: { dailyGoal: 1762000000000 }, updatedAt: 1762000000000 }]]);
  globalThis.localStorage = d.store; globalThis.window = {}; let cur = null, identity = null;
  const facade = { resolveNeuralUser: async () => identity, neuralSyncVersion: 2, isAuthenticated: () => !!identity, pullNeural: async (id) => ({ userId: id, blob: cloud.has(id) ? clone(cloud.get(id)) : null }), pushNeural: async (b, id) => { cloud.set(id, clone(b)); return true; } };
  const host = C.ngProgressCreateHost({ storage: d.store, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(b) {
    const inst = new C.Component({}); cur = inst; host.bind(inst, b);
    for (const m of ["_publishKnowledge", "_applyLayers", "_refreshChallengeEvidence", "updateAccountUI", "track", "fx", "_announceArrival", "_pushCloud"]) inst[m] = () => {};
    inst._auth = () => facade; inst.isTest = () => true;
    inst.destroy = () => { if (inst.__ngDestroyed) return; inst.__ngDestroyed = true; inst._authDisposed = true; inst._invalidateCloudSync(); };
    inst._loadProgress();
  } });
  const push = async () => { const real = globalThis.setTimeout; let fn = null; globalThis.setTimeout = (f) => { fn = f; return 0; }; try { C.Component.prototype._pushCloud.call(cur); } finally { globalThis.setTimeout = real; } if (fn) await fn(); };
  const newcomer = () => ngIntroNewcomer(cur, d.store, "");
  await host.bootstrap(); assert.equal(newcomer(), true, "premise: the real app on an empty device is a newcomer's");
  cur.rig("onboarding", [U.watch]); const intro = new IntroDevice(cur, { win: { localStorage: d.store } }); await intro.draw("auto"); intro.pass(1);
  const key = d.store.getItem(NG_INTRO_KEY); assert.ok(key);
  identity = { id: "A", email: "player@example.com" }; cur._applyUser(identity); cur._applyUser(identity); await cur._pullAndMerge(); assert.equal(newcomer(), false, "signed in");
  cur.prep["Side Control|Top"] = 1; await cur._saveProgress(); await push(); await cur._pullAndMerge();
  const sent = JSON.stringify(cloud.get("A")); assert.ok(/Side Control\|Top/.test(sent), "premise: the progress reached the account"); assert.ok(!/onboarding/i.test(sent), "the account never names the introduction");
  assert.equal(d.store.getItem(NG_INTRO_KEY), key); identity = null; cur._clearAuthUser(); assert.equal(d.store.getItem(NG_INTRO_KEY), key, "the same, byte for byte, signed out again");
  for (const [k, v] of d.store.rows) if (k !== NG_INTRO_KEY) assert.ok(!/onboarding/i.test(k + v), k + " never names it");
  d.store.removeItem(NG_INTRO_KEY); assert.equal(newcomer(), false, "and a browser an account was used in is no newcomer's");
});

test("12. storage that refuses, forgets, is cleared in the middle or holds nonsense: no draw, no event, no error", async () => {
  const full = device(); full.store.setItem = () => { throw new Error("full"); };
  const forgets = device(); forgets.store.setItem = () => {};
  for (const [what, d] of [["refuses", full], ["forgets", forgets]]) { const p = d.page({ u: [U.watch] }); assert.equal(await p.draw("auto"), null, what); assert.equal(p.out.length, 0, what); assert.deepEqual(d.kept, {}, what); }
  const none = {}; Object.defineProperty(none, "localStorage", { get() { throw new Error("SecurityError"); } });
  const closed = new IntroDevice({ track() {} }, { win: none }); assert.equal(await closed.draw("auto"), null); assert.equal(closed.owed(), null);
  const d = device(), p = d.page({ u: [U.watch] }); await p.draw("auto"); p.stand(true); p.pass(1); d.store.removeItem(NG_INTRO_KEY); const n = p.out.length;
  p.pass(2); p.leave("skip"); p.done(); assert.equal(p.out.length, n); assert.equal(d.store.getItem(NG_INTRO_KEY), null, "what the player cleared stays cleared");
  for (const bad of ["", "x", "null", "7", "{}", '{"g":"other","s":1}', '{"g":"watch"}', '{"g":"watch","s":-1}', '{"g":"watch","s":7}', '{"g":"watch","s":1.5}']) {
    const d = device({ [NG_INTRO_KEY]: bad }), p = d.page({ u: [U.watch] }); assert.equal(await p.draw("auto"), null, bad); assert.equal(p.owed(), null, bad); p.pass(1); p.done(); assert.equal(p.out.length, 0, bad); assert.equal(d.store.getItem(NG_INTRO_KEY), bad);
  }
});

test("13. drawn on a page of its own: the story waits to be asked for, and a player never meets it later", async () => {
  const d = device(), p = d.page({ u: [U.watch] }); assert.deepEqual(await p.draw("asked"), { g: "watch", how: "asked", s: 0 }); assert.equal(d.key.b, 0);
  assert.deepEqual(d.page().owed(), { g: "watch", how: "asked", s: 0, begun: false }, "not begun, and still a newcomer's device");
  d.store.setItem("bjj-neural-owner:guest:progress", "{}"); assert.equal(d.page().owed(), null, "played meanwhile: never"); assert.equal(d.key.d, 1, "and over");
  const e = device(), q = e.page({ u: [U.pick] }); await q.draw("asked"); q.begin(); q.pass(1); e.store.setItem("bjj-neural-owner:guest:progress", "{}");
  assert.deepEqual(e.page().owed(), { g: "pick", how: "asked", s: 1, begun: true }, "begun: gone on with after a reload");
  assert.deepEqual(four(q.out).map(bare).map((x) => x.how), ["asked", "asked"]);
});

test("14. the key is named in one module, and the list of an account's own keys does not know it", () => {
  const dir = new URL("../neural/src/", import.meta.url), files = readdirSync(dir).filter((f) => /\.(src\.jsx?|css)$/.test(f)), text = (f) => readFileSync(new URL(f, dir), "utf8");
  assert.equal(NG_INTRO_KEY, "bjj_onboarding"); assert.ok(files.length > 20);
  assert.deepEqual(files.filter((f) => /bjj_onboarding|NG_INTRO_KEY/.test(text(f))), ["intro-ask.src.js", "intro-draw.src.js"], "said in the first, read and written by the second alone");
  assert.ok(!/setItem/.test(text("intro-ask.src.js")), "asking keeps nothing");
  assert.ok(!/Math\.random\(/.test(text("intro-draw.src.js")), "it draws through the app's own `rng`");
});

test("15. `drawn` says whether the library was there when the group was drawn, before the group can act", async () => {
  for (const g of NG_INTRO_GROUPS) for (const stats of ["here", "coming"]) {
    const p = device().page({ stats, u: [U[g]] }); await p.draw("auto"); const lib = stats === "here" ? p.w.posthog : p.land();
    assert.deepEqual(four(lib.out).map(bare), [{ event: "neural_onboarding_drawn", group: g, how: "auto", loaded: stats === "here", ...(stats === "here" && { "$feature/onboarding": g }) }], g + ", " + stats);
  }
});

test("29. the side picked in step 3: told with that step alone, kept in the device's key, and the story goes on there on the next page", async () => {
  for (const side of ["top", "bottom"]) {
    const d = device(), p = d.page({ u: [U.pick] }); await p.draw("auto"); p.begin(); p.stand(true); p.pass(1); p.pass(2); const size = d.store.getItem(NG_INTRO_KEY).length; assert.equal(p.intro.side, undefined);
    p.pass(3, side); p.leave("closed"); assert.equal(d.store.getItem(NG_INTRO_KEY).length, size, "the key does not grow");
    const q = d.page(); assert.deepEqual([q.owed().s, q.intro.side], [3, side === "bottom" ? side : undefined], side); assert.equal(q.begin(), true); q.stand(true); q.leave("closed"); const r = d.page(); assert.equal(r.owed().s, 3); assert.equal(r.intro.side, q.intro.side, "...and on the one after it"); r.begin(); r.stand(true); r.pass(4);
    assert.deepEqual([...four(p.out), ...four(r.out)].filter((e) => e.event.endsWith("step")).map((e) => [e.properties.step, e.properties.side]), [[1, undefined], [2, undefined], [3, side], [4, undefined]]);
  }
  // left in the version before, whose third step was a question: on from the hand, on top
  const d = device({ [NG_INTRO_KEY]: JSON.stringify({ g: "pick", how: "auto", s: 3, b: 1, r: 1, c: 2, l: 1, d: 0, p: await (async () => { const o = device(), p = o.page({ u: [U.pick] }); await p.draw("auto"); return o.key.p; })() }) }), p = d.page(); assert.equal(p.owed()?.s, 3); assert.equal(p.intro.side, undefined);
});

test("16. a device drawn names its group on every page this runs on, its story over or not", async () => {
  const ends = [["today", () => {}], ["watch", (p) => p.done()], ["watch", (p) => p.leave("skip")], ["pick", () => {}]];
  for (const [g, end] of ends) {
    const d = device(), p = d.page({ u: [U[g]] }); await p.draw("auto"); end(p); for (const k in d.kept) delete d.kept[k];   // what the library keeps is another store, and can be gone
    const q = d.page(); assert.equal(q.owed()?.g ?? null, g === "pick" ? "pick" : null); q.send("neural_move_picked"); q.press();
    assert.deepEqual(q.out.map((e) => e.properties.onboarding), [g, g], g);
  }
});

test("17. a story that kills its page comes back twice, then never; an end that cannot be written holds for the page", async () => {
  const d = device(), p = d.page({ u: [U.watch] }), seen = [], out = []; await p.draw("auto"); assert.equal(p.begin(), true); p.stand(true); out.push(p);
  const next = () => { const q = d.page(), o = q.owed(); out.push(q); if (!o) return seen.push("-"); assert.equal(q.begin(), true); q.stand(true); seen.push(o.s); return q; };
  next(); next(); next(); next(); assert.deepEqual(seen, [0, 0, "-", "-"]);   // each of these pages died without a word
  const sent = () => four(out.flatMap((q) => q.out)).map((e) => [names([e])[0], e.properties.step, e.properties.why].filter((x) => x != null).join(" "));
  assert.deepEqual(sent(), ["drawn", "left 1 failed"]); assert.equal(d.key.d, 1);
  // a new step begins the count again: only a story that gets nowhere is given up
  const e = device(), q = e.page({ u: [U.pick] }); await q.draw("auto"); q.begin(); let n = 0;
  for (; n < 5; n++) { const r = e.page(); assert.equal(r.owed().s, n, "page " + n); r.begin(); r.pass(n + 1); const w = e.page(); assert.equal(w.owed().s, n + 1); w.begin(); }
  for (const want of [5, null]) { const r = e.page(), o = r.owed(); assert.equal(o?.s ?? null, want); if (o) r.begin(); }
  // looked at on a page and not begun there (the page was closed before its landing stood) is no try
  const c = device(); await c.page({ u: [U.watch] }).draw("auto"); for (let i = 0; i < 6; i++) assert.equal(c.page().owed().s, 0);
  // the skip cannot be written: over on this page, for this app and for the next one in it, and it is not begun where that cannot be kept
  const f = device(), g = f.page({ u: [U.watch] }), write = f.store.setItem; await g.draw("auto"); g.begin(); g.stand(true); f.store.setItem = () => { throw new Error("full"); }; g.leave("skip"); g.stand(false);
  assert.equal(f.key.d, 0, "premise: the end was not kept"); assert.equal(g.owed(), null); assert.equal(g.begin(), false);
  const h = f.page({ same: g }); assert.equal(h.owed(), null, "nor for a new app in the page"); assert.equal(h.begin(), false);
  f.store.setItem = write; assert.deepEqual([g.begin(), h.begin(), f.key.r], [false, false, 1], "also once the storage takes values again");
  f.store.removeItem(NG_INTRO_KEY); assert.equal(await h.draw("auto"), null, "nor drawn again there, the key cleared");
  for (const refuse of [() => { throw new Error("full"); }, () => {}]) { const x = device(); await x.page({ u: [U.watch] }).draw("auto"); x.store.setItem = refuse; const y = x.page(); assert.equal(y.owed().s, 0); assert.equal(y.begin(), false); }
});

test("18. an app taken down in the middle takes the marks with it, and the new one starts clean", async () => {
  for (const stats of ["here", "coming"]) {
    const d = device(), p = d.page({ stats, u: [U.watch] }); await p.draw("auto"); p.begin(); p.stand(true); let lib = p.w.posthog; if (stats === "coming") lib = p.land();
    p.send("in"); p.press(); p.gone(); p.send("late"); p.press();
    const q = d.page({ same: p }); assert.equal(q.owed().s, 0); q.send("beside"); q.press(); assert.equal(q.begin(), true); q.stand(true); q.send("again"); q.press(); q.pass(1); q.stand(false); q.send("after"); q.press();
    assert.deepEqual(lib.out.slice(-10).map((e) => [e.event.replace("neural_onboarding_", ""), !!e.properties.in_story, e.properties.onboarding]),
      [["$autocapture", true, "watch"], ["late", false, "watch"], ["$autocapture", false, "watch"], ["beside", false, "watch"], ["$autocapture", false, "watch"], ["again", true, "watch"], ["$autocapture", true, "watch"], ["step", true, "watch"], ["after", false, "watch"], ["$autocapture", false, "watch"]], stats);
    assert.equal(lib.config.before_send, null, "nothing of ours is left on the library"); p.stand(true); p.press(); assert.ok(!lib.out.at(-1).properties.in_story, "an app that is gone has no story");
  }
});

test("19. two tabs, the library late in the first: its events all arrive, in order, and the second sends none before the draw", async () => {
  const d = device(), p = d.page({ stats: "coming", u: [U.watch] }); await p.draw("auto"); p.begin(); p.stand(true); p.pass(1);
  const q = d.page({ stats: "coming" }); q.owed(); assert.equal(q.begin(), true); q.stand(true); const second = q.land();   // the story stands in both q.send("beside"); q.pass(2);
  assert.deepEqual(names(four(second.out)), [], "the draw is still in the first tab's queue"); const waiting = d.key.c;
  const lib = p.land(); for (let n = 3; n <= 6; n++) p.pass(n); p.done();
  assert.deepEqual(four(lib.out).map((e) => names([e])[0] + (e.properties.step || "")), ["drawn", "step1", "step3", "step4", "step5", "step6", "done"]); assert.deepEqual([waiting, d.key.c], [1, 2], "only the tab that holds the draw could say it was taken");
});

test("20. a story in the middle ends without a word once an account is used here, or being signed in to", async () => {
  const A = "bjj-neural-owner:account:0b1c:progress";
  const cases = { "signed in": { app: { user: { id: "x" } } }, "a stored session": { app: { _auth: () => ({ isAuthenticated: () => true }) } }, "played offline": { app: { _progressLocalOnly: true } }, "coming back from a sign-in": { search: "?code=abc" }, "signed out since": { row: true } };
  for (const [what, { row, ...page }] of Object.entries(cases)) {
    const d = device(), p = d.page({ u: [U.watch] }); await p.draw("auto"); p.begin(); p.stand(true); p.pass(1); if (row) d.store.setItem(A, "{}");
    const q = d.page(page); assert.equal(q.owed(), null, what); assert.equal(q.begin(), false, what); assert.deepEqual(names(four([...p.out, ...q.out])), ["drawn", "step"], what); assert.equal(d.key.d, 1, what);
    assert.equal(d.page().owed(), null, what + ": and it stays over");
  }
});

test("21. a filter somebody else sets on the library while a story stands is left as it is", async () => {
  const seen = [], theirs = (e) => { seen.push(e.event); return e; }, start = async () => { const p = device().page({ u: [U.pick] }); await p.draw("auto"); p.begin(); p.stand(true); return [p, p.w.posthog]; };
  const [p, lib] = await start(); lib.set_config({ before_send: theirs }); p.stand(false); assert.equal(lib.config.before_send, theirs, "in the place of ours");
  const [q, two] = await start(), ours = two.config.before_send; two.set_config({ before_send: [...ours, theirs] }); q.press(); assert.equal(two.out.at(-1).properties.in_story, true); q.stand(false); assert.deepEqual(two.config.before_send, [theirs], "beside ours");
  const [r, three] = await start(), f = three.config.before_send[0], round = (e) => theirs(f(e)); three.set_config({ before_send: round }); r.press(); assert.equal(three.out.at(-1).properties.in_story, true); r.stand(false); r.press();
  assert.equal(three.config.before_send, round, "round ours"); assert.ok(!("in_story" in three.out.at(-1).properties), "which marks nothing any more"); assert.equal(seen.length, 3);
});

test("22. the file is fetched for a newcomer never drawn, a story not over and a request, and on no other page", async () => {
  const wanted = (d, { search = "", test = false, webdriver = false, flag, returning = false } = {}) => D.ngIntroWanted({ isTest: () => test, _returningVisitor: () => returning }, { location: { search }, localStorage: d.store, navigator: { webdriver }, __NG_INTRO__: flag });
  const none = device(), open = device(), over = device(), today = device(), odd = device({ [NG_INTRO_KEY]: "" });
  await open.page({ u: [U.watch] }).draw("auto"); const p = over.page({ u: [U.watch] }); await p.draw("auto"); p.leave("skip"); await today.page({ u: [U.today] }).draw("auto");
  assert.equal(wanted(none), true); assert.equal(wanted(none, { returning: true }), false, "played on"); assert.equal(wanted(open, { returning: true }), true, "in the middle, its question saved");
  for (const [what, d] of [["skipped", over], ["`today`", today], ["a damaged key", odd]]) for (const returning of [false, true]) assert.equal(wanted(d, { returning }), false, what + ": nothing more is fetched");
  assert.equal(wanted(over, { search: "?a=1&onboarding=watch" }), true, "asked for by name"); assert.equal(wanted(none, { test: true }), false, "a journey does not meet it"); assert.equal(wanted(none, { test: true, flag: true }), true, "unless it asks");
  assert.equal(wanted(none, { webdriver: true }), false, "nor a browser under remote control, the app not in test mode"); assert.equal(wanted(none, { webdriver: true, flag: true }), true); assert.equal(wanted(none, { webdriver: true, search: "?onboarding=pick" }), true, "asked for by name");
  const refused = { location: { search: "" } }; Object.defineProperty(refused, "localStorage", { get() { throw new Error("SecurityError"); } });
  assert.equal(D.ngIntroWanted({ isTest: () => false, _returningVisitor: () => false }, refused), false, "nor one that can keep nothing");
});

test("23. Settings can show a device the telling it has met, and `today` or a device that met none nothing", async () => {
  const met = (d) => D.ngIntroMet({ localStorage: d.store }), none = device(); assert.equal(met(none), "");
  for (const g of NG_INTRO_GROUPS) {
    const d = device(), p = d.page({ u: [U[g]] }); await p.draw("auto"); p.begin(); p.stand(true); p.leave("skip"); assert.equal(met(d), g === "today" ? "" : g, g);
  }
  const line = device(), p = line.page({ u: [U.watch] }); await p.draw("asked"); assert.equal(met(line), "", "offered on a page and never asked for"); p.begin(); assert.equal(met(line), "watch");
  for (const bad of ["", "null", "7", '{"g":"other","b":1}']) assert.equal(met(device({ [NG_INTRO_KEY]: bad })), "", bad);
  assert.equal(D.ngIntroMet({}), "", "no storage at all");
});

test("24. `drawn` is sent at once, not with the library's next batch, whether it was there or came later", async () => {
  for (const stats of ["here", "coming"]) {
    const p = device().page({ stats, u: [U.watch] }); await p.draw("auto"); p.begin(); p.stand(true); p.pass(1); p.done(); const lib = stats === "here" ? p.w.posthog : p.land();
    assert.deepEqual(lib.options, [["neural_onboarding_drawn", { send_instantly: true }]], stats); assert.deepEqual(names(four(lib.out)), ["drawn", "step", "done"], stats);
    assert.equal(lib.out[0].properties.variant, "neural", "and is one of the app's own events");
  }
});

test("25. all six steps passed is done, though the page went before it was said", async () => {
  for (const account of [false, true]) {
    const d = device(), p = d.page({ u: [U.pick] }); await p.draw("auto"); p.begin(); p.stand(true); for (let n = 1; n <= NG_INTRO_STEPS; n++) p.pass(n);
    const q = d.page(account ? { app: { user: { id: "x" } } } : {}); assert.equal(q.owed(), null); assert.deepEqual(four(q.out).map(bare), [{ event: "neural_onboarding_done", group: "pick", how: "auto" }]);
    const r = d.page(); assert.equal(r.owed(), null); assert.deepEqual(names(four(r.out)), []); assert.equal(d.key.d, 1);
  }
});

test("26. a storage that has filled up since the draw still takes every step and the skip", async () => {
  const d = device(), p = d.page({ u: [U.watch] }), size = () => [...d.store.rows].reduce((n, [k, v]) => n + k.length + v.length, 0); await p.draw("auto");
  const full = size(), write = d.store.setItem; d.store.setItem = (k, v) => { if (size() - (d.store.getItem(k) || "").length + String(v).length > full) throw new Error("QuotaExceededError"); write(k, v); };
  assert.throws(() => d.store.setItem("x", "1"), /Quota/, "premise: full"); assert.equal(p.begin(), true); p.stand(true); p.pass(1); assert.equal(d.key.s, 1); p.leave("skip");
  assert.equal(d.key.d, 1); assert.equal(d.page().owed(), null, "and it does not come back"); assert.deepEqual(names(four(p.out)), ["drawn", "step", "left"]); assert.equal(size(), full);
});

test("27. the page knows the group a moment before it is drawn, and until then nobody has been told, kept or drawn", async () => {
  for (const g of NG_INTRO_GROUPS) {
    const d = device(), p = d.page({ u: [U[g], U.watch] }); assert.equal(p.coming(null), g); assert.equal(p.coming(null), g, "asked twice, drawn from chance once");
    assert.deepEqual([d.store.getItem(NG_INTRO_KEY), p.out], [null, []], g + ": a page that goes now has drawn nobody");
    assert.equal((await p.draw("auto")).g, g, "what is drawn is what was fetched");
  }
  const met = device(), p = met.page({ u: [U.watch] }); await p.draw("auto"); p.begin(); p.pass(1); assert.equal(p.coming(null), "", "drawn already"); const q = met.page({ u: [U.pick] }); assert.equal(q.coming(q.owed()), "watch", "left in the middle: its own");
  const played = device({ "bjj-neural-owner:guest:progress": "{}" }); assert.equal(played.page({ u: [U.watch] }).coming(null), "", "a player's device");
  const over = device().page({ u: [U.watch] }); over.leave("skip"); assert.equal(over.coming(null), "", "ended on this page"); assert.equal(device().page({ look: "pick" }).coming(null), "pick", "asked for by name");
  const shut = device(); shut.store.getItem = () => { throw new Error("SecurityError"); }; assert.equal(shut.page({ u: [U.watch], app: { _returning: false } }).coming(null), "", "a device that can keep nothing");
});

test("28. who has played since the story was left is told no more of it; what was played in it, or read since, is no such play", async () => {
  const left = async (own = {}) => { const d = device(), p = d.page({ u: [U.watch] }); await p.draw("auto"); p.begin(); p.stand(true); p.pass(1); Object.assign(p.a, own); p.pass(3); p.leave("closed"); p.stand(false); d.store.setItem("bjj-neural-owner:guest:progress", "{}"); return d; };
  const mine = { srs: { "Side Control|Top": { c: [1, 2] } }, flow: { dev: { "Side Control|Top": { 7: [1, 1, 20000] } } } }, back = () => clone({ srs: {}, moves: {}, flow: {}, lists: {} });
  // loaded again after its question and its move, and nothing else: it goes on, however the saved progress comes back
  for (const app of [mine, { ...back(), ...clone(mine) }]) assert.equal((await left(mine)).page({ app }).owed()?.s, 3, "the story's own play");
  assert.equal((await left()).page({ app: back() }).owed()?.s, 3, "nothing played: an empty progress is no other one than none");
  assert.equal((await left(mine)).page({ app: { ...mine, settings: { gameMode: "off" }, _exploredKeys: new Set(["Mount|Top"]), dayLog: { 1: {} } } }).owed()?.s, 3, "a place seen, a setting: not play");
  for (const [what, since] of Object.entries({ "a card": { srs: { ...mine.srs, "Mount|Top": { c: [1] } } }, "a move": { moves: { "mount-to-armbar": [1] } }, "an exchange": { flow: { dev: { "Side Control|Top": { 7: [2, 1, 20000] } } } }, "a list": { lists: { a: { name: "Mine", items: [] } } } })) {
    const d = await left(mine), q = d.page({ app: { ...mine, ...since } }); assert.equal(q.owed(), null, what); assert.equal(q.begin(), false, what); assert.equal(d.key.d, 1, what + ": and it is over"); assert.deepEqual(four(q.out), [], what + ": without a word");
    assert.equal(d.page({ app: mine }).owed(), null, what + ": for good");
  }
  // played on a page where no story stood, the library coming late: what is written there does not make that play the story's
  const d = await left(mine), q = d.page({ app: mine }); q.owed(); Object.assign(q.a, { lists: { a: {} } }); q.intro.tell(() => []); assert.equal(d.page({ app: { ...mine, lists: { a: {} } } }).owed(), null);
});

// Tellings that have left the test stand in the keys of the devices they were given to. What the first three left behind, in the shape v1.430.0 to v1.436.2 wrote it:
const OLD = ["light", "film", "map"], LEFT = { how: "auto", s: 0, b: 1, r: 0, c: 2, l: 0, d: 0, p: "0000000" };
const HELD = {
  "just drawn": {}, "just drawn, its draw still in a queue": { c: 1 }, "drawn and never counted": { c: 0 }, "begun": { r: 1 }, "in the middle": { s: 3, r: 1, b: 2, l: 1 }, "begun three times": { s: 1, r: 3 },
  "all six steps passed, its end not said": { s: 6, r: 1 }, "asked and never begun": { how: "asked", b: 0 }, "asked and begun": { how: "asked", r: 1, s: 2 }, "skipped": { s: 2, r: 1, l: 1, d: 1 }, "done": { s: 6, r: 1, d: 1 },
};
test("30. a device that holds `light`, `film` or `map`, which have left the test: over in every state of its key, without a word, and nothing else of it is touched", async () => {
  const G = "bjj-neural-owner:guest:progress", word = async () => { const d = device(), p = d.page({ u: [U.watch] }); await p.draw("auto"); return d.key.p; }, p0 = await word();
  for (const g of OLD) for (const [state, more] of Object.entries(HELD)) for (const played of [false, true]) for (const how of ["auto", "asked"]) {
    const what = g + ", " + state, was = { g, ...LEFT, p: p0, ...more }, d = device({ [NG_INTRO_KEY]: JSON.stringify(was), ...(played && { [G]: "{}" }) }), say = what + (played ? ", played since" : "") + ", " + how; Object.assign(d.kept, { onboarding: g, onboarding_how: was.how });
    const met = () => D.ngIntroMet({ localStorage: d.store }), wanted = () => D.ngIntroWanted({ isTest: () => false, _returningVisitor: () => played }, { location: { search: "" }, localStorage: d.store, navigator: {} });
    assert.equal(met(), "", say + ": Settings has nothing to show once more, and no row");
    const p = d.page({ u: [U.watch] }), left = p.owed(); assert.equal(left, null, say + ": nothing is owed"); assert.equal(p.coming(left), "", say + ": no file is fetched ahead");
    assert.equal(await p.draw(how), null, say + ": never drawn again"); assert.equal(p.begin(), false, say); p.stand(true); p.pass(1); p.pass(6); p.leave("skip"); p.leave("closed"); p.done(); p.stand(false); assert.equal(p.a._rig.onboarding.length, 1, say + ": no draw was taken");
    p.send("neural_move_picked"); assert.deepEqual(p.out.map((e) => e.event), ["neural_move_picked"], say + ": not one of the four is sent, `left` and `done` neither");
    assert.deepEqual(d.key, { ...was, d: 1 }, say + ": its key says that it is over, and is as it was but for that"); assert.equal(wanted(), false, say + ": and no later page fetches this file for it");
    assert.deepEqual([d.store.getItem(G), d.store.rows.size], played ? ["{}", 2] : [null, 1], say + ": nothing else on the device is touched");
    const kept = d.store.getItem(NG_INTRO_KEY), q = d.page({ u: [U.pick] }); assert.equal(q.owed(), null, say); assert.equal(await q.draw(how), null, say); assert.equal(d.store.getItem(NG_INTRO_KEY), kept, say + ": the same on the next page");
  }
  // where nothing more can be written it is over all the same, page after page
  for (const g of OLD) {
    const full = device({ [NG_INTRO_KEY]: JSON.stringify({ g, ...LEFT }) }); full.store.setItem = () => { throw new Error("full"); };
    for (let i = 0; i < 2; i++) { const p = full.page({ u: [U.watch] }); assert.equal(p.owed(), null); assert.equal(await p.draw("auto"), null); assert.equal(p.begin(), false); assert.equal(p.out.length, 0); }
    // asked for by name it is no group: nobody is drawn, kept or told by it
    assert.equal(new IntroDevice({}, { look: g, store: full.store, win: {} }).look, "");
  }
});
