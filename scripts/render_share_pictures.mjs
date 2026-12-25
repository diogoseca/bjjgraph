// The Node half of the share pictures: the map as the app holds it, and one place's two layers as display lists.
//
//   node scripts/render_share_pictures.mjs <graph-data.json> <out dir> [shots.json]
//
// Always writes scene.json: where every orb stands and what each place lights (its key and its layout are made from that alone,
// scripts/_share_pictures.py). With shots, also <name>-dim.json (the whole map, the lit places left out) and <name>-lit.json
// (the place, its other seat and its moves, through the app's own passes). shots.json: what `shot_of` in
// scripts/render_share_pictures.py writes.
//
// WHAT A PLACE LIGHTS, strongest first. A position: its moves, by how often each is tried times how often it lands (the app's
// `_edgeW`). A technique or a submission: the seat it starts from, then the seats it lands in. A seat with no move in no-gi
// (Demi Guard) lights its gi moves: gi attempts times the move's gi rate, and says so (`gi`).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mapOf, recorder } from "./_map_recorder.mjs";

const [WIRE, OUT, SHOTS] = process.argv.slice(2);
const { app, node } = mapOf(WIRE);
const nodes = app.nodes, N = nodes.length;

const out = new Map();
for (const [k, w] of app._edgeW) { const a = Math.floor(k / N); if (w > 0) (out.get(a) ?? out.set(a, []).get(a)).push([nodes[k % N], w]); }
/** The gi hand of a seat, priced as `_edgeW` prices the no-gi one. */
function giMoves(n) {
  const rep = n.rep ? n.idx : n.pi, hand = app._evGi.get(`${rep}/${n.role}`);
  if (!hand) return [];
  return [...hand].map(([j, { att }]) => {
    const { successRateByRuleset: by, successRate } = nodes[j].cal ?? {}, rate = by?.gi ?? successRate;
    if (!(rate > 0)) throw new Error(`${n.id}: its gi move ${nodes[j].id} has no success rate`);
    return [nodes[j], (att / 100) * (rate / 100)];
  });
}
function lights(n) {
  const position = n.ty === "positions";
  let lit = out.get(n.idx) ?? [], gi = false;
  if (position && !lit.length) { lit = giMoves(n); gi = lit.length > 0; }
  // equal strengths: by id, never by the node's index, which one new file renumbers
  lit = lit.toSorted((a, b) => b[1] - a[1] || (a[0].id < b[0].id ? -1 : 1));
  const top = lit[0]?.[1];
  lit = lit.map(([m, w]) => [m.id, w / top, position ? "move" : "land"]);
  // the app's own answer, and the seat with it: a move of the bottom player starts from Bottom. (posNodeForId alone gives the pair's
  // Top: until v1.421.0 this read that, and 603 of 1,298 techniques said "From ... Top" for a move Top does not do)
  // Asked only when its position is on the map: without one the app falls back to any neighbour, which would be a guess here.
  const from = position || app.posNodeForId(n.fromPositionId) < 0 ? -1 : app.techniqueOrigin(n).idx;
  if (from >= 0) lit = [[nodes[from].id, 1, "start"], ...lit.filter(([id]) => id !== nodes[from].id)];
  return { lit, ...(gi ? { gi } : {}) };
}
writeFileSync(join(OUT, "scene.json"), JSON.stringify({
  graphW: app.graphW,
  nodes: Object.fromEntries(nodes.map((n) => [n.id, { t: n.t, ty: n.ty, role: n.role ?? null, x: n.x, y: n.y, z: n.z, h: n.h, r: n.r, dom: n.dom, twin: nodes[n.pi]?.id ?? null }])),
  // both seats of a position; one entry for a technique or a submission, whose attacker and defender stand on one spot
  places: Object.fromEntries(nodes.filter((n) => n.ty === "positions" || n.rep).map((n) => [n.id, lights(n)])),
}));

