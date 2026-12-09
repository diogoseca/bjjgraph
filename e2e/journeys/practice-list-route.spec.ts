import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** THE CARD'S OWN TITLE UNFOLDS THE LIST (v1.400.0, route 4: MEDAL-LAB's recommendation, from the routes critic's "missed
 * route"; Cobbler, 9 Dec 2026: "do not decide it and do not wait for it: build the route you recommend"). Since the owner's lab
 * #43 the open card had no way to its list ("Compare practice choices", Session details, the places, More new cards, Belt
 * lessons) until the day's goal was met. Now the open place's row, the card's header (#55), is the card's disclosure: a quiet
 * ⌄ after the place's name in the bar's ink (#8f98b5), no border, `aria-expanded="false"`, named "<place>, <side>: show the list";
 * its press (mouse, touch, ⏎ or Space) is `_masterList`: the card folds back into the list it came from, that row in place,
 * the session and every answer kept (a shown card stays ungraded and owed, the day's count does not move), and the focus is
 * on the list's Start/Continue. A "Guess the moves" card hides the header (#78): its place line carries the same ⌄. A card no
 * place row heads (a deck More new cards opened, a loose card) is headed by its deck's own open row, its › already turned
 * down: that row is its title (plan-start-standing.spec.ts's "after 100 decks" presses More ten times, each time reaching it
 * through the open card's title, whichever of the three it is: red there on the merge before this row was a title). The bar
 * stays exactly ‹ Show › (#43 and its pins), the one-press fold holds (U262 a, #38/#71). ALSO: the dimmed sidebar is `inert`
 * while practising (it took no pointer but its 12 controls stayed Tab stops); its press still lands on the drawer and folds.
 * Presses from the open card: 1 to the list, then Session details & queue and Refresh plan: 3 to "Compare practice choices"
 * ("Why these decks?" is skipped: Refresh plan is drawn once the details open).
 * The BUILT page, the seeded player of practice-card-first.spec.ts (tests/_practice_order_fixture.mjs) for a card, and
 * practice-card-over.spec.ts's (six moves due at three places) for a "Guess the moves" card; pressed at measured points: the
 * mouse at 1440x900, touch taps at 390x631 (a short phone) and 390x844, the keyboard at 1440x900 and 390x844.
 * RED BEFORE: all 9 run on the merged build without the route (v1.400.0's merge of dev v1.399.0, 9 Dec 2026), each red at the
 * route's own first claim, every premise before it green: the three "unfolds" at "a disclosure, folded" (no aria-expanded);
 * the three "left by its title" at the title's press ("the point under the press is the control", a <div> under it: the
 * header took no pointer); both keyboard tests at "the next Tab stop after the ✕ is the card's title" (the dimmed sidebar's
 * controls came first); the Guess the moves card at its ⌄'s aria-expanded (no ⌄).
 * MUTANTS (built into the bundle, each run alone after a green control, the served bundle proven by sha256): R4-M1 the
 * title's press taken away (`ngMasterUnfold` returns at once) → all 9 at "the list shows"; R4-M2 `inert` dropped (`ngCardFlag`
 * leaves the sidebar as it is) → both "keyboard…" at "the next Tab stop after the ✕"; R4-M3 the focus not moved (no `focus()`
 * after `_masterList`) → the three "unfolds", both "keyboard…" and the ⌄ at "the focus is on Start/Continue" (6 of 9, 9 Dec).
 * NOT COVERED: the address on the list stays the last card's place (#48's `ngCardPage`; the routes critic's note, shared by
 * every route); a Belt-lessons shelf card's header (it is the same row, `data-master-card="shelf"`).
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")
const TITLE = "[data-master-card] [data-master-row][data-on]"

/** a press at the control's measured centre, which must be the control under the point (as practice-card-first.spec.ts) */
async function press(page: Page, selector: string, what: string, touch: boolean) {
  await page.locator(selector).first().scrollIntoViewIfNeeded()
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: "off screen", x, y }
    const top = document.elementFromPoint(x, y)
    let alpha = 1
    for (let n: HTMLElement | null = el; n; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity)
    if (alpha < 0.5) return { ok: false, why: "effective opacity " + alpha.toFixed(2), x, y }
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

/** the fixture player (owed cards at 8 positions) who knows the plan's moves, so the first ask is a card */
async function cards(page: Page) {
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
  const fx = orderFixture(SERVED)
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page, { answerMode: "classic" } as const)
  await j.boot("/", { initialState: { ...fx.blob, explored: [...fx.heavy, ...fx.light] } })
  await ready(page)
  for (let i = 0; i < 12 && (await page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  await j.advance(2000)
  await page.evaluate(() => (window as W).__neural.setPaused(true))
  await j.knowsPlanMoves()
  return j
}
/** practice-card-over.spec.ts's player: six moves due at three places, so the first ask is a "Guess the moves" card */
async function moves(page: Page) {
  const PLACES = ["Side Control|Bottom", "Mount|Bottom", "Closed Guard|Bottom"]
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, 20774)
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/", { initialState: { v: 2, explored: PLACES } })
  await ready(page)
  await page.evaluate((places: string[]) => {
    const a = (window as W).__neural, d = a._epochDay()
    a.moves = a.moves || {}
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, 7, d - 8 - n, 1, 7, 7] })
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
    a.setPaused(true)
  }, PLACES)
  return j
}
const ready = (page: Page) => expect.poll(() => page.evaluate(() => {
  const a = (window as W).__neural
  return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
}), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)

