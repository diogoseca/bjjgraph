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

// the browser tab's icon in the same belt (v1.424.0): the app calls it from `_paintYou`
export { ngTabBelt } from "./tab-belt.src.js";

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

/*
 * THE DAYS TO THE NEXT STEP (v1.413.0): the answers the step still needs, divided by the player's answers a day. Until then the
 * line took points to go ÷ (cards a day × points per held thing), which takes every answer for a new thing worth his average.
 * On the plan as it deals, most answers are reviews and a new thing is worth about a third of his average, so that line read 3
 * to 10 times too short (a replay of the plan on the built wire: "16 days" where 170 remain at 20 a day), and it punished
 * learning on a small record (280 days became 366 after six right answers). What replaces it, in order:
 *   the pace      `ngBeltPace`: a few days' memory of his answers a day, never under today's goal
 *   the reviews   `ngBeltDue`: what he already holds comes due on the schedule's ladder, whatever he learns next
 *   the days      `ngBeltForecast`: the first day by which that pace covers those reviews, the new things and their reviews
 * THE FIVE CONSTANTS BELOW ARE THE RULE'S DIALS, each one line here and one line in tests/belt_avatar.test.mjs. The two
 * measured on the plan (NG_BELT_NEW_COST, and how near the whole line comes) are printed again by the probe
 * tests/artifacts/_forecast_measure.mjs: run it when the plan's order, the rating or the schedule changes.
 */

/** HOW FAST THE PACE FOLLOWS HIM: a day moves the average this share of the way to that day's answers. A fifth (v1.422.0; a seventh
 *  until then): half of a change is taken in 3.1 days, the last seven days carry 79% of it, and the days the store no longer keeps
 *  (31 and older) 0.1%. One day of 100 after three weeks of 20 reads 36 a day that evening, and after two more weeks of 20 the pace
 *  is the goal's again. On v1.423.0's order the line reads 28 days that morning, 8 that evening and 8 the next morning (no-gi 33, 13
 *  and 13; the evening's own rule is `ngBeltForecast`'s). `_forecast_measure.mjs --big 100` prints these. */
export const NG_BELT_PACE_SHARE = 0.2;
/** THE COMPLETED DAYS IT IS READ OVER: as many as the progress blob's `days` keeps. */
export const NG_BELT_PACE_WINDOW = 30;
/** NO DAYS BEFORE HE HOLDS THIS MANY THINGS: a first day's record swings the number by half with every answer (26, 33, 12 and 9
 *  days over a first session, on the old rule), and 20 things is the end of a first goal. */
export const NG_BELT_MIN_THINGS = 20;
/** WHAT A NEW THING COSTS: this many are needed for the points one held thing brings, so a new thing counts half a held one.
 *  MEASURED, not chosen, and again for v1.423.0's order (the plan goes deeper, so a new thing is worth more; 3 until then), on
 *  sixteen simulated roads to the first stripe (eight at 20 answers a day, four at 50, four at 100). ONE NUMBER CANNOT FIT EVERY
 *  PLAYER: the line does not know how often he is wrong (a miss is not stored). At 20 a day, the days the line shows over the days
 *  truly left, at the middle morning: 1.18 (gi) and 1.27 (no-gi) with every answer right, 0.75 to 0.95 (six roads) with nine in ten
 *  right. 1.6 would fit the first and 2.3 the second; 2 leaves nobody at 20 a day more than about a quarter off. At 50 and 100 a day
 *  the whole road is 5 to 17 days and the PACE, which starts at the goal, is what makes the line too long (1.4 to 4 times). The
 *  probe above prints these. */
export const NG_BELT_NEW_COST = 2;
/** WHAT A HELD THING READS ON AVERAGE while its reviews are done on time: its recall falls from 1 to 0.9 between two reviews,
 *  and the mean of that fall is (1 - 0.9) / -ln 0.9. It keeps a break from blowing the days up: faded things need their review
 *  (which `ngBeltDue` owes), not that many new things learned. */
