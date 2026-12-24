// The introduction's draw and its events (v1.427.0): neural/src/intro-draw.src.js, bundled into the introduction's later file.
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
// Mutants: tests/artifacts/intro_draw_mutants.mjs, each red at the claim it names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { IntroDevice, ngIntroNewcomer, NG_INTRO_KEY, NG_INTRO_GROUPS, NG_INTRO_WINNER, NG_INTRO_STEPS } from "../neural/src/intro-draw.src.js";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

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
  capture(event, props) {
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
    /** `stats`: "here" (loaded), "coming" (the snippet's queue), "none" */
    page({ stats = "here", u = [], search = "", app = {}, win = {}, ...opts } = {}) {
      const w = { localStorage: store, location: { search }, posthog: stats === "none" ? undefined : stats === "coming" ? snippet() : new Library(kept), ...win };
      const a = Object.assign(Object.create(C.Component.prototype), { _auth: () => null, _progressLocalKey: (f) => "bjj-neural-owner:guest:" + f }, app);
      if (u.length) a.rig("onboarding", u);
      // the app reads the page's own globals: they are this page's while it acts
      const own = (fn) => (...args) => { globalThis.window = w; globalThis.localStorage = store; return fn(...args); };
      own(() => a._returningVisitor())();   // fixed at the app's start (`_csInit`)
      const intro = own(() => new IntroDevice(a, { win: w, ...opts }))();
      const p = { a, w, intro, land: () => Library.land(w, kept), get out() { return w.posthog?.out || []; },
        send: own((e, props) => a.track(e, props)), press: own(() => w.posthog.capture("$autocapture", { $event_type: "click" })) };
      for (const m of ["draw", "take", "owed", "begin", "pass", "leave", "done", "stand"]) p[m] = own((...args) => intro[m](...args));
      return p;
    } };
}
const U = { today: 0.1, light: 0.3, film: 0.6, map: 0.9 };
const names = (out) => out.map((e) => e.event.replace("neural_onboarding_", ""));
const four = (out) => out.filter((e) => /^neural_onboarding_/.test(e.event));
const bare = (e) => { const { variant, onboarding, onboarding_how, in_story, ...rest } = e.properties; return { event: e.event, ...rest }; };
function seeded(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test("1. four equal groups: 4,000 seeded draws for each way in, and the exact edges", async () => {
  assert.deepEqual(NG_INTRO_GROUPS, ["today", "light", "film", "map"]);
  assert.equal(NG_INTRO_WINNER, "", "the test is running");
  for (const [how, seed] of [["auto", 1427], ["asked", 2026]]) {
    const next = seeded(seed), n = { today: 0, light: 0, film: 0, map: 0 };
    for (let i = 0; i < 4000; i++) n[(await device().page({ stats: "none", u: [next()] }).draw(how)).g]++;
    assert.equal(n.today + n.light + n.film + n.map, 4000);
    // a share of a quarter over 4,000 draws has a standard deviation of 27.4: four of them either way
    for (const g of NG_INTRO_GROUPS) assert.ok(Math.abs(n[g] - 1000) <= 110, how + ": " + JSON.stringify(n));
  }
  for (const [u, g] of [[0, "today"], [0.2499, "today"], [0.25, "light"], [0.4999, "light"], [0.5, "film"], [0.7499, "film"], [0.75, "map"], [0.999999, "map"]])
    assert.equal((await device().page({ u: [u] }).draw("auto")).g, g, String(u));
});

test("2. a device is drawn once: asked again, after a reload, in another tab, and in two tabs at once", async () => {
  const d = device(), p = d.page({ u: [U.film, U.map] });
  assert.deepEqual(await p.draw("auto"), { g: "film", how: "auto", s: 0 });
  const kept = d.store.getItem(NG_INTRO_KEY);
  assert.equal(await p.draw("auto"), null, "the same page"); assert.equal(await p.draw("asked"), null, "the other way in");
  const q = d.page({ u: [U.light] });
  assert.equal(await q.draw("auto"), null, "another page");
  assert.equal(d.store.getItem(NG_INTRO_KEY), kept, "and the key is as it was");
  assert.deepEqual(names(four([...p.out, ...q.out])), ["drawn"]);
  // `today` is a draw like the others: once
  const t = device(); await t.page({ u: [U.today] }).draw("auto"); const t2 = t.page({ u: [U.map] });
  assert.equal(await t2.draw("auto"), null); assert.equal(t2.out.length, 0); assert.equal(t.key.g, "today");
  // two tabs at once: the browser's lock lets one in after the other, whichever asks first
  let turn = Promise.resolve(); const asked = [];
  const locks = { request: (name, fn) => { asked.push(name); return (turn = turn.then(() => new Promise((ok) => setTimeout(ok, 1))).then(fn)); } };
  const two = device(), one = two.page({ u: [U.film], win: { navigator: { locks } } }), other = two.page({ u: [U.map], win: { navigator: { locks } } });
  assert.deepEqual((await Promise.all([one.draw("auto"), other.draw("auto")])).map((g) => g?.g), ["film", undefined]);
  assert.deepEqual(asked, [NG_INTRO_KEY, NG_INTRO_KEY]); assert.deepEqual(names(four([...one.out, ...other.out])), ["drawn"]);
  // a browser that refuses the lock still draws, once
  const refused = device(), r = refused.page({ u: [U.map], win: { navigator: { locks: { request: async () => { throw new Error("no"); } } } } });
  assert.equal((await r.draw("auto")).g, "map"); assert.deepEqual(names(four(r.out)), ["drawn"]);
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
    const d = device(init), p = d.page({ u: [U.film], ...page });
    assert.equal(await p.draw(how), null, what); assert.equal(d.store.getItem(NG_INTRO_KEY), null, what); assert.equal(p.out.length, 0, what);
    assert.equal(p.a._rig.onboarding.length, 1, what + ": no draw was taken");
  }
  // the page's own first roll is not an earlier visit: "newcomer" was fixed when the app began
  const d = device(), p = d.page({ u: [U.film] }); d.store.setItem(G + "firstroll", "1");
  assert.equal((await p.draw("auto")).g, "film");
  assert.equal((await device({ [G + "firstroll"]: "owed", bjj_gi_mode: "gi" }).page({ u: [U.map], app: { _auth: () => ({ isAuthenticated: () => false }) }, search: "?utm_source=x" }).draw("auto")).g, "map", "a visit that was given nothing");
});

