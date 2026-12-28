import { expect, test, type CDPSession } from "@playwright/test"
import { journey } from "../dsl"

/**
 * AN APP AND ITS READER LEAVE NOTHING BEHIND (LEAK1, v1.298.1). The reader of PR #456 counted 22 listeners on document and
 * window, the app's and the reader's, growing 1 → 2 → 3 over two remounts (69 → 91 → 113 in all), each keeping a dead app or
 * reader alive with its graph. Since v1.298.1 every page-wide listener of an app goes through `_on` (one AbortController a
 * life, aborted in `componentWillUnmount`) and every one of a reader through its `life` (aborted in `destroy()`), and
 * tests/page_listeners.test.mjs fails on a direct add in instance code. A heap walk then found two more holders, each enough
 * alone to keep a dead app: the reading stylesheet's link (spa-preserve, so it outlives its app; its `onload` kept the app,
 * and every app added another link) and the mount glue's `__ngRefs` (every ref every app made, read by nothing).
 *
 * What is read, by real navigation (Quartz's own router to a page and back: each mounts a new app):
 *   - every listener on document and window that our own scripts added (`/static/neural/app/`, told by the script's address
 *     through CDP), keyed by where it was added (target, type, capture, the handler's code place): never two at one place,
 *     and the same places at the end as at the start (a page's own listeners and Quartz's are not ours, and not counted);
 *   - the reading stylesheet's link: one;
 *   - the first app and its reader, held by a WeakRef: gone after a forced collection (CDP `HeapProfiler.collectGarbage`).
 *
 * MUTANTS, each built alone into the served bundle after a neutral control (the table and its date: docs/Changelog-Archive.md,
 * v1.298.1), each RED at the step named:
 *   L1 the app's teardown keeps its listeners (`_life` not aborted)    → at "never two of our listeners at one place"
 *   L2 the reader's destroy keeps its listeners (`life` not aborted)  → at "never two of our listeners at one place"
 *   L3 a link of the reading stylesheet an app                         → at "one link of the reading stylesheet"
 *   L4 the glue keeps every ref (`__ngRefs` back)                      → at "the first app is collected"
 *   L5 the link's `onload` kept (as it was)                            → at "the first app is collected"
 * LEAK1-R1 (the reader of PR #457):
 *   L6 (the reader's) the reduced-motion query's removal dropped       → at "the first app is collected" (and in the unit)
 *   L7 (the reader's) `downOn` not cleared in the reader's `destroy()` → at "the first app is collected": the first app's
 *       logo, pressed for real before the remounts, is the page's last pressed element, which the reader module keeps
 * NOT SEEN HERE: a listener left only in a state this walk does not reach (the local-only bar's `online`, a drag's
 * visibilitychange, a never-fired once): they go through `_on` like the rest, and the unit holds that.
 */

type W = any

/** every listener our own scripts have on document and window now, by the place it was added at */
async function listenersOf(cdp: CDPSession, urls: Map<string, string>) {
  const at = new Map<string, number>()
  for (const target of ["document", "window"]) {
    const { result } = await cdp.send("Runtime.evaluate", { expression: target })
    const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId! })
    for (const l of listeners as W[]) {
      const u = urls.get(l.scriptId) || ""
      if (!/\/static\/neural\/app\//.test(u)) continue
      const k = `${target} ${l.type}${l.useCapture ? " capture" : ""} ${u.replace(/^.*\/app\//, "").replace(/\?.*$/, "")}:${l.lineNumber}:${l.columnNumber}`
      at.set(k, (at.get(k) || 0) + 1)
    }
  }
  return at
}

