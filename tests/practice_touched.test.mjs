// M3 (the reader of PR #526, v1.400.0; Cobbler's ruling, 10 Dec 2026): A CLOZE SHOWN ONCE IS TOUCHED, whatever "Try again" did
// after. `_practiceTouched` (app.src.jsx) read `c.shown || c.done || c.had.size`; "Try again" sets `shown` false and `had` is filled
// only at the grade, so a cloze shown and hidden again read as untouched, and #523's late swap replaced it under the player. It
// reads `showN` now. The REAL class (app.src.jsx in the build's scope, as gameplan_study_host_app.test.mjs builds it); the
// session's other touches held still (the face as mounted, no answer today), so the cloze alone decides.
// RED BEFORE on b49e0d25e's source: "shown once, then Try again" read false. Journey: plan-start-standing.spec.ts ("a cloze shown,
// then Try again, before the price").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ngGameplanDebt, ngGameplanReviewed } from "../neural/src/gameplan-debt.src.js";

const source = readFileSync(process.env.BJJ_STUDY_APP_SOURCE || new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const Component = new Function("DCLogic", "React", "ngGameplanDebt", "ngGameplanReviewed", source + "\nreturn Component;")(
  class {}, { createRef: () => ({ current: null }) }, ngGameplanDebt, ngGameplanReviewed);

function session(cloze) {
  const app = Object.create(Component.prototype);
  app._deckState = {};
  app.practiceToday = () => ({ done: 0 });
  const s = { keys: ["Mount|Bottom"], idx: 0, started: 0, moved: false, cz: new Map(cloze ? [["Mount|Bottom", cloze]] : []) };
  s.valueFace = app._practiceFace(s);
  return { app, s };
}
const cloze = (o) => ({ shown: false, showN: 0, again: false, done: null, had: new Set(), ...o });

test("M3: a cloze never shown leaves the session untouched (the late swap may take it)", () => {
  const { app, s } = session(cloze({}));
  assert.equal(app._practiceTouched(s), false);
});

test("M3: a cloze shown once, then Try again, is touched", () => {
  const { app, s } = session(cloze({ shown: false, showN: 1, again: true }));
  assert.equal(app._practiceTouched(s), true);
});

test("M3: a cloze shown is touched; a graded one too", () => {
  const v = session(cloze({ shown: true, showN: 1 }));
  assert.equal(v.app._practiceTouched(v.s), true);
  const g = session(cloze({ shown: true, showN: 1, done: { rows: new Map() } }));
  assert.equal(g.app._practiceTouched(g.s), true);
});
