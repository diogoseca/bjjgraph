// THE BROWSER TAB WEARS THE PLAYER'S BELT (v1.424.0). Bundled into the deferred `app/belt-art.js` (belt-art.src.js exports it on), so
// nothing of it is in the first download but one call: `_paintYou`, the one painter of both avatars, hands over what it has just
// read (`ngBeltAvatarState`). No second reckoning of the belt, nothing stored, nothing sent.
//
// WHO GETS WHICH ICON
//   a guest, a white belt, a page without the app, a browser named below   the served icon, not touched: /favicon.ico IS the
//                                                   white belt (scripts/render_brand_marks.py), so white needs no drawing
//   an account's blue, purple, brown or black       the same mark with that belt, tied with the avatar's own knot
//   not known yet (a session being checked, a record being loaded)   whatever the tab shows: never another icon on the way
//
// NO STRIPES. In a tab the icon is 16 px: the rank bar is two pixels there, and four stripes on it cannot be told from none; at
// 32 px (a dense screen) one to four of them are one pale patch. The colour alone is what an eye can read.
//
// TWO ICON LINKS ARE CHANGED IN PLACE, the first (/favicon.ico) and the largest, which the head names last; each is put back by its
// own two attributes. Measured in the tabs of Chrome 145 and Firefox 140 (24 Dec 2026):
//   - a link added after the served ones is ignored by Chrome, which keeps /favicon.ico;
//   - the served ones set aside by their `rel` cannot be put back in Firefox, which keeps the last icon;
//   - the first alone is not enough in Firefox: it also loads the page's largest icon and puts it on the same tab, so on a slow
//     line, or when Quartz has just replaced the head, the served 256 px picture landed on top of the belt. With its `sizes` kept,
//     the changed one takes that load's place.
// The links between stay as served: a browser that cannot use the drawing goes on to them. A home screen reads none of these.
//
// THE DRAWING IS AN SVG IN THE ADDRESS, never a canvas: a browser that guards against fingerprints hands back a canvas's pixels
// altered. Safari takes neither SVG nor data addresses as icons before 26.0 (WebKit's notes on 26.0 name both as new), so an older
// one is left alone: `GestureEvent` is WebKit's own, `URLPattern` came to it with 26.0. Whether Safari 26 repaints a tab when a
// script changes the link is its own choice (WebKit bug 95979); where it does not, the tab keeps the served icon.
//
// tests/tab_belt.test.mjs holds the rule and the drawing, e2e/journeys/tab-belt.spec.ts the page; both name their mutants.
import { ngBeltArtSVG } from "./belt-art.src.js";

let worn = "", kept = [];   // the address the tab wears ("" the served icons); the links changed, each with its own type and address

/** The mark with the belt `belt` in `color`. `small`: one pixel a CSS pixel, so 16 px in a tab: every line twice as thick, a larger
 *  dot, no rank bar (two dark pixels there read as a cut tail). The light line round the cloth keeps a black knot on a dark tab.
 *  Geometry: the avatar's 48 x 56 box, the 38 px disc at (24, 19), cut to the 46.2 px of its ink; the links are Side Control
 *  Bottom's, by their direction on the map, as in the served icon. */
export function ngTabBeltSVG(belt, color, small) {
  const m = small ? 2 : 1, black = belt === "black", ring = (r, y, rest) => `<circle cx="24" cy="${y}" r="${r}" ${rest}/>`;
  const [defs, art] = ngBeltArtSVG("t").replace(/^.*?<defs>|<\/svg>$/g, "").replaceAll('x="-3.1" width="6.2"', 'x="-3.6" width="7.2"').split("</defs>");
  const rays = (w, o, d) => `<path d="${d.replace(/l/g, "M24 14.4l")}" stroke="#e0e4f8" stroke-width="${w * m}" stroke-opacity="${o}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox=".9 0 46.2 46.2"><style>.st,.hl,.cr${small ? ",.slv" : ""},.sp{display:none}.cl{fill:${color}}.bk{fill-opacity:.2}.slv{fill:${black ? "#b3262d" : "#141418"}}</style><defs>${defs}</defs>` +
    ring(19, 19, 'fill="#1f203a"') + rays(1.5, 0.9, "l-6-12l-13-7") + rays(1.2, 0.6, "l-17 1l4-13l16-3l15 10l-12 19") + ring(small ? 4.6 : 3.3, 14.4, `fill="#f06064" stroke="#ffedf0" stroke-width="${small ? 1.5 : 0.9}"`) +
    ring(small ? 17.7 : 18.3, 19, `fill="none" stroke="#96a4e8" stroke-width="${1.3 * m}"`) + `<use href="#b" stroke="#ced4ea" stroke-linejoin="round" stroke-width="${1.8 * m}"/><g id="b">${art}</g></svg>`;
}

function wear() {
  if (kept.length && !kept[0][0].isConnected) kept = [];   // Quartz replaced the page's head (page to page): its links are as served
  if (!worn) {
    for (const [link, type, href] of kept) { if (type) link.setAttribute("type", type); else link.removeAttribute("type"); link.setAttribute("href", href); }
    kept = []; return;
  }
  if (!kept.length) kept = [...document.querySelectorAll('link[rel="icon"]')].filter((l, i, all) => !i || i === all.length - 1).map((l) => [l, l.getAttribute("type"), l.getAttribute("href")]);
  for (const [link] of kept) { link.setAttribute("type", "image/svg+xml"); link.setAttribute("href", worn); }
}

/** The tab follows the avatars: `app` for who is playing, `w` for what they wear (`ngBeltAvatarState`'s result). */
export function ngTabBelt(app, w) {
  const account = app.user || app._progressLocalOnly;
  if (account ? !app._progressLoaded : app._auth()?.isAuthenticated?.()) return;   // not known yet
  if (window.GestureEvent && !window.URLPattern) return;                            // Safari before 26
  const next = account && w.belt !== "white" ? "data:image/svg+xml," + encodeURIComponent(ngTabBeltSVG(w.belt, w.color, !(devicePixelRatio >= 1.5))) : "";
  if (next === worn) return;
  document.addEventListener("nav", wear);   // once: the same listener again is no second one
  worn = next; wear();
}
