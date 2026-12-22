import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE ARTICLE RUNS TO THE BOTTOM EDGE (WINBAR1, owner, 2026-11-11, on the dev preview at about 574px): "why isnt the article content
 * flowing all the way down? what's the cut off? ... also the win-lose bar shouldn't show for such screens". The cut-off was
 * `_readerReserve`: the win bar's top plus one 8px gap wherever the bar fell under the reader's grid, 41px on every phone and tablet.
 * The reserve stopped counting the bar then; WINBAR3 (owner, 2026-12-22: "Retire the bar entirely") retired the bar itself, so this
 * file, which was winbar-fold.spec.ts, keeps the article's claims and none of the bar's (winbar-retired.spec.ts: there is no bar).
 *
 * THE CLAIMS, from the boxes the page emitted, on the owner's node with its real article (the DSL's `{}` dossiers carry no
 * sections, so the content chunks are routed through):
 *   - at 390x844, 390x631 (touch), 574x760 (mouse) and 768x1024 (touch): the column's bottom is the viewport's bottom, and the last
 *     section's bottom, scrolled to, is fully in view;
 *   - at 1440x900, beside the index: the column is not cut, and the last section is in view.
 * REMOVED with the bar (WINBAR3), each named: "the win bar is not visible", "put away under the column", "and out of the
 * accessibility tree" (the bar under the column, four sizes); "the win bar shows" at 1440 (three reads); and the whole test "a win
 * bar that is away keeps today's number, and a resize that brings it back shows it" (its subject, the bar's number on a resize, is
 * gone; that the state's number follows the decision is winbar-retired.spec.ts's "a move to the next place").
 * The safe area: Chromium reports env(safe-area-inset-bottom) as 0 and the page declares no viewport-fit=cover, so "the viewport's
 * bottom (or the safe area)" is the viewport's bottom here; the article's end padding carries the term (reading.css).
 * Red-proof is at the foot of this file.
 */

const PATH = "/Positions/Half-Guard/Bottom"
const READY = '[data-reader][data-reader-ready="true"]'
type J = ReturnType<typeof journey>
/** Test mode arms no rAF loop: a frame, the reader's layout, a frame. */
const settle = async (j: J) => { await j.advance(50); await j.readerLayoutSettled(); await j.advance(50) }
const boot = async (page: Page, j: J) => {
  await j.boot(PATH, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator(READY)).toBeVisible()
  await settle(j)
}
const fold = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, root = a._reader.root as HTMLElement, rb = root.getBoundingClientRect()
  const tiles = ([...root.querySelectorAll("[data-reader-body] > *")] as HTMLElement[]).filter(e => e.getClientRects().length)
  const bottoms = tiles.map(e => e.getBoundingClientRect().bottom)
  return { H: innerHeight, rootTop: rb.top, rootBottom: rb.bottom, tiles: tiles.length, lastBottom: Math.max(...bottoms),
    atEnd: Math.abs(root.scrollHeight - root.clientHeight - root.scrollTop) < 2 }
})
const toEnd = async (page: Page, j: J) => {
  await page.evaluate(() => { const r = (window as any).__neural._reader.root; r.scrollTop = r.scrollHeight })
  await settle(j)
}

for (const [width, height, touch] of [[390, 844, true], [390, 631, true], [574, 760, false], [768, 1024, true]] as [number, number, boolean][]) {
  test.describe(`${width}x${height}, by ${touch ? "touch" : "mouse"}`, () => {
    test.use({ viewport: { width, height }, hasTouch: touch, isMobile: touch })
    test(`WINBAR1: the article runs to the bottom edge, and its last section is in view (${width}x${height})`, async ({ page }) => {
      const j = journey(page)
      await boot(page, j)
      const m = await fold(page)
      expect(m.tiles, "premise: the real article, several sections").toBeGreaterThanOrEqual(3)
      expect(Math.abs(m.H - m.rootBottom), `the column's bottom is the viewport's bottom ${JSON.stringify(m)}`).toBeLessThanOrEqual(0.5)
      await toEnd(page, j)
      const end = await fold(page)
      expect(end.atEnd, "premise: scrolled to the article's end").toBe(true)
      expect(Math.abs(end.H - end.rootBottom), "still the viewport's bottom at the end").toBeLessThanOrEqual(0.5)
      expect(end.lastBottom, `the last section's bottom is fully in view ${JSON.stringify(end)}`).toBeLessThanOrEqual(Math.min(end.rootBottom, end.H) + 0.5)
      expect(end.lastBottom, "and on screen").toBeGreaterThan(end.rootTop)
    })
  })
}

test.describe("1440x900, by mouse (the control)", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("WINBAR1: beside the index the column is not cut (1440x900)", async ({ page }) => {
    const j = journey(page)
    await boot(page, j)
    const m = await fold(page)
    expect(Math.abs(m.H - m.rootBottom), `the column is not cut ${JSON.stringify(m)}`).toBeLessThanOrEqual(0.5)
    await toEnd(page, j)
    const end = await fold(page)
    expect(end.lastBottom, "the last section's bottom is fully in view").toBeLessThanOrEqual(Math.min(end.rootBottom, end.H) + 0.5)
  })
})

// Red-proof (WINBAR1, 2026-11-11, against green baselines of the same test; tests/artifacts/neural_app_mutants.mjs on the served
// neural.js, article_sections_mutants.mjs on a rebuilt reader.js and the served reading.css):
//   winbar-reserve-floor ......... a 41px floor in `_readerReserve` (390x631) ............. killed: the column's bottom is the viewport's bottom
//   winbar-last-section-clipped .. the article clipped at 2,400px (768x1024) .............. killed: the last section's bottom is fully in view
// Both re-run on v1.415.0 against this file (renamed from winbar-fold.spec.ts), each killed at the same claim.
// RETIRED with the bar (WINBAR3, v1.415.0), their code gone: winbar-under-shown, winbar-under-unpublished (`barUnder`),
// winbar-reserve-bar-back (the bar back in `_readerReserve`: no bar to add), winbar-away-everywhere, winbar-paint-skips-away, and
// PR #513 M3's bar put away with the key. NOT covered here: a real iPhone's home indicator (Chromium's safe-area inset is 0; see the
// header).
