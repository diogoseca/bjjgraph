// ONE LINE OF MARKS ALONG EVERY EDGE OF THE MAP (EDGE1, v1.426.0): a dot linked to the place you stand on that is out of sight stands
// on the edge its line leaves by; dots that would touch are one number (edge-line.src.js, a file that comes after the first hand and hangs
// itself on the app; `_edge` and `pin` in app.src.jsx are its places in a frame). The real wire through the real
// ingest and the real `draw()`, on a recording context: what is held to the rule is what the frame DREW, at rest and in every frame of
// a drag and of a zoom. In the page itself, under a real hand: e2e/journeys/edge-line.spec.ts.
//
// MUTANTS of the source, each run through EDGE_LINE_APP or EDGE_LINE_FILE after a neutral control that stayed green, 24 Dec 2026; all 32 RED:
//   where: the first edge instead of the nearest · the cards' line 40 px too low · the drawer's edge taken as the screen's · an edge
//     kept under a page scrolled over the map · a control or the place's name not kept clear, or the name on its usual side alone
//   what: kinds in one number · every move called yours · your likeliest lost in a number · a number led by any of its dots · its
//     count off by one · its dots drawn under it · a line for each of its dots
//   when: held while a move travels · over a film · at once under a hand · sliding under reduced motion · not packed again on the way ·
//     no frames asked for on the way, or for ever
//   names: a move's name over a mark · a mark reported as a name
//   the graph: places not given back · nor after a frame that threw · the press picks at the true place
//   the press: a number opens a dot · its edge given to a dot lying under it · three times the map · away from its dots · not held
import { knowledgeSource } from "./_knowledge_profile_harness.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WIRE = JSON.parse(readFileSync(resolve(HERE, "../source/quartz/static/neural/graph-data.json"), "utf8"));
const src = readFileSync(process.env.EDGE_LINE_APP || resolve(HERE, "../neural/src/app.src.jsx"), "utf8");
const Component = new Function("DCLogic", "React", `${knowledgeSource}\n${src}\nreturn Component;`)(class DCLogic {}, { createRef: () => ({ current: null }) });
const { installEdgeLine } = await import(pathToFileURL(process.env.EDGE_LINE_FILE ? resolve(process.env.EDGE_LINE_FILE) : resolve(HERE, "../neural/src/edge-line.src.js")));
globalThis.cancelAnimationFrame ??= () => {};

