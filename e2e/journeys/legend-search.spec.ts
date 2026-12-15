import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

/**
 * v1.254.0 (owner, 2026-11-10), three notes on the dev preview:
 *  1. "Position, Transition, and Submission should be hidden when we go into a specific node. They should only be revealed at the
 *     beginning, like when ... a node or an article has not yet been selected and revealed." The win bar stays.
 *  2. "The table of contents/index is way more important than the legend": where the win bar meets the index or comes close to
 *     its last rows, the bar goes; it comes back when there is room.
 *  3. "A search icon on the right of the dashboard, next to the open drawer icon."
 * CLAIMS CHANGED (UXLAB #9 and #35, owner 2026-12-04: "Legend: 3 s, then fades away", "Legend: bottom right, shown once"): the
 * legend (the key and the win bar) moved from the bottom left, where the player's controls stand now, to the bottom right,
 * right-aligned, and its KEY shows for its first 3 s of the map's frames, fades over 0.6 s, and is then hidden (visibility, so out
 * of the accessibility tree; it never took a press) for the rest of the visit, the map alone included. A once-per-visit flag
 * (`_legendAt`, the first frame's time, `updateUiShift`), never a replayed animation. So note 1 holds only inside those 3 s.
 * PR #513's M3 (orchestrator's ruling, 2026-12-07): "the live Win/Lose bar is information, not legend: it stays for the whole
 * roll"; only the key goes. The bar keeps dev's own rules: away under the reader's column while it is on screen (WINBAR1) and
 * back on the map alone (U137 a). Note 2's step-aside went with the bar's place in the index's column; at the bottom right what
 * puts the bar away for want of room is the column of a narrower screen, and with room again it comes back. A share cue stands
 * in the same corner on a computer, so the legend stands above it.
 * CLAIMS CHANGED (WINFADE, owner 2026-12-15, before the release: "it should fade out after 3s when other elements are shown like any
 * article things", then "any article sections"; winbar-fade.spec.ts): beside any section of a node's page the bar fades 3 s after
 * its own last value or its coming into view. So past the key's 3 s with a page up it is no longer read as ON SCREEN: what M3 and
 * WINBAR1 decide is read (not AWAY, where it is clear of the column), and the screen must show exactly the fade's decision of the
 * same frame (`besidePage`). On the map alone nothing fades it, and it is still read as staying on screen (STAYS).
 *
 * THE CLAIMS, by mouse and by touch:
 *  - the legend stands at the bottom right, right-aligned (the key and the bar end at its right edge), and shows on arrival;
 *  - in its first 3 s the key shows on the map alone and is hidden while a node's card, film or article is on screen
 *    (`_mapAlone`), on a page whose article is alone on screen too (a Principle by its URL); past 3 s of frames the key is
 *    hidden, and it stays hidden: on the map alone again, and after a resize;
 *  - the win bar stays past the key's 3 s: on the map, on the map alone again (at 768, where it was away under the column); on a
 *    node's page beside the index it is not put away (and shows or has faded by its own 3 s, WINFADE); where a narrower screen
 *    puts it under the column it is away, the film's seat row keeping the figure, and with room again it comes back; over a share
 *    cue it stands 12px above it, and is not put away through the first landing;
 *  - the legend never meets the index; every index row stays reachable (1440x560 by wheel, 1366x560 by a finger's drag) and
 *    answers its press.
 *  - the search icon is a 44px target under the drawer button, in its column (v1.401.0, the owner's lab "medal" #30: at the
 *    drawer's search box row, top 62; until then 6px right of the drawer button, at its top, owner note 3 above). It covers
 *    none of the index, the landing card, its film, the hand or the article (each starts below it). THE STAGE IS NO LONGER
 *    CLEAR OF IT (L4 of the independent reader of v1.401.0): the node band spans the width, so in the drawer button's column
 *    the icon sits over the band's left edge; what is claimed is that the band starts below the drawer button's row and that
 *    the landed place is framed clear of the icon by 24px. A tap within about 24px of the icon is the icon's (Chromium's touch
 *    adjustment), so a node drawn that close to it is hard to tap at 390x631: an accepted cost, named in the PR body
 *    (esc-leaves-roll, map-cloze-look and map-press-closes-page sample no point within 24px of a control);
 *    every sampled point of it at 390x631 hits it; a press opens the drawer with its search box focused; it is hidden while the
 *    drawer is open; "/" takes the same seam.
 * Dev's 768-by-touch half of "the key is hidden once a node is revealed", run on v1.395.0's merged build (8 Dec 2026): green by
 * dev's steps (read 5.4 s past the key's first frame, so its 3 s hide it too) and on a node's page on arrival inside them (0.03 s:
 * the card and the film on screen, the key away by `data-away`, not `data-gone`). Only its 1440 mouse form is kept here.
 * HARNESS: frames move only with `j.advance` (test mode arms no rAF loop), so each read pumps one first, and the key's 3 s are
 * pumped frame time; its 0.6 s fade is a CSS transition in wall time, so the hidden state is polled, and a bar that STAYS is read
 * once the slowest fade would be over (`barStays`: a bar put away is still visible through its transition). Past the key's 3 s
 * the bar's decision is read with its premise from one pumped frame (`barRead`, LEGEND1): the opening's card and article can come
 * up by wall time after the last pump, and the bar's decision follows them a frame later. The DSL serves `{}`
 * dossiers; the seat-row case routes real ones so the film has its seat row. Red-proof is at the foot of this file.
 */

