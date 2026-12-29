import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * BACK AND FORWARD ARE ANSWERED ONCE, BY THE APP THAT IS UP (v1.435.2)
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
const frame = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r))))
/** the question, the video and the place of the page that is up */
const stands = (page: Page) => page.evaluate(() => {
  const w = window as W, a = w.__neural, r = a._reader, q = a._landEl
  return { up: r.root.dataset.readerReady === "true" && r.path === location.pathname && !!q && !q.hasAttribute("data-reader-pending"), path: r.path, open: !!q && !a._landAsk, answered: !!a._landQ?.answered, q: q ? Math.round(q.getBoundingClientRect().top) : 0,
    film: (a._landFilmEl?.getClientRects()[0]?.height || 0) > 200, made: !!a._landFilmEl, hand: Math.round(document.querySelector("#reader-hand-body [data-tech]")?.getBoundingClientRect().top ?? 0), scroll: Math.round(r.root.scrollTop), most: w.__most ?? 0, same: !!w.__one }
})
/** the page at `path` is there and at rest, its question with it, and its video too (or its video's file alone, or neither) */
async function brought(page: Page, j: ReturnType<typeof journey>, path: string, film: "film" | "made" | "none" = "film") {
  const there = async () => { const s = await stands(page); return s.up && s.path === path && (film === "none" || s[film]) }
  for (let i = 0; i < 400 && !await there(); i++) { await j.advance(40); await frame(page) }
  expect(await there(), `premise: ${path} is there, with its question (video: ${film})`).toBe(true); if (film !== "none") await j.readerLayoutSettled()
}
/** The next page's win chances take 0.9 s, as they do for a player: on the tests' clock they are finished at once, and its question was laid out before its video came. */
const slow = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, o = a._odds, { ready, finish } = o, wait = a._waitForOdds; o.ready = o.finish = () => false
  a._waitForOdds = (...x: W[]) => { const r = wait.apply(a, x); if (r) setTimeout(() => { Object.assign(o, { ready, finish }); delete a._waitForOdds; a._oddsLanding?.() }, 900); return r } })
