// METER1 (v1.338.0): the monthly allowance of new pages (neural/src/meter.src.js; the wall is the deferred reader's). These pin
// the parts a journey reaches slowly or not at all:
//   1. the config: built OFF, the owner's 30, roll landings free, the quiet count from the 21st, "Keep playing" the one action;
//   2. the month is the app's own day, read as the device's local date, at every edge of a month and a year;
//   3. the stored month: absent, damaged (flagged), another month (forward or back) are an empty month, both lists; storage that
//      throws throws, for the reader's one guard to fall open and say so; an add re-reads and unions either list;
//   4. the site: a page's role comes off, so the hub and both halves are one page;
//   5. the cards the wall counts are the ones `deckMastery` counts at 1 (stage 3 or more), resident or not, so the count
//      reaches the total exactly when `_answered` frees the page; a site gives its credit back when either half is mastered;
//   6. THE COUNT NEVER SYNCS, on the REAL app class and the REAL owner host against a fake cloud that holds an account already
//      (tests/flow_device_per_browser.test.mjs's harness): two devices of one account, each with its own `bjj_meter`, signed
//      in, pushed and pulled in both orders, signed out: the cloud never carries the key or a counted page, and neither
//      device's key moves by a byte;
//   7. the key is named in one module only;
//   9. the wall's events (WALLEV1): their two names, the action slot's name, and the five properties, nothing of the page;
//      `signed_in` is the auth façade's answer, false when it has none or it throws; a count that is not a whole number is null.
// The journeys (e2e/journeys/reading-meter.spec.ts) pin what a player sees.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { NG_METER, NG_METER_KEY, NG_METER_PAGE, ngMeterMonth, ngMeterYM, ngMeterSite, ngMeterRead, ngMeterWrite, ngMeterAdd, ngMeterCards, ngMeterHalf, ngMeterMastered, ngMeterCounts, NG_WALL_SHOWN, NG_WALL_ACTION, NG_WALL_ACTIONS, NG_WALL_HOST, ngWallProps } from "../neural/src/meter.src.js";
import { WALL_HOST } from "../site/allowance-edge.mjs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const day = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
function memory(init = {}) {
  const rows = new Map(Object.entries(init));
  return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => { rows.set(k, String(v)); }, removeItem: (k) => { rows.delete(k); } };
}

test("1. the config: off, 30, roll landings free, the quiet count from the 21st, one action", () => {
  assert.equal(NG_METER.on, false, "built OFF: production and the preview behave as before until the owner says so");
  assert.equal(NG_METER.limit, 30, "the owner's number (1 Dec 2026): 30 new pages a month");
  assert.equal(NG_METER.countRollLandings, false, "a landing a move reaches inside a roll is free (ruling A, 1 Dec 2026)");
  assert.equal(NG_METER.quiet, 21, "the page says how many are left from the 21st new page");
  assert.equal(NG_METER.action, "play", "Keep playing is the one action until the owner rules what else the wall offers");
  assert.equal(NG_METER_KEY, "bjj_meter");
  for (const p of ["/Positions/Mount", "/Positions/Mount/Top", "/Transitions/100-percent-Sweep/Defender", "/Submissions/Americana"]) assert.ok(NG_METER_PAGE.test(p), p + " is metered");
  for (const p of ["/Principles/Alignment", "/Learning/BJJ-Guard-Types-Explained", "/Systems/10th-Planet-Rubber-Guard-System", "/", "/game-over", "/terms", "/Positions"]) assert.ok(!NG_METER_PAGE.test(p), p + " is never metered");
});

test("2. the month is the device's local date, at the edges of a month and a year", () => {
  assert.equal(ngMeterMonth(day(2026, 12, 1)), "2026-12");
  assert.equal(ngMeterMonth(day(2026, 12, 31)), "2026-12");
  assert.equal(ngMeterMonth(day(2027, 1, 1)), "2027-01");
  assert.equal(ngMeterMonth(day(2026, 11, 30)), "2026-11");
  assert.equal(ngMeterMonth(day(2028, 2, 29)), "2028-02");
  assert.deepEqual(ngMeterYM(day(2026, 12, 15)), [2026, 11]);
});

