import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE INDEX IS A BAND OF THE MAP'S LEFT COLUMN (UXLAB #88 and #91, owner 2026-12-04: "TOC fits between search and play",
 * "TOC: more room between items").
 *
 * The index stood at the reader's own top and ran to the article's end, its rows 44px apart (v1.228.0's 44px minimum) with a
 * scrollbar down its side. Now (the lab's #88 took the rows to 28px, its #91 back up to 34px):
 *  - its top is 12px under the lowest control at the top of its column (the drawer button and search), measured, not assumed;
 *  - its rows are 34px apart, the whole pitch the row's target (no overlap with the next), and 8px of air under its heading;
 *  - it shows no scrollbar; it fades at an edge only while there is more to scroll that way (`data-toc-fade`: t, b, tb, or none);
 *  - its foot is the reader's bottom reserve, or 12px over a map control in that corner (`[data-map-foot]`, the seam the
 *    bottom-left controls join; none on dev today, so the reserve is the foot here).
 * The reader's layout (`layoutNow`) is the one writer of the index's geometry; the fade is `indexFade`, on its scroll.
 *
 * THE CLAIMS, at 1440x900 and 1440x520 by mouse, with the page's real article (its rows are its sections), and a control
 * that joins the foot's seam (a fixture box carrying `data-map-foot`, as agent B's bottom-left controls will).
 * Mutants, each alone on the served bundle, red here by name: the rows back to v1.228.0's 44px ("row 1 is 34px under row
 * 0"); the scrollbar back ("no scrollbar"); the fade always on ("no fade with nothing to scroll"); the fade never updated on
 * scroll ("both edges fade in the middle"); the foot's seam ignored ("12px over a control at its foot"). NOT red here: the band's top back at the reader's own top. Dev already put the
 * index 12px under the drawer button (`ownTop`, 74px at every desktop size measured), and the search shares that row, so
 * "12px under the search" pins today's place; the band's own rule only differs once a control in that column sits lower.
 */
const band = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, t = a._readerTocEl as HTMLElement, r = t.getBoundingClientRect(), cs = getComputedStyle(t)
  const over = [...document.querySelectorAll(".ng-logo,.ng-search")].map(e => e.getBoundingClientRect()).filter(b => b.height && b.right > r.left && b.left < r.right)
  const rows = [...t.querySelectorAll(".ng-reader-toc-row a")].map(e => e.getBoundingClientRect())
  const h2 = t.querySelector("h2")!.getBoundingClientRect()
  return { top: r.top, bottom: r.bottom, controls: Math.max(...over.map(b => b.bottom)), rows: rows.map(b => [b.top, b.height]), h2: h2.bottom,
    bar: t.offsetWidth - t.clientWidth - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth), barStyle: cs.scrollbarWidth,
    over: t.scrollHeight - t.clientHeight, scroll: t.scrollTop, fade: t.getAttribute("data-toc-fade"), mask: cs.maskImage || (cs as any).webkitMaskImage }
})

test.use({ viewport: { width: 1440, height: 900 } })

