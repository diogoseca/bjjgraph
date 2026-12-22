// TWO STAMPS OF EXACTLY 0 (v1.414.1, SIGNIN-TIE; the reader of PR 573, its N3 and I2). Since v1.414.0 a brand-new account takes
// the settings its guest chose, each stamped 0 (`ngProgressGuestChoices`, progress-owner.src.js). Two devices that each give a
// different guest's choice to one new account, the second before the first device's first successful push, hold one key at
// two zeros with two values. The per-key settings merge (`_mergeProgressFields`, app.src.jsx) kept the LOCAL value on a tie, so
// each device kept its own for good, the cloud held whichever pushed last, and every pull pushed again, spaced by the heal
// backoff but never ended. THE RULE (the orchestrator's): when both stamps are exactly 0 and the values differ, the cloud's
// value is taken; every device then holds what the cloud holds after one pull, and a pull that changed nothing pushes nothing.
// Nothing else moves: a real stamp against anything, a MISSING stamp on either side (the fall-back to the blob's own time, even
// when that time is itself missing and reads as 0), a `mod:` key (its own tie rule, `ngModTieTakes`, also at two zeros), and
// equal values all come out exactly as before. These cases run the real app class and the real progress host, two devices
// sharing one fake cloud that holds something (tests/guest_join_safety.test.mjs's harness):
//   1. the reader's PT: guests chose 35 and 50 for one key, and one key each the other lacks; both pulls were empty: after one
//      more pull each, both devices hold the cloud's values, and further pulls push nothing;
//   2. the reader's PF: the first device's pushes fail, the second device's guest choices join, the first recovers: one value per
//      key on both devices and in the cloud, and the pushes stop;
//   3. the account's own choice, stamped by the setter, beats a 0 on every device, whether the other device pulls before or after
//      that choice's push lands;
//   4. a missing stamp against a 0, both ways round, the blob's own time present or missing: today's result exactly;
//   5. a `mod:` key at two zeros, both value orders and equal values: today's result exactly (`ngModTieTakes`);
//   6. a fuzz of the merge over random pairs of records (real, missing and zero stamps; the blob's time present, 0 or missing;
//      plain and `mod:` keys; repeated values): against dev's rule, transcribed below and proven against dev's source before the
//      change, 0 differences where the two zeros do not meet, and the cloud's value exactly where they do.
// THE ORACLE IS DEV'S RULE: test 6 run against dev's source before the change (df6005b70, 22 Dec 2026): 0 differences over the
// 29,541 keys where two zeros do not meet and the 294 where they meet with equal values, and 427 of 427 two-zero ties with
// different values kept local (the fault). Red on dev: 1, 2 and 6; 3, 4 and 5 were green there (they pin what must not move).
// MUTANTS (22 Dec 2026, 9 run against this green file through scratch replacements of app.src.jsx; none survived):
//   no tie rule (dev's merge)                                          → 1, 2, 6
//   the fall-back's 0 counted as a stored one (`ct === 0`)              → 4, 6
//   any equal stamp takes the cloud's value                            → 4, 6
//   a 0 on the local side alone / on the cloud's side alone            → 4, 6 (each)
//   a `mod:` key at two zeros taken by the zero rule, not its own      → 5, 6
//   at two zeros the local value kept, its stamp raised to 1            → 1, 2, 6
//   the taken value stamped with the clock, not 0                      → 1, 3, 5, 6
//   two equal REAL stamps take the cloud's value                       → 6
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
const clone = (x) => JSON.parse(JSON.stringify(x));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const memory = () => { const rows = new Map(); return { rows, getItem: (k) => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)) }; };
// one device: its own browser storage, the shared cloud (a Map user id -> blob), its own pushes
function device(cloud) {
  let current, identity = null;
  const pushes = [];
  const facade = { resolveNeuralUser: async () => identity, neuralSyncVersion: 2, isAuthenticated: () => true,
    pullNeural: async (id) => ({ userId: id, blob: cloud.has(id) ? clone(cloud.get(id)) : null }),
    pushNeural: async (b, id) => { pushes.push(id); cloud.set(id, clone(b)); return true; } };
  const mem = memory();
  const host = M.ngProgressCreateHost({ storage: mem, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(b) {
    const inst = new M.Component({}); current = inst; host.bind(inst, b);
    for (const k of ["_publishKnowledge", "_applyLayers", "_refreshChallengeEvidence", "updateAccountUI", "track", "fx", "_announceArrival"]) inst[k] = () => {};
    inst._auth = () => facade; inst.isTest = () => true;
    inst.destroy = () => { if (inst.__ngDestroyed) return; inst.__ngDestroyed = true; inst._authDisposed = true; inst._invalidateCloudSync(); };
    inst._loadProgress();
  } });
  const get = () => current;
  // a verified sign-in in the real order (`_initAuth`): the guest's instance switches, the account's applies the user and pulls
  const signIn = async (id) => { identity = { id, email: "player@example.com" }; get()._applyUser(identity); const a = get(); a._applyUser(identity); await a._pullAndMerge(); return get(); };
  return { facade, pushes, get, signIn, boot: () => host.bootstrap() };
}
/** a guest on this device chooses `choices`, then the account "A" is signed in; returns the account's instance */
async function guestThenSignIn(d, choices) {
  await d.boot(); const g = d.get();
  for (const [k, v] of Object.entries(choices)) g.set(k, v);
  g._flushSave();
  return d.signIn("A");
}
const KEYS = ["dailyGoal", "sound", "cardNumbers"], DEFAULTS = { dailyGoal: 20, sound: "on", cardNumbers: "on" };
const shows = (inst) => KEYS.map((k) => inst.get(k, DEFAULTS[k]));
const held = (blob) => KEYS.map((k) => (blob.settings && k in blob.settings ? blob.settings[k] : DEFAULTS[k]));
/** both devices pull `rounds` times, one after the other, each push given time to land */
async function pulls(b, a, rounds = 1) { for (let i = 0; i < rounds; i++) { await b._pullAndMerge(); await wait(650); await a._pullAndMerge(); await wait(650); } }

