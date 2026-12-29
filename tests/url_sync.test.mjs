// THE ADDRESS BAR FOLLOWS THE NODE, FOR EVERY NODE (v1.212.6, OCURL1).
//
// THE DEFECT. `_syncUrl` pushed "/" + node id. One id, `Transitions/100%-Sweep`, carries a "%", and
// two things went wrong at once:
//   1. The pushed address kept a raw "%", and `_pushUrl` compared `decodeURI(location.pathname)`,
//      which THROWS on it ("URI malformed"). The exception was swallowed as "history unavailable".
//      So after visiting 100% Sweep every later push threw, and the address bar froze until a
//      reload, with no trace.
//   2. The page Quartz builds for that node is /Transitions/100-percent-Sweep (path.ts `sluggify`
//      writes "%" as "-percent"), so even an encoded "%25" form names a page that does not exist,
//      and an arrival on the real page resolved to nothing.
// THE FIX. `_pageSlug` maps an id to its page path with Quartz's own rule. `_idIndex` indexes the page
// spelling too. `_decodePath` is the one decoder for every path reader, and it never throws. A URL
// failure is a counted `url_fault` beat, not a silent catch.
//
// MUTANTS (each turns this file red; measured at v1.212.6):
//   - _pushUrl back on decodeURI(location.pathname): test 3 (the freeze, once a raw "%" is in the
//     address; the app no longer pushes one, so test 1 cannot see this mutant);
//   - _pageSlug as the identity: tests 1 and 2 (the address is not the page);
//   - no page-slug aliases in _idIndex: tests 1 and 2 (the real page resolves to nothing);
//   - _urlFault as a no-op: test 3 (the fault is silent again).
//   Test 4 guards the OTHER drift, path.ts changing under _pageSlug; it reads both sources.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const SRC = read("neural/src/app.src.jsx");
const Component = new Function("DCLogic", "React", knowledgeSource + "\n" + SRC + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });
const wire = JSON.parse(read("source/quartz/static/neural/graph-data.json"));

/** A browser-faithful address bar: the WHATWG URL parser keeps an invalid "%" escape raw, exactly as
 *  Chromium's location.pathname does, which is what made decodeURI throw. */
function browser(start = "/") {
  let url = new URL(start, "https://bjjgraph.test");
  const location = { get href() { return url.href; }, get pathname() { return url.pathname; }, get search() { return url.search; }, get origin() { return url.origin; } };
  const history = { state: null, pushes: 0,
    pushState(state, _t, u) { this.state = state; this.pushes++; url = new URL(u, url); },
    replaceState(state, _t, u) { this.state = state; url = new URL(u, url); } };
  globalThis.window ??= {};   // a browser has one, and the writer asks it for the statistics library (v1.430.16)
  globalThis.location = location; globalThis.history = history; globalThis.document = { title: "Initial title" };
  return { location, history, go: (p) => { url = new URL(p, url); } };
}

function app() {
  const a = Object.create(Component.prototype);
  a.settings = {}; a.beats = []; a.get = (_k, d) => d; a.set = a.track = a._saveProgress = () => {};
  a.ingest(structuredClone(wire));
  return a;
}
const faults = (a) => a.beats.filter((b) => b.beat === "url_fault");

test("100% Sweep: its address is its built page, the address resolves back, and the NEXT push still lands", () => {
  const b = browser("/Positions/Mount");
  const a = app();
  const sweep = a.nodes.find((n) => n.t === "100% Sweep" && n.rep);
  assert.ok(sweep && sweep.id.includes("%"), "the corpus still has a node whose id carries %");
  a._syncUrl(sweep.idx);
  assert.equal(b.location.pathname, "/Transitions/100-percent-Sweep", "the page Quartz builds for it");
  assert.equal(a._nodeAndRoleForPath(b.location.pathname).idx, sweep.idx, "and it resolves back to the node");
  assert.equal(a._nodeAndRoleForPath("/Transitions/100-percent-Sweep/Defender").idx, sweep.pi, "its Defender page resolves to the partner");
  const next = a.nodes.find((n) => n.t === "Knee Slice Pass" && n.rep);
  a._syncUrl(next.idx);
  assert.equal(b.location.pathname, "/Transitions/Knee-Slice-Pass", "the address bar did not freeze");
  assert.equal(faults(a).length, 0, "and nothing failed");
});

