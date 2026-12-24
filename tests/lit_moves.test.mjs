// WHAT YOU CAN PLAY FROM HERE IS WHAT IS LIT (v1.428.1, `_plays` and `_way`, app.src.jsx). A place's list holds the moves people try
// from it; the hand deals the ones that start there. The map lit the whole list, each line by its share, so on 82 of 242 halves in gi
// and 64 of 218 in no-gi the brightest line led to a move with no card. Every half of the real wire, in both rulesets, through the real
// ingest and the real `draw()` on a recording context: how strong each line out of the place is DRAWN, against the hand the app deals there
// (`optionsFor`, what the cards are made from) and against the shares the WIRE carries (a place's `ew`), never against the app's own
// `_edgeW`. What a player sees, the cards and the lines together, is e2e/journeys/lit-moves.spec.ts; which way the lights run,
// tests/map_lights.test.mjs.
//
// MUTANTS of the source, each through LIT_MOVES_APP after a neutral control that stayed green, 24 Dec 2026; all 7 RED: the whole list lit
// (as before) · each line against the list's likeliest, not the hand's · the top side's moves for either side · where a move starts not
// asked · the answer kept when the ruleset changes · a card with no share left dark · a listed move with no card without its line.
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIRE = JSON.parse(readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8"));
const src = readFileSync(process.env.LIT_MOVES_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
globalThis.cancelAnimationFrame ??= () => {};

/** a context that keeps each gradient line stroked: where it ends, how strong (its strongest stop) and how wide */
function recorder(lines) {
  let to = null;
  return new Proxy({}, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === "lineTo") return (x, y) => { to = [x, y]; };
      if (key === "createLinearGradient") return (x0, y0, x, y) => ({ from: [x0, y0], a: 0, addColorStop(_o, c) { this.a = Math.max(this.a, +String(c).match(/,\s*([\d.e-]+)\)$/)[1]); } });
      if (key === "createRadialGradient") return () => ({ addColorStop() {} });
      if (key === "stroke") return () => { if (t.strokeStyle?.from) lines.push({ to, a: t.strokeStyle.a, w: t.lineWidth }); };
      if (key === "measureText") return (s) => ({ width: String(s).length * 6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(s).length * 6, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3 });
      return () => {};
    },
    set(t, key, v) { t[key] = v; return true; },
  });
}

function app(mode, wire = WIRE) {
  const a = new Component({}), lines = [];
  Object.assign(a, { W: 1280, H: 800, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => false });
  a._giMode = mode; a._hides = () => false; a._nameBlocks = () => ({ blocks: [], l: 0, r: a.W, b: a.H, v: "" });
  a.ingest(structuredClone(wire));
  assert.equal(a._giMode, mode, "premise: the ruleset asked for is the one drawn");
  Object.assign(a, { ctx: recorder(lines), _wayG: recorder([]), dpr: 1, alpha: 1, now: 10, startTime: 0, paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [] });
  /** the lines drawn from a place: neighbour, strength, width */
  const from = (n) => {
    Object.assign(a, { focusIdx: n.idx, currentPos: n.idx, playerRole: n.role }); a.cam = { cx: n.x, cy: n.y, vw: a.graphW * a.ROLL_ZOOM };
    lines.length = 0; a.draw();
    return a.adj[n.idx].map((i) => a.nodes[i]).map((m) => ({ m, ...lines.find((l) => l.to[0] === m.x && l.to[1] === a._LY(m)) })).filter((l) => l.a != null);
  };
  return { a, from };
}
/** the wire's shares out of a place for one side: node id -> share */
const HUB = new Map(WIRE.nodes.filter((h) => h.ty === "positions" && h.cal?.ew).map((h) => [String(h.posId).toLowerCase(), h]));
const shares = (n) => new Map((HUB.get(String(n.posId).toLowerCase())?.cal.ew || []).map(([i, w]) => [WIRE.nodes[i], w]).filter(([m]) => (m.fromRole === "bottom" ? "bottom" : "top") === n.role).map(([m, w]) => [m.id, w]));