/** a context that keeps, in order, what was stroked, filled and written; paths in the units they were given in */
function recorder(log) {
  let path = [];
  return new Proxy({}, {
    get(t, key) {
      if (key in t) return t[key];
      if (key === "beginPath") return () => { path = []; };
      if (key === "moveTo" || key === "lineTo") return (x, y) => { path.push([x, y]); };
      if (key === "arc") return (x, y, r) => { path.push([x, y, r]); };
      if (key === "fill" || key === "stroke") return () => { log.push({ op: key, path: path.slice(), style: t[key + "Style"], width: t.lineWidth }); };
      if (key === "fillText") return (s, x, y) => { log.push({ op: "text", s: String(s), x, y }); };
      if (key === "measureText") return (s) => ({ width: String(s).length * 6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(s).length * 6, actualBoundingBoxAscent: 9, actualBoundingBoxDescent: 3, fontBoundingBoxAscent: 9, fontBoundingBoxDescent: 3 });
      if (key === "createLinearGradient") return (...ends) => ({ ends, addColorStop() {} });
      if (key === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, key, v) { t[key] = v; return true; },
  });
}
const B = (l, t, r, b) => ({ l, t, r, b });
// the page over the map as measured at a place's page: the cards (one under the other, down past the foot), two corner buttons, the player
const SCREENS = {
  "390x631": [390, 631, [B(12, 266, 378, 490), B(11, 497, 369, 523), B(12, 539, 378, 763)]],
  "390x691": [390, 691, [B(12, 296, 378, 520), B(11, 527, 369, 553), B(12, 569, 378, 793)]],
  "1280x800": [1280, 800, [B(360, 330, 930, 560), B(360, 575, 930, 1200)]],
};
const PLACES = [["side-control", "top"], ["rubber-guard", "bottom"], ["mount", "bottom"]];

let GRAPH = null;   // the wire ingested once: every stand below has its own app on the same nodes (a frame gives their places back: tested)
function stand(slug, role, size, more = () => {}, install = installEdgeLine) {
  const [W, H, cards] = SCREENS[size], a = new Component({}), map = [], first = !GRAPH;
  Object.assign(a, GRAPH || {}, { W, H, props: {}, settings: {}, beats: [], track() {}, _saveProgress() {}, get: (_k, f) => f, set() {}, anim: (_k, f) => f, _syncSeatStars() {}, _reducedMotion: () => !!a.calm, requestFrame() {} });
  a._hides = () => true;
  a.small = [B(10, 10, 44, 44), B(W - 44, 10, W - 10, 44)]; a.cards = cards; a.pane = 0;
  a._nameBlocks = () => ({ blocks: [...a.small, ...a.cards], l: a.pane, r: W, b: H, v: "" });
  if (first) { a.ingest(structuredClone(WIRE)); GRAPH = Object.fromEntries(["nodes", "links", "adj", "_edgeW", "_maxW", "graphW", "graphR", "gcx", "gcy", "_hasGround", "_giMode", "_rsOk", "_rsFrame"].filter((k) => k in a).map((k) => [k, a[k]])); }
  const n = a.nodes.find((q) => q.ty === "positions" && q.role === role && String(q.posId).toLowerCase() === slug); assert.ok(n, "premise: the place is in the wire");
  Object.assign(a, { ctx: recorder(map), dpr: 1, alpha: 1, now: 10, startTime: 0, focusIdx: n.idx, currentPos: n.idx, playerRole: "top", paused: true, pulse: null, activeMove: null, optionIdxs: [], trail: [], ripples: [], _mdt: 1 / 60 });
  const vw = a.graphW * a.ROLL_ZOOM, band = cards.length ? cards[0].t : H;
  a.cam = { cx: n.x, cy: n.y + (H - band) / 2 * vw / W, vw };   // the place in the middle of the band over the cards, as the app frames it
  more(a, n); install(a);
  const f = { a, n, W, H, map, frame(dt = 1 / 60) { a._mdt = dt; a.now += dt; map.length = 0; a.draw(); return read(f); }, rest() { let r; for (let i = 0; i < 90; i++) r = f.frame(); return r; } };
  return f;
}
/** the marks of the last frame as drawn, and every linked dot by where it truly is */
function read(f) {
  const { a, n, W, H } = f, sc = W / a.cam.vw, px = (q) => [(q.x - a.cam.cx) * sc + W / 2, (a._LY(q) - a.cam.cy) * sc + H / 2], rs = a._rulesetMask();
  const linked = [...new Set(a.adj[n.idx])].filter((k) => rs[k] && k !== n.pi).map((k) => a.nodes[k]);
  const marks = [...new Set((a._pins || new Map()).values())].map((m) => {
    const s = String(m.of.length), q = a.nodes[m.k], d = q.r * a._nodeK * sc * (q.ty === "submissions" ? 1.242 : q.ty === "positions" ? 1 : 1.18);
    const [w, h] = m.of.length < 2 ? [d, d] : [Math.max(24, 7 * s.length + 14) / 2, 10];
    return { ...m, m, v: !m.e.i, c: m.e.c, id: m.e.id, count: m.of.length, box: B(m.x - w, m.y - h, m.x + w, m.y + h) };
  });
  return { marks, linked, px, me: px(n) };
}
const hit = (p, q, m = 0) => p.l < q.r - m && q.l < p.r - m && p.t < q.b - m && q.t < p.b - m;
/** what the player sees of the map: the screen without the pane and without the cards, which are ONE box down to the foot */
function region(f) {
  const { a, W, H } = f, c = a.cards; let x = a.pane, y = W, t = H;
  if (c.length) { x = Math.min(...c.map((b) => b.l)); y = Math.max(...c.map((b) => b.r)); t = Math.min(...c.map((b) => b.t)) - 11; if (x - a.pane < 60) x = a.pane; if (W - y < 60) y = W; }
  const seen = (X, Y) => X >= a.pane && X <= W && Y >= 0 && Y <= (X > x && X < y ? t : H);
  return { seen, x, y, t: Math.max(0, t), lines: { v: [a.pane, W, x, y], h: [0, H, Math.max(0, t)] } };
}
/** THE RULE, on one frame: every fault it finds, in words */
function faults(f, r) {
  const { a } = f, g = region(f), out = [], hidden = r.linked.filter((n) => !g.seen(...r.px(n))), held = new Set(r.marks.flatMap((m) => m.of.map((q) => q.k)));
  if (!r.marks.length) return hidden.length ? ["no mark at all"] : [];
  const said = r.marks.reduce((s, m) => s + m.count, 0); if (said !== hidden.length || hidden.some((n) => !held.has(n.idx))) out.push(`the marks stand for ${said} of ${hidden.length}`);
  r.marks.forEach((m, i) => {
    if (!(m.v ? g.lines.v : g.lines.h).some((c) => Math.abs(m.c - c) < 0.01)) out.push(`a mark on no edge (${m.v ? "x" : "y"} ${m.c})`);
    const on = m.count > 1 ? (m.v ? Math.abs(m.x - m.c) - (m.box.r - m.box.l) / 2 : Math.abs(m.y - m.c) - (m.c === g.t && g.t < f.H ? 0 : 10)) : (m.v ? m.x : m.y) - m.c;
    if (Math.abs(on) > 0.01) out.push(`a mark off its line by ${on.toFixed(2)}`);
    for (const q of r.marks.slice(i + 1)) if (m.count < 2 && q.count < 2 ? Math.hypot(m.x - q.x, m.y - q.y) < (m.box.r - m.box.l + q.box.r - q.box.l) / 2 : hit(m.box, q.box)) out.push(`two marks touch: ${[m, q].map((z) => Object.values(z.box).map(Math.round)).join(" / ")}`);
    for (const b of a.small) if (hit(m.box, b)) out.push("a mark on a button");
    if (m.count > 1) for (const b of a.cards) if (hit(m.box, b, 0.6)) out.push("a number under a card");
    const c = a._lastPosCand; if (c?.at && hit(m.box, c[c.at])) out.push("a mark on the place's own name");
    for (const b of a._lastNameBoxes || []) if (b.w !== "star" && hit(m.box, b)) out.push(`a mark on a name (${b.w})`);
    for (const n of r.linked) { const [x, y] = r.px(n); if (!held.has(n.idx) && x > m.box.l && x < m.box.r && y > m.box.t && y < m.box.b) out.push("a mark over a dot that is on the screen"); }
    if (new Set(m.of.map((q) => !!q.out)).size > 1) out.push("one number for moves of yours and others");
  });
  return out;
}
const tally = (all) => Object.entries(all.reduce((m, s) => ((m[s.replace(/-?\d+(\.\d+)?/g, "#")] ??= [0, s])[0]++, m), {})).map(([, [n, s]]) => `${n}x ${s}`);

for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
  test(`${size}, ${slug} ${role}: at rest one line of marks on each edge, every dot out of sight counted once`, () => {
    const f = stand(slug, role, size), r = f.rest();
    assert.ok(r.marks.length > 2 && r.marks.some((m) => m.count > 1), "premise: dots are out of sight here, and some share a number");
    assert.deepEqual(tally(faults(f, r)), []);
  });
  test(`${size}, ${slug} ${role}: the same in every frame of a drag and of a zoom`, () => {
    const f = stand(slug, role, size), { a } = f, home = { ...a.cam }, bad = []; f.rest(); let moved = 0, seen = 0;
    for (let i = 0; i < 160; i++) { const u = i / 160 * 6.283, k = f.W / a.cam.vw; a.cam.cx += Math.cos(u) * (f.W < 500 ? 13 : 30) / k; a.cam.cy += Math.sin(2 * u) * 5 / k; const r = f.frame(); seen += r.marks.length; moved = Math.max(moved, Math.abs(a.cam.cx - home.cx) * k); bad.push(...faults(f, r)); }
    a.cam = { ...home }; f.rest();
    for (let i = 0; i < 120; i++) { a.cam.vw = home.vw * Math.exp(0.9 * Math.sin(i / 19)); const r = f.frame(); seen += r.marks.length; bad.push(...faults(f, r)); }
    assert.ok(moved > 200 && seen > 500, `premise: the hand carried the map ${moved.toFixed(0)} px and ${seen} marks were read`);
    assert.deepEqual(tally(bad), []);
  });
}

