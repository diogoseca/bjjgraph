// THE MONTHLY ALLOWANCE OF NEW PAGES (METER1, v1.322.0; the owner, 1 Dec 2026: a number of new Positions, Transitions and
// Submissions pages a device opens in a calendar month, then a wall). Bundled into the deferred reader (reader.src.js), which is
// the one place an article is shown: `Reader.open` asks `meter()` once per article, between the fetch and the render.
//
// WHAT COUNTS. A page the player CHOSE: a map tap that stages a place, a URL arrival, Back/Forward, a search hit, a Browse or
// list row, a technique row inside a Principle or System, an article link, the pair switch, AND THE PLACE ANY ROLL STARTS FROM,
// whatever started it (the re-check of PR #479, N2, ruled: a row's Play from, Last rolls, Restart and the boot's first roll
// count like a map tap; until then they read as unchosen and filled the free list with no move played). The app marks every
// start in `enterLand` (`_meterPick`, set when `first`: `rollFromPosition` and `startRoll` are its only two callers so, pinned by
// tests/meter.test.mjs 8); the first article open after it spends the mark whatever it shows, so a mark never waits for a later
// landing; and every open through the reader's intent is chosen by definition. A page already on screen whole, opened again on
// purpose, stays whole and costs nothing.
// Practice runs in the drawer and never reaches the reader, so it is never counted. Principles, Learning, Systems, legal pages,
// the root and Game Over are not under `NG_METER_PAGE` and never count.
// A LANDING A PLAYED MOVE REACHED IS FREE FOR THE REST OF THE MONTH (the orchestrator's rulings A and 3, 1 Dec: "playing the game
// is an incentive to never run out"): shown whole, never counted, and its site joins the month's FREE list (`f`), so Back, its
// other side, a reload and a restored phone tab show it whole too. `countRollLandings` turns it over.
// THE UNIT IS THE SITE: the path without its role (`/Positions/Mount` for /Top, /Bottom and the hub), because the reader shows a
// hub with either half; one credit opens the place's every page for the month. A page in either list is never walled again.
// MASTERED PAGES ARE FREE: the app's one test, `_answered(n)` (the map's inside gold, the seal's "Its questions are answered":
// the half's own deck at `deckMastery` 1, every card at stage 3 or more), read for the half the page names; a Defender page reads
// its Attacker half, the only deck the exchange has. A free page is neither counted nor walled. AND A MASTERED PAGE GIVES ITS
// CREDIT BACK (ruling 2): the count against the limit is the number of opened sites (`p`) NOT mastered NOW (either half,
// `ngMeterMastered`), read at every decision, so 29 opened and one mastered are 29 used; the opened list itself is never trimmed
// (the re-check, N1, ruled), so a page opened this month stays open whatever its mastery later does.
// THE KEY, `bjj_meter`: a plain browser key beside `bjj_save_lines`, `{m: "YYYY-MM" (the device's local month), p: [opened sites],
// f: [free sites, landed by a played move]}` (`f` arrived with the review of PR #479; a stored `{m, p}` reads as `f: []`). Never in the
// progress blob, never a setting, never read for an account: the allowance is per DEVICE, so no sync, pull or guest join can carry
// it (tests/meter.test.mjs 6 and 7). Only this key is ever written.
// FAIL OPEN, every case, and SAID ONCE (traps §6.6: a fallback that never says it fired): storage that cannot be read or written
// throws here, and the reader's one guard (`meterFault`) shows the page whole, counts nothing, counts the fault and warns once in
// the console ("[meter] ..."); a damaged value is an empty month, said the same way. A month that differs from the stored one
// (forward, or a clock set back) starts a fresh count, so a wrong clock never strands anyone.
// OFF BY DEFAULT: `on` is the build switch (a one-line commit turns it on); `?meter=on` turns it on for one visit (the app sets
// `window.__NG_METER_VISIT__` at boot, never stored). Off, nothing here reads or writes storage.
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

const paths = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === "string") : []);
/** This month as the device holds it: `{m, p, f}`, empty when absent, damaged (`bad`) or another month. THROWS when storage
 *  cannot be read: the reader's guard fails open and says so. */
export function ngMeterRead(store, month) {
  const raw = store.getItem(NG_METER_KEY);
  let v = null, bad = false;
  try { v = JSON.parse(raw); } catch (e) { bad = true; }
  if (v != null && (typeof v !== "object" || Array.isArray(v))) bad = true;
  return v && v.m === month && !bad ? { m: month, p: paths(v.p), f: paths(v.f) } : { m: month, p: [], f: [], bad };
}
/** Write a month as read (THROWS when it cannot be written: storage full). */
export const ngMeterWrite = (store, s) => store.setItem(NG_METER_KEY, JSON.stringify({ m: s.m, p: s.p, f: s.f }));
/** Add a site to this month's counted (`p`) or free (`f`) list, kept with what another tab stored since (re-read, then union). */
export function ngMeterAdd(store, month, site, list = "p") {
  const s = ngMeterRead(store, month);
  if (!s[list].includes(site)) s[list].push(site);
  ngMeterWrite(store, s);
  return s;
}
/** The half of a page that owns its questions: a position's seat, a technique's Attacker (a Defender twin has no deck). */
export function ngMeterHalf(app, hit) {
  const n = app.nodes[hit.idx];
  if (!n) return null;
  return n.ty === "positions" ? app.nodes[app._seatMember(hit.idx, hit.role)] : n.role === "defender" ? app.nodes[n.pi] : n;
}
/** A site whose credit comes back: either of its halves mastered (`_answered`; a Defender twin never is, so a technique's is its
 *  Attacker). A site the graph cannot resolve keeps its credit. */
export function ngMeterMastered(app, site) {
  const n = app.nodes[app._nodeAndRoleForPath(site).idx];
  return !!n && [n, app.nodes[n.pi]].some((h) => h && app._answered(h));
}
/** The half's cards at the stage `_answered` asks for, and its card count: the same per-card test as `deckMastery`'s 1 (stage
 *  3 or more), resident or not, so `done == total` exactly when the page is free. Null when the half has no deck, or the ruleset
 *  masks it (as `_answered` does). */
export function ngMeterCards(app, half) {
  const role = half && { top: "Top", bottom: "Bottom", attacker: "Attacker" }[half.role];
  if (!role || app.rsAllowsIdx && !app.rsAllowsIdx(half.idx)) return null;
  const key = ngWireDeckName(half) + "|" + role, d = app.flashcards?.decks?.[key];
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
