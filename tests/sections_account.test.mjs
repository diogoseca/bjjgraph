// HOW AN ARTICLE'S SECTIONS CLOSE, WITH AN ACCOUNT (v1.438.0): neural/src/sections-look.src.js where it runs, on the real app class, the real progress host
// and a synthetic facade (tests/mods_sync.test.mjs's harness), against a cloud that HOLDS another device's record.
//   1. chosen on one device, it is there on the other from the next article on, and the cloud's other settings stay
//   2. two devices: the later choice stands on both, in either order of meeting   3. `auto` travels too: the choice is given back everywhere
//   4. a guest's choice goes into the first account signed in to, with its own time, and into no second one
//   5. ...not over a later one of the account's   6. nothing of it is written before the account has been read
//   7. the reader's file comes after the pull: the guest's choice still gets there   8. a guest's choice alone makes no saved progress
//   9. an account that never chose saves no such key, and every captured older validator takes one that did
//   10. two accounts in one browser: each gets its own choice or none, whichever chose later; a guest after them goes on as the browser was left
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SectionsLook, NG_SECTIONS_KEY, NG_SECTIONS_SETTING } from '../neural/src/sections-look.src.js';

const read = rel => readFileSync(new URL(rel, import.meta.url), 'utf8');
const strip = text => text.replace(/^export (function|const|let|var|class) /gm, '$1 ');
const dependencies = ['lists-codec', 'lists', 'belt', 'knowledge-profile', 'rating', 'challenge-definitions', 'challenge-engine'].map(name => strip(read('../neural/src/' + name + '.src.js'))).join('\n');
const ownerSource = strip(read('../neural/src/progress-owner.src.js'));
const source = read('../neural/src/app.src.jsx');
const M = new Function('DCLogic', 'React', ownerSource + '\n' + dependencies + '\n' + source + '\nreturn { Component, ngProgressCreateHost, ngProgressOwner, ngModsRead, ngModStamp, NG_MOD_CAP };')(class {}, { createRef: () => ({ current: null }) });
globalThis.ngGameplanReviewed = globalThis.ngGameplanReviewed || (() => false);
globalThis.document = globalThis.document || { querySelectorAll: () => [], querySelector: () => null, body: null, activeElement: null };

