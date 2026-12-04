// DEF1: YOUR DEFENCE OF HIS POSITIONAL MOVE (the owner's U246 b, 1 Dec 2026: "Yes, by up to 15 points, the same as an escape").
// His sweep, pass or takedown succeeds at its rate less your defence of it: the bonus an escape reads, `ngKnowledgeBonus(profile,
// "<move>|Defender")` (3 points a card up to 15, plus the sharpness after an answer), never below min(rate, 8%); its other
// outcomes share the rest in their own proportions. ONE rule (knowledge-profile.src.js `ngKnowledgeOpponentWeights` /
// `ngKnowledgeOpponentSuccess`) and its readers, each pinned here on the real emitted corpus, never a re-implementation:
//   1. the rule itself, over every positional move of both rulesets: the table at no defence, the floor, never above the rate,
//      monotone, the other rows in their proportions, a finish untouched;
//   2. the solver behind Win % (mdp-adapter.src.js `opponentPositionalRows`, through `threats()`, whose rows ARE the opponent's
//      turn's rows): its rows are the rule's table at the defence an escape reads, the success share to the last bit; with no
//      defending card, the rows of before; and a state's own arrival age, so sharpness that fades is read where it is;
//   3. the game's draw (app.src.jsx `drawOutcome`, swept over its one `rng("outcome")`) lands on the solver's success share,
//      and FLOW's (`ngFlowOppP`) is the same formula on mastery, so where a move's authored rate is its table's success share
//      all three agree;
//   4. the opponent's turn (`opponentDefend`, the real one) hands the draw your defence, and the threat card shows the rate it
//      leaves him (`choiceChance`), a finish and an escape as before.
// MUTANTS (each applied alone to the source, run 2 Dec 2026, each red on the named tests; reports/planner.md, "DEF1 build"):
//   D1 the rule's floor at 0 instead of min(rate, 8%)                -> 1 (never below min(rate, 8%)), 3 (FLOW's floor)
//   D2 the solver's defence without sharpness (mastery only)         -> 2 (the sharp deck), 3 (the game reads sharpness)
//   D3 the solver's rows cached without the defence in the key       -> 2 (two arrival ages, both orders)
//   D4 the other rows not renormalised (the success row cut alone)   -> 1 (the mass kept), 2
//   D5 FLOW back to finishes only                                    -> 3 (positional moves registered)
//   D6 the threat card left at the authored rate                     -> 4 (the threat card)
//   D7 the opponent's turn draws without your defence                -> 4 (the opponent's turn)
// The independent reader's three on #503, each surviving every unit test before these checks (run 2 Dec 2026):
//   M1 the draw drops your combo's skew under defence (Win % kept it)  -> 3 (the three-way equality at combo 3)
//   M2 the solver's opponent cache keyed without the skew               -> 2 (two combos in one adapter), 3
//   M3 FLOW's JS floor at 0 (validate:flow runs only the Python twin)   -> 3 (a full defence on a move under 23%)
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { gameplanAppSource } from "./_gameplan_harness.mjs";
import { ngFlowBuild, ngFlowOppP, NG_FLOW_DEF_LO } from "../neural/src/flow.src.js";
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const M = new Function("module", "require", read("neural/src/mdp-identity.src.js") + "\n" + read("neural/src/mdp-model.src.js")
  + "\nconst core=module.exports;\n" + read("neural/src/mdp-adapter.src.js") + "\nreturn {...core,...module.exports};")(
  { exports: {} }, createRequire(new URL("../neural/src/mdp-model.src.js", import.meta.url)));
const K = await import("data:text/javascript;base64," + Buffer.from(read("neural/src/knowledge-profile.src.js")).toString("base64"));
const root = fileURLToPath(new URL("..", import.meta.url)), wire = resolve(root, "source/quartz/static/neural");
const generated = mkdtempSync(resolve(tmpdir(), "def1-"));
after(() => rmSync(generated, { recursive: true, force: true }));
execFileSync("python3", ["-B", resolve(root, "scripts/regenerate_mdp_data.py"), "--source-root", root, "--data-root", wire,
  "--output", resolve(generated, "transport"), "--decoded-output", resolve(generated, "decoded")], { encoding: "utf8", timeout: 60000 });
