import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * A SYSTEM PAGE'S HEAD IN THE READER. The static page is written with a <header> of its own (title, two tags, the count of its
 * references), and the reader takes it over whole, into a page whose stylesheet lays every bare `header` out as a row. Held here,
 * on the page with the longest title, one with a film and one with no course, at 390x631, 390x691 and 1440x900:
 *   1. the tags stand in one line with a gap, the count in one line under them; no text runs down a column of under 60px; the
 *      title is read once; no card is empty (the page's places for old addresses are empty <span>s, and one of them, `key-principles`,
 *      became a card "Essential principles" with nothing in it); no text lies under the drawer's or the search icon; the course
 *      link is the button it is on the static page. Also for a System reached by a press on its row in the drawer's list, with the
 *      drawer opened beside it (computer), and for one reached by a press on a link in an article;
 *   2. an address inside the page still lands: `#key-principles` on the part that follows its place, as on the static page, and the
 *      title's own on the card that holds it;
 *   3. a press on a course link in an article is counted, once: by mouse, middle button, keyboard and touch; the right button is no
 *      press. It opens a tab of its own at the link's address as it stands in the page, and the article stays. A link among the
 *      sources is counted as its twin in the page as written: once where it is marked, never where it is not. (The reader stops a
 *      click on its way up, and the one listener that counts stands on the document; a middle press is no `click` at all.)
 * RED BEFORE (v1.437.2): 1 at every size, at the tags; 2 at `#key-principles`; 3 at the first press.
 * All 83 pages were counted by a script at the same sizes; this holds the three that are hardest to fit.
 * MUTANTS: tests/artifacts/neural_app_mutants.mjs, `system-head-*` and `course-press-*`.
 */
type W = any
const LONG = "/Systems/10th-Planet-Half-Guard-Bottom-System", FILM = "/Systems/Danaher-Armbar-System", PLAIN = "/Systems/Competition-Scoring-Strategy"
const SIZES = [{ width: 390, height: 631 }, { width: 390, height: 691 }, { width: 1440, height: 900 }]

/** the head as a player sees it: boxes and lines read from the page, at its top */
const head = (page: Page) => page.evaluate(() => {
  const r = (window as W).__neural._reader, root = r.root as HTMLElement
  const seen = (e: Element) => { const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.visibility !== "hidden" && !e.closest("[hidden]") && b.width > 1 && b.height > 1 }
  const lines = (n: Node) => { const q = document.createRange(); q.selectNodeContents(n); return [...q.getClientRects()].filter((b) => b.width > 1) }
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), texts: Text[] = []
  while (walk.nextNode()) { const n = walk.currentNode as Text; if (n.data.trim() && seen(n.parentElement!)) texts.push(n) }
  const block = (n: Node) => { let b = n.parentElement!; while (getComputedStyle(b).display.startsWith("inline")) b = b.parentElement!; return b }
  const tags = [...root.querySelectorAll(".system-tags span")].filter(seen).map((e) => e.getBoundingClientRect()), count = root.querySelector(".system-reference-count")!
  const icons = [...document.querySelectorAll(".ng-logo svg,.ng-search svg")].filter(seen).map((e) => e.getBoundingClientRect())
  const link = [...root.querySelectorAll(".system-course__link")].filter(seen).map((e) => { const s = getComputedStyle(e); return { button: s.backgroundColor !== "rgba(0, 0, 0, 0)" && s.textDecorationLine === "none", tall: e.getBoundingClientRect().height >= 40 } })
  return {
    narrow: [...new Set(texts.filter((n) => block(n).getBoundingClientRect().width < 60 && new Set(lines(n).map((b) => Math.round(b.top))).size > 2).map((n) => n.data.trim().slice(0, 30)))],
    tagLines: new Set(tags.map((t) => Math.round(t.top))).size, tags: tags.length, gap: tags.length === 2 ? tags[1].left - tags[0].right : 0,
    countLines: new Set(lines(count).map((b) => Math.round(b.top))).size, under: count.getBoundingClientRect().top - Math.max(...tags.map((t) => t.bottom)),
    titles: [...root.querySelectorAll("h1,h2,h3")].filter((h) => seen(h) && h.textContent!.trim() === r.heading.textContent.trim()).length,
    empty: [...root.querySelectorAll<HTMLElement>(".ng-section-card")].filter(seen).filter((c) => { const b = c.querySelector<HTMLElement>(".ng-section-body")!; return !b.innerText.trim() && ![...b.querySelectorAll("img,iframe,video,[data-reader-media-slot] *")].some(seen) }).map((c) => c.dataset.sectionType),
    covered: texts.filter((n) => lines(n).some((b) => icons.some((i) => b.left < i.right && b.right > i.left && b.top < i.bottom && b.bottom > i.top))).map((n) => n.data.trim().slice(0, 30)),
    link,
  }
})
async function holds(page: Page, path: string, course: boolean, what: string) {
  await expect.poll(() => page.evaluate(() => { const r = (window as W).__neural._reader; return r.root.querySelector(".system-heading") ? decodeURI(r.path) : null }), { timeout: 30_000, message: `premise: ${what}: its article is in the reader` }).toBe(path)
  await journey(page).readerLayoutSettled()
  const h = await head(page)
  expect.soft([h.tags, h.tagLines], `${what}: the two tags stand in one line`).toEqual([2, 1])
  expect.soft(h.gap, `${what}: a gap between the tags`).toBeGreaterThanOrEqual(6)
  expect.soft(h.countLines, `${what}: the count is one line`).toBe(1)
  expect.soft(h.under, `${what}: the count stands under the tags`).toBeGreaterThanOrEqual(0)
  expect.soft(h.narrow, `${what}: no text runs down a narrow column`).toEqual([])
  expect.soft(h.titles, `${what}: the title is read once`).toBe(1)
  expect.soft(h.empty, `${what}: no card is empty`).toEqual([])
  expect.soft(h.covered, `${what}: no text lies under an icon`).toEqual([])
  expect.soft(h.link.length > 0, `${what}: a course link where the page has one`).toBe(course)
  expect(h.link.every((l) => l.button && l.tall), `${what}: the course link is a button`).toBe(true)
}

