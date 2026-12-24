// The cloze (L2, v1.292.0): neural/src/master-cloze.src.js, its pure parts. Where a move takes you (design/master-r4/spec.md,
// "What it says"), the day's words after Done, and the words over the rows (the Bars drawings). The page that asks is
// pinned by e2e/journeys/master-cloze.spec.ts.
//
// MUTANTS (each applied alone to master-cloze.src.js, red on the named test; the clean file green before and after):
//   L2-1 a failure outcome can be the place                       → "the place is the likeliest SUCCESS outcome…"
//   L2-2 a null cell read as 0 and kept                           → "a null cell is an outcome that does not exist…"
//   L2-3 the second place shown under 25                          → "a second place only from 25"
//   L2-4 ties broken by the last authored                         → "ties keep the authored order"
//   L2-5 a weekday past six days                                  → "the day's words"
//   L2-12 a role on a finish (the seam hands a side for a submission)  → "the seam: where a row leads…"
//   L2-13 an outcome that does not resolve is guessed, not counted     → "the seam: where a row leads…"
//   L2-14 a control position drawn as a finish again (L2-R1, ruling 5)  → "the seam: where a row leads…" and "over the whole
//         wire, both rulesets: a row's second line agrees with its outcome's node…"
// AND ON THE APP CLASS (L2-R1):
//   (L2-15, the seat's existence read per answer, pinned the Undo's "two new moves at a place that had none": gone with it)
//   (no mutant for "a 'Did not' on a move you knew…": it states what the writer leaves alone, the belt's two readings; that
//    a held level never falls is the rating's own rule and its own tests, tests/rating.test.mjs)
// THE WRITER (app.src.jsx, `_gradeMoves`, `_movesToday`), on the app class with this payload:
//   L2-6 one point for six (the day counts a cloze, not its moves)    → "six answers are six of the day's 20…"
//   L2-7 the row written with its pair at index 3                     → "a cloze of six writes six rows…"
//   L2-8 the journal line dropped                                     → "a cloze of six writes six rows…"
//   L2-9 the badge without moves                                      → "six answers are six of the day's 20…"
// THE CONFIRM'S UNDO LEFT WITH THE TRIM (v1.400.0, U264 a): the card offers none since v1.400.0 (the owner's lab #52), so
// `_ungradeMoves` had no caller and went, and with it its four tests here ("Undo takes the confirm back exactly…", "Undo is
// refused once a row is no longer the row the confirm wrote…", "two new moves at a place that had none, then Undo…", and
// the last line of "a 'Did not' on a move you knew…", "Undo restores the number exactly") and mutants L2-10, L2-11, L2-15.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ngClozeLeads, ngClozeAsk, ngClozeLeadsOf, ngClozeLeft, ngClozeWay } from "../neural/src/master-cloze.src.js";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { ngKnowledgeScheduleRow } from "../neural/src/knowledge-profile.src.js";
import { ratingApp, RATING_DAY } from "./_rating_fixture.mjs";
import { gameplanRuntime as G } from "./_gameplan_harness.mjs";
import { ngGameplanReviewed } from "../neural/src/gameplan-debt.src.js";
// the rating fixture's app is the class without the planner's debt file, which `practiceToday` reads: handed in here
globalThis.ngGameplanReviewed = ngGameplanReviewed;

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), "../source/quartz/static/neural");

const o = (to, probability, result = "success") => ({ to, probability, result });

test("the place is the likeliest SUCCESS outcome; failure and counter outcomes are never shown", () => {
  const upa = [o("Closed Guard/Top", 45), o("Mount/Bottom", 40, "failure"), o("Back Control/Bottom", 60, "counter")];
  assert.deepEqual(ngClozeLeads(upa).map((x) => x.to), ["Closed Guard/Top"]);
  assert.deepEqual(ngClozeLeads([o("Mount/Bottom", 70, "failure")]), [], "no success outcome: nothing is said");
  assert.deepEqual(ngClozeLeads(null), []);
});

test("a null cell is an outcome that does not exist in this frame, never zero", () => {
  const rows = [o("Worm Guard/Bottom", null), o("Open Guard/Bottom", 20)];
  assert.deepEqual(ngClozeLeads(rows).map((x) => x.to), ["Open Guard/Bottom"]);
  assert.deepEqual(ngClozeLeads([o("Worm Guard/Bottom", null)]), [], "the only success does not exist here: nothing is said");
  assert.deepEqual(ngClozeLeads([o("Open Guard/Bottom", 0)]).map((x) => x.to), ["Open Guard/Bottom"], "0 exists (never attempted), and is kept");
});

