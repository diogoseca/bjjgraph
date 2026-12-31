// How an article's sections close (v1.438.0): neural/src/sections-look.src.js, bundled into the reader's later file.
//   1. nobody has chosen: today's sections, and nothing is stored   2. the three words of the address, each kept over a reload
//   3. the word leaves the address: the rest of it, its state and the number of entries stay   4. `auto` gives the choice back
//   5. any other word does nothing at all   6. the reader's file comes after the app has pushed another address: the word still counts, once
//   6b. the front page keeps its address and gives it back: a reload or a step back does not take the same word in over a later choice
//   6c. the front page left before the reader's file was there: the next page takes the word in, once, and only one opened afresh
//   6d. two tabs: a word left waiting in one does not beat a later choice in the other (whose word it is: tests/sections_account.test.mjs, 11 and 12)
//   7. a storage that refuses, forgets or is damaged   8. the switch   9. one module names the key, and git sees the file
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import * as S from "../neural/src/sections-look.src.js";
import { ngProgressCreateHost } from "../neural/src/progress-owner.src.js";

const { SectionsLook, NG_SECTIONS_KEY, NG_SECTIONS_LOOKS, NG_SECTIONS_WINNER } = S;
const SRC = new URL("../neural/src/", import.meta.url);

function memory(init = {}) {
  const rows = new Map(Object.entries(init));
  return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => { rows.set(k, String(v)); }, removeItem: (k) => { rows.delete(k); } };
}
// THE CLOCK: a step at every look, so that nothing here happens at the same moment
let clock = 1795500000000; Date.now = () => ++clock;
/** What a page does before it has a reader: the app's own first line, as it stands in the source, and its host's start as a guest. */
const FIRST = /^try \{ .*bjj_sections_asked.*$/m.exec(readFileSync(new URL("app.src.jsx", SRC), "utf8"))?.[0];
const notes = (store, href, type) => { assert.ok(FIRST, "the app notes the word as it starts"); new Function("location", "performance", "localStorage", FIRST)(new URL(href, "https://site.test"), { navigation: { type: ["navigate", "reload", "back_forward"].indexOf(type) } }, { set bjj_sections_asked(v) { store.setItem("bjj_sections_asked", String(v)); } }); };
const mounts = (store, app = {}) => { ngProgressCreateHost({ storage: store, mount() {}, resolveUser() {} }).bind(app, { owner: { kind: "guest" }, epoch: 0, blob: null }); return app; };
/** One browser: its storage, and pages opened on it one after the other. `opened`: the address the page was opened with, when the app has pushed another since.
 *  `starts`: a page left before the reader's file was there; `waited`: the page that `starts` began, its reader's file come at last. */
function browser(init) {
  const store = memory(init);
  return { store, get key() { return JSON.parse(store.getItem(NG_SECTIONS_KEY)); }, get asked() { return store.getItem("bjj_sections_asked"); },
    starts(href, type = "navigate") { notes(store, href, type); mounts(store); },
    page(href = "/Positions/Mount/Top", { opened = href, type = "navigate", localStorage = store, state = { ngNode: 3 }, settings = {}, waited = false } = {}) {
      if (!waited) notes(localStorage, opened, type);
      const at = (h) => new URL(h, "https://site.test").href, writes = [];
      const location = { get href() { return at(this.now); }, now: href };
      const win = { location, localStorage, performance: { getEntriesByType: (t) => t === "navigation" ? [{ name: at(opened), type }] : [] },
        history: { state, replaceState: (s, t, u) => { writes.push(["replace", s, u]); location.now = u; }, pushState: () => { writes.push(["push"]); } } };
      const app = mounts(localStorage, { settings, get(k, d) { return this.settings[k] ?? d; }, track() {} });
      return { win, app, writes, look: new SectionsLook(app, win) };
    } };
}

test("1. nobody has chosen: today's sections, and nothing is stored", () => {
  const b = browser(), p = b.page();
  assert.equal(p.look.look(), "original"); assert.equal(b.store.rows.size, 0); assert.deepEqual(p.writes, []);
});

test("2. each word of the address is taken in, and holds on the next page and after a reload", () => {
  assert.deepEqual(NG_SECTIONS_LOOKS, ["original", "accordion", "new"]);
  for (const word of NG_SECTIONS_LOOKS) {
    const b = browser(); assert.equal(b.page("/Positions/Mount/Top?sections=" + word).look.look(), word);
    assert.equal(b.page("/Submissions/Kimura/from-Mount").look.look(), word, "on another page"); assert.equal(b.key.w, word); assert.ok(b.key.t > 1.7e12, "with its time");
  }
  const b = browser(); b.page("/?sections=new"); b.page("/?sections=accordion"); assert.equal(b.page("/").look.look(), "accordion", "the later one counts");
});

test("3. the word leaves the address: the rest of it and its state stay, and no entry is added", () => {
  const b = browser(), p = b.page("/Positions/Mount/Top?a=1&sections=accordion&b=x%20y#key-principles");
  assert.deepEqual(p.writes, [["replace", { ngNode: 3 }, "/Positions/Mount/Top?a=1&b=x%20y#key-principles"]]);
  assert.deepEqual(browser().page("/Positions/Mount/Top?sections=new").writes, [["replace", { ngNode: 3 }, "/Positions/Mount/Top"]], "alone: no question mark is left");
});

test("4. `auto` gives the choice back, and is remembered as somebody's own word", () => {
  const b = browser(); b.page("/?sections=new"); const p = b.page("/?sections=auto");
  assert.equal(p.look.look(), "original"); assert.equal(b.key.w, "auto"); assert.equal(p.writes.length, 1); assert.equal(b.page("/").look.look(), "original");
});

test("5. any other word does nothing at all", () => {
  for (const word of ["", "today", "NEW", "accordion2", "constructor", "__proto__"]) {
    const b = browser(), p = b.page("/Positions/Mount/Top?sections=" + word);
    assert.equal(p.look.look(), "original", word); assert.equal(b.store.rows.size, 0, word); assert.deepEqual(p.writes, [], word);
  }
  const b = browser(); b.page("/?sections=new"); assert.equal(b.page("/?sections=nonsense").look.look(), "new", "a choice made before stays");
});

test("6. the reader's file comes after the app has pushed another address: the word still counts, once", () => {
  const b = browser(), p = b.page("/Positions/Mount/Top", { opened: "/?sections=accordion" });
  assert.equal(p.look.look(), "accordion"); assert.deepEqual(p.writes, [], "the address that stands now has no word to lose");
  p.look.choose("new"); const again = new SectionsLook(p.app, p.win);   // a sign-in mounts a second app in the same page
  assert.equal(again.look(), "new", "not taken in a second time over a later choice");
});

test("6b. a page that kept its address: the same word is not taken in a second time over a later choice", () => {
  for (const type of ["reload", "back_forward"]) {
    const b = browser(), again = (word) => b.page("/Positions/Mount/Top", { opened: "/?sections=" + word, type }); b.starts("/?sections=accordion"); again("accordion"); assert.equal(b.key.w, "accordion", type + ": a first time it counts");
    b.page("/").look.choose("new", "settings"); assert.equal(again("accordion").look.look(), "new", type); assert.deepEqual(b.page("/Positions/Mount/Top?sections=accordion", { type }).writes.length, 1, "the bar is cleared all the same"); assert.equal(b.key.w, "new");
    b.starts("/?sections=original"); assert.equal(again("original").look.look(), "original", "another word counts"); b.page("/").look.choose("new", "settings"); assert.equal(b.page("/?sections=original").look.look(), "original", "and the same one, opened afresh");
  }
});

test("6c. left before the reader's file was there: the next page takes the word in, once, and only one opened afresh", () => {
  const b = browser();
  b.starts("/Positions/Mount/Top?a=1"); assert.equal(b.asked, null, "an address without the word leaves nothing");
  b.starts("/?sections=new"); assert.ok(b.asked, "kept at once"); const p = b.page("/Positions/Mount/Top"); assert.equal(p.look.look(), "new"); assert.equal(b.asked, null, "and gone once it is taken in"); assert.deepEqual(p.writes, []);
  p.look.choose("original", "settings"); assert.equal(b.page("/").look.look(), "original", "once");
  b.starts("/?sections=new"); assert.equal(b.page("/").look.look(), "new", "opened afresh, the same word counts again"); b.page("/").look.choose("original", "settings");
  b.starts("/?sections=new"); assert.equal(b.page("/Positions/Mount/Top", { type: "back_forward" }).look.look(), "new", "also where the next page is a step back"); b.page("/").look.choose("original", "settings");
  for (const type of ["reload", "back_forward"]) { b.starts("/?sections=new", type); assert.equal(b.asked, null, "a reload or a step back is no new opening"); }
  b.starts("/?code=a1&sections=accordion&state=b2#access_token=c3"); assert.match(b.asked, /accordion/, "premise: noted"); assert.doesNotMatch(b.asked, /code|a1|state|b2|token|c3/, "the word, and nothing else of an address"); assert.equal(b.page("/").look.look(), "accordion"); b.page("/").look.choose("original", "settings");
  b.starts("/?sections=other"); assert.equal(b.page("/").look.look(), "original", "any other word does nothing"); assert.equal(b.asked, null);
});

test("6d. two tabs: a word left waiting in one counts from the moment it was opened, not from when it is read", () => {
  const b = browser(), one = b.page("/"); b.starts("/?sections=new"); one.look.choose("accordion", "settings");
  assert.equal(b.page("/Positions/Mount/Top").look.look(), "accordion", "a later choice in the other tab stands on that tab's next page");
  assert.equal(b.page("/Positions/Mount/Top", { opened: "/?sections=new", waited: true }).look.look(), "accordion", "and in the tab that waited"); assert.equal(b.page("/").look.look(), "accordion");
  const c = browser(); c.page("/").look.choose("accordion", "settings"); c.starts("/?sections=new"); assert.equal(c.page("/Positions/Mount/Top").look.look(), "new", "opened after the choice, it counts");
  const d = browser(), open = d.page("/"); notes(d.store, "/?sections=new", "navigate"); new SectionsLook(open.app, open.win);   // the other tab's page has only just begun
  assert.ok(d.asked, "a word nobody has yet is left where it is"); assert.equal(d.page("/", { opened: "/?sections=new", waited: true }).look.look(), "new", "for the page it came with");
});

test("7. a storage that refuses, forgets or is damaged", () => {
  const no = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } }, p = browser().page("/?sections=accordion", { localStorage: no });
  assert.equal(p.look.look(), "accordion", "the page that asked still gets it"); assert.equal(p.writes.length, 1);
  assert.equal(browser().page("/", { localStorage: no }).look.look(), "original");
  for (const [name, set] of [["forgets", () => {}], ["is full", () => { throw new Error("full"); }]]) {
    const st = { getItem: () => null, setItem: set, removeItem() {} }; assert.equal(browser().page("/?sections=accordion", { localStorage: st }).look.look(), "accordion", name + ": the page that asked still gets it"); assert.equal(browser().page("/", { localStorage: st }).look.look(), "original", name);
  }
  for (const raw of ["", "{", "null", "7", '"new"', "[]", '{"w":7}', '{"w":"today"}']) {
    const b = browser({ [NG_SECTIONS_KEY]: raw }); assert.equal(b.page("/").look.look(), "original", raw);
    assert.equal(b.page("/?sections=new").look.look(), "new", raw + ": and can be chosen over");
  }
});

test("8. the switch: while it says `today` nobody meets another look unasked, and a word still counts", () => {
  assert.equal(NG_SECTIONS_WINNER, "today");
  const at = (winner, href) => { const p = browser().page(href); return new SectionsLook(p.app, p.win, winner).look(); };
  assert.equal(at("new", "/"), "new"); assert.equal(at("today", "/"), "original"); assert.equal(at("new", "/?sections=original"), "original"); assert.equal(at("new", "/?sections=auto"), "new");
});

test("9. one module names the key, and git sees the file", () => {
  const files = readdirSync(SRC).filter((f) => /\.src\.jsx?$/.test(f)); assert.ok(files.length > 20, "the sources were read");
  assert.deepEqual(files.filter((f) => /bjj_sections\b/.test(readFileSync(new URL(f, SRC), "utf8"))), ["sections-look.src.js"]);
  let ignored = true; try { execFileSync("git", ["check-ignore", "-q", "neural/src/sections-look.src.js"], { cwd: new URL("..", import.meta.url) }); } catch (e) { ignored = e.status !== 1; }
  assert.equal(ignored, false);
});
