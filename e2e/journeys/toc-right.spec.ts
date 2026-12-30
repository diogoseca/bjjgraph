import { expect, test, type Page } from "@playwright/test"
import { heldReward, journey } from "../dsl"

/**
 * TOCR1 (owner, 2026-12-17: "move the toc right pls"). The article's contents list (`.ng-reader-toc`, the reader's index) stood in
 * the grid's LEFT margin, 24px inside the free area, its top 12px under the drawer button and search (U9 b, UXLAB #88). It now stands
 * in the RIGHT margin, 24px inside the window's right edge, with the same top, width, rows, eyes, fade and scrolling. The grid keeps
 * its two equal margins, so nothing else on the page moves. The reward notice, which stood over the list's heading in the top right corner
 * for its 4.8 s, steps left of it while the two would touch (`--toc-clear`).
 * v1.436.10: at rest the list begins on the moves' line and goes up with the page to that same top (index-beside-moves.spec.ts has that, and the
 * notice's corner while the list is down). Here it is held beside whatever stands there, at each place it takes. GONE with it: "its foot
 * over the legend". The legend's key shows on the map alone, where no list stands, and its empty box cut the list short; the list ends
 * 12px over the window's foot, or over the reader's end where a share cue stands in the corner.
 * Where the margin is narrower than the list (under 1,350px of free width, or 500px of
 * height) the list stays hidden, as it did on the left: at 1280x720 and 1024x768, and at 1440x900 with the drawer open.
 *
 * THE CLAIMS, on Mount's top page with its real article, by mouse:
 *  - 1440x900 and 1440x560, drawer shut; 1920x1080, drawer open: the list's box is right of the column (the article, the question,
 *    the Moves row and the film, 12px clear), 24px inside the window's right edge, inside the window, 200px wide, its top on the moves' line,
 *    12px under the drawer button and search once the page is up (at the reader's own top beside the open drawer), its foot 12px over the window's;
 *  - nothing covers it: the topmost element at points along its four edges and over each row is the list's own (`elementFromPoint`),
 *    on arrival, with the question open (its card, its arrows and its close button), and with a reward notice up; and it covers
 *    nothing: the column's close buttons and arrows, the reward notice and its ✕ answer their own points;
 *  - every row still navigates (a real press on its words brings its section or part into the reader's view), and a section closed
 *    by its own ✕ shows its eye on its row, whose press opens it again;
 *  - 1280x720 and 1024x768 (shut and open), 1440x900 open: hidden, the notice in its 20px corner;
 *  - a phone (390x844): hidden; the list's name, id and place in the page (the wrap's child, after the reader) unchanged.
 *  - a share cue in the corner (1440x560): the reader ends over it, and the list's foot follows.
 * MUTANTS (each built alone and served, red here by name after a clean control; the build back byte-identical after):
 *  M1 the list left where it was (`lead` back to the free area's left + 24) → "the list's box is right of the column";
 *  (M2, the legend not the foot, went with its claim in v1.436.10)
 *  M3 the notice back in its corner (`right: 20px`) → "the notice stands left of the list";
 *  M4 the top read only over the list's own x (the controls' column filter kept) → "the same top";
 *  tocr1-film-next-over-index (tests/artifacts/neural_app_mutants.mjs, the served stylesheet): the film's More videos arrow pushed
 *    32px out of the column, over the list → "data-film-next is clear of the list and answers its own point on arrival".
 */

type Box = { left: number; top: number; right: number; bottom: number }
const READY = '[data-reader][data-reader-ready="true"]'

