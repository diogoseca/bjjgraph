// THE CLOZE (L2, v1.292.0): a position's moves, asked in Master the game's list. The owner, 17 Nov 2026:
//   U198 "You know the cloze flashcards in Anki? … the important field or fields are hidden, and the user must guess them …
//        There should be a reveal button or a show button. And after clicking it, there can be a hide button, similar to the
//        front/back flashcards."
//   U200 "…if there are six techniques in cloze, then we should be rewarded 6 points."
//   U201 "b, Bars … b is beautiful please do b. also can we show "where it takes you" subtly elegantly somewhere near the
//        move but only once the card is revealed?"
//   U204 "a, A quiet second line / … instead of the dot, say something like ↳ … and also mention the role, like top bottom
//        … unless it's a submission (a successful submission always reuslts in game over so no need to make it explicit, but
//        careful with aesthetics and spacing between rows in that case as i don't want a single line row to look weird in
//        the middle of two lines rows"
// The drawings are the spec: Bars (design/master-r2, cloze v1) and the second line (design/master-r4/spec.md, followed to
// the pixel: the figures below are its figures).
//
// WHAT IT ASKS (the orchestrator's ruling 1; Part A2 §2): the moves S0's law asks at that position today
// (practice-queue.src.js: the due ones by worth, at most six a visit, or up to two new ones when nothing is due), each one a
// blank bar. A move you remember that is not due stays in sight, in gold ("solid"). A move this ruleset does not deal there
// is never hidden and never listed (the builder counts it, `movesOutside`).
// HOW IT IS ANSWERED: Show turns the bars into names, each with where it takes you under it; "Had it?" on each row; Hide
// puts the bars back and is a VIEW, never a grade (ruling 3); Done writes every hidden move ONCE, through the app's one
// writer (`_gradeMoves`: Had it climbs the ladder, not tapped stores what a hidden move's No stores, ruling 5), and each is
// one of the day's 20 (U200). A "did not" on a move you knew can lower the NUMBER, exactly as a roll's No does; a belt and
// its stripes never go down (the owner's rule; L2-R1, ruling 7: the brief's "never lowers the rating" was wrong). Nothing is marked for the player. After Done, ONE quiet Undo takes that confirm back, exactly
// (ruling 4), until the next confirm or until the place is left.
// THE MAP: while a cloze is open and not shown, `c.down` (its hidden moves' orbs) is what the map must not name
// (app.src.jsx, `_czDown`, ruling 7). `ngClozeLeadsOf` is the one function that says where a row leads (ruling 8: the
// second line reads it now; the map will, in L2b).
// NOT HERE: a player on "Multiple choice" gets no cloze (the app hands the plan no moves, `_asksMoves`) until L4.
//
// v1.400.0 (the owner's lab, #50 #52 #72 #77 #78): the answers are drawn from the start, blurred, not as bars; Show, then
// "Try again" or ›, which grades (no "Had it?", no Done, no Undo); a graded card met again is blurred again, Show / Hide.
// Pure where it can be (`ngClozeLeads`, `ngClozeAsk`: tests/master_cloze.test.mjs); the rest paints through
// the app's own readers, as master-list.src.js does. Pinned by e2e/journeys/master-cloze.spec.ts.

import { ngLightFrame, NG_LIGHT } from "./map-light.src.js";

const NG_CLOZE_CAP = 6;   // a visit's moves at most (the law's own cap, NG_PQ_CAP)

/**
 * WHERE A MOVE TAKES YOU (spec.md, "What it says"). `outcomes`: the move's own table, [{to, probability, result}].
 * The place: the success outcome with the highest probability; a null cell is an outcome that does not exist in this frame;
 * ties keep the authored order; failure and counter outcomes are never shown. A second place only when a second success
 * outcome has probability 25 or more. Returns the one or two outcome rows, or none.
 */
export function ngClozeLeads(outcomes) {
  const ok = (Array.isArray(outcomes) ? outcomes : []).map((o, i) => ({ o, i }))
    .filter((e) => e.o && e.o.result === "success" && typeof e.o.probability === "number" && Number.isFinite(e.o.probability));
  ok.sort((a, b) => b.o.probability - a.o.probability || a.i - b.i);
  return ok.length ? [ok[0].o].concat(ok[1] && ok[1].o.probability >= 25 ? [ok[1].o] : []) : [];
}
// THE QUESTION (the owner's lab #50 and #78: the place moves into it, "Can you guess these 4 moves / from Side Control
// Bottom?"; the place's line is drawn by `ngClozeHTML`). Each hidden move still counts one toward the day's goal (U200).
export function ngClozeAsk(hide) {
  return hide === 1 ? "Can you guess this move" : "Can you guess these " + hide + " moves";
}

