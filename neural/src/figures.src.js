// A FIGURE IN THE BALL YOU STAND ON, from a store of pictures (v1.441.0). Open a position: its ball holds a still figure; a moment later the figure turns slowly
// by itself; a finger or the mouse ON THE BALL turns it. Every other ball, and every place without a figure, is as it was.
//
// A FILE OF ITS OWN, fetched by place-view.src.js once a place is stood on, and only where the store has an address (figures-store.src.js). It hangs itself on the
// app it is given, as edge-line.src.js does; the app knows nothing of it.
//
// WHAT IS ASKED FOR, AND WHEN. The store's list, once a visit. Then, for the place stood on and no other, the still; then, in a quiet moment after it, the ring:
// ONE picture with all its sides. Each of the three waits until the hand lies and the map rests, and goes out as what matters least (`priority: low`), so a slow line
// delays no card, no move and no flight.
// WHAT FAILS IS SILENT: no store, a list that is none, a place it does not name, a picture that does not come or is not what the list says. The ball stays the one it
// was; what has failed is not asked for again in this visit. Without its ring a figure stands still.
//
// THE BALL GROWS WITH ITS FIGURE, never before it: to 64 px on a phone and 72 on a computer, in 0.22 s, its middle where it was (a figure is not read in the 24 px that
// ball has on a phone). Its radius is LENT for the frame, as place-view.src.js lends, so its rim, its gold and its name follow by the app's own measures. It goes back
// the same way when the place is left, and while the map is drawn from afar. Nothing grows under a finger that is down.
//
// THE MAP SLEEPS WHILE THE FIGURE TURNS: it is painted on a small canvas of its own over the ball, some twenty times a second, and asks the map for nothing.
// NOTHING IS PAINTED THAT NOBODY SEES: the page hidden, or the ball under the article, the drawer or a box: no picture and no frame asked for. Whether it is seen is
// asked with every frame of the map; whatever lays something over the map, or takes it away, wakes the map (`startLoop`, app.src.jsx).
// MEMORY: a ring open is 8 to 10 MB. One is held at most; leaving the place closes it there and then, also one that is still being opened.
//
// Published for the specs: `app._figure`, `{ key, still, ring, side, grow, held, seen, r, painted }`.
//
// Units: tests/figures.test.mjs. In the page itself, under a hand: e2e/journeys/figures.spec.ts. Both on the neutral pictures of e2e/fixtures/figures.

/** Half the width of a ball with a figure, px: on a phone, on a computer. */
export const NG_FIGURE_HALF = [32, 36];
/** One round by itself, in seconds; how long it takes to come up to that pace, and to run down to it from a throw. */
export const NG_FIGURE_ROUND = 20;
const PACE = 0.5, GROW = 0.22, FPS = 22, MOST = 1.5;
/** The app's own line between a tap and a drag, px (`attachInput`: moved < 5). */
const TAP = 5;
/** No ring larger than this is opened, in dots (16 MB): a list can be wrong. */
const DOTS = 4e6;

/** THE LIST, READ: a map from a place ("Positions/Mount/Top") to its sides, its columns and its sizes, the smallest first, every address whole. A place that is not
 *  written as it must be is left out, the others stay; a file outside the list's own folder is none. Throws where there is no list at all. */
export function readList(json, base) {
  const out = new Map(), whole = (n, max) => Number.isInteger(n) && n > 0 && n <= max;
  if (json.version !== 1) throw new Error("another version");
  for (const [key, p] of Object.entries(json.places)) try {
    const file = (f) => { const u = new URL(f, base).href; if (typeof f !== "string" || !u.startsWith(base)) throw 0; return u; };
    const sizes = p.sizes.map((s) => ({ size: s.size, still: file(s.still), ring: file(s.ring) })).sort((a, b) => a.size - b.size), last = sizes[sizes.length - 1];
    if (whole(p.sides, 720) && whole(p.columns, p.sides) && sizes.every((s) => whole(s.size, 1024)) && p.columns * Math.ceil(p.sides / p.columns) * last.size ** 2 <= DOTS) out.set(key, { sides: p.sides, columns: p.columns, sizes });
  } catch { /* this place has none */ }
  return out;
}
/** The smallest picture at least as wide as the ball, in dots; else the largest. */
export const pickSize = (sizes, dots) => sizes.find((s) => s.size >= dots) || sizes[sizes.length - 1];
/** The two sides a turn lies between, and how far it is on its way from the one to the other: the last is followed by the first. */
export function between(turn, sides) { const t = ((turn % sides) + sides) % sides, i = Math.floor(t) % sides; return { i, j: (i + 1) % sides, f: t - Math.floor(t) }; }
/** A drag as wide as the ball is half a round: what stood at its one edge stands at the other, as if the finger held it. */
export const dragged = (px, width, sides) => px / width * sides / 2;
/** The pace after `dt` seconds: from whatever it was thrown with to its own, softly. */
export const paced = (v, own, dt) => own + (v - own) * Math.exp(-dt / PACE);

