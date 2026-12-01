// THE MONTHLY ALLOWANCE OF NEW PAGES (METER1, v1.309.0; the owner, 1 Dec 2026: a number of new Positions, Transitions and
// Submissions pages a device opens in a calendar month, then a wall). Bundled into the deferred reader (reader.src.js), which is
// the one place an article is shown: `Reader.open` asks `meter()` once per article, between the fetch and the render.
//
// WHAT COUNTS. A page the player CHOSE: a map tap that stages a place, a URL arrival, Back/Forward, a search hit, a Browse or
// list row, a technique row inside a Principle or System, an article link, the pair switch. The app marks a chosen place in
// `rollFromPosition` (`_meterPick`, set when `staged` is true: every staging road and no roll start); the first article open
// after it spends the mark whatever it shows, so a mark never waits for a later landing; and every open through the reader's
// intent is chosen by definition. A page already on screen whole, opened again on purpose, stays whole and costs nothing. A landing reached by a move played inside a roll is FREE: shown whole, never added
// (the orchestrator's ruling A, 1 Dec: "playing the game is an incentive to never run out"; `countRollLandings` turns it over).
// Practice runs in the drawer and never reaches the reader, so it is never counted. Principles, Learning, Systems, legal pages,
// the root and Game Over are not under `NG_METER_PAGE` and never count.
// THE UNIT IS THE SITE: the path without its role (`/Positions/Mount` for /Top, /Bottom and the hub), because the reader shows a
// hub with either half; one credit opens the place's every page for the month. A re-open is free and writes nothing.
// MASTERED PAGES ARE FREE: the app's one test, `_answered(n)` (the map's inside gold, the seal's "Its questions are answered":
// the half's own deck at `deckMastery` 1, every card at stage 3 or more), read for the half the page names; a Defender page reads
// its Attacker half, the only deck the exchange has. A free page is neither counted nor walled.
// THE KEY, `bjj_meter`: a plain browser key beside `bjj_save_lines`, `{m: "YYYY-MM" (the device's local month), p: [site paths]}`.
// Never in the progress blob, never a setting, never read for an account: the allowance is per DEVICE, so no sync, pull or guest
// join can carry it (tests/meter.test.mjs scans every blob enumeration for it). Only this key is ever written.
// FAIL OPEN, every case: storage that cannot be read walls nothing; a damaged value is an empty month; a month that differs from
// the stored one (forward, or a clock set back) starts a fresh count, so a wrong clock never strands anyone; a write that throws
// (storage full) leaves the page open and uncounted.
// OFF BY DEFAULT: `on` is the build switch (a one-line commit turns it on); `?meter=on` turns it on for one visit, read once at
// boot by the app (`_meterQ`) and never stored. Off, nothing here reads or writes storage.
import { ngWireDeckName } from "./wire-keys.src.js";

// `limit` is the owner's number (30 for now). `quiet`: from this new page on, the page says how many are left.
// `action`: the wall's one action slot; "play" (Keep playing) is the only one built until the owner rules what else it offers.
export const NG_METER = { on: false, limit: 30, quiet: 21, countRollLandings: false, action: "play" };
export const NG_METER_KEY = "bjj_meter";
export const NG_METER_PAGE = /^\/(Positions|Transitions|Submissions)\//;
const ROLE = /\/(Top|Bottom|Attacker|Defender)$/i;

// THE MONTH IS THE APP'S OWN DAY (`_epochDay`: the device's local date, which journeys set through `__NG_EPOCH_DAY__`), read
// back as a UTC date because that day count is the local date laid on UTC midnights. [year, month 0-11] and its "YYYY-MM".
export const ngMeterYM = (day) => { const d = new Date(day * 864e5); return [d.getUTCFullYear(), d.getUTCMonth()]; };
export const ngMeterMonth = (day) => { const [y, m] = ngMeterYM(day); return y + "-" + String(m + 1).padStart(2, "0"); };
export const ngMeterSite = (path) => path.replace(ROLE, "");

/** This month as the device holds it: `{m, p}`, empty when absent, damaged or another month; null when storage cannot be read. */
export function ngMeterRead(store, month) {
  let raw;
  try { raw = store.getItem(NG_METER_KEY); } catch (e) { return null; }
  try {
    const v = JSON.parse(raw);
    if (v && v.m === month && Array.isArray(v.p)) return { m: month, p: v.p.filter((x) => typeof x === "string") };
  } catch (e) { /* damaged: an empty month */ }
  return { m: month, p: [] };
}
/** Add a site to this month, kept with what another tab stored since (re-read, then union). False when it cannot be written. */
export function ngMeterAdd(store, month, site) {
  const s = ngMeterRead(store, month);
  if (!s) return false;
  if (!s.p.includes(site)) s.p.push(site);
  try { store.setItem(NG_METER_KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
}
/** The half of a page that owns its questions: a position's seat, a technique's Attacker (a Defender twin has no deck). */
export function ngMeterHalf(app, hit) {
  const n = app.nodes[hit.idx];
  if (!n) return null;
  return n.ty === "positions" ? app.nodes[app._seatMember(hit.idx, hit.role)] : n.role === "defender" ? app.nodes[n.pi] : n;
}
/** The half's cards at the stage `_answered` asks for, and its card count: the same per-card test as `deckMastery`'s 1 (stage
 *  3 or more), resident or not, so `done == total` exactly when the page is free. Null when the half has no deck. */
export function ngMeterCards(app, half) {
  const role = half && { top: "Top", bottom: "Bottom", attacker: "Attacker" }[half.role];
  const key = role && ngWireDeckName(half) + "|" + role, d = key && app.flashcards?.decks?.[key];
  if (!d) return null;
  const cards = app._cardsOf(d);
  if (cards && cards.length) return [cards.filter((c) => app.cardStage(key, c) >= 3).length, cards.length];
  const n = d.n || 0, s = (app.stage && app.stage[key]) || {};
  if (!n) return null;
  let done = 0;
  for (const qh in s) if (!app._gradeGone(key, qh) && s[qh] >= 3) done++;
  return [Math.min(done, n), n];
}
export const ngMeterCardsLine = (c) => "This one opens for good when its questions are answered: " + c[0] + " of " + c[1] + " so far.";
