// A PAGE OPENED INSIDE THE APP IS A PAGE VIEW (v1.430.16). The library sends one page view on a full load (posthog-js 1.447.12,
// `_captureInitialPageview`: the site's init leaves `capture_pageview` at its default, which does not watch the history), so an
// article opened from the search, the map, a link or the drawer was none. The app's one writer of addresses says it now
// (`_writeUrl`, app.src.jsx), after the new address and title stand: the library reads both off the document as it captures.
// The real methods over a fake history; the ways in, by a player's own presses, are e2e/journeys/page-views.spec.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const source = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const Component = new Function("DCLogic", "React", knowledgeSource + "\n" + source + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });
const task = () => new Promise((r) => setTimeout(r, 0));

function app(posthog) {
  const views = [], writes = [];
  const at = (href) => { const u = new URL(href, "https://example.test"); globalThis.location = { href: u.href, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash }; };
  const write = (kind) => (state, _title, url) => { writes.push([kind, url && String(url)]); globalThis.history.state = state; if (url) at(url); };
  at("/Positions/Mount/Top");
  globalThis.history = { state: {}, pushState: write("push"), replaceState: write("replace") };
  globalThis.document = { title: "Mount Top" };
  // as the library does it: the address and the title are the document's at the moment of the call
  const lib = { __loaded: true, capture: (name) => { if (name === "$pageview") views.push([location.pathname, document.title]); } };
  globalThis.window = { NG_APP_VERSION: "1.2.3", posthog: posthog === undefined ? lib : posthog };
  const a = Object.create(Component.prototype);
  a.nodes = [
    { id: "Positions/Mount", t: "Mount Top", ty: "positions", role: "top", pi: 1 },
    { id: "Positions/Mount/Bottom", t: "Mount Bottom", ty: "positions", role: "bottom", pi: 0 },
    { id: "Positions/Guard", t: "Guard Top", ty: "positions", role: "top", pi: -1 },
    { id: "Transitions/Sweep", t: "Sweep", ty: "transitions", role: "attacker", fromRole: "bottom", pi: -1 },
  ].map((n, idx) => ({ ...n, idx }));
  a._idIndex = new Map(a.nodes.map((n) => [n.id, n.idx]));
  a.adj = [[], [], [], []]; a.focusIdx = 0; a.playerRole = "top"; a._giMode = "gi"; a.rsAllows = () => true;
  a._pageTitle = (path) => "title of " + new URL(path, location.href).pathname;
  return { a, lib, views, writes };
}

test("an article opened on purpose is one page view, with its own address and title", () => {
  const { a, views } = app();
  a._writeUrl(new URL("https://example.test/Transitions/Sweep/Attacker"), { ngReading: true });
  assert.deepEqual(views, [["/Transitions/Sweep/Attacker", "title of /Transitions/Sweep/Attacker"]]);
});

test("a principle or a system opened in the drawer is one, and nothing more when it is drawn again", () => {
  const { a, views } = app();
  a._pushUrl("/Systems/Guard-System", { ngPage: "Systems/Guard-System" });
  a._pushUrl("/Systems/Guard-System", { ngPage: "Systems/Guard-System" });
  assert.deepEqual(views.map(([p]) => p), ["/Systems/Guard-System"]);
});

test("a place pressed on the map is one: the press says it is a choice, the address follows in the same step", async () => {
  const { a, views } = app();
  a._trackExplore(2, "graph"); a._syncUrl(2);
  assert.deepEqual(views.map(([p]) => p), ["/Positions/Guard/Top"]);
  await task(); a._syncUrl(1);
  assert.equal(views.length, 1, "the next address the roll writes is not the player's");
});

test("a press that writes no address leaves nothing behind for the roll's next one", async () => {
  const { a, views, writes } = app();
  a._trackExplore(0, "graph"); a._syncUrl(0);   // the place already open
  assert.equal(writes.length, 0, "premise: the same address is not written again");
  await task(); a._syncUrl(2);
  assert.deepEqual([views.length, writes.length], [0, 1]);
});

test("the addresses a roll writes itself are none, pushed or replaced", () => {
  const { a, views, writes } = app();
  a._syncUrl(2); a._syncUrl(1, true); a._syncUrl(3, true);
  a._writeUrl("/Positions/Guard/Top", {}, true);   // practice puts the place it left back (`_exitStudyTo`)
  assert.deepEqual([views.length, writes.map(([k]) => k)], [0, ["push", "replace", "replace", "replace"]]);
});

test("the page opened again where it stands is none, a part of it either, and the closed map is no page", () => {
  const { a, views, writes } = app();
  a._writeUrl(new URL("https://example.test/Positions/Mount/Top"), { ngReading: true });
  a._writeUrl(new URL("https://example.test/Positions/Mount/Top#overview"), { ngReading: true });
  a._writeUrl("/Positions/Mount/Top#key-principles", { ngReading: true }, true);
  a._pushUrl("/", { ngMap: true });
  assert.deepEqual([views.length, writes.length], [0, 4]);
});

test("a library still on its way gets none from us: its own first page view, when it lands, is of the page open then", () => {
  const { a, views, writes } = app({ capture: (...x) => views.push(x) });
  a._writeUrl(new URL("https://example.test/Positions/Guard/Top"), { ngReading: true });
  assert.deepEqual([views.length, writes.length], [0, 1]);
});

test("no library, a visitor who opted out, one that throws: nothing is sent, nothing thrown, the address is written", () => {
  const sent = [], capture = (...x) => sent.push(x);
  for (const lib of [null, { __loaded: true, capture, has_opted_out_capturing: () => true }, { __loaded: true, capture() { throw Error("blocked"); } }]) {
    const { a, writes } = app(lib);
    assert.equal(a._writeUrl(new URL("https://example.test/Positions/Guard/Top"), { ngReading: true }), true);
    assert.deepEqual([writes.length, document.title], [1, "title of /Positions/Guard/Top"]);
  }
  assert.equal(sent.length, 0);
});
