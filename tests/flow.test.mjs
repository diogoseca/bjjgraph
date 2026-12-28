// FLOW kernel contract — the JS the browser runs against the Python that gates it.
//
// `neural/src/flow.src.js` and `scripts/solve_flow.py` implement the SAME policy evaluation.
// Two implementations of one thing is the §6.5 shape that put a stale `playFrom` next to
// `rollFromPosition` for months — so they exist deliberately (one has to run in a browser, the
// other has to be reproducible from a committed artifact) and this file is the reason that is
// safe: a WHOLE-STRUCTURE differential, not a spot check. §6.6 is explicit that a non-null
// count passes a wrong-but-complete remap, so every deck's gradient is compared.
//
// THE TWO SIDES READ DIFFERENT INPUTS ON PURPOSE. Python reads `graph.json` (exact floats);
// the JS rebuilds from the shipped wire, whose attempt shares are INTEGER percents. So
// magnitudes drift wherever a share is small — measured worst case `Back Control to Cross Body
// Ride`, 0.01299 -> 0.01000, 23.6% on that one deck. `p0` is bit-identical (measured: max
// difference 0.00000 across the state checked), so the drift is entirely that rounding. The
// RANKING is unaffected and is pinned exactly here; the magnitudes are pinned with a floor.
//
// ONE ROW PER GAME THE APP CAN PRICE (v1.209.0). The fixture holds four variants — no-gi and gi,
// each from the uniform "Anywhere" start and from Standing — because the weak-spots ranking is
// now solved in the player's own ruleset and from the start their own rolls use. Every variant is
// the frame as the APP builds it: the frame's own success rate and the ruleset layer's exclusions.
//
// THE HARNESS SERVES NO localStorage, SO IT BOOTS IN GI (§6.4). `_hydrateGiMode` reads the
// ruleset from localStorage and falls back to "gi"; until v1.209.0 every kernel in this file was
// therefore a GI-MODE app with the NO-GI hands — which is exactly the bug a gi player had, and a
// real no-gi player's kernel (the reachability mask on: 248 states, not 264) was never compared
// with anything. Every app here now names its ruleset.
//
// MUTATION RECORD (v1.209.0), each run against the full file; KILLED = at least one named test red:
//   M1  ngFlowBuild reads `_ev` where it should read `_evGi`         KILLED — 9 red (0, 1, gi rows, 6a-6c, 7c)
//   M2  ngFlowBuild drops `rateOf` (gi prices at the folded rate)    KILLED — gi rows, sign, 6a, 6b
//   M3  _deriveDualPairs does not carry `evGi`                       KILLED — 9 red
//   M4  flowScore's memo key omits the start                         KILLED — 7b, 7d
//   M5  ngFlowScore ignores the start law (d0 -> null)               KILLED — 7b
//   M6  ngFlowStart weights only the top seat                        KILLED — standing rows, 7a, 7b
//   M7  _flowStartSpec maps "weak" to Standing too                   KILLED — 7b
//   M8  the emitter files the NO-GI Model's hands as `evGi`          KILLED — 7 red (re-emitted wire)
//   M9  calSuccess ignores its frame argument                        KILLED — 6a (the override)
//   M10 gi cards read `e0` from the gi table (no EDGE rows)          KILLED — 6a
//   M11 ingest never builds `_evGi`                                  KILLED — 9 red
//   M12 flowScore reuses a kernel across a ruleset flip              KILLED — 6d (survived until 6d)
//   U2  weakSpots one row per family again (U248)                    KILLED — "one entry per node…"
//   U6  ngFlowScore's shortlist back to `o.shortlist || 40` (U248)    KILLED — "a shortlist of 0 re-solves nothing exactly…"
//   Non-kill, recorded so nobody reads this file as covering it: a stale served payload beside a
//   newer bundle is covered only through the stripped-wire fixture in 6c, never a real browser.
//
// Regenerate the fixture: python3 scripts/solve_flow.py --reference
// Run: node --test tests/flow.test.mjs
import { test } from "node:test";
import { gameplanAppSource, gameplanRuntime } from "./_gameplan_harness.mjs";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  ngFlowBuild, ngFlowAdjoint, ngFlowV0, ngFlowExactGain, ngFlowScore, ngFlowPersonal, ngFlowStart,
  NG_FLOW_H, NG_FLOW_MCAP,
} from "../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const R = (p) => resolve(HERE, "..", p);
const src = gameplanAppSource;
const REF = JSON.parse(readFileSync(R("tests/artifacts/flow_reference.json"), "utf8"));
const WIRE = JSON.parse(readFileSync(R("source/quartz/static/neural/graph-data.json"), "utf8"));
const STANDING = { posId: "standing-position" };

/** One fixture row as {v0, states, nPosDecks, decks, grad, py: Map(deck -> grad)}. */
function refOf(key) {
  const v = REF.variants[key];
  assert.ok(v, `the fixture has no ${key} row — regenerate it with solve_flow.py --reference`);
  const py = new Map();
  REF.decks.forEach((d, i) => { if (v.grad[i] != null) py.set(d, v.grad[i]); });
  return Object.assign({}, v, { decks: [...py.keys()], py: py });
}

// Built WITHOUT the flow functions (test 15 needs exactly that), but WITH the wire decoder the
// bundle concatenates above the class — the deck manifest cannot be ingested without it (v1.204.3).
const Component = new Function("DCLogic", "React", "ngWireDecks", "ngWireScoreWeights", `${src}\nreturn Component;`)(
  class DCLogic {}, { createRef: () => ({ current: null }) }, ngWireDecks, ngWireScoreWeights,
);

/** The real `ingest`, on the real payload — never a spec-side re-implementation (§6.3). */
function bootApp(frame, wire) {
  const a = Object.create(Component.prototype);
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {};
  a.get = (_k, d) => d; a.set = () => {};
  a._giMode = frame;                       // named, never inherited from an absent localStorage
  a.ingest(JSON.parse(JSON.stringify(wire || WIRE)));
  return a;
}
function kernel(frame) { const app = bootApp(frame); return { app: app, K: ngFlowBuild(app) }; }

const { app: APP, K } = kernel("nogi");
const { app: APPG, K: KG } = kernel("gi");
const ZERO = new Float64Array(K.deckKeys.length);
const RUN = ngFlowAdjoint(K, ZERO, REF.lam, REF.horizon, null, null);
const NOGI = refOf("nogi");
const PY = NOGI.py;

// ── 0: THE HARNESS NAMES ITS RULESET ────────────────────────────────────────────────────────

test("each kernel prices the ruleset its app is in, on that ruleset's own hands", () => {
  assert.equal(K.frame, "nogi"); assert.equal(K.handsFrame, "nogi");
  assert.equal(KG.frame, "gi"); assert.equal(KG.handsFrame, "gi");
  assert.ok(APPG._evGi.size >= 500, `gi hands coverage starved: ${APPG._evGi.size}`);
});

// ── 1: THE PAIR MUST NOT DOUBLE THE STATE SPACE ─────────────────────────────────────────────

test("the kernel collapses the pair, and the no-gi mask removes exactly what the walk excludes", () => {
  // `_deriveDualPairs` files the SAME block on BOTH pair members, so `_ev` / `_evGi` hold two
  // entries per hand. Iterating either directly doubles every stake AND still prints plausible
  // numbers — §6.6's index-join failure exactly. The dedupe is on posId/role.
  // DERIVED, not typed: each count follows the corpus and the reachability walk.
  for (const [app, k, tab, ref] of [[APP, K, APP._ev, NOGI], [APPG, KG, APPG._evGi, refOf("gi")]]) {
    const f = k.frame;
    assert.equal(tab.size % 2, 0, `${f}: the wire files BOTH members of every pair, so the count is even`);
    assert.equal(k.cov.evKeys, tab.size, `${f}: the kernel reads every entry the wire filed`);
    assert.ok(tab.size >= 500, `${f}: hand coverage starved: ${tab.size}`);
    // every filed hand is a kernel state, less what the ruleset mask and the two-seat rule remove
    assert.equal(k.n, tab.size / 2 - k.cov.rsDropped / 2 - k.cov.oppNoHand,
      `${f}: the kernel's states are the filed hands less the masked and one-seated ones (${JSON.stringify(k.cov)})`);
    // ...and that is the SAME state set the reference priced after the app's own exclusions
    assert.equal(k.n, ref.states, `${f}: JS holds ${k.n} states, the reference priced ${ref.states}`);
    assert.equal(k.n, k.states.length, `${f}: the kernel's width IS its state set — role-nodes, not members`);
    assert.equal(k.cov.dropped, 0, `${f}: every entry resolved to a posId`);
    assert.equal(k.cov.unresolved, 0, `${f}: every continuation cell resolved to a state`);
    assert.ok(k.cov.cells > 5000, `${f}: positive cell coverage, got ${k.cov.cells}`);
  }
  // the no-gi mask ACTED — the case the gi-mode harness never exercised — and gi's did not
  assert.ok(K.cov.rsDropped >= 30, `no-gi: the ruleset mask removed only ${K.cov.rsDropped} entries`);
  assert.equal(KG.cov.rsDropped, 0, "gi: nothing is excluded in gi (EXCLUDING_FRAMES is no-gi only)");
});

