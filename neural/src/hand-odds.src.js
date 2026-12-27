// THE HAND'S WIN CHANCES, WORKED OUT BEFORE THE HAND IS DEALT.
//
// The solver (mdp-*.src.js) proves one hand at a time, in exact fractions, in a worker; that takes about two seconds, so the
// cards used to come first and jump into their order afterwards. The game itself is short: a roll has 9 to 12 moves and only
// goes forward. Worked out from its last move back to its first, the chances of EVERY place at every move come out together, so
// one sum serves the whole roll until the player's record changes.
//
// ONE SET OF RULES. Nothing about the game is written down here a second time. The sum reads the app through two forks that can
// stand at any place (`Object.create(app)`: what a fork is given shadows the app, the app itself is never written to), so the
// legal moves, their chances, the landings, the opponent's options and how often the opponent goes for a finish are the game's
// own methods (`optionsFor`, `moveChance`, `escapeChance`, `resolveOutcomeTo`, `_oppOptions`, `_oppFinishChance`). What IS here
// is the order of play: who moves next, when the clock is looked at, and what counts as won or lost. That order is the solver's
// (mdp-adapter.src.js `enumerate`), and a change to it must reach both: tests/hand_odds.test.mjs works the same hands out with
// the solver and fails on one printed number or one order.
//
// THE NUMBERS are the solver's to 1e-12, the losing chance too: among plays that win equally often, the one submitted least.
//
// SLICES. The roll is a generator: it yields after every short piece of work, so the caller decides how long one breath is.
// EVERY BYTE of this file is on the way to the first hand: comments cost nothing, a second path through the sum does.

const NG_ODDS_SETTLED = 1e-13;   // the last move can go round in a circle: its chances are repeated until they stand still
const NG_ODDS_SAME = 1e-12;      // two plays that win equally often
const NG_ODDS_ROUNDS = 3000;     // a sum that has not settled by then is broken, never merely slow (about 80 rounds on the corpus)
const NG_ODDS_PIECE = 4;         // one piece of work: places worked out for the first time; a hundred times as many are only read
const NG_ODDS_AGES = 64;         // a recent answer is gone after four arrivals; the keys below leave room for an imported one

// What happens to the move counter on the way to the next place: the clock is looked at and the roll may end there · it goes up
// and nobody looks · it stays (the opponent answers a miss, or goes for a finish, within the same move).
const NG_ODDS_CLOCK = 1, NG_ODDS_NEXT = 2, NG_ODDS_NOW = 3;

const ngOddsFlip = role => role === "top" ? "bottom" : "top";
// Never and always are 0 and 1, not a hair beside them: 0% and <1% are two different things to say, and to sort by.
const ngOddsWhole = v => Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v;

/**
 * THE WAYS OUT OF EVERY FINISH, from the short text the build writes (neural/build/hand-odds-ways.mjs): the places by their
 * authored name, then one word per finish in the graph file's order, one letter per way. t and b are the two sides of the place
 * the finish comes from (six ways in ten); a capital is a place of the list.
 * The app reads them with its own `submissionDefenses`, so a place is resolved the way the game resolves it.
 */
export function ngOddsWays(text, nodes) {
  const [names, words] = text.split("|"), to = names.split(","), rows = words.split(" "), ways = new Map();
  for (const n of nodes) if (n.ty === "submissions" && n.role === "attacker")
    ways.set(n.idx, [...rows[ways.size]].map(c => ({ to: c === "t" ? n.fromPositionId + "/top" : c === "b" ? n.fromPositionId + "/bottom" : to[c.charCodeAt() - 65] })));
  if (ways.size !== rows.length) throw new Error("hand-odds: another graph");
  return ways;
}

/**
 * ONE GRAPH IN ONE RULESET. What a place deals and where it leads is read when the sum first meets it, and kept. Returns
 * `roll()`: one roll of one player over it, a generator that ends with the reader of hands.
 *   K  the shared probability rules (knowledge-profile.src.js)
 */
