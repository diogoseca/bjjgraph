import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** A PLAN LANDING NEVER TAKES A CONTROL FROM UNDER THE PLAYER (PLAN3, v1.399.2). Practice opens on its first card before its
 * value is priced (PUX1, PLAN2); when the value lands, an untouched session takes the priced plan (PLAN2 round 2, M1). Dev's own
 * full run on v1.398.0 went red in gameplan-study-live.spec.ts with ≡ "not attached to the DOM": the landing drew the whole
 * page again (`renderSession`), ≡ included. Measured (9 Dec 2026, real time, 4x CPU, the study spec's review-day fixture):
 * the landing came 1 to 9 s after the open and replaced ≡, the button, Session details and More; a mouse press on ≡ held
 * across it lost its click 6 of 6, because the press latch (`_panePress`, which owes a landing to a press in flight) was
 * lifted by the focus the press itself moved (`blur` in the window's capture phase, since v1.230.1). A finger moves focus at
 * its click, so a tap kept its latch: 6 of 6 answered. Before PLAN2 (e572de552) nothing drew the page again after the open:
 * 24 held taps, 0 lost, ≡ never replaced.
 * The BUILT page, one seeded player with owed cards (tests/_practice_order_fixture.mjs), at 4x CPU from the open on (CDP),
 * the clock real: no rail holds the landing, the presses wait for the warm-up's own count (`ngPracticeCounts().warmed`).
 *   1. the landing keeps the page's controls: ≡, the button, the belt, Belt lessons, More new cards and Session details are
 *      the elements they were, and a card is open again (both sizes)
 *   2. a mouse press on ≡ held across the landing opens the list (1440x900)
 *   3. a mouse press on the open card's Show held across the landing shows the answer, and the session keeps its rows: the
 *      press touched it (1440x900)
 * MUTANTS (built into the bundle, run against this file under the lock; each red on the named test, the file restored):
 *   LA  a landing with a card open draws the whole page again (`_practiceAppend`: `s.list &&` back)      → 1 (both sizes)
 *   LB  an element's blur lifts the press latch again (the window's capture `blur` releases on any target) → 3
 *   dev 64f06db2e (both)                                                                                   → 1, 2, 3
 * NOT COVERED: a touch held across the landing (a hold of seconds is a long press, not a tap; the probe's 150 ms taps
 * straddling a released landing answered 6 of 6 on dev already); LA alone leaves 2 green (the latch then owes the landing to
 * the press) and LB alone leaves 2 green (≡ is kept in place): 2 is red only with both, as on dev.
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")

/** the measured centre of a control, which must be the control itself under the pointer */
async function centre(page: Page, selector: string, what: string) {
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    el.scrollIntoView({ block: "nearest" })
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: "off screen", x, y }
    const top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  return at
}

async function press(page: Page, selector: string, what: string, touch: boolean) {
  const at = await centre(page, selector, what)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

/** the seeded player, the first roll dealt, the game held; Practice opened like a player at 4x CPU, its first card open */
async function openOnCard(page: Page, touch: boolean) {
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")   // at test time: a shard holds only source/public
  const fx = orderFixture(SERVED)
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page, { answerMode: "classic" } as const)
  await j.boot("/", { initialState: { ...fx.blob, explored: [...fx.heavy, ...fx.light] } })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
  for (let i = 0; i < 12 && (await page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  await j.advance(2000)
  await page.evaluate(() => (window as W).__neural.setPaused(true))
  await j.knowsPlanMoves()   // the first ask is a card (its Show in the bar), not the cloze
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 })
  await press(page, ".ng-logo", "open the drawer", touch)
  await page.locator('[data-explore-stats] [data-b="due"]').scrollIntoViewIfNeeded()
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-master-dock] .mr:not([disabled])"), "card first: a card is open, its Show live").toBeVisible({ timeout: 30_000 })
  const pre = await state(page)
  // the premise of every claim here: the page opened before its value was priced, and nobody has touched it
  expect([pre.value, pre.touched, pre.list], "the open came before the value; the session untouched; a card open").toEqual(["pending", false, false])
  return { cdp, pre }
}

