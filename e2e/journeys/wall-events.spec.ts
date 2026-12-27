import { expect, test, type Page, type Route } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * WALLEV1 (v1.404.0): the allowance's wall says what happens at it, through the app's one capture path (`track`, app.src.jsx)
 * and its `neural_<noun>_<verb>` naming. neural/src/meter.src.js ("WALLEV1") says what is sent and why; the reader sends it
 * (neural/src/reader.src.js, `wallSeen` and `wallPress`).
 *   neural_wall_shown   once per page the reader opens and shows walled; a re-render of the same open sends nothing
 *   neural_wall_action  once per press of a control on the wall, `action` naming the control
 * Both carry exactly: variant "neural" (every app event's), surface, signed_in, section, used, limit; the action adds `action`.
 * TWO SURFACES:
 *   app   the app's own wall (`wallUp`): `?meter=on` for one visit and a spent month stored, as reading-meter.spec.ts does;
 *   page  the wall the edge serves: site/allowance-edge.mjs's OWN code runs here, in the test's process, on every article
 *         request the browser makes (the navigation and the reader's own fetches), with the hold on, over the D1 stand-in
 *         (tests/_fake_d1.mjs) and a connection whose one page is spent (METER_VISITOR_LIMIT 1 × METER_NET_FACTOR 1). The app
 *         boots on the held page and shows the edge's wall in its reader, in the tile that holds the opening paragraph.
 * THE CLAIMS:
 *  1. With the hold off, on both, nothing is sent, read off the same queue that the hold switched on fills in the same state
 *     (one switch at a time: each sends one neural_wall_shown of its own surface), so the 0 is a reading.
 *  2. App: one neural_wall_shown with its properties; a re-render of the same page sends nothing; every control on the wall is
 *     a named one (Keep playing, the self-host line, a link), and each press sends one neural_wall_action naming it; the next
 *     walled page is a new view with its own neural_wall_shown, `signed_in` read from the auth façade at that moment.
 *  3. Page: the same for the edge's wall: its count is the edge's verdict's; its controls are the self-host line and the opening
 *     paragraph's links, and its tile has no ✕ (WALL2). A press off the wall (the index's row) sends nothing.
 *  4. Page: a press on another tile beside the wall (Related principles: its ✕, its Undo) sends nothing; the wall's own control
 *     (its self-host line), in the same state, sends one.
 *  5. WALL2, ruling (a) on WALLEV1's finding 1: with "How it works" closed by the reader (`readerSection.overview` false), a held
 *     page still shows the edge's wall in that tile, laid out, with no ✕, and its index row open; the setting stays false, and on
 *     the same page served whole (the hold off), in the same session, the tile stays closed as the reader chose.
 * THE SELF-HOST LINE (WALL2): one muted underlined text link at the foot of both walls, to the repository's page in a new tab;
 * its press is `self_host`, never also "link". The harness aborts the new tab's request (the route below), so only the tab opening
 * is seen.
 * HARNESS: the DSL aborts every remote request, so the SDK's delivery is outside these claims. The spy is the PostHog queue, an
 * array (path-visit-telemetry.spec.ts says why: keyed and keyless builds alike). The harness has no edge, hence the route.
 * The day is the app's own seam (`__NG_EPOCH_DAY__`), 15 Dec 2026, and the edge's clock is the same day.
 * Mutants: the foot.
 */

type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const DAY = Date.UTC(2026, 11, 15) / 864e5, MONTH = "2026-12", NOW = new Date("2026-12-15T12:00:00Z")
const SPENT = JSON.stringify({ m: MONTH, p: Array.from({ length: 30 }, (_, i) => "/Positions/Seed-" + i) })
const IP = "203.0.113.7"
const ARTICLE = /^\/(Positions|Transitions|Submissions)\//
// every control a wall could carry; each one found must be a named kind (`kind`), so a control added later without its own
// event fails here rather than going unreported
const CONTROLS = "a[href],button,summary,input,select,textarea,[role=button],[tabindex]:not([tabindex='-1'])"
// the pages: each one's opening paragraph links to another place (checked below, so a content change fails loudly). Few do:
// 3 of the 5,870 built article pages carry a link in the paragraph the edge keeps (16 Dec 2026)
const APP_PAGE = "/Transitions/Half-Guard-to-Demi-Guard/Attacker", PAGE_PAGE = "/Transitions/Open-Guard-to-Demi-Guard/Attacker"
// a technique page with a Related principles tile (related-principles.spec.ts reads it): a tile beside the wall
const HELD_BESIDE = "/Transitions/Hip-Bump-Sweep/Attacker"

/** Every neural_wall_* call the page made, in order: the event and its properties. */
const walls = (page: Page) => page.evaluate(() => [...(window as W).posthog]
  .filter((c: any) => c[0] === "capture" && /^neural_wall_/.test(c[1])).map((c: any) => ({ event: c[1], ...c[2] })))
/** The wall's region (the app's wall, or the reader's tile holding the edge's) and each control in it a reader can reach, by kind. */
const controls = (page: Page, surface: "app" | "page") => page.evaluate(([surface, sel]) => {
  const region = surface === "app" ? document.querySelector("[data-meter-wall]")
    : [...document.querySelectorAll("[data-reader] .ng-section-card")].find((c) => c.querySelector("[data-allowance-wall]"))
  if (!region) return null
  // the controls a reader can reach: laid out and painted
  const shown = (c: Element) => { const r = c.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(c).visibility !== "hidden" }
  // the tile's ✕ and its message's two buttons stay named (WALLEV1's), so one coming back on the wall's tile fails the lists below
  return [...region.querySelectorAll(sel!)].filter(shown).map((c) => c.matches("[data-meter-action]") ? "keep_playing"
    : c.matches("[data-section-toggle]") ? "section_toggle" : c.matches("[data-hidesec-undo]") ? "section_undo" : c.matches("[data-hidesec-settings]") ? "section_settings"
    : c.matches("a[data-wall-host]") ? "self_host" : c.matches("a[href]") ? "link" : "UNNAMED " + c.outerHTML.slice(0, 120))
}, [surface, CONTROLS] as const)
/** Put a control's centre on screen (the reader scrolls), so the press is a real mouse at a measured point. */
const onScreen = (page: Page, sel: string) => page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "center" }), sel)
const REPO = "https://github.com/diogoseca/bjjgraph"
/** Press the self-host line in `scope` by mouse: it opens the repository's page in a new tab (aborted here), which is closed. */
async function selfHost(page: Page, j: ReturnType<typeof journey>, scope: string) {
  const sel = `${scope} a[data-wall-host]`
  expect(await page.locator(sel).count(), `one self-host line in ${scope}`).toBe(1)
  await expect(page.locator(sel), "the repository's page, in a new tab").toHaveAttribute("href", REPO)
  await expect(page.locator(sel)).toHaveAttribute("target", "_blank")
  expect(await page.locator(sel).evaluate((a) => a.closest(".ng-wall-host")?.nextElementSibling ?? null), "the line is at the wall's foot").toBeNull()
  // muted and underlined text, never a button: smaller than the wall's own words, in the muted grey
  const look = await page.locator(sel).evaluate((a) => { const c = getComputedStyle(a); return [a.tagName, c.textDecorationLine, c.fontSize, c.color] })
  expect(look, "a muted underlined text link").toEqual(["A", "underline", "13px", "rgb(139, 151, 176)"])
  await page.context().route((u) => u.hostname === "github.com", (r) => r.abort())
  await onScreen(page, sel)
  const tab = page.waitForEvent("popup")
  await j.clickByMouse(sel, "the self-host line")
  await (await tab).close()
}
const readerAt = (page: Page) => page.evaluate(() => { const r = (window as W).__neural?._reader; return r?.root.dataset.readerReady === "true" ? r.path as string : null })