test("both roles carry occupancy — the top-member collapse must never come back", () => {
  // The cheap formula this replaced scored EXACTLY 0 for every bottom-side technique, because
  // `startPosTraffic` keys through `_posSlugIndex`, which maps a position to its TOP member.
  // A bottom player was handed fifteen guard-passing techniques as their "weakest spots".
  for (const k of [K, KG]) {
    const run = k === K ? RUN : ngFlowAdjoint(k, new Float64Array(k.deckKeys.length), REF.lam, REF.horizon, null, null);
    const bottomStates = k.states.filter((s) => s.endsWith("/bottom"));
    const bottom = k.states.filter((s, i) => s.endsWith("/bottom") && run.rhoV[REF.horizon][i] > 0);
    assert.ok(bottomStates.length >= 120, `${k.frame}: bottom-state coverage starved: ${bottomStates.length}`);
    assert.equal(bottom.length, bottomStates.length,
      `${k.frame}: every bottom state the kernel holds must carry start occupancy (${bottom.length} of ${bottomStates.length})`);
    const botDecks = k.deckKeys.filter((d, i) => d.endsWith("|Bottom") && run.grad[i] !== 0);
    assert.ok(botDecks.length >= 120, `${k.frame}: bottom position decks must score, got ${botDecks.length}`);
  }
});

// ── 2: THE WHOLE-STRUCTURE DIFFERENTIAL AGAINST THE PYTHON REFERENCE, PER GAME ──────────────
//
// V0 within 3%, and the reason IS rounding: the wire's attempt shares are whole percents.
//   MEASURED on v1.205.2 for the no-gi hands: the JS value IS the authored kernel with each state's
//   attempt shares rounded to whole percents exactly as the emitter rounds them (equal to 1.4e-17),
//   and permille shares (+835 B gzip) would cut the gap to 0.14%. Recompute:
//   python3 -B scripts/semantics/scalars.py --consequences.
//   MUTATION, and its blind spot: because each live gap is in one direction, the V0 bound is
//   ONE-SIDED (scaling REF.v0 by 0.99 kills the no-gi row; +0.5% / +2% survive).
//
// The TOLERANCES are per game because the rounding lands differently in each, and every figure
// below is the one MEASURED at v1.212.0 (origin coherence phase 2) so a drift is visible against it:
//   game            V0 gap   top-40 shared   within 5%   worst deck                       L1 gap
//   nogi            0.84%    39/40           86.6%       31.0% Knee Torque Sweep|Attacker 1.56%
//   gi              1.78%    39/40           88.7%       29.5% Kneebar from Half Guard    1.55%
//   nogi/standing   0.18%    40/40           68.6%       31.0% Knee Torque Sweep|Attacker 2.37%
//   gi/standing     1.10%    39/40           73.9%       29.5% Kneebar from Half Guard    1.79%
// v1.216.0 (origin coherence PR B2, the 95 per-listing tables) raised gi/standing's worst-deck bound
// 0.30 -> 0.35, the other three games' figure, and let a near-tie cross the cut at 10. Both are
// ROUNDING, proved the same way: open-guard/bottom now also deals the gi-only Tripod Sweep table, so
// Transition to Clamp Guard's 1-point card is 1.43% of that hand and ships as 1/99 (30.2% worst on
// the wire). The kernel fed build_hand's EXACT shares agrees in all four games: V0 0.00-0.02%,
// top-40 40/40, L1 0.00-0.02%, top-10 order exact. Measured on the wire at v1.216.0:
//   nogi 0.93% / 39/40 / 31.0% Knee Torque Sweep / 1.55%; gi 1.75% / 39/40 / 30.1% Transition to
//   Clamp Guard / 1.57%; nogi/standing 0.20% / 40/40 / 31.0% / 2.33%; gi/standing 0.80% / 39/40 /
//   30.2% Transition to Clamp Guard / 1.81%.
// v1.248.2 (K2 batch 1, the 67 outcome fixes) raised the top-10 band AT THE CUT 1.5% -> 2.2%; the
// adjacent-swap band stays 1.5%. ROUNDING again, proved as v1.212.0 and v1.216.0 proved theirs, with one
// variable changed: no-gi's ranks 10/11 are `Mount|Bottom` py 0.06592 and `Open Guard|Bottom` py 0.06453,
// 2.1082% apart, and the wire reads them 0.06548 and 0.06586, the other way round. The Python kernel with
// ONLY its attempt shares rounded to whole percents, as the emitter rounds them, reproduces the JS top 10
// exactly, order and all, worst gap 0.000006 over the top 40 (gi: the same top 10, worst gap 0.000181).
// THE CUT AT 40 (v1.436.0). A deck may stand on one side of the cut here and on the other in the reference only when rounding the
// shares, and nothing else, carries it over: the reference holds the same Python sum with ONLY its shares rounded as the wire rounds
// them (`whole`), and a deck whose distance to the cut that movement covers counts as equal and belongs to both lists.
// Every such deck is printed with its distance and that movement; any other one is red: the floor is 40.
// Until then a swap was only counted, whatever its cause. Measured at v1.436.0: no-gi 4 decks, gi 0, no-gi/standing 2, gi/standing 2,
// each the very deck the rounded sum names, so all four games share 40 of 40 (the floors were 39, and 38 in no-gi/standing).
// MUTANTS (v1.436.0): ONE deck wrong in the browser's sum, the reference's 29th put 10% under the cut: red in each of the four
// games, 39 of 40. No deck ever equal: red in the three games with a swap.
// v1.212.0 raised the no-gi worst-deck bounds 0.30 -> 0.35 and the top-10 near-tie 1% -> 1.5%, and
// both are ROUNDING, proved rather than assumed: half-guard/bottom now deals Knee Shield Retention
// (deal_here) and lost Lumberjack Sweep (re-homed), so its 1-point cards are 1.408% of the hand and
// ship as 1% — Knee Torque Sweep's gradient is 0.69x the reference's. The same kernel fed the EXACT
// shares (build_hand's, patched into cal.ev / cal.evGi) agrees in all four games: L1 0.00-0.02%,
// top-40 40/40, top-10 order exact. The gi/standing swap (Closed Guard|Top / Half Guard|Top, 1.30%
// apart in the reference) is the same hand. MUTATION: the reference built WITHOUT the deal_here rule
// while the wire keeps it is red in all four games under these bounds (no-gi top-40 37, gi rank 3,
// no-gi/standing rank 6, gi/standing rank 7).
// (v1.210.0: nogi 2.07% / 39/40 / 85.5% / 23.4% / 1.60%; gi 1.84% / 40/40 / 87.8% / 29.0% Spine Lock
// from Truck / 1.50%; nogi/standing 0.87% / 39/40 / 65.4% / 24.7% / 2.31%; gi/standing 1.13% / 39/40 /
// 75.2% / 26.5% / 1.79%.)
// (v1.209.0, before the orphaned techniques were listed at their origins: nogi 2.45% / 40/40 / 87.0% /
// 23.6% / 1.47%; gi 0.68% / 39/40 / 88.7% / 29.0% / 1.44%; nogi/standing 1.05% / 39/40 / 65.1% / 24.6%
// / 2.19%; gi/standing 0.49% / 40/40 / 75.2% / 23.6% / 1.67%.)
// A 39/40 in these older figures is a boundary swap, not a disagreement: in no-gi it is `Arm Extraction|Attacker`, newly
// listed at side-control/bottom, at py 40 against js 42, its two gradients within 3%. A standing start concentrates all the mass on two hands (standing has
// the largest, 34 cards, many at 1-2%), so whole-percent rounding moves individual magnitudes more
// — the aggregate L1 gap stays under 3% in every game, and the ORDER at the top is exact in all four,
// up to one adjacent near-tie in no-gi (see the top-10 rule in the test).
const GAMES = {
  "nogi":          { frame: "nogi", start: null,     top40: 40, band: 0.85, worst: 0.35 },
  "gi":            { frame: "gi",   start: null,     top40: 40, band: 0.85, worst: 0.35 },
  "nogi/standing": { frame: "nogi", start: STANDING, top40: 40, band: 0.60, worst: 0.35 },
  "gi/standing":   { frame: "gi",   start: STANDING, top40: 40, band: 0.70, worst: 0.35 },
};
// NAMED FLIPS OF THE SIGN ABOVE THE ZERO BAND, and named rather than the band widened: a band of 2e-6 would hold 102 decks of
// gi/standing. Each is a hair-width deck of your defence, which the whole-percent shares carry over zero, proved one by one by the
// Python kernel with ONLY its shares rounded (exact -> rounded; the browser):
//   nogi         Overhook to Closed Guard      +3.27e-7 -> -9.3e-8
//   gi           Gift Wrap Arm Recovery        +6.15e-6 -> -4.7e-6  (-4.9e-6)
//   gi/standing  Gift Wrap Arm Recovery        +1.01e-7 -> -8.7e-6  (-8.8e-6)
//                Technical Mount to Mount      +2.43e-7 -> -1.2e-6  (-8.1e-7)
// They came with v1.436.0; `Overhook Extraction|Attacker` in gi (v1.250.2) and the rounding gap `Knee Shield Retention|Defender` in
// no-gi (DEF1) went with it: both are ordinary decks now, 8.7e-4 and 3.5e-3, read alike by both kernels.
// A named deck must still BE a flip this small, in both kernels, or the test fails and the row goes.
// MUTATION, re-run at v1.250.2, on the fixture: a named deck at -1e-4, or at +1e-6 so it stops flipping, red here, by name. An
// unnamed deck (`Americana from Mount|Attacker`) at -3e-6, or a row removed: red at the set, "the decks whose drilling LOWERS the score". At
// v1.436.0: the gi row removed: red at that set; an ordinary deck named: red, by name.
const FLIP = 1e-5, FLIPS = {
  "nogi": ["Overhook to Closed Guard|Defender"], "gi": ["Gift Wrap Arm Recovery|Defender"], "nogi/standing": [],
  "gi/standing": ["Gift Wrap Arm Recovery|Defender", "Technical Mount to Mount|Defender"],
};
function solveGame(key) {
  const g = GAMES[key], k = g.frame === "gi" ? KG : K;
  const st = ngFlowStart(k, g.start);
  const run = ngFlowAdjoint(k, new Float64Array(k.deckKeys.length), REF.lam, REF.horizon, null, st.d0);
  return { g: g, k: k, st: st, run: run, ref: refOf(key) };
}
const SOLVED = Object.fromEntries(Object.keys(GAMES).map((key) => [key, solveGame(key)]));