const GRAPH = Object.fromEntries(["gi", "nogi"].map((f) => [f, JSON.parse(readFileSync(resolve(generated, `decoded/${f}-lambda-2.json`), "utf8"))]));
const WIRE = JSON.parse(read("source/quartz/static/neural/graph-data.json"));
const digest = (x) => createHash("sha256").update(x).digest("hex");
const flip = (r) => (r === "top" ? "bottom" : "top");
const num = (p) => { const r = M.ngMdpRat(p); return Number(r[0]) / Number(r[1]); };
const share = (t) => { let s = 0; for (let i = 0; i < t.outcomes.length; i++) if (t.outcomes[i].result === "success") s += t.weights[i]; return s / t.total; };

// the positions a roll is played from, on both seats: the opponent's moves there are what the rule reads
const SEATS = [["Positions/Mount", "top"], ["Positions/Mount", "bottom"], ["Positions/Closed-Guard", "top"], ["Positions/Closed-Guard", "bottom"],
  ["Positions/Side-Control", "bottom"], ["Positions/Half-Guard", "bottom"], ["Positions/Standing-Position", "top"]];
const optionsAt = (graph, nodeId, role) => (graph.hands[M.ngMdpStable([nodeId, flip(role)])] || []).filter((a) => a.kind === "transition");

// a player who drilled the defence of half the opponent's moves at those seats (1 to 5 cards), and one of them sharp
function drilled(graph) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n])), prep = {}, ids = [];
  for (const [nodeId, role] of SEATS) for (const a of optionsAt(graph, nodeId, role)) ids.push(a.techniqueId);
  [...new Set(ids)].sort().forEach((id, i) => { if (i % 2 === 0) prep[nodes.get(id).t + "|Defender"] = 1 + (i % 5); });
  const sharpKey = Object.keys(prep).sort()[0];
  return { prep, sharp: { [sharpKey]: 0.1 }, sharpKey };
}

function solver(graph, input) {
  const profile = K.ngKnowledgeBuildProfile(input), adapter = M.ngMdpCreateGameAdapter(graph, profile, K, { deckReady: {} });
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const request = (nodeId, role, arrivalAge = 0, combo = 0) => {
    const snapshot = { nodeId, role, phase: "user", moveCount: 0, arrivalAge, qMod: 0, combo, positionKey: nodes.get(nodeId).deckKey, panicKey: null };
    const r = { apiVersion: 2, requestId: "def1", revision: 1, modelHash: "def1", mechanicsHash: "def1-law", graphHash: digest(read("neural/src/mdp-adapter.src.js")),
      profileHash: profile.fingerprint, opponentPolicyHash: "def1-opponent", ruleset: graph.ruleset, state: { id: "", snapshot, aiSkill: 0.13 },
      horizon: { kind: "actual-roll", episodeCap: 5, moveCount: 0 }, objective: "max-win/min-loss/min-nontermination",
      futureStudyPolicy: "no-additional-study-events" };
    r.state.id = adapter.stateId(snapshot, r);
    return r;
  };
  // the opponent's rows for one move from (nodeId, role): `threats()` is `opponentPositionalRows` at weight 1
  const rowsOf = (nodeId, role, id, arrivalAge = 0, combo = 0) => {
    const req = request(nodeId, role, arrivalAge, combo), [p] = adapter.threats(req.state.snapshot, req, [id]);
    assert.equal(p.status, "ready", `${nodeId}/${role} ${id}: ${p.reason}`);
    return p.branches.map((b) => num(b.probability));
  };
  return { profile, adapter, nodes, rowsOf };
}

const Comp = new Function("DCLogic", "React", "ngWireDecks", "ngWireScoreWeights", `${gameplanAppSource}\nreturn Component;`)(
  class DCLogic {}, { createRef: () => ({ current: null }) }, ngWireDecks, ngWireScoreWeights);
