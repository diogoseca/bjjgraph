// EXPO1: "COMPARE PRACTICE CHOICES" COUNTS YOUR DEFENDING DECKS TOO (v1.358.0; DEF1's recorded gap, PR #503).
// Since DEF1 his positional move succeeds at its rate less your defence of it: on his turn the solver reads your
// `<move>|Defender` deck (mdp-adapter.src.js `opponentRows`). The study's exposure labels counted only YOUR executions and
// escapes (convention v1), so such a deck had no exposure, and the comparison withheld it ("zero-baseline-exposure") though
// practising it moves Win %. Convention v2 labels that read: the adapter names the move each branch of his turn resolves
// (`branchMoves`, provenance only), and the exposure wrapper (mdp-exposure.src.js) gives each row of his positional move one
// 'defense' read of that move's defending deck, the key the solver's rule reads (`ngKnowledgeOpponentDefenseKey`). Pinned
// here on the real emitted corpus, both rulesets:
//   1. his turn names its moves: every branch of his positional move carries its technique, every other branch null, and
//      one move's rows are exactly that move's own rows (`threats()`, which is `opponentPositionalRows` at weight 1) scaled by
//      his chance of trying it; nothing else of the turn changes;
//   2. the labels: each such row reads exactly the deck the game reads for that move (app.src.jsx `_opponentDefense`), a
//      finish, an escape and a reset read nothing of yours (a finish even when it is named), and a turn without the
//      adapter's names fails closed;
//   3. the exposure the comparison reads: from his turn, one move before the roll's end, your defending deck of each move
//      he may try is read with at least his chance of trying it, exactly it where his turn cannot come round again (an escape
//      of yours can bring it back); under v1 it was 0, so the deck was withheld.
// MUTANTS (each applied alone to the source, run 4 Dec 2026, each red on the named tests; reports/planner.md, "EXPO1").
// THE ADAPTER PIN: tests 2 and 3 hash mdp-adapter.src.js and mdp-exposure.src.js compares that with its pin, so ANY edit to the
// adapter (a comment too) turns 2 and 3 red on `unsupported-exposure-label-law`. The adapter mutants X2 and X3 are therefore
// run with the pin MOVED to the mutant's hash (round 2), and their row lists what is red on its merits. The other mutants
// touch no pinned file.
//   X1 the wrapper reads nothing on his turn (v1's labels)                      -> 2, 3
//   X2 the adapter names every positional row after his first move (re-pinned)  -> 1, 3 (2 compares with the adapter's own
//      name, so it cannot see a wrong one; round 1, the pin not moved, read 1, 2, 3: 2 and 3 there were the law pin)
//   X3 the adapter names no move, every entry null (re-pinned)                   -> 1, 2, 3
//   X4 the wrapper reads his move's Attacker deck instead of your Defender one  -> 2, 3
//   X5 one read per turn (on the action) instead of one per row of the move     -> 2, 3
//   X6 a turn without the adapter's names reads nothing instead of failing      -> 2
//   A2 the wrapper drops `ty` from its node map (a named finish then reads its escape deck) -> 2 (the named-finish case)
//   X7 the presenter left on convention v1                                      -> gameplan_study_presenter, gameplan_study_host
//      (21 tests); the bridge left on v1 -> study_native_bridge, game_study_engine (8 tests)
//   A5 the presenter accepts v1 or v2 -> gameplan_study_presenter "an exposure labelled under convention v1 …" (that one test)
//   A6 the bridge accepts v1 or v2    -> study_native_bridge "exposure labelled under convention v1 …" (that one test)
// (A2, A5 and A6 are PR #506's reader's mutants, which survived round 1; the tests that kill them were added in round 2.)
//   E1 (v1.436.0) every proven interval 0.001% lower -> 3 (the exact figures untouched)
// RUNTIME: among the slowest unit files, mostly test 3: 45 s on a lightly loaded box and 98 s under load (PR #506's reader),
// 65 s at load average 5 (round 2).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const M = new Function("module", "require", read("neural/src/mdp-identity.src.js") + "\n" + read("neural/src/mdp-model.src.js")
  + "\nconst core=module.exports;\n" + read("neural/src/mdp-adapter.src.js") + "\nreturn {...core,...module.exports};")(
  { exports: {} }, createRequire(new URL("../neural/src/mdp-model.src.js", import.meta.url)));
const E = createRequire(import.meta.url)("../neural/src/mdp-exposure.src.js");
const K = await import("data:text/javascript;base64," + Buffer.from(read("neural/src/knowledge-profile.src.js")).toString("base64"));
const root = fileURLToPath(new URL("..", import.meta.url)), wire = resolve(root, "source/quartz/static/neural");
const generated = mkdtempSync(resolve(tmpdir(), "expo1-"));
after(() => rmSync(generated, { recursive: true, force: true }));
execFileSync("python3", ["-B", resolve(root, "scripts/regenerate_mdp_data.py"), "--source-root", root, "--data-root", wire,
  "--output", resolve(generated, "transport"), "--decoded-output", resolve(generated, "decoded")], { encoding: "utf8", timeout: 60000 });
