import { expect, test } from "@playwright/test"
import { handNumbersIn, journey } from "../dsl"

/**
 * DECK HYDRATION ASKS FOR NEW WIN CHANCES ONCE PER BURST, NOT ONCE PER DECK (FGHYD1).
 *
 * A deck that lands can change the hand's win chances (a deck counts only once its cards are in), and each one used to restart
 * the sum: hydrating the corpus with a hand on screen restarted it 2,893 times for 2,896 decks (measured 2026-10-01, when a solver
 * in a Worker did it, and four journeys went from ~13 s to ~70 s on CI). `_residencyChanged` asks on a burst's first deck, once when
 * it settles, and once per NG_RESIDENCY_MAX_HOLD_MS while it streams.
 *
 * WHAT IS COUNTED: the calls that tell the sum its record may have changed (`_odds.changed`, hand-odds.src.js), from a wrapper around
 * it: every path that restarts it goes through there, whatever the coalescer's own bookkeeping says.
 *
 * NO VALUE CHANGES: the values that settle after the burst must equal those of a sum begun anew for the same state, unrounded.
 *
 * Mutants, recorded 2026-10-01 on the bundle of that day (dev a7bc58ce4), all killed: restarting per deck (2,852 restarts OUTSIDE the
 * coalescer) · the knowledge notice not routed to it (2,896 OUTSIDE) · the option-odds refresh not held (27 OUTSIDE) · the same-key
 * drill panel not held (25 OUTSIDE) · the coalescer itself restarting on every arrival (2,886 against a ceiling of 32).
 *
 * THE CEILING IS COUNTED IN BURSTS, NOT IN SECONDS (FGHYD2). The first ceiling, 4 + ceil(ms / 2000),
 * assumed the decks arrive as ONE stream. Often they do not, even locally: 19 of 40 local runs had a
 * gap of more than 250 ms between two arrivals (largest 3,349 ms). A stall longer than
 * NG_RESIDENCY_SETTLE_MS closes the burst, and the next deck opens a new one, with one more leading
 * restart and one more trailing one. Both are correct. On CI (PR 242, e2e-full
 * shard 2) this went red at 10 snapshots against a ceiling of 9 over 9,969 ms, which is two stalls'
 * worth. A probe over 20 local runs (dev and PR 242) traced every snapshot to the coalescer.
 * So the ceiling is now the coalescer's own contract, read off the arrivals this run actually had:
 *   2 per burst (leading + trailing) + 1 per NG_RESIDENCY_MAX_HOLD_MS of streaming + SLACK.
 * SLACK covers a stale reply's refresh once the hold closes, and a late prepare. A burst ends at a
 * gap longer than SPLIT_MS. SPLIT_MS sits below the settle delay, so timer jitter can only LOOSEN
 * the bound, by counting a split that never happened. It can never tighten it.
 * A SECOND count names the path when this goes red: snapshots minus the coalescer's own restarts
 * (`_residencyStats`) is what came from anywhere else. It is 0 when every restart went through the
 * coalescer. It goes negative when a microtask merges two restarts into one solve, and it is held to
 * the same SLACK as above. Every pre-fix path restarted beside the coalescer, not through it.
 */

const settledValues = async (page: any) => {
  await handNumbersIn(page)
  return page.evaluate(() => { const a = (window as any).__neural; return a._optList.map((o: any) => o.node.id + " " + a._handNumbers().cards.get(o).win) }) as Promise<string[]>
}

