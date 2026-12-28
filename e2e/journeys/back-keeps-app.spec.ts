import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * BACK AND FORWARD ARE ANSWERED ONCE, BY THE APP THAT IS UP (v1.430.14)
 *
 * Found by pressing today's app: Mount, a link to Reverse Mount, Back. The page of Mount stood after 3 to 22 ms; at 190 to 250 ms the
 * article, the hand and the map were all gone, the map built itself up as on a first visit, and the article was back at 1.3 to 1.5 s.
 * TWO LISTENERS ANSWERED ONE `popstate`: the app's, which opened the page at once, and the static page's router
 * (source/quartz/components/scripts/spa.inline.ts), which fetched the same page beside it, morphed the body and so mounted the app anew.
 * NOW the router has the one listener and asks the app first (`_step`): where the app opens the entry itself, the router does nothing. What
 * only an arrival can open (a category's page, a legal page, a shared list, any other page of the site) is the router's, whole, as before,
 * and so is every step on a page without the app.
 *
 * What is asserted is read from the page in every frame after the step (is there an article with words in it, is there a map, is it the
 * same app), never a flag of the listener's own.
 *
 * Broken versions (tests/artifacts/neural_app_mutants.mjs, `back-`), each caught here at the claim it names.
 */
type W = any
const MOUNT = "/Positions/Mount/Top", READY = '[data-reader][data-reader-ready="true"]'
const SITE_TITLE = "BJJ Graph - Free BJJ Study App and Technique Map"

/** From the step on, every frame: which app, is an article with words on the screen, is a map there. And who else asked for pages. */
const arm = (page: Page) => page.evaluate(() => {
  const w = window as W, log: W = (w.__step = { frames: [] as string[], at: 0, asked: [] as string[], nav: 0 }), first = w.__neural
  if (!w.__stepWired) {
    w.__stepWired = true
    const was = window.fetch; window.fetch = function (this: W, u: W, o: W) { const p = new URL(u?.url || String(u), location.href).pathname; if (!p.startsWith("/static/")) w.__step.asked.push(p); return was.call(this, u, o) } as W
    document.addEventListener("nav", () => { w.__step.nav++ })
  }
  addEventListener("popstate", () => { log.at = performance.now() }, { capture: true, once: true })
  const look = () => {
    if (w.__step !== log) return
    if (log.at) {
      const a = w.__neural, r = a?._reader, e = r?.articleEl as HTMLElement | undefined
      const words = !!e?.isConnected && e.getClientRects().length > 0 && getComputedStyle(r.root).visibility !== "hidden" && e.innerText.trim().length > 80
      const s = [a === first ? "the same app" : a ? "another app" : "no app", words ? "article" : "no article", a?.nodes?.length && a.canvas?.isConnected && a.canvas.width ? "map" : "no map"].join(", ")
      if (log.frames.at(-1) !== s) log.frames.push(s)
    }
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
})
/** The step, and what it did. `want`: the path of the article that is up at the end, null for none. */
async function step(page: Page, dir: "goBack" | "goForward", want: string | null, address = want) {
  await arm(page)
  await page[dir]()
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural, r = a?._reader; a?.nodes && a.cam && a.advance(100); return [location.pathname, r?.root.style.visibility === "hidden" ? null : r?.root.dataset.readerReady === "true" ? r.path : r ? "not yet" : null] }),
    { message: `${dir}: the entry's own page is up`, timeout: 30_000 }).toEqual([address, want])
  // (the router's own answer came at 190 to 250 ms: long enough for it, on a slow machine too)
  await page.waitForTimeout(1200)
  return page.evaluate(() => { const { frames, asked, nav } = (window as W).__step; return { frames, asked, nav } })
}
const KEPT = { frames: ["the same app, article, map"], asked: [], nav: 0 }
const head = (page: Page) => page.evaluate(() => ({ title: document.title, canonical: document.querySelector<HTMLLinkElement>("head link[rel=canonical]")?.href, description: document.querySelector<HTMLMetaElement>("head meta[name=description]")?.content, shared: document.querySelector<HTMLMetaElement>('head meta[property="og:url"]')?.content, data: [...document.querySelectorAll('head script[type="application/ld+json"]')].map((e) => e.textContent!.length) }))
/** the same, read from the page's own HTML as it is served: what a step must leave in the head */
const own = (page: Page, path: string) => page.evaluate(async (path) => {
  const d = new DOMParser().parseFromString(await (await fetch(path)).text(), "text/html").head, at = (q: string, a: string) => d.querySelector(q)?.getAttribute(a)
  return { title: d.querySelector("title")!.textContent!.trim(), canonical: at("link[rel=canonical]", "href"), description: at("meta[name=description]", "content"), shared: at('meta[property="og:url"]', "content"), data: [...d.querySelectorAll('script[type="application/ld+json"]')].map((e) => e.textContent!.length) }
}, path)
/** the address of one of the open page's own sections, some way down */
const section = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-reader-body] [data-source-id]")].filter((e) => /^H[23]$/.test(e.tagName) && e.getClientRects().length)[2]?.dataset.sourceId)
const up = async (page: Page, path: string) => { await expect(page.locator(READY)).toHaveAttribute("data-reader-path", path, { timeout: 30_000 }); await page.evaluate(() => (window as W).__neural.advance(3000)) }
/** Esc has closed the page: the address is the map's */
const shut = (page: Page) => expect.poll(() => page.evaluate(() => [location.pathname, !!history.state?.ngMap])).toEqual(["/", true])
/** a link of the article's own, pressed for real */
async function link(page: Page, j: ReturnType<typeof journey>, to: RegExp, touch = false) {
  const path = await page.evaluate((re) => {
    const e = [...document.querySelectorAll<HTMLAnchorElement>("[data-reader-body] a[href]")].find((x) => new RegExp(re).test(new URL(x.href).pathname) && new URL(x.href).pathname !== location.pathname && x.getClientRects().length > 0 && !x.closest("[hidden]"))
    document.querySelectorAll("[data-back-link]").forEach((x) => x.removeAttribute("data-back-link")); e?.setAttribute("data-back-link", ""); e?.scrollIntoView({ block: "center" }); return e ? new URL(e.href).pathname : null
  }, to.source)
  expect(path, `premise: the article has a link to ${to}`).not.toBeNull(); await j.readerLayoutSettled()
  if (touch) {
    const at = await page.locator("[data-back-link]").evaluate((e) => { const r = e.getClientRects()[0], x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, own: e.contains(document.elementFromPoint(x, y)) } })
    expect(at.own, "premise: the link is what a finger there meets").toBe(true); await page.touchscreen.tap(at.x, at.y)
  } else await j.clickByMouse("[data-back-link]", "the article's link")
  await expect.poll(() => page.evaluate(() => (window as W).__neural._reader?.root.dataset.readerReady === "true" && (window as W).__neural._reader.path === location.pathname && location.pathname)).not.toBe(false)
  await page.evaluate(() => (window as W).__neural.advance(3000))
  return new URL(page.url()).pathname
}
const open = (page: Page, path: string) => page.evaluate((path) => (window as W).__neural._readArticle(path, true, true), path)   // (what a row of Explore calls)