test("3. the stored month: empty when absent, damaged or another month; storage that throws throws (the reader's guard falls open); an add unions either list", () => {
  const M = "2026-12", E = { m: M, p: [], f: [] };
  assert.deepEqual(ngMeterRead(memory(), M), { ...E, bad: false }, "absent: an empty month, not damaged");
  assert.deepEqual(ngMeterRead(memory({ bjj_meter: "{" }), M), { ...E, bad: true }, "damaged: an empty month, flagged so the reader says so");
  assert.deepEqual(ngMeterRead(memory({ bjj_meter: "[1,2]" }), M), { ...E, bad: true }, "not a month: damaged");
  for (const other of ["2026-11", "2027-01"]) assert.deepEqual(ngMeterRead(memory({ bjj_meter: JSON.stringify({ m: other, p: ["/Positions/Mount"], f: ["/Positions/Back-Control"] }) }), M), { ...E, bad: false }, other + ": a fresh count, both lists");
  assert.deepEqual(ngMeterRead(memory({ bjj_meter: JSON.stringify({ m: M, p: ["/Positions/Mount", 7, null], f: ["/Positions/Back-Control", {}] }) }), M), { m: M, p: ["/Positions/Mount"], f: ["/Positions/Back-Control"] }, "only page paths are read");
  assert.deepEqual(ngMeterRead(memory({ bjj_meter: JSON.stringify({ m: M, p: ["/Positions/Mount"] }) }), M), { m: M, p: ["/Positions/Mount"], f: [] }, "a month stored before the free list reads with an empty one");
  const denied = { getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); } };
  assert.throws(() => ngMeterRead(denied, M), /SecurityError/, "unreadable: it throws, so the reader's guard shows the page whole and says so");
  assert.throws(() => ngMeterAdd(denied, M, "/Positions/Mount"), /SecurityError/);
  // two tabs: the other tab stored a page after this one read; the add re-reads, so both stay, in either list
  const s = memory({ bjj_meter: JSON.stringify({ m: M, p: ["/Positions/Mount"], f: ["/Positions/Back-Control"] }) });
  ngMeterAdd(s, M, "/Submissions/Americana");
  ngMeterAdd(s, M, "/Positions/Knee-on-Belly", "f");
  assert.deepEqual(JSON.parse(s.getItem("bjj_meter")), { m: M, p: ["/Positions/Mount", "/Submissions/Americana"], f: ["/Positions/Back-Control", "/Positions/Knee-on-Belly"] });
  ngMeterAdd(s, M, "/Submissions/Americana");
  assert.equal(JSON.parse(s.getItem("bjj_meter")).p.length, 2, "a page already counted is not added twice");
  const full = memory({ bjj_meter: JSON.stringify({ m: M, p: ["/Positions/Mount"] }) });
  full.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  assert.throws(() => ngMeterAdd(full, M, "/Submissions/Americana"), /full/, "storage full: it throws, so the page opens uncounted and the fault is said");
  assert.throws(() => ngMeterWrite(full, { m: M, p: [], f: [] }), /full/);
  assert.deepEqual(JSON.parse(full.getItem("bjj_meter")).p, ["/Positions/Mount"]);
});

test("4. the site: the hub and both halves are one page", () => {
  for (const r of ["", "/Top", "/Bottom"]) assert.equal(ngMeterSite("/Positions/Mount" + r), "/Positions/Mount");
  for (const r of ["", "/Attacker", "/Defender"]) assert.equal(ngMeterSite("/Transitions/100-percent-Sweep" + r), "/Transitions/100-percent-Sweep");
  assert.equal(ngMeterSite("/Submissions/Kimura/from-Guard"), "/Submissions/Kimura/from-Guard", "a nested name is not a role");
});