type W = any
const frame = async (j: ReturnType<typeof journey>) => { await j.advance(50) }
/** After a viewport change: the app sizes itself on its next frame, the reader lays out, then one more frame for the legend. */
const settle = async (j: ReturnType<typeof journey>) => { await frame(j); await j.readerLayoutSettled(); await frame(j) }
const legend = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, k = a.legendRef.current as HTMLElement, box = k.parentElement as HTMLElement, bar = box.querySelector(".ng-winbar") as HTMLElement
  const on = (el: HTMLElement | null) => { if (!el?.isConnected) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(el).visibility !== "hidden" }
  const r = box.getBoundingClientRect(), kr = k.getBoundingClientRect(), br = bar.getBoundingClientRect()
  // each row's WORD (its last child): a row stretched to the key's width ends at its edge whatever its contents do
  const key = [...k.children].map(c => ((c as HTMLElement).lastElementChild as HTMLElement).getBoundingClientRect().right)
  return { box: getComputedStyle(box).visibility, key: getComputedStyle(k).visibility + " " + getComputedStyle(k).opacity, bar: getComputedStyle(bar).visibility,
    right: innerWidth - r.right, bottom: innerHeight - r.bottom, keyRight: r.right - kr.right, barRight: r.right - br.right, rows: key.map(x => r.right - x),
    now: a.now as number, t: a.now - (a._legendAt || a.now), article: on(a._reader?.articleEl), card: on(a._landEl), film: on(a._landFilmEl), roam: !!a._roam }
})
const keyShown = async (page: Page) => (await legend(page)).key.split(" ")[0]
/** The win bar as a player sees it once any fade has run: its own decision, then its computed visibility (inherited from the
 *  legend's box too) after 0.7 s of real time, longer than the slowest of the legend's transitions (0.6 s). */
const barStays = async (page: Page) => {
  await page.waitForTimeout(700)
  return page.evaluate(() => { const b = document.querySelector(".ng-winbar") as HTMLElement; return { away: b.hasAttribute("data-away"), visibility: getComputedStyle(b).visibility } })
}
const STAYS = { away: false, visibility: "visible" }
/** BESIDE A PAGE (WINFADE, header): the bar's decisions (away, faded) from one moment, then its computed visibility once the slowest
 *  fade is over, no frame in between. `shownOrFaded` is what that read must be: not away, and hidden exactly when faded. */
const besidePage = async (page: Page) => {
  const d = await page.evaluate(() => { const b = document.querySelector(".ng-winbar") as HTMLElement; return { away: b.hasAttribute("data-away"), faded: b.hasAttribute("data-faded") } })
  await page.waitForTimeout(700)
  return { ...d, visibility: await page.evaluate(() => getComputedStyle(document.querySelector(".ng-winbar")!).visibility) }
}
const shownOrFaded = (b: { faded: boolean }) => ({ away: false, visibility: b.faded ? "hidden" : "visible" })
/** THE BAR'S DECISION AND ITS PREMISE FROM ONE FRAME (LEGEND1, PR #513's L-R3-2; dev's own e2e-full red, 9 Dec 2026). The bar's
 *  away is written at the top of a frame (`updateUiShift`), so a page that comes up after it, by wall time (the opening's landing
 *  card waits for the reader to adopt its rows), is decided on the NEXT frame. Measured at 768 by touch on dev 64f06db2e: past
 *  the key's 3 s the card and the article are on screen in 3 of 3 unloaded runs, the bar under the reader's column and not yet
 *  away; one frame later WINBAR1 puts it away, which is the CI red, and reading `_mapAlone()` beside that stale decision is red
 *  every time. So one frame is pumped and the decision ("away"), "the map alone" and "under the column" are read in ONE evaluate,
 *  then the computed visibility after 0.7 s of real time (the legend's slowest fade is 0.6 s), with no frame in between. */
const barRead = async (page: Page) => {
  const at = await page.evaluate(() => {
    const a = (window as W).__neural
    a.advance(50)
    const b = document.querySelector(".ng-winbar") as HTMLElement, g = document.querySelector("[data-reader-body]")?.getBoundingClientRect(), r = b.getBoundingClientRect()
    return { away: b.hasAttribute("data-away"), faded: b.hasAttribute("data-faded"), alone: a._mapAlone() as boolean, under: !!g && g.width > 0 && r.left < g.right && r.right > g.left }
  })
  await page.waitForTimeout(700)
  return { ...at, visibility: await page.evaluate(() => getComputedStyle(document.querySelector(".ng-winbar")!).visibility) }
}
const under = (page: Page) => page.evaluate(() => { const b = document.querySelector(".ng-winbar")!.getBoundingClientRect(), g = document.querySelector("[data-reader-body]")!.getBoundingClientRect(); return b.left < g.right && b.right > g.left })
/** A point of bare map: the canvas owns it AND the app's own picker (`_updateHover`, the tap's hit test) finds no node there. */
const emptyMap = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  try {
    for (let y = 100; y < innerHeight - 60; y += 37) for (let x = innerWidth - 40; x > 140; x -= 53) {
      const e = document.elementFromPoint(x, y); if (e?.tagName !== "CANVAS") continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
    }
    return null
  } finally { a._hover = was }
})

