// MASTER THE GAME'S LIST (L1, v1.290.0). The owner's U197 b (17 Nov 2026, the design round MASTER-R1): Master the game is
// "Positions you have been to", with a call to action ("When we click that button, we should go for the first item on the
// list and then reveal the navigation buttons. I don't want to have the section which reads 'Places you have been.'"),
// U199 a (gold marks and the number, never a total) and the orchestrator's five rulings on Part A2 (reports/mapasks.md):
//   - the rows the plan visits today come first, in THE PLAN'S OWN ORDER (S0's law, practice-queue.src.js), so the button
//     and the order agree by construction; a place the plan visits that you never stood on joins where the plan puts it,
//     marked "new" (ruling 3);
//   - then every other place in `explored` (the synced record of the seats you landed on, app `_exploredKeys`), nothing
//     due there; no new stored key (ruling 5);
//   - a row's sub line says what is due and, where the record already knows it, when you last ANSWERED or PLAYED there:
//     the newest of that seat's `srs`, `moves` and `flow` days. Never the word "visited": nothing stores a visit (ruling 5);
//   - an `explored` key that no longer resolves (a renamed position: the record is keyed by name) is COUNTED and the count
//     is said; it is never dropped silently (CLAUDE.md §6.6, ruling 5).
// Pure: no DOM, no app. The app hands in what it already holds (`resolve`, `lastDay`, `gold`) and paints what this returns.
// It rides the deferred gameplan bundle (re-exported by gameplan.src.js), so the eager core carries none of its words.
// Pinned by tests/master_list.test.mjs.

import { ngGameplanReviewed } from "./gameplan-debt.src.js";
import { ngPracticeItems } from "./practice-queue.src.js";
import { ngClozeLeft, ngClozePaint } from "./master-cloze.src.js";

const NG_MASTER_MARKS = 8;   // marks drawn at most; the number says the rest (U199 a: the number, never a total)

// "answered yesterday", "played 3 days ago": the day a row last saw an answer or a move, in words
export function ngMasterWhen(seen, day) {
  if (!seen || !Number.isFinite(seen.day) || !Number.isFinite(day)) return "";
  const n = Math.max(0, Math.floor(day - seen.day));
  const ago = n === 0 ? "today" : n === 1 ? "yesterday" : n < 14 ? n + " days ago" : n < 60 ? Math.round(n / 7) + " weeks ago" : Math.round(n / 30) + " months ago";
  return (seen.kind === "played" ? "played " : "answered ") + ago;
}

/**
 * The list. `plan`: the plan's visits in its order, [{seat, due, fresh}] (`due` the owed cards still to answer there today,
 * `fresh` its new ones; `seat` "Mount|Bottom", or null for cards no position holds). `explored`: the record's keys.
 * `resolve(key)`: {name, side, pos} for a node this ruleset draws (`pos` true for a position), false for one it does not
 * draw, null for a key that no longer resolves. `lastDay(key)`: {day, kind} or null. `gold(key)`: the shapes of the moves
 * the map paints gold there. `owed(key)`: the cards owed at a place, counted as the plan counts them (null: not known).
 * Returns {rows, owing, rest, unresolved, been}: `rows` the plan's; `owing` the other places that still owe cards, with
 * their count, above the rule (most owed first); `rest` the places with nothing due (newest answer first, then by name);
 * `unresolved` the keys counted and never shown; `been` how many positions the record holds in this ruleset (0: new).
 * A PLACE THAT OWES CARDS IS NEVER CALLED "nothing due" (L1-R1, the reader of PR #434, its finding 1: 3 cards 53 days
 * overdue sat under the rule as "nothing due" because the plan, at its day's 20, did not reach them).
 * EVERY PLACE THAT OWES CARDS HAS A ROW (L1-R2, the second reader's "unlisted owing place", 2 of 2; the orchestrator's
 * ruling): the list's set is today's plan ∪ the places in `explored` ∪ the places that owe a card (`owing`, the keys the
 * plan's own count holds). A place that owes and is in neither the record nor the plan had no row at all, and that is
 * every record from before `explored` was stored. Derived here, each time the list is drawn: nothing is stored for it, and
 * it does not count as a place you have been to (`been`).
 * `today(key)`: the cards answered at a place today; a row carries it (`today`) so the open place's figure can agree with
 * its count (the painter, `ngMasterSync`).
 */
export function ngMasterRows({ plan = [], explored = [], resolve, lastDay, gold, day, owed, owing: owes = [], today } = {}) {
  const been = new Set(explored), inPlan = new Set();
  const row = (seat, p, extra) => {
    const shapes = (seat && gold && gold(seat)) || [], seen = seat && lastDay ? lastDay(seat) : null;
    return { seat, name: p ? p.name : "Other cards", side: p ? p.side : "", marks: shapes.slice(0, NG_MASTER_MARKS), n: shapes.length,
      when: ngMasterWhen(seen, day), last: seen && Number.isFinite(seen.day) ? seen.day : -Infinity, today: (seat && today && today(seat)) || 0, ...extra };
  };
  const rows = [];
  for (const [visit, v] of plan.entries()) {
    const p = v.seat && resolve ? resolve(v.seat) : null;
    if (v.seat) inPlan.add(v.seat);
    const o = v.seat && owed ? owed(v.seat) : null;
    const r = row(v.seat, p || null, { visit, due: o != null ? o : v.due || 0, fresh: v.fresh || 0, isNew: !!v.seat && !been.has(v.seat) });
    // L2: a place's new things can be moves (`newMoves`, the cloze's): said as what they are
    const fresh = !v.newMoves ? "new cards" : v.newMoves >= r.fresh ? "new moves" : "new moves and cards";
    r.sub = [r.due ? r.due + " due" : r.fresh ? fresh : "done for today", r.when].filter(Boolean).join(" \u00b7 ");
    rows.push(r);
  }
  const rest = [], owing = [];
  let unresolved = 0, seats = 0;
  // the record's places, then the places that owe a card and are in neither the record nor the plan (L1-R2)
  for (const key of new Set([...been, ...owes])) {
    const mine = been.has(key), p = resolve ? resolve(key) : null;
    if (p === null) { if (mine) unresolved++; continue; }
    if (!p || !p.pos) continue;   // a node this ruleset does not draw, or not a position (a submission's side): not a place
    if (mine) seats++;
    if (inPlan.has(key)) continue;
    const o = owed ? owed(key) : null, r = row(key, p, { due: o || 0, fresh: 0, isNew: false });
    // what is owed there, always: "N due" above the rule; "nothing due" only when the plan's own count says nothing is owed
    r.sub = [o ? o + " due" : o === 0 ? "nothing due" : "", r.when].filter(Boolean).join(" \u00b7 ");
    (o ? owing : rest).push(r);
  }
  const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.side < b.side ? -1 : a.side > b.side ? 1 : 0);
  owing.sort((a, b) => b.due - a.due || byName(a, b));
  rest.sort((a, b) => b.last - a.last || byName(a, b));
  return { rows, owing, rest, unresolved, been: seats };
}

/**
 * The button's words (the orchestrator's L1 brief): "Start today's session" before the day's first answer, "Continue
 * today's session" after, the first position named under it with what is left of the goal ("Mount, bottom first · 13 to
 * go"); a new player's "Your first position: Mount, bottom"; the day's goal met, "Today's 20 are done" (`met`), with
 * "Keep practising" under it, which the app draws. `first`: the row the button opens, or null while nothing is ready.
 */
