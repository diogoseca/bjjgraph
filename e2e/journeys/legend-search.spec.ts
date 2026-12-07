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
 * right-aligned; it shows for its first 3 s of the map's frames, fades over 0.6 s, and is then hidden (visibility, so out of the
 * accessibility tree; it never took a press) for the rest of the visit, the map alone included. A once-per-visit flag
 * (`_legendAt`, the first frame's time, `updateUiShift`), never a replayed animation. So note 2's step-aside is gone with the bar's place in the index's
 * column, and note 1 holds only inside those 3 s (the key still shows on the map alone and stays away on a revealed node).
 *
 * THE CLAIMS, by mouse and by touch:
 *  - the legend stands at the bottom right, right-aligned (the key and the bar end at its right edge), and shows on arrival;
 *  - in its first 3 s the key shows on the map alone and is hidden on a page whose article is on screen (`_mapAlone`), while the
 *    bar shows; past 3 s of frames the whole legend is hidden, and it stays hidden: on the map alone again, and after a resize;
 *  - the film's seat row keeps the win figure once the bar is gone; the legend never meets the index; every index row stays
 *    reachable (1366x768 by touch) and answers its press.
 *  - the search icon is a 44px target 6px right of the drawer button, at its top, covering neither the index nor the stage;
 *    every sampled point of it at 390x631 hits it; a press opens the drawer with its search box focused; it is hidden while the
 *    drawer is open; "/" takes the same seam.
 * HARNESS: frames move only with `j.advance` (test mode arms no rAF loop), so each read pumps one first, and the legend's 3 s are
 * pumped frame time; its 0.6 s fade is a CSS transition in wall time, so the hidden state is polled. The DSL serves `{}`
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
    now: a.now as number, article: on(a._reader?.articleEl), card: on(a._landEl), film: on(a._landFilmEl), roam: !!a._roam }
})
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
    test(`UXLAB #9/#35: the legend shows at the bottom right for its first 3 s, the key on the map alone, then is gone for the visit (${width}, by ${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await frame(j)
      const start = await legend(page)
      expect({ card: start.card, film: start.film, article: start.article }, "premise: the start, before the first landing, is the map alone").toEqual({ card: false, film: false, article: false })
      expect(start.now, "premise: the map's frames have run less than 3 s").toBeLessThan(2.5)
      expect([Math.round(start.right), Math.round(start.bottom)], "the legend stands 38px from the right, 30px from the bottom").toEqual([38, 30])
      expect([Math.round(start.keyRight), Math.round(start.barRight), ...start.rows.map(Math.round)], "right-aligned: the key, each row's word and the bar end at its right edge").toEqual([0, 0, ...start.rows.map(() => 0)])
      await expect.poll(async () => { await frame(j); const l = await legend(page); return [l.box, l.key, l.bar].join(" ") }, { message: "it shows on arrival, the key on the map alone" }).toBe("visible visible 1 visible")
      // ...for its first 3 s of frames, then fades and is hidden
      const left = 2.9 - (await legend(page)).now
      if (left > 0) await j.advance(left * 1000)
      expect((await legend(page)).box, "still shown just under 3 s").toBe("visible")
      await j.advance(300)
      await expect.poll(async () => (await legend(page)).box, { message: "past 3 s the legend is hidden" }).toBe("hidden")
      await expect(page.locator(".ng-legend"), "and out of the accessibility tree").toBeHidden()
      // it stays gone: a landing, then the map alone again (free roam, U123), where the key used to come back
      await j.land("Mount Top")
      await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
      await j.readerLayoutSettled(); await frame(j)
      const reward = await page.evaluate(() => { const b = document.querySelector("[data-reward-close]"), r = b?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] as [number, number] : null })
      if (reward) { if (touch) await page.touchscreen.tap(...reward); else await page.mouse.click(...reward); await j.advance(600); await j.readerLayoutSettled() }
      await j.advance(600)
      const tap = await emptyMap(page); expect(tap, "premise: an empty point on the map").not.toBeNull()
      if (touch) await page.touchscreen.tap(...tap!); else await page.mouse.click(...tap!)
      await j.readerLayoutSettled(); await frame(j)
      const roam = await legend(page)
      expect({ card: roam.card, film: roam.film, roam: roam.roam, article: roam.article }, "premise: free roam, the map alone again").toEqual({ card: false, film: false, roam: true, article: false })
      for (let i = 0; i < 4; i++) { await frame(j); expect((await legend(page)).box, "the map alone does not bring the legend back").toBe("hidden") }
      await page.setViewportSize({ width: width - 40, height }); await settle(j)
      expect((await legend(page)).box, "nor does a resize").toBe("hidden")
    })
  })
}

test.describe("a page on arrival, 1440 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("UXLAB #9/#35: on a page the key is away from the start, the bar shows its 3 s, and the film's seat row keeps the figure after", async ({ page }) => {
    const j = journey(page)
    await j.boot("/Positions/Mount/Top", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    await frame(j)
    const first = await legend(page)
    expect(first.now, "premise: inside the legend's 3 s").toBeLessThan(2.5)
    expect(first.article, "premise: the article is on screen").toBe(true)
    await expect(page.locator(".ng-legendkey"), "a node revealed: the key is away").toBeHidden()
    expect([first.box, first.bar], "the bar shows").toEqual(["visible", "visible"])
    const toc = await page.evaluate(() => { const t = (window as W).__neural._readerTocEl, r = t && !t.hidden ? t.getBoundingClientRect() : null, b = document.querySelector(".ng-legend")!.getBoundingClientRect(); return r && { meets: b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top } })
    expect(toc, "the legend never meets the index").toEqual({ meets: false })
    await j.advance(3200)
    await expect.poll(async () => (await legend(page)).box, { message: "past 3 s the legend is hidden" }).toBe("hidden")
    await expect.poll(() => page.locator(".ng-winbar [data-legend-win]").getAttribute("data-win-chance"), { message: "premise: the bar's number is worked out", timeout: 60_000 }).toMatch(/\d/)
    const fig = await page.evaluate(() => ({ bar: document.querySelector(".ng-winbar [data-legend-win]")!.getAttribute("data-win-chance")!, seat: document.querySelector("[data-current-film-win]")?.textContent ?? null }))
    expect(fig.seat, "the film's seat row keeps the figure once the bar is gone").toBe(fig.bar.replace(/%/g, ""))
  })
})

const sectionAt = (page: Page, type: string) => page.evaluate(t => {
  const r = (window as W).__neural._reader, el = document.querySelector(`[data-reader-body] [data-section-type="${t}"], [data-reader-body] > [data-section-type="${t}"]`) as HTMLElement | null
  if (!el) return null
  const b = el.getBoundingClientRect(), root = r.root.getBoundingClientRect()
  return { top: Math.round(b.top - root.top), visible: b.bottom > 0 && b.top < innerHeight }
}, type)

test.describe("1366x768, by touch", () => {
  test.use({ viewport: { width: 1366, height: 768 }, hasTouch: true })
  test("v1.254.0: on a short laptop screen the index's last row answers a tap (1366x768, by touch)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/Positions/Mount/Top", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
    await j.readerLayoutSettled(); await frame(j)
    const row = await page.evaluate(() => {
      const t = document.querySelector(".ng-reader-toc") as HTMLElement, rows = [...t.querySelectorAll(".ng-reader-toc-row a")] as HTMLElement[], last = rows[rows.length - 1]
      t.scrollTop = t.scrollHeight   // a finger's swipe down the index: the rows scroll inside its band (UXLAB #88)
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
  const band = a._reader?.nodeBand?.top ?? null
  return { box: [r.left, r.top, r.width, r.height], logo: [lr.left, lr.top, lr.width, lr.height], label: s.getAttribute("aria-label"), missed, bottom: r.bottom,
    tocTop: below(a._readerTocEl), bandTop: band, cardTop: below(a._landEl), filmTop: below(a._landFilmEl), handTop: below(a.optionsRef.current), articleTop: below(a._reader?.articleEl) }
})
const opened = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = document.querySelector(".ng-search") as HTMLElement
  return { drawer: !!a.deckShown, focused: document.activeElement === a.explorerSearchRef.current, icon: getComputedStyle(s).visibility, via: (a.beats || []).filter((b: any) => b.beat === "search_open").map((b: any) => b.via) }
})

for (const [width, height, touch] of [[390, 631, true], [1440, 900, false]] as [number, number, boolean][]) {
  test.describe(`search ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test(`v1.254.0: the search icon beside the drawer button opens search (${width}x${height}, by ${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/Positions/Mount/Top")
      await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
      await j.readerLayoutSettled()
      const g = await icon(page)
      expect(g.label, "it is named Search").toBe("Search")
      expect([g.box[2], g.box[3]], "a 44px target").toEqual([44, 44])
      expect([g.box[0] - (g.logo[0] + g.logo[2]), g.box[1] - g.logo[1]], "6px right of the drawer button, at its top").toEqual([6, 0])
      expect(g.missed, `every sampled point of the icon hits it (elementFromPoint), ${JSON.stringify(g)}`).toEqual([])
      for (const [what, top] of [["the index", g.tocTop], ["the node band", g.bandTop], ["the card", g.cardTop], ["the film", g.filmTop], ["the hand", g.handTop], ["the article", g.articleTop]] as [string, number | null][])
        if (top != null) expect(top, `${what} starts below the icon ${JSON.stringify(g)}`).toBeGreaterThanOrEqual(g.bottom)
      if (touch) await page.touchscreen.tap(g.box[0] + 22, g.box[1] + 22)
      else await j.clickByMouse(".ng-search", "the search icon")
      await expect.poll(() => opened(page), { message: "a press opens the drawer with its search box focused" }).toEqual({ drawer: true, focused: true, icon: "hidden", via: ["icon"] })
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
 * IN ITS 3 S THE LEGEND GIVES WAY TO THE SHARE CUE WHERE THE TWO MEET (UXLAB #35; v1.370.0 reads the meeting as one comparison:
 * both stand at the bottom right and the cue is never below the legend's foot, so the legend's top above the cue's foot is a
 * meeting). Arrived on a shared link (a computer's drawer, opened on the shared list, shut by its ✕), with the cue up inside
 * the legend's first 3 s of frames: on a computer the cue's corner is the legend's (bottom 24 and 30), so the legend is away; on a
 * phone the cue stands above it (bottom 84), so the legend shows.
 * MUTANT (red here by name after a clean control): the give-way dropped, only the 3 s read ("1440x900: the legend is away
 * while the cue is in its corner").
 */
for (const [width, height, touch] of [[1440, 900, false], [390, 844, true]] as [number, number, boolean][]) {
  test.describe(`a shared link, ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test(`in its 3 s the legend gives way to the share cue only where they meet (${width}x${height})`, async ({ page }) => {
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
          away: box.hasAttribute("data-away"), t: a.now - (a._legendAt || a.now) }
      })
      await expect.poll(async () => { await j.advance(50); return (await read()).cue }, { message: "premise: the share cue is up" }).toBe(true)
      const r = await read()
      expect(r.t, "premise: inside the legend's first 3 s").toBeLessThan(3)
      if (touch) expect([r.meet, r.away], `${width}x${height}: the cue stands above the legend, and the legend shows`).toEqual([false, false])
      else expect([r.meet, r.away], `${width}x${height}: the legend is away while the cue is in its corner`).toEqual([true, true])
    })
  })
}

