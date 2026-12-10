import { expect, test, type Page } from "@playwright/test"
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
 * The BUILT page and the player the study spec runs (gameplan-study-live.spec.ts's boot: a fresh player, two Mount cards due
 * today, the planner loaded first), who knows the plan's moves and answers classic, so the first ask is a card with its Show;
 * 4x CPU from the open on (CDP) and the clock real: no clock is installed and no rail holds the landing. A held press ends on
 * the landing itself: a count on `_practiceValueLanded` that calls straight through, then three tasks and a frame.
 *   1. the landing keeps the page's controls: ≡, the button, the belt, Belt lessons, More new cards and Session details are
 *      the elements they were, and a card is open again (both sizes)
 *   2. a mouse press on ≡ held across the landing opens the list (1440x900)
 *   3. a mouse press on the open card's Show held across the landing shows the answer, and the session keeps its rows: the
 *      press touched it (1440x900)
 * MUTANTS (9 Dec 2026: built into the bundle, run against this whole file under the lock, the file restored byte for byte):
 *   LA  a landing with a card open draws the whole page again (`_practiceAppend`: `s.list &&` back)      → 1 (both sizes)
 *       (and tests/practice_page.test.mjs, R409: "in place, its card open")
 *   LB  an element's blur lifts the press latch again (the window's capture `blur` releases on any target) → 3
 *   dev 8001486ec, the two together                                                                      → 1 (both sizes), 2, 3
 * THE HOLD IS PROVEN, NOT ASSUMED (PLAN4, the reader's L1): each held press asserts the landing had not come when it went down
 * (`landings` 0 right after `mouse.down()`), test 1 takes its controls in the premise's own evaluate (one task of the page's),
 * and test 2 reads the plan taken after the press (`value` "ok"). Re-run 10 Dec 2026: LA red at 1's "each control is the
 * element it was before the landing" (both sizes), LB at 3's "the press on Show showed the answer"; never at a hold check.
 * NOT COVERED: a touch held across the landing (a hold of seconds is a long press, not a tap; the probe's 150 ms taps
 * straddling a released landing answered 6 of 6 on dev already); LA alone leaves 2 green (the latch then owes the landing to
 * the press) and LB alone leaves 2 green (≡ is kept in place): 2 is red only with both, as on dev.
 */

type W = any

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

/** the study spec's boot (gameplan-study-live.spec.ts): a fresh record, the first roll rigged, nothing off the machine */
async function boot(page: Page) {
  await page.addInitScript(() => {
    localStorage.clear(); sessionStorage.clear();
    (window as W).__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] }
  })
  await page.route("**/*", (route) => {
    const url = route.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(url)) return route.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(url)) return route.fulfill({ status: 200, contentType: "text/css", body: "" })
    return route.abort()
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.locator("[data-tech]").first()).toBeVisible({ timeout: 45_000 })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!a?._progressCurrent?.() && a?._gameValueGraph?.status === "verified"
  }), { timeout: 45_000, message: "the game and its values in" }).toBe(true)
}

/** two Mount cards due today, the planner loaded first, the plan's moves known, classic answers; Practice opened like a player
 *  at 4x CPU, its first card open, before the value is priced */