export function ngMasterStart({ done = 0, goal = 20, first = null, newPlayer = false, ready = true, more = false } = {}) {
  if (done >= goal) return { met: true, title: "Today's " + goal + " are done", sub: done + " answered · keep going if you like" };
  const title = done ? "Continue today's session" : "Start today's session";
  // nothing left in today's plan before the goal (fewer cards owed than the goal): the button deals the next round, and
  // says so; it never opens a place that has nothing left to ask (L1-R1)
  if (!first && ready && more) return { met: false, keep: true, title: "Keep practising", sub: done + " answered · the next round, worth most first" };
  if (!first) return { met: false, title, sub: ready ? "Nothing to practise here right now." : "Loading your positions…" };
  const at = first.side ? first.name + ", " + first.side.toLowerCase() : first.name;
  return { met: false, title, sub: newPlayer && !done ? "Your first position: " + at : at + " first · " + (goal - done) + " to go" };
}

// ── THE PAGE'S PAINTER (L1): the rows, the note and the button's words, painted through the app's own readers. It lives in
// this deferred bundle, not in the eager core (the eager gzip figure's per-change cap, tests/artifacts/payload_policy.json):
// the rows need the plan, so they never paint before this bundle is in anyway. The app keeps the skeleton, the press, the
// navigation and `openMasterAt` (app.src.jsx, `_masterSkeleton` and below), and calls this from `_masterPaint`.