export const NG_BELT_KEPT = 0.9491;
/** THE LADDER A RIGHT ANSWER CLIMBS, in days: the schedule's own rungs (knowledge-profile's NG_KNOWLEDGE_LADDER, held equal by
 *  the unit) up to the last that can matter here; the next one is past NG_BELT_DAYS_MAX whatever day it starts on. */
export const NG_BELT_LADDER = [1, 3, 7, 14, 30, 60, 90, 180, 365, 730, 1461, 2922];
/** The most days the slab will name: past this, a pace is no promise a player can use, so the line reads as it does with
 *  no number (the independent reader of v1.401.0, L2: a record barely over the floor priced "384001 days to 1st stripe"). */
export const NG_BELT_DAYS_MAX = 3650;

/**
 * THE PACE, IN ANSWERS A DAY: an exponential average of his completed days, started at the goal.
 *   days   the stored per-day count of cards answered right (the progress blob's `days`), keyed by local date ("2026-12-04")
 *   past   the keys of the completed days before today, oldest first
 *   goal   today's goal; `today` his answers so far today, counted as a completed day's are (`ngBeltPaceOf`)
 *   mix    answers a stored card stands for (the store counts right cards only; half of a default day's answers are moves)
 * A day with nothing stored enters as 0 and eats up what was above the goal. THE FLOOR IS IN THE MEMORY, not only in the number
 * shown (v1.422.0): the average never sinks under the goal, so a break builds no debt (with the floor on the shown number alone,
 * two weeks away hid the next four days of 40), and the days before his first need no rule of their own. TODAY ENTERS ONLY ONCE
 * IT PASSES THE AVERAGE, so the pace can rise during a session and never falls. For a player under the goal the days are the days
 * if he meets it, and the line says so ("a day" after the goal).
 * Returns {pace, source}: `source` "own" when his pace is over the goal, else "goal". NOT COVERED: a miss is not stored, so at
 * nine in ten right his own pace reads a tenth low, above the goal only.
 */
export function ngBeltPace({ days, past, goal, today, mix }) {
  let pace = goal;
  for (const k of past) pace = Math.max(goal, pace + NG_BELT_PACE_SHARE * ((days[k] || 0) * mix - pace));
  if (today > pace) pace += NG_BELT_PACE_SHARE * (today - pace);
  return { pace, source: pace > goal ? "own" : "goal" };
}

/**
 * THIS PLAYER'S PACE FROM THE APP'S OWN STATE: the drawer's reading `r` (`rating()`, final and "ok", else null), the stored day
 * counts (`_days`), today's goal and the app's own local-date key (`_dayKey`), over the NG_BELT_PACE_WINDOW completed days before
 * `now`. His mix is what he holds: cards and moves, for each card (1 with no card held). TODAY IS READ AS THE NEXT MORNING WILL READ
 * IT (v1.423.0): its stored cards times his mix, never the goal's own count, which holds the misses too. With those in, an evening of
 * 80 answers, three in ten right, lifted the pace and named 91 days, and the next morning 156 (`_forecast_measure.mjs --big 80
 * --right 0.3`; 156 and 156 now).
 */
export function ngBeltPaceOf(r, days, goal, dayKey, now = new Date()) {
  if (!r || r.status !== "ok" || !r.final) return null;
  const past = [], { questions, moves } = r.counts, mix = questions > 0 ? (questions + moves) / questions : 1;
  for (let i = NG_BELT_PACE_WINDOW; i >= 1; i--) past.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  days = days || {};
  return ngBeltPace({ days, past, goal, today: (days[dayKey(now)] || 0) * mix, mix });
}