const realPage = async (page: Page, path: string) => {
  const j = journey(page)
  await j.boot(path, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", (route) => route.continue()) } })
  await expect(page.locator(READY)).toBeVisible()
  await settle(j)
  await quiet(page, j)
  return j
}
const settle = async (j: ReturnType<typeof journey>) => { await j.advance(50); await j.readerLayoutSettled(); await j.advance(50) }
/** no reward notice up (the boot can mint one): each dismissed as its ✕ would */
const quiet = async (page: Page, j: ReturnType<typeof journey>) => {
  await page.evaluate(() => { const a = (window as any).__neural; for (let i = 0; i < 9 && a._challengeRewardEl; i++) a._challengeRewardDismiss() })
  await settle(j)
}

/** the drawer opened by its button, and its slide done (`uiShift` eases on the game clock, ~2.8 s to its end): the free area final */
const openDrawer = async (page: Page, j: ReturnType<typeof journey>) => {
  await j.clickByMouse(".ng-logo", "open the drawer")
  const done = () => page.evaluate(() => { const a = (window as any).__neural; return !!a.deckShown && a.uiShift === 1 })
  for (let i = 0; i < 60 && !await done(); i++) await j.advance(200)   // the game clock's time, not the wall's: up to 12 s of it
  expect(await done(), "premise: the drawer is open, its slide done").toBe(true)
  await settle(j)
}

/** the list, the column and the controls round it, as the page has them */
const geo = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, r = a._reader, t = a._readerTocEl as HTMLElement
  const R = (el: Element | null | undefined): Box | null => {
    if (!el || !(el as HTMLElement).isConnected) return null
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el)
    return b.width && b.height && cs.visibility !== "hidden" && cs.display !== "none" ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom } : null
  }
  const col = [r.articleEl, a._landEl, a.optionsRef.current, document.querySelector("[data-land-media-slot]")].map(R).filter(Boolean) as Box[]
  const tops = [...document.querySelectorAll(".ng-logo,.ng-search")].map(R).filter(Boolean) as Box[]
  return {
    W: innerWidth, H: innerHeight, deck: !!a.deckShown, shown: !t.hidden && getComputedStyle(t).display !== "none",
    toc: R(t), rows: t.querySelectorAll(".ng-reader-toc-row").length, top: r.root.getBoundingClientRect().top,
    column: col.length ? { left: Math.min(...col.map((b) => b.left)), right: Math.max(...col.map((b) => b.right)) } : null,
    search: tops.length ? Math.max(...tops.map((b) => b.bottom)) : null, row: a._handShown() ? R(a.optionsRef.current)?.top ?? null : null,
    notice: R(document.querySelector(".ng-challenge-reward")), clear: document.querySelector(".ng-challenge-reward") ? getComputedStyle(document.querySelector(".ng-challenge-reward")!).right : null,
    place: { nav: t.tagName, id: t.id, label: t.getAttribute("aria-label"), parentIsWrap: t.parentElement === a.wrapRef.current,
      inReader: r.root.contains(t), afterReader: !!(r.root.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING) },
  }
})

/** points along the list's four edges (2px in, every 16px) and over each row's words that are not the list's own */
const covered = (page: Page) => page.evaluate(() => {
  const t = (window as any).__neural._readerTocEl as HTMLElement, b = t.getBoundingClientRect()
  const l = b.left + 2, r = b.right - 2, top = Math.max(0, b.top) + 2, bot = Math.min(innerHeight, b.bottom) - 2, pts: [number, number][] = []
  for (let x = l; x <= r; x += 16) pts.push([x, top], [x, bot])
  for (let y = top; y <= bot; y += 16) pts.push([l, y], [r, y])
  // each row's words, where the band shows them: a row the band's foot cuts has its middle under the foot, on the map (the rows
  // scroll inside the band), so only a middle inside the band's own visible box is the list's to own
  for (const a of t.querySelectorAll(".ng-reader-toc-row a")) {
    const g = a.getBoundingClientRect(), y = (g.top + g.bottom) / 2; if (y < top || y > bot) continue
    pts.push([g.left + 8, y], [(g.left + g.right) / 2, y])
  }
  const name = (e: Element | null) => !e ? "nothing" : e.tagName.toLowerCase() + (typeof (e as any).className === "string" && (e as any).className ? "." + (e as any).className.split(" ")[0] : "")
  return { points: pts.length, theirs: pts.flatMap(([x, y]) => { const e = document.elementFromPoint(x, y); return e && t.contains(e) ? [] : [`${Math.round(x)},${Math.round(y)}: ${name(e)}`] }) }
})

