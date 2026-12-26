// LISTS ARE KEPT IN A FREE ACCOUNT, THE RULES (v1.418.0; `_listDoor`, `_listBack`, `_paintBadgeCta` in app.src.jsx). What a player
// sees and presses is e2e/journeys/list-door.spec.ts and guest-foot.spec.ts; what no journey there meets is here, on the REAL app
// class, the real progress host and the real wire (signin_return.test.mjs's way):
//   1  who meets the door: a definite guest whose device holds no list, on a build with accounts; each other case, one at a time;
//   2  the sign-in's note carries the technique, and only the door's own opening of the form puts one in it;
//   3  where the menu opens again: the tab that came back to the front door, and the page the door was opened on; no other tab;
//   4  (and 4b) it waits for the graph and the account's first pull, takes a star of that technique if one is drawn, else the middle, and
//      gives up on a technique the graph does not know, a menu the player opened meanwhile, and an app taken down;
//   4b a payload that lands leaves the menu up; everything else that shut it shuts it (list-door.spec.ts 6 has the landing itself);
//   6  a class owed to a sign-in: kept after the first pull, once, never a second copy of one the account holds;
//   7  a class refused while a sign-up waits for its mail, or kept by hand, is taken out of the sign-in's note;
//   8  (8b to 8e) two tabs of one browser on the class's link: Save in the second keeps no second copy, signed in like the first or still a
//      guest's; and where that tab cannot be signed in, the class is kept all the same;
//   9  the note of a class's Save is spent by the tab that hears the sign-in, wherever it stands, and that tab keeps the class;
//   10 a class refused while it is being kept is not kept; 11 a Save is never lost without a word;
//   12 (and 12b) the door with the class's page gone, and with an account whose lists do not come;
//   13 the page closed, or put in the background, while a Save waits; 14 a sign-in that throws in that wait;
//   15 an account's own Save before its lists are read waits for them; 16 an answer in one tab leaves what another tab answered;
//   18 the later answer wins, whatever the clock of the one it has read; 19 a corrected link of a class kept before is on offer;
//   20 an answer to it leaves the first link's record alone;
//   5  the guest's foot: a definite guest with Master the game shut, and nobody else; an account still being verified is no guest.
// MUTANTS: see the table at the end of this file.
// Run: node --test tests/list_door.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const SOURCE = [knowledgeSource, strip(rd("neural/src/gameplan-debt.src.js")), strip(rd("neural/src/progress-owner.src.js")), strip(rd("neural/src/lists-codec.src.js")), strip(rd("neural/src/lists.src.js")),
  rd("neural/src/challenge-definitions.src.js"), rd("neural/src/challenge-engine.src.js"), rd("neural/src/app.src.jsx"), rd("neural/src/challenge-ui.src.js")].join("\n");
const { Component, ngProgressCreateHost, ngListShareId } = new Function("DCLogic", "React", SOURCE + "\nreturn { Component, ngProgressCreateHost, ngListShareId };")(class DCLogic {}, { createRef: () => ({ current: null }) });
const KEY = "bjj-neural-signin-intent", MIN = 60 * 1000;

/** run with a browser's globals: an address, a page load's birth, storage, and what the page draws */
async function browser({ at = "/", born = Date.now() - 60 * MIN, url = "https://accounts.example", stars = [] } = {}, run) {
  const rows = new Map(), u = new URL(at, "https://site.example"), timers = [];
  const world = { location: { origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash }, performance: { timeOrigin: born, now: () => 0 },
    localStorage: { getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: (k) => rows.delete(k) },
    document: { querySelectorAll: (s) => stars.filter((b) => s.split(",").some((one) => b.getAttribute(one.slice(1, -1)) != null)) }, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; } };
  world.window = { __SUPABASE_URL: url, location: world.location };
  const old = {}; for (const k in world) { old[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: world[k] }); }
  try { return await run({ ...world, rows, timers }); }
  finally { for (const k in world) { if (old[k]) Object.defineProperty(globalThis, k, old[k]); else delete globalThis[k]; } }
}
const app = (auth, more = {}) => Object.assign(Object.create(Component.prototype), { lists: {}, user: null, _progressLocalOnly: false, _auth: () => auth, track() {}, openModal() {}, renderAuth() {} }, more);
const GUEST = { isAuthenticated: () => false }, HELD = { isAuthenticated: () => true };

test("1. the door is for a definite guest with no list, on a build with accounts; every other case goes on as before", () => browser({}, async ({ window, location }) => {
  const list = { l1: { name: "Mine", t: 1, items: [] } };
  assert.equal(app(GUEST)._listDoor(), true, "a guest, no list, accounts");
  assert.equal(app(GUEST, { lists: list })._listDoor(), false, "a device that holds a list, an empty one too: nobody is asked");
  assert.equal(app(GUEST, { user: { name: "P" } })._listDoor(), false, "an account");
  assert.equal(app(GUEST, { _progressLocalOnly: true })._listDoor(), false, "an account played offline: its lists are on the device or in the cloud");
  assert.equal(app(HELD)._listDoor(), false, "a stored session still being verified: its lists are not in yet");
  assert.equal(app(null)._listDoor(), false, "no accounts code on the page: nobody can tell who this is");
  location.search = "?code=x";
  assert.equal(app(GUEST)._listDoor(), false, "a sign-in on its way back");
  location.search = "";
  for (const none of [undefined, ""]) { window.__SUPABASE_URL = none; assert.equal(app(GUEST)._listDoor(), false, "a build with no accounts (" + JSON.stringify(none) + "): a door that opens on nothing is not drawn"); }
}));

test("2. the note carries the door's technique, and a form opened from anywhere else carries none", () => browser({ at: "/Positions/Mount/Top" }, async ({ rows }) => {
  const a = app(GUEST), note = () => { a._signinIntent("google", "create"); return JSON.parse(rows.get(KEY)); };
  a.openAuth("create", "Transitions/Knee-Slice-Pass");
  assert.equal(note().list, "Transitions/Knee-Slice-Pass");
  a._authMode = "login";   // the form's own switch between the two: the technique stays owed
  assert.equal(note().list, "Transitions/Knee-Slice-Pass");
  a.openAuth("create");
  assert.deepEqual(Object.keys(note()).sort(), ["at", "method", "mode", "page"], "the next opening, from elsewhere: the note of v1.414.0");
  a.openAuth("create", "");
  assert.equal("list" in note(), false, "the + names no technique");
  a.openAuth("create", "AAECAw");
  assert.equal(note().list, "AAECAw", "a received class's Save names the class, by its code (v1.418.2)");
}));

test("3. where the menu opens again: the page the door was opened on, or the front door of a later page load; no other tab", async () => {
  const T = "Transitions/Knee-Slice-Pass", page = "/Positions/Mount/Top", now = Date.now();
  const cases = [
    [{ at: page, born: now - 60 * MIN }, page, 1, "logged in by email, never left"],
    [{ at: "/", born: now - 60 * MIN }, undefined, 1, "the same, at the front door"],
    [{ at: "/", born: now }, page, 1, "back from Google at the front door"],
    [{ at: page, born: now }, page, 1, "the page reloaded while the email was out"],
    [{ at: "/", born: now - 60 * MIN }, page, 0, "an older tab at the front door"],
    [{ at: "/Principles/Frames", born: now }, page, 0, "a later tab the player opened on another page"],
    [{ at: "/Principles/Frames", born: now - 60 * MIN }, page, 0, "the asking tab, played on since"],
    [{ at: "/Principles/Frames", born: now }, undefined, 0, "asked at the front door, heard on a page"],
  ];
  for (const [where, from, opens, what] of cases) await browser(where, async ({ rows }) => {
    const back = [], a = app(GUEST, { _listBack: (id) => back.push(id), _openReturn() {} }); a._progressHost = { live: () => a };
    rows.set(KEY, JSON.stringify({ method: "email", mode: "login", at: now - MIN, page: from, list: T }));
    a._signinCompleted();
    assert.deepEqual(back, opens ? [T] : [], what); assert.equal(rows.has(KEY), false, what + ": the note is spent either way");
  });
  await browser({ at: page }, async ({ rows }) => {
    const back = [], a = app(GUEST, { _listBack: (id) => back.push(id), _openReturn() {} });
    rows.set(KEY, JSON.stringify({ method: "email", mode: "login", at: now - MIN, page })); a._progressHost = { live: () => a }; a._signinCompleted();
    rows.set(KEY, JSON.stringify({ method: "email", mode: "login", at: now - MIN, page, list: T })); a._progressHost = { live: () => null }; a._signinCompleted();
    assert.deepEqual(back, [], "a note with no technique, and a browser with no live app: nothing opens");
  });
});

