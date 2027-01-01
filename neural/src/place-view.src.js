// A PLACE STANDS ON THE MAP WITH ITS OWN MOVES, AND THE REST STEPS BACK (v1.439.0).
//
// The camera had one distance for every place and every screen, and never asked where the moves lie: at Closed Guard, top, on a laptop none of the
// seven stood on the free map. Now a place is framed ONCE, as you come to it, so that its moves stand there with their names: above the cards, beside
// the article's index, off the two buttons. The place itself goes where its moves leave it room, and the first cards of the row count most.
//
// WHO JUDGES A FRAMING: the app's own planner of names (`_planNames`), asked with the very balls, names and distances the frame will draw. A placer of
// its own stood here at first, and at some 25 places the framing counted on names that the frame then did not write. Today's framing is always among
// the candidates, and one that names fewer moves than it is never taken.
//
// A FILE OF ITS OWN, asked for beside the graph (app.src.jsx, boot). It hangs itself on the app it is given; the app's own part is four words in `draw()`
// (`_dims`) and `_mapHand`, which a drag, a pinch and the wheel set. Where it does not come, the map is as it was without it. Where it comes late, the
// place that stands keeps the framing it has: nothing moves by itself.
//
// NO MARKS AT THE EDGE (edge-line.src.js) until a hand has moved the map; the next arrival takes them away again.

import { firstLineOver } from "./first-line.src.js";
import { figuresAt } from "./figures-store.src.js";

/** THE BALL YOU STAND ON: its one size, never less than this, px in half. */
export const NG_SEAT = 12;
/** ...and the least a move of yours is drawn with. */
const MOVE = 5;
// near, nearPhone   the closest, as a share of the map's width: a place whose moves lie beside it. Closer on a phone, whose names need the room
// split             the farthest, in px to a unit of the map: beyond it the two halves of a pair run together (`_liftNow`), and nobody can tell the
//                   side a move is played from; `far` holds a wide window to a part of the map all the same
// few               ...but down to here where fewer than three moves could be read otherwise (Back Control, whose chokes lie far off). Not lower:
//                   there the two halves are drawn as one, and the place's name is laid out by another rule than `tag` below
const VIEW = { near: 0.12, nearPhone: 0.06, split: 2.2, few: 1.7, far: 0.42 };
/** How strong stays what is no move of yours: a way in or a threat, all the rest, the lines of the rest. */
const DIM = [0.42, 0.14, 0.2];
/** How many framings the planner is asked about, at most. */
const ASK = 16;