function game(frame, prep = {}, sharp = {}) {
  const a = Object.create(Comp.prototype);
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {}; a.get = (_k, d) => d; a.set = () => {}; a.fx = () => {};
  a._giMode = frame; a.ingest(JSON.parse(JSON.stringify(WIRE))); a.prep = prep; a._sharp = sharp; a.moves = {};
  return a;
}
// the game's success share for a move at a defence, read off its one draw swept over the unit interval (N cells: exact to 1/N)
const N = 4000;
function drawShare(a, act, defense) {
  const keep = a.rng; let s = 0;
  try { for (let i = 0; i < N; i++) { const u = (i + 0.5) / N; a.rng = () => u; if (a.drawOutcome(act, null, defense).result === "success") s++; } }
  finally { a.rng = keep; }
  return s / N;
}

test("1. the rule: the table itself at no defence, then its rate less your defence, floored at min(rate, 8%), the rest in proportion", () => {
  let moves = 0, floored = 0;
  for (const frame of ["gi", "nogi"]) for (const act of GRAPH[frame].nodes.filter((n) => n.ty === "transitions" && n.role === "attacker" && n.cal)) {
    for (const skew of [0, 0.2]) {
      const base = K.ngKnowledgeOutcomeWeights(act, null, skew);
      assert.deepEqual(K.ngKnowledgeOpponentWeights(act, skew, 0), base, `${act.t}: no defence is the authored table`);
      if (!base.drawRequired) continue;
      const p0 = share(base);
      let last = p0;
      for (const d of [0.03, 0.06, 0.09, 0.12, 0.15, 0.25]) {
        const t = K.ngKnowledgeOpponentWeights(act, skew, d), p = share(t), want = K.ngKnowledgeOpponentSuccess(p0, d);
        assert.ok(Math.abs(t.total - base.total) <= 1e-9 * base.total, `${act.t}: the table's mass is kept`);
        if (p0 > 0 && p0 < 1) assert.ok(Math.abs(p - want) <= 1e-12, `${act.t} at ${d}: ${p} is the rule's ${want}`);
        assert.ok(p <= last + 1e-12 && p <= p0 + 1e-12, `${act.t}: more defence never raises his success`);
        assert.ok(p >= Math.min(p0, K.NG_KNOWLEDGE_OPP_FLOOR) - 1e-12, `${act.t}: never below min(rate, 8%)`);
        if (p0 > K.NG_KNOWLEDGE_OPP_FLOOR && Math.abs(p - K.NG_KNOWLEDGE_OPP_FLOOR) <= 1e-12) floored++;
        // his other outcomes keep their own proportions: each scaled by one common factor
        const ks = base.weights.map((w, i) => (w > 0 && base.outcomes[i].result !== "success" ? t.weights[i] / w : null)).filter((x) => x != null);
        assert.ok(ks.every((k) => Math.abs(k - ks[0]) <= 1e-12), `${act.t}: the rest shares in its own proportions`);
        last = p;
      }
      moves++;
    }
  }
  assert.ok(moves > 2000, `positive coverage: ${moves} (move, skew) tables`);
  assert.ok(floored > 50, `the floor is reached (${floored} times)`);
  assert.equal(K.NG_KNOWLEDGE_OPP_FLOOR, NG_FLOW_DEF_LO, "the game's floor is FLOW's");
  // a finish is not read here: its defence is the escape (ngKnowledgeEscapeChance)
  const sub = GRAPH.gi.nodes.find((n) => n.ty === "submissions" && n.role === "attacker" && n.cal);
  assert.equal(K.ngKnowledgeOpponentDefenseKey(sub), null);
  assert.deepEqual(K.ngKnowledgeOpponentWeights(sub, 0, 0.15), K.ngKnowledgeOutcomeWeights(sub, null, 0), "a finish's table is untouched");
});

