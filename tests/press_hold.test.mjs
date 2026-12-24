// THE HOLD AFTER A REDRAW (`_held`, `_drawn`, `_barTakes`, app.src.jsx; v1.416.2, v1.416.3), the rule itself. A press within 400 ms of the
// redraw is dropped, by the clock and by the press's own stamp against the stamp of the event that drew. What a player sees of it is
// e2e/journeys/card-faults.spec.ts (F6, "a list drawn again under the finger"); what no real press there carries is here: an event
// with NO STAMP (0, null or missing: some browsers and some accessibility tools send one). Two of them stood 0 ms apart for good, so a
// list or a bar drawn by one took no further press of that kind, however long the player waited (v1.424.5).
// MUTANT: the stamps compared without asking that both are there → "a press with no stamp is held by the clock alone…"
// The hand's hold after it sorted itself is the same rule, half a second long (`_handTakes`, v1.424.8); what a player sees of it is
// e2e/journeys/press-after-sort.spec.ts. MUTANT: 500 → 0, or left out (400) → "the hand takes no press for half a second…"
// Run: node --test tests/press_hold.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8")}\nreturn Component;`)(
  class DCLogic {}, { createRef: () => ({ current: null }) });

/** drawn at `now` by an event stamped `by`; is a press stamped `at` held `later` ms on? */
function held(by, at, later) {
  const old = ["performance", "window"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  let now = 60_000;
  Object.defineProperty(globalThis, "performance", { configurable: true, writable: true, value: { now: () => now } });
  Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: { event: by === "no event" ? undefined : { timeStamp: by } } });
  try {
    const a = Object.create(Component.prototype), el = {};
    a._drawn(el); now += later;
    const bar = a._barTakes({ dock: { lastChild: el } }, { timeStamp: at });
    assert.equal(bar, !a._held(el, { timeStamp: at }), "the bar and the list ask the same rule");
    return !bar;
  } finally { for (const [k, d] of old) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
}

test("a press is held for 400 ms of the clock, and by its own stamp when the page handled it late", () => {
  assert.equal(held(60_000, 60_131, 131), true, "131 ms on");
  assert.equal(held(60_000, 60_131, 900), true, "made 131 ms on, handled 900 ms on: its stamp holds it");
  assert.equal(held(60_000, 60_450, 450), false, "450 ms on");
  assert.equal(held("no event", 60_450, 450), false, "drawn by no event: the clock alone");
});

test("a press with no stamp is held by the clock alone, whatever drew what it presses", () => {
  for (const none of [0, null, undefined]) for (const by of [0, null, undefined, 60_000]) {
    assert.equal(held(by, none, 131), true, `drawn by ${by}, pressed with ${none}, 131 ms on: held, by the clock`);
    for (const later of [401, 5_000, 600_000]) assert.equal(held(by, none, later), false, `drawn by ${by}, pressed with ${none}, ${later} ms on: taken`);
  }
  for (const by of [0, null, undefined]) assert.equal(held(by, 120, 5_000), false, `drawn by ${by}: a real press's small stamp is not compared with it`);
});

test("the hand takes no press for half a second after it sorted itself, by the clock and by the press's own stamp", () => {
  const old = ["performance", "window"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  let now = 60_000;
  Object.defineProperty(globalThis, "performance", { configurable: true, writable: true, value: { now: () => now } });
  Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value: { event: { timeStamp: 60_000 } } });
  try {
    const a = Object.create(Component.prototype), row = { addEventListener() {} };
    assert.equal(a._handTakes({ timeStamp: 60_001 }), true, "no hand: nothing is held");
    a._optionCards = [{ card: { parentElement: row } }];
    assert.equal(a._handTakes({ timeStamp: 60_001 }), true, "a hand that has not sorted itself holds nothing");
    a._handSorted(row);
    for (const [later, stamp, takes, say] of [
      [0, 60_000, false, "at the sort"], [450, 60_450, false, "450 ms on"], [550, 60_550, true, "550 ms on"],
      [900, 60_450, false, "made 450 ms on, handled 900 ms on: its stamp holds it"], [900, 59_700, false, "made before the sort, handled after it"],
      [550, undefined, true, "no stamp: the clock alone"],
    ]) { now = 60_000 + later; assert.equal(a._handTakes({ timeStamp: stamp }), takes, say); }
  } finally { for (const [k, d] of old) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
});