for (const [width, height, touch] of [[1440, 900, false], [768, 1024, true]] as [number, number, boolean][]) {
  test.describe(`${width}x${height}, by ${touch ? "touch" : "mouse"}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch })
    test(`UXLAB #9/#35: the legend shows at the bottom right, its key for its first 3 s and on the map alone, then gone for the visit; the win bar stays (${width}, by ${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await frame(j)
      const start = await legend(page)
      expect({ card: start.card, film: start.film, article: start.article }, "premise: the start, before the first landing, is the map alone").toEqual({ card: false, film: false, article: false })
      expect(start.now, "premise: the map's frames have run less than 3 s").toBeLessThan(2.5)
      expect([Math.round(start.right), Math.round(start.bottom)], "the legend stands 38px from the right, 30px from the bottom").toEqual([38, 30])
      expect([Math.round(start.keyRight), Math.round(start.barRight), ...start.rows.map(Math.round)], "right-aligned: the key, each row's word and the bar end at its right edge").toEqual([0, 0, ...start.rows.map(() => 0)])
      await expect.poll(async () => { await frame(j); const l = await legend(page); return [l.box, l.key, l.bar].join(" ") }, { message: "it shows on arrival, the key on the map alone" }).toBe("visible visible 1 visible")
      // ...the key for its first 3 s of frames, then it fades and is hidden
      const left = 2.9 - (await legend(page)).now
      if (left > 0) await j.advance(left * 1000)
      expect(await keyShown(page), "the key still shows just under 3 s").toBe("visible")
      await j.advance(300)
      await expect.poll(() => keyShown(page), { message: "past 3 s the key is hidden" }).toBe("hidden")
      await expect(page.locator(".ng-legendkey"), "and out of the accessibility tree").toBeHidden()
      // Past the key's 3 s the bar is decided by its own rules, read with their premise from the same frame (`barRead`): on the map
      // alone it STAYS (PR #513 M3: information, not legend); with a page up (the opening's card and article, by wall time) WINBAR1
      // decides, away exactly where the bar falls under the reader's column. At 1440 it never does, so the bar stays there either way.
      // Which branch ran is printed, so a run where the map was never alone is counted, not silent.
      const read = await barRead(page)
      console.log(`[legend-search] past the key's 3 s at ${width}: ${read.alone ? "the map alone, the bar STAYS" : `a page up, WINBAR1 (under the column: ${read.under}), WINFADE (faded: ${read.faded})`}`)
      if (read.alone) expect({ away: read.away, visibility: read.visibility }, "past the key's 3 s the win bar stays (the map alone: PR #513 M3, information, not legend)").toEqual(STAYS)
      else {
        if (width >= 1000) expect(read.under, "premise: at 1440 the bar never falls under the reader's column").toBe(false)
        expect({ away: read.away, visibility: read.visibility }, `past the key's 3 s the win bar stays except under the reader's column (a page up: WINBAR1 decides; under the column: ${read.under}; and WINFADE's own 3 s: faded ${read.faded})`)
          .toEqual({ away: read.under, visibility: read.under || read.faded ? "hidden" : "visible" })
      }
      // a landing: the bar stays where it is clear of the reader's grid (1440, beside the index) and is away where it falls under
      // it (768), measured from the boxes (WINBAR1, owner 2026-11-11; winbar-fold.spec.ts pins the 768 half)
      await j.land("Mount Top")
      await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
      await j.readerLayoutSettled(); await frame(j)
      const landed = await legend(page)
      expect(landed.card || landed.article, `premise: the node's card or article is on screen ${JSON.stringify(landed)}`).toBe(true)
      expect(await under(page), "premise: the bar falls under the grid at 768 and not at 1440").toBe(width < 1000)
      if (width < 1000) {
        await expect.poll(async () => { await frame(j); return page.locator(".ng-winbar").getAttribute("data-away") }, { message: "under the column the win bar is away (its decision, `data-away`: since WINFADE a faded bar is hidden too, so visibility alone no longer tells)" }).toBe("")
        await expect(page.locator(".ng-winbar"), "under the column the win bar is away").toBeHidden()
      }
      else {
        const b = await besidePage(page)
        console.log(`[legend-search] landed at ${width}: WINFADE faded ${b.faded}`)
        expect({ away: b.away, visibility: b.visibility }, "the win bar stays beside the index: not away (WINBAR1), shown unless its own 3 s faded it (WINFADE)").toEqual(shownOrFaded(b))
      }
      // A patch earned at this landing shows its notice at the top; put it away first, so no tap below lands on it.
      const reward = await page.evaluate(() => { const b = document.querySelector("[data-reward-close]"), r = b?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] as [number, number] : null })
      if (reward) { if (touch) await page.touchscreen.tap(...reward); else await page.mouse.click(...reward); await j.advance(600); await j.readerLayoutSettled() }
      // Free roam: one press on the bare map closes the page, and the article goes with it (U123; BGCLOSE, v1.294.0): the map
      // alone again, where the key used to come back
      await j.advance(600)
      const tap = await emptyMap(page); expect(tap, "premise: an empty point on the map").not.toBeNull()
      if (touch) await page.touchscreen.tap(...tap!); else await page.mouse.click(...tap!)
      await j.readerLayoutSettled(); await frame(j)
      // dev's claim kept in its own words (v1.254.0's ghost press; the harness row ghost-press-reopens-card greps this test)
      expect((await legend(page)).card, "the tap that closed the card does not reopen it").toBe(false)
      const roam = await legend(page)
      expect({ card: roam.card, film: roam.film, roam: roam.roam, article: roam.article }, "premise: free roam, the map alone again").toEqual({ card: false, film: false, roam: true, article: false })
      for (let i = 0; i < 4; i++) { await frame(j); expect(await keyShown(page), "the map alone does not bring the key back").toBe("hidden") }
      // WINBAR1's other half (owner's pick U137 a): the bar is away only while the article's column is on screen, so the map alone
      // has it back, at 768 too (where it was away under the column above)
      await expect.poll(async () => { await frame(j); return page.evaluate(() => getComputedStyle(document.querySelector(".ng-winbar")!).visibility) }, { message: "the map alone keeps the win bar" }).toBe("visible")
      expect(await barStays(page), "the map alone keeps the win bar").toEqual(STAYS)
      await page.setViewportSize({ width: width - 40, height }); await settle(j)
      expect(await keyShown(page), "nor does a resize bring the key back").toBe("hidden")
    })
  })
}

