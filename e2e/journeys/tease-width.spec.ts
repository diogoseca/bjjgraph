import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * v1.253.0 (owner, 2026-11-09): "the questions when it's a oneliner should appear below the choices row as it does, but it should
 * take as much width as the choices row does ... when the user clicks on the question though, it's true that it should take only one
 * columns width, the left one". In columns (from 1,024px free), under an open Moves row, the asking line is the grid's width (the
 * row shares the grid's box, owner 2026-11-01). Opened, the question takes the left column. v1.435.0: the film stands between the row
 * and the question, as wide as the grid too, so it neither starts under the tease nor beside the opened card: it keeps its place on the
 * page because the question is under it.
 *
 * THE CLAIMS, from the boxes the page emitted:
 *   - asking: the line's card shares the grid's two edges (within 2px), and it starts below the film;
 *   - opened: the card ends in the left column, and the film has moved less than 1.5px.
 * HARNESS: real dossiers are routed, so the seat has a film (the DSL's `{}` carry none). Red-proof is at the foot of this file.
 */

const PATH = "/Positions/Mount/Top"
const box = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, q = (e: Element | null | undefined) => { const r = e?.getBoundingClientRect(); return r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null }
  return { card: q(a._landEl), film: q(a._landFilmEl), grid: q(document.querySelector("[data-reader-body]")), asking: a._landEl?.hasAttribute("data-land-ask"), layout: a._reader.game.dataset.mediaLayout, scroll: a._reader.root.scrollTop }
})

for (const [width, height] of [[1440, 900], [1100, 900], [1024, 768]] as const) {
  test(`v1.253.0: the one-line tease spans the choices row, and opened takes the left column with the film still (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const j = journey(page)
    await j.boot(PATH, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    await expect(page.locator("[data-land-ask-go]")).toBeVisible()
    await j.readerLayoutSettled()
    const ask = await box(page)
    expect(ask, "premise: asking, the film over it").toMatchObject({ asking: true, layout: "stacked" })
    expect(Math.abs(ask.card!.left - ask.grid!.left), `the tease starts on the grid's left edge (${ask.card!.left} / ${ask.grid!.left})`).toBeLessThanOrEqual(2)
    expect(Math.abs(ask.card!.right - ask.grid!.right), `the tease ends on the grid's right edge (${ask.card!.right} / ${ask.grid!.right})`).toBeLessThanOrEqual(2)
    expect(ask.card!.top, "the tease starts under the film").toBeGreaterThanOrEqual(ask.film!.bottom)
    await j.openQuestion()
    const open = await box(page)
    expect(open.asking, "premise: opened").toBe(false)
    expect(open.card!.right, "opened, the question ends in the left column").toBeLessThanOrEqual((open.grid!.left + open.grid!.right) / 2)
    const moved = open.film!.top + open.scroll - ask.film!.top - ask.scroll
    expect(Math.abs(moved), `the film keeps its place on the page as the question opens (${moved}px)`).toBeLessThan(1.5)
  })
}