// the plan's visits as the list shows them: one row a place, in the order the session holds them (the plan's own), with what
// is still to answer there today (an answer given today, here or anywhere, is no longer due)
function ngMasterPlanOf(app, s) {
  const seen = new Set(ngGameplanReviewed(app.srs, app._epochDay())), out = new Map();
  const rows = s.plan ? s.plan.due.concat(s.plan.fresh) : s.review ? s.review.rows : [];
  const put = (seat) => out.get(seat) || out.set(seat, { seat, due: 0, fresh: 0, newMoves: 0 }).get(seat);
  // L2: THE MOVES JOIN THE DAY. A place the plan visits for its moves alone has no deck in the session, and is a row all the
  // same, where the plan puts it (its visits' own order); what its cloze still has to ask counts with its cards: an owed
  // move is due, a new one is new
  if (s.plan && s.plan.order === "worth" && s.plan.moves) {
    const asked = new Set(s.plan.moves.map((m) => m.seat));
    for (const v of s.plan.visits) if (v.seat && asked.has(v.seat)) put(v.seat);
    for (const seat of asked) {
      const v = put(seat);
      for (const m of ngClozeLeft(app, s, seat)) { if (m.owed) v.due++; else { v.fresh++; v.newMoves++; } }
    }
  }
  for (const k of s.keys) {
    const r = rows.find((x) => x.key === k), seat = app._masterSeatOf(s, k);
    if (seat == null || (r && r.source === "place")) continue;
    const v = put(seat);
    if (!r) continue;
    const owed = r.owed || (s.review || r.kind === "due" ? r.questions : []);
    v.due += owed.filter((q) => !seen.has(q)).length;
    v.fresh += r.questions.filter((q) => !owed.includes(q) && !seen.has(q)).length + (r.pending || 0);
  }
  return [...out.values()].map((v) => ({ ...v, seat: v.seat || null }));
}
function ngMasterResolveIn(app, k) {
  const i = app.nodeForKey(k); if (i < 0) return null;
  if (!app.rsAllowsIdx(i)) return false;   // this ruleset does not draw it: not a row, and not lost either
  const bar = k.lastIndexOf("|");
  return { name: k.slice(0, bar), side: k.slice(bar + 1), pos: app.nodes[i].ty === "positions" };
}
// when you last ANSWERED or PLAYED at a place (ruling 5 of Part A2): the newest day of its cards (its own deck and the decks
// the plan files under it, `_practiceSeats`), its hidden moves' answers and the moves you played from it (`flow`)
function ngMasterSeenIn(app, k, decksOf) {
  let best = null;
  const up = (d, kind) => { if (Number.isFinite(d) && (!best || d > best.day)) best = { day: d, kind }; };
  for (const dk of [k].concat(decksOf.get(k) || [])) { const D = app.srs && app.srs[dk]; if (D) for (const q in D) up(D[q] && D[q][2], "answered"); }
  const i = app.nodeForKey(k), o = i >= 0 && app._ordById ? app._ordById.get(app.siteIdOf(app.nodes[i].id)) : null;
  const M = o != null && app.moves ? app.moves[o + "/" + (k.endsWith("|Bottom") ? "bottom" : "top")] : null;
  if (M) for (const mv in M) up(M[mv] && M[mv][2], "answered");
  for (const dev in app.flow || {}) { const P = app.flow[dev] && app.flow[dev][k]; if (P) for (const mo in P) up(P[mo] && P[mo][2], "played"); }
  return best;
}
// THE ROW'S GOLD IS THE MAP'S (U199 a), AND IT IS THE EAGER CORE'S SINCE L3 (v1.293.0): `app._placeGold(k)`, the shapes of the
// moves the map paints gold at a place, and `app._goldMark(shapes, n)`, the mark a row draws from them (app.src.jsx). They lived
// here as `ngMasterGoldIn` and in `ngMasterRowHTML`; a Last rolls row now says the same thing about the same place, Last rolls is
// eager, and one question answered in two places is already wrong in one of them (CLAUDE.md §6.5): so there is ONE function,
// where both lists can reach it, and this bundle only calls it. The mark's CSS (`.ng-mgold`) moved to challenge-ui.css with it.
// WHAT IS OWED AT EACH PLACE, COUNTED AS THE PLAN COUNTS IT (L1-R1, the reader's finding 1): the plan's own builder
// (`ngPracticeItems`, with the inputs `planSummary` hands it: the decks, the seat map `_practiceSeats` makes, the stage, the
// live set) and the law's own test for owed (a row due, not answered today, priced), each card at the place it is asked.
// `s.owedAt`: place → deck → its owed questions, so a press on a place outside today's plan asks exactly these (`_masterFree`).
// Null when the plan's game is not in (no count is known, and none is claimed).
function ngMasterOwedIn(app, s, game, map) {
  const day = app._epochDay();
  // L2: with the moves, as the plan is handed them (`_asksMoves`: never on "Multiple choice"). `s.owedMoves`: place → its
  // owed moves, heaviest first (the builder's own order), which a place outside today's plan asks as its cloze
  const moves = app._asksMoves() ? { moves: app.moves || {}, moveSeats: (app._practiceSeatsAt && app._practiceSeatsAt.mseats) || {} } : {};
  const built = game && game.status === "ok" ? ngPracticeItems({ day, srs: app.srs, stage: app.stage, decks: app._gameplanDecks(true), game, seats: map, live: app._ratingLiveNow(), ...moves }) : null;
  s.owedMoves = new Map();
  if (!built || built.status !== "ok") return (s.owedAt = null);
  const at = new Map();
  for (const it of built.items) {
    const r = it.row;
    if (!r || !it.seat || !(it.w >= 0) || !(r[0] <= day) || !(r[2] < day)) continue;
    if (it.kind === "move") {
      // the law's own test for an owed move: a whole row with its answer (a shorter one is a bad row, never asked)
      if (Array.isArray(r) && r.length >= 4 && r[1] > 0) (s.owedMoves.get(it.seat) || s.owedMoves.set(it.seat, []).get(it.seat)).push({ id: it.id, key: it.key, move: it.move, seat: it.seat, owed: true });
      continue;
    }
    if (it.kind !== "card") continue;
    const d = at.get(it.seat) || at.set(it.seat, new Map()).get(it.seat);
    (d.get(it.deck) || d.set(it.deck, []).get(it.deck)).push(it.id);
  }
  return (s.owedAt = at);
}
function ngMasterViewIn(app, s) {
  if (!app.nodes || !app.nodes.length) return null;
  const game = app._ratingGame(app._giMode === "nogi" ? "nogi" : "gi"), map = game && game.seats ? app._practiceSeats(game) : {}, decksOf = new Map();
  for (const dk in map) if (map[dk] !== dk) (decksOf.get(map[dk]) || decksOf.set(map[dk], []).get(map[dk])).push(dk);
  const at = ngMasterOwedIn(app, s, game, map), n = (k) => { let c = (s.owedMoves.get(k) || []).length; for (const q of (at.get(k) || new Map()).values()) c += q.length; return c; };
  // the cards answered at a place today: its own deck's and the decks the plan files under it, a question counted once;
  // and the moves answered there today (L2: a move answered is one, as a card is, so the open place's figure still agrees)
  const day = app._epochDay(), ms = (app._practiceSeatsAt && app._practiceSeatsAt.mseats) || {}, movesAt = new Map();
  if (app._asksMoves()) for (const st in app.moves || {}) {
    const seat = ms[st], rows = app.moves[st];
    if (seat && rows) for (const mv in rows) if (Array.isArray(rows[mv]) && rows[mv][2] === day) movesAt.set(seat, (movesAt.get(seat) || 0) + 1);
  }
  const today = (k) => {
    const seen = new Set();
    for (const dk of [k].concat(decksOf.get(k) || [])) { const D = app.srs && app.srs[dk]; if (D) for (const q in D) if (D[q] && D[q][2] === day) seen.add(q); }
    return seen.size + (movesAt.get(k) || 0);
  };
  // (the places that owe: a card, or a move the cloze asks)
  const v = ngMasterRows({ plan: ngMasterPlanOf(app, s), explored: [...(app._exploredKeys || [])], day,
    resolve: (k) => ngMasterResolveIn(app, k), lastDay: (k) => ngMasterSeenIn(app, k, decksOf), gold: (k) => app._placeGold(k), owed: at ? n : null,
    owing: at ? [...new Set([...at.keys(), ...s.owedMoves.keys()])] : [], today });
  v.unresolved += app._exploredBad || 0;   // damaged entries the loader skipped are counted with the places that no longer resolve (L1-R1)
  return v;
}
function ngMasterRowHTML(app, r, prog) {
  const e = (x) => app.escHTML(x);
  return '<i class="ng-mdot" data-side="' + e((r.side || "").toLowerCase()) + '"></i><span class="ng-mbody"><span class="ng-mname">' + e(r.name) + (r.side ? " <em>" + e(r.side) + "</em>" : "") +
    "</span><small>" + e(r.sub) + "</small></span>" + (prog ? '<span class="ng-mprog" data-master-prog="1">' + e(prog) + "</span>" : "") + (r.isNew ? '<span class="ng-mnew">New</span>' : app._goldMark(r.marks, r.n)) + '<span class="ng-mchev">›</span>';
}
// the rows: rebuilt when the set of places changes (the open card taken out first and put back under its row), else each
// repainted in place only when its words changed (a rewrite under a pointer swallows the press, FGD13's class)
function ngMasterSync(app, s, v) {
  const owing = v.owing || [], sig = v.rows.concat(owing).map((r) => r.seat).join("\n") + "\n|\n" + v.rest.map((r) => r.seat).join("\n");
  if (sig !== s.rowSig) {
    s.rowSig = sig; s.rowEls = new Map();
    // THE OPEN CARD IS NEVER TAKEN DOWN WITH THE ROWS: the rows around it are swapped and it stays connected, so a press held
    // on it lands (P1-D, practice-page.spec.ts) and its focus stays (‹ Back from a checkpoint, corridor-reach.spec.ts); it
    // goes under its own row through `_masterPlace`, which waits for a held press and keeps the focus
    const inside = s.ask.parentNode === s.rowsEl;
    const els = [], row = (r, group) => {
      const b = document.createElement("button"); b.type = "button"; b.className = "ng-mrow";
      b.setAttribute("data-master-row", r.seat || ""); b.setAttribute("data-master-group", group);
      s.rowEls.set(r.seat || "", b); els.push(b);
    };
    v.rows.forEach((r) => row(r, "plan"));
    owing.forEach((r) => row(r, "due"));   // owing, outside today's plan: after the plan's places, above the rule
    if ((v.rows.length || owing.length) && v.rest.length) { const hr = document.createElement("hr"); hr.className = "ng-mrule"; els.push(hr); }
    v.rest.forEach((r) => row(r, "rest"));
    if (inside) { for (const c of [...s.rowsEl.children]) if (c !== s.ask) c.remove(); s.ask.after(...els); }
    else s.rowsEl.replaceChildren(...els);
    if (!s.list) app._masterPlace(s, true);
    s.rowsNew = true;   // the core paints the deck rows again: a deck row that only repeats its place reads the rows (L1-R0)
  }
  // the open place's own deck: its row is not drawn (app.src.jsx, `_sessionRow`, L1-R0), so its count ("0/3") is the place's
  const k = !s.list && s.keys[s.idx], lr = k && s.live && app._masterSeatOf(s, k) === k ? s.live.rows.find((x) => x.key === k) : null;
  // THE OPEN PLACE'S FIGURE NEVER CONTRADICTS ITS COUNT (L1-R2, the second reader: "3 due" beside "0/2", the plan's share
  // of a place the day's goal cut). While a place that owes (or answered) cards is open, the figure is the PLACE's: the
  // cards answered here today over those plus what is still due here, so "x/y" and "N due" always say y − x = N. A place
  // with nothing due and nothing answered (new cards only) keeps its own deck's figure, as before.
  const open = s.czOpen != null ? s.czOpen : k ? app._masterSeatOf(s, k) : null;   // an open cloze is its place's open ask (L2)
  // ...a place asked for cards that were due (a free review of a place that owes nothing keeps its deck's figure too)
  const asked = open != null && (s.plan ? s.plan.due.concat(s.plan.fresh).some((x) => (x.owed ? x.owed.length : x.kind === "due") && app._masterSeatOf(s, x.key) === open) : !!s.review) || (s.czOpen != null && !!(s.cz && s.cz.get(open)));   // …or for its moves, in a cloze (L2)
  for (const r of v.rows.concat(owing, v.rest)) {
    const mine = open != null && (r.seat || "") === open, place = mine && r.seat && (r.due || (asked && r.today)) ? r.today + "/" + (r.today + r.due) : "";
    const el = s.rowEls.get(r.seat || ""), h = ngMasterRowHTML(app, r, place || (lr && r.seat === k ? lr.completed + "/" + lr.count : ""));
    if (el && el._ngHtml !== h) { el._ngHtml = h; el.innerHTML = h; }
  }
}
// the places' rows' own rules (the button, the slim line, the navigation and "Belt lessons" are challenge-ui.css's, eager:
// they show before this bundle is in), added once to the page (the CSP allows inline styles; app.src.jsx does the same)
const NG_MASTER_CSS = ".ng-mrow[data-on]{background:rgba(255,255,255,.035)}@media (hover:hover){.ng-mrow:hover{background:rgba(255,255,255,.035)}}.ng-mdot{flex:none;width:10px;height:10px;border-radius:50%;background:#5b8cff}.ng-mdot[data-side=bottom]{background:#d8607a}.ng-mdot[data-side=attacker],.ng-mdot[data-side=defender],.ng-mdot[data-side='']{border-radius:2px;background:#9fb0d8}.ng-mrow[data-on] .ng-mname{color:#eef1f6;font-weight:700}.ng-mrow[data-on] .ng-mchev{transform:rotate(90deg)}.ng-mprog{flex:none;font-size:10.5px;font-weight:600;color:#9ab0e0}.ng-mname em{font-style:normal;font-size:9px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#8fb0ff;margin-left:3px}.ng-mdot[data-side=bottom] + .ng-mbody em{color:#d8889e}.ng-mnew{flex:none;font-size:10.5px;font-weight:600;color:#7e8aa3}.ng-mrule{border:0;height:1px;background:rgba(150,170,210,.1);margin:8px 0}.ng-mnote{font-size:11.5px;line-height:1.5;color:#7e8aa3;margin:10px 0 0}";
export function ngMasterPaint(app, s) {
  if (!document.getElementById("ng-master-css")) { const st = document.createElement("style"); st.id = "ng-master-css"; st.textContent = NG_MASTER_CSS; document.head.appendChild(st); }
  const t = app.practiceToday(), v = (s.view = ngMasterViewIn(app, s));
  if (v) ngMasterSync(app, s, v);
  // AN EXPLORED KEY THAT NO LONGER RESOLVES IS COUNTED AND SAID (ruling 5; CLAUDE.md §6.6): a renamed position, never dropped in silence
  const txt = !v ? "" : [v.unresolved ? v.unresolved + (v.unresolved === 1 ? " place you reached is" : " places you reached are") + " no longer on the map." : "",
    !v.been ? "Play a roll and every position you reach joins this list, with the moves you remember there." : ""].filter(Boolean).join(" ");
  if (s.note.textContent !== txt) s.note.textContent = txt;
  s.note.hidden = !txt;
  if (v && v.unresolved && s.unresolvedBeat !== v.unresolved) { s.unresolvedBeat = v.unresolved; app.fx("master_unresolved", { n: v.unresolved }); }
  // the row the button opens: the plan's first place with something left to ask, never a finished one (L1-R1, the
  // orchestrator's ruling on the reader's finding 3); nothing left before the goal is "Keep practising", the next round
  ngClozePaint(app, s);
  const first = (s.first = (v && v.rows.find((r) => r.due || r.fresh)) || null), more = !!s.plan && s.plan.order === "worth";
  const w = ngMasterStart({ done: t.done, goal: t.goal, first, newPlayer: !!v && !v.been, ready: !!v && !!s.plan, more });
  // CARD FIRST (PUX1; the owner, 1 Dec 2026: "should instead show the first card open ready to be solved"): the page opens on
  // the card its button would open (`_masterStart`: the plan's first place with something left to ask, its cloze first), ONCE
  // per session (`s.auto`), after the paint that found it and after any press in flight (`_paneOwed`, `_afterPress`'s first
  // rule), so a press that landed first wins. Not `_afterPress` whole: its second rule waits for the pointer to leave the
  // drawer's list, and the pointer that pressed "Master the game" is still on it, so the card would wait for a mouse move.
  // Not when the player came for the list: a corridor door or a press on "Belt lessons" (the shelf unfolded, `s.beltsOpen`),
  // "Session details & queue" opened before the plan landed (FOLD1's player, practice-order.spec.ts), ≡ (the session's open
  // already spent), the day's goal met (its "Today's 20 are done" and "Keep practising" are the page then), nothing to ask
  // (the empty states are the list's words). Beat `master_card_first`, so the open is never silent (§6.6).
  // `s.auto`: 1 queued here, 2 SPENT by the list asked for again (≡, the one way back to it) or a door (`openMasterAt`). The queued open
  // asks again when it runs, since a press or a door can come between (PUX1-R1, the reader of PR #494, findings 1 and 4: it
  // was asked once, at the paint, and a door's own place, or a list the player had come back to, got today's first card).
  const folds = () => s.support && s.support.firstChild && s.support.firstChild.open;
  // THE EMPTY CARD FRAME (U266 a, app.src.jsx `_paintFrame`, `_unframe`) is lifted here when no card will open by itself:
  // the plan is in and this paint did not queue the open, or the queued open was given up (the list is the page then)
  if (s.list && !s.auto && !s.beltsOpen && !folds() && v && s.plan && first && !w.met) {
    s.auto = 1;
    const go = () => { if (s.auto === 1 && app._session === s && s.list && !s.beltsOpen && !folds() && app._sessionInline()) { app._masterStart(s); app.fx("master_card_first", { seat: first.seat || "" }); } else if (s.list) app._unframe(s); };
    Promise.resolve().then(() => { if (app._panePress) (app._paneOwed || (app._paneOwed = [])).push(go); else go(); });
  } else if (s.list && !s.auto && v && s.plan) app._unframe(s);
  return { w, open: !!first || !!w.keep || (!v && s.keys.length > 0) };
}

