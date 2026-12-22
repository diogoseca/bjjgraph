import { test, expect, type Page } from "@playwright/test"
import { mayFetch, parseRobots, rulesFor } from "../../tests/_robots.mjs"

/**
 * WHAT A RENDERER THAT OBEYS robots.txt SEES: THE STATIC ARTICLE (v1.410.8). @curated
 *
 * THE RULE. robots.txt refuses `/static/neural/`, the app's folder, and allows one file in it, the app's stylesheet.
 * The loader (variant.inline.ts) hides the static article while the app has the screen, and puts it back when the
 * bundle cannot be had. So a renderer that obeys the file never starts the app: it shows the article the page was
 * built with, under the page's own title and address. Nothing changes for a player, and no byte differs by user agent.
 *
 * WHY THE STYLESHEET STAYS ALLOWED. The theme script gives the fallback its pale text, and the dark ground under that
 * text comes only from neural.css. Without it the article is pale on white: h1 1.48, paragraphs 2.38.
 *
 * HOW THIS READS IT. The BUILT file, as served at /robots.txt, is read by the longest match (RFC 9309,
 * tests/_robots.mjs), and every request its `*` group refuses is aborted, which is what the page meets when a renderer
 * will not fetch a file. The four pages are the four kinds the site emits: home, position, technique, role page.
 *   displayed   the article's box and visibility, sampled on every frame from the first script on; the clock is the
 *               page's own, from DOMContentLoaded, when the loader first asks for the bundle, so a slow server is not
 *               counted. The line is 1 s; measured 33 to 157 ms. (Refusing only the data leaves the app's own retries
 *               running for over 2 s, so the line also says WHICH way the article came back.)
 *   words       every text node of the raw response's <article>, against every DISPLAYED text node of the live one,
 *               word for word in order.
 *   reach       displayed is not reachable: checkVisibility() does not see clipping, and until this version the app's
 *               stylesheet locked html and body to one screen here too, so 5 of the Mount page's 176 blocks could be
 *               seen and every other line of this file was green. So: the document is as tall as the article reaches, a
 *               real wheel moves it (a script can scroll a locked page, a wheel cannot), and at the end of the page the
 *               point at the centre of the article's last block is that block.
 *   contrast    WCAG, the h1 and EVERY displayed paragraph and list item, against the backgrounds actually under each, laid over
 *               the browser's own canvas colour. Every paragraph, because a position page's first one sits in a box
 *               with a dark ground of its own and reads well even when the page around it does not. The sum was
 *               checked against a screenshot's pixels: ground 26,26,46 with the stylesheet, 255,255,255 without.
 * THE CONTROL: the loader must have asked for the bundle and been refused. Without that line a page whose loader never
 * ran would pass everything else.
 *
 * THE OTHER FALLBACK, last test: the app starts and gives up (its data refused on every try). It leaves the page with
 * data-variant="legacy" where the loader leaves none, so an unlock written for "no attribute" would miss it.
 * That a player's page is locked as before is legacy-gone.spec.ts, "the Neural app still boots and owns the screen".
 *
 * WHAT IT CANNOT SEE: a renderer that fails a refused script WITHOUT an error event. The article comes back on that
 * event alone, and the loader has no timeout, so there the hide rule would stay on and the page would stay empty.
 * Nothing in this repository can show which a given search engine does; only its own rendering test can.
 *
 * MUTANTS of the BUILT robots.txt, each alone, this file run, then put back (21 Dec 2026). Each was red on all four
 * pages, at the named expectation:
 *   the Allow line dropped                             → "the h1 and every paragraph and list item can be read"
 *                                                        (h1 1.48)
 *   the Disallow narrowed to content/ and flashcards/  → "the article is displayed within 1 s" (never: the app starts)
 *   both lines dropped, nothing refused                → "no data file is asked for" (the .json count)
 * Beyond those, each red on all four pages:
 *   the Disallow made `/static/neural/*.json`          → "...within 1 s of the document being parsed" (2.15 to 2.18 s)
 *   and of the built page: prescript.js emptied        → the CONTROL
 *                          index.css + article ul{display:none} → "the displayed words are the raw article's"
 *                          prescript.js + a new title, canonical and address → those three expectations
 * MUTANTS of the served neural.css (reachability, round 2), each alone:
 *   the lock on html,body for everyone (v1.410.7's sheet) → all five tests: the document's height, the wheel, the end
 *                                                           and the last block, and nothing else in this file
 *   the lock keyed on html[data-variant] alone            → the last test only (the app that gives up)
 *   no lock at all                                        → green here, by design; RED in legacy-gone.spec.ts
 *   article li{color:#555}                                → "the h1 and every paragraph and list item can be read"
 *   a fixed sheet over the page                           → "the centre of the article's last block shows that block"
 */

