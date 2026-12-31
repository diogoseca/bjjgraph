import { expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE INTRODUCTION, BEGUN AND DRIVEN (v1.437.3): what exchange-camera.spec.ts and introduction-steps.spec.ts share. The group is forced through the
 * rig, as in introduction.spec.ts, and the app's clock (the rails') is driven at the wall clock's own pace, for the story waits in real time.
 */
type W = any
export const TITLE = "#ng-intro [data-words]:not(.ngi-out) h2"
const GROUP = { watch: 0.6, pick: 0.9 } as const

/** `draws`: the roll's own, by tag. `each`: runs in the page after every step of the app's clock. */
export async function beginStory(page: Page, group: keyof typeof GROUP, { path = "/", draws = {}, reduced = false }: { path?: string; draws?: Record<string, number[]>; reduced?: boolean } = {}) {
  if (reduced) await page.emulateMedia({ reducedMotion: "reduce" })
  const j = journey(page)
  await page.addInitScript((u) => {
    const w = window as W, q: any = (w.posthog = []); w.__NG_INTRO__ = true; w.__NEURAL_RIG = { onboarding: [u] }
    q.capture = (...a: any[]) => q.push(["capture", ...a]); q.register = () => {}
  }, GROUP[group])
  await j.boot(path, { keepTutorial: true, seedRolls: draws })
  await page.evaluate(() => {
    const w = window as W; w.__each = []; let was = performance.now()
    w.__pump = setInterval(() => {
      const a = w.__neural, now = performance.now(); if (!a?.nodes?.length || a.__ngDestroyed) return
      for (let left = Math.min(200, now - was); left > 0; left -= 40) { a.advance(Math.min(40, left)); for (const f of w.__each) f(a) } was = now
    }, 30)
  })
  return j
}
export const storyTitle = (page: Page, re: RegExp) => expect(page.locator(TITLE).last()).toHaveText(re, { timeout: 60_000 })
