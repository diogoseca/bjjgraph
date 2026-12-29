// THE INTRODUCTION (v1.430.0): a newcomer sees the map, finds where they are, picks one of the two sides (v1.430.3; it was a question
// until then), plays one real move and sees the needle decide. This file is app/intro.js, fetched for a device nobody has played on, for one whose story was left in the middle, or on request
// (`?onboarding=light|film|map`, Settings): on the front page by the app at its start (intro-ask.src.js, `ngIntroFirst`), on any other by
// the reader (`installReader`, `ngIntro`). It holds what the three tellings share: when it may begin, the six steps, the camera, what is held back, Skip and giving everything back. Which telling a device gets, and what is
// counted, is intro-draw.src.js, in the same file. HOW it is told, the look and the words, is one file of its own per telling
// (`intro-<group>.src.js`, app/intro-<group>.js), fetched only for its group: `tell(T)` there returns the teller, a set of functions
// this file calls at each step.
//
// THE STORY PLAYS ON THE REAL APP. It waits, and opens and holds back what is there; it draws no picture of the app and fakes no result:
// the app deals the hand of the side picked, draws the needle and keeps what was earned, as for any other roll.
// NO QUESTION IN A STORY (v1.430.3): the app asks one at every landing, and it is held back (`land`) from the first word to the last.
// ONE CLOCK LAW: while words stand the app is paused (`stand(true)`): its picture clock runs on, so the map's lights do too, but nothing
// can happen behind the reader's back. The story's own waits are wall-clock timers of this file.
// ENDING IS ONE CALL (`stop`): timers cleared, everything laid over the app taken off, camera, clock, hand and drawer given back. The
// steps are one async function that simply never goes on after it: every wait here is answered by a timer, a press or a beat of the
// story, and `stop` ends all three.
import { IntroDevice, NG_INTRO_GROUPS, NG_INTRO_STEPS } from "./intro-draw.src.js";

const PLACE = "side-control";   // on top: the same place for everybody, where most moves work about half the time or more
// What the app shows, by part. A part is held back by CLIPPING: the hand's numbers are worked out only while it counts as shown, so
// neither `opacity` nor `visibility` will do.
const PARTS = {
  hand: "#reader-hand-body,.ng-optionrow,[data-hand-close]",   // (the row itself too: it stands loose until the reader has taken it in)
  land: "#reader-card-body,.ng-landcard,.ng-landstack,[data-land-nav]",
  film: ".ng-landfilm,.ng-reader-media-home",
  reader: ".ng-reader-article,.ng-reader-head,.ng-reader-closed-part,.ng-reader-toc",   // (the list of contents hangs beside the reader, not in it: reader.src.js)
  chrome: ".ng-logo,.ng-search,[data-map-you],.ng-seat-star",
  news: ".ng-evtoast",   // the app's own line of what happens: away as long as a story stands, which writes its own (`now`)
};
const CSS = `#ng-intro{position:fixed;inset:0;z-index:97;pointer-events:none;color:#f2f3f7;font-family:var(--bodyFont);-webkit-tap-highlight-color:transparent}
#ng-intro *{box-sizing:border-box}#ng-intro button{font-family:inherit;cursor:pointer;pointer-events:auto}
#ng-intro h2{margin:0;color:#f6f7fb;font-weight:700;letter-spacing:-.012em;text-wrap:balance}#ng-intro p{margin:0;color:#ced2de;text-wrap:pretty}
#ng-intro :focus-visible{outline:2px solid #e2c877;outline-offset:4px}
.ngi-skip{position:absolute;right:10px;top:10px;height:44px;padding:0 20px;border:1.5px solid rgba(242,243,247,.55);border-radius:22px;background:rgba(7,8,12,.8);color:#f2f3f7;font-size:16px;font-weight:700;z-index:9}
.ngi-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ngi-ground{position:relative}.ngi-ground:before{content:"";position:absolute;inset:-14px -30px -26px;background:#1a1a2e;filter:blur(12px);border-radius:26px;z-index:-1;animation:ngiCame .5s ease-out both}
.ngi-in{animation:ngiIn .52s cubic-bezier(.2,.75,.25,1) both}.ngi-in2{animation-delay:.09s}.ngi-in3{animation-delay:.42s}@keyframes ngiIn{from{opacity:0;transform:translateY(14px)}}
.ngi-out{animation:ngiOut .24s ease-in both!important}@keyframes ngiOut{to{opacity:0;transform:translateY(-10px)}}@keyframes ngiCame{from{opacity:.01}}
#ng-intro .ngi-now{position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:calc(100vw - 48px);text-align:center;text-wrap:balance;color:#f2f3f7;font-size:18px;line-height:26px;font-weight:600}.ngi-now span{display:inline-block}
#ng-intro .ngi-side{min-width:112px;height:46px;margin:16px 12px 0 0;border:1.5px solid #e2c877;border-radius:23px;background:none;color:#f2f3f7;font-size:16px;font-weight:700}
@media (min-width:700px){#ng-intro .ngi-now{font-size:22px;line-height:32px}.ngi-skip{right:22px;top:20px}}
.ngi-calm :is(.ngi-in,.ngi-out,.ngi-ground:before){animation-duration:.01s!important;animation-delay:0s!important}`;
/** Step 3, in the same words in every telling. */
const SIDES = ["Every technique has two sides", "Top or bottom, attack or defend. Pick yours."];
const AFTER = {
  hit: ["It worked", "You are {now}."], win: ["They tapped. You won", "That was your first roll."],
  miss: ["Not this time", "You are {now}. Play on."], caught: ["They have you", "Look for the way out."],
};
/** One of the app's own sentences as one short line, ten words at most: the move without where it is from, and one fact of two. "" for whatever
 *  else the app says there. (Where a move of the opponent's led is the story's own line: `move`.) */