test("a dot on the visible map is where it is, and only a dot out of sight is held", () => {
  const f = stand("rubber-guard", "bottom", "1280x800"), r = f.rest(), g = region(f), shown = r.linked.filter((n) => g.seen(...r.px(n)));
  assert.ok(shown.length > 2, "premise: linked dots are on the screen");
  assert.deepEqual(shown.filter((n) => f.a._pins.has(n.idx)).map((n) => n.t), []);
});
test("your likeliest move there keeps a dot of its own", () => {
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const f = stand(slug, role, size), r = f.rest(), lines = new Map(); for (const m of r.marks) for (const q of m.of) if (q.out) { const k = `${m.v} ${m.c} ${m.id}`, b = lines.get(k); if (!b || q.w > b.w) lines.set(k, { w: q.w, count: m.count }); }
    assert.ok(lines.size, `premise: ${size} ${slug} holds moves of yours`);
    for (const [k, b] of lines) assert.equal(b.count, 1, `${size} ${slug}: on the line ${k} the likeliest move shares a number`);
  }
});
test("the graph's own places are given back, also after a frame that failed", () => {
  const f = stand("side-control", "top", "390x631"), { a } = f, at = () => a.nodes.map((n) => [n.x, n.y, n.rep, n.rSite, n.pin || 0]), was = at(); f.rest();
  assert.ok(a._pins.size > 20, "premise: dots are held"); assert.deepEqual(at(), was);
  const draw = a._drawLight; a._drawLight = () => { throw Error("a frame that fails"); }; assert.throws(() => f.frame(), /a frame that fails/); a._drawLight = draw; f.frame();
  assert.deepEqual(at(), was);
});
test("each mark has one line from the place, and no line runs on past it to where its dots are", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), { a, n } = f, me = [n.x, a._LY(n)], same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
  const lit = f.map.filter((d) => d.op === "stroke" && d.style?.ends).map((d) => d.path[1]), world = (m) => [(m.x - f.W / 2) * a.cam.vw / f.W + a.cam.cx, (m.y - f.H / 2) * a.cam.vw / f.W + a.cam.cy];
  for (const m of r.marks) assert.equal(lit.filter((p) => same(p, world(m))).length, 1, "a line to every mark, once");
  const far = r.linked.filter((q) => a._pins.has(q.idx)).map((q) => [q.x, a._LY(q)]);
  const base = f.map.find((d) => d.op === "stroke" && d.path.length > 2000), pairs = []; for (let i = 0; i < base.path.length; i += 2) pairs.push([base.path[i], base.path[i + 1]]);
  assert.ok(pairs.length > 1000, "premise: the map's own lines are drawn");
  assert.equal(pairs.filter(([p, q]) => same(p, me) && far.some((z) => same(z, q)) || same(q, me) && far.some((z) => same(z, p))).length, 0, "a base line from the place to a held dot");
  assert.equal(a._ways.length, new Set(a._ways.map((w) => w.n.idx)).size); assert.ok(a._ways.every((w) => !a._pins.has(w.n.idx) || a._pins.get(w.n.idx).k === w.n.idx), "the lights run to a number once");
});
test("the place's own name is written where it is without the marks, in every frame of a drag and of a zoom", () => {
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const [f, g] = [installEdgeLine, () => {}].map((install) => stand(slug, role, size, undefined, install)), bad = []; f.rest(); g.rest();
    let held = 0, both = new Set(); const same = (what) => { f.frame(); g.map.length = 0; g.a.now = f.a.now; g.a.draw(); held += f.a._pins.size; const [p, q] = [f, g].map((z) => z.a._lastPosCand?.at); both.add(q); if (p !== q) bad.push(`${what}: ${p}, without ${q}`); };
    const home = { ...f.a.cam };
    for (let i = 0; i < 160; i++) { const u = i / 160 * 6.283, k = f.W / home.vw; for (const { a } of [f, g]) { a.cam.cx += Math.cos(u) * (f.W < 500 ? 13 : 30) / k; a.cam.cy += Math.sin(2 * u) * 5 / k; } same("drag " + i); }
    for (const { a } of [f, g]) a.cam = { ...home };
    for (let i = 0; i < 120; i++) { for (const { a } of [f, g]) a.cam.vw = home.vw * Math.exp(0.9 * Math.sin(i / 19)); same("zoom " + i); }
    assert.ok(held > 1000 && both.size > 1, "premise: dots are held, and the name changes sides under the hand"); assert.deepEqual(bad, [], `${size} ${slug}`);
  }
});
test("the numbers are written, each on its own mark", () => {
  const f = stand("side-control", "top", "390x691"), r = f.rest(); assert.ok(r.marks.some((m) => m.count > 9), "premise: numbers here"); const said = f.map.filter((d) => d.op === "text" && /^\d+$/.test(d.s));
  assert.deepEqual(said.map((d) => +d.s).sort((p, q) => p - q), r.marks.filter((m) => m.count > 1).map((m) => m.count).sort((p, q) => p - q));
  for (const d of said) assert.ok(r.marks.some((m) => m.count === +d.s && Math.abs(m.x - d.x) < 1 && Math.abs(m.y - d.y) < 6), `${d.s} stands on its mark`);
});
test("a number is drawn alone: none of its dots under it; a mark of one is its dot", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), k = f.a.cam.vw / f.W, world = (m) => [(m.x - f.W / 2) * k + f.a.cam.cx, (m.y - f.H / 2) * k + f.a.cam.cy];
  const orbs = f.map.filter((d) => d.op === "fill" && d.path.length).map((d) => (d.path[0].length > 2 ? d.path[0] : d.path.reduce((s, q) => [s[0] + q[0] / d.path.length, s[1] + q[1] / d.path.length], [0, 0])));
  assert.ok(r.marks.some((m) => m.count < 2) && r.marks.some((m) => m.count > 1), "premise: both kinds");
  for (const m of r.marks) { const [x, y] = world(m), n = orbs.filter((o) => Math.hypot(o[0] - x, o[1] - y) < 3 * k).length; assert.ok(m.count > 1 ? n === 0 : n > 0, `${m.count} at ${Math.round(m.x)}, ${Math.round(m.y)}: ${n} orbs drawn there`); }
});
test("a mark stands where the line of what it stands for leaves the map, and speaks for the strongest of them", () => {
  let looked = 0;
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const f = stand(slug, role, size), r = f.rest(), g = region(f), { a, n } = f, w = (k) => a._edgeW.get(n.idx * a.nodes.length + k) || a._edgeW.get(k * a.nodes.length + n.idx) || 0;
    for (const m of r.marks) {
      assert.equal(w(m.k), Math.max(...m.of.map((q) => w(q.k))), `${size} ${slug}: the strongest of ${m.count} leads`);
      // where each line leaves the visible map, by a walk in thousandths (beside the cards of a computer a line may pass under them, come out and leave again)
      const d = Math.min(...m.of.map((q) => {
        const [x, y] = r.px(a.nodes[q.k]), at = (u) => [r.me[0] + (x - r.me[0]) * u, r.me[1] + (y - r.me[1]) * u]; let near = 1e9;
        for (let u = 0; u < 1; u += 1e-3) if (g.seen(...at(u)) && !g.seen(...at(u + 1e-3))) near = Math.min(near, Math.hypot(at(u)[0] - m.x, at(u)[1] - m.y));
        return near; })); looked++;
      assert.ok(d < (m.out ? 125 : 90), `${size} ${slug}: ${m.count} at ${Math.round(m.x)}, ${Math.round(m.y)}, ${Math.round(d)} px from where a line of its own leaves`);
    }
  }
  assert.ok(looked > 90, `premise: ${looked} marks looked at`);
});
test("a move's name keeps clear of the marks", () => {
  let names = 0; const bad = [];
  for (const size of Object.keys(SCREENS)) {
    const f = stand("side-control", "top", size, (a) => { a.small = []; }), { a } = f, home = { ...a.cam }, r0 = f.rest();
    for (let i = 0; i < 24; i++) {
      const u = i / 24 * 6.283, k = f.W / home.vw; a.cam = { ...home, cx: home.cx + Math.cos(u) * f.W * 0.28 / k, cy: home.cy + Math.sin(u) * 60 / k }; f.rest();
      const g = region(f); a.optionIdxs = r0.linked.filter((n) => { const q = read(f).px(n); return g.seen(...q); }).slice(0, 8).map((n) => n.idx); const r = f.rest();
      for (const b of a._lastNameBoxes) { if (b.w === "position" || b.w === "star") continue; names++; for (const m of r.marks) if (hit(m.box, b)) bad.push(`${size}, ${i}: ${b.w} on ${m.count}`); }
    }
  }
  assert.ok(names > 60, `premise: ${names} names of moves written`); assert.deepEqual(tally(bad), []);
});
test("a dot held on the edge wears no ring, and one in plain sight wears its own", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), { a } = f, kinds = [["your moves", 2.4, (s) => { a.optionIdxs = s; }], ["a lit set", 2.7, (s) => { a._focusIdxSet = new Set(s); }], ["a session's", 3, (s) => { a._sessionRings = () => new Set(s); }]];
  const held = r.marks.filter((m) => m.count < 2).map((m) => m.k), shown = r.linked.filter((n) => !a._pins.has(n.idx)).map((n) => n.idx); assert.ok(held.length > 2 && shown.length > 2, "premise: dots of both kinds");
  for (const [what, size, wear] of kinds) {
    wear([...held, ...shown]); f.frame();
    const rings = (k) => { const n = a.nodes[k], m = a._pins.get(k), [x, y] = m ? [m.wx, m.wy] : [n.x, a._LY(n)]; return f.map.filter((d) => d.op === "stroke" && d.path.length === 1 && Math.abs(d.path[0][2] - n.r * a._nodeK * size) < 1e-6 && Math.hypot(d.path[0][0] - x, d.path[0][1] - y) < 1e-6).length; };
    assert.deepEqual(held.map(rings), held.map(() => 0), `${what}: on the edge`); assert.ok(shown.some((k) => rings(k) > 0), `${what}: in plain sight`);
    a.optionIdxs = []; a._focusIdxSet = null; a._sessionRings = () => null;
  }
});
test("without its file the map draws as ever: no mark, and a line to every linked dot where it is", () => {
  const f = stand("side-control", "top", "1280x800", undefined, () => {}), r = f.rest(), { a } = f;
  assert.equal(r.marks.length, 0); assert.ok(!f.map.some((d) => d.op === "text" && /^\d+$/.test(d.s)), "no number");
  const lit = f.map.filter((d) => d.op === "stroke" && d.style?.ends).map((d) => d.path[1]), far = r.linked.filter((n) => !region(f).seen(...r.px(n))); assert.ok(far.length > 20, "premise: dots are out of sight");
  assert.deepEqual(far.filter((n) => !lit.some((p) => Math.hypot(p[0] - n.x, p[1] - a._LY(n)) < 1e-6)).map((n) => n.t), []);
});
test("a press on a mark picks its dot; on a number, all it stands for", () => {
  for (const size of ["390x631", "1280x800"]) {
    const f = stand("side-control", "top", size), r = f.rest(), { a } = f; assert.ok(r.marks.some((m) => m.count > 1) && r.marks.some((m) => m.count < 2), "premise: dots and numbers"); a.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
    for (const m of r.marks) { const k = a._pickAt(m.x, m.y)[0]; assert.ok(m.of.some((q) => q.k === k), "the mark under the press"); }
    // the hover says which: a dot lights as a dot does, a number hands itself back and lights nothing
    Object.assign(a, { _graphInputOn: () => true, _pressSelects: () => true, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0 }) } });
    for (const m of r.marks) { const got = a._updateHover({ type: "pointerup", pointerType: "touch", clientX: m.x, clientY: m.y }); if (m.count > 1) { assert.equal(got, m.m); assert.equal(a._hover, null); } else { assert.equal(got ?? null, null); assert.equal(a._hover.idx, m.k); } }
  }
});
test("all of a number takes a press, whatever dot lies under it", () => {
  let looked = 0, under = 0; const bad = [];
  for (const size of Object.keys(SCREENS)) for (const [slug, role] of PLACES) {
    const f = stand(slug, role, size), r = f.rest(), { a } = f, box = { left: 0, top: 0, width: f.W, height: f.H }; a.canvas = { getBoundingClientRect: () => box };
    const free = a.nodes.filter((n) => a._rulesetMask()[n.idx] && !a._pins.has(n.idx)).map((n) => r.px(n));
    for (const m of r.marks.filter((q) => q.count > 1)) for (const [x, y] of [[m.x, m.y], [m.box.l + 1, m.box.t + 1], [m.box.r - 1, m.box.t + 1], [m.box.l + 1, m.box.b - 1], [m.box.r - 1, m.box.b - 1], [m.x, m.box.b - 1], [m.x, m.box.t + 1]]) {
      looked++; if (free.some((p) => Math.hypot(p[0] - x, p[1] - y) < Math.hypot(m.x - x, m.y - y))) under++;
      if (a._pins.get(a._pickAt(x, y)[0]) !== m.m) bad.push(`${size} ${slug}: ${m.count}`);
    }
  }
  assert.ok(looked > 300 && under > 5, `premise: ${looked} presses, ${under} with another dot nearer than the number's middle`); assert.deepEqual(tally(bad), []);
});
test("a pointer on the bare map, on a dot of its own and on a number: nothing, the dot, the number", () => {
  const f = stand("side-control", "top", "1280x800"), r = f.rest(), { a } = f; a.canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: f.W, height: f.H }) }; a._starAt = () => null;
  for (const type of ["pointermove", "pointerup"]) {
    const at = (x, y) => { a._hover = null; return a._updateHover({ type, target: a.canvas, clientX: x, clientY: y, pointerType: "mouse" }); };
    let bare = null; for (let x = 40; x < f.W && !bare; x += 30) for (let y = 40; y < 320 && !bare; y += 30) if (a._pickAt(x, y)[0] < 0) bare = [x, y];
    assert.ok(bare, "premise: some of the map is bare"); assert.ok(!at(...bare), "no number there"); assert.equal(a._hover, null);
    const dot = r.marks.find((m) => m.count < 2), num = r.marks.find((m) => m.count > 1);
    assert.ok(!at(dot.x, dot.y)); assert.equal(a._hover.idx, dot.k, "the dot lights as it did"); assert.equal(at(num.x, num.y), num.m); assert.equal(a._hover, null, "a number lights nothing");
  }
});
test("a number pressed: twice as much map, the place still in view, toward the dots it stands for", () => {
  for (const size of Object.keys(SCREENS)) {
    const f = stand("side-control", "top", size), r = f.rest(), { a, n } = f, [, , cards] = SCREENS[size], top = cards[0].t, vw = a.cam.vw, home = { ...a.cam };
    a._viewRect = () => ({ left: 0, right: f.W, width: f.W, top: 16, bottom: top - 12, height: top - 28 }); a.holdCamera = () => { a.held = 1; };
    assert.ok(r.marks.some((m) => m.count > 1), "premise: numbers here");
    for (const m of r.marks.filter((q) => q.count > 1)) {
      a.cam = { ...home }; a.held = 0; a._edgeShow(m.m); const t = a.camTarget, k = f.W / t.vw, X = (q) => (q.x - t.cx) * k + f.W / 2, Y = (q) => (a._LY(q) - t.cy) * k + f.H / 2;
      assert.ok(Math.abs(t.vw / vw - 2) < 1e-9 && a.held, "twice as much map, and the camera held there");
      assert.ok(X(n) > 0 && X(n) < f.W && Y(n) > 0 && Y(n) < top, `${size}: the place is in view (${X(n).toFixed(0)}, ${Y(n).toFixed(0)})`);
      const q = a.nodes[m.k], toward = (X(n) - f.W / 2) * (q.x - n.x) + (Y(n) - (top + 4) / 2) * (a._LY(q) - a._LY(n)); assert.ok(toward < 0, `${size}: the room is on the dots' side`);
    }
  }
});
test("under a hand a mark slides along its line; under reduced motion it is there at once", () => {
  const jump = (calm) => { const f = stand("side-control", "top", "1280x800", (a) => { a.calm = calm; }); f.rest(); f.a.cam.cy += 60 * f.a.cam.vw / f.W; const one = f.frame().marks, end = f.rest().marks;
    return one.filter((m) => { const e = end.find((q) => q.k === m.k && q.id === m.id); return e && Math.hypot(e.x - m.x, e.y - m.y) > 1; }).length; };
  assert.ok(jump(false) > 2, "on its way one frame after the map moved"); assert.equal(jump(true), 0);
});
test("the map asks for frames while a mark slides, and for none once they stand", () => {
  const f = stand("side-control", "top", "1280x800"), why = []; f.a._live = (w) => why.push(w); f.rest(); why.length = 0; f.frame(); assert.ok(!why.includes("edge"), "at rest");
  f.a.cam.cy += 60 * f.a.cam.vw / f.W; f.frame(); assert.ok(why.includes("edge"), "on the way");
});
const T = { path: [0, 1], seg: 0, t: 0, t0: 9, done: false };
for (const [name, set] of [["a move travels", (a) => { a.pulse = { ...T, path: [a.focusIdx, a.adj[a.focusIdx][0]] }; a.headPos = () => ({ x: 0, y: 0, col: { r: 1, g: 1, b: 1 } }); }], ["a film plays", (a) => { a._replay = { }; }], ["the opening flies", (a) => { a._camOpen = { url: 1, idx: a.focusIdx }; }], ["nothing is stood on", (a) => { a.focusIdx = -1; }]])
  test(`while ${name} no dot is held`, () => { const f = stand("side-control", "top", "390x691"); f.rest(); assert.ok(f.a._pins.size, "premise: dots are held before"); set(f.a); f.frame(); assert.equal(f.a._pins.size, 0); });
test("the page scrolled over the whole map: no edge, no mark", () => { const f = stand("side-control", "top", "390x691", (a) => { a.cards = [B(12, -40, 378, 900)]; }); f.rest(); assert.equal(f.a._pins.size, 0); });
test("beside an open drawer the map's left edge is the drawer's", () => {
  const f = stand("side-control", "top", "1280x800", (a) => { a.pane = 360; a.cards = [B(560, 330, 1130, 560), B(560, 575, 1130, 1200)]; const was = a._nameBlocks; a._nameBlocks = () => { const nb = was(); nb.blocks.push(B(0, 0, 360, 800)); return nb; }; }), r = f.rest();
  assert.ok(r.marks.some((m) => m.v && m.c === 360), "marks along the drawer"); assert.deepEqual(tally(faults(f, r)), []);
});