// ── THE CARD'S LOOK, IN ONE PLACE (v1.400.0; the owner's lab, patches #39 to #82, settled 3 to 4 Dec 2026; PUX1's belt line,
// next-place peek and ≡ are gone: #45, #55, #43). The card is one dark sheet laid over the sidebar (its frame is eager,
// challenge-ui.css, so it stands before this bundle is in): the open place's row as its header ("Side Control · Bottom",
// "New" in quiet gold, no count and no gold tally, #76; hidden on a "Guess the moves" card, whose question names the place,
// #78), the kind of card in quiet
// text, the question, the answers; then the bar, ONE clear action at a time, an outline pill (#69): Show, then ›. Every
// value is the lab's: the sheet #0b0d18 (#58), 26 px sides (#79: the page's 16 and the section's 10), the type (#60), the
// multiple choice (#54, no dots #73, fitted #75), no reason, keys or "Shares cards with N other decks" (#54, #74; "More new
// cards" left the card on dev already, PUX1: it stands on the list while cards are asked). The session's end card stays,
// with "More new cards" under it (the lab never reached that end), compact enough to stand in the 390×631 card: no 🎉, a
// tighter pad (P1-C).
// While a card is open in the shown drawer (`html[data-practice-card]`, `ngCardFlag`) the landing's card and the article page
// behind are put away or dimmed too
// (#48, #82), and on a computer a pill under the map shows the card's own article (#49, `ngArticlePill`).
const P = ".ng-drill[data-practice-page] ", C = P + "[data-master-card]", B = P + ".ng-mbar", ON = "html[data-practice-card] ";
export const NG_PRACTICE_LOOK = {
  pill: "background:transparent!important;border:1.5px solid rgba(241,243,249,.7)!important;color:#f4f6fb!important;font-size:15px!important;font-weight:700!important;opacity:1!important",
  quiet: "background:transparent!important;border:1px solid rgba(203,212,230,.28)!important;color:#c7cde0!important;font-size:14px!important;font-weight:600!important;opacity:1!important",
  dim: "opacity:.14!important;filter:saturate(.3)!important",
};
export const ngMasterLookCSS = (L) =>
  // one ask on the card: the open place's row (its header), the ask; never the belt, the slim line, the other rows, the rule
  C + ">:is([data-master-top],[data-master-slim],[data-master-note],[data-plan-more],[data-master-details])," + P + "[data-master-card=ask]>:is([data-master-belts],[data-master-shelf])," + C + ">[data-master-rows]>:not([data-master-ask]):not([data-on]),[data-master-ask] :is(p[data-gameplan-reason],p[data-gameplan-reason]~details,[data-mini-graded])," + P + "[data-mini-deck]>div:has(>span.mt)," + P + "[data-mini-deck]>div:has(>[data-mini-q])>div:not([data-mini-q]):not(.mx-kind),.ng-mbar>[hidden]," + P + ".ng-mrow[data-on]:has(+[data-cz]){display:none!important}" +
  // THE LIST'S BELT LINE (PUX1, the owner's 1 Dec words: "more discrete… less contrasting text or more transparent, and left
  // and right margins or padding smaller than the next or previous elements which fits strange"; the lab's patch #39). #45
  // took the belt line off the CARD only: the list (a corridor door, the day's goal met, the planner cold) still draws it,
  // and without these rules it carries the drawer row's inset (helmet.html `.ng-dr-rank`, 41 px left for an icon this page
  // has not, 12 right) inside the sheet's own edges. Its edges are the list's (no side margin), 12 px under it, the bar at
  // .75, the number 12 px, the line 11.5 px and muted. Pinned by practice-card-first.spec.ts ("the belt line is on the list").
  "[data-master-top] .ng-dr-rank{margin:0 0 12px}[data-master-top] .ng-dr-rank-top{opacity:.75}[data-master-top] .ng-belt-num{font-size:12px;color:#aab2c8}" +
  "[data-master-top] .ng-dr-rank-line{font-size:11.5px;color:rgba(154,162,189,.8)}[data-master-top] .ng-dr-rank-line b{color:#c0c7da;font-weight:650}" +
  // THE CARD'S OWN TITLE UNFOLDS THE LIST (v1.400.0, route 4; MEDAL-LAB's recommendation, Cobbler's "build the route you
  // recommend", 9 Dec 2026): the header is a press (`ngMasterUnfold`), its ⌄ quiet after the place's name in the bar's ink, no
  // border; a "Guess the moves" card's place line carries the same ⌄ (master-cloze.src.js, `.mx-unfold`). LAB PARITY (the owner:
  // 3987 is what is intended, 10 Dec 2026): the row stays where the lab draws it, the list row's own 8 px out on each side and
  // 4px 8px inside (#55), a 44 px press; its name 28 px in
  C + " .ng-mrow[data-on]{padding:4px 8px;background:none}" + C + " .ng-mrow[data-on] :is(.ng-mchev,.ng-mprog,.ng-mgold,.ng-mbody small){display:none}" +
  C + " .ng-mrow[data-on] .ng-mbody{display:flex;align-items:center}" + C + " .ng-mrow[data-on] .ng-mname{min-width:0}" +
  C + " .ng-mrow[data-on] .ng-mbody::after{content:'›';flex:none;margin-left:10px;transform:rotate(90deg);font-size:18px;line-height:1;color:#8f98b5}" +
  "@media (hover:hover){" + C + " .ng-mrow[data-on]:hover .ng-mbody::after{color:#c7cde0}}" +
  C + " .ng-mrow[data-on] .ng-mname{font-size:15px;font-weight:600;line-height:1.3;color:#e9ecf4}" + C + " .ng-mname em{font-size:13px;font-weight:500;letter-spacing:0;text-transform:none;color:#8f98b5!important}" + C + " .ng-mname em::before{content:'· ';color:#5d6580}" +
  C + " .ng-mnew{font-size:11.5px;font-weight:600;color:#e9cf98}" +
  C + " [data-session-complete]{padding:12px 14px!important}" + C + " [data-session-complete]>div:first-child{display:none}" + C + " [data-session-done-title]{margin-bottom:4px!important}" +
  C + " [data-session-done-title]+div{margin-bottom:8px!important}" + C + " [data-session-complete]>div:has(+button){padding:10px 12px 8px!important;margin-bottom:10px!important}" +
  // LAB PARITY: the deck's own 8 px inside the section's 10 (the eager rule the trim, e5a0c8b65, took for dead), so a multiple
  // choice stands on the cloze's 26 px sides (#79); its kind tag 11 px under the header, #54's 6 px over it and the 3 px the
  // lab's tag, an inline box, sat down its line (here a block)
  P + "section.ng-practice-cards[data-session]{border:0;padding:0 10px}" + P + "section.ng-practice-cards div:focus{outline:none}" + P + "[data-mini-deck]{padding:0 8px 8px!important}" + P + "[data-mini-deck]>div:has(>[data-mini-q]){border:0!important;background:none!important;padding:9px 0 4px!important;box-shadow:none!important}" +
  P + ".mx-kind{font-size:12px;font-weight:500;line-height:1.3;color:#8f98b5;margin:2px 0 6px}" + P + "[data-mini-q]{font-size:17px!important;font-weight:600!important;line-height:1.3!important;color:#f1f3f9!important;letter-spacing:-.005em}" +
  P + "[data-mini-a]{margin-top:12px!important;border:1px solid rgba(150,170,210,.14)!important;border-radius:12px!important;background:rgba(255,255,255,.045)!important;padding:12px 14px!important;font-size:14px!important;line-height:1.45!important;color:#dfe4f0!important}" +
  // multiple choice (#54): no frame, the answers one line each at one shared size (`ngFitCard`), a letter in a ring; once
  // answered a ring only, on the rows' plain fill (LAB PARITY: #58's .045 over #54's tints)
  P + "[aria-label='Answer options']{gap:8px!important;margin-top:12px}" +
  P + "[data-practice-mc-opt]{display:block!important;min-height:48px;padding:11px 14px!important;border-radius:12px!important;border:1px solid rgba(150,170,210,.18)!important;background:rgba(255,255,255,.045)!important;font-size:14px!important;font-weight:500;line-height:1.35!important;color:#dfe4f0!important;white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}" +
  P + "[data-practice-mc-opt]>b{display:inline-grid;place-items:center;vertical-align:middle;width:24px;height:24px;margin:-3px 12px 0 0!important;border-radius:50%;border:1px solid rgba(150,170,210,.3);font-size:11px;font-weight:700!important;color:#9aa6c2!important}" +
  "@media (hover:hover){" + P + "[data-practice-mc-opt]:not([aria-disabled=true]):hover{border-color:rgba(158,163,255,.5)!important;background:rgba(110,140,255,.07)!important}}" + P + "[data-practice-mc-opt][aria-disabled=true]:not([data-mc-result]){opacity:.5}" +
  P + "[data-mc-result=correct]{border-color:rgba(126,224,168,.7)!important;color:#eafff2!important}" + P + "[data-mc-result=correct]>b{background:#7ee0a8;border-color:#7ee0a8;color:#0f1a14!important}" +
  P + ":is([data-mc-result=plausible],[data-mc-result=trap]){border-color:rgba(255,150,110,.65)!important}" + P + ":is([data-mc-result=plausible],[data-mc-result=trap])>b{background:rgba(255,150,110,.9);border-color:transparent;color:#1f120c!important}" +
  P + "[data-mc-result=wrong]{border-color:rgba(255,110,110,.6)!important}" + P + "[data-mc-result=wrong]>b{background:rgba(255,110,110,.9);border-color:transparent;color:#1f0c0c!important}" +
  // the bar (#60, #69, #72, #77): ‹ 44 px, the action, › 56 px, all 46 px tall; the action an outline pill, the way back to
  // the answers ("Try again", "Hide", "Review again") quiet; › a plain arrow until it is what leads on
  B + "{gap:6px;justify-content:space-between}" + B + ">button{height:46px!important;min-height:0;border-radius:999px!important;box-shadow:none!important}" +
  B + ">:is(.mp,.mn){width:44px!important;border:1px solid transparent!important;background:transparent!important;color:#8f98b5!important;font-size:18px!important}" + B + ">.mn{width:56px!important}" + B + ">:is(.mp,.mn):disabled{opacity:.35}" +
  "@media (hover:hover){" + B + ">button:not(:disabled):hover{background:rgba(255,255,255,.06)!important}}" +
  // H1 (the reader of PR #526; Cobbler's ruling): after "Try again" › says what it will write, "Not known ›", in the "Review
  // again" ink, whole at 390 (it grows from 56 px to its words)
  B + ">.mn[data-cz-miss][data-cz-step]:not(:disabled){width:auto!important;padding:0 14px!important;white-space:nowrap;font-size:14px!important;font-weight:700!important;border-color:rgba(232,150,107,.55)!important;color:#f0c4ad!important}" +
  B + ">:is(.mr[aria-pressed=false]:not(:disabled),[data-cz-show],[data-cz-peek][aria-pressed=false],[data-mini-got])," + B + ">.mn[data-lead]:not(:disabled)," + B + ":is(:has(>.mr[hidden]),:has(>.mr[aria-pressed=true]))>.mn:not(:disabled){" + L.pill + "}" +
  B + ">:is(.mr[aria-pressed=true],[data-cz-hide],[data-cz-peek][aria-pressed=true],[data-mini-again]){" + L.quiet + "}" + B + ">:is([data-mini-again],[data-mini-got]){font-size:13px!important;white-space:nowrap}" + B + " kbd{font-size:10px!important;opacity:.55!important;border-radius:999px!important}" +
  B + ">.mr:disabled{border:0!important;background:none!important;color:#6f7894!important;font-size:13px!important;font-weight:500!important;opacity:1!important}" +
  // a multiple choice's own ‹ › (LAB PARITY, #60 and #69): 44×48, and once answered › the 64×44 pill (the cloze keeps #72's)
  B + ":is(:has(>.mr:disabled),:has(>.mr[hidden]))>:is(.mp,.mn){width:44px!important;height:48px!important}" + B + ":has(>.mr[hidden])>.mn{width:64px!important;height:44px!important}" +
  // the page behind the open card: the landing's card put away (#48), the article page dimmed but its title (#82)
  ON + ":is(.ng-landcard,.ng-landstack,.ng-landnav,.ng-optionrow,.ng-landfilm,.ng-landcard *,.ng-optionrow *,.ng-landfilm *){visibility:hidden!important;pointer-events:none!important}" +
  ON + ":is(#quartz-body .center>:not(.page-header),#quartz-body .center>.page-header>:not(.popover-hint),#quartz-body .center>.page-header>.popover-hint>:not(.article-title),#quartz-body>:not(.center),#sidebar-overlay,body>.search){" + L.dim + ";transition:opacity .35s,filter .35s}" +
  ".ng-artpill{display:none;position:fixed;bottom:22px;left:calc(180px + 50vw);transform:translateX(-50%);z-index:60;align-items:center;height:36px;padding:0 16px;border-radius:999px;border:1px solid rgba(150,170,210,.24);background:rgba(18,21,38,.86);backdrop-filter:blur(10px);gap:6px;color:#cbd4e6;font:inherit;font-size:13px;font-weight:600;cursor:pointer;pointer-events:auto}" +
  // its chevron drawn, out of its name (LAB PARITY, #49)
  ".ng-artpill i{width:7px;height:7px;border-right:1.6px solid;border-bottom:1.6px solid;transform:translateY(-2px) rotate(45deg)}.ng-artpill[data-art-on] i{transform:translateY(2px) rotate(-135deg)}" +
  "@media (min-width:1024px){" + ON + ".ng-artpill:not([hidden]){display:flex}}" +
  // the article stays away after the card (#48), its game does not: once no card is open (Esc, the fold, the list) a running
  // roll's hand, which a page's reader holds, is in sight and playable again (last-rolls-places.spec.ts, "Practise here, Esc, a move")
  "html:not([data-practice-card]) .ng-reader[data-reader-practice] .ng-reader-game{visibility:visible}";

