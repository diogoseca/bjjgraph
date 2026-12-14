import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/** THE EMPTY CARD FRAME (v1.400.0; U266 a, answered 7 Dec 2026, to the question of what shows in the
 * half second before the first practice card, while the planner works). At once, where the card will be, the card's own sheet
 * and bar (their outline, background and size), with nothing in them, `aria-busy="true"` while they wait; when the first ask
 * lands it fills the frame and NOTHING MOVES (app.src.jsx `_paintFrame`, master-list.src.js `ngMasterCard` and
 * `ngMasterPaint`; the card has one size on a screen, challenge-ui.css). The BUILT page on real content, the planner's chunk
 * (app/gameplan.js) held by the harness from boot and released once the frame is measured:
 *   1. 1440x900, mouse, a returning player (six moves due at each of three places, as practice-card-over.spec.ts seeds them):
 *      the first ask is a "Guess the moves" card;
 *   2. 390x844, touch, a new player who knows the game's moves (no card answered): the first ask is a new deck's card, its
 *      deck fetched after the plan. (Since PLAN2, v1.398.0, U270 a, a new player's day one opens at Standing Position on its
 *      moves, a "Guess the moves" card as 1's: the old premise, run first on the merge of dev v1.399.0, was red at "the first
 *      ask is a deck's card" with "Can you guess these 2 moves from Standing Position Bottom?" in the frame; with standing's
 *      moves alone known, the next place's moves came first. Every seated move marked known, as practice-card-first.spec.ts's
 *      player is (`knowsPlanMoves`, here without the planner, which is held), a deck is asked, so 2 keeps the deck's own
 *      path: F3 and F4 below.)
 *   3. 1440x900: a planner slower than the frame's 3 s gives way to the page it has (the owed cards' list, as before U266: a
 *      list has no bar, so its sheet, the card's size, stands on the foot), and the first card then lands in the frame's box.
 * Read at every change of the drawer from the press to the first ask (a MutationObserver, after each batch of changes, before
 * the next paint): the sheet's and the bar's boxes (top, left, width, height) within 1 px of the frame's, and no text on
 * screen in them until the ask is there.
 * MUTANTS (v1.400.0; built into the bundle with `npm run dev:neural:app`, this file run against each under the lock; every one
 * red where named, the clean bundle green before and after):
 *   F1 the card sized by its content again (challenge-ui.css: the sheet's `height: min(100%, 452px)` → `max-height: 100%`)
 *      → 1 and 2 at "the card's one size", 3 at "the first ask in the frame's box"
 *   F2 no frame (`openPlanSession`: `frame: surface !== "corridor"` → `frame: false`) → 1, 2 and 3 at "the frame is up at once"
 *   F3 the frame lifted with the card open but its deck not in (`ngMasterCard` without its loading test) → 2 at "no text
 *      before the ask, and no wait lifted before it"
 *   F4 no focus given as the frame lifts (`ngMasterCard`'s `el.focus`) → 1 at "the cloze holds the focus", 2 at "the card
 *      holds the focus"
 *   T  no 3 s lifter (`openPlanSession`'s `setTimeout`) → 3 at "lifted at 3 s"
 *   2b. 390x844, touch, the same new player, the first card's deck slower than the frame's 3 s (held by a route until the
 *      lifter has run): the frame gives way at 3 s to the card's own loading state in the same box, and when the deck lands the
 *      card holds the focus and Space shows its answer.
 * STALE SPEC (v1.401.0's fix round, practice-card-frame:191): "no text before the ask, and no wait lifted before it" held only
 * if the first ask landed inside the frame's 3 s, which `openPlanSession`'s lifter does not promise ("past that the page shows
 * what it has"). Under a slow profile (CPU 5x by CDP, every deck chunk 1.5 s late, the spec as it was) it was red 10 of 10 on
 * dev be49ca270's app and on the belt's, at that claim, with "Loading 10 cards…" in the frame's box after the lifter. Restated:
 * the same claim inside the frame's 3 s, each reading timed from the press; what comes after them is 2b's. No assertion dropped.
 * AND AN APP RACE BEHIND IT: a card opened under the frame cannot take its focus (the frame hides it); the lift by the first
 * ask gives it (`ngMasterCard`), but a lift by the 3 s lifter between the card's open and its deck's landing gave none, so a
 * keyboard player's Space did nothing. `_unframe` now gives the focus as the ask's lift does. Mutant F5 (that focus line
 * taken out of `_unframe`) → 2b red at "the card holds the focus".
 * NOT COVERED: a corridor door (it asks for the list: no frame), the planner failing to load (the list, as before), a door that
 * names a place (`openMasterAt`: its card fills the frame by the same lifter as 1's).
 */