test("4. it waits for the graph and the first pull, then for a star of the technique; with none it opens in the middle, once", async () => {
  const T = "Transitions/Knee-Slice-Pass", star = (id, drawn) => ({ getAttribute: () => id, getClientRects: () => (drawn ? [1] : []) });
  /** run the waits: `on` is called before each one */
  const wait = async (a, timers, on = () => {}) => { let n = 0; while (timers.length && n < 200) { on(n++); timers.shift().fn(); } return n; };
  const made = (more = {}) => { const opened = [], a = app(GUEST, { openListPicker: (id, from, at) => opened.push([id, from, at]), nodes, ...more }); return { a, opened }; };
  // the graph as the app holds it: a technique, and a position's two seats, the partner carrying its own id and its hub's index (`pi`)
  const P = "Positions/Closed-Guard", nodes = [{ id: P, rep: 1, pi: 1 }, { id: P + "/Bottom", pi: 0 }, { id: T }];
  const drawn = star(T, true), known = new Map([[P, 0], [P + "/Bottom", 1], [T, 2]]);
  await browser({ stars: [star("Positions/Mount", true), star(T, false), drawn] }, async ({ timers }) => {
    const { a, opened } = made();
    a._listBack(T); assert.equal(opened.length, 0, "no graph, no pull: it waits, whatever stars are drawn");
    await wait(a, timers, (n) => { if (n === 3) a._idIndex = known; if (n === 6) { assert.equal(opened.length, 0, "the graph alone is not enough: the account's own lists are not in"); a._pulled = true; } });
    assert.deepEqual(opened, [[T, "signin", drawn]], "then at once, hung from the star that is drawn, once");
  });
  await browser({ stars: [drawn, star(P + "/Bottom", true)] }, async ({ timers }) => {
    const { a, opened } = made({ _idIndex: known, _pulled: true });
    a._listBack(P); assert.equal(timers.length, 0, "a seat's star is its site's, under the partner's own id too: no wait");
    assert.deepEqual(opened.map(([id, from, at]) => [id, from, at?.getAttribute()]), [[P, "signin", P + "/Bottom"]], "and the menu hangs from it");
  });
  await browser({}, async ({ timers }) => {
    const { a, opened } = made({ _idIndex: known, _pulled: true });
    a._listBack(T); const n = await wait(a, timers);
    assert.deepEqual(opened, [[T, "signin", null]], "no star drawn: the middle of the screen"); assert.ok(n * 250 <= 3500, "after 3 s, not 10 (" + n + " waits)");
  });
  await browser({}, async ({ timers }) => {
    const { a, opened } = made({ _pulled: true, _idIndex: known });
    a._listBack("Transitions/No-Such-Pass"); await wait(a, timers);
    assert.deepEqual(opened, [], "a technique the graph does not know opens nothing");
  });
  await browser({}, async ({ timers }) => {
    const { a, opened } = made({ _idIndex: known, _pulled: true });
    a._listBack(T); await wait(a, timers, (n) => { if (n === 1) a._pickEl = {}; });
    assert.deepEqual(opened, [], "a menu the player opened meanwhile is left alone");
    const { a: b, opened: o2 } = made({ _idIndex: known, _pulled: true });
    b._listBack(T); await wait(b, timers, (n) => { if (n === 1) b.__ngDestroyed = true; });
    assert.deepEqual(o2, [], "an app taken down opens nothing");
  });
  await browser({ stars: [drawn] }, async ({ timers }) => {
    const { a, opened } = made({ _idIndex: known });
    a._listBack(T); await wait(a, timers);
    assert.deepEqual(opened, [[T, "signin", null]], "a pull that never lands holds it 10 s at most: the player is signed in, and the menu is theirs");
  });
});

test("6. a class owed to a sign-in is kept after the first pull, once, by the ordinary Save; the one the account holds already gets no second copy", async () => {
  const code = "AAECAwQFBgcICQ", other = "AAECAwQFBgcIDA", shareId = code.slice(0, 12), known = new Map(), offer = (c, ids) => ({ code: c, shareId: c.slice(0, 12), ids });   // the same first 12 characters: a share id is not the class
  const flush = () => new Promise((r) => setImmediate(r)), wait = async (timers, on = () => {}) => { await flush(); for (let n = 0; timers.length && n < 200; n++) { on(n); timers.shift().fn(); await flush(); } };
  const made = (more = {}) => { const did = [], a = app(HELD, { nodes: [], settings: {}, _progressOwner: { kind: "account" }, get(k, d) { return this.settings[k] ?? d; }, openListPicker: () => did.push("menu"), newList(name) { did.push("save"); this.lists.N = { name, items: [] }; return "N"; }, _classOf: (c) => offer(c, ["x"]),
    addToList(x, id) { this.lists[id].items.push(x); }, _markShareSeen: (...x) => did.seen = x, _classSaved: (shareId, id) => did.push("told " + id), _flushSave: () => { did.wrote = (did.wrote || 0) + 1; }, _setShareCue() {}, setEvent() {}, _refreshListSurfaces() {}, _sharedIncoming: offer(code, ["x"]), ...more }); a._progressHost = { owed: new Map(), live: () => a }; return { a, did }; };
  await browser({}, async ({ timers }) => {
    const { a, did } = made(); a._keepClass(code); a._keepClass(code); await flush(); assert.deepEqual([...did], [], "no pull yet: nothing is written");
    await wait(timers, (n) => { if (n === 2) a._idIndex = known; if (n === 5) { assert.deepEqual([...did], [], "the graph alone is not enough: the account's own lists are not in"); a._pulled = true; } });
    assert.deepEqual([[...did], a._progressHost.owed.size, a._sharedIncoming], [["save"], 0, null], "then kept, once though it was asked for twice, and no menu");
  });
  await browser({}, async ({ timers }) => {
    const { a, did } = made({ _idIndex: known }); a._keepClass(code); await wait(timers);
    assert.deepEqual([[...did], a._sharedIncoming?.code], [[], code], "a pull that never lands keeps nothing: the class stays on offer");
  });
  await browser({}, async ({ timers }) => {
    const { a, did } = made({ _idIndex: known, _pulled: true, _sharedIncoming: null }); a._keepClass(code);
    assert.deepEqual([...did], [], "never in the run that asks: a page still owed to the sign-in opens in it"); await wait(timers); assert.deepEqual([...did], ["save"], "then it is kept, with no offer on screen");
  });
  await browser({}, async ({ timers }) => { const { a, did } = made({ _idIndex: known, _pulled: true, _sharedIncoming: offer(other, ["y"]) }); a._keepClass(code); await wait(timers);
    assert.deepEqual([[...did], a.lists.N.items, a._sharedIncoming?.code], [["save"], ["x"], other], "another class on offer, its first 12 characters the same: the one asked for is kept, and the other stays on offer"); });
  await browser({}, async ({ timers }) => { const { a, did } = made({ _idIndex: known }); a._keepClass(code); await wait(timers, (n) => { if (n === 3) { a._classAnswered(a._sharedIncoming); a._pulled = true; } }); assert.deepEqual([...did], [], "answered since: nothing is kept"); });
  await browser({}, async ({ timers }) => { const { a, did } = made({ _idIndex: known }), next = made({ _idIndex: known, _pulled: true, _sharedIncoming: null }); a._keepClass(code); let up = null; a._progressHost.live = () => up; next.a._progressHost = a._progressHost;
    await wait(timers, (n) => { if (n === 3) up = next.a; }); assert.deepEqual([[...did], [...next.did]], [[], ["save"]], "an app taken down, none for a while, then the next: kept by the one that is live"); });
  for (const [seen, lists, want, what] of [
    [{ s: "saved", listId: "L" }, { L: { items: ["x"] } }, "told L", "the account holds it: told as the link opened again tells it, no second copy"],
    [{ s: "saved", listId: "L" }, { L: { items: ["z", "x"] } }, "told L", "its list has more by now: the class is in it"],
    [{ s: "saved", listId: "L" }, { L: { items: [] } }, "save", "its list was emptied since: kept again"],
    [{ s: "saved", listId: "L" }, { L: { items: ["z"] } }, "save", "its list has not this technique (edited since, or another class with the same first 12 characters): kept"],
    [{ s: "saved", listId: "L" }, {}, "save", "its list was deleted since: kept again"],
    [{ s: "dismissed", listId: null }, {}, "save", "dismissed once, asked for now: kept"],
    [undefined, { M: { items: ["x"] } }, "told M", "no record, and a list of exactly this class (kept as a guest's, and joined): no second copy"],
    [{ s: "dismissed", listId: null }, { K: { items: ["z"] }, M: { items: ["x"] } }, "told M", "the record says refused, and a list of exactly this class: no second copy"],
    [undefined, { M: { items: ["x", "z"] } }, "save", "no record, and a list with more in it is the player's own: kept"],
  ]) await browser({}, async ({ timers }) => {
    const { a, did } = made({ _idIndex: known, _pulled: true, settings: { shareSeen: { [shareId]: seen } }, lists: structuredClone(lists) }); a._keepClass(code); await wait(timers); assert.deepEqual([...did], [want], what);
    assert.deepEqual([a._sharedIncoming, did.seen], [null, want === "told L" ? undefined : [lists[seen?.listId] ? code : shareId, "saved", want === "save" ? "N" : "M"]], what + ": off its offer, and the record says which list, written only where it did not"); if (want === "save") assert.deepEqual(a.lists.N.items, ["x"], what + ": the class, whole");
  });
  await browser({}, async ({ timers }) => { const { a, did } = made({ _idIndex: known, _pulled: true, _pickEl: {} }); a._keepClass(code); await wait(timers); assert.deepEqual([...did], ["save"], "a menu the player opened meanwhile does not cost them the class"); });
});

test("7. a class refused while a sign-up waits for its mail is not owed: the note forgets it, and nothing else; another class's note is left alone; a class kept by hand leaves it the same way", async () => {
  const code = "AAECAwQFBgcICQ", note = { method: "email", mode: "create", at: 5, page: "/l/" + code, list: code };
  const refuse = (rows, more) => { const did = [], a = app(GUEST, { _sharedIncoming: { code, shareId: code.slice(0, 12), ids: ["x"] }, _markShareSeen: (...x) => did.push(x), _setShareCue() {}, clearFocus() {}, _flushSave() {}, _refreshListSurfaces() {}, ...more }); a.dismissSharedList(); return { a, did }; };
  for (const [was, now, what] of [[note, { ...note, list: 0 }, "its own class"], [{ ...note, list: "Transitions/Knee-Slice-Pass" }, null, "a technique's star"], [{ ...note, list: code + "A" }, null, "another class"], [{ method: "google", mode: "login", at: 5 }, null, "a sign-in that owes no list"]]) await browser({}, async ({ rows }) => {
    rows.set(KEY, JSON.stringify(was)); refuse(rows); assert.deepEqual(JSON.parse(rows.get(KEY)), now || was, what);
  });
  await browser({}, async ({ rows }) => { rows.set(KEY, JSON.stringify(note)); app(GUEST, { settings: {}, get: (k, d) => d, _flushSave() {}, _classSaved() {}, _markShareSeen() {}, _refreshListSurfaces() {}, lists: { L: { items: ["x"] } } }).saveSharedList({ code, shareId: code.slice(0, 12), ids: ["x"] }); assert.deepEqual(JSON.parse(rows.get(KEY)), { ...note, list: 0 }, "kept by hand: a later sign-in does not bring it back"); });
  await browser({}, async ({ rows }) => { const { a, did } = refuse(rows); assert.deepEqual([rows.size, a._sharedIncoming, did], [0, null, [[code.slice(0, 12), "dismissed", undefined]]], "no note: none is made, and the class is refused as before"); });
  await browser({}, async ({ rows }) => { rows.set(KEY, "{"); assert.equal(refuse(rows).a._sharedIncoming, null, "a note that cannot be read stops nothing"); });
});