const whole = async (g, how = "auto", opts = {}) => {
  const d = device(), p = d.page({ u: [U[g]], ...opts }); await p.draw(how); p.begin(); p.stand(true);
  for (let n = 1; n <= NG_INTRO_STEPS; n++) { p.pass(n); p.pass(n); p.pass(1); }
  p.done(); p.stand(false); return { d, p };
};
test("4. the four events: exact, in order, each once", async () => {
  for (const how of ["auto", "asked"]) for (const g of ["light", "film", "map"]) {
    const { d, p } = await whole(g, how);
    assert.deepEqual(four(p.out).map(bare), [{ event: "neural_onboarding_drawn", group: g, how },
      ...[1, 2, 3, 4, 5, 6].map((step) => ({ event: "neural_onboarding_step", group: g, step, how })), { event: "neural_onboarding_done", group: g, how }]);
    const n = p.out.length; p.pass(3); p.pass(6); p.done(); p.leave("skip"); p.leave("closed");
    assert.equal(p.out.length, n, "none of them twice, and nothing after the end"); assert.equal(d.key.d, 1);
  }
  const t = device().page({ u: [U.today] }); await t.draw("auto"); t.pass(1); t.leave("closed"); t.done();
  assert.deepEqual(four(t.out).map(bare), [{ event: "neural_onboarding_drawn", group: "today", how: "auto" }], "`today` is counted, and is only ever drawn");
  // left: with the step the player was in, whatever the reason; then it is over
  for (const why of ["skip", "failed"]) {
    const p = device().page({ u: [U.map] }); await p.draw("auto"); p.stand(true); if (why === "skip") { p.pass(1); p.pass(2); } p.leave(why); p.pass(4); p.done(); p.leave("closed");
    assert.deepEqual(four(p.out).map(bare).at(-1), { event: "neural_onboarding_left", group: "map", step: why === "skip" ? 3 : 1, why, how: "auto" }); assert.equal(names(four(p.out)).filter((n) => n !== "step").join(), "drawn,left");
  }
  // each is written before it is sent: a page that dies in between loses one and never doubles one
  const d = device(), p = d.page({ u: [U.film] }), at = []; const cap = p.w.posthog.capture; p.w.posthog.capture = function (e, x) { at.push([e, d.key?.s, d.key?.l, d.key?.d]); return cap.call(this, e, x); };
  await p.draw("auto"); p.pass(1); p.leave("closed"); p.pass(2); p.done();
  assert.deepEqual(at.map((x) => x.slice(1)), [[0, undefined, 0], [1, undefined, 0], [1, 1, 0], [2, 1, 0], [2, 1, 1]]);
});