const seatFigure = (page: Page) => page.evaluate(() => ({ bar: document.querySelector(".ng-winbar [data-legend-win]")!.getAttribute("data-win-chance")!, seat: document.querySelector("[data-current-film-win]")?.textContent ?? null }))
const realPage = async (page: Page, j: ReturnType<typeof journey>, path: string) => {
  await j.boot(path, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
}

test.describe("a page on arrival, 1440 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("UXLAB #9/#35: on a node's page the key is away from the start; the bar shows, and past the key's 3 s it stays, with the film's seat row's figure", async ({ page }) => {
    const j = journey(page)
    await realPage(page, j, "/Positions/Mount/Top")
    await frame(j)
    const first = await legend(page)
    expect(first.now, "premise: inside the legend's 3 s").toBeLessThan(2.5)
    expect(first.article, "premise: the article is on screen").toBe(true)
    await expect(page.locator(".ng-legendkey"), "a node revealed: the key is away").toBeHidden()
    expect([first.box, first.bar], "the bar shows").toEqual(["visible", "visible"])
    const toc = await page.evaluate(() => { const t = (window as W).__neural._readerTocEl, r = t && !t.hidden ? t.getBoundingClientRect() : null, b = document.querySelector(".ng-legend")!.getBoundingClientRect(); return r && { meets: b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top } })
    expect(toc, "the legend never meets the index").toEqual({ meets: false })
    await j.advance(3200)
    await expect.poll(() => page.evaluate(() => (window as W).__neural.legendRef.current.hasAttribute("data-gone")), { message: "premise: past 3 s, the key is gone" }).toBe(true)
    const past = await besidePage(page)
    expect({ away: past.away, visibility: past.visibility }, `past the key's 3 s the bar stays on the page (PR #513 M3): not away, shown unless its own 3 s faded it (WINFADE: faded ${past.faded})`).toEqual(shownOrFaded(past))
    await expect.poll(() => page.locator(".ng-winbar [data-legend-win]").getAttribute("data-win-chance"), { message: "premise: the bar's number is worked out", timeout: 60_000 }).toMatch(/\d/)
    const fig = await seatFigure(page)
    expect(fig.seat, "the bar and the film's seat row print the same figure").toBe(fig.bar.replace(/%/g, ""))
  })
  // L2 of PR #513's reader: the case dev had, an article ALONE on screen (no card, no film): a page (a Principle with no videos, by
  // its URL), which free roam never puts away. Not Base: its own film is on screen too, and a film alone already keeps the key
  // away. Read inside the key's 3 s, where "away" is the article's doing and not the 3 s's.
  test("v1.254.0: an article alone on screen is a node revealed: inside its 3 s the key stays away on a page (a Principle)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/Principles/Microing")
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toHaveAttribute("data-reader-path", "/Principles/Microing")
    await j.readerLayoutSettled(); await frame(j)
    const read = await legend(page)
    expect({ card: read.card, film: read.film, article: read.article }, "premise: a page, its article alone on screen").toEqual({ card: false, film: false, article: true })
    expect(read.t, "premise: inside the key's 3 s").toBeLessThan(2.5)
    await expect(page.locator(".ng-legendkey"), "an article on screen is a node revealed: the key stays away on a page").toBeHidden()
  })
})

