// G6 (v1.416.3; the owner, 22 Dec 2026, on the icon drawn from the map): THE LIT LINKS MEET IN THE ORB. The sixth instance of the
// trap in .claude/rules/traps-neural.md §6.2: the lit edges, their gradient, the hover's pulse and the edge anticipation ran between
// the STORED coordinates (`n.y`), while every orb is drawn at the frame's own lift (`LY(n)`), so at roll zoom the links of the place
// you stand on met beside it: above a top seat, below a bottom one.
// The real wire through the real ingest and the real `draw()`, on a recording context: an orb's centre is where the frame drew its
// shape, a link's ends are where the frame drew the line. Nothing here computes a position of its own.
// RED BEFORE (v1.416.2's source): every seat of a pair, for the lit links, the gradient, the pulse and the anticipation; a node
// with no pair starts its links in its orb there too, and ends them beside its neighbours, which have one.
// MUTANTS (each by hand on a copy of the source, each red here): either end of the line, either end of the gradient, either end of
// the anticipation, the pulse's points, back to the stored `.y`.
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIRE = JSON.parse(readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8"));
const src = readFileSync(process.env.LIT_LINKS_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });

/** every line stroked, with what it was stroked with; a gradient keeps its two ends */
function recorder(lines) {
  const state = {};
  let path = [];
  return new Proxy(state, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === "beginPath") return () => { path = []; };
      if (key === "moveTo" || key === "lineTo") return (x, y) => { path.push([x, y]); };
      if (key === "stroke") return () => { lines.push({ path: path.slice(), style: t.strokeStyle, width: t.lineWidth }); };
      if (key === "measureText") return (s) => ({ width: String(s).length * 6 });
      if (key === "createLinearGradient") return (...ends) => ({ ends, addColorStop() {} });
      if (key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, key, v) { t[key] = v; return true; },
  });
}

/** the app standing on `n`, its frame drawn once at a width of the map: the orbs' own centres, and every line */
function frame(pick, vw, more = () => {}) {
  const a = new Component({});
  Object.assign(a, { W: 1440, H: 900, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {} });
  a._nameBlocks = () => ({ blocks: [], l: 0, r: a.W, b: a.H, v: "" });
  a.ingest(structuredClone(WIRE));
  const n = pick(a);
  assert.ok(n, "premise: the place is in the wire");
  const lines = [], orbs = [];
  a.shapePath = (ctx, ty, x, y, r) => { orbs.push([x, y]); };
  Object.assign(a, { ctx: recorder(lines), dpr: 1, alpha: 1, now: 10, startTime: 0, focusIdx: n.idx, currentPos: n.idx, playerRole: "top", paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [] });
  a.cam = { cx: n.x, cy: n.y, vw: vw(a) };
  more(a, n);
  a.draw();
  assert.ok(orbs.length > 2, "premise: the frame drew the map's orbs");
  /** where the frame drew this node's orb: of the shapes at its x, no further from its stored place than its whole lift, the nearest
   *  (its mate's is further: a frame lifts each toward its own stored place). None: off the canvas, not drawn, nothing to meet */
  const centre = (m) => {
    const ys = orbs.filter(([x, y]) => x === m.x && Math.abs(y - m.y) <= Math.abs((m.z || 0) * (m.h || 0)) + 1e-6).map(([, y]) => y);
    return ys.length ? [m.x, ys.reduce((p, q) => (Math.abs(q - m.y) < Math.abs(p - m.y) ? q : p))] : null;
  };
  return { a, n, lines, centre };
}
const ROLL = (a) => a.graphW * a.ROLL_ZOOM, OVER = (a) => a.graphW;
const near = (p, q, what) => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6, `${what}: drawn at ${p.map((v) => v.toFixed(2))}, the orb at ${q.map((v) => v.toFixed(2))}`);
const top = (a) => a.nodes.find((n) => n.t === "Mount Top");   // (both members of a pair carry the map's one title)
// (every node of the wire has a pair, so the control takes one apart: its mate gone, no lift, drawn where it is stored)
const alone = (a) => { const n = top(a), m = a.nodes[n.pi]; m.x += 1e5; for (const q of [n, m]) { q.z = 0; q.pi = -1; } return n; };
const SEATS = [["a top seat", top], ["a bottom seat", (a) => a.nodes[top(a).pi]], ["a node with no pair", alone]];

