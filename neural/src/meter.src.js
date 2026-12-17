// THE MONTHLY ALLOWANCE OF NEW PAGES (METER1, v1.338.0; the owner, 1 Dec 2026: a number of new Positions, Transitions and
// Submissions pages a device opens in a calendar month, then a wall). Bundled into the deferred reader (reader.src.js), which is
// the one place an article is shown: `Reader.open` asks `meter()` once per article, between the fetch and the render.
//
// WHAT COUNTS. A page the player CHOSE: a map tap that stages a place, a URL arrival, Back/Forward, a search hit, a Browse or
// list row, a technique row inside a Principle or System, an article link, the pair switch, AND A ROLL START THE PLAYER CHOSE
// (the re-check of PR #479, N2, and the last look's P11, ruled): every `rollFromPosition` start (a row's Play from, Last rolls,
// the history's Roll from, a capstone, a map tap, a share link's row, a URL, Back/Forward, a reading arrival). A start the APP
// chose (every `startRoll`: the front door's first roll, Restart, the restart after a roll ends or when no move is left; its place
// is the app's, by the "Where the roll starts" setting) is free like a landing a move reached. The app marks the player's starts
// in `enterLand` (`_meterPick`, set when `first` and not `arriving`: `rollFromPosition` calls `enterLand(true)`, `startRoll`
// calls `enterLand(true, true)`, its only two callers so, pinned by tests/meter.test.mjs 8); the first article open after it
// spends the mark whatever it shows, so a mark never waits for a later landing; and every open through the reader's intent is
// chosen by definition. A page already on screen whole, opened again on purpose, stays whole and costs nothing.
// Practice runs in the drawer and never reaches the reader, so it is never counted. Principles, Learning, Systems, legal pages,
// the root and Game Over are not under `NG_METER_PAGE` and never count.
// A LANDING A PLAYED MOVE REACHED, OR A START THE APP CHOSE, IS FREE FOR THE REST OF THE MONTH (the orchestrator's rulings A and 3, 1 Dec: "playing the game
// is an incentive to never run out"): shown whole, never counted, and its site joins the month's FREE list (`f`), so Back, its
// other side, a reload and a restored phone tab show it whole too. `countRollLandings` turns it over.
// THE UNIT IS THE SITE: the path without its role (`/Positions/Mount` for /Top, /Bottom and the hub), because the reader shows a
// hub with either half; one credit opens the place's every page for the month. A page in either list is never walled again.
// ONE COUNT RULE (`ngMeterCounts`, the last look's P9, ruled): a site counts unless it is MASTERED NOW, by the app's one test,
// `_answered(n)` (the map's inside gold, the seal's "Its questions are answered": a half's own deck at `deckMastery` 1, every card
// at stage 3 or more), on EITHER of its halves (a Defender twin has no deck, so a technique's is its Attacker's). The wall
// decision and the count read the same function, so they cannot disagree: a page whose opening would add nothing to the count
// (its site mastered, on its own half or the other) is never walled and not added; the count against the limit is the opened
// sites (`p`) that count NOW, read at every decision, so 29 opened and one mastered are 29 used (ruling 2); and the opened list
// is never trimmed (the re-check, N1), so a page opened this month stays open whatever its mastery later does.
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
// WALL2 (v1.410.0, the orchestrator's brief and the design he approved on 17 Dec 2026): THE APP TELLS THE EDGE WHO IS READING.
// With `METER_HOLD` on, site/allowance-edge.mjs judges every article GET, and a navigation carries no proof of a device or an
// account. Once the app knows the edge holds (the page it booted on carries the edge's paywall markup, or a page it fetched
// answered with `X-Bjj-Allowance`), its own page fetch says the device's count (`X-Bjj-Device`, which can only hold), a free claim
// when the page is free by this module's rules (`X-Bjj-Free`, which the edge admits into the connection's free list, bounded), and
// the session's token when signed in (`Authorization`, which the database checks). A page the edge judged is its verdict (ONE
// JUDGE PER PAGE): the reader shows its wall, with the same events, and this meter only records the page. An unlimited account is
// never walled by this meter: the database's `allowance_limit` answers, through `allowance_status()`. Every wait on the session or
// the database is bounded by NG_EDGE_MS; an answer that does not come in time fails open. With the hold off nothing new is sent,
// read or written. reader.src.js `page`, `proof`, `meter`, `unlimited`.
export const NG_EDGE_MS = 1500;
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
/** A site mastered now: either of its halves `_answered` (a Defender twin never is, so a technique's is its Attacker). A site the
 *  graph cannot resolve is not. */