const PAGES = [
  ["home", "/"],
  ["position", "/Positions/Mount"],
  ["technique", "/Transitions/Closed-Guard-to-Omoplata"],
  ["role page", "/Transitions/Closed-Guard-to-Omoplata/Attacker"],
] as const

const FOLDER = "/static/neural/"

/** Read the page to its end with a real wheel, as far as it will go, and say what is there. */
async function readToTheEnd(page: Page) {
  const settled = (what: string) => page.waitForFunction(what, null, { timeout: 3000 }).then(() => true, () => false)
  const before = await page.evaluate(() => ({
    documentHeight: document.scrollingElement!.scrollHeight,
    articleBottom: Math.round(document.querySelector("article")!.getBoundingClientRect().bottom + scrollY),
  }))
  const { width, height } = page.viewportSize()!
  await page.mouse.move(width / 2, height / 2)
  await page.mouse.wheel(0, 600)
  const moves = await settled("scrollY > 0")
  await page.mouse.wheel(0, 1_000_000)
  const atEnd = moves && (await settled("scrollY + innerHeight >= document.scrollingElement.scrollHeight - 1"))
  const last = await page.evaluate(() => {
    const blocks = [...document.querySelectorAll("article p, article li")].filter((e) => e.checkVisibility() && e.textContent!.trim())
    const block = blocks[blocks.length - 1]
    const box = block.getBoundingClientRect()
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    return { blocks: blocks.length, isHit: !!hit && block.contains(hit) }
  })
  return { ...before, moves, atEnd, ...last }
}
function expectReachable(end: Awaited<ReturnType<typeof readToTheEnd>>) {
  expect.soft(end.documentHeight, "the document is as tall as the article reaches").toBeGreaterThanOrEqual(end.articleBottom)
  expect.soft(end.moves, "a real wheel moves the page").toBe(true)
  expect.soft(end.atEnd, "the wheel reaches the end of the page").toBe(true)
  expect.soft(end.isHit, "at the end, the centre of the article's last block shows that block").toBe(true)
}

test.use({ viewport: { width: 412, height: 732 }, isMobile: true, hasTouch: true })