for (const mode of ["gi", "nogi"]) test(`${mode}: on every half the lines lit are the moves the hand deals, by their shares, the brightest one of them, and every other line the faintest`, () => {
  const { a, from } = app(mode), rs = a._rulesetMask(), alike = []; let halves = 0, dealt = 0, listed = 0, least = 0;
  for (const n of a.nodes) {
    if (n.ty !== "positions" || !n.role || !rs[n.idx]) continue;
    const lines = from(n), hand = a.optionsFor(n.idx, n.role).map((o) => o.idx), wire = shares(n), at = `${n.id} (${mode})`; if (!hand.length) continue;
    // a card with no share on the wire (its table is no-gi's): as the least likely of the hand; no card with one: all alike
    const own = hand.map((i) => wire.get(a.nodes[i].id) || 0), known = own.filter(Boolean), low = known.length ? Math.min(...known) : 1, top = known.length ? Math.max(...known) : 1;
    const want = new Map(hand.map((i, k) => [i, (own[k] || low) / top])); if (!known.length) alike.push(n.id); else least += own.filter((w) => !w).length;
    halves++; dealt += hand.length; listed += lines.filter((l) => !want.has(l.m.idx) && wire.get(l.m.id) > 0).length;
    assert.deepEqual(hand.filter((i) => !lines.some((l) => l.m.idx === i)), [], `${at}: cards with no line on the map`);
    const best = lines.reduce((x, y) => (y.a > x.a ? y : x)); assert.ok(want.has(best.m.idx), `${at}: the brightest line leads to ${best.m.t}, which the hand does not deal`);
    for (const l of lines) { const rel = want.get(l.m.idx) || 0;
      assert.ok(Math.abs(l.a - (0.10 + 0.28 * rel)) < 2e-3, want.has(l.m.idx) ? `${at}: ${l.m.t} is drawn at ${l.a.toFixed(3)} for a share of ${rel.toFixed(2)} of the likeliest dealt` : `${at}: ${l.m.t} has no card, and its line is drawn at ${l.a.toFixed(3)}, not as faint as any other connection`); }
  }
  console.log(`# ${mode}: ${halves} halves with a hand, ${dealt} dealt lines (${least} lit as the least likely), ${listed} listed and not dealt; lit alike: ${alike.join(", ") || "none"}`);
  assert.ok(halves > 200, `halves looked at: ${halves}`); assert.ok(alike.length < 10, `halves whose hand has no share at all: ${alike.length}`); assert.ok(listed > 400, `premise: listed moves with no card: ${listed}`);
});

test("Triangle Escape Position, bottom: five moves listed, one card, and that one line is the bright one", () => {
  const { a, from } = app("gi"), n = a.nodes.find((m) => m.id === "Positions/Triangle-Escape-Position/Bottom"); assert.ok(n, "premise: the place is in the wire");
  const lines = from(n).sort((x, y) => y.a - x.a), wire = shares(n);
  assert.equal(lines.filter((l) => wire.has(l.m.id)).length, 5, "premise: five moves listed, each with its line");
  assert.deepEqual(a.optionsFor(n.idx, n.role).map((o) => o.node.t), ["Inverted Triangle"], "premise: one card");
  assert.equal(lines[0].m.t, "Inverted Triangle"); assert.ok(lines[0].a > 0.37 && lines[1].a < 0.11, `the one at full strength (${lines[0].a.toFixed(3)}), the next as any connection (${lines[1].a.toFixed(3)})`);
});

// Today no listing is dealt in no-gi alone and gi's own moves carry no share, so every place would be lit the same by an answer kept
// from the other ruleset. One is planted: Half Guard, top, loses its likeliest move in gi.
for (const [was, now] of [["gi", "nogi"], ["nogi", "gi"]]) test(`${was} changed to ${now}: the lines are those of an app that began in ${now}`, () => {
  const wire = structuredClone(WIRE), half = "half-guard", hub = wire.nodes.find((h) => h.ty === "positions" && String(h.posId).toLowerCase() === half), id = "Transitions/Underhook-Pass", look = (f) => { const n = f.a.nodes.find((m) => m.ty === "positions" && m.role === "top" && String(m.posId).toLowerCase() === half); return f.from(n).map((l) => `${l.m.id} ${l.a.toFixed(4)}`).sort(); };
  assert.ok(hub, "premise: the place is in the wire"); wire.nodes.find((m) => m.id === id).absentAt = { gi: [hub.posId] };
  const f = app(was, wire), before = look(f), want = look(app(now, wire)), strength = (ls) => +ls.find((l) => l.startsWith(id + " ")).split(" ")[1];
  assert.deepEqual([strength(was === "gi" ? before : want), strength(was === "gi" ? want : before)], [0.1, 0.38], "premise: the planted move is the brightest in no-gi and as any connection in gi");
  f.a._giMode = now; assert.deepEqual(look(f), want);
});