for (const size of [{ name: "phone", width: 390, height: 691, touch: true }, { name: "computer", width: 1440, height: 900, touch: false }]) test.describe(size.name, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })

  test("Back and Forward between two places: the same app, the article and the map there in every frame, the camera on its way from where it stood, the head the entry's own", async ({ page }) => {
    const j = journey(page), errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message))
    await j.boot(MOUNT); await up(page, MOUNT)
    const first = await own(page, MOUNT), other = await link(page, j, /^\/Positions\/(?!Mount)/, size.touch), pressed = await head(page), second = await own(page, other), entries = await page.evaluate(() => history.length)
    expect([pressed.canonical, pressed.title, second.canonical === first.canonical], "premise: a press leaves the canonical link of the page before, and the two pages have heads of their own").toEqual([first.canonical, second.title, false])
    // the camera, watched from the step on: its first frame is where it stood, and it comes to rest at the place
    const cam = () => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.focusIdx], s = a.W / a.cam.vw; return { x: a.cam.cx, y: a.cam.cy, vw: a.cam.vw, on: Math.round(a.W / 2 + (n.x - a.cam.cx) * s), at: n.id as string } })
    const stood = await cam()
    for (const [dir, want, was] of [["goBack", MOUNT, first], ["goForward", other, second]] as const) {
      const from = await cam()
      await arm(page); await page.evaluate(() => { const w = window as W; w.__cam = []; addEventListener("popstate", () => queueMicrotask(() => { const c = w.__neural.cam; w.__cam.push(c && [c.cx, c.cy, c.vw]) }), { capture: true, once: true }) })
      const did = await step(page, dir, want)
      expect(did, `${dir}: nothing goes away, no second answer`).toEqual(KEPT)
      expect(await head(page), `${dir}: the head is the entry's own (title, canonical link, description, shared address, data)`).toEqual(was)
      const began = await page.evaluate(() => (window as W).__cam[0])
      expect(began.map((v: number) => +v.toFixed(3)), `${dir}: the camera sets out from where it stood`).toEqual([from.x, from.y, from.vw].map((v) => +v.toFixed(3)))
      await page.evaluate(() => (window as W).__neural.advance(6000)); const rest = await cam()
      expect([rest.at === from.at, rest.on > 0 && rest.on < size.width], `${dir}: ...and comes to the place, which is on the screen`).toEqual([false, true])
    }
    expect((await cam()).at, "the way there and back ends where it began").toBe(stood.at)
    expect(await page.evaluate(() => history.length), "no entry added, none lost").toBe(entries)
    await step(page, "goBack", MOUNT); expect(await head(page), "back once more, after another page's head: the arrival's own again").toEqual(first); expect(errors).toEqual([])
  })

  test("a page closed to the bare map: Back is the page, Forward the map alone, in the same app", async ({ page }) => {
    const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
    await page.keyboard.press("Escape"); await page.evaluate(() => (window as W).__neural.advance(3000)); await shut(page)
    const entries = await page.evaluate(() => history.length)
    expect(await step(page, "goBack", MOUNT), "Back").toEqual({ ...KEPT, frames: expect.not.arrayContaining([expect.stringMatching(/another app|no app|no map/)]) })
    const did = await step(page, "goForward", null, "/")
    expect(did.frames.filter((f: string) => /another app|no app|no map/.test(f)), "Forward").toEqual([]); expect(did.asked).toEqual([])
    expect(await alone(page), "Forward: the map alone, with the site's own title").toEqual({ article: false, hand: 0, question: false, lit: 0, stands: null, title: SITE_TITLE })
    expect((await head(page)).canonical, "...and the canonical link is the site's root").toBe("https://bjjgraph.org/")
    expect(await page.evaluate(() => history.length)).toBe(entries)
  })
})
/** what of a place or a page is up */
const alone = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, on = (e: Element | null | undefined) => !!e?.isConnected && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden"; a.advance(2000)
  return { article: on(a._reader?.articleEl), hand: [...a.optionsRef.current.querySelectorAll("[data-tech]")].filter(on).length, question: on(a._landEl), lit: a._focusIdxSet?.size || 0, stands: a.focusIdx >= 0 ? a.nodes[a.focusIdx].id : null, title: document.title }
})

