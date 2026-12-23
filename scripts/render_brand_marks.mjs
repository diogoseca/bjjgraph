// Maintainer-only half of scripts/render_brand_marks.py: runs the app's OWN ingest() and draw() in
// Node against a recording 2D context (the way tests/neural_type_scale.test.mjs does) and writes each
// frame's canvas calls as a display list, so the site's mark is the map as the app draws it and not a
// second drawing of it. No browser and no site build.
//
//   node scripts/render_brand_marks.mjs <graph-data.json> <shots.json> <out dir>
//
// shots.json: [{ name, size, dpr, focus?, trail?, shiftY, cam }], cam one of
//   {cx, cy, vw} · {at: id, vw} (centred on that orb) · {pair: id, vw, dx} · {fitTrail: pad}
// Writes <name>.json per shot and scene.json (nodes, links, how strong each move is, the belt).
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { knowledgeSource } from "../tests/_knowledge_profile_harness.mjs";
import { ngGoldCache } from "../neural/src/mastery-gold.src.js";
import { NG_BELT_KNOT, ngBeltArtSVG } from "../neural/src/belt-art.src.js";

const [WIRE, SHOTS, OUT] = process.argv.slice(2);
const src = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const { Component, beltColors } = new Function(
  "DCLogic", "React", `${knowledgeSource}\n${src}\nreturn { Component, beltColors: NG_BELT_ROW_COLORS };`,
)(class DCLogic {}, { createRef: () => ({ current: null }) });

/** A 2D context that paints nothing and writes down everything. */
function recorder() {
  const ops = [], grads = [], state = {};
  const gradient = (kind, args) => {
    const id = grads.push({ kind, args, stops: [] }) - 1;
    return { __grad: id, addColorStop: (at, color) => { grads[id].stops.push([at, String(color)]); } };
  };
  const plain = (v) => (v && typeof v === "object" && "__grad" in v ? { grad: v.__grad } : v);
  const ctx = new Proxy(state, {
    get(t, key) {
      if (typeof key !== "string") return undefined;
      if (key in t) return t[key];
      if (key === "createLinearGradient") return (...a) => gradient("linear", a);
      if (key === "createRadialGradient") return (...a) => gradient("radial", a);
      if (key === "measureText") return (text) => ({ width: String(text).length * 7 });
      if (key === "getLineDash") return () => [];
      if (key === "canvas") return { width: 0, height: 0 };
      return (...a) => { ops.push([key, ...a.map(plain)]); };
    },
    set(t, key, value) { t[key] = value; ops.push(["=", key, plain(value)]); return true; },
  });
  return { ctx, ops, grads };
}

const app = new Component({});
Object.assign(app, { props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, d) => d, set() {} });
app.ingest(JSON.parse(readFileSync(WIRE, "utf8")));
// the overview's colours: a merged pair wears the two halves' pigments averaged (mastery-gold.js, lazy in the app)
Object.assign(app, { _mapPaintReady: true, _mapPaint: ngGoldCache(app), _warmMapPaint() {} });
// a still picture: nothing breathes, blinks or is named
Object.assign(app, {
  anim: (key, d) => (key === "idleBreath" ? 0 : d), _amb: () => 0, _syncSeatStars() {},
  _nameBlocks: () => ({ blocks: [], l: 0, r: app.W, b: app.H, v: "" }),
  cfg: () => ({ signalSpeed: 1, glow: 4.5, decisionTime: 3.4, cameraMode: "Hybrid", showLabels: false }),
});
const node = (id) => app.nodes.find((n) => n.id === id) ?? (() => { throw new Error(`no node ${id} on the map`); })();

const N = app.nodes.length;
writeFileSync(join(OUT, "scene.json"), JSON.stringify({
  nodes: app.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, z: n.z, h: n.h })), adj: app.adj,
  edgeW: [...app._edgeW].map(([k, w]) => [Math.floor(k / N), k % N, w]),
  belt: { svg: ngBeltArtSVG("b"), knot: JSON.stringify(NG_BELT_KNOT), cloth: beltColors.white },
}));

for (const shot of JSON.parse(readFileSync(SHOTS, "utf8"))) {
  const focus = shot.focus ? node(shot.focus) : null, trail = (shot.trail ?? []).map(node);
  Object.assign(app, {
    W: shot.size, H: shot.size, dpr: shot.dpr, alpha: 1, now: 100, startTime: 0, paused: true, pulse: null, activeMove: null,
    optionIdxs: [], ripples: [], focusIdx: focus ? focus.idx : -1, currentPos: focus ? focus.idx : null, playerRole: focus?.role || "top",
    trail: trail.slice(1).map((b, i) => ({ a: trail[i].idx, b: b.idx, time: 100, tint: null })),
  });
  for (const n of app.nodes) n.lit = -99;
  for (const n of trail) n.lit = 100 - 0.7 * 1.9;                        // the route's places keep a third of their flare
  const cam = { ...shot.cam };
  if (cam.fitTrail) {
    const xs = trail.map((n) => n.x), ys = trail.map((n) => n.y);
    cam.cx = (Math.min(...xs) + Math.max(...xs)) / 2; cam.cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    cam.vw = 2 * cam.fitTrail * Math.max(...trail.map((n) => Math.hypot(n.x - cam.cx, n.y - cam.cy)));
  } else if (cam.pair) {
    const n = node(cam.pair); cam.cx = n.x + (cam.dx || 0); cam.cy = (n.y + app.nodes[n.pi].y) / 2;
  } else if (cam.at) {
    // centred on the orb where the app STANDS it at this zoom (`LY`, not the stored `y`): one frame drawn and thrown away
    const n = node(cam.at);
    app.cam = { cx: n.x, cy: n.y, vw: cam.vw }; app.ctx = recorder().ctx; app.draw();
    cam.cx = n.x; cam.cy = app._LY(n);
  }
  app.cam = { cx: cam.cx, cy: cam.cy + shot.shiftY * cam.vw, vw: cam.vw };
  const { ctx, ops, grads } = recorder();
  app.ctx = ctx; app.draw();
  if (focus) {
    // THE LINKS MEET IN THE DOT. A lit link is a line with a gradient that starts at the seat; one that starts at the stored
    // `y` misses the orb by the pair's lift, 34 px in a 512 px mark. Fail here, and never draw that mark again.
    const lit = grads.filter((g) => g.kind === "linear" && g.args[0] === focus.x), at = app._LY(focus);
    const off = Math.max(...lit.map((g) => Math.abs(g.args[1] - at)));
    if (!lit.length || off > 0.01) throw new Error(`${shot.name}: ${lit.length} lit links, the farthest starts ${off} map units from the orb of ${focus.id}`);
  }
  writeFileSync(join(OUT, `${shot.name}.json`), JSON.stringify({ size: shot.size, dpr: shot.dpr, grads, ops }));
}