const bar = (page: Page) => page.evaluate(() => getComputedStyle(document.querySelector(".ng-winbar")!).visibility)
test.describe("1440, by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  // v1.254.0's step-aside ("comes back when there is room") at the bar's place since UXLAB #35, the bottom right: what takes its
  // room there is the reader's column on a narrower screen (WINBAR1, `barUnder`), and with room again the bar comes back.
  test("v1.254.0, WINBAR1: the win bar steps aside where the column takes its room, the film's seat row keeping the figure, and with room again, the bar comes back (1440, by mouse)", async ({ page }) => {
    const j = journey(page)
    await realPage(page, j, "/Positions/Mount/Top")
    await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
    await j.readerLayoutSettled(); await frame(j)
    await j.advance(3200); await settle(j)
    expect(await under(page), "premise: at 1440x900 the bar is clear of the grid").toBe(false)
    const roomy = await besidePage(page)
    expect({ away: roomy.away, visibility: roomy.visibility }, `with room, past the key's 3 s, the bar shows: not away, shown unless its own 3 s faded it (WINFADE: faded ${roomy.faded})`).toEqual(shownOrFaded(roomy))
    await page.setViewportSize({ width: 1024, height: 900 }); await settle(j)
    expect(await under(page), "premise: at 1024x900 the bar falls under the grid").toBe(true)
    // WINFADE: past its 3 s beside the page the bar is faded already, so the step aside is read as its decision (`data-away`) with
    // the visibility; read by visibility alone, bar-never-away survived the replay on the WINFADE build
    await expect.poll(async () => { await frame(j); return [await page.locator(".ng-winbar").getAttribute("data-away"), await bar(page)] }, { message: "where the column takes its room, the bar steps aside" }).toEqual(["", "hidden"])
    await expect.poll(() => page.locator(".ng-winbar [data-legend-win]").getAttribute("data-win-chance"), { message: "premise: the bar's number is worked out", timeout: 60_000 }).toMatch(/\d/)
    const fig = await seatFigure(page)
    expect(fig.seat, "the film's seat row keeps the figure while the bar is away").toBe(fig.bar.replace(/%/g, ""))
    await page.setViewportSize({ width: 1440, height: 900 }); await settle(j)
    expect(await barStays(page), "with room again, the bar comes back").toEqual(STAYS)
  })
})

const sectionAt = (page: Page, type: string) => page.evaluate(t => {
  const r = (window as W).__neural._reader, el = document.querySelector(`[data-reader-body] [data-section-type="${t}"], [data-reader-body] > [data-section-type="${t}"]`) as HTMLElement | null
  if (!el) return null
  const b = el.getBoundingClientRect(), root = r.root.getBoundingClientRect()
  return { top: Math.round(b.top - root.top), visible: b.bottom > 0 && b.top < innerHeight }
}, type)

/** A finger's drag through CDP (short-phone-answers.spec.ts's): down at (x, y0), dy px UP in 12 moves, held still, then lifted. */
async function finger(page: Page, x: number, y0: number, dy: number) {
  const cdp = await page.context().newCDPSession(page)
  const t = (type: string, y?: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x, y }] })
  await t("touchStart", y0)
  for (let i = 1; i <= 12; i++) { await t("touchMove", y0 - (i * dy) / 12); await page.waitForTimeout(16) }
  await page.waitForTimeout(150)
  await t("touchEnd")
  await cdp.detach()
}
test.describe("1440x560, by mouse", () => {
  test.use({ viewport: { width: 1440, height: 560 } })
  // Dev's mouse half of "every index row stays reachable ... and answers its press" (1440x560 by wheel), which the first round
  // dropped with the step-aside it shared a test with: the wheel over the index brings its last row into the index's own view (its
  // rows scroll inside its band since UXLAB #88), the row owns its point, and a real mouse press goes to its section.
  // reader-index-band.spec.ts pins the wheel and the hit at 1440x520; the press is this test's.
  test("v1.254.0: a wheel over the index reaches its last row, and it answers a mouse press (1440x560, by mouse)", async ({ page }) => {
    const j = journey(page)
    await realPage(page, j, "/Positions/Mount/Top")
    await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
    await j.readerLayoutSettled(); await frame(j)
    const t = await page.evaluate(() => { const r = document.querySelector(".ng-reader-toc")!.getBoundingClientRect(); return { left: r.left, top: r.top } })
    await page.mouse.move(t.left + 60, t.top + 80)
    for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60) }
    await j.readerLayoutSettled(); await frame(j)
    const last = await page.evaluate(() => {
      const rows = [...document.querySelectorAll(".ng-reader-toc-row a")] as HTMLElement[], el = rows[rows.length - 1], r = el.getBoundingClientRect()
      const e = document.elementFromPoint(r.left + 24, r.top + r.height / 2)
      return { x: r.left + 24, y: r.top + r.height / 2, inView: r.top >= 0 && r.bottom <= innerHeight, hit: !!e && el.contains(e), type: el.closest(".ng-reader-toc-row")!.getAttribute("data-toc-type") }
    })
    expect(last, "the index's last row is reachable by wheel and owns its point").toMatchObject({ inView: true, hit: true })
    expect((await sectionAt(page, last.type!))?.visible, "premise: its section is not on screen yet").toBe(false)
    await page.mouse.click(last.x, last.y)
    await j.readerLayoutSettled()
    expect((await sectionAt(page, last.type!))?.visible, "the last row's press goes to its section").toBe(true)
  })
})
test.describe("1366x560, by touch", () => {
  test.use({ viewport: { width: 1366, height: 560 }, hasTouch: true })
  // L3 of PR #513's reader: the index's end reached by a FINGER, dragged up the index (its rows scroll inside its band, UXLAB #88),
  // where this test had set `scrollTop` itself. At 1366x768, this test's size until now, the index of Mount's real page no longer
  // overflows its band (34px rows, not dev's 44: measured on the build before PR #513's fixes, this premise red), so the old `scrollTop`
  // scrolled nothing and the last row stood on screen anyway; 560 tall (a short laptop's window with a taskbar and the browser's
  // bars) gives the drag a subject.
  test("v1.254.0: on a short laptop screen a finger's drag reaches the index's last row, and it answers a tap (1366x560, by touch)", async ({ page }) => {
    const j = journey(page)
    await realPage(page, j, "/Positions/Mount/Top")
    await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
    await j.readerLayoutSettled(); await frame(j)
    const toc = () => page.evaluate(() => { const t = document.querySelector(".ng-reader-toc") as HTMLElement, r = t.getBoundingClientRect(); return { left: r.left, top: r.top, bottom: r.bottom, scroll: t.scrollTop, max: t.scrollHeight - t.clientHeight } })
    const t0 = await toc()
    expect(t0.max, "premise: the index's rows overflow its band").toBeGreaterThan(20)
    for (let i = 0; i < 6 && (await toc()).scroll < t0.max - 1; i++) {
      const t = await toc()
      await finger(page, t.left + 40, t.bottom - 30, Math.max(60, t.bottom - t.top - 90))
      await page.waitForTimeout(300)
    }
    expect((await toc()).scroll, "a finger's drag scrolls the index to its end").toBeGreaterThanOrEqual(t0.max - 1)
    await j.readerLayoutSettled(); await frame(j)
    const row = await page.evaluate(() => {
      const rows = [...document.querySelectorAll(".ng-reader-toc-row a")] as HTMLElement[], last = rows[rows.length - 1]
      const r = last.getBoundingClientRect(), e = document.elementFromPoint(r.left + 24, r.top + r.height / 2)
      return { x: r.left + 24, y: r.top + r.height / 2, inView: r.bottom <= innerHeight, hit: !!e && last.contains(e), type: last.closest(".ng-reader-toc-row")!.getAttribute("data-toc-type") }
    })
    expect(row, "the last row is on screen and owns its point").toMatchObject({ inView: true, hit: true })
    expect((await sectionAt(page, row.type!))?.visible, "premise: its section is not on screen yet").toBe(false)
    await page.touchscreen.tap(row.x, row.y)
    await j.readerLayoutSettled()
    expect((await sectionAt(page, row.type!))?.visible, "the tap goes to its section").toBe(true)
  })
})

