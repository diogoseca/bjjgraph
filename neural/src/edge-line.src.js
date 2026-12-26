// ONE LINE OF MARKS ALONG EVERY EDGE OF THE MAP (EDGE1, v1.428.0). A dot linked to the place you stand on that is out of sight stands on
// the edge of the map its own line leaves by; dots that would touch are one number; one single line, never a second row.
//
// A FILE OF ITS OWN, fetched with the belt's drawing after the first playable hand (`_ensureBeltArt`, app.src.jsx): no part of the first
// download, and where it does not come the map is as it was without it. It hangs itself on the app it is given. The app's own part, all
// of it in `draw()` and `attachInput`:
//   `_edge`     the links the frame draws; the generator's end is the moment after them, when the held dots' places are lent
//   `n.pin`     on a node, for the rest of the frame: 1 a mark of its own, 2 the dot a number speaks for (its line is drawn, the dot is
//               not), 3 any other dot of a number (neither is)
//   `n.was`     the same dot where it truly is, for the lines of ANOTHER place a mouse rests on: only the place stood on has marks
//   `_marks`    the boxes names and lights keep clear of
//   `_mapDown`  the map's own pointerdown, for a finger the browser gave to the hand
//   `_updateHover(e, 1)`  a press: true where it was a number's, also when the map has carried the number off since the finger came down
//               (the second tap of two: the first is still moving the map). Then it does nothing, and never what lies there now
// Published for the specs: `_pins`, the mark of every held dot by its index:
//   of    the dots it stands for (`{ k, w, out }`); two or more: a number
//   k     the one its line runs to and its press and light speak for, the strongest
//   ink, way, busy   a number's line stands for ALL its ways: its strength (as `rel` of a single line: 1 is your likeliest move's), which way
//         its lights run (1 out, -1 in) and how many. Yours: all their shares together. The rest: FLOOR, or a line that stands for 68 ways in is
//         as faint as one that says nothing. No number is under FLOOR. Which way: as the strongest runs; where none has a way of this half
//         of the place, as most of them do on its other half, or in the list without a card (one that runs both ways is a move from here);
//         0, and no light, where the graph gives none a direction (finishes played from elsewhere)
//   out   moves you can make from here: the ones the hand deals, as the lit lines are (`_way`). A listed move without a card keeps its faint
//         line, so it stands with the rest (a number never mixes the two)
//   x, y  its middle in px, `wx`, `wy` on the map; l, r, t, b its box; `e`, `u` its edge and its place along it
//
// 1. The map you see has straight edges: the screen's, the drawer's (where it will stand: it covers the map at once and only the camera
//    is eased after it), and the top and sides of the cards, taken as ONE box down to the foot (11 px above them, so that a number there is
//    whole). The cards are what stands in the reader, never told by their size: the article's index is as tall. A gap under 60 px beside
//    them is no edge. A control and the index are no edge either; a mark keeps off them.
// 2. A dot whose middle is on that map is left alone.
// 3. Free stretches: an edge less 21 px at each corner and whatever stands within 35 px of it: a control, the place's own name (where the
//    last frame wrote it, carried along with the place), the place and its other half, a linked dot on the screen. One too short for a
//    mark of each kind, a number or the biggest dot, is none. A mark is at most 24 px in half (BIG),
//    however close the map: less than the 35, and what two marks at a corner need of the 21.
// 4. On one stretch dots of a kind (your likeliest move there, your other moves, all the rest) nearer than a REACH are one mark. The reach
//    grows by a quarter until the line fits: all inside, none pushed far from where its line leaves. The likeliest gives up its own dot
//    only when the line has no room at all.
// 5. Under a hand a mark slides along its line (14 a second) and is packed again on the way, in the order they will stand in, so none
//    touches another in any frame. (Packed in the order they were in, two that had to change places pushed each other for ever, and the
//    map never slept.) Reduced motion: it is there at once.
export function installEdgeLine(app) {
  if (app._edge || app.__ngDestroyed) return;
  const { draw, _drawLight: light, _nameBlocks: blocks, _nodeHalfW: half, _pickAt: pick, _pressSelects: selects, _updateHover: hover } = app;
  let lent = [], place, nb, down, last, took, when = 0; const BIG = 24, FLOOR = 0.4;
  app._pins = new Map(); app._marks = [];
  const number = (k) => { const m = app._pins.get(k); return m?.of[1] ? m : null; };
  // A held dot IS on its edge for the rest of the frame (the place's lines, its orb, its name, the light on it): its place is LENT, and
  // given back at the frame's end, also when the frame threw. Nothing in the graph moves, and nobody outside a frame reads a lent place.
  // `was` holds what the lines read (`LY` reads `z` and `h`): a plain object, so that no dot becomes a prototype, which makes every read of
  // it slow in the whole frame (Side Control, a frame's script: 6.7 ms so, 3.1 with a plain one, 1.8 without marks).
  // (`rep`, `rSite`: drawn at its own size and strength, also a pair's second half while the two are one dot)
  const lend = (LY) => { for (const [k, m] of app._pins) { const n = app.nodes[k], { x, y, z, h, r, rep, rSite } = n; lent.push(n); n.was = { x, y, z, h, r, rep, rSite, pin: 0, was: 0 }; n.x = m.wx; n.y += m.wy - LY(n); n.rep = true; n.rSite = n.r = Math.min(r, m.r0); n.pin = !m.of[1] ? 1 : m.k === k ? 2 : 3; } };
  const back = () => { for (const n of lent) Object.assign(n, n.was); lent = []; };

  const line = (LY, sc, f) => {
    const { W, H, cam, _camOpen: dop, _lastPosCand: U, _pins: was } = app, me = app.nodes[f], pins = app._pins = new Map(), p0 = place;
    place = 0;
    // held while nothing else moves the eye: not while a move or the opening flies, over a film or the opponent's turn. (A phone's open
    // drawer covers the whole map)
    if (!me || f !== app.focusIdx || !app.adj || app.deckShown && app.isMobile() || app.pulse && !app.pulse.done || dop && !dop.cancelled || app._replay || app._chain) return pins;
    nb = blocks.call(app);
    const px = (n) => [(n.x - cam.cx) * sc + W / 2, (LY(n) - cam.cy) * sc + H / 2], P = place = px(me), kp = app._nodeK * sc, l = app._paneLayout(true).left, K = [], rows = [];
    P[2] = f;
    // the place's own name is known once it is written: a place just come to holds its dots from its second frame
    if (p0?.[2] !== f) { app._live("edge"); return pins; }
    // what a mark keeps off, as [left, top, right, bottom]
    const box = (q, x = 0, y = 0) => K.push([q.l + x, q.t + y, q.r + x, q.b + y]), ball = ([x, y], d) => K.push([x - d, y - d, x + d, y + d]);
    // (the name on either side of the place: it may change sides in any frame, and never onto a mark)
    if (U) for (const q of [U.usual, U.mirror]) box(q, P[0] - p0[0], P[1] - p0[1]);
    if (nb.you) box(nb.you);
    let x0 = W, x1 = l, t = H, big = 0;
    for (const b of nb.blocks) if (b.r > l + 1) {   // (not the drawer itself)
      const h = b.b - b.t;
      if (h > 60 && app._readerEl?.contains(b.el)) { x0 = Math.min(x0, b.l); x1 = Math.max(x1, b.r); t = Math.min(t, b.t - 11); } else if (h > 12) box(b);
    }
    if (t >= H || x0 - l < 60) x0 = l;
    if (t >= H || W - x1 < 60) x1 = W;
    t = Math.min(t, H);
    if (t < 60) { t = 0; K.push([x0, -9, x1, 9]); }   // the page scrolled up over the map: no edge there
    const on = (a, b) => app._edgeW?.get(a * app.nodes.length + b) > 0, out = ([x, y]) => x < l || x > W || y < 0 || y > (x > x0 && x < x1 ? t : H);
    ball(P, me.r * kp + 8); if (me.pi >= 0) ball(px(app.nodes[me.pi]), me.r * kp);
    for (const k of app.adj[f]) {
      const n = app.nodes[k]; if (!n || !app._rulesetMask()[k] || k === me.pi) continue;
      const z = px(n), go = app._way(f, k), back = app._way(k, f), d = Math.max(3.4, n.r * kp) * 1.24;
      if (out(z)) { big = Math.max(big, Math.min(d, BIG)); rows.push({ k, z, d: Math.min(d, BIG), w: go || back, out: go > 0 && (me.ty === "positions" || !back) }); } else ball(z, d);
    }
    // the edges: 0 upright, 1 lying; where; from, to; which way the map lies. Then the free stretches of each
    const A = x0 > l ? H : t, B = x1 < W ? H : t, E = [[0, l, 0, A, 1], [0, W, 0, B, -1], [1, 0, l, W, 1], [1, t, x0, x1, -1], [1, H, l, x0, -1], [0, x0, t, A, -1], [1, H, x1, W, -1], [0, x1, t, B, 1]], free = (K) => E.flatMap(([i, c, lo, hi, n], id) => {
      const room = ([a, b]) => b - a > Math.max(i ? 80 : 55, 4 * big + 10); let S = [[lo + 21, hi - 21]].filter(room);
      for (const q of K) if (q[i] < c + 17 * n + 18 && q[i + 2] > c + 17 * n - 18) S = S.flatMap(([a, b]) => [[a, Math.min(b, q[1 - i] - 4)], [Math.max(a, q[3 - i] + 4), b]].filter(room));
      return S.map(([lo, hi]) => ({ i, c, n, id, lo, hi, it: [] }));
    });
    const F = free(K); if (!F[0]) return pins;
    // where each line leaves the map, by halving (from a place out of sight: the dot's own side); then the nearest free place on an edge
    for (const r of rows) {
      const way = (u) => [P[0] + (r.z[0] - P[0]) * u, P[1] + (r.z[1] - P[1]) * u]; let u = 1, best = 1e9, to;
      if (!out(P)) for (let g = 0.5; g > 1e-4; g /= 2) u += out(way(u)) ? -g : g;
      const z = way(u);
      for (const e of F) { const a = z[1 - e.i], s = Math.max(e.lo, Math.min(e.hi, a)), d = Math.hypot(s - a, e.c - z[e.i]); if (d < best) { best = d; to = e; r.s = s; } }
      to.it.push(r);
    }
    // side by side in their order, each near the place it asks for: 2 all inside and none pushed far, 1 all inside, 0 no room
    const pack = (M, e) => {
      let q = e.lo, fits = 2;
      for (const m of M) { m.u = Math.max(m.s, q + m.z); q = m.u + m.z; }
      q = e.hi; for (const m of [...M].reverse()) { m.u = Math.min(m.u, q - m.z); q = m.u - m.z; if (Math.abs(m.u - m.s) > (m.out ? 110 : 46)) fits = 1; }
      return q < e.lo - 0.1 ? 0 : fits;
    }, first = (L) => [...L].sort((a, b) => b.w - a.w)[0];
    for (const e of F) {
      const I = e.it.sort((a, b) => a.s - b.s), top = first(I.filter((r) => r.out)); let M, tired = 0;
      for (let g = 60 + W / 12; ; g *= 1.25) {
        const last = []; M = []; if (g / 6 > e.hi - e.lo) tired++;   // at the end of its reach a line may push further than it likes; only then the likeliest move gives up its dot
        for (const r of I) { const i = !r.out ? 0 : r === top && tired < 2 ? 2 : 1, m = last[i]; if (m && r.s - m.of[0].s < (i ? Math.max(22, g / 6) : g)) m.of.push(r); else M.push(last[i] = { of: [r], out: r.out }); }
        for (const m of M) { const { of } = m, n = of.length; m.a = n > 1 ? Math.max(12, 3.5 * String(n).length + 7) : of[0].d; m.b = n > 1 ? 10 : m.a; m.r0 = BIG / 1.24 / kp; m.z = Math.max(11, (e.i ? m.a : m.b) + 2.5); m.s = of.reduce((a, r) => a + r.s, 0) / n; }
        M.sort((a, b) => a.s - b.s); if (pack(M, e) + tired > 1) break;
      }
      for (const m of M) { const o = was.get(m.of[0].k), u = o?.e.id === e.id ? o.u : m.u; m.s = u + (m.u - u) * (app._reducedMotion() ? 1 : 1 - Math.exp(-14 * Math.max(0, app.now - when))); if (Math.abs(m.s - m.u) > 0.4) app._live("edge"); else m.s = m.u; }
      pack(M, e);
      for (const m of M) {
        const { a, b, of } = m, c = e.c + (of[1] ? e.i ? e.c === t && t < H ? 0 : 10 * e.n : a * e.n : 0), [x, y] = e.i ? [m.u, c] : [c, m.u];
        Object.assign(m, { e, x, y, l: x - a, r: x + a, t: y - b, b: y + b, w: "mark", k: first(of).k, wx: (x - W / 2) / sc + cam.cx, wy: (y - H / 2) / sc + cam.cy });
        if (of[1]) {
          const s = of.reduce((s, r) => s + r.w, 0) / (m.out ? me.ty === "positions" ? app._plays(f).top : app._maxW[f] : 9), D = of.map(({ k }) => (on(me.pi, k) || on(f, k) ? 1 : on(k, me.pi) ? -1 : 0)).filter(Boolean);
          m.ink = Math.max(FLOOR, m.out ? Math.min(1, s) : 0); m.busy = m.out ? Math.sqrt(m.ink) : Math.max(0.2, Math.min(0.4, s));
          m.way = m.out ? 1 : first(of).w ? -1 : D[0] ? D.reduce((s, d) => s + d) < 0 ? -1 : 1 : 0;
        }
        for (const r of of) pins.set(r.k, m);
      }
    }
    return pins;
  };

  app._edge = (LY, sc, f) => {
    const pins = line(LY, sc, f); app._marks = [...new Set(pins.values())];
    return pins.size ? (function* () { for (const l of app.links) if (!(l[0] === f && pins.has(l[1]) || l[1] === f && pins.has(l[0]))) yield l; lend(LY); })() : app.links;
  };
  // (the controls over the map are measured once a frame, for the marks and the names alike; between two frames anew: a menu may have opened)
  app._nameBlocks = () => nb || blocks.call(app);
  app._nodeHalfW = (n, sc, k, lod, bare) => half.call(app, n, sc, k, lod, bare || n.pin);   // (a mark wears no rings)
  app.draw = function () {
    app._marks = [];
    try { draw.apply(app, arguments); } finally { back(); when = app.now; nb = 0; }
    app._lastNameBoxes = app._lastNameBoxes?.filter((q) => q.w !== "mark");
  };
  // the numbers, flush with their edge (the end beyond it is off the screen, or under the card): filled in your side's colour for moves you
  // can make, an outline for the rest. They are the map's, so they are drawn before the light, whose layer lies over all of it and under
  // every name; and the light asks where the dots truly are: it stands clear for the place it shows, which need not be the one stood on
  app._drawLight = (ctx, F) => {
    const { dpr, _marks: marks } = app;
    if (marks.length) {
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = "round"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "700 11px 'Plus Jakarta Sans', sans-serif"; ctx.globalAlpha = app.alpha * app._fogLow;
      for (const m of marks) if (m.of[1]) {
        const h = (m.r - m.l) / 2 - 10, { i, c, n } = m.e;
        for (const [w, col] of m.out ? [[20, app.rgba(app._mapColor(app.nodes[app.focusIdx]), 1)]] : [[20, "#4f587c"], [18, "#1c1e34"]]) { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(i ? m.x - h : c, m.y); ctx.lineTo(i ? m.x + h : m.x + n * h, m.y); ctx.stroke(); }
        ctx.fillStyle = m.out ? "#12162a" : "#dbe2f0"; ctx.fillText(m.of.length, m.x, m.y + 1);
      }
      ctx.restore();
    }
    back(); light.call(app, ctx, F); lend(F.LY);
  };

  // A PRESS picks a mark where it is drawn, and all of a number takes it, whatever dot lies under it.
  const under = (cx, cy) => { const r = app.canvas.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; return app._marks.find((q) => q.of[1] && x > q.l && x < q.r && y > q.t && y < q.b); };
  app._pickAt = (cx, cy) => {
    const m = under(cx, cy); if (m) return [m.k, 0];
    lend(app._LY); try { return pick.call(app, cx, cy); } finally { back(); }
  };
  app._pressSelects = (i) => selects.call(app, i) || !!number(i);
  // a number is no node: nothing lights, and a press there shows more map
  app._updateHover = (e, press) => {
    hover.call(app, e); const h = app._hover, m = h && !h.star ? number(h.idx) : null, on = m || press && down;
    if (on) { app._hover = null; if (press) last = e; } if (m && press) app._edgeShow(m);
    return on;
  };
  // A NUMBER PRESSED: twice as much map, never more, nor more than the wheel shows (2.6 graphs), and the place moved to the far side of what shows, so that the room is where the
  // dots it stands for are. The camera is the player's then, as after a drag.
  app._edgeShow = (m) => {
    const R = app._viewRect(), me = app.nodes[app.focusIdx], n = app.nodes[m.k], y = app._LY(me), vw = Math.min(2 * app.cam.vw, 2.6 * app.graphW), dx = n.x - me.x, dy = app._LY(n) - y, k = 0.36 / (Math.hypot(dx, dy) || 1);
    app.camTarget = { vw, cx: me.x + dx * k * R.width * vw / app.W, cy: y + (dy * k * R.height + (app.H - R.top - R.bottom) / 2) * vw / app.W };   // (the drawer's share is the camera's own: `_paneCameraTarget`)
    app._stagedCamFree = false; app.holdCamera(6);
  };
  // A FINGER IS HEARD BEFORE THE CONTROL: the hand's row keeps its presses to itself, so a touch the browser moved THERE (`_mapTouch`)
  // never came to the map. A finger is 20 to 30 px wide, and every number over a phone's hand was dead to one, pressed in its middle too
  // (measured at 390x691; a tap without a width, as Playwright's own, was not). On the way down, then: the row never sees it.
  // A PRESS WHERE A NUMBER WAS PRESSED IS THAT NUMBER'S for half a second and 28 px around, whatever stands there by then: the first tap of
  // two moves the map, the number is often gone when the second finger comes down, and it began a roll nobody chose (18 of 75 at rest) or left
  // the one in play (16 of 75).
  // The time is the event's own: between two frames the map's clock stands at the last one, seconds behind the finger on a busy page. Kept of every press that
  // was a number's, also one that showed nothing because the map was moving already and carried the number off before the finger was lifted.
  // AND ITS CLICK IS THE NUMBER'S TOO (`took`): the click goes to the control the browser gave the finger to, whoever holds the pointer, so a number
  // pressed beside "Your moves · Shown" hid the moves as well. (A key's click has no `detail`: it is the control's.)
  // WHOSE THE PRESS IS the map's own pick says, here as at the lift (`_updateHover`): up to 28 px from a number. Asked of the number's box alone
  // (`under`), a finger 3 px beside it showed more map and hid the moves all the same.
  const el = app.wrapRef?.current;
  if (el) app._on(el, "click", (e) => { if (took && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true);
  if (el) app._on(el, "pointerdown", (e) => {
    if (!app.cam || !app.nodes) return;   // (no map yet: the first press of a visit fetches this file, and the graph's data may still be on its way)
    const again = last && e.timeStamp - last.timeStamp < 500 && Math.hypot(e.clientX - last.clientX, e.clientY - last.clientY) < 28;
    down = again || number(app._pickAt(e.clientX, e.clientY)[0]); took = 0;
    if (e.target !== el && e.target !== app.canvas && (again || app._mapTouch(e) >= 0)) { took = down; e.stopPropagation(); app._mapDown(e); }
  }, true);
  app.requestFrame("edge");
}