// the open cloze, or none
const ngCzNow = (s) => (s.czOpen != null && s.cz ? s.cz.get(s.czOpen) : null) || null;
// THE MAP GOES TO THE PLACE (L2b S2, v1.296.0; the orchestrator's ruling (d)): the place's pair (the half its seat plays and
// its twin) and every move the cloze lists, in one glide (`ngLightFrame`, map-light.src.js), on a computer, where the map
// stands beside the drawer; a phone's drawer is the screen (its look is S3). The app holds it there while the cloze is open
// (`_czAt`). Called as a cloze opens and at Show; at Show it glides only if the player has moved the map off them.
// A PHONE'S LOOK AT THE PLACE (L2b S3, v1.297.0; the ruling (b)): the drawer shuts on the cloze, the session kept, the clock
// held by the look's own latch (`_czLookOpen`, app.src.jsx); the map glides to the place and its moves (`ngClozeMap`) and is
// lit for as long as the look lasts; the way back is the pill this makes (`app._czPillEl`, shown and seated by the app each
// frame while the look is on: `_drawLight`), a tap on the map, or Esc (`_czLookBack`). Offered before Done only.
function ngClozeLook(app, s) {
  const c = ngCzNow(s);
  if (!c || c.done || !app._czLookOpen(s)) return;
  if (!app._czPillEl || !app._czPillEl.isConnected) {
    const p = app._czPillEl = document.createElement("button");
    p.type = "button"; p.className = "ng-czpill"; p.setAttribute("data-cz-back", "1"); p.hidden = true;
    p.textContent = "\u2039 Back to your moves"; p.style.pointerEvents = "auto";
    p.onclick = () => app._czLookBack("pill");
    (app.__ngRoot || document.body).appendChild(p);   // the root plane, beside the film's bar: never under the map's own press
  }
  ngClozeMap(app, c, NG_LIGHT.lookCalm);   // (nothing lit under the pill)
}
// WHICH ROW LIGHTS ITS WAY (L2b S4, v1.298.0; the rulings (d) and (a), and S4-GO), asked by the app once a frame (`_czWay`),
// from the DOM, so nothing stays lit when the pointer leaves or a row is drawn again: the open cloze's row under the pointer;
// else, while the pointer is not over the cloze, the row holding the keyboard's focus; else, after Show, the row a tablet's
// tap lit (`c.tap`, in memory only: the next tap on a row's name, a Hide, Done or the cloze leaving end it; Hide and Done by
// derivation, `showN` and `done`, leaving in `ngClozeLeave`). Before Show only a bar (an asked move) lights, where its move
// lives. After Show, the way goes to the FIRST place the row leads to (the more likely; a second stays on the row's second
// line, undrawn), none for a move that is itself the finish or that keeps the place (S4-GO 1 and 2).
// ON TOUCH ONLY THE TAP COUNTS: a touch screen leaves `:hover` (and the focus) on the element last tapped, which would light a
// row the player tapped off, or one whose "Had it?" was pressed; the last pointer's kind and where it went down are kept,
// page-wide (`ngCzTouch`, `ngCzDown`: a press that travels is a drag, never a tap). A MOUSE MOVE GIVES THE HOVER BACK (S4-R1, the
// orchestrator's ruling, for a touch laptop: one touch used to silence the hover until the next mouse press): a pointermove of
// the mouse to a new point lifts `ngCzTouch` (a touch's own compatibility events never move it from where the touch went down)
// A PLACE OPENED UNDER THE POINTER WAITS FOR ITS FIRST MOVE (S4-R0, the orchestrator's ruling, 23 Nov 2026: "a light should
// follow intent, not a press that happened to land there"): the press on a place's row opens its cloze where the row was,
// under a pointer that has not moved, and its first bar lit at once. Until the pointer moves after the place opens
// (`ngCzMoves`, counted page-wide at each move to a new point; `c.mv0`, the count at the open) it is no pointer at all:
// no row lights under it, and the keyboard's focus lights as it does with the pointer away
let ngCzTouch = false, ngCzDown = null, ngCzPt = null, ngCzMoves = 0;
if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("pointerdown", (e) => { ngCzTouch = e.pointerType === "touch"; ngCzDown = ngCzPt = [e.clientX, e.clientY]; }, true);
  document.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    if (!ngCzPt || e.clientX !== ngCzPt[0] || e.clientY !== ngCzPt[1]) { ngCzMoves++; if (e.pointerType === "mouse") ngCzTouch = false; }
    ngCzPt = [e.clientX, e.clientY];
  }, true);
}
export function ngClozeWay(app, z) {
  const s = app._session, c = s && ngCzNow(s), host = s && s.czHost;
  if (!c || c !== z.c || c.done || !host || !host.isConnected) return null;
  const els = [...host.querySelectorAll("[data-cz-row]")];
  const live = !ngCzTouch && (c.mv0 == null || ngCzMoves > c.mv0);   // a pointer that has moved since the place opened
  let el = live ? host.querySelector("[data-cz-row]:hover") : null;
  if (!el && !ngCzTouch && !(live && host.matches(":hover"))) { const f = document.activeElement; el = f && host.contains(f) && f.closest ? f.closest("[data-cz-row]") : null; }
  let r = el ? c.rows[els.indexOf(el)] : null;
  if (!r && c.shown && c.tap && c.tap.show === c.showN) r = c.rows.find((x) => x.id === c.tap.id) || null;
  if (!r) return null;
  if (!c.shown) return r.ask ? { bar: true, move: r.idx } : null;
  const lead = r.leads && r.leads[0], p = z.n;
  const dest = !lead || lead.idx === r.idx || lead.idx === p.idx || lead.idx === p.pi ? null : lead.idx;
  return { bar: false, move: r.idx, dest, row: r.id };
}
// A TABLET'S TAP ON A ROW'S NAME (S4-GO 4: measured, the map stands beside the drawer at 820x1180, 1180x820 and 768x1024):
// it lights that row's way until the next tap, anywhere on the page (on another row's name: that row; on the same name:
// off), a Hide, Done or the cloze leaving. Every tap is read here, before the page's own handlers (`app._czTap`, capture)
function ngClozeTapName(s, e) {
  const c = ngCzNow(s);
  if (!c || e.pointerType !== "touch" || !ngCzDown || Math.hypot(e.clientX - ngCzDown[0], e.clientY - ngCzDown[1]) > 10) return;
  const nm = e.target.closest ? e.target.closest(".nm") : null, row = nm && s.czHost.contains(nm) ? nm.closest("[data-cz-row]") : null;
  const r = row && c.shown && !c.done ? c.rows[[...s.czHost.querySelectorAll("[data-cz-row]")].indexOf(row)] : null;
  c.tap = r && !(c.tap && c.tap.id === r.id && c.tap.show === c.showN) ? { id: r.id, show: c.showN } : null;
}
// THE HELD PLACE FRAMED AGAIN WHEN THE VIEW CHANGES SIZE (S2-R1, the reader's finding 6: at 1024x768 three of its eight points
// fell outside). The app asks a frame at a time (`updateCamera`), since the view's height is the reader's band, which settles a
// frame after a resize; a glide only when they are not in view (`ngLightFrame`). A phone's look keeps its own calm area (S3:
// turned to landscape and back, nothing lit under the pill)
export function ngClozeFrame(app) { const s = app._session, c = s && ngCzNow(s); if (c) ngClozeMap(app, c, app._czLookOn && app._czLookOn() ? NG_LIGHT.lookCalm : undefined); }
function ngClozeMap(app, c, calm) {
  if (c) c.free = false;   // the next Show, or the place opened again, takes the map back from free roam (S2-R1, `_czAt`)
  const z = c && app._czAt ? app._czAt() : null;   // (a computer, the drawer showing this cloze: `_czAt` says, and only it)
  if (!z || z.c !== c) return;
  ngLightFrame(app, [z.n.idx].concat(z.n.pi >= 0 ? [z.n.pi] : [], c.rows.map((r) => r.idx)), calm);
}
const ngCzEsc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ngCzToday = (app, m) => { const r = app.moves && app.moves[m.key] && app.moves[m.key][m.move]; return Array.isArray(r) && r[2] === app._epochDay(); };

