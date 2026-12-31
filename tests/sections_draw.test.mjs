// THE SECTIONS' TEST: who is drawn, once, and what is sent of it (v1.438.0): neural/src/sections-look.src.js.
//   1. switched off as merged: nobody is drawn, nothing is stored or sent   2. two groups, equal shares, kept on every later page
//   3. drawn when a section is on the screen, in its group's look, and once a browser: not before, not in another look, not twice, not by a second tab
//   4. whoever has chosen is never drawn, by address, `auto`, dashboard or account   5. ...and after the draw is marked, and told with the group
//   6. what is counted: the library there, on its way, blocked, opted out   7. a storage that refuses or forgets draws nobody, who keeps today's look
//   8. the switch ends it   9. a machine's browser is not drawn unless it asks   10. another throw than the introduction's, and another key
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SectionsLook, NG_SECTIONS_KEY as KEY, NG_SECTIONS_SETTING as SETTING, NG_SECTIONS_WINNER } from "../neural/src/sections-look.src.js";

function memory(init = {}) { const rows = new Map(Object.entries(init)); return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => { rows.set(k, String(v)); }, removeItem: (k) => { rows.delete(k); } }; }
// a step at every look, so that nothing here happens at the same moment
let clock = 1795500000000; Date.now = () => ++clock;
/** The statistics as the page has them: a library, or the queue that stands in for it until `land` */
function library(loaded = true, out = false) {
  const sent = [], marks = {}, waiting = [];
  const ph = { __loaded: loaded, capture: (n, p, o) => { sent.push([n, { ...p }, o]); }, register: (m) => { Object.assign(marks, m); }, push: (f) => { waiting.push(f); }, has_opted_out_capturing: () => out };
  return { ph, sent, marks, land() { ph.__loaded = true; for (const f of waiting.splice(0)) f.call(ph); } };
}
/** A page of a browser. `throws`: what the app's dice give, in turn. */
function page(store, { href = "/Positions/Mount/Top", lib = library(), throws = [0.9], winner = "", settings = {}, width = 390, robot = false, locks, asks, user } = {}) {
  const tags = [], told = [], app = { settings, _settingsAt: Object.fromEntries(Object.keys(settings).map((k) => [k, 5])), _authUserId: user, _progressOwner: { kind: user ? "account" : "guest", id: user }, get(k, d) { return this.settings[k] ?? d; }, set(k, v) { this.settings[k] = v; this._settingsAt[k] = Date.now(); },
    rng(tag) { tags.push(tag); return throws[(tags.length - 1) % throws.length]; }, isTest: () => robot, track: (n, p) => { told.push([n, p]); }, _saveProgress() {} };
  // a word in the address, as the app's start leaves it (tests/sections_look.test.mjs runs the real lines)
  if (/[?]sections=/.test(href)) store.setItem("bjj_sections_asked", Date.now() + href.slice(1) + " " + (user || ""));
  const win = { location: { href: "https://site.test" + href }, localStorage: store, innerWidth: width, NG_APP_VERSION: "1.2.3", posthog: lib?.ph, navigator: { webdriver: robot, locks }, performance: { getEntriesByType: () => [] }, history: { state: null, replaceState() {} }, __NG_SECTIONS__: asks };
  return { look: winner == null ? new SectionsLook(app, win) : new SectionsLook(app, win, winner), app, win, lib, tags, told };
}
const key = (store) => JSON.parse(store.getItem(KEY)), drawn = (lib) => lib.sent.filter(([n]) => n === "neural_sections_drawn");

test("1. switched off, as it is merged: nobody is drawn, and nothing is stored or sent", async () => {
  assert.equal(NG_SECTIONS_WINNER, "today"); const s = memory(), p = page(s, { winner: null }); assert.equal(p.look.look(), "original"); await p.look.seen("original", "positions");
  assert.equal(s.rows.size, 0); assert.deepEqual([p.lib.sent, p.told, p.tags, p.lib.marks], [[], [], [], {}]);
});

test("2. two groups, equal shares, and a browser keeps its own", () => {
  const count = { original: 0, new: 0 }; for (let i = 0; i < 1000; i++) count[page(memory(), { throws: [(i + 0.5) / 1000] }).look.look()]++; assert.deepEqual(count, { original: 500, new: 500 });
  for (const [at, want] of [[0.1, "original"], [0.9, "new"]]) { const s = memory(), a = page(s, { throws: [at] }); assert.equal(a.look.look(), want); assert.equal(a.look.look(), want); assert.equal(a.tags.length, 1, "thrown once"); const b = page(s, { throws: [1 - at] }); assert.equal(b.look.look(), want, "the next page"); assert.equal(b.tags.length, 0); }
});