export const ngIntroLine = (kicker, text, whole) => (whole ? (/^It /.test(text) ? "" : text) : /^(You go|Opponent goes) for$/.test(kicker) ? kicker + " " + text : "")
  .replace(/: .*/, "").replace(/ from ((?! failed$| was countered$).)+/i, "");
// how a move ends: at a place, with the roll, or, with the opponent Off, in a study, whose finish is no win (OFF1)
const ENDS = ["land", "roll_end", "study_finish"];
// line 2 with less motion: the app then shows still arrowheads on the lines, not running lights
const CALM2 = "Arrows out are your moves. Arrows in lead here.";

/** ms: how long the front page's opening waits for the story's file once it is ready itself. */
const LATE = 1500;
const real = (ms) => new Promise((ok) => setTimeout(ok, ms));
const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

/** A player who has begun something of their own, or a page where no roll is about to begin: their game is not stopped. */
const busy = (app) => !!(app._refPage || app._sharedIncoming || app._staged != null || app.currentPos != null || app.deckShown || app._readerIntent || app.modalRef.current?.style.display === "flex");

/** THE FRONT PAGE, asked for by the app at its start, beside the graph (app.src.jsx, `_introHold`). THE STORY'S OWN PLACE IS THE FIRST THING
 *  THAT LANDS, OR THERE IS NO STORY: the story used to wait for the landing, and a newcomer saw a place with its hand, question and film come
 *  up and be taken away again. So its file is fetched as soon as this one is here, unread, and the app asks `_introHold` when it is ready to
 *  choose its first place: that is when the group is drawn, in every group alike. The opening is then held, the whole map standing, until the
 *  story's file has run, and for `LATE` at the most: by the clock, not by frames, which come seldom where a machine is slow. A wait one
 *  can notice has a word on the map. A file later than that has lost its visit: it is told as `late`, in its own group, and the opening goes on. */
export async function ngIntroFirst(app) {
  const line = el("p", "", "Setting up your first roll\u2026"), look = new URLSearchParams(location.search).get("onboarding");
  let word, over; const free = () => { app._introHold = null; clearTimeout(word); line.remove(); };
  if (app.__ngDestroyed || look != null && !NG_INTRO_GROUPS.includes(look)) return free();
  const dev = new IntroDevice(app, { look }), left = dev.since(), g = dev.coming(left);
  if (app.introDone || !g) return free();
  if (g !== "today") { const ahead = el("link", ""); ahead.rel = "modulepreload"; ahead.href = app._appAsset("intro-" + g + ".js"); document.head.append(ahead); }
  await new Promise((ready) => { app._introHold = () => { over ||= real(LATE).then(() => { free(); return 0; }); ready(); return true; }; });
  if (busy(app)) return free();
  const got = left || await dev.draw("auto");
  if (!got || got.g === "today" || !dev.begin()) return free();   // (not begun: that it began could not be kept, and it would come back on every page)
  line.setAttribute("role", "status"); line.style.cssText = "position:absolute;left:0;right:0;bottom:22%;z-index:9;margin:0;text-align:center;color:#ced2de;font:600 15px var(--bodyFont);text-shadow:0 0 8px #1a1a2e;pointer-events:none";
  if (app._introHold) word = setTimeout(() => (app.__ngRoot || document.body).append(line), 350);
  const story = new Intro(app, dev), make = await Promise.race([over, story.load(got.g)]);
  if (app.__ngDestroyed) return free();
  if (!make || busy(app)) { dev.leave(make ? "busy" : make === 0 ? "late" : "failed"); return free(); }
  free(); app.introDone = true;
  await story.play(make, got.s, true);
}

/** Any other page, asked for by the reader when it stands: the quiet line. `look`: the group asked for in the address, or null. And
 *  Settings (`now`), from wherever its player stands, the bare map included: the story itself, at once. */
export async function ngIntro(app, look, now) {
  if (look != null && !NG_INTRO_GROUPS.includes(look)) return;
  const dev = new IntroDevice(app, { look });
  if (now) return tell(app, dev, { g: look, s: 0 });
  if (location.pathname === "/") return;   // `ngIntroFirst` has it
  const left = dev.since(); if (!app._sharedIncoming) await offer(app, dev, left);
}
/** The story, called for by a press. */
async function tell(app, dev, { g, s }) {
  if (g === "today" || !dev.begin()) return;
  // (its file can be slow, and nobody waits: what they have begun meanwhile, a page, a place or a move, is not taken away)
  const at = () => [location.pathname, app.currentPos, app._staged, app._execution?.idx].join(), was = at(), story = new Intro(app, dev), make = await story.load(g);
  if (!app.__ngDestroyed) if (make && at() === was) await story.play(make, s); else dev.leave(make ? "busy" : "failed");
}

