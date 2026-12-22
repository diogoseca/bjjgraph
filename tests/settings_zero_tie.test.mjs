// TWO STAMPS OF EXACTLY 0 (v1.414.1, SIGNIN-TIE; the reader of PR 574 and of PR 573). Since v1.414.0 a brand-new account takes
// the settings its guest chose, each stamped 0 (`ngProgressGuestChoices`, progress-owner.src.js). Two devices that each give a
// different guest's choice to one new account, the second before the first device's first successful push, hold one key at
// two zeros with two values. The per-key settings merge (`_mergeProgressFields`, app.src.jsx) kept the LOCAL value on that tie,
// so each device kept its own for good and every pull pushed again, spaced by the heal backoff but never ended.
// ROUND 1 took the cloud's value there. It settled one tab per device, but THE SAME MERGE RUNS BETWEEN TWO TABS OF ONE BROWSER
// with the browser's stored copy on the cloud's side (`mergeExternal`, `semanticMerge(live, saved.blob)`), so a browser with two
// tabs open took its own stored value over the one a tab had just pulled, and pushed it: two such browsers stayed apart for good,
// the same trace as dev (the reader's F1). A rule that names a side cannot settle when the sides swap.
// THE RULE (round 2): at two stored stamps of exactly 0 with different values, a fixed order on the two values decides, whichever
// side each is on, so merge(a, b) and merge(b, a) end on one value. Nothing else moves: a real stamp against anything, a MISSING
// stamp on either side (the fall-back to the blob's own time, even when that time is itself missing and reads as 0), a `mod:` key
// (its own tie rule, `ngModTieTakes`, also at two zeros), and equal values all come out exactly as before.
// The multi-tab cases run the real app class and the real progress host: several tabs of one browser are several hosts on ONE
// storage, so the cross-tab merge is the real one; the fake cloud holds something and gives back what it holds with its objects'
// keys reordered as the database's JSONB does (by length, then by bytes); the clock is mocked, so the heal backoff's waits pass:
//   1. the reader's PT, in 8 orders (which device signs in first, which pulls first, which guest chose which value): one value per
//      key on both devices and in the cloud within two pulls each, then quiet, and the SAME value in every order;
//   2. the reader's PF, both ways round (the device whose pushes fail holds 50, or 35): one value per key, quiet, the same both ways;
//   3. the account's own choice, stamped by the setter, beats a 0 on every device, whether the other device pulls before or after
//      that choice's push lands;
//   4. a missing stamp against a 0, both ways round, the blob's own time present or missing: today's result exactly;
//   5. a `mod:` key at two zeros, both value orders and equal values: today's result exactly (`ngModTieTakes`);
//   6. a fuzz of the merge over random pairs of records (real, missing and zero stamps; the blob's time present, 0 or missing;
//      plain and `mod:` keys; repeated values): against dev's rule, transcribed below and proven against dev's source, 0 differences
//      where two zeros do not meet; where they meet with different values, the same value with the two records' sides swapped;
//   7. symmetry itself, on values of every type a setting can hold, objects presented in more than one key order: merge(a, b) and
//      merge(b, a) end on one value, and three values end on one value in every order of merging;
//   8. tabs: the reader's 2x2 (two browsers, two tabs each), PTT (two tabs and one device) and 1x1x1 (three devices), every way
//      round: one value on every tab, in every stored copy and in the cloud, no push in the last 10 of 40 rounds 4 simulated
//      minutes apart, and the same value however the choices were dealt;
//   9. an order fuzz over two browsers of two tabs and one device: pulls and pushes that land late, failed pushes, the account's
//      writes between a pull and its push, clock jumps: every seed converges and goes quiet, and every seed with the account's own
//      choice of the tied key ends on it;
//  10. THE ORDER ITSELF (round 3, the reader's N1): code-unit order on the canonical text, never a locale's. Symmetry cannot pin
//      it, since a locale's comparison is symmetric too within one locale, and would part two devices of different locales:
//      two zeros holding "B" and "a" end on "B" (the code-unit least) on every tab, stored copy and the cloud, from either side;
//  11. two strings a locale calls equal and code units do not (é precomposed, and e with a combining accent): one value
//      everywhere, and the pushes end.
// RED ON ROUND 1 (30280a6d8, the cloud's value at two zeros): 1, 2, 6, 7, all three of 8, and 9; 3, 4 and 5 green there (they pin
// what must not move). Test 9 needed the swapped deal: on round 1 every seed settles and goes quiet, but on the value its deal
// put on the side that wins (seed 5740002 ends 35 one way and 50 the other), as the reader's own order fuzz also passed on round 1.
// MUTANTS (22 Dec 2026, 12, each against this green file through scratch replacements of the source; none survived):
//   the side decides again (the cloud's value, round 1)              → 1, 2, 6, 7, 8 (all three), 9
//   the local value kept (dev's merge)                               → 1, 2, 6, 7, 8 (all three), 9
//   the order not total (`String`: 1 equals "1", every object equal) → 7, 8 1x1x1, 9
//   the order moves with key order (plain JSON.stringify)            → 7, 9
//   the shared text keeps key order (the sort gone from `ngProgressCanon`, which the cloud key also uses) → 1, 2, 7, 8 (all), 9
//   the modifiers' order for plain keys (`ngModTieTakes`)            → 7, 9
//   the rule fires on a computed 0 (`ct === 0`)                      → 4, 6
//   the rule fires for a `mod:` key                                  → 5 (on a damaged value only: see 5)
//   two equal REAL stamps decided by the order too                   → 4, 6
//   a 0 on the local side alone / on the cloud side alone            → 4, 6 (each)
//   the taken value stamped with the clock, not 0                    → 5, 6, 7, 8 1x1x1, 9
// ROUND 3 (the reader's N1), a 13th: a locale's order (`localeCompare` on the two canonical texts) passed all of 1-9 above, being
// symmetric within one locale; cases 10 and 11 were added for it, green on bb8c0730e, and it goes red at  → 10, 11
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";

