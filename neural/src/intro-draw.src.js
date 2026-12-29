// THE INTRODUCTION'S DRAW AND ITS EVENTS (v1.430.0): which of three openings a newcomer's device meets, and what is counted of it.
// Bundled into the introduction's own later file (app/intro.js), never into the first download. The story itself is not here: it
// calls `draw`, `owed`, `begin`, `stand`, `pass`, `leave` and `done`; this module keeps the device's one key and sends the events.
//
// THE THREE GROUPS, equal shares: `today` (no story, the control: the app opens as it always has), `watch` and `pick`: one film, told by one
// file, which differs in one thing: `watch` starts everybody on top, `pick` lets the player pick the side.
// `light`, `film` AND `map` LEFT THE TEST in v1.436.3, three other tellings, and the names are new so that nobody of theirs is counted with these.
// A device's key can still name one, in any state. Such a key is read as any other that names no group: over. `owed` says so in the key as well,
// once, or this file would be fetched for an open one on every page. Nothing is sent of it, it is never drawn again, and Settings has no row for
// it. What the library kept of its label stays, so its events are still known for what they are.
// ONE SWITCH ENDS THE TEST: `NG_INTRO_WINNER`, empty while it runs. A group's name there is what every newcomer gets from then on;
// nothing is drawn or counted any more, and a story of another group left in the middle is not gone on with, so nothing else needs
// touching.
//
// DRAWN ONCE PER DEVICE, and only for a newcomer's (`ngIntroNewcomer`). Two ways in, told apart by `how`:
//   auto   the front page, when the app is ready to choose its first place (`ngIntroFirst`): the same moment in every group, before
//          anything on the screen differs. These are the test. The group is known a little earlier, to this page alone (`coming`), so that
//          its file can be fetched ahead; a page that goes before that moment has drawn nobody.
//   asked  a page of its own (an article), when its one line "Show me how it works" would be shown. Drawn for all three groups as the
//          others are (`today` gets no line), so the line is never a reason to leave one group and stay in another. The story begins
//          (`begin`) when the line is pressed, or on the front page at a later visit if nothing has been saved here by then.
// Both are asked at a page's start: "newcomer" is fixed there, and does not see what is played after it.
// THE KEY, `bjj_onboarding`: a plain browser key as the reading allowance's is, `{g, how, s, b, r, c, l, d}`: the group, the way
// in, the last step passed (0 to 6), `b` the story has begun (1; 2 once the bottom side was picked in it), `r` how often it began since the last new step, `c` whether the draw was
// counted (below), `l` "left" was sent, `d` the story is over. All of them stand there from the draw on, one digit each, so the key never
// grows: a storage that has filled up since still takes a skip. Never in the saved progress, never a setting, never read for an account: no sync, pull or guest join can carry it, a
// sign-in leaves it alone, and it goes when the browser's data for this site is cleared. No storage, no introduction: a key that
// cannot be written and read back draws nothing, because the device would be drawn again on every visit. A damaged value is a device
// already drawn, and over.
//
// A STORY NEVER FOLLOWS ANYBODY ABOUT. Left in the middle it is gone on with, but:
//   · twice without a new step is enough (`NG_INTRO_TRIES`): a story that kills its page would else come back on every visit. Then it is
//     over, told as `failed`. It is counted at `begin`, which comes BEFORE the telling's own file is fetched (a file can kill the page
//     too), and a beginning that cannot be written does not happen. All six steps passed is done, though the page went before it was said.
//   · once an account is used here, or being signed in to, it is over, silently: drawn, never done.
//   · ended on this page it is over for as long as the page lives (`PAGES`), also when the end could not be written.
//
// WHAT IS SENT, through the app's own `track` (nothing without a key in the build, or for a visitor who opted out):
//   neural_onboarding_drawn {group, how, loaded}       once per device, for `today` too, before anything is shown. `loaded`: the library
//                          was there. If not, the event waits in the page and is lost when the page closes first, and how soon that is
//                          depends on the group: only draws with `loaded: true` may be compared. For the same reason it does not wait in
//                          the library either, which sends every 3 s (posthog-js 1.447.12, `send_instantly`; it keeps the queue's options).
//                          A draw that counts (`auto`, loaded) says its group once more as `$feature/onboarding`: this event is then the
//                          exposure of PostHog's own Experiments page (its "experiments without feature flags"). A device drawn before
//                          v1.430.3 sends none later: only what comes after an exposure counts there, and theirs was long ago
//   neural_onboarding_step  {group, step, how}         1 to 6, when the player has passed it, once each; 3 with the `side`, top or bottom: the one
//                          picked, and always top in `watch`, where nobody picks (until v1.430.2 step 3 was a question answered)
//   neural_onboarding_left  {group, step, why, how}    `skip`, `closed` or `failed`, with the step they were in; once
//   neural_onboarding_done  {group, how}               once
// ORDER AND ONCE are the key's: each is written BEFORE its event goes out, so a page that dies between the two loses an event and
// never doubles one, and another tab reads what this one wrote.
// NOTHING OF A DEVICE WHOSE DRAW WAS NOT COUNTED (`c`). The statistics may be blocked, or still loading when the page closes: then
// `drawn` never left, and a later visit's `step` would be one with no draw before it. `c`: 0 there was nothing to hand the draw to; 1
// handed to a library not loaded yet, which keeps a queue in the page; 2 the library has loaded and taken the queue. A 1 counts on the page
// that holds the queue and on no other, and only that page may make it a 2: another tab leaves it as it is, because the first one's library
// may still come. The same for every group, so the shares stay even. The story runs in every case.
//
// EVERY OTHER EVENT CARRIES THE GROUP from the draw on: `onboarding` and `onboarding_how`, registered with the library, which keeps
// them on the device for its own later events. `in_story: true` is on every event sent while a story stands and on none after it. NOT
// registered: what is registered outlives the page, and a page killed in the middle would mark the next visit's play as the story's.
// Two ways, because of the library's queue (posthog-js 1.447.12, `_execute_array`: it runs a pushed function first, then every other
// call, and every `capture` LAST, so a mark set and taken away around an event would be gone before the event is made):
//   the app's own events   marked here as they are sent (`track` on this instance), whether the library is there yet or not
//   the library's own      (a press, a page left) by its `before_send`, which lives in memory only. It leaves the app's (`variant:
//                          "neural"`) alone: those come out of the queue late, and some were sent before the story stood.
//                          At the end it is taken out again, and nothing but it: a filter somebody else has set meanwhile stays.
// What the app sent before the draw and the library had not taken yet carries the group too: `register` runs before the queue's events.
// AN APP THAT IS TAKEN DOWN TAKES ITS STORY WITH IT (a sign-in mounts a new one in the same page): the marks go at its `_life`'s end, and
// the new app starts with its own `IntroDevice`.
// tests/intro_draw.test.mjs.

