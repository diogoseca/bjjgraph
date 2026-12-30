import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * U110 a (owner, 2026-11-09): "the landcard width isn't harmonized.. it should be as wide as the other containers, and maybe
 * all containers, when stacked on this type of screen (one column but still a bit wide) should have a bit more padding ...
 * to maximize usage width however, not be long ass horizontal lines of text". The rule built: under 1,024px every stacked
 * container (the question, the film, the article grid and its tiles, and the Moves row) is one box, the available
 * width capped at 496px, centred, so all share both edges. 496px is a tile's 468px of text at 600px, 70 characters of the
 * body face at its measured 6.68px each, plus the tile's padding. A phone keeps its own widths, and at 1,024px and up nothing
 * changes (measured against #346's committed reader at 1,024, 1,280 and 1,440: every box identical).
 *
 * THE CLAIMS, from what the page EMITTED (each box read from the DOM, never recomputed):
 *   - at 600, 768, 900 and 1,000px, opened, the stage is stacked and the film, the grid and its first tile share one left edge and
 *     one right edge, 496px apart, centred in the free area, and the Moves row shares them at all four;
 *   - and the question's face is that same box: WIDTH2 (U152 b) keeps U110 a's card here, its arrows tight outside it in the margins
 *     (card-section.spec.ts pins them, and the switch at 600 and 1,024px). Under CARDWIDTH's variant a alone the face stood one 32px
 *     lane in from each edge;
 *   - at 1,024px the stage is side by side and the grid is wider than the cap: the cap ends where the columns begin.
 * HARNESS: the real dossier chunks are served (`route.continue()`), so Side Control Bottom has its real film; the DSL's `{}`
 * would show no film and leave the film's edge unasserted. UNCOVERED: the 70-character measure in the real font (the DSL
 * stubs Google Fonts, so the box is pinned and the characters are not). Red-proof is recorded at the foot of this file.
 */

const PATH = "/Positions/Side-Control/Bottom"

async function opened(page: Page, width: number) {
  await page.setViewportSize({ width, height: 1000 })
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" })
  const j = journey(page)
  await j.boot(PATH, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", r => r.continue()) } })
  await expect(page.locator("[data-land-ask-go]")).toBeVisible()
  await expect(page.locator("[data-land-film]"), "the real film is served").toBeVisible()
  await j.readerLayoutSettled()
  await j.scrollTo("[data-land-ask-go]"); await j.clickByMouse("[data-land-ask-go]", "Answer for Points")
  await j.readerLayoutSettled()
  return page.evaluate(() => {
    const a = (window as any).__neural, r = a._reader, edges = (e: Element | null) => {
      if (!e || !e.getClientRects().length) return null
      const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right)]
    }
    const tile = ([...r.body.children] as HTMLElement[]).find(c => c.getClientRects().length) || null
    const free = a._paneLayout()
    return { layout: r.game.dataset.mediaLayout, free: [Math.round(free.left), Math.round(free.left + free.width)],
      card: edges(a._landEl), film: edges(a._landFilmEl), grid: edges(r.body), tile: edges(tile), hand: edges(a.optionsRef.current) }
  })
}

for (const width of [600, 768, 900, 1000]) {
  test(`U110 a: stacked at ${width}px, the card, the film and the tiles are one 496px box, centred`, async ({ page }) => {
    const m = await opened(page, width)
    expect(m.layout, "under 1,024px the stage stacks").toBe("stacked")
    const [l, r] = m.film!
    expect(r - l, "the stacked box is capped at 496px").toBe(496)
    expect(Math.abs((l - m.free[0]) - (m.free[1] - r)) <= 1, `centred in the free area ${m.free}: ${l}..${r}`).toBe(true)
    // The hand too, at every width here: from 600 to 640px the app is in its phone mode, and the Moves row still takes the column.
    const shared = { grid: m.grid, tile: m.tile, hand: m.hand }
    for (const [name, e] of Object.entries(shared)) expect(e, `the ${name} shares the film's two edges`).toEqual(m.film)
    // WIDTH2 (U152 b): the question's face is the box too; its arrows stand outside it, in the margins.
    expect(m.card, `the question's face shares the film's two edges (${m.card} in ${l}..${r})`).toEqual(m.film)
    // #346's review, finding 6 (v1.252.1) put the article's own ✕ on the column's edge; v1.253.0 retired that ✕ (U114 a).
  })
}

