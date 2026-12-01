// WHAT AN OLDER BUILD DOES WITH A KEYED ESCAPE CARD (EKEY1, v1.310.0; the orchestrator's ruling (d): "no production step
// first, accepted on your proof against v1.306.2, which must be IN the PR"). Each older release's REAL app class and REAL
// owner host, built from git's own copy of its sources (the pattern of tests/artifacts/_old_carry_marker.mjs), meets a
// record holding an escape row filed under its KEY ("e" + the hash of the label it was first shipped with) and the wire
// with that escape reworded (its new label, `k` = the old label's hash). An older build keys an escape by the label it is
// shown, so:
//   1. its load then save writes the keyed row back, the late mark with it;
//   2. it reads the reworded card as NEW, and its Yes files under the NEW label's hash; the keyed row is left as it was;
//   3. a pull, both ways (its merge and this build's): both cells kept, the keyed row's later answer wins;
//   4. a guest join on it (its own `ngProgressGuestMerge`): a guest's answer under the new label joins, the account's keyed
//      row stays;
//   5. a SECOND TAB: its tab and this build's tab over one browser storage (two real hosts), each answering and saving in
//      turn: the stored record ends with both cells, the keyed row holding this build's later answer;
//   6. NO LOOP, NO LOSS: its device and this build's pull from one cloud in turn, pushing whenever their merge differs: the
//      pushes stop within two rounds and the cloud keeps both cells;
//   7. then this build reads the keyed row again: the card's state is the row's.
// A CONTROL: a build whose merge drops the keyed cell (what a pruning build would do) fails 3 and 6, or the checks prove
// nothing.
// Not a test (`node --test tests/*.test.mjs` does not collect it): it reads release commits, which a shallow CI checkout
// lacks. Run from the repo root after the neural emit (it reads this tree's wire):
//   node tests/artifacts/_old_escape_key.mjs
// It prints one line per check and exits non-zero if any release fails a check.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";