type W = any
const PLACES = ["Side Control|Bottom", "Mount|Bottom", "Closed Guard|Bottom"]
const DAY = 20774
const HELD = { "app/gameplan.js": { never: true } }

/** a press where a player presses: the mouse, or a touch tap, at the control's measured centre, which must be the control */
async function press(page: Page, sel: string, what: string, touch: boolean) {
  const at = await page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, sel)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

async function boot(page: Page, returning: boolean, movesKnown = false) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/", { initialState: returning ? { v: 2, explored: PLACES } : undefined, payloads: HELD })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
  if (returning) await page.evaluate((places: string[]) => {
    const a = (window as W).__neural, d = a._epochDay()
    a.moves = a.moves || {}
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, 7, d - 8 - n, 1, 7, 7] })
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
  }, PLACES)
  // test 2's new player knows every move the game seats (answered yesterday, due in 30 days), as `knowsPlanMoves` marks them
  // (dsl.ts) but without the planner, which is held: read off the rating's own game, in the main bundle
  if (movesKnown) expect(await page.evaluate(() => {
    const a = (window as W).__neural, d = a._epochDay(), game = a._ratingGame(a._giMode === "nogi" ? "nogi" : "gi")
    if (!game || game.status !== "ok") return -1
    a._practiceSeats(game)
    const at = a._practiceSeatsAt.mseats
    let n = 0
    a.moves = a.moves || {}
    for (const [st, hand] of game.seats) {
      if (!at[st]) continue
      for (const [mv, w] of hand) { if (typeof w !== "number") continue; (a.moves[st] = a.moves[st] || {})[mv] = [d + 30, 30, d - 1, 1]; n++ }
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
    return n
  }), "premise: the game's seated moves, marked known (a positive count)").toBeGreaterThan(0)
  await page.evaluate(() => (window as W).__neural.setPaused(true))
  expect(await page.evaluate(() => !!(window as W).__neural._gameplanRuntime), "premise: the planner's chunk is held").toBe(false)
  return j
}

/** every change of the drawer from here on, read after each batch: the sheet's and the bar's boxes, whether they wait, what
 *  text they show, and whether the first ask (a cloze or a card) is drawn in the sheet */
const record = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, drill = a.drillRef.current as HTMLElement, sheet = a.drillListRef.current as HTMLElement, bar = a.drillFootRef.current as HTMLElement
  const box = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return [r.top, r.left, r.width, r.height] }
  const read = () => ({
    t: performance.now(),
    page: drill.hasAttribute("data-practice-page"), busy: sheet.getAttribute("aria-busy"), barBusy: bar.getAttribute("aria-busy"),
    sheet: box(sheet), bar: box(bar), text: sheet.innerText.trim().slice(0, 80), barText: bar.innerText.trim().slice(0, 40),
    ask: !!sheet.querySelector("[data-master-ask]:not([hidden]) :is([data-cloze], [data-mini-deck])"),
  })
  const w = window as W
  w.__frameLog = []
  w.__frameRead = read
  // the press's time: its first pointer or touch event (before the app's own handler starts the frame's 3 s)
  w.__frameT0 = null
  for (const ev of ["pointerdown", "touchstart", "mousedown"]) document.addEventListener(ev, () => { w.__frameT0 ??= performance.now() }, { capture: true, once: true })
  new MutationObserver(() => { const r = read(); if (r.page) w.__frameLog.push(r) }).observe(drill, { subtree: true, childList: true, attributes: true, characterData: true })
})
const now = (page: Page) => page.evaluate(() => (window as W).__frameRead())
const near = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 1)