// Red-proof (v1.254.0, on the served bundle against green baselines; each killed at the named claim):
//   tests/artifacts/neural_app_mutants.mjs
//     key-shows-over-article ... `_mapAlone` without the article ......... a node revealed: the key is away
//     key-never-shown .................................................... it shows on arrival, the key on the map alone
//     search-icon-capture (the icon's pointerdown stop removed, §6.1) ...... a press opens the drawer
//     search-icon-over-drawer / search-no-focus (390 by touch) ............. a press opens the drawer
//     slash-own-path ("/" off the seam) .................................... "/" takes the same seam
//     search-phone-seat-lost (neural.css) .................................. 6px right of the drawer button
//   UXLAB #9/#35 (1.370.0), each alone on the served bundle (agent A's rounds, 4 Dec): the flag never set (since 1.370.0 the time
//   never read: `_legendAt` taken every frame) ... past 3 s the legend is hidden; the flag cleared in free roam ... the map alone does not bring the legend back;
//   `left:38px` back in the template ... 38px from the right; the key's align-items dropped ... right-aligned (each row's word).
//   (v1.254.0's bar-never-away / bar-clearance-lost / bar-away-sticks mutants retired with the bar's step-aside, UXLAB #35.)
// UNGUARDED: reader.src.js's execution-label occupied list naming `.ng-search` (no journey frames a travelling name there).