test.beforeEach(async ({ page }) => {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
})

/** The PostHog queue as the spy (an init script, so the boot is seen too). */
const spy = async (page: Page) => page.addInitScript(() => {
  const queue: any = (window as any).posthog = []
  queue.capture = (...args: any[]) => queue.push(["capture", ...args])
})

/** The edge, in this process, on every article request: `on` is the hold. One page per connection, spent before the first.
 *  Install it AFTER the harness's own routes (a first boot's `beforeNavigate`, or after a first boot): Playwright asks the last
 *  registered route first, and the harness's catch-all, registered at the first boot, passes a local request straight on. */
async function edge(page: Page) {
  const { makeAllowance, countNetwork, networkOf } = await import(resolve(__dirname, "../../site/allowance-edge.mjs"))
  const { fakeD1 } = await import(resolve(__dirname, "../../tests/_fake_d1.mjs"))
  const db = fakeD1(), kept: Promise<unknown>[] = []
  await countNetwork(db, NOW, networkOf(IP), "/Positions/Seed-0", 1)
  const state = { on: true, held: 0, served: 0 }
  const mw = makeAllowance({ fetch: async () => { throw new Error("the journey's edge makes no subrequest") }, now: () => NOW })
  await page.route((url) => ARTICLE.test(url.pathname), async (route: Route) => {
    const req = route.request(), url = new URL(req.url())
    const res: Response = await mw({
      request: new Request("https://bjjgraph.org" + url.pathname + url.search, { method: req.method(), headers: {
        "user-agent": "Mozilla/5.0 (journey)", "CF-Connecting-IP": IP, "sec-fetch-mode": req.isNavigationRequest() ? "navigate" : "cors" } }),
      env: state.on ? { METER_HOLD: "on", METER_DB: db, METER_VISITOR_LIMIT: "1", METER_NET_FACTOR: "1" } : {},
      next: async () => {
        const r = await route.fetch(), headers = r.headers()
        for (const h of ["content-encoding", "content-length", "transfer-encoding"]) delete headers[h]
        return new Response(await r.body(), { status: r.status(), headers })
      },
      waitUntil: (p: Promise<unknown>) => { kept.push(p) },
    })
    const body = Buffer.from(await res.arrayBuffer())
    if (/state=over/.test(res.headers.get("x-bjj-allowance") || "")) state.held++; else state.served++
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body })
  })
  return { state, settle: () => Promise.all(kept) }
}