test("from a page of ideas Back onto the closed map leaves the map alone: its lights go with it", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
  await page.keyboard.press("Escape"); await shut(page)
  await open(page, "/Principles/Frames"); await up(page, "/Principles/Frames")
  await expect.poll(() => page.evaluate(() => (window as W).__neural._focusIdxSet?.size || 0), "premise: a page of ideas lights its techniques").toBeGreaterThan(3)
  const did = await step(page, "goBack", null, "/"); expect(did.frames.filter((f: string) => /another app|no app|no map/.test(f))).toEqual([]); expect(did.asked).toEqual([])
  expect(await alone(page), "the map alone, nothing lit").toEqual({ article: false, hand: 0, question: false, lit: 0, stands: null, title: SITE_TITLE })
  expect(await step(page, "goForward", "/Principles/Frames"), "...and Forward is the page again").toMatchObject({ asked: [], nav: 0 })
})

// A PAGE OF IDEAS LIGHTS ITS TECHNIQUES AND DIMS THE REST OF THE MAP, and the page after it is another page: whichever way it comes, by Back or
// by a link of the article's own (whose lights stayed before v1.430.14 too), the lights go with the page that lit them.
for (const [kind, path] of [["an idea", "/Principles/Frames"], ["a system", "/Systems/10th-Planet-Half-Guard-Bottom-System"]] as const) for (const way of ["Back", "a link"] as const)
  test(`from the page of ${kind}, ${way} onto a place: its lights go with it`, async ({ page }) => {
    const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT); await open(page, path); await up(page, path)
    const lit = () => page.evaluate(() => { const a = (window as W).__neural; a.advance(600); return { rings: a._focusIdxSet?.size || 0, of: a._conceptId || a._systemId || null } })
    await expect.poll(async () => (await lit()).rings, `premise: the page of ${kind} lights its techniques`).toBeGreaterThan(3)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: the drawer is shut").toBe(false)
    if (way === "Back") expect(await step(page, "goBack", MOUNT)).toEqual(KEPT); else await link(page, j, /^\/(Positions|Transitions|Submissions)\/./)
    expect(await lit(), "nothing of it stays lit").toEqual({ rings: 0, of: null })
    if (way === "Back") { await step(page, "goForward", path); await expect.poll(async () => (await lit()).rings, "...and Forward lights them again").toBeGreaterThan(3) }
  })

