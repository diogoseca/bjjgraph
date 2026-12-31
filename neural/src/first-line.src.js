// THE LINE ABOVE THE CARDS (v1.434.0): "You are on top. Tap a move to play it." FOR WHOM IT IS, ITS WORDS, AND HOW FAR IT REACHES OVER THE MAP, said once for the
// two files that ask (v1.439.0): the reader writes it and says where (reader.src.js), and the framing of a place knows of it before it stands
// (place-view.src.js), for nothing on the map moves when it comes, nor when it goes.
// Where both stand nobody is on top. The data has a top and a bottom for every place and no mark for these, so they are told by name.
const UPRIGHT = /^standing (?!guard)|clinch/i;
const accountHere = () => { try { return /owner:account:/.test(Object.keys(localStorage)); } catch (e) { return false; } };
/** What it says at place `n`, held as `role`; nothing to whoever is no newcomer.
 *  FOR WHOM: a device nobody has played a move on. The saved progress tells it, `tut.done`: `commit` (its twin is the challenge
 *  `white.commit`, "Execute a move") is written by the press itself, from a place or a submission, and `escape` by an escape; neither is ever
 *  trimmed. The exchange ledger (`flow`) would not do: it knows no move played from a submission's page and forgets after 180 days.
 *  Somebody who has signed out has played in the account's copy, so a device that holds one is nobody new. No key of its own.
 *  On a page opened on purpose (`_readerIntent`), not in a roll: any play ends that (`beginPlay`), and the one the front page begins never had it. */
export const firstLine = (app, n, role) => {
  const done = app.tut?.done || {};
  return !app._readerIntent || done.commit || done.escape || accountHere() ? "" : (n.ty !== "positions" || UPRIGHT.test(n.t) ? "" : role === "bottom" ? "You are on the bottom. " : "You are on top. ")
    + (globalThis.matchMedia?.("(hover: none)").matches ? "Tap" : "Click") + " a move to play it.";
};
/** The px between the end of the map's share and the line's foot: 16 to the row of cards, and 10 into its box (`placeHand`, reader.src.js). A row of it is 22 (reading.css), so
 *  one row stands under the map's share, and a second reaches 18 px over it. */
const FOOT = 26, ROW = 22;
/** ...so many px over the map's share, asked before it stands. The page's own letters are not there yet at the first place: 7.1 to 7.3 px each at 600 16px, and 0.16 between
 *  (measured: 343.2 px on the bottom, 283.1 on top, so one row at 375, and on top at 320 as well).
 *  Those of the moment may be the ones that stay (a page whose font does not come), so the wider of the two counts. */
export const firstLineOver = (app, n, role, ctx) => {
  const say = firstLine(app, n, role); if (!say) return 0;
  ctx.font = "600 16px 'Plus Jakarta Sans', sans-serif";
  return Math.max(0, Math.ceil((Math.max(ctx.measureText(say).width, 7.27 * say.length) + 0.16 * say.length) / (app.W - 30)) * ROW - FOOT);
};
