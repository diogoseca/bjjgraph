// The space above the moves, a test of two (v1.432.0): neural/src/fold.src.js, joined to the app's own file, and what the app and the
// reader ask of it. The app is the real class where it matters (`rng`, `track`, `_fold`, `_readerBand`).
//   1. equal shares, and drawn once per device   2. whom it never draws   3. the group is known before the page's first frame, and before
//   anything of the visit is stored   4. a storage that refuses or forgets, and a damaged value   5. a group shown by its address
//   6. the map's share: 514 of 800 px on a computer, 346 of 631 on a phone, and today's page wherever the group has no say
//   7. the numbers of the pick stand in one table   8. independent of the introduction's draw
// What the reader does with it, and the one event: e2e/journeys/fold.spec.ts. Mutants: tests/artifacts/fold_mutants.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NG_FOLD, ngFoldGroup } from "../neural/src/fold.src.js";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const rd = (p) => readFileSync(new URL("../neural/src/" + p, import.meta.url), "utf8"), app = rd("app.src.jsx");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${rd("fold.src.js").replace(/^export (const|function) /gm, "$1 ")}\n${app}\nreturn Component;`)(class {}, { createRef: () => ({ current: null }) });
const ARTICLE = "/Positions/Side-Control/Top";
/** A device's storage, as the browser's own: its keys are its enumerable properties. */
function device(init = {}, { refuse, forget } = {}) {
  const s = Object.assign(Object.create({ getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; }, setItem(k, v) { if (refuse) throw Error("QuotaExceededError"); if (!forget) this[k] = String(v); } }), init);
  return s;
}
function page(store, { u = [], path = ARTICLE, search = "", robot = false, journey = false, asks = false } = {}) {
  const a = Object.create(Component.prototype), draws = []; a._rig = { fold: [...u] }; a.isTest = () => journey;
  const rng = a.rng; a.rng = function (tag) { draws.push(tag); return rng.call(this, tag); };
  a._foldG = ngFoldGroup(a, { localStorage: store, location: { pathname: path, search }, navigator: { webdriver: robot }, ...(asks && { __NG_FOLD__: true }) });
  return { a, draws, group: a._foldG, told: a._foldNew };
}
/** Exactly this and nothing else stands in the storage. */
const keys = (s) => Object.keys(s).sort();

test("1. two equal groups, drawn once per device", () => {
  let x = 7; const next = () => (x = (x * 48271) % 2147483647) / 2147483647, n = { today: 0, moves: 0 };
  for (let i = 0; i < 4000; i++) n[page(device(), { u: [next()] }).group]++;
  assert.equal(n.today + n.moves, 4000); assert.ok(Math.abs(n.moves - 2000) < 130, "about half each: " + JSON.stringify(n));
  assert.deepEqual([0, 0.4999, 0.5001, 0.9999].map((u) => page(device(), { u: [u] }).group), ["today", "today", "moves", "moves"]);
  const s = device(), first = page(s, { u: [0.9] }); assert.deepEqual([first.group, first.told, first.draws, keys(s), s.bjj_fold], ["moves", "moves", ["fold"], ["bjj_fold"], "moves"]);
  for (const path of [ARTICLE, "/", "/Concepts/Base"]) { const again = page(s, { u: [0.1], path }); assert.deepEqual([again.group, again.told, again.draws], ["moves", undefined, []], "the same group on every later page, and no second draw: " + path); }
});

test("2. whom it never draws", () => {
  for (const [who, store, opts] of [
    ["the front page's newcomer", {}, { path: "/" }], ["a page without moves", {}, { path: "/Systems/Danaher" }], ["a list of places, not a place", {}, { path: "/Positions/" }],
    ["a journey", {}, { journey: true }], ["a browser under remote control", {}, { robot: true }],
    ["somebody who has played here", { "bjj-neural-progress": "{}" }, {}], ["somebody whose first page was another one", { bjj_onboarding: "{}" }, {}],
    ["an account used here", { "bjj-neural-owner:account:1:progress": "{}" }, {}], ["somebody who has set the ruleset", { bjj_gi_mode: "nogi" }, {}],
    ["somebody whose first key is the library's", { ph_key_posthog: "{}", bjj_gi_mode: "nogi" }, {}],
  ]) { const s = device(store), before = keys(s), p = page(s, { u: [0.9], ...opts }); assert.deepEqual([p.group ?? null, p.told, p.draws, keys(s)], [null, undefined, [], before], who); }
  assert.equal(page(device({ "ph_key_posthog": "{}", theme: "dark" }), { u: [0.9] }).group, "moves", "what is not this site's own says nothing of the visitor");
  for (const kind of ["Positions/Mount/Top", "Transitions/Knee-Slice-Pass", "Submissions/Armbar"]) assert.equal(page(device(), { u: [0.9], path: "/" + kind }).group, "moves", kind);
  for (const who of [{ journey: true }, { robot: true }]) assert.equal(page(device(), { u: [0.9], asks: true, ...who }).group, "moves", "...unless a journey asks for it");
});