// WHERE THE PAGE STANDS AFTER A STEP: at its top, wherever it was left, as a page a step brought has always stood.
test("a page comes back at its top: from another page, from the closed map, from one of its own sections", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
  const top = () => page.evaluate(() => Math.round((window as W).__neural._reader.root.scrollTop)), down = async () => { await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 700 }); await expect.poll(top, "premise: read some way down").toBeGreaterThan(500) }
  await down(); await open(page, "/Positions/Side-Control/Top"); await up(page, "/Positions/Side-Control/Top"); await step(page, "goBack", MOUNT); expect(await top(), "from another page").toBe(0)
  await down(); await page.keyboard.press("Escape"); await shut(page); await step(page, "goBack", MOUNT); expect(await top(), "from the closed map").toBe(0)
  const id = await section(page)
  await page.evaluate((id) => { location.hash = id! }, id); await expect.poll(top, "premise: the section is some way down").toBeGreaterThan(100); await page.waitForTimeout(800)
  await step(page, "goBack", MOUNT); expect(await top(), "from one of its own sections").toBe(0)
  await step(page, "goForward", MOUNT); expect(await top(), "and Forward is at the section again").toBeGreaterThan(100)
})

// A TEST UNDER WAY IS LEFT AS ANY OTHER WAY OUT LEAVES IT: over, and nothing written of it.
test("Back during a belt test: the test is over, no attempt and no verdict, the page is there", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT); await open(page, "/Positions/Side-Control/Top"); await up(page, "/Positions/Side-Control/Top")
  await page.waitForFunction(() => !!(window as W).__neural?.curriculum, null, { timeout: 30_000 })
  const written = () => page.evaluate(() => { const a = (window as W).__neural; a._flushSave(); return { attempts: JSON.stringify(a.belts?.attempts || {}), won: JSON.stringify(a.belts?.won || {}), verdicts: a.beats.filter((b: W) => /^belt_test_(won|lost)$/.test(b.beat)).length } }), was = await written()
  await page.evaluate(() => { const a = (window as W).__neural; a.beltUnlocked = a.unitComplete = () => true; a.startBeltTest("white") })   // (who may start one is not what is asked here)
  expect(await page.evaluate(() => !!(window as W).__neural._beltTest), "premise: a test is under way").toBe(true)
  await expect.poll(() => page.evaluate(() => { (window as W).__neural.advance(1000); return location.pathname }), "premise: the test's place has an entry of its own").not.toBe("/Positions/Side-Control/Top")
  expect(await step(page, "goBack", "/Positions/Side-Control/Top")).toMatchObject({ asked: [], nav: 0 })
  expect([await page.evaluate(() => !!(window as W).__neural._beltTest), await written()], "over, with nothing written").toEqual([false, was])
})

for (const [kind, path] of [["an idea", "/Principles/Frames"], ["a lesson", "/Learning/BJJ-For-Beginners-Roadmap"], ["a system", "/Systems/10th-Planet-Half-Guard-Bottom-System"], ["a submission's family, which is no place on the map", "/Submissions/Americana"], ["a place without its side", "/Positions/Mount"]] as const)
  test(`Back onto the page of ${kind}: the same app, the page whole`, async ({ page }) => {
    const j = journey(page); await j.boot(path); await up(page, path); const first = await head(page), words = await page.locator("[data-reader-body]").innerText()
    await open(page, "/Positions/Side-Control/Top"); await up(page, "/Positions/Side-Control/Top")
    expect(await step(page, "goBack", path)).toEqual(KEPT); expect(await head(page)).toEqual(first)
    expect((await page.locator("[data-reader-body]").innerText()).slice(0, 400), "the page as it was").toBe(words.slice(0, 400))
    expect(await step(page, "goForward", "/Positions/Side-Control/Top")).toEqual(KEPT)
  })

