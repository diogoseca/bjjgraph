// THE FRONT PAGE WAITS (v1.437.0), AND COUNTS DOWN (v1.440.0). The front page used to throw a visitor into a roll before they could look around:
// about a second of map, then a place and a hand nobody had asked for. Now "/" shows the whole map at rest from its first picture, small lights
// running over it. Once it stands, a thin ring runs out low in the middle beside "Rolling in 5", 4, 3, 2, 1; then the roll starts as it always did.
// (Until v1.440.0 a button stood there, which filled in eight seconds.)
//
//   ANY touch, click, drag, wheel or key, a drawer or a dialog that opens, ends the count for as long as the page lives: it fades away and does not
//   come back. A mouse that only moves is no act. What is left is the bare map: a press on a dot opens its page (`_roam`), a move picked there starts
//   the roll. There is nothing to press here, and nothing that could catch a press.
//   Back from a place leads here again (`_step`: the entry carries `ngMap`), never to a new draw, and without the count: nothing of a page read before
//   is left over the map (`own`), and a practice begun here gives the front page back when its drawer closes (`card`).
//   The clock runs only while the page is in sight, and from the picture on which the map has come up whole (`alpha`). It IS the ring, one animation:
//   what is seen running out, what is counted and what starts the roll cannot come apart. Reduced motion: no lights, no ring, the number alone.
//   A screen reader is told once, in one sentence, as the count begins; the seconds are not read out.
//   Settings, Rolling, "Start rolling when I open the app" (`rollOnOpen`, off): the opening as it was. Then this file is not asked for.
//
// A FILE OF ITS OWN, asked for beside the graph (app.src.jsx, boot), which is two hundred times its weight: it is there first. The app's own part
// is that request and its limit: for this file the opening waits no longer than it may take by itself (`_introHold`), so where it does not come,
// or fails, the roll starts as before. Everything else is hung on the app it is given; it is told of the journey, e2e/journeys/front-page-waits.spec.ts.
// A newcomer the introduction is for gets that instead (intro.src.js, `ngFront`); the third of them who get no story (`today`) get this.
//
// WHAT IS SENT: neural_opening_shown, once in a page's life; `by` on neural_roll_started: "clock" from here ("button" until v1.440.0), "auto" where the app
// started it by itself (the setting, or this file missing; `_firstOpening`). A press on a dot starts no roll: it is counted as a place opened, as anywhere.
//
// EVERY BYTE HERE IS ON THE WAY TO THE FIRST PICTURE (payload-first-hand.spec.ts counts it): a fifth of it is the style, a tenth the lights.
const SECONDS = 5;
/** The map's own measures in graph widths: how high it is, and where its middle lies beside the graph's (`gcx`, `gcy`): the page's outline of it is laid
 *  with them before the graph is here. tests/opening_waits.test.mjs measures them again. */
const NG_MAP_BOX = { h: 0.5485, x: -0.1014, y: -0.0096 };
/** Where the resting map stands: under the top row, above the count, beside an open drawer. */
export const ngOpenRoom = (W, H, left = 0) => ({ left, top: 64, width: W - left, height: Math.max(1, H - 200), padding: 1.12 });
/** THE PAGE'S OWN OUTLINE OF THE MAP (source/quartz/opening.inline.ts: a square, 2.3 graph widths to its side, the graph's middle in its own), laid where
 *  the map will rest: [its side, its left, its top]. */
export const ngOpenGround = (W, H) => { const b = ngOpenRoom(W, H), S = 2.3 / b.padding * Math.min(W, b.height / NG_MAP_BOX.h); return [S, W / 2 - S * (0.5 + NG_MAP_BOX.x / 2.3), b.top + b.height / 2 - S * (0.5 + NG_MAP_BOX.y / 2.3)]; };
// what the page's life remembers, whatever app is mounted in it (a sign-in, the router): the clock has ended; the opening has been counted
let over, told;

