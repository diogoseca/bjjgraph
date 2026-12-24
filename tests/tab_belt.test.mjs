// THE BROWSER TAB WEARS THE PLAYER'S BELT (v1.424.0): neural/src/tab-belt.src.js, imported as the module it is, against a head of
// five icon links written as the site's (source/quartz/components/Head.tsx). The page's half, on the built app with a real sign-in
// and a page-to-page navigation, is e2e/journeys/tab-belt.spec.ts.
//
// NOT COVERED: what a browser paints in its tab from the link (no headless browser has a tab bar; looked at by hand in Chrome 145
// and Firefox 140, 24 Dec 2026), and Safari, which this project cannot run.
//
// MUTANTS (each applied to a copy of the source, this file run on it, red at the test named):
//   T1  the next belt never written (`next === worn` read as `worn`)            -> "a change of belt changes the icon"
//   T2  a guest's belt worn too (`account &&` dropped from `next`)              -> "a guest keeps the served icon"
//   T3  no wait for what is not known yet (the first `return` dropped)          -> "not known yet"
//   T4  no listener for the replaced head (`addEventListener` dropped)          -> "a replaced head"
//   T5  an older Safari dressed too (the `GestureEvent` line dropped)           -> "Safari before 26"
//   T6  white drawn as a belt of its own (`w.belt !== "white"` dropped)         -> "a change of belt changes the icon"
//   T7  the type left behind on the way back                                    -> "a change of belt changes the icon"
//   T8  an attribute left without its quotes in the drawing                     -> "the drawing"
//   T9  the first link alone changed: Firefox's fault of 24 Dec 2026             -> "a change of belt changes the icon"
//   T10 the dense screen's drawing never used (`small` always)                  -> "the drawing"
//   T11 the served head's order turned (Head.tsx, a PNG before /favicon.ico)     -> "one hand-over in the app"
//   T12 the changed links' `sizes` dropped, which Firefox needs on the largest   -> "a change of belt changes the icon"
//
// Run: node --test tests/tab_belt.test.mjs
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { NG_BELT_KNOT } from "../neural/src/belt-art.src.js";
import { ngBeltAvatarState } from "../neural/src/belt-avatar.src.js";

const SRC = process.env.TAB_BELT_SRC || new URL("../neural/src/tab-belt.src.js", import.meta.url).href;
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const IDS = ["white", "blue", "purple", "brown", "black"];
const COLORS = JSON.parse(read("neural/src/app.src.jsx").match(/const NG_BELT_ROW_COLORS = Object\.freeze\((\{[^}]+\})\)/)[1].replace(/(\w+):/g, '"$1":'));
const wears = (level) => ngBeltAvatarState({ level }, IDS, COLORS);
const SERVED = [
  { href: "/favicon.ico", sizes: "16x16 32x32 48x48" },
  ...[48, 96, 144].map((n) => ({ type: "image/png", sizes: `${n}x${n}`, href: `/static/icon-${n}.png` })),
  { type: "image/png", sizes: "256x256", href: "/static/icon.png" },
];
const drawn = (href) => decodeURIComponent(href.replace("data:image/svg+xml,", ""));

let copies = 0;
/** a page with the served head, its own copy of the module, and nothing worn yet; it stands in the globals until the next one */
async function page({ safari = false, urlPattern = true, dpr = 1 } = {}) {
  const heard = {};
  const link = (attrs) => {
    const a = new Map(Object.entries(attrs));
    return { isConnected: true, getAttribute: (k) => a.get(k) ?? null, setAttribute: (k, v) => a.set(k, String(v)), removeAttribute: (k) => a.delete(k), all: () => Object.fromEntries(a) };
  };
  const p = { links: SERVED.map(link), now: () => p.links.map((l) => l.all()), href: () => p.links[0].getAttribute("href") };
  globalThis.document = {
    querySelectorAll: (q) => (assert.equal(q, 'link[rel="icon"]'), p.links),
    addEventListener: (type, fn) => (heard[type] ||= new Set()).add(fn),
  };
  globalThis.window = { ...(safari ? { GestureEvent: class {} } : {}), ...(urlPattern ? { URLPattern: class {} } : {}) };
  globalThis.devicePixelRatio = dpr;
  p.navigate = () => { for (const l of p.links) l.isConnected = false; p.links = SERVED.map(link); for (const fn of heard.nav || []) fn(); };   // Quartz: the head's links as served again, then "nav"
  p.wear = (await import(SRC + "?copy=" + ++copies)).ngTabBelt;
  return p;
}
const ACCOUNT = { user: { name: "Player" }, _progressLoaded: true, _auth: () => ({ isAuthenticated: () => true }) };
const GUEST = { user: null, _progressLoaded: true, _auth: () => ({ isAuthenticated: () => false }) };

