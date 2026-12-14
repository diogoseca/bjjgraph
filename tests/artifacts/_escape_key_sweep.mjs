// EKEY1 PROOF 1, THE DIFFERENTIAL (v1.334.0; committed for the PR #483 read, M7: a figure ships with the script that
// recomputes it, CLAUDE.md §6.9). With no content id, the base build (default origin/dev; SWEEP_BASE=<rev> for another)
// and this tree must read and write every escape identically. 100 seeded records; each runs on BOTH builds' own app class
// (git's copy of the base's sources, this tree's files), on this tree's real wire, through the same ops: load, escape
// answers (own and threat; Yes and No; several days), an Undo, a pull both ways (a merge with a second device's record), a
// guest join, a reboot (save -> load). After every op every reading is compared: each escape's key, row, state and
// mastered flag at the touched submissions, the moves index's seats, the known line, the saved record (all but
// updatedAt) and the journal rows. SENSITIVITY: `node … mutant` runs the same sweep against this tree with a key one
// character off, and must differ.
// Measured at PR #483 (base be6c881dd): 100 records, 944 escape answers on each build, 9,776 readings, 0 differ; the
// mutant differs in 7,710. Not a test (`node --test tests/*.test.mjs` does not collect it): it reads another commit,
// which CI's shallow checkout lacks, and runs ~3 minutes. From the repo root, after the neural emit:
//   node tests/artifacts/_escape_key_sweep.mjs [mutant]
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

