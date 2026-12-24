import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/** THE BROWSER TAB WEARS THE PLAYER'S BELT (v1.424.0), on the served build, through the page's own icon links:
 *   1. AN ACCOUNT'S BELT IS ON THE TAB, in the colour the avatars wear; a new belt changes it at once, a stripe does not, and
 *      signing out puts the head back as served.
 *   2. NO OTHER ICON ON THE WAY: a reload shows the served icon until the belt's drawing lands, then the belt and nothing between;
 *      going from page to page (Quartz replaces the head's links, the app mounts again) never leaves the belt.
 *   3. A GUEST KEEPS THE SERVED ICON, blue on both avatars or not.
 *   4. WITHOUT THE APP the page keeps the served icon, and the served head names /favicon.ico first.
 * What the browser then paints in its tab is not seen here: no headless browser has a tab bar. The rule's corners (a session still
 * being checked, Safari before 26, a dense screen) and the drawing are tests/tab_belt.test.mjs.
 *
 * MUTANTS (24 Dec 2026, each built, served, this file run, put back; red at the test named):
 *   M1 the first belt kept for good (`worn ||` before `next === worn`)            -> "an account's belt is on the tab"
 *   M2 a guest's belt worn too (`account &&` dropped)                             -> "a guest keeps the served icon"
 *   M4 the replaced head not dressed again (`addEventListener` dropped)            -> "no other icon on the way"
 *   M5 the served page names another icon first (its /favicon.ico link taken out)  -> "without the app"
 * NOT KILLED HERE: M3, what is not known yet read as a guest (the first `return` dropped): by the first key the account is known.
 * tests/tab_belt.test.mjs kills it ("not known yet").
 */
type W = any
type Icon = { type: string | null; sizes: string | null; href: string | null }
const icons = (page: Page) => page.evaluate(() => [...document.querySelectorAll('link[rel="icon"]')].map((l) =>
  ({ type: l.getAttribute("type"), sizes: l.getAttribute("sizes"), href: l.getAttribute("href") }))) as Promise<Icon[]>
const served = (page: Page) => page.evaluate(async () => [...new DOMParser().parseFromString(await (await fetch(location.pathname)).text(), "text/html")
  .querySelectorAll('link[rel="icon"]')].map((l) => ({ type: l.getAttribute("type"), sizes: l.getAttribute("sizes"), href: l.getAttribute("href") }))) as Promise<Icon[]>
