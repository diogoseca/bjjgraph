// THE BELT DRAWN, AND HOW FAR ITS NEXT STEP IS: the later half of the belted avatar (v1.401.0, the owner's U264 a, "trim to
// fit": the 400,000 B action line on the boot payload does not move). The avatar's FIRST half is eager (belt-avatar.src.js
// `ngBeltAvatarState`, what it wears; the disc and its letter are in the template), so a player sees his disc on the map's
// first frame; this half is a deferred module, `app/belt-art.js` (neural/build/build.mjs; declared in
// scripts/check_payload_budget.py's DEFERRED tuple and banned from the boot path by e2e/journeys/payload-first-hand.spec.ts),
// imported by the app's `_ensureBeltArt` one frame and a task after the first playable hand, as the value modules are, or at
// once on intent (the drawer opened, the first press or key). Until it lands the avatars wear their disc alone and the slab
// its count alone; then the belt is drawn in the colour and stripes the eager half already wrote (`data-belt`,
// `data-stripes`, `--belt`), so it can arrive late but never wrong. Pure and stateless like belt.src.js: nothing here reads
// the DOM, storage or the app; tests/belt_avatar.test.mjs imports it as the module it is.
//
// THE DRAWING (the owner's lab "medal", 3-4 Dec 2026: #10, #11, #13, #26, #30, #89, #37). A belt tied round the BOTTOM of the
// 38 px disc only (#89: the ring round the whole avatar of #11 / #14 / #18 / #27 / #28 / #31 / #32 / #33 / #36 is superseded):
// a shaded band, a knot, the two ends splayed in an X, the right one carrying the rank bar (black; red on a black belt) with up
// to four stripes as white tape, the empty slots a faint ghost, and a little belt past the bar. On a black belt the bar carries
// no slots and the 4-digit number sits on a red tag inside the 48 px box (#37, 8.5 px tabular figures). Its look is
// belt-art.css's `.ng-belt-art` and `.ng-belt-tag` rules, which style both class vocabularies, #89's (.st .bk .hl .cr and its
// gradients) and the knot generator's (.ksh .kl .kd .kin .ke .khl).
// ITS STYLESHEET COMES WITH IT (v1.401.0, D1, the BELT BYTES ruling of 9 Dec): neural/src/belt-art.css, the belt drawn, is
// `NG_BELT_CSS` below, minified into this module by the build (an esbuild `define`; "" when this source is imported as it is,
// as the unit does). The app writes it as `<style id="ng-belt-css">` when this module lands, before it draws. The drawer's
// foot is eager again and no open waits for this module (D2 re-ruled, 14 Dec).
//
// THE KNOT IS ONE LINE (the owner is still choosing it, U265). `NG_BELT_KNOT` below is the whole tie: band, knot and both
// ends, because in every candidate the ends leave from under the knot at their own place, so the three swap together. The six
// candidates are drawn by the uxlab's knot generator (design/uxlab/medal/.scratch/knots/gen.mjs, outside this repo; its
// knots.json holds one {name, blurb, defs, inner} per letter, shown at the lab's /knots page).
// TO SWAP IT: replace the NG_BELT_KNOT line with `export const NG_BELT_KNOT = <knots.json's knots.<letter>>;`, verbatim.
// The drawing's contract, pinned by tests/belt_avatar.test.mjs: a 48x56 viewBox; `.cl` takes the belt's colour, `.slv` is the
// rank bar, `.sp1`..`.sp4` its four stripe slots (each also `.sp`), every id is written `ID-…` (made unique per avatar here),
// and `ID-blur` (the generator's shadow filter) is defined whenever the knot uses it.
// #89's knot is written as small as it draws (v1.401.0, 3,381 -> 3,005 characters): only attributes equal to their SVG
// defaults went (a gradient's x1 y1 0, x2 1, y2 0; a stop's offset 0 and colour black; a rect's y 0) and "27.0" is "27".
// Proved pixel-identical to the untrimmed drawing at 4x for white, blue and purple with 0-4 stripes and black (16 avatars,
// byte-equal screenshots under the shipped stylesheet, 7 Dec; a 0.02 change in one stop's opacity, or one stripe slot unclassed, is not).
export const NG_BELT_KNOT = {"name":"Tied in 3D (#89)","defs":"<linearGradient id=\"ID-v\" x2=\"0\" y2=\"1\"><stop stop-color=\"#fff\" stop-opacity=\".42\"/><stop offset=\".32\" stop-color=\"#fff\" stop-opacity=\"0\"/><stop offset=\".68\" stop-opacity=\".04\"/><stop offset=\"1\" stop-opacity=\".34\"/></linearGradient><linearGradient id=\"ID-h\"><stop stop-opacity=\".5\"/><stop offset=\".16\" stop-opacity=\"0\"/><stop offset=\".84\" stop-opacity=\"0\"/><stop offset=\"1\" stop-opacity=\".5\"/></linearGradient><linearGradient id=\"ID-t\"><stop stop-opacity=\".3\"/><stop offset=\".28\" stop-color=\"#fff\" stop-opacity=\".24\"/><stop offset=\".58\" stop-color=\"#fff\" stop-opacity=\"0\"/><stop offset=\"1\" stop-opacity=\".34\"/></linearGradient><linearGradient id=\"ID-k\" x2=\".35\" y2=\"1\"><stop stop-color=\"#fff\" stop-opacity=\".5\"/><stop offset=\".45\" stop-color=\"#fff\" stop-opacity=\".04\"/><stop offset=\"1\" stop-opacity=\".36\"/></linearGradient>","inner":"<path class=\"cl\" d=\"M5.9 25.4Q24 31.2 42.1 25.4L38.9 31.6Q24 38.4 9.1 31.6Z\"/><path d=\"M5.9 25.4Q24 31.2 42.1 25.4L38.9 31.6Q24 38.4 9.1 31.6Z\" fill=\"url(#ID-v)\"/><path d=\"M5.9 25.4Q24 31.2 42.1 25.4L38.9 31.6Q24 38.4 9.1 31.6Z\" fill=\"url(#ID-h)\"/><path class=\"st\" d=\"M7.3 27Q24 33.1 40.7 27M8.1 28.4Q24 34.8 39.9 28.4M8.9 29.9Q24 36.5 39.1 29.9\"/><g transform=\"translate(22.2 33.2) rotate(56)\"><rect class=\"cl\" x=\"-3.1\" width=\"6.2\" height=\"18\" rx=\".8\"/><path class=\"st\" d=\"M-1.6 2V17M1.6 2V17\"/><rect x=\"-3.1\" width=\"6.2\" height=\"18\" rx=\".8\" fill=\"url(#ID-t)\"/></g><g transform=\"translate(25.8 33.2) rotate(-56)\"><rect class=\"cl\" x=\"-3.1\" width=\"6.2\" height=\"18\" rx=\".8\"/><rect class=\"slv\" x=\"-3.1\" y=\"9.4\" width=\"6.2\" height=\"6\"/><rect class=\"sp sp1\" x=\"-3.1\" y=\"10.15\" width=\"6.2\" height=\".85\"/><rect class=\"sp sp2\" x=\"-3.1\" y=\"11.45\" width=\"6.2\" height=\".85\"/><rect class=\"sp sp3\" x=\"-3.1\" y=\"12.75\" width=\"6.2\" height=\".85\"/><rect class=\"sp sp4\" x=\"-3.1\" y=\"14.05\" width=\"6.2\" height=\".85\"/><path class=\"st\" d=\"M-1.6 2V9M1.6 2V9\"/><rect x=\"-3.1\" width=\"6.2\" height=\"18\" rx=\".8\" fill=\"url(#ID-t)\"/></g><g transform=\"rotate(-9 24 31.2)\"><rect class=\"cl\" x=\"19.7\" y=\"23.9\" width=\"8.6\" height=\"14.4\" rx=\"2.8\"/><rect class=\"bk\" x=\"19.7\" y=\"23.9\" width=\"8.6\" height=\"14.4\" rx=\"2.8\"/><rect x=\"19.7\" y=\"23.9\" width=\"8.6\" height=\"14.4\" rx=\"2.8\" fill=\"url(#ID-t)\"/><path class=\"st\" d=\"M22 25.4V37M26 25.4V37\"/></g><g transform=\"rotate(-15 24 31.4)\"><rect class=\"cl\" x=\"16.4\" y=\"27.7\" width=\"15.2\" height=\"7.6\" rx=\"2.4\"/><rect x=\"16.4\" y=\"27.7\" width=\"15.2\" height=\"7.6\" rx=\"2.4\" fill=\"url(#ID-k)\"/><path class=\"st\" d=\"M17.6 30.2H30.4M17.6 32.6H30.4\"/><path class=\"hl\" d=\"M17.9 28.5H30.1\"/><path class=\"cr\" d=\"M17.8 34.6H30.2\"/><path d=\"M21.2 27.9Q22.4 31.5 21.4 35.1\" fill=\"none\" stroke=\"rgba(0,0,0,.22)\" stroke-width=\".5\" stroke-linecap=\"round\"/></g>"};