// THE QUESTION IN 2 OR 3 LINES, EACH ANSWER IN ONE (the owner's lab #75), measured on the open card after each draw: the
// question at 17 px down to 15 on two lines, else three lines from 17 down to 13; the answers at one shared size, 14 px
// down to 11, until every one fits its line (past that, an ellipsis). Inline and `important`: the look above sets the base.
function ngFitCard(app) {
  const m = app._openMini, w = m && m.el && m.el.querySelector("[data-mini-deck]"), q = w && w.querySelector("[data-mini-q]");
  if (!q || !q.offsetWidth) return;
  const set = (e, px) => e.style.setProperty("font-size", px + "px", "important"), fits = (px, n) => { set(q, px); return q.offsetHeight <= Math.ceil(px * 1.3 * n) + 1; };
  let px = 17;
  while (px > 15 && !fits(px, 2)) px -= 0.5;
  if (!fits(px, 2)) { px = 17; while (px > 13 && !fits(px, 3)) px -= 0.5; }
  const o = [...w.querySelectorAll("[data-practice-mc-opt]")];
  for (let a = 14; o.length && a >= 11; a -= 0.5) { o.forEach((e) => set(e, a)); if (o.every((e) => e.scrollWidth <= e.clientWidth)) break; }
}
// THE PAGE FOLLOWS THE OPEN CARD (the owner's lab #48): its place becomes the address and the title (a replace, so Back
// is not filled with cards) and the article reader is put away (`_putReaderAway`'s "practice" latch, which the fold keeps:
// the article stays away until you go somewhere else); the map already glides to it and lights it (`_cardLook`, the
// cloze's `ngClozeMap`). The place: the open cloze's seat, else the open deck's, on the side the card is about.
// THE LIST GIVES THE ADDRESS BACK (LAB PARITY, v1.400.0, G20): route 4's list is no card, so the address and the title go
// back to what they were before the card took them (the session's `origin`, as the fold writes them, `_exitStudyTo`), which
// is also the page the map shows there (the look is the card's, and goes with it); the card's article goes with the card.
// The next card takes the address again. A page reached meanwhile becomes the origin (`pageArrival`, REFSEARCH-R1).
function ngCardPage(app, s) {
  const k = s.list ? null : s.czOpen != null ? s.czOpen : s.keys[s.idx || 0], i = k ? app.nodeForKey(k) : -1;
  const at = i >= 0 ? app._seatMember(i, k.endsWith("|Bottom") ? "bottom" : "top") : -1, o = s.origin;
  if (s.list && s.pageAt != null) {
    if (s.artOn) app._putReaderAway("practice");
    s.pageAt = null; s.artOn = false;
    if (o) app._writeUrl(o.path, o.mark ? { ngMap: true } : {}, true, o.title);
  }
  if (at >= 0 && s.pageAt !== at) {
    s.pageAt = at; s.artOn = false;
    app._putReaderAway("practice");
    app._pushUrl(app._nodeUrlPath(at), { ngNode: app.nodes[at].id }, true);
  }
  ngArticlePill(app, s, at);
}
// "SHOW ARTICLE ⌄" / "HIDE ARTICLE ⌃" (the owner's lab #49): on a computer (1024 px and up, the CSS above), centred under the
// map, the open card's own article, read beside the card (no intent: the drawer stays, no history entry), and put away
// again; a new card or the fold puts it away (`ngCardPage`, `_exitStudyTo`). On the root plane, as the cloze's pill is.
function ngArticlePill(app, s, at) {
  let p = app._artPillEl;
  if (!p || !p.isConnected) {
    p = app._artPillEl = document.createElement("button"); p.type = "button"; p.className = "ng-artpill"; p.setAttribute("data-card-article", "1");
    p.innerHTML = '<span></span><i aria-hidden="true"></i>';   // its label, and its chevron drawn (LAB PARITY, #49)
    p.onmousedown = (e) => e.preventDefault();   // a mouse press leaves the keys with the card (Space, ⏎), not on the pill
    (app.__ngRoot || document.body).appendChild(p);
  }
  p.onclick = () => {
    const x = app._session;
    if (!x || x !== s || s.pageAt == null) return;
    s.artOn = !s.artOn;
    if (s.artOn) app._readArticle(app._nodeUrlPath(s.pageAt), false, false); else app._putReaderAway("practice");
    ngArticlePill(app, s, s.pageAt);
  };
  const h = s.artOn ? "Hide article" : "Show article";
  if (p.firstChild.textContent !== h) p.firstChild.textContent = h;
  p.toggleAttribute("data-art-on", !!s.artOn);
  p.hidden = at < 0;
}
// "MORE NEW CARDS" (the player's own press for new cards past the plan, ANKI1-R1) lives on the list while cards are asked, so
// under the open card nothing else shows; with the session done it stands under the end card again, where P1-C put it
// ("finishing … puts the end card and Keep practising on screen", practice-page.spec.ts), and on the list whenever the list
// is shown (a door after the end: the end card is hidden with the card view, and the press must not go with it)
function ngMorePlace(s, page) {
  if (!s.more || !page || !s.end) return;
  if (!s.list && s.completion && s.completion.querySelector("[data-session-complete]")) { if (s.more.parentNode !== s.end) { s.end.appendChild(s.more); s.more.scrollIntoView({ block: "nearest" }); } }
  else if (s.more.parentNode !== page) s.note.after(s.more);
}
/**
 * THE CARD STATE, from `_masterDock`, which runs after every draw of the open ask and every mode change: the page wears
 * `data-master-card` while a card is open (the CSS above shows the one ask), "More new cards" lives with the list while
 * cards are asked (`ngMorePlace`), the planner seat's plan row has its place in the belt block (`data-master-plan`, empty until
 * that row lands), the page follows the card (`ngCardPage`) and its question and answers are fitted (`ngFitCard`). Written only
 * when changed (a rewrite under a pointer swallows the press, FGD13's class).
 */