test("5. no step, left or done of a device whose draw was never counted; the story runs all the same", async () => {
  const out = [];
  // blocked, and opted out: nothing at all, also when a later page has the statistics
  for (const first of [{ stats: "none" }, { win: { posthog: Object.assign(new Library({}), { optedOut: true }) } }]) {
    const d = device(), p = d.page({ u: [U.film], ...first }); assert.equal((await p.draw("auto")).g, "film"); p.stand(true); p.pass(1); assert.equal(d.key.s, 1, "the step is kept"); out.push(...p.out);
    const q = d.page(); assert.equal(q.owed().s, 1, "and the story goes on"); q.stand(true); q.pass(2); q.leave("skip"); out.push(...q.out); assert.deepEqual(q.w.posthog.kept, {}, "no group either");
  }
  // the library never came: the queue, `drawn` in it, went with the page
  const d = device(), p = d.page({ stats: "coming", u: [U.film] }); await p.draw("auto"); p.stand(true); p.pass(1); assert.equal(d.key.c, 1);
  const q = d.page(); q.owed(); q.stand(true); q.pass(2); q.done(); out.push(...q.out); assert.equal(d.key.c, 0);
  assert.deepEqual(names(four(out)), []);
  // it came in the middle: the queue was taken, so the next page counts on
  const e = device(), r = e.page({ stats: "coming", u: [U.film] }); await r.draw("auto"); r.stand(true); r.pass(1); const lib = r.land(); assert.equal(e.key.c, 2);
  const s = e.page(); s.owed(); s.stand(true); s.pass(2);
  assert.deepEqual(names(four([...lib.out, ...s.out])), ["drawn", "step", "step"]);
  // a statistics part that throws stops nothing
  const bad = device(), b = bad.page({ u: [U.map] }); for (const m of ["register", "set_config", "capture"]) b.w.posthog[m] = () => { throw new Error("no"); };
  assert.equal((await b.draw("auto")).g, "map"); b.stand(true); b.pass(1); b.stand(false); assert.equal(bad.key.s, 1);
});

test("6. a reload in the middle: the story goes on where it was, the draw and what was sent stay", async () => {
  const d = device(), p = d.page({ u: [U.light] }); await p.draw("auto"); p.stand(true); p.pass(1); p.pass(2); p.pass(3); p.leave("closed");
  d.store.setItem("bjj-neural-owner:guest:progress", "{}"); const q = d.page({ u: [U.map] });
  assert.deepEqual(q.owed(), { g: "light", how: "auto", s: 3, begun: true }, "also once its question has been saved as progress");
  q.stand(true); q.pass(3); q.pass(4); q.leave("closed"); q.pass(5); q.pass(6); q.done();
  assert.deepEqual(four([...p.out, ...q.out]).map((e) => [names([e])[0], e.properties.step, e.properties.why].filter((x) => x != null).join(" ")),
    ["drawn", "step 1", "step 2", "step 3", "left 4 closed", "step 4", "step 5", "step 6", "done"]);
  assert.equal(d.page().owed(), null, "finished: nothing is owed"); assert.equal(q.a._rig.onboarding.length, 1, "and nobody was drawn again");
  const s = device(), t = s.page({ u: [U.map] }); await t.draw("auto"); t.leave("closed"); const u = s.page(); u.owed(); u.leave("skip");
  assert.deepEqual(names(four([...t.out, ...u.out])), ["drawn", "left"], "left once, though it was closed and then skipped"); assert.equal(s.page().owed(), null, "skipped: nothing is owed");
  const f = device(); await f.page({ u: [U.today] }).draw("auto"); assert.equal(f.page().owed(), null, "`today` owes nothing"); assert.equal(device().page().owed(), null, "nor does a device never drawn");
});