const rd = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const strip = (t) => t.replace(/^export (function|const|let|var|class) /gm, "$1 ");
const SOURCE = [knowledgeSource, strip(rd("neural/src/gameplan-debt.src.js")), strip(rd("neural/src/progress-owner.src.js")), strip(rd("neural/src/lists-codec.src.js")),
  strip(rd("neural/src/lists.src.js")), rd("neural/src/challenge-definitions.src.js"), rd("neural/src/challenge-engine.src.js"), rd("neural/src/app.src.jsx"),
  rd("neural/src/challenge-ui.src.js"), strip(rd("neural/src/flow.src.js"))].join("\n");
const M = new Function("DCLogic", "React", SOURCE + "\nreturn { Component, ngProgressCreateHost, ngProgressOwner, ngModTieTakes };")(class DCLogic {}, { createRef: () => ({ current: null }) });

globalThis.window = globalThis.window || {};
globalThis.window.__NG_EPOCH_DAY__ = 20402;
const ACC = M.ngProgressOwner("A");
const clone = (x) => JSON.parse(JSON.stringify(x));
const lcg = (seed) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) / (1 << 24);
const memory = () => { const rows = new Map(); return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)) }; };
// the database's JSONB: an object comes back with its keys by length, then by their bytes, at every depth
const jsonb = (v) => Array.isArray(v) ? v.map(jsonb) : v && typeof v === "object"
  ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)).map((k) => [k, jsonb(v[k])])) : v;
// one value, one text, whatever order its keys come in (the test's own, for equality only; the order the app uses is not copied)
const canon = (v) => v === undefined ? "-" : Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
  : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v);

/** a tab: the app class and a progress host on `mem` (one browser's storage, shared by its tabs), the shared cloud (user id -> blob).
 *  `fail`: its pushes return false; `lat`: a delay (ms) for its pulls and pushes, each reading or copying at the call */
