import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { handNumbersIn, handShown, heldReward, journey } from "../dsl"

/**
 * THE INDEX BEGINS WHERE THE MOVES BEGIN (v1.436.10). The page's list of contents hung from the search at the top of the window whatever stood
 * under the map, so at rest its first entries stood beside the map and its last beside nothing. Held here, by the page's own boxes:
 *   LEVEL   at rest its title is on one line with the moves' title and its first entry with the heads of the cards; what is left of it under that
 *           scrolls inside it, down to 12 px over the window's foot, and its last entry answers a press
 *   UP      it goes up with the page, to the pixel, and stays under the search once it is there, every entry of it seen: by the page's own pass, and
 *           on a dense screen tied to the scroll (reading.css says why there are two). NOT SEEN HERE: a frame the browser shows ahead of the script
 *   NONE    without a row of moves it keeps that line, which is where the page's first thing stands then; a page of ideas has no map above it,
 *           and its index stands under the search as it did
 *   STILL   it stands there from its first frame: the article late, the choices late, a card pressed and the roll gone on, the drawer opened and
 *           shut, the window made another size
 *   NOTICE  a reward keeps its corner while the index is down, and stands left of it once it is up
 *   TWICE   a press on an entry moves the page, and the index with it, from under the pointer: the second press of two on one spot, by mouse or
 *           finger, within half a second, does nothing, neither on the map that came under it (a press there closes the page) nor on another entry.
 *           A press on the map where no index stood closes the page as ever, and so does one where it stood, once the half second is over
 *   AIR     18 px between your last card and the opponent's first, twice the step between two cards, on a phone too; nothing of it without threats
 * The rows that break each claim: `index-*` and `threats-air-*` in tests/artifacts/neural_app_mutants.mjs.
 */
type W = any
const PLACE = "/Positions/Side-Control/Top", FINISH = "/Submissions/Kimura/from-Side-Control/Attacker", CAUGHT = "/Submissions/Triangle-Choke/from-Triangle-Control/Defender"
const ROW = ".ng-reader-toc-row a"

/** in the page: `__look()`, the index and what it stands beside, now; `__frames`, the same from every frame that shows an index */
const watch = (page: Page) => page.addInitScript(() => {
  const w = window as any
  w.__look = () => {
    const a = w.__neural, r = a?._reader, t = a?._readerTocEl as HTMLElement | undefined
    if (!r || !t || t.hidden || !t.offsetHeight || getComputedStyle(t).visibility !== "visible" || getComputedStyle(r.root).visibility !== "visible") return null
    const op = a.optionsRef.current as HTMLElement, hand = !!op.children.length && a._handShown() && getComputedStyle(op).visibility === "visible" && r.game.contains(op)
    const under = [...document.querySelectorAll(".ng-logo,.ng-search")].filter((e) => getComputedStyle(e).visibility === "visible").map((e) => e.getBoundingClientRect()).filter((b) => b.height), root = r.root.getBoundingClientRect()
    const b = t.getBoundingClientRect(), row = op.getBoundingClientRect().top
    return { top: b.top, bottom: b.bottom, left: b.left, stop: Math.max(root.top, ...under.map((q) => q.bottom + 12)), row: hand ? row : null, scroll: r.root.scrollTop as number,
      over: t.scrollHeight - t.clientHeight, fade: t.getAttribute("data-toc-fade"), H: innerHeight, W: innerWidth, path: r.path as string, fold: a._fold() as boolean }
  }
  w.__frames = []
  // (read once the frame has been painted, in the task after it: inside it the page's own passes are still to come)
  const after = new MessageChannel()
  after.port1.onmessage = () => { try { const l = w.__look(); if (l) w.__frames.push(l) } catch { /* the page is still coming */ } }
  requestAnimationFrame(function each() { after.port2.postMessage(0); requestAnimationFrame(each) })
})
type Look = { top: number; bottom: number; left: number; stop: number; row: number | null; scroll: number; over: number; fade: string | null; H: number; W: number; path: string; fold: boolean }
const look = (page: Page): Promise<Look> => page.evaluate(() => (window as W).__look())
const frames = (page: Page): Promise<Look[]> => page.evaluate(() => (window as W).__frames.splice(0))