export function ngOdds(app, ways, K) {
  const nodes = app.nodes, kept = {};
  const once = (name, key, make) => { const m = kept[name] ||= new Map(); let v = m.get(key); if (v === undefined) m.set(key, v = make()); return v; };
  // The order of a hand costs more than the hand, and only the roll knows it: this fork deals its moves unranked.
  const look = Object.assign(Object.create(app), { fx() {}, _relaxedBeat: 1, orderScore: () => null, moveChance: () => 0 });

  // A SEAT is one number. Zero and up: your move, at node seat >> 1, on the side of its last bit. Below zero: you are caught in
  // the finish whose attacker is node -1 - seat.
  const seatAt = (idx, role) => 2 * idx + (role === "bottom" ? 1 : 0), sideOf = seat => seat & 1 ? "bottom" : "top";
  const stand = (fork, seat, more) => Object.assign(fork, { currentPos: seat >> 1, playerRole: sideOf(seat) }, more);
  const finishAt = idx => app.submissionNode(nodes[idx]);
  // A place that stands for a finish is that finish (`canonicalState`).
  const arrive = (idx, role) => {
    idx = app.canonicalState(idx, role);
    const finish = finishAt(idx);
    return finish && role !== finish.fromRole ? -1 - finish.idx : seatAt(finish ? finish.idx : idx, role);
  };
  const worth = (idx, role) => Object.assign(look, { playerRole: role }).myVal(nodes[idx]);
  // the deck of a place or a move, on the side the node is for
  const deck = idx => once("deck", idx, () => Object.assign(look, { currentPos: null }).deckKeyFor(nodes[idx]));
  const moves = seat => once("moves", seat, () => stand(look, seat).optionsFor(seat >> 1, sideOf(seat)));
  const enters = o => o.action === "enter" || (!o.action && o.node.ty === "submissions");
  // The ways out of a finish. (No move leads into a finish the ruleset leaves out; the test keeps count.)
  const escapes = finish => once("out", finish, () => look.submissionDefenses({ ty: "submissions", idx: finish, pi: nodes[finish].pi, cal: { defenses: ways.get(finish) } }));
  // The other player gets out of your finish: they stand where the way leads, and you across from them.
  const across = way => {
    const n = nodes[way.res], role = ngOddsFlip(way.destinationRole);
    return arrive(n.role === role || !(n.pi >= 0) ? n.idx : n.pi, role);
  };
  // An outcome table as [share, where it leads, the outcome]: nothing written means the move does what its name says (no outcome).
  const rows = t => (!t.outcomes.length ? [[1, null]] : !(t.total > 0) ? [[1, t.outcomes[0]]] : t.outcomes.map((o, i) => [t.weights[i] / t.total, o]))
    .filter(r => r[0]).map(([p, o]) => [p, o ? app.resolveOutcomeTo(o.to) : { idx: -1 }, o]);
  // Every row below is [share, clock, seat, what the place is worth to you there].
  const landing = (p, idx, role) => [p, NG_ODDS_CLOCK, arrive(idx, role), worth(idx, role)];

  // What move `o` of yours leads to, its chance left out: the rows of a landing and those of a miss, each adding up to 1. A
  // landing that taps the opponent has no clock; a miss gives the opponent the move, at the seat it names.
  const results = (seat, o, skew) => [true, false].map(lands => {
    const idx = seat >> 1, side = sideOf(seat), n = o.node;
    return rows(K.ngKnowledgeOutcomeWeights(n, lands, skew)).map(([p, r, out]) => {
      if (lands && (r.terminal || (!out && n.ty === "submissions"))) return [p, 0];
      const to = r.idx >= 0 ? app.canonicalState(r.idx, r.role || side) : lands && o.res >= 0 ? o.res : idx, finish = finishAt(to);
      if (lands) return landing(p, to, r.role || (finish ? finish.fromRole : app.performerRole(n.t, n.ty) || side));
      if (to === idx) return [p, NG_ODDS_NOW, seat];
      const role = r.role || (finish ? ngOddsFlip(finish.fromRole) : side);
      return [p, NG_ODDS_NEXT, seatAt(app.canonicalState(to, role), role)];
    });
  });
  // What the opponent's positional move `k` leads to while you stand at `seat`, against your defence of it.
  const answers = (seat, k, own, skew, defence) => {
    const idx = seat >> 1, n = own ? own.node : nodes[k], res = own ? own.res : look.resultPos(k, idx), by = app.performerRole(n.t, n.ty);
    return rows(K.ngKnowledgeOpponentWeights(K.ngKnowledgeRulesetTable(n, app._giMode), skew, defence)).map(([p, r]) => {
      const to = r.terminal ? idx : r.idx >= 0 ? r.idx : res >= 0 ? res : idx, finish = finishAt(to), theirs = finish ? finish.fromRole : r.role || by;
      return landing(p, to, theirs ? ngOddsFlip(theirs) : sideOf(seat));
    });
  };
  // The opponent's choice while you stand at `seat`: finishes, positional moves, and how good each of those is for the opponent.
  const foes = (seat, belt) => once("foes" + (belt ? belt.beltId : ""), seat, () => {
    const foe = stand(look, seat, { _beltTest: belt })._oppOptions();
    foe.chance = look._oppFinishChance(foe.subs, foe.trans);
    foe.lead = new Map(foe.trans.map(k => [k, look.oppVal(nodes[foe.ownAt.has(k) ? foe.ownAt.get(k).res : look.resultPos(k, seat >> 1)] || nodes[k])]));
    const top = [...foe.lead.values()].sort((a, b) => b - a);
    foe.tied = top[2] === top[3] && top.length > 3;   // more than three equally good: the order of the opponent's hand decides
    return foe;
  });

  /**
   * ONE ROLL OF ONE PLAYER, from the move it stands at: this roll's length and opponent, the combo, the belt test, and what the
   * player knows now. Every value is read from the app while it runs, so the caller drops the work when any of them changes.
   */
  return function* (later = 0) {
    const cap = app.maxMoves, belt = app._beltTest || null, sharp = { ...app._sharp }, skew = K.ngKnowledgeSkew(app._combo || 0), start = Math.min(app.moveCount || 0, cap);

    // WHAT YOU KNOW. A recent answer is worth less with every place you arrive at; `age` counts the arrivals until nothing is left.
    let oldest = 0;
    for (const key in sharp) while (K.ngKnowledgeSharpAfter(sharp[key], oldest) > 0) oldest++;
    const older = age => Math.min(age + 1, oldest), known = {};
    const bonus = (key, age) => key ? (known[key] ||= [])[age] ??= app.mastery(key) + K.ngKnowledgeSharpAfter(sharp[key] || 0, age) : 0;
    // The fork that stands somewhere with a deck read (`_posKey`), some arrivals from now. Two of the app's answers are the same
    // for a whole hand and are asked per card: a move's deck, and how far the hand's average has moved. It remembers them.
    const at = Object.assign(Object.create(app), { fx() {}, _relaxedBeat: 1, deckKeyFor: n => deck(n.idx),
      stateBonus(key) { return bonus(key, this._age); }, _evShift(key, k) { return this._shift ??= app._evShift.call(this, key, k); } });
    const settle = (seat, _posKey, _age, _qMod) => stand(at, seat, { _posKey, _age, _qMod, _shift: null });
    // On points only a belt test can be won, and there a roll that runs out below the mark is lost.
    const verdict = value => !belt ? 0 : Math.round(value * 100) / 100 >= belt.pointsWin ? 1 : -1;

    // THE UNKNOWNS: a place and what of the past still matters there. Three kinds, and within one move each leans only on the
    // kinds before it: caught in a finish · the opponent to move · you to move. Each holds its choices, one per move you could
    // pick (the opponent has one: the average). A choice is a flat list: won for sure, lost for sure, then per way on: its share,
    // the clock, the unknown it leads to, and the verdict if the clock ends the roll there.
    const makes = [], kinds = [], keys = [], choices = [], index = [new Map(), new Map(), new Map()];
    const unknown = (kind, key, make) => {
      let u = index[kind].get(key);
      if (u === undefined) { index[kind].set(key, u = makes.length); makes.push(make); kinds.push(kind); keys.push(key); }
      return u;
    };
    const choicesOf = u => choices[u] ||= makes[u]();
    // Where you stand after arriving. `from` is the deck you last read: it is what you have while a finish's own deck is not loaded.
    const land = (seat, age, from) => seat < 0 ? caught(-1 - seat, age, from) : yours(seat, older(age));
    const onward = (seat, age, from) => [0, 0, 1, NG_ODDS_NEXT, land(seat, age, from), 0];
    const add = (list, share, rows, age, from) => { for (const [p, clock, seat, value] of rows) list.push(share * p, clock, land(seat, age, from), verdict(value)); return list; };

    // CAUGHT: each way out works or you tap.
    const escape = (finish, way, _panicKey, _age) =>
      Object.assign(at, { _defendSub: finish, playerRole: ngOddsFlip(nodes[finish].fromRole), _panicKey, _age }).escapeChance(way);
    const freed = (way, age, from) => onward(arrive(way.res, way.destinationRole), age, from);
    const caught = (finish, age, from) => {
      const own = app.defendKeyFor(nodes[finish]), key = !app._deckHasCards(own) && from && app._deckHasCards(from) ? from : own, more = bonus(key, age), k = finish * NG_ODDS_AGES + age;
      return unknown(0, more ? k + "," + more : k, () => escapes(finish).map(way => mix(escape(finish, way, key, age), freed(way, age, own), [0, 1])));
    };

    // THE OPPONENT TO MOVE, `from` the deck you read before.
    const reply = (seat, k, own, age) => {
      const defence = bonus(K.ngKnowledgeOpponentDefenseKey(own ? own.node : nodes[k]), age);
      return once("reply" + skew + "," + defence, seat * nodes.length + k, () => answers(seat, k, own, skew, defence));
    };
    const theirs = (seat, age, from, qMod) => {
      const finish = finishAt(seat >> 1);
      if (finish && sideOf(seat) !== finish.fromRole) return caught(finish.idx, age, from);
      // Your own odds, and the question's penalty with them, matter to the opponent only where the order of their hand decides.
      const foe = finish ? {} : foes(seat, belt), k = seat * NG_ODDS_AGES + age, read = from && app._deckHasCards(from);
      return unknown(1, read || foe.tied ? [k, read && from, foe.tied && [bonus(from, age), qMod]] + "" : k, () => {
        const list = [0, 0];
        if (finish) { const all = escapes(finish.idx); for (const way of all) list.push(1 / all.length, NG_ODDS_NEXT, land(across(way), age, from), 0); return [list]; }
        const { subs, ownAt, chance, lead } = foe, trans = foe.tied ? settle(seat, from, age, qMod)._oppOptions().trans : foe.trans;
        if (!subs.length && !trans.length) { const v = verdict(worth(seat >> 1, sideOf(seat))); return [[v > 0 ? 1 : 0, v < 0 ? 1 : 0]]; }
        const best = [...trans].sort((a, b) => lead.get(b) - lead.get(a)).slice(0, 3);   // the three best for the opponent
        for (const k of subs) list.push(chance / subs.length, NG_ODDS_NOW, caught(finishAt(k).idx, age, from), 0);
        for (const k of best) add(list, (1 - chance) / best.length, reply(seat, k, ownAt.get(k), age), age, from);
        return [list];
      });
    };
    // One card of the opponent's, played now.
    const threat = (seat, o, age, from) => finishAt(seat >> 1) ? onward(across(o), age, from)
      : o.node.ty === "submissions" ? [0, 0, 1, NG_ODDS_NOW, caught(finishAt(o.idx).idx, age, from), 0]
      : add([0, 0], 1, reply(seat, o.idx, o.node.here != null ? o : null, age), age, from);

    // YOU TO MOVE: a move lands or misses; stepping into a finish is certain.
    const play = (seat, o) => enters(o) ? arrive(o.idx, o.node.fromRole) : results(seat, o, skew);
    const plays = seat => once("plays" + skew, seat, () => moves(seat).map(o => play(seat, o)));
    const halves = (seat, play, age, from, qMod) => {
      if (!play.length) return [onward(play, age, from)];
      const lands = [0, 0], misses = [0, 0];
      for (const r of play[0]) if (r[1]) add(lands, 1, [r], age, from); else lands[0] += r[0];
      for (const [p, clock, to] of play[1]) misses.push(p, clock, theirs(to, age, from, qMod), 0);
      return [lands, misses];
    };
    const mix = (p, a, b) => {
      if (!b) return a;
      const list = [p * a[0] + (1 - p) * b[0], p * a[1] + (1 - p) * b[1]];
      for (const half of [a, b]) for (let i = 2; i < half.length; i += 4) list.push((half === a ? p : 1 - p) * half[i], half[i + 1], half[i + 2], half[i + 3]);
      return list;
    };
    const chances = (seat, own, key, age, qMod) => { settle(seat, key, age, qMod); return own.map(o => enters(o) ? 1 : at.moveChance(o.node)); };
    const odds = {};   // a hand that holds nothing you answered just now is worth the same at every age
    const yours = (seat, age) => unknown(2, seat * NG_ODDS_AGES + age, () => {
      const key = deck(seat >> 1).key, own = moves(seat), when = sharp[key] || own.some(o => sharp[deck(o.idx).key]) ? age : oldest;
      const p = odds[seat * NG_ODDS_AGES + when] ||= chances(seat, own, key, when, 0);
      return plays(seat).map((play, i) => mix(p[i], ...halves(seat, play, age, key, 0)));
    });

    // WHERE THE ROLL CAN STAND at every move from now on. With nothing answered lately: anywhere a hand can be dealt, so the sum
    // can start before the roll has a place. Else from where you stand, and then what the opponent's cards show counts too: any of
    // them may be read out later.
    const need = [], here = (age, later) => {
      if (!nodes[app.currentPos]) return [];
      const seat = arrive(app.currentPos, app.playerRole);
      return [seat < 0 ? caught(-1 - seat, age, app._defendSub == null ? app._posKey : app._panicKey) : yours(seat, Math.min(age + later, oldest))];
    };
    const seeds = here(0, later).concat(oldest ? [] : nodes.flatMap(n => {
      const finish = finishAt(n.idx), role = !finish ? n.role : n === finish ? n.fromRole : ngOddsFlip(finish.fromRole);
      return n.ty === "transitions" || !app.rsAllows(n) || app.canonicalState(n.idx, role) !== n.idx ? [] : [land(arrive(n.idx, role), 0)];
    }));
    // With recent answers the opponent's cards at `u` count as well.
    const shown = [], threats = u => {
      const seat = keys[u] / NG_ODDS_AGES | 0;
      return shown[u] ||= kinds[u] < 2 ? [] : once("cards", seat, () => stand(look, seat).opponentThreats(seat >> 1)).map(o => threat(seat, o, keys[u] % NG_ODDS_AGES, deck(seat >> 1).key));
    };
    let work = 0;
    const tired = cost => (work += cost) > NG_ODDS_PIECE && !(work = 0);
    for (let move = start; move <= cap; move++) {
      const over = move + 1 >= cap, now = need[move] ||= new Set(move === start ? seeds : []), next = need[over ? cap : move + 1] ||= new Set();
      const mark = list => { for (let i = 2; i < list.length; i += 4) if (list[i + 1] !== NG_ODDS_CLOCK || !over) (list[i + 1] === NG_ODDS_NOW ? now : next).add(list[i + 2]); };
      for (const u of now) {
        if (tired(choices[u] ? .05 : 1)) yield;
        choicesOf(u).forEach(mark);
        if (oldest) threats(u).forEach(mark);
      }
    }
    // each kind leans only on the kinds before it
    const inOrder = move => [0, 1, 2].flatMap(kind => [...need[move]].filter(u => kinds[u] === kind));

    // WHAT A CHOICE IS WORTH at a move, left in `w` (won) and `l` (lost). A place the layout has not met (one reached with a
    // question's penalty, say) is worked out on the spot; it leads to places the layout knows, and one that does not is an error.
    const levels = [], level = () => ({ win: Array(makes.length).fill(NaN), loss: Array(makes.length).fill(NaN) });
    let w, l;
    const weigh = (list, move) => {
      const over = move + 1 >= cap, now = levels[move], next = levels[over ? cap : move + 1];
      let a = list[0], b = list[1];
      for (let i = 2; i < list.length; i += 4) {
        const share = list[i], clock = list[i + 1], to = list[i + 2], v = clock === NG_ODDS_NOW ? now : next;
        if (over && clock === NG_ODDS_CLOCK) { if (list[i + 3] > 0) a += share; else if (list[i + 3]) b += share; continue; }
        if (!(v.win[to] >= 0)) {
          if (v.win[to] < 0) throw new Error("hand-odds: a place the roll does not reach");
          v.win[to] = -1; choose(to, v === now ? move : over ? cap : move + 1);
        }
        a += share * v.win[to]; b += share * v.loss[to];
      }
      w = a; l = b;
    };
    // The best choice at a place, and among equally good ones the one that is submitted least. None: the roll starts again, and
    // nobody has won.
    const choose = (u, move) => {
      let best = -1, least = 0;
      for (const list of choicesOf(u)) {
        weigh(list, move);
        if (w > best + NG_ODDS_SAME || (w >= best - NG_ODDS_SAME && l < least)) least = l;
        if (w > best) best = w;
      }
      levels[move].win[u] = Math.max(best, 0); levels[move].loss[u] = least;
    };

    // THE LAST MOVE GOES ROUND IN CIRCLES: out of one finish into another and back, and the clock is not looked at in between. A
    // play that only goes round looks as good as the best play there, and is submitted by nobody, but it never ends. So every
    // place keeps the play it has until another is STRICTLY better: first the wins, up from nothing; then, among the plays that
    // win as often, the losses, down from certain. That way no circle closes (the test follows the plays and counts what they
    // collect). Rounds that only follow the plays taken are most of the way for a tenth of the work; a round over ALL ends it.
    const last = levels[cap] = level(), taken = [], order = inOrder(cap);
    for (const kept of [last.win, last.loss]) {
      const wins = kept === last.win;
      for (const u of order) { taken[u] ||= 0; kept[u] = wins || !choices[u].length ? 0 : 1; }
      for (let rounds = 0, all = true, moved = 1; moved > NG_ODDS_SETTLED || !all; rounds++) {
        if (rounds > NG_ODDS_ROUNDS) throw new Error("hand-odds: not settled");
        all = !rounds || moved <= NG_ODDS_SETTLED; moved = 0;
        for (const u of order) {
          const own = choices[u];
          if (!own.length) continue;
          if (tired(all ? .05 : .01)) yield;
          weigh(own[taken[u]], cap);
          let best = wins ? w : l;
          if (all) own.forEach((list, c) => {
            weigh(list, cap);
            if (wins ? w > best + NG_ODDS_SETTLED : w >= last.win[u] - NG_ODDS_SAME && l < best - NG_ODDS_SETTLED) { best = wins ? w : l; taken[u] = c; }
          });
          moved = Math.max(moved, Math.abs(best - kept[u]));
          kept[u] = best;
        }
      }
    }
    // EVERY MOVE BEFORE IT, once over.
    for (let move = cap; move-- > start;) {
      levels[move] = level();
      for (const u of inOrder(move)) { if (tired(.05)) yield; choose(u, move); }
    }

    /**
     * THE NUMBERS OF A HAND as the app dealt it: `own` your cards, `threats` the opponent's (none while you are caught), in their
     * order, for the place, the move, the deck and the question's penalty the app stands at, `age` arrivals after this sum began.
     * One card: { win, loss, lands, winIfLands, winIfMisses, works } (`works`: the finish an entry leads to, once you are in).
     */
    const read = (own, threats, age = 0) => {
      const key = app._posKey, qMod = app._qMod || 0, move = Math.min(app.moveCount || 0, cap), seat = arrive(app.currentPos, app.playerRole), finish = -1 - seat;
      age = Math.min(age, oldest);
      const worthOf = list => { weigh(list, move); return { win: ngOddsWhole(w), loss: ngOddsWhole(l) }; };
      const card = (lands, a, b, works) => {
        const good = worthOf(a), bad = b ? worthOf(b) : { win: 0, loss: 0 };
        return { win: ngOddsWhole(lands * good.win + (1 - lands) * bad.win), loss: ngOddsWhole(lands * good.loss + (1 - lands) * bad.loss), lands, winIfLands: good.win, winIfMisses: b ? bad.win : null, works };
      };
      if (seat < 0) return { threats: [], own: own.map(way => card(escape(finish, way, app._panicKey || app.defendKeyFor(nodes[finish]), age), freed(way, age, key), [0, 1])) };
      const odds = chances(seat, own, key, age, qMod);
      return {
        own: own.map((o, i) => {
          const inside = play(seat, o), [a, b] = halves(seat, inside, age, key, qMod);
          if (b) return card(odds[i], a, b);
          // the finish as you will be offered it: its own deck, one arrival later
          return card(1, a, null, settle(inside, deck(inside >> 1).key, older(age), 0).moveChance(o.node));
        }),
        threats: threats.map(o => worthOf(threat(seat, o, age, key))),
      };
    };
    // Whether the sum holds the landing where the app stands: after a jump to another place it may not.
    read.covers = (age, later) => { const now = need[Math.min(app.moveCount || 0, cap)]; return !!now && here(Math.min(age, oldest), later).every(u => now.has(u)); };
    return read;
  };
}

