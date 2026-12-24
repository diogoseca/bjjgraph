import { expect, test } from "@playwright/test"
import { journey } from "../dsl"

/**
 * IN NO-GI A MOVE THAT LANDS IN A FINISH LEAVES YOU HOLDING IT. At Inside Sankaku the entry "Inside Sankaku Heel Hook" lands in
 * the finish "Inside Heel Hook from Inside Sankaku", which no position lists. The walk that says what a ruleset has followed
 * landings into positions alone, so in no-gi that finish was absent: whoever landed the entry held no card, and after a second
 * the roll began again somewhere else (`if (!opts.length) … startRoll()`). Now it is there, and played like any other.
 * It stays no card of Inside Sankaku itself, in no-gi: its table gives the finish no share there; the entry is the way to it.
 * On the app before: red at "the finish holds cards". The derivation has its own gates: validate:availability (every landing
 * is there), tests/ruleset_availability.test.mjs and tests/listing_absence.test.mjs.
 */
const ENTRY = "Inside Sankaku Heel Hook", FINISH = "Inside Heel Hook from Inside Sankaku"

test("no-gi: the heel hook entry at Inside Sankaku lands in the finish, which holds its cards and ends the roll", async ({ page }) => {
  const j = journey(page)
  const now = () => page.evaluate(() => { const a = (window as any).__neural
    return { at: a.nodes[a.currentPos]?.t as string, cards: (a._optList || []).map((o: any) => a.nodes[o.idx].t as string), mode: a._giMode as string } })
  await j.boot("/"); await page.evaluate(() => (window as any).__neural.setGiMode("nogi")); await j.land("Inside Sankaku Top")
  await expect.poll(async () => { await j.advance(200); return (await now()).cards.length }, { message: "premise: a hand is dealt", timeout: 45_000 }).toBeGreaterThan(1)
  const start = await now()
  expect([start.mode, start.at], "premise: no-gi, at Inside Sankaku").toEqual(["nogi", "Inside Sankaku Top"])
  expect(start.cards, "the entry is a card").toContain(ENTRY)
  expect(start.cards, "the finish itself is none: no table lists it here").not.toContain(FINISH)

  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
  await j.pick(ENTRY)
  await expect.poll(async () => { await j.advance(200); return (await now()).at }, { message: "the entry lands in the finish", timeout: 45_000 }).toBe(FINISH)
  // two seconds of the game: a hand without cards begins the roll again after one
  for (let i = 0; i < 10; i++) await j.advance(200)
  const landed = await now()
  expect(landed.at, "still in the finish: the roll did not begin again").toBe(FINISH)
  expect(landed.cards, "the finish holds cards").toContain(FINISH)
  await expect(page.locator(`[data-tech="${FINISH}"]`).first(), "and it is on the screen").toBeVisible()

  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
  await j.pick(FINISH)
  await j.advanceUntil("roll_end")
  expect(await j.lastOutcome(), "the finish ends the roll, won").toBe("win")
})