test("what only an arrival can open is the router's, whole, as before: a category's page and a page that is no article", async ({ page }) => {
  const j = journey(page)
  for (const path of ["/Positions", "/Game-Over"]) {
    await j.boot(path); await open(page, MOUNT); await up(page, MOUNT); await arm(page); await page.goBack()
    await expect.poll(() => page.evaluate(() => { const w = window as W; return [w.__step.nav, !!w.__neural?.nodes, location.pathname] }), { timeout: 30_000 }).toEqual([1, true, path])
    expect(await page.evaluate(() => (window as W).__step.asked), `${path}: asked for once, by the router`).toEqual([path])
    expect(await page.evaluate(() => (window as W).__step.frames.at(-1)), "in a new app").toContain("another app")
  }
})

test("Back onto a shared list is the router's: the list is there again, in a new app", async ({ page }) => {
  const shell = readFileSync(resolve(__dirname, "../../source/public/l.html")), j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
  await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))   // (Cloudflare's own rewrite)
  const [code, id] = await page.evaluate(() => { const a = (window as W).__neural, id = a.nodes.find((n: W) => n.ty === "submissions").id, l = a.newList("Spec"); a.addToList(id, l); return [a.listShareCode(l), id] as [string, string] })
  await page.evaluate((code) => { (window as W).__neural.__first = 1; (window as W).spaNavigate(new URL("/l/" + code, location.href)) }, code)
  const shown = () => expect(page.locator(`[data-shared-item="${id}"]`), "the shared list is on the screen").toBeVisible({ timeout: 30_000 })
  await shown(); await page.evaluate(() => { (window as W).__neural.__first = 2 }); await open(page, MOUNT); await up(page, MOUNT)
  await page.goBack(); await shown(); expect(await page.evaluate(() => [location.pathname.startsWith("/l/"), (window as W).__neural.__first ?? null])).toEqual([true, null])
})

test("a page that does not come: the map and the app stay, the page says so, and Retry brings it", async ({ page }) => {
  const j = journey(page); await j.boot("/Principles/Frames"); await up(page, "/Principles/Frames")
  // (a soft step of the router's: a new app, whose reader has not read the first page)
  await page.evaluate(() => { (window as W).__neural.__first = true; (window as W).spaNavigate(new URL("/Positions/Mount/Top", location.href)) })
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first })).toBe(true); await up(page, MOUNT)
  await page.route((u) => u.pathname === "/Principles/Frames", (r) => r.abort()); await arm(page); await page.goBack()
  await expect(page.locator("[data-reader-retry]")).toBeVisible({ timeout: 30_000 }); expect(await page.evaluate(() => location.pathname)).toBe("/Principles/Frames")
  expect(await page.evaluate(() => (window as W).__step.frames.filter((f: string) => !/the same app.* map$/.test(f)))).toEqual([])
  await page.unroute((u) => u.pathname === "/Principles/Frames").catch(() => {}); await page.unrouteAll({ behavior: "ignoreErrors" })
  await page.locator("[data-reader-retry]").click(); await up(page, "/Principles/Frames")
})

test("without the app Back is the static page's own", async ({ page }) => {
  await page.route(/\/static\/neural\/app\/neural\.js/, (r) => r.abort()); await page.goto(MOUNT)
  await expect(page.locator("article").first()).toBeVisible({ timeout: 30_000 }); const title = await page.title()
  await page.evaluate(() => (window as W).spaNavigate(new URL("/Positions/Side-Control", location.href))); await expect(page).toHaveTitle(/^Side Control/)
  await page.goBack(); await expect(page).toHaveTitle(title); await expect(page).toHaveURL(new RegExp(MOUNT + "$")); await expect(page.locator("article").first()).toBeVisible()
})