test("3. known before the first frame, and before anything of the visit is stored", () => {
  const boot = app.slice(app.indexOf("  async boot() {")), at = boot.indexOf("this._foldG = ngFoldGroup(this)"); assert.ok(at > 0, "asked for in boot");
  assert.ok(at > boot.indexOf("this.rig(t, R[t])"), "after the rig a page may bring"); const before = boot.slice(0, at);
  for (const late of ["await ", "this.canvasRef", "this.resize()", "requestAnimationFrame", "setItem"]) assert.ok(!before.includes(late), "before " + late);
});

test("4. a storage that refuses or forgets draws nobody, and a damaged value is today's page", () => {
  for (const how of [{ refuse: true }, { forget: true }]) { const p = page(device({}, how), { u: [0.9] }); assert.ok(!p.group && !p.told, JSON.stringify(how)); }
  const none = Object.create(Component.prototype); assert.equal(ngFoldGroup(none, { get localStorage() { throw Error("SecurityError"); }, location: { pathname: ARTICLE, search: "" }, navigator: {} }), undefined);
  const odd = page(device({ bjj_fold: "sideways" }), { u: [0.9] }); assert.deepEqual([odd.told, odd.draws], [undefined, []]); Object.assign(odd.a, { W: 1280, H: 800 }); assert.ok(!odd.a._fold());
});

test("5. a group shown by its address draws, keeps and tells nothing", () => {
  for (const g of ["moves", "today"]) for (const init of [{}, { bjj_fold: g === "moves" ? "today" : "moves" }]) {
    const s = device(init), p = page(s, { u: [0.2], search: "?x=1&fold=" + g }); assert.deepEqual([p.group, p.told, p.draws, { ...s }], [g, undefined, [], init]);
  }
});

test("6. the map's share", () => {
  const share = (g, W, H, more = {}) => { const a = Object.create(Component.prototype); a.wrapRef = { current: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: W > 640 ? 62 : 60 }) }) } }; Object.assign(a, { W, H, _foldG: g, isMobile: () => W <= 640, _layerOn: () => true }, more); const b = a._readerBand(); return [b.top, b.height, b.bottom + 16]; };
  assert.deepEqual(share("moves", 1280, 800), [74, 424, 514], "a computer: the moves begin at 514 of 800 px"); assert.deepEqual(share("moves", 390, 631), [72, 257, 345]); assert.deepEqual(share("moves", 390, 691), [72, 317, 405]);
  for (const [W, H] of [[1280, 800], [1440, 900], [820, 1100], [390, 844], [390, 631]]) assert.equal(share("moves", W, H)[2] + 224 + 16, H - 46, `the video's top stands 46 px over the window's bottom at ${W}x${H}`);
  for (const [W, H] of [[1280, 800], [390, 631], [844, 390], [1280, 501]]) { const t = share(undefined, W, H); assert.deepEqual(share("today", W, H), t); assert.deepEqual(share("moves", W, H, { _defensePressure: true }), share("today", W, H, { _defensePressure: true }), "a live catch keeps today's page"); }
  for (const W of [844, 1024]) assert.deepEqual(share("moves", W, 490), share("today", W, 490), "a low window has no room for it"); assert.deepEqual(share("moves", 1280, 501), share("today", 1280, 501), "never less map than today");
  assert.deepEqual(share("today", 1280, 800), [74, 212, 302]); assert.deepEqual(share("today", 390, 631), [72, 186, 274], "today's page as it was");
});

test("7. the numbers of the pick stand in one table", () => {
  assert.deepEqual(NG_FOLD, { pc: { peek: 46, ask: "video", video: "full" }, phone: { peek: 46, ask: "video", video: "full" } });
  for (const f of ["app.src.jsx", "reader.src.js"]) assert.ok(!/peek:\s*\d|NG_FOLD\s*=/.test(rd(f)), f + " holds no copy");
  assert.equal(rd("reader.src.js").match(/_fold\?\.\(\)/g).length, 1, "the reader asks the app, once a pass, and an app without it is today's page");
});

test("8. independent of the introduction's draw", () => {
  const s = device(), p = page(s, { u: [0.9] }); assert.deepEqual(p.draws, ["fold"], "a draw of its own"); assert.equal(p.group, "moves");
  assert.ok(!/bjj_fold|_foldG|_foldNew/.test(rd("intro-draw.src.js") + rd("intro-ask.src.js") + rd("intro.src.js")), "the introduction does not read this group"); assert.ok(!/bjj_onboarding|ngIntro/.test(rd("fold.src.js")), "nor this the introduction's");
});