/** The opening is over and its board stands. */
const opened = (app) => { const op = app._camOpen; return !op || op.boardDone && (op.landed || op.cancelled); };

/** WHO CAME TO READ IS NOT STOPPED: one quiet line on the page the app was opened on and on no other, for a newcomer whose group has a
 *  story. Drawing is what fills it, so it is drawn only where the line can stand, and as `asked`: apart from the test.
 *  IT TAKES NO ROOM: it stands in the upper corner over the map, and scrolls away with the page. (It was the
 *  article's first block, the reading allowance's own place: under the stage and across both columns, so on a computer the whole article
 *  went down with it, 294 px, off the screen.) The end of the reading (`leaveReading`, any roll) and another page end it. The press starts a roll, as any play from an
 *  article does: the browser's Back leads to the article again. */
async function offer(app, dev, left) {
  const r = app._reader;
  for (let i = 0; r?.root.dataset.readerReady !== "true" || !opened(app); i++) { if (!r || i > 99 || app.__ngDestroyed) return; await real(100); }
  // (every page the reader shows is a `body` of its own; its serial number has no name out here: READER_ONLY_PROPS, build.mjs)
  const page = r.body, here = () => !app.__ngDestroyed && app._readerIntent && r.body === page && page?.isConnected;
  if (!here()) return;
  // asked for and left in the middle by a reload of this page: the line is there again, and goes on where it was. No other page of theirs has it
  const again = left?.begun && left.how === "asked" && performance.getEntriesByType("navigation")[0]?.type === "reload", got = left ? again && left : await dev.draw("asked");
  if (!got || got.g === "today" || !here()) return;
  const line = el("p", ""), b = el("button", "", "Show me how it works"), leave = r.leaveReading, off = () => { line.remove(); other.disconnect(); r.leaveReading = leave; }, other = new MutationObserver(off);
  line.dataset.introOffer = ""; line.style.cssText = "position:absolute;top:8px;right:8px;z-index:8;margin:0;opacity:1";   // (`opacity`: the names read where a fade is GOING from the inline one, and the map may draw one frame only)
  b.type = "button";
  b.style.cssText = "height:44px;padding:0 14px;border:0;background:radial-gradient(closest-side,rgba(12,13,22,.86) 45%,rgba(12,13,22,0));color:#adc9ff;font:600 15px var(--bodyFont);cursor:pointer;pointer-events:auto";
  b.onclick = () => { off(); tell(app, dev, got); };
  r.leaveReading = function () { off(); return leave.call(this); }; other.observe(r.root, { attributeFilter: ["data-reader-path"] });
  line.append(b); r.game.prepend(line); app.requestFrame("intro");   // in the board's own part of the page: the map's names keep clear of what stands there
  app._reducedMotion() || line.animate?.([{ opacity: 0 }, {}], 500);
}

export class Intro {
  constructor(app, dev) {
    this.app = app; this.dev = dev; this.n = 0; this.on = true; this.undo = []; this.timers = new Set(); this.queue = []; this.hid = new Set();
    this.calm = app._reducedMotion(); this.phone = innerWidth < 700; this.touch = globalThis.matchMedia?.("(pointer:coarse)").matches;
  }

  /** The telling's own file: its maker, or nothing. */
  async load(group) {
    this.seat = this.app.posNodeForId(PLACE);
    try { const m = await import(this.app._appAsset("intro-" + group + ".js")); if (this.seat >= 0) return m.tell; } catch (e) { console.warn("[intro] the story could not load", e); }
  }
  /** The story from the step after `passed`. A roll is not kept over a reload, so 4 and 5 both begin with a fresh hand. `first`: nothing has
   *  landed on this page yet, and the story's place is the first. */
  async play(make, passed, first) {
    this.first = !!first;
    try { this.mount(); this.teller = make(this); await this.steps(Math.min(passed + 1, NG_INTRO_STEPS)); }
    catch (e) { console.warn("[intro]", e); if (this.on) { this.dev.leave("failed"); this.stop(); } }
  }

