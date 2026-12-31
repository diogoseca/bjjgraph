// HOW AN ARTICLE'S SECTIONS CLOSE (v1.438.0): which of three looks this browser gets. Bundled into the reader's later file, never into the first
// download. The looks themselves are the reader's (reader.src.js, reading.css); this module only says which one, and keeps what somebody has chosen.
//
//   original   the ✕ takes a section away; the way back is a message, the index and the dashboard
//   accordion  a section closes to its head, its name with an arrow, and a press on the head opens it again: nothing ever goes
//   new        accordion, and a closed head says in one line what is inside; on a phone the page has a row of its sections' names, and its long
//              tail starts closed for whoever has never closed or opened that kind
//
// CHOSEN BY AN ADDRESS, on any page: `?sections=original|accordion|new`, kept from then on, and `?sections=auto`, which gives the choice back.
// The word is taken in once and leaves the address without an entry of its own. Any other word does nothing. The reader's file can come after a
// roll on the front page has pushed another address: the one this page was opened with is read then, once a page (`TAKEN`), so that a second app
// in the same page (a sign-in) does not take it in again over a later choice. The front page keeps the address it was opened with and has it again
// after Back: a reload there, or a step back to it, does not take in a second time the word this browser took last (`a`). Opened afresh it counts.
// The front page can wait for minutes before it needs the reader's file, and be left before: the app notes an address with a word in it as it starts
// (`NG_SECTIONS_ASKED`, app.src.jsx, not on a reload or a step back), and whichever page has this file first takes it in and away.
//
// THE KEY, `bjj_sections`: a plain browser key: `w` the word, `t` its time, `a` the last word an address brought, `o` an account has it, `g` and `c`
// the test's (all below). Never in the saved progress, where a guest's choice would make
// this browser a returning player's and take the introduction away from it. WHICH KINDS are closed stays where it always was, in the settings
// (`readerSection.<kind>`): nothing stored is rewritten, and one put away in `original` is closed in the two others and the other way about.
// tests/sections_look.test.mjs.
//
// WITH AN ACCOUNT the choice travels as one setting, `articleSections` (the same words, `auto` among them), stamped and merged as every setting is:
// the later of the two, the browser's or the account's, is what one gets, from the next article on. What a GUEST chose goes, with its own time, into
// the first account signed in to in this browser, once that account has been read (`give`), only where it is the later one, and into no second one
// (`o`: it has an owner). An account's own word in the key is no other account's: signed in, one gets one's own or none, whichever is the later, and
// only a guest after it goes on with it. tests/sections_account.test.mjs, against a cloud that already holds something.
//
// THE TEST: two groups, equal shares, `today` (original) and `new`, while `NG_SECTIONS_WINNER` is empty. A group's name there ends it: everybody who has
// not chosen gets that look from then on, and nothing is drawn or counted. Only for a browser where nobody has chosen, `auto` included, nor the
// account that is signed in; the accordion is no group. It has nothing to do with the introduction's own draw (intro-draw.src.js): another key, another
// throw. The key's `g` is thrown when an article is first dressed (or the dashboard's row is opened), before a section is on the page, so its first frame is the right one and
// the next page's the same; a key that cannot be written and read back draws nobody, who gets today's.
//   DRAWN is a browser only once a section is on its screen (`seen`, the reader's `seeSection`), in the look of its group: `c`, whether that could be counted:
//   0 no statistics, 1 handed to a library not loaded yet, whose queue lives in this page alone, 2 taken by the library. Written before the event goes out.
// WHAT IS SENT (docs/SEO.md):
//   neural_sections_drawn   {group, loaded, view, node_type}   once a browser. Only draws with `loaded: true` may be compared (why: intro-draw.src.js);
//                           those say the group once more as `$feature/sections`, the exposure of PostHog's own Experiments page
//   neural_sections_chosen  {to, how, group}   by the `address` or in `settings`; the group is empty for a browser never drawn
//   on every later event    `sections`, the group, and `sections_own: true` once somebody has chosen, here or on another device of the account:
//                           those leave the comparison. Registered with the library, which marks its queue with it too, and again on every
//                           page, since a sign-out clears it. Nothing of a browser whose draw was not counted.
// Browser tests get `today` unless they ask: `window.__NG_SECTIONS__` runs the test on that page, whatever the switch says.
// tests/sections_draw.test.mjs.
export const NG_SECTIONS_KEY = "bjj_sections";
export const NG_SECTIONS_ASKED = "bjj_sections_asked";
export const NG_SECTIONS_SETTING = "articleSections";
export const NG_SECTIONS_LOOKS = ["original", "accordion", "new"];
export const NG_SECTIONS_GROUPS = ["today", "new"];
/** What everybody gets who has not chosen: `today` (the original) or `new`; empty while the test runs. */
export const NG_SECTIONS_WINNER = "today";

