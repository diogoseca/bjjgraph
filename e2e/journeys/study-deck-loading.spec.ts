import { expect, test, type Page, type Route } from "@playwright/test"
import { journey } from "../dsl"

/** A FULL STUDY DECK WITH NO CARDS IN HAND SAYS WHICH OF THREE THINGS IS TRUE (GALLERY2, v1.401.1; the gallery's row
 * study-deck-placeholder, SCREENS1's finding 2). `renderDrill` (app.src.jsx) drew "Flashcards for this … are being authored"
 * whenever the deck's cards were not in hand, so a deck opened cold from Mastered told the player its cards were not written
 * yet while they were downloading. Now it reads `deckStatus`, as the mini deck (`_miniDeckEmpty`) always has:
 *   1. on its way ("pending"/"loading"): "Loading N cards…", N the manifest's count, and the card replaces it when the deck
 *      lands, with no reopen (`openStudy` → `hydrateDeck` → `_restudy`);
 *   2. the download failed: "Couldn't load these cards", never "Loading" and never "being authored";
 *   3. no cards to load (a deck the manifest does not list): "being authored", still.
 * Each state carries `data-drill-deck-state` (the status it was drawn from), so the specs read the marker, then the words.
 * Reached by the player's presses (the drawer, the badge, Mastered, the row, all by mouse), the deck's chunk held or
 * failed by the network; 3 opens a deck the manifest does not list by `openStudy`, the one internal call (no row lists one).
 * MUTANTS (v1.401.1; each built into the served bundle, the MDP pin re-hashed, this file run against each under the lock;
 * every one red where named, a neutral control (a sub-line's full stop → "!") green, the clean bundle green before and after,
 * all eight served neural.js distinct):
 *   S1 the status branch skipped (`if (st === "pending" || …)` → `if (false)`) → 1 at "Loading N cards…", 2 at "Couldn't"
 *   S2 a failure read as loading (`failed = st === "failed"` → `failed = false`) → 2 at "Couldn't load these cards"
 *   S3 every deck without cards read as on its way (`const st = this.deckStatus(info.key)` → `const st = "loading"`) → 2 and
 *      3 at "the status it was drawn from"
 *   S4 the count from what has landed (`_deckCardCount(…)` → `(this._cardsOf(…) || []).length`) → 1 at "Loading N cards…"
 *   S5 no repaint when the deck lands (`openStudy` without `.then(() => this._restudy(key))`) → 1 at "the card replaces it",
 *      2 at "the status it was drawn from" (a failure is painted by the same repaint)
 * NOT COVERED: a session's own deck (`studyFromSession`, the same branch and the same repaint), a deck in its retry cooldown
 * (`_deckCooling`: "failed" too, by `d.err`), and an "empty" deck (`n` 0: none ships today, so 3 uses an unlisted one).
 */

type W = any
const CHUNK = /\/flashcards\/(?!_index)[^/?]+\.json(\?.*)?$/
const STATE = ".ng-drill [data-drill-deck-state]"

async function bootReady(page: Page) {
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/")
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length)
  }), { timeout: 60_000, message: "graph and deck manifest in" }).toBe(true)
  return j
}

/** a deck not fetched and not in flight, with at least 3 cards, recall-proven so Mastered lists it and it alone */
const seedCold = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, D = a.flashcards.decks
  const keys = Object.keys(D).filter((k) => a._deckCardCount(D[k]) >= 3 && !a._deckResident(k) && !(a._deckWaits && a._deckWaits[k])).sort()
  const key = keys[0]
  a.rec = { [key]: 3 }; a.prep = { ...(a.prep || {}), [key]: 3 }
  return { key: key as string, fam: (key || "").split("|")[0], n: a._deckCardCount(D[key]) as number, file: a.qhash(key) + ".json", cold: keys.length }
})