/** the furthest down any pass of the layout takes the page at `path`, whether or not a frame shows it */
const passes = (page: Page, path: string) => page.evaluate((path) => { const w = window as W, r = w.__neural._reader; w.__lay ||= r.layoutNow; w.__most = 0; r.layoutNow = function (...x: W[]) { const o = w.__lay.apply(r, x); if (r.path === path && location.pathname === path) w.__most = Math.max(w.__most, Math.round(r.root.scrollTop)); return o } }, path)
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

  // A PAGE A STEP BRINGS STANDS AT ITS TOP, ALSO AFTER A QUESTION WAS TAKEN UP. From then on every page puts its own up open, and the reader holds an open question
  // still while a video comes in over it (v1.435.0). It took the card of the page that came, still being built, for one being read: each step came scrolled, by 671px
  // here on the phone and 974 on the computer. v1.435.1 mended the hold (`qa` in reader.src.js; fold.spec.ts has its other ways in).
  for (const [left, how] of [["left at its top", "top"], ["left scrolled down", "down"], ["with the moves put away", "away"]] as const)
    test(`after a question was taken up, Back and Forward bring a page at its top: ${left}`, async ({ page }) => {
      const j = journey(page); await j.boot(MOUNT, { beforeNavigate: () => FILMS(page) }); await up(page, MOUNT); await j.readerLayoutSettled()
      const other = await link(page, j, /^\/Positions\/(?!Mount)/, size.touch); await j.openQuestion(); await j.tapGuardSettled()
      if (how === "away") await page.evaluate(() => (window as W).__neural.setLayer("hand", false, "x"))
      for (const [dir, want] of [["goBack", MOUNT], ["goForward", other], ["goBack", MOUNT]] as const) {
        await page.evaluate((y) => { (window as W).__neural._reader.root.scrollTop = y }, how === "down" ? 700 : 0); await j.readerLayoutSettled()
        await passes(page, want); await slow(page); await page[dir](); await brought(page, j, want); const s = await stands(page)
        expect([s.open, s.film], `premise, ${dir}: its question lies open, its video is there`).toEqual([true, true])
        expect([s.scroll, s.most], `${dir}: the page stands at its top, and no pass took it down`).toEqual([0, 0])
      }
    })

  // ITS VIDEO COMES 1.5 s LATE. A page loaded anew has nothing in memory of the pages before it, so Back asks for their videos again: the app is the same, the video is not there.
  // Nothing touched, nothing moves: over a dealt hand a video this late waits for the player's own input, as on a page come to by a link (`_readerPin`); with the moves put
  // away it comes in, and the page keeps its top. A question pressed in that time stands under the finger, whatever comes in over it.
  for (const [what, how] of [["nothing touched, nothing moves", "none"], ["nothing touched, the moves put away, the page keeps its top", "away"], ["a question scrolled to and answered stands still", "answered"], ["a question answered at the top, the moves put away, stands still", "answered-away"]] as const)
    test(`Back after a reload, its video 1.5 s late: ${what}`, async ({ page }) => {
      const j = journey(page), away = how.endsWith("away"), answer = how.startsWith("answered"); let late = false, go = () => {}; const gate = new Promise<void>((ok) => (go = ok))
      await j.boot(MOUNT, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", async (r) => { if (late) await gate; await r.continue() }) } }); await up(page, MOUNT)
      const other = await link(page, j, /^\/Positions\/(?!Mount)/, size.touch); await j.openQuestion(); await j.tapGuardSettled(); if (away) await page.evaluate(() => (window as W).__neural.setLayer("hand", false, "x"))
      await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1"))   // (the harness clears it on every load otherwise: the player's own tab keeps it)
      await page.reload(); await up(page, other); await page.evaluate(() => { (window as W).__one = true })
      late = true; await slow(page); await page.goBack(); const at = Date.now(); await brought(page, j, MOUNT, "none"); await page.waitForTimeout(Math.max(0, 1500 - (Date.now() - at))); if (answer && !away) await page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop += a._landEl.getBoundingClientRect().top - innerHeight * 0.4 }); await frame(page)
      const was = await stands(page); expect([was.open, was.film, was.same, was.scroll > 0], "premise: the same app, the question open, no video yet").toEqual([true, false, true, answer && !away])
      if (answer) { expect(was.q > 60 && was.q < size.height - 100, "premise: the question is on the screen").toBe(true); await j.clickByMouse("[data-land-mc-opt]", "an answer") }
      go()
      const comes = answer || away; await brought(page, j, MOUNT, comes ? "film" : "made"); const now = await stands(page); expect([now.made, now.film, now.answered], "premise: the video's file is in").toEqual([true, comes, answer])
      if (answer) expect(Math.abs(now.q - was.q), `the question stands where it was pressed (${was.q}, now ${now.q})`).toBeLessThanOrEqual(2)
      else expect([now.scroll, now.hand], "the page keeps its top, the moves their place").toEqual([0, was.hand])
    })
})
// THE ONE STEP THAT COMES SCROLLED: an entry with the address of a section is brought to that section. The page opens and goes there first; its moves, its question and its
// video come in above it a second or three later, and took it down by 479 to 876px. (An app that has just started goes there again as its board shows, `_boardShown`: until a
// step kept the app up, that hid it.) A link to a section of another page did the same. Now it is held there until the player's first own input (`layoutNow`, reader.src.js: who is held).
const SIDE = "/Positions/Side-Control/Top", FILMLESS = "/Positions/Headquarters-Position/Bottom"
/** the page's own addresses, in its order; and how far below the reader's top one of them stands */
const ids = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-reader-body] [data-source-id]")].filter((e) => /^H[23]$/.test(e.tagName) && e.getClientRects().length).map((e) => e.dataset.sourceId!))
const below = (page: Page, id: string) => page.evaluate((id) => { const r = (window as W).__neural._reader; return Math.round(r.root.querySelector(`[data-source-id="${CSS.escape(id)}"]`).getBoundingClientRect().top - r.root.getBoundingClientRect().top) }, id)
/** every pass of the layout from the section's arrival on: the furthest it stood from `want` */
const strays = (page: Page, id: string, want: number) => page.evaluate(({ id, want }) => { const w = window as W, r = w.__neural._reader; w.__lay ||= r.layoutNow; w.__stray = 0; let there = false
  r.layoutNow = function (...x: W[]) { const o = w.__lay.apply(r, x), e = r.root.querySelector(`[data-source-id="${CSS.escape(id)}"]`); if (e && r.root.scrollTop > 100) { const off = Math.abs(e.getBoundingClientRect().top - r.root.getBoundingClientRect().top - want); if (off < 3) there = true; if (there) w.__stray = Math.max(w.__stray, Math.round(off)) } return o } }, { id, want })