export { NG_INTRO_KEY, ngIntroWanted } from "./intro-ask.src.js";
import { NG_INTRO_KEY } from "./intro-ask.src.js";
export const NG_INTRO_GROUPS = ["today", "watch", "pick"];
export const NG_INTRO_WINNER = "";
export const NG_INTRO_STEPS = 6;
export const NG_INTRO_TRIES = 3;   // beginnings without a new step: the first, and two more

// What one page knows and the key cannot say: `queued`, the draw waits in this page's own queue; `over`, a story has ended here.
const PAGES = new WeakMap();
const pageOf = (win) => PAGES.get(win) || (PAGES.set(win, {}), PAGES.get(win));

/** An account is used on this device: signed in, being signed in, played offline, or signed out since (its saved progress stays here). */
export function ngIntroAccount(app, store, search = "") {
  if (app.user || app._progressLocalOnly || /[?&](code|error)=/.test(search)) return true;
  try { if (app._auth()?.isAuthenticated()) return true; } catch (e) { return true; }
  for (let i = 0; i < store.length; i++) if (/^bjj-neural-owner:account:/.test(store.key(i))) return true;
  return false;
}
/** A device nobody has played on, as the page began (`_returningVisitor` is fixed at the app's start, so today's first roll does not
 *  spoil it). That asks the guest's own progress alone, hence the account beside it. */
