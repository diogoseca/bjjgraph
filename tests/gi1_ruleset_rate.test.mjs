// GI1: HIS MOVE PLAYS THIS RULESET'S RATE (the owner's U250 b, 3 Dec 2026: "The game plays the gi rate, measured first").
// The wire ships one outcome table per move, written for its scalar rate (`cal.successRate`, the no-gi one), and a gi move may
// carry its own gi rate: the rate his threat card and FLOW read. His whole-table draw now plays that rate. ONE rule
// (knowledge-profile.src.js `ngKnowledgeRulesetTable`) and its two readers, each pinned here on the real emitted corpus:
//   1. the rule, over every table of both rulesets (each listing's too): in no-gi, and in gi where the move has no gi rate of
//      its own, the node itself; elsewhere the table's success share IS the gi rate (the card's), its mass kept, its success
//      rows and its other rows each in their own proportions;
//   2. the solver behind Win % (mdp-adapter.src.js `opponentRows`, through `threats()`) at every seat a hand is dealt from:
//      his rows are the rule's table; in no-gi the rows of before, bit for bit; your combo's skew acts on the gi table (the
//      ruleset first, then the skew, written out by hand here) and your defence (DEF1) on the result;
//   3. the game's draw (app.src.jsx `drawOutcome`, swept over its one `rng("outcome")`) lands on the solver's success share at
//      combo 0 and 3, with and without your defence, and his threat card's Move % (`choiceChance`) is the draw's share: the
//      card and what is played agree;
//   4. no-gi is untouched (every table the node itself, every draw the draw of before), and your own moves draw inside their
//      branch as before, in both rulesets.
// MUTANTS (each applied alone to the source, run 3 Dec 2026, each red on the named tests; reports/planner.md, "GI1 build"):
//   G1 the rule off (the node itself, always)                         -> 1, 2, 3
//   G2 the solver's opponent rows without it                          -> 2, 3
//   G3 the game's draw without it                                     -> 3
//   G4 the own-rate check dropped (a rate equal to the scalar one rescaled) -> 1 (no table on today's wire carries a no-gi
//      rate, so only the case built from a real table with both rates sees it)
//   G5 the success rows cut alone (the other rows not renormalised)   -> 1
//   G6 the solver drops your combo's skew on his rescaled table       -> 2, 3
//   G7 the game's draw reads the gi rate in no-gi                     -> 4
//   G8 a table already at its rate rescaled anyway (by 1, to the bit) -> 1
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
import { ngWireDecks, ngWireScoreWeights } from "../neural/src/wire-keys.src.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const M = new Function("module", "require", read("neural/src/mdp-identity.src.js") + "\n" + read("neural/src/mdp-model.src.js")
  + "\nconst core=module.exports;\n" + read("neural/src/mdp-adapter.src.js") + "\nreturn {...core,...module.exports};")(
  { exports: {} }, createRequire(new URL("../neural/src/mdp-model.src.js", import.meta.url)));
const K = await import("data:text/javascript;base64," + Buffer.from(read("neural/src/knowledge-profile.src.js")).toString("base64"));
const root = fileURLToPath(new URL("..", import.meta.url)), wire = resolve(root, "source/quartz/static/neural");
const generated = mkdtempSync(resolve(tmpdir(), "gi1-"));
after(() => rmSync(generated, { recursive: true, force: true }));
execFileSync("python3", ["-B", resolve(root, "scripts/regenerate_mdp_data.py"), "--source-root", root, "--data-root", wire,
  "--output", resolve(generated, "transport"), "--decoded-output", resolve(generated, "decoded")], { encoding: "utf8", timeout: 60000 });
