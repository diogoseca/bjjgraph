// WHERE THE FIGURES LIE (v1.441.0). The ball of the place you stand on can hold a figure, a picture from a store outside this site (figures.src.js). This is the
// part that is there before that file is: one constant, and the one question whether anything is asked for at all. Bundled into place-view.js, which asks it.

/** THE STORE'S ADDRESS, the one constant: a folder, with "/" at its end, whose `manifest.json` names the places that have a figure.
 *  EMPTY: no figure anywhere, figures.js is never fetched, and not one request goes out.
 *  Its host must hold nobody else's files: `?figures=` may name any folder of it (below). */
export const NG_FIGURES = "";

/**
 * The folder the figures of this visit come from, or "". `?figures=<address>` is for trying a store before it is the constant, and for the preview:
 * taken only where the address is on the machine this page itself comes from (the same host name, any port), or on the constant's own origin. A link can be
 * written by anybody, so any other address is refused, as if the word were not there: no foreign page may put its pictures into this map.
 * (Not "localhost" from everywhere: on the live site that is the visitor's own machine, and the browser would ask them about it.)
 */
export function figuresAt(page, store = NG_FIGURES) {
  const folder = (u) => { u = new URL(u); u.search = u.hash = ""; return /^https?:$/.test(u.protocol) ? u.href.replace(/\/*$/, "/") : ""; };
  let own = "";
  try {
    if (store) own = folder(store);
    const here = new URL(page), word = here.searchParams.get("figures"); if (!word) return own;
    const at = new URL(word);
    return at.hostname && at.hostname === here.hostname || own && at.origin === new URL(own).origin ? folder(word) || own : own;
  } catch { return own; }
}