test("7. every other event of the device carries the group from the draw on", async () => {
  for (const [g, how] of [["today", "auto"], ["film", "auto"], ["map", "asked"]]) {
    const d = device(), p = d.page({ u: [U[g]] }); p.send("neural_roll_started", { a: 1 }); await p.draw(how); p.send("neural_move_picked", { technique: "Armbar" }); p.press();
    const q = d.page(); q.send("neural_card_answered"); q.press();   // another visit: the library kept it
    const [before, drawn, ...rest] = [...p.out, ...q.out];
    assert.equal("onboarding" in before.properties, false, "not what came before it"); assert.equal(drawn.event, "neural_onboarding_drawn");
    assert.equal(rest.length, 4); for (const e of rest) assert.deepEqual([e.properties.onboarding, e.properties.onboarding_how], [g, how], e.event);
    assert.equal(rest[0].properties.technique, "Armbar", "and keeps its own"); assert.equal(rest[0].properties.variant, "neural");
  }
  // the library still on its way: the same, once it lands
  const d = device(), p = d.page({ stats: "coming", u: [U.light] }); await p.draw("auto"); p.send("neural_move_picked"); const lib = p.land(); p.press(); p.send("neural_card_answered");
  assert.deepEqual(lib.out.map((e) => e.properties.onboarding), ["light", "light", "light", "light"]);
});

