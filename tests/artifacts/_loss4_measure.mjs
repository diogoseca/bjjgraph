// LOSS4 (v1.402.0; the owner, 14 Dec 2026: "a loss is like -1 and a win is +1"): what moving Master the game's loss weight
// from 0 (win chance only, v1.382.0) to 1 (win minus loss) does to the first 20 NEW things a player is asked, and to the
// chance to win and to lose a roll after learning them. The numbers ship in tests/artifacts/loss4_measure.json and in the
// v1.402.0 archive entry; this script recomputes them. Not a test: `node --test tests/*.test.mjs` does not collect it.
//
//   node tests/artifacts/_loss4_measure.mjs            prints the table, writes nothing
//   node tests/artifacts/_loss4_measure.mjs --write    also rewrites tests/artifacts/loss4_measure.json
//
// THE PLAYERS, gi and no-gi, each built by rule from the worktree's own wire (source/quartz/static/neural), never by a typed key:
//   new     a new white belt: nothing answered, nothing rolled
//   2w, 6w  REAL-SHAPED: a player who did Master the game for 14 (2w) or 42 (6w) days, 20 new things a day, every one
//           answered right, from the plan the app dealt them; the past is dealt at λ 0 (dev's rule until this change), so the
//           two fixtures are the same whatever the constant in the source. Each answer is stored the way the app stores it
//           (a card: its deck's `prep` + 1, a row and a stage; a move: its seat's row, answered Yes) and nothing is due today
//           (every row [today + 25, 30, today − 5]), so today's plan is new things only, as it is once a day's reviews are done.
//           No rolls are recorded: every player plays the authored attempt shares (FLOW's `pi` null)
// THE PLAN at λ 0 and λ 1: the order the app builds (`ngPracticeOrder`, the very input `planSummary` hands it, captured), not
// lazy, its first 20 new things in the order the law visits them. `app` says which λ the app's own plan equals (its constant).
// THE MEASURE: FLOW's backward pass (flow.src.js, H 11 plies: the plan's own roll) at the mastery after learning the first k
// things (practice-queue's own "learned" rule, `ngPqValueSteps`), from three starts: standing (the plan's start), and two
// ground starts, closed guard and side control (half on each seat, `ngFlowStart`). win / loss / runs-out sum to 1.
// "moved": places k (1..20) where the two lists differ; "new": things in the λ 1 list that the λ 0 list does not hold (as a
// multiset: a card is its deck); "more": of the first 10 decks of "More new cards" (`ngGameplanWorthPool`), how many differ.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = (n) => readFileSync(resolve(ROOT, "neural/src", n), "utf8");
const strip = (s) => s.replace(/^export (function|const|let|var|class) /gm, "$1 ").replace(/^import .*;\n/gm, "").replace(/^export \{[^}]*\} from .*;\n/gm, "");
const { gameplanAppSource } = await import(resolve(ROOT, "tests/_gameplan_harness.mjs"));
const masterList = strip(SRC("master-cloze.src.js")) + "\n" + strip(SRC("master-list.src.js"));
const order = strip(SRC("rating.src.js")) + "\n" + strip(SRC("practice-queue.src.js"));
// the harness's runtime, with the order wrapped so the plan's own input is captured, and the pieces this measure reads
const RT = new Function(strip(SRC("flow.src.js")) + "\n" + strip(SRC("gameplan-debt.src.js")) + "\n" + order + "\n" + masterList + "\n" + strip(SRC("gameplan.src.js")) +
  `\nconst __order = ngPracticeOrder; let __last = null; ngPracticeOrder = function (o) { __last = o; return __order(o); };
  return {ngGameplanBuild,ngGameplanBind,ngGameplanProgress,ngGameplanSummary,ngGameplanFromModel,ngGameplanLines,ngGameplanMovesToday,ngPracticeCounts,
    order: __order, last: () => __last, items: ngPracticeItems, backward: ngFlowBackward, start: ngFlowStart, tech: ngPqTech, pool: ngGameplanWorthPool,
    masteryOf: ngPqMasteryOf, START: NG_PQ_START, LOSS: NG_PQ_LOSS, FH: NG_FLOW_H, MCAP: NG_FLOW_MCAP, STEP: NG_PQ_STEP};`)();
const { ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart } = await import(resolve(ROOT, "neural/src/flow.src.js"));
const { ngWireDecks, ngWireScoreWeights } = await import(resolve(ROOT, "neural/src/wire-keys.src.js"));
const DIR = resolve(ROOT, "source/quartz/static/neural"), j = (f) => JSON.parse(readFileSync(resolve(DIR, f), "utf8"));
const WIRE = j("graph-data.json"), MANIFEST = j("flashcards/_index.json"), CURR = j("curriculum.json");
const Comp = new Function("DCLogic", "React", "ngFlowBuild", "ngFlowScore", "ngFlowPersonal", "ngFlowStart", "ngWireDecks", "ngWireScoreWeights",
  `${gameplanAppSource}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) }, ngFlowBuild, ngFlowScore, ngFlowPersonal, ngFlowStart, ngWireDecks, ngWireScoreWeights);
function app(frame, rec = {}) {      // tests/plan_blend.test.mjs's app(), with this runtime
  const a = Object.create(Comp.prototype), store = {};
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {}; a.noteChallenges = () => {};
  a.get = (k, d) => (k in store ? store[k] : d); a.set = (k, v) => { store[k] = v; };
  a.fx = (n, d) => a.beats.push([n, d]); a._refreshGameplanUI = () => {};
  a._giMode = frame; a.ingest(JSON.parse(JSON.stringify(WIRE))); a._ingestDeckManifest(JSON.parse(JSON.stringify(MANIFEST)));
  a.curriculum = JSON.parse(JSON.stringify(CURR));
  a.prep = rec.prep || {}; a.stage = rec.stage || {}; a.rec = {}; a.srs = rec.srs || {}; a.moves = rec.moves || {}; a._movesRev = rec.moves ? 1 : 0;
  a.flow = {}; a._exploredKeys = new Set(); a._days = {};
  a.setGameplanRuntime(RT);
  return a;
}
async function settled(a) {          // the app is lazy: ask again until its solves are in, as the page's `ready` does
  let p = a.planSummary();
  for (let i = 0; i < 4000 && p && p.value && p.value.status === "pending"; i++) {
    await new Promise((r) => setTimeout(r, 0));
    if (!RT.ngPracticeCounts().pending) p = a.planSummary();
  }
  return p;
}
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ("0000000" + h.toString(16)).slice(-8); };
const clone = (r) => JSON.parse(JSON.stringify(r));
// the plan's first 20 NEW things at λ, from the input the app handed the order (not lazy: every solve runs here)
function first20(inp, lam) {
  const o = RT.order({ ...inp, lam, lazy: false }), byId = new Map(RT.items(inp).items.map((it) => [it.id, it]));
  if (!o.value || o.value.status !== "ok" || o.value.lam !== lam) throw new Error("the order was not priced at λ " + lam + ": " + JSON.stringify(o.value));
  return o.law.visits.flatMap((v) => v.ids).map((id) => byId.get(id)).filter((it) => it && it.row == null).slice(0, 20);
}
// a stored answer for each thing, the way the app keeps one (nothing due today)
function answer(rec, items, day) {
  const row = [day + 25, 30, day - 5];
  for (const it of items) {
    if (it.kind === "move") { (rec.moves[it.key] ??= {})[it.move] = [...row, 1]; continue; }
    const dk = it.deck, have = (rec.srs[dk] ??= {});
    (rec.stage[dk] ??= {});
    let q = it.slot ? null : it.id;
    for (let i = 0; !q || (it.slot && have[q]); i++) q = fnv(dk + "#" + (Object.keys(have).length + i));
    have[q] = row; rec.stage[dk][q] = 2; rec.prep[dk] = (rec.prep[dk] || 0) + 1;
  }
}
// a mastery vector after learning `items` (practice-queue's own "learned" rule)
function learn(K, m0, game, items) {
  const m = Float64Array.from(m0), tech = RT.tech(K);
  const handN = (it) => { const h = game && game.seats instanceof Map ? game.seats.get(it.key) : null; let n = 0; if (h) for (const x of h.values()) if (typeof x === "number" && isFinite(x)) n++; return n; };
  for (const it of items) {
    if (it.kind === "move") { const kt = tech.get(Number(it.move)), kp = K.deckIdx.get(it.seat), n = handN(it);
      if (kt != null) m[kt] = RT.MCAP; if (kp != null && n) m[kp] = Math.min(RT.MCAP, m[kp] + RT.MCAP / n); }
    else { const k = K.deckIdx.get(it.deck); if (k != null) m[k] = Math.min(RT.MCAP, m[k] + RT.STEP); }
  }
  return m;
}
function wl(K, m, d0) {               // λ does not enter Vw or Vl, only their difference
  const r = RT.backward(K, m, 0, RT.FH, null, false); let w = 0, l = 0;
  for (let i = 0; i < K.n; i++) { const p = d0 ? d0[i] : 1 / K.n; w += p * r.Vw[i]; l += p * r.Vl[i]; }
  return { win: w, loss: l, out: 1 - w - l };
}
const tag = (it) => it.kind === "move" ? "move " + it.move + " @ " + it.seat : "card " + it.deck;
function nameOf(a, it) {
  if (it.kind !== "move") return it.deck + " (card)";
  const id = a._ordToId && a._ordToId.get ? a._ordToId.get(Number(it.move)) : null, n = id != null ? a.nodes[a._idIndex.get(id)] : null;
  return (n ? n.t : "#" + it.move) + " (move, " + it.seat + ")";
}
const STARTS = ["standing-position", "closed-guard", "side-control"];
const DAYS = { "2w": 14, "6w": 42 };
const out = { note: "LOSS4 (v1.402.0): tests/artifacts/_loss4_measure.mjs --write. Each player's first 20 new things at λ 0 and λ 1, " +
  "and FLOW's win / loss / runs-out (H 11) after learning them, from standing and two ground starts. Content edits move it: run the script again and say what moved.",
  constant: RT.LOSS, players: {} };
const t0 = Date.now();
for (const frame of ["gi", "nogi"]) {
  // the real-shaped past: the plan's own days at λ 0
  const rec = { prep: {}, stage: {}, srs: {}, moves: {} }, recs = { new: clone(rec) };
  for (let d = 1; d <= DAYS["6w"]; d++) {
    const a = app(frame, rec); await settled(a);
    answer(rec, first20(RT.last(), 0), a._epochDay());
    for (const [k, n] of Object.entries(DAYS)) if (n === d) recs[k] = clone(rec);
  }
  for (const [name, r] of Object.entries(recs)) {
    const a = app(frame, clone(r)), plan = await settled(a), inp = RT.last(), game = a._ratingGame(frame);
    const K = a.flowScore().kernel, m0 = RT.masteryOf(K, (k) => a.mastery(k));
    const lists = { 0: first20(inp, 0), 1: first20(inp, 1) }, ids = { 0: lists[0].map(tag), 1: lists[1].map(tag) };
    const appIds = plan.order === "worth" ? plan.visits.flatMap((v) => [...(v.moves || []).map((id) => "move " + id.split(":")[2] + " @ " + v.seat),
      ...plan.fresh.filter((x) => v.keys.includes(x.key)).flatMap((x) => Array(x.count).fill("card " + x.key))]).slice(0, 20) : null;
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    const left = ids[0].slice(); let fresh = 0;
    for (const t of ids[1]) { const i = left.indexOf(t); if (i < 0) fresh++; else left.splice(i, 1); }
    const row = { order: plan.order, value: plan.value ? plan.value.status : "none", appLam: same(appIds, ids[0]) ? 0 : same(appIds, ids[1]) ? 1 : null,
      learned: { cards: Object.values(r.prep).reduce((s, n) => s + n, 0), decks: Object.keys(r.prep).length, moves: Object.values(r.moves).reduce((s, h) => s + Object.keys(h).length, 0) },
      moved: ids[0].filter((t, k) => ids[1][k] !== t).length, new: fresh, lists: {}, starts: {} };
    for (const lam of [0, 1]) row.lists[lam] = lists[lam].map((it) => nameOf(a, it));
    for (const s of STARTS) {
      const st = ngFlowStart(K, { posId: s });
      if (st.miss) throw new Error(frame + ": the kernel holds no seat of " + s);
      row.starts[s] = { before: wl(K, m0, st.d0) };
      for (const lam of [0, 1]) row.starts[s][lam] = wl(K, learn(K, m0, game, lists[lam]), st.d0);
    }
    const more = {};
    for (const lam of [0, 1]) { const o = RT.order({ ...inp, lam, lazy: false, more: true }); more[lam] = RT.pool(a._gameplanDecks(true), o).slice(0, 10).map((x) => x.key); }
    row.more = { 0: more[0], 1: more[1], moved: more[0].filter((k, i) => more[1][i] !== k).length, new: more[1].filter((k) => !more[0].includes(k)).length };
    out.players[frame + " " + name] = row;
  }
}
const pc = (x) => (100 * x).toFixed(2);
console.log(`constant NG_PQ_LOSS = ${out.constant}; ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log("player | the app's plan | learned (cards/decks/moves) | first 20: moved / new | start | win λ0 → λ1 | loss λ0 → λ1 | runs out λ0 → λ1 | More: moved / new");
for (const [p, r] of Object.entries(out.players)) for (const s of STARTS) {
  const x = r.starts[s];
  console.log(`${p} | ${r.order}/${r.value} = λ ${r.appLam} | ${r.learned.cards}/${r.learned.decks}/${r.learned.moves} | ${r.moved} / ${r.new} | ${s} | ${pc(x[0].win)} → ${pc(x[1].win)} (${(100 * (x[1].win - x[0].win)).toFixed(3)}) | ` +
    `${pc(x[0].loss)} → ${pc(x[1].loss)} (${(100 * (x[1].loss - x[0].loss)).toFixed(3)}) | ${pc(x[0].out)} → ${pc(x[1].out)} | ${r.more.moved} / ${r.more.new}  [before: ${pc(x.before.win)} / ${pc(x.before.loss)}]`);
}
if (process.argv.includes("--write")) writeFileSync(resolve(ROOT, "tests/artifacts/loss4_measure.json"), JSON.stringify(out, null, 1) + "\n");