// THE ROUTER'S OWN WALK, WHOLE, WHEREVER THE APP DOES NOT TAKE THE STEP: the app says no, throws, or is one that knows nothing of being asked.
for (const [what, how] of [
  ["says no", (a: W) => { a._step = () => false }], ["throws", (a: W) => { a._step = () => { throw new Error("spec: the app's answer fails") } }], ["is older than the router and has no answer", (a: W) => { a._step = undefined }],
] as const) test(`an app that ${what}: the router brings the page, in a new app, as before`, async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await open(page, "/Positions/Side-Control/Top"); await up(page, "/Positions/Side-Control/Top"); let loads = 0; page.on("load", () => { loads++ })
  await page.evaluate(`(${how.toString()})(window.__neural)`); await arm(page); await page.goBack()
  await expect.poll(() => page.evaluate(() => { const w = window as W; return [w.__step?.nav, !!w.__neural?.nodes, location.pathname] }), { timeout: 30_000 }).toEqual([1, true, MOUNT]); await up(page, MOUNT)
  expect(await page.evaluate(() => (window as W).__step.frames.at(-1))).toContain("another app"); expect(loads, "and the document is not loaded again").toBe(0)
})
// A NEW APP UNDER AN OLDER PAGE'S ROUTER, which asks nobody: the app hears the step itself, so the roll that was played is filed before the
// router's answer ends the app; under today's router it hears it once, not twice.
for (const older of [true, false]) test(`${older ? "a router that asks nobody" : "today's router"}: the app's answer to a step is given once`, async ({ page }) => {
  let without = 0   // (the route comes after the harness's own, which would else answer first)
  const beforeNavigate = async () => { if (older) await page.route(/\/postscript\.js/, async (r) => { const res = await r.fetch(), was = await res.text(), now = was.replace("window.__neural?._step?.()", "0"); expect(now, "premise: the router's question is found and taken out").not.toBe(was); without++; await r.fulfill({ response: res, body: now }) }) }
  const j = journey(page); await j.boot(MOUNT, { beforeNavigate }); expect(without > 0, "premise: the older router is the page's").toBe(older); await open(page, "/Positions/Side-Control/Top"); await up(page, "/Positions/Side-Control/Top")
  await page.evaluate(() => { const w = window as W, a = w.__neural, step = a._step, close = a._closeRoll; w.__said = []; a.__first = true; a._step = () => { w.__said.push("asked"); a._closeRoll = function () { w.__said.push("filed"); a._closeRoll = close; return close.call(a) }; return step() } })
  await page.goBack(); await up(page, MOUNT); await page.waitForTimeout(1500)
  expect(await page.evaluate(() => { const w = window as W; return { said: w.__said, same: !!w.__neural.__first } }), "one answer, and the roll filed").toEqual({ said: ["asked", "filed"], same: !older })
})

test("a step within the page, to one of its sections and back: the same app, the page whole", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
  const id = await section(page); expect(id, "premise: the page has sections").toBeTruthy()
  await arm(page); await page.evaluate((id) => { location.hash = id }, id); await expect(page).toHaveURL(new RegExp("#" + id)); await page.waitForTimeout(1500)
  expect(await page.evaluate(() => { const { frames, asked, nav } = (window as W).__step; return { frames, asked, nav } }), "to the section").toEqual(KEPT)
  expect(await step(page, "goBack", MOUNT), "and back").toEqual(KEPT); expect(new URL(page.url()).hash).toBe("")
})

test("a legal page's box goes with the step onto a page, and leaves no entry for later", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
  await page.evaluate(() => { (window as W).__neural.__first = true; (window as W).spaNavigate(new URL("/privacy", location.href)) })
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first && a.modalRef.current.style.display === "flex" }), { message: "premise: an arrival's box is up, in a new app", timeout: 30_000 }).toBe(true)
  expect(await step(page, "goBack", MOUNT)).toMatchObject({ nav: 0 })
  expect(await page.evaluate(() => (window as W).__neural.modalRef.current.style.display), "the box is away").not.toBe("flex")
  // what the next landing of a roll does: it takes the entry it stands on. An entry of its own would drop the one ahead (and `history.length` would not tell)
  await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes.find((n: W) => a._nodeUrlPath(n.idx) === "/Positions/Side-Control/Top"); a._readerIntent = false; a._syncUrl(n.idx, true) })
  expect(await page.evaluate(() => location.pathname), "premise: the landing wrote its address").toBe("/Positions/Side-Control/Top")
  await page.goForward(); await expect.poll(() => page.evaluate(() => location.pathname), "a roll's next landing adds no entry: the one ahead is still there").toBe("/privacy")
})