test("U110 a: at 1,024px the columns begin and the cap ends", async ({ page }) => {
  const m = await opened(page, 1024)
  // v1.435.0: the film spans the grid above both columns; the open question takes the left one, with the article's tiles beside it from the same top
  // (U104 had the film beside the question)
  expect(m.film, "the film spans the grid").toEqual(m.grid)
  expect(m.card![1], "the open question is in the left column").toBeLessThan((m.grid![0] + m.grid![1]) / 2)
  expect(m.grid![1] - m.grid![0], "the grid is wider than the stacked cap").toBeGreaterThan(496)
})

/* v1.436.12, UNDER 600px: there the row of moves runs from 12px and off the window, and everything under it is the window less those 12px a side. The
 * 496px cap still bound the column from 521px on: at 559 the video, the question and the sections stood at 32 to 528 under a row that begins at 12.
 *   1. at 559x829 the video, every section, a section's message and the question taken up are 12 to 547, the line over the moves begins where their title
 *      does, and a section's text has the card's own 14px on both sides;
 *   2. the band is 521 to 599, and below and above it nothing moved: 390 and 520, 600 and 700, each by its own figures.
 * The question's line has a phone's place in both (its words under the moves' title, 1px out on the left, and 9px short of the edge): as at 390.
 * The DSL stubs the web fonts, and 46ch of the fallback face is 409px, of the real one 552: only the first is ever a limit at these widths, so the text
 * half of claim 1 is what a player sees whose fonts are not in, or are blocked. Mutants: the rows `phone-column-*` of neural_app_mutants.mjs. */
async function phone(page: Page) {
  const j = journey(page)
  await j.boot(PATH, { keepTutorial: true, beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", r => r.continue()) } })
  await expect(page.locator("[data-land-ask-go]")).toBeVisible()
  await expect(page.locator("[data-land-film]"), "the real film is served").toBeVisible()
  await j.advance(3000); await j.readerLayoutSettled()
  return j
}
const column = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, r = a._reader, row = a.optionsRef.current as HTMLElement
  const edges = (e: Element | null | undefined) => { if (!e || !e.getClientRects().length) return null; const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.right)] }
  const cards = [...r.body.children].filter((e: Element) => e.getClientRects().length && e.getBoundingClientRect().height > 20) as HTMLElement[]
  const texts = cards.map(c => c.querySelector(".ng-section-body article")).filter((e): e is Element => !!e && e.getClientRects().length > 0 && !e.querySelector("tr>:nth-child(4)"))
  const title = document.createRange(); title.selectNodeContents(row.querySelector('[data-choice-group="you"] > div')!.firstChild!)
  const all = (list: Element[]) => [...new Set(list.map(e => String(edges(e))))]
  return { flush: r.trayFlush, first: edges(row.querySelector("[data-tech]"))![0], title: Math.round(title.getBoundingClientRect().left), line: edges(document.querySelector(".ng-start-line"))?.[0],
    film: edges(a._landFilmEl), asks: a._landEl.hasAttribute("data-land-ask"), question: edges(a._landEl), sections: cards.length, section: all(cards), texts: texts.length, text: all(texts),
    message: edges(document.querySelector('[data-hidesec-notice]')) }
})