export function installPlaceView(app) {
  if (app._placeView || app.__ngDestroyed) return;
  const { draw, rollCamTarget: frame, _nodeHalfW: half, _mapColor: color, _fitText: fit, nameFontPx: font, _planNames: plan } = app, kept = new Map(), W3 = { r: 255, g: 255, b: 255 };
  let lent = [], at = app.focusIdx, late = app.camTarget && at >= 0 ? at : -1, asked, drawing;

  /** THE HAND IS THE HAND, the likeliest first: the moves of the cards on the table (`optionIdxs`; of a way out of a catch the place it leads to), and before they are
   *  dealt as they will be. ON A MOVE'S OWN PAGE TOO: the place's cards lie there, and the map names them. Asked for the places a move leads to instead, it dimmed all
   *  the balls the player could press, and framed for names nobody writes. Empty where nothing is dealt (a catch that waits for play; a place that is only looked
   *  at through its move). NEVER IN THE ORDER OF THE DEAL: it is drawn anew for every roll, and the same place then stood elsewhere on the screen each time
   *  (99 px on a phone, front-page-waits.spec.ts, THE SAME PLACE). */
  const rank = (n) => (a, b) => app._way(n.idx, b) - app._way(n.idx, a) || a - b;
  const seat = () => app.nodes[app.currentPos] || app.nodes[app.focusIdx], pen = () => app._measCtx || (app._measCtx = document.createElement("canvas").getContext("2d"));
  /** The place whose cards lie at `n`, and its side (on a move's own page the place it is played from). */
  const table = (n) => app.focusIdx === n.idx && app._stagedTech?.idx === n.idx ? [seat(), app.playerRole, true] : [n, n.role === "bottom" ? "bottom" : "top"];
  const hand = (n) => {
    const here = app.focusIdx === n.idx, [p, role, staged] = table(n);
    const ks = here && app.optionIdxs.length ? app.optionIdxs : here && app._stagedDefense != null || !staged && n.ty !== "positions" ? [] : (app._dealtOpts(p.idx, role) || []).map((o) => o.action === "escape" ? o.res : o.idx);
    const out = [...new Set(ks)].filter((k) => app.nodes[k] && k !== n.idx && k !== n.pi && app.rsAllowsIdx(k)).sort(rank(here ? seat() : n));
    out.all = ks; return out;   // (with the page's own move, whose ball is drawn larger for lying in the hand)
  };

  // ───── the framing ─────
  const hit = (a, c, m) => a.l < c.r + m && a.r > c.l - m && a.t < c.b + m && a.b > c.t - m, ball = (x, y, r) => ({ l: x - r, t: y - r, r: x + r, b: y + r }), worth = (j) => Math.max(0.12, 1 - 0.13 * j);
  /** The balls of the place and its moves at `s` px a unit, from the pair's middle, as the app itself lifts and draws them there. `bare`: without the least sizes. */
  const zoom = (n, ks, s, bare) => {
    const { cam, optionIdxs } = app, vw = cam.vw; cam.vw = app.W / s; asked = new Set(ks); app.optionIdxs = ks.all;
    try {
      const LY = app._liftNow(), { _nodeK: k, _lodK: q } = app, size = bare ? half.bind(app) : half1, P = app.pairMid(n), of = (i) => { const m = app.nodes[i]; return { i, n: m, dx: (m.x - P.x) * s, dy: (LY(m) - P.y) * s, r: size(m, s, k, q, true), hw: size(m, s, k, q), s: app.graphName(m) }; };
      return { s, P, M: ks.map(of), you: [n.idx, ...(n.pi >= 0 && q >= 0.5 ? [n.pi] : [])].map(of) };
    } finally { cam.vw = vw; app.optionIdxs = optionIdxs; asked = null; app._liftNow(); }
  };
  /** The place's own name and its star as the frame lays them beside the pair (`draw()`, `pairGroup`): the rows hang on the pair's middle, the side's
   *  word on its own ball `dy` px from there. All from the pair's middle; `w` the width it asks for, `top`, `foot` the room it is tried in (a row under the name always: `gb`). */
  const tag = (n, ctx) => {
    const sp = app.splitName(n.t), q = n.ty === "positions" ? "" : sp.from, up = n.z > 0, px = app.nameFontPx(n), L = app.NG_LABEL_LEAD, fam = "px " + (app._displayFam || "'Space Grotesk'") + ", sans-serif", star = app.isMobile() ? 22 : 14;
    const line = (font, t, ls) => { ctx.font = font + fam; ctx.letterSpacing = ls || "0px"; const m = ctx.measureText(t); ctx.letterSpacing = "0px"; return m; };
    const a = line("700 " + px, app.graphName(n)), b = q && line("600 11.5", q), c = line("800 15.6", app.seatWord(n.ty, up), "0.6px");
    const name = 6 - (q ? L / 2 : 0), low = q ? name + L : name, clr = Math.max(18, Math.round(px * 0.78 + 4)), w = Math.max(a.width, b ? b.width : 0, c.width + 15 + star);
    return (dy) => {
      const role = up ? Math.min(name - clr, dy + 4) : q ? low + L : Math.max(name + clr, dy + 4);
      return { w, top: Math.min(name, role) - px, foot: Math.max(name + L, role) + 4, ink: [Math.min(name - a.actualBoundingBoxAscent, role - c.actualBoundingBoxAscent), Math.max(low + (b || a).actualBoundingBoxDescent, role + c.actualBoundingBoxDescent), Math.max(a.width, b ? b.width : 0, c.width)],
        star: [c.width + 15 - star, c.width + 15 + star, role - 4 - star, role - 4 + star] };
    };
  };
  const air = (z) => Math.max(...z.you.map((m) => m.hw)) + 11;
  /** What the app would name of framing `f`, and what that is worth; nothing where the place's own name would not stand whole and free. */
  const judge = (f, B, ctx) => {
    const { W } = app, { x, y, z, old } = f, Y = z.you[0].r * 1.28, h = air(z), T = B.tag(z.you[0].dy), D = B.drawer, put = (m) => ({ ...m, sx: x + m.dx, sy: y + m.dy });
    const lay = (x, edge, blocks) => { const right = W - x - h - 12, w = T.w > right && T.w <= x - h - 12 ? T.w : Math.min(T.w, Math.max(60, right)), sides = [x + h, x - h - w], fits = (l) => { const c = { l, r: l + w, t: y + T.top, b: y + T.foot }; return l >= edge + 4 && c.r <= W - 4 && c.t >= 4 && !blocks.some((q) => hit(c, q, 3)); };
      return [w, sides.find(fits) ?? (old ? sides[0] : -1e4)]; }, [w, l] = lay(x, B.edge, B.blocks), whole = (w, x) => w >= Math.min(T.w, W - h - 12 - Y - x);
    if (!old && (l < B.l || l + w > B.r || !whole(w, B.from))) return;
    if (!old && D) { const [w, l] = lay(x + D, 2 * D, B.beside); if (l < 0 || x + Y > W - D - 8 || !whole(w, B.from + D)) return; }
    const own = { l, r: l + Math.min(w, T.ink[2]), t: y + T.ink[0], b: y + T.ink[1] }, star = { l: l + T.star[0], r: l + T.star[1], t: y + T.star[2], b: y + T.star[3] };
    // (as the frame has it: a name for every ball of which some shows, room kept from every ball, also from those beyond the edge; worth something
    // only where the ball's middle is in sight)
    const P = z.M.map(put), orbs = [...z.you.map(put), ...P].map((m, j) => ({ i: m.i, x: m.sx, y: m.sy, r: m.r, reach: (j ? m.r : Y + 1) + 2 }));
    const M = P.filter((m, j) => { m.j = j; const c = ball(m.sx, m.sy, m.r), l = Math.max(0, c.l), t = Math.max(0, c.t), r = Math.min(W, c.r), b = Math.min(app.H, c.b); return c.r > B.edge && l < r && t < b && !B.blocks.some((q) => l >= q.l && r <= q.r && t >= q.t && b <= q.b); });
    if (f.by) M.sort(f.by);
    if (app._nm) delete app._nm.view;
    // (the pen as the frame has it, the line its letters stand on too: the app keeps a name's size from the first time it is asked, and drew the names of a place
    // framed before its first frame beside where it had made room for them, map-names.spec.ts)
    ctx.font = "600 12px 'Plus Jakarta Sans', sans-serif"; ctx.textBaseline = "bottom";
    const names = app._planNames("view", ctx, M, [own, star], orbs, "", true, { l: B.edge, r: W, b: app.H, blocks: B.blocks, v: 0 }); ctx.textBaseline = "alphabetic";
    const seen = (m) => m.sx > B.edge && m.sx < W && m.sy > 0 && m.sy < B.blocks[0].t; f.n = 0;
    f.left = l < x; f.w = w; f.score = M.reduce((v, m) => v + (seen(m) && names.has(m.i) && ++f.n, worth(m.j)) * (hit(ball(m.sx, m.sy, m.r), own, 0) ? -0.15 : !seen(m) ? 0 : names.has(m.i) ? 1 : 0.35), -f.cost); f.all = [ball(x, y, Y), own, star, ...M.map((m) => ball(m.sx, m.sy, m.r)), ...names.values()];
    // (today's framing is always allowed, but where it writes the name across a catch's line no other is held to what it names)
    if (old && B.says.some((q) => hit({ l, r: l + w, t: y + T.top, b: y + T.foot }, q, 0))) { f.n = f.w = 0; f.score = -99; }
    return f;
  };
  /** `f` with its names laid the likeliest move first; or from the top down, or from left to right, where that names more, up to `least` of them (by likelihood alone
   *  Half Guard, bottom, named one move fewer on a phone than it does as its cards lie), and past that only where what it names is played more: Standing Position, top,
   *  gave its second likeliest move for the 21st and the 25th. Never as the cards lie: they are dealt anew for every roll. */
  const laid = (f, B, ctx, least = 99) => [(a, b) => a.sy - b.sy, (a, b) => a.sx - b.sx].reduce((g, by) => { const q = judge({ ...f, by }, B, ctx); return q && (g.n < least ? q.n > g.n : q.n >= least && q.score > g.score + 0.01) ? q : g; }, f);
  /** THE FRAMING of `n` that names the most, the likeliest moves counting most. `old`: the app's own. */
  const find = (n, ks, old, B, pane) => {
    const { W, H, graphW } = app, mob = app.isMobile(), ctx = pen(), near = W / graphW / (mob ? VIEW.nearPhone : VIEW.near);
    // today's framing, as it is drawn with the least sizes, and as it was drawn before them. Where the larger balls would cost it a name, or a word of the
    // place's own, it keeps the sizes of before as well (`plain`): nothing that stood whole is lost to them. The floor for all the others
    // (`from`: the farthest left the place may stand. On a phone it keeps the app's own margin there, as it always did, NG_LABEL_LEFT_MIN. A name is cut only
    // where it would be from there as well)
    B.from = Math.max(B.l, B.drawer, mob ? app.NG_LABEL_LEFT_MIN - 8 : 0) + 8;
    B.tag = tag(n, ctx); const s0 = W / old.vw, [was, floor] = [0, 1].map((plain) => { const z = zoom(n, ks, s0, plain); return laid(judge({ old: 1, plain, z, cost: 0.4, x: (z.P.x - old.cx - (old._paneFraction || 0) * old.vw) * s0 + W / 2 + pane.shift, y: (z.P.y - old.cy) * s0 + H / 2 }, B, ctx), B, ctx); });
    let best = was.n < floor.n || was.w < floor.w - 0.01 ? floor : was;
    for (const lim of [VIEW.split, VIEW.few]) {
      const far = Math.min(near, Math.max(lim, W / graphW / VIEW.far)), S = [], N = 8;
      for (let i = 0; i <= N; i++) {
        const z = zoom(n, ks, near * (far / near) ** (i / N)), Y = z.you[0].r * 1.28, T = B.tag(z.you[0].dy), from = B.from + Y;
        for (let u = 0; u <= 10; u++) for (let v = 0; v <= 6; v++) {
          const x = from + (Math.min(B.r, W - B.drawer) - Y - 8 - from) * u / 10, y = B.t - T.top + (B.b - B.t + T.top - T.foot) * v / 6, free = (c, m) => !B.blocks.some((q) => hit(c, q, m));
          if (!free(ball(x, y, Y), 6)) continue;
          const cost = 0.55 * i / N + 0.25 * Math.hypot((u - 4) / 10, (v - 3) / 6);
          S.push({ z, x, y, cost, top: z.M.reduce((t, m, j) => { const c = ball(x + m.dx, y + m.dy, m.r); return t + (c.l > B.l && c.r < B.r && c.t > B.t && c.b < B.b && free(c, 2) && worth(j)); }, -cost) });
        }
      }
      let asks = 0;
      for (const f of S.sort((a, c) => c.top - a.top)) {
        const low = best.plain; if (asks > (low ? 4 * ASK : ASK) || !low && f.top <= best.score) break;
        if (!judge(f, B, ctx)) continue;   // (one whose name would not stand is refused before anybody is asked)
        asks++; if (f.n >= floor.n && f.w >= floor.w - 0.01 && (low || f.score > best.score)) best = f;
      }
      if (best.n >= Math.min(3, ks.length)) break;
    }
    if (best.old) return best;
    // the same picture, moved to the middle of the room it leaves: as far as nothing of it comes on what stands there
    const A = best.all, e = (k, m) => m(...A.map((c) => c[k])), dx = (B.l + B.r - e("l", Math.min) - e("r", Math.max)) / 2, dy = (B.t + B.b - e("t", Math.min) - e("b", Math.max)) / 2;
    // (and asked again there: at another edge the place's name may take its other side)
    for (const g of [1, 0.75, 0.5, 0.25]) {
      const f = judge({ ...best, x: Math.max(B.from + best.z.you[0].r * 1.28, best.x + dx * g), y: best.y + dy * g }, B, ctx);
      if (f && f.n >= best.n && f.score > best.score - 0.05 && !f.all.some((c) => B.blocks.some((q) => hit(c, q, 6)))) return laid(f, B, ctx, floor.n);
    }
    return laid(best, B, ctx, floor.n);
  };
  /** FRAMED ONCE and kept until the player goes somewhere else: cards that sort themselves, a question, a file that comes late, a scroll or the drawer
   *  frame nothing anew (the drawer pushes the map aside, as ever). A window of another size does. */
  app._placeView = (n, old) => {
    if (app._replay) return;   // (a film shows rolls that are over: no hand to frame, and its bar lies over the map's foot, where this could put the place)
    if (at !== app.focusIdx) { at = app.focusIdx; late = -1; app._mapHand = 0; for (const k of kept.keys()) if (k !== n.idx) kept.delete(k); }
    if (n.idx === late || !app.adj || !app.cam) return;
    const { W, H } = app, R = app._readerBand(), key = [W, R.bottom, app._giMode].join();
    let v = kept.get(n.idx);
    if (v?.key !== key) {
      const ks = hand(n); if (!ks.length) return;
      const mob = app.isMobile(), pane = app._paneLayout(true), l = pane.left, side = mob ? 8 : 24, D = l ? 0 : app.sbOffset() / 2;
      // the free map: over the cards, beside the index (24 + 200 px, where the reader will show it), off the controls at the top left (as the page stands at its top: where a part
      // of it is just now, edge-line.src.js marks `now`). The true edges, for
      // the side the place's name takes; the air is in `l`, `r` and `b`
      // WHO IS CAUGHT reads a line over the map for as long as that lasts (`says`: "Caught", and in what; under a story it is clipped, and has its place all the same). It paints nothing, so
      // a name was written across it. Any other place's line goes, and the map does not move for it
      // The map's share ends where the first thing over the cards begins: for whoever has never played that is a line, and its second row reaches over the end of the share (first-line.src.js).
      // Asked here, before it stands: a place is framed once
      const foot = R.bottom - firstLineOver(app, ...table(n).slice(0, 2), pen()), band = { l: 0, r: W, t: foot, b: H }, on = app._nameBlocks().blocks, knobs = on.filter((q) => !q.now && q.l < l + 40 && q.r < l + 90 && q.b < 130), says = on.filter((q) => app._dangerSet && q.el === app.evRef.current), blocks = [band, ...knobs, ...says], index = !mob && H > 500 && W - l >= 1350; if (index) blocks.push({ l: W - 224, r: W, t: 60, b: H });
      // THE DRAWER MAY COME (`drawer`: how far it pushes the map, half its width; `beside`: what stands over the map then, the controls go with its edge): the place and its
      // name stand where they are free with it as well, whether it is open or not. So nothing is framed anew when it opens, and nothing of the place goes under it: it took
      // the ball of Closed Guard, top, and as the place then counted as gone, the whole map lit up. Moves may go under it, as ever
      const f = find(n, ks, old, { l: l + side, t: 40, r: W - (index ? 240 : side), b: foot - 6, blocks, edge: l, drawer: D, says, beside: [band, ...says, ...knobs.map((q) => ({ ...q, l: q.l + 2 * D, r: q.r + 2 * D }))] }, pane);
      kept.set(n.idx, v = { key, ks, plain: f.plain || 0, by: f.by, n: f.n, left: f.left, at: { cx: f.z.P.x - (f.x - W / 2) / f.z.s, cy: f.z.P.y - (f.y - H / 2) / f.z.s, vw: W / f.z.s, _paneFraction: pane.shift / W } });
    }
    return v;
  };
  /** No marks at the edge until a hand has moved the map (edge-line.src.js); a place that stood before this file came keeps them, for it is not framed: a file
   *  that comes late takes nothing away. */
  app._unmarked = () => !app._mapHand && app.focusIdx !== late;
  app.rollCamTarget = (f, moving, i, ahead) => {
    const of = () => frame.call(app, f, moving, i, ahead), t = of(), n = !moving && !ahead && app.nodes?.[i ?? app.focusIdx];
    // (under a story the place a move leads to is as wide as it will be when the story is gone, and stands where the app has it in the strip the story leaves: `_afterStory`, intro.src.js)
    const s = n && app._afterStory?.(() => app._placeView(n, of())); if (s) { const P = app.pairMid(n), k = s.at.vw / t.vw; return { ...t, vw: s.at.vw, cx: P.x + (t.cx - P.x) * k, cy: P.y + (t.cy - P.y) * k }; }
    const v = n && app._placeView(n, t); return v ? app._paneCameraTarget(v.at) : t;
  };

  // ───── what steps back ─────
  /** ONE STRENGTH FOR EVERY BALL, eased: your moves over 1, ways in and the other side's moves weaker, the rest a hint. All at full again on the map from
   *  afar, once the place has left the picture, and wherever something else lights the map (a page's places, a look, danger). What a mouse rests on and
   *  a move's path are never dimmed. */
  const calm = (LY, scale) => {
    const N = app.nodes.length, f = app.focusIdx, n = app.nodes[f], wall = performance.now(), game = (app.now || 0) * 1000;
    let C = app._dims; if (C?.K.length !== N) C = app._dims = { K: new Float32Array(N).fill(1), line: 1, low: DIM[0], wall, game };
    // (an instant drawn once more is the same picture: the machine's own milliseconds between the two count for the next one)
    const dt = game === C.game ? 0 : Math.max(wall - C.wall, game - C.game); if (dt) { C.wall = wall; C.game = game; }
    // THE STRENGTHS HOLD WHILE THE GAME IS ON ITS WAY: from the press until the place it ends at is the one you stand on (`_shot`, app.src.jsx), and on any other way there
    // until it comes into the picture, if that is where the camera goes. The place left is out of the picture long before that, and the map lit up between any two places
    // A CATCH HAS A LIGHT OF ITS OWN (`_dangerSet`: draw() holds the rest at 0.3, from one frame to the next). Under it the strengths go to full, or both would dim; what the
    // frame shows goes over from the one to the other unbroken: without it the map blinked dark as you were caught, and lit up as you got out, until the next place
    const s = app._shot, danger = app._dangerSet, was = C.danger;
    if (danger !== was) {
      const by = (set, i) => set && !set.has(i) ? 0.3 : 1; C.danger = danger;
      for (let i = 0; i < N; i++) { const q = by(was, i) / by(danger, i); if (q !== 1) C.K[i] = Math.min(1, C.K[i] * q); }
      if (was && !danger) { C.on = !!C.T; C.left = { at: f, until: app.now + 1.5 }; }
    }
    const left = C.left, going = !app.endZoom && (s && s.home !== f && (s.home == null || app.now < s.until) || left?.at === f && app.now < left.until && !app._mapHand);
    if (!app.pulse || app.pulse.done) {
      const sees = (c) => { const k = app.W / c.vw, x = (n.x - c.cx) * k + app.W / 2, y = (LY(n) - c.cy) * k + app.H / 2; return c.vw < app.graphW * 0.6 && x > app._paneLayout().left && x < app.W && y > 0 && y < app.H; };
      const lit = !n || !app.adj || app._focusIdxSet?.size || danger || app._pathDim || app._lightOf() || !app._mapHand && f === late, here = !lit && !going && sees(app.cam);
      if (lit || !going && !here && (app._mapHand || !app.camTarget || !sees(app.camTarget))) C.on = false; else if (here) C.on = true;
      const key = [f, app.currentPos, app._giMode, app.optionIdxs].join();
      if ((here || danger && n) && C.key !== key) {
        const T = C.T = new Float32Array(N).fill(DIM[1]), pr = n.pi >= 0 ? app.nodes[n.pi] : null, place = n.ty === "positions", p = seat(); C.key = key;
        for (const a of [n, pr]) if (a) for (const k of app.adj[a.idx]) if (app._way(k, f) > 0 || (!place || a === pr) && app._way(a.idx, k) > 0) T[k] = DIM[0];
        // (where nothing is on the table, on a move's page: the places it can lead to)
        const ks = hand(n); C.out = new Set(ks.length || app.optionIdxs.length ? ks : [...app.adj[f]].filter((k) => k !== n.pi && app._way(f, k) > 0));
        for (const k of C.out) { T[k] = 1.5; const o = app.nodes[k].pi; if (o >= 0 && !C.out.has(o)) T[o] = DIM[0]; }
        for (const q of [n, pr, p, app.nodes[p.pi]]) if (q && !C.out.has(q.idx)) T[q.idx] = 1;
      }
    }
    // (what is pointed at, and a move's path, is on its way to full, and there: dimmed again in every frame and set back at its end, it kept the map awake. And
    // both the balls and the lines arrive, by what THIS frame draws: what comes ever nearer is another picture an hour later, and with 0.004 to go the map of a
    // slow machine slept a frame before the last)
    const r = app._reducedMotion() ? 1 : 1 - Math.exp(-dt / 160), { K } = C, T = C.on && C.T, L = T ? DIM[2] : 1, to = (v, t) => (v += (t - v) * r, Math.abs(t - v) < 0.01 ? t : v), full = [app._hover?.idx, ...(app.pulse?.path || []), ...(going && s?.ids || [])]; C.line = to(C.line, L); let far = Math.abs(L - C.line);
    for (let i = 0; i < N; i++) { const t = !T ? 1 : T[i] < 1 && full.includes(i) ? 1 : T[i]; if (K[i] !== t) { K[i] = to(K[i], t); far = Math.max(far, Math.abs(t - K[i])); } }
    if (far > 0.004) app._live("calm");
    for (const i of full) if (i >= 0 && K[i] < 1) K[i] = 1;
  };

  // ───── the least sizes ─────
  // A ball under its least size IS larger for the rest of the frame: its radius is LENT (as edge-line.src.js lends a place), so that its ring, its name
  // and its mark follow by the app's own measures, and given back at the frame's end, also when the frame threw.
  // (only at a place that is framed: not where today's framing keeps its own sizes, at a page with no move to frame, or at a place that stood before this file came)
  const least = (n) => !asked && (kept.get(app.focusIdx)?.plain ?? 1) ? 0 : n.idx === app.focusIdx ? NG_SEAT / 1.28 : asked?.has(n.idx) || app._dims?.on && app._dims.out.has(n.idx) ? MOVE : 0;
  const half1 = app._nodeHalfW = (n, scale, k, q, bare) => {
    const R = drawing ? 0 : least(n) / k / scale;
    return half.call(app, R > n.r || R > n.rSite ? { idx: n.idx, ty: n.ty, z: n.z, rep: n.rep, r: Math.max(n.r, R), rSite: Math.max(n.rSite || 0, R) } : n, scale, k, q, bare);
  };
  // THE NOTICE OF A REWARD stands at the top right of a wide window, where the place may stand now as well (opponent-turn-chain.spec.ts): it takes the left then,
  // beside the two buttons
  const notice = app.showNextChallengeReward;
  app.showNextChallengeReward = () => {
    notice.call(app); const el = app._challengeRewardEl, f = app.focusIdx; if (!el || app.isMobile()) return;
    const r = el.getBoundingClientRect(), c = app.canvas.getBoundingClientRect(), q = { l: r.left - c.left, r: r.right - c.left, t: r.top - c.top, b: r.bottom - c.top };
    if (app._lastNameBoxes?.some((b) => (b.i === f || b.i === app.nodes[f]?.pi) && hit(b, q, 12))) Object.assign(el.style, { right: "auto", left: app._paneLayout(true).left + 76 + "px" });
  };
  // The names of the moves take their room in the order they were framed in, not as the cards lie: cards that sort themselves changed which names stood there
  app._planNames = (pass, ctx, cands, ...q) => plan.call(app, pass, ctx, pass === "move" && kept.has(app.focusIdx) ? [...cands].sort(kept.get(app.focusIdx).by || ((a, b) => rank(seat())(a.i, b.i))) : cands, ...q);
  app._mapColor = (n, low) => { const c = color.call(app, n, low), u = drawing && low ? app._dims.K[n.idx] - 1 : 0; return u > 0 ? app.lerp3(c, W3, 0.4 * u) : c; };   // (a move of yours: fuller, and a little lighter)
  // (the size of a name's letters is the place's own, not that of the ball it is lent: 18 px were drawn where 22.5 fit, phone-name-fit.spec.ts)
  app.nameFontPx = (n) => { const q = lent.find(([m]) => m === n), r = n?.r; if (q) n.r = q[1]; try { return font.call(app, n); } finally { if (q) n.r = r; } };
  // THE NAME IN FLIGHT. The place's name is measured against the room beside it as the frame has it, and the framing leaves that room where the map comes to
  // REST: on the way there the place crosses a stretch where neither side holds it, and the name was cut ("Side Cont…"), changed sides or was gone for some
  // frames. While the camera moves by itself the name is whole, and on the side where it will stand
  let eye = [0, 0, 1], fly;
  app._flyName = (right, w, left) => fly ? fly.left ? left - w : right : undefined;
  app._fitText = (ctx, t, w) => fly && drawing && (t === app.graphName(app.nodes[app.focusIdx]) || t === app.splitName(app.nodes[app.focusIdx].t).from) ? t : fit.call(app, ctx, t, w);
  // A FIGURE IN THE PLACE'S BALL (figures.src.js, v1.441.0): its file is asked for once a place is stood on and the hand lies (or none has come for four seconds), and
  // only where the store has an address (`figuresAt`). Nothing on the front page, nor under its story. Where it does not come the ball is the ball
  let store = figuresAt(globalThis.location?.href), stood;
  const figures = () => {
    if (!store || app.nodes[app.focusIdx]?.ty !== "positions" || app._afterStory || !app._firstHandDone && app._before((stood ??= app.now) + 4)) return;
    const base = store; store = ""; import(app._appAsset("figures.js")).then((m) => m.installFigures(app, base)).catch(() => {});
  };
  app.draw = (...a) => {
    if (!app.nodes || !app.cam) return draw.apply(app, a);
    const { cx, cy, vw } = app.cam, went = Math.hypot(cx - eye[0], cy - eye[1]) / vw + Math.abs(eye[2] / vw - 1); eye = [cx, cy, vw];
    fly = went * app.W > 0.05 && !app._mapHand && kept.get(app.focusIdx);
    const scale = app.W / app.cam.vw, LY = app._liftNow(); lent = []; calm(LY, scale);
    for (const i of new Set([app.focusIdx, ...(app._dims.out || [])])) { const n = app.nodes[i], R = n ? least(n) / app._nodeK / scale : 0; if (R > n?.r || R > n?.rSite) { lent.push([n, n.r, n.rSite]); n.r = Math.max(n.r, R); if (n.rSite) n.rSite = Math.max(n.rSite, R); } }
    drawing = 1;
    try { return draw.apply(app, a); } finally { drawing = 0; for (const [n, r, s] of lent) { n.r = r; n.rSite = s; } lent = []; figures(); }
  };
}