/** the controls of the column's right edge and the corner, each: shown, clear of the list's box, and answering its own centre */
const CONTROLS = "[data-land-close],[data-hand-close],[data-film-close],[data-film-next],[data-land-next],[data-land-prev],[data-reward-close],[data-reward-collection],[data-share-open],[data-share-cue]"
const controls = (page: Page) => page.evaluate((sel) => {
  const a = (window as any).__neural, t = a._readerTocEl.getBoundingClientRect(), root = a._reader.root as HTMLElement, v = root.getBoundingClientRect()
  return [...document.querySelectorAll(sel)].flatMap((el) => {
    const b = el.getBoundingClientRect(), cs = getComputedStyle(el), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2
    if (!b.width || !b.height || cs.visibility === "hidden" || y <= 0 || y >= innerHeight) return []
    if (root.contains(el) && (y < v.top || y > v.bottom)) return []   // scrolled out of the reader's own box: not on screen there
    const at = document.elementFromPoint(x, y)
    const meets = b.left < t.right && b.right > t.left && b.top < t.bottom && b.bottom > t.top
    return [{ what: [...el.attributes].find((x) => x.name.startsWith("data-"))!.name, meets, own: !!at && el.contains(at) }]
  })
}, CONTROLS)

/** the list where it shows: the right margin, on the moves' line or up at its top, its foot over the window's, nothing over it and over nothing */
async function besideTheColumn(page: Page, at: string) {
  const g = await geo(page)
  expect(g.shown, `premise: the list shows ${at}`).toBe(true)
  const t = g.toc!
  expect(t.left - g.column!.right, `the list's box is right of the column, 12px clear ${at} ${JSON.stringify(g)}`).toBeGreaterThanOrEqual(12)
  expect(g.W - t.right, `24px inside the window's right edge ${at}`).toBeCloseTo(24, 0)
  expect([t.top >= 0, t.bottom <= g.H], `inside the window ${at}`).toEqual([true, true])
  expect(t.right - t.left, `200px wide ${at}`).toBeCloseTo(200, 0)
  // the same top: 12px under the drawer button and search where they show; beside the open drawer (which hides both), the reader's top;
  // and lower, with the moves, while their row stands lower (WAS: that top at every scroll, whatever stood under the map)
  const top = g.search != null ? g.search + 12 : g.top
  expect(t.top, `the same top: with the moves' row, then 12px under the drawer button and search, or the reader's own top ${at} ${JSON.stringify(g)}`).toBeCloseTo(g.row != null ? Math.max(top, g.row + 10) : top, 0)
  expect(g.H - t.bottom, `its foot 12px or more over the window's ${at} ${JSON.stringify(g)}`).toBeGreaterThanOrEqual(12 - 0.5)
  const c = await covered(page)
  expect(c.points, `premise: points sampled ${at}`).toBeGreaterThan(40)
  expect(c.theirs, `nothing covers the list ${at}`).toEqual([])
  for (const k of await controls(page)) expect(k, `${k.what} is clear of the list and answers its own point ${at}`).toEqual({ what: k.what, meets: false, own: true })
  return g
}

for (const [w, h] of [[1440, 900], [1440, 560]] as [number, number][]) {
  test.describe(`${w}x${h}, by mouse`, () => {
    test.use({ viewport: { width: w, height: h } })
    test(`TOCR1 at ${w}x${h}: the list stands in the right margin, over nothing and under nothing, on arrival, with the question, and with a reward notice`, async ({ page }) => {
      const j = await realPage(page, "/Positions/Mount/Top")
      const g = await besideTheColumn(page, "on arrival")
      expect(g.rows, "premise: the real article gives the list its rows").toBeGreaterThan(8)
      await j.openQuestion(); await settle(j)
      await expect(page.locator("[data-land-close]"), "premise: the question is open, its close button shown").toBeVisible()
      await besideTheColumn(page, "with the question open")
      // a reward notice (4.8 s, the top right corner): it stands left of the list, its right edge 12px short of it, both answering
      await page.evaluate(() => (window as any).__neural.queueChallengeReward("patch", "white-foundations"))
      await expect(page.locator(".ng-challenge-reward"), "premise: a notice is up").toBeVisible()
      await heldReward(page)   // measured first, then pressed
      const n = await geo(page)
      expect(n.toc!.left - n.notice!.right, `the notice stands left of the list, 12px clear ${JSON.stringify(n)}`).toBeCloseTo(12, 0)
      await besideTheColumn(page, "with a reward notice up")
      await j.clickByMouse("[data-reward-close]", "the notice's ✕, where it stands")
      await expect(page.locator(".ng-challenge-reward"), "its ✕ answers").toHaveCount(0)
      if (h < 600) {
        // the short screen: the rows scroll inside the band, and the band ends over the legend (its seam), the rows under it scrolled to
        const over = await page.evaluate(() => { const t = (window as any).__neural._readerTocEl as HTMLElement; return t.scrollHeight - t.clientHeight })
        expect(over, "premise: at this height the rows overflow the band").toBeGreaterThan(20)
      }
    })
  })
}