test("2. the solver's rows are the rule's table at the defence an escape reads; none known, the rows of before; sharpness at its own age", () => {
  let compared = 0, moved = 0;
  for (const frame of ["gi", "nogi"]) {
    const graph = GRAPH[frame], P = drilled(graph), S = solver(graph, P), S0 = solver(graph, {});
    for (const [nodeId, role] of SEATS) for (const a of optionsAt(graph, nodeId, role)) {
      const act = S.nodes.get(a.techniqueId);
      if (act.cal && act.cal.at) continue;                       // a listing's own table: the overlay, not this node's (the adapter's actAt)
      // his table at this ruleset's rate (GI1, U250 b: in gi a move's own gi rate; the node itself in no-gi)
      const base = K.ngKnowledgeOutcomeWeights(K.ngKnowledgeRulesetTable(act, frame), null, 0);
      if (!base.drawRequired || base.weights.some((w) => !(w > 0))) continue;   // one branch per outcome, in order
      const d = K.ngKnowledgeBonus(S.profile, act.t + "|Defender", 0).total;
      const now = S.rowsOf(nodeId, role, a.techniqueId), before = S0.rowsOf(nodeId, role, a.techniqueId);
      assert.equal(now.length, base.outcomes.length, `${act.t}: one row per outcome`);
      for (let i = 0; i < before.length; i++) assert.ok(Math.abs(before[i] - base.weights[i] / base.total) <= 1e-12, `${act.t}: no defence, his table's row`);
      const pNow = now.reduce((s, x, i) => s + (base.outcomes[i].result === "success" ? x : 0), 0);
      const want = K.ngKnowledgeOpponentSuccess(share(base), d);
      assert.ok(Math.abs(pNow - want) <= 1e-12, `${frame} ${nodeId}/${role} ${act.t}: the solver's ${pNow} is the rule's ${want} (defence ${d})`);
      if (!(d > 0)) assert.deepEqual(now, before, `${act.t}: no defending card, the rows of before, bit for bit`);
      else if (pNow < share(base) - 1e-12) moved++;
      compared++;
    }
    // sharpness fades with each arrival, and the solver reads it at the state's own age: two ages in one adapter, both orders
    // (a cache keyed without the defence would hand the second age the first one's rows)
    const key = P.sharpKey, t = key.slice(0, key.lastIndexOf("|"));
    const where = SEATS.flatMap(([nodeId, role]) => optionsAt(graph, nodeId, role).map((a) => [nodeId, role, a.techniqueId]))
      .find(([, , id]) => S.nodes.get(id).t === t && !(S.nodes.get(id).cal || {}).at);
    assert.ok(where, `the sharp deck's move is dealt at a seat here: ${t}`);
    const act = S.nodes.get(where[2]), base = K.ngKnowledgeOutcomeWeights(K.ngKnowledgeRulesetTable(act, frame), null, 0);
    const at = (age) => K.ngKnowledgeOpponentSuccess(share(base), K.ngKnowledgeBonus(S.profile, key, age).total);
    assert.ok(at(0) < at(1), `${t}: the sharpness after an answer lowers his success, and fades (${at(0)} vs ${at(1)})`);
    for (const order of [[0, 1], [1, 0]]) {
      const fresh = solver(graph, P);
      for (const age of order) {
        const rows = fresh.rowsOf(where[0], where[1], where[2], age);
        const p = rows.reduce((s, x, i) => s + (base.outcomes[i].result === "success" ? x : 0), 0);
        assert.ok(Math.abs(p - at(age)) <= 1e-12, `${t} at arrival age ${age} (order ${order}): ${p} vs ${at(age)}`);
      }
    }
    // YOUR COMBO thins his counters (momentum skew) on top of your defence, and the solver reads it at the state's own combo:
    // two combos in one adapter, both orders (a cache keyed without the skew hands the second combo the first one's rows; the
    // reader's M2 on #503)
    const cm = SEATS.flatMap(([nodeId, role]) => optionsAt(graph, nodeId, role).map((a) => [nodeId, role, a.techniqueId])).find(([, , id]) => {
      const n = S.nodes.get(id), w = K.ngKnowledgeOutcomeWeights(n, null, 0);
      return !(n.cal || {}).at && w.drawRequired && w.weights.every((x) => x > 0) && w.outcomes.some((o) => o.result === "counter")
        && K.ngKnowledgeBonus(S.profile, n.t + "|Defender", 0).total > 0;
    });
    assert.ok(cm, "a defended move with a counter is dealt at a seat here");
    const cAct = S.nodes.get(cm[2]), cD = K.ngKnowledgeBonus(S.profile, cAct.t + "|Defender", 0).total;
    const atCombo = (combo) => { const t = K.ngKnowledgeOpponentWeights(K.ngKnowledgeRulesetTable(cAct, frame), K.ngKnowledgeSkew(combo), cD); return t.weights.map((w) => w / t.total); };
    assert.notDeepEqual(atCombo(0), atCombo(3), `${cAct.t}: a combo of 3 moves his table`);
    for (const order of [[0, 3], [3, 0]]) {
      const fresh = solver(graph, P);
      for (const combo of order) {
        const rows = fresh.rowsOf(cm[0], cm[1], cm[2], 0, combo), want = atCombo(combo);
        assert.equal(rows.length, want.length);
        rows.forEach((x, i) => assert.ok(Math.abs(x - want[i]) <= 1e-12, `${cAct.t} at combo ${combo} (order ${order}), row ${i}: ${x} vs ${want[i]}`));
      }
    }
  }
  assert.ok(compared > 60 && moved > 20, `positive coverage: ${compared} moves compared, ${moved} of them lowered`);
});