// TWO TABS OF ONE BROWSER (v1.424.5): one storage, one stored session, one account service; each tab its own real progress host and app,
// with the app's own 0.4 s between a change and its write (`isTest` false: in test mode it writes at once, and the second copy never showed)
async function twoTabs(run, IDS = ["Transitions/A", "Transitions/B", "Transitions/C", "Transitions/D"], classes = { is: IDS.slice(0, 3), two: IDS.slice(1) }) {
  const rows = new Map(), cloud = new Map(), code = { is: "" }, clone = (x) => JSON.parse(JSON.stringify(x)), shared = { session: null, born: 0 };
  const storage = { getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => { if (shared.full) throw new Error("QuotaExceededError"); rows.set(k, String(v)); }, removeItem: (k) => { rows.delete(k); }, key: (i) => [...rows.keys()][i], get length() { return rows.size; } };
  const at = { pathname: "/", search: "", hash: "" }, old = {}, later = setTimeout, left = new Set(), open = [], world = { setTimeout: (f, ms, ...x) => { const id = later(f, shared.hurry && (ms > 1000 || ms === 250) ? ms / 50 : ms, ...x); left.add(id); return id; },  location: at, localStorage: storage, performance: { get timeOrigin() { return shared.born; }, now: () => 0 }, document: { title: "", querySelectorAll: () => [] }, window: { __NG_EPOCH_DAY__: 20402, __SUPABASE_URL: "https://accounts.example", location: at } };
  for (const k in world) { old[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: world[k] }); }
  // `events`: this tab has the sign-in code, so it hears of a sign-in or a sign-out wherever it is made (`t.hears`)
  const tab = (path, events) => {
    let app; const t = { path, said: [], sent: [], reads: 0, get app() { return app; } }; open.push(t);
    const auth = { neuralSyncVersion: 2, onAuthChange: events && ((f) => { t.hears = f; return () => { if (t.hears === f) t.hears = null; }; }), isAuthenticated: () => !!shared.session, resolveNeuralUser: async () => { t.reads++; if (t.offline) throw new Error("no answer"); if (t.silent) await new Promise((r) => { (t.waits ||= []).push(r); }); return t.ended ? null : shared.session; },
      pullNeural: async (id) => { if (t.slow) await new Promise((r) => setTimeout(r, t.slow)); if (t.unread) throw new Error("not read"); return { userId: id, blob: cloud.has(id) ? clone(cloud.get(id)) : null }; }, pushNeural: async (b, id) => { cloud.set(id, clone(b)); return true; } };
    const host = ngProgressCreateHost({ storage, resolveUser: () => auth.resolveNeuralUser(), hold(r) { t.held = r; }, mount(b) {
      const a = app = new Component({}); host.bind(a, b); t.held = null;
      for (const f of ["_publishKnowledge", "_applyLayers", "_refreshChallengeEvidence", "updateAccountUI", "clearFocus", "fx", "_paintBadge", "_setShareCue", "_refreshListSurfaces", "requestFrame", "_syncHideMoves", "_offerShare", "_revealLists", "setFocusIdxSet"]) a[f] = () => {};
      a._auth = () => auth; a.isTest = () => false; a.setEvent = (k) => t.said.push(k); a.track = (e) => t.sent.push(e);
      a._openReturn = () => { if (a._returnTo && a._idIndex) { t.path = a._returnTo; a._returnTo = ""; stand(t); a._openSharedListFromUrl(); } };   // the page owed is opened (signin_return.test.mjs has the real one)
      const graph = () => { a.nodes = IDS.map((id, i) => ({ id, o: i, rep: true, ty: "transitions" })); a._idIndex = new Map(IDS.map((id, i) => [id, i])); a._ordToId = new Map(IDS.map((id, i) => [i, id])); a._ordById = new Map(IDS.map((id, i) => [id, i]));
        stand(t); a._openSharedListFromUrl(); a._openReturn(); };
      a.destroy = () => { a.__ngDestroyed = a._authDisposed = true; a._authUnsubscribe?.(); a._invalidateCloudSync(); };
      a._loadProgress();
      // what the app's own boot does next: its graph is in, the link of the page it stands on is read, and an account is verified and pulled
      if (t.graphLate && b.owner.kind === "account") setTimeout(() => a.__ngDestroyed || graph(), t.graphLate); else graph();
      if (b.owner.kind === "account" || events) Promise.resolve().then(() => a._initAuth());
    } });
    return Object.assign(t, { host, boot: () => host.bootstrap(), lists: () => app.listsArray().map((id) => app.lists[id].items.join()),
      // the sign-in as this tab makes it: heard by it alone (a guest's tab loads no sign-in code, so no other guest's tab hears it)
      signIn: async (id = "P") => { shared.session = { id, email: "p@example.com" }; app._applyUser(shared.session); await settled(() => app._pulled); } });
  };
  /** the tab the player looks at: the one address there is here is its own */
  const stand = (t) => Object.assign(at, { pathname: t.path });
  /** an account made before this: its cloud holds something, so nothing a guest chose or answered joins it (`_joinGuestPractice`) */
  const known = () => cloud.set("P", { v: 2, prep: { "Mount|Bottom": 1 }, settings: { dailyGoal: 20 }, settingsAt: { dailyGoal: 5 }, updatedAt: 5 });
  /** a browser never used: every tab of the round before is closed (one left open goes on writing into this one's storage), and nothing is stored */
  const fresh = () => { for (const t of open.splice(0)) t.app?.destroy(); for (const id of left) clearTimeout(id); left.clear(); rows.clear(); cloud.clear(); shared.session = null; shared.hurry = shared.full = false; shared.born = Date.now() - 60 * MIN; };
  const settled = async (is, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end; ) { if (is()) return true; await new Promise((r) => setTimeout(r, 10)); } return false; };
  try {
    const maker = tab("/"); await maker.boot();
    for (const [name, ids] of Object.entries(classes)) { const id = maker.app.newList(); for (const x of ids) maker.app.addToList(x, id); code[name] = maker.app.listShareCode(id); assert.ok(code[name], "premise: the class has a link"); maker.app.deleteList(id); }
    fresh();
    await run({ tab, link: "/l/" + code.is, link2: "/l/" + code.two, IDS, CLASS: classes.is.join(), settled, rows, cloud, shared, fresh, stand, known, pause: () => new Promise((r) => setTimeout(r, 450)) });
  } finally { for (const id of left) clearTimeout(id); for (const k in world) { if (old[k]) Object.defineProperty(globalThis, k, old[k]); else delete globalThis[k]; } }   // (a tab's own timers would hold the process for minutes)
}
const offered = (t) => !!t.app._sharedIncoming;

test("8. two tabs on one class's link, both signed in: Save in the second keeps no second copy, and says so", () => twoTabs(async ({ tab, link, CLASS, pause, IDS }) => {
  const one = tab(link), two = tab(link); await one.boot(); await one.signIn(); await two.boot(); await two.signIn();
  assert.deepEqual([offered(one), offered(two)], [true, true], "premise: both offer it");
  two.app.prep["Mount|Top"] = 3; two.app._saveProgress();   // practised here, and not yet written
  one.app._saveClass(); two.app._saveClass(); await pause();
  assert.deepEqual([one.lists(), two.lists()], [[CLASS], [CLASS]], "one list, in both");
  assert.deepEqual([offered(two), two.said.at(-1)], [false, "Already saved"], "the second tab says what is so");
  assert.equal(two.app.prep["Mount|Top"], 3, "what it had still to write is written, not lost");
  // the list it was kept in, edited since: not this whole class, so a Save keeps the class, as it does after a sign-in
  two.app.removeFromList(IDS[0], two.app.listsArray()[0]); two.app._sharedIncoming = { code: link.slice(3), shareId: link.slice(3, 15), ids: IDS.slice(0, 3), idxs: [0, 1, 2], unknown: [] };
  two.app._saveClass(); await pause();
  assert.deepEqual([two.lists().sort(), two.said.at(-1)], [[CLASS, IDS.slice(1, 3).join()].sort(), "Saved"], "one technique taken out of it since: the class is kept whole, beside it");
}));

test("8b. a guest's tab, signed in since in another tab: Save there makes this tab the account's, and keeps the class once", () => twoTabs(async ({ tab, link, CLASS, settled, pause, rows, fresh }) => {
  const guests = () => { const k = [...rows.keys()].find((x) => /owner/.test(x) && /guest/.test(x)), b = k && JSON.parse(rows.get(k)); return Object.values((b && (b.blob || b).lists) || {}).length; };
  for (const [what, before, moved, first] of [["the other tab kept it", true, false, "Already saved"], ["and this one has gone on to another page", true, true, "Already saved"], ["the other tab did not keep it", false, false, "Saved"], ["nor did it, and this one has gone on", false, true, "Saved"]]) {
    fresh();
    const one = tab(link), two = tab(link); await one.boot(); await two.boot(); two.app.prep["Mount|Top"] = 3;
    await one.signIn(what); if (before) one.app._saveClass();
    assert.deepEqual([two.app._progressOwner.kind, offered(two), two.app._listDoor()], ["guest", true, false], what + ", premise: the other tab heard of no sign-in, offers the class, and has no door");
    if (moved) two.path = "/Positions/Mount/Top";   // an article's link followed: the page's address is no class's link now, and the class stands on offer in the drawer
    two.app._saveClass();
    assert.ok(await settled(() => two.app._progressOwner.kind === "account" && two.app._pulled && two.lists().length && !offered(two)), what + ": this tab is the account's, and the class is off its offer");
    await pause();
    assert.deepEqual([two.lists(), guests()], [[CLASS], 0], what + ": once, and none in the guest's copy, which would join the account later");
    assert.equal(two.said.at(-1), first, what);
    assert.equal(two.app.prep["Mount|Top"], 3, what + ": the guest's practice came with it");
    one.app._flushSave(); assert.deepEqual(one.lists(), [CLASS], what + ": and once in the first tab");
  }
}));

