import { test, expect, type Page } from "@playwright/test"

/**
 * A FAILURE ON A VISITOR'S DEVICE IS TOLD (v1.431.0). A failure in the app's own files is one event, `neural_error_raised`, with its
 * kind and its place, and not one word of its message. Another file's failure is none, and neither is one on any address but the
 * live site and its preview, or in a browser under remote control. A start that breaks is told too: the app catches that one itself.
 *
 * HOW A TEST ASKS FOR IT, with no switch in the app. The built site under test is given out AS bjjgraph.org (`live`: every request is
 * answered here, none leaves this machine), and the browser says it is not under remote control. Two of the tests take one of the two away.
 * THE FAILURES ARE PLANTED: two functions are added to the end of the served neural.js, so the browser itself writes the stack a real
 * one would have, and a start is broken by one line at the head of `boot`. The first of them reads a list's name as JSON, whose error
 * quotes it. The library's stand-in says it has loaded, so a keyed build leaves it alone (page-views.spec.ts).
 *
 * Mutants: the `error-` rows of tests/artifacts/neural_app_mutants.mjs; what is told and what is not: tests/errors.test.mjs.
 * A RECORDED NON-KILL: the entry asking for errors.js at every failure leaves the last test green, because Chromium keeps a module that
 * failed to load and does not ask again by itself. That the app asks once is held by the units, which run the entry's own lines.
 * NOT COVERED: Firefox and Safari (their stacks are written out in the units), and the real library.
 */
type W = any
const LIVE = "https://bjjgraph.org", NAME = "Mei Lin's sweeps"
const PLANT = `
;window.__plant = function plant(text) { JSON.parse(text) };
;window.__plantLate = async function plantLate(text) { await 0; window.nothingHere[text]() };`
const events = (page: Page) => page.evaluate(() => (window as W).__events as [string, W][])
const raised = (page: Page) => page.evaluate(() => (window as W).__raised as string[])

async function live(page: Page, base: string, { host = LIVE, remote = false, start = false, noFile = false } = {}) {
  const asked: string[] = []
  await page.route("**/*", (r) => r.abort())   // whatever is not the site itself
  await page.route((u) => u.origin === host, async (r) => {
    const u = new URL(r.request().url())
    if (/\/app\/errors\.js$/.test(u.pathname)) { asked.push(u.pathname); if (noFile) return r.abort() }
    const got = await r.fetch({ url: base + u.pathname + u.search })
    let body: Buffer | string = await got.body()
    if (/\/app\/neural\.js$/.test(u.pathname)) {
      body = body.toString("utf8") + PLANT
      if (start) {
        expect(body.split("async boot(){").length, "premise: the start is there to be broken").toBe(2)
        body = body.replace("async boot(){", `async boot(){JSON.parse(${JSON.stringify(NAME)});`)
      }
    }
    return r.fulfill({ status: got.status(), contentType: got.headers()["content-type"], body })
  })
  await page.route("https://player.test/**", (r) => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: PLANT.replaceAll("__plant", "__foreign") }))
  await page.addInitScript((remote) => {
    const w = window as W; w.__events = []; w.__raised = []
    Object.defineProperty(Navigator.prototype, "webdriver", { configurable: true, get: () => remote })
    addEventListener("error", (e) => w.__raised.push(String(e.message))); addEventListener("unhandledrejection", (e) => w.__raised.push(String(e.reason)))
    w.posthog = { __loaded: true, init() {}, register() {}, push() {}, on() {}, capture(name: string, props: W) { if (name === "neural_error_raised") w.__events.push([name, props]) } }
  }, remote)
  await page.goto(host + "/Positions/Mount/Top")
  if (!start) await expect.poll(() => page.evaluate(() => !!(window as W).__neural?.nodes?.length), { message: "premise: the app is up", timeout: 45_000 }).toBe(true)
  return { asked }
}
/** raised as a visitor's press would, out of any call of ours; and the browser has heard it */
async function fail(page: Page, what: string, text = NAME) {
  const before = (await raised(page)).length
  await page.evaluate(([what, text]) => { setTimeout(() => (window as W)[what](text), 0) }, [what, text])
  await expect.poll(async () => (await raised(page)).length, { message: "premise: the browser heard the failure" }).toBe(before + 1)
}
/** the file that judges has come and has had its turn, so "none" is an answer */
const judged = (page: Page) => page.evaluate(async () => { await import((window as W).__neural._appAsset("errors.js")); await new Promise((r) => setTimeout(r, 50)) })
const place = (fn: string, host = LIVE) => new RegExp(`^at (async )?(\\S+\\.)?${fn} \\(${host.replaceAll(".", "\\.")}/static/neural/app/neural\\.js\\?v=[\\d.]+:\\d+:\\d+\\)$`)