const GRAPH = Object.fromEntries(["gi", "nogi"].map((f) => [f, JSON.parse(readFileSync(resolve(generated, `decoded/${f}-lambda-2.json`), "utf8"))]));
const WIRE = JSON.parse(read("source/quartz/static/neural/graph-data.json"));
const digest = (x) => createHash("sha256").update(x).digest("hex");
const num = (p) => { const r = M.ngMdpRat(p); return Number(r[0]) / Number(r[1]); };
const share = (t) => { let s = 0; for (let i = 0; i < t.outcomes.length; i++) if (t.outcomes[i].result === "success") s += t.weights[i]; return s / t.total; };
const ownRate = (act, frame) => { const br = act.cal && act.cal.successRateByRuleset, r = br ? br[frame] : null; return typeof r === "number" && r !== act.cal.successRate ? r : null; };
// every table a move is played with: its own, and each listing's (`cal.at`, the overlay K.ngKnowledgeCalAt hands both readers)
const tablesOf = (nodes) => nodes.filter((n) => n.cal && Array.isArray(n.cal.outcomes) && n.cal.outcomes.length)
  .flatMap((n) => [n, ...Object.keys(n.cal.at || {}).map((here) => K.ngKnowledgeCalAt(n, here))]);

function solver(graph, input) {
  const profile = K.ngKnowledgeBuildProfile(input), adapter = M.ngMdpCreateGameAdapter(graph, profile, K, { deckReady: {} });
  const nodes = new Map(graph.nodes.map((n) => [n.id, n]));
  const request = (nodeId, role, combo = 0) => {
    const snapshot = { nodeId, role, phase: "user", moveCount: 0, arrivalAge: 0, qMod: 0, combo, positionKey: nodes.get(nodeId).deckKey, panicKey: null };
    const r = { apiVersion: 2, requestId: "gi1", revision: 1, modelHash: "gi1", mechanicsHash: "gi1-law", graphHash: digest(read("neural/src/mdp-adapter.src.js")),
      profileHash: profile.fingerprint, opponentPolicyHash: "gi1-opponent", ruleset: graph.ruleset, state: { id: "", snapshot, aiSkill: 0.13 },
      horizon: { kind: "actual-roll", episodeCap: 5, moveCount: 0 }, objective: "max-win/min-loss/min-nontermination",
      futureStudyPolicy: "no-additional-study-events" };
    r.state.id = adapter.stateId(snapshot, r);
    return r;
  };
  // his rows for one move from your seat (nodeId, role): `threats()` is `opponentPositionalRows` at weight 1
  const rowsOf = (nodeId, role, id, combo = 0) => {
    const req = request(nodeId, role, combo), [p] = adapter.threats(req.state.snapshot, req, [id]);
    assert.equal(p.status, "ready", `${nodeId}/${role} ${id}: ${p.reason}`);
    return p.branches.map((b) => num(b.probability));
  };
  return { profile, nodes, rowsOf };
}
// every seat a hand is dealt from, and his transitions there, each as played at that seat
function seats(graph) {
  const nodes = new Map(graph.nodes.map((n) => [n.id, n])), out = [];
  for (const key of Object.keys(graph.hands)) {
    const [stateId, hisRole] = JSON.parse(key), st = nodes.get(stateId);
    if (!st || st.ty !== "positions") continue;
    const yours = hisRole === "top" ? "bottom" : "top";
    if (!graph.hands[M.ngMdpStable([stateId, yours])]) continue;   // a seat you can stand on
    const here = nodes.get(graph.canonical[M.ngMdpStable([stateId, yours])] || stateId), caught = here.submissionId ? nodes.get(here.submissionId) : null;
    if (caught && yours !== caught.fromRole) continue;              // you are being finished there: his turn is the finish (the adapter's 'defending-now')
    for (const a of graph.hands[key]) {
      if (a.kind !== "transition" || !nodes.get(a.techniqueId).allowed) continue;
      out.push({ nodeId: stateId, role: yours, id: a.techniqueId, act: K.ngKnowledgeCalAt(nodes.get(a.techniqueId), st.posId || null) });
    }
  }
  return out;
}
// a player who drilled the defence of a third of the moves that change (1 to 5 cards)
function drilled(graph) {
  const prep = {};
  [...new Set(seats(graph).filter((x) => ownRate(x.act, graph.ruleset) != null).map((x) => x.act.t))].sort()
    .forEach((t, i) => { if (i % 3 === 0) prep[t + "|Defender"] = 1 + (i % 5); });
  return prep;
}