test("a second place only from 25", () => {
  // the spec's own rows: Mount Escape to Half Guard Back Take (Back Control 35, Half Guard 30), Elbow Escape to Guard (16/16/8)
  assert.deepEqual(ngClozeLeads([o("Back Control/Top", 35), o("Half Guard/Bottom", 30), o("Mount/Bottom", 35, "failure")]).map((x) => x.to), ["Back Control/Top", "Half Guard/Bottom"]);
  assert.deepEqual(ngClozeLeads([o("Knee Shield Half Guard/Bottom", 30), o("Closed Guard/Bottom", 25)]).map((x) => x.to), ["Knee Shield Half Guard/Bottom", "Closed Guard/Bottom"], "25 is in");
  assert.deepEqual(ngClozeLeads([o("Half Guard/Bottom", 16), o("Closed Guard/Bottom", 16), o("Open Guard/Bottom", 8)]).map((x) => x.to), ["Half Guard/Bottom"], "no second place reaches 25");
  assert.deepEqual(ngClozeLeads([o("A/Top", 30), o("B/Top", 26), o("C/Top", 25)]).map((x) => x.to), ["A/Top", "B/Top"], "never a third");
});

test("ties keep the authored order", () => {
  assert.deepEqual(ngClozeLeads([o("Half Guard/Bottom", 30), o("Closed Guard/Bottom", 30)]).map((x) => x.to), ["Half Guard/Bottom", "Closed Guard/Bottom"]);
  assert.deepEqual(ngClozeLeads([o("X/Top", 10), o("Half Guard/Bottom", 30), o("Closed Guard/Bottom", 30)]).map((x) => x.to), ["Half Guard/Bottom", "Closed Guard/Bottom"]);
});

// THE SEAM (ruling 8): one function says where a row leads; the second line reads it and L2b's map will. On a small map
// of its own: a position, a submission, the control position a submission is held from, a move that is its own finish.
test("the seam: where a row leads is a place and its side, or a finish with no side; an outcome that does not resolve is counted, never guessed", () => {
  const nodes = [
    { t: "Half Guard Top", ty: "positions" },
    { t: "Armbar", ty: "submissions" },
    { t: "Armbar Control Top", ty: "positions", cal: { stateAlias: 1 } },
    { t: "Kimura from Guard", ty: "submissions" },
  ];
  const app = { nodes, graphName: (n) => (n.ty === "positions" ? n.t.replace(/ (Top|Bottom)$/, "") : n.t.replace(/ from .*$/, "")),
    _actOf: (opt) => opt.act, resolveOutcomeTo: (to) => to };
  const leads = (outcomes, idx = 9, s = null) => ngClozeLeadsOf(app, { idx, act: { cal: { outcomes } } }, s);
  assert.deepEqual(leads([o({ idx: 0, role: "bottom" }, 70)]), [{ idx: 0, sub: false, role: "bottom", name: "Half Guard" }], "a place and the side you land on");
  assert.deepEqual(leads([o({ idx: 1, role: "top" }, 60)]), [{ idx: 1, sub: true, role: null, name: "Armbar" }], "a submission is its finish: no side");
  assert.deepEqual(leads([o({ idx: 2, role: "top" }, 60)]), [{ idx: 2, sub: false, role: "top", name: "Armbar Control" }], "the position a submission is held from is a PLACE, with its side (L2-R1, ruling 5): the rule is the outcome's node");
  assert.deepEqual(leads([o({ terminal: true }, 55)], 3), [{ idx: 3, sub: true, role: null, name: "Kimura" }], "a move that ends the game names itself");
  assert.deepEqual(leads([o({ idx: 0, role: "top" }, 50), o({ idx: 1, role: "top" }, 30)]).map((l) => [l.name, l.role]), [["Half Guard", "top"], ["Armbar", null]], "a second place from 25, each by its own kind");
  const s = {};
  assert.deepEqual(leads([o({ idx: -1 }, 80), o({ idx: 0, role: "top" }, 30)], 9, s), [{ idx: 0, sub: false, role: "top", name: "Half Guard" }], "an outcome the map cannot place is left out");
  assert.equal(s.czLost, 1, "and counted");
  assert.deepEqual(leads([o({ idx: 0, role: "top" }, 40, "failure")]), [], "no success outcome: nothing is said");
});