test("the index sits 12px under the search, its rows 34px apart, no scrollbar, and fades only toward more", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid").toBeVisible()
  await j.readerLayoutSettled(); await j.advance(50)
  const tall = await band(page)
  expect(tall.rows.length, "premise: the real article gives the index its rows").toBeGreaterThan(8)
  expect(tall.top - tall.controls, `12px under the search (and the drawer button) ${JSON.stringify(tall)}`).toBeCloseTo(12, 0)
  expect(tall.rows[0][0] - tall.h2, "8px of air under the heading").toBeCloseTo(8, 0)
  for (let i = 1; i < tall.rows.length; i++) expect(tall.rows[i][0] - tall.rows[i - 1][0], `row ${i} is 34px under row ${i - 1}`).toBeCloseTo(34, 0)
  for (const [, h] of tall.rows) expect(h, "each row's target is its whole pitch").toBeCloseTo(34, 0)
  expect([tall.bar, tall.barStyle], "no scrollbar").toEqual([0, "none"])
  expect(tall.over, "premise: at 1440x900 every row fits").toBeLessThanOrEqual(0)
  expect([tall.fade, tall.mask], "no fade with nothing to scroll").toEqual([null, "none"])

  // THE FOOT'S SEAM: a map control in the index's corner carrying `data-map-foot` (the seam agent B's bottom-left controls join),
  // and the band's foot is 12px over it; the rows that no longer fit scroll, and the foot fades. Taken away, the band runs on.
  const footTop = Math.round(tall.rows[tall.rows.length - 1][0] - 40)   // 40px above the last row: the band must cut it
  await page.evaluate((footTop) => {
    const a = (window as any).__neural, wrap = a.wrapRef.current as HTMLElement, wr = wrap.getBoundingClientRect(), t = a._readerTocEl.getBoundingClientRect()
    const d = document.createElement("div"); d.id = "rib-foot"; d.setAttribute("data-map-foot", "")
    Object.assign(d.style, { position: "absolute", left: t.left - wr.left + "px", top: footTop - wr.top + "px", width: "120px", height: "36px", pointerEvents: "none" })
    wrap.appendChild(d); a._reader.layout()
  }, footTop)
  await j.readerLayoutSettled(); await j.advance(50)
  const footed = await band(page)
  expect(footed.bottom, `12px over a control at its foot ${JSON.stringify(footed)}`).toBeCloseTo(footTop - 12, 0)
  expect(footed.top, "its top stays").toBeCloseTo(tall.top, 0)
  expect(footed.fade, "the rows under the foot scroll, and the foot fades").toBe("b")
  await page.evaluate(() => { document.getElementById("rib-foot")!.remove(); (window as any).__neural._reader.layout() })
  await j.readerLayoutSettled(); await j.advance(50)
  expect((await band(page)).bottom, "the control gone: the band runs to the rows' end again").toBeCloseTo(tall.bottom, 0)

  // A SHORT SCREEN (the index shows above 500px of height): the rows scroll inside the band
  await page.setViewportSize({ width: 1440, height: 520 }); await j.advance(50); await j.readerLayoutSettled(); await j.advance(50)
  const short = await band(page)
  expect(short.over, `premise: at 1440x520 the rows overflow the band ${JSON.stringify(short)}`).toBeGreaterThan(40)
  expect(short.bottom, "the band ends on the screen").toBeLessThanOrEqual(520)
  expect(short.top - short.controls, "still 12px under the search").toBeCloseTo(12, 0)
  expect([short.bar, short.barStyle], "no scrollbar, rows overflowing").toEqual([0, "none"])
  expect(short.fade, "at the top only the foot fades").toBe("b")
  expect(short.mask, "and the fade is painted").not.toBe("none")
  await page.mouse.move(80, short.top + 120)
  await page.mouse.wheel(0, 20)
  await expect.poll(async () => (await band(page)).fade, { message: "both edges fade in the middle" }).toBe("tb")
  for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(40) }
  await expect.poll(async () => (await band(page)).fade, { message: "at the foot only the top fades" }).toBe("t")
  const end = await band(page)
  expect(end.scroll, "premise: the rows are scrolled to their end").toBeGreaterThanOrEqual(end.over - 1)
  // the last row answers its press where it sits
  const last = await page.evaluate(() => {
    const rows = [...document.querySelectorAll(".ng-reader-toc-row a")] as HTMLElement[], el = rows[rows.length - 1], r = el.getBoundingClientRect()
    const e = document.elementFromPoint(r.left + 24, r.top + r.height / 2)
    return { inView: r.top >= 0 && r.bottom <= innerHeight, hit: !!e && el.contains(e) }
  })
  expect(last, "the last row is on screen and owns its point").toEqual({ inView: true, hit: true })
})