/** the lit links of `n`: strokes made with a gradient, one per neighbour */
function links(f) {
  const all = [...f.a.adj[f.n.idx]].map((i) => f.a.nodes[i]), off = (l, m) => Math.abs(m.y - l.path[1][1]);
  return f.lines.filter((l) => l.style && l.style.ends).map((l) => ({ ...l, to: all.filter((m) => m.x === l.path[1][0]).sort((p, q) => off(l, p) - off(l, q))[0] }));
}

for (const [name, pick] of SEATS) for (const [zoom, vw] of [["roll zoom", ROLL], ["the overview", OVER]])
  test(`${name}, at ${zoom}: every lit link starts in the orb's centre and ends in its neighbour's`, () => {
    const f = frame(pick, vw), all = links(f), at = f.centre(f.n);
    assert.ok(all.length >= 1, "premise: the place has lit links");
    if (zoom === "roll zoom" && f.n.z) assert.ok(Math.abs(at[1] - f.n.y) * f.a.W / f.a.cam.vw > 4, "premise: at roll zoom the orb is not drawn at its stored coordinate");
    if (!f.n.z) near(at, [f.n.x, f.n.y], "a node with no pair keeps its stored place");
    let met = 0;
    for (const l of all) {
      near(l.path[0], at, "a link's near end");
      near(l.style.ends.slice(0, 2), at, "its gradient's near end");
      assert.ok(l.to, "premise: the link's other end is one of the neighbours");
      const end = f.centre(l.to);
      if (!end) continue;
      near(l.path[1], end, `a link's far end, ${l.to.t}`);
      near(l.style.ends.slice(2), end, `its gradient's far end, ${l.to.t}`);
      met++;
    }
    assert.ok(met >= 1, "at least one neighbour was drawn, so its end was judged");
  });

const seen = (a, n, m) => Math.abs(m.x - n.x) < a.cam.vw * 0.45 && Math.abs(m.y - n.y) < a.cam.vw * 0.45 * a.H / a.W;
for (const [name, pick] of SEATS.slice(0, 2)) {
  test(`${name}, at roll zoom: the edge a move is about to take tenses between the two orbs`, () => {
    let to;
    const f = frame(pick, ROLL, (a, n) => {
      to = a.nodes[[...a.adj[n.idx]].find((i) => a.nodes[i].z && seen(a, n, a.nodes[i]))];
      a.focusIdx = -1; a.pulse = { path: [n.idx, to.idx], seg: 0, t: 0, t0: a.now - 0.19, done: false };
    });
    // (its width: 3.4 to 1.2 px over 0.38 s, so 2.3 at the middle; no other line of the frame has it)
    const line = f.lines.filter((l) => l.path.length === 2 && Math.abs(l.width * f.a.W / f.a.cam.vw - 2.3) < 1e-6);
    assert.equal(line.length, 1, "premise: the tense edge is drawn, once");
    near(line[0].path[0], f.centre(f.n), "its near end");
    near(line[0].path[1], f.centre(to), "its far end");
  });

  test(`${name}, at roll zoom: the hover's pulse travels the lit link, orb to orb`, () => {
    let to;
    const f = frame(pick, ROLL, (a, n) => {
      const W = a._edgeW, NN = a.nodes.length;
      to = a.nodes[[...a.adj[n.idx]].find((i) => a.nodes[i].z && W.get(n.idx * NN + i) > 0 && seen(a, n, a.nodes[i]))];
      a._hoverLit = () => to.idx; a._reducedMotion = () => true;   // the way drawn still, end to end
      a._hover = { idx: to.idx, m: 1, s: 1, t: a.now, x: 0, y: 0 };
    });
    const p = f.a._lastHoverPulse;
    assert.ok(p && p.from, "premise: the way is drawn");
    near(p.from, f.centre(f.n), "the way starts");
    near(p.to, f.centre(to), "the way ends");
  });
}