test("8. `in_story` is on the first and the last event of a story, the app's and the library's, and on none beside it", async () => {
  for (const stats of ["here", "coming"]) {
    const d = device(), p = d.page({ stats, u: [U.film] }), wasThere = []; let lib = p.w.posthog;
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
  const p = device().page({ stats: "coming", u: [U.map] }); await p.draw("auto"); p.stand(true); p.send("in"); p.stand(false); const lib = p.land(); p.press();
  assert.deepEqual(lib.out.map((e) => !!e.properties.in_story), [false, true, false]);
});

test("9. a group shown on request draws nothing, stores nothing and counts nothing", async () => {
  for (const g of NG_INTRO_GROUPS) for (const init of [{}, { "bjj-neural-owner:guest:progress": "{}" }]) {
    const d = device(init), was = [...d.store.rows], p = d.page({ look: g, u: [U.film] });
    assert.deepEqual(await p.draw("auto"), { g, how: "look", s: 0 }); p.begin(); p.stand(true); for (let n = 1; n <= 6; n++) p.pass(n); p.leave("skip"); p.done(); p.stand(false);
    assert.equal(p.out.length, 0, g); assert.deepEqual([...d.store.rows], was, g); assert.deepEqual(d.kept, {}); assert.equal(p.a._rig.onboarding.length, 1, "no draw was taken"); assert.equal(p.owed(), null);
  }
  // on a device in the middle of its own story: that one is untouched
  const d = device(), p = d.page({ u: [U.film] }); await p.draw("auto"); p.pass(1); const key = d.store.getItem(NG_INTRO_KEY), q = d.page({ look: "map" }); assert.equal(q.owed(), null, "and not gone on with here"); await q.draw("auto"); q.pass(1); q.pass(2); q.done();
  assert.equal(d.store.getItem(NG_INTRO_KEY), key); assert.equal(q.out.length, 0);
  assert.equal(new IntroDevice({}, { look: "other", store: d.store, win: {} }).look, "", "a name that is no group is no request");
});

test("10. the end of the test: every newcomer gets the winner, nothing is drawn or counted, no other story goes on", async () => {
  for (const winner of NG_INTRO_GROUPS) {
    const d = device(), p = d.page({ winner, u: [U.film] }); assert.equal((await p.draw("auto")).g, winner); assert.equal(p.a._rig.onboarding.length, 1, "nothing is drawn");
    p.stand(true); p.pass(1); assert.equal(p.out.length, 0, "nothing is counted"); assert.deepEqual(d.kept, {}); assert.equal(await d.page({ winner }).draw("auto"), null, "and it comes once");
    assert.deepEqual(d.page({ winner }).owed()?.s ?? null, winner === "today" ? null : 1);
  }
  const d = device(), p = d.page({ u: [U.map] }); await p.draw("auto"); p.pass(1);
  assert.equal(d.page({ winner: "film" }).owed(), null, "a losing story in the middle is not gone on with");
  const q = d.page({ winner: "map" }); assert.equal(q.owed().s, 1); q.pass(2); q.done(); assert.equal(q.out.length, 0, "the winning one is, uncounted");
  assert.equal(await device({ "bjj-neural-owner:guest:progress": "{}" }).page({ winner: "film" }).draw("auto"), null, "nor does a player meet it now");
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
  cur.rig("onboarding", [U.film]); const intro = new IntroDevice(cur, { win: { localStorage: d.store } }); await intro.draw("auto"); intro.pass(1);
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
  for (const [what, d] of [["refuses", full], ["forgets", forgets]]) { const p = d.page({ u: [U.film] }); assert.equal(await p.draw("auto"), null, what); assert.equal(p.out.length, 0, what); assert.deepEqual(d.kept, {}, what); }
  const none = {}; Object.defineProperty(none, "localStorage", { get() { throw new Error("SecurityError"); } });
  const closed = new IntroDevice({ track() {} }, { win: none }); assert.equal(await closed.draw("auto"), null); assert.equal(closed.owed(), null);
  const d = device(), p = d.page({ u: [U.film] }); await p.draw("auto"); p.stand(true); p.pass(1); d.store.removeItem(NG_INTRO_KEY); const n = p.out.length;
  p.pass(2); p.leave("skip"); p.done(); assert.equal(p.out.length, n); assert.equal(d.store.getItem(NG_INTRO_KEY), null, "what the player cleared stays cleared");
  for (const bad of ["", "x", "null", "7", "{}", '{"g":"other","s":1}', '{"g":"film"}', '{"g":"film","s":-1}', '{"g":"film","s":7}', '{"g":"film","s":1.5}']) {
    const d = device({ [NG_INTRO_KEY]: bad }), p = d.page({ u: [U.film] }); assert.equal(await p.draw("auto"), null, bad); assert.equal(p.owed(), null, bad); p.pass(1); p.done(); assert.equal(p.out.length, 0, bad); assert.equal(d.store.getItem(NG_INTRO_KEY), bad);
  }
});

test("13. drawn on a page of its own: the story waits to be asked for, and a player never meets it later", async () => {
  const d = device(), p = d.page({ u: [U.light] }); assert.deepEqual(await p.draw("asked"), { g: "light", how: "asked", s: 0 }); assert.equal(d.key.b, 0);
  assert.deepEqual(d.page().owed(), { g: "light", how: "asked", s: 0, begun: false }, "not begun, and still a newcomer's device");
  d.store.setItem("bjj-neural-owner:guest:progress", "{}"); assert.equal(d.page().owed(), null, "played meanwhile: never");
  const e = device(), q = e.page({ u: [U.light] }); await q.draw("asked"); q.begin(); q.pass(1); e.store.setItem("bjj-neural-owner:guest:progress", "{}");
  assert.deepEqual(e.page().owed(), { g: "light", how: "asked", s: 1, begun: true }, "begun: gone on with after a reload");
  assert.deepEqual(four(q.out).map(bare).map((x) => x.how), ["asked", "asked"]);
});

test("14. the key is named in one module, and the list of an account's own keys does not know it", () => {
  const dir = new URL("../neural/src/", import.meta.url), files = readdirSync(dir).filter((f) => /\.(src\.jsx?|css)$/.test(f)), text = (f) => readFileSync(new URL(f, dir), "utf8");
  assert.equal(NG_INTRO_KEY, "bjj_onboarding"); assert.ok(files.length > 20);
  assert.deepEqual(files.filter((f) => /bjj_onboarding|NG_INTRO_KEY/.test(text(f))), ["intro-draw.src.js"]);
  assert.ok(!/Math\.random\(/.test(text("intro-draw.src.js")), "it draws through the app's own `rng`");
});
