import type { Page } from "@playwright/test"

/** THE FRONT PAGE WAITS (v1.437.0, neural/src/opening.src.js): whoever opens "/" meets the map at rest, and a roll after five seconds counted down.
 *  `boot()` of the DSL needs nothing: in test mode the setting "Start rolling when I open the app" stands on. A journey that opens "/" as a visitor
 *  says which it wants, and never waits the five seconds:
 *
 *  `pressStart`, after its `goto`: the hand of a visitor's first roll. Nothing is pressed since v1.440.0 (the button went): the count, once it runs, is
 *  put to its end. An act before this call ends the count for good, and then there is nothing to put to an end: it fails here, by name. */
export const pressStart = (page: Page) => page.waitForFunction(() => {
  const clock = document.querySelector("#ng-open[data-count] circle:last-child")?.getAnimations()[0]
  clock?.finish(); return !!clock
}, undefined, { timeout: 60_000, polling: 16 }).then(() => {}, (e) => { throw new Error("pressStart: the front page's count never ran (was something pressed before?)\n" + e) })

/** `rollAtOnce`, before its `goto`: the setting itself, on, for what the app does by itself from the first frame. The page is then one of somebody who
 *  has been here before (their settings are kept). */
export const rollAtOnce = (page: Page) => page.addInitScript(() => {
  const key = "bjj-neural-owner:guest:progress"
  try { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ format: "bjj-progress-owner-v1", owner: { kind: "guest" }, blob: { v: 2, settings: { rollOnOpen: true }, settingsAt: { rollOnOpen: 100 }, updatedAt: 100 }, savedAt: 0 })) } catch { /* about:blank has no storage */ }
})