for (const key of Object.keys(GAMES)) {
  test(`[${key}] the JS kernel matches the reference: deck set, V0, order at the top, magnitudes, sign`, () => {
    const { g, k, st, run, ref } = SOLVED[key];
    assert.equal(st.miss, false, "the start law found its states");
    assert.equal(st.seats, g.start ? 2 : k.n, "the start law's support");
    // the deck set, whole
    assert.equal(k.nPosDecks, ref.nPosDecks);
    assert.deepEqual([...k.deckKeys].sort(), [...ref.decks].sort());
    // V0
    const rel = Math.abs(run.V0 - ref.v0) / Math.abs(ref.v0);
    assert.ok(rel < 0.03, `V0 js ${run.V0} vs py ${ref.v0} (rel ${(rel * 100).toFixed(3)}%)`);
    // the order at the top
    const jsOrder = [...k.deckKeys].sort((a, b) => run.grad[k.deckIdx.get(b)] - run.grad[k.deckIdx.get(a)]);
    const pyOrder = [...ref.decks].sort((a, b) => ref.py.get(b) - ref.py.get(a));
    // The ORDER at the top is exact up to an ADJACENT near-tie the wire's whole-percent shares can flip,
    // the same reasoning as the top-40 boundary swap above. Measured at v1.210.0 (origin coherence):
    // in no-gi `Mount|Top` and `Closed Guard|Bottom` are ranks 5/6 with reference gradients 0.110307 vs
    // 0.110738 (0.39% apart), and the wire puts them 0.02% apart the other way round. A swap is
    // allowed only between neighbours within 1.5% in the reference (1% until v1.212.0; see the
    // tolerance table above); anything else is a disagreement.
    // MUTATION (re-run at v1.248.2, no-gi reference): `Back Control|Top` x0.78 drops it two places, past
    // `Open Guard|Top` and `Mount|Bottom`: red, "not a near-tie swap". `Closed Guard|Top` x1.05 crosses
    // `Mount|Top` (2.6% past): red, the same assertion. x1.03 is a true near-tie: green, the control.
    // RETIRED, recorded so nobody reads it as cover: `Back Control|Top` x0.8, cited here until v1.248.2,
    // NO LONGER KILLS. That deck had already fallen below `Closed Guard|Top`, so on dev's reference x0.8
    // crossed no neighbour, and now it lands 0.38% from `Open Guard|Top`, an allowed swap.
    // Non-kill, recorded: x0.9 on `Half Guard|Bottom` crosses no neighbour.
    // THE CUT AT 10 IS A BOUNDARY TOO (v1.216.0, PR B2): a deck may cross it only from inside the
    // near-tie band at the reference's 10th gradient (2.2% since v1.248.2, 1.5% until then; the adjacent-
    // swap band below stays 1.5%), as the top-40 boundary already may. In
    // no-gi the reference's ranks 10-13 sit within 1.13% (Elbow Escape to Guard, which eight new
    // listing tables made valuable, then Open Guard|Top, Back Control|Bottom, Open Guard|Bottom), and
    // whole-percent shares put Open Guard|Bottom at the JS 10th. Fed the EXACT shares the JS top 10 is
    // the reference's, order and all (see the tolerance table above).
    // MUTATION: `Open Guard|Bottom` x0.999 puts it 2.2061% off the cut: red, "top-10 set differs", so 2.2% is
    // the tight bound for today's swap.
    const cut = ref.py.get(pyOrder[9]);
    const inBand = (d) => Math.abs(ref.py.get(d) - cut) / Math.abs(cut) <= 0.022;
    const crossed = [...jsOrder.slice(0, 10).filter((d) => !pyOrder.slice(0, 10).includes(d)),
                     ...pyOrder.slice(0, 10).filter((d) => !jsOrder.slice(0, 10).includes(d))];
    assert.ok(crossed.every(inBand), `top-10 set differs outside the near-tie band at the cut: ${crossed.join(", ")}`);
    for (let r = 0; r < 10; r++) {
      if (jsOrder[r] === pyOrder[r]) continue;
      if (inBand(jsOrder[r]) && inBand(pyOrder[r])) continue;      // both inside the band at the cut
      const near = (a, b) => Math.abs(ref.py.get(a) - ref.py.get(b)) / Math.abs(ref.py.get(b)) <= 0.015;
      const swapped = (jsOrder[r] === pyOrder[r + 1] && jsOrder[r + 1] === pyOrder[r] && near(pyOrder[r], pyOrder[r + 1]))
        || (r > 0 && jsOrder[r] === pyOrder[r - 1] && jsOrder[r - 1] === pyOrder[r] && near(pyOrder[r], pyOrder[r - 1]));
      assert.ok(swapped, `top-10 order differs at rank ${r + 1}: js ${jsOrder[r]} vs py ${pyOrder[r]}, not a near-tie swap`);
    }
    // THE CUT AT 40: which decks cross it, how far they are from it, and what rounding the shares moves them against it
    const js40 = jsOrder.slice(0, 40), py40 = pyOrder.slice(0, 40), cut40 = ref.py.get(py40[39]);
    const at40 = (d) => { const far = ref.py.get(d) / cut40 - 1, w = ref.whole.decks[d]; return { far, moves: w == null ? 0 : w / ref.whole.cut - 1 - far }; };
    // the movement covers the distance: with only the shares rounded the deck stands on the other side (the 40th itself is in the list)
    const equal = (d) => ref.whole.decks[d] != null && (ref.whole.decks[d] >= ref.whole.cut) !== (ref.py.get(d) >= cut40);
    const only = [js40.filter((d) => !py40.includes(d)), py40.filter((d) => !js40.includes(d))];
    const say40 = only.flat().map((d) => `${d}: ${(at40(d).far * 100).toFixed(2)}% from the cut, rounding moves it ${(at40(d).moves * 100).toFixed(2)}%${equal(d) ? ", equal" : ", NOT equal"}`);
    if (say40.length) console.log(`[${key}] across the cut at 40: ${say40.join("; ")}`);
    const shared = 40 - Math.max(...only.map((list) => list.filter((d) => !equal(d)).length));
    assert.ok(shared >= g.top40, `top-40 sets share ${shared} (floor ${g.top40}): ${say40.join("; ")}`);
    // and the top is positions, which is the finding gameScore cannot see (it weights them 0)
    assert.ok(jsOrder.slice(0, 10).every((d) => d.endsWith("|Top") || d.endsWith("|Bottom") || inBand(d)),
      "the ten highest-value decks are positions (a technique only from inside the near-tie band at the cut)");
    // magnitudes, deck by deck and in aggregate
    let n = 0, ok = 0, worst = 0, worstDeck = "", l1 = 0, l1d = 0;
    for (const d of k.deckKeys) {
      const p = ref.py.get(d), j = run.grad[k.deckIdx.get(d)];
      l1 += Math.abs(j - p); l1d += Math.abs(p);
      if (Math.abs(p) <= 1e-4) continue;
      n++;
      const r = Math.abs(j - p) / Math.abs(p);
      if (r <= 0.05) ok++;
      if (r > worst) { worst = r; worstDeck = d; }
    }
    assert.ok(n > 900, `positive coverage: ${n} decks compared`);
    assert.ok(ok / n >= g.band, `${((ok / n) * 100).toFixed(1)}% within 5% (floor ${g.band * 100}%)`);
    assert.ok(worst < g.worst, `worst ${(worst * 100).toFixed(1)}% on ${worstDeck}`);
    assert.ok(l1 / l1d < 0.03, `aggregate L1 gap ${((l1 / l1d) * 100).toFixed(2)}%`);
    // the sign: the negative set is the reference's, exactly — outside a ZERO band where BOTH kernels
    // call a deck no effect. Whole-percent rounding flips the sign of a gradient that is zero in all
    // but the eighth decimal: v1.212.0, gi/standing, `Crackhead Control to New York|Attacker` is
    // py +3.94e-8 and js -1.03e-9 (exact shares: js +3.94e-8). The band is symmetric, its members
    // are counted, and a real sign error (any gradient either kernel prices above 1e-7) still fails.
    const ZERO = 1e-7;
    for (const d of FLIPS[key]) {
      const p = ref.py.get(d), j = run.grad[k.deckIdx.get(d)];
      assert.ok(Math.abs(p) < FLIP && Math.abs(j) < FLIP && (p < 0) !== (j < 0),
        `${d}: named as a rounding flip, but py ${p} and js ${j} are not one`);
    }
    const nil = (d) => FLIPS[key].includes(d) || (Math.abs(ref.py.get(d)) < ZERO && Math.abs(run.grad[k.deckIdx.get(d)]) < ZERO);
    const jsNeg = k.deckKeys.filter((d, i) => run.grad[i] < -1e-12 && !nil(d)).sort();
    const pyNeg = ref.decks.filter((d) => ref.py.get(d) < -1e-12 && !nil(d)).sort();
    // Measured at v1.212.0: 0 decks in the band in three games, 10 of 1,560 in gi/standing (2 of them
    // negative on one side: Vaporizer|Bottom and the deck above). The cap is the measurement plus 2.
    // DEF1 (your defence of every move of his): from Standing, the defending decks of moves far from where the roll starts
    // join the band. Measured: 0 and 0 from Anywhere, 36 in no-gi/standing (27 Defender), 59 in gi/standing (47 Defender).
    // So the cap is per game now, each its measurement plus 2, tighter than 12 from Anywhere.
    const BAND = { nogi: 2, gi: 2, "nogi/standing": 38, "gi/standing": 61 }[key];
    const band = k.deckKeys.filter((d) => nil(d) && !FLIPS[key].includes(d)).length;   // the named ones are judged by name, above
    assert.ok(band <= BAND, `${band} decks in the zero band (cap ${BAND})`);
    assert.deepEqual(jsNeg, pyNeg, "the decks whose drilling LOWERS the score are the reference's");
  });
}