export const ngIntroNewcomer = (app, store, search) => !app._returningVisitor() && !ngIntroAccount(app, store, search);

/** The story Settings can show once more: the one this device has met, or none (never met, one that has left the test, or `today`, whose app stays as it is). */
export function ngIntroMet(win = window) {
  try { const v = JSON.parse(win.localStorage.getItem(NG_INTRO_KEY)); return v.b && v.g !== "today" && NG_INTRO_GROUPS.includes(v.g) ? NG_INTRO_WINNER || v.g : ""; } catch (e) { return ""; }
}

/** WHAT HAS BEEN PLAYED ON THIS DEVICE, as one word: its cards, its moves, the exchanges of its rolls, its lists. A landing, a page read
 *  or a setting is not play and moves none of them. Any other word than the story left behind: somebody has played since. Seven letters
 *  always, there from the draw on: the key never grows after it, so a storage that has filled up since still takes it. */
const played = (app) => { let h = 0; for (const c of JSON.stringify([app.srs, app.moves, app.flow, app.lists].map((x) => x || {}))) h = Math.imul(h, 31) + c.codePointAt() | 0; return (h >>> 0).toString(36).padStart(7, "0"); };

export class IntroDevice {
  /** `look`: a group shown on request (`?onboarding=`, Settings): draws nothing, stores nothing, sends none of the four. */
  constructor(app, { look = "", winner = NG_INTRO_WINNER, store, win = window } = {}) {
    this.app = app; this.win = win; this.winner = winner; this.standing = false; this.page = pageOf(win);
    this.look = NG_INTRO_GROUPS.includes(look) ? look : "";
    try { this.store = store || win.localStorage; } catch (e) { this.store = null; }   // refused altogether: no introduction
    this.sent = app.track;   // the app's own, whatever else is laid over it later
  }

  // ───── the key ─────
  /** What this device holds: null when it was never drawn. Throws when storage cannot be read. */
  read() {
    const raw = this.store.getItem(NG_INTRO_KEY);
    if (raw == null) return null;
    let v = null; try { v = JSON.parse(raw); } catch (e) { /* damaged: over */ }
    return v && NG_INTRO_GROUPS.includes(v.g) && Number.isInteger(v.s) && v.s >= 0 && v.s <= NG_INTRO_STEPS ? v : { g: "", how: "", s: 0, d: 1 };
  }
  write(v) { this.store.setItem(NG_INTRO_KEY, JSON.stringify(v)); }