const Comp = new Function("DCLogic", "React", "ngWireDecks", "ngWireScoreWeights", `${gameplanAppSource}\nreturn Component;`)(
  class DCLogic {}, { createRef: () => ({ current: null }) }, ngWireDecks, ngWireScoreWeights);
function game(frame, prep = {}) {
  const a = Object.create(Comp.prototype);
  a.settings = {}; a.beats = []; a.track = () => {}; a._saveProgress = () => {}; a.get = (_k, d) => d; a.set = () => {}; a.fx = () => {};
  a._giMode = frame; a.ingest(JSON.parse(JSON.stringify(WIRE))); a.prep = prep; a._sharp = {}; a.moves = {};
  return a;
}
// the game's success share for a move, read off its one draw swept over the unit interval (N cells: exact to 1/N)
const N = 4000;
function drawShare(a, act, defense, branch = null) {
  const keep = a.rng; let s = 0;
  try { for (let i = 0; i < N; i++) { const u = (i + 0.5) / N; a.rng = () => u; if (a.drawOutcome(act, branch, defense).result === "success") s++; } }
  finally { a.rng = keep; }
  return s / N;
}

test("1. the rule: the node itself wherever the rate is the table's own (all of no-gi); elsewhere the table at the gi rate", (t) => {
  const moved = { gi: 0, nogi: 0 }, kept = { gi: 0, nogi: 0 };
  let atRate = 0;
  for (const frame of ["gi", "nogi"]) for (const act of tablesOf(game(frame).nodes)) {
    const t = K.ngKnowledgeRulesetTable(act, frame), r = ownRate(act, frame), base = K.ngKnowledgeOutcomeWeights(act, null, 0);
    if (r == null || !base.drawRequired || !(share(base) > 0 && share(base) < 1)) { assert.equal(t, act, `${frame} ${act.t}: the node itself`); kept[frame]++; continue; }
    // a table already at its rate (the gi-only listings, whose scalar rate is null) stays itself, so it draws bit for bit as before
    if (share(base) === r / 100) { assert.equal(t, act, `${act.t}: already at its gi rate, the node itself`); atRate++; continue; }
    const now = K.ngKnowledgeOutcomeWeights(t, null, 0);
    assert.ok(Math.abs(share(now) - r / 100) <= 1e-12, `${frame} ${act.t}: his success share ${share(now)} is the ${frame} rate ${r}%`);
    assert.ok(Math.abs(share(now) - K.ngKnowledgeCalibrated(act, frame).chance) <= 1e-12, `${act.t}: the rate the card reads`);
    assert.ok(Math.abs(now.total - base.total) <= 1e-9 * base.total, `${act.t}: the table's mass is kept`);
    for (const side of [true, false]) {   // each side's rows scaled by one common factor: their own proportions
      const k = base.weights.map((w, i) => (w > 0 && (base.outcomes[i].result === "success") === side ? now.weights[i] / w : null)).filter((x) => x != null);
      assert.ok(k.every((x) => Math.abs(x - k[0]) <= 1e-12), `${act.t}: the ${side ? "success" : "other"} rows keep their proportions`);
    }
    assert.deepEqual(now.outcomes.map((o) => [o.to, o.result]), base.outcomes.map((o) => [o.to, o.result]), `${act.t}: the same rows`);
    moved[frame]++;
  }
  t.diagnostic(`gi: ${moved.gi} tables moved to the gi rate, ${atRate} already at it, ${kept.gi} the node itself; no-gi: ${kept.nogi} the node itself`);
  assert.ok(atRate > 0, "a table already at its gi rate is seen");
  assert.equal(moved.nogi, 0, "no-gi: no table moves");
  // the wire omits a ruleset's rate where it is the scalar one (no table carries a no-gi rate today); a table that carried one
  // anyway plays as written: built from a real table whose success share is not exactly its scalar rate (up to a point off)
  const real = tablesOf(game("nogi").nodes).find((a) => { const b = K.ngKnowledgeOutcomeWeights(a, null, 0);
    return b.drawRequired && typeof a.cal.successRate === "number" && share(b) > 0 && share(b) < 1 && share(b) !== a.cal.successRate / 100; });
  assert.ok(real, "a table whose share is not exactly its scalar rate");
  const both = { ...real, cal: { ...real.cal, successRateByRuleset: { gi: real.cal.successRate, nogi: real.cal.successRate } } };
  for (const f of ["gi", "nogi"]) assert.equal(K.ngKnowledgeRulesetTable(both, f), both, `${real.t} (${f}): a rate equal to its scalar rate plays the table as written`);
  assert.ok(kept.nogi > 1300, `no-gi: every table is the node itself (${kept.nogi})`);
  assert.ok(moved.gi > 200 && kept.gi > 1000, `positive coverage: gi ${moved.gi} tables at the gi rate, ${kept.gi} the node itself`);
});