/* global NG_BELT_CSS_BUILD */
export const NG_BELT_CSS = typeof NG_BELT_CSS_BUILD == "string" ? NG_BELT_CSS_BUILD : "";

const NG_BELT_BLUR = '<filter id="ID-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".55"/></filter>';

/** The belt drawing for one avatar: `uid` (the app's own, word characters and dashes) prefixes every id (two avatars in one
 *  page must not share a gradient). Its size is
 *  `.ng-belt-art`'s (48x56); the generator's blur is defined only for a knot that uses it. */
export function ngBeltArtSVG(uid, knot = NG_BELT_KNOT) {
  const u = uid + "-", defs = knot.defs || "", inner = knot.inner || "";
  return ('<svg class="ng-belt-art" viewBox="0 0 48 56" aria-hidden="true"><defs>' + ((defs + inner).includes("#ID-blur") ? NG_BELT_BLUR : "") +
    defs + "</defs>" + inner + "</svg>").replace(/ID-/g, u);
}

/** What an avatar's host (`<span class="ng-you-av">`, its disc already in it) receives: the belt, and the black belt's number
 *  tag (empty until painted; the app's `_paintYou` writes it). */
export function ngBeltArtHTML(uid) {
  return ngBeltArtSVG(uid) + '<span class="ng-belt-tag" data-belt-tag="" aria-hidden="true"></span>';
}