  // ───── the draw ─────
  guess() { return this.next ||= this.winner || NG_INTRO_GROUPS[Math.floor(this.app.rng("onboarding") * NG_INTRO_GROUPS.length)]; }
  /** The group whose file this page will want, before anything is drawn, kept or told; `left` is what is owed. "": nobody's. */
  coming(left) {
    if (this.look || left) return this.look || left.g;
    try { return this.page.over || this.read() || !ngIntroNewcomer(this.app, this.store, this.win.location?.search) ? "" : this.guess(); } catch (e) { return ""; }
  }
  /** The group this device gets now, `{g, how, s}`, or null: it was drawn before, it is no newcomer's, or nothing can be stored. */
  async draw(how) {
    if (this.look) return { g: this.look, how: "look", s: 0 };
    const take = () => { try { return this.take(how); } catch (e) { return null; } };
    // two tabs opened at once draw once: the second finds the first one's key. A browser with no locks has the re-read alone
    const locks = this.win.navigator?.locks; if (typeof locks?.request !== "function") return take();
    let ran = false; const once = () => { ran = true; return take(); };
    try { return await locks.request(NG_INTRO_KEY, once); } catch (e) { return ran ? null : take(); }
  }
  take(how) {
    if (this.page.over || this.read() || !ngIntroNewcomer(this.app, this.store, this.win.location?.search)) return null;
    const g = this.guess();
    const v = { g, how, s: 0, b: how === "auto" ? 1 : 0, r: 0, c: this.winner ? 0 : this.counting(), l: 0, d: g === "today" ? 1 : 0, p: played(this.app) };
    this.write(v);
    if (this.read()?.g !== g) return null;   // a store that takes a value and does not keep it
    if (v.c) {
      this.page.queued = v.c === 1;
      // not through `track`, which has no options to hand on: `counting` is its own test, `variant` its own mark
      try { this.win.posthog.capture("neural_onboarding_drawn", { variant: "neural", app_version: this.win.NG_APP_VERSION, group: g, how, loaded: v.c === 2, ...(v.c === 2 && how === "auto" && { "$feature/onboarding": g }) }, { send_instantly: true }); } catch (e) { /* the statistics never break the app */ }
      this.carry(v);
    }
    return { g, how, s: 0 };
  }
  /** A story owed to this device on a new page, `{g, how, s, begun}`: one left in the middle (`s`, the last step passed), or one never
   *  begun, which only a newcomer still gets. Null: nothing is owed. Either way this page's events name the group from here on.
   *  THAT LABEL IS A CONVENIENCE: a device through with it fetches this file no more (`ngIntroWanted`), and then has the label only while the
   *  library keeps its copy. Whose group is whose is read from `drawn`, never from a chart filtered by `onboarding`. */
  owed() {
    if (this.look) return null;
    try {
      const v = this.read(); if (!v) return null;
      if (!v.g) { const raw = this.store.getItem(NG_INTRO_KEY), shut = raw.replace('"d":0', '"d":1'); if (shut !== raw) this.store.setItem(NG_INTRO_KEY, shut); return null; }   // no group of the test's, or damaged
      if (this.counts(v)) this.carry(v);
      if (v.d || this.page.over) return null;
      if (v.s === NG_INTRO_STEPS) { this.done(); return null; }
      const search = this.win.location?.search;
      if ((this.winner && v.g !== this.winner) || (v.b ? ngIntroAccount(this.app, this.store, search) || v.p !== played(this.app) : !ngIntroNewcomer(this.app, this.store, search))) { v.d = 1; this.write(v); return null; }
      if (v.r >= NG_INTRO_TRIES) { this.leave("failed"); return null; }
      if (v.b === 2) this.side = "bottom";   // picked before the page was loaded again
      return { g: v.g, how: v.how, s: v.s, begun: !!v.b };
    } catch (e) { return null; }
  }
  /** The story begins now, for the first time or again: called before its own file is fetched. False: it may not, because that could not be kept. */
  begin() {
    if (this.look) return true;
    try {
      const v = this.read(); if (!v || v.d || this.page.over) return false;
      v.b ||= 1; v.r = (v.r || 0) + 1; v.p = played(this.app); this.write(v);
      return this.read()?.r === v.r;
    } catch (e) { return false; }
  }