function tab(cloud, mem = memory()) {
  let current, identity = null;
  const me = { mem, fail: false, lat: null, attempts: 0, pushes: 0 };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const facade = { resolveNeuralUser: async () => identity, neuralSyncVersion: 2, isAuthenticated: () => true,
    pullNeural: async (id) => { const snap = cloud.has(id) ? clone(cloud.get(id)) : null; if (me.lat) await sleep(me.lat()); return { userId: id, blob: snap }; },
    pushNeural: async (b, id) => { me.attempts++; const copy = jsonb(clone(b)), fail = me.fail; if (me.lat) await sleep(me.lat()); if (fail) return false; me.pushes++; cloud.set(id, copy); return true; } };
  const host = M.ngProgressCreateHost({ storage: mem, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(b) {
    const inst = new M.Component({}); current = inst; host.bind(inst, b);
    for (const k of ["_publishKnowledge", "_applyLayers", "_refreshChallengeEvidence", "updateAccountUI", "track", "fx", "_announceArrival"]) inst[k] = () => {};
    inst._auth = () => facade; inst.isTest = () => true;
    inst.destroy = () => { if (inst.__ngDestroyed) return; inst.__ngDestroyed = true; inst._authDisposed = true; inst._invalidateCloudSync(); };
    inst._loadProgress();
  } });
  // a verified sign-in in the real order (`_initAuth`): the guest's instance switches, the account's applies the user and pulls
  const signIn = async (id) => { identity = { id, email: "player@example.com" }; current._applyUser(identity); const a = current; a._applyUser(identity); await a._pullAndMerge(); return current; };
  return Object.assign(me, { host, facade, get: () => current, signIn, boot: () => host.bootstrap(), stored: () => (host.store.read(ACC).blob || {}).settings || {} });
}
/** the mocked clock: setTimeout and Date; `advance` runs every timer and promise on the way, `jump` fires a long gap at once */
function clock(t) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1797000000000 });
  const T = t.mock.timers;
  const flush = async () => { for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r)); };
  const advance = async (ms) => { for (let left = ms; left > 0; left -= 25) { T.tick(Math.min(25, left)); await flush(); } };
  const settle = async (p) => { let done = false; p.then(() => (done = true), () => (done = true)); for (let i = 0; !done && i < 400; i++) await advance(25); assert.ok(done, "settled within 10 simulated seconds"); return p; };
  const jump = async (ms) => { await advance(1500); T.tick(ms); await flush(); await advance(1500); };
  return { advance, settle, jump };
}
/** each browser's guest (its first tab) makes `choices[i]`, its other tabs open; then every tab signs in to "A". `fail`: no push
 *  lands until every tab has joined (the reader's premise) */
async function join(c, browsers, choices, fail = true) {
  const all = browsers.flat();
  for (const x of all) x.fail = fail;
  for (const [i, tabs] of browsers.entries()) {
    await c.settle(tabs[0].boot()); const g = tabs[0].get();
    for (const [k, v] of Object.entries(choices[i])) g.set(k, v);
    g._flushSave(); await c.advance(2);
    for (const x of tabs.slice(1)) await c.settle(x.boot());
  }
  for (const x of all) await c.settle(x.signIn("A"));
  for (const [i, tabs] of browsers.entries()) for (const x of tabs) for (const k of Object.keys(choices[i]))
    assert.deepEqual([canon(x.get().settings[k]), x.get()._settingsAt[k]], [canon(choices[i][k]), 0], "premise: each tab holds its guest's choice at 0");
  await c.advance(2000);
  for (const x of all) x.fail = false;
}
const attempts = (tabs) => tabs.reduce((n, x) => n + x.attempts, 0);
/** `n` rounds: every tab pulls in turn, then `gap` simulated minutes pass; returns the push attempts of each round */
async function rounds(c, tabs, n, gap = 4) {
  const per = [];
  for (let q = 0; q < n; q++) {
    const a0 = attempts(tabs);
    for (const x of tabs) { await c.settle(x.get()._pullAndMerge()); await c.advance(900); }
    await c.jump(gap * 60000);
    per.push(attempts(tabs) - a0);
  }
  return per;
}
/** what every tab, every browser's stored copy and the cloud hold for `k`, as one text each */
const everywhere = (cloud, tabs, k) => ({ cloud: canon(cloud.get("A")?.settings?.[k]), tabs: tabs.map((x) => canon(x.get().settings[k])),
  copies: [...new Set(tabs.map((x) => x.mem))].map((m) => canon(tabs.find((x) => x.mem === m).stored()[k])) });
const one = (e) => new Set([e.cloud, ...e.tabs, ...e.copies]).size === 1;