test("2. the solver: his rows are the rule's table at every seat (no-gi the rows of before), the skew on top of it, then your defence", (t) => {
  let compared = 0, moved = 0, skewed = 0, defended = 0;
  for (const frame of ["gi", "nogi"]) {
    const graph = GRAPH[frame], S0 = solver(graph, {}), P = drilled(graph), SP = solver(graph, { prep: P });
    for (const { nodeId, role, id, act } of seats(graph)) {
      const at = K.ngKnowledgeRulesetTable(act, frame), base = K.ngKnowledgeOutcomeWeights(at, null, 0);
      if (!base.drawRequired || base.weights.some((w) => !(w > 0))) continue;   // one branch per outcome, in order
      const rows = S0.rowsOf(nodeId, role, id), authored = K.ngKnowledgeOutcomeWeights(act, null, 0);
      assert.equal(rows.length, base.outcomes.length, `${act.t}: one row per outcome`);
      rows.forEach((x, i) => assert.ok(Math.abs(x - base.weights[i] / base.total) <= 1e-12, `${frame} ${nodeId}/${role} ${act.t} row ${i}: ${x}`));
      if (at !== act) {
        moved++;
        // combo 3: his counters shed 30% of their weight on HIS table at the gi rate (the ruleset first, then the skew), by hand
        const r = ownRate(act, frame) / 100, p0 = share(authored), skew = K.ngKnowledgeSkew(3);
        const w = authored.weights.map((x, i) => x * (authored.outcomes[i].result === "success" ? r / p0 : (1 - r) / (1 - p0)) * (authored.outcomes[i].result === "counter" ? 1 - skew : 1));
        const tot = w.reduce((s, x) => s + x, 0), at3 = S0.rowsOf(nodeId, role, id, 3);
        at3.forEach((x, i) => assert.ok(Math.abs(x - w[i] / tot) <= 1e-12, `${act.t} at combo 3, row ${i}: ${x} vs ${w[i] / tot}`));
        if (authored.outcomes.some((o) => o.result === "counter")) skewed++;
        // your defence (DEF1) acts on that table
        const d = K.ngKnowledgeBonus(SP.profile, act.t + "|Defender", 0).total;
        if (d > 0) {
          const pD = SP.rowsOf(nodeId, role, id).reduce((s, x, i) => s + (base.outcomes[i].result === "success" ? x : 0), 0);
          assert.ok(Math.abs(pD - K.ngKnowledgeOpponentSuccess(r, d)) <= 1e-12, `${act.t}: your defence ${d} off the gi rate ${r}: ${pD}`);
          defended++;
        }
      }
      compared++;
    }
  }
  t.diagnostic(`${compared} rows compared, ${moved} at the gi rate, ${skewed} with a counter, ${defended} defended`);
  assert.ok(compared > 2000 && moved > 300 && skewed > 50 && defended > 50, `positive coverage: ${compared} rows compared, ${moved} at the gi rate (${skewed} with a counter, ${defended} defended)`);
});