test("5. the wall counts the cards deckMastery counts at 1, resident or not, and the page's half owns them", () => {
  const cards = ["a", "b", "c", "d"].map((q) => ({ q }));
  const app = (stage, resident, gone = []) => ({
    flashcards: { decks: { "Americana|Attacker": resident ? { cards, n: 4 } : { n: 4 } } },
    _cardsOf: (d) => d.cards || null, cardStage: (k, c) => (stage[k] || {})[c.q] || 0,
    stage, _gradeGone: (k, qh) => gone.includes(qh),
  });
  const half = { ty: "submissions", t: "Americana", role: "attacker" };
  const st = { "Americana|Attacker": { a: 3, b: 4, c: 2 } };
  assert.deepEqual(ngMeterCards(app(st, true), half), [2, 4], "resident: stage 3 or more, of the deck's cards");
  assert.deepEqual(ngMeterCards(app(st, false), half), [2, 4], "unhydrated: the same, from the stored grades and the manifest's n");
  assert.deepEqual(ngMeterCards(app({ "Americana|Attacker": { a: 3, b: 4, c: 3, d: 3 } }, false, ["d"]), half), [3, 4], "a grade marked gone is not counted");
  assert.deepEqual(ngMeterCards(app({ "Americana|Attacker": { a: 3, b: 3, c: 3, d: 3, old: 3 } }, false), half), [4, 4], "a stale grade beyond n never counts past n");
  assert.equal(ngMeterCards(app(st, true), { ...half, role: "defender" }), null, "a defender twin has no deck of its own");
  assert.equal(ngMeterCards({ ...app(st, true), rsAllowsIdx: () => false }, half), null, "a half the ruleset masks shows no count (as `_answered` reads it)");
  // the half a page names: a position's seat, a technique's attacker (its Defender twin reads it)
  const nodes = [{ idx: 0, ty: "positions", role: "top", pi: 1 }, { idx: 1, ty: "positions", role: "bottom", pi: 0 }, { idx: 2, ty: "transitions", role: "attacker", pi: 3 }, { idx: 3, ty: "transitions", role: "defender", pi: 2 }];
  const a = { nodes, _seatMember: (i, r) => (r && nodes[i].role !== r ? nodes[i].pi : i) };
  assert.equal(ngMeterHalf(a, { idx: 0, role: "bottom" }), nodes[1]);
  assert.equal(ngMeterHalf(a, { idx: 0, role: "top" }), nodes[0]);
  assert.equal(ngMeterHalf(a, { idx: 3, role: "top" }), nodes[2], "a Defender page reads its Attacker half");
  assert.equal(ngMeterHalf(a, { idx: 2, role: "bottom" }), nodes[2]);
  assert.equal(ngMeterHalf(a, { idx: -1 }), null);
  // a counted site gives its credit back when EITHER half is mastered (ruling 2); a Defender twin is never `_answered`
  const at = (answered) => ({ nodes, _nodeAndRoleForPath: (p) => ({ idx: { "/Positions/Mount": 0, "/Transitions/Sweep": 2 }[p] ?? -1 }), _answered: (n) => answered.includes(n.idx) });
  assert.equal(ngMeterMastered(at([]), "/Positions/Mount"), false);
  assert.equal(ngMeterMastered(at([0]), "/Positions/Mount"), true, "its Top half mastered");
  assert.equal(ngMeterMastered(at([1]), "/Positions/Mount"), true, "its Bottom half mastered");
  assert.equal(ngMeterMastered(at([2]), "/Transitions/Sweep"), true, "a technique's Attacker");
  assert.equal(ngMeterMastered(at([0, 1, 2, 3]), "/Positions/Nowhere"), false, "a site the graph cannot resolve keeps its credit");
  // THE ONE COUNT RULE (P9): the wall decision and the count both ask it, so a site that adds nothing is never walled
  for (const [answered, site, counts] of [[[], "/Positions/Mount", true], [[1], "/Positions/Mount", false], [[0], "/Positions/Mount", false], [[2], "/Transitions/Sweep", false], [[], "/Positions/Nowhere", true]])
    assert.equal(ngMeterCounts(at(answered), site), counts, site + " with " + JSON.stringify(answered) + " answered");
});

