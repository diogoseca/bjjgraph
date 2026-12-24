// SIGNING IN BRINGS YOU BACK TO YOUR PAGE (v1.414.0). Google returns every player to the site's front door ("/"), so the page a
// guest was reading was lost at the moment they made an account. The note the app already writes before a sign-in
// (`_signinIntent`) now carries that page's address, and the tab that comes back opens it once (`_signinCompleted`, `_openReturn`).
// These cases drive the REAL app class on the real wire, the real progress host and the app's own way of opening an address
// (`_openSharedListFromUrl`, `_seedFromUrl`); stubbed are the browser's `location` / `history`, the network behind the two deferred
// indexes, and `_readArticle` (it imports the reader's chunk). The built app's half, Google's return through a real page load, is
// e2e/journeys/signin-return.spec.ts.
// ROUND 3 (R7, the reader's N1; cases 18-24): the page goes to the instance that is LIVE when the note is taken (the host's
// `live()`), held on that instance, opened at once or when its own graph is in, and by no later mount (Back, a sign-out). 18, 19,
// 21, 22 and 24 were red on the round-2 head (a2d180a55); 20 and 23 guard what it already did (unit 14's order; the clear).
// MUTANTS (21 Dec 2026, round 2: 30 run against this green file through scratch replacements of app.src.jsx; each turned the
// cases named red; no survivor):
//   the note written without the page                                → 1, 2, 3, 7, 8, 11, 12, 14, 15, 16, 17
//   the page keeps its search string / loses its section              → 1 / 1, 3
//   a page written at the front door                                  → 1
//   a class already answered written as the page                      → 12
//   the note's write outside its try (private mode throws)            → 13
//   any tab moved (no front-door check)                               → 4
//   an older tab moved (no `performance.timeOrigin` check)            → 5
//   the page's type unchecked                                         → 9
//   a note past its time moves the tab                                → 7
//   the count made to depend on the page                              → 2, 4, 7, 8, 9, 12, 12b, 14, 15, 16
//   (the page not cleared once read; the take never opens; the page kept on the app instance, not the tab: round 2's three
//   lines for code round 3 replaced; their round-3 forms are below)
//   `//`, a backslash, a space allowed; the address unchecked         → 9 (each)
//   an unknown page opened; any kind of path opened                   → 10 (each)
//   a class that no longer opens, opened                              → 12b
//   a family's unknown member opened (no node check)                  → 3
//   the front door held while an index loads (round 1's hold)          → 10, 11
//   a tab moved while the index loaded, moved anyway                  → 11
//   the front door kept behind the page in history (a push, not a replace) → 2, 16
//   the opening unguarded (a throw rejects) / the address not put back / the title not put back / the fault not logged → 16 (each)
//   `_seedFromUrl` counted again by the return (`ngBoots`)            → 17
// ROUND 3 (22 Dec 2026: 8 run against this green file, each red at the cases named, no survivor; two were survivors at first,
// and cases 23 and 24 were written for them):
//   the page given to the instance that heard the note, not the live one → 14, 18, 20, 24
//   the page kept on the document, not on the live instance (round 2's slot, with the hand-over) → 22
//   the page not cleared once read                                    → 23
//   the take never opens (only boot does)                             → 2, 3, 18
//   `live()` returns the bound instance unchecked / a held one counts as live → 21, 24 (each)
//   an older tab moved (no `performance.timeOrigin` check)            → 5
//   the page given to the taker when none is live (`live || this`)    → 24
// v1.424.3: the wait of cases 18-25 is for the note's taking, not 30 ms. With the lock's timer 60 ms late nine cases of the old wait were red
// on a correct app and none is now; six of the round-3 forms above were run again, each red at its cases (the first with its
// `live &&` kept, so 24 is the last one's). Case 25 is red with the wait bounded at 30 ms again.
//   ONLY THE BROWSER CAN KILL, in e2e/journeys/signin-return.spec.ts (a rebuilt bundle each): boot's own `_openReturn()`
//   call removed → its tests 1 and 2; the note written without the page → 1, 2 and 3; the choices never offered → 1 and 2 (in
//   round 1 and again in round 2); the guest's own stamps carried → 1 and 2.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const SOURCE = [knowledgeSource, strip(rd("neural/src/progress-owner.src.js")), strip(rd("neural/src/lists-codec.src.js")), strip(rd("neural/src/lists.src.js")),
  rd("neural/src/challenge-definitions.src.js"), rd("neural/src/challenge-engine.src.js"), rd("neural/src/app.src.jsx"), rd("neural/src/challenge-ui.src.js"), strip(rd("neural/src/flow.src.js"))].join("\n");