// ── 3: THE SIGN. The one claim no crude rule can satisfy. ───────────────────────────────────

test("drilling can LOWER your score, and the negative set matches the reference exactly", () => {
  // MUTANT: `Math.abs(c1)` / `Math.max(0, A - B)` anywhere in ngFlowAdjoint turns this red.
  // Every crude alternative — today's prep tiers, a count, traffic x att x |swing| — passes a
  // "is it value-weighted?" test and fails this one. It is the owner's own requirement:
  // mastering rubber guard funnelled them into an omoplata they fail, and the score has to be
  // able to say so.
  // 24, not 18. The whole drift is ONE cause, and it is the point this test exists to keep visible:
  // the owner's Kimura Trap seat ruling (v1.157.0) and its 2026-09-01 generalisation (v1.158.0) moved
  // BOTH finishes — `Kimura from Kimura Trap` and `Americana from Kimura Trap` — onto Kimura Trap/
  // Bottom, the seat that holds the figure four. Kimura Trap/Top therefore has no submission at all,
  // so every move that SUCCEEDS into it now costs you value. The six joiners, in order:
  //   v1.157.0 (18 -> 19): Shoulder of Justice Kimura Setup|Attacker
  //   v1.158.0 (19 -> 24): Kimura from Back, Kimura from Crab Ride, Kimura from Diamond Guard,
  //                        Kimura Switch, North-South to Kimura  (all |Attacker)
  // Every one of them is a grip-ESTABLISHING move landing on Top, which is the open question the
  // flow_validation_baseline `reviewed` rows name: the position conflates a top kimura trap with a
  // bottom one, and splitting it is the real fix. The count stays HARD-CODED for the same reason the
  // technique-site count does: it is a tripwire, so a drift belongs in a commit message, not absorbed
  // by deriving it from the source it checks.
  // v1.209.0: this is now the no-gi kernel a no-gi player actually gets (the mask on); the count did
  // not move. The gi count is its own tripwire — 21, the same ladder without the rows gi prices up.
  // v1.212.0 (origin coherence phase 2): 24 -> 21 in no-gi, 22 -> 21 in gi. Three LEFT, none joined:
  // Body Triangle Lock and Seat Belt to Body Triangle (both |Attacker), and Vaporizer|Bottom (no-gi
  // only). Body triangle now deals Back Control Maintenance (a deal_here listing), so it is worth
  // more than the seat belt it is entered from and entering it stopped costing value.
  // v1.235.1 (owner N5 a): 18 -> 17 in both frames. `Kimura Switch|Attacker` LEFT with the withdrawn
  // move (it succeeded into Kimura Trap/Top, which has no finish); none joined.
  // DEF1 (your defence of every move of his; the owner's U246 b): 19 -> 107 in no-gi, 16 -> 113 in gi. Every joiner is a
  // |Defender deck of an opponent's move whose success leaves you better off than his miss, so defending it costs a hair;
  // the three kimura-trap entries (Kimura from Crab Ride, Kimura from Back, Shoulder of Justice Kimura Setup) are the named
  // ones, the rest by a hair. The owner sees the list (the PR's "For the owner"); no content changed.
  // v1.436.0 (the seat after a counter): 107 -> 92 in no-gi, 113 -> 102 in gi.
  const jsNeg = K.deckKeys.filter((d, i) => RUN.grad[i] < -1e-12).sort();
  const pyNeg = NOGI.decks.filter((d) => PY.get(d) < -1e-12).sort();
  assert.equal(jsNeg.length, 92, "the decks that backfire at lam 2 on a blank no-gi profile"); // census:negDecks
  const firm = (list) => list.filter((d) => !FLIPS.nogi.includes(d));
  assert.deepEqual(firm(jsNeg), firm(pyNeg), "and they are the same ones, but for the named flips");
  const gi = SOLVED.gi;
  const giNeg = gi.k.deckKeys.filter((d, i) => gi.run.grad[i] < -1e-12);
  // 22 since v1.210.0 (origin coherence): `De La Riva to Inverted Guard|Attacker` joined once 50-50 Entry
  // was listed at inverted-guard/bottom, its own origin, and inverted guard stopped being worth more than
  // the DLR it is entered from. Nothing left the set, and no-gi stayed at 24.
  assert.equal(giNeg.length, 102, "the decks that backfire at lam 2 on a blank gi profile"); // census:negDecksGi
  // N4's approved Invisible Collar correction gives Bottom its attacks (restructure-numbers-n4.md
  // 335–345, 788–820, 854–860). D-431 follow-up preserves the sign claim on that new premise:
  // these two entries now help. D-366's exact N4 New York|Bottom gradient is +0.00282975265428865064,
  // also positive with authored and shipped JS shares; no epsilon, cap or tolerance changes.
  let correctedEntries = 0;
  for (const deck of ["New York to Invisible Collar|Attacker", "New York Control to Invisible Collar|Attacker"]) {
    assert.ok(RUN.grad[K.deckIdx.get(deck)] > 0, `${deck}: corrected entry is positive in JS`);
    assert.ok(PY.get(deck) > 0, `${deck}: corrected entry is positive in the Python reference`);
    correctedEntries++;
  }
  assert.equal(correctedEntries, 2, "both corrected New York entries were exercised");
  console.log(`N4 corrected Invisible Collar entries: ${correctedEntries}/2 positive in JS and Python`);
  // a sign-blind build cannot satisfy this: with |grad| the two sums are equal
  let sum = 0, abs = 0;
  for (const g of RUN.grad) { sum += g; abs += Math.abs(g); }
  assert.ok(sum < abs - 1e-9, "sum(grad) must be strictly less than sum(|grad|)");
});

