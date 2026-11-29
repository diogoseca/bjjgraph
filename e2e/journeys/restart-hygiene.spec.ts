import { test, expect } from "@playwright/test"
import { journey } from "../dsl"

/**
 * RESTART HYGIENE — regressions found by the adversarial review of P2/P3.
 *
 * A roll restart (transport Reset, "roll from here", "Play from here", dossier jump) must
 * DISARM every in-flight engagement. Before the fix: the stale defense clock kept draining
 * through the new roll's intro and tapped you out (ghost defeat + PERSISTED ladder demotion),
 * _defendSub rerouted all odds refreshes to escape math, the heartbeat vignette never died,
 * and a cancelled tension sweep left its needle painted forever.
 */

test("restart mid-defense: no ghost tap, no ladder drop, defense state fully disarmed @curated", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  const rank0 = await page.evaluate(() => (window as any).__neural.ladderState().rank)

  // get caught: rigged fail → opponent finish
  const options = await j.optionTitles()
  await j.rig("resolve", [0.99])
  await j.rig("outcome", [0.99])
  await j.rig("opp-finish", [0.01])
  await j.rig("opp-sub-pick", [0.01])
  await j.pick(options[0])
  await j.advance(3000)
  await j.pick(options[0]) // attempt the finish from the established submission
  await j.advanceUntil("caught", 20000)
  await expect(page.locator("[data-landcard=defense]")).toBeVisible()

  // the user bails: transport Reset while the defense window is still draining
  await page.evaluate(() => (window as any).__neural.resetRoll())
  // pump exactly until the NEW roll lands and deals, then stop: the stale window (the bug)
  // would have expired inside this span and cancelled the landing outright — and stopping at
  // the deal means no auto-play can legitimately move the ladder before we assert.
  await j.nextHand(30000)

  const state = await page.evaluate(() => {
    const a = (window as any).__neural
    return {
      defendSub: a._defendSub ?? null,
      panicKey: a._panicKey ?? null,
      vignette: !!a._vignetteEl,
      decision: !!a._decision && !a._optPick ? "orphaned" : "ok",
      rank: a.ladderState().rank,
    }
  })
  expect(state.defendSub).toBeNull()
  expect(state.panicKey).toBeNull()
  expect(state.vignette).toBe(false)
  expect(state.rank).toBe(rank0) // the reset roll must NOT demote the ladder

  const beats = (await j.beats()).map((b) => b.beat)
  expect(beats.filter((b) => b === "defeat_drain").length).toBe(0)
  expect(beats.filter((b) => b === "ladder_down").length).toBe(0)
  // and the new roll actually lands with a live hand
  expect(beats.filter((b) => b === "land").length).toBeGreaterThanOrEqual(2)
  expect(await page.evaluate(() => ((window as any).__neural.optionIdxs || []).length)).toBeGreaterThan(0)
  expect(await page.locator("[data-landcard=defense]").count()).toBe(0)
})

test("restart mid-sweep: the cancelled needle does not haunt the canvas", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  const target = await page.evaluate(() => {
    const a = (window as any).__neural
    return a._optList.find((o: any) => o.node.ty === "transitions")?.node.t
  })
  expect(target, "a resolving transition to interrupt").toBeTruthy()
  await j.rig("resolve", [0.01])
  await j.rig("outcome", [0.01])
  await j.pick(target)
  await j.advanceUntil("sweep_start", 20000)
  await j.advance(300) // mid-hold, before the 1.08s landing fires

  await page.evaluate(() => (window as any).__neural.resetRoll())
  expect(await page.evaluate(() => (window as any).__neural._sweep === null || (window as any).__neural._sweep === undefined)).toBe(true)

  // the cancelled sweep must never land
  const before = (await j.beats()).filter((b) => b.beat === "sweep_land").length
  await j.advance(5000)
  const after = (await j.beats()).filter((b) => b.beat === "sweep_land").length
  expect(after).toBe(before)
})

