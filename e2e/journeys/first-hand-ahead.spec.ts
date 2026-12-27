import { expect, test } from "@playwright/test"
import { handShown, journey } from "../dsl"

/**
 * THE FIRST ROLL'S LENGTH AND OPPONENT ARE DRAWN AS THE MAP OPENS (v1.430.1), and its win chances are summed from there: on a slow
 * machine the page's first hand was laid down with dashes, because the sum began only with the roll. The draws are kept once and used
 * once, by the page's first roll; every later roll draws where it always did (app.src.jsx `_drawAhead`, `_takeAhead`).
 *
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs, `ahead-*`), each red at its own claim:
 *   not-drawn (nothing is drawn before the roll)      → "drawn while no roll has begun"
 *   drawn-again (the roll draws its own pair as well) → "the first roll plays with the pair drawn ahead"
 *   kept-for-good (the pair is not used up)           → "the next roll draws its own"
 * A place's own page (/Positions/Mount/Top) begins its roll with the graph, so nothing is drawn ahead there, and nothing changed.
 * NOT COVERED HERE: how fast it is. That was measured, not pinned: a time under a throttled processor is no test on a shared machine.
 * The cases in which the pair or the sum is thrown away (a study roll, a belt test, another ruleset, a sign-in): tests/first_roll_ahead.test.mjs.
 */
type W = any

test("the first roll plays with the pair drawn as the map opened, its hand has its win chances, and the next roll draws its own", async ({ page }) => {
  const j = journey(page)
  // the start list never comes, as on a slow line: the map opens by itself, and the roll begins 1.3 s later. (With everything there both fall
  // in one frame, and nothing could be seen between them.)
  await j.boot("/", { payloads: { "curriculum.json": { never: true } } })
  await j.rig("max-moves", [0.5, 0.99]); await j.rig("ai-skill", [0.25, 0.75])   // 11 moves and .095; then 12 (.96 of the last) and .165
  const pair = () => page.evaluate(() => { const a = (window as W).__neural; return { moves: a.maxMoves as number | null, skill: a.aiSkill == null ? null : Math.round(a.aiSkill * 1e4) / 1e4, begun: a.currentPos != null } })
  let p = await pair()
  for (let i = 0; i < 40 && p.moves == null && !p.begun; i++) { await j.advance(16); p = await pair() }
  expect(p, "the length and the opponent are drawn while no roll has begun").toEqual({ moves: 11, skill: 0.095, begun: false })
  for (let i = 0; i < 40 && !p.begun; i++) { await j.advance(250); p = await pair() }
  expect(p, "the first roll plays with the pair drawn ahead").toEqual({ moves: 11, skill: 0.095, begun: true })
  await expect.poll(async () => { await j.advance(100); return page.evaluate(() => !!(window as W).__neural.optionsRef.current.querySelector("[data-tech]")) }, { message: "premise: the hand is dealt", timeout: 30_000 }).toBe(true)
  await handShown(page, "premise: the first hand")
  const { win, cards } = await page.evaluate(() => { const own = document.querySelector('[data-choice-group="you"]')!
    return { win: [...own.querySelectorAll("[data-choice-win]")].map((e) => e.textContent!.trim()), cards: own.querySelectorAll("[data-tech]").length } })
  expect([cards > 0, win.length], "premise: every card's place for a win chance is read").toEqual([true, cards])
  expect(win.filter((t) => !/\d%/.test(t)), "every card of the first hand has its win chance").toEqual([])
  await page.evaluate(() => (window as W).__neural.rollFromPosition((window as W).__neural.currentPos))
  await j.advance(300)
  expect([(await pair()).moves, (await pair()).skill], "the next roll draws its own").toEqual([12, 0.165])
})
