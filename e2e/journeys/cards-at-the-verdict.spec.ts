import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE VERDICT ENDS THE EXCHANGE (v1.433.0): when a move of yours lands, the next cards come as the needle stops, pressable at once. Before,
 * a second light travelled on from the move to the place, rested, and only then the cards came: 3.4 s after the verdict for the move played
 * here. The light still travels, over a map that is already the landing's, and nobody waits for it. Found by pressing today's app.
 *
 * Every time here is the app's own clock (`advance`), never a wall clock. RED BEFORE THE CHANGE, at their claims: "within 0.2 s of the
 * verdict" (3.33 s), the study's (3.34 s) and reduced motion's (3.33 s). The quick presses and "elsewhere" are red there at their premise, for no
 * light travels over a hand; their claims are the mutants'. A control, green on both: the round's last move. A capstone: content-capstone.spec.ts.
 * What is asked for ahead, over every dealt move, and that the landing waits for no light at all (a device that draws few pictures a
 * second): tests/landing_file_ahead.test.mjs. Mutants: tests/artifacts/neural_app_mutants.mjs, `verdict-*`.
 */
const MOVE = "Pendulum Sweep"   // from Closed Guard, bottom, to Mount: its light is 2.4 s on the way
const SIZES = [[390, 631], [1440, 900]] as const

const seat = async (page: Page, place = "Closed Guard", role = "bottom", options: any = {}) => {
  const j = journey(page)
  await j.boot("/", options); await j.land("Mount Top")
  for (const [tag, v] of Object.entries({ "ai-skill": .5, "max-moves": .99, "opp-finish": .99 })) await j.rig(tag, Array(4).fill(v))
  await page.evaluate(([place, role]) => { const a = (window as any).__neural; a.rollFromPosition(a.nodes.find((n: any) => n.ty === "positions" && n.role === role && a.posFamily(n.t) === place).idx) }, [place, role])
  await expect.poll(async () => { await j.advance(200); return page.evaluate(() => { const a = (window as any).__neural; return (a.optionIdxs || []).length > 0 && !a._staged && a._arriveGlideUntil == null }) }, { message: "premise: the place has its hand", timeout: 20_000 }).toBe(true)
  await j.advance(3000); await j.readerLayoutSettled()
  await j.rig("resolve", Array(9).fill(0)); await j.rig("outcome", Array(9).fill(0))
  return j
}
/** What stands on the page now. `press`: the first card of the hand takes a press at its middle. `light`: how far the move's own light has come. */
const look = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, last = (b: string) => a.beats.filter((x: any) => x.beat === b).pop()?.t ?? null
  const c = document.querySelector("[data-tech] .ng-choice-title-button"), box = (e: Element | null | undefined) => { const r = e?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.width, r.height].map(Math.round).join() : null }
  const q = c?.getBoundingClientRect(), hit = q && document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2), leg = (a.ripples || []).find((r: any) => r.k), line = a.evRef.current
  return { now: a.now, needle: last("sweep_start"), verdict: last("sweep_land"), study: last("study_land"), land: last("land"), over: last("roll_end"), at: a.graphName(a.nodes[a.currentPos]), moves: a.moveCount,
    commits: a.beats.filter((x: any) => x.beat === "commit").length, press: !!hit && !!c && c.contains(hit) && !a._execution, light: leg ? Math.min(1, (a.now - leg.t0) / leg.dur) : null, still: !!leg && !leg.done, lights: (a.ripples || []).length,
    stands: { card: box(c?.closest("[data-tech]")), question: box(a._landStackEl), article: box(a._reader?.articleEl) }, line: line.style.opacity === "0" ? "" : line.textContent, lit: a.nodes[a.currentPos].lit, cam: [a.cam.cx, a.cam.cy, a.cam.vw] as number[] }
})
/** a step of the app's clock, and a real frame for what the page lays out by itself */
const step = async (j: ReturnType<typeof journey>, page: Page, ms: number) => { await j.advance(ms); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))); return look(page) }
/** The move is played to its verdict; the first look at which a card of the NEXT hand takes a press. */
const landed = async (j: ReturnType<typeof journey>, page: Page, beat: "verdict" | "study" = "verdict") => {
  const from = await look(page); let s = from
  for (let i = 0; i < 200 && (s[beat] == null || s[beat] === from[beat]); i++) s = await step(j, page, 40)
  expect(s[beat], "premise: the move came to its verdict").not.toBeNull()
  const verdict = s[beat]!
  for (let i = 0; i < 150 && !(s.press && s.moves === from.moves + 1); i++) s = await step(j, page, 40)
  expect(s.press && s.moves === from.moves + 1, "premise: the next hand came").toBe(true)
  return { verdict, s }
}