// THE ONE FLAG ON <html> FOR AN OPEN CARD IN THE SHOWN DRAWER (`data-practice-card`), read by the rules above that reach
// outside the drawer. Not an `html:has()`: that re-styled the whole page on every map frame, twenty times the frame's cost
// (early-presses.spec.ts's flight under a kept session). From `ngMasterCard` and the drawer's layout (`_layoutPane`).
// THE DIMMED SIDEBAR IS INERT WHILE PRACTISING (v1.400.0; the routes critic, 9 Dec 2026): it took no pointer (challenge-ui.css)
// but its 12 controls stayed Tab stops, a dead "Master the game" row among them, between the head and the card. `inert` hit-tests
// as pointer-events:none, so a press on it still lands on the drawer and folds the card (app.src.jsx, the drill's capture); the
// head (the logo, the ✕) keeps its presses. Lifted with the page's marker (`_layoutPane` asks here after each toggle of it)
export function ngCardFlag(app) {
  const d = app.drillRef.current, on = !!d && d.hasAttribute("data-practice-page");
  document.documentElement.toggleAttribute("data-practice-card", on && d.style.display !== "none" && !!d.querySelector("[data-master-card]"));
  for (const r of [app.explorerToolsRef, app.explorerListRef, app.dossierRef]) { const el = r && r.current; if (el && el.inert !== on) el.inert = on; }
}
// THE TITLE'S PRESS (route 4): mouse, touch, ⏎ or Space on the open place's row, the ⌄ on a cloze's place line, or the open
// deck's own row where a card has no place row over it (a deck More new cards added, a loose card: its › already turned down,
// and in practice its press did nothing), folds the card back into the list it came from (`_masterList`: the session and every
// answer kept, that row in place) and puts the focus on the list's Start/Continue. One capture on the page (the drawer's list
// lives as long as the app), ahead of the rows' own press, which would open the same place again
function ngMasterUnfold(app, e, page) {
  const x = app._session, t = e.target.closest && e.target.closest('.ng-mrow[data-on],[data-master-unfold],[data-session-row][aria-expanded="true"]');
  if (!t || !x || !x.practice || x.list || !x.cta || !page.contains(t)) return;
  e.stopPropagation();
  const seat = x.czOpen != null ? x.czOpen : app._masterSeatOf(x, x.keys[x.idx]);
  app._masterList(x);
  const b = x.cta.querySelector("[data-master-start]"), row = x.rowEls && x.rowEls.get(seat);
  (b && !b.disabled ? b : row)?.focus();
}
export function ngMasterCard(app, s) {
  const page = s.top && s.top.parentNode;
  if (!page || !s.rows) return;
  if (!document.getElementById("ng-master-look")) { const st = document.createElement("style"); st.id = "ng-master-look"; st.textContent = ngMasterLookCSS(NG_PRACTICE_LOOK); document.head.appendChild(st); }
  // A LESSON FROM THE SHELF KEEPS ITS LADDER (dev's own rule, challenge-curriculum.spec.ts: "its deck opens in the session, the
  // ladder staying put"): a card the player opened from Belt lessons (its row's `source` "lesson", or a curriculum lesson
  // the plan does not hold) shows with the shelf still under it ("shelf"); today's own asks show the card alone ("ask")
  const k = s.keys[s.idx || 0], r = k != null && s.plan ? s.plan.due.concat(s.plan.fresh).find((x) => x.key === k) : null;
  const shelf = !s.list && s.czOpen == null && (r ? r.source === "lesson" : !!(app._lessonIndex && app._lessonIndex[k]));
  if (s.list) page.removeAttribute("data-master-card"); else if (page.getAttribute("data-master-card") !== (shelf ? "shelf" : "ask")) page.setAttribute("data-master-card", shelf ? "shelf" : "ask");
  ngCardFlag(app);
  // the title is the card's disclosure (route 4): named for its press while it heads a card, the list's own row again after
  if (!page._ngUnfold) { page._ngUnfold = 1; page.addEventListener("click", (e) => ngMasterUnfold(app, e, page), true); }
  for (const r of s.rowEls ? s.rowEls.values() : []) {
    const [n, sd] = (r.getAttribute("data-master-row") || "").split("|");
    if (!s.list && r.hasAttribute("data-on")) { r.setAttribute("aria-expanded", "false"); r.setAttribute("aria-label", (n || "Other cards") + (sd ? ", " + sd.toLowerCase() : "") + ": show the list"); }
    else if (r.hasAttribute("aria-expanded")) { r.removeAttribute("aria-expanded"); r.removeAttribute("aria-label"); }
  }
  // the first ask drawn whole fills the empty frame (U266 a): a cloze, or a card whose deck is in (not "Loading N cards…").
  // The ask's focus (a cloze's `ngClozeShow`, a card's opener in app.src.jsx: Space and the arrows follow it) cannot land on
  // a hidden frame, so it is given here, unless the player put it somewhere outside the drawer meanwhile
  if (s.frame && !s.list && !s.ask.querySelector("[data-mini-deck-state=pending],[data-mini-deck-state=loading]")) {
    s.frame = false; app._paintFrame();
    const f = document.activeElement, d = app.drillRef.current, el = s.czOpen != null ? s.czHost : app._openMini && app._openMini.el;
    if (el && d.contains(el) && (!f || f === document.body || d.contains(f))) el.focus({ preventScroll: true });
  }
  // THE BELT READS AFTER EACH ANSWER (BELTROW, PUX1): the number is read again when the knowledge moved (a card's answer, a
  // cloze's grade: the revisions `rating()` keys its cache on, so a read with nothing moved costs nothing), for the list's
  // own belt row and the drawer's
  const rev = (app._knowledgeRevision || 0) + "/" + (app._movesRev || 0);
  if (!s.list && s.beltRev !== rev) { s.beltRev = rev; app._askBeltRow(); }
  if (s.support) s.support.setAttribute("data-master-details", "1");
  ngMorePlace(s, page);
  // the end card lands after this paint (`_paintGameplanProgress`), so its slot is watched: "More new cards" goes under it then
  if (s.completion && s.completion._ngMore !== s) { s.completion._ngMore = s; new MutationObserver(() => ngMorePlace(s, s.top && s.top.parentNode)).observe(s.completion, { childList: true }); }
  if (!s.top.querySelector("[data-master-plan]")) { const d = document.createElement("div"); d.setAttribute("data-master-plan", "1"); s.top.appendChild(d); }
  if (!app.deckShown) return;
  ngCardPage(app, s);
  if (s.czOpen == null && !s.list) requestAnimationFrame(() => app._session === s && ngFitCard(app));
}

