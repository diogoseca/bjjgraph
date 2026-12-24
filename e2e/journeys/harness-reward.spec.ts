import { expect, test } from "@playwright/test"
import { heldReward, journey } from "../dsl"

/**
 * THE LOOK HOLDS THE REWARD NOTICE (v1.424.3). A reward's notice leaves by itself after 4.8 s of wall clock, whatever the pumped clock says.
 * A test that looked for it and then pressed its ✕ could find it gone in between on a busy machine; `heldReward` (e2e/dsl.ts) stops its
 * timer in the turn that sees it. Here the notice's 4.8 s are 1.5 s, and the press comes 2.5 s after the look.
 * MUTANT: the helper without its `clearTimeout` ......... red at "the notice a test has seen stays until it is pressed"
 */
test("a reward notice a test has looked at stays for its press; one nobody looked at leaves by itself", async ({ page }) => {
  await page.addInitScript(() => {
    const wait = window.setTimeout
    window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) => wait(run, ms === 4800 ? 1500 : ms, ...rest)) as typeof setTimeout
  })
  const j = journey(page), notice = page.locator(".ng-challenge-reward")
  await j.boot("/Positions/Mount/Top")
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.readerLayoutSettled()
  await j.advance(2000)
  // raised and read in one turn, so no wait of the test's own can use the notice's time up
  const raise = () => page.evaluate(() => { (window as any).__neural.queueChallengeReward("coin", "frame-job"); return document.querySelectorAll(".ng-challenge-reward").length })

  await expect.poll(() => page.evaluate(() => { const a = (window as any).__neural; return !!document.querySelector(".ng-challenge-reward") || !!a._challengeRewardActive || (a._challengeRewardQueue || []).length }),
    { message: "premise: the arrival's own notice has come and gone: none up, none waiting" }).toBeFalsy()
  expect(await heldReward(page), "with none up there is nothing to press").toBeNull()
  expect(await j.dismissReward(), "and nothing is pressed").toBe(false)
  expect(await raise(), "premise: a notice is raised").toBe(1)
  await expect(notice, "premise: one nobody looked at leaves by itself").toHaveCount(0)

  expect(await raise(), "premise: another").toBe(1)
  expect(await heldReward(page), "the look finds the ✕").not.toBeNull()
  await page.waitForTimeout(2500)
  await expect(notice, "the notice a test has seen stays until it is pressed").toHaveCount(1, { timeout: 1 })
  expect(await j.dismissReward(), "its ✕ is pressed").toBe(true)
  await expect(notice, "and puts it away").toHaveCount(0)
})
