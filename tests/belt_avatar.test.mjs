// YOU AND YOUR BELT (v1.359.0; the owner's design lab "medal", 3-4 Dec 2026: #10, #11, #13, #37, #42, #44, #89).
//
// The pure half of neural/src/belt-avatar.src.js, imported as the module it is (the bundle concatenates the same source):
//   1. THE KNOT IS ONE SWAPPABLE CONSTANT, and the drawing honours the contract every knot candidate keeps (a 48x56 viewBox,
//      `.cl` the belt's colour, `.slv` the rank bar, `.sp1`..`.sp4` its four slots, ids written `ID-…` and made unique per
//      avatar, `ID-blur` defined), so a candidate from the lab's knot generator drops in by replacing one line.
//   2. WHAT AN AVATAR WEARS follows the belt row's reading: the colour and 0-4 stripes of the level, no stripes on black, and
//      black's number on its tag only once the reading is final.
//   3. THE NEXT STEP the slab names while practising is the belt row's first ("1st stripe", "blue"), none without a number.
//   4. THE PACE is the player's own: points per item from his record, cards a day from the stored day counts, the goal as
//      the fallback when no completed day is in the window, never a number out of nothing.
// The browser's half (the two avatars painted alike, the slab's line, the presses) is e2e/journeys/belt-avatar.spec.ts.
//
// MUTANTS (each applied to belt-avatar.src.js by a throwaway script, this file run, the source restored; every one turned the
// NAMED test red):
//   AV-M1  `ngBeltArtSVG` leaves the `ID-` placeholders as they are                 → "ids unique per avatar"
//   AV-M2  level 20 not read as black (`L > 20`)                                    → "black wears no stripes", "the tag waits"
//   AV-M3  every belt wears the tag, not black alone                                 → "black wears no stripes"
// NON-KILL, recorded: "black's stripes as L % 5" is equivalent (black is level 20 alone, 20 % 5 = 0), and the tag's own
// `state === "ok"` guard is equivalent to `ngRatingRow`'s (a number is null unless final), which tests/belt_row.test.mjs pins.
//   AV-M4  the next step's stripe counted from 0 ("2nd stripe" for level 1)          → "the next step"
//   AV-M5  the pace's window counts days before the first active one                 → "the recent pace"
//   AV-M6  the fallback reads the global 1 point a card instead of his own worth    → "the fallback"
//   AV-M7  `ngBeltDays` rounds down                                                   → "days are whole and never zero"
//
// Run: node --test tests/belt_avatar.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NG_BELT_KNOT, ngBeltArtSVG, ngBeltAvatarHTML, ngBeltAvatarState, ngBeltNextStep, ngBeltPace, ngBeltDays, NG_BELT_PACE_DAYS } from "../neural/src/belt-avatar.src.js";
import { ngRatingRow, ngRatingLevelFloor } from "../neural/src/rating.src.js";
import { NG_BELT_IDS } from "../neural/src/belt.src.js";

const COLORS = { white: "#e6e2d6", blue: "#2c5299", purple: "#673c98", brown: "#77492b", black: "#1d1d22" };
const ok = (points) => ({ final: true, status: "ok", points });