test("1. the reader's PT, in 8 orders: one value per key everywhere within two pulls each, then quiet; the same value in every order", async (t) => {
  const finals = new Map();
  for (const firstIn of [0, 1]) for (const firstPull of [0, 1]) for (const swap of [false, true]) {
    const c = clock(t), cloud = new Map(), d = [tab(cloud), tab(cloud)];
    const choices = [{ dailyGoal: swap ? 50 : 35, sound: "off" }, { dailyGoal: swap ? 35 : 50, cardNumbers: "off" }];
    for (const i of [firstIn, 1 - firstIn]) { await c.settle(d[i].boot()); const g = d[i].get(); for (const [k, v] of Object.entries(choices[i])) g.set(k, v); g._flushSave(); }
    for (const i of [firstIn, 1 - firstIn]) await c.settle(d[i].signIn("A"));   // both pulls find nothing: neither push has landed
    await c.advance(1200);
    assert.ok(cloud.has("A") && d[0].get()._settingsAt.dailyGoal === 0 && d[1].get()._settingsAt.dailyGoal === 0, "premise: both at 0, the cloud holds one");
    const order = [d[firstPull], d[1 - firstPull]], what = "signs in " + firstIn + ", pulls " + firstPull + (swap ? ", swapped" : "");
    await rounds(c, order, 2, 1);
    const late = await rounds(c, order, 4, 4);
    for (const k of ["dailyGoal", "sound", "cardNumbers"]) assert.ok(one(everywhere(cloud, d, k)), what + ": one value for " + k + ": " + JSON.stringify(everywhere(cloud, d, k)));
    assert.deepEqual(late, [0, 0, 0, 0], what + ": quiet");
    assert.deepEqual([cloud.get("A").settings.sound, cloud.get("A").settings.cardNumbers], ["off", "off"], what + ": a key only one guest chose reaches both");
    finals.set(what, canon(cloud.get("A").settings.dailyGoal));
    t.mock.timers.reset();
  }
  assert.equal(new Set(finals.values()).size, 1, "the same value whichever device signs in first, pulls first, or chose which: " + JSON.stringify([...finals]));
});

test("2. the reader's PF, both ways round: the first device's pushes fail, the second's choices join, the first recovers: one value per key, quiet, the same both ways", async (t) => {
  const finals = [];
  for (const [failing, other] of [[50, 35], [35, 50]]) {
    const c = clock(t), cloud = new Map(), one1 = tab(cloud), two = tab(cloud);
    await c.settle(one1.boot()); one1.get().set("dailyGoal", failing); one1.get()._flushSave();
    one1.fail = true;   // device 1 cannot push after its pull
    await c.settle(one1.signIn("A")); await c.advance(900);
    assert.equal(cloud.has("A"), false, "premise: the cloud has no row");
    await c.settle(two.boot()); two.get().set("dailyGoal", other); two.get().set("sound", "off"); two.get()._flushSave();
    await c.settle(two.signIn("A")); await c.advance(900);
    assert.deepEqual([cloud.get("A").settings.dailyGoal, one1.get()._settingsAt.dailyGoal, two.get()._settingsAt.dailyGoal], [other, 0, 0], "premise: device 2's choices are in the cloud, both at 0");
    one1.fail = false;   // device 1 recovers
    await rounds(c, [one1, two], 2, 1);
    const late = await rounds(c, [one1, two], 4, 6);
    for (const k of ["dailyGoal", "sound"]) assert.ok(one(everywhere(cloud, [one1, two], k)), failing + "/" + other + ": one value for " + k);
    assert.deepEqual(late, [0, 0, 0, 0], failing + "/" + other + ": quiet");
    finals.push(canon(cloud.get("A").settings.dailyGoal));
    t.mock.timers.reset();
  }
  assert.equal(finals[0], finals[1], "the same value whichever device's pushes failed: " + finals);
});

for (const order of ["the other device pulls after the push lands", "the other device pulls before it lands"]) test("3. the account's own choice beats a 0 on every device: " + order, async (t) => {
  const c = clock(t), cloud = new Map(), d = [tab(cloud), tab(cloud)];
  await join(c, [[d[0]], [d[1]]], [{ dailyGoal: 35 }, { dailyGoal: 50 }]);
  d[0].get().set("dailyGoal", 10);   // the account's own choice, stamped by the setter, on device 1
  if (order === "the other device pulls after the push lands") { await c.advance(700); await c.settle(d[1].get()._pullAndMerge()); await c.advance(700); }
  else { await c.settle(d[1].get()._pullAndMerge()); await c.advance(1400); }
  await rounds(c, [d[0], d[1]], 3, 4);
  const e = everywhere(cloud, d, "dailyGoal");
  assert.ok(one(e) && e.cloud === "10", JSON.stringify(e));
  assert.ok(cloud.get("A").settingsAt.dailyGoal > 0 && d[1].get()._settingsAt.dailyGoal === cloud.get("A").settingsAt.dailyGoal, "under the account's own stamp");
});