test("3. drawn when a section is on the screen in its group's look, once a browser", async () => {
  for (const [at, group, look] of [[0.1, "today", "original"], [0.9, "new", "new"]]) for (const [width, view] of [[640, "phone"], [641, "wide"]]) {
    const s = memory(), p = page(s, { throws: [at], width }); p.look.look(); assert.equal(p.lib.sent.length, 0, "an article alone draws nobody"); assert.deepEqual(p.lib.marks, {});
    await p.look.seen(look === "new" ? "original" : "new", "positions"); assert.equal(p.lib.sent.length, 0, "nor another look than its group's"); assert.equal(key(s).c, undefined);
    const wrote = []; const send = p.lib.ph.capture; p.lib.ph.capture = (...x) => { wrote.push(key(s).c); send(...x); };
    await p.look.seen(look, "positions"); assert.deepEqual(drawn(p.lib), [["neural_sections_drawn", { variant: "neural", app_version: "1.2.3", group, loaded: true, view, node_type: "positions", "$feature/sections": group }, { send_instantly: true }]]); assert.deepEqual(wrote, [2], "the key is written before the event");
    assert.deepEqual(p.lib.marks, { sections: group }); await p.look.seen(look, "positions"); const q = page(s); q.look.look(); await q.look.seen(look, "submissions"); assert.equal(p.lib.sent.length + q.lib.sent.length, 1, "once"); assert.deepEqual(q.lib.marks, { sections: group }, "the next page's events say it too");
  }
  let held = Promise.resolve(); const asked = [], locks = { request: (n, f) => { asked.push(n); return held = held.then(f); } }, s = memory(), two = [page(s, { locks }), page(s, { locks })]; two.forEach((p) => p.look.look());
  await Promise.all(two.map((p) => p.look.seen("new", "positions"))); assert.equal(two.flatMap((p) => p.lib.sent).length, 1, "two tabs"); assert.deepEqual(asked, [KEY, KEY], "one at a time, in every tab of the browser"); const r = page(memory(), { locks: { request: async () => { throw new Error("no"); } } }); r.look.look(); await r.look.seen("new", "positions"); assert.equal(r.lib.sent.length, 1, "a lock refused");
});

test("4. whoever has chosen is never drawn", async () => {
  for (const o of [{ href: "/?sections=new" }, { href: "/?sections=original" }, { href: "/?sections=accordion" }, { href: "/?sections=auto" }, { settings: { [SETTING]: "new" }, user: "A" }, { settings: { [SETTING]: "auto" }, user: "A" }]) {
    const s = memory(), p = page(s, o), look = p.look.look(); await p.look.seen(look, "positions"); assert.equal(p.lib.sent.length, 0, JSON.stringify(o)); assert.equal(p.tags.length, 0); assert.deepEqual(p.lib.marks, {}); if (/=auto|:"auto"/.test(JSON.stringify(o))) assert.equal(look, "original");
    if (o.href) { const q = page(s); await q.look.seen(q.look.look(), "positions"); assert.equal(q.lib.sent.length + q.tags.length, 0, "nor later"); assert.deepEqual(p.told, [["neural_sections_chosen", { to: o.href.split("=")[1], how: "address", group: "" }]]); }
  }
  // another account's word in this browser: this one gets today's sections and is no part of the test, and nothing is thrown for it
  const s = memory({ [KEY]: JSON.stringify({ w: "accordion", t: 1, o: 1 }) }), p = page(s, { user: "B" }); assert.equal(p.look.look(), "original"); await p.look.seen("original", "positions"); assert.deepEqual([p.lib.sent, p.tags, key(s).g], [[], [], undefined], "another account's word");
});