async function at(page: Page, url: string, { state, before }: { state?: Record<string, unknown>; before?: (p: Page) => Promise<unknown> } = {}) {
  const j = journey(page)
  await watch(page)
  await j.boot(url, { ...(state ? { initialState: state } : {}), beforeNavigate: async (p) => {
    await p.route("**/static/neural/content/*.json", (r) => r.fulfill({ contentType: "application/json",
      body: readFileSync(resolve(__dirname, "../../source/public/static/neural/content", new URL(r.request().url()).pathname.split("/").pop()!), "utf8") }))
    await before?.(p)
  } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.readerLayoutSettled(); await j.advance(50)
  return j
}
const settle = async (j: ReturnType<typeof journey>) => { await j.advance(50); await j.readerLayoutSettled(); await j.advance(50) }
/** the middle of a line of words, as the words stand (a box may be taller than its line) */
const line = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => { const g = document.createRange(); g.selectNodeContents(e.firstChild!); const b = g.getClientRects()[0]; return (b.top + b.bottom) / 2 })

for (const [width, height, least] of [[1440, 900, 6], [1920, 1080, 6], [1366, 768, 6], [1440, 520, 5]] as const) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } })
  test(`LEVEL ${width}x${height}: at rest the index's title is on the moves' line, its first entry beside the heads of the cards, the rest within reach`, async ({ page }) => {
    const j = await at(page, PLACE)
    await handShown(page, PLACE); await settle(j)
    const l = await look(page)
    expect(l.row, "premise: a row of moves is up").not.toBeNull()
    expect(l.top - l.row!, `the index begins with the row ${JSON.stringify(l)}`).toBeCloseTo(10, 0)
    expect(Math.abs(await line(page, ".ng-reader-toc h2") - await line(page, '[data-choice-group="you"] > div')), "its title and the moves' title are one line").toBeLessThanOrEqual(1.5)
    const [entry, card] = [await line(page, ROW), await page.locator(".ng-choice-card").first().evaluate((e) => e.getBoundingClientRect().top)]
    expect(entry - card, "its first entry stands beside the heads of the cards").toBeGreaterThan(4)
    expect(entry - card, "its first entry stands beside the heads of the cards").toBeLessThan(44)
    expect(l.H - l.bottom, "it ends 12 px over the window's foot").toBeCloseTo(12, 0)
    const seen = await page.locator(ROW).evaluateAll((as) => { const b = as[0].closest("nav")!.getBoundingClientRect(); return as.filter((a) => a.getBoundingClientRect().bottom <= b.bottom).length })
    expect(seen, "entries whole in view at rest").toBeGreaterThanOrEqual(least)
    expect(l.fade, "and it fades where there are more").toBe("b")
    // the rest of it: a wheel over it moves the index and not the page, and the last entry is there for a press
    await page.mouse.move(l.left + 60, l.top + 90)
    for (let i = 0; i < 4; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(40) }
    await expect.poll(async () => (await look(page)).fade, { message: "its end is reached by a wheel over it" }).toBe("t")
    expect((await look(page)).scroll, "and the page has not moved").toBe(0)
    const last = page.locator(ROW).last(), box = (await last.boundingBox())!
    expect(await last.evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + 24, (b.top + b.bottom) / 2)) }), "its last entry owns its place").toBe(true)
    await page.mouse.click(box.x + 24, box.y + box.height / 2); await settle(j)
    expect((await look(page)).scroll, "a press on it goes to its section").toBeGreaterThan(300)
  })
})