// v1.430.15: the line starts at the moves' label (owner, 2026-11-06), and a submission's few moves stand in the middle of their row. From there a
// line of the grid's whole width ended 30px past the grid at 1440, its ✕ under the index's links, and 270px past it at 1920, its ✕ off the screen.
for (const [width, height] of [[1440, 900], [1920, 1080]] as const) {
  test(`v1.430.15: over a submission's few moves the tease has the page's edges, and its ✕ is its own (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const j = journey(page)
    await j.boot("/Submissions/Loop-Choke/from-Half-Guard/Attacker", { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    await expect(page.locator("[data-land-ask-go]")).toBeVisible()
    await j.readerLayoutSettled()
    const ask = await box(page), label = await page.evaluate(() => (window as any).__neural.optionsRef.current.firstElementChild.getBoundingClientRect().left)
    expect(ask.asking, "premise: asking").toBe(true)
    expect(label - ask.grid!.left, "premise: the moves stand in the middle of their row").toBeGreaterThan(20)
    // v1.435.0: the film stands between them, so the line keeps the film's edge, the page's (it started at the label while it stood right under it)
    expect(Math.abs(ask.card!.left - ask.grid!.left), `the tease starts on the grid's left edge (${ask.card!.left} / ${ask.grid!.left})`).toBeLessThanOrEqual(2)
    expect(Math.abs(ask.card!.right - ask.grid!.right), `the tease ends on the grid's right edge (${ask.card!.right} / ${ask.grid!.right})`).toBeLessThanOrEqual(2)
    expect(ask.card!.top, "the tease starts under the film").toBeGreaterThanOrEqual(ask.film!.bottom)
    // the index is fixed and the line scrolls past its rows, so at more than one height (a pump after each scroll: the hand's own ✕ follows on the app's clock)
    const over: string[] = []
    const ys = [...Array(5).keys()].map(i => Math.round(ask.card!.top + ask.scroll - height) + 60 + 100 * i)   // from the line's own coming in at the window's foot
    for (const y of ys) {
      await page.evaluate(y => { (window as any).__neural._reader.root.scrollTop = y }, y); await j.advance(100)
      over.push(await page.evaluate(() => {
        const a = (window as any).__neural, x = a._landEl.querySelector("[data-land-close]") as HTMLElement, b = x.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
        return `${a._reader.root.scrollTop}: ${e && x.contains(e) ? "its own" : e ? e.tagName + " " + (e.textContent || "").trim().slice(0, 20) : "off the screen"}`
      }))
    }
    expect(over, "what lies on the middle of the tease's ✕, by px scrolled").toEqual(ys.map(y => `${y}: its own`))
    // and as it was where the question still stands right under the moves on a tall window (a live catch, a story; `_fold`, asked for by the app's own switch)
    await page.evaluate(() => { const a = (window as any).__neural; a._fold = () => false; a._reader.root.scrollTop = 0; a._reader.layoutNow() }); await j.advance(100); await j.readerLayoutSettled()
    const band = await box(page)
    expect([band.asking, band.card!.top < band.film!.top], "premise: it asks over the film").toEqual([true, true])
    expect(Math.abs(band.card!.left - label), `under the moves the tease starts at their label (${band.card!.left} / ${label})`).toBeLessThanOrEqual(2)
    expect(band.film!.top, "under the moves the film starts under the tease").toBeGreaterThanOrEqual(band.card!.bottom - 3)
    expect(Math.abs(band.card!.right - band.grid!.right), `under the moves the tease ends on the grid's right edge (${band.card!.right} / ${band.grid!.right})`).toBeLessThanOrEqual(2)
  })
}

// #354's review (finding 7): the tease's drop applied whenever this card had once asked under an open Moves row, so with Moves closed
// the same asking state put the film at two heights (22.5px apart at 1440). Now the drop applies only while Moves is open.
// v1.435.0: the film is over the question, so what must not depend on what Moves did is the question's place under it. In a story and a live catch the film
// is beside it as before (`_fold`, asked for by the app's own switch), and starts on it.
for (const beside of [false, true]) test(`v1.253.0: with Moves closed after the tease, the question keeps its step under the film, whatever Moves did before (1440${beside ? ", the film beside it" : ""})`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = journey(page)
  await j.boot(PATH, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator("[data-land-ask-go]")).toBeVisible()
  if (beside) await page.evaluate(() => { const a = (window as any).__neural; a._fold = () => false; a._reader.layoutNow() })
  await j.readerLayoutSettled()
  const spanned = await box(page)
  expect(spanned.card!.right - spanned.card!.left, "premise: the tease spanned the row with Moves open").toBeGreaterThan((spanned.grid!.right - spanned.grid!.left) * 0.9)
  await page.locator("[data-hand-close]").evaluate(e => (e as HTMLElement).scrollIntoView({ block: "center" })); await j.readerLayoutSettled()
  await j.clickByMouse("[data-hand-close]", "Moves closed")
  await j.readerLayoutSettled()
  const closed = await box(page)
  expect(closed.asking, "premise: still asking").toBe(true)
  if (beside) return expect(Math.abs(closed.film!.top - closed.card!.top), `Moves closed: the film starts on the question (${closed.film!.top - closed.card!.top}px)`).toBeLessThanOrEqual(1.5)
  const step = (b: typeof closed) => b.card!.top - b.film!.bottom
  expect(Math.abs(step(closed) - step(spanned)), `Moves closed: the question is as far under the film (${step(spanned)} / ${step(closed)}px)`).toBeLessThanOrEqual(1.5)
})

// Red-proof (v1.253.0, tests/artifacts/article_sections_mutants.mjs on the served reader.js, against a green baseline):
// (v1.430.15's: row `ask-line-whole-grid` of tests/artifacts/neural_app_mutants.mjs, on the built app.)
//   tease-column-width ...... the tease back to the column's width ............. killed: the tease ends on the grid's right edge (707 / 1204)
//   (v1.435.0: tease-drop-asking-only is retired: the film stands over the question and is dropped by nothing. tease-drop-lost and tease-drop-moves-closed
//   are asked where it is still beside the question, in a live catch and a story)