const clone = x => JSON.parse(JSON.stringify(x));
// What the cloud hands back: JSONB reorders keys, so the pulled blob is the pushed one with its keys in another order.
const reordered = v => Array.isArray(v) ? v.map(reordered) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).reverse().map(k => [k, reordered(v[k])])) : v;
function memory() { const rows = new Map(); return { rows, getItem: k => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: k => rows.delete(k) }; }
// ONE DEVICE: its own browser storage, the account's one cloud row shared with every other device
function device(cloud, mem = memory()) {
  let current, identity = null;
  const pushes = [];
  const facade = { resolveNeuralUser: async () => identity, neuralSyncVersion: 2, isAuthenticated: () => true,
    pullNeural: async id => ({ userId: id, blob: cloud && cloud.has(id) ? reordered(clone(cloud.get(id))) : null }),
    pushNeural: async (value, id) => { pushes.push(clone(value)); if (cloud) cloud.set(id, clone(value)); return true; },
    onAuthChange: () => () => {} };
  const host = M.ngProgressCreateHost({ storage: mem, resolveUser: () => facade.resolveNeuralUser(), hold: () => {}, mount(boot) {
    const inst = new M.Component({}); current = inst; host.bind(inst, boot);
    inst._publishKnowledge = () => {}; inst._applyLayers = () => {}; inst._refreshChallengeEvidence = () => {}; inst.updateAccountUI = () => {};
    inst.track = () => {}; inst.fx = () => {}; inst._auth = () => facade; inst.isTest = () => true; inst.refreshOptionOdds = () => {};
    inst.destroy = () => { if (inst.__ngDestroyed) return; inst.__ngDestroyed = true; inst._authDisposed = true; inst._invalidateCloudSync(); };
    inst._loadProgress();
  } });
  const get = () => current;
  const switchTo = id => { identity = { id, email: id + '@example.invalid' }; get()._applyUser(identity); get()._applyUser(identity); return get(); };
  return { mem, host, facade, get, switchTo, pushes, boot: () => host.bootstrap(), setIdentity: u => { identity = u; } };
}
// THE CLOCK, moved by the test (setTimeout too: tests/list_moves_sync.test.mjs's fake timers)
async function run(fn) {
  const oldSet = globalThis.setTimeout, oldClear = globalThis.clearTimeout, oldNow = Date.now;
  let seq = 0, clock = 1795500000000; const q = new Map();
  globalThis.setTimeout = f => { const id = ++seq; q.set(id, f); return id; }; globalThis.clearTimeout = id => q.delete(id);
  Date.now = () => clock;
  const drain = async () => { for (let i = 0; i < 8 && q.size; i++) { const jobs = [...q.values()]; q.clear(); for (const f of jobs) await f(); } };
  const flush = async () => { for (let i = 0; i < 6; i++) { await new Promise(r => setImmediate(r)); await drain(); } };
  const tick = (ms = 1000) => { clock += ms; };
  try { await fn({ flush, tick, now: () => clock, at: (t) => { clock = t; } }); } finally { globalThis.setTimeout = oldSet; globalThis.clearTimeout = oldClear; Date.now = oldNow; }
}
const ACCOUNT = 'A';
async function signedIn(cloud, flush, mem) {
  const d = device(cloud, mem); await d.boot(); const a = d.switchTo(ACCOUNT); await a._pullAndMerge(); await flush(); return d;
}
const sync = async (d, flush) => { await d.get()._pullAndMerge(); await flush(); };
async function quiet(devices, flush) {
  const before = devices.map(d => d.pushes.length);
  for (const d of devices) await sync(d, flush);
  for (const d of devices) await sync(d, flush);
  assert.deepEqual(devices.map(d => d.pushes.length), before, 'quiet: nothing is pushed once they agree');
}

// ONE BROWSER with its reader: the look is attached as `installReader` does it, on whichever app is mounted
const page = (href = '/Positions/Mount/Top') => ({ location: { href: 'https://site.test' + href }, history: { state: null, replaceState() {} }, performance: { getEntriesByType: () => [] } });
const reader = (d, href) => { const a = d.get(); return a._sectionsLook = new SectionsLook(a, { ...page(href), localStorage: d.mem }); };
const kept = d => JSON.parse(d.mem.getItem(NG_SECTIONS_KEY));
const inCloud = (cloud, id = ACCOUNT) => { const b = cloud.get(id) || {}; return [(b.settings || {})[NG_SECTIONS_SETTING], (b.settingsAt || {})[NG_SECTIONS_SETTING]]; };
/** the account's row as another device left it: a player's progress and two settings of its own */
async function lived(flush, tick) { const cloud = new Map(), O = await signedIn(cloud, flush); tick(); O.get().set('dailyGoal', 35); O.get().set('readerSection.training', false); await flush(); tick(); assert.equal(cloud.get(ACCOUNT).settings.dailyGoal, 35, 'premise: the cloud holds something'); return { cloud, O }; }
const others = cloud => { const s = cloud.get(ACCOUNT).settings; return [s.dailyGoal, s['readerSection.training']]; };

test('1. chosen on one device, it is there on the other, and the rest of the account stays', () => run(async ({ flush, tick }) => {
  const { cloud, O } = await lived(flush, tick), B = await signedIn(cloud, flush); reader(O); reader(B);
  B.get()._sectionsLook.choose('accordion'); await flush(); assert.equal(inCloud(cloud)[0], 'accordion'); assert.deepEqual(others(cloud), [35, false]);
  assert.equal(O.get()._sectionsLook.look(), 'original', 'premise: not yet read'); await sync(O, flush); assert.equal(O.get()._sectionsLook.look(), 'accordion');
  assert.equal(O.mem.getItem(NG_SECTIONS_KEY), null, 'the account carries it: the other browser keeps nothing of its own'); await quiet([O, B], flush);
}));