const GRAPH = Object.fromEntries(["gi", "nogi"].map((f) => [f, JSON.parse(readFileSync(resolve(generated, `decoded/${f}-lambda-2.json`), "utf8"))]));
const sha = (p) => createHash("sha256").update(read(p)).digest("hex");
const LAWS = { adapter: sha("neural/src/mdp-adapter.src.js"), knowledge: sha("neural/src/knowledge-profile.src.js"), identity: sha("neural/src/mdp-identity.src.js") };
const flip = (r) => (r === "top" ? "bottom" : "top");
const rat = (p) => M.ngMdpRat(p), same = (a, b) => a[0] * b[1] === b[0] * a[1];

// the game's own read of your defence of his move (app.src.jsx `_opponentDefense`), the app as the units load it
const app = read("neural/src/app.src.jsx"), knowledgeSource = read("neural/src/knowledge-profile.src.js").replace(/^export /gm, "");
const Component = new Function("DCLogic", "React", knowledgeSource + "\n" + app + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });
const gameReads = (node) => { const keys = []; Component.prototype._opponentDefense.call({ stateBonus: (k) => { keys.push(k); return 0; } }, node); return keys; };

// every seat you can stand on where he moves next: his turn there (`phase: "opponent"`), you on the other seat
function seats(graph) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n])), out = [];
  for (const key of Object.keys(graph.hands).sort()) {
    const [nodeId, hisRole] = JSON.parse(key), n = byId.get(nodeId);
    if (!n || n.ty !== "positions" || !graph.hands[M.ngMdpStable([nodeId, flip(hisRole)])]) continue;
    out.push([nodeId, flip(hisRole)]);
  }
  return out;
}
function solver(graph, cap = 11) {
  const profile = K.ngKnowledgeBuildProfile({}), adapter = M.ngMdpCreateGameAdapter(graph, profile, K, { deckReady: {} });
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const request = (nodeId, role, moveCount = 0) => {
    const snapshot = { nodeId, role, phase: "opponent", moveCount, arrivalAge: 0, qMod: 0, combo: 0, positionKey: byId.get(nodeId).deckKey, panicKey: null };
    const r = { apiVersion: 2, requestId: "expo1", revision: 1, modelHash: "expo1", mechanicsHash: "expo1-law", graphHash: "expo1", profileHash: profile.fingerprint,
      opponentPolicyHash: "expo1-opponent", ruleset: graph.ruleset, state: { id: "", snapshot, aiSkill: 0.13 },
      horizon: { kind: "actual-roll", episodeCap: cap, moveCount }, objective: "max-win/min-loss/min-nontermination", futureStudyPolicy: "no-additional-study-events" };
    r.state.id = adapter.stateId(snapshot, r);
    return r;
  };
  const wrap = (r) => E.ngMdpCreateExposureAdapter({ metadata: graph, profile, knowledge: K, adapter, identity: M, request: r, lawHashes: LAWS });
  return { profile, adapter, byId, request, wrap };
}

test("1. his turn names its moves: each positional row carries its move, and one move's rows are its own rows times his chance of trying it", () => {
  let turns = 0, moves = 0, rows = 0, others = 0;
  for (const frame of ["gi", "nogi"]) {
    const S = solver(GRAPH[frame]);
    for (const [nodeId, role] of seats(GRAPH[frame])) {
      const r = S.request(nodeId, role), [turn] = S.adapter.enumerate(r.state.snapshot, r).actions;
      assert.ok(Array.isArray(turn.branchMoves) && turn.branchMoves.length === turn.branches.length, `${nodeId}/${role}: one name per branch`);
      turns++;
      const byMove = new Map();
      turn.branches.forEach((b, i) => {
        const id = turn.branchMoves[i];
        if (!id) { assert.ok(!b.events.includes("opponent-positional"), `${nodeId}/${role}: a positional row is named`); others++; return; }
        assert.ok(b.events.includes("opponent-positional"), `${nodeId}/${role}: only a positional row is named (${id})`);
        assert.notEqual(S.byId.get(id).ty, "submissions", `${id}: a finish is never named`);
        if (!byMove.has(id)) byMove.set(id, []);
        byMove.get(id).push(b);
      });
      for (const [id, mine] of byMove) {
        // the move's own rows, at weight 1 (threats() is opponentPositionalRows itself), in order; his chance of trying it is
        // the one factor between them
        const [probe] = S.adapter.threats(r.state.snapshot, r, [id]);
        assert.equal(probe.status, "ready", `${nodeId}/${role} ${id}: ${probe.reason}`);
        assert.equal(mine.length, probe.branches.length, `${nodeId}/${role} ${id}: the move's rows, all of them and no other`);
        const w = M.ngMdpDiv(rat(mine[0].probability), rat(probe.branches[0].probability));
        mine.forEach((b, i) => {
          const p = probe.branches[i];
          assert.ok(same(rat(b.probability), M.ngMdpMul(w, rat(p.probability))), `${nodeId}/${role} ${id} row ${i}: its row times his chance`);
          assert.deepEqual([b.next, b.terminal, b.subtype, b.events], [p.next, p.terminal, p.subtype, p.events], `${nodeId}/${role} ${id} row ${i}`);
        });
        moves++; rows += mine.length;
      }
    }
  }
  assert.ok(turns > 950 && moves > 2350 && rows > 7700 && others > 1100, `positive coverage: ${turns} turns, ${moves} moves, ${rows} rows, ${others} other branches`);
});