const icon = (page: Page) => page.evaluate(() => {
  const s = document.querySelector(".ng-search") as HTMLElement, l = document.querySelector(".ng-logo") as HTMLElement, a = (window as W).__neural
  const r = s.getBoundingClientRect(), lr = l.getBoundingClientRect(), R = 12, k = R - R / Math.SQRT2 + 1
  const pts: [string, number, number][] = [["centre", r.left + r.width / 2, r.top + r.height / 2],
    ["left edge", r.left + 1, r.top + r.height / 2], ["right edge", r.right - 1, r.top + r.height / 2], ["top edge", r.left + r.width / 2, r.top + 1], ["bottom edge", r.left + r.width / 2, r.bottom - 1],
    ["top-left", r.left + k, r.top + k], ["top-right", r.right - k, r.top + k], ["bottom-left", r.left + k, r.bottom - k], ["bottom-right", r.right - k, r.bottom - k]]
  const missed = pts.filter(([, x, y]) => { const e = document.elementFromPoint(x, y); return !e || !s.contains(e) }).map(([n]) => n)
  const below = (el: HTMLElement | null) => { if (!el?.isConnected || el.hidden) return null; const b = el.getBoundingClientRect(); return b.width && b.height && b.left < r.right && b.right > r.left ? Math.round(b.top) : null }
  const band = a._reader?.nodeBand?.top ?? null, at = a.currentPos, sc = a.W / a.cam.vw
  const pt = at >= 0 ? (({ x, y }) => ({ x: a.W / 2 + (x - a.cam.cx) * sc, y: a.H / 2 + (y - a.cam.cy) * sc }))(a.pairMid(a.nodes[at])) : null
  return { box: [r.left, r.top, r.width, r.height], logo: [lr.left, lr.top, lr.width, lr.height], label: s.getAttribute("aria-label"), missed, bottom: r.bottom,
    tocTop: below(a._readerTocEl), bandTop: band, cardTop: below(a._landEl), filmTop: below(a._landFilmEl), handTop: below(a.optionsRef.current), articleTop: below(a._reader?.articleEl),
    place: pt && { x: Math.round(pt.x), y: Math.round(pt.y), under: pt.x > r.left - 24 && pt.x < r.right + 24 && pt.y > r.top - 24 && pt.y < r.bottom + 24 } }
})
const opened = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = document.querySelector(".ng-search") as HTMLElement
  return { drawer: !!a.deckShown, focused: document.activeElement === a.explorerSearchRef.current, icon: getComputedStyle(s).visibility, via: (a.beats || []).filter((b: any) => b.beat === "search_open").map((b: any) => b.via) }
})

