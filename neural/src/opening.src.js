// THE FRONT PAGE WAITS (v1.437.0). The front page used to throw a visitor into a roll before they could look around: about a second of map,
// then a place and a hand nobody had asked for. Now "/" shows the whole map at rest from its first picture, small lights running over it, and
// one button, "Start rolling", which fills in eight seconds; then the roll starts as it always did.
//
//   ANY touch, click, drag, wheel or key, a drawer or a dialog that opens, ends the clock for as long as the page lives; the button stays.
//   A press on a dot opens its page and starts nothing: that is the bare map's own way (`_roam`), as after Esc.
//   Back from a place leads here again (`_step`: the entry carries `ngMap`), never to a new draw, and the clock has ended.
//   The clock runs only while the page is in sight, and once the map stands. It IS the button's fill, one animation: what is seen filling and
//   what starts the roll cannot come apart. Reduced motion: no lights, no fill, the seconds in words.
//   For a screen reader the button is there at once, and its line is no live region: the seconds are not read out.
//   Settings, Rolling, "Start rolling when I open the app" (`rollOnOpen`, off): the opening as it was. Then this file is not asked for.
//
// A FILE OF ITS OWN, asked for beside the graph (app.src.jsx, boot), which is two hundred times its weight: it is there first. The app's own part
// is that request and its limit: for this file the opening waits no longer than it may take by itself (`_introHold`), so where it does not come,
// or fails, the roll starts as before. Everything else is hung on the app it is given; it is told of the journey, e2e/journeys/front-page-waits.spec.ts.
// A newcomer the introduction is for gets that instead (intro.src.js, `ngFront`); the third of them who get no story (`today`) get this.
//
// WHAT IS SENT: neural_opening_shown, once in a page's life; `by` on neural_roll_started: "button" or "clock" from here, "auto" where the app
// started it by itself (the setting, or this file missing; `_firstOpening`). A press on a dot starts no roll: it is counted as a place opened, as anywhere.
//
// EVERY BYTE HERE IS ON THE WAY TO THE FIRST PICTURE (payload-first-hand.spec.ts counts it): some 2,850 of gzip, a fifth of it the style, a tenth the lights.
const SECONDS = 8;
/** The map's own measures in graph widths: how high it is, and where its middle lies beside the graph's (`gcx`, `gcy`): the page's outline of it is laid
 *  with them before the graph is here. tests/opening_waits.test.mjs measures them again. */
const NG_MAP_BOX = { h: 0.5485, x: -0.1014, y: -0.0096 };
/** Where the resting map stands: under the top row, above the button, beside an open drawer. */
export const ngOpenRoom = (W, H, left = 0) => ({ left, top: 64, width: W - left, height: Math.max(1, H - 200), padding: 1.12 });
/** THE PAGE'S OWN OUTLINE OF THE MAP (source/quartz/opening.inline.ts: a square, 2.3 graph widths to its side, the graph's middle in its own), laid where
 *  the map will rest: [its side, its left, its top]. */
export const ngOpenGround = (W, H) => { const b = ngOpenRoom(W, H), S = 2.3 / b.padding * Math.min(W, b.height / NG_MAP_BOX.h); return [S, W / 2 - S * (0.5 + NG_MAP_BOX.x / 2.3), b.top + b.height / 2 - S * (0.5 + NG_MAP_BOX.y / 2.3)]; };
// what the page's life remembers, whatever app is mounted in it (a sign-in, the router): the clock has ended; the opening has been counted
let over, told;