// the moves a place's cloze asks now: the plan's own there that are not yet answered today; with none of those left (a
// place outside today's plan, or one whose share the day's goal cut and the player has confirmed) what the place still
// owes, the same builder's count (`s.owedMoves`, master-list.src.js); never one answered today; at most six.
// A ROW'S COUNT IS REACHABLE BY ITS OWN PRESS (L1-R2's rule, for moves): at a goal of 20 the plan took two of a place's
// six; with those confirmed the row said "4 due" and its press showed the confirmed cloze again (the plan's list was
// read whole, then filtered to nothing; found by master-cloze.spec.ts's cut place, 2 of 2).
function ngClozeAsks(app, s, seat) {
  const left = (l) => l.filter((m) => !ngCzToday(app, m));
  const plan = s.plan && s.plan.order === "worth" && s.plan.moves ? left(s.plan.moves.filter((m) => m.seat === seat)) : [];
  return (plan.length ? plan : left((s.owedMoves && s.owedMoves.get(seat)) || [])).slice(0, NG_CLOZE_CAP);
}
/**
 * WHERE A ROW LEADS, resolved on the map (ruling 8's seam: the second line reads it, the map will). `opt`: the dealt move.
 * Each: {idx, name, role ("top" | "bottom"), sub}. A real submission is its finish: `sub`, its name, no role; a move
 * that IS the finish names itself. Every position is a place with its side, the control position a submission is held
 * from included (L2-R1, ruling 5: the rule is the outcome's node). An outcome that does
 * not resolve is counted (`s.czLost`) and left out, never guessed.
 */