test("with the hold off nothing is sent; switched on alone, each surface sends its one neural_wall_shown", async ({ page }) => {
  const j = journey(page)
  const arrive = async (path: string, meter: boolean) => {
    await j.boot(path + (meter ? "?meter=on" : ""), { preserveStorage: true, beforeNavigate: spy })
    await expect(page.locator(READY), `${path} renders`).toBeVisible({ timeout: 20_000 })
    await j.readerLayoutSettled()
    await j.advance(500)
  }
  await j.boot("/")
  await page.evaluate((v) => localStorage.setItem("bjj_meter", v), SPENT)
  const e = await edge(page)

  e.state.on = false
  await arrive(APP_PAGE, false)
  expect(await page.locator("[data-meter-wall],[data-allowance-wall]").count(), "both off: no wall").toBe(0)
  expect(await walls(page), "both off, a spent month stored and a spent connection: nothing sent").toEqual([])
  expect(e.state.served, "both off: the article requests went through the edge").toBeGreaterThan(0)
  expect(e.state.held, "both off: the edge held nothing").toBe(0)

  await arrive(APP_PAGE, true)
  expect((await walls(page)).map((w) => [w.event, w.surface]), "the app's hold on alone: its one wall, reported once").toEqual([["neural_wall_shown", "app"]])

  e.state.on = true
  await arrive(PAGE_PAGE, false)
  expect(e.state.held, "the edge's hold on alone: it held the page").toBeGreaterThan(0)
  expect((await walls(page)).map((w) => [w.event, w.surface]), "the edge's hold on alone: its one wall, reported once").toEqual([["neural_wall_shown", "page"]])
  await e.settle()
})

