import type { Page } from "@playwright/test"

/** THE FRONT PAGE WAITS (v1.437.0, neural/src/opening.src.js): whoever opens "/" meets the map at rest, and a roll in eight seconds. `boot()` of the
 *  DSL needs nothing: in test mode the setting "Start rolling when I open the app" stands on. A journey that opens "/" as a visitor says which it
 *  wants, and never waits the eight seconds:
 *
 *  `pressStart`, after its `goto`: the hand of a visitor's first roll. It presses without a mouse or the focus, so neither is left over the hand; the
 *  press of a finger and of a mouse is front-page-waits.spec.ts's. */
export const pressStart = (page: Page) => page.locator("#ng-open button").dispatchEvent("click", undefined, { timeout: 60_000 })

/** `rollAtOnce`, before its `goto`: the setting itself, on, for what the app does by itself from the first frame. The page is then one of somebody who
 *  has been here before (their settings are kept). */
export const rollAtOnce = (page: Page) => page.addInitScript(() => {
  const key = "bjj-neural-owner:guest:progress"
  try { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ format: "bjj-progress-owner-v1", owner: { kind: "guest" }, blob: { v: 2, settings: { rollOnOpen: true }, settingsAt: { rollOnOpen: 100 }, updatedAt: 100 }, savedAt: 0 })) } catch { /* about:blank has no storage */ }
})