test("Back out of the site and Forward into it: the page is up, once", async ({ page }) => {
  const j = journey(page), errors: string[] = []; page.on("pageerror", (e) => errors.push(e.message))
  await page.goto("data:text/html,<title>elsewhere</title>"); await j.boot(MOUNT); await up(page, MOUNT)
  while (page.url().startsWith("http")) await page.goBack(); await expect(page).toHaveTitle("elsewhere")   // (the harness's own first load stands between the two)
  for (let i = 0; i < 4 && !(page.url().includes(MOUNT)); i++) await page.goForward(); await up(page, MOUNT)
  expect(await page.evaluate(() => [document.querySelectorAll("[data-reader]").length, (window as W).__neural._reader.path])).toEqual([1, MOUNT]); expect(errors).toEqual([])
})

test("several quick steps end on the right page, across the router's entries too", async ({ page }) => {
  const j = journey(page); await j.boot("/Game-Over")
  const way = [MOUNT, "/Positions/Side-Control/Top", "/Principles/Frames", "/Positions/Half-Guard/Bottom"]; for (const p of way) { await open(page, p); await up(page, p) }
  for (const [steps, want] of [[[-1, -1, -1], way[0]], [[1, 1, 1, -1], way[2]], [[-1, 1, -1, -1, 1], way[1]], [[-1, -1, 1], way[0]], [[1, 1, -1, -1, -1, 1, 1], way[1]]] as const) {
    await page.evaluate(async (steps) => { for (const d of steps) { history.go(d); await new Promise((ok) => setTimeout(ok, 60)) } }, steps)
    await expect(page).toHaveURL(new RegExp(want + "$")); await expect(page.locator(READY)).toHaveAttribute("data-reader-path", want, { timeout: 30_000 }); await page.waitForTimeout(700)
    await expect(page.locator(READY), "...and it stays").toHaveAttribute("data-reader-path", want); expect(await page.evaluate(() => { const a = (window as W).__neural; return document.title === a._pageTitle(location.href) })).toBe(true)
  }
})

// The router never drops a page it has asked for: its answer to the entry left would come over the page the app had opened meanwhile, and leave that
// entry's own head on it (its canonical link, its data). So once it has a step, the ones after it are its own too, in their order.
test("a step the router is still fetching, and a quick one after it: the last one's page, with its own head", async ({ page }) => {
  const j = journey(page); await j.boot("/Game-Over"); await open(page, MOUNT); await up(page, MOUNT); const late = (path: string, ms: number) => page.route((u) => u.pathname === path, async (r) => { await new Promise((ok) => setTimeout(ok, ms)); await r.fallback() })
  await late("/Game-Over", 700); await late(MOUNT, 1400)
  await page.evaluate(() => { (window as W).__neural.__first = true; history.back(); setTimeout(() => history.forward(), 150) })
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a?.nodes && !a.__first }), { message: "premise: the router's own answer came", timeout: 30_000 }).toBe(true); await page.waitForTimeout(2500)
  await up(page, MOUNT); const h = await head(page); expect([new URL(page.url()).pathname, new URL(h.canonical!).pathname, h.title === await page.evaluate((p) => (window as W).__neural._pageTitle(p), MOUNT)], "the last entry's page, with its own head").toEqual([MOUNT, MOUNT, true])
})

test("a step is no visit: what a first arrival counts is not counted again", async ({ page }) => {
  await page.addInitScript(() => { const w = window as W; w.__sent = []; w.posthog = { __loaded: true, capture: (n: string) => { w.__sent.push(n) }, register() {}, has_opted_out_capturing: () => false } })
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT); const sent = () => page.evaluate(() => (window as W).__sent as string[])
  expect(await sent(), "premise: an arrival is counted").toContain("neural_coldstart_step")
  const other = await link(page, j, /^\/Positions\/(?!Mount)/); const n = (await sent()).length
  await step(page, "goBack", MOUNT); await step(page, "goForward", other); expect((await sent()).slice(n)).toEqual([])
})