// ── 6. the real class and owner host against a fake cloud (tests/flow_device_per_browser.test.mjs's harness) ─────────────
const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const SOURCE = [
  knowledgeSource,
  strip(rd("neural/src/gameplan-debt.src.js")),
  strip(rd("neural/src/progress-owner.src.js")),
  strip(rd("neural/src/lists-codec.src.js")),
  strip(rd("neural/src/lists.src.js")),
  rd("neural/src/challenge-definitions.src.js"),
  rd("neural/src/challenge-engine.src.js"),
  rd("neural/src/app.src.jsx"),
  rd("neural/src/challenge-ui.src.js"),
  strip(rd("neural/src/flow.src.js")),
].join("\n");
const C = new Function("DCLogic", "React", SOURCE + "\nreturn { Component, ngProgressCreateHost };")(class DCLogic {}, { createRef: () => ({ current: null }) });
globalThis.window = globalThis.window || {};
globalThis.window.__NG_EPOCH_DAY__ = day(2026, 12, 15);
const clone = (x) => JSON.parse(JSON.stringify(x));
function device(cloud, meter) {
  const mem = memory({ bjj_meter: meter });
  let current = null, identity = null;
  const facade = { resolveNeuralUser: async () => identity, neuralSyncVersion: 2, isAuthenticated: () => true,
    pullNeural: async (id) => ({ userId: id, blob: cloud.has(id) ? clone(cloud.get(id)) : null }),
    pushNeural: async (b, id) => { cloud.set(id, clone(b)); return true; } };
  const host = C.ngProgressCreateHost({ storage: mem, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(b) {
    const inst = new C.Component({}); current = inst; host.bind(inst, b);
    inst._publishKnowledge = () => {}; inst._applyLayers = () => {}; inst._refreshChallengeEvidence = () => {}; inst.updateAccountUI = () => {};
    inst.track = () => {}; inst.fx = () => {}; inst._announceArrival = () => {};
    inst._auth = () => facade; inst.isTest = () => true; inst._pushCloud = () => {};
    inst.destroy = () => { if (inst.__ngDestroyed) return; inst.__ngDestroyed = true; inst._authDisposed = true; inst._invalidateCloudSync(); };
    inst._loadProgress();
  } });
  const get = () => current;
  // THE DEVICE'S STORAGE IS ALSO THE PAGE'S `localStorage` while this device acts (one device at a time, every step awaited),
  // so any code on a sync path that reached for the key through the global would find it here and carry it to the cloud
  const on = (fn) => async (...args) => { globalThis.localStorage = mem; return fn(...args); };
  const push = on(async () => {
    const a = get(), real = globalThis.setTimeout; let fn = null;
    globalThis.setTimeout = (f) => { fn = f; return 0; };
    try { C.Component.prototype._pushCloud.call(a); } finally { globalThis.setTimeout = real; }
    if (fn) await fn();
  });
  return {
    mem, get, push, boot: on(() => host.bootstrap()), pull: on(() => get()._pullAndMerge()), save: on(() => get()._saveProgress()),
    signIn: on(async (id) => { identity = { id, email: "player@example.com" }; get()._applyUser(identity); const a = get(); a._applyUser(identity); await a._pullAndMerge(); return get(); }),
    signOut: on(() => { identity = null; get()._clearAuthUser(); return get(); }),
  };
}