test.describe("1440x900, every row", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("TOCR1: on the right every row still navigates by a real press, and a closed section's row shows its eye and opens it", async ({ page }) => {
    const j = await realPage(page, "/Positions/Mount/Top")
    await besideTheColumn(page, "on arrival")
    const ids = await page.locator(".ng-reader-toc-row a").evaluateAll((as) => as.map((a) => a.getAttribute("data-section-link")!))
    expect(ids.length, "premise: the real article gives the list its rows").toBeGreaterThan(8)
    // where a row's section or part stands: in the reader's view, or not
    const inView = (id: string) => page.evaluate((id) => {
      const a = (window as any).__neural, r = a._reader, s = [...r.gameSections, ...r.sections].find((x: any) => x.id === id)
      // where the press goes (reader.src.js `link` → `scrollTo`): a part's own surface; the Videos card, which carries
      // `data-media-control` and is never painted (U65), stands for the film's home; any other section, its card
      const el = s.part ? (s.part === "card" ? a._landEl : a.optionsRef.current) : "mediaControl" in s.card.dataset ? document.querySelector("[data-land-media-slot]") : s.card
      const b = el.getBoundingClientRect(), v = r.root.getBoundingClientRect()
      return b.height > 0 && b.top >= v.top - 2 && b.top < v.bottom - 24
    }, id)
    for (let i = 0; i < ids.length; i++) {
      // from the far end first, so the press has somewhere to go
      for (const end of [i < ids.length / 2 ? "foot" : "top", i < ids.length / 2 ? "top" : "foot"]) {
        await page.locator(READY).evaluate((e, end) => { e.scrollTop = end === "top" ? 0 : e.scrollHeight }, end); await settle(j)
        if (!await inView(ids[i])) break
      }
      expect(await inView(ids[i]), `premise: row ${i} (${ids[i]})'s section is out of view before the press`).toBe(false)
      // (at rest the list shows what is left under its line: the row is brought into the list's own view, as a wheel over it brings it)
      const at = await page.locator(".ng-reader-toc-row a").nth(i).evaluate((a) => { a.scrollIntoView({ block: "nearest" }); const g = document.createRange(); g.selectNodeContents(a); const b = g.getClientRects()[0]; return [b.left + 4, (b.top + b.bottom) / 2] })
      // (at a reader's pace: this walk brings row after row to one spot of the list by script, and two presses on one spot within 0.6 s are one,
      // index-beside-moves.spec.ts TWICE)
      if (i) await page.waitForTimeout(620)
      await page.mouse.click(at[0], at[1]); await settle(j)
      expect(await inView(ids[i]), `row ${i} (${ids[i]}) navigates: a press on its words brings its section into view`).toBe(true)
    }
    // the eye: a section closed by its own ✕ shows its eye on its row; the row's press opens it again
    const sec = "principles"
    await page.locator(`[data-section-toggle=${sec}]`).scrollIntoViewIfNeeded(); await settle(j)
    await j.clickByMouse(`[data-section-toggle=${sec}]`, "the section's ✕")
    await expect(page.locator(`[data-section-type=${sec}]`)).toHaveAttribute("data-collapsed", "true")
    await expect(page.locator(`.ng-reader-toc-row[data-toc-type=${sec}]`), "its row shows it closed").toHaveAttribute("data-collapsed", "true")
    await expect(page.locator(`.ng-reader-toc-row[data-toc-type=${sec}] .ng-section-eye`), "with its eye, in the list on the right").toBeVisible()
    await besideTheColumn(page, "a section closed")
    await j.clickByMouse(`.ng-reader-toc-row[data-toc-type=${sec}] a`, "the closed section's row")
    await expect(page.locator(`[data-section-type=${sec}]`), "the row opens it again").toHaveAttribute("data-collapsed", "false")
    await expect(page.locator(`.ng-reader-toc-row[data-toc-type=${sec}] .ng-section-eye`), "and its eye goes").toBeHidden()
  })
})