test("hydrating every deck asks for new win chances a bounded number of times, and the values equal a sum begun anew", async ({ page }) => {
  test.setTimeout(300_000)
  const j = journey(page)
  // for somebody who knows something: only then does a deck that lands count at all (`record`, hand-odds.src.js)
  await j.boot("/", { initialState: { v: 2, prep: { "Mount|Top": 5, "Side Control|Top": 3 } } })
  await j.land("Mount Top")
  await settledValues(page)
  await page.evaluate(() => { const w = window as any, odds = w.__neural._odds, changed = odds.changed; w.__asked = 0; odds.changed = () => { w.__asked++; changed() } })
  const counts = () => page.evaluate(() => ({ asked: (window as any).__asked as number, coalesced: (window as any).__neural._residencyStats?.restarts || 0 }))
  const start = await counts()
  // arrival times come from `_onDeckHydrated`, the event the coalescer is fed by, never from the
  // coalescer itself: a mutant that bypasses it must not be able to move the bound it is held to
  const { hydrated, arrivals } = await page.evaluate(async () => {
    const a = (window as any).__neural, keys = Object.keys(a.flashcards.decks), arrivals: number[] = []
    const before = keys.filter((k) => a._cardsOf(a.flashcards.decks[k])).length
    const own = Object.prototype.hasOwnProperty.call(a, "_onDeckHydrated"), orig = a._onDeckHydrated
    a._onDeckHydrated = function (this: any, ...args: any[]) { arrivals.push(performance.now()); return orig.apply(this, args) }
    try { await a.hydrateDecks(keys) } finally { if (own) a._onDeckHydrated = orig; else delete a._onDeckHydrated }
    return { hydrated: keys.filter((k) => a._cardsOf(a.flashcards.decks[k])).length - before, arrivals }
  })
  const settled = await settledValues(page)
  const end = await counts()
  const restarts = end.asked - start.asked
  const coalesced = end.coalesced - start.coalesced, outside = restarts - coalesced
  // coverage: the burst really happened (a positive count, never "no restarts because nothing landed")
  expect(hydrated, "the corpus hydrated with a hand on screen").toBeGreaterThan(1000)
  expect(arrivals.length, "every hydrated deck was seen arriving").toBeGreaterThanOrEqual(hydrated)
  // the header's bound: 2 per burst + 1 per MAX_HOLD_MS of streaming + SLACK
  const SPLIT_MS = 200, MAX_HOLD_MS = 2000, SLACK = 2   // NG_RESIDENCY_SETTLE_MS is 250, NG_RESIDENCY_MAX_HOLD_MS 2000
  const gaps = arrivals.slice(1).map((t, i) => t - arrivals[i])
  const bursts = 1 + gaps.filter((g) => g > SPLIT_MS).length
  const streamMs = Math.round(arrivals[arrivals.length - 1] - arrivals[0])
  const ceiling = 2 * bursts + Math.floor(streamMs / MAX_HOLD_MS) + SLACK
  const shape = `${hydrated} decks in ${bursts} burst(s) over ${streamMs} ms, largest gap ${Math.round(Math.max(0, ...gaps))} ms`
  // names the path first: a restart that did not come through the coalescer is a new per-deck path
  expect(outside, `${outside} restarts came from OUTSIDE the burst coalescer (${restarts} in all, ${coalesced} coalesced; ${shape})`).toBeLessThanOrEqual(SLACK)
  expect(restarts, "the burst did ask for new win chances").toBeGreaterThan(0)
  expect(restarts, `${restarts} restarts for ${shape} (ceiling ${ceiling})`).toBeLessThanOrEqual(ceiling)
  expect(settled.length, "the hand shows values").toBeGreaterThan(0)
  // the settled values ARE those of a sum begun anew: another opponent's are summed to their end, and then the roll's own again
  // (`changed` only marks: set back in the same breath, the record is the old one when it is looked at, and nothing is summed)
  const against = (by: number) => page.evaluate((by) => { const a = (window as any).__neural; a.aiSkill = Math.round((a.aiSkill + by) * 1e6) / 1e6; a._odds.changed(); a.refreshChoiceValues(); return a.aiSkill }, by)
  const own = await page.evaluate(() => (window as any).__neural.aiSkill)
  await against(0.1); const other = await settledValues(page)
  expect(other, "premise: against another opponent the hand is worth something else, so that was a sum of its own").not.toEqual(settled)
  expect(await against(-0.1), "premise: the roll's own opponent again").toBeCloseTo(own, 5)
  await page.evaluate((own) => { (window as any).__neural.aiSkill = own }, own)
  expect(await settledValues(page), "settled values equal those of a sum begun anew").toEqual(settled)
})
