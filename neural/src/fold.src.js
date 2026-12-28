// THE SPACE ABOVE THE MOVES, A TEST OF TWO (v1.432.0): how much of an article's first screen the map takes, and what follows the moves.
// Joined to the app's own file by build.mjs, because the map's first frame is composed for it (`_readerBand`): the group is known before
// anything is drawn, so nothing on the page moves for it. The order under the moves is the reader's (`layoutNow`).
//
// THE TWO GROUPS, equal shares: `today`, and `moves`: the map takes what the row below leaves, the current video peeks out under the moves,
// and the question comes after it.
// THE PICK STANDS HERE AND NOWHERE ELSE, a row for a window over 640 px wide and one for a phone:
//   peek   px of the video over the window's bottom; the map takes the rest (46: its name)
//   ask    the question: "moves" right under the moves, "video" after the video, "off" not shown while it asks
//   video  its width where the article has two columns: "right" the right one, "mid" 640 px in the middle, "full" as wide as the moves
// Another pick is another value here. e2e/journeys/fold.spec.ts reads this table, and plays the values it does not hold as well.
//
// DRAWN ONCE PER DEVICE, and only for a new one whose first page is an article: no key of this site's is stored yet (every one begins with
// "bjj"; the introduction's draw, progress, a setting). The front page draws nobody, a journey and a browser under remote control neither,
// unless they ask (`__NG_FOLD__`). The key `bjj_fold` holds the group's name and nothing else: a plain browser key, never in the saved
// progress, never read for an account. A storage that refuses it draws nobody. `?fold=moves` or `?fold=today` shows a group: it draws,
// keeps and counts nothing.
// INDEPENDENT OF THE INTRODUCTION'S TEST: a draw of its own, and neither asks for the other's group. A story keeps today's page while it
// stands (intro.src.js), and so does a live catch in both groups (`_fold`): its question has a clock and is answered on the first screen.
//
// WHAT IS SENT: neural_fold_drawn {group, how: "auto", loaded}, once, as the first hand of that first page stands (`layoutNow`): an article
// without moves counts nobody. `loaded`: the statistics' library was there; if not, the event waits in the page and is lost when the page
// closes first, which may depend on the group, so only draws with `loaded: true` may be compared. Those carry `$feature/fold` as well: the
// exposure of PostHog's Experiments page (docs/SEO.md).
export const NG_FOLD = { pc: { peek: 46, ask: "video", video: "full" }, phone: { peek: 46, ask: "video", video: "full" } };
export const NG_FOLD_HAND = 256;   // the moves' row (224 px in every window) and the 16 px over and under it

/** This page's group, or nothing: today's page. `_foldNew`: it was drawn just now, and is still to be told. */
export function ngFoldGroup(app, win = window) {
  try {
    const s = win.localStorage, look = /[?&]fold=(\w+)/.exec(win.location.search);
    if (look) return look[1];
    if ((win.__NG_FOLD__ || !(app.isTest() || win.navigator.webdriver)) && /^\/(Positions|Transitions|Submissions)\/./.test(win.location.pathname) && !Object.keys(s).some((k) => /^bjj/.test(k))) {
      s.setItem("bjj_fold", app.rng("fold") < 0.5 ? "today" : "moves"); app._foldNew = s.getItem("bjj_fold");
    }
    return s.getItem("bjj_fold");
  } catch (e) { /* no storage: today's page */ }
}