/** the drawer › the badge › Mastered › the one row, every press by mouse */
async function openFromMastered(page: Page, j: ReturnType<typeof journey>, fam: string) {
  await j.clickByMouse(".ng-logo", "the drawer icon"); await j.advance(300)
  await j.openAccount("the badge: Settings, Account"); await j.advance(200)   // SIDE2 (v1.409.0): the badge's menu until then
  await j.clickByMouse('[data-settings-group="account"] [data-account="mastered"]', "Mastered: Show them"); await j.advance(300)
  const rows = page.locator('.ng-modal div[style*="cursor: pointer"]')
  await expect(rows, "premise: Mastered lists the one deck seeded").toHaveCount(1)
  await expect(rows, "premise: and it is the cold deck").toContainText(fam)
  await j.clickByMouse('.ng-modal div[style*="cursor: pointer"]', "its row"); await j.advance(300)
}

test.describe("a full study deck with no cards in hand", () => {
  test("1: on its way: 'Loading N cards…', never 'being authored', and the card replaces it when the deck lands", async ({ page }) => {
    const j = await bootReady(page)
    const held: Route[] = []
    await page.route(CHUNK, (route) => { held.push(route) })
    const d = await seedCold(page)
    expect(d.cold, "premise: a cold deck of 3+ cards (a positive count)").toBeGreaterThan(0)
    await openFromMastered(page, j, d.fam)
    await expect(page.locator(STATE), "the no-cards state, drawn once").toHaveCount(1)
    expect(held.some((r) => r.request().url().includes("/flashcards/" + d.file)), `premise: the deck's own chunk (${d.file}) asked for and held`).toBe(true)
    await expect(page.locator(STATE), "the status it was drawn from").toHaveAttribute("data-drill-deck-state", "loading")
    await expect(page.locator(STATE), "Loading N cards…, N the manifest's").toContainText(`Loading ${d.n} cards…`)
    await expect(page.locator(".ng-drill"), "not 'being authored' while it downloads").not.toContainText("being authored")
    await page.unroute(CHUNK)
    for (const r of held.splice(0)) await r.fallback()
    await expect(page.locator(".ng-drill [data-reveal]"), "the card replaces it when the deck lands, with no reopen").toBeVisible({ timeout: 20_000 })
    await expect(page.locator(STATE), "and the wait is gone").toHaveCount(0)
  })

  test("2: the download failed: 'Couldn't load these cards', never 'Loading' and never 'being authored'", async ({ page }) => {
    const j = await bootReady(page)
    let failed = 0
    await page.route(CHUNK, (route) => { failed++; return route.abort("failed") })
    const d = await seedCold(page)
    await openFromMastered(page, j, d.fam)
    await expect.poll(() => failed, { message: "premise: the deck's chunk was asked for and failed" }).toBeGreaterThan(0)
    await expect(page.locator(STATE), "the status it was drawn from").toHaveAttribute("data-drill-deck-state", "failed", { timeout: 15_000 })
    await expect(page.locator(STATE)).toContainText("Couldn’t load these cards")
    await expect(page.locator(".ng-drill"), "not 'Loading'").not.toContainText("Loading")
    await expect(page.locator(".ng-drill"), "not 'being authored'").not.toContainText("being authored")
  })

  test("3: no cards to load: a deck the manifest does not list still says 'being authored'", async ({ page }) => {
    await bootReady(page)
    const key = "No Such Deck|Top"
    expect(await page.evaluate((k) => (window as W).__neural.deckStatus(k), key), "premise: the manifest does not list it").toBe("missing")
    await page.evaluate((k) => (window as W).__neural.openStudy(k), key)
    await expect(page.locator(STATE), "the status it was drawn from").toHaveAttribute("data-drill-deck-state", "missing", { timeout: 15_000 })
    await expect(page.locator(STATE)).toContainText("are being authored")
    await expect(page.locator(".ng-drill"), "not 'Loading'").not.toContainText("Loading")
  })
})