test("2. the labels: each row of his positional move reads the defending deck the game reads for it, and nothing else of his turn reads yours", () => {
  let labelled = 0, plain = 0;
  for (const frame of ["gi", "nogi"]) {
    // one wrapper per ruleset (its request is any seat's; a wrapper enumerates any literal state of that contract)
    const S = solver(GRAPH[frame]), list = seats(GRAPH[frame]), X = S.wrap(S.request(...list[0]));
    for (const [nodeId, role] of list) {
      const r = S.request(nodeId, role), [raw] = S.adapter.enumerate(r.state.snapshot, r).actions;
      const [turn] = X.enumerate(r.state.snapshot).actions;
      assert.deepEqual(turn.studyReads, [], `${nodeId}/${role}: his turn itself reads nothing; its rows do`);
      turn.branches.forEach((b, i) => {
        const id = raw.branchMoves[i];
        if (!id) { assert.equal(b.studyReads, undefined, `${nodeId}/${role}: a finish, an escape or a reset reads nothing of yours`); plain++; return; }
        const keys = gameReads(S.byId.get(id));
        assert.equal(keys.length, 1, `${id}: the game reads one deck for his move`);
        assert.deepEqual(b.studyReads, [{ kind: "defense", labels: [{ deckKey: keys[0], role: "Defender" }] }], `${nodeId}/${role} ${id}: the game's read`);
        labelled++;
      });
    }
  }
  assert.ok(labelled > 7700 && plain > 1100, `positive coverage: ${labelled} labelled rows, ${plain} unlabelled branches`);
  // fail closed: a turn whose branches the adapter does not name, or names after a move the graph lacks, is refused
  const S = solver(GRAPH.gi), [nodeId, role] = seats(GRAPH.gi).find(([n, r]) => {
    const q = S.request(n, r); return S.adapter.enumerate(q.state.snapshot, q).actions[0].branchMoves.some(Boolean);
  });
  const r = S.request(nodeId, role), base = S.adapter.enumerate(r.state.snapshot, r);
  const stub = (edit) => ({ ...S.adapter, enumerate: (s, q) => { const out = S.adapter.enumerate(s, q); return { ...out, actions: out.actions.map(edit) }; } });
  const wrapStub = (edit) => E.ngMdpCreateExposureAdapter({ metadata: GRAPH.gi, profile: S.profile, knowledge: K,
    adapter: stub(edit), identity: M, request: r, lawHashes: LAWS });
  const refuse = (edit, reason) => assert.throws(() => wrapStub(edit).enumerate(r.state.snapshot), new RegExp(reason));
  refuse(({ branchMoves, ...a }) => a, "missing-exposure-opponent-moves");
  refuse((a) => ({ ...a, branchMoves: a.branchMoves.slice(1) }), "missing-exposure-opponent-moves");
  refuse((a) => ({ ...a, branchMoves: a.branchMoves.map((m) => m && "Transitions/No-Such-Move") }), "missing-exposure-technique");
  assert.ok(base.actions[0].branchMoves.some(Boolean));
  // a finish named on his turn reads nothing of yours: the wrapper hands the rule the node's type, and the rule gives a
  // submission no defending deck (its defence is your escape, read on your turn). Pins the wrapper's `ty` on its own (PR #506's
  // reader, LOW-3: dropping it was an equivalent mutant while the adapter names no finish; it is red here).
  const sub = GRAPH.gi.nodes.find((n) => n.ty === "submissions" && n.t);
  const [named] = wrapStub((a) => ({ ...a, branchMoves: a.branchMoves.map(() => sub.id) })).enumerate(r.state.snapshot).actions;
  assert.ok(named.branches.length > 0 && named.branches.every((b) => b.studyReads === undefined), `${sub.id}: a finish named on his turn reads nothing of yours`);
});