// a function, so each test tab gets its own module state, as each page load does
const load = () => new Function("DCLogic", "React", SOURCE + "\nreturn { Component, ngProgressCreateHost, ngListEncodeOrdinals, ngListParseSharePath, ngListDecodeIds, boots: () => ngBoots };")(class DCLogic {}, { createRef: () => ({ current: null }) });
const WIRE = JSON.parse(rd("source/quartz/static/neural/graph-data.json"));
const KEY = "bjj-neural-signin-intent", DAY = 20402, MIN = 60 * 1000;
const clone = (x) => JSON.parse(JSON.stringify(x));
const PLAYER = { id: "A", email: "player@example.com" };

const memory = () => { const rows = new Map(); return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: (k) => rows.delete(k) }; };
/** One tab: its own page load (`born`), address and history; `mem` is the browser's storage, shared by its tabs. */
function tab(address = "/", { mem = memory(), born = Date.now(), user = null, indexes = true } = {}) {
  const M = load(), ORIGIN = "https://site.example", url = new URL(address, ORIGIN);
  const location = { origin: ORIGIN, get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; } };
  const entries = [url.pathname + url.search + url.hash], opened = [], hubs = [], shared = [], tracked = [], listeners = [];
  const go = (to) => { const u = new URL(to, url.href); url.pathname = u.pathname; url.search = u.search; url.hash = u.hash; };
  const history = { state: null,
    pushState(s, _, to) { this.state = s; if (to != null) go(to); entries.push(url.pathname + url.search + url.hash); },
    replaceState(s, _, to) { this.state = s; if (to != null) go(to); entries[entries.length - 1] = url.pathname + url.search + url.hash; } };
  let current, identity = user;
  const facade = { resolveNeuralUser: async () => identity, neuralSyncVersion: 2, isAuthenticated: () => !!identity, pullNeural: async (id) => ({ userId: id, blob: null }), pushNeural: async () => true,
    onAuthChange: (cb) => { listeners.push(cb); return () => {}; } };
  const world = { location, history, localStorage: mem, document: { title: "front door", addEventListener() {}, querySelector: () => null },
    window: { __NG_EPOCH_DAY__: DAY, location }, performance: { timeOrigin: born, now: () => 0, getEntriesByType: () => [] } };
  /** run with this tab's browser globals (tabs of one browser take turns) */
  const inTab = async (run) => {
    const old = {}; for (const k in world) { old[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { configurable: true, writable: true, value: world[k] }); }
    try { const r = await run(); for (let i = 0; i < 6; i++) await new Promise((res) => setImmediate(res)); return r; }
    finally { for (const k in world) { if (old[k]) Object.defineProperty(globalThis, k, old[k]); else delete globalThis[k]; } }
  };
  const host = M.ngProgressCreateHost({ storage: mem, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(boot) {
    const a = new M.Component({}); current = a; host.bind(a, boot);
    for (const k of ["_publishKnowledge", "_applyLayers", "_refreshChallengeEvidence", "updateAccountUI", "fx", "requestFrame", "_saveProgress", "_offerShare", "setFocusIdxSet", "_gameValueChanged", "_syncFlipDriver", "openPane", "showExplorerList"]) a[k] = () => {};
    a.track = (e, p) => { tracked.push([e, p]); if (e === "neural_share_list_opened") shared.push(location.pathname); };
    a._auth = () => facade; a.isTest = () => true; a.cam = { cx: 0, cy: 0, vw: 1 }; a._liftForLanding = (c) => c;
    a._readArticle = (path, intent, push) => { opened.push({ path, intent, push }); };
    a.openPane = (view) => { hubs.push([location.pathname, view]); };
    a._ensureConcepts = async () => { if (indexes) { a.concepts = [{ id: "Principles/Frames", name: "Frames", cat: "Principle", nodes: [] }, { id: "Learning/Investing-in-Loss", name: "Investing in Loss", cat: "Learning", nodes: [] }]; a._conceptsById = Object.fromEntries(a.concepts.map((c) => [c.id, c])); } return a.concepts || []; };
    a._ensureSystems = async () => { if (indexes) a._systemsById = { "Systems/Leg-Entanglements": { id: "Systems/Leg-Entanglements", name: "Leg Entanglements", display_title: "Leg Entanglements" } }; return []; };
    a.destroy = () => { if (a.__ngDestroyed) return; a.__ngDestroyed = true; a._authDisposed = true; a._invalidateCloudSync(); };
    a._giMode = "nogi"; a._loadProgress();
  } });
  // boot's own order after the graph lands: ingest, the shared link, the address, then the page the tab owes (componentDidMount)
  const graph = () => { const a = current; a.ingest(clone(WIRE)); a._openSharedListFromUrl(); a._urlSeeded = a._seedFromUrl(); a._openReturn(); return a; };
  return { M, mem, inTab, host, facade, listeners, opened, hubs, shared, tracked, entries, history, graph, get: () => current, address: () => url.pathname + url.search + url.hash,
    completed: () => tracked.filter(([e]) => e === "neural_signin_completed").length, setIdentity: (u) => { identity = u; }, boots: () => M.boots(),
    boot: () => host.bootstrap() };
}
/** the guest's tab at `address` presses "Continue with Google" `ago` ms before now; returns what the browser then holds */
async function pressed(address, { mode = "login", method = "google", ago = MIN, mem = memory() } = {}) {
  const t = tab(address, { mem, born: Date.now() - ago - MIN });
  await t.inTab(async () => { await t.boot(); const clock = Date.now, at = clock() - ago; Date.now = () => at; try { t.get()._signinIntent(method, mode); } finally { Date.now = clock; } });
  return { mem, t, note: () => JSON.parse(mem.getItem(KEY) || "null") };
}
/** the tab Google returns: a new page load at the front door, already signed in; the note is taken before the graph is in, or after */
async function returned(mem, { order = "note first", at = "/", ...more } = {}) {
  const t = tab(at, { mem, user: PLAYER, ...more });
  await t.inTab(async () => {
    await t.boot(); const a = t.get();
    if (order === "graph first") { t.graph(); await a._initAuth(); } else { await a._initAuth(); await new Promise((r) => setImmediate(r)); t.graph(); }
  });
  return t;
}
const back = async (page, more) => { const p = await pressed(page); return returned(p.mem, more); };