// HOW LONG THE SUM WORKS BEFORE THE PAGE GETS ITS TURN, in ms (one piece of work may run over). Between two turns the page draws, and on a
// slow machine that takes longer than the work: with pieces of 14 ms against 50 ms of drawing the sum of a new roll (0.1 s of work, 0.4 s
// on a phone four times slower) was not there at the landing's bound. So a piece lasts as long as the page itself has just taken, within
// limits: with a hand waiting for it (a landing, or one dealt again for another ruleset) or no numbers on the table yet, from NG_ODDS_HURRY
// up to NG_ODDS_LONGEST; beside a roll a third of it, from NG_ODDS_BREATH up to NG_ODDS_HURRY. In a tab nobody is looking at, where a timer runs once a second, it works in one go.
const NG_ODDS_BREATH = 6, NG_ODDS_HURRY = 14, NG_ODDS_LONGEST = 30;
// A PAGE THAT IS BEHIND WITH ITS DRAWING LETS NO TIMER THROUGH (v1.430.1): the browser serves its late frames first. While the map opened on a
// computer four times slower, 12 frames went by with 7 pieces. So a frame that comes this long after the last piece, in ms, takes the next along.
const NG_ODDS_BEHIND = 50;
// BEFORE THE PAGE'S FIRST ROLL ONLY A SLOW PAGE WORKS AHEAD (`_drawAhead`): a frame this long, in ms, takes a piece along, a shorter one
// none, and from the second on the page is a slow one and works as it does after the roll's start. On a quick machine the sum is ready in
// time from the roll's start, and its opening keeps its frames as they were.
const NG_ODDS_SLOW = 100;

