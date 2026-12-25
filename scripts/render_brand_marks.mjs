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
import { NG_BELT_KNOT, ngBeltArtSVG } from "../neural/src/belt-art.src.js";
import { beltColors, mapOf, recorder } from "./_map_recorder.mjs";

const [WIRE, SHOTS, OUT] = process.argv.slice(2);
const { app, node } = mapOf(WIRE);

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
