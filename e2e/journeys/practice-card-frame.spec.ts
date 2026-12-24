import { expect, test, type Page } from "@playwright/test"
import { barTakes, journey } from "../dsl"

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
 *   4. 1440x900, the keys (FRAME191, v1.401.3): a player who has answered every move and holds none (the last answer a No, due
 *      tomorrow), the first card's deck held until the late swap has replaced the card, then let land: Space answers the card
 *      on the page. (2's player until v1.423.0. A new card's price takes in half its share of the game since then, and for a
 *      player who holds every move a new card adds no win chance, so the priced plan opens the card the first plan opened:
 *      nothing is swapped, and 4 waited for a card whose own deck it held back.)
 *   5 to 9. 1440x900, a first card LATER THAN THE FRAME'S 3 S (v1.424.1; the frame lifts onto the card while its deck is on its
 *      way, 5 and 7, or onto the list while the planner is, 6, 8 and 9): it takes Space as one that comes sooner (5, 6), and it
 *      takes nothing from a player who is writing meanwhile (7, 8, and 9 with a "Guess the moves" card).
 * Read at every change of the drawer from the press (a MutationObserver, after each batch of changes, before the next paint):
 * the sheet's and the bar's boxes (top, left, width, height) within 1 px of the frame's to the end of the read, and no text on
 * screen in them until the first ask is there.
 * FRAME191 (v1.401.3): 2 was red on CI three times on PRs that changed no app code (#529 once, #531 twice). Crossed app x
 * spec, two causes, both on a new player's LATE SWAP (app.src.jsx `_practiceValueLanded`, round 2's M1: the value is priced
 * after the first card is drawn, and the untouched page opens the priced plan's first place, its deck often still on its way):
 *   - TEST TIMING, "no text before the ask, and no wait lifted before it": the text read took every reading up to the poll's
 *     success, so the swap's "Loading 4 cards…", drawn after the first ask with the frame long lifted, read as an early lift
 *     whenever the poll first looked after the swap. It stops at the first ask now, as the claim says. 2's focus is read in
 *     the batch the frame lifts in, and its Space waits for the page to settle (the value priced and taken, the card drawn):
 *     a Space between the swap and its card reached no card.
 *   - AN APP RACE, "Space: the answer", 0 shown: a chunk landing after the swap drew the replaced row again and took its id
 *     back (`_miniReg["s0"]`), so the keys acted on a card off the page. Fixed in the app (the session row's deck callback:
 *     a row out of the document draws nothing); 4 pins it.
 *   Proof, against the built page: a scratch copy of this file (never committed) holding `landed`'s poll until the late
 *   swap, the order CI met: the old read red 8 of 8 there with CI's record ("Other cards / Armbar from Armbar Control …
 *   Loading", the frame lifted), this one green 30 of 30 there with Chromium's CPU slowed 4x (CDP); this file 5 times over
 *   (20 of 20) and 4 alone 10 of 10 at full speed.
 * MUTANTS (v1.400.0; built into the bundle with `npm run dev:neural:app`, this file run against each under the lock; every one
 * red where named, the clean bundle green before and after):
 *   F1 the card sized by its content again (challenge-ui.css: the sheet's `height: min(100%, 452px)` → `max-height: 100%`)
 *      → 1 and 2 at "the card's one size", 3 at "the first ask in the frame's box"
 *   F2 no frame (`openPlanSession`: `frame: surface !== "corridor"` → `frame: false`) → 1, 2 and 3 at "the frame is up at once"
 *   F3 the frame lifted with the card open but its deck not in (`ngMasterCard` without its loading test) → 2 at "no text
 *      before the ask, and no wait lifted before it" (3 of 3 again at v1.401.3, the read stopping at the first ask)
 *   F4 no focus given as the frame lifts (`ngMasterCard`'s `el.focus`) → 1 at "the cloze holds the focus", 2 at "the card
 *      holds the focus", 3 of 3 each at v1.401.3, both read in the batch the frame lifts in (1 read it after the landing
 *      until then, where a later focus could stand in: red 2 of 3 only, #535's reader L1)
 *   T  no 3 s lifter (`openPlanSession`'s `setTimeout`) → 3 at "lifted at 3 s"
 *   S  (v1.401.3) the replaced row's deck drawn again (app.src.jsx, the session row's deck callback without its `isConnected`
 *      test) → 4 at "Space: the answer of the card on the page", 3 of 3, its premise held (the swapped card in the replaced
 *      row's id; #535's reader M1: without it, content could leave S nothing to act on and 4 green). Again on v1.423.0 with 4's
 *      new player: 3 of 3 red at that claim, and 4 green 8 of 8 on this order and 8 of 8 on the one before it
 *   B  (v1.401.3; #535's reader L2) the bar's wait lifted once the planner is in, the sheet's kept (`_paintFrame`) → 1 and 2
 *      at "no text before the ask, and no wait lifted before it", 3 of 3 each; GREEN 6 of 6 under the read before v1.401.3,
 *      which read the sheet's wait only. (A first form, the bar lifted once the session has keys, was red at "the frame is up
 *      at once" under both reads: it has keys at the press already.)
 * NON-KILL (#535's reader, L4): with multiple choice as the answer mode, the replaced row's late `render()` also spent the
 * page's live choices block (app.src.jsx `_mcBlock`). The guard stops that too, but 4 answers in classic mode, so no test here
 * goes red on that half alone.
 * NOT COVERED: a corridor door (it asks for the list: no frame), the planner failing to load (the list, as before), a door that
 * names a place (`openMasterAt`: its card fills the frame by the same lifter as 1's).
 */

type W = any
const PLACES = ["Side Control|Bottom", "Mount|Bottom", "Closed Guard|Bottom"]
const DAY = 20774
const HELD = { "app/gameplan.js": { never: true } }

/** a press where a player presses: the mouse, or a touch tap, at the control's measured centre, which must be the control */
async function press(page: Page, sel: string, what: string, touch: boolean) {
  await barTakes(page)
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

async function boot(page: Page, returning: boolean, movesKnown = false, lastNo = false) {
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
  // test 4's has answered them all and holds none: the last answer a No, due tomorrow, so no move is asked today either
  if (movesKnown) expect(await page.evaluate((no) => {
    const a = (window as W).__neural, d = a._epochDay(), game = a._ratingGame(a._giMode === "nogi" ? "nogi" : "gi")
    if (!game || game.status !== "ok") return -1
    a._practiceSeats(game)
    const at = a._practiceSeatsAt.mseats
    let n = 0
    a.moves = a.moves || {}
    for (const [st, hand] of game.seats) {
      if (!at[st]) continue
      for (const [mv, w] of hand) { if (typeof w !== "number") continue; (a.moves[st] = a.moves[st] || {})[mv] = no ? [d + 1, 2, d - 1, 0] : [d + 30, 30, d - 1, 1]; n++ }
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
    return n
  }, lastNo), "premise: the game's seated moves, answered (a positive count)").toBeGreaterThan(0)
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
    page: drill.hasAttribute("data-practice-page"), busy: sheet.getAttribute("aria-busy"), barBusy: bar.getAttribute("aria-busy"),
    sheet: box(sheet), bar: box(bar), text: sheet.innerText.trim().slice(0, 80), barText: bar.innerText.trim().slice(0, 40),
    ask: !!sheet.querySelector("[data-master-ask]:not([hidden]) :is([data-cloze], [data-mini-deck])"),
    focus: !!document.activeElement?.closest("[data-master-ask]"),
  })
  const w = window as W
  w.__frameLog = []
  w.__frameRead = read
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

/** the first ask on screen, waiting no more: then every reading since the press against the frame's boxes, and the readings
 *  up to the first ask for text and waits. Returns the reading at which the frame lifted with the ask in it */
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
  // UP TO THE FIRST ASK, AS THE CLAIM SAYS (FRAME191, v1.401.3). This read took every reading up to the poll's success, so a
  // new player's late swap (app.src.jsx `_practiceValueLanded`, round 2's M1: the value priced after the first card is drawn,
  // the untouched page opens the priced plan's first place, its deck on its way, "Loading 4 cards…" with the frame long gone)
  // was read as a frame lifted early whenever the poll first looked after it: red on CI three times on PRs with no app change
  // (#529, #531 twice), red 8 of 8 here with the poll held until the swap. The boxes above are still read through the whole log
  const first = log.findIndex((r) => r.ask)
  expect(first, "premise: the first ask was read").toBeGreaterThan(0)
  // the bar's wait read too (#535's reader, L2): a bar lifted before its sheet, the card not in, is a wait lifted early
  const early = log.slice(0, first).filter((r) => !r.ask && (r.busy === null || r.barBusy === null || r.text || r.barText))
  expect(early, "no text before the ask, and no wait lifted before it").toEqual([])
  const lift = log.find((r) => r.ask && r.busy === null && r.barBusy === null)
  expect(lift, "premise: the frame's lift was read").toBeTruthy()
  return lift
}

/** THE FIRST CARD COMES AFTER THE FRAME'S 3 S (v1.424.1): the planner in and every deck held (the frame lifts onto the card, its
 *  deck on the way), or the planner itself held (it lifts onto the list, and the plan then opens the card). `meanwhile`: what
 *  the player does while the frame waits; `moves`: 1's returning player, whose first card is "Guess the moves". Returns, the
 *  frame lifted, what lets the card come */
async function lateCard(page: Page, slow: "deck" | "planner", meanwhile?: () => Promise<void>, moves = false) {
  const j = await (moves ? boot(page, true) : boot(page, false, true, true)), held: (() => void)[] = []
  let open = slow === "planner"
  await page.route(/\/flashcards\/[0-9a-f]{8}\.json/, async (r) => { if (!open) await new Promise<void>((go) => held.push(go)); await r.fallback() })
  await openFramed(page, j, false)
  if (slow === "deck") j.releasePayload("app/gameplan.js")
  if (meanwhile) { await meanwhile(); expect((await now(page)).busy, "premise: done before the frame lifted").toBe("true") }
  await expect.poll(async () => (await now(page)).busy, { timeout: 8_000, message: "the frame lifted at 3 s" }).toBe(null)
  expect(await page.evaluate(() => { const s = (window as W).__neural._session; return { list: !!s.list, card: !!document.querySelector("[data-master-ask]:not([hidden]) [data-mini-deck]") } }),
    slow === "deck" ? "premise: lifted onto the card, its deck not in" : "premise: lifted onto the list").toEqual({ list: slow === "planner", card: false })
  return async () => {
    open = true; held.splice(0).forEach((go) => go())
    if (slow === "planner") j.releasePayload("app/gameplan.js")
    await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return !!(s && s.plan && s.plan.value && s.plan.value.status === "ok") }),
      { timeout: 30_000, message: "the value priced and taken" }).toBe(true)
    await expect.poll(async () => { const r = await now(page); return r.ask && r.busy === null && !/Loading/.test(r.text) }, { timeout: 30_000, message: "the first card drawn" }).toBe(true)
  }
}
const answers = "[data-master-ask] [data-mini-a]:visible"

test.describe("1440x900, mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("1: a returning player: the empty frame at once, then Guess the moves fills it, nothing moving", async ({ page }) => {
    const j = await boot(page, true)
    const f = await openFramed(page, j, false)
    expect(f.sheet[3], "the card's one size at 1440x900").toBe(452)
    j.releasePayload("app/gameplan.js")
    const lift = await landed(page, f, "the Guess the moves card")
    await expect(page.locator("[data-master-ask] [data-cloze]"), "the first ask is the cloze").toBeVisible()
    await expect(page.locator("[data-master-bar] [data-cz-show]"), "answerable: Show").toBeVisible()
    // the cloze's focus could not land on the hidden frame: it is given as the frame lifts, so Space shows, as without one.
    // Read in the batch the frame lifts in (#535's reader, L1: read here only, a later focus could stand in for it, F4 red
    // 2 of 3), then again where Space is pressed
    expect(lift.focus, "the cloze holds the focus").toBe(true)
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-master-ask]")), "and still at Space").toBe(true)
    await barTakes(page); await page.keyboard.press("Space")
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

  test("4: the first card's deck lands after the late swap: the keys act on the card on the page, not on the one it replaced", async ({ page }) => {
    const j = await boot(page, false, true, true)
    // EVERY DECK CHUNK HELD FROM HERE (a page route added after the harness's own runs first, and falls back to it): once the
    // first card is known, every chunk but its own goes on; its own is kept back until the page has swapped it away
    const held = new Map<string, () => void>()
    let open = false, keep = ""
    await page.route(/\/flashcards\/[0-9a-f]{8}\.json/, async (r) => {
      const u = r.request().url()
      if (open && !(keep && u.includes(keep))) return r.fallback()
      await new Promise<void>((go) => held.set(u, go))
      await r.fallback()
    })
    await openFramed(page, j, false)
    j.releasePayload("app/gameplan.js")
    let first: W = null
    await expect.poll(async () => (first = await page.evaluate(() => {
      const a = (window as W).__neural, s = a._session, k = s && s.practice && s.keys.length ? s.keys[s.idx] : null
      const d = k && a.flashcards.decks[k]
      return d && a.deckStatus(k) === "loading" && a._focusRow ? { key: k, rid: a._focusRow, file: "/" + (d.file || a.qhash(k) + ".json") } : null
    })), { timeout: 30_000, message: "the first card open, its deck on its way" }).not.toBeNull()
    keep = first.file; open = true
    for (const [u, go] of [...held]) if (!u.includes(keep)) { held.delete(u); go() }
    // the value priced, the untouched page swaps (`_practiceValueLanded`): every row drawn again, ids from "s0" again
    await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return !!(s && s.plan && s.plan.value && s.plan.value.status === "ok") }),
      { timeout: 30_000, message: "the late swap: the priced plan taken" }).toBe(true)
    // read before the wait for its card: with the same deck first in both plans its chunk is held here, and no card can come
    const next = await page.evaluate(() => { const s = (window as W).__neural._session; return s.keys[s.idx] })
    expect(next, "premise: the swap opened another deck than the first card's").not.toBe(first.key)
    await expect.poll(async () => { const r = await now(page); return r.ask && r.busy === null && r.barBusy === null }, { timeout: 30_000, message: "the swapped card drawn" }).toBe(true)
    // the case S acts on (#535's reader, M1): the swapped card in the replaced row's id. Which row the priced plan opens is
    // content's (`_masterStart` may move it from "s0"), and with no shared id a stale registration takes no key: 4 green on S
    expect(await page.evaluate(() => (window as W).__neural._focusRow), "premise: the swapped card holds the replaced row's id").toBe(first.rid)
    expect(await page.evaluate((k) => (window as W).__neural.deckStatus(k), first.key), "premise: the first card's deck still held after the swap").toBe("loading")
    expect([...held.keys()].filter((u) => u.includes(keep)), "premise: that chunk is the one held").toHaveLength(1)
    for (const [u, go] of [...held]) { held.delete(u); go() }
    await expect.poll(() => page.evaluate((k) => (window as W).__neural.deckStatus(k), first.key), { timeout: 30_000, message: "the first card's deck lands, late" }).toBe("ready")
    await barTakes(page); await page.keyboard.press("Space")
    await expect(page.locator("[data-master-ask] [data-mini-a]:visible"), "Space: the answer of the card on the page").toHaveCount(1)
  })

  for (const [n, slow] of [["5", "deck"], ["6", "planner"]] as const) test(`${n}: a first card later than 3 s (its ${slow} slow): it takes Space as one that comes sooner`, async ({ page }) => {
    const come = await lateCard(page, slow)
    await come()
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-master-ask]")), "the card holds the focus, not the control that opened practice").toBe(true)
    await barTakes(page); await page.keyboard.press("Space")
    await expect(page.locator(answers), "Space: the answer").toHaveCount(1)
    expect(await page.evaluate(() => (window as W).__neural.practiceOpen()), "and practice still open").toBe(true)
  })

  for (const [n, slow, moves] of [["7", "deck", false], ["8", "planner", false], ["9", "planner", true]] as const) test(`${n}: a player who writes meanwhile (the card's ${slow} slow${moves ? ", Guess the moves" : ""}) keeps the focus, and every letter`, async ({ page }) => {
    // the one field a player can write in with practice still open (every control of the page pressed, at 1440 and 390: "/"
    // leaves practice for the search; Settings, the account and the legal pages keep their own focus the same way)
    const field = page.getByRole("textbox", { name: "Feedback" })
    const come = await lateCard(page, slow, async () => {
      await press(page, '[data-last="feedback"]', "Feedback", false)
      await expect(field, "premise: Feedback holds the focus").toBeFocused()
      await page.keyboard.type("The map ")
    }, moves)
    await come()
    await expect(field, "the card that came did not take the focus").toBeFocused()
    await page.keyboard.type("is fast")
    await expect(field, "every letter is in the field").toHaveValue("The map is fast")
    if (moves) await expect(page.locator("[data-cloze] [data-cz-row=ask][data-hid]").first(), "and none of them showed the moves").toBeAttached()
    else await expect(page.locator(answers), "and none of them answered the card").toHaveCount(0)
  })
})

