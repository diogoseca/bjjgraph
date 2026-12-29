// The space above the moves (a test of two pages in v1.432.0, the page for everybody since v1.435.0): `NG_SPACE`, `_fold` and `_readerBand` of the
// app's own class. What the reader does with it: e2e/journeys/fold.spec.ts. Mutants: tests/artifacts/fold_mutants.mjs.
//   1. the map's share: the moves begin at 514 of 800 px on a computer, at 345 of 631 on a phone   2. where the page has no room for it, or another use
//   3. the numbers stand in one table, and nothing is left of the draw
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const rd = (p) => readFileSync(new URL("../neural/src/" + p, import.meta.url), "utf8"), app = rd("app.src.jsx");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${app}\nreturn Component;`)(class {}, { createRef: () => ({ current: null }) });
/** [the map's top, its height, where the moves begin] */
const share = (W, H, more = {}) => { const a = Object.create(Component.prototype); a.wrapRef = { current: { querySelector: () => ({ getBoundingClientRect: () => ({ bottom: W > 640 ? 62 : 60 }) }) } }; Object.assign(a, { W, H, isMobile: () => W <= 640, _layerOn: () => true }, more); const b = a._readerBand(); return [b.top, b.height, b.bottom + 16]; };
const LOW = { _fold: () => false };

test("1. the map's share", () => {
  assert.deepEqual(share(1280, 800), [74, 424, 514], "a computer: the moves begin at 514 of 800 px"); assert.deepEqual(share(390, 631), [72, 257, 345]); assert.deepEqual(share(390, 691), [72, 317, 405]);
  for (const [W, H] of [[1280, 800], [1440, 900], [1280, 690], [768, 1024], [1024, 768], [820, 1100], [390, 844], [390, 631]]) assert.equal(share(W, H)[2] + 224 + 16, H - 46, `the video's top stands 46 px over the window's bottom at ${W}x${H}`);
});

test("2. a low window, a live catch and a story have the question under the moves, with the map it always had there", () => {
  assert.deepEqual(share(1280, 800, LOW), [74, 212, 302]); assert.deepEqual(share(390, 631, LOW), [72, 186, 274]);
  for (const W of [844, 1024, 1280]) for (const H of [390, 490, 500]) assert.deepEqual(share(W, H), share(W, H, LOW), `no room for it at ${W}x${H}`);
  assert.deepEqual(share(1280, 501), share(1280, 501, LOW), "never less map than there");
  for (const [W, H] of [[1280, 800], [390, 631]]) { const c = { _defensePressure: true }; assert.deepEqual(share(W, H, c), share(W, H, { ...c, ...LOW }), "a live catch"); assert.notDeepEqual(share(W, H, { ...c, _layerOn: () => false }), share(W, H, { ...c, ...LOW, _layerOn: () => false }), "...whose questions are put away has none to show"); }
  // a question put away in the catch keeps the catch's page until the catch is over; brought back in one that began without it, it begins it
  for (const [W, H] of [[1280, 800], [390, 631]]) { let on = true; const a = Object.assign(Object.create(Component.prototype), { W, H, isMobile: () => W <= 640, _layerOn: () => on, _defensePressure: true }), at = () => [a._fold(), a._phoneCatch()], own = [false, W <= 640];
    assert.deepEqual(at(), own); on = false; assert.deepEqual(at(), own, "put away in the catch"); a._defensePressure = false; assert.deepEqual(at(), [true, false], "the catch over");
    a._defensePressure = true; assert.deepEqual(at(), [true, false], "caught without a question"); on = true; assert.deepEqual(at(), own, "one asked for in the catch"); }
  // (until the film gives the page back: laid out as the app's own while its bars are still shut, v1.435.9)
  const story = rd("intro.src.js"); assert.match(story, /this\.over\("_fold", \(was\) => \(\) => !!this\.own && was\.call\(a\)\);/, "a story asks for it"); assert.deepEqual(story.match(/this\.own = .*?;/g), ["this.own = true;"], "...and one place alone ends that"); assert.match(story, /\n  back\(\) \{ this\.own = true;/);
});

test("3. one table, one question, and nothing of the draw", () => {
  assert.equal(app.match(/const NG_SPACE = \{ film: 46, moves: 256, bars: 120 \};/g)?.length, 1); assert.equal(rd("reader.src.js").match(/_fold\?\.\(\)/g).length, 1, "the reader asks the app, once a pass");
  for (const f of ["app.src.jsx", "reader.src.js", "intro.src.js"]) assert.ok(!/bjj_fold|neural_fold|_foldG|_foldNew|feature\/fold|[?&]fold=/.test(rd(f)), f);
});