const FILES = ["wire-keys", "knowledge-profile", "belt", "rating", "gameplan-debt", "progress-owner", "lists-codec", "lists", "challenge-definitions", "challenge-engine", "app", "challenge-ui", "flow"];
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const show = (rev, p) => { try { return execFileSync("git", ["show", `${rev}:${p}`], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
const here = (p) => { try { return readFileSync(p, "utf8"); } catch { return null; } };
globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document || { querySelectorAll: () => [], querySelector: () => null, body: null, activeElement: null };
const DAY = 20402;
window.__NG_EPOCH_DAY__ = DAY;
function build(read, edit = (s) => s) {
  const body = FILES.map((n) => [n, read(`neural/src/${n}.src.${n === "app" ? "jsx" : "js"}`)]).filter(([, t]) => t).map(([n, t]) => (n === "app" ? edit(t) : strip(t))).join("\n");
  return new Function("DCLogic", "React", body + "\nreturn { Component, ngProgressGuestMerge };")(class {}, { createRef: () => ({ current: null }) });
}
const KEYLINE = 'mo = opt.action === "escape" ? "e" + this.cardKey({ k: opt.defense?.k, q: opt.label }) : ord(node);';
const BASE = process.env.SWEEP_BASE || "origin/dev";
const DEV = build((p) => show(BASE, p));
const MINE = build(here, (t) => {
  if (process.argv[2] !== "mutant") return t;
  if (!t.includes(KEYLINE)) throw new Error("mutant: the key line moved");
  return t.replace(KEYLINE, 'mo = opt.action === "escape" ? "e" + this.cardKey({ k: opt.defense?.k, q: opt.label + " " }) : ord(node);');
});
const clone = (x) => JSON.parse(JSON.stringify(x));
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const J = (x) => JSON.stringify(canon(x));
const WIRE = JSON.parse(readFileSync("source/quartz/static/neural/graph-data.json", "utf8"));
const DETAILS = {};
for (const f of readdirSync("source/quartz/static/neural/submission-details")) Object.assign(DETAILS, JSON.parse(readFileSync("source/quartz/static/neural/submission-details/" + f, "utf8")));
function boot(M, blob) {
  const a = Object.create(M.Component.prototype);
  Object.assign(a, { settings: {}, _settingsAt: {}, beats: [], viewToggleRef: { current: null }, explorerListRef: { current: null } });
  for (const k of ["_saveProgress", "_flushSave", "track", "fx", "renderTutorial", "setEvent", "setDeckOpen", "_applyLayers", "_gameValueChanged", "_publishKnowledge", "_sealCard"]) a[k] = () => {};
  a._progressCurrent = () => true; a.get = (_k, d) => d; a.set = () => {};
  a.__journal = []; a._journal = (rows) => { a.__journal.push(clone(rows)); return []; };
  a.curriculum = { belts: [], weights: {} }; a._syncBelt = () => {};
  a._progressHost = { goneRead: () => ({}), goneWrite: () => ({}) };
  a.ingest(clone(WIRE)); a._giMode = "gi"; a.playerRole = "bottom";
  a._hydrateProgressBlob(clone(blob)); a._progressLoaded = true;
  return a;
}
const probe = boot(MINE, { v: 2 });
const SUBS = [...new Map(probe.nodes.filter((n) => n.ty === "submissions").map((n) => probe.submissionNode(n)).filter((s) => s && DETAILS[s.t]).map((s) => [s.idx, s.t])).entries()];
/** the escapes at a submission, own (the defender's) and as threats (the attacker sees the defender's escapes) */
function escapes(a, si) {
  const s = a.nodes[si], body = DETAILS[s.t];
  s.cal.defenses = clone(body.choices); s._defenseDetails = clone(body.details || []);
  a._hmAt = si; a.currentPos = si;
  a.playerRole = s.fromRole === "top" ? "bottom" : "top";
  const own = a.submissionDefenses(s);
  a.playerRole = s.fromRole || "top";
  const threats = a.opponentThreats(si).filter((o) => o.action === "escape");
  return [own.map((o) => ({ o, role: s.fromRole === "top" ? "bottom" : "top" })), threats.map((o) => ({ o, role: s.fromRole || "top" }))].flat();
}
function readings(a, touched) {
  const out = { blob: (() => { const b = clone(a._progressBlob()); delete b.updatedAt; return b; })(), journal: a.__journal, line: a._movesKnownLine(), seats: [...a._movesIdx().seats.entries()].map(([k, v]) => [k, [...v].sort()]).sort() };
  for (const si of touched) out[si] = escapes(a, si).map(({ o, role }) => { a.playerRole = role; return [a._moveKey(o), a._moveRow(o) || null, a._moveState(o), a._moveMastered(o)]; });
  return out;
}
const lcg = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) / (1 << 24);
let records = 0, compared = 0, differ = 0, answers = 0, firstDiff = null;
for (let seed = 1; seed <= 100; seed++) {
  const r = lcg(seed * 104729), pick = (xs) => xs[(r() * xs.length) | 0];
  const touched = [...new Set(Array.from({ length: 2 + ((r() * 4) | 0) }, () => pick(SUBS)[0]))];
  // a seeded starting record: some escape cells already answered, by the label's hash as every build has filed them
  const start = { v: 2, updatedAt: 1795500000000, moves: {} };
  { const a = boot(MINE, { v: 2 }); for (const si of touched) for (const { o, role } of escapes(a, si)) if (r() < 0.4) { a.playerRole = role; const [st, mv] = a._moveKey(o); (start.moves[st] = start.moves[st] || {})[mv] = [DAY - 3 + ((r() * 6) | 0), 1 + ((r() * 7) | 0), DAY - 5, r() < 0.6 ? 1 : 0]; } }
  const other = clone(start); for (const st in other.moves) for (const mv in other.moves[st]) if (r() < 0.5) other.moves[st][mv] = [DAY + 2, 3, DAY - 1, r() < 0.5 ? 1 : 0];
  const ops = Array.from({ length: 12 }, () => pick(["yes", "no", "yes", "threat", "day", "undo", "pull", "pullback", "guest", "reboot"]));
  const run = (M) => {
    window.__NG_EPOCH_DAY__ = DAY;
    let a = boot(M, start), last = null; const seen = [readings(a, touched)];
    for (const op of ops) {
      const rr = lcg(seed * 7 + seen.length);   // the same draws on both builds
      if (op === "yes" || op === "no" || op === "threat") {
        const si = touched[(rr() * touched.length) | 0], list = escapes(a, si).filter(({ o }) => (op === "threat") === !!o.threat);
        if (list.length) { const { o, role } = list[(rr() * list.length) | 0]; a.playerRole = role; const k = a._moveKey(o); if (k) { last = a._gradeMoves([[k[0], k[1], op !== "no"]]); answers++; } }
      } else if (op === "day") window.__NG_EPOCH_DAY__ += 1;
      else if (op === "undo") { last = null; }   // v1.400.0: the confirm's Undo is gone (app.src.jsx `_gradeMoves`); the op stays, so a seed draws the same sequence
      else if (op === "pull") { const m = a._mergeProgressBlobs(a._progressBlob(), other); const j = a.__journal; a = boot(M, m); a.__journal = j; }
      else if (op === "pullback") { const m = a._mergeProgressBlobs(other, a._progressBlob()); const j = a.__journal; a = boot(M, m); a.__journal = j; }
      else if (op === "guest") { const m = M.ngProgressGuestMerge((x, y) => a._mergeProgressBlobs(x, y), a._progressBlob(), clone(other)); const j = a.__journal; a = boot(M, m); a.__journal = j; }
      else if (op === "reboot") { const b = a._progressBlob(), j = a.__journal; a = boot(M, b); a.__journal = j; }
      seen.push(readings(a, touched));
    }
    return seen;
  };
  const A = run(DEV), B = run(MINE);
  records++;
  for (let i = 0; i < A.length; i++) for (const k of Object.keys(A[i])) { compared++; if (J(A[i][k]) !== J(B[i][k])) { differ++; if (!firstDiff) firstDiff = `seed ${seed} step ${i} ${k}`; } }
}
console.log(`sweep${process.argv[2] ? " (" + process.argv[2] + ")" : ""}: ${records} records, ${answers} escape answers on each build, ${compared} readings compared, ${differ} differ${firstDiff ? " (first: " + firstDiff + ")" : ""}`);
process.exit(process.argv[2] === "mutant" ? (differ ? 0 : 1) : (differ ? 1 : 0));