// The page is still loading what it can do without when a short test ends: its requests are let go, not answered into a closed page.
test.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }))

test("a failure in the app's own file is told once, by its kind and its place, without a word of its message", async ({ page, baseURL }) => {
  const { asked } = await live(page, baseURL!)
  expect([await raised(page), asked], "premise: nothing has failed yet, and nobody has asked for the file").toEqual([[], []])
  await fail(page, "__plant")
  expect((await raised(page))[0], "premise: the browser's message quotes the name").toContain("Mei Lin")
  await expect.poll(() => events(page), { message: "a failure in our file is one event" }).toHaveLength(1)
  const version = await page.evaluate(() => (window as W).NG_APP_VERSION)
  expect(await events(page), "its kind, its place, and what every event carries").toEqual([["neural_error_raised", { variant: "neural", app_version: version, kind: "SyntaxError", at: expect.stringMatching(place("plant")) }]])
  await fail(page, "__plant"); await fail(page, "__plant", "another list")
  await judged(page)
  expect(await events(page), "the same failure again is not told again").toHaveLength(1)
  await fail(page, "__plantLate")
  await expect.poll(() => events(page), { message: "a refused promise is told as well" }).toHaveLength(2)
  const second = (await events(page))[1][1]
  expect([second.kind, second.at], "a refused promise: its kind and its place").toEqual(["TypeError", expect.stringMatching(place("plantLate"))])
  expect(JSON.stringify(await events(page)), "no word of a message").not.toMatch(/Mei|Lin|sweeps|JSON|undefined/)
  expect(asked.length, "the file is asked for once").toBe(1)
})

test("a failure in somebody else's file is not told", async ({ page, baseURL }) => {
  await live(page, baseURL!)
  // with `crossorigin`, so its errors come whole: without it the browser blanks them ("Script error."), and "none" would prove nothing
  await page.evaluate(() => new Promise<void>((res, rej) => { const s = document.createElement("script"); s.crossOrigin = "anonymous"; s.onload = () => res(); s.onerror = () => rej(Error("no player")); s.src = "https://player.test/player.js"; document.head.append(s) }))
  await fail(page, "__foreign"); await fail(page, "__foreignLate")
  expect((await raised(page))[0], "premise: its error came whole").toContain("Mei Lin")
  await judged(page)
  expect(await events(page), "somebody else's failure").toEqual([])
  await fail(page, "__plant")
  await expect.poll(() => events(page), { message: "and ours, right after it, is told" }).toHaveLength(1)
})

test("a start that breaks is told, though the app catches it itself", async ({ page, baseURL }) => {
  await live(page, baseURL!, { start: true })
  await expect(page.locator("#neural-progress-recovery"), "premise: the start broke, and its notice stands").toBeVisible({ timeout: 45_000 })
  await expect.poll(() => events(page), { message: "a start that broke is one event" }).toHaveLength(1)
  const [, told] = (await events(page))[0]
  expect([told.kind, told.at], "a start that broke: its kind and its place").toEqual(["SyntaxError", expect.stringMatching(place("boot"))])
})

test("a browser under remote control tells nothing", async ({ page, baseURL }) => {
  await live(page, baseURL!, { remote: true })
  await fail(page, "__plant"); await judged(page)
  expect(await events(page), "a browser under remote control").toEqual([])
})

test("another address tells nothing", async ({ page, baseURL }) => {
  await live(page, baseURL!, { host: "https://copy.test" })
  await fail(page, "__plant"); await judged(page)
  expect(await events(page), "a copy of the site elsewhere").toEqual([])
})

test("when the file that judges cannot be fetched, nothing happens and it is not asked for again", async ({ page, baseURL }) => {
  const { asked } = await live(page, baseURL!, { noFile: true })
  await fail(page, "__plant"); await fail(page, "__plantLate"); await fail(page, "__plant", "another list")
  await page.waitForTimeout(500)
  expect([asked.length, (await raised(page)).length, await events(page)], "asked for once, no failure of its own beside the three, no event").toEqual([1, 3, []])
})