test("the knot is one line: NG_BELT_KNOT is a single declaration of {name, defs, inner}, the generator's shape", () => {
  const src = readFileSync(new URL("../neural/src/belt-avatar.src.js", import.meta.url), "utf8");
  const lines = src.split("\n").filter((l) => !/^\s*\/\//.test(l) && /\bNG_BELT_KNOT\s*=/.test(l));   // code, not the header's how-to
  assert.equal(lines.length, 1, "one declaration");
  assert.match(lines[0], /^export const NG_BELT_KNOT = \{.*\};$/, "on one line, so a swap is pasting one knots.json entry over it");
  assert.deepEqual(Object.keys(NG_BELT_KNOT).sort(), ["defs", "inner", "name"]);
  for (const k of ["defs", "inner"]) assert.equal(typeof NG_BELT_KNOT[k], "string");
});

test("the drawing keeps the contract every knot candidate keeps", () => {
  const svg = ngBeltArtSVG("t");
  assert.match(svg, /^<svg class="ng-belt-art" viewBox="0 0 48 56" width="48" height="56" aria-hidden="true" focusable="false">/);
  assert.match(svg, /class="cl"/, "the belt's colour");
  assert.match(svg, /class="slv"/, "the rank bar");
  for (const n of [1, 2, 3, 4]) assert.match(svg, new RegExp('class="sp sp' + n + '"'), "stripe slot " + n);
  assert.match(svg, /<filter id="t-blur"/, "the generator's shadow filter is always defined");
  // a candidate from the generator, as knots.json writes one, drops in: its ids and its blur resolve
  const candidate = { name: "X", defs: '<linearGradient id="ID-c0"></linearGradient>',
    inner: '<path class="cl" d="M0 0"/><path class="ksh" filter="url(#ID-blur)" d="M0 0"/><rect class="slv"/><rect class="sp sp1"/><rect class="sp sp2"/><rect class="sp sp3"/><rect class="sp sp4"/><path fill="url(#ID-c0)"/>' };
  const swapped = ngBeltArtSVG("u", candidate);
  assert.match(swapped, /id="u-c0"/); assert.match(swapped, /url\(#u-blur\)/); assert.match(swapped, /url\(#u-c0\)/);
  assert.doesNotMatch(swapped, /ID-/);
});

test("ids unique per avatar: two avatars in one page never share a gradient", () => {
  const a = ngBeltArtSVG("ngyou0-foot"), b = ngBeltArtSVG("ngyou1-map");
  assert.doesNotMatch(a + b, /ID-/, "no placeholder is left");
  const ids = (s) => [...s.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids(a).length >= 4, "the drawing has its gradients");
  for (const id of ids(a)) assert.ok(!ids(b).includes(id), id + " is the foot's alone");
  for (const ref of a.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids(a).includes(ref[1]), "every reference resolves inside its own avatar: " + ref[1]);
  // the whole avatar: the badge's own disc class, the drawing, an empty tag
  const html = ngBeltAvatarHTML("x");
  assert.match(html, /^<span class="ng-badge-av" aria-hidden="true">G<\/span><svg /);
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

const days = (list) => { const past = [], d = {}; list.forEach((n, i) => { const k = "2026-11-" + String(10 + i).padStart(2, "0"); past.push(k); if (n != null) d[k] = n; }); return { past, d }; };

test("the recent pace: his own points per item, times the cards a day since his first active day in the window", () => {
  // 14 days, active from the 11th day on: 30 + 0 + 20 + 10 cards over the last 4 days = 15 a day
  const { past, d } = days([null, null, null, null, null, null, null, null, null, null, 30, 0, 20, 10]);
  assert.equal(past.length, NG_BELT_PACE_DAYS);
  const p = ngBeltPace({ points: 1100, items: 200, days: d, past, goal: 20 });
  assert.deepEqual(p, { perDay: 15 * 0.5, source: "recent", cadence: 15, perItem: 0.5 });
  assert.equal(ngBeltDays(192, p), Math.ceil(192 / 7.5));
});

test("the fallback: no completed day in the window reads the goal at his own worth, and says so", () => {
  const { past } = days(new Array(14).fill(null));
  const p = ngBeltPace({ points: 1024, items: 12, days: {}, past, goal: 20 });
  assert.deepEqual(p, { perDay: 20 * 2, source: "goal", cadence: 20, perItem: 2 });
  // a day counted today only (not in the window) is still the fallback
  assert.equal(ngBeltPace({ points: 1024, items: 12, days: { "2026-12-04": 9 }, past, goal: 30 }).source, "goal");
});

test("never a pace out of nothing", () => {
  const { past, d } = days([5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]);
  assert.equal(ngBeltPace({ points: null, items: 10, days: d, past, goal: 20 }), null, "no number");
  assert.equal(ngBeltPace({ points: 1050, items: 0, days: d, past, goal: 20 }), null, "no item priced");
  assert.equal(ngBeltPace({ points: 1000, items: 30, days: d, past, goal: 20 }), null, "a record worth nothing above the floor");
  assert.equal(ngBeltPace(undefined), null);
  assert.equal(ngBeltDays(100, null), null);
  assert.equal(ngBeltDays(0, { perDay: 3 }), null, "nothing left to reach");
});

test("days are whole and never zero", () => {
  assert.equal(ngBeltDays(10, { perDay: 3 }), 4, "3.33 days is 4");
  assert.equal(ngBeltDays(1, { perDay: 50 }), 1, "a step closer than a day's pace is one day");
  assert.equal(ngBeltDays(6, { perDay: 3 }), 2);
});