test("1. the note carries the page: its path and its section, never a search string, and nothing at the front door", async () => {
  const note = async (at) => (await pressed(at)).note();
  assert.equal((await note("/Positions/Mount/Top")).page, "/Positions/Mount/Top");
  assert.equal((await note("/Principles/Frames#why-it-works")).page, "/Principles/Frames#why-it-works", "an open section comes along");
  assert.equal((await note("/Positions/Mount/Top?utm_source=x&meter=on")).page, "/Positions/Mount/Top", "a search string is no part of the page");
  const front = await note("/");
  assert.equal("page" in front, false, "the front door is no page");
  assert.deepEqual(Object.keys(front).sort(), ["at", "method", "mode"], "and that note is the one written before v1.414.0");
});

for (const order of ["note first", "graph first"]) test("2. back from Google at the front door, " + order + ": the page opens once, through the app's own reader, and the sign-in is counted once", async () => {
  const t = await back("/Transitions/Knee-Slice-Pass/Attacker", { order });
  assert.equal(t.address(), "/Transitions/Knee-Slice-Pass/Attacker");
  assert.deepEqual(t.opened, [{ path: "/Transitions/Knee-Slice-Pass/Attacker", intent: true, push: false }], "opened as arriving on its address opens it");
  assert.deepEqual(t.entries, ["/Transitions/Knee-Slice-Pass/Attacker"], "the front door is replaced: Back never lands on a page the player did not choose");
  assert.equal(t.completed(), 1); assert.equal(t.mem.getItem(KEY), null, "the note is spent");
});

