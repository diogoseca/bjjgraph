// THE INTRODUCTION (v1.430.0): a newcomer sees the map, finds where they are, picks one of the two sides (v1.430.3; it was a question
// until then), plays one real move and sees its chance decide. This file is app/intro.js, fetched for a device nobody has played on, for one whose story was left in the middle, or on request
// (`?onboarding=watch|pick`, Settings): on the front page by the app at its start (intro-ask.src.js, `ngFront`), on any other by
// the reader (`installReader`, `ngIntro`). It holds when a story may begin, the six steps, the camera, what is held back, Skip and giving
// everything back. Which group a device is in, and what is counted, is intro-draw.src.js, in the same file. HOW it is told, the look and the words, is
// a file of its own (`intro-film.src.js`, app/intro-film.js), fetched only for a device that has a story: `tell(T)` there returns the teller, a set
// of functions this file calls at each step.
// TWO GROUPS HAVE A STORY, AND IT IS THE SAME ONE (v1.436.5) but for one thing: in `pick` the player picks the side they stand on, in `watch` the
// story says it (`asks`). Everything else goes by itself; the one press asked for in both is the move.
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

const TELLING = "intro-film.js";   // how it is told, in both groups that have a story
const PLACE = "side-control";   // on top: the same place for everybody, where most moves work about half the time or more
// What the app shows, by part. A part is held back by CLIPPING: the hand's numbers are worked out only while it counts as shown, so
// neither `opacity` nor `visibility` will do.
const PARTS = {
  hand: "#reader-hand-body,.ng-optionrow",   // (the row itself too: it stands loose until the reader has taken it in)
  land: "#reader-card-body,.ng-landcard,.ng-landstack,[data-land-nav]",
  film: ".ng-landfilm,.ng-reader-media-home",
  reader: ".ng-reader-article,.ng-reader-head,.ng-reader-closed-part,.ng-reader-toc",   // (the list of contents hangs beside the reader, not in it: reader.src.js)
  chrome: ".ng-logo,.ng-search,[data-map-you],.ng-seat-star",
  news: ".ng-evtoast",   // the app's own line of what happens: away as long as a story stands, which writes its own (`now`)
};
const CSS = `#ng-intro{position:fixed;inset:0;z-index:97;pointer-events:none;color:#f2f3f7;font-family:var(--bodyFont);-webkit-tap-highlight-color:transparent}
#ng-intro *{box-sizing:border-box}#ng-intro button{font-family:inherit;cursor:pointer;pointer-events:auto}
#ng-intro h2{margin:0;color:#f6f7fb;font-weight:700;letter-spacing:-.012em;text-wrap:balance}#ng-intro p{margin:0;color:#ced2de}#ng-intro p>span{display:inline-block;white-space:nowrap}
#ng-intro :focus-visible{outline:2px solid #e2c877;outline-offset:4px}#ng-intro [data-words]:focus{outline:0}
.ngi-skip{position:absolute;right:6px;top:10px;height:44px;padding:0 16px;border:0;background:radial-gradient(closest-side,rgba(7,8,12,.8) 40%,rgba(7,8,12,0));color:#ced2de;font-size:15px;font-weight:600;z-index:9}
.ngi-next{position:absolute;right:max(12px,calc(50vw - 460px));bottom:calc(18px + env(safe-area-inset-bottom));min-width:92px;height:46px;padding:0 24px;border:0;border-radius:23px;background:#e2c877;color:#14151c;font-size:16px;font-weight:700;box-shadow:0 12px 34px #0009;z-index:9;opacity:0;visibility:hidden;transition:opacity .25s,visibility .25s}.ngi-next.ngi-on{opacity:1;visibility:visible}.ngi-next.ngi-dim{opacity:.3;visibility:visible}.ngi-calm .ngi-next{transition:none}
.ngi-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.ngi-ground{position:relative}.ngi-ground:before{content:"";position:absolute;inset:-14px -30px -26px;background:#1a1a2e;filter:blur(12px);border-radius:26px;z-index:-1;animation:ngiCame .5s ease-out both}
.ngi-in{animation:ngiIn .52s cubic-bezier(.2,.75,.25,1) both}.ngi-in2{animation-delay:.09s}.ngi-in3{animation-delay:.42s}@keyframes ngiIn{from{opacity:0;transform:translateY(14px)}}
.ngi-out{animation:ngiOut .24s ease-in both!important}@keyframes ngiOut{to{opacity:0;transform:translateY(-10px)}}@keyframes ngiCame{from{opacity:.01}}
#ng-intro .ngi-now{position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:calc(100vw - 48px);text-align:center;text-wrap:balance;color:#f2f3f7;font-size:18px;line-height:26px;font-weight:600}#ng-intro .ngi-now span{white-space:normal}
#ng-intro .ngi-side{min-width:112px;height:46px;margin:16px 6px 0;border:1.5px solid #e2c877;border-radius:23px;background:none;color:#f2f3f7;font-size:16px;font-weight:700;transition:background .16s}#ng-intro .ngi-side.ngi-lit{background:rgba(226,200,119,.3)}
#ng-intro .ngi-dot{position:absolute;padding:0;border:0;background:none;animation:ngiCame .3s ease-out}#ng-intro span.ngi-dot{pointer-events:none}.ngi-dot :is(b,i){position:absolute;left:50%;top:50%;border-radius:50%;transform:translate(-50%,-50%)}
.ngi-dot.ngi-gone{opacity:0;transition:opacity .24s}.ngi-dot i{opacity:0;pointer-events:none;transition:opacity .16s;background:radial-gradient(closest-side,#fff 42%,rgba(255,255,255,.5) 58%,rgba(255,255,255,0))}.ngi-dot.ngi-lit i{opacity:1}.ngi-calm .ngi-dot i{background:none;border:3px solid #fff;transition:none}
@media (min-width:700px){#ng-intro .ngi-now{font-size:22px;line-height:32px}.ngi-skip{right:16px;top:20px}.ngi-next{bottom:32px}}
.ngi-calm :is(.ngi-in,.ngi-out,.ngi-ground:before){animation-duration:.01s!important;animation-delay:0s!important}`;
const AFTER = {
  hit: ["It worked", "You are {now}."], win: ["They tapped. You won", "That was your first roll."],
  miss: ["Not this time", "You are {now}. Play on."], caught: ["They caught you", "Pick your way out."],
};
/** One of the app's own sentences as one short line, ten words at most: the move without where it is from, and one fact of two. "" for whatever
 *  else the app says there. (Where a move of the opponent's led is the story's own line: `move`.) */