const TAKEN = new WeakSet();
const wordOf = (href) => { const w = /^[^#]*[?&]sections=([^&#]*)/.exec(href)?.[1]; return w === "auto" || NG_SECTIONS_LOOKS.includes(w) ? w : ""; };

export class SectionsLook {
  constructor(app, win = window, winner = win.__NG_SECTIONS__ ? "" : NG_SECTIONS_WINNER) {
    this.app = app; this.win = win; this.winner = winner; let asked;
    try { this.store = win.localStorage; asked = wordOf(this.store.getItem(NG_SECTIONS_ASKED)); this.store.removeItem(NG_SECTIONS_ASKED); } catch (e) { /* refused: the choice lives as long as the page */ }
    try {
      const url = new URL(win.location.href), here = wordOf(url.href);
      const nav = win.performance.getEntriesByType("navigation")[0], word = here || asked || !TAKEN.has(win) && wordOf(nav.name);
      TAKEN.add(win);
      // (by hand: `searchParams` would write the rest of the query anew)
      if (here) win.history.replaceState(win.history.state, "", url.pathname + url.search.replace(/([?&])sections=[^&]*(&|$)/, (_, lead, more) => more && lead) + url.hash);
      if (word && (asked || nav?.type === "navigate" || this.read().a !== word)) this.choose(word, "address");
    } catch (e) { /* the page as it is */ }
    this.give();
  }
  read() {
    let v = this.kept;
    try { v = JSON.parse(this.store.getItem(NG_SECTIONS_KEY)) || v; } catch (e) { /* refused or damaged */ }
    return v && typeof v === "object" ? v : {};
  }
  /** True when it was kept. */
  write(v) { this.kept = v; try { const s = JSON.stringify(v); this.store.setItem(NG_SECTIONS_KEY, s); return this.store.getItem(NG_SECTIONS_KEY) === s; } catch (e) { return false; } }
  choose(word, how) {
    const a = this.app, own = +this.own();
    const v = { ...this.read(), w: word, t: Date.now(), o: own, ...(how === "address" && { a: word }) }; this.write(v);
    if (own) a.set(NG_SECTIONS_SETTING, word);
    this.carry(v); a.track("neural_sections_chosen", { to: word, how, group: v.c == null ? "" : v.g });
  }
  /** A guest's choice, into the account just read. Called after every pull (app.src.jsx) and as the reader's file comes, which may be later. */
  give() {
    const a = this.app, v = this.read(), at = a._settingsAt || {}; this.carry(v);
    if (!v.w || v.o || !a._pulled || a._pulledUserId !== a._authUserId) return;
    this.write({ ...v, o: 1 });
    if (at[NG_SECTIONS_SETTING] >= v.t) return;
    a.settings[NG_SECTIONS_SETTING] = v.w; a._settingsAt = { ...at, [NG_SECTIONS_SETTING]: v.t }; a._saveProgress();
  }
  /** The progress on this page is an account's (known from its first moment, before the sign-in has answered). */
  own() { return this.app._progressOwner?.kind === "account"; }
  look() {
    let v = this.read(); const mine = this.app.get(NG_SECTIONS_SETTING), w = v.o && this.own() || mine && !(v.t > this.app._settingsAt?.[NG_SECTIONS_SETTING]) ? mine : v.w;
    if (NG_SECTIONS_LOOKS.includes(w)) return w;
    if (!this.winner && !w && !v.w && !NG_SECTIONS_GROUPS.includes(v.g) && (this.win.__NG_SECTIONS__ || !(this.app.isTest() || this.win.navigator.webdriver))) {
      v = { ...v, g: NG_SECTIONS_GROUPS[Math.floor(this.app.rng("sections") * 2)] }; if (!this.write(v)) v = {};
    }
    return (this.winner || v.g) === "new" ? "new" : "original";
  }
  /** A section is on the screen, in the look `shown`, on a page of this kind: the draw, once a browser. */
  async seen(shown, type) {
    const take = () => {
      const v = this.read(), view = this.win.innerWidth <= 640 ? "phone" : "wide";
      if (this.winner || v.c != null || v.w || this.app.get(NG_SECTIONS_SETTING) || shown !== { today: "original", new: "new" }[v.g]) return;
      v.c = this.counting(); if (!this.write(v) || !v.c) return;
      this.queued = v.c === 1;
      // not through `track`, which has no options to hand on
      try { this.win.posthog.capture("neural_sections_drawn", { variant: "neural", app_version: this.win.NG_APP_VERSION, group: v.g, loaded: !this.queued, view, node_type: type, ...(!this.queued && { "$feature/sections": v.g }) }, { send_instantly: true }); } catch (e) { /* the statistics never break the app */ }
      this.carry(v);
      if (this.queued) try { this.win.posthog.push(() => { const n = this.read(); if (n.c === 1) this.write({ ...n, c: 2 }); }); } catch (e) { /* as above */ }
    };
    // two tabs draw once: the second finds what the first one wrote. A browser with no locks has the re-read alone
    const locks = this.win.navigator.locks; let ran; if (!locks?.request) return take();
    try { await locks.request(NG_SECTIONS_KEY, () => { ran = 1; take(); }); } catch (e) { if (!ran) take(); }
  }
  /** 0 nothing to hand an event to, 1 a queue, 2 the library itself */
  counting() { try { const p = this.win.posthog; return !p || typeof p.capture !== "function" || p.has_opted_out_capturing?.() === true ? 0 : p.__loaded ? 2 : 1; } catch (e) { return 0; } }
  /** What every later event says of this browser. */
  carry(v) {
    if (this.winner || !(v.c === 2 || v.c === 1 && this.queued)) return;
    try { this.win.posthog.register({ sections: v.g, ...((v.w || this.app.get(NG_SECTIONS_SETTING)) && { sections_own: true }) }); } catch (e) { /* as above */ }
  }
}
/** The one of this page, made by whoever needs it first: the reader as it is installed, or the dashboard before there is one. */
export const sectionsLook = (app) => app._sectionsLook ||= new SectionsLook(app);
