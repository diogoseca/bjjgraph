// How an article's sections close (v1.438.0): neural/src/sections-look.src.js, bundled into the reader's later file.
//   1. nobody has chosen: today's sections, and nothing is stored   2. the three words of the address, each kept over a reload
//   3. the word leaves the address: the rest of it, its state and the number of entries stay   4. `auto` gives the choice back
//   5. any other word does nothing at all   6. the reader's file comes after the app has pushed another address: the word still counts, once
//   6b. the front page keeps its address and gives it back: a reload or a step back does not take the same word in over a later choice
//   6c. the front page left before the reader's file was there: the next page takes the word in, once, and only one opened afresh
//   7. a storage that refuses, forgets or is damaged   8. the switch   9. one module names the key, and git sees the file
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import * as S from "../neural/src/sections-look.src.js";

const { SectionsLook, NG_SECTIONS_KEY, NG_SECTIONS_LOOKS, NG_SECTIONS_WINNER } = S;
const SRC = new URL("../neural/src/", import.meta.url);

function memory(init = {}) {
  const rows = new Map(Object.entries(init));
  return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => { rows.set(k, String(v)); }, removeItem: (k) => { rows.delete(k); } };
}
/** One browser: its storage, and pages opened on it one after the other. `opened`: the address the page was opened with, when the app has pushed another since. */
function browser(init) {
  const store = memory(init);
  return { store, get key() { return JSON.parse(store.getItem(NG_SECTIONS_KEY)); },
    page(href = "/Positions/Mount/Top", { opened = href, type = "navigate", localStorage = store, state = { ngNode: 3 }, settings = {} } = {}) {
      const at = (h) => new URL(h, "https://site.test").href, writes = [];
      const location = { get href() { return at(this.now); }, now: href };
      const win = { location, localStorage, performance: { getEntriesByType: (t) => t === "navigation" ? [{ name: at(opened), type }] : [] },
        history: { state, replaceState: (s, t, u) => { writes.push(["replace", s, u]); location.now = u; }, pushState: () => { writes.push(["push"]); } } };
      const app = { settings, get(k, d) { return this.settings[k] ?? d; }, track() {} };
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
    const b = browser(), again = () => b.page("/Positions/Mount/Top", { opened: "/?sections=accordion", type }); again(); assert.equal(b.key.w, "accordion", type + ": a first time it counts");
    b.page("/").look.choose("new", "settings"); assert.equal(again().look.look(), "new", type); assert.deepEqual(b.page("/Positions/Mount/Top?sections=accordion", { type }).writes.length, 1, "the bar is cleared all the same"); assert.equal(b.key.w, "new");
    assert.equal(b.page("/Positions/Mount/Top", { opened: "/?sections=original", type }).look.look(), "original", "another word counts"); b.page("/").look.choose("new", "settings"); assert.equal(b.page("/?sections=original").look.look(), "original", "and the same one, opened afresh");
  }
});

test("6c. left before the reader's file was there: the next page takes the word in, once, and only one opened afresh", () => {
  const line = /^try \{ .*bjj_sections_asked.*$/m.exec(readFileSync(new URL("app.src.jsx", SRC), "utf8")); assert.ok(line, "the app notes the word as it starts");
  const starts = (b, href, type = 0) => { const s = { set bjj_sections_asked(v) { b.store.setItem("bjj_sections_asked", String(v)); } }, at = new URL(href, "https://site.test"); new Function("location", "performance", "localStorage", line[0])(at, { navigation: { type } }, s); };
  const b = browser(), asked = () => b.store.getItem("bjj_sections_asked");
  starts(b, "/Positions/Mount/Top?a=1"); assert.equal(asked(), null, "an address without the word leaves nothing");
  starts(b, "/?sections=new"); assert.ok(asked(), "kept at once"); const p = b.page("/Positions/Mount/Top"); assert.equal(p.look.look(), "new"); assert.equal(asked(), null, "and gone once it is taken in"); assert.deepEqual(p.writes, []);
  p.look.choose("original", "settings"); assert.equal(b.page("/").look.look(), "original", "once");
  starts(b, "/?sections=new"); assert.equal(b.page("/").look.look(), "new", "opened afresh, the same word counts again"); b.page("/").look.choose("original", "settings");
  starts(b, "/?sections=new"); assert.equal(b.page("/Positions/Mount/Top", { type: "back_forward" }).look.look(), "new", "also where the next page is a step back"); b.page("/").look.choose("original", "settings");
  for (const type of [1, 2]) { starts(b, "/?sections=new", type); assert.equal(asked(), null, "a reload or a step back is no new opening"); }
  starts(b, "/?code=a1&sections=accordion&state=b2#access_token=c3"); assert.equal(asked(), "&sections=accordion", "the word alone, nothing else of an address"); assert.equal(b.page("/").look.look(), "accordion"); b.page("/").look.choose("original", "settings");
  starts(b, "/?sections=other"); assert.equal(b.page("/").look.look(), "original", "any other word does nothing"); assert.equal(asked(), null);
});

test("7. a storage that refuses, forgets or is damaged", () => {
  const no = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); } }, p = browser().page("/?sections=accordion", { localStorage: no });
  assert.equal(p.look.look(), "accordion", "the page that asked still gets it"); assert.equal(p.writes.length, 1);
  assert.equal(browser().page("/", { localStorage: no }).look.look(), "original");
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