async function openOnCard(page: Page, touch: boolean) {
  await boot(page)
  await page.evaluate(async () => {
    const a = (window as W).__neural; a.setPaused(true)
    await a.hydrateDecks(["Mount|Top", "Mount|Bottom"])
    const day = a._epochDay()
    for (const key of ["Mount|Top", "Mount|Bottom"]) {
      const card = a._cardsOf(a.flashcards.decks[key])?.[0]
      if (!card) throw Error("missing real Mount review fixture")
      a.srs[key] = { ...(a.srs[key] || {}), [a.cardKey(card)]: [day, 1, day - 1] }
    }
    a.setViewMode("explore"); a.openExplorer(); a.renderExplorer()
    if (!await a._ensureGameplanRuntime()) throw Error("the planner did not load")
  })
  const j = journey(page, { answerMode: "classic" } as const)
  await j.answerMode("classic")
  await j.knowsPlanMoves()   // the first ask is a card (its Show in the bar), not the cloze
  // the landing, counted: the app's own method, called straight through (no rail: it neither holds nor hurries the landing)
  await page.evaluate(() => {
    const w = window as W, a = w.__neural, f = a._practiceValueLanded
    a.__landings = 0
    a._practiceValueLanded = function (this: W, ...x: W[]) { a.__landings++; return f.apply(this, x) }
    w.__state = () => {
      const s = a._session, c = a._gameplanRuntime.ngPracticeCounts()
      return { value: s.plan && s.plan.value ? s.plan.value.status : null, touched: a._practiceTouched(s), list: !!s.list, keys: s.keys.slice(), warmed: c.warmed,
        listShown: !!(s.cta && !s.cta.hidden), answer: !!document.querySelector("[data-master-dock] [data-mini-got]"), landings: a.__landings }
    }
  })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 })
  await page.locator('[data-explore-stats] [data-b="due"]').first().scrollIntoViewIfNeeded()
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-master-dock] .mr:not([disabled])"), "card first: a card is open, its Show live").toBeVisible({ timeout: 30_000 })
  // ONE evaluate, so one task of the page's, which no landing can split: the premise read and the controls taken together, so
  // the elements test 1 compares are the ones from before the landing (the reader's L1: they were taken in a second evaluate)
  const pre = await page.evaluate((kept) => {
    const w = window as W
    w.__kept = Object.fromEntries(Object.entries(kept).map(([k, sel]) => [k, document.querySelector(sel as string)]))
    return { ...w.__state(), there: Object.fromEntries(Object.entries(w.__kept).map(([k, el]) => [k, !!el])) }
  }, KEPT)
  // the premise of every claim here: the page opened before its value was priced, and nobody has touched it
  expect([pre.value, pre.touched, pre.list, pre.landings], "the open came before the value; the session untouched; a card open").toEqual(["pending", false, false, 0])
  expect(pre.there, "premise: each control is on the page before the landing").toEqual(Object.fromEntries(Object.keys(KEPT).map((k) => [k, true])))
  return { cdp, pre }
}

const state = (page: Page) => page.evaluate(() => (window as W).__state() as { value: string | null, touched: boolean, list: boolean, keys: string[],
  warmed: number, listShown: boolean, answer: boolean, landings: number })

/** hold until the value's landing has been called (the count), then three tasks and a frame, so it has run, or been owed to
 *  the press in flight */
async function landed(page: Page) {
  await expect.poll(async () => (await state(page)).landings, { timeout: 60_000, message: "the value lands" }).toBeGreaterThan(0)
  await page.evaluate(() => new Promise((r) => setTimeout(() => setTimeout(() => setTimeout(() => requestAnimationFrame(() => r(0)), 0), 0), 0)))
}

const KEPT = { "≡": "[data-master-list]", "the button": "[data-master-start]", "the belt": "[data-master-top] [data-belt-row]", "Belt lessons": "[data-master-belts]",
  "More new cards": "[data-plan-more]", "Session details": "[data-practice-details] > summary" }

for (const z of [{ name: "1440x900, mouse", vp: { width: 1440, height: 900 }, touch: false }, { name: "390x631, touch", vp: { width: 390, height: 631 }, touch: true }]) {
  test.describe(z.name, () => {
    test.use({ viewport: z.vp, hasTouch: z.touch, isMobile: z.touch })
    test("the value landing keeps the page's controls: the same elements, and a card open again", async ({ page }) => {
      test.setTimeout(180_000)
      const { cdp } = await openOnCard(page, z.touch)
      await landed(page)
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
    const { cdp } = await openOnCard(page, false)
    const at = await centre(page, "[data-master-list]", "≡")
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    expect((await state(page)).landings, "the press went down before the landing: it is held across it").toBe(0)
    await landed(page)
    await page.mouse.up()
    await expect.poll(async () => { const s = await state(page); return [s.list, s.listShown] }, { timeout: 15_000, message: "the press on ≡ opened the list" }).toEqual([true, true])
    // ≡ is not a touch (`_practiceTouched`), so the landing owed to the press takes the plan once the press is done
    await expect.poll(async () => (await state(page)).value, { timeout: 30_000, message: "the plan taken after the press: owed to it, not lost" }).toBe("ok")
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })

  test("a press on the open card's Show held across the landing shows the answer, and the session keeps its rows", async ({ page }) => {
    test.setTimeout(180_000)
    const { cdp, pre } = await openOnCard(page, false)
    const at = await centre(page, "[data-master-dock] .mr:not([disabled])", "the open card's Show")
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    expect((await state(page)).landings, "the press went down before the landing: it is held across it").toBe(0)
    await landed(page)
    await page.mouse.up()
    await expect.poll(async () => (await state(page)).answer, { timeout: 15_000, message: "the press on Show showed the answer" }).toBe(true)
    const after = await state(page)
    expect(after.touched, "the answer shown touches the session").toBe(true)
    expect(after.keys, "so it keeps its rows: the landing went by").toEqual(pre.keys)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })
})