test("3. every kind of page comes back: a position, a role page, a submission family, a concept, a lesson, a system, a category, a section", async () => {
  for (const page of ["/Positions/Mount", "/Positions/Mount/Bottom", "/Submissions/Armbar", "/Principles/Frames", "/Learning/Investing-in-Loss", "/Systems/Leg-Entanglements", "/Principles/Frames#why-it-works"])
    for (const order of ["note first", "graph first"]) {
      const t = await back(page, { order });
      assert.deepEqual([t.address(), t.opened.map((o) => o.path)], [page, [page]], page + ", " + order);
    }
  for (const page of ["/Positions", "/Systems"]) {
    const t = await back(page);
    assert.deepEqual([t.address(), t.hubs, t.opened], [page, [[page, "explore"]], []], page + " opens its list");
  }
});

test("4. a tab already on a page is never moved: an e-mail log-in there, and a tab that came back to another page", async () => {
  const p = await pressed("/Positions/Mount/Top", { method: "email" });
  await p.t.inTab(async () => { p.t.setIdentity(PLAYER); await p.t.get()._initAuth(); p.t.listeners.at(-1)("SIGNED_IN", PLAYER); });
  assert.equal(p.t.completed(), 1, "premise: the log-in completed here"); assert.deepEqual([p.t.address(), p.t.opened], ["/Positions/Mount/Top", []]);
  const q = await pressed("/Positions/Mount/Top"), t = await returned(q.mem, { at: "/Principles/Frames" });
  assert.equal(t.completed(), 1);
  assert.deepEqual([t.address(), t.opened.map((o) => o.path)], ["/Principles/Frames", ["/Principles/Frames"]], "only its own address opened");
});

test("5. only a page load that began after the press is moved: an older tab standing at the front door stays, though it counts the sign-in", async () => {
  const p = await pressed("/Positions/Mount/Top"), t = await returned(p.mem, { born: Date.now() - 5 * MIN });
  assert.equal(t.completed(), 1, "it took the note"); assert.deepEqual([t.address(), t.opened], ["/", []]);
});

test("6. a player who gave up at Google and comes back later is not moved, and the note stays for the sign-in it waits for", async () => {
  const p = await pressed("/Positions/Mount/Top"), t = tab("/", { mem: p.mem });
  await t.inTab(async () => { await t.boot(); await t.get()._initAuth(); t.graph(); });
  assert.deepEqual([t.address(), t.opened, t.completed()], ["/", [], 0]); assert.ok(p.note(), "nothing completed, so nothing took it");
});

test("7. a note past its time moves nobody and counts nothing: 30 minutes, 24 hours for a sign-up", async () => {
  for (const [mode, ago, moves] of [["login", 31 * MIN, 0], ["create", 31 * MIN, 1], ["create", 25 * 60 * MIN, 0]]) {
    const p = await pressed("/Positions/Mount/Top", { mode, ago }), t = await returned(p.mem);
    assert.deepEqual([t.completed(), t.opened.length], [moves, moves], mode + " after " + ago / MIN + " minutes");
  }
});

test("8. once: a second SIGNED_IN, a reload and a second tab open nothing more, and the count stays one", async () => {
  const p = await pressed("/Positions/Mount/Top"), t = await returned(p.mem);
  await t.inTab(async () => { t.listeners.at(-1)("SIGNED_IN", PLAYER); t.get()._openReturn(); });
  assert.equal(t.opened.length, 1); assert.equal(t.completed(), 1);
  const other = await returned(p.mem);
  assert.deepEqual([other.address(), other.opened, other.completed()], ["/", [], 0], "the e-mail's tab, when the first one took the note, stays at the front door");
});