test("every node's address resolves back to that node; every id that needs encoding is swept", () => {
  const b = browser("/Positions/Mount");
  const a = app();
  // characters outside RFC 3986's unreserved set, in any segment: the ids a URL treats with care
  const needs = a.nodes.filter((n) => n.id && /[^A-Za-z0-9\-._~\/]/.test(n.id));
  assert.ok(needs.length >= 6, `${needs.length} node seats carry such a character (today: 3 ids, two apostrophes and one %, on both seats)`);
  let swept = 0;
  for (const n of a.nodes) {
    if (!n.id) continue;
    a._syncUrl(n.idx);
    const back = a._nodeAndRoleForPath(b.location.pathname);
    const want = n.idx;
    // a hub page names the rep; the app may canonicalise a control alias to its submission state
    const canon = a.canonicalState(want, n.role);
    assert.ok(back.idx === want || back.idx === canon, `${n.id}: ${b.location.pathname} resolved to ${back.idx}, not ${want}`);
    swept++;
  }
  for (const n of needs) {
    browser("/Positions/Mount");
    a._syncUrl(n.idx);
    assert.notEqual(globalThis.location.pathname, "/Positions/Mount", `${n.id}: the push landed`);
    assert.equal(a._decodePath(globalThis.location.pathname), a._pageSlug(n.id), `${n.id}: the address is its page path`);
  }
  assert.equal(faults(a).length, 0, "no URL fault anywhere in the sweep");
  console.log(`# url sweep: ${swept} nodes round-tripped; ${needs.length} ids needing encoding: ${needs.map((n) => n.id).join(", ")}`);
});

test("a raw % already in the address: decoding never throws, the next push lands, and the fault is COUNTED", () => {
  const b = browser("/Transitions/100%-Sweep");   // an old link, a typed address, the pre-fix app's own push
  const a = app();
  const sweep = a.nodes.find((n) => n.t === "100% Sweep" && n.rep);
  assert.equal(a._nodeAndRoleForPath(b.location.pathname).idx, sweep.idx, "the raw spelling still resolves (lenient decode)");
  const next = a.nodes.find((n) => n.t === "Knee Slice Pass" && n.rep);
  a._syncUrl(next.idx);
  assert.equal(b.location.pathname, "/Transitions/Knee-Slice-Pass", "the push landed instead of freezing");
  const f = faults(a);
  assert.ok(f.length >= 1, "the malformed address is a named, counted beat, not a silent catch");
  assert.equal(f[0].kind, "decode");
  assert.equal(f[f.length - 1].n, a._urlFaults, "the beat carries the running count");
});