test.describe("390x844, touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test("2: a new player: the empty frame at once, then a new deck's card fills it, nothing moving", async ({ page }) => {
    const j = await boot(page, false, true)
    const f = await openFramed(page, j, true)
    expect(f.sheet[3], "the card's one size on a 390x844 phone").toBe(452)
    j.releasePayload("app/gameplan.js")
    const lift = await landed(page, f, "the first new card")
    await expect(page.locator("[data-master-ask] [data-mini-deck]"), "the first ask is a deck's card").toBeVisible()
    // a card's focus (its opener's, app.src.jsx) could not land on the hidden frame either: given as the frame lifts, read in
    // the same batch of changes as the lift (the page may have moved on by the time a read here would run: below)
    expect(lift.focus, "the card holds the focus").toBe(true)
    // THE PAGE SETTLED BEFORE THE KEYS (FRAME191): a new player's value is priced after the first card, and the untouched page
    // then opens the priced plan's first place (`_practiceValueLanded`), whose deck may still be on its way. A Space pressed in
    // between reached no card (CI, PR #531's second run: "Space: the answer", 0 shown, the swapped card drawn unrevealed). So
    // the value priced and taken, and the ask drawn again with nothing waiting, then the focus and Space on that card
    await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return !!(s && s.plan && s.plan.value && s.plan.value.status === "ok") }),
      { timeout: 30_000, message: "the value priced and taken (the late swap, or a plan priced before it opened)" }).toBe(true)
    await expect.poll(async () => { const r = await now(page); return r.ask && r.busy === null && r.barBusy === null }, { timeout: 30_000, message: "its card drawn" }).toBe(true)
    expect(await page.evaluate(() => !!document.activeElement?.closest("[data-master-ask]")), "the card the page settled on holds the focus").toBe(true)
    await barTakes(page); await page.keyboard.press("Space")
    await expect(page.locator("[data-mini-a]:visible"), "Space: the answer").toHaveCount(1)
  })
})