// ── the merge alone, on two records (`_mergeProgressBlobs`: the merge on a staged instance, as the pull and the tabs use it) ──
const staged = tab(new Map()); await staged.boot(); const inst = staged.get();
const blob = (settings, settingsAt, updatedAt) => { const b = { v: 2, settings }; if (settingsAt) b.settingsAt = settingsAt; if (updatedAt !== undefined) b.updatedAt = updatedAt; return b; };
const merge = (local, cloud) => { const m = inst._mergeProgressBlobs(local, cloud); return { settings: m.settings || {}, settingsAt: m.settingsAt || {} }; };
// DEV'S RULE (df6005b70, app.src.jsx `_mergeProgressFields`), transcribed: the cloud's value when the key is missing locally, when
// its stamp is later, or, on a `mod:` key, at an equal stamp when `ngModTieTakes` says so. A missing stamp falls back to its
// blob's own time, and a missing time reads as 0. Proven to be dev's by test 6 run against dev's source (its header, below).
function devRule(local, cloud) {
  const settings = { ...(local.settings || {}) }, at = { ...(local.settingsAt || {}) };
  const cAt = cloud.settingsAt || {}, lAt = local.settingsAt || {}, cBlob = cloud.updatedAt || 0, localAt = local.updatedAt || 0;
  for (const k in cloud.settings || {}) {
    const ct = cAt[k] != null ? cAt[k] : cBlob, lt = lAt[k] != null ? lAt[k] : localAt;
    if (!(k in settings) || ct > lt || (ct === lt && k.startsWith("mod:") && M.ngModTieTakes(settings[k], cloud.settings[k]))) { settings[k] = cloud.settings[k]; at[k] = ct; }
  }
  return { settings, settingsAt: at };
}

test("4. a missing stamp against a 0, both ways round, the blob's own time present or missing: today's result exactly", () => {
  const cases = [
    ["the cloud's stamp missing, its time present", blob({ dailyGoal: 35 }, { dailyGoal: 0 }, 9), blob({ dailyGoal: 50 }, {}, 7), 50],
    ["the cloud's stamp missing, its time missing (reads as 0)", blob({ dailyGoal: 35 }, { dailyGoal: 0 }, 9), blob({ dailyGoal: 50 }, {}), 35],
    ["the cloud's stamp missing, its time 0", blob({ dailyGoal: 35 }, { dailyGoal: 0 }, 9), blob({ dailyGoal: 50 }, {}, 0), 35],
    ["the local stamp missing, its time present", blob({ dailyGoal: 35 }, {}, 9), blob({ dailyGoal: 50 }, { dailyGoal: 0 }, 7), 35],
    ["the local stamp missing, its time missing (reads as 0)", blob({ dailyGoal: 35 }, {}), blob({ dailyGoal: 50 }, { dailyGoal: 0 }, 7), 35],
    ["the local stamp missing, its time 0", blob({ dailyGoal: 35 }, {}, 0), blob({ dailyGoal: 50 }, { dailyGoal: 0 }, 7), 35],
    ["the cloud's stamp missing, its time missing, the local value the smaller", blob({ dailyGoal: 50 }, { dailyGoal: 0 }, 9), blob({ dailyGoal: 35 }, {}), 50],
    ["the local stamp missing, its time missing, the local value the larger", blob({ dailyGoal: 50 }, {}), blob({ dailyGoal: 35 }, { dailyGoal: 0 }, 7), 50],
  ];
  for (const [what, local, cloud, value] of cases) {
    const got = merge(local, cloud);
    assert.deepEqual(got, devRule(local, cloud), what + ": today's result");
    assert.equal(got.settings.dailyGoal, value, what);
  }
});

// On a well-formed modifier value (0, or a row: an array) the order at the plain keys' tie and `ngModTieTakes` agree, so a `mod:`
// key decided by the plain keys' order shows only on a DAMAGED value, which the modifiers' read takes as a removal (`ngModsRead`):
// a string, a negative number, an object. Those are here too.
test("5. a `mod:` key at two zeros: its own tie rule decides, as today, in both value orders, at equal values, and on damaged values", () => {
  const ROW_A = [60, 1, "S", 5], ROW_B = [40, 0, "T", 3], K = "mod:Kimura";
  for (const [l, c] of [[ROW_A, ROW_B], [ROW_B, ROW_A], [ROW_A, 0], [0, ROW_A], [ROW_A, ROW_A],
    ["x", 0], [0, "x"], [-1, 0], [0, -1], [{ b: 1, a: 2 }, ROW_A], [ROW_A, { b: 1, a: 2 }], [{ b: 1, a: 2 }, { a: 1, c: 0 }]]) {
    const local = blob({ [K]: l }, { [K]: 0 }, 9), cloud = blob({ [K]: c }, { [K]: 0 }, 7), got = merge(local, cloud);
    assert.deepEqual(got, devRule(local, cloud), JSON.stringify([l, c]) + ": today's result");
    assert.deepEqual(got.settings[K], M.ngModTieTakes(l, c) ? c : l, JSON.stringify([l, c]) + ": `ngModTieTakes` decides");
  }
});