for (const tied of [true, false]) test.describe(tied ? "1440x900, a dense screen" : "1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: tied ? 2 : 1 })
  test(`UP: the index goes up with the page and stays under the search, ${tied ? "tied to its scroll" : "by the page's own pass"}`, async ({ page }) => {
    const j = await at(page, PLACE)
    await handShown(page, PLACE); await settle(j)
    expect(await page.evaluate(() => (window as W).__neural._readerTocEl.getAnimations().length), "premise: which of the two moves it").toBe(tied ? 1 : 0)
    const rest = await look(page), way = rest.top - rest.stop
    expect(way, "premise: it has a way to go").toBeGreaterThan(300)
    for (const s of [40, 200, Math.floor(way) - 3, Math.ceil(way) + 3, way + 500, 120, 0]) {
      await page.locator("[data-reader]").evaluate((e, s) => { e.scrollTop = s }, s); await settle(j)
      const l = await look(page)
      expect(Math.abs(l.scroll - s), `premise: the page is scrolled by ${s}`).toBeLessThanOrEqual(1)
      expect(l.top, `scrolled by ${s} it stands ${s < way ? "as much higher" : "under the search"} ${JSON.stringify(l)}`).toBeCloseTo(Math.max(rest.stop, rest.top - l.scroll), 0)
      expect(l.bottom, "its foot stays off the window's").toBeLessThanOrEqual(l.H - 11.5)
      if (s > way) expect([l.over <= 0, l.fade], "under the search every entry is seen").toEqual([true, null])
    }
    // the way there, frame by frame, by a real wheel over the page
    await frames(page); await page.mouse.move(700, 780)
    for (let i = 0; i < 16; i++) { await page.mouse.wheel(0, 45); await page.waitForTimeout(24) }
    await settle(j)
    const way1 = (await frames(page)).filter((l) => l.row != null)
    expect(new Set(way1.map((l) => Math.round(l.scroll))).size, "premise: the page was seen on its way").toBeGreaterThan(5)
    for (const l of way1) expect(Math.abs(l.top - Math.max(l.stop, l.row! + 10)), `no frame parts it from the row ${JSON.stringify(l)}`).toBeLessThanOrEqual(1.5)
  })
})

/** presses on one spot by the browser's own input, each with the time it says it came (`at`, ms): a slow machine cannot stretch the time between two */
async function presser(page: Page, finger: boolean) {
  const c = await page.context().newCDPSession(page)
  return async (x: number, y: number, at: number) => {
    const t = at / 1000
    if (finger) { await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }], timestamp: t }); await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: t + 0.03 }) }
    else for (const [type, dt] of [["mouseMoved", -0.01], ["mousePressed", 0], ["mouseReleased", 0.03]] as const) await c.send("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1, timestamp: t + dt })
  }
}
for (const [height, second] of [[900, "the map"], [520, "another entry"]] as const) for (const finger of [false, true]) test.describe(`1440x${height}, ${finger ? "finger" : "mouse"}`, () => {
  test.use({ viewport: { width: 1440, height }, hasTouch: finger })
  test(`TWICE: two presses on one spot of the index are one: the second meets ${second}, and does nothing (1440x${height}, ${finger ? "finger" : "mouse"})`, async ({ page }) => {
    const j = await at(page, PLACE), press = await presser(page, finger)
    await handShown(page, PLACE); await settle(j)
    await page.evaluate(() => { const w = window as W; w.__downs = []; addEventListener("pointerdown", (e) => w.__downs.push(e.timeStamp), true) })
    const now = () => page.evaluate(() => { const w = window as W, a = w.__neural, r = a._reader.root as HTMLElement
      return { path: location.pathname, open: getComputedStyle(r).visibility === "visible" && !!a._reader.articleEl.getClientRects().length, place: a.focusIdx as number, scroll: Math.round(r.scrollTop) } })
    const spot = async (entry = "card", from = 0) => { await page.locator("[data-reader]").evaluate((e, y) => { e.scrollTop = y }, from); await settle(j); return page.locator(`[data-toc-type="${entry}"] a`).evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left + 30, y: b.top + b.height / 2 } }) }
    const under = (x: number, y: number) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y)!; return e === (window as W).__neural.canvasRef.current ? "the map" : e.closest("[data-toc-type]")?.getAttribute("data-toc-type") ?? e.tagName }, [x, y])
    // (in a low window "Video", pressed twice with the page far down, met the map or a node of it before the index went with the page, too)
    const cases = second === "the map" ? [["card", 0]] as const : [["card", 0], ["videos", 1500]] as const
    for (const [entry, from] of cases) for (const gap of [150, 300, 500]) {
      const { x, y } = await spot(entry, from), t0 = Date.now(); await page.evaluate(() => { (window as W).__downs.length = 0 })
      expect(await under(x, y), "premise: the first press is on the entry").toBe(entry)
      await press(x, y, t0); await settle(j)
      const went = await now(), meets = await under(x, y)
      expect(Math.abs(went.scroll - from), "premise: it took the page to its section").toBeGreaterThan(300)
      if (second === "the map") expect(meets, "premise: the index has gone from under the pointer").toBe("the map")
      else expect([entry, "the map"], `premise: another entry has come under the pointer: ${meets}`).not.toContain(meets)
      await press(x, y, t0 + gap); await settle(j)
      const [d0, d1] = await page.evaluate(() => (window as W).__downs as number[])
      expect(Math.abs(d1 - d0 - gap), `premise: the app sees the two ${gap} ms apart`).toBeLessThan(20)
      expect(await now(), `${entry}: ${gap} ms after the first the second did nothing: the page is open where the first took it`).toEqual(went)
    }
    if (second !== "the map") return
    // the half second over, that spot is the map's again: the first press there closes the page, as a press on the map does
    const { x, y } = await spot(), t0 = Date.now(); await press(x, y, t0); await settle(j)
    expect(await under(x, y), "premise: the map is under the pointer").toBe("the map")
    await press(x, y, t0 + 700); await settle(j)
    expect((await now()).path, "700 ms after it a press there closes the page, as ever").toBe("/")
  })
})