/** the drawer, then Master the game's row; returns once a card is open (its bar in the foot) and the plan has settled */
async function open(page: Page, j: ReturnType<typeof journey>, touch: boolean, cloze = false) {
  await press(page, ".ng-logo", "open the drawer", touch)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await expect(page.locator(cloze ? "[data-master-ask] [data-cloze]" : "[data-master-dock]"), "a card is open with no further press").toBeVisible({ timeout: 30_000 })
  await j.planSettled()
  await expect(page.locator(cloze ? "[data-master-ask] [data-cloze]" : "[data-master-dock]")).toBeVisible({ timeout: 30_000 })
  await page.evaluate(() => { (window as W).__routeS = (window as W).__neural._session })
}
/** the session and the day as the player left them: the same session, its decks, today's count, the cards' and moves' records */
const kept = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session
  return { same: s === (window as W).__routeS, keys: s ? s.keys.join(",") : "", done: a.practiceToday().done, srs: JSON.stringify(a.srs || {}), moves: JSON.stringify(a.moves || {}) }
})
/** what the title says and draws: its name, its state, its ⌄ (the pseudo-element) and the bar under the card */
const title = (page: Page) => page.evaluate((sel) => {
  const el = document.querySelector(sel) as HTMLElement | null, body = el && el.querySelector(".ng-mbody"), name = el && el.querySelector(".ng-mname")
  const after = body ? getComputedStyle(body, "::after") : null
  const bar = [...document.querySelectorAll("[data-master-bar] > button")].filter((b) => (b as HTMLElement).offsetParent !== null)
  return { seat: el ? el.getAttribute("data-master-row") : null, label: el && el.getAttribute("aria-label"), expanded: el && el.getAttribute("aria-expanded"),
    glyph: after ? after.content : "", ink: after ? after.color : "", border: el ? getComputedStyle(el).borderTopStyle : "",
    afterName: !!(name && body && name.getBoundingClientRect().right <= body.getBoundingClientRect().right - 10),
    bar: bar.map((b) => (b.classList.contains("mp") ? "‹" : b.classList.contains("mn") ? "›" : "action")), list: document.querySelectorAll("[data-master-list]").length }
}, TITLE)
/** the list as the press leaves it: shown, the place's row in it, and where the focus is */
const listed = (page: Page, seat: string) => page.evaluate((k) => {
  const a = (window as W).__neural, s = a._session, row = document.querySelector(`[data-master-row="${CSS.escape(k)}"]`) as HTMLElement | null
  const f = document.activeElement as HTMLElement | null
  return { list: !!(s && s.list), belts: !!(document.querySelector("[data-master-belts]") as HTMLElement | null)?.offsetParent, row: !!row && row.offsetParent !== null && row.getBoundingClientRect().height > 0,
    focus: f ? (f.matches("[data-master-start]") ? "start" : f.tagName.toLowerCase() + "." + f.className) : "none", card: document.querySelectorAll("[data-master-card]").length }
}, seat)

