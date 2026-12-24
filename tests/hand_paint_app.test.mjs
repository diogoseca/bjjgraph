// WHAT A CARD, THE LINE ABOVE THE HAND AND THE STATE SAY OF THE WIN CHANCE (app.src.jsx `choiceValueView`, `paintChoiceValues`,
// `_paintValueSlot`, `sortChoiceValues`, `_paintThreatValue`, `currentWinView`). The real methods over a hand of stub cards; the sum itself is
// tests/hand_odds.test.mjs, its life in the app tests/hand_odds_app.test.mjs, and the hand in a browser e2e/journeys/hand-sorted.spec.ts.
// Takes over what tests/choice_value.test.mjs, choice_certified.test.mjs and camera_opening.test.mjs asked of the app while a solver's runtime
// brought the numbers after the hand: the first card without any numbers, the badge, the state's own number, "preparing, never unavailable".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const Component = new Function("DCLogic", "React", source + "\nreturn Component;")(class {}, { createRef: () => ({ current: null }) });

const el = (extra = {}) => { const at = {}; return Object.assign({ textContent: "", innerHTML: "", dataset: {}, style: {}, title: "", setAttribute: (k, v) => at[k] = v, removeAttribute: k => delete at[k], getAttribute: k => at[k] ?? null,
  hasAttribute: k => k in at, toggleAttribute: (k, on) => { if (on) at[k] = ""; else delete at[k]; }, at }, extra); };