/**
 * THE NEXT STEP the slab names while practising (#44): the first step of the drawer row's line, as words and points.
 *   row    `ngRatingRow`'s result; ids  the belt ids (NG_BELT_IDS)
 * Returns {label, to} — "1st stripe" .. "4th stripe", a belt ("blue"), or "the top of the scale" at black — or null when
 * there is no number yet (the row is not "ok") or nothing is left to reach (at the top). `to` is in points, as printed on
 * the row ("192 to your 1st stripe").
 */
// NOTE (v1.401.0, the independent reader's L3; no change): this re-derives the next step `_beltRowHTML` writes (app.src.jsx);
// the three places, and the named fix, are listed at `_paintGoal`.
export function ngBeltNextStep(row, ids) {
  if (!row || row.state !== "ok") return null;
  if (row.top) return row.top.to > 0 ? { label: "the top of the scale", to: row.top.to } : null;
  if (!row.next || !(row.next.to > 0)) return null;
  const k = row.next.level % 5;
  return { label: k ? ["1st", "2nd", "3rd", "4th"][k - 1] + " stripe" : ids[Math.min(4, row.next.level / 5)], to: row.next.to };
}

/** The window of completed days a recent pace is read over (today, still under way, is never in it). */
export const NG_BELT_PACE_DAYS = 14;

