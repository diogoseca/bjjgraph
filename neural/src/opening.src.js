// THE FRONT PAGE WAITS (v1.437.0). The front page used to throw a visitor into a roll before they could look around: about a second of map,
// then a place and a hand nobody had asked for. Now "/" shows the whole map at rest from its first picture, small lights running over it, and
// one button, "Start rolling", which fills in eight seconds; then the roll starts as it always did.
//
//   ANY touch, click, drag, wheel or key, a drawer or a dialog that opens, ends the clock for as long as the page lives; the button stays.
//   A press on a dot opens its page and starts nothing: that is the bare map's own way (`_roam`), as after Esc.
//   Back from a place leads here again (`_step`: the entry carries `ngMap`), never to a new draw, and the clock has ended. WHOEVER STANDS HERE CAN START,
//   whatever way led back: nothing of a page read before holds the clock any more (`own`), and a practice begun here gives the front page back when its
//   drawer closes (`card`).
//   ONE PRESS, ONE ROLL: a press belongs to the opening on the screen, goes with it, and is taken back by any later press; while the start is under way the
//   button's place takes no other.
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

// (`data-busy`: the start is under way, and the button, out of sight, still catches the presses on its place, which would else land on the map and leave the
// roll. It ends with the start, `look`: `opacity` alone would catch presses for ever, traps-neural.md §6.1)
// (`z-index` 6 while it stands: a page asked for and not yet there lays the reader's empty ground, 5, over a button everybody sees. Under the start's cards again)
const CSS = `#ng-open{position:absolute;inset:0;z-index:4;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s .2s}#ng-open:is([data-on],[data-busy]){visibility:visible;transition:opacity .2s}#ng-open[data-on]{opacity:1;z-index:6}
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
  // `here` the opening belongs to the page's entry, `on` it is on the screen (not beside a practice's card); `stood` since when the map stands, by the app's clock;
  // `due` who has asked for the roll; `held` the last press was the button's; `busy` the start under way; `seen` the window and the camera at rest
  let here, on, stood, due, held, busy, seen, href, was, twin, timer, next = 0, lit = 0;

  // ───── the clock ─────
  const clock = fill.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: SECONDS * 1000, fill: "both" });
  const run = () => over || stood == null || document.hidden ? clock.pause() : clock.play();
  const end = () => { over = fill.hidden = true; clock.pause(); };
  // ONE ROLL: who asks leaves their word, and `look` begins it as soon as the map stands, and takes the opening away. A second press, or one as the clock
  // ends, finds it gone. WHOEVER GOES TAKES THEIR WORD ALONG (`show`), and their clock (below)
  const start = (by) => { if (on) { end(); due = by; look(); } };
  clock.onfinish = () => over || start("clock");
  run(); fill.hidden = over || app._reducedMotion();
  // (the focus set without a key is assistive software's; a press on anything else takes the word back)
  for (const e of ["pointerdown", "touchstart", "wheel", "keydown", "focusin"]) app._on(window, e, (v) => { if (e !== "focusin" && !(held = v.target.closest?.("#ng-open button"))) due = 0; end(); look(); }, { capture: true, passive: true });
  app._on(document, "visibilitychange", run);
  // an app that is taken down under a running clock (a sign-out in another tab) leaves nothing that could end the clock of the next one's opening
  app._life.signal.addEventListener("abort", () => { here = on = due = busy = 0; clearTimeout(timer); root.getAnimations({ subtree: true }).forEach((a) => a.cancel()); });

  // ───── the map at rest ─────
  const size = () => app.W + "," + app.H, still = () => Math.abs(app.cam.vw - seen[1]) + Math.abs(app.cam.cx - seen[2]) < 2, left = () => app._paneLayout(true).left;
  const rest = (now) => {
    const t = app.camTarget = app._fitView(app.nodes.filter((n) => n.rep !== false && app.rsAllowsIdx(n.idx)).map((n) => n.idx), { box: ngOpenRoom(app.W, app.H, left()) });
    seen = [size(), t.vw, t.cx]; if (now || app._reducedMotion()) Object.assign(app.cam, t, { lvw: Math.log(t.vw) });
  };
  /** THE FRONT PAGE IS NOBODY'S PAGE: no reader holds the clock (`setPaused` refuses while one is meant), no page still on its way comes over it, and nothing
   *  is framed as beside a page of ideas (`_viewRect`). Every way back leaves some of it: a page read, a step of the history, an app mounted again. */
  const own = () => { app._dropReading(); app._readerIntent = app._refPage = false; app._reader?.leaveReading(); };
  const { _pullBack: pull, _pushUrl: push, updateCamera: camera } = app;
  // a close at the front page (Back, Esc, a press on the bare map) pulls back to where the opening rests
  app._pullBack = () => {
    pull.call(app); if (location.pathname !== "/") return;
    own(); rest(); app.holdCamera(); stood = app.now; show(true);
    if (twin && history.state?.ngMap === true) history.back();   // (from one front page onto the same one, below: one step for the player)
  };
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
    const by = due, { cx, cy, vw } = app.cam;
    show(false); own(); app.setDeckOpen(false);
    app.releaseCamera(); app._camOpenManual = false; app.lastInteract = -99; app.setPaused(false);
    app._legalPushNext = true;   // the first landing is an entry of its own, as from a legal page: Back leads here
    // The app's own first opening, begun now. THE FLIGHT BEGINS WHERE THE MAP RESTS: it zooms about the graph's middle, where the app's own first
    // picture has the camera; the resting map stands beside it, and stepped 47 px (a phone) or 105 px (a computer) in one picture. So it is told
    // its middle (`_openingPose`), as if no drawer were open.
    app.startRoll(busy = app._camOpen = { by, x: cx + (app.camTarget._paneFraction || 0) * vw, y: cy }, true);
    root.toggleAttribute("data-busy", true);
  };

  // ───── what is seen ─────
  /** on the screen or not; `here` false: gone, with whatever word was left, until a way back */
  const show = (now, stays = now) => {
    here = stays; if (!now) twin = due = 0;
    if (on === now) return;
    root.toggleAttribute("data-on", on = now);
    // ONE PLAY MARK: the small one beside the player (it starts today's session) wears two cards while this stands. The same button, the same press
    small?.setAttribute("d", on ? "M4 8h11v12H4zM8 8V4h11v12h-4" : play);
    if (on) look(); else end();
  };
  const say = (el, text) => { if (el.firstChild.data !== text) el.firstChild.data = text; };   // (the text node's own data: anything else wakes the map, app.src.jsx `_mo`)
  /** WHAT IS TRUE NOW, read with every frame the app draws, at every press, and by a timer only while the clock, a word or the lights run: a page at rest asks
   *  for nothing, and its map sleeps as any bare map does. */
  const look = () => {
    clearTimeout(timer);
    // the start is over once its board stands, or it was left (Esc, a press on the map beside the button)
    if (busy && (app._camOpen !== busy || busy.boardDone && (busy.landed || busy.cancelled))) root.toggleAttribute("data-busy", busy = false);
    if (!here) return;
    const from = app.startFrom(), t = app.now; let lights;
    if (stood != null) {
      const mine = card(), s = app._session;
      if (!app._roam || !mine && location.pathname !== "/") return show(false);
      if (mine) {   // beside its cards, or shut for a look at the map from one of them, there is no button; its drawer closed, the front page is given back
        was = location.pathname; if (app.deckShown || app._czLookOn()) return show(false, true);
        if (s) { s.pageAt = null; s.artOn = false; } was = 0; app._putReaderAway(true);
      }
      if (!on) { app._writeUrl(href, { ngMap: 2 }, true); return app._pullBack(); }   // (its list gives the address back by itself)
      href = location.href; twin = !app.deckOpen && history.state?.ngMap === 2;
      // the draw of a first place leans on curriculum.json (the weak spots on all they rank) and waits so long for it: NG_CAM_OPEN_PICK, app.src.jsx
      if (t - stood > 1.3 || app.curriculum && from !== "weak") { ready?.(); ready = null; if (due) return roll(); }
      if (app.deckOpen || app.modalRef.current?.style.display === "flex") end();
      dock.style.left = (app.W + left()) / 2 + "px";
      if (still() && size() !== seen[0]) rest(true);   // the window turned or resized, and no hand has moved the map
      // THE LIGHTS run for thirty seconds from the last touch (`_touchT`, the app's own) or the opening's first picture, and the last ones run out
      lights = !(pool.hidden = !still() || app._reducedMotion()) && t - Math.max(stood, app._touchT || 0) < 30;
      if (lights && t > next) { next = t + 0.7; light(); }
    }
    // (while the map loads: the word is taken, and there is no dot yet to promise)
    say(name, due ? "Starting the roll\u2026" : "Start rolling" + ({ standing: " from standing", weak: " at a weak spot" }[from] || ""));
    say(line, !over ? `Starts in ${Math.ceil(SECONDS - clock.currentTime / 1000) || 1} s. ${Tap} anywhere to look around first.` : stood == null ? "The map is still loading" : `or ${tap} any dot to look around`);
    if (!over || due || ready || lights) timer = setTimeout(look, 240);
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
  // ...and it answers to its own presses alone: a tap that closed a page brings the button up under the finger, and the tap's click lands on it (`detail` 0: a key, or
  // assistive software)
  go.onclick = (e) => { if (held || !e.detail) start("button"); };
  // A FINGER'S LIFT STARTS IT TOO: for half a second or more after a fast flick of the map the browser takes the next tap for the end of that flick and sends
  // no click (wherever `touch-action` is `none`, as on the map); down and up still come. The click that follows as a rule is the same word again (`start`)
  go.onpointerup = (e) => { if (e.pointerType !== "mouse" && go.contains(document.elementFromPoint(e.clientX, e.clientY))) start("button"); };
  app.wrapRef.current.append(root);

  if (app.introDone) stood = -99;   // (this file came after the roll had begun: for the way back alone)
  else { href = location.href; app._writeUrl(href, { ngMap: true }, true); show(true); }
  // the page's own outline grows to where the map will rest, so that the map comes up over itself
  if (!app.nodes) { const [S, x, y] = ngOpenGround(innerWidth, innerHeight); Object.assign(document.body.style, { transition: "background .45s", backgroundSize: S + "px", backgroundPosition: `${x}px ${y}px` }); }
}
