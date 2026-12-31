import { expect, test, type Page } from "@playwright/test"
import { barTakes, journey } from "../dsl"
import { pressStart } from "../front-page"
import { holdPrice } from "../price-hold"

/** A PLAN LANDING NEVER TAKES A CONTROL FROM UNDER THE PLAYER (PLAN3, v1.399.2; restated for v1.400.0's card, M4; since v1.424.4
 * the card itself stays too). Practice opens on its first card before its value is priced (PUX1, PLAN2; this player owes two
 * cards, so nothing waits for a price); when the value lands, an untouched session takes the priced plan behind that card. Dev's own full run on v1.398.0 went red in gameplan-study-live.spec.ts with ≡ "not attached to the
 * DOM": the landing drew the whole page again (`renderSession`), ≡ included. Measured on dev (9 Dec 2026, real time, 4x CPU,
 * the study spec's review-day fixture): the landing came 1 to 9 s after the open and replaced ≡, the button, Session details
 * and More; a mouse press on ≡ held across it lost its click 6 of 6, because the press latch (`_panePress`, which owes a
 * landing to a press in flight) was lifted by the focus the press itself moved (`blur` in the window's capture phase, since
 * v1.230.1). A finger moves focus at its click, so a tap kept its latch: 6 of 6 answered. Before PLAN2 (e572de552) nothing
 * drew the page again after the open: 24 held taps, 0 lost, ≡ never replaced.
 * ON v1.400.0'S CARD (M4, Cobbler's ruling on PR #526 with the owner's U280 d). The card laid over the dimmed sidebar has no ≡
 * (the owner's lab #43) and nothing on it goes to the list (U280 d: route 4 removed). Dev's file, run unchanged on the merge
 * of dev v1.399.2 (c772f24ef, built, 14 Dec 2026), went red in all four tests at its premise "each control is on the page
 * before the landing" ("≡": false, the other five there; the premise before it, the value pending, untouched, a card open,
 * `landings` 0, held in all four). Measured on that build at both sizes, across the landing: the open card shows its place
 * row (its title, no press since U280 d), the card, and ‹ Show › in the dock's bar in the drawer's foot; the page's own
 * controls are under the card, hidden. After the landing the dock, its bar and the page's controls are the elements they
 * were; the card and its ‹ Show › are new (the next card's own, `_practiceReopen`), and so is the place row when the set of
 * places changes (it did here). So 1 names what this card keeps, and 2 presses the card's own › where dev's pressed ≡.
 * The BUILT page and the player the study spec runs (gameplan-study-live.spec.ts's boot: a fresh player, two Mount cards due
 * today, the planner loaded first), who knows the plan's moves and answers classic, so the first ask is a card with its Show;
 * 4x CPU from the open on (CDP) and the clock real. THE PRICE IS HELD at its own timer (`holdPrice`) until the card is open and, in 2 to 4, the
 * press is down (`landed` lets it go): it is worked out from the moment the drawer is drawn, some 1.5 s before the press on Practice, and the
 * slower processor alone left it to the machine which came first. The card opened 0.6 to 2.8 s ahead of the whole price in 40 runs of v1.438.2 (2.8 to
 * 4.4 s in 20 of v1.436.13, whose price took twice as long), and behind it once on dev (v1.437.3). A held press ends on
 * the landing itself: a count on `_practiceValueLanded` that calls straight through, then three tasks and a frame.
 *   1. the landing keeps the card's dock and the page's controls: the dock and its bar, the button, the belt, Belt lessons,
 *      More new cards and Session details are the elements they were, and the same card is open (both sizes)
 *   2. a mouse press on the open card's › held across the landing steps to the next ask, and the session keeps its rows: the
 *      press touched it (1440x900; dev's 2 pressed ≡ and opened the list, which this card does not have)
 *   3. a mouse press on the open card's Show held across the landing shows the answer, and the session keeps its rows: the
 *      press touched it (1440x900; as dev's, unchanged)
 *   4. a mouse press on the open card's › held across the landing, slid off the control and let go after the landing was called:
 *      no click lands on a control, the session is untouched under it, and the landing it owed runs at the release and takes
 *      the priced plan (`value` "ok"; 1440x900; the re-check of PR #526, R4: #525's claim, no longer proven on this card)
 * MUTANTS (14 Dec 2026, on this branch: each built into the bundle from app.src.jsx, the whole file run under the lock, the
 * source restored byte for byte and rebuilt, neural.js's sha256 back to the clean build's):
 *   LA  a landing with a card open draws the whole card again (`_practiceAppend`: `s.list &&` back)  → 1 (both sizes): "each
 *       control is the element it was before the landing", all seven new; 2 and 3 green (and tests/practice_page.test.mjs,
 *       R409: "in place, its card open", the one red of its 16)
 *   LB  an element's blur lifts the press latch again (the window's capture `blur` releases on any target) → 2: "the press on
 *       › stepped to the next ask" (the open card still Mount|Bottom's first: the click lost), 3: "the press on Show showed
 *       the answer"; 1 green at both sizes
 *   LC  the release drops what the press owed (the latch's release clears `_paneOwed` without running it)  → 4: "the owed
 *       landing ran after the release" (the value still "pending")
 *   Never red at a hold check. On dev LB alone left 2 green (≡ was kept in place); here 2's › is new after a landing as Show
 *   is, so LB reds it too.
 * THE HOLD IS PROVEN, NOT ASSUMED (PLAN4, the reader's L1): each held press asserts the landing had not come when it went down
 * (`landings` 0 right after `mouse.down()`) and is let go only after the landing was called (`landed`); test 1 takes its
 * controls in the premise's own evaluate (one task of the page's). Dev's 2 read the plan taken after the press (≡ is not a
 * touch); › and Show are touches (`_practiceTouched`), so here the landing owed to the press goes by once it is done, and 2
 * and 3 read the rows the player had (`keys` as before the press: a landing run under the press takes the priced plan's).
 * NOT COVERED: a touch held across the landing (a hold of seconds is a long press, not a tap; the probe's 150 ms taps
 * straddling a released landing answered 6 of 6 on dev already); ‹ (disabled on the first ask); the place row (no press since
 * U280 d); LA, LB and LC together (not run on this branch). 2 and 3 cannot prove the owed landing runs after the release: › and
 * Show touch the session, so it returns early (`_practiceTouched`), and their `touched` check passes after any landing, because
 * `_practiceValueLanded` clears `s.valueFace`; 4 proves it (a press that touched nothing).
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
  await barTakes(page)
  const at = await centre(page, selector, what)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

/** the study spec's boot (gameplan-study-live.spec.ts): a fresh record, the first roll rigged, nothing off the machine */
async function boot(page: Page) {
  const letGo = await holdPrice(page)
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
  await pressStart(page)
  await expect(page.locator("[data-tech]").first()).toBeVisible({ timeout: 45_000 })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!a?._progressCurrent?.() && a?._gameValueGraph?.status === "verified"
  }), { timeout: 45_000, message: "the game and its values in" }).toBe(true)
  return letGo
}