/** A hand of `own` moves (their node types) and `threats`, dealt in that order; `odds` stands for hand-odds.src.js's object. */
function table(own, { threats = 0, escape = false } = {}) {
  const a = new Component({}), row = { cards: [], get children() { return []; }, appendChild(c) { this.cards = this.cards.filter(x => x !== c).concat(c); } }, focused = [];
  const slot = { "[data-choice-value-status]": el(), "[data-choice-value-press]": el() }, title = { querySelector: s => slot[s] };
  const card = (n, opt) => { const parts = { "[data-choice-value]": el({ querySelector: () => null }), "[data-choice-execute]": el({ focus: () => focused.push(opt) }), "[data-choice-recommended]": el(), "[data-choice-number]": el(), "[data-threat-win]": el() };
    const c = { opt, num: n, card: { ...el(), parts, _choiceOpt: opt, parentElement: row, querySelector: s => parts[s] || null, querySelectorAll: s => parts[s] ? [parts[s]] : [] } }; if (!opt.threat) row.cards.push(c.card); return c; };
  const opts = own.map((o, i) => ({ node: { ty: "transitions" }, name: "move " + i, ...o })), dangers = Array.from({ length: threats }, (_, i) => ({ node: { ty: "transitions" }, threat: true, name: "threat " + i }));
  Object.assign(a, { get: (k, d) => d, choiceLabel: o => o.name, choiceChance: o => o.chance ?? .58, hex: s => s, domColor: v => "colour " + v.toFixed(2), _gameStudyPriorityChanged() {}, _paintCurrentFilmWin() {},
    optionsRef: { current: { querySelector: () => title } }, _choiceHandId: "hand-1", _choiceDealt: new Map(opts.map((o, i) => [o, i])), _threatsDealt: dangers, _handEscape: escape, _oddsLoad: Promise.resolve(), _optList: opts, _decision: { opts } });
  a._optionCards = opts.map((o, i) => card(i + 1, o)).concat(dangers.map(o => card(null, o)));
  const odds = { running: false, asked: 0, numbers: null, why: "", busy: () => odds.running, lost: () => odds.why, want: () => odds.asked++, hand: () => odds.numbers };
  const say = () => ({ line: slot["[data-choice-value-status]"].textContent, press: (slot["[data-choice-value-press]"].innerHTML.match(/word">([^<]*)/) || [])[1] || "", act: slot["[data-choice-value-press]"].getAttribute("data-act") });
  const label = i => a._optionCards[i].card.parts["[data-choice-execute]"].at["aria-label"], badge = i => a._optionCards[i].card.parts["[data-choice-recommended]"].textContent;
  const read = numbers => { odds.numbers = numbers; a._odds = odds; const got = a._readHand(); a.paintChoiceValues(); return got; };
  return { a, opts, dangers, odds, row, focused, say, label, badge, read, slot };
}
/** What `ngHandOdds().hand` gives: each card's numbers, the order, the dangers. `wins`: per option, in the dealt order. */
function numbers(t, wins, { suggested = 0, works = {}, threats = [] } = {}) {
  const of = (win, i) => ({ win, value: Math.round(win * 100) + "%", tooltip: "Win chance " + Math.round(win * 100) + "%\nand why", suggested: i === suggested, works: works[i] });
  const cards = new Map(t.opts.map((o, i) => [o, of(wins[i], i)])); t.dangers.forEach((o, i) => cards.set(o, of(threats[i], -1)));
  const order = [...t.opts].sort((x, y) => cards.get(y).win - cards.get(x).win), best = cards.get(order[0]);
  return { cards, order, best, danger: [...t.dangers].sort((x, y) => cards.get(x).win - cards.get(y).win) };
}

test("a hand without numbers is whole: a dash, its own chance, and a word that it is being worked out", () => {
  const t = table([{ chance: .001 }, { node: { ty: "submissions" } }]), a = t.a;
  a._oddsLoad = null; assert.equal(a.choiceValueView(t.opts[0]).status, "unavailable", "nobody asked for the file: nothing will come");
  a._oddsLoad = Promise.resolve();
  const view = a.choiceValueView(t.opts[0]);
  assert.deepEqual([view.value, view.status, view.state, view.immediate, view.recommended, view.stale], ["—", "pending", "Calculating…", "<1%", false, false]);
  assert.match(view.tooltip, /You can choose a move now/); assert.match(a.choiceStatsHTML(view), /data-choice-win[^>]*>—/);
  const entry = a.choiceValueView(t.opts[1]);
  assert.deepEqual([entry.immediateLabel, entry.immediate, entry.immediateText], ["Works", "—", "Works —"], "a step into a finish never prints its own certain 100%");
  assert.deepEqual(a.currentWinView(), { text: "—", handId: "hand-1" });
  assert.equal(t.read(null), null); assert.equal(t.odds.asked, 1, "a hand without numbers asks for them");
  assert.deepEqual(t.say(), { line: "Calculating win chances…", press: "", act: null });
});
test("the numbers on the cards: the value, one badge, what the button says, and the state's own number is the best card's", () => {
  const t = table([{}, {}, { node: { ty: "submissions" } }]); t.read(numbers(t, [.62, .41, .30], { works: { 2: .45 } }));
  const view = t.a.choiceValueView(t.opts[0]);
  assert.deepEqual([view.value, view.status, view.tooltip], ["62%", "ready", "Win chance 62%\nand why"]);
  assert.equal(t.label(0), "move 0. Suggested. Win chance 62%, This roll. Move chance 58%."); assert.equal(t.label(1), "move 1. Win chance 41%, This roll. Move chance 58%.");
  assert.equal(t.label(2), "move 2. Win chance 30%, This roll. Works 45%.");
  assert.deepEqual([0, 1, 2].map(t.badge), ["Suggested", "", ""]);
  assert.deepEqual(t.a.currentWinView(), { text: "62%", handId: "hand-1" }); assert.deepEqual(t.say(), { line: "Sorted by win chance", press: "", act: null });
  t.a._choiceHandId = "hand-2"; assert.deepEqual([t.a.choiceValueView(t.opts[0]).value, t.a.currentWinView().text], ["—", "—"], "another hand's numbers are nobody's");
});
test("while the same hand is worked out again its numbers stay, said to be updating, and none is called the best", () => {
  const t = table([{ chance: .7 }, { node: { ty: "submissions" } }], { threats: 1 }); t.read(numbers(t, [.62, .41], { works: { 1: .45 }, threats: [.2] }));
  t.odds.running = true; assert.equal(t.read(null), null);
  const v = t.a.choiceValueView(t.opts[0]), e = t.a.choiceValueView(t.opts[1]), risk = t.a._optionCards[2].card.parts["[data-threat-win]"];
  assert.deepEqual([v.value, v.stale, v.status, v.recommended, v.immediate, v.immediateStale], ["62%", true, "pending", false, "70%", false]);
  assert.match(t.a.choiceStatsHTML(v), /data-choice-win data-choice-stale aria-label="Win 62%, updating">62</);
  assert.deepEqual([e.immediate, e.immediateStale], ["45%", true]); assert.equal(t.badge(0), ""); assert.match(t.label(0), /Win chance 62%, updating\./);
  assert.deepEqual([risk.textContent, risk.hasAttribute("data-choice-stale"), risk.at["aria-label"]], ["20", true, "Your win chance if they try this: 20%, updating"]);
  assert.equal(t.a.currentWinView().text, "—", "never a stale value as the state's own"); assert.deepEqual(t.say(), { line: "Updating win chances…", press: "", act: null });
  t.odds.running = false; t.read(null); assert.equal(t.a.choiceValueView(t.opts[0]).value, "—", "at rest and none to be had: the old ones are not kept");
});
test("numbers that change the order move no card: the line offers the press, and only the press sorts", () => {
  const t = table([{}, {}, {}]), cards = [...t.a._optionCards], list = t.a._optList; t.read(numbers(t, [.2, .6, .4], { suggested: 1 }));
  assert.deepEqual(t.say(), { line: "", press: "Sort by win chance", act: "sort" }); assert.deepEqual(t.a._optionCards, cards); assert.equal(t.a._optList, list); assert.deepEqual(t.row.cards, cards.map(c => c.card));
  t.a._execution = {}; t.a.sortChoiceValues(); assert.deepEqual(t.a._optionCards, cards, "not while a move plays out"); t.a._execution = null;
  t.a.sortChoiceValues();
  assert.deepEqual(t.a._optionCards, [cards[1], cards[2], cards[0]], "the same cards, in the new order"); assert.deepEqual(t.row.cards, [cards[1], cards[2], cards[0]].map(c => c.card));
  assert.deepEqual([t.a._optList, t.a._decision.opts], [[1, 2, 0].map(i => t.opts[i]), [1, 2, 0].map(i => t.opts[i])]);
  assert.deepEqual(t.a._optionCards.map(c => [c.num, c.card.parts["[data-choice-number]"].textContent]), [[1, 1], [2, 2], [3, 3]], "the digits go with the places");
  assert.deepEqual(t.focused, [t.opts[1]]); assert.deepEqual(t.say(), { line: "Sorted by win chance", press: "", act: null });
});
test("no numbers to be had: the line says so once, and offers Retry where a retry can help", () => {
  const t = table([{}, {}], { threats: 1 }); t.a._oddsLate = true; t.a.paintChoiceValues();
  assert.deepEqual([t.a.choiceValueView(t.opts[0]).status, t.say()], ["unavailable", { line: "Win chance unavailable", press: "Retry", act: "retry" }]);
  assert.equal(t.slot["[data-choice-value-press]"].at["aria-label"], "Retry win chances"); assert.equal(t.a._optionCards[2].card.parts["[data-threat-win]"].title, "Your win chance if they try this is unavailable.");
  t.a._oddsLate = false; t.odds.why = "broken"; t.read(null); assert.equal(t.say().press, "Retry");
  t.odds.why = "graph"; t.read(null); assert.deepEqual(t.say(), { line: "Win chance unavailable", press: "", act: null }, "a page and a file from two builds: only a reload helps");
});
test("a study's card is its move's own odds: no win chance, no line, nothing missing", () => {
  const t = table([{}, {}]); t.read(numbers(t, [.6, .4])); t.a._studyRoll = true; t.a._readHand(); t.a.paintChoiceValues();
  const view = t.a.choiceValueView(t.opts[0]); assert.deepEqual([view.value, view.status, view.recommended], ["—", "study", false]);
  assert.doesNotMatch(t.a.choiceStatsHTML(view), /data-choice-win/); assert.equal(t.label(0), "move 0. Move chance 58%."); assert.deepEqual(t.say(), { line: "", press: "", act: null });
});
test("a threat prints your win chance if it is tried; the finish you are defending prints your best escape's", () => {
  const t = table([{}], { threats: 2 }); t.read(numbers(t, [.5], { threats: [.1, .35] }));
  const [x, y] = [1, 2].map(i => t.a._optionCards[i].card.parts["[data-threat-win]"]);
  assert.deepEqual([x.textContent, y.textContent, x.style.color], ["10", "35", "colour -0.80"]); assert.equal(x.title, "Win chance 10%\nand why");
  const caught = table([{}, {}], { threats: 1, escape: true }), n = numbers(caught, [.3, .44], { threats: [.9], suggested: 1 }); n.cards.delete(caught.dangers[0]); caught.read(n);
  const risk = caught.a._optionCards[2].card.parts["[data-threat-win]"]; assert.equal(risk.textContent, "44"); assert.match(risk.title, /You are defending this now\. Your win chance is your best escape's: 44%\./);
});
test("whole percentages with honest ends: a small chance is not none, a rounded 100 no promise, and no chance no number", () => {
  const p = Component.prototype.choicePercent; let asked = 0;
  for (const [v, text] of [[0, "0%"], [1e-9, "<1%"], [.00499, "<1%"], [.005, "1%"], [.145, "14%"], [.5, "50%"], [.9949, "99%"], [.995, ">99%"], [1 - 1e-9, ">99%"], [1, "100%"], [NaN, "—"], [null, "—"], [undefined, "—"], [1.2, "—"], [-.1, "—"], ["0.5", "—"]]) { assert.equal(p(v), text, String(v)); asked++; }
  assert.equal(asked, 16);
});
