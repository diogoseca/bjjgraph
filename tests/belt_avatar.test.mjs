// YOU AND YOUR BELT (v1.401.0; the owner's design lab "medal", 3-4 Dec 2026: #10, #11, #13, #37, #42, #44, #89).
//
// The pure half of the belted avatar, imported as the modules they are: neural/src/belt-avatar.src.js (what it wears; the
// bundle concatenates the same source) and, since v1.401.0 (U264 a), neural/src/belt-art.src.js (the drawing and the pace,
// the deferred `app/belt-art.js`, which esbuild builds from the same source):
//   1. THE KNOT IS ONE SWAPPABLE CONSTANT, and the drawing honours the contract every knot candidate keeps (a 48x56 viewBox,
//      `.cl` the belt's colour, `.slv` the rank bar, `.sp1`..`.sp4` its four slots, ids written `ID-…` and made unique per
//      avatar, `ID-blur` defined whenever the knot uses it), so a candidate from the lab's knot generator drops in by
//      replacing one line.
//   2. WHAT AN AVATAR WEARS follows the belt row's reading: the colour and 0-4 stripes of the level, no stripes on black, and
//      black's number on its tag only once the reading is final.
//   3. THE NEXT STEP the slab names while practising is the belt row's first ("1st stripe", "blue"), none without a number.
//   4. THE DAYS TO IT (v1.413.0): his pace in answers a day, a week's average that starts at today's goal and never goes under it
//      (P1 to P12); the reviews what he holds comes due for, on the schedule's own ladder (D1, D2); and the first day by which
//      that pace covers those reviews, the new things and their reviews (U1 to U8); never a number out of nothing.
// The browser's half (the two avatars painted alike, the slab's line, the presses) is e2e/journeys/belt-avatar.spec.ts.
//
// MUTANTS (each applied to the source by a throwaway script, this file run, the source restored; every one turned the NAMED
// test red; since v1.401.0 AV-M1 and AV-M4 to AV-M7 apply to belt-art.src.js, AV-M2 and AV-M3 to belt-avatar.src.js):
//   AV-M1  `ngBeltArtSVG` leaves the `ID-` placeholders as they are                 → "ids unique per avatar"
//   AV-M2  level 20 not read as black (`L > 20`)                                    → "black wears no stripes", "the tag waits"
//   AV-M3  every belt wears the tag, not black alone                                 → "black wears no stripes"
// NON-KILL, recorded: "black's stripes as L % 5" is equivalent (black is level 20 alone, 20 % 5 = 0), and the tag's own
// `state === "ok"` guard is equivalent to `ngRatingRow`'s (a number is null unless final), which tests/belt_row.test.mjs pins.
//   AV-M4  the next step's stripe counted from 0 ("2nd stripe" for level 1)          → "the next step"
// v1.401.0, re-run on belt-art.src.js (AV-M1 turned "the drawing keeps the contract" red too, the swap's ids staying `ID-`):
//   AV-M8  `ngBeltPaceOf`'s window ends today, not yesterday                         → "the pace from the app's own state"
//   AV-M9  `ngBeltPaceOf` paces a reading that is not final                          → "the pace from the app's own state"
// (AV-M5, M6, M7, M10 and M11 were the points-a-day pace's and `ngBeltDays`', gone in v1.413.0; their claims are F11, F8, U2, F6, F7.)
// v1.413.0, THE FORECAST, applied to a copy of belt-art.src.js, this file run on it (33 tests each, 34 for F27; the copy as it is 0 red);
// AV-M8 and AV-M9 run again there, red at the same test. The named test is the claim's own; others may go red with it:
//   F1  a new thing worth a held one (NG_BELT_NEW_COST 1)                → U1      F2  the new things' own reviews dropped     → U1
//   F3  the reviews owed dropped                                         → U3      F4  the faded points for the recalled       → U4
//   F5  no gate of 20 things                                             → U5      F6  the ten-year ceiling dropped            → U8
//   F7  the ceiling one day short                                        → U8      F8  the goal's floor dropped                → P6
//   F9  a quarter a day for a seventh                                    → P3, the dial of the memory
//   F10 the average started at 0                                         → P8      F11 the days before his first counted as 0  → P8
//   F12 a missed day skipped                                             → P7      F13 today always entering                   → P9
//   F14 today never entering                                             → P3      F15 the mix not applied                     → P10
//   F16 a shared question counted once a deck                            → D2      F17 the walk stopped after its first review → D1
//   F18 the first deck's row kept, whatever answered later               → D2      F19 on one day, the later due kept          → D2
//   F20 the interval read from the cell alone (120 days at most)         → D1      F21 the last rung repeated                  → D1
//   F22 a window of 14 days                                              → "the pace from the app's own state"
//   F23 days named with `kept` unread                                    → U6      F24 held things read at their full worth    → U4
//   F25 a damaged row walked                                             → "a row nothing can read"
//   F26 a player at the goal told it is his own pace                     → P2
//   F27 (app.src.jsx) the first reading's record kept for good           → "the slab reads his record once a reading"
// v1.419.0, THE MEMORY (a fifth, the floor in the memory), run again on 23 Dec 2026 with F9, F10, F12 to F15, F22 and F26, each red
// at its claim (F9 now a quarter for a fifth, F10 → P1). F8's floor is the memory's: G1 takes its place. F11 is gone: from the
// goal a day with nothing stored leaves the goal, so the days before his first have no line of their own any more.
//   G1  the floor on the shown number only                               → P8      G2  a poor day entering as the goal         → P7
// v1.423.0, THE EVENING: E1 to E11 of tests/artifacts/deeper_plan_mutants.mjs, each red at its claim (U9, U10, U11, the real evenings, the one
// reading, the pace from the app's own state). On the page too, with a mutant of the served bundle each: today's answers in the days (belt-avatar.spec.ts, "AT SIXTY DISTANCES"),
// and the count held between two readings ("THE DAYS NEVER GO UP").
// NOT COVERED HERE: that the slab hands these functions the page's own state (belt-avatar.spec.ts, its J mutants), and how near
// the days come to the plan they forecast (tests/artifacts/_forecast_measure.mjs, a probe, not a gate).
//
// Run: node --test tests/belt_avatar.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ratingApp, forecastFixture } from "./_rating_fixture.mjs";
import { ngBeltAvatarState } from "../neural/src/belt-avatar.src.js";
import { NG_BELT_KNOT, ngBeltArtSVG, ngBeltArtHTML, ngBeltNextStep, ngBeltPace, ngBeltPaceOf, ngBeltDue, ngBeltForecast,
  NG_BELT_PACE_SHARE, NG_BELT_MIN_THINGS, NG_BELT_NEW_COST, NG_BELT_KEPT, NG_BELT_LADDER, NG_BELT_DAYS_MAX } from "../neural/src/belt-art.src.js";