// the question over the rows (v1.400.0, the owner's lab #50 and #78; the day's words after Done and the words over the rows,
// `ngClozeBack` and `ngClozeSay`, left with Done, the "Had it?" taps and "back in 7 days", #52 and #77)
test("the question", () => {
  assert.equal(ngClozeAsk(4), "Can you guess these 4 moves");
  assert.equal(ngClozeAsk(6), "Can you guess these 6 moves", "each hidden move one of the day's goal (U200): its number, never a word");
  assert.equal(ngClozeAsk(1), "Can you guess this move");
});

// ── the writer, on the app class (the census way: tests/_rating_fixture.mjs) ──
function app() {
  const a = ratingApp(DIR, "gi"), lines = [];
  let id = 100;
  a._progressHost = {
    journal: (_i, rows) => rows.map((r) => { lines.push([++id, ...r]); return id; }),
  };
  a._published = 0; a._publishKnowledge = () => { a._published++; };
  a._pushes = 0; a._pushCloud = () => { a._pushes++; };
  return { a, lines };
}
const SIX = [["76/bottom", "301", true], ["76/bottom", "302", true], ["76/bottom", "303", false], ["76/bottom", "304", true], ["90/top", "305", false], ["76/bottom", "306", true]];

test("a cloze of six writes six rows through the one writer: the row, the journal line, ONE revision, ONE republish, ONE save", () => {
  const { a, lines } = app(), D = RATING_DAY;
  a.moves = { "76/bottom": { 301: [D - 1, 7, D - 8, 1, 7, 7], 303: [D - 2, 30, D - 32, 1, 30, 30] } };
  const before = structuredClone(a.moves), rev = a._movesRev || 0;
  const u = a._gradeMoves(SIX);
  for (const [st, mv, ok] of SIX) {
    const want = ngKnowledgeScheduleRow(before[st] && before[st][mv], ok, D, 4);
    assert.deepEqual(a.moves[st][mv], want, `${st} ${mv}: the writer's own row, its pair at index 4`);
    assert.equal(a.moves[st][mv][2], D, "answered today");
    assert.equal(a.moves[st][mv][3], ok ? 1 : 0, "the answer at [3]");
  }
  assert.deepEqual(a.moves["76/bottom"][303].slice(0, 4), [D + 1, 1, D, 0], "not tapped: what a hidden move's No stores (back to one day)");
  assert.deepEqual(lines.map((l) => l.slice(1, 6)), SIX.map(([st, mv, ok]) => [1, st, mv, ok ? 1 : 0, D]), "one journal line an answer, in order");
  assert.deepEqual(lines.map((l) => l[6]), SIX.map(([st, mv]) => a.moves[st][mv]), "each line carries the row it left");
  assert.deepEqual(u.wrote, SIX.map(([st, mv]) => [st, mv, a.moves[st][mv]]), "it returns the rows it wrote");
  assert.deepEqual([a._movesRev - rev, a._published, a._saves], [1, 1, 1], "one revision, one republish, one save for the whole cloze");
});

test("six answers are six of the day's 20, by the plan's own rule; never on Multiple choice", () => {
  const { a } = app(), D = RATING_DAY;
  a.srs = { "Mount|Top": { q1: [D + 1, 1, D], q2: [D + 3, 3, D - 2] } };   // one card answered today
  assert.equal(a.practiceToday().done, 1);
  a._gradeMoves(SIX);
  assert.equal(a.practiceToday().done, 7, "each move answered is one, a Yes or not");
  assert.equal(a._movesToday(), G.ngGameplanMovesToday(a.moves, D), "the eager count IS the plan's (gameplan.src.js)");
  a.moves["76/bottom"][999] = [D + 9, 9, D - 1, 1];   // answered yesterday
  a.moves["76/bottom"][998] = [D + 1, 0, D, 1];       // not a row the plan counts (no interval)
  a._movesRev++;
  assert.equal(a.practiceToday().done, 7);
  assert.equal(a._movesToday(), G.ngGameplanMovesToday(a.moves, D));
  const get = a.get; a.get = (k, d) => (k === "mcMode" ? "mc" : get(k, d));
  assert.equal(a.practiceToday().done, 1, "Multiple choice: the plan asks no moves, so the day counts none (ruling 6)");
});