test("9. the address read back is untrusted: anything but a path of this site is no page, silently, and the sign-in still counts", async () => {
  const bad = ["//evil.example/Positions/Mount", "https://evil.example/Positions/Mount", "javascript:alert(1)", "/\\evil.example/Positions/Mount", "/Positions//Mount", "\\\\evil.example", "/\t/evil.example/Positions/Mount",
    "Positions/Mount", " /Positions/Mount", "", "/", 7, null, true, {}, ["/Positions/Mount"], { toString: "x" }];
  for (const page of bad) for (const order of ["note first", "graph first"]) {
    const mem = memory(); mem.setItem(KEY, JSON.stringify({ method: "google", mode: "login", at: Date.now() - MIN, page }));
    const t = await returned(mem, { order }), what = JSON.stringify(page) + ", " + order;
    assert.deepEqual([t.address(), t.opened, t.hubs, t.entries], ["/", [], [], ["/"]], what);
    assert.equal(t.completed(), 1, what + ": the count does not depend on the page");
  }
});

test("10. an address the app does not know is no page: the front door, silently, its opening not held", async () => {
  for (const page of ["/Positions/No-Such-Guard", "/Principles/No-Such-Idea", "/Systems/No-Such-System", "/tags/guard", "/privacy", "/Tree", "/static/neural/app/neural.js", "/l/zz", "/constructor", "/Principles/constructor"]) {
    const t = await back(page);
    assert.deepEqual([t.address(), t.opened, t.shared], ["/", [], []], page); assert.equal(!!t.get()._legalHold, false, page + ": the opening is let go");
  }
  const t = await back("/Principles/Frames", { indexes: false });
  assert.deepEqual([t.address(), t.opened, !!t.get()._legalHold], ["/", [], false], "an index that did not load knows no page");
});

test("11. a reference page's index is never waited for with the front door held: it deals as ever; the page opens if the index lands while the tab is still there, and a tab the front door has moved on (its first hand landed) is left alone", async () => {
  for (const moved of [false, true]) {
    const p = await pressed("/Principles/Frames"), t = tab("/", { mem: p.mem, user: PLAYER }); let land;
    await t.inTab(async () => {
      await t.boot(); const a = t.get(), real = a._ensureConcepts; a._ensureConcepts = () => new Promise((r) => { land = () => real().then(r); });
      await a._initAuth(); await new Promise((r) => setImmediate(r)); t.graph();
      assert.equal(!!a._legalHold, false, "the intro is not held: the front door deals as ever, whatever the fetch does");
      if (moved) globalThis.history.replaceState({}, "", "/Positions/Mount/Top");   // the front door's first hand landed (`enterLand` writes its address)
      land(); for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
    });
    assert.deepEqual([t.address(), t.opened.map((o) => o.path)], moved ? ["/Positions/Mount/Top", []] : ["/Principles/Frames", ["/Principles/Frames"]], moved ? "moved on: left alone" : "still at the front door: the page");
  }
});

test("12. a shared class still on offer comes back; one already answered does not (it would be offered again)", async () => {
  const seed = tab("/"), a = new seed.M.Component({}); let code = "";
  await seed.inTab(async () => { a._giMode = "nogi"; a._publishKnowledge = () => {}; a.ingest(clone(WIRE)); const o = a.nodes.filter((n) => n.o != null && n.ty === "positions").slice(0, 3).map((n) => n.o); code = seed.M.ngListEncodeOrdinals(o); });
  code = typeof code === "string" ? code : code.code; assert.ok(code, "premise: a real code");
  for (const answered of [false, true]) {
    const mem = memory(), g = tab("/l/" + code, { mem, born: Date.now() - 3 * MIN });
    await g.inTab(async () => { await g.boot(); const x = g.graph(); assert.ok(x._sharedIncoming, "premise: the class is offered"); if (answered) x.dismissSharedList(); const clock = Date.now, at = clock() - MIN; Date.now = () => at; try { x._signinIntent("google", "create"); } finally { Date.now = clock; } });
    const t = await returned(mem);
    assert.deepEqual([t.address(), t.shared.length, t.completed()], answered ? ["/", 0, 1] : ["/l/" + code, 1, 1], answered ? "answered" : "on offer");
  }
});