test("8c. that sign-in fails, was ended since, or never answers: the class is kept in this browser, once, however often Save is pressed", () => twoTabs(async ({ tab, link, CLASS, settled, pause, fresh, shared }) => {
  for (const [how, what] of [["offline", "the account's service refuses"], ["ended", "the stored session is over"], ["silent", "the service never answers"]]) for (const presses of [1, 3]) {
    fresh(); const two = tab(link); await two.boot(); two.app.prep["Mount|Top"] = 3;
    shared.session = { id: "Q", email: "q@example.com" }; two[how] = true; shared.hurry = how === "silent";   // (its few seconds, 50 times faster)
    for (let i = 0; i < presses; i++) two.app._saveClass();
    assert.ok(await settled(() => two.lists().length), `${what}, ${presses}: kept`); await pause();
    assert.deepEqual([two.app._progressOwner.kind, two.lists(), offered(two), two.said.filter((x) => /[Ss]aved/.test(x)), two.app.prep["Mount|Top"]], ["guest", [CLASS], false, ["Saved"], 3], `${what}, ${presses}: once, as a guest's, and said once`);
    assert.ok(two.reads >= 1, "premise: the account was asked for");
  }
  // the sign-in goes through and the account's lists cannot be read: kept in the account's copy in this browser, where the other tab's Save stands too
  for (const [moved, other, want] of [[false, false, "Saved"], [true, false, "Saved"], [true, true, "Already saved"]]) {
    fresh(); const one = tab(link), two = tab(link); await one.boot(); await two.boot(); await one.signIn(); if (other) one.app._saveClass();
    two.unread = true; shared.hurry = true; if (moved) two.path = "/Positions/Mount/Top";
    two.app._saveClass(); const what = `not read, ${moved ? "gone on to another page" : "on the class's page"}${other ? ", kept in the other tab" : ""}`;
    assert.ok(await settled(() => two.lists().length && !offered(two)), what + ": kept"); await pause();
    assert.deepEqual([two.app._progressOwner.kind, !!two.app._pulled, two.lists(), two.said.at(-1)], ["account", false, [CLASS], want], what + ": once");
  }
  // a guest where nobody is signed in: the account is not asked for at all, so no sign-in code is loaded for them
  fresh(); const guest = tab(link); await guest.boot(); const asked = guest.reads; guest.app._saveClass();
  assert.deepEqual([guest.lists(), guest.reads - asked], [[CLASS], 0], "nobody signed in: kept at once, and no account asked for");
}));

test("8d. an answer that comes after those seconds: this tab becomes the account's with the class and the practice in it, and a further Save makes no other", () => twoTabs(async ({ tab, link, CLASS, settled, pause, fresh, shared, known }) => {
  for (const [moved, other, old] of [[false, false, false], [true, false, false], [false, true, false], [false, false, true], [true, false, true], [false, true, true]]) {
    fresh(); if (old) known(); const one = tab(link), two = tab(link), what = `${old ? "an account made before" : "a new account"}, ${moved ? "gone on to another page" : "on the class's page"}${other ? ", kept in the other tab" : ""}`; await one.boot(); await two.boot(); two.app.prep["Mount|Top"] = 3;
    await one.signIn(); if (other) { one.app._saveClass(); await pause(); }
    two.silent = true; shared.hurry = true; if (moved) two.path = "/Positions/Mount/Top"; two.app._saveClass();
    assert.ok(await settled(() => two.lists().length), what + ": kept without an answer"); assert.equal(two.app._progressOwner.kind, "guest", what + ", premise: as a guest's");
    shared.hurry = two.silent = false; for (const r of two.waits) r();   // the answer
    assert.ok(await settled(() => two.app._progressOwner.kind === "account" && two.app._pulled), what + ", premise: signed in after all"); await pause();
    // KNOWN, AND AS BEFORE v1.424.5: kept by the guest here and by the account in the other tab, it is there twice once the two are joined; nothing is taken out
    const n = other ? 2 : 1; assert.deepEqual([two.lists(), two.app.prep["Mount|Top"]], [Array(n).fill(CLASS), 3], what + ": nothing lost");
    // (on the class's own page the account's copy was opened before the guest's joined it, so the class can stand on offer once more)
    if (old && !moved && !other) assert.ok(offered(two), what + ", premise: on offer once more"); if (offered(two)) { two.app._saveClass(); await pause(); assert.deepEqual([two.lists().length, offered(two), two.said.at(-1)], [n, false, "Already saved"], what + ": Save again makes no other"); }
  }
}));

test("8e. the account holds the class already, from another device, and its lists come late: Save in a guest's tab waits for them, and keeps no second copy", () => twoTabs(async ({ tab, link, CLASS, settled, pause, fresh, shared, cloud }) => {
  const phone = tab(link); await phone.boot(); await phone.signIn(); phone.app._saveClass();
  assert.ok(await settled(() => Object.keys(cloud.get("P")?.lists || {}).length), "premise: the other device's list is with the account"); const held = JSON.stringify(cloud.get("P"));
  for (const moved of [false, true]) {
    fresh(); cloud.set("P", JSON.parse(held)); const what = moved ? "gone on to another page" : "on the class's page";
    const two = tab(link); await two.boot(); two.app.prep["Mount|Top"] = 3; two.slow = 700;   // (two looks and more, 250 ms apart)
    shared.session = { id: "P", email: "p@example.com" }; if (moved) two.path = "/Positions/Mount/Top"; two.app._saveClass();
    assert.ok(await settled(() => two.app._progressOwner.kind === "account"), what + ", premise: signed in"); assert.deepEqual([!!two.app._pulled, two.lists()], [false, []], what + ", premise: and its lists not here yet");
    assert.ok(await settled(() => two.app._pulled && !offered(two)), what + ": answered once they are"); await pause();
    assert.deepEqual([two.lists(), two.said.at(-1), two.app.prep["Mount|Top"]], [[CLASS], "Already saved", 3], what + ": one list of it, and it says so");
  }
}));

const GONE = "/Positions/Mount/Top", P = { id: "P", email: "p@example.com" };   // a link in an article was followed since: the page's address is no longer the class's link

test("10. Not for me while Save is at work, before this tab has changed over or on the account's own offer after it: nothing is kept, nothing says it was, and a later Save works", () => twoTabs(async ({ tab, link, CLASS, settled, pause, fresh, shared, known, stand }) => {
  for (const moved of [false, true]) for (const after of [false, true]) {
    fresh(); known(); const two = tab(link), what = `${after ? "after" : "before"} the change-over, ${moved ? "gone on to another page" : "on the class's page"}`; await two.boot();
    shared.session = P; if (moved) two.path = GONE; if (after) two.slow = 700; else two.silent = true;
    two.app._saveClass(); if (after) assert.ok(await settled(() => two.app._progressOwner.kind === "account"), what + ", premise: changed over"); else await pause();
    assert.ok(await settled(() => offered(two)), what + ": the class stands on offer while it is being kept"); assert.deepEqual(two.lists(), [], what + ", premise: not kept yet");
    two.app.dismissSharedList(); two.silent = false; for (const r of two.waits || []) r();
    assert.ok(await settled(() => two.app._pulled), what + ", premise: the account's lists are in"); await pause();
    assert.deepEqual([two.lists(), two.said], [[], []], what + ": refused is refused");
    two.path = link; stand(two); two.app._openSharedListFromUrl(); two.app._saveClass(); await pause();
    assert.deepEqual([two.lists(), two.said], [[CLASS], ["Saved"]], what + ": the link opened again, and Save: kept");
  }
}));

test("11. Save is never lost without a word: a graph that comes late, a sign-out in the other tab, a storage that refuses", () => twoTabs(async ({ tab, link, CLASS, settled, pause, fresh, shared, known }) => {
  const start = async (more) => { fresh(); known(); const two = tab(link, true); await two.boot(); two.app.prep["Mount|Top"] = 3; two.path = GONE; shared.session = P; Object.assign(two, more); return two; };
  let two = await start({ graphLate: 400 }); shared.hurry = true; two.app._saveClass();   // (eight seconds, 50 times faster: past the five it waits for the account's lists)
  assert.ok(await settled(() => two.app._idIndex && two.app._pulled && two.lists().length), "the graph after the five seconds: kept"); await pause();
  assert.deepEqual([two.app._progressOwner.kind, two.lists(), two.said], ["account", [CLASS], ["Saved"]], "the graph late: once, and said");
  two = await start({ slow: 700 }); two.app._saveClass(); assert.ok(await settled(() => two.app._progressOwner.kind === "account"), "premise: changed over");
  shared.session = null; two.hears("SIGNED_OUT", null); assert.ok(await settled(() => two.lists().length), "signed out in the other tab before the lists were read: kept"); await pause();
  assert.deepEqual([two.app._progressOwner.kind, two.lists(), two.said, two.app.prep["Mount|Top"]], ["guest", [CLASS], ["Saved"], 3], "signed out: in this browser, once, and said");
  two = await start(); shared.full = true; two.app._saveClass(); await pause();
  assert.deepEqual([two.held, two.app._progressOwner.kind, two.lists(), two.said, two.app.prep["Mount|Top"]], [null, "guest", [CLASS], ["Saved"], 3], "the storage refuses: play goes on, and the class is kept in this tab, as before v1.424.5");
  shared.full = false; two.app._flushSave(); assert.equal(two.app._progressStorageError, null, "and written once there is room");
  two = await start({ silent: true }); two.app._saveClass(); await pause(); shared.full = true; two.silent = false; for (const r of two.waits) r();
  assert.ok(await settled(() => two.held), "premise: refused at the change-over itself, the page stops"); shared.full = false; await two.host.retry();
  assert.ok(await settled(() => two.lists().length), "after Retry: kept"); await pause(); assert.deepEqual([two.app._progressOwner.kind, two.lists(), two.said], ["account", [CLASS], ["Saved"]], "after Retry: once, and said");
}));

/** the door: Save asks for the account, the note names the class, and the player goes on to `page`; then this tab hears the sign-in */
const asked = ({ tab, link, fresh, known, stand, rows, shared }) => { const note = () => JSON.parse(rows.get(KEY) || "null"); return { note,
  ask: async (page, mode, more) => { fresh(); known(); const t = tab(link, true); await t.boot(); t.path = page; stand(t); t.app._authList = link.slice(3); t.app._signinIntent("email", mode); assert.equal(note().list, link.slice(3), "premise: the note names the class"); return Object.assign(t, more); },
  hear: (t) => { shared.session = P; stand(t); t.hears("SIGNED_IN", P); } }; };

