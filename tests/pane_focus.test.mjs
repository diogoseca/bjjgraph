// A FILE THAT LANDS LATE BUILDS THE DRAWER'S LIST FROM NOTHING, AND THE FOCUS STAYS ON ITS BUTTON (`_afterPress`, `_keepsFocus` in app.src.jsx).
// The real methods on a small list of buttons. The real files, the real drawer and a real focus are e2e/journeys/list-door.spec.ts 16 and 18.
// MUTANTS, each red at its own words: no focus given back; the first copy instead of the same one; the first data- attribute alone; no look at
// where the focus is by then; no look at whether the old button is still there; what a press held back run as it is; a value not escaped.
// Run: node --test tests/pane_focus.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const method = (name) => { const at = src.indexOf(`\n  ${name}(`); assert.ok(at > 0, name); return src.slice(at + 1, src.indexOf("\n  }\n", at) + 4); };
const Drawer = new Function(`return class { ${method("_afterPress")}\n${method("_keepsFocus")} }`)();

/** a list of buttons, each given by its attributes; `build` replaces them all, as `renderExplorer` does */
function drawer(rows, { hover = false } = {}) {
  const body = { name: "body" }, leave = [], doc = { body, activeElement: body };
  const button = (attrs) => ({ attrs, isConnected: true, attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })), focus(o) { assert.deepEqual(o, { preventScroll: true }, "nothing scrolls"); doc.activeElement = this; } });
  const list = { now: [], contains: (e) => list.now.includes(e), matches: () => hover, addEventListener: (_, f) => leave.push(f),
    querySelectorAll(sel) { const want = [...sel.matchAll(/\[([\w-]+)="((?:[^"\\]|\\.)*)"\]/g)].map((m) => [m[1], m[2].replace(/\\(.)/g, "$1")]); assert.ok(want.length, "a selector that says something"); return list.now.filter((b) => want.every(([k, v]) => b.attrs[k] === v)); } };
  const build = (next) => { for (const b of list.now) { b.isConnected = false; if (doc.activeElement === b) doc.activeElement = body; } list.now = next.map(button); };
  build(rows); globalThis.document = doc; globalThis.CSS = { escape: (s) => s.replace(/["\\]/g, "\\$&") };
  const app = new Drawer(); app.explorerListRef = { current: list }; app._paneHoverTouch = !hover;
  return { app, doc, body, list, build, leave: () => { hover = false; leave.splice(0).forEach((f) => f()); } };
}
const SAVE = { type: "button", "data-shared-save": 'A"b' }, NO = { "data-shared-dismiss": "1" }, STAR = (id, on = "explore") => ({ "data-list-surface": on, "data-list-add": id }), PLAIN = { type: "button" };

test("the button that had the focus has it again, in its new copy: by all its data- attributes, and its place among several the same", () => {
  for (const [what, rows, at, next, to] of [
    ["Save, with a row more above it", [SAVE, NO], 0, [PLAIN, SAVE, NO], 1],
    ["one star of many", [STAR("a"), STAR("b")], 1, [STAR("a"), STAR("b")], 1],
    ["a star, with another one new above it", [STAR("b")], 0, [STAR("a"), STAR("b")], 1],
    ["the second of two the same", [STAR("a"), NO, STAR("a")], 2, [STAR("a"), NO, STAR("a")], 2],
  ]) { const d = drawer(rows); d.doc.activeElement = d.list.now[at]; d.app._afterPress(() => d.build(next)); assert.equal(d.list.now.indexOf(d.doc.activeElement), to, what); }
});
test("none is given to a button that is gone or that nothing names, nor where the focus was elsewhere, or has been set since", () => {
  { const d = drawer([SAVE, NO]); d.doc.activeElement = d.list.now[0]; d.app._afterPress(() => d.build([NO])); assert.equal(d.doc.activeElement, d.body, "its button is gone"); }
  { const d = drawer([PLAIN, NO]); d.doc.activeElement = d.list.now[0]; d.app._afterPress(() => d.build([PLAIN, NO])); assert.equal(d.doc.activeElement, d.body, "nothing names it"); }
  { const d = drawer([SAVE]), box = { name: "the search" }; d.doc.activeElement = box; d.app._afterPress(() => d.build([SAVE])); assert.equal(d.doc.activeElement, box, "the focus was in the search"); }
  { const d = drawer([SAVE, NO]); d.doc.activeElement = d.list.now[0]; d.app._afterPress(() => { d.build([SAVE, NO]); d.doc.activeElement = d.list.now[1]; }); assert.equal(d.list.now.indexOf(d.doc.activeElement), 1, "the job has set it itself"); }
  { const d = drawer([SAVE]), was = d.list.now[0]; d.doc.activeElement = was; d.app._afterPress(() => { d.doc.activeElement = d.body; }); assert.equal(d.doc.activeElement, d.body, "nothing was built: a focus that was let go stays so"); }
  { const d = drawer([SAVE]); d.app.explorerListRef = null; let ran = 0; d.app._afterPress(() => ran++); assert.equal(ran, 1, "no drawer: the job runs"); }
});
test("a rebuild held back by a press or by a mouse on the list is the same when it runs", () => {
  // (the press gives the button the focus after the file has landed, and the release runs what is owed as it was pushed)
  { const d = drawer([SAVE, NO]), was = d.list.now[0]; d.app._panePress = true; d.app._afterPress(() => d.build([SAVE, NO])); assert.equal(was.isConnected && d.app._paneOwed.length, 1, "owed while the press lasts");
    d.doc.activeElement = was; d.app._panePress = false; for (const job of d.app._paneOwed) job(); assert.ok(d.doc.activeElement === d.list.now[0] && d.list.now[0] !== was, "the press is over: built, and the new copy has the focus"); }
  { const d = drawer([SAVE, NO], { hover: true }), was = d.list.now[0]; d.doc.activeElement = was; d.app._afterPress(() => d.build([SAVE, NO])); assert.equal(d.doc.activeElement, was, "a mouse on the list holds it"); d.leave(); assert.ok(d.doc.activeElement === d.list.now[0] && d.list.now[0] !== was, "it leaves: built, and the new copy has the focus"); }
});