test("12b. a note naming a class that no longer opens (code-shaped, will not decode) is no page: the front door, silently", async () => {
  for (const page of ["/l/zz"]) for (const order of ["note first", "graph first"]) {
    const mem = memory(); mem.setItem(KEY, JSON.stringify({ method: "google", mode: "login", at: Date.now() - MIN, page }));
    const t = await returned(mem, { order }), what = page + ", " + order;
    await t.inTab(async () => { const a = t.get(), code = t.M.ngListParseSharePath(page); assert.ok(code && !t.M.ngListDecodeIds(code, a._ordinalIndex()).ok, "premise: code-shaped, and it will not decode"); });
    assert.deepEqual([t.address(), t.opened, t.shared], ["/", [], []], what);
    assert.deepEqual(t.tracked.map(([e]) => e).filter((e) => /^neural_share/.test(e)), [], what + ": no damaged-link line, no event");
    assert.equal(t.completed(), 1, what + ": the sign-in still counts");
  }
});

test("13. private mode: no note can be written, so nothing is opened and nothing is counted, as before", async () => {
  const mem = memory(); mem.setItem = (k) => { if (k === KEY) throw new Error("private mode"); };
  const p = await pressed("/Positions/Mount/Top", { mem }), t = await returned(mem);
  assert.equal(p.note(), null); assert.deepEqual([t.address(), t.opened, t.completed()], ["/", [], 0]);
});

test("14. the page goes to the instance that is live when the note is taken: a note the guest's instance takes as it is replaced is opened by the account's", async () => {
  const p = await pressed("/Positions/Mount/Top"), t = tab("/", { mem: p.mem });
  await t.inTab(async () => {
    await t.boot(); const guest = t.graph(); await guest._initAuth();
    t.setIdentity(PLAYER); t.listeners.at(-1)("SIGNED_IN", PLAYER);   // the switch to the account mounts a new instance, then the old listener counts
    for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
    assert.ok(guest.__ngDestroyed && t.get() !== guest, "premise: the guest's instance is gone"); assert.equal(t.completed(), 1, "premise: it took the note"); assert.deepEqual(t.opened, [], "and opened nothing itself");
    t.graph();
  });
  assert.deepEqual([t.address(), t.opened.length, t.completed()], ["/Positions/Mount/Top", 1, 1]);
});

test("15. once means once in the tab: back at the front door later, a sign-out mounting the guest again opens nothing", async () => {
  const t = await back("/Positions/Mount/Top");
  assert.deepEqual([t.address(), t.opened.length], ["/Positions/Mount/Top", 1], "premise: the page opened");
  await t.inTab(async () => {
    globalThis.history.pushState({}, "", "/");   // the player goes to the front door
    t.setIdentity(null); const was = t.get(); was._clearAuthUser();
    for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
    assert.ok(was.__ngDestroyed && t.get() !== was, "premise: the sign-out mounted a new instance");
    t.graph();
  });
  assert.deepEqual([t.address(), t.opened.length, t.completed()], ["/", 1, 1]);
});

for (const at of ["_openSharedListFromUrl", "_seedFromUrl"]) test("16. a throw in " + at + " while the page opens is a logged fault, never a rejection: the tab is left at the front door, whole", async () => {
  const p = await pressed("/Positions/Mount/Top"), t = tab("/", { mem: p.mem, user: PLAYER }), warned = [];
  let after = null;
  await t.inTab(async () => {
    await t.boot(); const a = t.get(); await a._initAuth(); await new Promise((r) => setImmediate(r));
    a.ingest(clone(WIRE)); a._openSharedListFromUrl(); a._urlSeeded = a._seedFromUrl();   // boot's own order, its own calls real
    a[at] = () => { throw new Error("boom"); };
    const warn = console.warn; console.warn = (...m) => warned.push(m.map(String).join(" "));
    try { await assert.doesNotReject(a._openReturn(), "no rejection"); } finally { console.warn = warn; }
    after = [globalThis.document.title, !!a._legalHold, !!a._urlSeeded];
  });
  assert.deepEqual([t.address(), t.entries, after, t.opened], ["/", ["/"], ["front door", false, false], []], "the front door: its address, its one entry, its title, nothing held or opened");
  assert.equal(warned.length, 1, "one logged fault"); assert.match(warned[0], /boom/);
  assert.equal(t.completed(), 1, "and the sign-in still counts");
});

test("17. one boot counts once (`ngBoots`): the page the tab owes opens as this boot, not as a second one", async () => {
  for (const page of ["/Positions/Mount/Top", "/Principles/Frames"]) {
    const t = await back(page);
    assert.deepEqual([t.address(), t.opened.length], [page, 1], page + ": premise: the page opened");
    assert.equal(t.boots(), 1, page + ": the boot that opened it, counted once");
  }
});