/** two Mount cards due today, the planner loaded first, the plan's moves known, classic answers; Practice opened like a player
 *  at 4x CPU, its first card open, before the value is priced */
async function openOnCard(page: Page, touch: boolean) {
  const letGo = await boot(page)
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
  // the landing, counted: the app's own method, called straight through (no rail: it neither holds nor hurries the landing). The
  // WHOLE price's alone (v1.424.4: the first price lands before it, one solve of about five, too soon for a press to beat)
  await page.evaluate(() => {
    const w = window as W, a = w.__neural, f = a._practiceValueLanded
    a.__landings = 0
    a._practiceValueLanded = function (this: W, ...x: W[]) { if (!a._gameplanRuntime.ngPracticeCounts().pending) a.__landings++; return f.apply(this, x) }
    w.__state = () => {
      const s = a._session, c = a._gameplanRuntime.ngPracticeCounts()
      return { value: s.plan && s.plan.value ? s.plan.value.status : null, touched: a._practiceTouched(s), list: !!s.list, keys: s.keys.slice(), warmed: c.warmed,
        listShown: !!(s.cta && !s.cta.hidden), answer: !!document.querySelector("[data-master-dock] [data-mini-got]"), landings: a.__landings,
        face: a._practiceFace(s) }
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
  expect(await page.evaluate(() => (window as W).__held.length), "premise: the price is held at its own timer").toBeGreaterThan(0)
  expect(pre.value, "the open came before the price").toBe("pending")
  expect([pre.touched, pre.list, pre.landings], "the session untouched; a card open").toEqual([false, false, 0])
  expect(pre.there, "premise: each control is on the page before the landing").toEqual(Object.fromEntries(Object.keys(KEPT).map((k) => [k, true])))
  return { cdp, pre, letGo }
}

const state = (page: Page) => page.evaluate(() => (window as W).__state() as { value: string | null, touched: boolean, list: boolean, keys: string[],
  warmed: number, listShown: boolean, answer: boolean, landings: number, face: string })

/** let the price go and wait until the value's landing has been called (the count), then three tasks and a frame, so it has run, or
 *  been owed to the press in flight */
async function landed(page: Page, letGo: () => Promise<void>) {
  await letGo()
  await expect.poll(async () => (await state(page)).landings, { timeout: 60_000, message: "the value lands" }).toBeGreaterThan(0)
  await page.evaluate(() => new Promise((r) => setTimeout(() => setTimeout(() => setTimeout(() => requestAnimationFrame(() => r(0)), 0), 0), 0)))
}

// what the open card and the page under it keep (measured on this branch, both sizes): the card's dock in the drawer's foot and its
// bar, where ‹ Show › sit; the page's own controls, hidden under the card. Not ≡ (gone, the owner's lab #43); not ‹ Show › and
// the card (the next card's own, new by design) nor the place row (new when the set of places changes): the latch keeps those (2, 3)
const KEPT = { "the dock": "[data-master-dock]", "its bar": "[data-master-dock] [data-master-bar]", "the button": "[data-master-start]",
  "the belt": "[data-master-top] [data-belt-row]", "Belt lessons": "[data-master-belts]", "More new cards": "[data-plan-more]",
  "Session details": "[data-practice-details] > summary" }

for (const z of [{ name: "1440x900, mouse", vp: { width: 1440, height: 900 }, touch: false }, { name: "390x631, touch", vp: { width: 390, height: 631 }, touch: true }]) {
  test.describe(z.name, () => {
    test.use({ viewport: z.vp, hasTouch: z.touch, isMobile: z.touch })
    test("the value landing keeps the card's dock and the page's controls: the same elements, and the same card open", async ({ page }) => {
      test.setTimeout(180_000)
      const { cdp, pre, letGo } = await openOnCard(page, z.touch)
      const asked = () => page.locator("[data-master-ask]:not([hidden]) [data-mini-deck]").innerText()
      const was = await asked()
      await landed(page, letGo)
      await expect.poll(async () => (await state(page)).value, { timeout: 30_000, message: "the untouched session took the priced plan" }).toBe("ok")
      const same = await page.evaluate((kept) => Object.fromEntries(Object.entries(kept).map(([k, sel]) => {
        const was = (window as W).__kept[k] as Element | null
        return [k, !!was && was.isConnected && was === document.querySelector(sel as string)]
      })), KEPT)
      expect(same, "each control is the element it was before the landing").toEqual(Object.fromEntries(Object.keys(KEPT).map((k) => [k, true])))
      await expect(page.locator("[data-master-dock] .mr:not([disabled])"), "and a card is open, its Show live").toBeVisible()
      // what has been shown stays (v1.424.4): until then the landing opened the priced plan's first place
      expect([(await state(page)).face, await asked()], "the card it had open, word for word").toEqual([pre.face, was])
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
    })
  })
}

test.describe("1440x900, mouse: a press held across the landing", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("a press on the open card's › held across the landing steps to the next ask, and the session keeps its rows", async ({ page }) => {
    test.setTimeout(180_000)
    const { cdp, pre, letGo } = await openOnCard(page, false)
    const at = await centre(page, "[data-master-dock] .mn:not([disabled])", "the open card's ›")
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    expect((await state(page)).landings, "the press went down before the landing: it is held across it").toBe(0)
    await landed(page, letGo)
    await page.mouse.up()
    await expect.poll(async () => (await state(page)).face, { timeout: 15_000, message: "the press on › stepped to the next ask" }).not.toBe(pre.face)
    const after = await state(page)
    expect(after.touched, "the step touches the session").toBe(true)
    expect(after.keys, "so it keeps its rows: the landing went by").toEqual(pre.keys)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })

  test("a press on the open card's Show held across the landing shows the answer, and the session keeps its rows", async ({ page }) => {
    test.setTimeout(180_000)
    const { cdp, pre, letGo } = await openOnCard(page, false)
    const at = await centre(page, "[data-master-dock] .mr:not([disabled])", "the open card's Show")
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    expect((await state(page)).landings, "the press went down before the landing: it is held across it").toBe(0)
    await landed(page, letGo)
    await page.mouse.up()
    await expect.poll(async () => (await state(page)).answer, { timeout: 15_000, message: "the press on Show showed the answer" }).toBe(true)
    const after = await state(page)
    expect(after.touched, "the answer shown touches the session").toBe(true)
    expect(after.keys, "so it keeps its rows: the landing went by").toEqual(pre.keys)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })

  test("a press on the open card's › held across the landing, slid off and let go: no click lands, and the owed landing takes the priced plan", async ({ page }) => {
    test.setTimeout(180_000)
    const { cdp, letGo } = await openOnCard(page, false)
    // every click the page gets from here, by what it landed on (a press let go off its control clicks their common ancestor)
    await page.evaluate(() => { const w = window as W; w.__clicks = []; window.addEventListener("click", (e) => { const t = e.target as HTMLElement, b = t.closest && t.closest("button"); w.__clicks.push(b ? "button." + b.className : t.tagName.toLowerCase() + "." + t.className) }, true) })
    const at = await centre(page, "[data-master-dock] .mn:not([disabled])", "the open card's ›")
    // off the control: the first point of the dock, scanned from its top left, that no control is under (a gap of the bar, or
    // the dock's own padding)
    const off = await page.evaluate(() => {
      const d = document.querySelector("[data-master-dock]") as HTMLElement, r = d.getBoundingClientRect()
      for (let y = r.top + 2; y < r.bottom - 1; y += 3) for (let x = r.left + 2; x < r.right - 1; x += 2) {
        const top = document.elementFromPoint(x, y) as HTMLElement | null
        if (top && d.contains(top) && !top.closest("button")) return { x, y, ok: true, why: "<" + top.tagName.toLowerCase() + " " + top.className + ">" }
      }
      return { x: 0, y: 0, ok: false, why: "no point of the dock is off its controls" }
    })
    expect(off.ok, `premise: a point in the dock off every control (${off.why})`).toBe(true)
    await page.mouse.move(at.x, at.y); await page.mouse.down()
    expect((await state(page)).landings, "the press went down before the landing: it is held across it").toBe(0)
    await page.mouse.move(off.x, off.y, { steps: 4 })
    await landed(page, letGo)
    const held = await state(page)
    expect([held.value === "ok", held.touched], "the landing is owed to the press: the whole price not taken under it, the session untouched").toEqual([false, false])
    await page.mouse.up()
    await expect.poll(async () => (await state(page)).value, { timeout: 15_000, message: "the owed landing ran after the release: the session took the priced plan" }).toBe("ok")
    const clicks = await page.evaluate(() => (window as W).__clicks as string[])
    test.info().annotations.push({ type: "measured", description: "clicks after the release: " + JSON.stringify(clicks) })
    expect(clicks.filter((c) => c.startsWith("button")), "no click landed on a control: the press was let go off ›").toEqual([])
    expect(await page.evaluate(() => !!(window as W).__neural._session.moved), "and the player moved nothing").toBe(false)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
  })
})