// ── the ruleset changed in mid-session (v1.424.5): the plan was made in the other one ──
// every move dealt at its seat in gi and not in no-gi, as the rating's game has them, with the place it is asked at
function giOnly(a) {
  const out = [], game = (f) => { a._giMode = f; if (a._rebuildRulesetMask) a._rebuildRulesetMask(); const g = a._ratingGame(f); a._practiceSeats(g); return { seats: g.seats, at: a._practiceSeatsAt.mseats }; };
  const no = game("nogi"), gi = game("gi"), dealt = (g, st, mv) => typeof g.seats.get(st)?.get(mv) === "number";
  for (const [st, hand] of gi.seats) for (const mv of hand.keys()) if (gi.at[st] && dealt(gi, st, mv) && !dealt(no, st, mv)) out.push({ id: "m:" + st + ":" + mv, key: st, move: mv, seat: gi.at[st] });
  return { out, flip: (f) => game(f) };
}
test("a plan made in gi, played in no-gi: a place asks only the moves no-gi deals there, the day's own and the owed ones alike", () => {
  const { a } = app(), { out, flip } = giOnly(a), seats = [...new Set(out.map((m) => m.seat))];
  assert.ok(out.length >= 10 && seats.length >= 5, `premise: ${out.length} moves at ${seats.length} places are gi's alone`);
  const seat = seats[0], only = out.filter((m) => m.seat === seat), st = only[0].key, gi = a._ratingGame("gi").seats.get(st);
  const both = [...gi.keys()].map((mv) => ({ id: "m:" + st + ":" + mv, key: st, move: mv, seat })).filter((m) => typeof gi.get(m.move) === "number" && !out.some((o) => o.id === m.id))[0];
  assert.ok(both, "premise: the place has a move both rulesets deal");
  const ids = (s, k = seat) => ngClozeLeft(a, s, k).map((m) => m.id), day = (moves) => ({ plan: { order: "worth", moves }, owedMoves: new Map() });
  assert.deepEqual(ids(day([only[0], both])), [only[0].id, both.id], "in gi: both, as planned");
  flip("nogi");
  assert.deepEqual(ids(day([only[0], both])), [both.id], "the day's own: the one no-gi deals");
  for (const k of seats) assert.deepEqual(ids(day(out.filter((m) => m.seat === k)), k), [], `${k}: nothing left to ask, so no card, no lit ›`);
  assert.deepEqual(ids({ plan: { order: "worth", moves: [only[0]] }, owedMoves: new Map([[seat, [only[0], both]]]) }), [both.id], "what the place owes beyond the day, the same");
  flip("gi");
  assert.deepEqual(ids(day([only[0], both])), [only[0].id, both.id], "back in gi: asked again");
  a.moves = { [st]: { [both.move]: [a._epochDay() + 9, 9, a._epochDay(), 1, 9, 9] } };
  assert.deepEqual(ids(day([only[0], both])), [only[0].id], "answered today, wherever: not asked again");
});
test("a plan made in gi, played in no-gi: a move no-gi does not deal does not hold the day's end back; one it deals does", () => {
  const { a } = app(), { out, flip } = giOnly(a), m = out[0], end = (moves) => {
    const cards = [], s = { plan: { moves }, completion: { appendChild: (c) => cards.push(c) } };
    Object.assign(a, { _session: s, drillListRef: { current: { querySelector: () => null } }, _paintGameStudyPanel() {}, _sessionDoneCard: () => "the end card",
      _gameplanProgress: () => ({ complete: true, total: 3, rows: [], newDebt: [], blocked: [] }) });
    a._paintGameplanProgress(s); return cards.length;
  };
  assert.equal(end([m]), 0, "in gi the move is still to be asked: no end card");
  assert.equal(end([]), 1, "the control: no move in the day, every card answered");
  flip("nogi");
  assert.equal(end([m]), 1, "in no-gi it can never be asked: the day has ended");
  const g = a._ratingGame("nogi").seats, st = [...g.keys()].find((k) => a._practiceSeatsAt.mseats[k] && [...g.get(k).values()].some((w) => typeof w === "number"));
  const mv = [...g.get(st)].find(([, w]) => typeof w === "number")[0];
  assert.equal(end([m, { id: "m:" + st + ":" + mv, key: st, move: mv, seat: a._practiceSeatsAt.mseats[st] }]), 0, "a move no-gi deals, not answered today: not yet");
});