test.describe("1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("TWICE: right after a press in the index a press on the map elsewhere closes the page as ever", async ({ page }) => {
    const j = await at(page, PLACE), press = await presser(page, false)
    await handShown(page, PLACE); await settle(j)
    const to = await page.locator('[data-toc-type="card"] a').evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left + 30, y: b.top + b.height / 2 } }), t0 = Date.now()
    await press(to.x, to.y, t0); await settle(j)
    const bare = await page.evaluate(() => { const a = (window as W).__neural, c = a.canvasRef.current   // left of the column, where no node takes a press
      for (let y = 160; y < 700; y += 20) for (let x = 90; x < 200; x += 10) if (document.elementFromPoint(x, y) === c && a._pickAt(x, y)[0] < 0) return { x, y }
      return null })
    expect(bare, "premise: a bare spot of the map left of the column").not.toBeNull()
    await press(bare!.x, bare!.y, t0 + 300); await settle(j)
    expect(await page.evaluate(() => location.pathname), "300 ms after a press in the index").toBe("/")
  })
})

test.describe("1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("NONE: with the moves put away the index stays where it stood, and that is where the page's first thing is", async ({ page }) => {
    const j = await at(page, PLACE)
    await handShown(page, PLACE); await settle(j)
    const rest = await look(page)
    await frames(page)
    await j.clickByMouse("[data-hand-close]", "the moves' ✕"); await settle(j)
    const said = page.locator('[data-hidesec-notice="hand"]')
    await expect(said, "premise: the moves are away, and their message says so").toBeVisible()
    expect(Math.abs(await line(page, ".ng-reader-toc h2") - await said.evaluate((e) => { const b = e.getBoundingClientRect(); return (b.top + b.bottom) / 2 })), "its title is level with the message").toBeLessThanOrEqual(4)
    await page.mouse.move(700, 300)   // (a message stays while the pointer is on it)
    await expect(said, "the message goes").toBeHidden({ timeout: 9000 }); await settle(j)
    const l = await look(page), film = await page.locator("[data-land-media-slot]").evaluate((e) => e.getBoundingClientRect().top)
    expect(l.row, "premise: no row of moves").toBeNull()
    expect(Math.abs(l.top - film), "and then with the video, the first thing there is").toBeLessThanOrEqual(8)
    for (const f of await frames(page)) expect(Math.abs(f.top - rest.top), `no frame moved it ${JSON.stringify(f)}`).toBeLessThanOrEqual(1)
  })

  test("NONE: a page of ideas has no map above it, and its index stands under the search as before", async ({ page }) => {
    await at(page, "/Principles/Frames")
    const l = await look(page)
    expect(l.top, "under the search").toBeCloseTo(l.stop, 0)
    expect(l.fade, "with nothing cut off").toBeNull()
  })

  /** every frame that showed an index showed it on the row's line, and the page not scrolled that line is one */
  const still = (all: Look[], what: string) => {
    expect(all.length, `premise: ${what}: an index was seen`).toBeGreaterThan(3)
    for (const l of all) if (l.row != null) expect(Math.abs(l.top - Math.max(l.stop, l.row + 10)), `${what}: no frame parts it from the row ${JSON.stringify(l)}`).toBeLessThanOrEqual(1.5)
    const lines = [...new Set(all.filter((l) => l.fold && !l.scroll).map((l) => Math.round(l.top)))]
    expect(lines.length, `${what}: one place from its first frame (${lines.join(", ")})`).toBe(1)
  }
  const late = (ms: number) => new Promise((r) => setTimeout(r, ms))
  test("STILL: the article late, then the choices late: the index comes in its place", async ({ page }) => {
    let j = await at(page, FINISH, { before: (p) => p.route(/\/Submissions\/Kimura\/from-Side-Control/, async (r) => { if (r.request().resourceType() !== "document") await late(1300); await r.fallback() }) })
    await handShown(page, FINISH); await settle(j)
    still(await frames(page), "the article late")
    j = await at(page, "/Submissions/Armbar/from-Mount/Attacker", { before: (p) => p.route("**/submission-details/*.json*", async (r) => { await late(2500); await r.continue() }) })
    await handShown(page, "the late choices"); await settle(j)
    still((await frames(page)).filter((l) => /Armbar/.test(l.path)), "the choices late")
  })
  test("STILL: a card pressed and the roll gone on", async ({ page }) => {
    const j = await at(page, PLACE)
    await handShown(page, PLACE); await settle(j); await frames(page)
    const from = await page.evaluate(() => (window as W).__neural._reader.path)
    await page.locator(".ng-choice-title-button").first().click()
    for (let i = 0; i < 40; i++) { await j.advance(400); if (i > 6 && await page.evaluate((from) => { const a = (window as W).__neural; return a._reader.path !== from && a._reader.root.dataset.readerReady === "true" && !!a._handShown() && a.optionsRef.current.children.length > 0 }, from)) break }
    await settle(j)
    const all = await frames(page)
    expect(new Set(all.map((l) => l.path)).size, "premise: the roll went on to another place").toBeGreaterThan(1)
    still(all, "a card pressed")
  })
  test("NOTICE: a reward keeps its corner while the index is down, and stands left of it once it is up", async ({ page }) => {
    const j = await at(page, PLACE)
    await handShown(page, PLACE)
    await page.evaluate(() => { const a = (window as W).__neural; for (let i = 0; i < 9 && a._challengeRewardEl; i++) a._challengeRewardDismiss() }); await settle(j)
    await page.evaluate(() => (window as W).__neural.queueChallengeReward("patch", "white-foundations"))
    await expect(page.locator(".ng-challenge-reward"), "premise: a notice is up").toBeVisible(); await heldReward(page)
    const both = () => page.evaluate(() => { const n = document.querySelector(".ng-challenge-reward")!.getBoundingClientRect(), t = (window as W).__neural._readerTocEl.getBoundingClientRect(); return { corner: innerWidth - n.right, foot: n.bottom, clear: t.left - n.right, top: t.top } })
    const down = await both()
    expect(down.corner, "20 px from the window's edge, where it stands without an index").toBeCloseTo(20, 0)
    expect(down.top, "premise: the index is far under it").toBeGreaterThan(down.foot + 12)
    for (const s of [380, 440, 480, 700]) {
      await page.locator("[data-reader]").evaluate((e, s) => { e.scrollTop = s }, s); await settle(j)
      const l = await both()
      const beside = l.clear > 0
      if (!beside) expect(l.top - l.foot, `scrolled by ${s} the two do not touch: over it ${JSON.stringify(l)}`).toBeGreaterThanOrEqual(12)
      expect(beside ? l.clear : l.corner, `scrolled by ${s} the two do not touch: in its corner, or 12 px left of it ${JSON.stringify(l)}`).toBeCloseTo(beside ? 12 : 20, 0)
      if (s === 700) expect(beside, "up, the notice stands left of it").toBe(true)
    }
  })
})