test("6. the count never syncs: two devices of one account keep their own months through sign-in, push, pull and sign-out", async () => {
  const X = JSON.stringify({ m: "2026-12", p: ["/Positions/Mount", "/Submissions/Americana"] });
  const Y = JSON.stringify({ m: "2026-12", p: ["/Transitions/100-percent-Sweep"] });
  for (const first of ["x", "y"]) {
    const cloud = new Map([["A", { v: 2, prep: { "Mount|Top": 2 }, settings: { dailyGoal: 20 }, settingsAt: { dailyGoal: 1762000000000 }, updatedAt: 1762000000000 }]]);
    const dev = { x: device(cloud, X), y: device(cloud, Y) };
    await dev.x.boot(); await dev.y.boot();
    for (const d of first === "x" ? ["x", "y"] : ["y", "x"]) await dev[d].signIn("A");
    for (const d of first === "x" ? ["x", "y", "x", "y"] : ["y", "x", "y", "x"]) { dev[d].get().prep["Side Control|Top"] = 1 + (dev[d].get().prep["Side Control|Top"] || 0); await dev[d].save(); await dev[d].push(); await dev[d].pull(); }
    const sent = JSON.stringify(cloud.get("A"));
    assert.ok(/Side Control\|Top/.test(sent), first + " first: premise, the devices' progress reached the cloud");
    assert.ok(!/meter/i.test(sent), first + " first: the cloud never names the meter");
    for (const page of ["/Positions/Mount", "/Submissions/Americana", "/Transitions/100-percent-Sweep"]) assert.ok(!sent.includes(page), first + " first: the cloud never carries a counted page (" + page + ")");
    for (const d of ["x", "y"]) {
      await dev[d].signOut();
      assert.equal(dev[d].mem.getItem("bjj_meter"), d === "x" ? X : Y, first + " first: device " + d + "'s month is its own, byte for byte");
      for (const [k, v] of dev[d].mem.rows) if (k !== "bjj_meter") assert.ok(!/meter/i.test(k + v), first + " first: device " + d + "'s " + k + " never names the meter");
    }
  }
});

test("7. the key is named in one module only", () => {
  const dir = new URL("../neural/src/", import.meta.url);
  const files = readdirSync(dir).filter((f) => /\.(src\.jsx?|css)$/.test(f)), text = (f) => readFileSync(new URL(f, dir), "utf8");
  assert.deepEqual(files.filter((f) => /bjj_meter/.test(text(f))), ["meter.src.js"], "only the meter module spells the key");
  assert.deepEqual(files.filter((f) => /NG_METER_KEY/.test(text(f))), ["meter.src.js"], "and only the meter module reads or writes it, by its own functions");
});