test('2. two devices: the later choice stands on both, whichever is read first', () => run(async ({ flush, tick }) => {
  for (const first of [0, 1]) {
    const { cloud, O } = await lived(flush, tick), B = await signedIn(cloud, flush), two = [O, B]; two.forEach(d => reader(d));
    O.get()._sectionsLook.choose('new'); tick(); B.get()._sectionsLook.choose('original'); await flush(); await sync(two[first], flush); await sync(two[1 - first], flush); await sync(two[first], flush);
    assert.deepEqual(two.map(d => d.get()._sectionsLook.look()), ['original', 'original'], 'over the older one of its own browser too'); await quiet(two, flush);
  }
}));

test('3. `auto` travels too: the choice is given back on every device', () => run(async ({ flush, tick }) => {
  const { cloud, O } = await lived(flush, tick), B = await signedIn(cloud, flush); reader(O).choose('new'); reader(B); await flush(); await sync(B, flush); assert.equal(B.get()._sectionsLook.look(), 'new', 'premise');
  tick(); B.get()._sectionsLook.choose('auto'); await flush(); await sync(O, flush); assert.equal(O.get()._sectionsLook.look(), 'original'); assert.deepEqual(inCloud(cloud)[0], 'auto');
}));

test('4. what a guest chose goes into the first account signed in to, with its own time, and into no second one', () => run(async ({ flush, tick, now }) => {
  const { cloud, O } = await lived(flush, tick), G = device(cloud); await G.boot(); reader(G).choose('new'); const t = now(); tick(60000);
  G.switchTo(ACCOUNT); reader(G); await flush(); await sync(G, flush); assert.deepEqual(inCloud(cloud), ['new', t]); assert.deepEqual(others(cloud), [35, false], 'the rest stays');
  await sync(O, flush); reader(O); assert.equal(O.get()._sectionsLook.look(), 'new', 'on the other device'); await quiet([O, G], flush);
  tick(); G.switchTo('B2'); reader(G); await flush(); await sync(G, flush); assert.deepEqual(inCloud(cloud, 'B2'), [undefined, undefined], 'a second account is given nothing');
}));

test('5. ...and not over a later choice of the account', () => run(async ({ flush, tick }) => {
  const { cloud, O } = await lived(flush, tick), G = device(cloud); await G.boot(); reader(G).choose('new'); tick(); reader(O).choose('accordion'); await flush(); const was = inCloud(cloud); tick();
  G.switchTo(ACCOUNT); reader(G); await flush(); await sync(G, flush); assert.deepEqual(inCloud(cloud), was); assert.equal(G.get()._sectionsLook.look(), 'accordion'); assert.equal(kept(G).w, 'new', 'its own word is not rewritten');
}));

test('6. nothing of it is written before the account has been read', () => run(async ({ flush, tick }) => {
  const { cloud } = await lived(flush, tick), G = device(cloud); await G.boot(); reader(G).choose('new'); tick();
  const pull = G.facade.pullNeural; G.facade.pullNeural = async () => { throw new Error('offline'); }; const a = G.switchTo(ACCOUNT); reader(G); await flush();
  assert.equal(a._pulled, false, 'premise: not read'); assert.equal(a.settings[NG_SECTIONS_SETTING], undefined); assert.equal(kept(G).o, 0); assert.equal(G.pushes.length, 0); assert.equal(a._sectionsLook.look(), 'new', 'this browser has it all the same');
  G.facade.pullNeural = pull; await sync(G, flush); assert.equal(inCloud(cloud)[0], 'new'); assert.deepEqual(others(cloud), [35, false]);
}));

