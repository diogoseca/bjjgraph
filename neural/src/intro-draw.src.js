// THE INTRODUCTION'S DRAW AND ITS EVENTS (v1.427.0): which of four openings a newcomer's device meets, and what is counted of it.
// Bundled into the introduction's own later file (app/intro.js), never into the first download. The story itself is not here: it
// calls `draw`, `owed`, `begin`, `stand`, `pass`, `leave` and `done`; this module keeps the device's one key and sends the events.
//
// THE FOUR GROUPS, equal shares: `today` (no story, the control: the app opens as it always has), `light`, `film` and `map`, three
// tellings of one story.
// ONE SWITCH ENDS THE TEST: `NG_INTRO_WINNER`, empty while it runs. A group's name there is what every newcomer gets from then on;
// nothing is drawn or counted any more, and a story of another group left in the middle is not gone on with, so the other groups'
// files can be deleted and nothing else needs touching.
//
// DRAWN ONCE PER DEVICE, and only for a newcomer's (`ngIntroNewcomer`). Two ways in, told apart by `how`:
//   auto   the front page, when the story would begin. These are the test.
//   asked  a page of its own (an article), when its one line "Show me how it works" would be shown. Drawn for all four groups as the
//          others are (`today` gets no line), so the line is never a reason to leave one group and stay in another. The story begins
//          (`begin`) when the line is pressed, or on the front page at a later visit if nothing has been saved here by then.
// Both are asked at a page's start: "newcomer" is fixed there, and does not see what is played after it.
// THE KEY, `bjj_onboarding`: a plain browser key beside `bjj_meter` and `bjj_gi_mode`, `{g, how, s, b, c, l, d}`: the group, the way
// in, the last step passed (0 to 6), `b` the story has begun, `c` whether the draw was counted (below), `l` "left" was sent, `d` the
// story is over. Never in the saved progress, never a setting, never read for an account: no sync, pull or guest join can carry it, a
// sign-in leaves it alone, and it goes when the browser's data for this site is cleared. No storage, no introduction: a key that
// cannot be written and read back draws nothing, because the device would be drawn again on every visit. A damaged value is a device
// already drawn, and over.
//
// WHAT IS SENT, through the app's own `track` (nothing without a key in the build, or for a visitor who opted out):
//   neural_onboarding_drawn {group, how}               once per device, for `today` too, before anything is shown
//   neural_onboarding_step  {group, step, how}         1 to 6, when the player has passed it, once each
//   neural_onboarding_left  {group, step, why, how}    `skip`, `closed` or `failed`, with the step they were in; once
//   neural_onboarding_done  {group, how}               once
// ORDER AND ONCE are the key's: each is written BEFORE its event goes out, so a page that dies between the two loses an event and
// never doubles one, and another tab reads what this one wrote.
// NOTHING OF A DEVICE WHOSE DRAW WAS NOT COUNTED (`c`). The statistics may be blocked, or still loading when the page closes: then
// `drawn` never left, and a later visit's `step` would be one with no draw before it. `c`: 0 there was nothing to hand the draw to; 1
// handed to a library not loaded yet, which keeps a queue in the page; 2 the library has loaded and taken the queue. A new page that
// finds 1 makes it 0. The same for every group, so the shares stay even. The story runs in every case.
//
// EVERY OTHER EVENT CARRIES THE GROUP from the draw on: `onboarding` and `onboarding_how`, registered with the library, which keeps
// them on the device for its own later events. `in_story: true` is on every event sent while a story stands and on none after it. NOT
// registered: what is registered outlives the page, and a page killed in the middle would mark the next visit's play as the story's.
// Two ways, because of the library's queue (posthog-js 1.447.12, `_execute_array`: it runs a pushed function first, then every other
// call, and every `capture` LAST, so a mark set and taken away around an event would be gone before the event is made):
//   the app's own events   marked here as they are sent (`track` on this instance), whether the library is there yet or not
//   the library's own      (a press, a page left) by its `before_send`, which lives in memory only. It leaves the app's (`variant:
//                          "neural"`) alone: those come out of the queue late, and some were sent before the story stood.
// What the app sent before the draw and the library had not taken yet carries the group too: `register` runs before the queue's events.
// tests/intro_draw.test.mjs.

export const NG_INTRO_KEY = "bjj_onboarding";
export const NG_INTRO_GROUPS = ["today", "light", "film", "map"];
export const NG_INTRO_WINNER = "";
export const NG_INTRO_STEPS = 6;

/** A device nobody has played on, as the page began (`_returningVisitor` is fixed at the app's start, so today's first roll does not
 *  spoil it). It asks the guest's own progress alone, so what an account left here is asked too: signed in, being signed in, played
 *  offline, or signed out since (its saved progress stays on the device). */
export function ngIntroNewcomer(app, store, search = "") {
  if (app._returningVisitor() || app.user || app._progressLocalOnly || /[?&](code|error)=/.test(search)) return false;
  try { if (app._auth()?.isAuthenticated()) return false; } catch (e) { return false; }
  for (let i = 0; i < store.length; i++) if (/^bjj-neural-owner:account:/.test(store.key(i))) return false;
  return true;
}