/** the belt on the tab: "served", or the cloth's colour in the drawing */
const cloth = (page: Page) => page.evaluate(() => {
  const href = document.querySelector('link[rel="icon"]')!.getAttribute("href") || ""
  return href.startsWith("data:image/svg+xml,") ? decodeURIComponent(href).match(/\.cl\{fill:(#\w+)\}/)?.[1] || "no cloth" : "served"
})
const avatar = (page: Page) => page.locator("[data-map-player] .ng-you-av, .ngAcctChip .ng-you-av").evaluateAll((all) =>
  [...new Set(all.map((e) => (e as HTMLElement).style.getPropertyValue("--belt")))])
const drawing = (page: Page) => expect.poll(() => page.evaluate(() => !!(window as W).__neural?._beltArt), { message: "premise: the belt's drawing is in" }).toBe(true)
const level = (page: Page, n: number) => page.evaluate((to) => { const x = (window as W).__neural; x._raiseLevel(to); x._paintYou() }, n)
const record = (n: number) => ({ v: 2, settings: {}, srs: {}, stage: {}, prep: {}, belts: { won: {}, lvl: { n, t: 1 } } })
/** every address the first icon link has worn, one per moment the page could be painted in */
const watch = (page: Page) => page.addInitScript(() => {
  const seen: string[] = ((window as W).__tabIcons = [])
  const look = () => {
    const href = document.querySelector('link[rel="icon"]')?.getAttribute("href")
    if (href && seen[seen.length - 1] !== href) seen.push(href)
  }
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["href", "rel"] })
})
const seen = (page: Page) => page.evaluate(() => ((window as W).__tabIcons as string[]).map((h) => h.startsWith("data:") ? decodeURIComponent(h).match(/\.cl\{fill:(#\w+)\}/)?.[1] : h))

async function signedIn(page: Page, n: number) {
  const j = journey(page)
  await watch(page)
  await j.boot("/", { beforeNavigate: async () => { await beforeNeuralAuthNavigate(page) } })
  await waitNeuralAuthOwner(page, null)
  await page.evaluate((blob) => (window as W).__authOwnerFixture.seedCloud("tab-belt-a", blob), record(n))
  await signInNeuralAuthSDK(page, "tab-belt-a", { email: "player@example.com", name: "Player" })
  await page.keyboard.press("Shift")   // the first key asks for the drawing (the harness deals no hand by itself)
  await drawing(page)
  return j
}

test("an account's belt is on the tab: a new belt changes it, a stripe does not, and signing out puts the served icon back", async ({ page }) => {
  await signedIn(page, 7)
  const head = await served(page)
  expect(await avatar(page), "premise: both avatars wear blue").toEqual(["#2c5299"])
  await expect.poll(() => cloth(page), { message: "the tab wears the avatars' blue" }).toBe("#2c5299")
  const blue = (await icons(page))[0].href
  expect(await icons(page), "the first and the largest wear it, at their own sizes; the ones between stay as served")
    .toEqual(head.map((l, i) => i === 0 || i === head.length - 1 ? { ...l, type: "image/svg+xml", href: blue } : l))
  await level(page, 8)
  expect((await icons(page))[0].href, "a third stripe: the same icon").toBe(blue)
  for (const [n, color] of [[10, "#673c98"], [15, "#77492b"], [20, "#1d1d22"]] as const) {
    await level(page, n)
    expect([await cloth(page), await avatar(page)], `level ${n}: the tab and the avatars change together`).toEqual([color, [color]])
  }
  await page.evaluate(() => (window as W).__authOwnerFixture.emit("SIGNED_OUT", null))
  await waitNeuralAuthOwner(page, null)
  await page.keyboard.press("Shift")
  await drawing(page)
  await expect.poll(() => icons(page), { message: "signed out: the head as served" }).toEqual(head)
})

test("no other icon on the way: a reload goes from the served icon to the belt, and a page-to-page navigation never leaves it", async ({ page }) => {
  const j = await signedIn(page, 12)
  await expect.poll(() => cloth(page)).toBe("#673c98")
  await j.boot("/", { preserveStorage: true })   // the same browser comes back: its session, its record
  await waitNeuralAuthOwner(page, "tab-belt-a")
  expect(await cloth(page), "before the drawing: the served icon").toBe("served")
  await page.keyboard.press("Shift")
  await expect.poll(() => cloth(page), { message: "then the belt" }).toBe("#673c98")
  expect(await seen(page), "and nothing between the two").toEqual(["/favicon.ico", "#673c98"])
  // Quartz's own navigation: the head's links are taken out and the next page's put in, and the app mounts again
  await page.evaluate(async () => { const w = window as W; w.__first = w.__neural; w.__link = document.querySelector('link[rel="icon"]'); await w.spaNavigate(new URL("/Positions/Mount/Top", location.href)) })
  await expect.poll(() => page.evaluate(() => { const w = window as W; return w.__neural !== w.__first && w.__link !== document.querySelector('link[rel="icon"]') }),
    { message: "premise: another app and another link" }).toBe(true)
  await waitNeuralAuthOwner(page, "tab-belt-a")
  await page.keyboard.press("Shift")
  await drawing(page)
  expect(await cloth(page), "the next page's tab wears the belt").toBe("#673c98")
  expect(await seen(page), "at no moment the served icon again").toEqual(["/favicon.ico", "#673c98"])
})

test("a guest keeps the served icon, blue on the avatars or not", async ({ page }) => {
  await watch(page)
  await journey(page).boot("/", { initialState: record(7) as W })
  await expect.poll(() => avatar(page), { message: "premise: a guest whose avatars wear blue" }).toEqual(["#2c5299"])
  await page.keyboard.press("Shift")
  await drawing(page)
  await expect(page.locator("[data-map-player] .ng-belt-art"), "premise: the belt is drawn").toHaveCount(1)
  await level(page, 10)
  expect(await avatar(page), "premise: and purple").toEqual(["#673c98"])
  expect(await icons(page)).toEqual(await served(page))
  expect(await seen(page), "from the first moment on").toEqual(["/favicon.ico"])
})

test("without the app the page keeps the served icon, and the served head names /favicon.ico first", async ({ page }) => {
  await watch(page)
  let asked = 0
  await page.route(/\/static\/neural\/app\/neural\.js/, (route) => { asked++; return route.abort("failed") })
  await page.goto("/", { waitUntil: "load" })
  await expect.poll(() => asked, { message: "premise: the page asked for the app and did not get it" }).toBeGreaterThan(0)
  await page.keyboard.press("Shift")
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => !!(window as W).__neural), "premise: no app").toBe(false)
  expect(await icons(page)).toEqual(await served(page))
  expect(await seen(page)).toEqual(["/favicon.ico"])
})