test('7. the reader comes after the pull: a guest\'s choice still gets there', () => run(async ({ flush, tick }) => {
  const { cloud } = await lived(flush, tick), G = device(cloud); await G.boot(); reader(G).choose('new'); tick(); G.switchTo(ACCOUNT); await G.get()._pullAndMerge(); await flush();
  assert.equal(inCloud(cloud)[0], undefined, 'premise: read with no reader there'); reader(G); await flush(); assert.equal(inCloud(cloud)[0], 'new');
}));

test('8. a guest\'s choice alone makes no saved progress', () => run(async ({ flush }) => {
  const mem = memory(); opened(mem, '/?sections=new'); const G = device(new Map(), mem); await G.boot(); const before = [...G.mem.rows.keys()].filter(k => k !== 'bjj_sections_asked').map(k => k + G.mem.rows.get(k)); reader(G, '/?sections=new'); await flush();
  assert.equal(G.get()._sectionsLook.look(), 'new'); assert.equal(G.get().settings[NG_SECTIONS_SETTING], undefined); assert.deepEqual([...G.mem.rows.keys()].filter(k => k !== NG_SECTIONS_KEY).map(k => k + G.mem.rows.get(k)), before);
}));

test('9. an account that never chose saves no such key, and every older validator takes one that did', () => run(async ({ flush, tick }) => {
  const { cloud, O } = await lived(flush, tick); reader(O); O.get().set('dailyGoal', 20); await flush(); assert.equal(NG_SECTIONS_SETTING in cloud.get(ACCOUNT).settings, false); assert.equal(O.mem.getItem(NG_SECTIONS_KEY), null);
  tick(); O.get()._sectionsLook.choose('new'); await flush(); const captured = JSON.parse(read('./artifacts/progress_validators.json')).clients; let checked = 0;
  for (const [name, c] of Object.entries(captured)) { const validate = new Function(c.validator + '\nreturn ngProgressValidateBlob;')(); assert.doesNotThrow(() => validate(clone(cloud.get(ACCOUNT))), name); checked++; }
  assert.ok(checked >= 4, 'the older clients were asked');
}));

test('10. a second account in the same browser gets its own choice, or none, never the first one\'s', () => run(async ({ flush, tick }) => {
  for (const later of ['the first', 'the second']) {
    const cloud = new Map(), S = await signedIn(cloud, flush), E = device(cloud); await E.boot(); E.switchTo('B2'); await sync(E, flush); reader(S); reader(E); tick();
    const picks = [() => S.get()._sectionsLook.choose('new'), () => E.get()._sectionsLook.choose('accordion')]; if (later === 'the first') picks.reverse();
    for (const pick of picks) { pick(); await flush(); tick(); }
    assert.deepEqual([inCloud(cloud)[0], inCloud(cloud, 'B2')[0]], ['new', 'accordion'], 'premise: each has chosen');
    S.switchTo('B2'); reader(S); assert.equal(S.get()._sectionsLook.look(), 'original', later + ' chose later: before its account is read it is shown nobody else\'s');
    await flush(); await sync(S, flush); assert.equal(S.get()._sectionsLook.look(), 'accordion', later + ' chose later: its own');
    const P = device(cloud, S.mem); P.setIdentity({ id: 'B2', email: 'b2@example.invalid' }); await P.boot(); reader(P); assert.deepEqual([P.get()._progressOwner.kind, !!P.get()._authUserId], ['account', false], 'premise: a page just opened, the sign-in has not answered');
    assert.equal(P.get()._sectionsLook.look(), 'accordion', 'its own from the first moment');
    S.switchTo('C3'); reader(S); await flush(); await sync(S, flush); assert.equal(S.get()._sectionsLook.look(), 'original', 'one that never chose gets what everybody gets'); assert.deepEqual(inCloud(cloud, 'C3'), [undefined, undefined]);
    const G = device(cloud, S.mem); await G.boot(); reader(G); assert.equal(G.get()._progressOwner.kind, 'guest', 'premise: signed out'); assert.equal(G.get()._sectionsLook.look(), 'new', 'a guest goes on with the last word chosen in this browser');
    G.switchTo(ACCOUNT); reader(G); assert.equal(G.get()._sectionsLook.look(), 'new', 'the first one back again: at once'); await flush(); await sync(G, flush); assert.equal(G.get()._sectionsLook.look(), 'new');
    assert.deepEqual([inCloud(cloud)[0], inCloud(cloud, 'B2')[0]], ['new', 'accordion'], 'neither account was written over');
  }
}));

