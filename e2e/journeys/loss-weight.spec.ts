import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
/**
 * LOSS1 (v1.364.0; the owner's U229 c): "A LOSS COUNTS AS N WINS", A SETTING, IN A REAL BROWSER. Master the game picks new
 * cards by the gain a right answer brings to `win − N·loss` over a roll from standing; N was 3 for everyone and is now the
 * player's `lossWeight` (Settings → Practice, the tab's last row, five buttons 1 to 5). The plan's arithmetic is pinned in
 * tests/loss1_loss_weight.test.mjs; the row's drawing in tests/settings_presentation.test.mjs. This is the chain a player walks:
 *   1. nothing pressed: 3 is shown pressed, nothing is written, and Master the game's plan plays 3 and says "3 wins";
 *   2. a real press on 5 (the point under it is the button, every one of the five a whole target at 390x631 and 1440x900, the
 *      word "wins" on their line) writes 5 (by mouse, focus stays on the pressed 5 through the redraw), and with Settings closed
 *      and Master the game opened a person's second later, NOTHING POLLED BEFORE IT (PR #507's MEDIUM 1: the press prices the new
 *      weight; an open within ~150 ms of the press is the named follow-up), the next plan plays 5 and its "Why these decks?" says "a loss counting as 5 wins"; a reload keeps 5.
 * The player is one who has answered one card (Mount Bottom, not due for two days): a player who never answered anything is
 * planned by their weak spots, which no weight moves (measured: reports/planner.md, LOSS1).
 * NOT CHECKED HERE (pinned in tests/loss1_loss_weight.test.mjs test 7): a weight changed while a Master the game session is
 * held keeps that session's cards and its sentence; "More new cards" follows the new plan, the next session is planned at the
 * new weight.
 */
type W = any
const PLAYER_SEAT = "Mount|Bottom"

async function press(page: Page, selector: string, what: string, touch: boolean) {
  for (let i = 0; ; i++) {
    try { await page.locator(selector).first().scrollIntoViewIfNeeded({ timeout: 3_000 }); break }
    catch (e) { if (i >= 4) throw e; await page.waitForTimeout(250) }
  }
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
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

/** the player who answered one card: in memory, the way tests/loss1_loss_weight.test.mjs's "one" is (a real card here) */
async function onePlayer(page: Page) {
  await page.evaluate(async (seat) => {
    const a = (window as W).__neural
    if (!await a._ensureGameplanRuntime()) throw Error("the planner did not load")
    a.setPaused(true)
    await a.hydrateDecks([seat])
    const key = a.cardKey(a._cardsOf(a.flashcards.decks[seat])[0]), day = a._epochDay()
    a.srs = { [seat]: { [key]: [day + 2, 3, day - 1] } }; a.prep = { [seat]: 1 }; a.stage = { [seat]: { [key]: 1 } }; a.rec = {}
    a.setViewMode("explore"); a.openExplorer(); a.renderExplorer()
  }, PLAYER_SEAT)
}

/** every localStorage value, raw: the key is looked for as it would be saved */
const stored = (page: Page) => page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k) || "").join("\n"))

/** opens Master the game by the drawer's row and returns the weight its plan plays and the sentence it shows */
async function masterPlays(page: Page, touch: boolean, pricedFirst: boolean) {
  const j = journey(page)
  // A session opened while the value is still being priced keeps its rows when it lands (STAGE3-R1, app.src.jsx
  // `_practiceAppend`), so its plan stays "pending" for that whole visit. AFTER A PRESS nothing is polled first: the press itself
  // starts the price (PR #507's MEDIUM 1), and that is the claim; without it this visit is pending (mutant L8, red here on a
  // mutant build). The FIRST OPEN AFTER A BOOT has the same hole on dev (and so does a Gi / No-gi flip), a class named for a
  // follow-up, so the test with nothing pressed asks for the price (`planSummary`, lazy) until it is in, and then opens
  if (pricedFirst) await expect.poll(() => page.evaluate(() => { const p = (window as W).__neural.planSummary(); return p && p.value ? p.value.status : null }),
    { timeout: 180_000, intervals: [500], message: "the plan is priced before Master the game opens" }).toBe("ok")
  if (!(await page.locator('[data-explore-stats] [data-b="due"]').isVisible())) await press(page, ".ng-logo", "open the drawer", touch)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect.poll(() => page.evaluate(() => {
    const p = (window as W).__neural._session?.plan
    return p ? p.order + " " + (p.value && p.value.status) : null
  }), { timeout: 60_000, message: "the visit is dealt by a priced plan (pending = dealt by how often things come up)" }).toBe("worth ok")
  await j.masterList()
  const reasons = page.locator('[data-gameplan-summary] details', { has: page.locator("summary", { hasText: /^Why these decks\?$/ }) })
  await expect(reasons, "one reasons fold").toHaveCount(1)
  if (!(await page.locator("[data-practice-details]").evaluate((el: HTMLDetailsElement) => el.open))) await press(page, "[data-practice-details] > summary", "the plan's details", touch)
  await press(page, '[data-gameplan-summary] details > summary', "Why these decks?", touch)
  await expect(reasons).toHaveAttribute("open", "")
  const shown = (await reasons.innerText()).match(/a loss counting as (\d) (wins?)/)
  return { lam: await page.evaluate(() => (window as W).__neural._session.plan.value.lam), said: shown ? shown[1] + " " + shown[2] : null }
}