const state = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session, c = a._gameplanRuntime.ngPracticeCounts()
  return { value: s.plan && s.plan.value ? s.plan.value.status : null, touched: a._practiceTouched(s), list: !!s.list, keys: s.keys.slice(), warmed: c.warmed,
    listShown: !!(s.cta && !s.cta.hidden), answer: !!document.querySelector("[data-master-dock] [data-mini-got]") }
})

/** hold until the warm-up that prices the value has landed (`warmed` past what it was), then three tasks and a frame, so its
 *  landing has run (or been owed to the press in flight) */
async function landed(page: Page, warmed0: number) {
  await expect.poll(async () => (await state(page)).warmed, { timeout: 60_000, message: "the value's warm-up lands" }).toBeGreaterThan(warmed0)
  await page.evaluate(() => new Promise((r) => setTimeout(() => setTimeout(() => setTimeout(() => requestAnimationFrame(() => r(0)), 0), 0), 0)))
}

const KEPT = { "≡": "[data-master-list]", "the button": "[data-master-start]", "the belt": "[data-master-top] [data-belt-row]", "Belt lessons": "[data-master-belts]",
  "More new cards": "[data-plan-more]", "Session details": "[data-practice-details] > summary" }

for (const z of [{ name: "1440x900, mouse", vp: { width: 1440, height: 900 }, touch: false }, { name: "390x631, touch", vp: { width: 390, height: 631 }, touch: true }]) {
  test.describe(z.name, () => {
    test.use({ viewport: z.vp, hasTouch: z.touch, isMobile: z.touch })
    test("the value landing keeps the page's controls: the same elements, and a card open again", async ({ page }) => {
      test.setTimeout(180_000)
      const { cdp, pre } = await openOnCard(page, z.touch)
      await page.evaluate((kept) => { (window as W).__kept = Object.fromEntries(Object.entries(kept).map(([k, sel]) => [k, document.querySelector(sel as string)])) }, KEPT)
      await landed(page, pre.warmed)
      await expect.poll(async () => (await state(page)).value, { timeout: 30_000, message: "the untouched session took the priced plan" }).toBe("ok")
      const same = await page.evaluate((kept) => Object.fromEntries(Object.entries(kept).map(([k, sel]) => {
        const was = (window as W).__kept[k] as Element | null
        return [k, !!was && was.isConnected && was === document.querySelector(sel as string)]
      })), KEPT)
      expect(same, "each control is the element it was before the landing").toEqual(Object.fromEntries(Object.keys(KEPT).map((k) => [k, true])))
      await expect(page.locator("[data-master-dock] .mr:not([disabled])"), "and a card is open again, its Show live").toBeVisible()
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
    })
  })
}

test.describe("1440x900, mouse: a press held across the landing", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("a press on ≡ held across the landing opens the list", async ({ page }) => {
    test.setTimeout(180_000)
    const { cdp, pre } = await openOnCard(page, false)
    const at = await centre(page, "[data-master-list]", "≡")
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    await landed(page, pre.warmed)
    await page.mouse.up()
    await expect.poll(async () => { const s = await state(page); return [s.list, s.listShown] }, { timeout: 15_000, message: "the press on ≡ opened the list" }).toEqual([true, true])
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })

  test("a press on the open card's Show held across the landing shows the answer, and the session keeps its rows", async ({ page }) => {
    test.setTimeout(180_000)
    const { cdp, pre } = await openOnCard(page, false)
    const at = await centre(page, "[data-master-dock] .mr:not([disabled])", "the open card's Show")
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    await landed(page, pre.warmed)
    await page.mouse.up()
    await expect.poll(async () => (await state(page)).answer, { timeout: 15_000, message: "the press on Show showed the answer" }).toBe(true)
    const after = await state(page)
    expect(after.touched, "the answer shown touches the session").toBe(true)
    expect(after.keys, "so it keeps its rows: the landing went by").toEqual(pre.keys)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })
})