// ── L2-R1 (the reader of PR #438 and the orchestrator's rulings, 18 Nov 2026) ──
test("a 'Did not' on a move you knew can lower the number, never the belt or its stripes (L2-R1, ruling 7)", () => {
  const { a } = app(), D = RATING_DAY, G = a._ratingGame("gi");
  const [st, hand] = [...G.seats].find(([, h]) => [...h].some(([, w]) => typeof w === "number" && w > 0));
  const mv = [...hand].find(([, w]) => typeof w === "number" && w > 0)[0];
  a.moves = { [st]: { [mv]: [D + 300, 365, D - 65, 1, 365, 365] } };   // known for a year, not due
  a._movesRev = (a._movesRev || 0) + 1;
  const n0 = a.rating().points, belt0 = JSON.stringify(a.beltWorn()), path0 = JSON.stringify(a.wornBelt());
  assert.ok(Number.isFinite(n0), "premise: the number is read");
  a._gradeMoves([[st, mv, false]]);
  const n1 = a.rating().points;
  assert.ok(n1 < n0, `the number dips, as a roll's No does (${n0} → ${n1}): the owner's rule is about the belt, not the number`);
  assert.equal(JSON.stringify(a.beltWorn()), belt0, "the belt and its stripes are what they were");
  assert.equal(JSON.stringify(a.wornBelt()), path0, "and the Path's own belt");
});

// THE RULE IS THE OUTCOME'S NODE (ruling 5), on the real wire, every seat of each ruleset's game and every move its hand
// deals: the second line's kind (a place with a side, or a finish with none) against the wire's own outcome id, which
// says it by its form (a role node ends in /top or /bottom; a submission and the end of the game do not).
test("over the whole wire, both rulesets: a row's second line agrees with its outcome's node (a role node is a place with its side, only a submission a finish)", () => {
  for (const frame of ["gi", "nogi"]) {
    const a = ratingApp(DIR, frame), G = a._ratingGame(frame), n = { moves: 0, place: 0, finish: 0, control: 0, none: 0, lost: 0, unpriced: 0, unpricedSeats: 0 };
    assert.ok(G && G.seats && G.seats.size > 100, frame + ": premise: the game's seats are read");
    for (const [st, hand] of G.seats) {
      const at = a._seatOf(st);
      if (!at) continue;
      const price = new Map([...hand].map(([mv, w]) => [String(mv), w])); let bare = 0;
      for (const opt of a._dealtOpts(at.i, at.role) || []) {
        const ord = String(a._ordById.get(a.siteIdOf(a.nodes[opt.idx].id)));
        if (price.has(ord) && typeof price.get(ord) !== "number") bare++;   // dealt here, and the game does not price it (ruling 8's count)
        n.moves++;
        const act = a._actOf(opt), wire = ngClozeLeads(act && act.cal && act.cal.outcomes), s = {}, leads = ngClozeLeadsOf(a, opt, s);
        if (!wire.length) { n.none++; assert.deepEqual(leads, [], st + ": no success outcome, nothing said"); continue; }
        n.lost += s.czLost || 0;
        assert.equal(leads.length + (s.czLost || 0), wire.length, st + " " + a.nodes[opt.idx].t + ": one lead an outcome, or counted as lost");
        if (s.czLost) continue;
        wire.forEach((o, i) => {
          const l = leads[i], role = (/\/(top|bottom)$/i.exec(String(o.to)) || [])[1], what = st + " " + a.nodes[opt.idx].t + " → " + o.to;
          if (role) {
            assert.deepEqual([l.sub, l.role], [false, role.toLowerCase()], what + ": a role node is a place, with its side");
            assert.equal(a.nodes[l.idx].ty, "positions", what);
            n.place++; if (a.nodes[l.idx].cal && a.nodes[l.idx].cal.stateAlias) n.control++;
          } else {
            assert.deepEqual([l.sub, l.role], [true, null], what + ": a submission (or the end of the game) is a finish, no side");
            n.finish++;
          }
        });
      }
      if (bare) { n.unpriced += bare; n.unpricedSeats++; }
    }
    console.log(`[cloze] ${frame}: ${n.moves} dealt moves read · places ${n.place} (of them ${n.control} a control position a submission is held from) · finishes ${n.finish} · no success outcome ${n.none} · not resolved ${n.lost} · dealt and not priced by this ruleset's game: ${n.unpriced} moves at ${n.unpricedSeats} seats`);
    assert.ok(n.place > 0 && n.finish > 0, frame + ": both kinds were met (" + JSON.stringify(n) + ")");
    assert.ok(n.control > 0, frame + ": and control positions among the places");
    assert.equal(n.lost, 0, frame + ": every outcome of a dealt move resolves on this wire");
  }
});