/**
 * THE HAND'S NUMBERS FOR THE APP: one sum, kept in step with the roll and the player's record, and the words a card shows.
 * `ways` and `graph` are the build's (the text above, and the hash of the graph file it was made from): on another graph file there
 * are no numbers, never wrong ones. `done()` is called whenever the sum has come to rest.
 *   changed()           something the sum reads may have changed
 *   ready(later)        nothing to wait for: the hand can be read, or there will be no numbers. `later`: 1 when the landing's own
 *                       arrival is still to be counted (`decaySharp`), else 0
 *   want(later)         see to it that a sum for that landing is on its way · finish(later): the same in one go, then `ready` (tests)
 *   busy()              a sum is on its way (the plan's own sums wait for it, `ngGameplanStudyLiveBusy`)
 *   lost()              there will be no numbers: "broken", or "graph" when the graph file is not the build's; else ""
 *   hand(own, threats, table)  `table`: your cards as they lie, once the hand is on the table. { cards: Map of the options to what their cards show, best, order, danger }, or null
 */
export function ngHandOdds(app, K, ways, graph, done) {
  let nodes, frame, board, stamp, sharp, age, steps, read, timer, late, dirty, broken;
  // What a sum is made of, and nothing else: a roll that begins with the length and the opponent already summed for goes on with that sum
  // (`_drawAhead`, the page's first). For somebody with recent answers a sum leans on the place too, so one begun without a place is over
  // once there is one. Which decks are loaded counts only while you are caught, and only for somebody who knows something.
  const record = () => {
    const decks = app.flashcards?.decks || {}, prep = app._knowledgePrep() || {}, knows = k => prep[k] || sharp[k];
    return JSON.stringify([app.currentPos == null && Object.keys(app._sharp || {}).length > 0, app.maxMoves, app.aiSkill, app._combo || 0, app._beltTest?.beltId, prep, app.userMods, app._filmLook,
      Object.keys({ ...prep, ...sharp }).length ? Object.keys(decks).filter(k => app._deckHasCards(k) && (k.endsWith("|Defender") || knows(k))) : 0]);
  };
  // Is the sum there still true? The recent answers fade with every arrival; how far they have tells how many there were.
  const fits = () => {
    if (!(steps || read) || nodes !== app.nodes || frame !== app._giMode || stamp !== record()) return false;
    const live = app._sharp || {}, keys = Object.keys({ ...sharp, ...live }), from = age;
    for (; age < from + 9; age++) if (keys.every(k => Math.abs((live[k] || 0) - K.ngKnowledgeSharpAfter(sharp[k] || 0, age)) < 1e-9)) return true;
    return false;
  };
  const file = () => { const g = app._gameValueGraph; return g?.status === "verified" ? g.hash === graph : g?.status === "unavailable" ? false : null; };   // null: not known yet
  const lost = () => broken ? "broken" : file() === false ? "graph" : "";
  // Nothing to sum: a study, a bare map, a place looked at before any roll has begun. Then nothing is coming, and no landing waits.
  const none = () => !!lost() || !!app._studyRoll || !app.nodes || !app.maxMoves;
  const begin = later => {
    steps = read = null;
    if (none()) return;
    if (nodes !== app.nodes || frame !== app._giMode) { nodes = app.nodes; frame = app._giMode; board = ngOdds(app, ngOddsWays(ways, nodes), K); }
    sharp = { ...app._sharp }; stamp = record(); age = 0; steps = board(later);
  };
  const work = ms => {
    const end = performance.now() + ms; let r;
    do r = steps.next(); while (!r.done && performance.now() < end);
    if (r.done) { read = r.value; steps = null; }
  };
  // The game goes on without numbers when the sum breaks, and says so once.
  const safely = act => {
    try { return act(); } catch (error) {
      broken = error; steps = read = null; console.warn("[neural] win chances:", error); app.fx("hand_odds_broken", { reason: error.message });
      return null;
    }
  };
  const breath = page => {
    const within = (ms, low, high) => Math.min(Math.max(ms, low), high);
    return globalThis.document?.hidden ? Infinity : app._waitingSubmission || app._againGo || !app._handNumbers?.() ? within(page, NG_ODDS_HURRY, NG_ODDS_LONGEST) : within(page / 3, NG_ODDS_BREATH, NG_ODDS_HURRY);
  };
  let slow = 0;   // long frames seen before the first roll
  const early = () => slow < 2 && !!app._ahead && !app.introDone;
  const breathe = () => {
    if (timer || late && early()) return;
    let from = performance.now(); const frames = globalThis.requestAnimationFrame;   // the page's turn begins
    const turn = () => {
      clearTimeout(timer); if (late) cancelAnimationFrame(late); timer = late = 0;
      if (app.__ngDestroyed) return;
      safely(() => { if (dirty && !fits()) begin(0); dirty = false; if (steps) work(breath(performance.now() - from)); });
      if (steps) breathe(); else done();
    };
    const look = () => {
      const now = performance.now(), ahead = early();
      if (now - from >= (ahead ? NG_ODDS_SLOW : NG_ODDS_BEHIND)) { if (ahead) slow++; return turn(); }
      if (ahead) from = now;   // each frame by itself
      late = frames(look);
    };
    if (late) cancelAnimationFrame(late);
    late = frames ? frames(look) : 0;
    if (!late || !early()) timer = setTimeout(turn);
  };
  // A look that finds the sum still true answers the question a change had raised: what is read off it now is not on its way to change.
  const holds = later => { if (steps || !fits()) return false; dirty = false; return read.covers(age, later); };
  const want = later => { if (!(steps ? fits() : holds(later))) begin(later); };
  const pct = v => app.choicePercent(ngOddsWhole(v));
  // Endpoints have places of their own: <1% stands above 0%, >99% below 100%. Cards that print the same keep the
  // places they have on the table, or their dealt order while the hand is not laid down yet, the suggested one too: a sort that only
  // swaps equals is none.
  const bin = v => v > 0 && v < .005 ? .5 : v < 1 && v >= .995 ? 99.5 : Math.round(v * 100);
  const ranked = (list, of, up) => list.map((o, i) => [up * bin(of[i].win), i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(r => r[2]);
  const end = c => ["you get submitted " + pct(c.loss), "nobody taps " + pct(1 - c.win - c.loss)];
  // HOW THE CARD'S NUMBER IS MADE, in plain words: how often it lands times the win chance if it does, and the same for a miss. A step
  // into a finish is certain, so its lines name the finish that follows, never "100%", which read as a success rate.
  const words = (o, c) => {
    const kind = app.choiceKind(o), escape = kind === "escape", what = "The " + (kind === "transition" ? "move" : kind), { lands, winIfLands: a, winIfMisses: b } = c;
    const then = v => v === 1 ? "you win" : v === 0 ? escape ? "you are submitted" : "you do not win" : "then you win " + pct(v), lines = [];
    if (c.works != null) lines.push("You step into the submission: certain, no roll.", "Then the finish works " + pct(c.works) + " when you go for it.",
      "From there, your win chance with your best play is " + pct(a) + ".");
    else {
      if (lands > 0) lines.push(what + (escape ? " works (" : " lands (") + pct(lands) + "): " + then(a) + ".");
      if (lands < 1) lines.push(what + (escape ? " fails (" : " misses (") + pct(1 - lands) + "): " + then(b) + ".");
      if (lands > 0 && lands < 1) lines.push(pct(lands) + " × " + pct(a) + " + " + pct(1 - lands) + " × " + pct(b) + " ≈ " + pct(c.win) + " win chance.");
    }
    return "Win chance " + pct(c.win) + "\n" + lines.join("\n") + "\nY" + end(c).join(" · ").slice(1) + ".";
  };
  // THE SUGGESTED CARD: the most wins, then the fewest losses. Of several with exactly its figures the first by name, which is how the
  // solver chose (mdp-model.src.js sorts its actions by id: the move, its kind, where it leads); two ways out of a finish into one
  // place have the same name, and the first dealt of them is taken. If you have not played that one but another of them, that other (v1.423.0).
  const pick = (own, of) => {
    const near = (a, b) => Math.abs(a - b) < NG_ODDS_SAME, best = of.reduce((x, c) => near(c.win, x.win) ? c.loss < x.loss - NG_ODDS_SAME ? c : x : c.win > x.win ? c : x);
    const equal = own.filter((_, i) => near(of[i].win, best.win) && near(of[i].loss, best.loss)); if (equal.length < 2) return equal[0];
    const name = o => JSON.stringify([o.node.id, app.choiceKind(o), o.action !== "finish" && app.nodes[o.res]?.id || null]), first = equal.reduce((a, b) => name(b) < name(a) ? b : a);
    const hands = Object.values(app.flowCounts()), played = o => o.node.o != null && hands.some(h => h[o.node.o]);
    return played(first) ? first : equal.find(played) || first;
  };
  const ready = later => none() || !!file() && !!safely(() => holds(later));
  return {
    changed() { dirty = true; breathe(); },
    ready,
    want(later) { safely(() => want(later)); if (steps) breathe(); },
    finish(later) { safely(() => { for (let i = 0; i < 2 && !holds(later); i++) { want(later); while (steps) work(1e9); } }); return ready(later); },
    busy: () => !!(steps || dirty),
    lost,
    hand: (own, threats, table) => safely(() => {
      if (!own.length || !file() || !holds(0)) return null;
      const r = read(own, threats, age), best = pick(own, r.own), cards = new Map();
      own.forEach((o, i) => { const c = r.own[i]; cards.set(o, { win: c.win, value: pct(c.win), works: c.works, tooltip: words(o, c), suggested: o === best }); });
      r.threats.forEach((c, i) => cards.set(threats[i], { win: c.win, value: pct(c.win),
        tooltip: "If they try this, you win " + pct(c.win) + " (" + end(c).join(", ") + "), with your best play from there." }));
      const lie = table?.length === own.length && table.every(o => cards.has(o)) ? table : own;
      return { cards, best: cards.get(best), order: ranked(lie, lie.map(o => cards.get(o)), -1), danger: r.threats.length ? ranked(threats, r.threats, 1) : threats };
    }),
  };
}
