// WHO THE INTRODUCTION IS FETCHED FOR (v1.427.0): the one part of it that is in the first download (build.mjs joins this file to the
// app's own). The app asks it at its start, on the front page, before the graph is fetched. The answer yes fetches app/intro.js beside
// the graph, and the opening does not choose its first place before that file has said whether a story begins there (`_introHold`):
// a newcomer sees the story's own place first, and no other hand before it. On any other page the reader asks (`installReader`).
export const NG_INTRO_KEY = "bjj_onboarding";

/** Is there anything for the introduction to do on this page, so that its file is worth fetching? A group named in the address, a story not
 *  over yet, or a device never drawn that nobody has played on. A device drawn and through with it fetches nothing more. Never in a
 *  journey, nor in any browser under remote control (`webdriver`: the suites that run the app without its test mode, a monitor), unless
 *  it asks: nobody's device is drawn, and what those look at stays the same on every run. */
export function ngIntroWanted(app, win = window) {
  try {
    return /[?&]onboarding=/.test(win.location.search)
      || (win.__NG_INTRO__ || !(app.isTest() || win.navigator.webdriver))
      && /"d":0/.test(win.localStorage.getItem(NG_INTRO_KEY) ?? (app._returningVisitor() || '"d":0'));   // (no key: a newcomer's is as good as open)
  } catch (e) { return false; }
}