test("12. a class asked for at the door is kept wherever the tab stands when the sign-in is heard: read from its own code, after the account's lists, once", () => twoTabs(async (w) => {
  const { tab, link, CLASS, settled, pause, shared } = w;
  const { ask, hear, note } = asked(w), signs = (t) => t.sent.filter((e) => e === "neural_signin_completed").length;
  for (const [page, since, mode, what] of [[link, link, "login", "on the class's page"], [GONE, GONE, "login", "a technique's page open"], [GONE, GONE, "create", "a technique's page open, a sign-up"], [link, GONE, "create", "played on since it was asked"], [GONE, "/", "login", "gone to the front door since"]]) {
    const t = await ask(page, mode); t.path = since; hear(t);
    assert.ok(await settled(() => t.lists().length), what + ": kept"); await pause();
    assert.deepEqual([t.app._progressOwner.kind, t.lists(), t.said, note(), signs(t), offered(t)], ["account", [CLASS], ["Saved"], null, 1, false], what + ": in the account, once, and said; the note is spent, and the sign-in counted once");
    t.app.deleteList(t.app.listsArray()[0]); await pause(); hear(t); await pause(); assert.deepEqual(t.lists(), [], what + ": deleted since, it does not come back");
  }
  // the page loaded again at the front door (Google, or the link in the mail)
  for (const page of [link, GONE]) { const t = await ask(page, "create"); t.app.destroy(); shared.born = Date.now() + 1; shared.session = P; const c = tab("/", true); await c.boot();
    assert.ok(await settled(() => c.lists().length), page + ": kept in the new page"); await pause(); assert.deepEqual([c.path, c.lists(), c.said, note(), signs(c)], [page, [CLASS], ["Saved"], null, 1], page + ": the page asked from is open, the class kept once, and said once"); }
}));

test("12b. asked for at the door, and the account's lists do not come: on offer and not kept, until they do; a guest again gets no list, a refusal counts, and a code that says nothing breaks nothing", () => twoTabs(async (w) => {
  const { CLASS, link, settled, pause, shared, rows } = w, { ask, hear, note } = asked(w);
  const t = await ask(GONE, "login", { unread: true }); shared.hurry = true; hear(t); await pause();
  assert.deepEqual([t.app._cloudSyncError, t.lists(), offered(t), t.said], ["pull-failed", [], true, []], "the pull failed: on offer, not kept");
  shared.hurry = t.unread = false; await t.app._pullAndMerge(); assert.ok(await settled(() => t.lists().length), "and read after all: kept"); assert.deepEqual([t.lists(), offered(t)], [[CLASS], false], "once");
  // signed out before that: a guest's list is made by nobody but the guest
  const g = await ask(GONE, "login", { unread: true }); hear(g); await pause(); shared.session = null; g.hears("SIGNED_OUT", null); await pause();
  assert.deepEqual([g.app._progressOwner.kind, g.lists(), offered(g), g.host.owed.size], ["guest", [], true, 0], "signed out instead: a guest again, the class on offer, no list, and nothing owed");
  // refused while the account's lists are on their way
  const r = await ask(GONE, "login", { slow: 700 }); hear(r); assert.ok(await settled(() => offered(r) && r.app._progressOwner.kind === "account"), "premise: on offer in the account"); r.app.dismissSharedList(); assert.ok(await settled(() => r.app._pulled)); await pause(); assert.deepEqual([r.lists(), r.said], [[], []], "refused: not kept");
  // a code that says nothing here (the note is this browser's storage: anything can stand in it)
  for (const bad of ["AAECAwQFBgcICQ", "nonsense"]) { const b = await ask(link, "login"); rows.set(KEY, JSON.stringify({ ...note(), list: bad })); b.path = GONE; hear(b); assert.ok(await settled(() => b.app._pulled)); await pause(); assert.deepEqual([b.lists(), b.said, note(), b.host.owed.size], [[], [], null, 0], bad + ": nothing is kept or owed, and nothing breaks"); }
}));

test("13. the page closed, or put in the background, while a Save waits: the class is there at the next load; one asked for at the door, or refused, is not made a list by that", () => twoTabs(async (w) => {
  const { tab, link, CLASS, settled, pause, fresh, shared, known, stand } = w, { ask, hear } = asked(w);
  /** another app or another tab is looked at: `visibilitychange`, `hidden`. A phone may throw the page away after it with no `pagehide` */
  const hidden = (t) => { t.app._on = () => {}; t.app._csArmHide(); document.visibilityState = "hidden"; t.app._onVisHide(); delete document.visibilityState; };
  /** the browser says `pagehide` (the app's own handler for it), the page is gone, and the next one is loaded: signed in, so the guest's copy joins the account */
  const closed = async (t) => { t.app._on = () => {}; t.app._csArmHide(); t.app._onPageHide(); t.app.destroy(); shared.born = Date.now() + 1; const c = tab(GONE, true); stand(c); await c.boot(); assert.ok(await settled(() => c.app._pulled), "premise: loaded again, in the account"); await pause(); return c; };
  for (const [more, kind, what] of [[{ silent: true }, "guest", "the sign-in not answered yet"], [{ slow: 700 }, "account", "the account's lists on their way"]]) {
    fresh(); known(); const two = tab(link); await two.boot(); two.app.prep["Mount|Top"] = 3; two.path = GONE; shared.session = P; Object.assign(two, more); two.app._saveClass();
    if (kind === "account") assert.ok(await settled(() => two.app._progressOwner.kind === kind), what + ", premise: changed over"); else await pause();
    assert.deepEqual([two.app._progressOwner.kind, two.lists()], [kind, []], what + ", premise: not kept yet"); const c = await closed(two);
    assert.deepEqual([c.lists(), c.app.prep["Mount|Top"]], [[CLASS], 3], what + ": kept, once"); assert.equal(two.host.owed.size, 0, what + ": and owed no more, should the page come back as it was");
  }
  for (const [more, kind, what] of [[{ silent: true }, "guest", "in the background, the sign-in not answered yet"], [{ slow: 700 }, "account", "in the background, the account's lists on their way"]]) {
    fresh(); known(); const t = tab(link); await t.boot(); t.path = GONE; shared.session = P; Object.assign(t, more); t.app._saveClass();
    if (kind === "account") assert.ok(await settled(() => t.app._progressOwner.kind === kind), what + ", premise: changed over"); else await pause();
    assert.deepEqual([t.app._progressOwner.kind, t.lists()], [kind, []], what + ", premise: not kept yet"); hidden(t); t.app.destroy();   // thrown away, and nothing said to it
    shared.born = Date.now() + 1; const c = tab(GONE, true); stand(c); await c.boot(); assert.ok(await settled(() => c.app._pulled), "premise: loaded again"); await pause(); assert.deepEqual([c.lists(), t.host.owed.size], [[CLASS], 0], what + ": kept, once, and owed no more");
  }
  // looked away and come back: kept as it went, once, and the lists that come then change nothing of it
  { fresh(); known(); shared.session = P; const t = Object.assign(tab(link, true), { slow: 700 }); await t.boot(); t.app._saveClass(); hidden(t); assert.deepEqual([t.lists(), t.said], [[CLASS], ["Saved"]], "looked away: kept in that moment"); assert.ok(await settled(() => t.app._pulled)); await pause(); assert.deepEqual([t.lists(), t.said, offered(t)], [[CLASS], ["Saved"], false], "and come back: once"); }
  // a class the sign-in's note owes, and none pressed: the background makes no list of it
  { const t = await ask(GONE, "login", { unread: true }); hear(t); assert.ok(await settled(() => offered(t) && t.app._progressOwner.kind === "account")); hidden(t); assert.deepEqual([t.lists(), offered(t)], [[], true], "asked for at the door, in the background: not kept unread, still on offer"); }
  // the page only put aside (back and forward): kept as it goes, alive again when it comes back, and the sign-in answers then. Once
  fresh(); known(); const b = tab(link); await b.boot(); b.path = GONE; shared.session = P; b.silent = true; b.app._saveClass(); await pause(); b.app._on = () => {}; b.app._csArmHide(); b.app._onPageHide();
  b.silent = false; for (const x of b.waits) x(); assert.ok(await settled(() => b.app._pulled), "premise: back, and signed in after all"); await pause(); assert.deepEqual([b.app._progressOwner.kind, b.lists(), b.said], ["account", [CLASS], ["Saved"]], "put aside and back: once, in the account, and said once");
  // KNOWN: in the moment after the change-over with no graph yet a list can take no technique, so nothing is made of it (an empty list neither); the link offers the class again
  fresh(); known(); const e = tab(link); await e.boot(); shared.session = P; e.graphLate = 5000; e.app._saveClass(); assert.ok(await settled(() => e.app._progressOwner.kind === "account"), "premise: changed over, no graph");
  { const c = await closed(e); assert.deepEqual([c.lists(), c.app.get("shareSeen") || {}], [[], {}], "no graph yet: no empty list is left, and the class is not written down as saved"); }
  // Save, and then a sign-in's note asks for the same class (another tab's door): it is still a Save's, and the page may close
  fresh(); known(); const q = tab(link); await q.boot(); shared.session = P; q.silent = true; q.app._saveClass(); q.app._keepClass(link.slice(3)); await pause();
  assert.deepEqual([q.app._progressOwner.kind, q.lists()], ["guest", []], "asked twice, premise: not kept yet"); assert.deepEqual((await closed(q)).lists(), [CLASS], "asked by Save and by the note: kept, once");
  const d = await ask(GONE, "login", { unread: true }); hear(d); assert.ok(await settled(() => offered(d) && d.app._progressOwner.kind === "account"), "premise: the door's class on offer, the account's lists not read");
  assert.deepEqual((await closed(d)).lists(), [], "asked for at the door: not kept unread, by a page that closes either");
  fresh(); known(); const r = tab(link); await r.boot(); shared.session = P; r.silent = true; r.app._saveClass(); await pause(); r.app.dismissSharedList(); assert.deepEqual((await closed(r)).lists(), [], "refused, then closed: not kept");
}));

test("14. a sign-in that throws in the wait: the class is kept here, and Save is not dead for it afterwards", () => twoTabs(async ({ tab, link, CLASS, settled, fresh, shared, pause }) => {
  fresh(); const two = tab(link); await two.boot(); shared.session = P; two.app._auth().onAuthChange = () => { throw new Error("the sign-in code failed"); };
  await two.app._saveClass(); await pause();
  assert.deepEqual([two.app._progressOwner.kind, two.lists(), two.said, two.host.owed.size], ["guest", [CLASS], ["Saved"], 0], "kept as a guest's, once, and said");
}));