test("app: the wall is reported once with its properties, and each control on it once when pressed", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.evaluate((v) => localStorage.setItem("bjj_meter", v), SPENT)
  await j.boot(APP_PAGE + "?meter=on", { preserveStorage: true, beforeNavigate: spy })
  await expect(page.locator("[data-meter-wall]"), "the page is walled").toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  const props = { variant: "neural", app_version: expect.any(String), surface: "app", signed_in: false, section: "Transitions", used: 30, limit: 30 }
  expect(await walls(page), "one neural_wall_shown, exactly these properties").toEqual([{ event: "neural_wall_shown", ...props }])

  // a re-render of the same open (the reader renders its records again: a setting, a grade's count, a late index) sends nothing
  await page.evaluate(() => { const r = (window as W).__neural._reader; r.render(...r.last); r.sync() })
  await j.advance(300)
  expect(await page.locator("[data-meter-wall]").count(), "the re-render built the wall again").toBe(1)
  expect((await walls(page)).length, "a re-render is not a new view").toBe(1)

  const found = await controls(page, "app")
  expect(found?.filter((k) => k !== "link"), "the wall's controls: Keep playing, the self-host line, and the opening paragraph's links").toEqual(["keep_playing", "self_host"])
  expect(found?.filter((k) => k === "link").length, `${APP_PAGE}'s opening paragraph links on (the next view needs one)`).toBeGreaterThan(0)

  await onScreen(page, '[data-meter-action="play"]')
  await j.clickByMouse('[data-meter-action="play"]', "Keep playing")
  expect(await walls(page), "Keep playing: one action").toEqual([{ event: "neural_wall_shown", ...props }, { event: "neural_wall_action", ...props, action: "keep_playing" }])
  await selfHost(page, j, "[data-meter-wall]")
  expect((await walls(page)).slice(2), "the self-host line: one action, not also a link").toEqual([{ event: "neural_wall_action", ...props, action: "self_host" }])

  // the next walled page is a new view, and `signed_in` is the façade's answer when it is shown. Since WALL2 part 2 (v1.410.0) the
  // app's own meter walls a signed-in reader only when the account has a limit, so the account answers with one (an unlimited
  // account, and an answer that fails, are wall-proof.spec.ts's)
  await page.route("**/rest/v1/rpc/allowance_status", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ used: 0, limit: 30, renews: "2027-01-01" }) }))
  await page.evaluate(() => {
    const w = window as W; w.__wallAuth = w.__bjjAuth; w.__SUPABASE_URL = "https://db.test"; w.__SUPABASE_ANON_KEY = "anon"
    w.__bjjAuth = { ...(w.__bjjAuth || {}), isAuthenticated: () => true, getSession: () => Promise.resolve({ user: { id: "u-limited" }, accessToken: "tok" }) }
  })
  const link = "[data-meter-wall] .ng-meter-lead a[href]"
  const target = await page.evaluate((s) => new URL((document.querySelector(s) as HTMLAnchorElement).href).pathname, link)
  await onScreen(page, link)
  await j.clickByMouse(link, "a link in the wall's opening paragraph")
  await expect.poll(async () => { await j.advance(100); return readerAt(page) }, { timeout: 20_000, message: "the link opens its page" }).toBe(decodeURI(target).replace(/\/$/, ""))
  await j.readerLayoutSettled()
  await page.evaluate(() => { const w = window as W; w.__bjjAuth = w.__wallAuth })
  const after = await walls(page)
  expect(after.slice(0, 4), "the link: one action, then the next page's own wall").toEqual([
    { event: "neural_wall_shown", ...props }, { event: "neural_wall_action", ...props, action: "keep_playing" },
    { event: "neural_wall_action", ...props, action: "self_host" }, { event: "neural_wall_action", ...props, action: "link" }])
  expect(after.slice(4), "the next page: walled, reported once, signed in by the façade").toEqual([
    { event: "neural_wall_shown", ...props, signed_in: true, section: ARTICLE.exec(target)![1] }])
})