const go = (page: Page, way: string, path: string, id: string) => way === "Back" ? page.goBack() : open(page, path + "#" + encodeURIComponent(id))
/** the page at `path` with its section pressed there once, and then another page over it: what stands the section's own link brings it to */
async function sectioned(page: Page, j: ReturnType<typeof journey>, path: string, id: string) {
  await page.evaluate((id) => { (window as W).__neural._reader.anchor("#" + id) }, id); await j.readerLayoutSettled(); const first = await below(page, id)
  await open(page, SIDE); await brought(page, j, SIDE); return first
}
for (const [width, height] of [[390, 631], [390, 691], [1440, 900]] as const) test.describe(`a section's address at ${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500 })
  const start = async (page: Page, path = MOUNT) => { const j = journey(page); await j.boot(path, { beforeNavigate: () => FILMS(page) }); await up(page, path); await j.readerLayoutSettled(); return j }

  for (const [what, path, took, away] of [["the moves and the video", MOUNT, false, false], ["the moves, an open question and the video", MOUNT, true, false], ["an open question and the video, the moves put away,", MOUNT, true, true], ["the moves and an open question, on a page without a video,", FILMLESS, true, false]] as const)
    test(`a step or a link to a section brings it to its place, and ${what} come in above it`, async ({ page }) => {
      const j = await start(page, path); if (took) { await j.openQuestion(); await j.tapGuardSettled() } if (away) await page.evaluate(() => (window as W).__neural.setLayer("hand", false, "x")); await j.readerLayoutSettled()
      const id = (await ids(page))[2], first = await sectioned(page, j, path, id); expect(first, "premise: its own link brings it to the top").toBeLessThan(20)
      for (const way of ["Back", "a link"]) {
        if (way !== "Back") { await open(page, SIDE); await brought(page, j, SIDE) } await slow(page); await strays(page, id, first); await go(page, way, path, id); await brought(page, j, path, path === MOUNT ? "film" : "made"); await j.readerLayoutSettled()
        const s = await stands(page); expect([new URL(page.url()).hash, s.open, s.scroll > 100], `premise, ${way}: the address has the section, the question is there`).toEqual(["#" + encodeURIComponent(id), took, true])
        const now = await below(page, id); expect(Math.abs(now - first), `${way}: the section stands where its link brought it (${first}, now ${now})`).toBeLessThanOrEqual(2)
        expect(await page.evaluate(() => (window as W).__stray), `${way}: and no pass took it from there`).toBeLessThanOrEqual(2)
      }
    })

  // Its video 0.8 s and 2.5 s late: over a dealt hand it waits for the player's own input (`_readerPin`), with the moves put away it comes in. The section stands either way.
  for (const away of [false, true]) test(`a section stands where Back brought it, its video 0.8 and 2.5 s late${away ? ", the moves put away" : ""}`, async ({ page }) => {
    let held = false, let_ = () => {}, gate = Promise.resolve(); const j = journey(page)
    await j.boot(MOUNT, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", async (r) => { if (held) await gate; await r.continue() }) } }); await up(page, MOUNT); await j.readerLayoutSettled()
    if (away) await page.evaluate(() => (window as W).__neural.setLayer("hand", false, "x")); const id = (await ids(page))[2], first = await sectioned(page, j, MOUNT, id)
    for (const late of [800, 2500]) {
      await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); held = false; await page.reload(); await up(page, SIDE)   // (a page loaded anew has no video of another page in memory)
      gate = new Promise<void>((ok) => (let_ = ok)); held = true; await slow(page); const t = Date.now(); await page.goBack(); await brought(page, j, MOUNT, "none"); expect((await stands(page)).made, "premise: no video yet").toBe(false)
      await page.waitForTimeout(Math.max(0, late - (Date.now() - t))); let_(); await brought(page, j, MOUNT, away ? "film" : "made"); await j.readerLayoutSettled()
      const now = await below(page, id); expect(Math.abs(now - first), `${late} ms: the section stands (${first}, now ${now})`).toBeLessThanOrEqual(2); await page.goForward(); await brought(page, j, SIDE, "none"); let_()
    }
  })

  // (the section is let go as its page goes: with the win chances known already, as on a page just seen, seating the next place lays the reader out, and that took it down again)
  for (const known of [true, false]) test(`the page a step brings after a section nobody touched stands at its top, its win chances ${known ? "known already" : "0.9 s late"}`, async ({ page }) => {
    const j = await start(page), id = (await ids(page))[2]; await open(page, SIDE); await brought(page, j, SIDE); await go(page, "a link", MOUNT, id); await brought(page, j, MOUNT)
    expect((await stands(page)).scroll, "premise: the section's place is some way down").toBeGreaterThan(100)
    for (const [dir, path] of [["goBack", SIDE], ["goForward", MOUNT], ["goBack", SIDE]] as const) {
      await passes(page, SIDE); if (!known) await slow(page); await page[dir](); await brought(page, j, path); const s = await stands(page)
      if (path === SIDE) expect([s.scroll, s.most], `${dir}: the next page stands at its top, in every pass`).toEqual([0, 0]); else expect(s.scroll, `${dir}: and the section's own at its section`).toBeGreaterThan(100)
    }
  })

  test("an address whose section the page does not have leaves the page at its top", async ({ page }) => {
    const j = await start(page), was = await stands(page); await sectioned(page, j, MOUNT, (await ids(page))[2])
    for (const way of ["a link", "Back"]) {
      if (way === "Back") { await open(page, SIDE); await brought(page, j, SIDE) } await slow(page); await go(page, way, MOUNT, "no-such-section"); await brought(page, j, MOUNT); await j.readerLayoutSettled()
      const s = await stands(page); expect([new URL(page.url()).hash, s.scroll, s.hand], `${way}: at its top, the moves where they stood on arrival`).toEqual(["#no-such-section", 0, was.hand])
    }
  })
})