// ── 4: DEGENERACY DETECTORS (§6.6 — a constant with a function around it) ───────────────────

test("the score is not a constant wearing a function — in every game", () => {
  for (const key of Object.keys(GAMES)) {
    const { run } = SOLVED[key];
    const vals = new Set([...run.grad].map((g) => g.toFixed(9)));
    assert.ok(vals.size >= 900, `${key}: distinct gradient values ${vals.size} (floor 900)`);
    // no bucket may swallow the corpus: check the top decile carries a real share, not all of it
    const sorted = [...run.grad].filter((g) => g > 0).sort((a, b) => b - a);
    const total = sorted.reduce((s, g) => s + g, 0);
    const head = sorted.slice(0, Math.ceil(sorted.length * 0.1)).reduce((s, g) => s + g, 0);
    assert.ok(head / total > 0.25 && head / total < 0.95,
      `${key}: top decile carries ${((head / total) * 100).toFixed(1)}% — degenerate at either extreme`);
  }
});

test("the adjoint IS the derivative — under the uniform start and under a fixed one", () => {
  // The cheap claim to get wrong: a forward sweep that looks like an occupancy but is not. A fixed
  // start is a different d0 through the same sweep, so it gets its own finite differences.
  const eps = 1e-4;
  for (const key of ["nogi", "gi/standing"]) {
    const { k, st, run } = SOLVED[key];
    const zero = new Float64Array(k.deckKeys.length);
    const order = [...k.deckKeys.keys()].sort((a, b) => Math.abs(run.grad[b]) - Math.abs(run.grad[a]));
    for (const d of order.slice(0, 4)) {
      const mp = Float64Array.from(zero), mm = Float64Array.from(zero);
      mp[d] = eps; mm[d] = -eps;
      const fd = (ngFlowV0(k, mp, REF.lam, REF.horizon, null, st.d0) - ngFlowV0(k, mm, REF.lam, REF.horizon, null, st.d0)) / (2 * eps);
      const rel = Math.abs(fd - run.grad[d]) / Math.max(Math.abs(fd), 1e-12);
      assert.ok(rel < 1e-5, `${key} ${k.deckKeys[d]}: grad ${run.grad[d]} vs fd ${fd} (rel ${rel})`);
    }
  }
});

test("mastering a deck raises V0 by what the exact re-solve says, and only that deck", () => {
  const k = K.deckIdx.get("Side Control|Top");
  const gain = ngFlowExactGain(K, ZERO, k, REF.lam, REF.horizon);
  assert.ok(gain > 0.03 && gain < 0.06, `Side Control|Top exact gain ${gain}`);
  // the linearisation RANKS but must never be trusted for a sign: record the real spread
  const lin = RUN.grad[k] * NG_FLOW_MCAP;
  const ratio = lin / gain;
  assert.ok(ratio > 0.85 && ratio < 1.15, `linearisation recovers ${(ratio * 100).toFixed(1)}%`);
});

test("the horizon the kernel ships at is the one the reference was solved at", () => {
  assert.equal(NG_FLOW_H, REF.horizon, "a horizon change must regenerate the fixture");
});

// ── 5: THE APP SURFACE — weakSpots / newTechniques on the real payload ──────────────────────
//
// `weakSpots()` references the kernel by the names the BUNDLE gives it (build.mjs concatenates
// flow.src.js above the class), so a headless harness has to inject them. That injection is
// also the proof the fallback works: without it, `flowScore()` throws, `weakSpots()` returns the
// legacy prep tiers and fires `flow_cold` — which is the behaviour a partial payload must get.

const MANIFEST = JSON.parse(readFileSync(R("source/quartz/static/neural/flashcards/_index.json"), "utf8"));
const FlowComponent = new Function(
  "DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${src}\nreturn Component;`,
)(class DCLogic {}, { createRef: () => ({ current: null }) },
  ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);

/** `opts.frame` defaults to "gi" because the APP's default ruleset is gi — named, not inherited. */
function fullApp(opts = {}) {
  const a = Object.create(FlowComponent.prototype);
  const store = Object.assign({}, opts.settings);
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {};
  a.noteChallenges = () => {};
  a.get = (k, d) => (k in store ? store[k] : d);
  a.set = (k, v) => { store[k] = v; };
  a._giMode = opts.frame || "gi";
  a.ingest(JSON.parse(JSON.stringify(opts.wire || WIRE)));
  a._ingestDeckManifest(JSON.parse(JSON.stringify(MANIFEST)));
  a.prep = opts.prep || {}; a.stage = {}; a.rec = {}; a.srs = {};
  a.flow = opts.flow || {}; a._exploredKeys = new Set(); a._days = {};
  return a;
}

test("weakSpots is the FLOW ranking, and it keeps the digest's wire shape", () => {
  for (const frame of ["gi", "nogi"]) {
    const a = fullApp({ frame });
    const w = a.weakSpots();
    assert.ok(!w.cold, `${frame}: the kernel built`);
    assert.ok(w.ranked.length > 20, `${frame}: ranked pool ${w.ranked.length}`);
    // THE DIGEST WIRE. app.src.jsx writes e.w = [w.n, w.word].concat(w.top) into dayLog, which is
    // persisted, cloud-synced, and read back by a scheduled Worker DAYS later via .slice(2) — with
    // no gate anywhere. A shape change is a broken email, not a red test.
    assert.equal(typeof w.n, "number");
    assert.equal(typeof w.word, "string");
    assert.ok(Array.isArray(w.top) && w.top.length <= 2);
    for (const k of w.top) assert.ok(typeof k === "string" && k.includes("|"), `deck key, got ${k}`);
    // ...and `top` is now the heaviest, not the alphabetically first. The old rule filtered
    // Object.keys(decks) — which ships sorted — so the digest told every fresh user their softest
    // spot was `100% Sweep`, forever.
    assert.notEqual(w.top[0], "100% Sweep|Attacker");
    assert.equal(w.top[0], "Side Control|Top");
  }
});

// ONE ROW PER NODE (U248, the owner's note, 1 Dec: weak spots "should show all nodes"): a position's two seats are two nodes, so
// both can be listed; until U248 it was one per family. tests/plan_blend.test.mjs pins the rest (the defending halves, the places)
test("one entry per node, and every row is a deck the user can actually open", () => {
  const a = fullApp();
  const w = a.weakSpots();
  const decks = w.ranked.map((r) => r.deck);
  assert.equal(new Set(decks).size, decks.length, "no node appears twice");
  assert.ok(decks.includes("Side Control|Top") && decks.includes("Side Control|Bottom"), "a new player's list holds both seats of side control");
  for (const r of w.ranked) assert.ok(a.flashcards.decks[r.deck], `${r.deck} is in the manifest`);
});