test.describe("1920x1080", () => {
  test.use({ viewport: { width: 1920, height: 1080 } })
  test("STILL: the drawer opened and shut, and the window made another size", async ({ page }) => {
    const j = await at(page, PLACE)
    await handShown(page, PLACE); await settle(j); await frames(page)
    const a = (f: string) => page.evaluate(f)
    for (const [press, to] of [[".ng-logo", 1], [".ng-explorer-close", 0]] as const) {
      await j.clickByMouse(press)
      for (let i = 0; i < 60 && await a("window.__neural.uiShift") !== to; i++) await j.advance(200)
      await settle(j)
    }
    const all = await frames(page)
    expect(Math.max(...all.map((l) => l.stop)) - Math.min(...all.map((l) => l.stop)), "premise: the open drawer took the search away, whose foot the index stops under").toBeGreaterThan(20)
    for (const l of all) if (l.row != null) expect(Math.abs(l.top - (l.row + 10)), `the drawer: no frame parts it from the row ${JSON.stringify(l)}`).toBeLessThanOrEqual(1.5)
    expect(new Set(all.map((l) => Math.round(l.top))).size, "the drawer: one place in every frame").toBe(1)
    await page.setViewportSize({ width: 1440, height: 800 }); await settle(j)
    const l = await look(page)
    expect(l.top - l.row!, "another window: with the row again").toBeCloseTo(10, 0)
    expect(l.H - l.bottom, "and 12 px over its foot").toBeCloseTo(12, 0)
  })
})