/** the reader's PT: device 2's guest chose 35 and sound off, device 1's chose 50 and card numbers off; both sign in to one new
 *  account before either push lands, so both pulls are empty and both hold dailyGoal at 0 with different values */
async function twoZeros() {
  const cloud = new Map(), two = device(cloud), one = device(cloud);
  const b = await guestThenSignIn(two, { dailyGoal: 35, sound: "off" });
  const a = await guestThenSignIn(one, { dailyGoal: 50, cardNumbers: "off" });
  await wait(1200);
  assert.deepEqual([b._settingsAt.dailyGoal, a._settingsAt.dailyGoal, b.get("dailyGoal"), a.get("dailyGoal")], [0, 0, 35, 50], "premise: one key at two zeros, two values");
  return { cloud, two, one, b, a };
}

test("1. the reader's PT: after one more pull each, both devices hold what the cloud holds, and the pushes stop", async () => {
  const { cloud, two, one, b, a } = await twoZeros();
  await pulls(b, a, 1);
  const settled = { cloud: held(cloud.get("A")), two: shows(b), one: shows(a) };
  const pushed = [two.pushes.length, one.pushes.length];
  await pulls(b, a, 3);
  assert.deepEqual({ ...settled, morePushes: [two.pushes.length - pushed[0], one.pushes.length - pushed[1]] },
    { cloud: held(cloud.get("A")), two: held(cloud.get("A")), one: held(cloud.get("A")), morePushes: [0, 0] }, "one value per key everywhere, and quiet");
  assert.deepEqual(held(cloud.get("A")).slice(1), ["off", "off"], "a key only one guest chose reaches both");
});

test("2. the reader's PF: the first device's pushes fail, the second device's choices join, the first recovers: one value per key, and the pushes stop", async () => {
  const cloud = new Map(), one = device(cloud), two = device(cloud);
  const push = one.facade.pushNeural; one.facade.pushNeural = async () => false;   // device 1 cannot push after its pull
  const a = await guestThenSignIn(one, { dailyGoal: 50 }); await wait(900);
  assert.equal(cloud.has("A"), false, "premise: the cloud has no row");
  const b = await guestThenSignIn(two, { dailyGoal: 35, sound: "off" }); await wait(900);
  assert.deepEqual([held(cloud.get("A")), a._settingsAt.dailyGoal, b._settingsAt.dailyGoal], [[35, "off", "on"], 0, 0], "premise: device 2's choices are in the cloud, both at 0");
  one.facade.pushNeural = push;   // device 1 recovers
  await pulls(a, b, 1);
  const pushed = [one.pushes.length, two.pushes.length];
  await pulls(a, b, 3);
  assert.deepEqual({ cloud: held(cloud.get("A")), one: shows(a), two: shows(b), morePushes: [one.pushes.length - pushed[0], two.pushes.length - pushed[1]] },
    { cloud: [35, "off", "on"], one: [35, "off", "on"], two: [35, "off", "on"], morePushes: [0, 0] });
});

