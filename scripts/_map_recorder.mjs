// The app's own map, drawn in Node with no browser: its ingest() and draw() against a 2D context that paints nothing and
// writes everything down (the way tests/neural_type_scale.test.mjs does). Two maintainer tools draw from it:
// scripts/render_brand_marks.mjs (the site's mark) and scripts/render_share_pictures.mjs (a picture for every place).
import { readFileSync } from "node:fs";
import { knowledgeSource } from "../tests/_knowledge_profile_harness.mjs";
import { ngGoldCache } from "../neural/src/mastery-gold.src.js";

const src = readFileSync(new URL("../neural/src/app.src.jsx", import.meta.url), "utf8");
const { Component, beltColors } = new Function(
  "DCLogic", "React", `${knowledgeSource}\n${src}\nreturn { Component, beltColors: NG_BELT_ROW_COLORS };`,
)(class DCLogic {}, { createRef: () => ({ current: null }) });
export { beltColors };

/** A 2D context that paints nothing and writes down everything. */
export function recorder() {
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

/** The app holding the emitted map `wire` (graph-data.json), stilled, and the one way to find a place on it. */
export function mapOf(wire) {
  const app = new Component({});
  Object.assign(app, { props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, d) => d, set() {} });
  app.ingest(JSON.parse(readFileSync(wire, "utf8")));
  // the overview's colours: a merged pair wears the two halves' pigments averaged (mastery-gold.js, lazy in the app)
  Object.assign(app, { _mapPaintReady: true, _mapPaint: ngGoldCache(app), _warmMapPaint() {} });
  // a still picture: nothing breathes, blinks or is named
  Object.assign(app, {
    anim: (key, d) => (key === "idleBreath" ? 0 : d), _amb: () => 0, _syncSeatStars() {},
    _nameBlocks: () => ({ blocks: [], l: 0, r: app.W, b: app.H, v: "" }),
    cfg: () => ({ signalSpeed: 1, glow: 4.5, decisionTime: 3.4, cameraMode: "Hybrid", showLabels: false }),
  });
  const node = (id) => app.nodes.find((n) => n.id === id) ?? (() => { throw new Error(`no node ${id} on the map`); })();
  return { app, node };
}