// (the count stands at the height of the player's disc, in the size of a place's name on the map and the colour of the icons)
const CSS = `#ng-open{position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .2s}#ng-open[data-on]{visibility:visible;opacity:1;transition:opacity .2s}
#ng-open em{position:absolute;left:0;top:0;width:6px;height:6px;margin:-3px;border-radius:9px;background:#b0caff;box-shadow:0 0 7px 2px #6c84c0;opacity:0}
#ng-open div{position:absolute;left:50%;bottom:calc(var(--ng-you-pb) + 20px);transform:translateX(-50%);display:flex;gap:9px;white-space:nowrap;font:600 13px/18px var(--bodyFont);font-variant-numeric:tabular-nums;color:#cbd4e6;opacity:0;transition:opacity .2s}#ng-open[data-count] div{opacity:1}
#ng-open svg{display:block;width:18px;transform:rotate(-90deg);fill:none;stroke:currentColor;stroke-width:1.5;stroke-dasharray:1}#ng-open circle:first-child{opacity:.22}
#ng-open p{position:absolute;width:1px;height:1px;margin:0;overflow:hidden;clip-path:inset(50%)}`;

/** `ready`: called once when the app would have chosen its first place, for the introduction's own count (intro.src.js). */
export function ngFront(app, ready) {
  if (app.__ngDestroyed || app.get("rollOnOpen", app.isTest())) return void (app._introHold = null);
  const root = document.createElement("section"), ring = '<circle cx="9" cy="9" r="8" pathLength="1"/>'; root.id = "ng-open";
  root.innerHTML = `<style>${CSS}</style><span>${"<em></em>".repeat(12)}</span><div><i aria-hidden="true"><svg viewBox="0 0 18 18">${ring + ring}</svg></i><b aria-hidden="true">-</b><p role="status"></p></div>`;
  const [pool, fill, count, word] = ["span", "i", "b", "p"].map((q) => root.querySelector(q));
  // `here` the opening belongs to the page's entry, `on` it is on the screen (not beside a practice's card); `stood` since when the map stands, by the app's clock;
  // `due` the clock has run out; `seen` the window and the camera at rest; `down` a press is on the page, `way` where it or a key stopped the map on its way there
  let here, on, stood, due, seen, down, way, href, was, twin, timer, next = 0, lit = 0;

  // ───── the clock ─────
  const clock = fill.querySelector("circle:last-child").animate({ strokeDashoffset: [0, -1] }, { duration: SECONDS * 1000, fill: "both" });
  /** It runs once the map has come up whole, while the page is in sight and nobody has acted. Said once, as it begins */
  const run = () => {
    const up = !over && stood != null && app.alpha === 1;
    if (up && !document.hidden) clock.play(); else clock.pause();
    if (up && !word.firstChild) word.textContent = "A roll starts in five seconds. Any key keeps you on the map.";
    root.toggleAttribute("data-count", up);
  };
  const end = () => { over = true; run(); };
  // ONE ROLL: the clock leaves its word, and `look` begins it and takes the opening away
  clock.onfinish = () => { if (!over) { due = true; end(); look(); } };
  clock.pause(); fill.hidden = app._reducedMotion();
  // (the focus set without a key is assistive software's)
  for (const e of ["pointerdown", "touchstart", "wheel", "keydown", "focusin"]) app._on(window, e, () => { if (e === "pointerdown") down = true; end(); look(); }, { capture: true, passive: true });
  for (const e of ["pointerup", "pointercancel"]) app._on(window, e, () => { down = false; if (way) app.requestFrame("camera"); }, { capture: true, passive: true });
  app._on(document, "visibilitychange", run);
  // an app that is taken down under a running clock (a sign-out in another tab) leaves nothing that could end the clock of the next one's opening
  app._life.signal.addEventListener("abort", () => { here = on = due = 0; clearTimeout(timer); root.getAnimations({ subtree: true }).forEach((a) => a.cancel()); });

  // ───── the map at rest ─────
  const size = () => app.W + "," + app.H, still = () => Math.abs(app.cam.vw - seen[1]) + Math.abs(app.cam.cx - seen[2]) < 2, left = () => app._paneLayout(true).left;
  const rest = (now) => {
    const t = app.camTarget = app._fitView(app.nodes.filter((n) => n.rep !== false && app.rsAllowsIdx(n.idx)).map((n) => n.idx), { box: ngOpenRoom(app.W, app.H, left()) });
    seen = [size(), t.vw, t.cx]; if (now || app._reducedMotion()) Object.assign(app.cam, t, { lvw: Math.log(t.vw) });
  };
  /** THE FRONT PAGE IS NOBODY'S PAGE: no reader holds the app's clock (`setPaused` refuses while one is meant), no page still on its way comes over it, and nothing
   *  is framed as beside a page of ideas (`_viewRect`). Every way back leaves some of it: a page read, a step of the history, an app mounted again. */
  const own = () => { app._dropReading(); app._readerIntent = app._refPage = false; app._reader?.leaveReading(); };
  const { _pullBack: pull, _pullStop: stop, _pushUrl: push, updateCamera: camera } = app;
  const fly = () => { rest(); app.holdCamera(); };
  // a close at the front page (Back, Esc, a press on the bare map) pulls back to where the opening rests
  app._pullBack = () => {
    pull.call(app); if (location.pathname !== "/") return;
    own(); fly(); stood = app.now; show(true);
    if (twin && history.state?.ngMap === true) history.back();   // (from one front page onto the same one, below: one step for the player)
  };
  // AN ACT ENDS THE COUNT, NOT THE MAP'S WAY TO ITS REST. A key or a press stops a pull-back where it is (`_pullStop`), so that a dot holds still under the
  // finger; here that left the map small for good, with no lights, whenever the act came in its first seconds. So it goes on (`look`): at once after a key,
  // as the press is lifted after a press, and not at all where the hand has moved the map, or opened a page. THE CAMERA ALONE GOES ON: a whole `_pullBack`
  // is a close, with its step of the history where there is one to take. (That step shut the drawer the press had just opened, until the sidebar kept the mark of
  // the second entry, `_exitStudyTo`: it no longer does, and no test holds this; the camera alone is the smaller act all the same)
  app._pullStop = () => { if (on && app.now < app._pull) way = { ...app.cam }; stop.call(app); };
  // A PRACTICE BEGUN HERE takes the address for its cards (`ngCardPage`: the page follows the card), by a replace, so that Back is not filled with cards: it took
  // the front page's own entry, and Back left the site. The first card gets an entry of its own, and Back leads here. When its drawer closes that entry is the
  // front page again (`ngMap` 2: the same page is one step behind it), and the next practice has it back: there are two at the most, and a step between them is no step.
  app._pushUrl = (path, state, replace) => push.call(app, path, state, replace && !(on && history.state?.ngMap !== 2));
  /** The address is that of such a card: by the session's own book, or, its session closed since (its end card's "Close"), still the last one's. */
  const card = () => { const s = app._session, at = location.pathname; return at !== "/" && (s?.practice && s.pageAt != null && s.origin?.path === href || at === was && !app._readerIntent); };
  let first = true;
  app.updateCamera = (dt) => {
    // The first frame that has a map: it stands, before the app has chosen a place (`_firstOpening`). Not where something else has begun meanwhile
    if (first) {
      first = app._introHold = null;
      if (app.introDone || location.pathname !== "/" && !card() || app._readerIntent || app._staged != null) show(false);
      else {
        stood = app.now; app._roam = true; app.setPaused(true); app._bareMap(); app._drawAhead();   // (the first hand's win chances are summed meanwhile)
        own(); if (app.alpha < 0.1) rest(true); else app._pullBack();   // (this file came after the map: it is already on its way in)
        if (!told) app.track("neural_opening_shown", told = {});
        run();
      }
    }
    camera.call(app, dt); look();
  };

  // ───── the roll ─────
  const roll = () => {
    const { cx, cy, vw } = app.cam;
    show(false); own();
    app.releaseCamera(); app._camOpenManual = false; app.lastInteract = -99; app.setPaused(false);
    app._legalPushNext = true;   // the first landing is an entry of its own, as from a legal page: Back leads here
    // The app's own first opening, begun now. THE FLIGHT BEGINS WHERE THE MAP RESTS: it zooms about the graph's middle, where the app's own first
    // picture has the camera; the resting map stands beside it, and stepped 47 px (a phone) or 105 px (a computer) in one picture. So it is told
    // its middle (`_openingPose`), as if no drawer were open.
    app.startRoll(app._camOpen = { by: "clock", x: cx + (app.camTarget._paneFraction || 0) * vw, y: cy }, true);
  };

  // ───── what is seen ─────
  /** on the screen or not; `here` false: gone, until a way back */
  const show = (now, stays = now) => {
    here = stays; if (!now) twin = due = way = 0;
    if (on === now) return;
    root.toggleAttribute("data-on", on = now);
    if (on) look(); else end();
  };
  const say = (el, text) => { if (el.firstChild.data !== text) el.firstChild.data = text; };   // (the text node's own data: anything else wakes the map, app.src.jsx `_mo`)
  /** WHAT IS TRUE NOW, read with every frame the app draws, at every press, and by a timer only while the clock or the lights run: a page at rest asks
   *  for nothing, and its map sleeps as any bare map does. */
  const look = () => {
    clearTimeout(timer);
    if (!here) return;
    const t = app.now; let lights;
    if (stood != null) {
      const mine = card(), s = app._session;
      if (!app._roam || !mine && location.pathname !== "/") return show(false);
      if (mine) {   // beside its cards, or shut for a look at the map from one of them, it is not the front page; its drawer closed, the front page is given back
        was = location.pathname; if (app.deckShown || app._czLookOn()) return show(false, true);
        if (s) { s.pageAt = null; s.artOn = false; } was = 0; app._putReaderAway(true);
      }
      if (!on) { app._writeUrl(href, { ngMap: 2 }, true); return app._pullBack(); }   // (its list gives the address back by itself)
      if (way && !down) { const { vw, cx, cy } = way; way = 0; if (Math.abs(app.cam.vw - vw) + Math.abs(app.cam.cx - cx) + Math.abs(app.cam.cy - cy) < 0.5) { pull.call(app); fly(); } }
      href = location.href; twin = !app.deckOpen && history.state?.ngMap === 2;
      // the draw of a first place leans on curriculum.json (the weak spots on all they rank) and waits so long for it: NG_CAM_OPEN_PICK, app.src.jsx
      if (t - stood > 1.3 || app.curriculum && app.startFrom() !== "weak") { ready?.(); ready = null; if (due) return roll(); }
      if (app.deckOpen || app.modalRef.current?.style.display === "flex") end();
      if (still() && size() !== seen[0]) rest(true);   // the window turned or resized, and no hand has moved the map
      // THE LIGHTS run for thirty seconds from the last touch (`_touchT`, the app's own) or the opening's first picture, and the last ones run out
      lights = !(pool.hidden = !still() || app._reducedMotion()) && t - Math.max(stood, app._touchT || 0) < 30;
      if (lights && t > next) { next = t + 0.7; light(); }
    }
    // (the next look as the next second begins, so that the number keeps step with the ring)
    if (!over) { run(); say(count, "Rolling in " + (Math.ceil(SECONDS - clock.currentTime / 1000) || 1)); }
    if (!over || ready || lights) timer = setTimeout(look, over ? 240 : Math.min(240, 1001 - clock.currentTime % 1000));
  };
  // SMALL LIGHTS, one after another, while the map stands where it rests: from a place over one of its moves to where that move leads. Twelve dots, three
  // to a light, moved by the browser: the map sleeps under them, and nothing is painted here. Drawn by itself, no part of a replay, so not through `rng`.
  const any = (list) => list[Math.random() * list.length | 0], onward = (i) => any((app.adj[i] || []).filter((k) => app.rsAllowsIdx(k) && app._way(i, k) > 0));
  const light = () => {
    const { W, H, cam } = app, k = W / cam.vw, a = any(app.nodes.filter((n) => n.ty === "positions" && app.rsAllowsIdx(n.idx))).idx, b = onward(a), c = onward(b);
    if (c == null) return;
    const transform = [a, b, c, c].map((i, z) => { const p = app.pairMid(app.nodes[i]); return `translate(${(p.x - cam.cx) * k + W / 2}px,${(p.y - cam.cy) * k + H / 2}px)scale(${z > 2 ? 4 : 1})`; });
    for (const i of [1, 2, 3]) pool.children[lit++ % 12].animate({ transform, opacity: [0, 1 / i, 1 / i, 0] }, { duration: 2400, delay: i * 60 });
  };

  app.wrapRef.current.append(root);

  if (app.introDone) stood = -99;   // (this file came after the roll had begun: for the way back alone)
  else { href = location.href; app._writeUrl(href, { ngMap: true }, true); show(true); }
  // the page's own outline grows to where the map will rest, so that the map comes up over itself
  if (!app.nodes) { const [S, x, y] = ngOpenGround(innerWidth, innerHeight); Object.assign(document.body.style, { transition: "background .45s", backgroundSize: S + "px", backgroundPosition: `${x}px ${y}px` }); }
}