test("3. the game's draw lands on the solver's share at combo 0 and 3, with and without defence, and the card shows what is played", (t) => {
  let agreed = 0, cards = 0;
  const graph = GRAPH.gi, P = drilled(graph);
  for (const [prep, who] of [[{}, "new"], [P, "drilled"]]) {
    const S = solver(graph, { prep }), a = game("gi", prep), byId = new Map(a.nodes.filter((n) => n.id).map((n) => [n.id, n]));
    const done = new Set();
    for (const { nodeId, role, id, act } of seats(graph)) {
      if (K.ngKnowledgeRulesetTable(act, "gi") === act || done.has(act.t + "|" + act.here)) continue;
      done.add(act.t + "|" + act.here);
      const n = byId.get(id); if (!n) continue;
      const gAct = act.here != null ? a._at(n, act.here) : n;
      const base = K.ngKnowledgeOutcomeWeights(K.ngKnowledgeRulesetTable(act, "gi"), null, 0);
      if (base.weights.some((w) => !(w > 0))) continue;
      const d = a._opponentDefense(gAct);
      for (const combo of [0, 3]) {
        a._combo = combo;
        const rows = S.rowsOf(nodeId, role, id, combo), pS = rows.reduce((s, x, i) => s + (base.outcomes[i].result === "success" ? x : 0), 0);
        const pG = drawShare(a, gAct, d);
        assert.ok(Math.abs(pG - pS) <= 1 / N, `${who} ${gAct.t} at combo ${combo}: the game's draw ${pG} vs the solver's ${pS}`);
        if (combo === 0) {   // U250: his card's Move % is what he plays
          const card = a.choiceChance({ threat: true, node: gAct });
          assert.ok(Math.abs(card - pG) <= 1 / N, `${who} ${gAct.t}: the card's ${card} vs the draw's ${pG}`);
          cards++;
        }
        agreed++;
      }
      a._combo = 0;
    }
  }
  t.diagnostic(`${cards} gi moves (new and drilled), ${agreed} draws compared`);
  assert.ok(cards > 200 && agreed === 2 * cards, `positive coverage: ${cards} gi moves where the card, the draw and the solver were compared (${agreed} draws)`);
});

test("4. no-gi is untouched, and your own moves draw inside their branch as before", (t) => {
  let nogi = 0, own = 0;
  for (const frame of ["nogi", "gi"]) {
    const a = game(frame);
    for (const act of tablesOf(a.nodes)) {
      const authored = K.ngKnowledgeOutcomeWeights(act, null, 0);
      if (!authored.drawRequired) continue;
      if (frame === "nogi") {
        assert.equal(K.ngKnowledgeRulesetTable(act, "nogi"), act, `${act.t}: the node itself`);
        for (const u of [0.01, 0.2, 0.5, 0.8, 0.99]) {
          a.rng = () => u;
          assert.equal(a.drawOutcome(act, null, 0), K.ngKnowledgePickOutcome(authored, u), `${act.t} at ${u}: the draw of before, the same row`);
        }
        nogi++;
      }
      // your own move: the roll decided the branch, and the draw stays inside it, on the authored rows (both rulesets)
      if (K.ngKnowledgeRulesetTable(act, "gi") === act) continue;
      for (const branch of [true, false]) {
        const t = K.ngKnowledgeOutcomeWeights(act, branch, 0);
        for (const u of [0.01, 0.5, 0.99]) { a.rng = () => u; assert.equal(a.drawOutcome(act, branch), K.ngKnowledgePickOutcome(t, u), `${frame} ${act.t}: your own ${branch ? "success" : "miss"}`); }
      }
      own++;
    }
  }
  t.diagnostic(`${nogi} no-gi tables drawn as before; ${own} gi-rated tables (in each ruleset) drawn in branch as your own move`);
  assert.ok(nogi > 1300 && own > 400, `positive coverage: ${nogi} no-gi tables drawn as before, ${own} gi-rated tables of your own drawn in branch`);
});