// (`visibility` leaves half a second after the press: until then the button catches the second of two quick presses, which would else land on the
// map and leave the roll. `opacity` alone would catch presses for ever, traps-neural.md §6.1)
const CSS = `#ng-open{position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .5s}#ng-open[data-on]{opacity:1;visibility:visible;transition:opacity .2s}
#ng-open :is(i,em,div){position:absolute;left:0;top:0}#ng-open em{width:6px;height:6px;margin:-3px;border-radius:9px;background:#b0caff;box-shadow:0 0 7px 2px #6c84c0;opacity:0}
#ng-open div{left:50%;top:auto;bottom:calc(26px + env(safe-area-inset-bottom));transform:translateX(-50%);text-align:center;white-space:nowrap;font:600 13px/18px var(--bodyFont);color:#9aa2bd}
#ng-open button{pointer-events:auto;touch-action:none;position:relative;overflow:hidden;height:54px;min-width:228px;border-radius:27px;border:1px solid #6b70b0;background:#2c3272;color:#f0f2fa;font:700 16.5px var(--bodyFont);cursor:pointer;box-shadow:0 12px 34px #0009}
#ng-open button:focus-visible{outline:2px solid #9ea3ff;outline-offset:3px}
#ng-open i{width:100%;height:100%;transform-origin:0;background:linear-gradient(90deg,#4f59c8,#7d95ea)}#ng-open b{position:relative}#ng-open b:before{content:"";display:inline-block;margin:0 10px -2px 0;border:solid transparent;border-width:8px 0 8px 13px;border-left-color:#f0f2fa}
#ng-open p{margin:11px 0 0}`;