  // ───── what is counted ─────
  /** 0 nothing to hand an event to, 1 a queue, 2 the library itself: `track`'s own test, and whether it has loaded */
  counting() {
    try {
      const ph = this.win.posthog;
      if (!ph || typeof ph.capture !== "function" || ph.has_opted_out_capturing?.() === true) return 0;
      return ph.__loaded ? 2 : 1;
    } catch (e) { return 0; }
  }
  /** Is the draw of `v` one that was counted, as far as this page can know? */
  counts(v) { return !this.winner && (v.c === 2 || (v.c === 1 && !!this.page.queued)); }
  /** Change the key by `change(v)` and send the event it returns: `[name, props]`, `[]` for none, nothing when nothing has changed. A
   *  story shown on request, a key that is gone (cleared in the middle) or refused: nothing is sent, and the story goes on. */
  tell(change) {
    if (this.look) return;
    try {
      const v = this.read(), e = v && change(v); if (!e) return;
      if (this.standing) v.p = played(this.app);   // the story's own move is no play since
      this.write(v);
      if (e[0] && this.counts(v)) this.app.track("neural_onboarding_" + e[0], { group: v.g, ...e[1], how: v.how });
    } catch (e) { /* no storage any more */ }
  }
  /** The player has passed step `n`, the third with the side they picked. */
  pass(n, side) { this.tell((v) => { if (v.d || n <= v.s) return; v.s = n; v.r = 1; if (side === "bottom") v.b = 2; return ["step", { step: n, ...(side && { side }) }]; }); }
  /** The story ends early: `skip`, `failed` or `late` (its file missed the opening: the visit had no story, and stays in its group). `closed` is no end: the page was left in the middle, and the next one may go on with it. */
  leave(why) {
    if (why !== "closed") this.end();
    this.tell((v) => {
      if (v.d) return;
      const once = v.l; v.l = 1; if (why !== "closed") v.d = 1;
      return once ? [] : ["left", { step: Math.min(v.s + 1, NG_INTRO_STEPS), why }];
    });
  }
  done() { this.end(); this.tell((v) => { if (v.d) return; v.d = 1; return ["done"]; }); }
  end() { if (!this.look) this.page.over = true; }
  /** `owed`, and A CARD PLAYED OR A QUESTION ANSWERED ON A PAGE WHERE NO STORY STANDS ENDS THE ONE LEFT IN THE MIDDLE, without a word.
   *  `played` cannot see all of it: an attack is entered and finished from the submission, and the ledger keeps exchanges from a place only.
   *  It listens to the app's beats for that until the first one, or until the story is gone on with here (`stand`): nothing stays behind. */
  since() {
    const left = this.owed(), self = this, a = this.app, was = a.fx, own = Object.hasOwn(a, "fx"); if (!left?.begun) return left;
    const mine = a.fx = function (beat, ...x) { if (/^(commit|land_q_answered)$/.test(beat)) { self.off(); self.tell((v) => { v.d = 1; return []; }); } return was.call(this, beat, ...x); };
    this.off = () => { if (a.fx === mine) if (own) a.fx = was; else delete a.fx; };   // (not from under a story asked for in Settings, which lies over it)
    return left;
  }

  // ───── what every other event carries ─────
  /** From here on the app's own events name the group, and the library keeps it for its own. */
  carry(v) {
    this.group = { onboarding: v.g, onboarding_how: v.how }; this.mark();
    try { this.win.posthog.register(this.group); } catch (e) { /* the statistics never break the app */ }
    this.listen();
  }
  mark() {
    if (this.marked) return; this.marked = true;
    const self = this, sent = this.sent;
    this.app.track = function (event, props) { return sent.call(this, event, { ...self.group, ...(self.standing && { in_story: true }), ...props }); };
  }
  /** The story stands (true, once its draw is told), or has given everything back (false, after that; also when its app goes). */
  stand(on) {
    if (on === this.standing || (on && this.app.__ngDestroyed)) return;
    this.standing = on; this.mark();
    if (!on) { this.unhook(); return; }
    this.off?.();
    (this.app._life ||= new AbortController()).signal.addEventListener("abort", this.gone ||= () => this.stand(false), { once: true });
    this.hook(this.win.posthog); this.listen();
  }
  /** A library still on its way calls this when it lands, before it takes the queue, itself as `this` (`window.posthog` is still the queue) */
  listen() {
    if (this.listening || this.counting() !== 1) return; this.listening = true;
    const self = this;
    try { this.win.posthog.push(function () { self.tell((v) => { if (v.c !== 1 || !self.page.queued) return; v.c = 2; return []; }); self.hook(this); }); } catch (e) { /* as above */ }
  }
  hook(ph) {
    if (!this.standing || this.hooked || !ph?.__loaded) return;
    try {
      const was = ph.config.before_send ?? null;   // null, never undefined: the library leaves an undefined setting as it is
      const mine = (e) => { if (this.standing && e?.properties && e.properties.variant !== "neural") e.properties.in_story = true; return e; };
      const all = [].concat(was || [], mine);
      ph.set_config({ before_send: all });
      this.hooked = { ph, was, mine, all };
    } catch (e) { /* as above */ }
  }
  /** Ours is taken out of whatever filters there are now. Built into somebody else's function it stays, and marks nothing. */
  unhook() {
    const h = this.hooked; this.hooked = null; if (!h) return;
    try {
      const now = h.ph.config.before_send;
      if (now === h.all) h.ph.set_config({ before_send: h.was });
      else if (Array.isArray(now) && now.includes(h.mine)) h.ph.set_config({ before_send: now.filter((f) => f !== h.mine) });
    } catch (e) { /* as above */ }
  }
}