export function ngMeterMastered(app, site) {
  const n = app.nodes[app._nodeAndRoleForPath(site).idx];
  return !!n && [n, app.nodes[n.pi]].some((h) => h && app._answered(h));
}
/** THE ONE COUNT RULE: does this site add to the month's count? Read by the wall decision, the count and the in-place opening. */
export const ngMeterCounts = (app, site) => !ngMeterMastered(app, site);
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
// WALLEV1 (v1.404.0, the orchestrator's brief of 16 Dec 2026): THE WALL SAYS WHAT HAPPENS AT IT, through the app's one capture path
// (`track`, app.src.jsx: `window.posthog` as the page installed it; nothing when the build has no key or the visitor opted out), in
// the app's `neural_<noun>_<verb>` naming. `neural_wall_shown`: once per page the reader opens and shows walled (`wallSeen`, after
// the render; a re-render of the same open sends nothing). `neural_wall_action`: once per press of a control on the wall, its
// `action` one of NG_WALL_ACTIONS' values ("keep_playing", "self_host") or "link" (a link in the wall's opening paragraph). WAS, in
// v1.404.0 only: "section_toggle", "section_undo" and "section_settings" on the reader's tile that holds the edge's wall (its ✕, and
// its hidden message's Undo and Settings). WALL2 (the orchestrator's ruling (a) on WALLEV1's finding 1) takes that tile's ✕ away:
// the edge's wall always shows, whatever the reader's "How it works" setting, so those three can no longer happen and are never
// sent; the setting itself is never rewritten (reader.src.js `tile`). Both events carry these five, and nothing else of the page: no text, no
// address, no account id. `surface`: "app", this module's wall (`wallUp`), or "page", the wall the edge served
// (site/allowance-edge.mjs, `[data-allowance-wall]`) inside the article the reader shows, the navigation's own or a fetched one.
// `signed_in`: the auth façade's synchronous answer (a stored session). `section`: Positions, Transitions or Submissions.
// `used`, `limit`: the wall's own numbers (the edge writes its verdict's on its wall), null when not whole numbers. With the hold
// off no wall is built and nothing is sent (e2e/journeys/wall-events.spec.ts).
export const NG_WALL_SHOWN = "neural_wall_shown", NG_WALL_ACTION = "neural_wall_action";
/** The wall's action slot (`NG_METER.action`) -> its `action`. A slot added there needs its name here (tests/meter.test.mjs 9).
 *  `host`: the self-host line at the foot of both walls (`NG_WALL_HOST`), sent as "self_host" instead of "link". */
export const NG_WALL_ACTIONS = { play: "keep_playing", host: "self_host" };
// WALL2 (v1.405.0, the owner, 17 Dec 2026: "we may show an alternative way, like self-host, during the paywall. That's not a CTA,
// that's not even a secondary CTA ... a link, some link text, underlined or something subtle"): ONE muted underlined text line at
// the foot of both walls, the app's (`wallUp`) and the edge's (site/allowance-edge.mjs `wallFor`, which cannot import this module:
// tests/meter.test.mjs 9 pins the two equal), to the repository's own page, in a new tab. `data-wall-host` marks it for the
// reader's link handler, which reports its press as `self_host`, never also as "link".
export const NG_WALL_HOST = { href: "https://github.com/diogoseca/bjjgraph", text: "Or host your own copy of this site" };
const whole = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
export function ngWallProps(surface, path, used, limit, auth) {
  let signedIn = false;
  try { signedIn = !!auth?.isAuthenticated?.(); } catch (e) { /* a façade that throws reads as signed out */ }
  return { surface, signed_in: signedIn, section: NG_METER_PAGE.exec(path)?.[1] ?? null, used: whole(used), limit: whole(limit) };
}
export const ngMeterCardsLine = (c) => "This one opens for good when its questions are answered: " + c[0] + " of " + c[1] + " so far.";
