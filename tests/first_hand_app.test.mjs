// THE FIRST HAND AND WHAT WAITS FOR IT, OR WHAT IT WAITS FOR (app.src.jsx): a landing waits for its win chances and never longer than
// its bound (`_waitForOdds`, `_loadHandOdds`), and what may come late starts after the first hand has painted (`_afterFirstHand`).
// The real methods, with only the clock, the frames and the import in hand. In a browser: e2e/journeys/hand-sorted.spec.ts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const appSource = readFileSync(new URL('../neural/src/app.src.jsx', import.meta.url), 'utf8');
function fixture() {
  const frames = new Map(), tasks = new Map(), microtasks = [], calls = [], imports = [], events = new Map(); let serial = 0;
  const document = { baseURI: 'https://example.test/page', visibilityState: 'visible',
    addEventListener(k, fn) { events.set(k, fn); }, removeEventListener(k) { events.delete(k); } };
  const row = { isConnected: true, contains: () => true }, card = { isConnected: true,
    getBoundingClientRect: () => ({ width: 150, height: 200, top: 500, bottom: 700, left: 100, right: 250 }) };
  const window = { innerHeight: 900, innerWidth: 1440, getComputedStyle: () => ({ display: 'flex', visibility: 'visible', opacity: '1', pointerEvents: 'auto' }) };
  // Only the transport is this test's: the module's place in the bundle, and the import itself.
  assert.equal(appSource.split('= import(again > 1 ?').length, 2, 'the import the test stands in for');
  const file = { ask: null }, testImport = url => { imports.push(url); return new Promise((ok, no) => { file.ask = { ok, no }; }); };
  const names = ['DCLogic', 'React', 'NG_APP_VERSION', 'NG_HAND_ODDS_KNOWLEDGE', 'document', 'window',
    'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'performance', 'testImport'];
  const C = new Function(...names, appSource.replace('= import(again > 1 ?', '= testImport(again > 1 ?') + '\nreturn Component;')(class {}, { createRef: () => ({ current: null }) }, '1.2.3', {}, document, window,
    fn => { frames.set(++serial, fn); return serial; }, id => frames.delete(id),
    (fn, ms) => { tasks.set(++serial, { fn, ms }); return serial; }, id => tasks.delete(id), fn => microtasks.push(fn), { now: () => 100 }, testImport);
  const app = Object.create(C.prototype), opt = {};
  Object.assign(app, { _choiceHandId: 'hand-1', _progressLoaded: true, _optPick() {}, _decision: {}, _optList: [opt], _optionCards: [{ opt, card }], _journeyId: 1, beats: [],
    optionsRef: { current: row }, modalRef: { current: null }, _handShown: () => true, _dataBase: () => '/static/neural/', isTest: () => false,
    refreshChoiceValues: () => calls.push(['refresh']), renderTabSubtitles() {}, _ensureBeltArt: () => calls.push(['belt']), _gameStudyPriorityChanged: () => calls.push(['plan']),
    clearOptions() { this._waitingSubmission = null; this._stagedTech = null; calls.push(['clear']); }, fx: beat => app.beats.push(beat) });
  const odds = { is: false, sum: 0, busy: () => false, lost: () => '', changed: () => calls.push(['changed']), ready: later => { calls.push(['ready', later]); return odds.is; }, want: later => calls.push(['want', later]),
    finish: later => { calls.push(['finish', later]); return odds.is = true; } };
  const module_ = { NG_ODDS_WAYS: 'w', NG_ODDS_GRAPH: 'g', ngHandOdds: (a, K, ways, graph, done) => { odds.done = done; calls.push(['made', ways, graph]); return odds; } };
  const runFrames = () => { const pending = [...frames.values()]; frames.clear(); pending.forEach(fn => fn()); };
  const runTasks = (ms = Infinity) => { for (const [id, t] of [...tasks]) if ((t.ms || 0) <= ms && tasks.delete(id)) t.fn(); };
  const runMicrotasks = () => { while (microtasks.length) microtasks.shift()(); };
  const flush = () => new Promise(r => setImmediate(r));
  return { app, imports, frames, tasks, calls, document, window, card, row, events, odds, module_, file, runFrames, runTasks, runMicrotasks, flush, count: name => calls.filter(c => c[0] === name).length };
}
test('what may come late waits for a mounted playable hand, its paint and a task; once', () => {
  const f = fixture(); f.app._afterFirstHand(); f.app._afterFirstHand();
  assert.equal(f.frames.size, 1); assert.equal(f.count('belt'), 0);
  f.runFrames(); assert.equal(f.count('belt'), 0); assert.equal(f.tasks.size, 1);
  f.runTasks(); assert.equal(f.count('belt'), 1);
  f.app._afterFirstHand(); assert.equal(f.frames.size, 0);
});
test('hidden, detached, loading-progress, checkpoint, execution and threat-only hands start nothing', () => {
  for (const block of [f => f.app._progressLoaded = false, f => f.app._checkpoint = {}, f => f.app._execution = {},
    f => f.app.__ngDestroyed = true, f => f.row.isConnected = false, f => f.card.isConnected = false, f => f.app._waitingSubmission = {},
    f => f.app._optPick = null, f => f.app._handShown = () => false, f => f.document.visibilityState = 'hidden',
    f => f.app._optionCards[0].opt.threat = true, f => f.window.getComputedStyle = () => ({ visibility: 'hidden' })]) {
    const f = fixture(); block(f); f.app._afterFirstHand(); f.runFrames(); f.runTasks(); assert.equal(f.count('belt'), 0);
  }
});
test('a hand retired between the frame and the task starts nothing, and the next one asks again', () => {
  const f = fixture(); f.app._afterFirstHand(); f.runFrames(); const pick = f.app._optPick; f.app._optPick = null; f.runTasks(); assert.equal(f.count('belt'), 0);
  f.app._optPick = pick; f.app._afterFirstHand(); f.runFrames(); f.runTasks(); assert.equal(f.count('belt'), 1);
});
test('knowledge notifications coalesce after final qMod/combo mutation without replacing Gameplan observer', () => {
  const f = fixture(), observations = []; f.app._choiceHandId = undefined;   // no hand to paint
  f.app._gameValueChanged = reason => observations.push([reason, f.app._qMod, f.app._combo]);
  f.app._onGameplanKnowledgeChanged = e => observations.push(['gameplan', e.revision]);
  f.app._publishKnowledge('grade-a'); f.app._publishKnowledge('grade-b');
  f.app._qMod = -0.04; f.app._combo = 2; assert.equal(observations.length, 0); f.runMicrotasks();
  assert.deepEqual(observations, [['knowledge:grade-b', -0.04, 2], ['gameplan', 2]]);
});

// ── A LANDING WAITS FOR ITS WIN CHANCES ──
const BOUND = Number(/^const NG_ODDS_WAIT_MS = (\d+);$/m.exec(appSource)[1]), FIRST = Number(/^const NG_ODDS_FIRST_WAIT_MS = (\d+);$/m.exec(appSource)[1]);
test('a landing waits for the file and for the sum, and lands once', async () => {
  const f = fixture(); let landed = 0; const go = () => { landed++; assert.equal(f.app._waitForOdds(1, go), false, 'the landing that goes on does not wait again'); };
  assert.equal(f.app._waitForOdds(0, go), false, 'nothing was asked for: nothing to wait for');
  f.app._loadHandOdds(); assert.deepEqual(f.imports, ['/static/neural/app/hand-odds.js?v=1.2.3']);
  f.app._stagedTech = { idx: 7 }; assert.equal(f.app._waitForOdds(1, go), true);
  assert.deepEqual([landed, f.app._stagedTech, !!f.app._waitingSubmission, f.app._optList, f.count('clear')], [0, { idx: 7 }, true, null, 1], 'the staged exchange survives the wait, the old hand does not');
  f.file.ask.ok(f.module_); await f.flush(); assert.equal(f.count('made'), 1); assert.equal(f.count('changed'), 1);
  f.odds.done(); assert.equal(landed, 0, 'at rest, but not for this landing'); assert.deepEqual(f.calls.filter(c => c[0] === 'want').at(-1), ['want', 1]);
  f.odds.is = true; f.odds.done(); assert.equal(landed, 1); assert.equal(f.app._waitingSubmission, null);
  f.odds.done(); f.runTasks(); assert.equal(landed, 1); assert.deepEqual(f.app.beats, [], 'the bound is gone with the wait');
});
test('never longer than its bound: then it lands without, and says so', () => {
  const f = fixture(); let landed = 0; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed++);
  f.runTasks(BOUND - 1); assert.equal(landed, 0); f.runTasks(BOUND); assert.equal(landed, 1);
  assert.deepEqual(f.app.beats, ['hand_odds_late']); assert.ok(BOUND <= 1500, 'a second and a half is the most a player waits');
});
// The hand of a move of yours that landed comes at the verdict (v1.433.0); before, its light's way came first, and the sum had that time too.
// MUTANT: `+ (this._evExecution?.ms || 0)` gone → "2.5 s after the verdict"
test("a move of yours that landed: its hand has the time its light takes as well, and dashes only after that", () => {
  const f = fixture(); let landed = 0; f.app._loadHandOdds(); f.app._evExecution = { ms: 1480 }; f.app._waitForOdds(1, () => landed++);
  f.runTasks(2500); assert.deepEqual([landed, f.app.beats], [0, []], '2.5 s after the verdict it still waits for its numbers');
  f.runTasks(BOUND + 1480 - 1); assert.equal(landed, 0); f.runTasks(BOUND + 1480); assert.deepEqual([landed, f.app.beats], [1, ['hand_odds_late']]);
  const g = fixture(); g.app._loadHandOdds(); g.app._evExecution = { idx: 1, card: null }; g.app._waitForOdds(1, () => landed++); g.runTasks(BOUND); assert.equal(landed, 2, 'a line of any other kind adds nothing');
});
// MUTANT: the bound of any hand for the page's first too → "the page's first hand"
test("the page's first hand, and no other, has a bound of its own", () => {
  assert.ok(FIRST > BOUND && FIRST <= 2500, `${FIRST} ms`);
  const f = fixture(); let landed = 0; f.app._choiceHandId = undefined; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed++);
  f.runTasks(FIRST - 1); assert.equal(landed, 0, "the page's first hand"); f.runTasks(FIRST); assert.deepEqual([landed, f.app.beats], [1, ['hand_odds_late']]);
});
// S3 and S2 of the independent read. MUTANTS: `_oddsMissed` never set → "one landing waits"; the hidden tab's bound let through → "nobody looks at"
test('one landing waits for a file that hangs, no other; the hand offers Retry, and the file is still taken when it comes', async () => {
  const f = fixture(); let landed = 0; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed++); f.runTasks(BOUND);
  assert.equal(f.app._waitForOdds(1, () => landed++), false, 'the next landing goes on at once'); assert.deepEqual([landed, f.app.beats], [1, ['hand_odds_late']]);
  f.file.ask.ok(f.module_); await f.flush(); assert.equal(f.app._waitForOdds(1, () => landed++), true, 'it came: the sum is waited for again'); f.runTasks(BOUND);
  assert.equal(f.app._waitForOdds(1, () => {}), true, 'a sum that was late once may be in time at the next landing');
  const g = fixture(); g.app._loadHandOdds(); g.app._waitForOdds(1, () => {}); g.runTasks(BOUND); g.app._loadHandOdds(); assert.equal(g.app._waitForOdds(1, () => {}), true, 'Retry asks again, and is waited for');
});
test('in a tab nobody looks at the hand is not laid down without its numbers; a wait that was left says nothing', () => {
  const f = fixture(); let landed = 0; f.document.hidden = true; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed++);
  for (let i = 0; i < 5; i++) f.runTasks(BOUND); assert.deepEqual([landed, f.app.beats], [0, []]);
  f.document.hidden = false; f.runTasks(BOUND); assert.deepEqual([landed, f.app.beats], [1, ['hand_odds_late']], 'the tab shows: the bound holds again');
  const g = fixture(); g.app._loadHandOdds(); g.app._waitForOdds(1, () => landed++); g.app.clearOptions(); g.runTasks(BOUND); assert.deepEqual([landed, g.app.beats], [1, []]);
});
test('a new journey, a new hand and the end of the app end the wait', () => {
  for (const end of [f => f.app._journeyId++, f => f.app.clearOptions(), f => f.app.__ngDestroyed = true]) {
    const f = fixture(); let landed = 0; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed++); end(f); f.runTasks(); assert.equal(landed, 0);
  }
  const f = fixture(), landed = []; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed.push('old')); f.app.clearOptions(); f.app._waitForOdds(1, () => landed.push('new'));
  const [old] = [...f.tasks.values()]; old.fn(); assert.deepEqual(landed, []); f.runTasks(); assert.deepEqual(landed, ['new'], 'an old wait takes nothing from the new one');
});
test('the file does not come: said once, the waiting landing goes on, no other waits, and Retry asks at a new address', async () => {
  const f = fixture(), warn = console.warn; let landed = 0; f.app._loadHandOdds(); f.app._waitForOdds(1, () => landed++);
  console.warn = () => {}; f.file.ask.no(new Error('offline')); await f.flush(); console.warn = warn;
  assert.deepEqual([landed, f.app.beats, f.app._oddsLost()], [1, ['hand_odds_missing'], 'file']);
  assert.equal(f.app._waitForOdds(1, () => landed++), false);
  f.app._loadHandOdds(); assert.equal(f.imports.at(-1), '/static/neural/app/hand-odds.js?v=1.2.3&retry=2'); assert.equal(f.app._oddsLost(), '');
  f.file.ask.ok(f.module_); await f.flush(); assert.ok(f.app._odds);
});
test('a study waits for nothing, a hand that is ready neither, and a pumped clock works the sum out in one go', async () => {
  const f = fixture(); f.app._loadHandOdds(); f.file.ask.ok(f.module_); await f.flush();
  f.odds.is = true; assert.equal(f.app._waitForOdds(1, () => {}), false); f.odds.is = false;
  f.app._studyRoll = true; assert.equal(f.app._waitForOdds(1, () => {}), false); f.app._studyRoll = false;
  f.app.isTest = () => true; assert.equal(f.app._waitForOdds(1, () => {}), false); assert.deepEqual(f.calls.at(-1), ['finish', 1]);
});
test('the opening\'s board waits for a hand that waits for its numbers, by its rule and by its last resort', () => {
  const f = fixture(), wrap = { dataset: {} }, op = { url: true, seat: 0 };
  Object.assign(f.app, { now: 10, wrapRef: { current: wrap }, _reader: { root: { dataset: {} } }, _openStamp() {}, _boardShown: () => f.calls.push(['shown']), _camOpen: op, _waitingSubmission: {}, _oddsLanding() {} });
  assert.equal(f.app._boardWhole(op), false, 'however long the seat has waited');
  f.app._openingBoard(op); assert.equal(wrap.dataset.ngOpen, 'faint');
  for (let i = 0; i < 3; i++) { assert.equal(f.tasks.size, 1); f.runTasks(500); assert.equal(wrap.dataset.ngOpen, 'faint', 'no frame, and the hand still on its way'); }
  f.app._oddsLanding = null; f.runTasks(500); assert.deepEqual([wrap.dataset.ngOpen, f.count('shown')], ['board', 1], 'the last resort is only put off');
  assert.equal(f.app._boardWhole(op), true, 'and so is the limit of a seat that does not come');
});
test('the numbers are worked out while a submission\'s choices load', () => {
  const f = fixture(); f.app._odds = f.odds; f.row.style = {}; f.row.querySelector = () => null; f.app.loadSubmissionChoices = () => new Promise(() => {});
  assert.equal(f.app.waitForSubmissionChoices({ idx: 0, cal: {} }, () => {}), true);
  assert.deepEqual(f.calls.filter(c => c[0] === 'want'), [['want', 0]]);
});