// THE SHORTLIST IS THE CALLER'S NUMBER, 0 INCLUDED (U248): the app asks for 0 (rank by the adjoint alone) and `o.shortlist || 40`
// had made it 40 exact re-solves on every rebuild, 350-520 ms in node after an answer. With no number given it stays 40
test("a shortlist of 0 re-solves nothing exactly, and still lists 40 rows; none given re-solves the first 40", () => {
  const a = fullApp(), K = ngFlowBuild(a, {});
  const none = ngFlowScore(a, { kernel: K, shortlist: 0 }), dflt = ngFlowScore(a, { kernel: K });
  assert.ok(none.ranked.length > 20, `ranked ${none.ranked.length}`);
  assert.equal(none.ranked.filter((r) => r.exact).length, 0, "shortlist 0: no exact re-solve");
  // ...and the LISTING is apart from it (#498's reader, F1): at least the first 40 positive rows, past the last cut too; a depth of
  // 0 ends the list at the cut
  assert.ok(none.ranked.length >= Math.min(40, dflt.ranked.length), "shortlist 0: still the first 40 rows listed");
  // a player near the top of the game (every deck at the cap but every 17th): the cut comes early, so the depth is what lists
  const near = fullApp({ prep: Object.fromEntries(Object.keys(a.flashcards.decks).filter((k, i) => i % 17).map((k) => [k, 5])) });
  const Kn = ngFlowBuild(near, {}), m = (k) => near._flashMastery(k);
  const deep = ngFlowScore(near, { kernel: Kn, shortlist: 0, mastery: m }), cut = ngFlowScore(near, { kernel: Kn, shortlist: 0, depth: 0, mastery: m });
  assert.ok(cut.ranked.every((r) => r.tier != null), "depth 0: the rows end at the last cut");
  assert.ok(deep.ranked.length >= 20 && cut.ranked.length < deep.ranked.length, `near the top: ${cut.ranked.length} rows at the cut, ${deep.ranked.length} listed`);
  assert.equal(dflt.ranked.slice(0, 40).filter((r) => r.exact).length, Math.min(40, dflt.ranked.length), "no shortlist given: the first 40 exact");
  assert.ok(a.flowScore().ranked.every((r) => !r.exact), "the app's own score re-solves nothing");
});

// Dose/grade/debt invariants now live in gameplan*.test.mjs, against the shared planner.
// D1 (owner, 2026-09-30) REVERSES the v1.207.0 contract "FLOW alone deals nothing": with no study
// comparison, the weak-spots ranking fills the plan, so every player, a new one included, has one.
// The honesty half still holds: FLOW is never passed off as a comparison. The plan says
// `weak-spots` and its `comparison` stays `unavailable`.
test("FLOW fills the plan when no comparison exists, and never passes as a comparison", () => {
  const a = fullApp();
  a._refreshGameplanUI = () => {};
  a.setGameplanRuntime(gameplanRuntime);
  const ranked = a.weakSpots().ranked.map((r) => r.deck);
  assert.ok(ranked.length > 0);
  const plan = a.planSummary();
  assert.equal(plan.status, "weak-spots"); assert.equal(plan.comparison, "unavailable");
  assert.ok(plan.fresh.length > 0, "a new player is dealt new techniques");
  assert.ok(plan.fresh.every((r) => ranked.includes(r.key)), "every dealt deck comes from the ranking");
  assert.deepEqual(a.newTechniques(), plan.fresh.map((r) => r.key));
});

test("a missing kernel degrades LOUDLY to the old rule, never to a table of zeros", () => {
  // §6.6: absence must not produce a plausible answer. The legacy path is reachable and named.
  const a = Object.create(Component.prototype);          // built WITHOUT the flow functions
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {};
  a.noteChallenges = () => {};
  a.get = (_k, d) => d; a.set = () => {};
  a._giMode = "gi";
  a.ingest(JSON.parse(JSON.stringify(WIRE)));
  a._ingestDeckManifest(JSON.parse(JSON.stringify(MANIFEST)));
  a.prep = {}; a.stage = {}; a.rec = {}; a.srs = {}; a.flow = {}; a._exploredKeys = new Set();
  const w = a.weakSpots();
  assert.equal(w.cold, true, "it says it is cold");
  assert.ok(w.n >= 0 && typeof w.word === "string", "and still answers the digest's shape");
  assert.ok(a.beats.some((b) => b && b.beat === "flow_cold"), "and fires a NAMED beat");
});

test("the ledger reaches the score: recorded rolls move the ranking", () => {
  // The whole point of making rolling a write path. Two profiles, identical except that one has
  // rolled: the estimator must produce a DIFFERENT ranking, or personalisation is theatre.
  const base = fullApp();
  const cold = base.weakSpots().ranked.map((r) => r.deck);
  const K = base._flowKernel;
  // hammer one state's moves so the Dirichlet actually bites (pseudo = 8)
  const st = K.stateIdx.get("closed-guard/bottom");
  const led = {};
  const pk = K.deckKeys[K.posDeck[st]];
  led[pk] = {};
  for (const a2 of K.hands[st].slice(0, 3)) if (a2.ord >= 0) led[pk][a2.ord] = [40, 2, base._epochDay()];  // persisted rows include their observation day
  const warm = fullApp({ flow: { dev1: led } });
  assert.ok(warm.flowN() > 0, `the ledger reads back, got ${warm.flowN()}`);
  const hot = warm.weakSpots();
  assert.ok(!hot.cold);
  assert.ok(hot.cov.decisions > 0, "coverage names the decisions it used");
  assert.notDeepEqual(hot.ranked.map((r) => r.deck), cold, "a rolled profile ranks differently");
});

// ── 6: A GI PLAYER IS RANKED ON GI NUMBERS (owner, 2026-09-30, docs/GraphSemantics.md §10.7) ──
//
// Until v1.209.0 a gi player's weak spots were the no-gi ranking: `cal.ev` holds no-gi hands only,
// so the kernel dealt no-gi attempt shares at the folded no-gi rate, and not one gi-only deck could
// ever be recommended. `cal.evGi` ships the gi hands (+2,598 B gzip, eager gate); the rate is `calSuccess`'s.

/** The wire's own gi fork, read as DATA: technique node id -> gi rate (percent). */
const GI_FORK = new Map(WIRE.nodes
  .filter((n) => n.cal && n.cal.successRateByRuleset && typeof n.cal.successRateByRuleset.gi === "number")
  .map((n) => [n.id, n.cal.successRateByRuleset.gi]));