for (const [kind, path] of PAGES) {
  test(`@curated a renderer that obeys robots.txt shows the static article: ${kind} ${path}`, async ({ page, request, baseURL }) => {
    const origin = new URL(baseURL!).origin
    const served = await request.get("/robots.txt")
    expect(served.status(), "robots.txt is served").toBe(200)
    const rules = rulesFor(parseRobots(await served.text()), "*")
    expect(rules.length, "the `*` group carries rules").toBeGreaterThan(0)

    const fetched: string[] = []
    const refused: string[] = []
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url())
      if (url.origin !== origin) return route.abort()
      const may = mayFetch(rules, url.href)
      ;(may ? fetched : refused).push(url.pathname)
      return may ? route.continue() : route.abort("blockedbyclient")
    })
    await page.addInitScript(() => {
      const log: [number, boolean][] = []
      ;(window as any).__articleShown = log
      const sample = () => {
        const article = document.querySelector("article")
        const shown = !!article && article.checkVisibility() && article.getBoundingClientRect().height > 0
        if (!log.length || log[log.length - 1][1] !== shown) log.push([performance.now(), shown])
        requestAnimationFrame(sample)
      }
      sample()
    })

    const response = await page.goto(path, { waitUntil: "load" })
    const raw = await response!.text()
    // Absences are read below (no data file, the address unmoved), so first let the page go quiet.
    await page.waitForLoadState("networkidle")

    const seen = await page.evaluate((raw) => {
      const words = (root: Element, displayedOnly: boolean) => {
        const out: string[] = []
        const nodes = document.createNodeIterator(root, NodeFilter.SHOW_TEXT)
        for (let n; (n = nodes.nextNode() as Text | null); ) {
          const parent = n.parentElement!
          if (parent.closest("script,style,template,noscript")) continue
          if (displayedOnly && !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
          out.push(...(n.data.match(/\S+/g) || []))
        }
        return out
      }
      type Rgba = [number, number, number, number]
      const rgba = (css: string): Rgba => {
        const [r, g, b, a = 1] = css.match(/[\d.]+/g)!.map(Number)
        return [r, g, b, a]
      }
      const over = (top: Rgba, under: Rgba): Rgba => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1) as Rgba
      const swatch = document.body.appendChild(document.createElement("i"))
      swatch.style.color = "Canvas"
      const canvas = rgba(getComputedStyle(swatch).color)
      swatch.remove()
      const ground = (el: Element | null): Rgba => (el ? over(rgba(getComputedStyle(el).backgroundColor), ground(el.parentElement)) : canvas)
      const luminance = (c: Rgba) => {
        const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r + 0.7152 * g + 0.0722 * b
      }
      const contrast = (el: Element) => {
        const under = ground(el)
        const [a, b] = [luminance(over(rgba(getComputedStyle(el).color), under)), luminance(under)]
        return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 100) / 100
      }
      const built = new DOMParser().parseFromString(raw, "text/html")
      const article = document.querySelector("article")!
      const canonical = (d: Document) => [...d.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute("href"))
      const log = (window as any).__articleShown as [number, boolean][]
      const [since, shown] = log[log.length - 1]
      const parsed = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).domContentLoadedEventStart
      return {
        shown,
        shownAfterMs: shown ? Math.max(0, Math.round(since - parsed)) : null,
        builtWords: words(built.querySelector("article")!, false),
        shownWords: words(article, true),
        h1: [...document.querySelectorAll("h1")].filter((h) => h.checkVisibility()).map(contrast),
        blocks: [...article.querySelectorAll("p, li")].filter((e) => e.checkVisibility() && e.textContent!.trim()).map(contrast),
        title: [built.title, document.title],
        canonical: [canonical(built), canonical(document)],
      }
    }, raw)

    const end = await readToTheEnd(page)

    const appFiles = fetched.filter((p) => p.startsWith(FOLDER))
    const json = [...fetched, ...refused].filter((p) => p.endsWith(".json"))
    console.log(
      `[robots-render] ${kind}: article back after ${seen.shownAfterMs} ms, ${seen.shownWords.length} of ${seen.builtWords.length} words, ` +
        `h1 ${seen.h1.join("/")}, ${seen.blocks.length} blocks from ${Math.min(...seen.blocks)}, document ${end.documentHeight} for an article to ${end.articleBottom}, last block ${end.isHit ? "reached" : "NOT reached"}, app files ${appFiles.length}, json ${json.length}, refused ${refused.length}`,
    )

    // Soft, so one run names every claim a change breaks.
    expect.soft(refused, "CONTROL: the loader asked for the app's bundle and was refused").toContain(FOLDER + "app/neural.js")
    expect.soft(seen.shown, "the article is displayed within 1 s: it is displayed at all").toBe(true)
    expect.soft(seen.shownAfterMs ?? Infinity, "the article is displayed within 1 s of the document being parsed").toBeLessThanOrEqual(1000)
    expect.soft(seen.builtWords.length, "the raw article carries words to compare").toBeGreaterThan(100)
    expect.soft(seen.shownWords, "the displayed words are the raw article's, in order").toEqual(seen.builtWords)
    expect.soft(seen.h1.length, "one h1 is displayed").toBe(1)
    expectReachable(end)
    expect.soft(seen.blocks.length, "paragraphs and list items are displayed").toBeGreaterThan(0)
    expect.soft(Math.min(...seen.h1, ...seen.blocks), "the h1 and every paragraph and list item can be read: contrast at least 4.5").toBeGreaterThanOrEqual(4.5)
    expect.soft(seen.title[1], "the title is the built one").toBe(seen.title[0])
    expect.soft(seen.canonical[0], "the built page names one canonical").toHaveLength(1)
    expect.soft(seen.canonical[1], "the canonical is the built one").toEqual(seen.canonical[0])
    expect.soft(new URL(page.url()).pathname + new URL(page.url()).search, "the address has not moved").toBe(path)
    expect.soft(json, "no data file is asked for, let through or refused").toEqual([])
    expect.soft(appFiles.length, `at most one request under ${FOLDER}, the stylesheet: ${appFiles.slice(0, 3).join(" ")}`).toBeLessThanOrEqual(1)
  })
}

test("an app that starts and gives up leaves an article that can be read to its end", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url())
    return url.origin !== origin || url.pathname === FOLDER + "graph-data.json" ? route.abort() : route.continue()
  })
  await page.goto("/Positions/Mount", { waitUntil: "load" })
  // The app's own five tries at its data, 400 ms apart, then it takes itself off the page.
  await expect(page.locator('html[data-variant="legacy"]')).toHaveCount(1, { timeout: 20_000 })
  await expect(page.locator("#neural-root")).toHaveCount(0)
  await expect(page.locator("article")).toBeVisible()
  expectReachable(await readToTheEnd(page))
})