let list;   // (once a visit: the file is one, also where the page mounts its app anew)
const failed = new Set();

export function installFigures(app, base) {
  if (app._figure || app.__ngDestroyed) return;
  const { draw, _nodeHalfW: half, _pickAt: pick, _nameBlocks: blocks, _liftNow: lift, pairMid: mid, nameFontPx: font } = app, S = app._figure = { key: null, still: false, ring: false, side: 0, grow: 0, held: false, seen: false, r: 0, painted: 0 };
  const el = document.createElement("canvas"), g = el.getContext("2d");
  // (pointer-events none: every press goes to the map, which is asked first whether it is the ball's, below)
  el.className = "ng-figure"; el.width = el.height = 1; el.setAttribute("aria-hidden", "true"); el.style.cssText = "position:absolute;left:0;top:0;border-radius:50%;pointer-events:none;visibility:hidden;transform-origin:0 0";
  (app._wayG?.canvas || app.canvas).after(el);

  let at = null;      // the place stood on: { n, key, of: its row of the list, still, ring, stop }
  let ball = null;    // the ball that is large, or on its way: the place's, or for a moment the one just left
  let turn = 0, v = 0, raf = 0, timer = 0, last = 0, then = 0, rested = 0, eye = "", hold = null, fresh = false, lent = null;
  const less = () => app._reducedMotion(), big = () => NG_FIGURE_HALF[app.isMobile() ? 0 : 1], get = (url, signal) => fetch(url, { credentials: "omit", redirect: "error", priority: "low", signal }).then((r) => { if (!r.ok) throw new Error(r.status); return r; });
  const open = async (url, signal, w, h) => {
    const pic = await createImageBitmap(await (await get(url, signal)).blob());
    if (signal.aborted || pic.width !== w || pic.height !== h) { pic.close(); throw new Error("not the picture"); }
    return pic;
  };

  /** THE PLACE WHOSE BALL MAY HOLD A FIGURE: the position stood on, at rest. None while a move travels, in a catch, under a film, a story or a round's end, and
   *  where something else lights the map (a page's places, a session, a look): the map speaks of something else then. */
  const stands = () => {
    const n = app.nodes?.[app.focusIdx];
    return n && n.ty === "positions" && app.adj && app.rsAllowsIdx(n.idx) && !app.pulse && !app._dangerSet && !app._replay && !app._afterStory && !app.endZoom && !app._focusIdxSet?.size && !app._sessionNodes?.length && !app._lightOf() ? n : null;
  };
  const leave = () => {
    if (!at) return;
    at.stop.abort(); at.still?.close(); at.ring?.close(); at = null;   // (what the small canvas shows stays on it while the ball goes back)
    hold = null; rest(); S.key = null; S.still = S.ring = S.held = false;
  };
  const arrive = (n) => { at = { n, key: app._nodeUrlPath(n.idx)?.slice(1), stop: new AbortController() }; S.key = at.key; rested = 0; };

  /** The list, the still, the ring: one after the other, each asked for by a frame of a map at rest (`quiet`). */
  const fetchNext = () => {
    const p = at, { signal } = p.stop, fail = () => { if (!signal.aborted) { failed.add(p.key + p.step); p.busy = false; } };
    if (p.busy || failed.has("list") || failed.has(p.key + "still")) return;
    p.busy = true;
    list ??= get(new URL("manifest.json", base)).then((r) => r.json()).then((j) => list = readList(j, base)).catch(() => { failed.add("list"); list = new Map(); });
    if (list.then) return void list.then(() => { p.busy = false; app.requestFrame("figure"); });
    p.of = list.get(p.key); if (!p.of) return;   // (busy for good: this place has none)
    const s = p.size ||= pickSize(p.of.sizes, Math.round(2 * Math.max(big(), today()) * app.dpr)), { sides, columns } = p.of;
    if (!p.still) { p.step = "still"; open(s.still, signal, s.size, s.size).then((pic) => { p.still = pic; p.busy = false; S.still = true; fresh = true; turn = v = 0; app.requestFrame("figure"); }).catch(fail); return; }
    p.busy = false; if (p.ring || p.asked || less() || S.grow < 1 || failed.has(p.key + "ring")) return;
    p.asked = true; p.step = "ring";
    (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(() => {
      if (signal.aborted) return;
      open(s.ring, signal, columns * s.size, Math.ceil(sides / columns) * s.size).then((pic) => { if (less()) { p.asked = false; return pic.close(); } p.ring = pic; S.ring = true; fresh = true; app.requestFrame("figure"); }).catch(fail);
    }, { timeout: 2000 });
  };
  /** Half the width the ball has today, px: what it grows from, and goes back to. */
  const today = (n = at.n) => half.call(app, { idx: n.idx, ty: n.ty, r: n.r, rSite: n.r }, app.W / app.cam.vw, app._nodeK, app._lodK, true) * (app.pulse ? 1 : 1.28);
  /** From afar the map is the one people know: no figure, and every ball its own size. */
  const near = () => Math.max(0, Math.min(1, (app.W / app.cam.vw - 1.2) / 0.3));
  /** What the ball is, in the map's own measure: a radius that makes it `R` px wide in half, as `draw()` draws it. */
  const part = () => S.grow * (2 - S.grow) * near(), radius = () => { const t = today(ball), k = part(); return k > 0 ? t + Math.max(0, big() - t) * k : 0; };
  // ITS OTHER BALL STEPS ASIDE, by what the larger one needs and no more, straight away from it: on a phone the two stand 15 px apart, and under a ball of 64 nobody
  // could see it, nor press it for the other side. Said through the frame's own lift, so that it is drawn, lined and pressed in one place; the middle of the two stays
  // what it was (`pairMid`), for the camera goes by that, and the map does not move
  let plain = null;
  app._liftNow = () => {
    plain = null; const ly = lift.call(app), q = ball && app.nodes[ball.pi], e = q && part(); if (!e) return ly;
    const k = app.W / app.cam.vw, d = ly(q) - ly(ball), aside = Math.max(0, big() + half.call(app, q, k, app._nodeK, app._lodK, true) + 3 - Math.abs(d) * k) * e / k * (d < 0 ? -1 : 1);
    plain = ly; return app._LY = (n) => n === q ? ly(n) + aside : ly(n);
  };
  app.pairMid = (n) => { const now = app._LY; if (plain) app._LY = plain; try { return mid.call(app, n); } finally { app._LY = now; } };

  // ───── the picture ─────
  const paint = () => {
    const p = at; if (!p?.still) return;
    const w = el.width, { sides = 1, columns = 1 } = p.of, s = p.ring ? p.size.size : 0, side = (i, a) => { g.globalAlpha = a; g.drawImage(p.ring, i % columns * s, Math.floor(i / columns) * s, s, s, 0, 0, w, w); };
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.clearRect(0, 0, w, w); fresh = false; S.painted++;
    if (!p.ring) return void g.drawImage(p.still, 0, 0, w, w);
    // (under a finger one whole side, sharp; by itself the one fades into the next: their two strengths always make one)
    const { i, j, f } = between(hold ? Math.round(turn) : turn, sides); side(i, 1 - f); if (f) { g.globalCompositeOperation = "lighter"; side(j, f); } S.side = i + f;
  };
  const rest = () => { clearTimeout(timer); cancelAnimationFrame(raf); timer = raf = last = 0; };
  const turns = () => at?.ring && S.seen && app._fr && !document.hidden && !less() && !app.__ngDestroyed;   // (`_fr`: none in test mode, where only the pump draws)
  const step = (t) => {
    raf = 0; if (!turns()) return rest();
    const { sides } = at.of, own = sides / NG_FIGURE_ROUND, dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
    if (!hold) { v = paced(v, own, dt); turn = (turn + v * dt) % sides; }
    paint(); go(!hold && Math.abs(v - own) > own / 4);
  };
  /** The next picture: at once under a finger and while it runs on, else some twenty a second; none under a finger that rests. */
  const go = (now) => {
    if (raf || !turns() || hold && !now) return;
    clearTimeout(timer); timer = 0;
    if (now) raf = requestAnimationFrame(step); else timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(step); }, 1000 / FPS - 8);
  };

  /** Is any of the ball to be seen: its middle, or a point near one of its sides, is the map's own under everything the page lays over it. */
  const seen = (x, y, r) => {
    if (document.hidden || app._mapCovered()) return false;
    const c = app.canvas.getBoundingClientRect();
    return [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].some(([a, b]) => app._onMap(document.elementFromPoint(c.left + x + a * r, c.top + y + b * r)));
  };
  const place = (n) => { const k = app.W / app.cam.vw; return [(n.x - app.cam.cx) * k + app.W / 2, (app._LY(n) - app.cam.cy) * k + app.H / 2]; };
  const seat = () => {
    const R = ball ? radius() : 0;
    if (!R) { if (el.style.visibility !== "hidden") el.style.visibility = "hidden"; S.seen = false; S.r = 0; return; }
    const [x, y] = place(ball), d = app.dpr, w = Math.min(512, Math.round(2 * Math.max(big(), today(ball)) * d)), snap = (q) => Math.round(q * d) / d;
    if (at?.n === ball && Math.abs(el.width - w) > 1) { el.width = el.height = w; el.style.width = el.style.height = w / d + "px"; fresh = true; }
    el.style.visibility = ""; el.style.opacity = S.grow * near() * app.alpha; el.style.transform = `translate(${snap(x - R)}px,${snap(y - R)}px) scale(${2 * R * d / el.width})`;
    S.r = R; S.seen = seen(x, y, R); if (S.seen && fresh) paint(); if (S.seen) go(); else rest();
  };

  app.draw = (...a) => {
    if (!app.nodes || !app.cam) return draw.apply(app, a);
    const n = stands(), now = app.now, dt = Math.max(0, Math.min(0.05, now - then)); then = now; app._liftNow();
    if (at && at.n !== n) leave();
    if (n && !at) arrive(n);
    if (at?.still && ball !== at.n) { ball = at.n; S.grow = 0; slim = app.isMobile() && !fits(ball); }
    if (at?.ring && less()) { at.ring.close(); at.ring = null; at.asked = S.ring = false; fresh = true; hold = null; rest(); turn = 0; }
    if (ball) {
      const to = at?.still && at.n === ball ? 1 : 0;
      if (S.grow !== to && !(to && !S.grow && down.size)) { S.grow = less() ? to : Math.max(0, Math.min(1, S.grow + (to ? dt : -dt) / GROW)); app._live("figure"); }
      if (!S.grow && !to) ball = null;
    }
    // THE LOAN: the radius, the site's (two halves drawn as one), and the arrival's bloom by as much less, for that is measured by the ball: it stays the bloom it was
    const R = ball ? radius() : 0;
    if (R) { const q = ball, k = app._nodeK * app.W / app.cam.vw * (app.pulse ? 1 : 1.28), r = Math.max(q.r, R / k); lent = [q, q.r, q.rSite, q.litK]; q.litK = (q.litK || 1) * q.r / r; q.r = r; if (q.rSite) q.rSite = Math.max(q.rSite, r); }
    try { return draw.apply(app, a); } finally {
      if (lent) { [, lent[0].r, lent[0].rSite, lent[0].litK] = lent; lent = null; }
      seat();
      // THE MAP RESTS: nothing has moved for half a second, and the hand lies (or none comes: a place only looked at)
      if (at && !at.ring) {
        const e = [app.cam.cx, app.cam.cy, app.cam.vw].join(), still = e === eye; eye = e;
        // (while something moves no moment is named: the map draws again by itself when it is over, and naming one woke it twice a second under a move)
        if (!still || app.activeMove || down.size) rested = 0; else if (!app._before((rested ||= now) + (app._firstHandDone ? 0.5 : 4))) fetchNext();
      }
    }
  };
  // what is asked between two frames, and by the names within one: how wide the ball is
  app._nodeHalfW = (n, scale, k, q, bare) => { const R = !lent && n === ball ? radius() : 0, w = half.call(app, n, scale, k, q, bare); return Math.max(w, R); };
  // (the size of the name's letters is the place's own, as place-view.src.js has it)
  // THE PLACE'S NAME STAYS WHOLE: where a phone has no room for it beside the larger ball, on either side, its letters go down to the phone's smaller size as the ball
  // grows. Asked once, as it begins to (`slim`), so that no drag changes them
  let slim = false;
  const fits = (n) => { const [x] = place(n), need = big() + 11 + 12 + app._labelWidthPx(n, font.call(app, n)); return x + need <= app.W || x - need >= 0; };
  app.nameFontPx = (n) => {
    const q = lent?.[0], r = q?.r; if (q) q.r = lent[1];
    try { const px = font.call(app, n); return slim && n === ball ? px + (Math.min(px, app.NG_NAME_PX_NARROW) - px) * part() : px; } finally { if (q) q.r = r; }
  };
  // (the small canvas lies over the map as the lights' does: no control, and no name keeps clear of its box)
  app._nameBlocks = () => { const q = blocks.call(app); return { ...q, blocks: q.blocks.filter((b) => b.el !== el) }; };
  // A PRESS ON THE BALL IS THE PLACE'S, all over it: the map looks no farther than 28 px from a ball's middle, and a press on this one's rim was one beside it
  app._pickAt = (x, y) => { const d = off(x, y); return d == null ? pick.call(app, x, y) : [ball.idx, (d * app.cam.vw / app.W) ** 2]; };

  // ───── a finger on the ball ─────
  // Heard on the window before the map hears it. ONLY A PRESS THAT BEGINS ON THE BALL: everywhere else, and for a second finger, the map has its own. The press goes on to the
  // map, so that a tap is the tap it was; its moves do not, and once they are a drag the map lets go of it (`_cancelGraphInput`)
  const down = new Set(), off = (x, y) => {
    if (!ball || !S.r || !app.cam) return null;
    const c = app.canvas.getBoundingClientRect(), [bx, by] = place(ball), d = Math.hypot(x - c.left - bx, y - c.top - by); return d <= S.r ? d : null;
  };
  const end = (throwIt) => { if (!hold) return; const h = hold, { sides } = at.of, most = MOST * sides; hold = null; S.held = false; turn = Math.round(turn); v = throwIt && performance.now() - h.t < 80 ? Math.max(-most, Math.min(most, h.v)) : 0; last = 0; go(true); };
  const on = (type, fn) => app._on(window, type, fn, { capture: true });
  on("pointerdown", (e) => {
    if (e.isPrimary && !hold) down.clear();   // (a press whose end was never heard is over by the next one)
    down.add(e.pointerId);
    if (hold) {   // a second finger: a pinch is the map's, with both of them
      const { id, x, y, drag } = hold; end();
      if (drag) app._mapDown({ type: "pointerdown", pointerId: id, clientX: x, clientY: y, target: app.canvas, button: 0, pointerType: e.pointerType, timeStamp: e.timeStamp });
      return;
    }
    if (!at?.ring || !S.seen || S.grow < 1 || e.button || down.size > 1 || !app._graphInputOn() || off(e.clientX, e.clientY) == null || !app._onMap(document.elementFromPoint(e.clientX, e.clientY))) return;
    hold = { id: e.pointerId, x0: e.clientX, x: e.clientX, y: e.clientY, turn: turn = Math.round(turn), moved: 0, v: 0, t: 0 }; v = 0; S.held = true; rest(); paint();
  });
  on("pointermove", (e) => {
    if (!e.buttons) down.delete(e.pointerId);
    if (hold?.id !== e.pointerId) return;
    e.stopPropagation();
    const h = hold, { sides } = at.of, t = performance.now(), was = turn, wrap = app.wrapRef.current;
    h.moved += Math.abs(e.clientX - h.x) + Math.abs(e.clientY - h.y); h.x = e.clientX; h.y = e.clientY; app.lastInteract = app.now;
    if (!h.drag && h.moved >= TAP) { h.drag = true; app._cancelGraphInput(); try { wrap.setPointerCapture(h.id); } catch { /* gone already */ } wrap.style.cursor = "grabbing"; }
    turn = h.turn + dragged(h.x - h.x0, 2 * S.r, sides);
    if (h.t) { const k = Math.min(1, (t - h.t) / 60); h.v += ((turn - was) / Math.max(1, t - h.t) * 1000 - h.v) * k; } h.t = t;
    go(true);
  });
  for (const type of ["pointerup", "pointercancel"]) on(type, (e) => { down.delete(e.pointerId); if (hold?.id === e.pointerId) end(type === "pointerup"); });
  app._on(document, "visibilitychange", () => { down.clear(); if (document.hidden) { end(); rest(); } });
  app._life?.signal.addEventListener("abort", () => { leave(); el.remove(); });
}