test("6. the fuzz: against dev's rule, 0 differences where two zeros do not meet; where they meet with different values, one value whichever side each is on", (t) => {
  const rnd = lcg(20261222), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const KS = ["dailyGoal", "sound", "mod:Kimura", "mod:Armbar"], VALUES = { dailyGoal: [20, 35, 50], sound: ["on", "off"], "mod:Kimura": [0, [60, 1, "S", 5], [40, 0, "T", 3]], "mod:Armbar": [0, [55, 1, "S", 2]] };
  const STAMPS = [undefined, undefined, 0, 0, 1, 2, 3, 1797000000000], TIMES = [undefined, 0, 1, 2, 1797000000000];
  const side = () => { const s = {}, at = {}; for (const k of KS) if (rnd() < 0.75) { s[k] = pick(VALUES[k]); const t = pick(STAMPS); if (t !== undefined) at[k] = t; } return blob(s, at, pick(TIMES)); };
  let pairs = 0, keysNoTie = 0, ties = 0, tiesEqual = 0, off = 0, offTies = 0;
  for (let i = 0; i < 10000; i++) {
    const local = side(), cloud = side(), got = merge(local, cloud), back = merge(cloud, local), want = devRule(local, cloud);
    pairs++;
    for (const k of KS) {
      if (!(k in cloud.settings)) continue;
      const meet = !k.startsWith("mod:") && k in local.settings && local.settingsAt[k] === 0 && cloud.settingsAt[k] === 0;
      const differ = meet && canon(local.settings[k]) !== canon(cloud.settings[k]);
      if (differ) {
        ties++;
        const v = canon(got.settings[k]);
        if (v !== canon(back.settings[k]) || got.settingsAt[k] !== 0 || back.settingsAt[k] !== 0 || (v !== canon(local.settings[k]) && v !== canon(cloud.settings[k]))) offTies++;
      } else {
        if (meet) tiesEqual++; else keysNoTie++;
        if (JSON.stringify([got.settings[k], got.settingsAt[k]]) !== JSON.stringify([want.settings[k], want.settingsAt[k]])) off++;
      }
    }
    for (const k of KS) if (!(k in cloud.settings) && JSON.stringify([got.settings[k], got.settingsAt[k]]) !== JSON.stringify([want.settings[k], want.settingsAt[k]])) off++;
  }
  // a positive coverage count for every class the rule names, so a fuzz that drew none of them cannot pass
  assert.ok(keysNoTie > 25000 && ties > 300 && tiesEqual > 180, "coverage: " + JSON.stringify({ pairs, keysNoTie, ties, tiesEqual }));
  t.diagnostic(JSON.stringify({ pairs, keysNoTie, ties, tiesEqual, off, offTies }));
  assert.equal(off, 0, "keys where two zeros do not meet (or meet with equal values): differences from dev's rule");
  assert.equal(offTies, 0, "two zeros with different values: one of the two, at 0, the same with the sides swapped");
});

// values of every type a setting can hold; several are one value written in two key orders, and 1, "1", [1] and "[1]" are four
const VALS = [true, false, null, 0, 1, -1, 1.5, 35, 50, 100, "1", "", "on", "off", "[1]", "1,2", [], [1], [1, 2], [2, 1], [null, "a"], {},
  { a: 1, b: 2 }, { b: 2, a: 1 }, { a: 2, b: 1 }, { b: 1, a: 2 }, { a: 3, b: 0 }, { aa: 1, b: 2 }, { b: 2, aa: 1 }, { "10": 1, "9": 2 },
  { x: { d: [1, { f: 1, e: 2 }], c: true } }, { x: { c: true, d: [1, { e: 2, f: 1 }] } }, { x: { c: false, d: [1, { e: 2, f: 1 }] } }];
// a value in another key order, at every depth: reversed, or as the database gives it back
const reversed = (v) => Array.isArray(v) ? v.map(reversed) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).reverse().map((k) => [k, reversed(v[k])])) : v;
const LOOKS = [(v) => v, reversed, jsonb];
const tie = (l, c) => merge(blob({ x: clone(l) }, { x: 0 }, 9), blob({ x: clone(c) }, { x: 0 }, 7));