// ── Round 3 (R7, the reader's N1): the page goes to the instance that is LIVE when the note is taken, and to no later one ──
// The order the reader forced: tab B (born after the press) is a guest when it hears SIGNED_IN; the switch mounts the account's
// instance, whose boot reaches its `_openReturn` before the Web Lock grants the old listener's take. A browser with Web Locks
// is stood in by a lock granted 5 ms late (node has none, so every other case takes the note at once).
const lateLock = async (run, late = 5) => {
  const was = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", { configurable: true, writable: true, value: { locks: { request: (k, cb) => new Promise((r) => setTimeout(r, late)).then(cb) } } });
  try { return await run(); } finally { if (was) Object.defineProperty(globalThis, "navigator", was); else delete globalThis.navigator; }
};
/** Until the tab has counted its sign-in: the take runs whole in the turn that counts it (`_signinCompleted`). It waited a fixed 30 ms until
 *  v1.424.3, and a machine that stood still for 60 ms had not granted the lock by then: nine cases red on a correct app. Bounded: a note
 *  that is never taken returns, and is red at the caller's own premise. Then a few turns, for whatever the take set off. */
const noteTaken = async (t, bound = 5000) => {
  for (const end = Date.now() + bound; t.completed() < 1 && Date.now() < end;) await new Promise((r) => setTimeout(r, 2));
  for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r));
};
/** a LATER boot of the same document at the front door: Back to "/" (Quartz remounts the app) or a sign-out (the guest's instance) */
const LATER = {
  "Back to the front door": async (t) => { globalThis.history.pushState({}, "", "/Positions/Side-Control/Top"); globalThis.history.pushState({}, "", "/"); t.get().destroy(); await t.boot(); t.graph(); },
  "a sign-out at the front door": async (t) => { globalThis.history.pushState({}, "", "/"); t.setIdentity(null); t.get()._clearAuthUser(); for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r)); t.graph(); },
};
/** tab B at `at`, the switch, then the account's boot BEFORE the locked take (`order` "boot first"), or after it ("take first") */
async function switched(at, { order = "boot first", hold = false, graph = true, late } = {}) {
  const p = await pressed("/Positions/Mount/Top"), t = tab(at, { mem: p.mem }), seen = {};
  await lateLock(() => t.inTab(async () => {
    await t.boot(); const guest = t.graph(); await guest._initAuth();
    t.setIdentity(PLAYER); t.listeners.at(-1)("SIGNED_IN", PLAYER);   // the switch: the account's instance is mounted now
    const account = t.get();
    assert.ok(guest.__ngDestroyed && account !== guest, "premise: the guest's instance is gone, the account's is live");
    if (hold) account._progressHeld = true;   // as the host's own hold does (`invalidate`): no instance is live
    if (order === "boot first") t.graph();
    await noteTaken(t);                       // the lock is granted: the destroyed guest's listener takes the note
    assert.equal(t.completed(), 1, "premise: the note was taken, and counted");
    if (order === "take first" && graph) t.graph();
    seen.taken = [t.address(), t.opened.map((o) => o.path)]; seen.account = account;
  }), late);
  return { t, seen };
}

for (const [later, go] of Object.entries(LATER)) test("18. " + later + ": the tab at the front door when the note is taken late gets the page at once, from the live instance, and no later boot opens it", async () => {
  const { t, seen } = await switched("/");
  assert.equal(seen.account.__ngDestroyed, undefined, "premise: the account's instance is live at the take");
  await t.inTab(async () => { await go(t); });
  assert.ok(t.get() !== seen.account, "premise: a later boot, a new instance");
  assert.deepEqual({ atTheTake: seen.taken, later: [t.address(), t.opened.length, t.completed()] },
    { atTheTake: ["/Positions/Mount/Top", ["/Positions/Mount/Top"]], later: ["/", 1, 1] }, "opened at once by the live instance; the later boot opens nothing");
});