import { NG_KNOWLEDGE_LADDER, ngKnowledgeScheduleRow } from "../neural/src/knowledge-profile.src.js";
import { ngRatingRow, ngRatingLevelFloor, ngRatingRecall } from "../neural/src/rating.src.js";
import { NG_BELT_IDS } from "../neural/src/belt.src.js";

const COLORS = { white: "#e6e2d6", blue: "#2c5299", purple: "#673c98", brown: "#77492b", black: "#1d1d22" };
const ok = (points) => ({ final: true, status: "ok", points });

test("the knot is one line: NG_BELT_KNOT is a single declaration of {name, defs, inner}, the generator's shape", () => {
  const src = readFileSync(new URL("../neural/src/belt-art.src.js", import.meta.url), "utf8");
  const lines = src.split("\n").filter((l) => !/^\s*\/\//.test(l) && /\bNG_BELT_KNOT\s*=/.test(l));   // code, not the header's how-to
  assert.equal(lines.length, 1, "one declaration");
  assert.match(lines[0], /^export const NG_BELT_KNOT = \{.*\};$/, "on one line, so a swap is pasting one knots.json entry over it");
  assert.deepEqual(Object.keys(NG_BELT_KNOT).sort(), ["defs", "inner", "name"]);
  for (const k of ["defs", "inner"]) assert.equal(typeof NG_BELT_KNOT[k], "string");
});

test("the drawing keeps the contract every knot candidate keeps", () => {
  const svg = ngBeltArtSVG("t");
  // its size is the stylesheet's (`.ng-belt-art`, 48x56): the attributes went in v1.401.0, drawn pixel for pixel as before
  assert.match(svg, /^<svg class="ng-belt-art" viewBox="0 0 48 56" aria-hidden="true">/);
  assert.match(svg, /class="cl"/, "the belt's colour");
  assert.match(svg, /class="slv"/, "the rank bar");
  for (const n of [1, 2, 3, 4]) assert.match(svg, new RegExp('class="sp sp' + n + '"'), "stripe slot " + n);
  // #89's knot casts no blurred shadow, so its drawing carries no filter (v1.401.0); a knot that uses one gets it (below)
  assert.doesNotMatch(svg, /blur/, "no filter a knot does not use");
  // a candidate from the generator, as knots.json writes one, drops in: its ids and its blur resolve
  const candidate = { name: "X", defs: '<linearGradient id="ID-c0"></linearGradient>',
    inner: '<path class="cl" d="M0 0"/><path class="ksh" filter="url(#ID-blur)" d="M0 0"/><rect class="slv"/><rect class="sp sp1"/><rect class="sp sp2"/><rect class="sp sp3"/><rect class="sp sp4"/><path fill="url(#ID-c0)"/>' };
  const swapped = ngBeltArtSVG("u", candidate);
  assert.match(swapped, /id="u-c0"/); assert.match(swapped, /url\(#u-blur\)/); assert.match(swapped, /url\(#u-c0\)/);
  assert.match(swapped, /<filter id="u-blur"/, "the generator's shadow filter is defined for a knot that uses it");
  assert.doesNotMatch(swapped, /ID-/);
});

test("ids unique per avatar: two avatars in one page never share a gradient", () => {
  const a = ngBeltArtSVG("ngyou-foot"), b = ngBeltArtSVG("ngyou-map");   // the app's two uids (`_paintYou`)
  assert.doesNotMatch(a + b, /ID-/, "no placeholder is left");
  const ids = (s) => [...s.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids(a).length >= 4, "the drawing has its gradients");
  for (const id of ids(a)) assert.ok(!ids(b).includes(id), id + " is the foot's alone");
  for (const ref of a.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids(a).includes(ref[1]), "every reference resolves inside its own avatar: " + ref[1]);
  // what a host receives once the drawing lands (its disc is the template's, v1.401.0): the drawing, then an empty tag
  const html = ngBeltArtHTML("x");
  assert.match(html, /^<svg class="ng-belt-art"/);
  assert.match(html, /<span class="ng-belt-tag" data-belt-tag="" aria-hidden="true"><\/span>$/);
});

test("what an avatar wears: the row's level, its colour and stripes", () => {
  for (const [L, belt, stripes] of [[0, "white", 0], [3, "white", 3], [5, "blue", 0], [7, "blue", 2], [14, "purple", 4], [19, "brown", 4]]) {
    const w = ngBeltAvatarState(ngRatingRow(L, null), NG_BELT_IDS, COLORS);
    assert.deepEqual([w.belt, w.stripes, w.color, w.tag], [belt, stripes, COLORS[belt], ""], "level " + L);
  }
  assert.equal(ngBeltAvatarState(ngRatingRow(7, null), NG_BELT_IDS, COLORS).label, "Blue belt, 2 stripes");
  assert.equal(ngBeltAvatarState(ngRatingRow(1, null), NG_BELT_IDS, COLORS).label, "White belt, 1 stripe");
  assert.equal(ngBeltAvatarState(null, NG_BELT_IDS, COLORS).belt, "white", "no row: white, never a guess");
});

test("black wears no stripes, and its tag is the number", () => {
  const top = ngRatingLevelFloor(20) + 37;
  const w = ngBeltAvatarState(ngRatingRow(20, ok(top + 0.9)), NG_BELT_IDS, COLORS);
  assert.deepEqual([w.belt, w.stripes, w.tag], ["black", 0, String(top)], "rounded down, as the row prints it");
  assert.equal(w.label, "Black belt, rating " + top);
  // a non-black belt never shows a tag, whatever its number
  assert.equal(ngBeltAvatarState(ngRatingRow(7, ok(1400)), NG_BELT_IDS, COLORS).tag, "");
});

test("the tag waits for a final number", () => {
  const notFinal = { final: false, status: "checking", points: null };
  assert.equal(ngBeltAvatarState(ngRatingRow(20, notFinal), NG_BELT_IDS, COLORS).tag, "");
  assert.equal(ngBeltAvatarState(ngRatingRow(20, { final: true, status: "empty", points: null }), NG_BELT_IDS, COLORS).tag, "");
  assert.equal(ngBeltAvatarState(ngRatingRow(20, null), NG_BELT_IDS, COLORS).label, "Black belt");
});

test("the next step: the belt row's first, in its words; none without a number", () => {
  // a new player at 1000: 192 to the 1st stripe (the row's own words: "192 to your 1st stripe · 320 to blue")
  assert.deepEqual(ngBeltNextStep(ngRatingRow(0, ok(1000)), NG_BELT_IDS), { label: "1st stripe", to: ngRatingLevelFloor(1) - 1000 });
  assert.deepEqual(ngBeltNextStep(ngRatingRow(1, ok(ngRatingLevelFloor(1))), NG_BELT_IDS).label, "2nd stripe");
  assert.deepEqual(ngBeltNextStep(ngRatingRow(4, ok(ngRatingLevelFloor(4))), NG_BELT_IDS).label, "blue");
  assert.deepEqual(ngBeltNextStep(ngRatingRow(19, ok(ngRatingLevelFloor(19))), NG_BELT_IDS).label, "black");
  assert.equal(ngBeltNextStep(ngRatingRow(20, ok(ngRatingLevelFloor(20))), NG_BELT_IDS).label, "the top of the scale");
  assert.equal(ngBeltNextStep(ngRatingRow(3, null), NG_BELT_IDS), null, "waiting: no number, no step");
  assert.equal(ngBeltNextStep(ngRatingRow(3, { final: true, status: "empty", points: null }), NG_BELT_IDS), null);
  assert.equal(ngBeltNextStep(null, NG_BELT_IDS), null);
});

// ── THE PACE (v1.413.0; its memory v1.419.0): his answers a day, an average that starts at today's goal, takes a fifth of each
// day's distance and never sinks under the goal: THE FLOOR IS IN THE MEMORY, not only in the number shown, so a break builds no
// debt a returning player must first work off ─────────────────────────────────────────────────────────────────────────────────
// The expected values are the rule's formulas, written on these two numbers and never read from the source: each is ONE line
// here and ONE line there (NG_BELT_PACE_SHARE, NG_BELT_MIN_THINGS), and the two "the dial" cases name which one moved.
const FIFTH = 0.2, GATE = 20;
const KEEP = 1 - FIFTH;   // what a day leaves of the average before it
const GOAL = 20;
const near = (got, want, msg) => assert.ok(Math.abs(got - want) < 1e-9, `${msg}: ${got}, not ${want}`);
const rep = (n, x) => new Array(n).fill(x);
/** `list`: his completed days, oldest first, yesterday last; null is a day with nothing stored. */
const paceOf = (list, input) => {
  const past = list.map((_, i) => "day " + i), stored = {};
  list.forEach((n, i) => { if (n != null) stored[past[i]] = n; });
  return ngBeltPace({ days: stored, past, goal: GOAL, today: 0, mix: 1, ...input });
};
/** the pace on each morning after the days `list`, one after another, following the days `before` */
const mornings = (before, list) => list.map((_, i) => paceOf([...before, ...list.slice(0, i + 1)]).pace);
const nearAll = (got, want, msg) => want.forEach((w, i) => near(got[i], w, `${msg}, day ${i + 1}`));

test("the dial of the memory: a day moves the pace a fifth of the way", () => near(NG_BELT_PACE_SHARE, FIFTH, "NG_BELT_PACE_SHARE"));

test("P1 no stored day and nothing today: the goal", () => {
  assert.deepEqual(paceOf([]), { pace: GOAL, source: "goal" });
  assert.deepEqual(paceOf(rep(30, null)), { pace: GOAL, source: "goal" }, "thirty days with nothing stored");
});

test("P2 the goal met every day: the goal", () => assert.deepEqual(paceOf(rep(21, 20)), { pace: 20, source: "goal" }));

test("P3 a big day enters the same day, by a fifth of what it adds: 100 after three weeks of 20 reads 36 that evening", () => {
  const p = paceOf(rep(21, 20), { today: 100 });
  near(p.pace, 36, "the pace"); near(20 + 80 * FIFTH, 36, "which is the rule's");
  assert.equal(p.source, "own");
});

test("P4 the next morning reads what the evening read, and it fades by a fifth a day", () => {
  near(paceOf([...rep(21, 20), 100]).pace, paceOf(rep(21, 20), { today: 100 }).pace, "the morning after");
  near(paceOf([...rep(21, 20), 100, ...rep(6, 20)]).pace, 20 + 80 * FIFTH * KEEP ** 6, "six days of 20 later");
});

test("P5 days at twice the goal lift it part of the way: 24, then 27.2", () => {
  nearAll(mornings([], [40, 40]), [24, 27.2], "two days of 40");
  near(paceOf([...rep(14, 20), ...rep(7, 40)]).pace, 20 + 20 * (1 - KEEP ** 7), "a week of them");
});

test("P6 days under the goal leave the pace at the goal: the days are the days if he meets it", () => {
  assert.deepEqual(paceOf(rep(21, 5)), { pace: GOAL, source: "goal" });
});

test("P7 a missed day enters as none, and eats up what was above the goal: 40, 0, 0 reads 24, 20, 20", () => {
  nearAll(mornings([], [40, 0, 0]), [24, 20, 20], "a day of 40 and two missed");
  near(paceOf([...rep(21, 20), 100, null]).pace, 36 * KEEP, "a missed day after a big one: 28.8, from 36");
  near(paceOf([...rep(21, 20), 100, 5]).pace, 36 + (5 - 36) * FIFTH, "a poor day is worth what it was, not the goal");
});

test("P8 a break builds no debt: after two weeks away the first day of 40 lifts the pace as it does a new player's", () => {
  nearAll(mornings(rep(14, 0), [40, 40, 40]), [24, 27.2, 29.76], "fourteen days of none, then three of 40");
  nearAll(mornings(rep(14, null), [40, 40, 40]), [24, 27.2, 29.76], "nothing stored in them");
  nearAll(mornings(rep(14, 5), [40, 40, 40]), [24, 27.2, 29.76], "fourteen poor days");
  near(paceOf([...rep(29, null), 100]).pace, 36, "one stored day, yesterday");
});

test("P9 today enters only once it passes the pace: it never falls during a day", () => {
  near(paceOf([100], { today: 25 }).pace, 36, "25 today, under it");
  near(paceOf([100], { today: 0 }).pace, 36, "nothing yet today");
  near(paceOf([100], { today: 40 }).pace, 36 + (40 - 36) * FIFTH, "40 today, over it");
});

test("P10 a stored day is cards answered right: his own mix of cards and moves makes it answers", () => {
  near(paceOf([30], { mix: 2 }).pace, 20 + (60 - 20) * FIFTH, "half his answers are moves");
  near(paceOf([30], { mix: 1 }).pace, 20 + (30 - 20) * FIFTH, "cards alone");
});

test("P11 the floor is his own goal, whatever he set it to", () => {
  assert.equal(paceOf(rep(21, 3), { goal: 5 }).pace, 5);
  near(paceOf([...rep(21, 3), 15], { goal: 5 }).pace, 5 + (15 - 5) * FIFTH, "and the memory stands on it");
});

test("P12 a big day today lifts a poor player's pace from the goal, not from the days behind him", () => {
  assert.deepEqual(paceOf(rep(21, 5), { today: 100 }), paceOf(rep(21, 20), { today: 100 }));
});

test("the pace from the app's own state: the 30 completed days before today, keyed by the app's own day key, times his mix", () => {
  // `_paintGoal` hands in the drawer's reading, the stored day counts, today's goal and `_dayKey`
  const key = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const now = new Date(2026, 11, 7, 15), r = { status: "ok", final: true, points: 1100, counts: { weighted: 200, questions: 100, moves: 50 } };
  const on = (d, at = now) => ngBeltPaceOf(r, d, GOAL, key, at).pace;
  near(on({ "2026-12-06": 40 }), 20 + (60 - 20) * FIFTH, "yesterday's 40 cards are 60 answers: a move to every two cards");
  near(on({ "2026-12-07": 60 }), 20 + (90 - 20) * FIFTH, "today's 60 cards are 90 answers, as they will be tomorrow");
  assert.equal(on({ "2026-12-07": 13 }), GOAL, "today under his pace is not a poor day yet");
  for (const d of [{ "2026-12-07": 60 }, { "2026-12-06": 40, "2026-12-07": 60 }, { "2026-12-01": 90, "2026-12-07": 200 }, {}])
    near(on(d), on(d, new Date(2026, 11, 8, 7)), "the evening reads what the next morning reads: " + JSON.stringify(d));
  const steady = (from) => Object.fromEntries(rep(from, 0).map((_, i) => [key(new Date(2026, 11, 7 - (i + 1))), 40 / 3]));   // 20 answers a day
  near(on({ ...steady(29), "2026-11-07": 4000 }), 20 + (6000 - 20) * FIFTH * KEEP ** 29, "30 days back is in the window");
  near(on({ ...steady(30), "2026-11-06": 4000 }), GOAL, "31 days back is not");
  near(ngBeltPaceOf({ ...r, counts: { weighted: 9, questions: 0, moves: 9 } }, { "2026-12-06": 40 }, GOAL, key, now).pace, 20 + (40 - 20) * FIFTH, "no card held: no mix to read");
  assert.equal(ngBeltPaceOf(r, undefined, GOAL, key, now).pace, GOAL, "nothing stored yet");
  assert.equal(ngBeltPaceOf({ ...r, final: false }, {}, GOAL, key, now), null, "a reading not final: no pace");
  assert.equal(ngBeltPaceOf({ ...r, status: "empty", points: null }, {}, GOAL, key, now), null, "no number: no pace");
  assert.equal(ngBeltPaceOf(null, {}, GOAL, key, now), null);
});

// ── THE REVIEWS OWED (v1.413.0) ─────────────────────────────────────────────────────────────────────────────────────────────
const DAY = 20000;
const owedOn = (due) => due.flatMap((n, d) => (n ? [[d, n]] : []));

test("D1 each held thing is walked up the schedule's own ladder: the days its reviews come due, answered right on time", () => {
  assert.deepEqual(NG_BELT_LADDER, NG_KNOWLEDGE_LADDER.slice(0, NG_BELT_LADDER.length), "the schedule's own rungs");
  assert.ok(NG_KNOWLEDGE_LADDER[NG_BELT_LADDER.length] > NG_BELT_DAYS_MAX, "the first rung left out is past ten years");
  let walked = 0;
  for (const rung of NG_BELT_LADDER) for (const at of [3, 4]) {
    // the row the writer files for this rung, due today; then the writer's own next rows, each answered right on its due day
    let row = [DAY, Math.min(rung, 120), DAY - rung, ...(at === 4 ? [1] : [])];
    const got = owedOn(at === 3 ? ngBeltDue({ deck: { q: row } }, {}, DAY) : ngBeltDue({}, { seat: { move: row } }, DAY)), want = [];
    while (row[0] < DAY + NG_BELT_DAYS_MAX) { want.push([row[0] - DAY, 1]); row = ngKnowledgeScheduleRow(row, true, row[0], at); }
    assert.deepEqual(got, want, `the ${rung}-day rung, ${at === 3 ? "a card" : "a move"}`);
    walked += got.length;
  }
  assert.ok(walked > 100, "premise: the ladder was walked, " + walked + " reviews");
  assert.deepEqual(owedOn(ngBeltDue({ deck: { q: [DAY + 5, 7, DAY - 2] } }, {}, DAY)).slice(0, 3), [[5, 1], [19, 1], [49, 1]], "due in five days");
  assert.deepEqual(owedOn(ngBeltDue({ deck: { q: [DAY - 40, 7, DAY - 47] } }, {}, DAY)).slice(0, 3), [[0, 1], [14, 1], [44, 1]], "overdue is owed today");
});

test("D2 a question filed in two decks is reviewed once, from its latest answer, then from its earlier due", () => {
  const first = (srs) => owedOn(ngBeltDue(srs, {}, DAY))[0];
  assert.deepEqual(first({ a: { q: [DAY + 3, 7, DAY - 4] }, b: { q: [DAY + 3, 7, DAY - 4] } }), [3, 1], "one review, not two");
  assert.deepEqual(first({ a: { q: [DAY + 3, 7, DAY - 4] }, b: { q: [DAY + 6, 7, DAY - 1] } }), [6, 1], "the later answer's row");
  assert.deepEqual(first({ a: { q: [DAY + 6, 7, DAY - 1] }, b: { q: [DAY + 3, 7, DAY - 4] } }), [6, 1], "whichever deck is read first");
  assert.deepEqual(first({ a: { q: [DAY + 6, 7, DAY - 1] }, b: { q: [DAY + 2, 3, DAY - 1] } }), [2, 1], "one day: the earlier due");
  assert.deepEqual(owedOn(ngBeltDue({ a: { q: [DAY, 1, DAY - 1], p: [DAY, 1, DAY - 1] } }, { s: { m: [DAY, 1, DAY - 1, 1] }, t: { m: [DAY, 1, DAY - 1, 1] } }, DAY))[0], [0, 4], "two questions and one move at two seats are four");
});

test("a row nothing can read is owed nothing, and never stops the walk", () => {
  const good = [DAY + 1, 1, DAY];
  assert.equal(ngBeltDue({ a: { x: null, y: "?", z: [DAY, 0, DAY], q: good }, b: null }, { s: { m: null, n: [] }, t: null }, DAY).reduce((n, x) => n + x, 0),
    ngBeltDue({ a: { q: good } }, {}, DAY).reduce((n, x) => n + x, 0));
  assert.equal(ngBeltDue(undefined, undefined, DAY).reduce((n, x) => n + x, 0), 0, "an empty record");
});

// ── THE DAYS (v1.413.0): the answers the step still needs, at that pace ─────────────────────────────────────────────────────
// U1: 100 things hold 100 points with their reviews on time (more when all are just answered), so a held one is worth 1; 20 points to
// go is 20 held things' worth, which is 40 new ones
const U1 = { to: 20, points: 1100, kept: 1000 + 100 / NG_BELT_KEPT, items: 100, pace: 20, due: [] };
const forecast = (input) => ngBeltForecast({ ...U1, ...input });
/** U4's and U7's record: 100 things that held 100 points when just answered, faded to 50 after a break. */
const LAPSED = { points: 1050, kept: 1100 };

test("the dials of the answers needed: a new thing takes two, held things read as reviewed on time", () => {
  assert.equal(NG_BELT_NEW_COST, 2);
  assert.ok(Math.abs(NG_BELT_KEPT - (1 - 0.9) / -Math.log(0.9)) < 5e-5, "the mean of a recall falling from 1 to 0.9 between two reviews");
});

test("U1 a new thing is half a held one, and its own reviews are answers too", () => {
  // 40 new things in 4 days: each day's share is reviewed 1 day on, so 3 / 4 reviews each: 40 × 7 / 4 = 70 of 80
  assert.ok(20 * 4 >= 40 * (1 + 3 / 4) && 20 * 3 < 40 * (1 + 2 / 3), "premise: the fourth day is the first that holds them");
  assert.equal(forecast(), 4);
  // 30 points to go, 60 new things in 7 days: reviewed 1 and 4 days on, so (6 + 3) / 7 reviews each: 60 × 16 / 7 = 137.1 of 140
  assert.ok(20 * 7 >= 60 * (1 + (6 + 3) / 7) && 20 * 6 < 60 * (1 + (5 + 2) / 6), "premise: the seventh day is the first that holds them");
  assert.equal(forecast({ to: 30 }), 7);
});

test("U2 the days are whole, and never none: a step inside today's pace is one day", () => assert.equal(forecast({ pace: 60 }), 1));

test("U3 the reviews he owes come out of the same answers", () => assert.equal(forecast({ due: [40, 0, 0, 20] }), 8));

test("U4 after a break the held things read as recalled: the faded points are not new things to learn", () => assert.equal(forecast({ ...LAPSED, to: 70 }), 6));

test("U5 the dial of the gate: no days before he holds 20 things", () => {
  assert.equal(NG_BELT_MIN_THINGS, GATE);
  assert.equal(forecast({ items: GATE - 1 }), null);
  assert.ok(forecast({ items: GATE }) > 0, "20 things are named");
});

test("U6 never days out of nothing", () => {
  assert.equal(forecast({ to: 0 }), null, "nothing left to reach");
  assert.equal(forecast({ points: 1000 }), null, "a record worth nothing above the floor");
  assert.equal(forecast({ points: null }), null, "no number");
  assert.equal(forecast({ kept: null }), null, "what he holds could not be read: no number stands in for it");
  assert.equal(forecast({ pace: undefined }), null, "no pace");
  assert.equal(forecast({ items: undefined }), null);
});

test("U7 a step under what he already holds needs its reviews alone", () => assert.equal(forecast({ ...LAPSED, to: 40, due: [50] }), 3));

test("U8 no days past ten years: 3,650 are named, 3,651 are not (the line then reads as with no number)", () => {
  assert.equal(NG_BELT_DAYS_MAX, 3650);
  assert.equal(forecast({ ...LAPSED, to: 40, pace: 1, due: [3650] }), 3650, "the edge itself is named");
  assert.equal(forecast({ ...LAPSED, to: 40, pace: 1, due: [3651] }), null, "one answer more is not");
});

// ── AN EVENING PROMISES WHAT THE NEXT MORNING KEEPS (v1.423.0) ──────────────────────────────────────────────────────────────
test("U9 today's answers come off its day; once the pace is met the days start tomorrow, and nothing due is dropped", () => {
  assert.deepEqual([0, 9, 10, 11, 19].map((done) => forecast({ done })), [4, 4, 4, 5, 5], "70 answers to give: 10 of 80 spare on the fourth day, spent by the eleventh today");
  assert.equal(forecast({ done: 20 }), 4, "the pace met: four days from tomorrow");
  for (const done of [90, Infinity]) assert.equal(forecast({ done }), 4, "answers past the pace are in the number already, they buy no day");
  for (const [today, rest] of [[0, [60]], [0, [0, 0, 45, 30]], [15, [5, 40]]])
    assert.equal(forecast({ done: 20, due: [today, ...rest] }), forecast({ due: [today + rest[0], ...rest.slice(1)] }), `${today} left over and ${rest} from tomorrow: what the next morning reads`);
  assert.equal(forecast({ done: 100, pace: 36, to: 6, due: [0, 100] }), 4, "six points to go after a big day: tomorrow's hundred reviews come first (one day, until v1.423.0)");
});

test("U10 a number fresh from today's answers is not taken at face value: the step is as far as the next morning finds it", () => {
  const kept = 1000 + 100 / NG_BELT_KEPT, evening = forecast({ kept, points: kept, to: 1120 - kept, done: 20 });
  assert.equal(evening, forecast({ kept, points: 1100, to: 20 }), "all of it just answered, and half faded by the morning: one distance");
  assert.equal(evening, 4);
});

test("U11 a number over the floor always has its days: whatever he answered, and however long ago, `kept` is never under it", () => {
  // the line names no days while `kept` is at the floor, so a row must read highest on the day it was answered: every kind of row, in a
  // deck (its pair at 3) and at a seat (at 4), right and missed, up to three years on
  let rows = 0;
  for (const ivl of [1, 3, 7, 14, 30, 60, 120, 365]) for (const late of [0, 1, 40]) for (const at of [3, 4]) for (const right of [true, false]) {
    const row = [DAY + ivl + late, ivl, DAY], best = ngRatingRecall(row, right, 0, at);
    for (const on of [0, 1, 6, 30, 200, 1000]) { rows++; assert.ok(ngRatingRecall(row, right, DAY + on, at) <= best, `${[ivl, late, at, right]} read ${on} days on`); }
    assert.equal(best > 0, right, "a miss is worth nothing on any day");
  }
  assert.equal(rows, 8 * 3 * 2 * 2 * 6);
  assert.equal(forecast({ kept: 1000 }), null, "a record of misses alone, under a reading taken before it changed: no days, and no division by nothing");
  assert.equal(forecast({ points: 1000.01, kept: 1000 + 0.01 / NG_BELT_KEPT, to: 0.002 }), 4, "a hair over the floor is named: U1 at a ten-thousandth");
});

for (const [today, missed] of [[70, 0], [20, 0], [80, 56]]) test(`on a real record, the evening of a day of ${today}${missed ? `, ${missed} of them missed,` : ""} names the next morning's days, or one more or less`, () => {
  const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../source/quartz/static/neural"), { day, blob } = forecastFixture(DIR, { today, missed }), a = ratingApp(DIR, "gi");
  Object.assign(a, { srs: blob.srs, stage: blob.stage, moves: blob.moves });
  const at = (morning, done) => {
    a._epochDay = () => day + morning; a._scoreCache = null; a._goalHeldOf = null;
    // the store counts the right cards; the goal's count, `done`, the misses too
    const r = a.rating(), pace = ngBeltPaceOf(r, { "2026-12-07": today - missed }, GOAL, (d) => "2026-12-0" + d.getDate(), new Date(2026, 11, 7 + morning, 12)).pace;
    const held = { points: r.points, items: r.counts.weighted, pace, ...a._goalHeld({ ngBeltDue }, r, done) };
    return { points: r.points, days: (step, x = {}) => ngBeltForecast({ ...held, to: step - r.points, ...x }) };
  };
  const evening = at(0, today), next = at(1, 0);
  assert.ok(evening.points > next.points, "premise: the number fades overnight: " + [evening.points, next.points]);
  // from a step at hand to one a month off, counted from the evening's number. Until v1.423.0: 1, 1, 19 and 23 days after the day of 70,
  // then 13, 15, 21 and 28 the next morning; 1 after the day of 20 for the nearest, then 8
  const days = [2, 6, 20, 30].map((far) => [evening.days(evening.points + far), next.days(evening.points + far)]);
  assert.ok(days.every(([e, n]) => e > 1 && Math.abs(e - n) <= 1), `days named that evening and the next morning: ${days.join(" · ")}`);
  // with the misses in the pace, as it read them until v1.423.0, the evening is the player's best again: 20 + (80 - 20) / 5 a day
  if (missed) assert.ok([20, 30].every((far) => next.days(evening.points + far) - evening.days(evening.points + far, { pace: 32 }) > 1), "premise: the misses tell");
});

test("the slab reads his record once a reading: what he holds at its recalled worth, the reviews he owes and today's answers in both; the next reading reads it again", () => {
  const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../source/quartz/static/neural");
  const { blob } = forecastFixture(DIR, { away: 10 }), a = ratingApp(DIR, "gi");
  Object.assign(a, { srs: blob.srs, stage: blob.stage, moves: blob.moves });
  let asked = 0;
  const A = { ngBeltDue: (...x) => { asked++; return ngBeltDue(...x); } }, r = a.rating(), was = a._goalHeld(A, r, 7);
  a._epochDay = () => 0;
  assert.equal(was.kept, a.rating().points, "his number on a day before every answer: nothing has faded");
  assert.ok(was.kept > r.points + 10, "premise: ten days away fade the number");
  assert.deepEqual(was.due, ngBeltDue(a.srs, a.moves, r.day));
  assert.ok(was.due[0] > 0, "premise: reviews are owed");
  assert.equal(was.done, 7, "today's answers, as the number and the reviews hold them");
  assert.deepEqual([a._goalHeld(A, r, 12), was.done], [was, 7], "the same reading, asked at every paint: five answers later it still holds seven");
  assert.equal(asked, 1);
  a.srs = {}; a.moves = {};
  const next = a._goalHeld(A, { ...r }, 12);
  assert.deepEqual([next.kept, next.due.some(Boolean), next.done, asked], [1000, false, 12, 2], "another reading, of an empty record");
});
