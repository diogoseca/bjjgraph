import { expect, test } from "@playwright/test"
import { journey } from "../dsl"

/**
 * v1.253.0 (owner, 2026-11-09): "where's my Win% off of this state i'm in?". The film's seat row has carried a "Win %" slot since
 * v1.231.0, and it printed "—" on every film: it asked `currentWinView`, which nothing defined. The state's own number, V(s), was
 * only on the bottom-left win bar (owner, 2026-09-29: the win chance is one number, full-game P(win)). `currentWinView` reads the
 * one sum the hand's cards are painted from (`_handNumbers`, §6.5, one question, one place). WINBAR3 (owner, 2026-12-22) retired the bar:
 * "The Win % on each move card stays". So the seat row is read against the move cards, the other print of the same solve: under
 * max-win the suggested card's Win % IS V(s) (tests/hand_paint_app.test.mjs; winbar-retired.spec.ts reads it at a landing and after a move).
 *
 * THE CLAIM, from what the page EMITTED once the solve lands: the seat row's number is the suggested move card's Win %, it is a
 * number, and it is the app's own published view without its "%". (Until WINBAR3 the seat row was read against the bar's label.)
 * HARNESS: real dossiers are routed so the seat has its film card (the DSL's `{}` carry none). Red-proof is at the foot of this file.
 */

for (const path of ["/Positions/Mount/Top", "/Transitions/Knee-Slice-Pass/Attacker"]) {
  test(`v1.253.0: the film's seat row prints the state's own number, the suggested card's Win %: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const j = journey(page)
    await j.boot(path, { beforeNavigate: async () => { await page.route("**/static/neural/content/*.json", route => route.continue()) } })
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    await expect(page.locator("[data-current-film-win]"), "premise: the seat's film card has its seat row").toHaveCount(1)
    const read = () => page.evaluate(() => {
      const best = ([...document.querySelectorAll('[data-choice-group="you"] [data-tech]')] as HTMLElement[])
        .filter((c) => (c.querySelector("[data-choice-recommended]")?.textContent || "") !== "")
      return { best: best.map((c) => (c.querySelector("[data-choice-win]")?.textContent || "").trim()),
        seat: document.querySelector("[data-current-film-win]")!.textContent, view: String((window as any).__neural.currentWinView().text) }
    })
    await expect.poll(async () => { await j.advance(50); const m = await read(); return m.best.length === 1 && /^\d+$/.test(m.best[0]) },
      { message: "premise: the suggested move card has its Win %", timeout: 60_000 }).toBe(true)
    await j.advance(50)
    const m = await read()
    expect(m.seat, `the seat row prints the suggested card's Win % ${JSON.stringify(m)}`).toBe(m.best[0])
    expect(m.seat, "and it is a number").toMatch(/\d/)
    expect(m.view.replace(/%/g, ""), "and it is the app's published view (`currentWinView`) without its \"%\"").toBe(m.seat)
  })
}

// Red-proof (v1.253.0, tests/artifacts/neural_app_mutants.mjs on the served neural.js, against a green baseline):
//   seat-win-unwired ... currentWinView back to its "—" fallback ... killed: the seat row agrees with the win bar (until WINBAR3);
//                        re-run on v1.415.0 at "the seat row prints the suggested card's Win %"