const BG = [26, 26, 46];
for (const s of SHOTS ? JSON.parse(readFileSync(SHOTS, "utf8")) : []) {
  const f = node(s.place), twin = nodes[f.pi], moves = s.moves.map((m) => node(m.id)), lit = new Set(moves.map((m) => m.idx));
  // map size -> picture size, and the app's own shrinking of orbs far out
  const perUnit = s.w / s.vw, nodeK = Math.max(0.4, Math.min(1, s.vw / (app.graphW * 0.5)));
  // the seat is drawn at one size at every zoom, and its pair's gap opens with it (the app's own rule for a pair)
  const r = s.seatPx / (1.28 * nodeK * perUnit), hf = f.z ? f.h * (r / f.r) : 0;
  const cy = f.z ? f.y + f.z * f.h - f.z * hf * nodeK : f.y;
  for (const layer of ["dim", "lit"]) {
    // Everything below is STATE, put back after the frame; no pass of the app's draw is written a second time.
    const undo = [], keep = (o, k, v) => { const was = o[k]; undo.push(() => { o[k] = was; }); o[k] = v; };
    const css = layer === "lit" ? s.split * s.vw : s.w;                  // the lit layer past the zoom where the app splits a pair
    if (layer === "dim") {
      const bare = [f, twin, ...moves, ...(perUnit < 1.7 ? moves.map((n) => nodes[n.pi]) : [])];
      for (const n of bare) if (n) { keep(n, "r", 0); keep(n, "rSite", 0); }
    } else {
      const grow = (n, to) => { const ground = n.y + n.z * n.h, h = n.h * (to / n.r); keep(n, "h", h); keep(n, "y", ground - n.z * h); };
      const pair = [f, twin].filter(Boolean);
      for (const n of pair) { grow(n, r); keep(n, "r", n === f ? r : r * 0.92); keep(n, "rSite", n.r); }
      moves.forEach((n, i) => {
        const q = s.moves[i].px / (nodeK * perUnit);
        if (n.z && lit.has(n.pi)) grow(n, q);                            // both seats of a place lit: their gap opens too
        keep(n, "r", q); keep(n, "rSite", q);
      });
      const mask = new Uint8Array(N);
      for (const n of [...pair, ...moves]) mask[n.idx] = 1;
      const strongest = []; strongest[f.idx] = 1;
      keep(app, "_rulesetMask", () => mask);
      keep(app.adj, f.idx, moves.map((n) => n.idx));
      keep(app, "_edgeW", new Map(moves.map((n, i) => [f.idx * N + n.idx, s.moves[i].w]))); keep(app, "_maxW", strongest);
      // the app fills an orb at 62% of the frame's alpha. The lit ones are drawn at full strength, so the frame's alpha is
      // 1/0.62 and the other seat's colour is mixed toward the canvas by the share it loses
      const rgb = ([a, b, c]) => ({ r: a, g: b, b: c }), own = app._mapColor, colour = new Map(moves.map((n, i) => [n.idx, s.moves[i].colour]));
      keep(app, "_mapColor", function (n, lower) {
        if (colour.has(n.idx)) return rgb(colour.get(n.idx));
        const o = own.call(this, n, lower);
        return rgb([o.r, o.g, o.b].map((v, i) => 0.62 * v + 0.38 * BG[i]));
      });
      keep(app, "_mapFocusColor", () => rgb(s.seatColour));
    }
    const focus = layer === "lit" ? f.idx : -1;
    Object.assign(app, {
      W: css, H: (css * s.h) / s.w, dpr: (s.w * s.ss) / css, alpha: layer === "lit" ? 1 / 0.62 : 1, now: 100, startTime: 0, paused: true, pulse: null,
      activeMove: null, optionIdxs: [], ripples: [], trail: [], focusIdx: focus, currentPos: focus < 0 ? null : focus, playerRole: f.role || "top",
      cam: { cx: f.x, cy, vw: s.vw },
    });
    for (const n of nodes) n.lit = -99;
    const { ctx, ops, grads } = recorder();
    app.ctx = ctx; app.draw();
    const px = (n) => [(n.x - f.x) * perUnit + s.w / 2, (app._LY(n) - cy) * perUnit + s.h / 2];
    const at = layer === "lit" ? Object.fromEntries([f, ...moves].map((n) => [n.id, px(n)])) : undefined;
    if (layer === "lit") {
      const lines = grads.filter((g) => g.kind === "linear" && g.args[0] === f.x), off = Math.max(...lines.map((g) => Math.abs(g.args[1] - app._LY(f))));
      if (lines.length < moves.length || off > 0.01) throw new Error(`${s.place}: ${lines.length} lit links for ${moves.length} moves, the farthest starts ${off} map units from its orb`);
    }
    while (undo.length) undo.pop()();
    writeFileSync(join(OUT, `${s.name}-${layer}.json`), JSON.stringify({ w: s.w, h: s.h, dpr: app.dpr, scale: css / s.w, at, grads, ops }));
  }
}