for (const [width, height, touch] of [[390, 631, true], [1440, 900, false]] as [number, number, boolean][]) {
  test.describe(`search ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test(`v1.254.0: the search icon under the drawer button opens search (${width}x${height}, by ${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/Positions/Mount/Top")
      await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
      await j.readerLayoutSettled()
      const g = await icon(page)
      expect(g.label, "it is named Search").toBe("Search")
      expect([g.box[2], g.box[3]], "a 44px target").toEqual([44, 44])
      // v1.401.0 (#30): under the drawer button, in its column, at the row of the drawer's own search box (read once it
      // opens, below); until then `[6, 0]`, "6px right of the drawer button, at its top"
      expect(g.box[0], "in the drawer button's column").toBe(g.logo[0])
      expect(g.box[1], "under the drawer button").toBeGreaterThanOrEqual(g.logo[1] + g.logo[3])
      expect(g.missed, `every sampled point of the icon hits it (elementFromPoint), ${JSON.stringify(g)}`).toEqual([])
      for (const [what, top] of [["the index", g.tocTop], ["the card", g.cardTop], ["the film", g.filmTop], ["the hand", g.handTop], ["the article", g.articleTop]] as [string, number | null][])
        if (top != null) expect(top, `${what} starts below the icon ${JSON.stringify(g)}`).toBeGreaterThanOrEqual(g.bottom)
      // the stage: the node band spans the width, so in the drawer button's column the icon now sits over its left edge (#30);
      // it starts below the drawer button's row, as it is measured from, and the landed place is framed clear of the icon
      // (until v1.401.0 the icon sat in that row and "the node band starts below the icon" held)
      expect(g.bandTop, `the node band starts below the drawer button ${JSON.stringify(g)}`).toBeGreaterThanOrEqual(g.logo[1] + g.logo[3])
      expect(g.place, `premise: the page's place is the one landed on ${JSON.stringify(g)}`).not.toBeNull()
      expect(g.place!.under, `the landed place is framed clear of the icon, by 24px ${JSON.stringify(g)}`).toBe(false)
      if (touch) await page.touchscreen.tap(g.box[0] + 22, g.box[1] + 22)
      else await j.clickByMouse(".ng-search", "the search icon")
      await expect.poll(() => opened(page), { message: "a press opens the drawer with its search box focused" }).toEqual({ drawer: true, focused: true, icon: "hidden", via: ["icon"] })
      expect(await page.evaluate(() => document.querySelector(".ng-explorer-search")!.getBoundingClientRect().top), "the icon sat at the row it opens into (#30)").toBe(g.box[1])
      await page.keyboard.type("armbar")
      await expect(page.locator(".ng-learning-list"), "the drawer's search answers").toContainText(/armbar/i)
      const shut = await page.evaluate(() => { const r = document.querySelector(".ng-explorer-close")!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as [number, number] })
      if (touch) await page.touchscreen.tap(...shut); else await j.clickByMouse(".ng-explorer-close", "the drawer's close")
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "premise: the drawer closes" }).toBe(false)
      await expect(page.locator(".ng-search"), "the icon is back once the drawer closes").toBeVisible()
      if (!touch) {
        await page.keyboard.press("/")
        await expect.poll(async () => (await opened(page)).via, { message: "\"/\" takes the same seam" }).toEqual(["icon", "key"])
      }
    })
  })
}

/**
 * THE LEGEND AND THE SHARE CUE SHARE A CORNER ON A COMPUTER (UXLAB #35): the cue's foot 24px up and 44px tall, the legend's foot
 * 30px up, so the two always meet there. The first round put the whole legend away while they met; since PR #513's M3 the win bar
 * stays for the roll, so the legend stands 12px ABOVE a cue that shows (`updateUiShift` sets its `bottom`), and back at 30px when
 * the cue goes. (Its first cut stood it 12px LEFT of the cue, which carried the bar under the reader's column: at the first
 * landing the bar went away, then hidden, for the rest of the roll; a checker of the fixes.) Arrived on a shared link (a
 * computer's drawer, opened on the shared list, shut by its ✕), with the cue up inside the key's first 3 s: on a computer the
 * legend stands clear of the cue, above it, and shows; past the key's 3 s the bar stays there, and after the first landing (its
 * article on screen) too. On a phone the cue stands above the legend (bottom 84), and the phone's stylesheet keeps the legend at
 * 14px. MUTANT (red here by name after a clean control): the cue's place not read ("1440x900: the legend stands 12px above the
 * share cue, clear of it").
 */