  // ───── the six steps ─────
  async steps(first) {
    const a = this.app, t = this.teller, dev = this.dev;
    await this.open(first);
    if (first === 1) { this.n = 1; await this.rest(); await t.say(1); dev.pass(1); this.into(); }
    if (first <= 2) { this.n = 2; this.awake(); await this.rest(); await t.say(2); dev.pass(2); }
    if (first <= 3) { this.n = 3; await this.rest(); await t.say(3); dev.pass(3, a.playerRole); }
    if (first <= 5) await this.move();
    this.n = 6; this.skip.remove(); await t.say(6);
    dev.pass(6); dev.done(); this.stop(); this.then?.();
  }
  /** Steps 4 and 5: one card pressed, the needle, and where it led. */
  async move() {
    const a = this.app, t = this.teller;
    this.n = 4; this.show("hand"); this.stand(true); this.queue.length = 0;
    const picked = this.beat("commit"); this.hold = true;
    await this.rest(); const none = () => !a._rowsPlaced() || !/\d/.test(this.works((a._optList || []).find((o) => !o.threat)));
    for (let i = 0; i < 40 && none(); i++) await this.nap(200, true);   // the words speak of a number, and it can come late, or never (`line`); and so can the reader, which places the hand
    this.dumb = none(); this.free = PARTS.hand; await t.say(4); this.dumb = false; await picked;
    this.free = ""; this.dev.pass(4); a.releaseCamera(); this.stand(false); t.picked(); this.hush("hand"); this.run = true; this.now(this.last);
    let b = await this.beat("intro_needle", ...ENDS);
    // an attack is entered before it is finished: its own hand is dealt there, and the needle comes with that press
    if (b.beat === "land" && a.nodes[a.currentPos]?.ty === "submissions") {
      const again = this.beat("intro_needle", ...ENDS); this.unsay(); this.show("hand"); await this.nap(700); this.stand(true); this.free = PARTS.hand; await t.again();
      b = await again; this.free = ""; t.picked(); this.hush("hand");
    }
    this.hold = false;
    if (b.beat === "intro_needle") {
      this.n = 5; const n = a.nodes[a._sweep.idx];
      if (!t.ownNeedle) this.onto(n, [innerWidth / 2, innerHeight * (this.phone ? 0.41 : 0.45)], a.W * 22 / (this.phone ? 92 : 118));   // its ring is 22 of the map's own units round the move
      await this.rest(); await t.say(5); this.queue.length = 0;
      const name = a.splitName(n.t).main, swung = this.beat("sweep_land"); this.now("You go for " + name); this.stand(false); this.hit = !!(await swung).inBand;
      if (!this.hit || n.ty !== "submissions") a.releaseCamera();   // the camera stood on the needle: from here it goes with the move again, wherever that leads. A finish that works ends right here
      t.landed?.();
      if (this.hit) this.now(`Your ${name} works`); b = await this.beat(...ENDS, "caught");
    }
    const at = this.here(), to = at ? a.posFamily(at.t) : "";
    this.end = at?.posId === PLACE ? "still in " + to : "in " + to + " now";
    // (caught: the app lands the player in the opponent's attack first, and says so a moment later)
    const sub = a.submissionNode(at), caught = b.beat === "caught" || b.beat === "land" && !!sub && a.playerRole !== sub.fromRole;
    this.caught = caught;
    if (caught) this.now("You are caught in " + a.splitName(sub.t).main); else if (b.beat === "land") {
      if (this.hit) await this.nap(1500, true);   // the place comes with the verdict (v1.433.0): what worked is read first, while its light travels
      this.now("You are " + this.end);
    }
    this.dev.pass(5); await this.nap(500, true); this.stand(true); this.run = false;
    await this.rest(); await t.after(this.line(AFTER[b.beat === "roll_end" ? "win" : caught ? "caught" : this.hit === false ? "miss" : "hit"]));
  }