for (const v of [{ w: 1440, h: 900, touch: false }, { w: 390, h: 631, touch: true }, { w: 390, h: 844, touch: true }]) {
  test.describe(`${v.w}x${v.h}, ${v.touch ? "touch" : "mouse"}`, () => {
    test.use(v.touch ? { viewport: { width: v.w, height: v.h }, hasTouch: true, isMobile: true } : { viewport: { width: v.w, height: v.h } })

    test(`the card's title unfolds the list in one press, the session kept; Compare in 3 (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page)
      await open(page, j, v.touch)
      const t = await title(page)
      expect(t.seat, "premise: the open place's row heads the card").not.toBeNull()
      expect(t.expanded, "a disclosure, folded").toBe("false")
      expect(t.label, "named for its press").toMatch(/^[^:]+: show the list$/)
      expect(t.glyph, "a ⌄ is drawn after the name").toBe('"›"')
      expect(t.ink, "in the bar's ink (#8f98b5)").toBe("rgb(143, 152, 181)")
      expect(t.border, "no border").toBe("none")
      expect(t.afterName, "the ⌄ stands after the place's name, inside the title").toBe(true)
      expect(t.bar, "the bar stays exactly ‹ Show › (#43)").toEqual(["‹", "action", "›"])
      expect(t.list, "no list button (#43)").toBe(0)
      const before = await kept(page)
      await press(page, TITLE, "the card's title", v.touch)
      await expect.poll(async () => (await listed(page, t.seat!)).list, { message: "the list shows" }).toBe(true)
      const l = await listed(page, t.seat!)
      expect(l.card, "the card folded back into the list").toBe(0)
      expect(l.belts, "the list's own rows are on screen (Belt lessons)").toBe(true)
      expect(l.row, "the place's row is in the list, in place").toBe(true)
      expect(l.focus, "the focus is on Start/Continue").toBe("start")
      expect(await kept(page), "the session, its decks, the day's count and every record kept").toEqual(before)
      // 1 press to the list; then 2 more to "Compare practice choices"
      await press(page, "[data-practice-details] > summary", "Session details & queue", v.touch)
      await expect(page.locator("[data-practice-details]")).toHaveAttribute("open", "")
      await press(page, "[data-gameplan-refresh]", "Refresh plan", v.touch)
      await expect(page.locator("[data-game-study-controls]"), "Compare practice choices, in 3 presses from the card").toHaveCount(1, { timeout: 30_000 })
    })

    test(`a shown card left by its title stays ungraded and owed; the fold is still one press (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page)
      await open(page, j, v.touch)
      const t = await title(page)
      const reveal = "[data-master-bar] .mr:not([disabled])"
      if (await page.locator(reveal).count()) {
        await press(page, reveal, "Show", v.touch)
        await j.advance(300)
      }
      const before = await kept(page)
      await press(page, TITLE, "the card's title", v.touch)
      await expect.poll(async () => (await listed(page, t.seat!)).list, { message: "the list shows" }).toBe(true)
      expect(await kept(page), "nothing graded, the day's count unchanged").toEqual(before)
      // back to a card from the list's own button, then the one-press fold (U262 a, #38/#71): the dimmed sidebar's press
      await press(page, "[data-master-start]", "Start/Continue", v.touch)
      await expect(page.locator("[data-master-dock]"), "a card again").toBeVisible({ timeout: 10_000 })
      // a point of the dimmed part between the drawer's head and the card's sheet
      const gap = await page.evaluate(() => ({ head: (document.querySelector(".ng-drawer-head") as HTMLElement).getBoundingClientRect().bottom, card: (document.querySelector(".ng-pane-drillhead + div") as HTMLElement).getBoundingClientRect().top }))
      expect(gap.card - gap.head, "premise: the dimmed part shows between the head and the card").toBeGreaterThan(20)
      const y = Math.round((gap.head + gap.card) / 2)
      expect(await page.evaluate((yy) => (document.elementFromPoint(60, yy) as HTMLElement).className, y), "the dimmed (inert) part under the pointer is the drawer itself").toContain("ng-drill")
      if (v.touch) await page.touchscreen.tap(60, y); else await page.mouse.click(60, y)
      await expect(page.locator("[data-practice-page]"), "one press folds the card").toHaveCount(0)
    })
  })
}