for (const order of ["the other device pulls after the push lands", "the other device pulls before it lands"]) test("3. the account's own choice beats a 0 on every device: " + order, async () => {
  const { cloud, b, a } = await twoZeros();
  b.set("dailyGoal", 10);   // the account's own choice, stamped by the setter, on device 2
  if (order === "the other device pulls after the push lands") { await wait(700); await a._pullAndMerge(); await wait(700); }
  else { await a._pullAndMerge(); await wait(1400); }
  await pulls(b, a, 2);
  assert.deepEqual([cloud.get("A").settings.dailyGoal, b.get("dailyGoal"), a.get("dailyGoal")], [10, 10, 10]);
  assert.ok(cloud.get("A").settingsAt.dailyGoal > 0 && a._settingsAt.dailyGoal === cloud.get("A").settingsAt.dailyGoal, "under the account's own stamp");
});

// ── the merge alone, on two records (`_mergeProgressBlobs`: the merge on a staged instance, as the pull and the tabs use it) ──
const staged = device(new Map()); await staged.boot(); const inst = staged.get();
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
  ];
  for (const [what, local, cloud, value] of cases) {
    const got = merge(local, cloud);
    assert.deepEqual(got, devRule(local, cloud), what + ": today's result");
    assert.equal(got.settings.dailyGoal, value, what);
  }
});

test("5. a `mod:` key at two zeros: its own tie rule decides, as today, in both value orders and at equal values", () => {
  const ROW_A = [60, 1, "S", 5], ROW_B = [40, 0, "T", 3], K = "mod:Kimura";
  for (const [l, c] of [[ROW_A, ROW_B], [ROW_B, ROW_A], [ROW_A, 0], [0, ROW_A], [ROW_A, ROW_A]]) {
    const local = blob({ [K]: l }, { [K]: 0 }, 9), cloud = blob({ [K]: c }, { [K]: 0 }, 7), got = merge(local, cloud);
    assert.deepEqual(got, devRule(local, cloud), JSON.stringify([l, c]) + ": today's result");
    assert.deepEqual(got.settings[K], M.ngModTieTakes(l, c) ? c : l, JSON.stringify([l, c]) + ": `ngModTieTakes` decides");
  }
});

test("6. the fuzz: against dev's rule, 0 differences where two zeros do not meet; the cloud's value where they meet and differ", (t) => {
  let seed = 20261222; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) / (1 << 24), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const KS = ["dailyGoal", "sound", "mod:Kimura", "mod:Armbar"], VALUES = { dailyGoal: [20, 35, 50], sound: ["on", "off"], "mod:Kimura": [0, [60, 1, "S", 5], [40, 0, "T", 3]], "mod:Armbar": [0, [55, 1, "S", 2]] };
  const STAMPS = [undefined, undefined, 0, 0, 1, 2, 3, 1797000000000], TIMES = [undefined, 0, 1, 2, 1797000000000];
  const side = () => { const s = {}, at = {}; for (const k of KS) if (rnd() < 0.75) { s[k] = pick(VALUES[k]); const t = pick(STAMPS); if (t !== undefined) at[k] = t; } return blob(s, at, pick(TIMES)); };
  let pairs = 0, keysNoTie = 0, ties = 0, tiesEqual = 0, off = 0, offTies = 0;
  for (let i = 0; i < 10000; i++) {
    const local = side(), cloud = side(), got = merge(local, cloud), want = devRule(local, cloud);
    pairs++;
    for (const k of KS) {
      if (!(k in cloud.settings)) continue;
      const meet = !k.startsWith("mod:") && k in local.settings && local.settingsAt[k] === 0 && cloud.settingsAt[k] === 0;
      const differ = meet && JSON.stringify(local.settings[k]) !== JSON.stringify(cloud.settings[k]);
      if (differ) {
        ties++;
        if (JSON.stringify([got.settings[k], got.settingsAt[k]]) !== JSON.stringify([cloud.settings[k], 0])) offTies++;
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
  assert.equal(offTies, 0, "two zeros with different values: the cloud's value, at 0");
});