// ── THE SETTLED HOVER (PUX1; the owner, 1 Dec 2026: hovering a node is the same as navigating to it, "just not with the
// article"). Once a frame while the game is held (`_tick`), the eager core asks here; a hover that settles is the app's one
// look (`_lookAt(i, 2)`: select's framing, the name, the light). Its rules, all here:
//   - it SETTLES after the pointer has rested `settle` s on one orb (the pointer's last move, `_hover.t`), a MOUSE only (touch
//     has no hover: a tap stays select), never over a running roll (the caller asks only while `paused`), never in a film;
//   - the orb you stand on, or the one already in focus, is not flown to again;
//   - after a hover's flight, hover is DEAF until the pointer has moved `deaf` px: the flight slides another orb under a still
//     pointer, and flying to it would be the jump the owner named;
//   - the pointer OFF THE MAP (on the drawer, off the window) for `leave` s lets the hover's look go and the camera STAYS where
//     it is, except that while a Practice card is asked the look goes back to that card's node, so the map still shows what
//     is being asked. Over the map's empty space it stays: `_hover` is null there too, which is why the map is asked of the
//     pointer's own target (the first cut read `_hover` and flew back after every flight that left no orb under the pointer);
//   - a pan, a pinch, the wheel or a press ends it as they end every hold (`releaseCamera`), and so does the game resuming;
//   - never while a cloze is open: the cloze holds the map on its place (PUX1-R1, the reader of PR #494);
//   - under reduced motion the look is put there at once, as the app's other camera moves are (`_lookAt`).
// Beat `hover_look` at each flight, so each is counted (§6.6).
//   - ONLY WHILE THE DRAWER IS OPEN (`drawerOnly`; PUX1-R2, the orchestrator's call on the reader's R2-1, until the owner settles
//     hover in the lab: the open question is in scratch/practice-ux/lab-settled.md). On a page arrival the board is held with
//     the article and its question up, and a mouse resting 0.4 s on another node flew the camera off the page's own position
//     (Mount under the article's index) and dimmed the map until the pointer left. `false` widens it to any held game (the
//     owner's "hovering = navigating"). The drawer shut also ends a hover's look already up.
export const NG_HOVER = { settle: 0.4, deaf: 24, leave: 0.7, drawerOnly: true };
// the pointer, as this module reads it: where, whether a mouse, and what it is over. ADDED ONCE, AS THIS BUNDLE LOADS, as the
// cloze's own pointer reads are (master-cloze.src.js): never per app and never later than the load, so an app's remount
// finds the same listeners in the same places (LEAK1, page-listeners.spec.ts: the first cut added them lazily, on the first
// held frame, and the places at the end were not the places at the start). Nothing of an app is kept: "on the map" is a
// boolean (the map is the page's one canvas), never the element, which would hold a dead app through its subtree.
const ngPtr = { x: 0, y: 0, m: false, map: false };
if (typeof window !== "undefined" && window.addEventListener) {
  window.addEventListener("pointermove", (e) => { ngPtr.x = e.clientX; ngPtr.y = e.clientY; ngPtr.m = e.pointerType === "mouse"; ngPtr.map = !!e.target && e.target.nodeName === "CANVAS"; }, { capture: true, passive: true });
  window.addEventListener("pointerout", (e) => { if (!e.relatedTarget) ngPtr.map = false; }, { capture: true, passive: true });   // off the window
}
export function ngHoverLook(app) {
  const h = app._hover, sh = app._shown;
  if (NG_HOVER.drawerOnly && !app.deckShown) { if (sh && sh.by === 2) app._shown = null; return; }
  if (ngPtr.map) app._hoverOff = null; else if (app._hoverOff == null) app._hoverOff = app.now;
  // (SLEEP1) both waits are asked through the app's `_within`, so the map, asleep, wakes when one ends (app.src.jsx, `startLoop`).
  // `app.now` is the clock `_tick` set just before calling this (a number on both callers), so the old `now = app.now || 0`
  // local, used only above once the waits moved, went: the deferred ceiling has no room for the wake's own 16 bytes.
  // AN APP FROM BEFORE THE DEPLOY HAS NO `_within` (the reader of PR #518, M3): a tab opened before it fetches THIS runtime the
  // first time it needs it (`_fetchGameplanRuntime`, no version check), so a bare call threw in `_tick` on every hovered paused
  // frame, skipping the camera and the draw. Without it the wait is the subtraction it always was (an old app never sleeps).
  // Pinned by tests/hover_look.test.mjs.
  const within = (t, d) => app._within ? app._within(t, d) : app.now - t < d;
  if (sh && sh.by === 2 && app._hoverOff != null && !within(app._hoverOff, NG_HOVER.leave)) {
    app._shown = null;
    const s = app._session;
    if (s && s.practice && !s.list && s.czOpen == null && app._sessionInline()) app._cardLook(s.keys[s.idx || 0]);   // (a cloze shows its place its own way)
    return;
  }
  if (app._czAt()) return;   // an open cloze holds the map (PUX1-R1, the reader of PR #494, finding 2)
  const d = app._hoverDeaf;
  if (d && Math.hypot(ngPtr.x - d.x, ngPtr.y - d.y) >= NG_HOVER.deaf) app._hoverDeaf = null;
  if (!h || !(h.idx >= 0) || !ngPtr.m || app._replay || app._hoverDeaf || within(h.t || 0, NG_HOVER.settle)) return;
  const n = app.nodes && app.nodes[h.idx], f = app.focusIdx;
  if (!n || (sh && (sh.i === h.idx || sh.i === n.pi)) || h.idx === f || (n.pi >= 0 && n.pi === f)) return;
  app._lookAt(h.idx, 2);
  app._hoverDeaf = { x: ngPtr.x, y: ngPtr.y };
  app.fx("hover_look", { node: n.id });
}