for (const v of [{ w: 1440, h: 900, key: "Enter" }, { w: 390, h: 844, key: "Space" }]) {
  test.describe(`keyboard ${v.w}x${v.h}`, () => {
    test.use({ viewport: { width: v.w, height: v.h } })

    test(`keyboard: Shift+Tab from the card is its title, ${v.key} lists; the sidebar behind is out of the Tab order (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page)
      await open(page, j, false)
      const t = await title(page)
      // the dimmed sidebar is inert: from the ✕, the next stop is the card's title (no dimmed search, rows or "Master the game")
      await page.locator(".ng-explorer-close").focus()
      await page.keyboard.press("Tab")
      expect(await page.evaluate((sel) => document.activeElement === document.querySelector(sel), TITLE), "the next Tab stop after the ✕ is the card's title").toBe(true)
      const inert = await page.evaluate(() => [".ng-explorer-tools", ".ng-learning-list"].map((s) => (document.querySelector(s) as HTMLElement).inert))
      expect(inert, "the dimmed sidebar is inert while practising").toEqual([true, true])
      // the card's own focus (the deck box its opener focuses), then Shift+Tab: its title, the stop before the card (a deck
      // row that is not the place's own, a lesson's, would stand between them: counted, and said)
      await page.evaluate(() => { const a = (window as W).__neural, el = a._openMini && a._openMini.el; if (el) el.focus() })
      let back = 0
      for (; back < 3; ) {
        await page.keyboard.press("Shift+Tab"); back++
        if (await page.evaluate((sel) => document.activeElement === document.querySelector(sel), TITLE)) break
      }
      test.info().annotations.push({ type: "shift-tabs", description: String(back) })
      expect(await page.evaluate((sel) => document.activeElement === document.querySelector(sel), TITLE), "Shift+Tab from the card reaches its title").toBe(true)
      expect(back, "one Shift+Tab: the title is the stop before the card").toBe(1)
      const before = await kept(page)
      await page.keyboard.press(v.key)
      await expect.poll(async () => (await listed(page, t.seat!)).list, { message: "the list shows" }).toBe(true)
      expect((await listed(page, t.seat!)).focus, "the focus is on Start/Continue").toBe("start")
      expect(await kept(page), "the session and the day's count kept").toEqual(before)
      // the list's way back to a card is its focused button: ⏎ opens one, and the sidebar is still inert under it
      await page.keyboard.press("Enter")
      await expect(page.locator("[data-master-dock]"), "⏎ on Start/Continue opens a card").toBeVisible({ timeout: 10_000 })
      // the fold (the head's own press, by the keyboard) gives the sidebar back: no longer inert
      await page.locator(".ng-drawer-brand").focus()
      await page.keyboard.press("Enter")
      await expect(page.locator("[data-practice-page]"), "the head folds the card").toHaveCount(0)
      expect(await page.evaluate(() => (document.querySelector(".ng-learning-list") as HTMLElement).inert), "the sidebar is live again once the card folds").toBe(false)
    })
  })
}

test.describe("a Guess the moves card", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("its place line carries the same ⌄: the press lists, the moves ungraded, the focus on Start/Continue", async ({ page }) => {
    const j = await moves(page)
    await open(page, j, false, true)
    const seat = await page.evaluate(() => (window as W).__neural._session.czOpen as string)
    const u = "[data-cloze] [data-master-unfold]"
    const at = await page.evaluate((sel) => {
      const b = document.querySelector(sel) as HTMLElement | null, after = b ? getComputedStyle(b, "::after") : null
      return { label: b && b.getAttribute("aria-label"), expanded: b && b.getAttribute("aria-expanded"), glyph: after ? after.content : "", ink: b ? getComputedStyle(b).color : "",
        where: (document.querySelector("[data-cloze] .mx-where") as HTMLElement).textContent, header: !!(document.querySelector("[data-master-row][data-on]") as HTMLElement | null)?.offsetParent }
    }, u)
    expect(at.header, "premise: the header is hidden on a Guess the moves card (#78)").toBe(false)
    expect(at.expanded).toBe("false")
    expect(at.label, "named for its press").toMatch(/: show the list$/)
    expect(at.glyph, "the same ⌄").toBe('"›"')
    expect(at.ink, "in the bar's ink").toBe("rgb(143, 152, 181)")
    expect(at.where, "the place line's words are unchanged (the ⌄ is drawn)").toMatch(/^from .+\?$/)
    // Show, then leave by the ⌄: the moves stay ungraded and owed
    await press(page, "[data-cz-show]", "Show", false)
    await j.advance(300)
    const before = await kept(page)
    await press(page, u, "the place line's ⌄", false)
    await expect.poll(async () => (await listed(page, seat)).list, { message: "the list shows" }).toBe(true)
    const l = await listed(page, seat)
    expect(l.row, "the place's row is in the list").toBe(true)
    expect(l.focus, "the focus is on Start/Continue").toBe("start")
    expect(await kept(page), "the moves ungraded, the day's count unchanged").toEqual(before)
  })
})