/**
 * THE PACE, IN POINTS A DAY (#42 / #44: "days, not points"). The lab ASSUMED 20 points a day; this is the player's own.
 *   points   the reading's number (`rating().points`, final and "ok"); items  the stored items it prices (`counts.weighted`)
 *   days     the stored per-day count of cards answered right (the progress blob's `days`, synced, last 30 kept), keyed
 *            by local date ("2026-12-04"); past  the keys of the NG_BELT_PACE_DAYS completed days before today, oldest first
 *   goal     today's goal in cards (`practiceGoal()`)
 * The points each item is worth to THIS player now is `(points - 1000) / items`: what his own record holds per item, his
 * cards being the plan's (worth first) and their recall faded as it is. The cards a day is his RECENT cadence: the cards he
 * answered right over the completed days from his first active day in the window to yesterday ("recent"); a new player,
 * with no completed day in the window, is read at today's goal instead ("goal", the fallback). Returns
 * {perDay, source, cadence, perItem}, or null when there is nothing to project from (no number, no item, or a record
 * worth nothing above the floor).
 * NOT COVERED: `days` counts a card the first time it is answered right in a session, a review included, while a review
 * adds only the recall it restores. So a day made of reviews reads as more points than it earned, and a veteran's pace is
 * an upper bound. The number itself is never stored by day (nothing in the blob or this browser keeps it), so the
 * pace is derived, never measured.
 */
export function ngBeltPace(input) {
  const { points, items, days, past, goal } = input || {};
  if (!Number.isFinite(points) || !(items > 0) || !(points > 1000)) return null;
  const perItem = (points - 1000) / items;
  let first = -1, cards = 0;
  (past || []).forEach((k, i) => {
    const n = days && Number.isFinite(days[k]) && days[k] > 0 ? days[k] : 0;
    if (n > 0) { cards += n; if (first < 0) first = i; }
  });
  const recent = first >= 0, cadence = recent ? cards / (past.length - first) : Number.isFinite(goal) && goal > 0 ? goal : 0;
  const perDay = cadence * perItem;
  return perDay > 0 ? { perDay, source: recent ? "recent" : "goal", cadence, perItem } : null;
}

/**
 * THIS PLAYER'S PACE FROM THE APP'S OWN STATE (the app's `_beltPace` before the trim): the drawer's reading `r` (`rating()`,
 * final and "ok", else null), the stored day counts (`_days`), today's goal, and the app's own local-date key (`_dayKey`), over
 * the NG_BELT_PACE_DAYS completed days before `now`. The rule and what it does not cover are `ngBeltPace`'s.
 */
export function ngBeltPaceOf(r, days, goal, dayKey, now = new Date()) {
  if (!r || r.status !== "ok" || !r.final || !Number.isFinite(r.points)) return null;
  const past = [];
  for (let i = NG_BELT_PACE_DAYS; i >= 1; i--) past.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return ngBeltPace({ points: r.points, items: r.counts && r.counts.weighted, days: days || {}, past, goal });
}

/** The most days the slab will name: past this, a pace is no promise a player can use, so the line reads as it does with
 *  no number (the independent reader of v1.401.0, L2: a record barely over the floor priced "384001 days to 1st stripe"). */
export const NG_BELT_DAYS_MAX = 3650;
/** Whole days to cover `to` points at `pace` (≥ 1); null without a pace, or past NG_BELT_DAYS_MAX days. */
export function ngBeltDays(to, pace) {
  if (!pace || !(pace.perDay > 0) || !(to > 0)) return null;
  const d = Math.max(1, Math.ceil(to / pace.perDay));
  return d > NG_BELT_DAYS_MAX ? null : d;
}