test("15. an account's own Save before its lists are read waits for them: a class it holds already gets no second copy, another is kept beside what it holds", () => twoTabs(async (w) => {
  const { tab, link, CLASS, IDS, settled, pause, fresh, shared, cloud, stand } = w, { ask, hear } = asked(w), OTHER = IDS.slice(2).join();
  // the account, made on another device: a list of its own, and in the one named "held" the class too, one technique added to it since
  const phone = tab(link, true); await phone.boot(); await phone.signIn(); const mine = phone.app.newList("Mine"); for (const x of IDS.slice(2)) phone.app.addToList(x, mine); phone.app._flushSave();
  assert.ok(await settled(() => Object.keys(cloud.get("P")?.lists || {}).length === 1), "premise: the account holds a list"); const has = { own: JSON.stringify(cloud.get("P")) };
  phone.app._saveClass(); assert.ok(await settled(() => Object.keys(cloud.get("P").lists).length === 2), "premise: and then the class"); has.held = JSON.stringify(cloud.get("P"));
  phone.app.addToList(IDS[3], phone.app.listsArray().find((id) => id !== mine)); phone.app._flushSave(); assert.ok(await settled(() => Object.values(cloud.get("P").lists).some((l) => l.items.length === 4)), "premise: and it was added to"); has.more = JSON.stringify(cloud.get("P"));
  const load = async (path, holds, more) => { fresh(); cloud.set("P", JSON.parse(has[holds])); shared.session = P; const t = Object.assign(tab(path, true), more); stand(t); await t.boot(); assert.deepEqual([t.app._progressOwner.kind, !!t.app._pulled, t.lists(), offered(t)], ["account", false, [], true], "premise: the account's tab, its lists not read, the class on offer"); return t; };
  const WANT = { own: [[OTHER, CLASS], "Saved"], held: [[OTHER, CLASS], "Already saved"], more: [[OTHER, IDS.join()], "Already saved"] };
  for (const holds of ["own", "held", "more"]) for (const presses of [1, 3]) {
    const t = await load(link, holds, { slow: 700 }), what = `${holds}, pressed ${presses}`;
    for (let i = 0; i < presses; i++) t.app._saveClass(); await pause();
    assert.deepEqual([t.lists(), t.said, offered(t), !!t.host.owed.get(link.slice(3))], [[], [], true, true], what + ": taken, and nothing made of it before the account's lists are in");
    assert.ok(await settled(() => t.app._pulled && !offered(t)), what + ": answered once they are"); await pause();
    assert.deepEqual([t.lists().sort(), t.said, t.host.owed.size], [WANT[holds][0].slice().sort(), [WANT[holds][1]], 0], what + ": one list of the class, the others as they were, and said once");
    const there = () => Object.values(cloud.get("P").lists).map((l) => l.items.join()).sort(); await settled(() => there().join("|") === WANT[holds][0].slice().sort().join("|")); assert.deepEqual(there(), WANT[holds][0].slice().sort(), what + ": and so in the account");
  }
  // the lists are in: kept in the press itself
  { const t = await load(link, "own"); assert.ok(await settled(() => t.app._pulled)); t.app._saveClass(); assert.deepEqual([t.lists().sort(), t.said], [WANT.own[0].slice().sort(), ["Saved"]], "read already: no wait"); }
  // the offer that stands after a log-in at the door, on any page, its class owed by the sign-in's note: a Save there is a Save
  for (const holds of ["own", "more"]) { const t = await ask(GONE, "login", { slow: 700 }); cloud.set("P", JSON.parse(has[holds])); hear(t); assert.ok(await settled(() => offered(t) && t.app._progressOwner.kind === "account"), "premise: on offer in the account"); assert.equal(t.app._pulled, false, "premise: its lists not read");
    t.app._saveClass(); assert.deepEqual([t.lists(), t.said], [[], []], holds + ", after the door: it waits too"); assert.ok(await settled(() => t.app._pulled && !offered(t)), holds + ", after the door: answered once they are in"); await pause();
    assert.deepEqual([t.lists().sort(), t.said], [WANT[holds][0].slice().sort(), [WANT[holds][1]]], holds + ", after the door: once"); }
  // the lists do not come: a Save is kept all the same after its five seconds, once, and one pressed on the note's offer too
  for (const door of [false, true]) { let t; if (door) { t = await ask(GONE, "login", { unread: true }); cloud.set("P", JSON.parse(has.own)); hear(t); assert.ok(await settled(() => offered(t) && t.app._cloudSyncError)); await pause(); assert.deepEqual(t.lists(), [], "premise: the note alone keeps nothing"); } else t = await load(link, "own", { unread: true });
    shared.hurry = true; t.app._saveClass(); assert.ok(await settled(() => t.lists().length), `not read, ${door ? "after the door" : "on its page"}: kept`); shared.hurry = false; await pause(); assert.deepEqual([t.lists(), t.said, offered(t), t.host.owed.size], [[CLASS], ["Saved"], false, 0], "not read: once, in the account's copy, and said"); }
  // a read that failed is asked for again by the press, and not waited past
  { const t = await load(link, "more", { unread: true }); assert.ok(await settled(() => t.app._cloudSyncError === "pull-failed"), "premise: the read failed"); t.unread = false; t.app._saveClass(); assert.ok(await settled(() => !offered(t)), "failed once, read at the press: answered"); await pause(); assert.deepEqual([t.lists().sort(), t.said], [WANT.more[0].slice().sort(), ["Already saved"]], "failed once, read at the press: found there"); }
  // the same on the offer that stands after a log-in at the door, its class owed by the sign-in's note already: the press asks here too
  { const t = await ask(GONE, "login", { unread: true }); cloud.set("P", JSON.parse(has.more)); hear(t); assert.ok(await settled(() => offered(t) && t.app._cloudSyncError === "pull-failed"), "after the door, premise: the read failed, the class on offer"); t.unread = false;
    await pause(); assert.deepEqual([t.app._pulled, offered(t)], [false, true], "after the door, premise: nothing asks again by itself"); t.app._saveClass(); assert.ok(await settled(() => !offered(t), 2500), "after the door, failed once, read at the press: answered, long before the five seconds"); await pause();
    assert.deepEqual([t.lists().sort(), t.said], [WANT.more[0].slice().sort(), ["Already saved"]], "after the door, failed once, read at the press: no second copy"); }
  // an account played offline: its lists are not coming in this page, so nothing is waited for
  { const t = await load(link, "own", { slow: 700 }); t.app._progressLocalOnly = true; t.app._saveClass(); assert.deepEqual([t.lists(), t.said], [[CLASS], ["Saved"]], "played offline: kept at once"); }
  // refused in the wait, and the page closed in the wait
  { const t = await load(link, "own", { slow: 700 }); t.app._saveClass(); t.app.dismissSharedList(); assert.ok(await settled(() => t.app._pulled)); await pause(); assert.deepEqual([t.lists(), t.said], [[OTHER], []], "refused in the wait: not kept"); }
  { const t = await load(link, "own", { slow: 700 }); t.app._saveClass(); t.app._on = () => {}; t.app._csArmHide(); t.app._onPageHide(); t.app.destroy(); const c = tab(GONE, true); stand(c); await c.boot(); assert.ok(await settled(() => c.app._pulled)); await pause(); assert.deepEqual(c.lists().sort(), WANT.own[0].slice().sort(), "closed in the wait: there at the next load, once, beside the account's own"); }
}));

test("16. what one tab answered is not forgotten by an answer in another: a class kept there is not offered again, and one refused here keeps its own record", () => twoTabs(async ({ tab, link, link2, CLASS, IDS, settled, pause, fresh, shared, known, stand }) => {
  const id = (l) => ngListShareId(l.slice(3)), record = (t) => { const v = t.app._shareSeen(); return Object.fromEntries(Object.keys(v).map((k) => [k === id(link) ? "one" : k === id(link2) ? "two" : k, v[k].s])); };
  /** the link opened in a tab of its own, as a new visit */
  const open = async (path) => { const t = tab(path, !!shared.session); stand(t); await t.boot(); if (shared.session) assert.ok(await settled(() => t.app._pulled)); return t; };
  for (const signed of [false, true]) {
    fresh(); if (signed) { known(); shared.session = P; } const what = signed ? "an account" : "a guest";
    const one = tab(link, signed), two = tab(link2, signed); stand(one); await one.boot(); stand(two); await two.boot(); if (signed) assert.ok(await settled(() => one.app._pulled && two.app._pulled));
    assert.deepEqual([offered(one), offered(two), record(two)], [true, true, {}], what + ", premise: each tab offers its class, and neither is answered");
    const clock = Date.now, t = clock(); Date.now = () => t;   // both answers in one millisecond, as a fast machine gave them (settings join by their stamps, and a tie keeps each tab's own)
    one.app._saveClass(); one.app.addToList(IDS[3], one.app.listsArray()[0]); one.app._flushSave();   // (a list added to since: the techniques alone no longer say that it is this class's)
    two.app.dismissSharedList(); Date.now = clock; await pause();
    assert.deepEqual(record(two), { one: "saved", two: "dismissed" }, what + ": the tab that refused holds both answers"); one.app._flushSave(); assert.deepEqual(record(one), { one: "saved", two: "dismissed" }, what + ": and so does the other");
    const again = await open(link); assert.deepEqual([offered(again), again.sent.includes("neural_share_list_reopened"), again.lists()], [false, true, [IDS.join()]], what + ": the first link opened again shows the list it was kept in, and offers nothing");
    again.app._saveClass(); await pause(); assert.deepEqual(again.lists(), [IDS.join()], what + ": and no second copy can be made of it");
    const other = await open(link2); assert.equal(offered(other), true, what + ": the class refused is offered at a new visit, as before");
    // the same class kept in one tab and refused in the other: it is in a list, and the record goes on saying which
    const late = tab(link2, signed); stand(late); await late.boot(); if (signed) assert.ok(await settled(() => late.app._pulled)); assert.equal(offered(late), true, "premise");
    other.app._saveClass(); const kept = other.app._shareSeen()[id(link2)].listId; other.app.removeFromList(IDS[1], one.app.listsArray()[0]); other.app._flushSave();
    late.app.dismissSharedList(); await pause(); assert.deepEqual([record(late), late.app._shareSeen()[id(link2)].listId, offered(late), late.said], [{ one: "saved", two: "saved" }, kept, false, []], what + ": kept in one tab and refused in the other: off its offer, and the record keeps the list");
  }
}));

