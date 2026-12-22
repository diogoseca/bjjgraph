import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * v1.253.0 (owner, 2026-11-09): "the article container cuts off its content 10 to 20 px before the fold". MEASURED on production
 * v1.252.0 (Mount Top, scrolled to its end): no clip-path, contain or padding on the reader or its ancestors; the scrollport itself
 * ended early. Its end was `H - _readerShelfBottom() - 8`, and `_readerShelfBottom` never returned under 12, the inset of a shelf that
 * is hidden while the article shows: 20px at 1440x900. Where the win bar falls under the grid (no index), it reserved the bar's top
 * plus 8, then 8 again, with the bar standing 30px up: 72px at 1024x768, 69px at 390x844.
 *
 * WINBAR1 (owner, 2026-11-11: "the win-lose bar shouldn't show for such screens"): where the bar falls under the grid it is now away
 * and the reader runs to the fold. The claim "the reader ends one 8px gap above the win bar" is REPLACED, not loosened: it pinned the
 * 41px cut-off the owner asked to remove. Its mutant (reader-end-double-gap) is now killed by "the reader runs to the fold" below.
 * The owner's node, the four phone and tablet widths and the 1440 control are in article-edge.spec.ts (winbar-fold.spec.ts until
 * WINBAR3). WINBAR3 (owner, 2026-12-22: "Retire the bar entirely") retired the bar: REMOVED here, the premise "the win bar falls
 * (or does not fall) under the grid" and the claim "the win bar under the grid is away (WINBAR1)", at 1100, 1024 and 390 (there
 * is no bar: winbar-retired.spec.ts); the 1440 claim reads the legend's own box, where it read the bar's.
 *
 * THE CLAIMS, from the boxes the page emitted, at 1440 (beside the index), 1100, 1024 and 390: the reader runs to the fold, and the
 * last tile, scrolled to, ends inside the reader (from the shelf's retirement, U114 a, which took its 12px floor, and WINBAR1, which
 * took the bar's 41px and the 8px dock); at 1440 the legend keeps the template's 30px.
 * Red-proof is at the foot of this file.
 */

const PATH = "/Positions/Mount/Top"
const measure = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, root = a._reader.root as HTMLElement, rb = root.getBoundingClientRect()
  const legend = document.querySelector(".ng-legend")!.getBoundingClientRect()
  const tiles = [...root.querySelectorAll("[data-reader-body] > *")].filter(e => e.getClientRects().length)
  return { H: innerHeight, rootBottom: rb.bottom, legendBottom: legend.bottom,
    lastBottom: Math.max(...tiles.map(e => e.getBoundingClientRect().bottom)), atEnd: Math.abs(root.scrollHeight - root.clientHeight - root.scrollTop) < 2 }
})

for (const [width, height] of [[1440, 900], [1100, 900], [1024, 768], [390, 844]] as const) {
  test(`v1.253.0: the article runs to the fold (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const j = journey(page)
    await j.boot(PATH)
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    await j.readerLayoutSettled()
    await page.evaluate(() => { const r = (window as any).__neural._reader.root; r.scrollTop = r.scrollHeight })
    await j.readerLayoutSettled()
    const m = await measure(page)
    expect(m.atEnd, "premise: scrolled to the article's end").toBe(true)
    if (width >= 1440) expect(m.H - m.legendBottom, "the legend keeps the template's 30px").toBeCloseTo(30, 0)
    // The retired shelf's 12px floor went with it (U114 a), and WINBAR1 took the bar's 41px: nothing reserves the bottom here.
    expect(m.H - m.rootBottom, "the reader runs to the fold").toBeLessThanOrEqual(0.5)
    expect(m.lastBottom, "the last tile ends inside the reader").toBeLessThanOrEqual(m.rootBottom + 0.5)
  })
}

// Red-proof (v1.253.0, tests/artifacts/article_sections_mutants.mjs on the served reader.js, against a green baseline):
//   legend-restore-blank ... "" for the 30px (deletes the inline declaration) ... killed: the legend keeps the template's 30px
//   legend-not-docked ...... the legend left 30px up under the grid .............. killed: the legend docks 8px off the bottom
//                            (WINBAR1 RETIRED both with their subject: the reader no longer writes the legend's bottom, so the
//                            1440 claim now reads the template's own value, and nothing docks)
//   reader-end-double-gap .. the 8px gap counted twice again ...................... killed: the reader ends one 8px gap above the win bar
//                            (WINBAR1: that claim is replaced; re-run on 2026-11-11 it is killed by "the reader runs to the fold")
//   reader-reserve-shelf-floor (neural_app_mutants.mjs) the 12px floor back ....... killed: the reader runs to the fold