/** `ready`: called once when the app would have chosen its first place, for the introduction's own count (intro.src.js). */
export function ngFront(app, ready) {
  if (app.__ngDestroyed || app.get("rollOnOpen", app.isTest())) return void (app._introHold = null);
  const [Tap, tap] = matchMedia("(pointer:coarse)").matches ? ["Tap", "tap"] : ["Click", "click"], root = document.createElement("section"); root.id = "ng-open";
  root.innerHTML = `<style>${CSS}</style><span>${"<em></em>".repeat(12)}</span><div><button type="button"><i></i><b>-</b></button><p>-</p></div>`;
  const [pool, dock, go, fill, name, line] = ["span", "div", "button", "i", "b", "p"].map((q) => root.querySelector(q));
  const small = app.mapYouRef.current?.querySelector(".ng-mapyou-play path"), play = small?.getAttribute("d");
  // `on` the opening is on the screen; `stood` when the map stood, by the app's clock; `due` who has asked for the roll; `seen` the window and the camera at rest
  let on, stood, due, seen, next = 0, lit = 0;

  // ───── the clock ─────
  const clock = fill.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: SECONDS * 1000, fill: "both" });
  const run = () => over || stood == null || document.hidden ? clock.pause() : clock.play();
  const end = () => { over = fill.hidden = true; clock.pause(); };
  // ONE ROLL: who asks only leaves their word, and the next frame begins it and takes the opening away. A second press, or one as the clock ends,
  // is the same word again, or finds the opening gone
  const start = (by) => { if (on) { end(); due = by; } };
  clock.onfinish = () => over || start("clock");
  run(); fill.hidden = over || app._reducedMotion();
  for (const e of ["pointerdown", "touchstart", "wheel", "keydown"]) app._on(window, e, end, { capture: true, passive: true });
  app._on(document, "visibilitychange", run);

  // ───── the map at rest ─────
  const size = () => app.W + "," + app.H, still = () => Math.abs(app.cam.vw - seen[1]) + Math.abs(app.cam.cx - seen[2]) < 2, left = () => app._paneLayout(true).left;
  const rest = (now) => {
    const t = app.camTarget = app._fitView(app.nodes.filter((n) => n.rep !== false && app.rsAllowsIdx(n.idx)).map((n) => n.idx), { box: ngOpenRoom(app.W, app.H, left()) });
    seen = [size(), t.vw, t.cx]; if (now || app._reducedMotion()) Object.assign(app.cam, t, { lvw: Math.log(t.vw) });
  };
  // a close at the front page (Back, Esc, a press on the bare map) pulls back to where the opening rests
  const { _pullBack: pull, updateCamera: camera } = app;
  app._pullBack = () => { pull.call(app); if (location.pathname === "/") { rest(); app.holdCamera(); show(true); } };
  /** The first frame that has a map: it stands, before the app has chosen a place (`_firstOpening`). Not where something else has begun meanwhile. */
  app.updateCamera = (dt) => {
    app.updateCamera = camera; app._introHold = null;
    if (app.introDone || location.pathname !== "/" || app._readerIntent || app._staged != null) show(false);
    else {
      stood = app.now; app._roam = true; app.setPaused(true); app._bareMap(); app._drawAhead();   // (the first hand's win chances are summed meanwhile)
      app._refPage = false;   // (an app mounted again on this entry, as by a sign-in, says it is a reference page: `_seedFromUrl`)
      app._writeUrl(location.href, { ngMap: true }, true);
      if (app.alpha < 0.1) rest(true); else app._pullBack();   // (this file came after the map: it is already on its way in)
      if (!told) app.track("neural_opening_shown", told = {});
      run();
    }
    app.updateCamera(dt);
  };

  // ───── the roll ─────
  const roll = () => {
    show(false); app.setDeckOpen(false);
    app.releaseCamera(); app._camOpenManual = false; app.lastInteract = -99; app.setPaused(false);
    app._legalPushNext = true;   // the first landing is an entry of its own, as from a legal page: Back leads here
    // The app's own first opening, begun now. THE FLIGHT BEGINS WHERE THE MAP RESTS: it zooms about the graph's middle, where the app's own first
    // picture has the camera; the resting map stands beside it, and stepped 47 px (a phone) or 105 px (a computer) in one picture. So it is told
    // its middle (`_openingPose`), as if no drawer were open.
    const { cx, cy, vw } = app.cam;
    app.startRoll(app._camOpen = { by: due, x: cx + (app.camTarget._paneFraction || 0) * vw, y: cy }, true); due = 0;
  };

  // ───── what is seen ─────
  const show = (now) => {
    if (on === now) return;
    root.toggleAttribute("data-on", on = now);
    // ONE PLAY MARK: the small one beside the player (it starts today's session) wears two cards while this stands. The same button, the same press
    small?.setAttribute("d", on ? "M4 8h11v12H4zM8 8V4h11v12h-4" : play);
    if (on) requestAnimationFrame(tick); else end();
  };
  const say = (el, text) => { if (el.firstChild.data !== text) el.firstChild.data = text; };   // (the text node's own data: anything else wakes the map, app.src.jsx `_mo`)
  const tick = (t) => {
    if (!on || app.__ngDestroyed) return;
    const from = app.startFrom();
    if (stood != null) {
      if (location.pathname !== "/" || !app._roam) return show(false);
      // the draw of a first place leans on curriculum.json (the weak spots on all they rank) and waits so long for it: NG_CAM_OPEN_PICK, app.src.jsx
      if (app.now - stood > 1.3 || app.curriculum && from !== "weak") { ready?.(); ready = null; if (due) return roll(); }
      if (app.deckOpen || app.modalRef.current?.style.display === "flex") end();
      dock.style.left = (app.W + left()) / 2 + "px";
      if (still() && size() !== seen[0]) rest(true);   // the window turned or resized, and no hand has moved the map
      if (!(pool.hidden = !still() || app._reducedMotion()) && t > next) { next = t + 700; light(); }
    }
    say(name, "Start rolling" + ({ standing: " from standing", weak: " at a weak spot" }[from] || ""));
    say(line, over ? `or ${tap} any dot to look around` : `Starts in ${Math.ceil(SECONDS - clock.currentTime / 1000) || 1} s. ${Tap} anywhere to look around first.`);
    requestAnimationFrame(tick);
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

  // ───── the button ─────
  // It keeps its press from the map: attachInput captures every pointer that reaches the wrap, and the click would be the wrap's (traps-neural.md §6.1)
  go.onpointerdown = (e) => e.stopPropagation();
  go.onclick = () => start("button");
  // A FINGER'S LIFT STARTS IT TOO: for half a second or more after a fast flick of the map the browser takes the next tap for the end of that flick and sends
  // no click (wherever `touch-action` is `none`, as on the map); down and up still come. The click that follows as a rule is the same word again (`start`)
  go.onpointerup = (e) => { if (e.pointerType !== "mouse" && go.contains(document.elementFromPoint(e.clientX, e.clientY))) start("button"); };
  go.onfocus = end;   // (assistive software moves the focus without a key)
  app.wrapRef.current.append(root);

  if (app.introDone) stood = -99;   // (this file came after the roll had begun: for the way back alone)
  else show(true);
  // the page's own outline grows to where the map will rest, so that the map comes up over itself
  if (!app.nodes) { const [S, x, y] = ngOpenGround(innerWidth, innerHeight); Object.assign(document.body.style, { transition: "background .45s", backgroundSize: S + "px", backgroundPosition: `${x}px ${y}px` }); }
}
