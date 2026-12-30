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
// in the same page (a sign-in) does not take it in again over a later choice.
//
// THE KEY, `bjj_sections`: a plain browser key, `{w, t}`: the word and its time. Never in the saved progress, where a guest's choice would make
// this browser a returning player's and take the introduction away from it. WHICH KINDS are closed stays where it always was, in the settings
// (`readerSection.<kind>`): nothing stored is rewritten, and one put away in `original` is closed in the two others and the other way about.
// tests/sections_look.test.mjs.
//
// WITH AN ACCOUNT the choice travels as one setting, `articleSections` (the same words, `auto` among them), stamped and merged as every setting is:
// the later of the two, the browser's or the account's, is what one gets, from the next article on. What a GUEST chose goes, with its own time, into
// the first account signed in to in this browser, once that account has been read (`give`), only where it is the later one, and into no second one
// (`o`: it has an owner). tests/sections_account.test.mjs, against a cloud that already holds something.
export const NG_SECTIONS_KEY = "bjj_sections";
export const NG_SECTIONS_SETTING = "articleSections";
export const NG_SECTIONS_LOOKS = ["original", "accordion", "new"];
/** What everybody gets who has not chosen: `today` (the original) or `new`. */
export const NG_SECTIONS_WINNER = "today";

const TAKEN = new WeakSet();
const wordOf = (href) => { const w = /[?&]sections=([^&]*)/.exec(new URL(href).search)?.[1]; return w === "auto" || NG_SECTIONS_LOOKS.includes(w) ? w : ""; };

export class SectionsLook {
  constructor(app, win = window, winner = NG_SECTIONS_WINNER) {
    this.app = app; this.win = win; this.winner = winner;
    try { this.store = win.localStorage; } catch (e) { /* refused: the choice lives as long as the page */ }
    try {
      const url = new URL(win.location.href), here = wordOf(url.href);
      const word = here || !TAKEN.has(win) && wordOf(win.performance.getEntriesByType("navigation")[0].name);
      TAKEN.add(win);
      // (by hand: `searchParams` would write the rest of the query anew)
      if (here) win.history.replaceState(win.history.state, "", url.pathname + url.search.replace(/([?&])sections=[^&]*(&|$)/, (_, lead, more) => more && lead) + url.hash);
      if (word) this.choose(word);
    } catch (e) { /* the page as it is */ }
    this.give();
  }
  read() {
    let v = this.kept;
    try { v = JSON.parse(this.store.getItem(NG_SECTIONS_KEY)) || v; } catch (e) { /* refused or damaged */ }
    return v && typeof v === "object" ? v : {};
  }
  write(v) { this.kept = v; try { this.store.setItem(NG_SECTIONS_KEY, JSON.stringify(v)); } catch (e) { /* as above */ } }
  choose(word) {
    const a = this.app, own = a._authUserId || a._progressLocalOnly ? 1 : 0;
    this.write({ ...this.read(), w: word, t: Date.now(), o: own });
    if (own) a.set(NG_SECTIONS_SETTING, word);
  }
  /** A guest's choice, into the account just read. Called after every pull (app.src.jsx) and as the reader's file comes, which may be later. */
  give() {
    const a = this.app, v = this.read(), at = a._settingsAt || {};
    if (!v.w || v.o || !a._pulled || a._pulledUserId !== a._authUserId) return;
    this.write({ ...v, o: 1 });
    if (at[NG_SECTIONS_SETTING] >= v.t) return;
    a.settings[NG_SECTIONS_SETTING] = v.w; a._settingsAt = { ...at, [NG_SECTIONS_SETTING]: v.t }; a._saveProgress();
  }
  look() {
    const v = this.read(), mine = this.app.get(NG_SECTIONS_SETTING), w = mine && !(v.t > this.app._settingsAt?.[NG_SECTIONS_SETTING]) ? mine : v.w;
    return NG_SECTIONS_LOOKS.includes(w) ? w : this.winner === "new" ? "new" : "original";
  }
}