test("odds refresh routes back to normal math after a defense is abandoned", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  const options = await j.optionTitles()
  await j.rig("resolve", [0.99])
  await j.rig("outcome", [0.99])
  await j.rig("opp-finish", [0.01])
  await j.rig("opp-sub-pick", [0.01])
  await j.pick(options[0])
  await j.advance(3000)
  await j.pick(options[0]) // attempt the finish from the established submission
  await j.advanceUntil("caught", 20000)

  // the restart's start and seat rigged (OPENFIX2): an unrigged `start-pos` chose a different hand on every run (CLAUDE.md 6.3)
  await j.rig("role", [0])
  await page.evaluate(() => { const a = (window as any).__neural; a.rigStart(a.nodes.findIndex((n: any) => n.ty === "positions" && n.t === "Closed Guard Top")); a.resetRoll() })
  await j.advanceUntil("options_dealt", 20000)
  // THE PLAYER'S OWN CARDS, ONCE THEY CARRY THEIR ODDS (OPEN1). This read used to be one fixed second after the deal: on the
  // old 9.4 s opening that was before the faint board's cards existed, so it compared NOTHING and passed (0 cards, measured on
  // dev 5cfb6d604). At x0.4 the hand is up within that second and the loop met the OPPONENT's threat cards, whose odds are
  // the authored base by design (`choiceChance`: "opponent previews show the authored base"), never the player's moveChance.
  // The claim is the player's math, so it reads the player's cards, waits for them, and refuses an empty comparison.
  // EVERY OWN CARD PAINTED AND SETTLED, not one (OPENFIX2). OPENFIX1 waited until ONE own card showed a number and then read them
  // all, and the refresh below restarts the choice values: cards still "Calculating…" read as NaN (red on dev's push run at
  // d8ad1cfbe, run 46223566167, 3 cards; 11 of 30 locally on that tree). And a number can be the PREVIOUS one, shown on purpose
  // while it updates (`data-choice-stale`: 55 shown, 52 true, 1 of 30 with only the first half of this fix). So: wait until
  // every own card shows a number that is not stale, refresh, and wait for that again.
  const painted = () => page.evaluate(() => {
    const own = ((window as any).__neural._optionCards || []).filter((oc: any) => !oc.opt.threat && oc.card.querySelector(".ngodds"))
    return own.length > 0 && own.every((oc: any) => { const el = oc.card.querySelector(".ngodds"); return /^\d+$/.test(el.textContent || "") && !el.hasAttribute("data-choice-stale") })
  })
  const allPainted = (why: string) => expect.poll(async () => { await j.advance(100); return painted() }, { message: why, timeout: 60000 }).toBe(true)
  await allPainted("premise: every one of the player's own cards shows its odds, settled")
  await page.evaluate(() => (window as any).__neural.refreshOptionOdds()) // the poisoned path rerouted this to escapeChance before the fix
  await allPainted("premise: ...and shows them again after the refresh")

  // every visible TRANSITION card's % must equal moveChance (escape math would diverge). A transition's Move % is the move's own
  // odds; a submission's Works % is the choice view's figure for the finish, which can differ from moveChance (measured on
  // this tree: Ezekiel Choke 49 vs 48, Can Opener 21 vs 20, Heel Hook 27 vs 24, settled, not stale; moves-mastery.spec.ts picks
  // a transition for the same reason), so only transitions state this claim
  const r = await page.evaluate(() => {
    const a = (window as any).__neural
    const out: string[] = []
    let compared = 0
    for (const oc of a._optionCards || []) {
      if (oc.opt.threat || oc.node.ty !== "transitions") continue
      const el = oc.card.querySelector(".ngodds")
      if (!el) continue
      const shown = parseInt(el.textContent, 10)
      const truth = Math.round(a.moveChance(oc.node) * 100)
      compared++
      if (shown !== truth) out.push(`${oc.node.t}: shown ${shown} vs moveChance ${truth}`)
    }
    return { out, compared }
  })
  expect(r.compared, "premise: the player's own transition cards were compared (on dev 5cfb6d604 this read compared none and passed)").toBeGreaterThan(0)
  expect(r.out).toEqual([])
  // ...and the routing itself (OPENFIX1): both refresh paths now paint a threat card with the same `choiceChance`, and the
  // player's cards are stamped by the choice view, so a restart that left the defense armed changes no card's text (mutant
  // RH: `clearEngagement` without `_defendSub = null` passed every read above). The disarmed defense is read where it lives.
  expect(await page.evaluate(() => (window as any).__neural._defendSub ?? null), "the abandoned defense is disarmed: odds refresh by the normal path").toBeNull()
})