/** the five buttons, each a whole target: its four inner corners and its centre are its own, at least 40 px a side */
async function wholeTargets(page: Page) {
  return page.evaluate(() => {
    const out: string[] = []
    const bs = [...document.querySelectorAll("[data-settings-loss-weight] [data-weight-pick]")] as HTMLElement[]
    if (bs.length !== 5) return ["found " + bs.length + " buttons"]
    for (const b of bs) {
      b.scrollIntoView({ block: "nearest" })
      const r = b.getBoundingClientRect()
      if (r.width < 40 || r.height < 40) out.push(`${b.textContent}: ${r.width.toFixed(0)}x${r.height.toFixed(0)}`)
      for (const [x, y] of [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3], [(r.left + r.right) / 2, (r.top + r.bottom) / 2]]) {
        const t = document.elementFromPoint(x, y)
        if (!t || !(t === b || b.contains(t))) out.push(`${b.textContent} at (${x.toFixed(0)}, ${y.toFixed(0)}): ${t ? t.tagName + "." + (t as HTMLElement).className : "nothing"}`)
      }
      if (r.left < 0 || r.right > innerWidth) out.push(`${b.textContent} off screen: ${r.left.toFixed(0)}..${r.right.toFixed(0)} of ${innerWidth}`)
    }
    // the word "wins" sits on the buttons' line, on screen, and is its own (not under a button)
    const u = document.querySelector("[data-settings-loss-weight] [data-weight-unit]") as HTMLElement | null, last = bs[4].getBoundingClientRect()
    if (!u) out.push("no word after the buttons")
    else {
      const r = u.getBoundingClientRect(), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2)
      if (Math.abs((r.top + r.bottom) / 2 - (last.top + last.bottom) / 2) > last.height / 2) out.push(`the word is off the buttons' line: ${r.top.toFixed(0)} vs ${last.top.toFixed(0)}`)
      if (r.left < last.right || r.right > innerWidth) out.push(`the word is not after the buttons on screen: ${r.left.toFixed(0)}..${r.right.toFixed(0)}`)
      if (!t || !(t === u || u.contains(t))) out.push(`the word's centre is ${t ? t.tagName + "." + (t as HTMLElement).className : "nothing"}`)
    }
    return out
  })
}

const pressed = (page: Page) => page.locator('[data-settings-loss-weight] [data-weight-pick][aria-pressed="true"]')

for (const touch of [true, false]) {
  test.describe(touch ? "touch 390x631" : "mouse 1440x900", () => {
    test.use(touch ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 631 } } : { viewport: { width: 1440, height: 900 } })

    test(`a press on 5 is what Master the game plays and says, and a reload keeps it (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await onePlayer(page)
      await page.evaluate(() => (window as W).__neural.openSettings("flashcards"))
      await j.settingsAtRest()
      const row = page.locator("[data-settings-loss-weight]")
      await expect(row, "the row is drawn once").toHaveCount(1)
      await expect(row).toContainText("A loss counts as")
      await expect(row.locator("[data-weight-unit]"), "the sentence ends on the screen: 3 wins").toHaveText("wins")
      await expect(row.locator("[data-weight-pick]")).toHaveText(["1", "2", "3", "4", "5"])
      await expect(pressed(page), "nothing pressed: 3 is shown pressed").toHaveAttribute("data-weight-pick", "3")
      expect(await stored(page), "and nothing is written for it").not.toContain("lossWeight")
      expect(await wholeTargets(page), "every button a whole target").toEqual([])
      await press(page, '[data-settings-loss-weight] [data-weight-pick="5"]', "5", touch)
      await expect(pressed(page), "5 is pressed after the redraw").toHaveAttribute("data-weight-pick", "5")
      // the redraw replaces the row; a mouse press focuses the button, and focus stays on the pressed one (not <body>)
      if (!touch) expect(await page.evaluate(() => document.activeElement?.getAttribute("data-weight-pick") ?? document.activeElement?.tagName), "focus stays on the pressed 5").toBe("5")
      await expect.poll(() => stored(page), { message: "the press is saved" }).toMatch(/"lossWeight":5\b/)
      await page.keyboard.press("Escape")
      await expect(page.locator("[data-settings-loss-weight]"), "Settings closed (the modal hides; its card stays in the page)").toBeHidden()
      // A PERSON'S PACE, NOT A POLL: the press asks for the price after the frame (R2-2), and measured here it starts 60-80 ms
      // after the press and lands 70-90 ms later, while at 1440x900 (the drawer row already up) this test reached the open about
      // 100 ms after the press, before the price had begun: 3 of 3 "worth pending". No one closes Settings and taps a row in
      // 100 ms; an open that fast is the follow-up class (the open waits for a price in flight). So one second passes, as it
      // would for a person, and the plan is still never asked for (without the press's call, L8, this is red on a mutant build)
      await page.waitForTimeout(1_000)
      expect(await masterPlays(page, touch, false), "the next visit plays 5 and says so, nothing polled before it").toEqual({ lam: 5, said: "5 wins" })
      // a reload keeps what was saved (the DSL clears storage on a load unless `__ng_keep` is set)
      await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1"))
      await page.reload()
      await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a && a.lossWeight ? a.lossWeight() : null }), { timeout: 60_000, message: "the app reads 5 after the reload" }).toBe(5)
      await page.evaluate(() => (window as W).__neural.openSettings("flashcards"))
      await j.settingsAtRest()
      await expect(pressed(page), "5 is still pressed").toHaveAttribute("data-weight-pick", "5")
    })
  })
}

test("nothing pressed: the plan plays 3 and says so, and nothing is ever written for it", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await onePlayer(page)
  expect(await masterPlays(page, false, true), "today's plan").toEqual({ lam: 3, said: "3 wins" })
  expect(await stored(page), "no write for the weight").not.toContain("lossWeight")
})