test("3. the game's draw lands on the solver's success share, at combo 0 and 3, and FLOW's is the same rule on mastery", () => {
  let flowChecked = 0, transitions = 0, floored = 0;
  const agreed = { 0: 0, 3: 0 };
  for (const frame of ["gi", "nogi"]) {
    const graph = GRAPH[frame], P = drilled(graph), S = solver(graph, P), a = game(frame, P.prep, P.sharp);
    const byId = new Map(a.nodes.filter((n) => n.id).map((n) => [n.id, n]));
    for (const [nodeId, role] of SEATS) for (const o of optionsAt(graph, nodeId, role)) {
      const sAct = S.nodes.get(o.techniqueId), gAct = byId.get(o.techniqueId);
      if (!gAct || (sAct.cal && sAct.cal.at) || (gAct.cal && gAct.cal.at)) continue;
      // the game draws from the wire's table; compare only where it is the solver's table (gi ships one outcome table, no-gi's)
      const gT = K.ngKnowledgeOutcomeWeights(gAct, null, 0), sT = K.ngKnowledgeOutcomeWeights(sAct, null, 0);
      if (!sT.drawRequired || JSON.stringify(gT.outcomes.map((x) => [x.result, +x.probability])) !== JSON.stringify(sT.outcomes.map((x) => [x.result, +x.probability]))) continue;
      if (sT.weights.some((w) => !(w > 0))) continue;
      const d = a._opponentDefense(gAct);
      assert.equal(d, K.ngKnowledgeBonus(S.profile, gAct.t + "|Defender", 0).total, `${gAct.t}: the game reads your defence as the solver does`);
      // at combo 3 your momentum thins his counters on top of your defence, in the draw and in the solver alike (a draw that
      // dropped the skew under defence disagreed with Win % on 1,906 of 2,182 gi cells: the reader's M1 on #503)
      for (const combo of [0, 3]) {
        a._combo = combo;
        const rows = S.rowsOf(nodeId, role, o.techniqueId, 0, combo), pS = rows.reduce((s, x, i) => s + (sT.outcomes[i].result === "success" ? x : 0), 0);
        const pG = drawShare(a, gAct, d);
        assert.ok(Math.abs(pG - pS) <= 1 / N, `${frame} ${gAct.t} at combo ${combo}: the game's draw ${pG} vs the solver's ${pS}`);
        agreed[combo]++;
      }
      a._combo = 0;
    }
    // FLOW: every registered defence is the rule on mastery; where the authored rate is the table's share, it is the game's too
    const F = ngFlowBuild(a), m = new Float64Array(F.deckKeys.length);
    for (const [k, i] of F.deckIdx) if (k.endsWith("|Defender")) m[i] = a.mastery(k);
    for (let f = 0; f < F.hands.length; f++) for (const h of F.hands[f]) {
      if (!(h.ddeck >= 0)) continue;
      assert.equal(ngFlowOppP(m, h), K.ngKnowledgeOpponentSuccess(h.p0, m[h.ddeck]), `${h.name}: FLOW's success is the rule's`);
      const n = a.nodes[a.nodeForKey(h.name + "|Defender")];
      if (n && n.ty === "transitions") transitions++;
      flowChecked++;
    }
    // and its FLOOR: a full defending deck (0.15) holds a move under 23% at min(rate, 8%), never below (the reader's M3 on #503:
    // a JS floor of 0 passed every test, and validate:flow runs only the Python twin)
    const full = new Float64Array(F.deckKeys.length).fill(0.15);
    for (let f = 0; f < F.hands.length; f++) for (const h of F.hands[f]) {
      if (!(h.ddeck >= 0)) continue;
      const p = ngFlowOppP(full, h);
      assert.equal(p, K.ngKnowledgeOpponentSuccess(h.p0, 0.15), `${h.name}: FLOW's success at full defence is the rule's`);
      if (h.p0 > NG_FLOW_DEF_LO && h.p0 < 0.23) { assert.equal(p, NG_FLOW_DEF_LO, `${h.name} (${h.p0}): floored at 8%`); floored++; }
    }
  }
  assert.ok(agreed[0] > 30 && agreed[3] === agreed[0], `positive coverage: ${agreed[0]} moves where the game and the solver were compared, at combo 0 and 3`);
  assert.ok(floored > 20, `the floor is reached (${floored} registrations of a move under 23%)`);
  assert.ok(flowChecked > 2000 && transitions > 1000, `FLOW prices your defence of ${transitions} positional moves (${flowChecked} registrations)`);
});

