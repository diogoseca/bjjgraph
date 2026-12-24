import type { Page } from "@playwright/test"

/**
 * THE PRACTICE PLAN'S PRICE, HELD FROM THE START until the function this returns is called (once; it stays let go).
 *
 * The price is worked out in slices, each a timer (`slice` in neural/src/practice-queue.src.js, the one function that counts `slices`):
 * those timers alone are kept back, so the plan is there and its price is not, for as long as a test needs. Everything else runs at its
 * own pace. Slowing the processor instead left it to the machine: 1 run in 12 on GitHub had the price in before the player's second press.
 * `window.__held` is what is kept back; empty while a test thinks it holds something means that the slice is no longer found.
 * Before the boot. Not under journeys/, so no config takes it for a spec.
 */
export async function holdPrice(page: Page) {
  await page.addInitScript(() => {
    const w = window as any, real = w.setTimeout, held: any[] = []
    let open = false
    w.__held = held
    w.setTimeout = (fn: any, ms: number, ...a: any[]) => (!open && typeof fn === "function" && /\.slices\+\+/.test(String(fn)) ? (held.push(fn), 0) : real(fn, ms, ...a))
    w.__price = () => { open = true; held.splice(0).forEach((fn) => real(fn, 0)) }
  })
  return () => page.evaluate(() => (window as any).__price())
}
