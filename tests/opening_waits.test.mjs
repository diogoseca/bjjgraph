// THE FRONT PAGE WAITS (v1.437.0, neural/src/opening.src.js): where the map rests, and that the page's outline of it is laid there before the graph
// is here. No browser: the app's own framing on the real map. What is seen and pressed is e2e/journeys/front-page-waits.spec.ts.
// MUTANTS, each red here: a measure of NG_MAP_BOX 2 % off; the outline's middle not moved; the room without the button's part.
import test from "node:test";
import assert from "node:assert/strict";
import { appFor } from "./_hand_odds_harness.mjs";
import { ngOpenGround, ngOpenRoom } from "../neural/src/opening.src.js";

for (const frame of ["nogi", "gi"]) for (const [W, H] of [[390, 631], [390, 691], [844, 390], [1440, 900]])
  test(`${W}x${H}, ${frame}: the map rests whole between the top row and the button, and the page's outline lies where it will stand`, () => {
    const a = Object.assign(Object.create(appFor(frame)), { W, H }), seen = a.nodes.filter((n) => n.rep !== false && a.rsAllowsIdx(n.idx)), t = a._fitView(seen.map((n) => n.idx), { box: ngOpenRoom(W, H) });
    const at = seen.map((n) => a.pairMid(n)).map((p) => [(p.x - t.cx) * W / t.vw + W / 2, (p.y - t.cy) * W / t.vw + H / 2]); assert.ok(at.length > 500, "premise: the map's places");
    const [x0, x1, y0, y1] = [Math.min(...at.map((p) => p[0])), Math.max(...at.map((p) => p[0])), Math.min(...at.map((p) => p[1])), Math.max(...at.map((p) => p[1]))];
    assert.ok(x0 >= 0 && x1 <= W && y0 >= 64 && y1 <= H - 136, `${[x0, x1, y0, y1].map(Math.round)}`); assert.ok(Math.max((x1 - x0) / W, (y1 - y0) / (H - 200)) > 0.85, "and fills that room");
    // the outline's square: 2.3 graph widths to its side, the graph's middle in its own
    const [S, left, top] = ngOpenGround(W, H), off = seen.map((n, i) => { const p = a.pairMid(n), u = (p.x - a.gcx) / (2.3 * a.graphW) + 0.5, v = (p.y - a.gcy) / (2.3 * a.graphW) + 0.5; return Math.hypot(left + u * S - at[i][0], top + v * S - at[i][1]); });
    assert.ok(Math.max(...off) < 0.006 * Math.max(W, H), `the farthest place is ${Math.max(...off).toFixed(2)} px off`);
  });