/**
 * THE REVIEWS HE ALREADY OWES, by day from `day` (index 0: due today or overdue), every one of them answered right on its day
 * and sent up the ladder, to NG_BELT_DAYS_MAX. A question filed in several decks is one review: its later answer's row, then the
 * earlier due (the rating's order, `ngRatingNewerRow`, without its exact-interval tie). A row's interval is its cell or the days
 * from its answer to its due, the longer (past 120 days every cell reads 120); a row between two rungs steps to the next rung.
 *   srs    {deckKey: {questionHash: [due, interval, last, …]}}; moves {seat: {move: [due, interval, last, answer, …]}}
 */
export function ngBeltDue(srs, moves, day) {
  const owed = new Array(NG_BELT_DAYS_MAX).fill(0), latest = new Map(), ok = (r) => Array.isArray(r) && r[1] > 0;
  for (const deck of Object.values(srs || {})) for (const [q, r] of Object.entries(deck || {})) {
    const was = latest.get(q);
    if (ok(r) && (!was || r[2] > was[2] || (r[2] === was[2] && r[0] < was[0]))) latest.set(q, r);
  }
  const rows = [...latest.values()];
  for (const seat of Object.values(moves || {})) rows.push(...Object.values(seat || {}).filter(ok));
  for (const r of rows) {
    let ivl = Math.max(r[1], r[0] - r[2]);
    for (let d = Math.max(0, r[0] - day); d < NG_BELT_DAYS_MAX; d += ivl) {
      owed[d]++;
      ivl = NG_BELT_LADDER.find((rung) => rung > ivl) || Infinity;   // past the last rung, the next review is past the ceiling
    }
  }
  return owed;
}

/**
 * THE DAYS: whole, at least 1, or null (the line then names none).
 *   to      points to the next step (`ngBeltNextStep`); points  the reading's number
 *   kept    his number with everything he holds read as just answered (the rating at day 0): never under `points` on one record, since
 *           a row reads highest on the day it was answered; at the floor only when the record changed since the reading
 *   items   the things he holds (`counts.weighted`); pace  answers a day; due  `ngBeltDue`
 *   done    his answers today that `points` and `due` already hold, so today has only the rest of its pace left; Infinity once his
 *           pace was met (`_goalHeld`, app.src.jsx)
 * He holds `pc` points once what he holds is reviewed on time, so the step needs `points + to - pc` more, at NG_BELT_NEW_COST new
 * things for each held thing's worth. Learned evenly over D days, a new thing brings its own reviews: one for each rung whose day
 * falls inside what is left of the D, `rho` on average. The answer is the first D with pace × D ≥ new things × (1 + rho) + owed.
 * AN EVENING PROMISES WHAT THE NEXT MORNING KEEPS (v1.423.0): until then three weeks of 20 answers a day and one day of 100 read 28
 * days that morning, 1 that evening and 8 the next, for two reasons. `pace × D` gave the evening a full free day after its answers
 * were in: today's come off its day now, and once the pace is met today is over, so the D days start tomorrow, with tomorrow's
 * reviews in them and what is still due today on top. And `points` was taken at face value where it stood over `pc`: what he
 * practised today reads its best tonight and fades by the morning, so `pc` alone counts, morning and evening.
 */
export function ngBeltForecast({ to, points, kept, items, pace, due, done = 0 }) {
  if (!(items >= NG_BELT_MIN_THINGS && pace > 0 && to > 0 && points > 1000 && kept > 1000)) return null;
  const pc = 1000 + NG_BELT_KEPT * (kept - 1000);
  const fresh = NG_BELT_NEW_COST * Math.max(0, points + to - pc) * items / (pc - 1000);
  const over = done >= pace ? 1 : 0;
  let owed = over ? due[0] || 0 : done;
  for (let D = 1; D <= NG_BELT_DAYS_MAX; D++) {
    owed += due[D - 1 + over] || 0;
    let rho = 0, at = 0;
    for (const rung of NG_BELT_LADDER) { at += rung; rho += Math.max(0, D - at) / D; }
    if (pace * D >= fresh * (1 + rho) + owed) return D;
  }
  return null;
}