test("7. symmetry on values of every type, in every key order: merge(a, b) and merge(b, a) end on one value; three values on one, in every order", () => {
  let pairs = 0, distinct = 0;
  for (const a of VALS) for (const b of VALS) for (const la of LOOKS) for (const lb of LOOKS) {
    const ab = tie(la(a), lb(b)), ba = tie(lb(b), la(a)), v = canon(ab.settings.x);
    pairs++;
    assert.equal(v, canon(ba.settings.x), "merge(a, b) and merge(b, a) for " + JSON.stringify([la(a), lb(b)]));
    assert.ok(v === canon(a) || v === canon(b), "one of the two");
    assert.deepEqual([ab.settingsAt.x, ba.settingsAt.x], [0, 0], "still at 0");
    if (canon(a) !== canon(b)) distinct++;
  }
  const rnd = lcg(574), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  let triples = 0;
  for (let i = 0; i < 400; i++) {
    const three = [pick(VALS), pick(VALS), pick(VALS)], seen = new Set();
    for (const [p, q, r] of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      const first = tie(pick(LOOKS)(three[p]), pick(LOOKS)(three[q])).settings.x;
      seen.add(canon(tie(first, pick(LOOKS)(three[r])).settings.x));
      seen.add(canon(tie(pick(LOOKS)(three[r]), first).settings.x));
    }
    assert.equal(seen.size, 1, "three values end on one in every order: " + JSON.stringify(three));
    triples++;
  }
  assert.ok(pairs > 9000 && distinct > 8000 && triples === 400, "coverage: " + JSON.stringify({ pairs, distinct, triples }));
});

// ── tabs: several hosts on one storage, so the cross-tab merge is the real one ──
async function play(t, shape, choices) {
  const c = clock(t), cloud = new Map(), browsers = shape.map((n) => { const m = memory(); return Array.from({ length: n }, () => tab(cloud, m)); }), tabs = browsers.flat();
  await join(c, browsers, choices);
  const per = await rounds(c, tabs, 40, 4);
  const keys = [...new Set(choices.flatMap((x) => Object.keys(x)))], e = Object.fromEntries(keys.map((k) => [k, everywhere(cloud, tabs, k)]));
  const res = { converged: keys.every((k) => one(e[k])), tail: per.slice(-10).reduce((a, b) => a + b, 0), value: e.dailyGoal.cloud, e, per: per.join(",") };
  t.mock.timers.reset();
  return res;
}
const OBJ = [{ b: 1, a: 2 }, { a: 3, b: 0 }];   // one object-valued setting, each browser's in its own key order
for (const [name, shape, values] of [["2x2 (two browsers, two tabs each)", [2, 2], [50, 35]], ["PTT (two tabs of one browser, and one device)", [2, 1], [50, 35]],
  ["1x1x1 (three devices)", [1, 1, 1], [50, 35, 70]]])
test("8. " + name + ", every way round: one value on every tab, in every stored copy and in the cloud; quiet; the same value however the choices were dealt", async (t) => {
  const deals = values.length === 2 ? [[0, 1], [1, 0]] : [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]], finals = new Set();
  for (const deal of deals) {
    const choices = deal.map((i, b) => ({ dailyGoal: values[i], ...(b < 2 ? { tieObj: OBJ[(i + b) % 2] } : {}) }));
    const r = await play(t, shape, choices);
    assert.ok(r.converged, deal + ": one value per key: " + JSON.stringify(r.e));
    assert.equal(r.tail, 0, deal + ": no push in the last 10 of 40 rounds (" + r.per + ")");
    finals.add(r.value);
  }
  assert.equal(finals.size, 1, "the same value however the choices were dealt: " + [...finals]);
});