for (const size of SIZES) test.describe(`${size.width}x${size.height}`, () => {
  const phone = size.width < 700
  test.use({ viewport: size, hasTouch: phone, isMobile: phone })

  test("1: the head reads as one, whichever System and whichever way there", async ({ page }) => {
    const j = journey(page)
    await j.boot(LONG); await holds(page, LONG, true, "the longest title, by its address")
    // by the drawer's list: a press on a System's row shuts the drawer and opens its article
    // (the list is drawn anew when the Systems' data comes: it is there before the drawer opens, and each row is looked up as it is pressed)
    await page.evaluate(() => (window as W).__neural._ensureSystems())
    const press = async (sel: string, what?: string) => { await expect(page.locator(sel)).toBeVisible(); await page.evaluate((q) => document.querySelector(q)!.scrollIntoView({ block: "center" }), sel); await j.clickByMouse(sel, what) }
    await j.clickByMouse(".ng-logo", "the drawer"); await press("[data-view='explore']")
    for (const sel of ['[data-explore-section="Systems"]', '[data-system-category="Attack System"]']) {
      if ((await page.locator(sel).getAttribute("aria-expanded")) !== "true") await press(sel)
      await expect(page.locator(sel)).toHaveAttribute("aria-expanded", "true")
    }
    await press(`[data-system-row="${FILM.slice(1)}"]`, "the System's row")
    await holds(page, FILM, true, "one with a film, from the drawer's list")
    // (on a phone the open drawer lies over the page: nothing stands beside it)
    if (!phone) { await j.clickByMouse(".ng-logo", "the drawer"); await holds(page, FILM, true, "the same beside the open drawer"); await page.evaluate(() => (window as W).__neural.setDeckOpen(false)) }
    // by a link in an article
    const next = page.locator(".ng-reader a[data-slug='Systems/Submission-Clinic-System']").first(); await next.scrollIntoViewIfNeeded(); await j.scrollSettled(".ng-reader")
    const at = await next.evaluate((el) => { const b = el.getClientRects()[0]; return { x: b.left + b.width / 2, y: b.top + b.height / 2 } }); await page.mouse.click(at.x, at.y)
    await holds(page, "/Systems/Submission-Clinic-System", true, "another, by a link in an article")
    await page.evaluate((path) => (window as W).__neural._reader.open({ path, intent: "read", push: true }), PLAIN)
    await holds(page, PLAIN, false, "one with no course")
  })
})

test.describe("1440x900, the page's addresses and its button", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("2: an old address and the title's own still land in the page", async ({ page }) => {
    const j = journey(page); await j.boot(FILM)
    await expect(page.locator(".ng-reader .system-overview").first(), "premise: its article is in the reader").toBeAttached({ timeout: 30_000 }); await j.readerLayoutSettled()
    const at = (hash: string) => page.evaluate((h) => { const r = (window as W).__neural._reader, n = r.anchor(h); const card = n?.closest(".ng-section-card"), top = card?.querySelector(":scope>h2").getBoundingClientRect().top - r.root.getBoundingClientRect().top; return card && { card: card.dataset.sectionType, head: top >= 0 && top < innerHeight - 100 ? "in view" : top, hash: location.hash } }, hash)
    const old = await at("#key-principles")
    expect(old, "#key-principles lands on the part after its place").toEqual({ card: "options", head: "in view", hash: "#key-principles" })
    const own = await page.evaluate(() => (window as W).__neural._reader.root.querySelector(".system-heading h1").dataset.sourceId as string)
    expect(await at("#" + own), "the title's own address lands on the card that holds it").toEqual({ card: "overview", head: "in view", hash: "#" + own })
  })

  for (const how of ["mouse", "middle button", "keyboard"] as const) test(`3: a press on a course link in the article is counted once, by ${how}`, async ({ page }) => counted(page, how))
})