test.describe("1920x1080, the drawer open", () => {
  test.use({ viewport: { width: 1920, height: 1080 } })
  test("TOCR1: beside the open drawer the list stands in the right margin of the free area, at the reader's own top", async ({ page }) => {
    const j = await realPage(page, "/Positions/Mount/Top")
    await besideTheColumn(page, "the drawer shut")
    await openDrawer(page, j)
    const g = await besideTheColumn(page, "the drawer open")
    expect(g.search, "premise: the drawer hides its button and search").toBeNull()
  })
})

// where the margin is narrower than the list: hidden, as it was on the left at these sizes; the notice keeps its corner
for (const [w, h] of [[1440, 900], [1280, 720], [1024, 768]] as [number, number][]) {
  test.describe(`${w}x${h}, hidden`, () => {
    test.use({ viewport: { width: w, height: h } })
    test(`TOCR1 at ${w}x${h}: where the margin is narrower than the list it stays hidden, the drawer ${w === 1440 ? "open" : "shut and open"}`, async ({ page }) => {
      const j = await realPage(page, "/Positions/Mount/Top")
      for (const drawer of w === 1440 ? ["open"] : ["shut", "open"]) {
        if (drawer === "open") await openDrawer(page, j)
        const g = await geo(page)
        expect([g.deck, g.shown], `hidden, the drawer ${drawer} (${JSON.stringify(g)})`).toEqual([drawer === "open", false])
        await page.evaluate(() => (window as any).__neural.queueChallengeReward("patch", "white-foundations"))
        await expect(page.locator(".ng-challenge-reward"), "premise: a notice is up").toBeVisible()
        expect((await geo(page)).clear, `the notice keeps its 20px corner, the drawer ${drawer}`).toBe("20px")
        await quiet(page, j)
      }
    })
  })
}

test.describe("a phone, 390x844", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test("TOCR1: on a phone the list stays hidden, and its name, id and place in the page are unchanged", async ({ page }) => {
    await realPage(page, "/Positions/Mount/Top")
    const g = await geo(page)
    expect(g.shown, "hidden on a phone").toBe(false)
    expect(g.place, "a nav named Table of contents, id reader-contents, the wrap's child after the reader").toEqual({ nav: "NAV", id: "reader-contents", label: "Table of contents", parentIsWrap: true, inReader: false, afterReader: true })
  })
})

test.describe("1440x560, a share cue in the corner", () => {
  test.use({ viewport: { width: 1440, height: 560 } })
  // The reader ends over a share cue (`_readerReserve`), and the list's foot 12px over that (WAS: over the legend, which steps up over
  // the cue). A stale link's cue stands in for any cue (`_renderShareCue`, the cue's one writer).
  test("TOCR1: a share cue shows in the corner, and the list's foot stands over it", async ({ page }) => {
    const j = await realPage(page, "/Positions/Mount/Top")
    const before = await besideTheColumn(page, "before the cue")
    await page.evaluate(() => { const a = (window as any).__neural; a._shareCue = { kind: "stale" }; a._renderShareCue() })
    await expect(page.locator(".ng-sharecue"), "premise: the cue shows in the corner").toBeVisible()
    await settle(j); await settle(j)
    const g = await besideTheColumn(page, "with the cue")
    expect(g.toc!.bottom, `the list's foot steps up ${JSON.stringify({ before: before.toc, after: g.toc })}`).toBeLessThan(before.toc!.bottom - 20)
    const cue = await page.locator(".ng-sharecue").evaluate((e) => { const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom } })
    expect(g.toc!.bottom, "and over the cue").toBeLessThanOrEqual(cue.top - 12)
  })
})