test("9. the order fuzz: two browsers of two tabs and one device; late pulls and pushes, failures, writes between: every seed converges, goes quiet, keeps the account's own choice, and ends on one value however the guests' choices were dealt", async (t) => {
  // one seed, its guests' choices dealt one way or swapped between the two browsers; the random events are the same both times
  async function run(s, swap) {
    const c = clock(t), rnd = lcg(5740000 + s), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
    const cloud = new Map(), m1 = memory(), m2 = memory(), tabs = [tab(cloud, m1), tab(cloud, m1), tab(cloud, m2), tab(cloud, m2), tab(cloud)];
    const deal = [{ dailyGoal: 50, tieObj: OBJ[0] }, { dailyGoal: 35, tieObj: OBJ[1] }];
    if (swap) deal.reverse();
    await join(c, [tabs.slice(0, 2), tabs.slice(2, 4), [tabs[4]]], [{ ...deal[0], sound: "off" }, deal[1], { dailyGoal: 70, cardNumbers: "off" }]);
    let quiet = false;
    for (const x of tabs) x.lat = () => (quiet ? 0 : Math.floor(rnd() * 600));
    const real = {};
    for (let step = 0; step < 60; step++) {
      const r = rnd(), x = pick(tabs);
      if (r < 0.35) x.get()._pullAndMerge();
      else if (r < 0.5) { const v = pick(["on", "off"]); x.get().set("cardNumbers", v); real.cardNumbers = v; await c.advance(1); }
      else if (r < 0.55 && s % 3 === 0) { const v = pick([10, 15, 25]); x.get().set("dailyGoal", v); real.dailyGoal = v; await c.advance(1); }
      else if (r < 0.65) x.fail = !x.fail;
      else if (r < 0.96) await c.advance(Math.floor(rnd() * 900));
      else await c.jump(60000 * (1 + Math.floor(rnd() * 10)));
    }
    for (const x of tabs) x.fail = false;
    quiet = true;
    await c.advance(3000);
    const per = await rounds(c, tabs, 30, 3), keys = ["dailyGoal", "sound", "cardNumbers", "tieObj"];
    const e = Object.fromEntries(keys.map((k) => [k, everywhere(cloud, tabs, k)]));
    const ok = keys.every((k) => one(e[k])) && per.slice(-6).every((n) => n === 0) && Object.entries(real).every(([k, v]) => e[k].cloud === canon(v));
    t.mock.timers.reset();
    return { ok, real, per: per.join(","), e };
  }
  let pass = 0, own = 0, dealt = 0; const fails = [];
  for (let s = 1; s <= 8; s++) {
    const a = await run(s, false), b = await run(s, true);
    if (a.real.dailyGoal !== undefined) own++;
    const same = a.real.dailyGoal !== undefined || (a.e.dailyGoal.cloud === b.e.dailyGoal.cloud && a.e.tieObj.cloud === b.e.tieObj.cloud);
    if (a.real.dailyGoal === undefined) dealt++;
    if (a.ok && b.ok && same) pass++;
    else fails.push({ seed: 5740000 + s, ok: [a.ok, b.ok], same, ends: [a.e.dailyGoal.cloud, b.e.dailyGoal.cloud, a.e.tieObj.cloud, b.e.tieObj.cloud], per: [a.per, b.per] });
  }
  assert.ok(own >= 2 && dealt >= 5, "coverage: seeds with the account's own choice of the tied key " + own + ", without " + dealt);
  assert.deepEqual(fails, [], pass + " of 8 seeds converged, went quiet and ended alike both ways");
});

// ── the order itself: code units on the canonical text, never a locale's (round 3, the reader's N1) ──
test("10. code-unit order, not a locale's: two zeros holding \"B\" and \"a\" end on \"B\" on every tab, stored copy and the cloud, from either side", async (t) => {
  assert.ok('"a"'.localeCompare('"B"') < 0 && '"B"' < '"a"', "premise: a locale puts a first, code units put B first");
  for (const [l, c] of [["B", "a"], ["a", "B"]]) assert.equal(tie(l, c).settings.x, "B", "the merge alone, " + l + " local");
  for (const deal of [["B", "a"], ["a", "B"]]) {
    const r = await play(t, [2, 2], [{ dailyGoal: 50, word: deal[0] }, { dailyGoal: 35, word: deal[1] }]);
    assert.ok(one(r.e.word) && r.e.word.cloud === canon("B"), deal + ": " + JSON.stringify(r.e.word));
    assert.equal(r.tail, 0, deal + ": quiet (" + r.per + ")");
  }
});

test("11. two strings a locale calls equal and code units do not (é precomposed, and e with a combining accent): one value everywhere, and the pushes end", async (t) => {
  const NFC = "\u00e9", NFD = "e\u0301";
  assert.ok(NFC !== NFD && NFC.localeCompare(NFD) === 0 && NFC.normalize("NFD") === NFD, "premise: one letter to a locale, two strings to code units");
  for (const deal of [[NFC, NFD], [NFD, NFC]]) {
    const r = await play(t, [2, 2], [{ dailyGoal: 50, word: deal[0] }, { dailyGoal: 35, word: deal[1] }]);
    assert.ok(r.converged, JSON.stringify(deal) + ": one value per key: " + JSON.stringify(r.e.word));
    assert.equal(r.tail, 0, JSON.stringify(deal) + ": quiet (" + r.per + ")");
  }
});