test("page: the edge's wall in the reader is reported once with the edge's count, and each control on its tile once when pressed", async ({ page }) => {
  const j = journey(page)
  let e!: Awaited<ReturnType<typeof edge>>
  await j.boot(PAGE_PAGE, { beforeNavigate: async (p) => { await spy(p); e = await edge(p) } })
  const wall = page.locator("[data-reader] [data-allowance-wall]")
  await expect(wall.first(), "the edge held the page, and the reader shows its wall").toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  await j.advance(500)
  expect(await wall.count(), "one wall in the reader (the page's own article, hidden under the app, holds the other copy)").toBe(1)
  const props = { variant: "neural", app_version: expect.any(String), surface: "page", signed_in: false, section: "Transitions", used: 1, limit: 1 }
  expect(await walls(page), "one neural_wall_shown, exactly these properties").toEqual([{ event: "neural_wall_shown", ...props }])
  expect(await page.locator("[data-meter-wall]").count(), "the app's own meter is off here").toBe(0)

  const found = await controls(page, "page")
  expect(found?.filter((k) => k !== "link"), "the tile's controls: the self-host line and the opening paragraph's links, no ✕ (WALL2)").toEqual(["self_host"])
  expect(found?.filter((k) => k === "link").length, `${PAGE_PAGE}'s opening paragraph links on (the next view needs one)`).toBeGreaterThan(0)
  const tile = "[data-reader] .ng-section-card:has([data-allowance-wall])"
  expect(await page.locator(`${tile} [data-section-toggle]`).count(), "the wall's tile carries no ✕: the wall always shows").toBe(0)

  await selfHost(page, j, tile)
  expect((await walls(page)).slice(1), "the self-host line: one action, not also a link").toEqual([{ event: "neural_wall_action", ...props, action: "self_host" }])

  // a control OFF the wall sends nothing: the reader's index row for this very tile (a link, through the same handler)
  const row = "#reader-contents a[data-section-link]"
  await expect(page.locator(row).first(), "the index lists the tile").toBeVisible()
  await j.clickByMouse(row, "the index's row")
  await j.advance(300)
  expect((await walls(page)).length, "a press off the wall is not a wall action").toBe(2)

  const link = `${tile} a[href]:not([data-wall-host])`
  const target = await page.evaluate((s) => new URL((document.querySelector(s) as HTMLAnchorElement).href).pathname, link)
  await onScreen(page, link)
  await j.clickByMouse(link, "a link in the opening paragraph")
  await expect.poll(async () => { await j.advance(100); return readerAt(page) }, { timeout: 20_000, message: "the link opens its page" }).toBe(decodeURI(target).replace(/\/$/, ""))
  await expect(wall.first(), "held too: the connection is spent").toBeVisible()
  await j.readerLayoutSettled()
  const next = { ...props, section: ARTICLE.exec(target)![1] }
  expect((await walls(page)).slice(2), "the link: one action, then the next page's own wall").toEqual([
    { event: "neural_wall_action", ...props, action: "link" }, { event: "neural_wall_shown", ...next }])

  // the next page's wall: no ✕ either, and its self-host line reports with the next page's properties
  expect(await page.locator(`${tile} [data-section-toggle]`).count(), "the next wall's tile carries no ✕").toBe(0)
  await selfHost(page, j, tile)
  expect((await walls(page)).slice(4), "the next wall's self-host line: one action").toEqual([{ event: "neural_wall_action", ...next, action: "self_host" }])
  expect(e.state.held, "every article request was the edge's to hold").toBeGreaterThan(1)
  await e.settle()
})

test("page: a press on another tile beside the wall is not a wall action; the wall's own, in the same state, is", async ({ page }) => {
  const j = journey(page)
  let e!: Awaited<ReturnType<typeof edge>>
  // a technique's page carries its Related principles tile (from the concepts index, not the article), held or not
  await j.boot(HELD_BESIDE, { beforeNavigate: async (p) => { await spy(p); e = await edge(p) } })
  const wall = page.locator("[data-reader] [data-allowance-wall]"), other = '[data-reader] .ng-section-card[data-section-type="principle-links"]'
  await expect(wall.first(), "the edge held the page").toBeVisible({ timeout: 20_000 })
  await expect(page.locator(other), "the tile beside the wall").toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect((await walls(page)).map((w) => w.event), "the wall, reported once").toEqual(["neural_wall_shown"])

  await onScreen(page, `${other} [data-section-toggle]`)
  await j.clickByMouse(`${other} [data-section-toggle]`, "the other tile's ✕")
  await expect(page.locator(`${other} [data-hidesec-undo]`), "its message").toBeVisible()
  await j.clickByMouse(`${other} [data-hidesec-undo]`, "its Undo")
  await j.readerLayoutSettled()
  expect((await walls(page)).length, "the other tile's ✕ and Undo are not wall actions").toBe(1)

  const tile = "[data-reader] .ng-section-card:has([data-allowance-wall])"
  await expect(wall.first(), "the wall stays").toBeVisible()
  expect(await page.locator(`${tile} [data-section-toggle]`).count(), "the wall's tile carries no ✕ (WALL2)").toBe(0)
  await selfHost(page, j, tile)
  expect((await walls(page)).slice(1).map((w) => w.action), "the control: the wall's own self-host line is one").toEqual(["self_host"])
  await e.settle()
})