test("_pageSlug applies exactly Quartz's sluggify replacements (source/quartz/util/path.ts)", () => {
  const ts = read("source/quartz/util/path.ts");
  const fn = ts.slice(ts.indexOf("function sluggify("), ts.indexOf("function sluggify(") + 800);
  const pairs = (src) => [...src.matchAll(/\.replace\((\/(?:\\.|[^/])+\/g), "([^"]*)"\)/g)].map((m) => m[1] + " -> " + m[2]);
  const quartz = pairs(fn);
  const app_ = pairs(SRC.slice(SRC.indexOf("  _pageSlug(id) {"), SRC.indexOf("  _pageSlug(id) {") + 400));
  assert.ok(quartz.length >= 5, `read ${quartz.length} replacements from path.ts`);
  assert.deepEqual(app_, quartz, "a drift between the two is an address that 404s on reload");
});

test("VIDEO1: every position member navigates to its role page without changing site identity", () => {
  const a = app(), b = browser();
  const positions = a.nodes.filter(n => n.ty === "positions" && n.role);
  assert.ok(positions.length > 200, "a real corpus of both position halves was inspected");
  for (const n of positions) {
    const identity = { id: n.id, ordinal: n.o, site: a.siteIdOf(n.id) };
    a._syncUrl(n.idx);
    const side = n.role === "top" ? "Top" : "Bottom";
    assert.equal(b.location.pathname, "/" + a._pageSlug(identity.site) + "/" + side, `${n.id}: URL names the selected role`);
    const back = a._nodeAndRoleForPath(b.location.pathname);
    assert.equal(back.idx, a.canonicalState(n.idx, n.role), `${n.id}: URL focuses the same role member`);
    assert.equal(back.role, n.role);
    assert.deepEqual({ id: n.id, ordinal: n.o, site: a.siteIdOf(n.id) }, identity, "navigation preserves list/share identity");
  }
  assert.equal(faults(a).length, 0);
  console.log(`# VIDEO1 position role URLs asserted: ${positions.length}`);
});

test("VIDEO2: title is published before history observers, including same-path refresh and replace", () => {
  const b = browser("/Positions/Mount"), a = app(), observed = [];
  b.history.state = { retained: 7 };
  for (const method of ["pushState", "replaceState"]) {
    const original = b.history[method];
    b.history[method] = function (...args) { observed.push(document.title); return original.apply(this, args); };
  }
  a._pushUrl("/Positions/Half-Guard/Bottom", { ngNode: "bottom" });
  assert.equal(document.title, "Half Guard Bottom | BJJ Position Guide | BJJ Graph");
  assert.deepEqual(observed, [document.title]);
  assert.equal(b.history.state.retained, 7);
  document.title = "stale";
  a._pushUrl("/Positions/Half-Guard/Bottom", { ngNode: "bottom" });
  assert.equal(document.title, observed[0]);
  assert.equal(observed.length, 1, "same path repairs title without another history entry");
  a._writeUrl("/Transitions/100-percent-Sweep/Defender#execution", { ngReading: true }, true);
  assert.equal(document.title, "100% Sweep Defender | BJJ Defense Guide | BJJ Graph");
  assert.equal(observed[1], document.title);
  assert.equal(b.history.pushes, 1);
});

test("VIDEO2: an unknown reader page waits for its head title; a late cache record cannot rename another route", () => {
  const b = browser("/Positions/Mount"), a = app();
  a._writeUrl();
  a._reader = { cache: new Map() };
  assert.equal(a._writeUrl("/Submissions/Armbar", { ngReading: true }), false);
  assert.equal(b.location.pathname, "/Positions/Mount");
  assert.equal(document.title, "Mount | BJJ Position Guide | BJJ Graph");
  a._reader.cache.set("/Submissions/Armbar", { tab: "Armbar family: authored title" });
  assert.equal(a._writeUrl("/Submissions/Armbar", { ngReading: true }), true);
  assert.equal(document.title, "Armbar family: authored title");
  a._pushUrl("/Positions/Half-Guard/Top", { ngNode: "half" });
  a._writeUrl();
  assert.equal(document.title, "Half Guard Top | BJJ Position Guide | BJJ Graph");
});

// BGCLOSE (v1.294.0): the root is a page the app knows the title of now (`NG_SITE_TITLE`: a press on the bare map closes a
// page and writes the root's address with the site's own title). This test restored the root with the title the session
// had OBSERVED there, and used a made-up one ("BJJ Graph — home") to show the observed title is what is written where the
// app has none. At the root the app's own title wins now, as it always did on every page it knows (the last assertion
// here): so the observed title is the site's, as a browser at the root observes it, and a stale one is corrected.
// BGCLOSE-R1 (F1; the reader of PR #446): THE OBSERVED TITLE IS STILL THE ONLY ONE FOR A PAGE THE APP CANNOT NAME, and Practice's
// way back uses it (`_exitStudyTo`: `_writeUrl(origin.path, {}, true, origin.title)`); without it that replace is refused (`if
// (!title && state) return false`). This comment once sent the reader to "the VIDEO2 test above" for it; that test never passes an
// observed title. The second case below is that guard: mutant U1 (`_writeUrl` without `|| priorTitle`) is red there.
test("P1-E: Back can restore an already observed root URL and title through the shared writer", () => {
  const SITE = "BJJ Graph - Free BJJ Study App and Technique Map";
  const b = browser("/?origin=practice"), a = app();
  const origin = { path: location.href, title: SITE };
  a._pushUrl("/Positions/Mount/Top", {});
  assert.equal(a._writeUrl(origin.path, {}, true, origin.title), true);
  assert.equal(location.pathname, "/");
  assert.equal(location.search, "?origin=practice");
  assert.equal(document.title, origin.title);
  a._pushUrl("/Positions/Mount/Top", {});
  assert.equal(a._writeUrl(origin.path, {}, true, "a stale title"), true);
  assert.equal(document.title, SITE, "the root keeps the site's own title, whatever was observed (BGCLOSE)");
  // a page the app has no title for (a family page, not in the reader's cache): the observed title is what is written
  a._pushUrl("/Positions/Mount/Top", {});
  const family = { path: new URL("/Submissions/Americana?origin=practice", location.href).href, title: "Americana | BJJ Submission Family | BJJ Graph" };
  assert.equal(a._pageTitle(family.path), null, "premise: the app has no title of its own for it");
  assert.equal(a._writeUrl(family.path, {}, true, family.title), true, "the replace is made with the observed title");
  assert.equal(location.pathname, "/Submissions/Americana");
  assert.equal(document.title, family.title, "and the observed title is the one written");
  a._writeUrl("/Positions/Mount/Bottom", {}, true, origin.title);
  assert.equal(document.title, "Mount Bottom | BJJ Position Guide | BJJ Graph", "a known page keeps its canonical title");
});

test("VIDEO2: failed history writes roll back the title and count the fault; /l/ keeps its preview title", () => {
  const b = browser("/Positions/Mount"), a = app();
  a._writeUrl();
  b.history.pushState = () => { throw new Error("history unavailable"); };
  a._pushUrl("/Positions/Half-Guard/Top", { ngNode: "half" });
  assert.equal(document.title, "Mount | BJJ Position Guide | BJJ Graph");
  assert.equal(faults(a).length, 1);
  b.go("/l/shared-class"); document.title = "Coach's shared class";
  a._syncUrl(a.nodes.find(n => n.id === "Positions/Half-Guard").idx);
  assert.equal(b.location.pathname, "/l/shared-class");
  assert.equal(document.title, "Coach's shared class");
  assert.equal(faults(a).length, 1);
  console.log("# VIDEO2 title writer: history order, same-path, replace, absent/late HTML, rollback and share asserted");
});