/** The cards of a hand as they lie, in the row's own order. */
const cards = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, R = (e: Element) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, h: b.height } }, row = a.optionsRef.current as HTMLElement
  const of = (who: string) => [...row.querySelectorAll(`[data-choice-group="${who}"] .ng-choice-card`)].map(R)
  const head = row.querySelector('[data-choice-group="opponent"] > div'), g = head && document.createRange(); if (g) g.selectNodeContents(head!)
  return { you: of("you"), them: of("opponent"), head: g ? g.getBoundingClientRect().left : null, groups: row.children.length, W: innerWidth }
})
for (const [width, height] of [[1440, 900], [390, 691]] as const) test.describe(`the row at ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, ...(width < 600 ? { hasTouch: true, isMobile: true } : {}) })
  for (const [url, what] of [[PLACE, "a place"], [FINISH, "a finish"], [CAUGHT, "caught in one"]] as const) test(`AIR ${width}: ${what}: 18 px before the opponent's threats, 9 between any two cards`, async ({ page }) => {
    const j = await at(page, url)
    await handNumbersIn(page); await handShown(page, url); await settle(j)
    const c = await cards(page)
    expect([c.you.length > 0, c.them.length > 0], "premise: both groups lie there").toEqual([true, true])
    expect(c.them[0].l - c.you[c.you.length - 1].r, "18 px between yours and theirs").toBeCloseTo(18, 1)
    for (const g of [c.you, c.them]) for (let i = 1; i < g.length; i++) expect(g[i].l - g[i - 1].r, "9 px between two cards of one side").toBeCloseTo(9, 1)
    for (const k of [...c.you, ...c.them]) expect(k.w, "every card as wide as it was").toBeCloseTo(174, 1)
    expect(c.head! - c.them[0].l, "their title stands over their first card").toBeCloseTo(3, 0)
    if (width < 600 && c.you.length === 1) expect(c.them[0].r, "their first card is whole on a phone's screen").toBeLessThanOrEqual(width - 12)
  })
  test(`AIR ${width}: without the opponent nothing of the gap stays: your cards alone, in the middle`, async ({ page }) => {
    const j = await at(page, FINISH, { state: { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } } })
    await handShown(page, FINISH); await settle(j)
    const c = await cards(page), row = await page.evaluate(() => { const e = (window as W).__neural.optionsRef.current as HTMLElement, b = e.getBoundingClientRect(), s = getComputedStyle(e); return { l: b.left + parseFloat(s.paddingLeft), r: b.right - parseFloat(s.paddingRight) } })
    expect([c.you.length > 0, c.them.length, c.groups], "premise: your cards alone").toEqual([true, 0, 1])
    expect(c.you[0].l - row.l, "as much room on both sides").toBeCloseTo(row.r - c.you[c.you.length - 1].r, 0)
  })
})