test("6a: the gi kernel reads the gi hands and the gi rate; the no-gi kernel neither", () => {
  // HANDS: every gi state's card set is the wire's `evGi` block, and at the states whose shares
  // fork, the kernel's normalised shares are the gi ones, not the no-gi ones.
  let forkedStates = 0, cardsCompared = 0;
  for (let i = 0; i < KG.n; i++) {
    const key = KG.states[i];
    const giBlk = APPG._evGi.get([...APPG._evGi.keys()].find((kk) => {
      const sl = kk.lastIndexOf("/"); const n = APPG.nodes[+kk.slice(0, sl)];
      return n && n.posId + "/" + kk.slice(sl + 1) === key;
    }));
    assert.ok(giBlk, `${key}: a gi state with no gi block`);
    const tot = [...giBlk.values()].reduce((s, r) => s + r.att, 0);
    const hand = KG.hands[i];
    assert.equal(hand.length, giBlk.size, `${key}: the kernel deals the gi block's cards`);
    const ni = K.stateIdx.get(key);
    if (ni != null) {
      const ng = new Map(K.hands[ni].map((a) => [a.name, a.att]));
      if (hand.some((a) => Math.abs((ng.get(a.name) || 0) - a.att) > 1e-9)) forkedStates++;
    }
    for (const a of hand) {
      cardsCompared++;
      const row = [...giBlk.entries()].find(([ti]) => APPG.nodes[ti].t === a.name);
      assert.ok(row, `${key}: ${a.name} is not in the gi block`);
      assert.ok(Math.abs(a.att - row[1].att / tot) < 1e-12, `${key}: ${a.name} carries its gi share`);
    }
  }
  assert.ok(cardsCompared > 1000, `gi card coverage starved: ${cardsCompared}`);
  assert.ok(forkedStates >= 200, `the gi and no-gi shares differ at only ${forkedStates} states`);
  // RATES: every card of a technique with a gi fork prices at the gi rate in gi, the scalar in no-gi
  // -- and a card dealt from a listing with its OWN table (v1.214.0, PR B) at THAT listing's rate,
  // read from the wire's `cal.at[posId]` as data (never through the app's calSuccess, which is what
  // the kernel itself calls)
  const byTitle = new Map(APPG.nodes.filter((n) => n.cal && n.cal.outcomes).map((n) => [n.t, n]));
  const rateOn = (n, posId, frame) => {
    const at = n.cal && n.cal.at && n.cal.at[posId];
    if (at) return frame === "gi" && at.successRateByRuleset && typeof at.successRateByRuleset.gi === "number"
      ? at.successRateByRuleset.gi : at.successRate;
    return frame === "gi" && GI_FORK.has(n.id) ? GI_FORK.get(n.id) : n.cal.successRate;
  };
  let forked = 0, listingCards = 0;
  for (const [k, frame] of [[KG, "gi"], [K, "nogi"]]) {
    for (let i = 0; i < k.hands.length; i++) for (const a of k.hands[i]) {
      const n = byTitle.get(a.name);
      const posId = k.states[i].slice(0, k.states[i].lastIndexOf("/"));
      if (n.cal && n.cal.at && n.cal.at[posId]) listingCards++;
      const want = rateOn(n, posId, frame);
      assert.ok(Math.abs(a.p0 - Math.max(0, Math.min(1, want / 100))) < 1e-12,
        `${frame}: ${a.name} priced at ${a.p0}, the ${frame} rate is ${want}%`);
      if (frame === "gi" && GI_FORK.has(n.id)) forked++;
    }
  }
  assert.ok(forked >= 100, `only ${forked} gi cards carry a forked rate — the rate check is vacuous`);
  assert.ok(listingCards >= 150, `only ${listingCards} cards come from a listing's own table — the listing half is vacuous`);
  // THE OVERRIDE moves hands AND rates: a gi app asked for the no-gi route (what
  // scripts/semantics/wire_semantics.mjs does) prices every card at the no-gi rate, not its own
  const KO = ngFlowBuild(APPG, { frame: "nogi" });
  assert.equal(KO.handsFrame, "nogi");
  let overridden = 0;
  for (let i = 0; i < KO.hands.length; i++) for (const a of KO.hands[i]) {
    const n = byTitle.get(a.name);
    const posId = KO.states[i].slice(0, KO.states[i].lastIndexOf("/"));
    assert.ok(Math.abs(a.p0 - Math.max(0, Math.min(1, rateOn(n, posId, "nogi") / 100))) < 1e-12, `override: ${a.name}`);
    if (GI_FORK.has(n.id)) overridden++;
  }
  assert.ok(overridden >= 100, `the override check touched only ${overridden} forked cards`);
  // THE CARD'S EDGE (`e0`, the personal tilt's feature) is the no-gi table's in both rulesets —
  // the number the card prints — and 0 only where the card prints none
  let sameE0 = 0;
  for (let i = 0; i < KG.n; i++) {
    const ni = K.stateIdx.get(KG.states[i]);
    if (ni == null) continue;
    const ng = new Map(K.hands[ni].map((a) => [a.name, a.e0]));
    for (const a of KG.hands[i]) if (ng.has(a.name)) { assert.equal(a.e0, ng.get(a.name), `${KG.states[i]}: ${a.name} e0`); if (a.e0 !== 0) sameE0++; }
  }
  assert.ok(sameE0 >= 500, `only ${sameE0} gi cards carry a non-zero card EDGE`);
});

test("6b: the two rulesets rank differently where they must", () => {
  const gi = SOLVED.gi, ng = SOLVED.nogi;
  const inNogi = new Set(K.deckKeys);
  // the gi-only decks: dealt only in gi (lapel and sleeve guards, collar chokes). Before v1.209.0
  // none of them existed in a gi player's kernel, so none could ever be recommended.
  const giOnly = KG.deckKeys.filter((d) => !inNogi.has(d));
  const scored = giOnly.filter((d) => gi.run.grad[KG.deckIdx.get(d)] !== 0);
  assert.ok(giOnly.length >= 100, `gi-only decks: ${giOnly.length}`);
  assert.equal(scored.length, giOnly.length, "every gi-only deck carries value in the gi game");
  // DEF1: your defence of a move of his whose success leaves you better off than his miss is worth a hair LESS than nothing
  // (the owner's list in the PR), so a few gi-only decks are negative now. Only Defender decks may be, and only those.
  const below = giOnly.filter((d) => gi.run.grad[KG.deckIdx.get(d)] < 0);
  assert.ok(below.every((d) => d.endsWith("|Defender")), `a gi-only deck other than a defence lowers the score: ${below.filter((d) => !d.endsWith("|Defender"))}`);
  const giTop40 = [...KG.deckKeys].sort((a, b) => gi.run.grad[KG.deckIdx.get(b)] - gi.run.grad[KG.deckIdx.get(a)]).slice(0, 40);
  const giOnlyTop = giTop40.filter((d) => !inNogi.has(d));
  assert.ok(giOnlyTop.includes("Cross Collar Choke from Mount|Attacker"),
    `the gi top-40 holds gi-only decks: ${giOnlyTop.join(", ") || "none"}`);
  // ...and the reverse: the heel-hook family is dealt in no-gi only, so a gi player is never sent to it
  const inGi = new Set(KG.deckKeys);
  const nogiOnly = K.deckKeys.filter((d) => !inGi.has(d));
  assert.ok(nogiOnly.includes("Heel Hook from 50-50 Guard|Attacker"), `no-gi-only: ${nogiOnly.slice(0, 4)}`);
  // the app surface: the lists a player reads differ, and each holds only its ruleset's material
  const wg = fullApp({ frame: "gi" }).weakSpots(), wn = fullApp({ frame: "nogi" }).weakSpots();
  assert.notDeepEqual(wg.keys, wn.keys, "a gi and a no-gi player get different weak spots");
  assert.ok(wg.keys.some((d) => !inNogi.has(d)), "the gi list reaches a gi-only deck");
  assert.ok(!wn.keys.some((d) => !inNogi.has(d)), "the no-gi list never names a deck the no-gi game cannot deal");
  assert.ok(!wg.keys.some((d) => !inGi.has(d)), "the gi list never names a deck the gi game cannot deal");
  assert.equal(wg.cov.frame, "gi"); assert.equal(wn.cov.frame, "nogi");
  // the rankings are different games, not one reshuffled: V0 differs, and the order over the
  // decks both rulesets deal is correlated but not the same
  assert.notEqual(gi.run.V0, ng.run.V0);
});

test("6c: a wire without gi hands ranks a gi player on no-gi hands — and SAYS so", () => {
  // §6.6: the fallback is a plausible list on the wrong ruleset's numbers, so it must be named.
  const stripped = JSON.parse(JSON.stringify(WIRE));
  let removed = 0;
  for (const n of stripped.nodes) if (n.cal && n.cal.evGi) { delete n.cal.evGi; removed++; }
  assert.ok(removed > 100, `the fixture removed ${removed} gi blocks`);
  const a = fullApp({ frame: "gi", wire: stripped });
  const w = a.weakSpots();
  assert.ok(!w.cold, "it still ranks");
  assert.equal(w.cov.frame, "gi"); assert.equal(w.cov.handsFrame, "nogi");
  const fb = a.beats.filter((b) => b && b.beat === "flow_frame_fallback");
  assert.equal(fb.length, 1, "and fires ONE named beat");
  assert.equal(fb[0].want, "gi"); assert.equal(fb[0].have, "nogi");
  // with the real wire the beat never fires
  const ok = fullApp({ frame: "gi" }); ok.weakSpots();
  assert.equal(ok.beats.filter((b) => b && b.beat === "flow_frame_fallback").length, 0);
});