test.describe("1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("two remounts leave nothing of the old apps: our listeners stay one a place, one reading link, the first app and its reader collected", async ({ page }) => {
    const cdp = await page.context().newCDPSession(page)
    const urls = new Map<string, string>()
    cdp.on("Debugger.scriptParsed", (e: W) => urls.set(e.scriptId, e.url))
    await cdp.send("Debugger.enable")
    const j = journey(page)
    await j.boot("/Positions/Mount")
    await j.advance(3000)
    const ours = () => listenersOf(cdp, urls)
    const links = () => page.evaluate(() => document.querySelectorAll('link[href*="/static/neural/app/reading.css"]').length)
    // the places counted on the app as it lands, before any press: the app at the end lands the same way (an app a press has
    // engaged has dropped its once-listeners of the first gesture and armed others; that is its state, not a leak). The
    // deferred bundle (gameplan.js) is brought in first by the app's own loader, as a press on the drawer would: its two
    // module-level listeners are once a page, so they stand at the start and at the end alike
    await page.evaluate(() => (window as W).__neural._ensureGameplanRuntime())
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._gameplanRuntime), { message: "premise: the deferred bundle is in", timeout: 30_000 }).toBe(true)
    const start = await ours()
    // A REAL PRESS ON THE FIRST APP (LEAK1-R1, the reader of PR #457): the reader module's once-a-page press listener keeps the
    // page's last pressed element (`downOn`), so a press on the first app's own logo leaves that element, and through its
    // listeners the app, to outlive the app, unless the reader's `destroy()` clears it (L7). The logo pressed by the mouse at
    // its measured point opens the drawer, and Esc (a key, no press) shuts it: the app stands as it did and its places compare,
    // and the logo stays the page's last pressed element
    const was = await page.evaluate(() => !!(window as W).__neural.deckShown)
    expect(was, "premise: the drawer is shut as the page lands").toBe(false)
    const p = await page.evaluate(() => { const el = document.querySelector(".ng-logo") as HTMLElement, b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return { x, y, on: el.contains(document.elementFromPoint(x, y)) } })
    expect(p.on, "premise: the press lands on the first app's logo").toBe(true)
    await page.mouse.click(p.x, p.y)
    await j.advance(400)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: the press opened the drawer").toBe(true)
    await page.keyboard.press("Escape")
    await j.advance(400)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: Esc shut it, as it was").toBe(false)
    expect(start.size, "premise: our listeners on document and window are read (a count that ran on nothing would read none)").toBeGreaterThanOrEqual(20)
    expect(await page.evaluate(() => !!(window as W).__neural._reader), "premise: the page's reader is up").toBe(true)
    await page.evaluate(() => { const a = (window as W).__neural; (window as W).__lkApp = new WeakRef(a); (window as W).__lkReader = new WeakRef(a._reader) })
    for (const step of ["to a page", "and back"] as const) {
      await page.evaluate(() => { (window as W).__neural.__lkOld = true })
      if (step === "to a page") await page.evaluate(() => (window as W).spaNavigate(new URL("/Positions/Side-Control", location.href)))
      // (the browser's Back was the second step until v1.430.14; the app answers that one itself now and mounts nothing, so the router brings it back)
      else await page.evaluate(() => (window as W).spaNavigate(new URL("/Positions/Mount", location.href)))
      await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a && !a.__lkOld && !!a.nodes && !!a.cam }), { message: `premise: ${step} mounted a new app`, timeout: 30_000 }).toBe(true)
      await page.evaluate(() => (window as W).__neural.advance(3000))
      const now = await ours()
      expect([...now].filter(([, n]) => n > 1), `${step}: never two of our listeners at one place (L1, L2)`).toEqual([])
    }
    const end = await ours()
    expect([[...start.keys()].filter((k) => !end.has(k)), [...end.keys()].filter((k) => !start.has(k))], "back on the first page: the same places as at the start, none gone, none added").toEqual([[], []])
    const n = await links()
    expect(n, "premise: the reading stylesheet was asked for").toBeGreaterThanOrEqual(1)
    expect(n, "one link of the reading stylesheet, whatever the number of apps (L3)").toBe(1)
    for (let i = 0; i < 3; i++) await cdp.send("HeapProfiler.collectGarbage")
    expect(await page.evaluate(() => [!!(window as W).__lkApp.deref(), !!(window as W).__lkReader.deref()]), "the first app is collected, and its reader (L4, L5, L6, L7)").toEqual([false, false])
  })
})

// THE SAME APP ANSWERS EVERY STEP (v1.430.14), so what one step adds, twelve would add twelve times.
test("twelve steps the app answers leave as many listeners as two did, one a place, in the same app", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page), urls = new Map<string, string>(); cdp.on("Debugger.scriptParsed", (e: W) => urls.set(e.scriptId, e.url)); await cdp.send("Debugger.enable")
  const j = journey(page), at = (path: string) => expect(page.locator('[data-reader][data-reader-ready="true"]')).toHaveAttribute("data-reader-path", path, { timeout: 30_000 }), A = "/Positions/Mount/Top", B = "/Principles/Frames"
  await j.boot(A); await at(A); await page.evaluate((b) => { const a = (window as W).__neural; a.__first = true; return a._readArticle(b, true, true) }, B); await at(B)
  const walk = async (n: number) => { for (let i = 0; i < n; i++) { await page.goBack(); await at(A); await page.goForward(); await at(B) } await j.advance(3000); return Object.fromEntries(await listenersOf(cdp, urls)) }
  const two = await walk(1); expect(Object.keys(two).length, "premise: our listeners are read").toBeGreaterThanOrEqual(20)
  const more = await walk(5)
  expect(more, "the same listeners at the same places").toEqual(two); expect(Object.entries(more).filter(([, n]) => n > 1), "never two at one place").toEqual([])
  expect(await page.evaluate(() => !!(window as W).__neural.__first), "premise: the app answered them all").toBe(true)
})
