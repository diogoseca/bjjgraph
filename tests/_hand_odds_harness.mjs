// The app, the solver and the short sum side by side on the same hand (tests/hand_odds.test.mjs, tests/artifacts/hand_odds_judge.mjs).
// The app is the real class on the real download; the solver is the worker's own modules on the data the build makes for it.
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { handOddsWays } from "../neural/build/hand-odds-ways.mjs";

const root = fileURLToPath(new URL("..", import.meta.url)), read = p => readFileSync(resolve(root, p), "utf8");
export const data = process.env.BJJ_HAND_ODDS_DATA || resolve(root, "source/quartz/static/neural");
const module_ = async text => import("data:text/javascript;base64," + Buffer.from(text).toString("base64"));
export const K = await module_(read("neural/src/knowledge-profile.src.js"));
const oddsSource = process.env.BJJ_HAND_ODDS_SOURCE ? readFileSync(process.env.BJJ_HAND_ODDS_SOURCE, "utf8") : read("neural/src/hand-odds.src.js");
export const Odds = await module_(oddsSource);
// The same source with a window on the last move, for `honest` below. A line that has moved is an error, never a silent pass.
const seam = "    // EVERY MOVE BEFORE IT, once over.";
if (oddsSource.split(seam).length !== 2) throw new Error("hand-odds: the seam after the last move is gone");
const Window = await module_(oddsSource.replace(seam, "    ngOdds.last = { order, choices, taken, win: [...last.win], loss: [...last.loss] };\n" + seam));
export const M = new Function("module", "require", read("neural/src/mdp-identity.src.js") + "\n" + read("neural/src/mdp-model.src.js") + "\nconst core=module.exports;\n"
  + read("neural/src/mdp-adapter.src.js") + "\nreturn {...core,...module.exports};")({ exports: {} }, createRequire(resolve(root, "neural/src/mdp-model.src.js")));
const Component = new Function("DCLogic", "React", knowledgeSource + "\n" + read("neural/src/app.src.jsx") + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });
const raw = readFileSync(resolve(data, "graph-data.json"));
export const ways = handOddsWays(data);