test("18. the later answer wins, also where the answer it has read carries a later time: another device's clock ahead, or a third one in the same millisecond", () => twoTabs(async ({ tab, link, link2, settled, pause, fresh, shared, cloud, stand }) => {
  const id = (l) => ngListShareId(l.slice(3)), says = (blob) => Object.fromEntries(Object.entries(blob.settings.shareSeen).map(([k, v]) => [k === id(link) ? "one" : k === id(link2) ? "two" : k, v.s]));
  // the other device's clock runs 8 minutes ahead, and it has refused the first class
  fresh(); const ahead = Date.now() + 8 * MIN, theirs = { v: 2, prep: { "Mount|Bottom": 1 }, settings: { shareSeen: { [id(link)]: { s: "dismissed", t: ahead, listId: null } } }, settingsAt: { shareSeen: ahead }, updatedAt: ahead };
  cloud.set("P", JSON.parse(JSON.stringify(theirs))); shared.session = P; const t = tab(link2, true); stand(t); await t.boot(); assert.ok(await settled(() => t.app._pulled)); assert.deepEqual([offered(t), says({ settings: t.app.settings })], [true, { one: "dismissed" }], "premise: its answer is read, the second class on offer");
  t.app.dismissSharedList(); assert.ok(t.app._settingsAt.shareSeen > ahead, "this answer is the later one"); await settled(() => Object.keys(cloud.get("P").settings.shareSeen).length === 2);
  // each device joins what it has with what the account holds: both keep both answers
  const both = { one: "dismissed", two: "dismissed" }; assert.deepEqual(says(t.app._mergeProgressBlobs(theirs, cloud.get("P"))), both, "the other device keeps its answer and gets this one"); assert.deepEqual(says(t.app._mergeProgressBlobs(t.app._progressBlob(), theirs)), both, "and this device keeps its own, whatever it reads again");
  // three answers in one millisecond, each in a tab that has read the one before
  fresh(); const clock = Date.now, now = clock(); Date.now = () => now; const stamps = [], a = tab("/"); await a.boot(); for (const k of ["x", "y", "z"]) { a.app._markShareSeen(k, "dismissed"); stamps.push(a.app._settingsAt.shareSeen); } Date.now = clock;
  assert.deepEqual(stamps, [now, now + 1, now + 2], "three in one millisecond: each one later than the one before"); assert.deepEqual(Object.keys(a.app._shareSeen()).sort(), ["x", "y", "z"]);
}));

const LONG = Array.from({ length: 12 }, (_, i) => "Transitions/" + String.fromCharCode(65 + i));
test("19. a corrected link, one technique swapped, whose first characters are those of the class kept: it is offered, and never called saved", () => twoTabs(async ({ tab, link, link2, settled, pause, fresh, shared, known, stand }) => {
  const id = (l) => ngListShareId(l.slice(3)), ONE = LONG.slice(0, 10).join(), TWO = [...LONG.slice(0, 9), LONG[10]].join(); assert.notEqual(link, link2, "premise: two links"); assert.equal(id(link), id(link2), "premise: one record for both");
  for (const signed of [false, true]) { const what = signed ? "an account" : "a guest", open = async (path) => { const t = tab(path, signed); stand(t); await t.boot(); if (signed) assert.ok(await settled(() => t.app._pulled)); return t; };
    fresh(); if (signed) { known(); shared.session = P; }
    const first = await open(link); first.app._saveClass(); await pause(); assert.deepEqual([first.lists(), first.said], [[ONE], ["Saved"]], what + ", premise: the first class is kept");
    const same = await open(link); assert.deepEqual([offered(same), same.sent.includes("neural_share_list_reopened")], [false, true], what + ": its own link still shows the list it is in");
    const next = await open(link2); assert.deepEqual([offered(next), next.sent.includes("neural_share_list_reopened"), next.app._sharedIncoming?.ids.join()], [true, false, TWO], what + ": the corrected class is on offer, whole");
    next.app._saveClass(); await pause(); assert.deepEqual([next.lists().sort(), next.said], [[ONE, TWO].sort(), ["Saved"]], what + ": kept beside the first, which stays as it was");
    for (const [l, holds] of [[link, ONE], [link2, TWO]]) { const back = await open(l); assert.deepEqual([offered(back), back.said, back.app.lists[back.app._listFocusId]?.items.join()], [false, ["Already saved"], holds], what + ": each link again shows its own list, and offers nothing"); }
  }
}, LONG, { is: LONG.slice(0, 10), two: [...LONG.slice(0, 9), LONG[10]] }));

test("20. an answer to the corrected link leaves the first one's record alone: its list, added to or cut since, is found again; and the record an older version reads stays as it was", () => twoTabs(async ({ tab, link, link2, settled, pause, fresh, shared, known, stand, cloud }) => {
  const id = ngListShareId(link.slice(3)), ONE = LONG.slice(0, 10), TWO = [...LONG.slice(0, 9), LONG[10]], EXTRA = LONG[11], keys = (t) => Object.keys(t.app._shareSeen()).sort(), names = (t, k) => t.app._shareSeen()[k];
  for (const signed of [false, true]) for (const answer of ["Save", "Not for me"]) { const what = `${signed ? "an account" : "a guest"}, ${answer}`, open = async (path) => { on?.app.destroy(); const t = on = tab(path, signed); stand(t); await t.boot(); if (signed) assert.ok(await settled(() => t.app._pulled)); return t; };
    // (one tab at a time: lists join by adding, `ngMergeLists`, so a technique taken out, or a list deleted, stays so once the account has it and no
    //  other tab writes its older copy back)
    const kept = async (is) => { await pause(); if (signed) assert.ok(await settled(() => is(cloud.get("P").lists?.[L]?.items || [])), what + ", premise: the account has it"); }; let L, on;
    fresh(); if (signed) { known(); shared.session = P; } const say = (t) => (answer === "Save" ? t.app._saveClass() : t.app.dismissSharedList());
    const first = await open(link); first.app._saveClass(); L = first.app.listsArray()[0]; first.app.addToList(EXTRA, L); first.app._flushSave(); await kept((x) => x.includes(EXTRA)); const was = structuredClone(names(first, id)); assert.deepEqual([was.s, was.listId], ["saved", L], "premise: the first class is kept, and a technique added to its list");
    const next = await open(link2); assert.equal(offered(next), true, "premise: the corrected class is on offer"); say(next); await pause();
    assert.deepEqual([names(next, id), keys(next)], [was, [id, link2.slice(3)].sort()], what + ": the first record stands as it was, the answer beside it under the whole code");
    const back = await open(link), all = answer === "Save" ? 2 : 1; assert.deepEqual([offered(back), back.said, back.app._listFocusId, back.lists().length], [false, ["Already saved"], L, all], what + ": the first link shows its list, and offers no second copy of it");
    // a technique of the class taken out: the link offers the class whole again; refused, and the technique put back, the link finds the list again
    back.app.removeFromList(ONE[0], L); back.app._flushSave(); await kept((x) => !x.includes(ONE[0])); const cut = await open(link); assert.equal(offered(cut), true, what + ": its list has not all of it any more: on offer"); cut.app.dismissSharedList(); await pause(); assert.deepEqual(names(cut, id), was, what + ": refused, and the record goes on naming the list");
    cut.app.addToList(ONE[0], L); cut.app._flushSave(); await kept((x) => x.includes(ONE[0])); const again = await open(link); assert.deepEqual([offered(again), again.said, again.app._listFocusId, again.lists().length], [false, ["Already saved"], L, all], what + ": put back: found again");
    // the corrected link, once more: kept, it shows its own list, though the first one has all of its techniques by now too; refused, it is on offer at a new visit, as every class refused is
    if (answer === "Save") { again.app.addToList(LONG[10], L); again.app._flushSave(); await kept((x) => x.includes(LONG[10])); }
    const two = await open(link2); assert.deepEqual([offered(two), two.lists().includes(TWO.join())], answer === "Save" ? [false, true] : [true, false], what + ": the corrected link goes by its own answer"); if (answer === "Save") assert.equal(two.app.lists[two.app._listFocusId].items.join(), TWO.join(), what + ": and shows its own list");
    // the first list gone: the record is free again, and is written as before
    two.app.deleteList(L); two.app._flushSave(); await kept((x) => !x.length); const gone = await open(link); assert.equal(offered(gone), true, what + ": its list deleted: on offer"); gone.app._saveClass(); await pause(); assert.equal(gone.lists().filter((x) => x === ONE.join()).length, 1, what + ": and kept, once");
  }
}, LONG, { is: LONG.slice(0, 10), two: [...LONG.slice(0, 9), LONG[10]] }));

test("9. the note of a class's Save is spent by the tab that hears the sign-in, wherever it stands, and that tab keeps the class; a technique's menu opens where it was asked for, or at the front door", async () => {
  const C = "AAECAwQFBgcICQ", T = "Transitions/Knee-Slice-Pass", now = Date.now(), old = now - 60 * MIN, note = (more) => ({ method: "email", mode: "create", at: now - MIN, page: "/l/" + C, list: C, ...more });
  const hear = (where, given, live = true) => browser(where, async ({ rows }) => {
    const back = [], kept = [], sent = [], a = app(GUEST, { _listBack: (id) => back.push(id), _keepClass: (c) => kept.push(c), _openReturn() {}, track: (e) => sent.push(e) }); a._progressHost = { live: () => (live ? a : null) };
    rows.set(KEY, JSON.stringify(given)); a._signinCompleted(); return [kept, back, sent.length, rows.has(KEY)];
  });
  for (const [where, what] of [[{ at: "/Positions/Mount/Top", born: old }, "the asking tab, played on since"], [{ at: "/", born: old }, "an older tab at the front door"], [{ at: "/Principles/Frames", born: now }, "a later tab on another page"], [{ at: "/", born: now }, "the tab the mail opened"], [{ at: "/l/" + C, born: old }, "the class's own page"]]) {
    assert.deepEqual(await hear(where, note()), [[C], [], 1, false], what + ": keeps it, counts the sign-in once, and the note is spent"); assert.deepEqual(await hear(where, note(), false), [[C], [], 1, false], what + ", no app live at that moment: owed all the same");
  }
  for (const [given, what] of [[note({ list: 0 }), "a class refused since"], [note({ list: undefined }), "no list"], [note({ list: T }), "a technique's menu, asked for elsewhere"]]) assert.deepEqual(await hear({ at: "/Positions/Mount/Top", born: old }, given), [[], [], 1, false], what + ": spent, and nothing is kept or opened");
  assert.deepEqual(await hear({ at: "/l/" + C, born: old }, note({ list: T })), [[], [T], 1, false], "a technique's menu, on the page it was asked from: opened, and no class kept");
  for (const [given, what] of [[note({ at: now - 25 * 60 * MIN }), "older than a day"], [note({ at: now + 5 * MIN }), "from a clock ahead"], [note({ mode: "login", at: now - 31 * MIN }), "a log-in's, older than half an hour"]]) assert.deepEqual(await hear({ at: "/l/" + C, born: old }, given), [[], [], 0, false], what + ": spent, and no more");
});