// production since 30 Nov 2026 (main 91d4f8709); production before it, still open in a tab left since then; dev before EKEY1
const RELEASES = [["v1.306.2", "91d4f8709", "production"], ["v1.298.0", "v2026.11.23", "production before"], ["v1.308.0", "be6c881dd", "dev"]];
const FILES = ["wire-keys", "knowledge-profile", "belt", "rating", "gameplan-debt", "progress-owner", "lists-codec", "lists", "challenge-definitions",
  "challenge-engine", "app", "challenge-ui", "flow"];
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const show = (rev, path) => { try { return execFileSync("git", ["show", `${rev}:${path}`], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };
const here = (path) => { try { return readFileSync(path, "utf8"); } catch { return null; } };
globalThis.window = globalThis.window || {};
const DAY = 20402;
globalThis.window.__NG_EPOCH_DAY__ = DAY;
globalThis.document = globalThis.document || { querySelectorAll: () => [], querySelector: () => null, body: null, activeElement: null };
function build(read, edit = (s) => s) {
  const src = FILES.map((n) => read(`neural/src/${n}.src.${n === "app" ? "jsx" : "js"}`)).filter(Boolean).map((t, i) => (FILES[i] === "app" ? t : strip(t)));
  const body = FILES.map((n) => [n, read(`neural/src/${n}.src.${n === "app" ? "jsx" : "js"}`)]).filter(([, t]) => t)
    .map(([n, t]) => (n === "app" ? edit(t) : n === "progress-owner" ? edit(strip(t)) : strip(t))).join("\n");
  if (!src.length) throw new Error("no source");
  return new Function("DCLogic", "React", body + "\nreturn { Component, ngProgressCreateHost, ngProgressOwner, ngProgressGuestMerge };")(class DCLogic {}, { createRef: () => ({ current: null }) });
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const J = (x) => JSON.stringify(canon(x));
const bare = (b) => { const c = clone(b); delete c.updatedAt; return c; };
// a cell compared by what this proof is about: there, with its answer [3] and its last day [2]. Each build's merge may
// normalise a row's tail (v1.298.0 predates the late mark and the pair), which is the row's own cross-build rule, not the key's
const cellOf = (b, k) => { const r = b && b.moves && b.moves[ST] && b.moves[ST][k]; return Array.isArray(r) ? [r[2], r[3]] : null; };
const sameCell = (x, k, y) => J(cellOf(x, k)) === J(cellOf(y, k)) && cellOf(x, k) !== null;
const WIRE = JSON.parse(readFileSync("source/quartz/static/neural/graph-data.json", "utf8"));
const DETAILS = {};
for (const f of readdirSync("source/quartz/static/neural/submission-details")) Object.assign(DETAILS, JSON.parse(readFileSync("source/quartz/static/neural/submission-details/" + f, "utf8")));
const SUB = "Americana from Mount", OLD = "Bridge", NEW = "Bridge high and roll toward the trapped arm";
const BODY = DETAILS[SUB];
const REWORDED = { ...BODY, choices: BODY.choices.map((c) => (c.label === OLD ? { ...c, label: NEW, k: null } : c)) };   // k set below

/** an instance of `M` on the real wire, from `blob`; standing on the submission, its escapes dealt from `body` */
function onWire(M, blob, body) {
  const a = Object.create(M.Component.prototype);
  Object.assign(a, { settings: {}, _settingsAt: {}, beats: [], viewToggleRef: { current: null }, explorerListRef: { current: null } });
  for (const k of ["_saveProgress", "_flushSave", "track", "fx", "renderTutorial", "setEvent", "setDeckOpen", "_applyLayers", "_gameValueChanged", "_publishKnowledge", "_sealCard"]) a[k] = () => {};
  a._progressCurrent = () => true; a.get = (_k, d) => d; a.set = () => {}; a._journal = () => [];
  a.curriculum = { belts: [], weights: {} }; a._syncBelt = () => {};
  a._progressHost = { goneRead: () => ({}), goneWrite: () => ({}) };
  a.ingest(clone(WIRE)); a._giMode = "gi"; a.playerRole = "bottom";
  a._hydrateProgressBlob(clone(blob)); a._progressLoaded = true;
  return deal(a, body);
}
function deal(a, body) {
  const s = a.submissionNode(a.nodes.find((n) => n.t === SUB));
  s.cal.defenses = clone(body.choices); s._defenseDetails = clone(body.details || []);
  a._hmAt = s.idx; a.currentPos = s.idx;
  a.__opt = (label) => a.submissionDefenses(s).find((o) => o.label === label);
  return a;
}
// one BROWSER tab of build `M` over storage `mem` (tests/stale_grades_host.test.mjs's harness), the guest owner
function memory() { const rows = new Map(); return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: (k) => rows.delete(k) }; }
async function tab(M, mem) {
  let current = null;
  const facade = { resolveNeuralUser: async () => null, neuralSyncVersion: 2, isAuthenticated: () => false };
  const host = M.ngProgressCreateHost({ storage: mem, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(b) {
    const inst = new M.Component({}); current = inst; host.bind(inst, b);
    for (const k of ["_publishKnowledge", "_applyLayers", "_refreshChallengeEvidence", "updateAccountUI", "track", "fx", "_announceArrival", "_pushCloud", "_sealCard"]) inst[k] = () => {};
    inst._auth = () => facade; inst.isTest = () => true;
    inst.destroy = () => { inst.__ngDestroyed = true; inst._authDisposed = true; inst._invalidateCloudSync(); };
    inst._loadProgress();
  } });
  await host.bootstrap();
  const a = current;
  a.ingest(clone(WIRE)); a._giMode = "gi"; a.playerRole = "bottom";
  return a;
}

const NOW = build(here);
const probe = onWire(NOW, { v: 2 }, BODY), [ST, K] = probe._moveKey(probe.__opt(OLD)), KN = "e" + probe.qhash(NEW);
REWORDED.choices.find((c) => c.label === NEW).k = K.slice(1);
const ROW = [DAY + 8, 7, DAY, 1, 0, 0, 7, 8, DAY];                         // a Yes on the old label, its late mark on it
const RECORD = { v: 2, updatedAt: 1795500000000, moves: { [ST]: { [K]: ROW } } };
// THE TIMELINE: the record answered on DAY; the older build answers on DAY + 1, this build on DAY + 2; every merge and
// read after that runs on DAY + 3 (a merge clamps a row's last day to its own today, so it must run after both answers)
const AT = (d) => { window.__NG_EPOCH_DAY__ = d; };
const later = () => { AT(DAY); const a = onWire(NOW, RECORD, REWORDED); AT(DAY + 2); a._gradeMove(a.__opt(NEW), false, {}); return a._progressBlob(); };
let bad = 0;
console.log(`the keyed escape: ${SUB} / "${OLD}" -> "${NEW}", state ${ST}, key ${K}, the new label's hash ${KN}`);
if (probe._moveKey(deal(probe, REWORDED).__opt(NEW))[1] !== K) { console.log("PREMISE FAIL: this build does not file the reworded escape under its key"); process.exit(1); }

async function run(M, label, NEWB = NOW) {
  let fails = 0;
  AT(DAY);
  const check = (what, ok) => { if (!ok) fails++; console.log(label.padEnd(26), ok ? "ok  " : "FAIL", what); };
  // 1. load, then save
  { const a = onWire(M, RECORD, REWORDED); check("1. its load then save writes the keyed row back, the late mark with it", J(a._progressBlob().moves) === J(RECORD.moves)); }
  // 2. the reworded card reads as new; its Yes files under the new label's hash; the keyed row untouched
  const olds = (() => {
    const a = onWire(M, RECORD, REWORDED), o = a.__opt(NEW);
    check(`2. it keys the reworded card by its new label (${a._moveKey(o)[1]}) and reads it as ${a._moveState(o)}`, a._moveKey(o)[1] === KN && a._moveState(o) === "new");
    AT(DAY + 1); a._gradeMove(o, true, {});
    check("2. its Yes files under the new label's hash, the keyed row left as it was", !!a.moves[ST][KN] && a.moves[ST][KN][3] === 1 && J(a.moves[ST][K]) === J(ROW));
    return a._progressBlob();
  })();
  const mine = later();                                                  // this build: a No on the keyed row, a day after
  AT(DAY + 3);
  // 3. a pull, both ways
  {
    const m1 = Object.create(M.Component.prototype)._mergeProgressBlobs(olds, mine), m2 = Object.create(NEWB.Component.prototype)._mergeProgressBlobs(mine, olds);
    check(`3. a pull, its merge: both cells kept, the keyed row's later answer wins (${J(cellOf(m1, K))}, ${J(cellOf(m1, KN))})`, sameCell(m1, K, mine) && sameCell(m1, KN, olds));
    check("3. a pull, this build's merge: the same cells", sameCell(m2, K, mine) && sameCell(m2, KN, olds) && J(Object.keys(m2.moves?.[ST] || {}).sort()) === J(Object.keys(m1.moves?.[ST] || {}).sort()));
  }
  // 4. a guest join on it
  {
    const guest = { v: 2, moves: { [ST]: { [KN]: olds.moves[ST][KN] } } }, inst = Object.create(M.Component.prototype);
    const joined = M.ngProgressGuestMerge((x, y) => inst._mergeProgressBlobs(x, y), clone(mine), guest);
    check("4. a guest join on it: the guest's answer joins, the account's keyed row stays", sameCell(joined, K, mine) && sameCell(joined, KN, olds));
  }
  // 5. a second tab: this build's tab and its tab over one storage, each answering and saving in turn
  {
    const mem = memory();
    const tN = await tab(NEWB, mem);
    tN.moves = clone(RECORD.moves); tN._movesRev = (tN._movesRev || 0) + 1; tN._saveProgress(); if (tN._flushSave) tN._flushSave();
    const tO = deal(await tab(M, mem), REWORDED);
    check("5. a second tab: it boots holding the keyed row", J(tO.moves && tO.moves[ST] && tO.moves[ST][K]) === J(ROW));
    AT(DAY + 1); tO._gradeMove(tO.__opt(NEW), true, {}); if (tO._flushSave) tO._flushSave();
    deal(tN, REWORDED); AT(DAY + 2); tN._gradeMove(tN.__opt(NEW), false, {}); if (tN._flushSave) tN._flushSave();
    AT(DAY + 3); tO._saveProgress(); if (tO._flushSave) tO._flushSave();   // its tab saves again, holding its older copy
    const r = await tab(NEWB, mem), cell = r.moves && r.moves[ST] || {};
    check(`5. the stored record keeps both cells, the keyed row holding this build's later No (${J(cell[K])})`, !!cell[KN] && cell[KN][3] === 1 && !!cell[K] && cell[K][3] === 0 && cell[K][2] === DAY + 2);
  }
  // 6. no loop, no loss
  {
    let cloud = clone(mine), o = clone(olds), n = clone(mine);
    const pushes = [];
    for (let round = 0; round < 6; round++) {
      let c = 0;
      for (const side of ["old", "new"]) {
        const a = Object.create((side === "old" ? M : NEWB).Component.prototype), m = a._mergeProgressBlobs(side === "old" ? o : n, cloud);
        if (J(bare(m)) !== J(bare(cloud))) { cloud = m; c++; }
        if (side === "old") o = m; else n = m;
      }
      pushes.push(c);
    }
    check(`6. pushes stop within two rounds (per round: ${pushes.join(", ")}) and the cloud keeps both cells`, pushes.slice(2).every((x) => x === 0)
      && sameCell(cloud, K, mine) && sameCell(cloud, KN, olds));
    // 7. this build reads the keyed row again
    const a = onWire(NEWB, cloud, REWORDED);
    const row = a._moveRow(a.__opt(NEW));
    check(`7. then this build reads the keyed row (its later No, so the card asks again: ${a._moveState(a.__opt(NEW))})`, !!row && J(row) === J(cloud.moves?.[ST]?.[K]) && J([row[2], row[3]]) === J(cellOf(mine, K)) && a._moveState(a.__opt(NEW)) === "new");
  }
  return fails;
}
for (const [name, rev, where] of RELEASES) {
  let M;
  try { M = build((p) => show(rev, p)); } catch (e) { console.log(`${name} (${where})`.padEnd(26), "FAIL", "its source did not build:", e.message); bad++; continue; }
  if (await run(M, `${name} (${where})`)) bad++;
}
// CONTROL: a build whose moves merge drops the keyed cell (a pruning build) must fail 3 and 6
{
  const DROP = "if (!valid(side[s][mv])) continue;";
  const PRUNE = build(here, (t) => (t.includes(DROP) ? t.replace(DROP, `if (!valid(side[s][mv]) || mv === ${JSON.stringify(K)}) continue;`) : t));
  const quiet = console.log; const lines = []; console.log = (...x) => lines.push(x.join(" "));
  try { await run(PRUNE, "CONTROL", PRUNE); } finally { console.log = quiet; }
  const failed = lines.filter((l) => / FAIL /.test(l)).map((l) => l.split(" FAIL ")[1].slice(0, 2));
  const caught = failed.includes("3.") && failed.includes("6.");
  console.log("CONTROL".padEnd(26), caught ? "ok  " : "FAIL", `a merge that drops the keyed cell is caught (failed: ${[...new Set(failed)].join(" ")})`);
  if (!caught) bad++;
}
process.exit(bad ? 1 : 0);