test("a practice card open in the drawer: Back leaves it, and the drawer opened again writes nothing of it over the address", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT); await up(page, MOUNT)
  const card = async () => { await j.openCorridor({ allBelts: false }); await j.startMaster(); await expect(page.locator("[data-master-dock]"), "premise: a practice card is open").toBeVisible() }
  const reopened = async () => { await j.clickByMouse(".ng-logo", "the drawer again"); await page.evaluate(() => (window as W).__neural.advance(1500)); return page.evaluate(() => [location.pathname, document.title, !!history.state?.ngMap, !!(window as W).__neural.deckShown]) }
  // onto a page
  const other = await link(page, j, /^\/Positions\/(?!Mount)/); expect(other).not.toBe(MOUNT); await card()
  const title = await page.evaluate((p) => (window as W).__neural._pageTitle(p), MOUNT)
  expect(await step(page, "goBack", MOUNT)).toMatchObject({ asked: [], nav: 0 }); expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "the drawer is shut").toBe(false)
  expect(await reopened()).toEqual([MOUNT, title, false, true]); await page.keyboard.press("Escape"); await page.evaluate(() => (window as W).__neural.advance(1500))
  // onto the closed map
  for (let i = 0; i < 4 && await page.evaluate(() => !history.state?.ngMap); i++) { await page.keyboard.press("Escape"); await page.evaluate(() => (window as W).__neural.advance(1500)) }   // (a drawer, its search and the page each take one)
  await shut(page); await open(page, "/Positions/Side-Control/Top"); await up(page, "/Positions/Side-Control/Top"); await card()
  await step(page, "goBack", null, "/"); expect(await alone(page)).toEqual({ article: false, hand: 0, question: false, lit: 0, stands: null, title: SITE_TITLE })
  expect(await reopened(), "the drawer opened again leaves the address the map's").toEqual(["/", SITE_TITLE, true, true])
})

const over = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { dialog: a.modalRef.current.style.display === "flex", menu: !!document.querySelector("[data-list-picker]"), drawer: !!a.deckShown, sheet: !!document.querySelector(".ng-cf-yes"), theatre: !!document.querySelector(".ng-video-theater") } })
const NONE = { dialog: false, menu: false, drawer: false, sheet: false, theatre: false }
const put = (page: Page, j: ReturnType<typeof journey>): [keyof typeof NONE, () => Promise<unknown>][] => [
  // (the drawer before the dialog and the menu, which both open it: each is then told by its own name)
  ["drawer", () => page.evaluate(() => (window as W).__neural.setDeckOpen(true))], ["dialog", () => j.openSettings()], ["menu", () => j.openListMenu()],
  ["sheet", () => page.evaluate(() => { const a = (window as W).__neural; a.confirmPlayFrom(a.nodes[a.currentPos]) })],   // (what Roll from here asks)
  ["theatre", async () => { await page.evaluate(() => (window as W).__neural.advance(3000)); await j.readerLayoutSettled(); await j.clickByMouse("[data-land-film]:not([data-reference-film]) [data-film-play]", "a film's play") }],
]
const FILMS = async (page: Page) => { await page.route("**/static/neural/content/*.json", (r) => r.continue()) }

test("what stands over the page goes with the step: a dialog, a list's menu, the drawer, a question, a film's theatre", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT, { beforeNavigate: () => FILMS(page) }); await up(page, MOUNT); await link(page, j, /^\/Positions\/(?!Mount)/)
  let dir: "goBack" | "goForward" = "goBack"
  for (const [what, show] of put(page, j)) {
    await show(); await expect.poll(async () => (await over(page))[what], `premise: the ${what} is up`).toBe(true)
    await arm(page); await page[dir](); await expect.poll(() => over(page), `the ${what} goes with the step`).toEqual(NONE); dir = dir === "goBack" ? "goForward" : "goBack"
    await page.waitForTimeout(700); expect(await page.evaluate(() => { const { asked, nav } = (window as W).__step; return { asked, nav } })).toEqual({ asked: [], nav: 0 })
  }
  expect(await page.evaluate(() => { const a = (window as W).__neural; return a._reader.path === location.pathname })).toBe(true)
})

// Opening a page shuts the drawer by itself, so only this step sees whether the step does (mutant row back-drawer-stays).
test("nor does it stay over the closed map, when the step is onto that", async ({ page }) => {
  const j = journey(page); await j.boot(MOUNT, { beforeNavigate: () => FILMS(page) }); await up(page, MOUNT); await page.keyboard.press("Escape"); await shut(page)
  for (const [what, show] of put(page, j)) {
    await page.goBack(); await up(page, MOUNT); await show(); await expect.poll(async () => (await over(page))[what], `premise: the ${what} is up`).toBe(true)
    await arm(page); await page.goForward(); await shut(page); await expect.poll(() => over(page), `the ${what} does not stay over the map`).toEqual(NONE)
    expect(await alone(page), "the map alone, nothing lit").toEqual({ article: false, hand: 0, question: false, lit: 0, stands: null, title: SITE_TITLE })
  }
})