// A window so high that the last section cannot come to its top: it stands where the page's end lets it, and stays there.
test("a section in the last screen stands where its link can bring it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 2000 }); const j = journey(page); await j.boot(MOUNT, { beforeNavigate: () => FILMS(page) }); await up(page, MOUNT); await j.readerLayoutSettled()
  const id = (await ids(page)).at(-1)!, first = await sectioned(page, j, MOUNT, id); expect(first, "premise: it cannot come to the top").toBeGreaterThan(60)
  await slow(page); await page.goBack(); await brought(page, j, MOUNT); const now = await below(page, id); expect(Math.abs(now - first), `it stands where its link brought it (${first}, now ${now})`).toBeLessThanOrEqual(2)
})

// THE HOLD ENDS FOR GOOD AT THE PLAYER'S FIRST OWN INPUT, before anything has come in above: from then on nothing but the player scrolls the page.
const hold = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, o = a._odds, { ready, finish } = o, wait = a._waitForOdds; o.ready = o.finish = () => false
  a._waitForOdds = (...x: W[]) => { const r = wait.apply(a, x); (window as W).__deal = () => { Object.assign(o, { ready, finish }); delete a._waitForOdds; a._oddsLanding?.() }; return r } })
const scrolled = (page: Page) => page.evaluate(() => Math.round((window as W).__neural._reader.root.scrollTop))
/** a spot of the article's own words, no link under it */
const text = (page: Page) => page.evaluate(() => { for (let y = 200; y < innerHeight - 90; y += 12) for (let x = innerWidth < 500 ? 60 : 480; x < innerWidth - 40; x += 40) { const e = document.elementFromPoint(x, y); if (e?.closest("[data-reader-body] p,[data-reader-body] li") && !e.closest("a,button")) return { x, y } } throw Error("no words there") })
const map = (page: Page) => page.evaluate(() => { const c = (window as W).__neural.canvas; for (let y = innerHeight - 40; y > 80; y -= 20) for (let x = innerWidth - 8; x > 40; x -= 20) if (document.elementFromPoint(x, y) === c) return { x, y }; return null })
const INPUTS: Record<string, [boolean, number, (page: Page) => Promise<unknown>]> = {
  "a wheel": [false, 120, async (page) => { const at = await text(page); await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, 120) }],
  "a wheel there and back": [false, 0, async (page) => { const at = await text(page), was = await scrolled(page); await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, 120); await expect.poll(() => scrolled(page)).toBe(was + 120); await page.mouse.wheel(0, -120); await expect.poll(() => scrolled(page)).toBe(was) }],
  // (a pass that runs between the wheel's scroll and the browser's word of it would have taken the scroll back)
  "a wheel whose scroll a pass of the layout comes before": [false, 120, (page) => page.evaluate(() => { const r = (window as W).__neural._reader; r.articleEl.dispatchEvent(new WheelEvent("wheel", { deltaY: 120, bubbles: true })); r.root.scrollTop += 120; r.layoutNow() })],
  "a finger": [true, 120, async (page) => { const { x, y } = await text(page), cdp = await page.context().newCDPSession(page), touch = (type: "touchStart" | "touchMove" | "touchEnd", up = 0) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y - up }] })
    await touch("touchStart"); for (let up = 15; up <= 120; up += 15) { await touch("touchMove", up); await frame(page) } await touch("touchEnd") }],
  "a key": [false, 0, (page) => page.keyboard.press("Shift")],
  "the bar": [false, 90, (page) => page.evaluate(() => { (window as W).__neural._reader.root.scrollTop += 90 })],   // (the test browser draws no bar: its scroll, without any press)
  "a press on the article's card": [false, 0, async (page) => { const at = await text(page); await page.mouse.click(at.x, at.y) }],
  "a press on the map": [false, 0, async (page) => { const at = await map(page); expect(at, "premise: the map is there to press").not.toBeNull(); await page.mouse.move(at!.x, at!.y); await page.mouse.down(); await page.mouse.move(at!.x - 30, at!.y - 10, { steps: 3 }); await page.mouse.up() }],
}
for (const [what, [touch, moves, press]] of Object.entries(INPUTS)) test.describe(() => {
  test.use(touch ? { viewport: { width: 390, height: 691 }, hasTouch: true, isMobile: true } : { viewport: { width: 1152, height: 900 } })
  test(`${what} ends a section's hold for good`, async ({ page }) => {
    const j = journey(page); await j.boot(MOUNT, { beforeNavigate: () => FILMS(page) }); await up(page, MOUNT); await j.readerLayoutSettled(); const id = (await ids(page))[2], first = await sectioned(page, j, MOUNT, id)
    await hold(page); await page.goBack(); await expect(page.locator(READY)).toHaveAttribute("data-reader-path", MOUNT); await expect.poll(async () => Math.abs(await below(page, id) - first), "premise: the section is at its place, nothing above it yet").toBeLessThanOrEqual(2); await frame(page); const was = await scrolled(page)
    await press(page); if (moves) await expect.poll(async () => { const y = await scrolled(page) - was; return y > moves / 2 && y < moves * 1.5 }, "the player's own scroll stands").toBe(true);   // (a finger's first pixels are the browser's own)
    await page.waitForTimeout(200); const at = await scrolled(page)
    await page.evaluate(() => (window as W).__deal()); await brought(page, j, MOUNT); await j.readerLayoutSettled(); expect(await scrolled(page), "nothing scrolls the page after it").toBe(at)
    if (touch) return
    // nor when the page changes its width later: held as the reading line, the section would have come back to where it had stood
    const y = await below(page, id); expect(y - first, "premise: what came in above has moved it").toBeGreaterThan(300); const room = () => page.evaluate(() => Math.round((window as W).__neural._reader.body.getBoundingClientRect().left)), was2 = await room()
    await page.evaluate(() => (window as W).__neural.setDeckOpen(true)); for (let i = 0; i < 24; i++) await j.advance(60); await j.readerLayoutSettled(); expect(await room(), "premise: the pane has taken its room from the page").toBeGreaterThan(was2 + 100)
    expect(Math.abs(await below(page, id) - first), "nor as the pane opens").toBeGreaterThan(150)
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
// by a link of the article's own (whose lights stayed before v1.435.2 too), the lights go with the page that lit them.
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
const FILM_PLAY = "[data-land-film]:not([data-reference-film]) [data-film-play]"   // (its first video; on a computer the video stands below the question, under the window, since v1.435.0)
const put = (page: Page, j: ReturnType<typeof journey>): [keyof typeof NONE, () => Promise<unknown>][] => [
  // (the drawer before the dialog and the menu, which both open it: each is then told by its own name)
  ["drawer", () => page.evaluate(() => (window as W).__neural.setDeckOpen(true))], ["dialog", () => j.openSettings()], ["menu", () => j.openListMenu()],
  ["sheet", () => page.evaluate(() => { const a = (window as W).__neural; a.confirmPlayFrom(a.nodes[a.currentPos]) })],   // (what Roll from here asks)
  ["theatre", async () => { await page.evaluate(() => (window as W).__neural.advance(3000)); await page.locator(FILM_PLAY).first().scrollIntoViewIfNeeded(); await j.readerLayoutSettled(); await j.clickByMouse(FILM_PLAY, "a film's play") }],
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