export class IntroDevice {
  /** `look`: a group shown on request (`?onboarding=`, Settings): draws nothing, stores nothing, sends none of the four. */
  constructor(app, { look = "", winner = NG_INTRO_WINNER, store, win = window } = {}) {
    this.app = app; this.win = win; this.winner = winner; this.standing = false;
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
    if (this.read() || !ngIntroNewcomer(this.app, this.store, this.win.location?.search)) return null;
    const g = this.winner || NG_INTRO_GROUPS[Math.floor(this.app.rng("onboarding") * NG_INTRO_GROUPS.length)];
    const v = { g, how, s: 0, b: how === "auto" ? 1 : 0, c: this.winner ? 0 : this.counting(), d: g === "today" ? 1 : 0 };
    this.write(v);
    if (this.read()?.g !== g) return null;   // a store that takes a value and does not keep it
    if (v.c) { this.sent.call(this.app, "neural_onboarding_drawn", { group: g, how }); this.carry(v); }
    return { g, how, s: 0 };
  }
  /** A story owed to this device on a new page, `{g, how, s, begun}`: one left in the middle (`s`, the last step passed), or one never
   *  begun, which only a newcomer still gets. Null: nothing is owed. */
  owed() {
    if (this.look) return null;
    try {
      const v = this.read();
      if (!v || v.d || (this.winner && v.g !== this.winner)) return null;
      if (!v.b && !ngIntroNewcomer(this.app, this.store, this.win.location?.search)) return null;
      if (v.c === 1 || this.winner) { v.c = 0; this.write(v); }   // 1: its queue went with the page that held it
      if (v.c) this.carry(v);
      return { g: v.g, how: v.how, s: v.s, begun: !!v.b };
    } catch (e) { return null; }
  }
  /** The story of a device drawn on a page of its own begins now. */
  begin() { this.tell((v) => { if (v.b) return; v.b = 1; return []; }); }

  // ───── what is counted ─────
  /** 0 nothing to hand an event to, 1 a queue, 2 the library itself: `track`'s own test, and whether it has loaded */
  counting() {
    try {
      const ph = this.win.posthog;
      if (!ph || typeof ph.capture !== "function" || ph.has_opted_out_capturing?.() === true) return 0;
      return ph.__loaded ? 2 : 1;
    } catch (e) { return 0; }
  }
  /** Change the key by `change(v)` and send the event it returns: `[name, props]`, `[]` for none, nothing when nothing has changed. A
   *  story shown on request, a key that is gone (cleared in the middle) or refused: nothing is sent, and the story goes on. */
  tell(change) {
    if (this.look) return;
    try {
      const v = this.read(), e = v && change(v); if (!e) return;
      this.write(v);
      if (v.c && e[0]) this.app.track("neural_onboarding_" + e[0], { group: v.g, ...e[1], how: v.how });
    } catch (e) { /* no storage any more */ }
  }
  /** The player has passed step `n`. */
  pass(n) { this.tell((v) => { if (v.d || n <= v.s) return; v.s = n; return ["step", { step: n }]; }); }
  /** The story ends early: `skip` or `failed`. `closed` is no end: the page was left in the middle, and the next one may go on with it. */
  leave(why) {
    this.tell((v) => {
      if (v.d) return;
      const once = v.l; v.l = 1; if (why !== "closed") v.d = 1;
      return once ? [] : ["left", { step: Math.min(v.s + 1, NG_INTRO_STEPS), why }];
    });
  }
  done() { this.tell((v) => { if (v.d) return; v.d = 1; return ["done"]; }); }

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
  /** The story stands (true, once its draw is told), or has given everything back (false, after that). */
  stand(on) {
    if (on === this.standing) return;
    this.standing = on; this.mark();
    if (on) { this.hook(this.win.posthog); this.listen(); return; }
    if (this.hooked) { const { ph, was } = this.hooked; this.hooked = null; try { ph.set_config({ before_send: was }); } catch (e) { /* as above */ } }
  }
  /** A library still on its way calls this when it lands, before it takes the queue, itself as `this` (`window.posthog` is still the queue) */
  listen() {
    if (this.listening || this.counting() !== 1) return; this.listening = true;
    const self = this;
    try { this.win.posthog.push(function () { self.tell((v) => { if (v.c !== 1) return; v.c = 2; return []; }); self.hook(this); }); } catch (e) { /* as above */ }
  }
  hook(ph) {
    if (!this.standing || this.hooked || !ph?.__loaded) return;
    try {
      const was = ph.config.before_send ?? null;   // null, never undefined: the library leaves an undefined setting as it is
      ph.set_config({ before_send: [].concat(was || [], (e) => { if (e?.properties && e.properties.variant !== "neural") e.properties.in_story = true; return e; }) });
      this.hooked = { ph, was };
    } catch (e) { /* as above */ }
  }
}