test("4b. the panel built again for the state on screen leaves a menu up; a landing, a drawer that opens or shuts, and a star that has gone shut it", () => browser({}, async () => {
  const left = (anchor, { refresh, ready = true, open = false, shown = false } = {}) => {
    let shut = 0; const a = app(GUEST, { _pickEl: {}, _pickAnchor: anchor, deckReady: ready, deckOpen: open, deckShown: shown, closeListPicker() { shut++; throw STOP; } });
    try { a.applyDeckVisibility(false, refresh); } catch (e) { /* only what it does to the menu is asked: the drawer it would draw is not here */ }
    return shut === 0;
  }, STOP = new Error("shut"), on = { isConnected: true }, gone = { isConnected: false, getAttribute: (k) => (k === "data-list-surface" ? "explore" : null) }, item = { isConnected: false, getAttribute: () => null };
  assert.equal(left(on, { refresh: true }), true, "the drawer shut, the star there");
  assert.equal(left(on, { refresh: true, open: true, shown: true }), true, "the drawer open, the star there");
  assert.equal(left(null, { refresh: true }), true, "a menu in the middle has no star to lose");
  assert.equal(left(gone, { refresh: true }), false, "its star has left the page");
  // the list built again (v1.418.2): the same technique's star, a new element
  const T = "Transitions/Knee-Slice-Pass", star = (id, drawn, on = "explore") => ({ isConnected: true, getAttribute: (k) => (k === "data-list-surface" ? on : id), getClientRects: () => (drawn ? [1] : []) });
  const C = "AAECAwQFBgcICQ", saveAt = (drawn, code = C) => ({ isConnected: true, getAttribute: (k) => (k === "data-shared-save" ? code : null), getClientRects: () => (drawn ? [1] : []) }), saveWas = { ...saveAt(true), isConnected: false };
  for (const [stars, stays, what, was = gone, of = T] of [[[star(T, true, "reader"), star(T, true)], true, "its star was built again: it hangs from the new one, not from the reader's, which comes first"], [[star(T, false)], false, "built again, but not drawn"],
    [[star(T, true, "reader")], false, "the same technique's star on another surface"], [[star("Positions/Mount", true)], false, "another technique's star"], [[star(T, true)], false, "a menu that hung from no star (an item's Move to…)", item],
    [[star(T, true), saveAt(true)], true, "the door of a received class's Save, built again", saveWas, C], [[star(T, true), saveAt(false)], false, "that Save built again, but not drawn", saveWas, C], [[star(T, true), saveAt(true, C + "A")], false, "another class's Save, and no star answers for it", saveWas, C]]) await browser({ stars }, async () => {
    const did = []; let shut = 0; for (const b of stars) b.setAttribute = (k, v) => did.push([b, k, v]);
    const el = {}, a = app(GUEST, { _pickEl: el, _pickNode: of, _pickAnchor: was, deckReady: true, deckOpen: true, deckShown: true, nodes: [{ id: T }], _idIndex: new Map([[T, 0]]), closeListPicker() { shut++; throw STOP; }, _placeListPicker: (...x) => did.push(x) });
    try { a.applyDeckVisibility(false, true); } catch (e) { /* as above */ }
    assert.equal(shut === 0, stays, what); if (stays) assert.equal(a._pickAnchor, stars[1], what);
    assert.deepEqual(did, stays ? [[stars[1], "aria-expanded", "true"], [el, stars[1]]] : [], what + ": the new one says its menu is open, and the menu moves to it; else nothing is touched");
  });
  assert.equal(left(on, { refresh: true, open: true }), false, "the drawer opens with it");
  assert.equal(left(on, { refresh: true, shown: true }), false, "the drawer shuts with it");
  for (const [at, what] of [[on, "its star still there"], [null, "no star"]]) assert.equal(left(at), false, "every other caller (a landing, a catch, a round's end): " + what);
  // and who the refresh is: the payload hook alone, never the landing
  const asked = []; const a = app(GUEST, { currentPos: 3, _paneStudyActive: () => false, _listsCatchUp() {}, refreshOptionOdds() {}, _landBackfill() {}, _refreshChallengeEvidence() {}, _knowledgeEffect() {}, buildDrillPanel: (...x) => asked.push(x) });
  a.onFlashcardsReady(); assert.deepEqual(asked, [[3, undefined, undefined, true]], "the payload hook says it is a refresh");
}));

test("5. the guest's foot is a definite guest's, Master the game shut; an account being verified, offline or signed in has none", () => browser({}, async () => {
  const foot = (auth, more = {}, on = false) => {
    const flags = (name) => ({ name, set: new Set(), attrs: {}, style: {}, textContent: "", toggleAttribute(k, v) { v ? this.set.add(k) : this.set.delete(k); }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k] ?? null; } });
    const kept = flags("kept"), wrap = Object.assign(flags("foot"), { querySelector: () => kept }), row = Object.assign(flags("row"), { parentNode: wrap }), cta = Object.assign(flags("cta"), { closest: () => row });
    const a = app(auth, { acctCtaRef: { current: cta }, srs: {}, moves: {}, ...more }), says = a._paintBadgeCta({ done: 0, goal: 20 }, on);
    assert.equal(says, wrap.set.has("data-guest"), "it answers what it painted");
    return [wrap.set.has("data-guest"), cta.style.display === "none" ? null : cta.textContent, kept.textContent, kept.set.has("data-err"), row.set.has("data-cta")];
  };
  const some = { srs: { "Mount|Top": { k: [1, 1, 1] } } };
  assert.deepEqual(foot(GUEST), [true, "Log in", "", false, false], "a new guest");
  assert.deepEqual(foot(GUEST, some), [true, "Log in", "Kept in this browser only", false, false], "a guest with a card stored: the button is the save, the link stays the log-in");
  assert.deepEqual(foot(GUEST, { ...some, _progressStorageError: "storage-unwritable" }), [true, "Log in", "Not saving on this device", true, false], "nothing is being saved: said instead, never both");
  assert.deepEqual(foot(GUEST, some, true), [false, "Save", "", false, true], "under the practice card: the foot of v1.409.0");
  assert.deepEqual(foot(HELD, some), [false, "Save", "", false, true], "a stored session being verified: no button that would make a second account");
  assert.deepEqual(foot(GUEST, { ...some, user: { name: "P" } }), [false, null, "", false, false], "signed in: no link, no button, nothing said");
  assert.deepEqual(foot(GUEST, { ...some, _progressLocalOnly: true }), [false, null, "", false, false], "an account played offline");
}));

// MUTANTS (app.src.jsx, in a scratch copy, each red at its own test, the clean file green before and after: 30 rows of 1 to 5, the 7 of
// 4b marked v1.418.2, and the 34 of 6 to 14, v1.424.5):
//   1  _listDoor without: the lists · __SUPABASE_URL · _progressLocalOnly · ngAuthIsGuest · the user (five)
//   2  openAuth keeps the last technique · the note leaves it out
//   3  _signinCompleted reopens in any tab · a later load on any page · any tab at the front door · only at the front door
//   4  _listBack does not wait for the pull · takes a star not drawn · opens over a menu · for an app taken down · for a technique
//      the graph does not know · waits 10 s for a star · looks for the star by its own id
//   6 to 14 (v1.424.5, a class owed by the tab; each red at the test named):
//   6  in the same run as the Save · another offer taken off · the offer stays · the record alone asked, not the list ·
//      a longer list counts as the class · the record not written
//   7  the note keeps a class refused
//   8  storage not asked before keeping · the lists not asked · 8b a signed-in player's class kept only here · 8c every guest asks the
//      account · a wait for the sign-in with no end · never kept when the account is not read · a guest waits too · 8d the record only ·
//      8e kept before the pull
//   9  the note only in this tab · only with a live app · a technique taken for a class
//   10 not on offer meanwhile · a refusal does not end it · Dismiss without its answer
//   11 no write first · owed to the instance that is gone · dropped before the graph is in
//   12b kept without the pull · a guest given a list by the note · a dead code owed for ever · a guest still owes
//   13 a page closed loses it · with no graph the class marked as saved · asked twice, the note ends what Save owes · a note's class kept at the close
//   14 a sign-in that throws ends it
//   15 and 16 (twelve, the last two ways a class was kept twice): an account does not wait · a note's class not raised to a Save's · the wait by who
//      asked first · a failed reading not asked for again · played offline waits too · waits with the lists in · storage not read before an answer ·
//      a refusal does not read it · a refusal overwrites the list's record · a tie is no later; and at 13: a note takes a Save's debt back · every press waits by itself
//   13, 15, 18 and 19 (six, the independent read of the twelve): the background keeps nothing · a reading asked for in the wait only, not after the
//      door · a tie alone is later · one more than the clock, not than the stamp read · the record alone called saved · any technique in common enough
//   6, 19 and 20 (seven, a record for each of two classes that share their first characters): the short id alone · the whole code always · an answer of
//      its own before a list that holds the class · the short id first · the link read by the short id · a Save, and a refusal, written under it
//   4b the refresh shuts it too · any caller leaves it · with the drawer moving · with its star gone · with no star · the hook not a refresh
//      (v1.418.2, 7 of 7) a star built again is not looked for · on any surface · though not drawn · is not told its menu is open · the
//      menu is not moved to it · a class's Save is not looked for · any class's Save is taken
//   5  _paintBadgeCta: a guest under the practice card · an account being verified · an account · the error not said · "Kept…" to a
//      new guest · the link "Save" beside the button