/** open the drawer and press Master the game's row; returns the frame as it stands, measured */
async function openFramed(page: Page, j: ReturnType<typeof journey>, touch: boolean) {
  await press(page, ".ng-logo", "the drawer icon", touch)
  const row = '[data-explore-stats] [data-b="due"]'
  await expect(page.locator(row)).toBeVisible()
  await record(page)
  await press(page, row, "Master the game", touch)
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  const f = await now(page)
  expect([f.busy, f.barBusy], "the frame is up at once: the card's sheet and its bar wait (aria-busy)").toEqual(["true", "true"])
  expect([f.text, f.barText], "with nothing in them").toEqual(["", ""])
  const look = await page.evaluate(() => {
    const a = (window as W).__neural, sheet = a.drillListRef.current as HTMLElement, bar = a.drillFootRef.current as HTMLElement
    const r = sheet.getBoundingClientRect(), cs = getComputedStyle(sheet), bs = getComputedStyle(bar)
    return { bg: cs.backgroundColor, barBg: bs.backgroundColor, border: cs.borderTopWidth + " " + cs.borderTopStyle, radius: cs.borderTopLeftRadius,
      hit: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === sheet, scrolls: sheet.scrollHeight > sheet.clientHeight && cs.overflowY !== "hidden" }
  })
  expect(look, "the card's own outline and background, and nothing drawn in the sheet under its centre").toEqual({ bg: "rgb(11, 13, 24)", barBg: "rgb(11, 13, 24)", border: "1px solid", radius: "14px", hit: true, scrolls: false })
  return f
}

/** the first ask on screen, waiting no more: then every reading since the press against the frame's boxes */
async function landed(page: Page, f: W, what: string) {
  await expect.poll(async () => { const r = await now(page); return r.ask && r.busy === null && r.barBusy === null }, { timeout: 30_000, message: `${what} is on screen and nothing waits` }).toBe(true)
  const c = await now(page)
  expect(near(c.sheet, f.sheet), `the first ask fills the frame: the sheet's box ${JSON.stringify(c.sheet)} is the frame's ${JSON.stringify(f.sheet)}`).toBe(true)
  expect(near(c.bar, f.bar), `and the bar's ${JSON.stringify(c.bar)} the frame's ${JSON.stringify(f.bar)}`).toBe(true)
  expect(c.barText.length, "its bar holds the card's buttons").toBeGreaterThan(0)
  const log: W[] = await page.evaluate(() => (window as W).__frameLog)
  expect(log.length, "premise: the drawer's changes were read").toBeGreaterThan(2)
  const moved = log.filter((r) => !near(r.sheet, f.sheet) || !near(r.bar, f.bar))
  expect(moved, "nothing moved between the frame and the first ask").toEqual([])
  const t0: number | null = await page.evaluate(() => (window as W).__frameT0)
  expect(t0, "premise: the press is timed").not.toBeNull()
  const early = log.filter((r) => !r.ask && (r.busy === null || r.text || r.barText) && r.t - t0! < 3000)
  expect(early, "no text before the ask, and no wait lifted before it, inside the frame's 3 s (the lifter's own bound; past it, 2b)").toEqual([])
  return c
}

test.describe("1440x900, mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("1: a returning player: the empty frame at once, then Guess the moves fills it, nothing moving", async ({ page }) => {
    const j = await boot(page, true)
    const f = await openFramed(page, j, false)
    expect(f.sheet[3], "the card's one size at 1440x900").toBe(452)
    j.releasePayload("app/gameplan.js")
    await landed(page, f, "the Guess the moves card")
    await expect(page.locator("[data-master-ask] [data-cloze]"), "the first ask is the cloze").toBeVisible()
    await expect(page.locator("[data-master-bar] [data-cz-show]"), "answerable: Show").toBeVisible()
    // the cloze's focus could not land on the hidden frame: it is given as the frame lifts, so Space shows, as without one
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-master-ask]")), "the cloze holds the focus").toBe(true)
    await page.keyboard.press("Space")
    await expect(page.locator("[data-cloze] [data-cz-row=ask][data-hid]"), "Space: Show").toHaveCount(0)
  })

  test("3: a planner slower than 3 s: the frame gives way to the list in the same box, and the first card lands in it", async ({ page }) => {
    const j = await boot(page, true)
    const f = await openFramed(page, j, false)
    await page.waitForTimeout(1500)
    expect((await now(page)).busy, "still waiting at 1.5 s").toBe("true")
    await expect.poll(async () => (await now(page)).busy, { timeout: 5_000, message: "lifted at 3 s" }).toBe(null)
    const l = await now(page)
    expect(l.text, "the page it has without the planner: the list, its button").toContain("today's session")
    // the list has no bar (as every list of Master the game: `_masterMode`), so its sheet, the card's size, sits on the foot
    expect([l.sheet[1], l.sheet[2], l.sheet[3], l.bar[3]], "the list: the card's sheet, no bar").toEqual([f.sheet[1], f.sheet[2], f.sheet[3], 0])
    const foot = await page.evaluate(() => document.querySelector(".ng-acctwrap")!.getBoundingClientRect().top)
    expect(Math.abs(l.sheet[0] + l.sheet[3] - foot) <= 1, "standing on the foot (`.ng-acctwrap`)").toBe(true)
    j.releasePayload("app/gameplan.js")
    await expect.poll(async () => { const r = await now(page); return r.ask && r.busy === null }, { timeout: 30_000, message: "the plan lands and opens its first ask" }).toBe(true)
    const c = await now(page)
    expect(near(c.sheet, f.sheet) && near(c.bar, f.bar), "the first ask in the frame's box").toBe(true)
  })
})