for (const [width, height, touch] of [[1440, 900, false], [390, 844, true]] as [number, number, boolean][]) {
  test.describe(`a shared link, ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test(`the legend stands clear of the share cue, and its bar stays beside it (${width}x${height})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await j.land("Mount Top")
      const code = await page.evaluate(() => {
        const a = (window as W).__neural, ids = (a.adj[a.currentPos] || []).map((i: number) => a.nodes[i])
          .filter((x: W) => x && typeof x.o === "number" && (x.ty === "transitions" || x.ty === "submissions")).slice(0, 3).map((x: W) => x.id)
        const lid = a.newList(); for (const id of ids) a.addToList(id, lid)
        return a.listShareCode(lid)
      })
      // the production `/l/* /l.html 200` rewrite (share-camera.spec.ts)
      const shell = readFileSync(resolve(__dirname, "../../source/public/l.html"))
      await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))
      await j.boot(`/l/${code}`)
      // a computer opens the drawer on the shared list, and the cue waits while the drawer owns its corner: its button shuts it
      await j.advance(50)
      if (await page.evaluate(() => !!(window as W).__neural.deckShown)) await j.clickByMouse(".ng-explorer-close", "the drawer's close")
      const read = () => page.evaluate(() => {
        const a = (window as W).__neural, box = a.legendRef.current.parentElement as HTMLElement, cue = a.shareCueRef.current as HTMLElement
        const lr = box.getBoundingClientRect(), cr = cue.getBoundingClientRect()
        return { cue: cr.height > 0, meet: cr.height > 0 && lr.left < cr.right && lr.right > cr.left && lr.top < cr.bottom && lr.bottom > cr.top,
          gap: Math.round(cr.top - lr.bottom), shown: getComputedStyle(box).visibility, t: a.now - (a._legendAt || a.now) }
      })
      await expect.poll(async () => { await j.advance(50); return (await read()).cue }, { message: "premise: the share cue is up" }).toBe(true)
      const r = await read()
      expect(r.t, "premise: inside the key's first 3 s").toBeLessThan(3)
      if (touch) expect([r.meet, r.shown], `${width}x${height}: the cue stands above the legend, and the legend shows`).toEqual([false, "visible"])
      else expect([r.meet, r.gap, r.shown], `${width}x${height}: the legend stands 12px above the share cue, clear of it`).toEqual([false, 12, "visible"])
      await j.advance(3200)
      if (!touch) {
        expect(await barStays(page), `${width}x${height}: past the key's 3 s the bar stays over the cue`).toEqual(STAYS)
        await expect.poll(async () => { await j.advance(500); return page.evaluate(() => { const a = (window as W).__neural, el = a._reader?.articleEl as HTMLElement | undefined; return !!el?.isConnected && getComputedStyle(el).visibility === "visible" && !a._mapAlone() }) },
          { timeout: 30_000, message: "premise: the first landing, its article on screen" }).toBe(true)
        await j.advance(4500)
        const landed = await besidePage(page)
        expect({ away: landed.away, visibility: landed.visibility }, `${width}x${height}: after the first landing the bar stays over the cue: not away, shown unless its own 3 s faded it (WINFADE: faded ${landed.faded})`).toEqual(shownOrFaded(landed))
      }
    })
  })
}

// Red-proof (re-run by PR #513's L2 on its fixed build, each mutant alone on the served bundle against a green baseline, each killed at
// the named claim; the harness rows were retargeted to this build):
//   tests/artifacts/neural_app_mutants.mjs
//     key-shows-over-article (`_mapAlone` without the article) ............ an article on screen is a node revealed: the key stays away on a
//                                                                             page (the Principle; on Mount it SURVIVES, its card and film keep the key away)
//     key-never-away / key-away-css-lost (neural.css) ...................... a node revealed: the key is away
//     key-never-shown ...................................................... it shows on arrival, the key on the map alone
//     key-gone-never-set / key-gone-css-lost (neural.css) .................. past 3 s the key is hidden
//     key-gone-cleared-in-roam ............................................. the map alone does not bring the key back
//     legend-right-lost (the writer's 30 -> 0) ............................. the legend stands 38px from the right, 30px from the bottom
//     key-align-lost (the key's align-items dropped) ....................... right-aligned
//     legend-cue-unread (the share cue's place not read) ................... the legend stands 12px above the share cue, clear of it
//     winbar-hidden-with-key (PR #513's M3: the bar away with the key) ..... past the key's 3 s the win bar stays
//     winbar-away-on-map-alone (WINBAR2, 768 by touch) ..................... the map alone keeps the win bar
//     bar-never-away / bar-away-css-lost (neural.css) ...................... where the column takes its room, the bar steps aside
//     bar-away-sticks ...................................................... with room again, the bar comes back
//     search-icon-capture (the icon's pointerdown stop removed, §6.1) ...... a press opens the drawer
//     search-icon-over-drawer / search-no-focus (390 by touch) ............. a press opens the drawer
//     slash-own-path ("/" off the seam) .................................... "/" takes the same seam
//     search-phone-seat-lost (neural.css) .................................. 6px right of the drawer button (v1.401.0: "under the
//                                                                            drawer button, in its column")
//   reading.css, alone on the served build (PR #513's L3): the index's `touch-action:pan-y` -> none ... a finger's drag scrolls the
//   index to its end.
//   Re-run on v1.395.0's merged build (8 Dec 2026): bar-never-away and winbar-away-on-map-alone, retargeted (the minifier's f -> p),
//   killed at their claims.
//   tests/artifacts/article_sections_mutants.mjs (on the reader)
//     index-press-goes-nowhere (an index row's scroll to its section dropped, 1440x560) .. the last row's press goes to its section
//     NON-KILL, recorded: ghost-press-reopens-card (the button guard removed, 768 by touch): since BGCLOSE the label its press landed
//     on is never on screen; the claim's words stay ("the tap that closed the card does not reopen it"); hidden-sections pins it.
//   tests/artifacts/free_roam_mutants.mjs
//     legend-no-put-away (free roam leaves the article up, 1440) ........... premise: free roam, the map alone again
//   RETIRED (PR #513's L2): key-away-sticks (the key no longer comes back past its 3 s, and inside them no journey leaves the map alone
//   and returns); bar-clearance-lost and bar-never-away-touch, with the bar's place in the index's column.
// UNGUARDED: reader.src.js's execution-label occupied list naming `.ng-search` (no journey frames a travelling name there).