test("a change of belt changes the icon: each belt its own, and white is the head as served", async () => {
  const p = await page();
  p.wear(ACCOUNT, wears(0));
  assert.deepEqual(p.now(), SERVED, "a white belt: the served icon is one");
  const seen = new Set();
  for (const level of [5, 10, 15, 20]) {
    const w = wears(level);
    p.wear(ACCOUNT, w);
    const now = p.now(), href = now[0].href;
    assert.match(href, /^data:image\/svg\+xml,/, w.belt);
    assert.ok(drawn(href).includes(`.cl{fill:${w.color}}`), `${w.belt}: the cloth is the avatar's colour`);
    const dressed = { type: "image/svg+xml", href };
    assert.deepEqual(now, SERVED.map((l, i) => i % 4 ? l : { ...l, ...dressed }), `${w.belt}: the first and the largest wear it at their sizes, the ones between stay`);
    seen.add(href);
  }
  assert.equal(seen.size, 4, "four belts, four icons");
  p.wear(ACCOUNT, wears(0));
  assert.deepEqual(p.now(), SERVED, "back to white, back to the head as served");
});

test("a stripe changes nothing: at 16 px the colour alone can be read", async () => {
  const p = await page();
  p.wear(ACCOUNT, wears(5));
  const blue = p.href();
  for (const level of [6, 7, 8, 9]) { p.wear(ACCOUNT, wears(level)); assert.equal(p.href(), blue, `level ${level}`); }
});

test("a guest keeps the served icon, whatever belt the avatar wears; an account played offline wears its own", async () => {
  const p = await page();
  for (const level of [0, 7, 20]) { p.wear(GUEST, wears(level)); assert.deepEqual(p.now(), SERVED, `level ${level}`); }
  p.wear({ ...GUEST, _auth: () => null }, wears(7));
  assert.deepEqual(p.now(), SERVED, "a build with no accounts");
  p.wear({ ...GUEST, _progressLocalOnly: true, _auth: () => ({ isAuthenticated: () => true }) }, wears(7));
  assert.match(p.href(), /^data:/, "offline: the account's own record");
  p.wear(GUEST, wears(7));
  assert.deepEqual(p.now(), SERVED, "signed out: the head as served");
});

test("not known yet: the tab keeps what it shows, the served icon or the belt", async () => {
  const p = await page();
  const checking = { ...ACCOUNT, user: null }, loading = { ...ACCOUNT, _progressLoaded: false };
  for (const app of [checking, loading]) { p.wear(app, wears(7)); assert.deepEqual(p.now(), SERVED, "nothing before it is known"); }
  p.wear(ACCOUNT, wears(7));
  const blue = p.href();
  for (const app of [checking, loading]) { p.wear(app, wears(0)); assert.equal(p.href(), blue, "the app mounted again reads white for a moment"); }
});

test("a replaced head wears the belt again at once, and gives the served icon back", async () => {
  const p = await page();
  p.wear(ACCOUNT, wears(10));
  const purple = p.href();
  p.navigate();
  assert.equal(p.href(), purple);
  p.navigate(); p.navigate();
  p.wear(GUEST, wears(10));
  assert.deepEqual(p.now(), SERVED);
  p.navigate();
  assert.deepEqual(p.now(), SERVED, "nothing worn, nothing written");
  p.links = [];
  p.wear(ACCOUNT, wears(10));   // a head with no icon at all is no error
});