for (const [later, go] of Object.entries(LATER)) test("19. " + later + ": a tab on a page when the note is taken late is never moved, and no later boot opens the page", async () => {
  const { t, seen } = await switched("/Positions/Side-Control/Top");
  assert.deepEqual(seen.taken, ["/Positions/Side-Control/Top", ["/Positions/Side-Control/Top", "/Positions/Side-Control/Top"]], "only its own address, as each boot reads it");
  await t.inTab(async () => { await go(t); });
  assert.deepEqual([t.address(), t.opened.map((o) => o.path).includes("/Positions/Mount/Top"), t.completed()], ["/", false, 1], "the later boot opens nothing");
});

for (const [later, go] of Object.entries(LATER)) test("20. " + later + ": taken before the live instance's graph is in (unit 14's order): opened by that instance's boot, once, and by no later one", async () => {
  const { t, seen } = await switched("/", { order: "take first" });
  assert.deepEqual(seen.taken, ["/Positions/Mount/Top", ["/Positions/Mount/Top"]], "its boot opens it");
  await t.inTab(async () => { await go(t); });
  assert.deepEqual([t.address(), t.opened.length, t.completed()], ["/", 1, 1], "the later boot opens nothing");
});

test("21. no live instance when the note is taken (the account's held): the page is dropped, and a later boot at the front door opens nothing", async () => {
  const { t, seen } = await switched("/", { hold: true });
  assert.deepEqual(seen.taken, ["/", []], "nothing opened under the hold");
  await t.inTab(async () => { t.get().destroy(); await t.boot(); t.graph(); });
  assert.ok(t.get() !== seen.account, "premise: a later boot, a new instance");
  assert.deepEqual([t.address(), t.opened, t.completed()], ["/", [], 1], "the later boot opens nothing");
});

for (const [later, go] of Object.entries(LATER)) test("22. " + later + " before the live instance's graph is in: the page goes with that instance, and the later boot opens nothing", async () => {
  const { t, seen } = await switched("/", { order: "take first", graph: false });
  assert.deepEqual(seen.taken, ["/", []], "premise: nothing opened yet (the account's graph is not in)");
  await t.inTab(async () => { await go(t); });
  assert.ok(seen.account.__ngDestroyed && t.get() !== seen.account, "premise: that instance is gone, a later boot is a new one");
  assert.deepEqual([t.address(), t.opened, t.completed()], ["/", [], 1], "the later boot opens nothing");
});

test("23. once in the same instance too: the page opened, the player back at the front door without a remount, the tab's return (a second SIGNED_IN) opens nothing", async () => {
  const t = await back("/Positions/Mount/Top");
  assert.deepEqual([t.address(), t.opened.length], ["/Positions/Mount/Top", 1], "premise: the page opened");
  const was = t.get();
  await t.inTab(async () => { globalThis.history.pushState({}, "", "/"); t.listeners.at(-1)("SIGNED_IN", PLAYER); was._openReturn(); });
  assert.ok(t.get() === was, "premise: the same instance");
  assert.deepEqual([t.address(), t.opened.length, t.completed()], ["/", 1, 1]);
});

test("24. the instance that takes the note is itself held (so none is live), its graph not yet in: the page is dropped, and its own boot opens nothing", async () => {
  const p = await pressed("/Positions/Mount/Top"), t = tab("/", { mem: p.mem });
  await t.inTab(async () => {
    await t.boot(); const a = t.get(); await a._initAuth();   // a guest tab born after the press, listening
    a._progressHeld = true;                                      // as the host's own hold does (`invalidate`)
    t.setIdentity(PLAYER); t.listeners.at(-1)("SIGNED_IN", PLAYER);
    for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r));
    assert.ok(t.get() === a && !a.__ngDestroyed, "premise: no switch while held; this instance took the note");
    assert.equal(t.completed(), 1, "premise: counted");
    t.graph();
  });
  assert.deepEqual([t.address(), t.opened], ["/", []]);
});

test("25. the lock granted 80 ms late, as on a busy machine: the note is waited for, not a length of time", async () => {
  const { seen } = await switched("/", { late: 80 });
  assert.deepEqual(seen.taken, ["/Positions/Mount/Top", ["/Positions/Mount/Top"]], "taken and opened, however late the lock");
});