// A PAGE OPENED BY AN ADDRESS WITH A WORD IN IT, as far as the front page that waits: the app's own first line, then its start as whoever is signed in. No reader yet
const FIRST = /^try \{ .*bjj_sections_asked.*$/m.exec(source)[0];
const opened = (mem, href) => { const at = new URL(href, 'https://site.test'); new Function('location', 'performance', 'localStorage', FIRST)(at, { navigation: { type: 0 } }, { set bjj_sections_asked(v) { mem.setItem('bjj_sections_asked', v); } }); };
const start = async (cloud, mem, id, answers = true) => { const d = device(cloud, mem); if (id) d.setIdentity({ id, email: id + '@example.invalid' }); await d.boot(); if (id && answers) d.switchTo(id); return d; };
const reads = async (d, flush, href) => { reader(d, href); await flush(); await sync(d, flush); return d.get()._sectionsLook.look(); };

test('11. a word in an address is that of whoever opened it: nobody who signs in after gets it, in this page or on the next', () => run(async ({ flush, tick }) => {
  for (const who of [ACCOUNT, null]) for (const here of [true, false]) {
    const name = (who ? 'an account' : 'a guest') + (here ? ', the same page' : ', the next page') + ': ', cloud = new Map(), E = await start(cloud, memory(), 'B2'); await sync(E, flush); reader(E).choose('accordion'); await flush(); tick(); const was = inCloud(cloud, 'B2'); assert.equal(was[0], 'accordion', 'premise: chosen, in the account');
    for (const [id, gets] of [['B2', 'accordion'], ['C3', 'original']]) {
      const mem = memory(); opened(mem, '/?sections=new'); let d = await start(cloud, mem, who); assert.equal(d.get()._progressOwner.kind, who ? 'account' : 'guest', 'premise'); await flush(); tick();
      if (here) { d.setIdentity(null); d.get()._clearAuthUser(); assert.equal(d.get()._progressOwner.kind, 'guest', 'premise: signed out'); d.switchTo(id); } else { d = await start(cloud, mem); d.switchTo(id); }
      assert.equal(await reads(d, flush, here ? '/?sections=new' : undefined), gets, name + id + ' has its own'); assert.deepEqual(inCloud(cloud, id), id === 'B2' ? was : [undefined, undefined], name + id + ' keeps what is in its account');
      assert.equal(mem.getItem('bjj_sections_asked'), null, 'the note is gone');
    }
  }
}));

test('12. whoever opened it gets it, also left before the sign-in had answered, as chosen when it was opened', () => run(async ({ flush, tick, now }) => {
  for (const early of [false, true]) {
    const { cloud, O } = await lived(flush, tick), mem = memory(); opened(mem, '/?sections=new'); const t = now(); if (!early) { await start(cloud, mem, ACCOUNT); await flush(); } tick(60000);
    let d = await start(cloud, mem, ACCOUNT); assert.equal(await reads(d, flush), 'new'); assert.deepEqual(inCloud(cloud), ['new', t], 'its time is that of the opening'); assert.deepEqual(others(cloud), [35, false], 'the rest stays');
    // chosen on another device after the opening, before anything was read here
    tick(); opened(mem, '/?sections=new'); await start(cloud, mem, ACCOUNT, !early); await flush(); tick(); await sync(O, flush); reader(O).choose('accordion'); await flush(); const was = inCloud(cloud); assert.equal(was[0], 'accordion', 'premise'); tick();
    d = await start(cloud, mem, ACCOUNT); assert.equal(await reads(d, flush), 'accordion', 'the later choice stands'); assert.deepEqual(inCloud(cloud), was);
  }
}));