/** the solver's own tables, made from the same files by the generator the build runs */
export function solverTables() {
  const dir = mkdtempSync(resolve(tmpdir(), "hand-odds-"));
  try {
    execFileSync("python3", ["-B", resolve(root, "scripts/regenerate_mdp_data.py"), "--source-root", root, "--data-root", data,
      "--output", resolve(dir, "transport"), "--decoded-output", resolve(dir, "decoded")], { encoding: "utf8", timeout: 120000, maxBuffer: 4 << 20 });
    return Object.fromEntries(["gi", "nogi"].map(frame => [frame, JSON.parse(readFileSync(resolve(dir, "decoded", frame + "-lambda-2.json"), "utf8"))]));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** the app in one ruleset, with every finish's own file in, as a game that has visited them all */
export function appFor(frame) {
  const a = Object.create(Component.prototype);
  Object.assign(a, { settings: {}, beats: [], get: (key, v) => key === "lossAversion" ? 2 : v, set() {}, track() {}, fx() {}, _saveProgress() {}, playerRole: "top", currentPos: 0,
    prep: {}, _sharp: {}, _giMode: frame, aiSkill: .13, _qMod: 0, _combo: 0, moveCount: 0, maxMoves: 10, flashcards: { decks: {} }, _ready: {} });
  a._deckHasCards = key => !!a._ready[key];
  a.ingest(JSON.parse(raw));
  for (const n of a.nodes) if (n.ty === "submissions" && n.role === "attacker") {
    const body = JSON.parse(readFileSync(resolve(data, "submission-details", a.qhash(n.t) + ".json"), "utf8"))[n.t];
    n.cal.defenses = body.choices; n._defenseDetails = body.details;
  }
  return a;
}
export const profileOf = a => K.ngKnowledgeBuildProfile({ prep: a._knowledgePrep(), sharp: a._sharp, userMods: a.userMods, filmLook: a._filmLook });

/** what the app deals where it stands: your cards and the opponent's */
export function dealt(a) {
  const finish = a.submissionNode(a.nodes[a.currentPos]), caught = finish && a.playerRole !== finish.fromRole;
  a._defendSub = caught ? finish.idx : null;
  return { own: caught ? a.submissionDefenses(finish) : a.optionsFor(a.currentPos, a.playerRole), threats: caught ? [] : a.opponentThreats(a.currentPos), caught: !!caught };
}

/** the short sum, all of it in one go */
export const boardFor = a => ({ roll: Odds.ngOdds(a, Odds.ngOddsWays(ways.text, a.nodes), K), seen: Window.ngOdds(a, Window.ngOddsWays(ways.text, a.nodes), K) });
export const finish = steps => { let r; do r = steps.next(); while (!r.done); return r.value; };

const sha = x => createHash("sha256").update(x).digest("hex"), graphHash = sha(raw);
const BUDGET = { maxStates: 400000, maxBranches: 4000000, maxMilliseconds: 1800000, maxPolicyIterations: 4096 };
const snapshotOf = a => M.ngMdpNormalizeRootSnapshot({ nodeId: a.nodes[a.canonicalState(a.currentPos, a.playerRole)].id, role: a.playerRole, phase: "user", moveCount: a.moveCount,
  arrivalAge: 0, qMod: a._qMod, combo: a._combo, positionKey: a._posKey, panicKey: a._panicKey || null }, horizonOf(a));
const horizonOf = a => ({ kind: "actual-roll", episodeCap: a.maxMoves, moveCount: a.moveCount });
function requestOf(a, profile, snapshot, threatIds) {
  const bt = a._beltTest;
  return { apiVersion: 2, requestId: "hand", revision: 1, modelHash: "m", mechanicsHash: "m", graphHash, profileHash: profile.fingerprint, opponentPolicyHash: "m",
    ruleset: a._giMode, horizon: horizonOf(a), objective: "max-win/min-loss/min-nontermination", futureStudyPolicy: "no-additional-study-events",
    state: { id: M.ngMdpStateId(snapshot), snapshot, aiSkill: a.aiSkill, challenge: bt ? { names: bt.names, pointsWin: bt.pointsWin } : null }, ...(threatIds.length ? { threatIds } : {}) };
}
const run = (adapter, request, budget) => {
  const res = M.ngMdpSolve(M.ngMdpExpand(adapter, request, budget), request, budget);
  if (!["ready", "bounded"].includes(res.root.status)) throw new Error("the solver has no answer: " + res.root.reason);
  return res;
};
// Which of the solver's actions is which card: by the move and where it leads. Two ways out of one finish may share a place;
// they are told apart by their turn, which both lists keep.
function match(a, own, actions) {
  const name = o => [o.node.id, o.res >= 0 && o.action !== "finish" ? a.nodes[o.res].id : null].join(">");
  const left = actions.map(x => { const what = JSON.parse(x.id); return [what[1], what[3] ?? null].join(">"); });
  return own.map(o => { const i = left.indexOf(name(o)); if (i >= 0) left[i] = null; return i; });
}

/** the solver on the hand the app stands at, asked as the app asks it: { order, count, suggested, own, threats } in the app's order */
export function solved(a, graph, own, threats, budget = BUDGET) {
  const profile = profileOf(a), adapter = M.ngMdpCreateGameAdapter(graph, profile, K, { deckReady: a._ready }), snapshot = snapshotOf(a);
  const request = requestOf(a, profile, snapshot, [...new Set(threats.map(o => a.threatIdOf(o)))]);
  const { actions } = adapter.enumerate(adapter.normalize(snapshot, request), request), at = match(a, own, actions);
  request.requestedActionIds = actions.map(x => x.id);
  const res = run(adapter, request, budget), by = new Map(res.actions.map(r => [r.actionId, r])), threat = new Map((res.threats || []).map(t => [t.techniqueId, t]));
  return { order: at, count: actions.length, suggested: at.indexOf(actions.findIndex(x => x.id === res.root.selectedActionId)), root: res.root, quality: res.quality.numericalStatus,
    own: at.map(i => i < 0 ? null : by.get(actions[i].id)), threats: threats.map(o => threat.get(a.threatIdOf(o)) || null) };
}

const LANDED = ["success", "escape", "entry"];
/**
 * THE SAME FOR MANY HANDS IN ONE RUN. The solver values extra branches beside its hand (that is how the app gets the numbers of
 * the opponent's cards), so every card of every hand goes in as such a branch: whole, and its two halves (it lands, it misses).
 * One run then answers every place of a ruleset. `hands` are { stand } functions; each puts the app at its place.
 */
export function solvedAll(a, graph, hands, budget = BUDGET) {
  const profile = profileOf(a), adapter = M.ngMdpCreateGameAdapter(graph, profile, K, { deckReady: a._ready }), probes = [], out = [];
  let root = null;
  const probe = branches => { probes.push({ techniqueId: "b" + probes.length, status: "ready", branches }); return probes.length - 1; };
  const half = rows => {
    const p = rows.reduce((sum, r) => M.ngMdpAdd(sum, M.ngMdpRat(r.probability)), M.ngMdpRat(0));
    return p[0] ? { p: M.ngMdpNumber(p), at: probe(rows.map(r => ({ ...r, probability: M.ngMdpFraction(M.ngMdpDiv(M.ngMdpRat(r.probability), p)) }))) } : { p: 0, at: -1 };
  };
  for (const hand of hands) {
    hand.stand();
    const { own, threats, caught } = dealt(a), snapshot = snapshotOf(a), request = requestOf(a, profile, snapshot, []);
    root ||= snapshot;
    const { actions } = adapter.enumerate(adapter.normalize(snapshot, request), request), ids = [...new Set(threats.map(o => a.threatIdOf(o)))];
    const cards = actions.map(x => { const lands = r => r.events.some(e => LANDED.includes(e));
      return { all: probe(x.branches), lands: half(x.branches.filter(lands)), misses: half(x.branches.filter(r => !lands(r))), followUp: x.followUp }; });
    out.push({ hand, own, threats, caught, order: match(a, own, actions), count: actions.length, cards, danger: ids.length ? new Map(adapter.threats(snapshot, request, ids).map(t => [t.techniqueId, probe(t.branches)])) : new Map() });
  }
  const res = run({ ...adapter, threats: () => probes }, requestOf(a, profile, root, ["all"]), budget), value = i => i < 0 ? null : res.threats[i];
  return out.map(h => ({ ...h, solver: { order: h.order, count: h.count, quality: res.quality.numericalStatus, 
    own: h.order.map(i => { if (i < 0) return null; const c = h.cards[i], f = c.followUp;
      return { ...value(c.all), split: { lands: c.lands.p, winIfLands: value(c.lands.at)?.outcomes.win ?? null, winIfMisses: value(c.misses.at)?.outcomes.win ?? null },
        ...(f ? { followUp: { chance: M.ngMdpNumber(M.ngMdpRat(f.chance)) } } : {}) }; }),
    threats: h.threats.map(o => value(h.danger.get(a.threatIdOf(o)) ?? -1)) } }));
}

// ── THE JUDGE ────────────────────────────────────────────────────────────────────────────────────────────────────────────
export const Choice = await module_(read("neural/src/choice-value.src.js"));
const percent = Choice.ngChoiceValuePercent;

/** every seat a roll can stand at with cards of your own, on the side the place is for */
export const seatsOf = a => a.nodes.filter(n => n.ty === "positions" && a.rsAllows(n) && a.canonicalState(n.idx, n.role) === n.idx).map(n => ({ idx: n.idx, role: n.role }));
export const finishesOf = a => a.nodes.filter(n => n.ty === "submissions" && n.role === "attacker" && a.rsAllows(n));

/** a small seeded draw, so a hand that differs can be dealt again from its number */
export function draws(seed) {
  let x = seed >>> 0;
  return () => { x = (x + 0x6d2b79f5) >>> 0; let t = x; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** stand the app at a place: `later` false is a first hand of somebody who knows nothing, true is any moment of any roll */
export function standAt(a, rnd, later, seat, belts) {
  const pick = list => list[rnd() * list.length | 0];
  Object.assign(a, { prep: {}, _sharp: {}, userMods: [], _filmLook: {}, _ready: {}, _beltTest: null, _qMod: 0, _combo: 0, moveCount: 0, _panicKey: null,
    maxMoves: 9 + (rnd() * 4 | 0), aiSkill: .06 + rnd() * .14 });
  if (later) {
    a._combo = pick([0, 0, 1, 2, 3, 4, 5, 7]); a._qMod = pick([0, 0, 0, -.04, -.08]);
    if (rnd() < .1) { const b = pick(belts); a._beltTest = { beltId: b.id, names: b.pool[a._giMode].slice(), maxMoves: b.test.maxMoves, pointsWin: b.test.pointsWinDominance }; a.maxMoves = b.test.maxMoves; }
    a.moveCount = rnd() * a.maxMoves | 0;
    if (rnd() < .8) {
      const density = pick([.02, .2, .8]);
      for (const n of a.nodes) {
        const keys = n.ty === "positions" ? [a.posFamily(n.t) + "|" + (n.role === "top" ? "Top" : "Bottom")] : [n.t + "|" + (n.role === "defender" ? "Defender" : "Attacker")];
        for (const key of keys) { if (rnd() < density) a.prep[key] = 1 + (rnd() * 6 | 0); if (rnd() < .3) a._ready[key] = true; if (rnd() < .002) a._sharp[key] = pick([.1, .075, .05, .025]); }
      }
      if (rnd() < .2) a.userMods = [{ on: true, name: pick(a.nodes.filter(n => n.ty === "transitions")).t, pct: 5 + (rnd() * 90 | 0) }];
      if (rnd() < .3) for (let i = 0; i < 20; i++) a._filmLook[pick(a.nodes).t] = true;
    }
    const u = rnd();
    seat ||= u > .6 ? pick(finishSeats(a, u > .8)) : pick(seatsOf(a));
  }
  sit(a, seat, rnd);
}
/** the two sides of every finish: caught in it, or finishing */
export const finishSeats = (a, caught) => finishesOf(a).map(f => caught ? { idx: f.pi, role: f.fromRole === "top" ? "bottom" : "top" } : { idx: f.idx, role: f.fromRole });
/** the app at a place, with the keys a landing sets there (enterLand, enterDefense) */
export function sit(a, seat, rnd) {
  a.currentPos = a.canonicalState(seat.idx, seat.role); a.playerRole = seat.role;
  const finish = a.submissionNode(a.nodes[a.currentPos]), caught = finish && seat.role !== finish.fromRole;
  a._panicKey = null; const ready = Object.keys(a._ready);
  // Caught: the deck of the place before is what you have while the finish's own deck is not loaded (`_panicKey`); then the landing
  // sets the finish's own (`buildDrillPanel`). A deck opened from the pane while the roll waits takes the slot too (`openStudy`).
  const any = () => ready[rnd() * ready.length | 0] || null;
  a._posKey = caught ? rnd() < .5 ? null : any() : a.deckKeyFor(a.nodes[a.currentPos]).key;
  if (caught) { const own = a.defendKeyFor(finish); a._panicKey = a._deckHasCards(own) ? own : a._deckHasCards(a._posKey) ? a._posKey : null; a._posKey = own; }
  if (rnd() < .1 && any()) a._posKey = any();
}

/**
 * One step of a real roll from the place the app stands at: a card of yours or of the opponent's is played and lands, or you get
 * out of a finish. Returns how many places were arrived at (none when the opponent goes for a finish: the same move goes on), or
 * null where the step would end the roll.
 */
export function step(a, rnd) {
  const { own, threats, caught } = dealt(a), o = [...own, ...threats][rnd() * (own.length + threats.length) | 0], flip = r => r === "top" ? "bottom" : "top";
  const go = (idx, role, arrived) => { const n = a.nodes[idx]; sit(a, { idx: n.ty === "submissions" || !n.role || n.role === role || !(n.pi >= 0) ? idx : n.pi, role }, rnd); a.moveCount += arrived; return arrived; };
  if (!o || a.moveCount + 1 >= a.maxMoves) return null;
  if (o.action === "escape") return go(o.res, caught ? o.destinationRole : flip(o.destinationRole), 1);
  if (o.node.ty === "submissions") return o.threat ? go(a.submissionNode(o.node).idx, flip(o.node.fromRole), 0) : o.action === "finish" ? null : go(o.idx, o.node.fromRole, 1);
  const lands = (o.node.cal?.outcomes || []).filter(x => x.result === "success").map(x => a.resolveOutcomeTo(x.to)).filter(r => r.idx >= 0 && r.role)[0];
  return lands ? go(lands.idx, o.threat ? flip(lands.role) : lands.role, 1) : null;
}

export const tally = () => ({ hands: 0, cards: 0, threats: 0, entries: 0, belts: 0, caught: 0, finishing: 0, practised: 0, recent: 0, lastMove: 0, exact: 0, tiedRanks: 0,
  played: 0, worst: { honest: 0, win: 0, lands: 0, misses: 0, works: 0, threat: 0, lossAbove: 0, lossBelow: 0, lossBelowBelt: 0, threatLossAbove: 0 },
  differ: { printed: 0, order: 0, threatOrder: 0, dealt: 0, lossPrinted: 0, margin: 0 }, zeros: {}, ranges: { win: 0, loss: 0, threat: 0, hands: 0 }, examples: [] });

/** the hand the app stands at, asked by itself (small: under 400 MB for a first hand), into the tally `t` */
export function judge(a, graph, board, t, say = "") {
  const { own, threats, caught } = dealt(a); t.recent += recent(a);
  return compare(a, own, threats, caught, finish(board.roll())(own, threats), solved(a, graph, own, threats), t, say);
}
/** many hands of one player at one moment: one run of the solver, and one of the sum, or one per hand when the player has just
 *  answered something: then the sum follows the roll from the place it stands at */
export const recent = a => Object.keys(a._sharp).length > 0;
export function judgeAll(a, graph, board, hands, t, say = "") {
  const all = solvedAll(a, graph, hands).filter(h => h.own.length); let read = null;
  for (const h of all) {
    h.hand.stand(); dealt(a);
    if (!read || recent(a)) read = finish(board.roll());
    t.recent += recent(a);
    compare(a, h.own, h.threats, h.caught, read(h.own, h.threats), h.solver, t, say);
  }
  circle(board, t);
  return t;
}
const circle = (board, t) => { const c = honest(board); t.played += c.played; t.worst.honest = Math.max(t.worst.honest, c.off); };
function compare(a, own, threats, caught, s, r, t, say) {
  const far = (x, y) => Math.abs((x ?? 0) - (y ?? 0));
  const example = (what, ...more) => { if (t.examples.length < 12) t.examples.push([what, a._giMode, a.nodes[a.currentPos].id, a.playerRole, say, ...more]); };
  t.hands++; t.cards += own.length; t.threats += threats.length; t.caught += caught; t.finishing += !caught && a.nodes[a.currentPos].ty === "submissions"; t.belts += !!a._beltTest;
  t.practised += Object.keys(a.prep).length > 0; t.lastMove += a.moveCount >= a.maxMoves - 1;
  // The same cards in the same dealt order: the solver ranks the hand itself, from the same record. Two cards whose rank is equal
  // but for its last digit (Kosoto Gari and Harai Goshi from standing, for some players) may trade places: the app and the solver
  // add the same figures in another order, and nothing printed hangs on it, because the cards are sorted by the app's own deal.
  const swapped = r.order.some((at, i) => at !== i);
  if (r.count !== own.length || new Set(r.order).size !== own.length || r.order.some((at, i) => at !== i && !(Math.abs(own[at]?.ord - own[i].ord) < 1e-9))) { t.differ.dealt++; example("dealt", r.order.join(), r.count); }
  t.tiedRanks += swapped;
  if (r.own.some(x => !x) || r.threats.some(x => !x || !x.outcomes)) { example("missing"); t.differ.dealt++; return t; }
  // WHERE THE SOLVER HAS NO ONE FIGURE. It carries a margin around every figure, and prints a range where the margin's two ends print
  // differently: a win chance of exactly 0 with a margin of a rounding is "0–1%" there, and such a hand it does not rank. Only there the
  // question is another one: does the sum's number lie inside the margin. These are counted apart (`ranges`) and the test names the
  // hands they are in. Such a margin is a rounding around an exact 0 and nothing wider (`ZERO`). Everywhere else: equal to the digit.
  const ZERO = 1e-14, rangeOf = (kind, value, m) => {
    if (!ranged(m)) return false;
    t.ranges[kind]++; (t.zeros[say] ||= { win: 0, loss: 0, threat: 0 })[kind]++;
    if (!(Math.abs(value) <= ZERO && m[0] <= 0 && m[1] <= ZERO)) { t.differ.margin++; example("margin", kind, value, m); }
    return true;
  };
  const ranged = m => !!m && percent(m[0]) !== percent(m[1]), inside = (y, m) => y >= m[0] && y <= m[1], winMargin = x => x.outcomeBounds?.win ?? x.winBounds;
  own.forEach((o, i) => {
    const x = r.own[i], y = s.own[i], w = t.worst, card = [o.node.id, a.nodes[o.res]?.id];
    w.win = Math.max(w.win, far(x.outcomes.win, y.win));
    w.lands = Math.max(w.lands, far(x.split.lands, y.lands), far(x.split.winIfLands, y.winIfLands)); w.misses = Math.max(w.misses, far(x.split.winIfMisses, y.winIfMisses));
    if (x.followUp || y.works != null) { t.entries++; w.works = Math.max(w.works, x.followUp && y.works != null ? far(x.followUp.chance, y.works) : 1); }
    const loss = y.loss - x.outcomes.loss;
    w.lossAbove = Math.max(w.lossAbove, loss); w.lossBelow = Math.max(w.lossBelow, -loss); if (a._beltTest) w.lossBelowBelt = Math.max(w.lossBelowBelt, -loss);
    const wins = winMargin(x), losses = x.outcomeBounds?.loss, open = rangeOf("win", x.outcomes.win, wins);
    if (rangeOf("loss", x.outcomes.loss, losses) ? !inside(y.loss, losses) : percent(x.outcomes.loss, losses) !== percent(y.loss)) { t.differ.lossPrinted++; example("loss", ...card, x.outcomes.loss, y.loss, losses); }
    const print = (p, landed, missed, works) => [percent(p), landed == null ? "" : landed === 1 ? "you win" : landed === 0 ? "nothing" : percent(landed),
      missed == null ? "" : missed === 0 ? "nothing" : percent(missed), works == null ? "" : percent(works)].join(" ");
    const theirs = print(x.split.lands, x.split.winIfLands, x.split.winIfMisses, x.followUp?.chance);
    const mine = print(y.lands, y.winIfLands, y.winIfMisses, y.works);
    if (theirs !== mine || (open ? !inside(y.win, wins) : percent(x.outcomes.win, wins) !== percent(y.win))) { t.differ.printed++; example("printed", ...card, theirs, mine, x.outcomes.win, y.win, wins); }
  });
  threats.forEach((o, i) => {
    const x = r.threats[i], y = s.threats[i];
    t.worst.threat = Math.max(t.worst.threat, far(x.outcomes.win, y.win)); t.worst.threatLossAbove = Math.max(t.worst.threatLossAbove, y.loss - x.outcomes.loss);
    const wins = winMargin(x), open = rangeOf("threat", x.outcomes.win, wins);
    if (open ? !inside(y.win, wins) : percent(x.outcomes.win, wins) !== percent(y.win)) { t.differ.printed++; example("threat", o.node.id, x.outcomes.win, y.win, wins); }
  });
  // THE ORDER of the numbers: the app's old sort on both sets, with one card called Suggested for both, so what differs is a number.
  // The order the hand is really laid in, and that card, are compared where cards tie (tests/hand_odds.test.mjs).
  const best = s.own.map((y, i) => i).sort((i, j) => { const d = s.own[j].win - s.own[i].win; return Math.abs(d) > 1e-12 ? d : (Math.abs(s.own[i].loss - s.own[j].loss) > 1e-12 ? s.own[i].loss - s.own[j].loss : i - j); })[0];
  if (r.quality === "exact-rational") t.exact++;
  const vector = (win, loss) => ({ win, loss, explicitNoResult: Math.max(0, 1 - win - loss), nontermination: 0 }), ids = own.map((_, i) => String(i));
  const shot = (quality, rows, picked) => ({ quality: { numericalStatus: quality }, root: { selectedActionId: String(picked) }, actions: rows });
  // a hand with such a card is ranked on the solver's figures and, for that card alone, on the sum's number, which lies in its margin
  const firm = r.own.map((x, i) => ({ ...x, actionId: ids[i], ...(ranged(winMargin(x)) ? { outcomes: vector(s.own[i].win, s.own[i].loss), outcomeBounds: undefined, winBounds: undefined } : {}) }));
  t.ranges.hands += r.own.some(x => ranged(winMargin(x)));
  const theirs = Choice.ngChoiceValueOrder(ids, shot(r.quality, firm, best), true);
  const mine = Choice.ngChoiceValueOrder(ids, shot(r.quality, s.own.map((y, i) => ({ actionId: ids[i], status: "ready", outcomes: vector(y.win, y.loss) })), best), true);
  if (!theirs || !mine || theirs.join() !== mine.join()) { t.differ.order++; example("order", theirs?.join(), mine?.join()); }
  const names = [...new Set(threats.map(o => a.threatIdOf(o)))], row = list => list.map((x, i) => ({ techniqueId: a.threatIdOf(threats[i]), status: "ready", outcomes: x }));
  const danger = [r.threats.map(x => x.outcomes), s.threats.map(y => vector(y.win, y.loss))].map(list => Choice.ngChoiceValueThreatOrder(names, { threats: row(list) }).join());
  if (danger[0] !== danger[1]) { t.differ.threatOrder++; example("threat order", ...danger); }
  return t;
}

/**
 * THE LAST MOVE GOES ROUND IN CIRCLES, and a circle can promise what nobody collects: a play that only ever comes back to the
 * same place looks as good as the best play there. So follow the plays that were taken, from nothing, and see that they really
 * win and lose that often. Returns the largest difference and how many places had a play to follow.
 */
export function honest(board) {
  finish(board.seen());
  const { order, choices, taken, win, loss } = Window.ngOdds.last, w = win.map(() => 0), l = loss.map(() => 0);
  let moved = 1, rounds = 0, played = 0, off = 0;
  while (moved > 1e-15 && rounds++ < 20000) {
    moved = 0;
    for (const u of order) {
      const list = choices[u][taken[u] ?? 0]; if (!list) continue;
      let [a, b] = list;
      for (let i = 2; i < list.length; i += 4) if (list[i + 1] === 1) { if (list[i + 3] > 0) a += list[i]; else if (list[i + 3] < 0) b += list[i]; } else { a += list[i] * w[list[i + 2]]; b += list[i] * l[list[i + 2]]; }
      moved = Math.max(moved, Math.abs(a - w[u]), Math.abs(b - l[u])); w[u] = a; l[u] = b;
    }
  }
  for (const u of order) { played += choices[u].length > 0; off = Math.max(off, Math.abs(w[u] - win[u]), Math.abs(l[u] - loss[u])); }
  return { off, played, rounds };
}