test("6d: a ruleset flip re-ranks the same player — even one that never passes setGiMode", () => {
  // `setGiMode` drops the kernel, but `_giMode` is also written by test rigs and journeys directly
  // (the reason `_rulesetMask` stamps its frame). The memo key AND the kernel reuse both read it.
  const a = fullApp({ frame: "gi" });
  const gi = a.weakSpots();
  a._giMode = "nogi";
  const ng = a.weakSpots();
  assert.equal(gi.cov.frame, "gi"); assert.equal(ng.cov.frame, "nogi");
  assert.equal(a._flowKernel.frame, "nogi", "the kernel was rebuilt for the new ruleset");
  assert.notDeepEqual(ng.keys, gi.keys);
  assert.deepEqual(ng.keys, fullApp({ frame: "nogi" }).weakSpots().keys, "and equals a fresh no-gi player's");
});

// ── 7: THE RANKING STARTS WHERE THE PLAYER'S ROLLS START (owner, 2026-09-30, §10.8) ──────────
//
// FLOW integrated over a uniform start — the app's default "Anywhere" roll — for every player. A
// Standing player's rolls open on the feet, and from there the ranking is a different one
// (Spearman 0.68 in no-gi, 0.67 in gi, measured here at v1.209.0; docs/GraphSemantics.md §5.4).

test("7a: ngFlowStart — uniform, a fixed position's two seats, and a named miss", () => {
  const u = ngFlowStart(K, null);
  assert.equal(u.d0, null, "uniform is the null law, bit-for-bit the path FLOW always solved");
  assert.equal(u.mode, "uniform"); assert.equal(u.seats, K.n);
  const s = ngFlowStart(K, STANDING);
  assert.equal(s.mode, "fixed"); assert.equal(s.seats, 2);
  const top = K.stateIdx.get("standing-position/top"), bot = K.stateIdx.get("standing-position/bottom");
  assert.equal(s.d0[top], 0.5); assert.equal(s.d0[bot], 0.5);   // the seat is drawn 50/50
  assert.equal(s.d0.reduce((x, y) => x + y, 0), 1, "a probability law");
  assert.equal(s.d0.filter((x) => x > 0).length, 2, "and nowhere else");
  const miss = ngFlowStart(K, { posId: "no-such-position" });
  assert.equal(miss.miss, true); assert.equal(miss.d0, null); assert.equal(miss.mode, "uniform");
});

test("7b: changing the start setting re-ranks the same player, and only Standing moves it", () => {
  const store = {};
  const a = fullApp({ settings: store });
  const keys = () => a.weakSpots().keys;
  a.set("startFrom", "random");
  const anywhere = keys();
  assert.equal(a.weakSpots().cov.start, "uniform");
  // THE SAME INSTANCE — the memo must not hand back the Anywhere list
  a.set("startFrom", "standing");
  const standing = a.weakSpots();
  assert.equal(standing.cov.start, "fixed"); assert.equal(standing.cov.startSeats, 2);
  assert.notDeepEqual(standing.keys, anywhere, "a Standing player is ranked from the feet");
  // where it MUST move: every Standing roll passes through standing at its first ply, so the
  // standing position leads the list for them and is far down it from a uniform start
  const rank = (ks, fam) => ks.findIndex((k) => k.split("|")[0] === fam);
  // (the list stops at its last tier cut, so "not in the list at all" is -1)
  const rs = rank(standing.keys, "Standing Position"), ra = rank(anywhere, "Standing Position");
  assert.ok(rs >= 0 && rs < 5, `from standing it ranks ${rs}`);
  assert.ok(ra < 0 || ra > 20, `from anywhere it ranks ${ra}`);
  // My weak spots ranks from the Anywhere start ON PURPOSE (a feedback loop otherwise; see
  // `_flowStartSpec`) — and flipping back restores the Anywhere list exactly
  a.set("startFrom", "weak");
  assert.deepEqual(keys(), anywhere, "My weak spots is ranked from the Anywhere start");
  a.set("startFrom", "random");
  assert.deepEqual(keys(), anywhere, "and switching back is a pure function of the setting");
});

test("7c: from standing, nothing the no-gi kernel holds is unreachable — the walk deals by origin", () => {
  // Until v1.210.0 Spider Guard and Double Sleeve Guard sat IN the no-gi kernel at zero from standing: the
  // reachability walk admitted them through a teleporting Tripod Sweep listing (docs/GraphSemantics.md
  // §10.6) that no roll dealt. The walk now deals what `build_hand` deals, so the mask removes them
  // from no-gi entirely and the no-gi kernel holds exactly the states a roll from the feet can reach.
  // Two changes produce this together: the walk now deals by origin, AND the content nulled Tripod Sweep's
  // no-gi cells. So reverting the walk alone leaves this green (measured: an origin-blind walk reaches the
  // same no-gi states on today's content). The walk is pinned by `validate:availability`'s synthetic
  // origin-walk fixture instead; this pins the joint outcome. MUTANT: restoring Tripod Sweep's no-gi cell
  // at open-guard/bottom AND an origin-blind walk puts both guards back here, at zero from standing.
  const ns = SOLVED["nogi/standing"], nu = SOLVED.nogi, gs = SOLVED["gi/standing"];
  const g = (s, d) => s.run.grad[s.k.deckIdx.get(d)];
  for (const d of ["Spider Guard|Bottom", "Spider Guard|Top", "Double Sleeve Guard|Top", "Double Sleeve Guard|Bottom"]) {
    assert.ok(!ns.k.deckKeys.includes(d) && !nu.k.deckKeys.includes(d), `${d} is masked out of no-gi`);
  }
  const zeroS = ns.k.deckKeys.filter((d) => g(ns, d) === 0);
  assert.equal(zeroS.length, 0, `decks the no-gi kernel holds but a standing roll never reaches: ${zeroS.slice(0, 6).join(", ")}`);
  assert.ok(ns.k.deckKeys.length >= 1000, `no-gi coverage: ${ns.k.deckKeys.length} decks`);
  assert.ok(g(gs, "Spider Guard|Bottom") > 0, "in gi the feet do reach spider guard");
  assert.equal(gs.k.deckKeys.filter((d) => g(gs, d) === 0).length, 0, "and nothing is unreachable from standing in gi");
});

test("7d: a fixed start the kernel does not hold is ranked as Anywhere — and SAYS so", () => {
  const a = fullApp();
  const anywhere = a.weakSpots().keys;
  a._flowStartSpec = () => ({ posId: "no-such-position" });
  const w = a.weakSpots();
  assert.equal(w.cov.start, "uniform");
  assert.deepEqual(w.keys, anywhere);
  const fb = a.beats.filter((b) => b && b.beat === "flow_start_fallback");
  assert.equal(fb.length, 1, "ONE named beat");
  assert.equal(fb[0].want, "no-such-position");
});

// The ratchet's REVIEWED notes outlive a rewrite (v1.216.0). Some live only in the baseline file (the
// Kimura Trap price was written there by hand), and `--baseline` used to keep only the two it hard-codes:
// the B2 rewrite dropped 8 of 10, 6 on rows still known. A rewrite now carries a note whose row is
// still known and retires, by name, one whose row cleared.
// MUTANT: drop the carry in solve_flow.gate (measured red at v1.216.0).
test("8: a baseline rewrite carries every reviewed note whose row is still known", () => {
  const live = JSON.parse(readFileSync(resolve(HERE, "artifacts/flow_validation_baseline.json"), "utf8"));
  const kept = Object.keys(live.known).find((k) => !(k in live.reviewed));
  assert.ok(kept, "a known row with no note to plant one on");
  const work = mkdtempSync(resolve(process.env.TMPDIR || tmpdir(), "flow-baseline-"));
  try {
    const path = resolve(work, "baseline.json");
    writeFileSync(path, JSON.stringify({ ...live, reviewed: { ...live.reviewed, [kept]: "planted", "no-such/top|Gone": "retire me" } }));
    const r = spawnSync("python3", [resolve(HERE, "../scripts/solve_flow.py"), "--baseline", "--baseline-path", path], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const out = JSON.parse(readFileSync(path, "utf8"));
    assert.deepEqual(out.known, live.known, "the rewrite measures the same rows as the committed baseline");
    assert.equal(out.reviewed[kept], "planted", "a note on a still-known row is carried");
    assert.ok(!("no-such/top|Gone" in out.reviewed), "a note whose row is gone is retired");
    assert.match(r.stdout, /RETIRED {2}no-such\/top\|Gone/);
    assert.deepEqual(Object.keys(out.reviewed).sort(), [...Object.keys(live.reviewed), kept].sort(), "every committed note survives");
  } finally { rmSync(work, { recursive: true, force: true }); }
});