test.describe("390x691, a course link by touch", () => {
  test.use({ viewport: { width: 390, height: 691 }, hasTouch: true, isMobile: true })
  test("3: a press on a course link in the article is counted once, by touch", async ({ page }) => counted(page, "touch"))
})

/** the page as it is served: its links marked and with an address of their own, but for one among the sources, which stays unmarked */
async function served(page: Page) {
  await page.context().route(/^https:\/\/bjjfanatics\.com\//, (r) => r.fulfill({ contentType: "text/html", body: "<title>elsewhere</title>" }))
  await page.route((url) => url.pathname === FILM, async (r) => {
    const res = await r.fetch(), html = await res.text()
    await r.fulfill({ response: res, body: html.replace(/href="(https:\/\/bjjfanatics\.com\/[^"?]+)" data-(course|source)-url=/g, 'href="$1?as=served" data-$2-url=')
      .replace(/data-affiliate="false"(?! data-system-slug="[^"]*" data-product-id="comparison")/g, 'data-affiliate="true"') })
  })
}
async function counted(page: Page, how: "mouse" | "middle button" | "keyboard" | "touch") {
  const j = journey(page); await j.boot(FILM, { beforeNavigate: served })
  await expect(page.locator(".ng-reader .system-course__link").first()).toBeAttached({ timeout: 30_000 }); await j.readerLayoutSettled()
  await page.evaluate(() => { const w = window as W; w.__caps = []; w.posthog = { capture: (event: string, props: W) => w.__caps.push({ event, to: props?.url, product: props?.product_id }) } })
  const sent = () => page.evaluate(() => (window as W).__caps.filter((c: W) => c.event === "affiliate_clickout"))
  const press = async (sel: string, what: string, opens = true) => {
    const link = page.locator(sel).first(); await link.scrollIntoViewIfNeeded(); await j.scrollSettled(".ng-reader")
    const at = await link.evaluate((el: HTMLAnchorElement) => { const r = el.getClientRects()[0], x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, own: el.contains(document.elementFromPoint(x, y)), href: el.href, marked: el.dataset.affiliate === "true" } })
    expect(at.own, `${what}: the point under the press is the link`).toBe(true)
    await page.evaluate(() => { (window as W).__caps.length = 0 })
    const tab = page.context().waitForEvent("page", { timeout: 15_000 })
    if (how === "keyboard") { await link.focus(); await page.keyboard.press("Enter") }
    else if (how === "touch") await page.touchscreen.tap(at.x, at.y)
    else await page.mouse.click(at.x, at.y, { button: how === "mouse" ? "left" : "middle" })
    const p = await tab; await p.waitForURL(at.href); expect(p.url(), `${what}: a tab of its own, at the link's address as it stands`).toContain("?as=served"); await p.close()
    await page.waitForTimeout(300)
    return { ...at, sent: await sent() }
  }
  const course = await press(".ng-reader .system-course__link", "the course link")
  expect(course.sent, "a press on the course link is counted, once").toEqual([{ event: "affiliate_clickout", to: course.href, product: expect.any(String) }])
  expect(await page.evaluate(() => decodeURI((window as W).__neural._reader.path)), "the article stays").toBe(FILM)
  // the sources, against their twins in the page as written (it stays in the document behind the app, and no reader stops its click)
  await page.evaluate(() => { for (const d of document.querySelectorAll<HTMLDetailsElement>(".ng-reader .system-sources details")) d.open = true }); await j.readerLayoutSettled()
  for (const [product, times] of [["course", 1], ["comparison", 0]] as const) {
    const twin = await page.evaluate((id) => { const w = window as W, a = [...document.querySelectorAll<HTMLAnchorElement>(`a[data-source-url][data-product-id="${id}"]`)].find((e) => !e.closest(".ng-reader"))!
      w.__caps.length = 0; a.addEventListener("click", (e) => e.preventDefault(), { once: true }); a.click(); return w.__caps.filter((c: W) => c.event === "affiliate_clickout").length }, product)
    expect(twin, `premise: the ${product} source's twin in the page as written`).toBe(times)
    const s = await press(`.ng-reader a[data-source-url][data-product-id="${product}"]`, `the ${product} source`)
    expect(s.sent.length, `the ${product} source is counted as its twin is`).toBe(twin)
  }
  if (how === "middle button") {
    await page.evaluate(() => { (window as W).__caps.length = 0 }); await page.locator(".ng-reader .system-course__link").first().click({ button: "right" })
    expect(await sent(), "the right button is no press").toEqual([])
  }
}