test("5. whoever chooses after the draw is told with the group, and marked from then on", async () => {
  const s = memory(), p = page(s); p.look.look(); await p.look.seen("new", "positions"); p.look.choose("original", "settings"); assert.equal(p.look.look(), "original"); assert.deepEqual(p.told, [["neural_sections_chosen", { to: "original", how: "settings", group: "new" }]]);
  assert.deepEqual(p.lib.marks, { sections: "new", sections_own: true }); const q = page(s, { href: "/?sections=auto" }); assert.equal(q.look.look(), "new", "`auto`: its group's look again"); assert.deepEqual(q.lib.marks, { sections: "new", sections_own: true }, "but out of the comparison");
  const t = memory(), a = page(t); a.look.look(); await a.look.seen("new", "positions"); const b = page(t, { settings: { [SETTING]: "accordion" }, user: "A" }); assert.equal(b.look.look(), "accordion"); assert.deepEqual(b.lib.marks, { sections: "new", sections_own: true }, "chosen on another device");
  const u = memory(), c = page(u); c.look.look(); c.look.choose("new", "settings"); await c.look.seen("new", "positions"); assert.equal(c.lib.sent.length, 0, "thrown but not yet seen: never drawn"); assert.equal(c.told[0][1].group, "");
  const d = page(memory(), { user: "A" }); d.look.look(); d.app.settings[SETTING] = "accordion"; await d.look.seen("new", "positions"); assert.equal(d.lib.sent.length, 0, "the account's choice came in between");
});

test("6. what is counted: the library there, on its way, blocked, opted out", async () => {
  const s = memory(), p = page(s, { lib: library(false) }); p.look.look(); await p.look.seen("new", "positions"); assert.equal(key(s).c, 1); const [[, props]] = drawn(p.lib); assert.equal(props.loaded, false); assert.equal("$feature/sections" in props, false); assert.deepEqual(p.lib.marks, { sections: "new" }, "in this page's queue");
  const other = page(s); assert.deepEqual(other.lib.marks, {}, "another page does not know whether it left"); assert.equal(key(s).c, 1); p.look.choose("accordion", "settings"); p.lib.land(); assert.equal(key(s).c, 2); assert.equal(key(s).w, "accordion", "what was chosen meanwhile stays"); assert.equal(page(s).lib.marks.sections, "new");
  for (const lib of [null, library(true, true)]) { const t = memory(), q = page(t, { lib }); assert.equal(q.look.look(), "new", "it still has its group's look"); await q.look.seen("new", "positions"); assert.equal(key(t).c, 0); const r = page(t); await r.look.seen(r.look.look(), "positions"); assert.deepEqual([r.lib.sent, r.lib.marks], [[], {}], "and is never counted later"); if (lib) assert.equal(lib.sent.length, 0); }
});

test("7. a storage that refuses or forgets draws nobody, who keeps today's look", async () => {
  const no = () => { throw new Error("full"); };
  for (const store of [{ getItem: () => null, setItem: no }, { getItem: no, setItem: no }, { getItem: () => null, setItem() {} }]) { const p = page(store); assert.equal(p.look.look(), "original"); await p.look.seen("original", "positions"); await p.look.seen("new", "positions"); assert.equal(p.lib.sent.length, 0); }
});

test("8. a winner's name ends the test, also for whoever was drawn", async () => {
  for (const [winner, want] of [["today", "original"], ["new", "new"]]) for (const at of [0.1, 0.9]) {
    const s = memory(), a = page(s, { throws: [at] }), was = a.look.look(); await a.look.seen(was, "positions"); const p = page(s, { winner }), fresh = page(memory(), { winner }); assert.equal(p.look.look(), want); assert.equal(fresh.look.look(), want);
    const early = memory(); page(early, { throws: [at] }).look.look(); const e = page(early, { winner }); await e.look.seen(was, "positions"); assert.equal(e.lib.sent.length, 0, "thrown before the end, on the screen after it");
    await p.look.seen(want, "positions"); await fresh.look.seen(want, "positions"); assert.deepEqual([p.lib.sent, p.lib.marks, fresh.lib.sent, fresh.tags], [[], {}, [], []]);
  }
});

test("9. a machine's browser gets today's sections, unless it asks for the test", () => {
  const p = page(memory(), { robot: true }); assert.equal(p.look.look(), "original"); assert.equal(p.tags.length, 0); assert.equal(page(memory(), { robot: true, winner: null, asks: true }).look.look(), "new", "also while the switch is off");
});

test("10. it has nothing to do with the introduction's draw", () => {
  const p = page(memory()); p.look.look(); assert.deepEqual(p.tags, ["sections"]); const src = readFileSync(new URL("../neural/src/sections-look.src.js", import.meta.url), "utf8").replace(/^\/\/.*$/gm, ""); assert.equal(/onboarding|intro/i.test(src), false);
});
