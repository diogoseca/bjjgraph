// THE HOVER LOOK'S TWO WAITS, ON EITHER SIDE OF A DEPLOY (SLEEP1, v1.388.0): neural/src/master-list.src.js's `ngHoverLook`, the
// deferred runtime's half of the hover look (PUX1), run against a stub app. A pointer resting 0.4 s on an orb with the drawer
// open is the look (`NG_HOVER.settle`); the pointer gone from the map 0.7 s ends it (`NG_HOVER.leave`).
//   - THE NEW APP asks both waits through its `_within`, which also wakes a sleeping map when the wait ends (app.src.jsx,
//     `startLoop`): asleep, nothing else would call this when one ends.
//   - AN APP FROM BEFORE THE DEPLOY has no `_within`: a tab opened before it fetches this runtime the first time it needs it
//     (`_fetchGameplanRuntime`, no version check). A bare call threw in `_tick` on every hovered paused frame (the reader of
//     PR #518, M3); the runtime falls back to the subtraction it always used.
// The pointer listeners are added once, as the bundle loads, when there is a `window`: so one is stubbed BEFORE the import.
//
// MUTANTS (each applied alone to master-list.src.js, red on the named test; the clean file green before and after, 8 Dec):
//   H-1 `within` calls `app._within` bare (the shipped first cut)      → "an app from before the deploy" (TypeError)
//   H-2 `within` is the bare subtraction (no wake asked)               → "the new app" (no deadline asked for either wait)
import { test } from "node:test";
import assert from "node:assert/strict";

const on = {};
globalThis.window = { addEventListener: (type, fn) => { on[type] = fn; } };
const { ngHoverLook } = await import("../neural/src/master-list.src.js");
const rest = () => on.pointermove({ clientX: 100, clientY: 100, pointerType: "mouse", target: { nodeName: "CANVAS" } });
const leaveWindow = () => on.pointerout({ relatedTarget: null });

function app(isNew) {
  const a = {
    now: 10, deckShown: true, _shown: null, _hoverOff: null, _hover: { idx: 1, t: 10 }, _hoverDeaf: null, _replay: false,
    _session: null, nodes: [{ id: "A", pi: -1 }, { id: "B", pi: -1 }], focusIdx: 0, looks: [], asked: [],
    _czAt: () => false,
    _lookAt(i, by) { this.looks.push(i); this._shown = { by, i }; },
    fx() {},
  };
  // the new app's `_within`, as app.src.jsx writes it, with the deadline it asks for recorded instead of armed
  if (isNew) a._within = function (t0, d) { const b = this.now - t0 < d; if (b) this.asked.push(+(t0 + d).toFixed(3)); return b; };
  return a;
}
/** the pointer rests 0.4 s on orb B (the look), then leaves the window for 0.7 s (the look ends) */
function hover(a) {
  rest();
  a.now = 10.2; ngHoverLook(a);
  const early = a.looks.length;
  a.now = 10.5; ngHoverLook(a);
  const looked = a.looks.slice();
  leaveWindow();
  a.now = 11; ngHoverLook(a);
  const kept = a._shown;
  a.now = 11.8; ngHoverLook(a);
  return { early, looked, kept, ended: a._shown };
}

for (const isNew of [true, false]) test(isNew ? "the new app: both waits run, and each asks the app for its deadline" : "an app from before the deploy (no `_within`): both waits run as they always did", () => {
  const a = app(isNew);
  const r = hover(a);
  assert.equal(r.early, 0, "no look before the pointer has rested 0.4 s");
  assert.deepEqual(r.looked, [1], "the look, once the pointer has rested");
  assert.ok(r.kept && r.kept.by === 2, "the look stays while the pointer has been gone under 0.7 s");
  assert.equal(r.ended, null, "the look ends 0.7 s after the pointer left");
  if (isNew) assert.deepEqual(a.asked.filter((t) => t === 10.4 || t === 11.7).sort(), [10.4, 11.7], "deadlines asked: " + JSON.stringify(a.asked));
});