// 8. A ROLL START THE PLAYER CHOSE IS A CHOSEN PAGE; ONE THE APP CHOSE IS FREE (the re-check of PR #479, N2, and the last
// look's P11, ruled). The meter's start mark is set in `enterLand` when `first` and not `arriving`, so this pins which starts
// reach it. The survey, read whole on 1 Dec 2026: `enterLand(true...)` is called in exactly two functions.
//   PLAYER'S, counted: `rollFromPosition` calls `enterLand(true)`; its callers: Last rolls' per-state play,
//     the history's Roll from, a capstone seat, playFrom (Explore's Play from), stageRollAt (a map tap, a list or reference row,
//     a share link's row), the URL seed, a reading arrival (the reader; Back and Forward come through it since v1.430.14, and are
//     the player's as before).
//   APP'S, free: `startRoll` calls `enterLand(true, true)`; its 4 callers: Restart (a study's new roll), the restart after a
//     roll ends, the restart when no move is left, the front door's first roll; its place is the app's ("Where the roll starts").
// A new start, or a new caller of either, changes a count below: read it, and say in its comment which kind it is.
test("8. which roll starts are chosen: rollFromPosition's (the player's) mark, startRoll's (the app's) do not; their callers counted", () => {
  const app = rd("neural/src/app.src.jsx");
  const span = (name) => { const i = app.indexOf("\n  " + name + "("); return [i, app.indexOf("\n  }\n", i)]; };
  const firsts = [...app.matchAll(/this\.(enterLand\(true\b[^)]*\))/g)].map((m) => [m.index, m[1]]);
  assert.deepEqual(firsts.map((f) => f[1]), ["enterLand(true)", "enterLand(true, true)"], "two start landings: the player's, then the app's arriving one");
  for (const [[at], name] of [[firsts[0], "rollFromPosition"], [firsts[1], "startRoll"]]) {
    const [i, j] = span(name);
    assert.ok(at > i && at < j, "the start landing is " + name + "'s");
  }
  const [i, j] = span("enterLand");
  assert.match(app.slice(i, j), /this\._meterPick = first && !arriving \? \(this\._stagedTech \? this\._stagedTech\.idx : this\.currentPos\) : null;/, "enterLand marks a player's start, and nothing else");
  const callers = (name) => (app.match(new RegExp("[.]" + name + "\\(", "g")) || []).length;
  // (seven until v1.422.0: the intro's hand-over to an address, which no address reached any more, is gone)
  // (six until v1.430.14: a step of Back or Forward seated the player by itself; it opens the page now, whose arrival is the reader's)
  assert.equal(callers("rollFromPosition"), 5, "rollFromPosition's callers in the app (the reader's arrival is the sixth)");
  // (the fifth, v1.425.4: `_leaveGoneSeat`, a switch of the ruleset on a seat the new one does not have; the place is the app's)
  assert.equal(callers("startRoll"), 5, "startRoll's callers");
  assert.equal((rd("neural/src/reader.src.js").match(/[.]rollFromPosition\(/g) || []).length, 1, "the reader's one arrival");
});

test("9. the wall's events: two names, the action slot and the self-host line named, five properties and nothing of the page", () => {
  assert.equal(NG_WALL_SHOWN, "neural_wall_shown");
  assert.equal(NG_WALL_ACTION, "neural_wall_action");
  assert.equal(NG_WALL_ACTIONS[NG_METER.action], "keep_playing", "the wall's action slot has its event name");
  // WALL2: the self-host line is its own action, and both walls carry the same line (the edge cannot import this module)
  assert.equal(NG_WALL_ACTIONS.host, "self_host");
  assert.deepEqual(Object.values(NG_WALL_ACTIONS).sort(), ["keep_playing", "self_host"], "every named action, and no other");
  assert.deepEqual(WALL_HOST, NG_WALL_HOST, "the edge's self-host line is the app's");
  assert.equal(new URL(NG_WALL_HOST.href).href, "https://github.com/diogoseca/bjjgraph", "the repository's own page");
  const auth = (v) => ({ isAuthenticated: () => v });
  assert.deepEqual(ngWallProps("app", "/Positions/Mount/Top", 30, 30, auth(false)),
    { surface: "app", signed_in: false, section: "Positions", used: 30, limit: 30 });
  assert.deepEqual(ngWallProps("page", "/Transitions/100-percent-Sweep/Defender", 91, 90, auth(true)),
    { surface: "page", signed_in: true, section: "Transitions", used: 91, limit: 90 });
  assert.equal(ngWallProps("page", "/Submissions/Americana", 0, 30, auth(true)).section, "Submissions");
  for (const a of [null, undefined, {}, { isAuthenticated: () => { throw new Error("storage") } }]) {
    assert.equal(ngWallProps("app", "/Positions/Mount", 30, 30, a).signed_in, false, "no façade, or one that throws, reads as signed out");
  }
  for (const bad of ["30", -1, 1.5, NaN, null, undefined]) {
    const p = ngWallProps("page", "/Positions/Mount", bad, bad, auth(false));
    assert.deepEqual([p.used, p.limit], [null, null], `${String(bad)} is not a count`);
  }
  assert.deepEqual(Object.keys(ngWallProps("app", "/Positions/Mount", 30, 30, auth(true))).sort(), ["limit", "section", "signed_in", "surface", "used"],
    "five properties: no page text, no address, no account id");
});
