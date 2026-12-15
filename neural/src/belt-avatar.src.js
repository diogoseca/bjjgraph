// THE PLAYER AND THE BELT HE WEARS (v1.401.0; the owner's design lab "medal", 3-4 Dec 2026: #10, #11, #13, #26, #30, #89, #37)
// — pure and stateless, like belt.src.js and rating.src.js: concatenated into the bundle by neural/build/build.mjs (exports
// stripped), imported as a module by tests/belt_avatar.test.mjs. Nothing here reads the DOM, storage or the app: the app hands
// in what it already knows (the worn level, the rating row) and paints what comes back.
//
// ONE AVATAR, TWO PLACES. The sidebar's last row (the badge, `.ngAcctChip`) and the map's bottom-left player
// (`[data-map-you]`) carry the SAME markup (the template's `<span class="ng-you-av">` with its disc) and are painted by the
// same app method (`_paintYou`), so they can never show two belts.
//
// THIS FILE IS THE EAGER HALF (v1.401.0, the owner's U264 a, "trim to fit"): what the avatar WEARS, written on the first frame
// as attributes (`data-belt`, `data-stripes`, `--belt`, the label, the black belt's number). The DRAWING (the knot, one line,
// `NG_BELT_KNOT`) and the slab's PACE are the deferred half, belt-art.src.js (`app/belt-art.js`), fetched after the first
// hand: the disc shows first and the belt a moment later, drawn from these attributes, so never a wrong belt or stripe count.

/**
 * WHAT AN AVATAR WEARS: the drawer row's own reading of the belt (`ngRatingRow(beltWorn().level, reading)`), so the
 * avatars and Master the game's belt row can never disagree.
 *   row      `ngRatingRow`'s result (its `level` is always there; its `number` only when the reading is final, "ok")
 *   ids      the belt ids, bottom to top (NG_BELT_IDS); colors  id -> CSS colour (NG_BELT_ROW_COLORS)
 * Returns {belt, stripes, color, tag, label}. Black wears no stripes and its tag is the number (empty until there is
 * one); every other belt wears 0-4 stripes and no tag. No stripe is drawn that the level does not hold.
 */
// NOTE (v1.401.0, the independent reader's L3; no change): belt and stripes are re-derived here from `row.level` (L >= 20,
// floor(L/5), L%5) instead of read from the row; the other two places and the named fix are at app.src.jsx `_paintGoal`.
export function ngBeltAvatarState(row, ids, colors) {
  const L = row && Number.isInteger(row.level) ? Math.max(0, Math.min(20, row.level)) : 0;
  const black = L >= 20, id = ids[black ? 4 : Math.floor(L / 5)], stripes = black ? 0 : L % 5;
  const number = row && row.state === "ok" && Number.isFinite(row.number) ? row.number : null;
  const name = id.charAt(0).toUpperCase() + id.slice(1) + " belt";
  return { belt: id, stripes, color: colors[id], tag: black && number != null ? String(number) : "",
    label: name + (black ? (number != null ? ", rating " + number : "") : ", " + stripes + (stripes === 1 ? " stripe" : " stripes")) };
}