test.describe("390x844, touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("2: a new player: the empty frame at once, then a new deck's card fills it, nothing moving", async ({ page }) => {
    const j = await boot(page, false, true)
    const f = await openFramed(page, j, true)
    expect(f.sheet[3], "the card's one size on a 390x844 phone").toBe(452)
    j.releasePayload("app/gameplan.js")
    await landed(page, f, "the first new card")
    await expect(page.locator("[data-master-ask] [data-mini-deck]"), "the first ask is a deck's card").toBeVisible()
    // a card's focus (its opener's, app.src.jsx) could not land on the hidden frame either: given as the frame lifts
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-master-ask]")), "the card holds the focus").toBe(true)
    await page.keyboard.press("Space")
    await expect(page.locator("[data-mini-a]:visible"), "Space: the answer").toHaveCount(1)
  })

  test("2b: the first card's deck slower than the frame's 3 s: the frame gives way to the card's loading state in the same box, and the card that lands holds the focus", async ({ page }) => {
    const j = await boot(page, false, true)
    // every deck chunk asked from here on is held until the lifter has run (the manifest, `_index`, and the belt's live check pass)
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const held: string[] = []
    await page.route(/\/flashcards\/(?!_index|live-)[^/]+\.json(\?.*)?$/, async (r) => { held.push(r.request().url()); await gate; await r.fallback() })
    const f = await openFramed(page, j, true)
    expect(f.sheet[3], "the card's one size on a 390x844 phone").toBe(452)
    j.releasePayload("app/gameplan.js")
    await expect.poll(() => held.length, { message: "premise: the plan landed and its first card's deck was asked for (held)", timeout: 15_000 }).toBeGreaterThan(0)
    await expect.poll(async () => (await now(page)).busy, { timeout: 8_000, message: "the frame gives way" }).toBe(null)
    const at = await page.evaluate(() => performance.now() - (window as W).__frameT0)
    expect(at, "at the lifter's 3 s, not before").toBeGreaterThanOrEqual(3000)
    const l = await now(page)
    const ask = await page.evaluate(() => {
      const q = document.querySelector("[data-master-ask]") as HTMLElement | null
      return { loading: !!q?.querySelector("[data-mini-deck-state=pending],[data-mini-deck-state=loading]"), says: /Loading \d+ cards/.test(q?.innerText || "") }
    })
    expect([l.ask, ask.loading, ask.says], "onto the card's own loading state (\"Loading N cards…\"), its deck still held").toEqual([false, true, true])
    expect(near(l.sheet, f.sheet) && near(l.bar, f.bar), `in the frame's box: the sheet ${JSON.stringify(l.sheet)}, the frame ${JSON.stringify(f.sheet)}`).toBe(true)
    release()
    await expect(page.locator("[data-master-ask] [data-mini-deck]"), "the deck lands: the first ask is its card").toBeVisible({ timeout: 30_000 })
    await expect.poll(async () => (await now(page)).ask, { message: "the card is drawn whole" }).toBe(true)
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-master-ask]")), "the card holds the focus").toBe(true)
    await page.keyboard.press("Space")
    await expect(page.locator("[data-mini-a]:visible"), "Space: the answer").toHaveCount(1)
  })
})