test("Safari before 26 is left alone: it takes neither SVG nor data addresses as icons", async () => {
  const old = await page({ safari: true, urlPattern: false });
  old.wear(ACCOUNT, wears(7));
  assert.deepEqual(old.now(), SERVED);
  for (const browser of [{ safari: true }, { urlPattern: false }]) {   // Safari 26; a Firefox or Chrome without URLPattern
    const p = await page(browser);
    p.wear(ACCOUNT, wears(7));
    assert.match(p.href(), /^data:/, JSON.stringify(browser));
  }
});

test("the drawing: the avatar's knot, well formed, every class of it styled, the rank bar on a dense screen alone", async () => {
  const { ngTabBeltSVG } = await import(SRC);
  const classes = new Set([...NG_BELT_KNOT.inner.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(" ")).filter((c) => !/^sp\d$/.test(c)));
  assert.ok(classes.size >= 6, "the knot's classes were found");
  for (const small of [true, false]) for (const belt of IDS.slice(1)) {
    const svg = ngTabBeltSVG(belt, COLORS[belt], small), style = svg.match(/<style>(.*?)<\/style>/)[1];
    for (const c of classes) assert.ok(new RegExp(`\\.${c}[,{]`).test(style), `.${c} is not styled: a swapped knot would draw it black`);
    assert.equal(/\.slv[^{}]*\{display:none/.test(style), small, `${belt}: the rank bar`);
    assert.ok(style.includes(`.slv{fill:${belt === "black" ? "#b3262d" : "#141418"}}`), `${belt}: the bar's colour, as belt-art.css has it`);
    assert.equal((svg.match(/x="-3\.6" width="7\.2"/g) || []).length, (NG_BELT_KNOT.inner.match(/x="-3\.1" width="6\.2"/g) || []).length, "the tails are widened, the bar with them");
    const r = spawnSync("python3", ["-c", "import sys,xml.dom.minidom as m; d=m.parseString(sys.stdin.read()); print(len(d.getElementsByTagName('use')))"], { input: svg, encoding: "utf8" });
    assert.equal(r.stdout.trim(), "1", `${belt}: not well-formed XML, which draws nothing at all: ${r.stderr.slice(-200)}`);
  }
  // one page at a time: each stands in the same globals
  const at = {};
  for (const dpr of [1, 1.25, 1.5, 2]) { const p = await page({ dpr }); p.wear(ACCOUNT, wears(7)); assert.match(p.href(), /^data:/); at[dpr] = p.href(); }
  assert.deepEqual([at[1.25] === at[1], at[2] === at[1.5], at[2] === at[1]], [true, true, false], "the 16 px drawing below 1.5, the 32 px one from there");
});

test("one hand-over in the app, and the served head names the tab's icon first and the largest last", () => {
  const app = read("neural/src/app.src.jsx"), calls = app.split("\n").filter((l) => /ngTabBelt\(/.test(l));
  assert.deepEqual(calls.map((l) => l.trim()), ["A?.ngTabBelt(this, w);"]);
  const paint = app.slice(app.indexOf("\n  _paintYou(v) {"), app.indexOf("\n  _mapPlayer()"));
  assert.ok(paint.includes(calls[0]), "from the avatars' own painter, with what they wear");
  const head = read("source/quartz/components/Head.tsx"), named = [...head.matchAll(/<link\s+rel="icon"[\s\S]*?\/>/g)].map((m) => m[0]);
  assert.match(named[0], /favicon\.ico/, "the tab's own sizes come first");
  const large = +named[named.length - 1].match(/sizes="(\d+)x\1"/)[1], others = head.match(/const ICON_SIZES = \[([^\]]+)\]/)[1].split(",").map(Number);
  assert.ok(large > Math.max(...others, 180), "the largest comes last, larger than the touch icon, or Firefox loads another");
});