test.describe("559x829", () => {
  test.use({ viewport: { width: 559, height: 829 }, hasTouch: true, isMobile: true })
  test("under 600px the video, the question and every section are as wide as the row of moves, and the text fills its card", async ({ page }) => {
    const j = await phone(page), m = await column(page), box = [12, 547]
    expect([m.flush, m.first], "premise: the row runs from 12px and off the window").toEqual([false, 12])
    expect(m.sections > 3 && m.texts > 3, `premise: the article is there (${m.sections} sections, ${m.texts} texts)`).toBe(true)
    expect(m.film, "the video begins where the row does and ends 12px before the window").toEqual(box)
    expect(m.section, "...and so does every section").toEqual([String(box)])
    expect(m.text, "every section's text has 14px on both sides").toEqual([String([26, 533])])
    expect(m.line, "the line over the moves begins where their title does").toBe(m.title)
    expect([m.asks, m.question], "the question's line has a phone's place").toEqual([true, [11, 538]])
    const type = await page.evaluate(() => ([...document.querySelectorAll("[data-reader-body] > .ng-section-card")] as HTMLElement[]).find(e => e.getBoundingClientRect().height > 48)!.dataset.sectionType!)
    await j.scrollTo(`[data-section-toggle="${type}"]`, { touch: true }); await page.locator(`[data-section-toggle="${type}"]`).tap()
    await expect(page.locator("[data-hidesec-notice]"), "premise: the section is away, its message in its place").toBeVisible()
    expect((await column(page)).message, "the message of a section put away").toEqual(box)
    await j.scrollTo("[data-land-ask-go]", { touch: true }); await page.locator("[data-land-ask-go]").tap()
    await expect(page.locator("[data-land-ask-go]")).toHaveCount(0); await j.readerLayoutSettled()
    const open = await column(page)
    expect([open.asks, open.question, open.film], "the question taken up, and the video over it").toEqual([false, box, box])
  })
})
// [window, what the band does to it, the column, the question's line]: its two ends, and four windows outside it
for (const [width, height, wide, box, line] of [[521, 829, true, [12, 509], [11, 500]], [599, 829, true, [12, 587], [11, 578]],
  [390, 691, false, [12, 378], [11, 369]], [520, 829, false, [12, 508], [11, 499]], [600, 829, false, [52, 548], [51, 547]], [700, 829, false, [102, 598], [101, 597]]] as [number, number, boolean, number[], number[]][])
  test.describe(`${width}x${height}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })
    test(wide ? `the wider column at its ${width === 521 ? "first" : "last"} width (${width}px)` : `outside 521 to 599px the column stands where it stood (${width}px)`, async ({ page }) => {
      await phone(page); const m = await column(page)
      expect([m.flush, m.first], "the row").toEqual([width >= 600, box[0]])
      expect([m.film, m.section, m.question], "the video, every section and the question's line").toEqual([box, [String(box)], line])
      const [l, r] = m.text[0].split(",").map(Number)
      if (wide || width === 390) expect(m.text, "the text fills its card").toEqual([String([box[0] + 14, box[1] - 14])])
      // 46ch of the fallback face (above), in the middle of the card
      else expect(m.text.length === 1 && Math.abs(r - l - 409) <= 1 && Math.abs(l + r - width) <= 1, `the text keeps its 46 characters, centred (${m.text})`).toBe(true)
    })
  })

// Red-proof (v1.252.0, tests/artifacts/article_sections_mutants.mjs on the served reader.js, each against a green baseline):
//   u110-cap-lost ........... no cap at all, 768px ............. killed: the question is capped at 496px
//   u110-card-uncapped ...... the card's 560px back, 768px ...... killed: the question is capped at 496px (RETIRED v1.263.1 with its
//                             target: CARDWIDTH's open face has no cap of its own, it is the grid's box less its lanes)
//   u110-film-uncapped ...... the film at the full width, 900px . killed: the film shares the question's two edges
//   (v1.263.1, CARDWIDTH: the box is read from the film now, so these claims read "the stacked box is capped at 496px" and "the ...
//   shares the film's two edges"; the rows were re-run against this file, killed again, see docs/Changelog-Archive.md)
//   u110-grid-uncapped ...... the grid at free - 64, 600px ...... killed: the grid shares the question's two edges
//   u110-cap-past-columns ... the cap kept to 1,100px .......... killed: side by side from 1,024px
//   u110-tray-phone-flush ... the row full-width again to 640px . killed: the hand shares the question's two edges (600px) (retargeted v1.253.0, killed again)
//   (u110-close-on-article-edge, v1.252.1, retired with the article's ✕ in v1.253.0)
// At 900px the grid's control fails one step earlier, at "under 1,024px the stage stacks": an uncapped grid is wide enough for
// the columns, which is the cap's other job.
// No surviving controls. (Widths under 600px were not covered until v1.436.12: the two tests over this list, and card-section.spec.ts at 574 and 599.)