test("4. the opponent's turn hands the draw your defence, and the threat card shows the rate it leaves him", () => {
  for (const frame of ["gi", "nogi"]) {
    const a = game(frame);
    for (const k of ["clearExecution", "setEvent", "_chainOn", "_chainLine", "_chainFrame", "flare", "_prefetchDefendDeck", "after", "startTravel"]) a[k] = () => {};
    const mount = a.nodes.find((n) => n.ty === "positions" && n.posId === "mount" && n.role === "top");
    let seen = null;
    const draw = a.drawOutcome.bind(a);
    a.drawOutcome = (act, branch, defense) => { seen = { act, branch, defense }; return draw(act, branch, defense); };
    a.rng = (tag) => (tag === "opp-finish" ? 0.999 : tag === "opp-pick" ? 0 : 0.5);
    const turn = () => { seen = null; a.currentPos = mount.idx; a.playerRole = "top"; a.moveCount = 0; a._journeyId = 1; a.opponentDefend(); return seen; };
    const first = turn();
    assert.ok(first && first.branch == null && first.defense === 0, `${frame}: his move from mount, no defence known: ${first && first.act.t}`);
    const key = first.act.t + "|Defender";
    a.prep = { [key]: 5 };
    const again = turn();
    assert.equal(again.act.t, first.act.t, "the same move");
    assert.equal(again.defense, 0.15, `${frame}: five cards of ${key} reach his draw`);
    a._sharp = { [key]: 0.1 };
    assert.ok(Math.abs(turn().defense - 0.25) <= 1e-12, `${frame}: and the sharpness after an answer`);
    // the threat card: his positional move shows the rate your defence leaves him; a finish and an escape as before
    const base = a.calSuccess(first.act);
    assert.ok(Math.abs(a.choiceChance({ threat: true, node: first.act }) - K.ngKnowledgeOpponentSuccess(base, a.stateBonus(key))) <= 1e-12);
    assert.ok(a.choiceChance({ threat: true, node: first.act }) < base, `${frame}: the card shows less than the authored ${base}`);
    a.prep = {}; a._sharp = {};
    assert.equal(a.choiceChance({ threat: true, node: first.act }), base, `${frame}: no defence, the authored rate`);
    const sub = a.nodes.find((n) => n.ty === "submissions" && a.calSuccess(n) != null && a.calSuccess(n) > 0.2);
    a.prep = { [sub.t + "|Defender"]: 5 };
    assert.equal(a.choiceChance({ threat: true, node: sub }), a.calSuccess(sub), `${frame}: a finish's card is its authored rate (its defence is the escape)`);
  }
});