// ── WHICH ROW LIGHTS ITS WAY (L2b S4): `ngClozeWay`, against a DOM of its own (the rows, the pointer, the focus) ──
// The cloze's rows are elements in its own order; `:hover` is the row under the pointer, `host:hover` the pointer over the
// cloze at all, `document.activeElement` the focus. What is read: which row, a bar or a row, and where its line goes.
//   CW1 a bar's way given a line (no `bar` mode)                      → "before Show only a bar lights…"
//   CW2 the second lead drawn (the last, not the first)               → "after Show the way goes to the FIRST place…"
//   CW3 a move that keeps the place given a destination               → "a move that keeps the place…"
//   CW4 the focused row read while the pointer is over the cloze      → "the pointer's row, else the focused row…"
//   CW5 a tablet's tap kept across Hide (`showN` not read)            → "a tablet's tap lights its row…"
function wayOf(o = {}) {
  const P = { idx: 100, pi: 101 }, rows = o.rows || [
    { id: "a", idx: 1, ask: true, leads: [{ idx: 50, sub: false }] },
    { id: "b", idx: 2, ask: false, leads: [{ idx: 60, sub: false }, { idx: 61, sub: false }] },
    { id: "c", idx: 3, ask: true, leads: [{ idx: 100, sub: false }] },
    { id: "d", idx: 4, ask: true, leads: [{ idx: 4, sub: true }] },
  ];
  const els = rows.map((r) => ({ r })), c = { seat: "S", rows, shown: !!o.shown, done: o.done || null, tap: o.tap || null, showN: o.showN || 0 };
  let hover = o.hover == null ? null : els[o.hover], over = !!o.over || hover != null, focus = o.focus == null ? null : els[o.focus];
  for (const e of els) e.closest = () => e;
  const host = { isConnected: true, querySelectorAll: () => els, querySelector: () => hover, matches: () => over, contains: (x) => els.includes(x) };
  globalThis.document = { activeElement: focus };
  const s = { czOpen: "S", cz: new Map([["S", c]]), czHost: host };
  const app = { _session: s };
  return ngClozeWay(app, { n: P, c });
}
test("before Show only a bar lights, where its move lives: a solid row lights nothing", () => {
  assert.deepEqual(wayOf({ hover: 0 }), { bar: true, move: 1 });
  assert.equal(wayOf({ hover: 1 }), null, "a remembered row is no bar: nothing before Show");
});
test("after Show the way goes to the FIRST place the row leads to; a second stays undrawn", () => {
  assert.deepEqual(wayOf({ shown: true, hover: 0 }), { bar: false, move: 1, dest: 50, row: "a" });
  assert.equal(wayOf({ shown: true, hover: 1 }).dest, 60, "two places: the first, the more likely");
});
test("a move that keeps the place, or that is itself the finish, runs its line place to move only", () => {
  assert.equal(wayOf({ shown: true, hover: 2 }).dest, null, "it leads back to the place");
  assert.equal(wayOf({ shown: true, hover: 3 }).dest, null, "it is the finish");
});
test("the pointer's row while the pointer is over the cloze, else the focused row; after Done nothing", () => {
  assert.equal(wayOf({ shown: true, hover: 0, focus: 1 }).move, 1, "the pointer's row wins");
  assert.equal(wayOf({ shown: true, over: true, focus: 1 }), null, "the pointer over the cloze but on no row: not the focused one");
  assert.equal(wayOf({ shown: true, focus: 1 }).move, 2, "the pointer away: the focused row");
  assert.equal(wayOf({ shown: true, hover: 0, done: { rows: new Map() } }), null, "after Done no row lights");
});
test("a tablet's tap lights its row after Show, until the next Show, Done or the cloze leaving", () => {
  assert.equal(wayOf({ shown: true, tap: { id: "b", show: 2 }, showN: 2 }).move, 2, "the tapped row, this Show's");
  assert.equal(wayOf({ shown: true, tap: { id: "b", show: 1 }, showN: 2 }), null, "a tap from an earlier Show (a Hide since) lights nothing");
  assert.equal(wayOf({ shown: false, tap: { id: "b", show: 2 }, showN: 2 }), null, "hidden: nothing");
  assert.equal(wayOf({ shown: true, hover: 0, tap: { id: "b", show: 2 }, showN: 2 }).move, 1, "the pointer's row wins over a tap");
});