test("3. the exposure the comparison reads: one move before the roll's end, each defending deck is read with at least his chance of trying that move, exactly it where his turn cannot come round again", () => {
  let checked = 0, exact = 0, proven = 0, starts = 0;
  for (const frame of ["gi", "nogi"]) {
    const graph = GRAPH[frame], all = seats(graph);
    // every 8th seat where he has a positional move, his turn at the roll's last move (cap 11, 10 moves made)
    for (const [nodeId, role] of all.filter((_, i) => i % 8 === 0)) {
      const S = solver(graph), r = S.request(nodeId, role, 10), [turn] = S.adapter.enumerate(r.state.snapshot, r).actions;
      const chance = new Map();
      turn.branches.forEach((b, i) => { const id = turn.branchMoves[i]; if (id) chance.set(id, M.ngMdpAdd(chance.get(id) || [0n, 1n], rat(b.probability))); });
      if (!chance.size) continue;
      const X = S.wrap(r), model = M.ngMdpExpand(X, r, { behaviorCompression: false, maxStates: 4000, maxBranches: 40000 });
      const evaluation = M.ngMdpSolve(model, r, { includePolicy: true });
      // "bounded": only tie-breaks below the win are uncertified; the exposure binder admits both, as here
      assert.ok(["ready", "bounded"].includes(evaluation.root.status), `${nodeId}/${role}: ${evaluation.root.status} ${evaluation.root.reason}`);
      const labels = [...chance.keys()].map((id) => ({ deckKey: K.ngKnowledgeOpponentDefenseKey(S.byId.get(id)), role: "Defender" }));
      const startDistribution = [{ stateId: r.state.id, probability: 1 }], startDistributionHash = M.ngMdpDigest(startDistribution);
      const rows = evaluation.policy.map(([stateId, actionId]) => ({ stateId, actions: [{ actionId, probability: 1 }] }));
      // the record the comparison reads: the study worker's own provider record (game-study-engine.src.js), as the presenter gets it
      const out = E.ngMdpExposureProviderRecord(E.ngMdpEvaluateExposure({ request: r, startDistribution, startDistributionHash, labels,
        measure: "hitting-probability", adapter: X, policy: { id: evaluation.root.policyId, contractHash: M.ngMdpContractHash(r), startDistributionHash,
          rows, binding: { kind: "native-solver", model, request: r, evaluation } } }, { identity: M, math: M }), "hitting-probability");
      assert.equal(out.status, "ready", `${nodeId}/${role}: ${out.reason}`);
      assert.equal(out.provenance.exposureConvention, E.NG_MDP_EXPOSURE_CONVENTION);
      for (const [id, p] of chance) {
        const deckKey = K.ngKnowledgeOpponentDefenseKey(S.byId.get(id)), rec = out.records.find((x) => x.deckKey === deckKey);
        // the presenter withholds a deck only at value 0 ("zero-baseline-exposure", gameplan-study-presenter.src.js `member`)
        assert.ok(rec && rec.status === "ready" && rec.value > 0 && rec.exactZero === false, `${nodeId}/${role} ${deckKey}: read, so not withheld`);
        // an escape of yours can bring the play back to his turn (an arrival is not a cap check), which reads the deck again:
        // so at least his chance here, and exactly it where the model holds no other turn of his
        // The engine reads a roll exactly while at most 64 of its places are in motion (`maxExactStates`), and above that as an
        // interval it has proven, no wider than roundings. Those are all seats his turn can come back to (`proven`, v1.436.0).
        const { exact: text, bounds } = rec.evidence, isExact = typeof text === "string", read = isExact ? text : bounds.join(" to ");
        assert.ok(isExact || bounds[1] - bounds[0] < 1e-13, `${nodeId}/${role} ${deckKey}: ${read} is as good as one number`);
        const [low, high] = isExact ? [rat(text), rat(text)] : bounds.map((x) => M.ngMdpRat(x));
        const again = model.states.some((st) => st.id !== r.state.id && JSON.parse(st.id).phase === "opponent");
        assert.ok(high[0] * p[1] >= p[0] * high[1] && low[0] <= low[1], `${nodeId}/${role} ${deckKey}: ${read} is at least his chance of trying it`);
        if (!isExact) proven++;
        if (!again) { assert.ok(isExact && same(high, p), `${nodeId}/${role} ${deckKey}: ${read} is his chance of trying it`); exact++; }
        checked++;
      }
      starts++;
    }
  }
  assert.ok(starts > 110 && checked > 310 && exact > 255 && proven > 30, `positive coverage: ${starts} starts, ${checked} defending decks, ${exact} of them exact, ${proven} proven to a rounding`);
});