export const ngIntroLine = (kicker, text, whole) => (whole ? (/^It /.test(text) ? "" : text) : /^(You go|Opponent goes) for$/.test(kicker) ? kicker + " " + text : "")
  .replace(/: .*/, "").replace(/ from ((?! failed$| was countered$).)+/i, "");
// how a move ends: at a place, with the roll, or, with the opponent Off, in a study, whose finish is no win (OFF1)
const ENDS = ["land", "roll_end", "study_finish"];
// line 2 with less motion: the app then shows still arrowheads on the lines, not running lights
const CALM2 = "Arrows out: your moves. Arrows in: ways to get here.";

/** ms: how long the front page's opening waits for the story's file once it is ready itself. */
const LATE = 1500;
/** What a move takes from one of the app's beats on, in ms: known, and a guess after it (`takes`): it failed, and then the opponent's answer, to a place or to a catch.
 *  Measured to the next step over eight ends of a move, twice (v1.437.3): 4,150 to 6,170 after a miss, 6,920 to 8,470 where that was a finish (`missed`), 3,100 to 3,900
 *  after the opponent's move, 1,820 to 2,210 after an attack. */
const TAKES = { impact_fail: [1300, 4200], missed: [4600, 3600], opponent_move: [2600, 1300], opponent_attack: [1300, 900] };
const real = (ms) => new Promise((ok) => setTimeout(ok, ms));
const el = (tag, cls, html = "") => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

/** A player who has begun something of their own, or a page where no roll is about to begin: their game is not stopped. */
const busy = (app) => !!(app._refPage || app._sharedIncoming || app._staged != null || app.currentPos != null || app.deckShown || app._readerIntent || app.modalRef.current?.style.display === "flex");

/** THE FRONT PAGE, asked for by the app at its start, beside the graph (app.src.jsx, `_introHold`). THE STORY'S OWN PLACE IS THE FIRST THING
 *  THAT LANDS, OR THERE IS NO STORY: the story used to wait for the landing, and a newcomer saw a place with its hand, question and film come
 *  up and be taken away again. So its file is fetched as soon as this one is here, unread, and the app asks `_introHold` when it is ready to
 *  choose its first place: that is when the group is drawn, in every group alike. The opening is then held, the whole map standing, until the
 *  story's file has run, and for `LATE` at the most: by the clock, not by frames, which come seldom where a machine is slow. A wait one
 *  can notice has a word on the map. A file later than that has lost its visit: it is told as `late`, in its own group, and the opening goes on.
 *  WHOM NO STORY IS MEANT FOR gets the map at rest and its button (v1.437.0, opening.src.js), asked for from here. The group `today` is drawn at the
 *  moment it always was: that file says when the app would have chosen its first place. Where it does not come, all goes on as before it. */