test("page: How it works closed by the reader still shows the edge's wall, and the setting stays as the reader left it", async ({ page }) => {
  const j = journey(page)
  let e!: Awaited<ReturnType<typeof edge>>
  const closed = { v: 2, settings: { "readerSection.overview": false }, settingsAt: {} }
  const setting = () => page.evaluate(() => (window as W).__neural.get("readerSection.overview", true))
  await j.boot(PAGE_PAGE, { initialState: closed, beforeNavigate: async (p) => { await spy(p); e = await edge(p) } })
  const wall = page.locator("[data-reader] [data-allowance-wall]"), tile = "[data-reader] .ng-section-card:has([data-allowance-wall])"
  await expect(wall.first(), "the edge held the page, and the reader shows its wall").toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(await setting(), "premise: the reader closed How it works").toBe(false)
  expect(await page.locator(tile).getAttribute("data-section-type"), "premise: the wall is in How it works, the closed type").toBe("overview")
  const box = (await wall.first().boundingBox())!
  expect(box.width > 200 && box.height > 40, `the wall is laid out (${box.width}x${box.height})`).toBe(true)
  await expect(page.locator(tile), "its tile is open").toHaveAttribute("data-collapsed", "false")
  expect(await page.locator(tile).innerText(), "the wall's own words are on screen").toContain("New pages open again on")
  expect(await page.locator(`${tile} [data-section-toggle]`).count(), "no ✕ to close it again").toBe(0)
  await expect(page.locator(".ng-reader-toc-row[data-toc-type=overview]"), "its index row reads open").toHaveAttribute("data-collapsed", "false")
  expect((await walls(page)).map((w) => [w.event, w.surface]), "seen, and reported once").toEqual([["neural_wall_shown", "page"]])
  expect(await setting(), "the setting is not rewritten").toBe(false)

  // the control, same session and same setting: the same page served whole keeps How it works closed, as the reader chose
  e.state.on = false
  await j.boot(PAGE_PAGE, { preserveStorage: true, beforeNavigate: spy })
  await expect(page.locator(READY), "the page renders whole").toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(await page.locator("[data-allowance-wall]").count(), "served whole: no wall").toBe(0)
  await expect(page.locator('[data-reader] .ng-section-card[data-section-type="overview"]'), "a whole page keeps it closed").toBeHidden()
  await expect(page.locator(".ng-reader-toc-row[data-toc-type=overview]"), "its index row reads closed").toHaveAttribute("data-collapsed", "true")
  expect(await setting(), "still closed").toBe(false)
  expect(await walls(page), "no wall, nothing sent").toEqual([])
  await e.settle()
})

/*
 * MUTANTS (v1.404.0; 19 of 19 red, each one edit to one file, the app's rebuilt and served): the shown event never sent (all
 * four); sent on every render (app); sent for every page (hold off); Keep playing, a link, the tile's ✕, Undo and Settings each
 * silent (app; app and page; page and beside; page; page); `signed_in` not read from the façade (app); the app's count not
 * carried (app); the edge's wall not seen (hold off, page, beside); any press a wall action (page's index row, beside); a press
 * on any tile a wall action (beside); and in meter.src.js the slot misnamed, the address sent, no section, `signed_in` ignored
 * (app, page; tests/meter.test.mjs 9); in the edge, its wall without its count (page; tests/allowance_edge.test.mjs) and a held
 * page without postscript.js (tests/allowance_edge.test.mjs only: the harness here serves the analytics as a stand-in queue).
 * WALL2 (v1.405.0; 14 of 14 red, the same method, a clean control and the neighbouring reader specs green first): the wall's tile
 * keeps its ✕ (page, beside, closed); the tile shown by its setting alone (closed); the wall never found (page, beside, closed);
 * the setting rewritten when the wall shows (closed); the self-host line sent as "link" and sent twice (app, page, beside); the
 * app's wall without the line, and the line in the same tab (app); the action renamed (app, page, beside; meter 9); the edge's
 * line differing from the app's (meter 9); the edge's wall without the line, and the line in the same tab (page, beside; the
 * edge's held-page unit); the line not underlined, and not muted (app, page, beside).
 * NOT COVERED: an app that does not boot sends nothing (no JavaScript, a failed bundle), by design: the page has no capture of
 * its own. Browsers other than Chromium.
 */