export function ngClozeLeadsOf(app, opt, s) {
  const act = app._actOf(opt), out = [];
  for (const o of ngClozeLeads(act && act.cal && act.cal.outcomes)) {
    const r = app.resolveOutcomeTo(o.to);
    if (r.terminal) { out.push({ idx: opt.idx, sub: true, role: null, name: app.graphName(app.nodes[opt.idx]) }); continue; }
    const n = r.idx >= 0 ? app.nodes[r.idx] : null;
    if (!n) { if (s) s.czLost = (s.czLost || 0) + 1; continue; }
    // THE RULE IS THE OUTCOME'S NODE (L2-R1, the orchestrator's ruling 5): a position is a PLACE, drawn with its side,
    // also the control position a submission is held from (66 techniques lead to one: "Triangle Setup" read
    // "▵ Triangle Control", no side, where the wire says triangle-control/bottom); only a real submission is a finish.
    const sub = n.ty === "submissions";
    out.push({ idx: r.idx, sub, role: sub ? null : r.role || n.role || null, name: app.graphName(n) });
  }
  return out;
}
// a place's cloze: its rows in a fixed order (how often each comes up here, then content), the asked ones hidden
function ngClozeBuild(app, s, seat) {
  const asks = ngClozeAsks(app, s, seat);
  if (!asks.length) return null;
  const game = app._ratingGame(app._giMode === "nogi" ? "nogi" : "gi"), ms = app._practiceSeatsAt?.mseats || {};
  const day = app._epochDay(), hide = new Set(asks.map((m) => m.id)), rows = [];
  for (const [st, hand] of (game && game.seats) || []) {
    if (ms[st] !== seat) continue;
    const at = app._seatOf(st), rec = (app.moves && app.moves[st]) || {};
    if (!at) continue;
    const dealt = new Map((app._dealtOpts(at.i, at.role) || []).map((o) => [String(app._ordById.get(app.siteIdOf(app.nodes[o.idx].id))), o]));
    for (const [mv, w] of hand) {
      if (!(typeof w === "number" && Number.isFinite(w))) continue;   // a null cell: not dealt here in this ruleset, never hidden, never listed
      const id = "m:" + st + ":" + mv, o = dealt.get(mv), r = rec[mv], ask = hide.has(id);
      const solid = !ask && Array.isArray(r) && r[3] === 1 && !(r[0] <= day && r[2] < day);
      if (!ask && !solid) continue;
      if (!o) { if (ask) s.czLost = (s.czLost || 0) + 1; continue; }   // an asked move the hand no longer deals cannot be named: counted, never asked blind
      // THE NAME: the move's own, without its "from <position>" tail (the row sits under that position already); a move
      // named after where it leads keeps its full title, so its two lines never say the same thing twice (as drawn:
      // "Buggy Choke from Bottom Side Control", then its finish "Buggy Choke")
      const n = app.nodes[o.idx], leads = ngClozeLeadsOf(app, o, s), main = app.graphName(n);
      rows.push({ id, st, mv, w, ask, idx: o.idx, name: leads[0] && leads[0].name === main ? n.t : main, tri: n.ty === "submissions", leads });
    }
  }
  if (s.czLost && s.czLostBeat !== s.czLost) { s.czLostBeat = s.czLost; app.fx("cloze_unresolved", { n: s.czLost }); }
  if (!rows.some((r) => r.ask)) return null;
  rows.sort((a, b) => b.w - a.w || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const down = new Set();
  for (const r of rows) if (r.ask) { down.add(r.idx); const p = app.nodes[r.idx].pi; if (p >= 0) down.add(p); }
  return { seat, rows, down, shown: false, had: new Set(), done: null, side: seat.endsWith("|Bottom") ? "bottom" : "top" };
}
const ngCzCards = (app, s, seat) => s.keys.some((k) => app._masterSeatOf(s, k) === seat) || !!(s.owedAt && s.owedAt.get(seat) && s.owedAt.get(seat).size);
const ngCzHas = (app, s, seat) => !!(s.cz && s.cz.has(seat)) || ngClozeAsks(app, s, seat).length > 0;

// ── the asks in order: a position's cloze, then its cards, position after position (the plan's own order), then the rows
// the player added. ‹ › walk them.
function ngClozeStops(app, s) {
  const stops = [], seen = new Set(), placed = new Set(), rows = s.plan ? s.plan.due.concat(s.plan.fresh) : [];
  const cz = (seat) => { if (seat != null && seat !== "" && !seen.has(seat) && ngCzHas(app, s, seat)) { seen.add(seat); stops.push({ cz: seat }); } };
  const worth = s.plan && s.plan.order === "worth";
  for (const [vi, v] of (worth ? s.plan.visits : []).entries()) {
    cz(v.seat);
    s.keys.forEach((k, i) => { const r = rows.find((x) => x.key === k); if (r && r.visit === vi && !placed.has(i)) { placed.add(i); stops.push({ i }); } });
  }
  if (worth) for (const m of s.plan.moves || []) cz(m.seat);   // a round's place the page did not number
  s.keys.forEach((k, i) => { if (!placed.has(i)) { cz(app._masterSeatOf(s, k)); stops.push({ i }); } });
  return stops;
}
const ngCzAt = (s, stops) => stops.findIndex((x) => (s.czOpen != null ? x.cz === s.czOpen : x.i === s.idx));
// what › leads to from the open cloze: the next ask, or (a place outside today's plan) its own owed cards
function ngClozeNext(app, s) {
  const stops = ngClozeStops(app, s), at = ngCzAt(s, stops);
  if (at >= 0) return { at, stop: stops[at + 1] || null, prev: stops[at - 1] || null };
  return { at, stop: null, prev: null, own: s.czOpen != null && s.owedAt && s.owedAt.get(s.czOpen) && s.owedAt.get(s.czOpen).size ? s.czOpen : null };
}
function ngClozeTo(app, s, stop, dir) {
  if (stop.cz != null) { ngClozeShow(app, s, stop.cz, true); return; }
  const k = s.keys[stop.i];
  (app._deckState = app._deckState || {})[k] = { idx: dir > 0 ? 0 : -1, revealed: false };
  s.moved = true; app._sessionOpeners[stop.i]?.(); app._masterShow(s);
}
// ‹ › : true when the step was onto or off a cloze (the cards' own step does the rest)
// (`ask`: only whether it would step; ‹ and ← both read it, G3, `_masterBack`)
export function ngClozeStep(app, s, dir, ask) {
  if (!app._asksMoves()) return false;
  const c = ngCzNow(s);
  // › GRADES THE CARD IT LEAVES (the owner's lab #52, newer than L2-o's "Hide or Done first"): a card shown at least once and
  // not graded has every asked move written once as it is left forward (› → ⏎), had unless the player hid the answers again
  // to try again (`c.again`); ‹, and › on a card never shown, write nothing
  if (c && dir > 0 && c.showN && !c.done) ngClozeGrade(app, s, c);
  const n = ngClozeNext(app, s), to = dir > 0 ? n.stop : n.prev;
  if (s.czOpen == null && (!to || to.cz == null)) return false;
  if (ask) return true;
  if (to) ngClozeTo(app, s, to, dir);
  else if (dir > 0 && n.own) app._masterGo(s, n.own, true);   // answered: `ngClozeGo` lets its cards open (`_masterFree`)
  // THE LAST ASK GRADED LEADS ON (the reader of PR #526, M1; Cobbler's ruling, 10 Dec 2026): a cloze that is the session's last
  // stop, graded by ›, had nowhere to go and stayed, blurred, › disabled, the end card painted under it and hidden. It goes
  // where dev's "Next · the list" went (`_masterList`): the list, the end card on it
  else if (dir > 0 && c && c.done) app._masterList(s);
  return true;
}
// the button, a row, `openMasterAt`: a place opens on its cloze while it has one to ask; answered, on its cards
export function ngClozeGo(app, s, seat, chose) {
  if (!seat || !app._asksMoves()) return false;
  const c = ngClozeFor(app, s, seat);
  if (!c || (c.done && ngCzCards(app, s, seat))) return false;
  if (chose) s.moved = true;
  ngClozeShow(app, s, seat, true);
  return true;
}
// EVERY CARD ANSWERED: the first place of the session whose moves are still owed, by the count its row shows (`ngClozeAsks`), the day's
// own before what a place owes beyond the day; `go`: opened. (v1.416.3; `_czOwed`, app.src.jsx)
export function ngClozeOwed(app, s, go) {
  const at = app._asksMoves() ? ngClozeStops(app, s).filter((x) => x.cz != null && ngClozeAsks(app, s, x.cz).length) : [];
  const x = at.find((x) => (s.plan?.moves || []).some((m) => m.seat === x.cz && !ngCzToday(app, m))) || at[0];
  return !!x && (!go || ngClozeGo(app, s, x.cz, true));
}
function ngClozeFor(app, s, seat) {
  const C = s.cz || (s.cz = new Map());
  let c = C.get(seat);
  if (!c || c.done) { const n = ngClozeBuild(app, s, seat); if (n) { if (s.czOpen === seat) ngClozeLeave(app, s); C.set(seat, (c = n)); } }
  return c || null;
}
// a session drawn again (a plan that landed): the open cloze is drawn again; an untouched player's first place opens on its
// cloze, as the button opens it
export function ngClozeResume(app, s, seat) {
  if (!app._asksMoves()) return false;
  if (s.czOpen != null && s.cz && s.cz.has(s.czOpen)) { ngClozeShow(app, s, s.czOpen, false); return true; }
  return seat != null && ngClozeGo(app, s, seat, false);
}
function ngClozeLeave(app, s) {
  const c = ngCzNow(s);
  if (c) c.tap = null;   // a tablet's lit row goes with its cloze (S4; the one lifter that is not derived, `ngClozeWay`)
}
export function ngClozeClose(app, s) {
  if (s.czOpen == null) return;
  ngClozeLeave(app, s);
  s.czOpen = null; s.czReg = null;
  if (s.czHost) s.czHost.hidden = true;
  s.ask.removeAttribute("data-cz");
  if (s.dock) { s.dock.lastChild.replaceChildren(); s.dock.lastChild._from = null; }
  app._czSync();
}

// ── drawing ──
const NG_CZ_ARROW = '<svg class="ar" width="11" height="11" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 1.6v5.1a1.7 1.7 0 0 0 1.7 1.7H9.8"/><path d="M7.7 6.2 9.9 8.4 7.7 10.6"/></svg>';
const NG_CZ_TRI = '<svg class="tri" width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1.1 9.1 8.6H.9z"/></svg>';
const ngCzShape = (r, gold, side) => '<svg class="sh" width="11" height="11" viewBox="-1 -1 11 11" aria-hidden="true"' + (gold ? ' data-gold="' + side + '"' : "") + '><path d="' + (r.tri ? "M4.5 .5 8.6 8.2H.4z" : "M4.5 .3 8.7 4.5 4.5 8.7.3 4.5z") + '"/></svg>';
const ngCzLead = (l) => (l.sub ? NG_CZ_TRI + '<span class="pl sb">' + ngCzEsc(l.name) + "</span>" : '<span class="pl">' + ngCzEsc(l.name) + "</span>" + (l.role ? '<span class="rt" data-role="' + l.role + '">' + l.role + "</span>" : ""));
// the second line (spec.md): the arrow, the place, its role; " · or " and a second place
const ngCzD2 = (r) => (r.leads.length ? '<span class="d2">' + NG_CZ_ARROW + ngCzLead(r.leads[0]) + (r.leads[1] ? '<span class="or">&nbsp;· or&nbsp;' + ngCzLead(r.leads[1]) + "</span>" : "") + "</span>" : "");
const ngCzLeadsTo = (r) => (!r.leads.length ? "" : ", leads to " + (r.leads[0].sub ? "the " + r.leads[0].name + " finish" : r.leads[0].name + (r.leads[0].role ? ", " + r.leads[0].role : "")));

// THE ANSWERS FROM THE START, BLURRED (the owner's lab #50 and #72, newer than U201 b's Bars): every row is drawn as it will
// be shown, its name and where it leads, the asked ones blurred 5 px, not selectable and out of the accessibility tree
// (named "Hidden move 2 of 4") until Show; Show changes nothing but the blur and the bar's highlight, so no row moves. A
// move remembered and not due ("solid") is in sight, in gold. Graded, and met again: blurred until its own Show (#77, `peek`).
// A row in sight is a Tab stop, so the keyboard still lights its way (L2b S4: the focused row; its Had it? toggle went, #52).
// "Map" (S3, a phone, before the grade): the look at the place, on the kind's line (the slim line it stood on is gone, #40).
function ngClozeHTML(app, c) {
  const asked = c.rows.filter((r) => r.ask), [place, side] = c.seat.split("|"), open = c.done ? !!c.peek : c.shown;
  // (`isMobile` reads the window's width: a cloze is also drawn where there is no window, by the progress units)
  const map = typeof window !== "undefined" && app.isMobile() && !c.done ? '<button type="button" class="ng-czmap" data-cz-map="1" aria-label="Show this place on the map"><svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/></svg>Map</button>' : "";
  // (no way to the list from here: U280 d, the owner, 10 Dec 2026, took route 4's ⌄ off the place line; the line keeps its box)
  return '<div class="mx-kind">Guess the moves' + map + '</div><p class="mx-czq">' + ngCzEsc(ngClozeAsk(asked.length)) + '<span class="mx-where"><span>from <b>' + ngCzEsc(place) + "</b> " + ngCzEsc(side || "") +
    "?</span></span></p>" +
    c.rows.map((r) => {
      const had = !r.ask || (!!c.done && c.had.has(r.id)), hid = r.ask && !open;
      return '<div class="cz"' + (hid ? " data-hid" : ' tabindex="0"') + ' data-cz-row="' + (r.ask ? "ask" : "solid") + '"' + (had ? ' data-had="1"' : "") + ' role="group" aria-label="' +
        ngCzEsc(hid ? "Hidden move " + (asked.indexOf(r) + 1) + " of " + asked.length : r.name + ngCzLeadsTo(r)) + '">' + ngCzShape(r, had, c.side) +
        '<span class="tw"' + (hid ? ' aria-hidden="true"' : "") + '><span class="nm">' + ngCzEsc(r.name) + "</span>" + ngCzD2(r) + "</span></div>";
    }).join("");
}
// WHAT GIVES WAY (spec.md), measured after layout: the second place's role, then the second place; only then may the first
// place's name end in an ellipsis. The arrow and the first role never go.
// THE PLACE LINE ON ONE LINE (LAB PARITY, v1.400.0; the owner, 10 Dec 2026: the lab at 3987 is what is intended; its #50):
// "from <place> <side>?" steps down from the question's size by half a pixel until it fits the line (route 4's ⌄ beside it
// left with U280 d), never under 12 px; only past that does it end in an ellipsis
function ngClozeFit(c) {
  const host = c.host;
  if (!host || !host.isConnected) return;
  const w = host.querySelector(".mx-where"), t = w && w.firstChild;
  if (t && t.clientWidth) {
    w.style.fontSize = "";
    for (let px = parseFloat(getComputedStyle(w).fontSize); px > 12 && t.scrollWidth > t.clientWidth + 0.5; ) w.style.fontSize = (px -= 0.5) + "px";
  }
  for (const [i, el] of [...host.querySelectorAll("[data-cz-row]")].entries()) {
    const r = c.rows[i], line = el.querySelector(".d2");
    if (!line || !r) continue;
    line.outerHTML = ngCzD2(r);
    const l = el.querySelector(".d2"), over = () => l.scrollWidth > l.clientWidth + 0.5;
    if (over()) { const t = l.querySelector(".or .rt"); if (t) t.remove(); }
    if (over()) { const o = l.querySelector(".or"); if (o) o.remove(); }
    if (over()) l.querySelector(".pl").classList.add("cut");
  }
}
// (no ease on the blur, F4: a 0.2 s `transition:filter` stood here until v1.416.2 and never played, since Show and "Try again"
// draw the rows anew (`ngClozeDraw`) and a new node has nothing to ease from)
// the rows as one block on the dark sheet (#55, #58, #72: 56 px rows, hairlines between), the question (#50, #60), the blur
const NG_CLOZE_CSS = "[data-master-ask][data-cz]>:not([data-cloze]){display:none !important}" +
  ".ngz{padding:0 10px 6px;outline:none}.ngz .mx-kind{display:flex;align-items:center;justify-content:space-between}" +
  ".ngz .mx-czq{margin:0 0 12px;font-size:18px;font-weight:600;line-height:1.35;letter-spacing:-.01em;color:#f3f5fa}.ngz .mx-where{display:flex;align-items:center;font-weight:500;color:#8f98b5}.ngz .mx-where>span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ngz .mx-where b{font-weight:700;color:#f3f5fa}" +
  ".ngz .cz{position:relative;display:flex;align-items:center;gap:10px;min-height:56px;padding:8px 12px;background:rgba(255,255,255,.045)}.ngz .cz+.cz{box-shadow:inset 0 1px 0 rgba(150,170,210,.08)}" +
  ".ngz .cz:not(.cz+.cz){border-radius:12px 12px 0 0}.ngz .cz:not(:has(+.cz)){border-radius:0 0 12px 12px}.ngz .cz:not(.cz+.cz):not(:has(+.cz)){border-radius:12px}" +
  ".ngz .cz:focus-visible{outline:2px solid rgba(158,163,255,.7)!important;outline-offset:-2px}.ngz .cz[data-hid] .tw{filter:blur(5px);-webkit-user-select:none;user-select:none;cursor:pointer}" +
  ".ngz .sh{flex:none}.ngz .sh path{fill:none;stroke:rgba(150,170,210,.45);stroke-width:1.2;stroke-linejoin:round}.ngz .sh[data-gold] path{stroke:#f0c05a;stroke-width:1.5;fill:rgba(91,140,255,.55)}.ngz .sh[data-gold=bottom] path{fill:rgba(216,96,122,.55)}" +
  ".ngz .tw{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;gap:2px}" +
  ".ngz .nm{font-size:14px;font-weight:600;line-height:18px;color:#e6e9f2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ngz .cz[data-had] .nm{color:#e9cf98}" +
  ".ngz .d2{display:flex;align-items:center;min-width:0;height:16px;line-height:16px;font-size:12px;font-weight:500;letter-spacing:.01em;color:#7e8aa3;white-space:nowrap;overflow:hidden}" +
  ".ngz .ar{flex:none;display:block;margin-right:4px;position:relative;top:-1px;fill:none;stroke:#6b7691;stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round}" +
  ".ngz .tri{flex:none;display:block;margin:0 5px 0 1px;position:relative;top:-.5px}.ngz .tri path{fill:rgba(216,96,122,.35);stroke:#c2cce0;stroke-width:1.1;stroke-linejoin:round}" +
  ".ngz .pl{flex:none}.ngz .pl.sb{color:#aab4c8}.ngz .pl.cut{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}" +
  ".ngz .or{flex:none;display:flex;align-items:center;white-space:nowrap;color:#5d6883}" +
  ".ngz .rt{flex:none;font-size:8.5px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;margin-left:5px;position:relative;top:.5px;color:#8fb0ff}.ngz .rt[data-role=bottom]{color:#d8889e}" +
  ".ng-mbar>button.cz-b{border:1px solid rgba(120,150,255,.5);background:rgba(74,108,255,.2);color:#e3eaff;font:inherit;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;gap:4px;padding:0 2px;cursor:pointer;white-space:nowrap;overflow:hidden}" +
  ".ng-mbar>button.cz-b kbd{font:inherit;font-size:9px;opacity:.55;border:1px solid;border-radius:4px;padding:1px 6px;margin-left:5px}" +
  ".ngz .ng-czmap{position:relative;display:flex;align-items:center;gap:4px;height:20px;min-height:0;padding:0 9px;border-radius:11px;border:1px solid rgba(150,170,210,.3);background:rgba(255,255,255,.04);color:#c2cce0;font:inherit;font-size:11px;font-weight:700;cursor:pointer}" +
  ".ng-czmap::after{content:'';position:absolute;inset:-12px -8px}.ng-czmap svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}.ng-czpill[hidden]{display:none}" +
  ".ng-czpill{position:fixed;transform:translateX(-50%);z-index:8;min-height:44px;padding:0 18px;border-radius:22px;border:1px solid rgba(150,170,210,.32);background:rgba(17,20,34,.94);color:#dbe2f0;font:inherit;font-size:13px;font-weight:700;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.45);white-space:nowrap}";

// ONE CLEAR ACTION AT A TIME (the owner's lab #52, #72, #77, newer than L2's Hide, Done and its Undo): ‹, Show [space], ›.
// Once shown, "Try again [space]" in Show's box hides the answers again and marks the card for another showing, and › leads
// on (it grades, `ngClozeStep`). A graded card met again: Show / Hide [space], and › leads on once it is shown.
function ngClozeBar(app, s, c) {
  const bar = s.dock && s.dock.lastChild;
  if (!bar) return;
  const N = ngClozeNext(app, s), next = N.stop, b = (cls, html, attr, on, off) => {
    const e = document.createElement("button"); e.type = "button"; e.className = cls; e.innerHTML = html; e.setAttribute(attr, "1"); e.onclick = on; e.disabled = !!off; return e;
  };
  const owes = !!c.showN && !c.done, miss = owes && !!c.again, sig = [c.seat, c.shown, !!c.done, !!c.peek, owes, miss, N.at, next ? (next.cz != null ? next.cz : next.i) : N.own, !!N.prev].join("|");
  if (bar._cz === sig && bar.firstChild && bar.firstChild.hasAttribute("data-cz-prev")) return;
  bar._cz = sig; bar._from = null;
  const mid = c.done ? b("cz-b", (c.peek ? "Hide" : "Show") + " <kbd>space</kbd>", "data-cz-peek", () => ngClozePeek(app, s))
    : c.shown ? b("cz-b", "Try again <kbd>space</kbd>", "data-cz-hide", () => ngClozeFlip(app, s, false))
      : b("cz-b", "Show <kbd>space</kbd>", "data-cz-show", () => ngClozeFlip(app, s, true));
  if (c.done) mid.setAttribute("aria-pressed", String(!!c.peek));
  // › IS A PLAIN ARROW IN EVERY STATE (the owner, 22 Dec 2026, on a phone's screenshot; newer than H1's ruling (b) of 10 Dec, which
  // wrote "Not known ›" on it once "Try again" was pressed). What it writes has not changed; its accessible name says it
  bar.replaceChildren(b("mp cz-b cz-n", "‹", "data-cz-prev", () => app._masterStep(s, -1), !N.prev), mid, b("mn cz-b cz-n", "›", "data-cz-step", () => app._masterStep(s, 1), !(next || N.own || owes)));
  bar.lastChild.toggleAttribute("data-lead", c.done ? !!c.peek : c.shown);
  bar.firstChild.setAttribute("aria-label", "Previous"); bar.lastChild.setAttribute("aria-label", miss ? "Next, and mark these moves not known" : owes ? "Next, and grade this card" : "Next");
  app._barDrawn(bar);
}
const ngCzSig = (c) => [c.shown, !!c.done, !!c.peek, ...c.had].join("|");
function ngClozeDraw(app, s, c) {
  const host = c.host = s.czHost;
  host.setAttribute("data-cloze", c.seat);
  host.innerHTML = ngClozeHTML(app, c);
  c.sig = ngCzSig(c);
  ngClozeFit(c);
  ngClozeBar(app, s, c);
  ngClozeHead(app, s, c);
}
// the open place's heading: its name and where it stands in today's plan (the count line's heading, `s.heading`)
function ngClozeHead(app, s, c) {
  const vi = s.plan && s.plan.order === "worth" ? s.plan.visits.findIndex((v) => v.seat === c.seat) : -1;
  const h = c.seat.replace("|", " · ") + (vi >= 0 ? " · position " + (vi + 1) + " of " + s.plan.visits.length : "");
  if (s.heading && s.heading.textContent !== h) s.heading.textContent = h;
}
// A FLIP WITHIN 400 MS OF THE LAST IS NONE (the reader of PR #526, H1; Cobbler's ruling, 10 Dec 2026): Show turns into "Try
// again" in the same box, so a double click, a double tap or a doubled Space marked the card for a "not had" nobody chose; a
// held Space or ⏎ is never a flip (app.src.jsx, `_keyRepeat`). The owner's rule: a mis-tap must not send a year-old move back
// to one day with no way back. Since v1.416.2 the bar's one hold answers it, for every control (app.src.jsx `_barTakes`, F6)
function ngClozeFlip(app, s, on) {
  const c = ngCzNow(s);
  if (!c || c.done || c.shown === on || !app._barTakes(s)) return;
  c.shown = on;   // a view, never a grade: nothing is written
  // each Show is its own (a tablet's lit row from an earlier one is not this one's, S4); "Try again" marks the card for another
  // showing, and its grade (at ›) is then not had (#52)
  if (on) c.showN = (c.showN || 0) + 1; else c.again = true;
  ngClozeDraw(app, s, c);
  app._czSync();
  if (on) ngClozeMap(app, c);   // at Show, one glide holds the place and its shown moves (none when they are in view)
}
// a graded card met again: Show / Hide, a view (#77)
function ngClozePeek(app, s) {
  const c = ngCzNow(s);
  if (!c || !c.done || !app._barTakes(s)) return;
  c.peek = !c.peek;
  ngClozeDraw(app, s, c);
}
// THE GRADE AT › (#52): every asked move, had unless the card was hidden again to try again, through the one confirm below
// (the app's one writer, `_gradeMoves`); no Undo is offered (and since v1.400.0 none is held: app.src.jsx `_gradeMoves`)
function ngClozeGrade(app, s, c) {
  c.had = new Set(c.again ? [] : c.rows.filter((r) => r.ask).map((r) => r.id));
  c.shown = true;
  ngClozeDone(app, s);
}
// THE CONFIRM: every hidden move written once, through the app's one writer; each is one of the day's 20 (U200)
// (exported for tests/progress_owner.integration.test.mjs, which confirms through THIS function against a cloud that holds
// a record: L2-R2. Not re-exported by gameplan.src.js, so the bundle is the same size and the same code: its hash moved,
// because the minifier swapped two local names, 121 bytes of the same length: the reader of PR #438, on CI's build.)
export function ngClozeDone(app, s) {
  const c = ngCzNow(s), asked = c ? c.rows.filter((r) => r.ask) : [];
  if (!c || !c.shown || c.done) return;
  const u = app._gradeMoves(asked.map((r) => [r.st, r.mv, c.had.has(r.id)]));
  c.done = { rows: new Map(asked.map((r, i) => [r.id, u.wrote[i][2]])) };
  app.track("neural_cloze_done", { position: c.seat, asked: asked.length, had: c.had.size });
  ngClozeDraw(app, s, c);
  app._paintPractice(s);
}
function ngClozeShow(app, s, seat, mine) {
  const c = ngClozeFor(app, s, seat);
  if (!c) return;
  const fresh = s.czOpen !== seat;   // a place opened, not the open one drawn again (a plan that landed, `ngClozeResume`)
  if (fresh) {
    c.mv0 = ngCzMoves;   // its rows wait for the pointer's first move (S4-R0, `ngClozeWay`)
    // A CARD MET AGAIN IS HIDDEN AGAIN (#77): a graded one until its own Show; one left ungraded starts over (a Show and a
    // "Try again" given before it was left are not its grade)
    c.peek = false;
    if (!c.done) { c.shown = false; c.showN = 0; c.again = false; }
  }
  if (!document.getElementById("ng-cloze-css")) { const st = document.createElement("style"); st.id = "ng-cloze-css"; st.textContent = NG_CLOZE_CSS; document.head.appendChild(st); }
  if (s.czOpen != null && s.czOpen !== seat) ngClozeLeave(app, s);
  clearTimeout(app._sessionAdvance);   // a walk to the next deck still pending from a card's last answer must not open a card over the cloze (L1-R2's fault, its third lifter)
  if (app._openMini) app._openMini.close();
  if (app._mc && app._mc.surface === "practice") { app._mc.spent = true; app._mc = null; }
  app._openRow = app._focusRow = null;
  if (!s.czHost || !s.czHost.isConnected) {
    const host = s.czHost = document.createElement("div"); host.className = "ngz"; host.tabIndex = -1;
    // a press on a blurred answer is Show (#50); "Map" is the look (S3)
    host.onclick = (e) => {
      const t = e.target.closest && e.target.closest("[data-cz-map],.cz[data-hid]"), o = ngCzNow(s);
      if (!t || !o) return;
      if (t.hasAttribute("data-cz-map")) ngClozeLook(app, s); else if (o.done) ngClozePeek(app, s); else ngClozeFlip(app, s, true);
    };
    s.ask.prepend(host);
    if (!app._czTap) { app._czTap = (e) => { const x = app._session; if (x && x.czHost && x.czOpen != null) ngClozeTapName(x, e); }; app._on(document, "pointerup", app._czTap, true); }   // (with the app's life: LEAK1)
    if (!app._czFit) { app._czFit = () => { const x = app._session, o = x && ngCzNow(x); if (o) ngClozeFit(o); }; app._on(window, "resize", app._czFit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(app._czFit); }
  }
  s.czOpen = seat; s.czHost.hidden = false; s.ask.setAttribute("data-cz", "");
  // Space: Show, then "Try again" (#52); on a graded card Show / Hide (#77). ⏎: Show, then › (which grades). ⏎'S STEP WAITS 400 MS
  // AFTER THE LAST FLIP (the re-check of PR #526, R1): two separate ⏎ presses about 150 ms apart, the first a Show, graded every
  // asked move "had" after a look nobody had (the key asks the bar's one hold, `_barTakes`, as › in the bar does since v1.416.2)
  s.czReg = { reveal: () => { const o = ngCzNow(s); if (o.done) ngClozePeek(app, s); else ngClozeFlip(app, s, !o.shown); },
    enter: () => { const o = ngCzNow(s); if (o.shown || o.done) app._masterStep(s, 1); else ngClozeFlip(app, s, true); },
    prev: () => app._masterStep(s, -1), next: () => app._masterStep(s, 1), at: () => [0, 1] };
  if (s.list) { s.list = false; app._masterMode(s); }
  ngClozeDraw(app, s, c);
  app._masterPlace(s);
  if (mine) { app._masterShow(s); if (s.own) app._ownFocus(s); else s.czHost.focus({ preventScroll: true }); }
  app._czSync();
  app._paintPractice(s);
  if (fresh || mine) ngClozeMap(app, c);   // the map goes to the place and its moves (L2b S2)
}
// a repaint of the page (a plan that landed, a grade elsewhere): the open cloze is drawn again only when what it shows changed
export function ngClozePaint(app, s) {
  const c = ngCzNow(s);
  if (!c || !s.czHost || !s.czHost.isConnected) return;
  if (c.sig !== ngCzSig(c)) ngClozeDraw(app, s, c); else { ngClozeBar(app, s, c); ngClozeHead(app, s, c); }
}
// what the list's row counts at a place: the moves its cloze still has to ask
export function ngClozeLeft(app, s, seat) { return app._asksMoves() ? ngClozeAsks(app, s, seat) : []; }