for (const [width, height] of SIZES) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } })

  test("a move that lands: its cards can be pressed within 0.2 s of the verdict, stand still from there on, and the light travels on over them", async ({ page }) => {
    const j = await seat(page); await j.pick(MOVE)
    const { verdict, s } = await landed(j, page)
    expect(s.now - verdict, "s from the verdict to a card that takes a press").toBeLessThan(0.2)
    expect(s.at, "the place is the landing's").toBe("Mount")
    expect(s.line, "the verdict's line stands while the cards come").toContain("Transition lands")
    let prev = s, came = 0, gone = 0
    for (let t = 0; t < 40; t++) {
      const q = await step(j, page, 100)
      expect(q.stands, `${(q.now - verdict).toFixed(1)} s after the verdict: the card, the question and the article stand where they came`).toEqual(s.stands)
      expect(q.press, "the card takes a press").toBe(true)
      if (q.light != null && prev.light != null) expect(q.light, "the light goes on toward the place").toBeGreaterThanOrEqual(prev.light)
      if (!came && !q.still) { came = q.now - verdict; expect(q.lit, "the place is lit as the light arrives").toBeGreaterThan(q.now - 0.2) }
      if (!gone && !q.line) gone = q.now - verdict
      prev = q
    }
    expect(came, "s from the verdict to the light's arrival: it was on its way, at the pace of every light").toBeGreaterThan(2)
    expect(gone, "the line stays until after the light has come, and then goes").toBeGreaterThan(came)
    expect(gone).toBeLessThan(came + 1.2)
  })

  test("three quick presses: each is one move, the last light is home before the next sets out, and the camera never jumps", async ({ page }) => {
    const j = await seat(page); await j.pick(MOVE)
    let { s } = await landed(j, page), onTheWay = 0, most = 0
    for (let n = 1; n <= 2; n++) {
      if (s.still) onTheWay++
      // a move with a needle, pressed twice at one spot by a real mouse
      const spot = await page.evaluate(() => { const a = (window as any).__neural, c = a._optionCards.find((q: any) => q.opt.node.ty === "transitions")?.card.querySelector(".ng-choice-title-button"); c.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" }); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
      const before = await look(page)
      await page.mouse.click(spot[0], spot[1]); await page.mouse.click(spot[0], spot[1])
      let q = await look(page), was = q, home = 0
      expect(q.commits, "one press, one move").toBe(before.commits + 1)
      for (let t = 0; t < 12; t++) {
        q = await step(j, page, 40); if (!home && !q.still) home = q.now - before.now
        most = Math.max(most, Math.hypot(q.cam[0] - was.cam[0], q.cam[1] - was.cam[1]) / q.cam[2]); was = q
      }
      expect(home, "s from the press to the last light's arrival: the last light runs home, it is not cut off").toBeGreaterThan(0.2)
      expect(home, "before the next light sets out (0.38 s)").toBeLessThan(0.38)
      expect(q.moves, "no move is counted for the press itself").toBe(before.moves)
      s = (await landed(j, page)).s
      expect([s.moves, s.commits]).toEqual([before.moves + 1, before.commits + 1])
    }
    expect(onTheWay, "premise: both were pressed while a light was on its way").toBe(2)
    expect(most, "the camera's longest way in 0.04 s, in views").toBeLessThan(0.12)
  })
})

test("elsewhere while the light travels: nothing of the move is left there", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await seat(page); await j.pick(MOVE)
  let { s } = await landed(j, page); expect([s.still, !!s.line], "premise: its light travels and its line stands").toEqual([true, true])
  await page.evaluate(() => { const a = (window as any).__neural; a.rollFromPosition(a.nodes.find((n: any) => n.t === "Side Control Top" && n.role === "top").idx) })
  for (let i = 0; i < 10; i++) s = await step(j, page, 40)
  expect([s.at, s.still, s.line], "another place: no light under way, no line").toEqual(["Side Control", false, ""])
  await j.advance(3000)
  expect((await look(page)).line, "nor later").toBe("")
})

test("a study (the opponent Off): the cards come as the move lands, with no needle", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page, "Closed Guard", "bottom", { initialState: { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } } })
  expect(await page.evaluate(() => (window as any).__neural._studyRoll), "premise: a study").toBe(true)
  await j.pick(MOVE)
  const { verdict, s } = await landed(j, page, "study")
  expect(s.needle, "no needle").toBeNull()
  expect(s.now - verdict, "s from the landing to a card that takes a press").toBeLessThan(0.2)
})

test("reduced motion: the cards come with the verdict and nothing travels", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 }); await page.emulateMedia({ reducedMotion: "reduce" })
  const j = await seat(page); await j.pick(MOVE)
  const { verdict, s } = await landed(j, page)
  expect(s.now - verdict, "s from the verdict to a card that takes a press").toBeLessThan(0.2)
  expect(s.lights, "lights on their way").toBe(0)
  expect(s.line).toContain("Transition lands")
  await j.advance(4000); expect((await look(page)).line, "the line goes in its own time").toBe("")
})

test("the round's last move: its light travels, no hand comes, and the round ends when it did", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page); await page.evaluate(() => { (window as any).__neural.maxMoves = 1 })
  await j.pick(MOVE); let s = await look(page), said: string | null = null; const lands = s.land
  for (let i = 0; i < 300 && s.over == null; i++) { s = await step(j, page, 40); if (s.verdict != null) expect(s.press, "no card to press").toBe(false); if (s.verdict != null && !said) said = await page.locator("[data-executing-tech]").getAttribute("data-execution-status") }
  expect(said, "the played card stays, and says what it did").toBe("landed")
  expect(s.land, "no landing").toBe(lands)
  expect(s.over! - s.verdict!, "s from the verdict to the round's end: the hold, the light and 0.8 s").toBeGreaterThan(3.4)
  expect(s.over! - s.verdict!).toBeLessThan(3.9)
})