export async function ngFront(app) {
  const line = el("p", "", "Setting up your first roll\u2026"), look = new URLSearchParams(location.search).get("onboarding");
  let word, over; const free = () => { app._introHold = null; clearTimeout(word); line.remove(); };
  if (app.__ngDestroyed) return free();
  // (a name in the address that is none of the groups': no story, nobody drawn, and the map waits as for everybody, v1.437.0)
  const known = look == null || NG_INTRO_GROUPS.includes(look), dev = new IntroDevice(app, { look }), left = known && dev.since(), g = known && dev.coming(left);
  const atOnce = app.get("rollOnOpen", app.isTest()), rest = (ready) => import(app._appAsset("opening.js")).then((m) => m.ngFront(app, ready));
  if (app.introDone || !g && atOnce) return free();
  if (!g) return rest().catch(free);
  if (g === "today" && !atOnce) {   // (asked in the same breath: a press on the button may begin the roll in it)
    const free = await new Promise((ok) => rest(() => ok(!busy(app))).catch(() => ok()));
    if (free != null) return void (free && await dev.draw("auto"));
  }
  if (g !== "today") { const ahead = el("link", ""); ahead.rel = "modulepreload"; ahead.href = app._appAsset(TELLING); document.head.append(ahead); }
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
  if (location.pathname === "/") return;   // `ngFront` has it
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
    this.app = app; this.dev = dev; this.n = 0; this.on = true; this.undo = []; this.timers = new Set(); this.away = this.gone = 0; this.went = -1e9; this.queue = []; this.hid = new Set();
    this.calm = app._reducedMotion(); this.phone = innerWidth < 700; this.touch = globalThis.matchMedia?.("(pointer:coarse)").matches;
  }

  /** The telling's own file: its maker, or nothing. */
  async load(group) {
    this.group = group; this.seat = this.app.posNodeForId(PLACE);
    try { const m = await import(this.app._appAsset(TELLING)); if (this.seat >= 0) return m.tell; } catch (e) { console.warn("[intro] the story could not load", e); }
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
    this.asks = this.group === "pick" && first <= 3;   // the side is still to be picked
    this.at(Math.min(first, 4), first > 3 || first === 3 && this.asks ? null : 4200, 2300);
    await this.open(first);
    if (first === 1) { this.n = 1; await this.rest(); await t.say(1); dev.pass(1); this.into(); }
    if (first <= 2) { this.n = 2; this.at(2, 5200, 2400); this.awake(); await this.rest(); await t.say(2); dev.pass(2); }
    if (first <= 3) { this.n = 3; this.at(3, this.asks ? null : 5000, 2600); await this.rest(); await t.say(3); dev.pass(3, a.playerRole); }
    if (first <= 5) await this.move();
    this.n = 6; this.at(7, 0); this.skip.remove(); this.next.remove(); await t.say(6);
    dev.pass(6); dev.done(); this.stop();
  }
  /** Steps 4 and 5: one card pressed, its chance, and where it led. */
  async move() {
    const a = this.app, t = this.teller, number = () => /\d/.test(this.works(this.firstCard()));
    this.n = 4; this.at(4); this.stand(true); this.queue.length = 0;
    const picked = this.beat("commit"); this.hold = true;
    for (let i = 0; i < 40 && !a._rowsPlaced(); i++) await this.nap(200, true);   // (the reader places the hand, and can be late: the picture goes to where the place stands over it)
    // the words speak of a number, and it can come late, or never (`line`): the cards come with the words, for until then they could not be pressed
    await this.rest(); await t.hand(async () => { for (let i = 0; i < 40 && !number(); i++) await this.nap(200, true); });
    this.dumb = !number(); this.ask(true); await t.say(4); this.dumb = false; await picked;
    // FROM HERE TO WHERE IT LEADS THE CAMERA IS THE APP'S (`_shot`, app.src.jsx), one picture that holds the place, the move, the answer and its end:
    // the words of the chance stand over it too. (Three framings of the story's own came between, and the zoom turned six times in 15 s)
    this.ask(false); this.dev.pass(4); this.at(5, 7000, 4500); this.stand(false); this.hush("hand"); this.run = this.mute = this.led = true;
    await t.picked(); this.mute = false; this.now(this.last);   // (the words of the hand are gone before the line of the move begins)
    let b = await this.beat("intro_needle", ...ENDS);
    // AN ATTACK IS ENTERED BEFORE IT IS FINISHED: a hand of its own is dealt there, with the one card of the finish. The story plays it, unseen, once
    // the light has come to rest (v1.436.5; until then it was a second press)
    if (b.beat === "land" && a.nodes[a.currentPos]?.ty === "submissions") {
      const next = this.beat("intro_needle", ...ENDS), end = () => a._optPick && a._optList?.find((o) => o.action === "finish"); await this.nap(900, true);
      while (!end()) await this.nap(100, true); a._optPick(end()); b = await next;
    }
    this.hold = false;
    if (b.beat === "intro_needle") {
      this.n = 5; const n = a.nodes[a._sweep.idx];
      this.takes(4900, 4500); await this.rest(); await t.say(5); this.up(""); this.takes(1080, 4000); this.queue.length = 0;
      const name = a.splitName(n.t).main, swung = this.beat("sweep_land"); this.now("You go for " + name); this.stand(false); this.hit = !!(await swung).inBand;
      if (this.hit) { this.takes(500, 2000); this.now(`Your ${name} works`); } b = await this.beat(...ENDS, "caught");
    }
    const at = this.here(), to = at ? a.posFamily(at.t) : "";
    this.end = [at?.idx, at?.pi].includes(this.seat) ? "still in " + to : "in " + to + " now";   // (the place itself, either half: a submission from there has the same `posId`)
    // (caught: the app lands the player in the opponent's attack first, and says so a moment later)
    const sub = a.submissionNode(at), caught = b.beat === "caught" || b.beat === "land" && !!sub && a.playerRole !== sub.fromRole;
    this.caught = caught;
    if (caught) {
      this.now("You are caught in " + a.splitName(sub.t).main);
      // (the ways out are dealt before the roll stands still: the last words speak of them, and show them)
      while (!(a._optPick && a._optList?.some((o) => o.action === "escape") && a._rowsPlaced())) await this.nap(100, true);
    } else if (b.beat === "land") {
      if (this.hit) { this.takes(2000); await this.nap(1500, true); }   // the place comes with the verdict (v1.433.0): what worked is read first, while its light travels
      this.now("You are " + this.end);
    }
    this.dev.pass(5); this.takes(500); await this.nap(500, true); this.at(6, 3200, 1400); this.stand(true); this.run = false;
    await this.rest(); await t.after(this.line(AFTER[b.beat === "roll_end" ? "win" : caught ? "caught" : this.hit === false ? "miss" : "hit"]));
  }

  // ───── the beginning and the end ─────
  mount() {
    const a = this.app, root = this.root = el("div", this.calm ? "ngi-calm" : ""), style = this.style(CSS); root.id = "ng-intro";
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Introduction");
    const live = this.live = el("p", "ngi-sr"), skip = this.skip = el("button", "ngi-skip", "Skip"); live.setAttribute("aria-live", "polite");   // in the tree before the first words, or they are often missed
    skip.type = "button"; skip.setAttribute("aria-label", "Skip the introduction"); skip.onclick = () => this.leave("skip");
    const next = this.next = el("button", "ngi-next", "Next"); next.type = "button"; next.onclick = () => this.pressed();
    // A FINGER'S LIFT IS A PRESS TOO: for half a second or more after a fast flick of the map the browser sends no click for the next tap, wherever `touch-action` is `none`
    // (v1.437.0, opening.src.js). The click that follows as a rule comes within the 400 ms in which a second press does nothing (`pressed`)
    next.onpointerup = (e) => { if (e.pointerType !== "mouse" && next.contains(document.elementFromPoint(e.clientX, e.clientY))) this.pressed(); };
    root.append(skip, next, live); (a.__ngRoot || document.body).append(root); this.hides = this.style("");
    this.undo.push(() => { root.remove(); style.remove(); this.hides.remove(); a._reader?.layout(); });
    a._reader?.layoutNow();   // asked for on an article, whose newcomer has a line above the cards: not under a story (reader.src.js)
    this.dev.stand(true); this.undo.push(() => this.dev.stand(false));
    a._endStory = () => this.stop();   // a step that is the router's (`_step`, app.src.jsx): over at once, not when the router's page has come
    a._life?.signal.addEventListener("abort", () => this.stop(), { once: true });   // the app goes (a sign-in mounts a new one): its story with it
    // WHO HAS PUT THEIR MOVES AWAY sees them for as long as a story stands, which asks for one of them: it answers for the setting, which is never
    // written, and at its end the hand is laid out by the player's own again. (Held back before it is laid out: no card shows until one is asked for)
    if (!a._handShown()) { this.hush("hand"); this.undo.push(() => a._applyLayers()); this.over("get", (was) => (k, d) => (k === "landHand" ? true : was.call(a, k, d))); a._applyLayers(); }
    // the app's beats, from a queue: a win and the next roll can fall into one frame, and none may be missed
    this.over("fx", (was) => (beat, props) => { const r = was.call(a, beat, props); this.heard(beat, props); return r; });
    // who is caught may press a way out while the last words stand: the story is over with that press, and the press is the game's
    this.over("startExecution", (was) => (...x) => { if (this.caught) { this.out = true; this.go?.(); } return was.apply(a, x); });
    // AN ATTACK'S OWN LANDING IS THE MIDDLE OF THE MOVE HERE (`move`): the picture is kept through it, not gone in to and out of again
    this.over("_shotHome", (was) => (...x) => this.hold ? undefined : was.apply(a, x));
    // ...and no flash and no lights of an arrival where the other side is dealt in the place one stands in already (`pick`)
    for (const name of ["flare", "startLandRipple"]) this.over(name, (was) => (...x) => this.quiet ? undefined : was.apply(a, x));
    // WHERE THE SIDE IS TO BE PICKED THE MAP SAYS NO SIDE BEFORE IT IS: no word at the place, and none of the light that rests on the dot stood on
    this.over("seatWord", (was) => (...x) => (this.asks ? "" : was.apply(a, x)));
    // NO QUESTION'S CLOCK RUNS IN A STORY, and that clock runs through a pause: the question of every place lies unseen under the words.
    this.over("_tickDecision", () => () => {});
    // THE ADDRESS STAYS WHERE THE STORY BEGAN until it is over (`stop`): a page loaded again in the middle is then the front page, where the
    // story is the first thing to land, and not a place's own page, whose landing would be taken away for it.
    this.over("_syncUrl", () => (idx) => { this.url = idx; });
    this.over("setEvent", (was) => (kicker, text, tone, owner, whole) => { was.call(a, kicker, text, tone, owner, whole); const s = ngIntroLine(kicker, text, whole); if (s) this.now(this.last = s); });
    // ...and the app frames a move and the opponent's answer over that line, and between the film's bars: in all of that, the cards are away
    // (measured down to them, a short phone left the light 82 px, and it ran behind the upper bar for more than a second)
    this.over("_viewRect", (was) => (o) => {
      const r = was.call(a, o); if (!this.run) return r;
      const y = a.canvas.getBoundingClientRect().top, top = Math.max(r.top, this.teller.frame.t - y), bottom = Math.max(top + 48, this.low - 14 - y); return { ...r, top, bottom, height: bottom - top };
    });
    // whoever is caught has the move that did it still under way in the app's books, and the map then writes the small name of a move, or none.
    // And while a roll's result stands it writes none at all (`endZoom`), for the app's own words lie there; in a story they are away
    // (`showCenter`), and the name of where the roll ended is what its words speak of.
    this.over("draw", (was) => (...x) => { const p = a.pulse, at = this.caught && p?.done, end = a.endZoom, glow = a.REST_GLOW; if (at) a.pulse = null; a.endZoom = false; if (this.asks) a.REST_GLOW = 0; const r = was.apply(a, x); if (at) a.pulse = p; a.endZoom = end; a.REST_GLOW = glow; return r; });
    // THE MARKS ALONG THE MAP'S EDGES REST (edge-line.src.js). Their file lays itself over the app as the story does, and comes after the first
    // hand, so in the middle of one: taken off in the wrong order, it would keep the dots it has on the edge there for good. With an `_edge` in
    // its place it stays away, and `stop` asks for it.
    this.over("_edge", () => { a._pins?.clear(); a._marks = []; return () => null; });
    this.over("_fold", (was) => () => !!this.own && was.call(a));   // (a story is told on the page whose question stands under the moves: `_fold`)
    // THE PLACE A MOVE LEADS TO IS SHOWN AS WIDE AS IT WILL STAND WHEN THE STORY IS GONE: each place has a width of its own, by the room the page leaves (place-view.src.js), and the page of
    // a story leaves less. Framed for that, the zoom went in to it, and out again after the last words. So from the pressed card on (`led`) `frame` is asked as on the page there will be
    a._afterStory = (frame) => {
      if (!this.led || this.own) return; const rd = a._reader, band = rd?.nodeBand, { _fold } = a, { run } = this; a._fold = a.constructor.prototype._fold; this.run = false;
      try { if (band) rd.nodeBand = a._readerBand(band.top); return frame(); } finally { a._fold = _fold; this.run = run; if (band) rd.nodeBand = band; }
    };
    this.undo.push(() => { a._afterStory = null; });
    this.over("_updateHover", () => () => { a._hover = null; });   // a mouse that rests on the map writes no name of its own there: on the lower dot that was BOTTOM, over "You start on top"
    this.over("showCenter", () => () => {});   // the round's end is told by the story's own words, and the app's would lie over the move's name
    // the needle stands at twelve, its green arc drawn, until the words of it are over (a roll without one, `_studyRoll`, has nothing to hold)
    this.over("tensionSweep", (was) => (opt) => { const r = was.call(a, opt); if (this.hold && a._sweep) { this.stand(true); this.heard("intro_needle"); } return r; });
    // THE MAP'S NAMES AND LIGHTS KEEP CLEAR OF WHAT LIES ON IT, and count every child of the app's frame as such (`_nameBlocks`): a layer the
    // size of the screen (the story's own, and the red veil over whoever is caught), or a part held back, would put out all of them. Both are
    // left out, and the words' own boxes put in, and Skip's.
    this.over("_nameBlocks", (was) => () => {
      const r = was.call(a), cv = a.canvas.getBoundingClientRect(), back = [...this.hid].map((k) => PARTS[k]).join(), all = r.blocks;
      r.blocks = all.filter((b) => b.el !== root && !(b.r - b.l >= cv.width && b.b - b.t >= cv.height) && !(back && b.el.closest(back)));
      for (const e of root.querySelectorAll("[data-words],.ngi-skip,[data-marks] p")) { const q = e.getBoundingClientRect(); if (q.width) r.blocks.push({ l: q.left - cv.left - 6, r: q.right - cv.left + 6, t: q.top - cv.top - 4, b: q.bottom - cv.top + 4, el: e, o: 1, cv, pick: false }); }
      r.v = r.blocks.map((b) => [b.l, b.t, b.r, b.b].map(Math.round)).join(";"); return r;
    });
    // where the whole map is seen, the small names are only noise
    this.over("_planNames", (was) => (pass, ctx, cands, claims, orbs, sig, ...more) => { const no = this.n < 2; return was.call(a, pass, ctx, no ? [] : cands, claims, orbs, sig + (no ? "|intro" : ""), ...more); });
    const listen = (type, fn) => { addEventListener(type, fn, { capture: true, passive: false }); this.undo.push(() => removeEventListener(type, fn, { capture: true })); };
    // ONLY WHAT THE STEP ASKS FOR TAKES A PRESS: a tap on the map in the middle would seat the player somewhere else. `free` names the
    // part whose turn it is; the browser's own scrolling is left alone.
    // A film opened from a card's button is the app's, over the story: its presses and its keys are its own, and Escape closes it first.
    // ...from its first touch to its last: the app took the END of a press for a hand on the map, and its camera then stood still for four
    // seconds, while the light of the move ran out of the picture
    const lift = () => a._cancelGraphInput?.(); lift(); this.undo.push(lift);   // (no finger that came before a story, or left within it, is still down for the app)
    for (const type of ["pointerdown", "pointerup", "pointercancel", "mousedown", "touchstart", "click", "dblclick", "wheel"]) listen(type, (e) => {
      if (root.contains(e.target) && e.target.closest("button") || a._filmTheater || this.free && e.target.closest?.(this.free) && !e.target.closest("[data-land-close]")) return;
      e.stopImmediatePropagation(); if (type === "click" || type === "wheel" && this.free === "") e.preventDefault();
      if (type === "click") this.pressed();
    });
    listen("keydown", (e) => {
      if (a._filmTheater) return;
      const mine = root.contains(e.target) && e.target.closest("button"), next = e.key === "Enter" || e.key === " ";
      if (e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey || mine && next) return;
      // the cards keep the app's keys, while they are asked for
      if (this.free && /^([1-9]|Enter| |Arrow.*|Home|End)$/.test(e.key)) return;
      if (!/^F\d/.test(e.key)) { e.stopImmediatePropagation(); if (next || e.key === "Escape") e.preventDefault(); }
      if (e.key === "Escape") this.leave("skip"); else if (next) this.pressed();
    });
    // A PHONE TURNED, A WINDOW MADE SMALL: words, light and ring were placed for the screen the story began on, and it ends quietly. Not for a
    // browser's own bars, which come and go by up to an eighth of the height.
    const W = innerWidth, H = innerHeight; listen("resize", () => { if (Math.abs(innerWidth - W) > W / 8 || innerHeight < H * 0.8) this.leave("resized"); });
    // a phone may drop a page in the background without a word more: what was played in the story is noted as the story's before that
    listen("visibilitychange", () => { this.dev.tell(() => []); this.sleep(document.hidden); });
    this.sleep(document.hidden); this.count();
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
  /** STEP 3, THE TWO DOTS OF THE PLACE, each under a light of the story's own, the upper first; with less motion the light is a ring. A light is wide
   *  enough to lie over the other dot, unseen as well: it takes no press, or the upper dot would pick the lower side. Where the side
   *  is to be picked they are presses, each as large as the two stand apart, and drawn alike: the map draws the one stood on larger, with a rim. */
  dots() {
    const a = this.app, at = this.halves().map((n) => this.xy(n)), w = at[1][1] - at[0][1], css = ({ r, g, b }, k = 0) => `rgb(${[r, g, b].map((c) => Math.round(c + (255 - c) * k))})`;
    return this.pads = this.halves().map((n, i) => {
      const [x, y, r] = at[i], e = el(this.asks ? "button" : "span", "ngi-dot", (this.asks ? "<b></b>" : "") + "<i></i>"), d = 2.56 * r, of = (q, d) => { q.style.width = q.style.height = d + "px"; };
      e.style.cssText = `left:${x - w / 2}px;top:${y - w / 2}px;width:${w}px;height:${w}px`; e.setAttribute("aria-hidden", "true"); of(e.lastChild, d * (this.calm ? 1.5 : 1.8));
      if (this.asks) { e.type = "button"; e.tabIndex = -1; of(e.firstChild, d + 4); e.firstChild.style.cssText += `;background:${css(a._mapColor(n))};border:2px solid ${css(a._mapColor(n), 0.55)}`; }
      this.root.append(e); return e;
    });
  }
  /** ...and the button of a side with its dot. */
  lit(...on) { for (const l of [this.pads, this.btns]) l?.forEach((e, i) => e.classList.toggle("ngi-lit", on.includes(i))); }
  /** The dots go: no light of theirs is left on the picture. */
  async undot() { const two = this.pads || []; this.pads = null; for (const e of two) e.classList.add("ngi-gone"); if (two.length) await this.nap(240); for (const e of two) e.remove(); }
  /** `watch`: the upper dot blinks with the first half of the line, the lower with the second, and then the upper, theirs, stays lit. */
  async blink() {
    // (by the clock, not by a sum of waits: a slow phone ends each of them late, and ten made the step 2.5 s longer than its mark)
    const t0 = this.clock(), to = (ms) => this.nap(Math.max(0, t0 + ms - this.clock()), true); let at = 600;
    this.dots(); await to(at);
    for (const i of [0, 1]) if (this.calm) { this.lit(i); await to(at += 1500); } else for (let k = 0; k < 2; k++) { this.lit(i); await to(at += 480); this.lit(); await to(at += 270); }
    this.lit(0); await to(at + 2450);
  }
  /** `pick`: both dots blink, in turn, until one of them or its button (in the words `e`) is pressed. NOTHING LOOKS CHOSEN BEFOREHAND: the keys are on the
   *  words, from where Tab reaches the upper button first. THE CHOICE IS REAL: the other side is a roll of its own there, with that side's hand; who
   *  takes the side they stand on goes on. AFTER THE PRESS NOTHING COMES TWICE: the other hand is dealt behind a still picture, without the flash and the lights of an arrival. */
  async pick(e, gone) {
    const a = this.app, two = this.halves(), own = two.indexOf(this.here()), btns = this.btns = e.querySelectorAll(".ngi-side"); e.tabIndex = -1; e.focus({ preventScroll: true });
    const all = this.dots(); let i = -1; const pressed = new Promise((ok) => { for (const l of [btns, all]) l.forEach((b, k) => { b.onclick = () => ok(k); }); }).then((k) => { i = k; });
    (async () => { await this.nap(600, true); if (this.calm) this.lit(0, 1); else for (let k = 0; i < 0; k++) { this.lit(k % 2); await this.nap(520, true); if (i < 0) this.lit(); await this.nap(230, true); } })();
    await pressed; this.lit(); const { cx, cy, vw } = a.cam; this.quiet = true;
    await Promise.all([gone(), i !== own && this.deal(two[i].role, () => { this.asks = false; this.fly({ cx, cy, vw }); })]);
    this.asks = this.quiet = false; a._settleT = null; await this.undot();
  }
  /** The buttons for it, in the app's own words for the two sides. */
  sides() { return `<div class="ngi-in ngi-in3">${this.halves().map((n) => `<button type="button" class="ngi-side">${this.app.playedRole(n)}</button>`).join("")}</div>`; }
  leave(why) { if (!this.on) return; this.dev.leave(why); this.stop(); }
  /** The end, whoever calls it: everything as it was, at the place the player stands in now. */
  stop() {
    if (!this.on) return; this.on = false; this.hold = false; this.want = this.go = null;
    for (const w of this.timers) clearTimeout(w.id); this.ask(false);
    const a = this.app; if (this.hides) this.show(...this.hid);   // (what was held back comes as any part of it does)
    for (const f of this.undo.reverse()) try { f(); } catch (e) { console.warn("[intro]", e); }
    if (a.__ngDestroyed || a._routed) return;   // (`_routed`: the entry's page is on its way, and the address is that entry's already)
    if (a._camOpen === this.pair) a._camOpen = null;
    if (this.first && a.currentPos == null) a.introDone = false;   // broken before its place landed: the page has the app's own opening after all
    if (!a._edge && a._beltArtLoad) import(a._appAsset("edge-line.js")).then((m) => m.installEdgeLine(a), () => {});
    if (this.url != null) a._syncUrl(this.url, this.first);   // the first landing takes the front page's own entry; one from an article is a step of its own
    a.releaseCamera(); a.setPaused(false); a.requestFrame("intro"); a._reader?.layoutNow();   // (laid out before it is seen: the hand stood 71 to 212 px too high for a frame, `_fold`)
    if (this.caught && a._dangerSet) a.frameNodes([...a._dangerSet]);   // the app's own picture of a catch, which the story's hold took from it: followed as an ordinary place, its dot went under the line that says who is locked in
    // A ROLL THAT IS WON HAS ITS NEXT ONE AT ONCE (v1.435.9): the app waits seven seconds under its own word for the win, which a story has said
    // already; without it that was a bare map with no card
    if (a.endZoom) { a.endZoom = false; a.startRoll(); }
  }
  style(css) { const s = document.createElement("style"); s.textContent = css; document.head.append(s); return s; }
  el(tag, cls, html) { return el(tag, cls, html); }
  /** Lay `make(the app's own)` over one of its methods for as long as the story stands. What a file of the app's laid over it meanwhile stays, with
   *  nothing of the story left in it (place-view.src.js on a slow line: its `draw` went with the story, and the map had its framings without its light). */
  over(name, make) {
    const a = this.app, own = Object.hasOwn(a, name), was = a[name]; let now = make(was);
    const mine = a[name] = (...x) => now.apply(a, x);
    this.undo.push(() => { now = was; if (a[name] === mine) if (own) a[name] = was; else delete a[name]; });
  }

  // ───── waiting ─────
  /** `read`: time to read or see something. The rest is motion, and nearly nothing with less motion. */
  nap(ms, read) { return new Promise((ok) => { const w = { ms: read || !this.calm ? ms : Math.min(ms, 60), go: () => { this.timers.delete(w); ok(); } }; this.timers.add(w); this.gone || this.wind(w); }); }
  wind(w) { w.at = performance.now(); w.id = setTimeout(w.go, w.ms); }
  /** THE PAGE LIES IN THE BACKGROUND: the story stands still, its waits and the clock one sees, and goes on from there. */
  sleep(on) {
    if (on === !!this.gone) return; const t = performance.now();
    if (on) { this.gone = t; for (const w of this.timers) { clearTimeout(w.id); w.ms -= t - w.at; } } else { this.away += t - this.gone; this.gone = 0; for (const w of this.timers) this.wind(w); }
  }
  /** The story's own time, in ms. */
  clock() { return (this.gone || performance.now()) - this.away; }
  heard(beat, props) {
    if (this.run && TAKES[beat]) this.takes(...TAKES[beat === "impact_fail" && this.here()?.ty === "submissions" ? "missed" : beat]);
    // A FINISH THAT WORKS ENDS RIGHT HERE: held in this very moment, for the app ends the round in the next and draws back to the whole map
    if (this.run && beat === "sweep_land" && props.inBand && this.here()?.ty === "submissions") this.app.holdCamera(1e5);
    this.queue.push({ ...props, beat }); this.pump();
  }
  /** The first of these beats from now on, those still in the queue included. */
  beat(...names) { return new Promise((ok) => { this.want = { names, ok }; this.pump(); }); }
  pump() {
    const w = this.want, i = w ? this.queue.findIndex((q) => w.names.includes(q.beat)) : -1; if (i < 0) return;
    this.want = null; w.ok(this.queue.splice(0, i + 1)[i]);
  }
  /** Going on: by itself once `soon` is over, or sooner by "Next", a press anywhere, Enter or Space. `bare`: with no button (there is something else to press). */
  press(soon, bare) {
    return new Promise((ok) => { const go = this.go = () => { if (this.go !== go) return; this.go = null; this.went = this.clock(); if (!bare) this.up("ngi-dim"); ok(); }; if (!bare) this.up("ngi-on"); soon.then(go); });
  }
  /** ONE PRESS IS ONE STEP: a second one that comes right after, or one meant for a step that has just gone on by itself, does not take the next step's words away unread. */
  pressed() { if (this.clock() - this.went > 400) this.go?.(); }
  /** "Next" is there while there are words to go on from, dim until the next ones stand, and away where the player is asked or a move plays. It has one place, and nothing moves when it comes. */
  up(how) { this.next.className = "ngi-next " + how; }

  // ───── the clock one sees: a mark for every step, at the foot of the screen (the teller draws them) ─────
  /** Step `k` begins: `ms` of it are known, and `more` is a guess (`takes`). Without `ms` it waits for the player: no time is claimed, the mark breathes. */
  at(k, ms, more) { if (k !== this.k) { this.k = k; this.full = 0; } this.waits = ms == null; this.takes(ms, more); if (this.waits) this.up(""); }
  /** From now on the step takes `ms`, and `more` after that, which is a guess (the opponent's answer, a flight of the camera). */
  takes(ms, more = 0) { this.due = this.clock() + ms; this.more = more; }
  /** FULL MEANS IT GOES ON. At every moment the mark fills by the share this moment is of what the step still takes. Where that is known to the end it is a clock, and full on time; where a guess is left it
   *  slows down as it goes over it, the more the longer it lasts, and has a thirtieth of its length left for the part that is known again: never full before the step is. */
  count() {
    let was = this.clock();
    const f = () => {
      if (!this.on) return; requestAnimationFrame(f); const t = this.clock(), over = t - this.due, left = over < 0 ? this.more - over : this.more && this.more + over;
      const top = this.more ? 0.97 : 1;
      if (!this.waits) this.full = Math.max(this.full, top - (top - this.full) * left / (left + t - was || 1));
      was = t; this.teller?.marks(this.k, this.full, this.waits);
    }; f();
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
  /** Whether the cards take a press now, and the app's keys for them (the two listeners of `mount`). */
  ask(now) {
    this.free = now ? PARTS.hand : ""; this.glow?.forEach((x) => x.cancel());
    // what one can press is what moves: the cards shine softly, all of them alike, and none from its place
    this.glow = now && !this.calm ? this.parts("hand").flatMap((p) => [...p.querySelectorAll("[data-tech]")]).map((e) => e.animate([{ boxShadow: "0 0 0 0 rgba(226,200,119,0)" }, { boxShadow: "0 0 0 2px rgba(226,200,119,.6)" }, { boxShadow: "0 0 0 0 rgba(226,200,119,0)" }], { duration: 2400, iterations: Infinity, easing: "ease-in-out" })) : null;
  }
  /** The roll and its clocks stand still while words do. */
  stand(still) { this.app.setPaused(still); }
  /** The app's lights rest 45 s after the last touch: not while the words speak of them. */
  awake() { if (this.n !== 2) return; this.app._touchT = this.app.now; this.app.requestFrame("intro"); this.nap(8000, true).then(() => this.awake()); }
  /** Lights have been seen round this place: there is light on the app's own layer there, and three seconds more for both directions. */
  async lights() {
    const a = this.app, g = a._wayG, c = g?.canvas; if (!c) return;
    for (let i = 0; i < 40; i++) {
      this.due = Math.max(this.due, this.clock() + 3000); const [x, y] = this.xy(a.nodes[a.currentPos]), k = c.width / a.W, R = 90 * k, d = g.getImageData(Math.max(0, x * k - R), Math.max(0, y * k - R), 2 * R, 2 * R).data;
      let n = 0; for (let j = 3; j < d.length; j += 16) if (d[j] > 60) n++;
      if (n > 12) break; await this.nap(150, true);
    }
    this.due = Math.max(this.due, this.clock() + 3000);
    await this.nap(3000, true);
  }

  // ───── the words ─────
  /** `[title, line]` as said: places read from the app, "Tap" for a finger and "Click" for a mouse. */
  line([t, b]) {
    if (this.n === 2 && this.calm) b = CALM2;
    if (this.dumb) b = "";   // the app has given its numbers up (a slow device): nothing is said of a number that is not there
    return { t, b: (this.touch ? b : b.replace("Tap", "Click")).replace("{now}", this.end) };
  }
  /** WHAT THE MOVE DOES, WHILE IT DOES IT: one short line where the words stand, from the pressed card to where it led, until the next words come.
   *  The app's own line of it is at the top, where the film's bar cuts it, the dark swallows it, and the name of the place lies under it. */
  now(s) {
    if (!this.run || this.mute || !s || s === this.said?.textContent) return; this.unsay();
    const e = this.said = el("p", "ngi-now ngi-ground", `<span class="ngi-in">${this.app.escHTML(s)}</span>`); e.setAttribute("data-words", ""); e.style.top = this.low + "px"; this.root.append(e); this.live.textContent = s;
  }
  unsay() { this.said?.remove(); this.said = null; }
  get low() { return this.teller.low; }
  tellAloud(w) { this.unsay(); this.live.textContent = [w.t, w.b].filter(Boolean).join(". "); }
  /** The first move of the hand. */
  firstCard() { return (this.app._optList || []).find((o) => !o.threat); }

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
  /** The place where the teller has it. */
  into() { const a = this.app, s = this.teller.spot?.(), n = this.here(); if (s) this.onto(n, s.at, s.vw); else this.home(); }
  /** The page's own layout again, still unseen, and the framing that goes with it, for who is caught the app's picture of a catch: nothing moves once it is given back. */
  back() { this.own = true; const a = this.app; a._reader?.layoutNow(); const c = this.caught && a._dangerSet && a._fitView([...a._dangerSet]); if (c) this.fly(c); else this.home(); }
  /** The app's own framing of the place. */
  home() { const a = this.app, n = this.here(), { cx, cy, vw } = a.rollCamTarget(a.pairMid(n), false, n.idx); this.fly({ cx, cy, vw }); }
  here() { return this.app.nodes[this.app.currentPos]; }
  /** The whole map in the teller's frame, its few outliers left out. The place it begins at lies in it by itself, on every screen from 320 x 568 to 2560 x 1080. */
  wide() {
    const a = this.app, k = this.teller.frame, of = (d) => { const q = a.nodes.map((n) => n[d]).sort((x, y) => x - y); return [q[q.length * 0.01 | 0], q[q.length * 0.99 | 0]]; }, [x0, x1] = of("x"), [y0, y1] = of("y");
    const vw = Math.max((x1 - x0) * a.W / (k.r - k.l), (y1 - y0) * a.H / (k.b - k.t) * a.W / a.H) * 1.1 * (this.phone ? 0.58 : 0.8), z = vw / a.W;
    this.fly({ cx: (x0 + x1) / 2 - ((k.l + k.r) / 2 - a.W / 2) * z, cy: (y0 + y1) / 2 - ((k.t + k.b) / 2 - a.H / 2) * z, vw });
  }
  /** Words that point at something wait until the camera is at rest. */
  async rest() {
    const a = this.app;
    for (let i = 0; i < 60; i++) { const c = a.cam, t = a.camTarget; if (Math.abs(c.vw / t.vw - 1) < 0.004 && Math.hypot(c.cx - t.cx, c.cy - t.cy) < 1.5 * t.vw / a.W) return; await this.nap(50, true); }
  }
  /** Where a node stands on the screen: [x, y, its radius, px per unit of the map]. */
  xy(n) { const a = this.app, s = a.W / a.cam.vw, o = a.canvas.getBoundingClientRect(), y = a._LY ? a._LY(n) : n.y; return [(n.x - a.cam.cx) * s + a.W / 2 + o.left, (y - a.cam.cy) * s + a.H / 2 + o.top, n.r * (a._nodeK || 1) * s, s]; }
}