  // ───── the beginning and the end ─────
  mount() {
    const a = this.app, root = this.root = el("div", this.calm ? "ngi-calm" : ""), style = this.style(CSS); root.id = "ng-intro";
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Introduction");
    const live = this.live = el("p", "ngi-sr"), skip = this.skip = el("button", "ngi-skip", "Skip"); live.setAttribute("aria-live", "polite");   // in the tree before the first words, or they are often missed
    skip.type = "button"; skip.setAttribute("aria-label", "Skip the introduction"); skip.onclick = () => this.leave("skip");
    root.append(skip, live); (a.__ngRoot || document.body).append(root); this.hides = this.style("");
    this.undo.push(() => { root.remove(); style.remove(); this.hides.remove(); a._reader?.layout(); });
    a._reader?.layoutNow();   // asked for on an article, whose newcomer has a line above the cards: not under a story (reader.src.js)
    this.dev.stand(true); this.undo.push(() => this.dev.stand(false));
    a._endStory = () => this.stop();   // a step that is the router's (`_step`, app.src.jsx): over at once, not when the router's page has come
    a._life?.signal.addEventListener("abort", () => this.stop(), { once: true });   // the app goes (a sign-in mounts a new one): its story with it
    // the app's beats, from a queue: a win and the next roll can fall into one frame, and none may be missed
    this.over("fx", (was) => (beat, props) => { const r = was.call(a, beat, props); this.heard(beat, props); return r; });
    // the needle stands at twelve, its green arc drawn, until the player lets it go (a roll without one, `_studyRoll`, has nothing to hold)
    // NO QUESTION'S CLOCK RUNS IN A STORY, and that clock runs through a pause: the question of every place lies unseen under the words.
    this.over("_tickDecision", () => () => {});
    // THE ADDRESS STAYS WHERE THE STORY BEGAN until it is over (`stop`): a page loaded again in the middle is then the front page, where the
    // story is the first thing to land, and not a place's own page, whose landing would be taken away for it.
    this.over("_syncUrl", () => (idx) => { this.url = idx; });
    this.over("setEvent", (was) => (kicker, text, tone, owner, whole) => { was.call(a, kicker, text, tone, owner, whole); const s = ngIntroLine(kicker, text, whole); if (s) this.now(this.last = s); });
    // ...and the app frames a move and the opponent's answer over that line, and between the film's bars
    this.over("_viewRect", (was) => (o) => {
      const r = was.call(a, o); if (!this.run) return r;
      const y = a.canvas.getBoundingClientRect().top, top = Math.max(r.top, this.teller.frame.t - y), bottom = Math.max(top + 48, Math.min(r.bottom, this.low - 14 - y)); return { ...r, top, bottom, height: bottom - top };
    });
    // whoever is caught has the move that did it still under way in the app's books, and the map then writes the small name of a move, or none.
    // And while a roll's result stands it writes none at all (`endZoom`), for the app's own words lie there; in a story they are away
    // (`showCenter`), and the name of where the roll ended is what its words speak of.
    this.over("draw", (was) => (...x) => { const p = a.pulse, at = this.caught && p?.done, end = a.endZoom; if (at) a.pulse = null; a.endZoom = false; const r = was.apply(a, x); if (at) a.pulse = p; a.endZoom = end; return r; });
    // THE MARKS ALONG THE MAP'S EDGES REST (edge-line.src.js). Their file lays itself over the app as the story does, and comes after the first
    // hand, so in the middle of one: taken off in the wrong order, it would keep the dots it has on the edge there for good. With an `_edge` in
    // its place it stays away, and `stop` asks for it.
    this.over("_edge", () => { a._pins?.clear(); a._marks = []; return () => null; });
    this.over("_fold", (was) => () => !!this.own && was.call(a));   // (a story is told on the page whose question stands under the moves: `_fold`)
    this.over("showCenter", () => () => {});   // the round's end is told by the story's own words, and the app's would lie over the move's name
    this.over("tensionSweep", (was) => (opt) => { const r = was.call(a, opt); if (this.hold && a._sweep) { this.stand(true); this.heard("intro_needle"); } return r; });
    // THE MAP'S NAMES AND LIGHTS KEEP CLEAR OF WHAT LIES ON IT, and count every child of the app's frame as such (`_nameBlocks`): a layer the
    // size of the screen (the story's own, and the red veil over whoever is caught), or a part held back, would put out all of them. Both are
    // left out, and the words' own boxes put in, and Skip's.
    this.over("_nameBlocks", (was) => () => {
      const r = was.call(a), cv = a.canvas.getBoundingClientRect(), back = [...this.hid].map((k) => PARTS[k]).join(), all = r.blocks;
      r.blocks = all.filter((b) => b.el !== root && !(b.r - b.l >= cv.width && b.b - b.t >= cv.height) && !(back && b.el.closest(back)));
      for (const e of root.querySelectorAll("[data-words],.ngi-skip")) { const q = e.getBoundingClientRect(); if (q.width) r.blocks.push({ l: q.left - cv.left - 6, r: q.right - cv.left + 6, t: q.top - cv.top - 4, b: q.bottom - cv.top + 4, el: e, o: 1, cv, pick: false }); }
      r.v = r.blocks.map((b) => [b.l, b.t, b.r, b.b].map(Math.round)).join(";"); return r;
    });
    // where the whole map is seen, the small names are only noise
    this.over("_planNames", (was) => (pass, ctx, cands, claims, orbs, sig, ...more) => { const no = this.n < 2 || this.bare; return was.call(a, pass, ctx, no ? [] : cands, claims, orbs, sig + (no ? "|intro" : ""), ...more); });
    const listen = (type, fn) => { addEventListener(type, fn, { capture: true, passive: false }); this.undo.push(() => removeEventListener(type, fn, { capture: true })); };
    // ONLY WHAT THE STEP ASKS FOR TAKES A PRESS: a tap on the map in the middle would seat the player somewhere else. `free` names the
    // part whose turn it is; the browser's own scrolling is left alone.
    // A film opened from a card's button is the app's, over the story: its presses and its keys are its own, and Escape closes it first.
    for (const type of ["pointerdown", "mousedown", "touchstart", "click", "dblclick", "wheel"]) listen(type, (e) => {
      if (root.contains(e.target) || a._filmTheater || this.free && e.target.closest?.(this.free) && !e.target.closest("[data-hand-close],[data-land-close]")) return;
      e.stopImmediatePropagation(); if (type === "click" || type === "wheel" && this.free === "") e.preventDefault();
      if (type === "click" && this.anywhere) this.go?.();
    });
    listen("keydown", (e) => {
      if (a._filmTheater) return;
      const mine = root.contains(e.target) && e.target.closest("button"), next = e.key === "Enter" || e.key === " ";
      if (e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey || mine && next) return;
      // the cards keep the app's keys, while they are asked for
      if (this.free && /^([1-9]|Enter| |Arrow.*|Home|End)$/.test(e.key)) return;
      if (!/^F\d/.test(e.key)) { e.stopImmediatePropagation(); if (next || e.key === "Escape") e.preventDefault(); }
      if (e.key === "Escape") this.leave("skip"); else if (next) this.go?.();
    });
    // A PHONE TURNED, A WINDOW MADE SMALL: words, light and ring were placed for the screen the story began on, and it ends quietly. Not for a
    // browser's own bars, which come and go by up to an eighth of the height.
    const W = innerWidth, H = innerHeight; listen("resize", () => { if (Math.abs(innerWidth - W) > W / 8 || innerHeight < H * 0.8) this.leave("resized"); });
    // a phone may drop a page in the background without a word more: what was played in the story is noted as the story's before that
    listen("visibilitychange", () => this.dev.tell(() => []));
    // the page is left in the middle: sent before the library empties its queue for good (its own listener comes after a capturing one)
    listen("pagehide", () => this.dev.leave("closed"));
  }
  /** What stands fades and is held back. */
  async fade(...names) {
    const f = this.calm ? [] : this.parts(...names).map((e) => e.animate([{}, { opacity: 0.01 }], { duration: 300, fill: "forwards" }));
    const off = () => f.forEach((x) => x.cancel()); this.undo.push(off);   // (a story left within these 0.3 s: nothing goes on after its wait)
    if (f.length) await this.nap(300); this.hush(...names); off();
  }
  /** To the story: a roll is dealt at the place, and the camera draws back from where it is, uncut. As the page's first landing (`first`)
   *  nothing of the hand, the question or the film is ever seen: they are held back before the roll that brings them. */
  async open(step) {
    const a = this.app, all = Object.keys(PARTS);
    if (this.first) { this.hush(...all.filter((k) => k !== "chrome")); this.fade("chrome"); } else await this.fade(...all);
    if (a.deckShown) a.setDeckOpen(false);   // Settings stands at the drawer's foot: open, it holds the game and lies over the story
    a._reader?.beginPlay();   // from an article: the app starts no clock while somebody reads (`setPaused`)
    await this.deal(this.dev.side || "top", () => {
      if (this.first) a._askAhead(this.here());   // the reader and the place's article, as the opening asks for them
      if (step === 1) this.wide(); else this.into();
    }); await this.nap(500);
  }
  /** A roll at the place on `side`, its hand dealt and its clock standing; `then` sets the camera's way, from where it is. */
  async deal(side, then) {
    const a = this.app, { cx, cy, vw } = a.cam; a.releaseCamera(); this.queue.length = 0; const dealt = this.beat("options_dealt");
    a.rollFromPosition(this.seat, false, side); a.setPaused(false); if (!this.calm) Object.assign(a.cam, { cx, cy, vw }); then();
    await Promise.race([dealt, this.nap(4000, true)]); this.want = null; this.stand(true);
  }
  /** The place's two halves, the upper first. */
  halves() { const a = this.app, n = this.here(); return [n, a.nodes[n.pi]].sort((p, q) => p.y - q.y); }
  /** STEP 3, THE SIDE: a press for each half, the buttons in the words `e` and what else of the teller's stands for them (`more`), in the same order;
   *  `gone` takes the words away. THE CHOICE IS REAL: the other side is a roll of its own there, with that side's hand; who keeps theirs goes on. */
  async pick(e, more, gone) {
    const two = this.halves(), own = two.indexOf(this.here()), btns = e.querySelectorAll(".ngi-side"); this.touch || btns[own].focus({ preventScroll: true });
    const i = await new Promise((ok) => { for (const l of [btns, more]) l.forEach((b, i) => { b.onclick = () => ok(i); }); });
    for (const b of more) b.remove();
    await Promise.all([gone(), i !== own && this.deal(two[i].role, () => this.home())]);
  }
  /** The buttons for it, in the app's own words for the two sides. */
  sides() { return this.row(this.halves().map((n) => this.app.playedRole(n)), "ngi-side"); }
  row(names, cls = "") { return `<div class="ngi-in ngi-in3">${names.map((n) => `<button type="button" class="${cls}">${n}</button>`).join("")}</div>`; }
  /** The two orbs as presses, each as large as they stand apart. (What is read out is the buttons.) */
  orbs(cls) {
    const at = this.halves().map((n) => this.xy(n)), w = at[1][1] - at[0][1];
    return at.map(([x, y]) => { const b = this.pad(cls, "", x - w / 2, y - w / 2, w, w); b.tabIndex = -1; b.setAttribute("aria-hidden", "true"); return b; });
  }
  /** A press of the story's own over something of the app's, `name` what it does. */
  pad(cls, name, x, y, w, h) { const b = el("button", cls, "<i></i>"); b.type = "button"; b.setAttribute("aria-label", name); b.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`; this.root.append(b); return b; }
  leave(why) { if (!this.on) return; this.dev.leave(why); this.stop(); }
  /** The end, whoever calls it: everything as it was, at the place the player stands in now. */
  stop() {
    if (!this.on) return; this.on = false; this.hold = false; this.want = this.go = null;
    for (const id of this.timers) clearTimeout(id);
    const a = this.app; if (this.hides) this.show(...this.hid);   // (what was held back comes as any part of it does)
    for (const f of this.undo.reverse()) try { f(); } catch (e) { console.warn("[intro]", e); }
    if (a.__ngDestroyed || a._routed) return;   // (`_routed`: the entry's page is on its way, and the address is that entry's already)
    if (a._camOpen === this.pair) a._camOpen = null;
    if (this.first && a.currentPos == null) a.introDone = false;   // broken before its place landed: the page has the app's own opening after all
    if (!a._edge && a._beltArtLoad) import(a._appAsset("edge-line.js")).then((m) => m.installEdgeLine(a), () => {});
    if (this.url != null) a._syncUrl(this.url, this.first);   // the first landing takes the front page's own entry; one from an article is a step of its own
    if (this.opened && a.deckShown) a.toggleExplorer();
    a.releaseCamera(); a.setPaused(false); a.requestFrame("intro"); a._reader?.layoutNow();   // (laid out before it is seen: the hand stood 71 to 212 px too high for a frame, `_fold`)
    // A ROLL THAT IS WON HAS ITS NEXT ONE AT ONCE (v1.435.9): the app waits seven seconds under its own word for the win, which a story has said
    // already; without it that was a bare map with no card
    if (a.endZoom) { a.endZoom = false; a.startRoll(); }
  }
  style(css) { const s = document.createElement("style"); s.textContent = css; document.head.append(s); return s; }
  el(tag, cls, html) { return el(tag, cls, html); }
  /** "Create account" at the end: the story is over first (`go`, its last button, is pressed), then the app's own form comes. */
  join(go) { this.then = () => this.app.openAuth("create"); go.click(); }
  /** Lay `make(the app's own)` over one of its methods for as long as the story stands. */
  over(name, make) {
    const a = this.app, own = Object.hasOwn(a, name), was = a[name]; a[name] = make(was);
    this.undo.push(() => { if (own) a[name] = was; else delete a[name]; });
  }

  // ───── waiting ─────
  /** `read`: time to read or see something. The rest is motion, and nearly nothing with less motion. */
  nap(ms, read) { return new Promise((ok) => { const id = setTimeout(() => { this.timers.delete(id); ok(); }, read || !this.calm ? ms : Math.min(ms, 60)); this.timers.add(id); }); }
  heard(beat, props) { this.queue.push({ ...props, beat }); this.pump(); }
  /** The first of these beats from now on, those still in the queue included. */
  beat(...names) { return new Promise((ok) => { this.want = { names, ok }; this.pump(); }); }
  pump() {
    const w = this.want, i = w ? this.queue.findIndex((q) => w.names.includes(q.beat)) : -1; if (i < 0) return;
    this.want = null; w.ok(this.queue.splice(0, i + 1)[i]);
  }
  /** Going on: a press on `on` (nothing: anywhere), Enter or Space, or by itself once `soon` is over. */
  press(on, soon) {
    return new Promise((ok) => {
      const go = this.go = () => { if (this.go === go) { this.go = null; this.anywhere = false; ok(); } };
      if (on) on.addEventListener("click", () => go()); else this.anywhere = true;
      soon?.then(go);
    });
  }

  // ───── what is shown ─────
  /** The number a move's own card prints, "" while it is worked out. */
  works(o) { return (this.app._optionCards || []).find((c) => c.opt === o)?.card.querySelector(".ngodds")?.textContent.replace("\u2026", "") || ""; }
  parts(...names) { return [...document.querySelectorAll(names.map((k) => PARTS[k]).join())]; }
  hush(...names) { for (const k of names) this.hid.add(k); this.paint(); }
  show(...names) {
    for (const k of names) if (this.hid.delete(k) && !this.calm) for (const e of this.parts(k)) e.animate([{ opacity: 0.01 }, {}], 500);
    this.paint();
  }
  paint() { this.hides.textContent = this.hid.size ? [...this.hid].map((k) => PARTS[k]).join() + "{clip-path:inset(0 0 100% 0)!important}" : ""; this.app.requestFrame("intro"); }
  /** The roll and its clocks stand still while words do. */
  stand(still) { this.app.setPaused(still); }
  /** The app's lights rest 45 s after the last touch: not while the words speak of them. */
  awake() { if (this.n !== 2) return; this.app._touchT = this.app.now; this.app.requestFrame("intro"); this.nap(8000, true).then(() => this.awake()); }
  /** Lights have been seen round this place: there is light on the app's own layer there, and three seconds more for both directions. */
  async lights() {
    const a = this.app, g = a._wayG, c = g?.canvas; if (!c) return;
    for (let i = 0; i < 40; i++) {
      const [x, y] = this.xy(a.nodes[a.currentPos]), k = c.width / a.W, R = 90 * k, d = g.getImageData(Math.max(0, x * k - R), Math.max(0, y * k - R), 2 * R, 2 * R).data;
      let n = 0; for (let j = 3; j < d.length; j += 16) if (d[j] > 60) n++;
      if (n > 12) break; await this.nap(150, true);
    }
    await this.nap(3000, true);
  }

  // ───── the words ─────
  /** `[title, line, press line]` as said: places read from the app, "Tap" for a finger and "Click" for a mouse, and announced. */
  line([t, b = "", go = ""] = SIDES) {
    const say = (s) => { s = s.replace("{now}", this.end); return this.touch ? s : s.replace(/\bTap\b/g, "Click").replace(/\btap\b/g, "click"); };
    if (this.n === 2 && this.calm) b = CALM2;
    if (this.dumb) b = "";   // the app has given its numbers up (a slow device): nothing is said of a number that is not there
    // two short sentences break between them, never inside the second
    return { t: say(t), b: say(b).replace(/\. (\S.*\.)$/, (m, q) => ". " + q.replace(/ /g, "\u00a0")), go: say(go) };
  }
  /** WHAT THE MOVE DOES, WHILE IT DOES IT: one short line where the words stand, from the pressed card to where it led, until the next words come.
   *  The app's own line of it is at the top, where the film's bar cuts it, the dark swallows it, and the name of the place lies under it. */
  now(s) {
    if (!this.run || !s || s === this.said?.textContent) return; this.unsay();
    const e = this.said = el("p", "ngi-now ngi-ground", `<span class="ngi-in">${this.app.escHTML(s)}</span>`); e.setAttribute("data-words", ""); e.style.top = this.low + "px"; this.root.append(e); this.live.textContent = s;
  }
  unsay() { this.said?.remove(); this.said = null; }
  get low() { return this.teller.low || innerHeight * 0.76; }
  tellAloud(w) { this.unsay(); this.live.textContent = [w.t, w.b, w.go].filter(Boolean).join(". ").replace(/\.\./g, "."); }
  /** The first move of the hand, by its card's own name. */
  firstMove() { const a = this.app, o = (a._optList || []).find((q) => !q.threat); return o ? a.choiceLabel(o) : "a card"; }

  // ───── the camera, by the app's own means ─────
  fly(c) {
    const a = this.app; a.holdCamera(1e5); a.camTarget = { ...a.camTarget, ...c }; a._camHoldTarget = { ...a.camTarget };
    // THE NAME KEEPS ONE LAYOUT, from the whole map to the place: where the two orbs draw as one, the app writes TOP so close over a large
    // name that the name's shadow lies on it, except under a first opening, whose own flight it is (`holdPair`, draw()). This is one that is over.
    a._camOpen = this.pair ||= { pick: null, cancelled: true, boardDone: true, landed: true };
    if (this.calm) Object.assign(a.cam, c); a.requestFrame("intro");
  }
  /** Node `n` at the point `at` of the screen, `vw` of the map's units across. */
  onto(n, at, vw) { const a = this.app, z = vw / a.W, y = a._LY ? a._LY(n) : n.y; this.fly({ cx: n.x - (at[0] - a.W / 2) * z, cy: y - (at[1] - a.H / 2) * z, vw }); }
  /** Both halves of the place round the point `x`, `y`, one 52 or 64 px over the other: near enough to press either. (6.8 of the map's units, wherever it draws two.) */
  both(x, y) { const a = this.app, m = a.pairMid(this.here()), z = 6.8 / (this.phone ? 52 : 64); this.fly({ cx: m.x - (x - a.W / 2) * z, cy: m.y - (y - a.H / 2) * z, vw: a.W * z }); }
  into() { const s = this.teller.spot?.(); if (s) this.onto(this.here(), s.at, s.vw); else this.home(); }
  /** The page's own layout again, still unseen, and the framing that goes with it: nothing moves once it is given back.
   *  Framed as for the running game: one that is paused is shown from further off (`rollCamTarget`), and at 1440 the map came 34 px nearer afterwards. */
  back() { this.own = true; const a = this.app, was = a.paused; a._reader?.layoutNow(); a.paused = false; this.home(); a.paused = was; }
  /** The app's own framing of the place. */
  home() { const a = this.app, n = this.here(), { cx, cy, vw } = a.rollCamTarget(n, false, n.idx); this.fly({ cx, cy, vw }); }
  here() { return this.app.nodes[this.app.currentPos]; }
  /** The whole map in the teller's frame, its few outliers left out. */
  wide() {
    const a = this.app, k = this.teller.frame, of = (d) => { const q = a.nodes.map((n) => n[d]).sort((x, y) => x - y); return [q[q.length * 0.01 | 0], q[q.length * 0.99 | 0]]; }, [x0, x1] = of("x"), [y0, y1] = of("y");
    const vw = Math.max((x1 - x0) * a.W / (k.r - k.l), (y1 - y0) * a.H / (k.b - k.t) * a.W / a.H) * 1.1 * (this.phone ? 0.58 : 0.8), z = vw / a.W;
    // ...moved only as far as the place stood on needs to be seen, its name beside it
    const n = this.here(), keep = (c, at, lo, hi, mid) => { const s = (at - c) / z + mid; return c + (s - Math.min(hi, Math.max(lo, s))) * z; };
    this.fly({ cx: keep((x0 + x1) / 2 - ((k.l + k.r) / 2 - a.W / 2) * z, n.x, k.l + 30, k.r - Math.min(a.W * 0.6, a._labelWidthPx(n) + 40), a.W / 2), cy: keep((y0 + y1) / 2 - ((k.t + k.b) / 2 - a.H / 2) * z, a._LY ? a._LY(n) : n.y, k.t + 70, k.b - 50, a.H / 2), vw });
  }
  /** Words that point at something wait until the camera is at rest. */
  async rest() {
    const a = this.app;
    for (let i = 0; i < 60; i++) { const c = a.cam, t = a.camTarget; if (Math.abs(c.vw / t.vw - 1) < 0.004 && Math.hypot(c.cx - t.cx, c.cy - t.cy) < 1.5 * t.vw / a.W) return; await this.nap(50, true); }
  }
  /** Where a node stands on the screen: [x, y, its radius, px per unit of the map]. */
  xy(n) { const a = this.app, s = a.W / a.cam.vw, o = a.canvas.getBoundingClientRect(), y = a._LY ? a._LY(n) : n.y; return [(n.x - a.cam.cx) * s + a.W / 2 + o.left, (y - a.cam.cy) * s + a.H / 2 + o.top, n.r * (a._nodeK || 1) * s, s]; }
  /** Where the name the map writes at the player's place ends on the screen; 0 where it writes none. */
  nameEnd() {
    const a = this.app, l = a._lastPairLabel?.focused ? a._lastPairLabel : a._lastRichLabel?.big ? a._lastRichLabel : null; if (!l) return 0;
    const g = document.createElement("canvas").getContext("2d"); g.font = `700 ${l.namePx}px ${a._displayFam || "'Space Grotesk'"}, sans-serif`;
    return a.canvas.getBoundingClientRect().left + l.ox + g.measureText(l.main || l.name).width;
  }
}
