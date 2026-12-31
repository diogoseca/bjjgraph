import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE VERDICT ENDS THE EXCHANGE (v1.433.0): when a move of yours lands, the next cards come as the needle stops. A key plays from them at
 * once; a finger or a mouse 0.4 s later, by a press that began then (a tap meant for the old card plays none that nobody has seen). Before,
 * a second light travelled on from the move to the place, rested, and only then the cards came: 3.4 s after the verdict for the move played
 * here. The light still travels, over a map that is already the landing's, and nobody waits for it. Found by pressing today's app.
 *
 * Every time here is the app's own clock (`advance`), never a wall clock, but for two rules that stand on the page's real one: those 0.4 s, and
 * how long a hand waits for its win chances. On the tests' clock that sum is finished at once and no landing waits, so it is held back here
 * (`holdSum`), as a slow phone holds it. RED BEFORE THE CHANGE, at their claims: "within 0.2 s of the
 * verdict" (3.33 s), the study's (3.34 s) and reduced motion's (3.33 s). The quick presses and "elsewhere" are red there at their premise, for no
 * light travels over a hand; their claims are the mutants'. A control, green on both: the round's last move. A capstone: content-capstone.spec.ts.
 * What is asked for ahead, over every dealt move, and that the landing waits for no light at all (a device that draws few pictures a
 * second): tests/landing_file_ahead.test.mjs. Mutants: tests/artifacts/neural_app_mutants.mjs, `verdict-*`.
 */
const MOVE = "Pendulum Sweep"   // from Closed Guard, bottom, to Mount: its light is 2.4 s on the way
const SIZES = [[390, 631], [1440, 900]] as const

const seat = async (page: Page, place = "Closed Guard", role = "bottom", options: any = {}) => {
  const j = journey(page)
  await j.boot(options.path || "/", options); await j.land("Mount Top")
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
/** The sum of the win chances is not ready, until `__sum` gives it back. `after`: by itself, so many real ms after a landing began to wait. */
const holdSum = (page: Page, after = 0) => page.evaluate((after) => { const w = window as any, a = w.__neural, { ready, finish } = a._odds, wait = a._waitForOdds
  a._odds.ready = a._odds.finish = () => false; w.__waits = []
  a._waitForOdds = (...x: any[]) => { const r = wait.apply(a, x); if (r) { w.__waits.push(performance.now()); if (after) setTimeout(w.__sum, after) } return r }
  w.__sum = () => { Object.assign(a._odds, { ready, finish }); delete a._waitForOdds; a._oddsLanding?.() } }, after)
/** a step of the app's clock, and a real frame for what the page lays out by itself */
const step = async (j: ReturnType<typeof journey>, page: Page, ms: number) => { await j.advance(ms); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))); return look(page) }
/** The move is played to its verdict; the first look at which a card of the NEXT hand takes a press. */
const landed = async (j: ReturnType<typeof journey>, page: Page, beat: "verdict" | "study" = "verdict", steps = 150) => {
  const from = await look(page); let s = from
  for (let i = 0; i < 200 && (s[beat] == null || s[beat] === from[beat]); i++) s = await step(j, page, 40)
  expect(s[beat], "premise: the move came to its verdict").not.toBeNull()
  const verdict = s[beat]!
  for (let i = 0; i < steps && !(s.press && s.moves === from.moves + 1); i++) s = await step(j, page, 40)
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
    let { s } = await landed(j, page), onTheWay = 0, most = 0, wide = 0, stands = 0
    // (what one stands at is each place's own, v1.439.0: up to 4.5 times the roll's zoom)
    const own = () => page.evaluate(() => { const a = (window as any).__neural, i = a.currentPos; return a.rollCamTarget(a.pairMid(a.nodes[i]), false, i).vw as number })
    for (let n = 1; n <= 2; n++) {
      if (s.still) onTheWay++
      // a move with a needle, pressed twice at one spot by a real mouse
      const spot = await page.evaluate(() => { const a = (window as any).__neural, c = a._optionCards.find((q: any) => q.opt.node.ty === "transitions")?.card.querySelector(".ng-choice-title-button"); c.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" }); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
      const before = await look(page); stands = Math.max(stands, before.cam[2], await own()); await j.handTakesPress()
      await page.mouse.click(spot[0], spot[1]); await page.mouse.click(spot[0], spot[1])
      let q = await look(page), was = q, home = 0
      expect(q.commits, "one press, one move").toBe(before.commits + 1)
      for (let t = 0; t < 12; t++) {
        q = await step(j, page, 40); if (!home && !q.still) home = q.now - before.now
        most = Math.max(most, Math.hypot(q.cam[0] - was.cam[0], q.cam[1] - was.cam[1]) / q.cam[2]); wide = Math.max(wide, q.cam[2]); was = q
      }
      expect(home, "s from the press to the last light's arrival: the last light runs home, it is not cut off").toBeGreaterThan(0.2)
      expect(home, "before the next light sets out (0.38 s)").toBeLessThan(0.38)
      expect(q.moves, "no move is counted for the press itself").toBe(before.moves)
      s = (await landed(j, page)).s
      expect([s.moves, s.commits]).toEqual([before.moves + 1, before.commits + 1])
    }
    expect(onTheWay, "premise: both were pressed while a light was on its way").toBe(2)
    expect(most, "the camera's longest way in 0.04 s, in views").toBeLessThan(0.12)
    // (nearly a whole view to the next picture: a flight left to itself would rise over it, and show half as much of the map again)
    const rest = await page.evaluate(() => { const a = (window as any).__neural; return a.graphW * a.ROLL_ZOOM })
    expect(wide / rest, "on its way to the next picture the camera shows three times what the roll does at most, or what one stood at").toBeLessThan(Math.max(3, stands / rest) * 1.05)
  })
})

test("the hand waits for its win chances: the line of the move stands all the same, for as long as ever, and the cards come under it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page); await holdSum(page); await j.pick(MOVE)
  const from = await look(page); let s = from
  for (let i = 0; i < 200 && s.verdict == null; i++) s = await step(j, page, 40)
  const verdict = s.verdict!
  for (let i = 0; i < 6; i++) { s = await step(j, page, 100); expect([s.moves, s.press], "premise: the move landed, and its hand is not there yet").toEqual([from.moves + 1, false]); expect(s.line, "the line stands while the hand waits").toContain("Transition lands") }
  await page.evaluate(() => (window as any).__sum()); s = await step(j, page, 40)
  expect(s.press, "premise: the sum is there, and so is the hand").toBe(true)
  expect(s.line, "the line stands when the cards come").toContain("Transition lands")
  let gone = 0, came = 0
  for (let t = 0; t < 40 && !gone; t++) { if (!s.line) gone = s.now - verdict; else { if (!came && !s.still) came = s.now - verdict; s = await step(j, page, 100) } }
  expect(gone, "the line outlives the hand's coming, up to the light's own").toBeGreaterThan(came)
  expect(came, "premise: the light travelled meanwhile").toBeGreaterThan(2)
  expect(gone).toBeLessThan(came + 1.2)
})

test("a sum that takes 2.5 s: the hand comes with its win chances, and sorted", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page); await holdSum(page, 2500); await j.pick(MOVE)
  // the 2.5 s are real ones, and a step takes a frame of them at the least: 150 steps were over in 2.505 s on a quick machine, the hand not there yet
  const { s } = await landed(j, page, "verdict", 400)
  const q = await page.evaluate(() => { const a = (window as any).__neural, own = a._optionCards.filter((c: any) => !c.opt.threat)
    return { waits: (window as any).__waits.length, late: a.beats.filter((b: any) => b.beat === "hand_odds_late").length, wins: own.map((c: any) => c.card.querySelector("[data-choice-win]")?.textContent ?? "") } })
  expect(q.waits, "premise: the landing waited for the sum").toBe(1)
  expect(s.at).toBe("Mount")
  expect([q.late, q.wins.filter((w: string) => !/\d/.test(w))], "no card comes with a dash").toEqual([0, []])
  const n = q.wins.map((w: string) => parseFloat(w.replace("<1", "0.5").replace(">99", "99.5")))
  expect(n.length).toBeGreaterThan(3); expect(n, "best first").toEqual([...n].sort((a, b) => b - a))
})

test("a finger that was down before the cards came plays none of them, nor does a tap in their first 0.4 s; a key does, and so does a tap after that", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page); await j.pick(MOVE)
  let s = await look(page); for (let i = 0; i < 200 && !(s.needle != null && s.now - s.needle > 0.8); i++) s = await step(j, page, 40)
  // in the page, without a break: a real finger held this long is a long press, and a trip to the browser takes most of the 0.4 s
  const tap = await page.evaluate(async () => {
    const a = (window as any).__neural, commits = () => a.beats.filter((b: any) => b.beat === "commit").length, was = commits()
    const r = document.querySelector("[data-executing-tech]")!.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + 40
    const send = (type: string) => { const t = document.elementFromPoint(x, y)!, card = !!t.closest("[data-tech]"); t.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerType: "touch", pointerId: 5, isPrimary: true, clientX: x, clientY: y, detail: type === "click" ? 1 : 0 })); return card }
    const before = send("pointerdown"); let n = 0
    while (!a._optList?.length && n++ < 60) a.advance(40)
    await new Promise((r) => setTimeout(r, 600))
    const dealt = !!a._optList?.length
    send("pointerup"); const on = send("click"), held = commits() - was
    return { before, dealt, on, held }
  })
  expect([tap.before, tap.dealt, tap.on], "premise: down on the played card, up on a card of the next hand").toEqual([false, true, true])
  expect(tap.held, "a finger that was down before the hand stood plays no card of it").toBe(0)
  // the same place, a press of its own, by a real mouse: it plays
  const spot = await page.evaluate(() => { const a = (window as any).__neural, c = a._optionCards.find((q: any) => q.opt.node.ty === "transitions").card.querySelector(".ng-choice-title-button"); c.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" }); const r = c.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })
  await j.handTakesPress(); await page.mouse.click(spot[0], spot[1])
  expect((await look(page)).commits, "0.4 s after the cards came a press plays").toBe(s.commits + 1)
  // and the next hand, as it comes. Its 0.4 s are made 5 s longer here, so that a slow machine is not past them before the hand's article is
  // laid out, for until then no road plays a card (`_rollHand`); how long they were is kept
  const quick = await page.evaluate(async () => {
    const a = (window as any).__neural, commits = () => a.beats.filter((b: any) => b.beat === "commit").length, was = commits(), hand = a._choiceHandId, long: number[] = []; let n = 0, until = 0
    Object.defineProperty(a, "_handNew", { configurable: true, get: () => until, set: (v) => { long.push(Math.round(v - performance.now())); until = v + 5000 } })
    const first = () => a._optionCards?.find((q: any) => q.card === document.querySelector('[data-choice-group="you"] [data-tech]')), can = () => { const c = first(); return !!c && a._choiceHandId !== hand && a._canPlay(c.opt, c.card, true) }
    while (!can() && n++ < 200) { a.advance(40); await new Promise((r) => requestAnimationFrame(() => setTimeout(r))) }
    const c = first().card.querySelector(".ng-choice-title-button"), r = c.getBoundingClientRect(), at = { bubbles: true, cancelable: true, clientX: r.x + 9, clientY: r.y + 9 }
    c.dispatchEvent(new PointerEvent("pointerdown", at)); c.dispatchEvent(new PointerEvent("click", { ...at, detail: 1 })); const tapped = commits() - was
    c.dispatchEvent(new PointerEvent("pointerdown", at)); c.dispatchEvent(new PointerEvent("click", { ...at, detail: 0 }))   // a finger rests, and Enter on the card: a click with no pointer
    return { can: n < 200, long, tapped, keyed: commits() - was }
  })
  expect(quick.can, "premise: the next hand came, and its first card can be played").toBe(true)
  expect(quick.long, "for 0.4 s and no longer").toEqual([400])
  expect(quick.tapped, "a tap in the hand's first moment plays nothing").toBe(0)
  expect(quick.keyed, "a key plays at once").toBe(1)
})

/** The place's own films and texts, and a question of an earlier landing was taken up: the next ones come open, with their clock. */
const real = (page: Page) => async () => { await page.route("**/static/neural/content/*.json", (r) => r.continue()); await page.addInitScript(() => sessionStorage.setItem("ng-land-opted-in", "1")) }
const clock = (page: Page) => page.evaluate(() => { const a = (window as any).__neural, d = a._decision; return { left: d?.remaining ?? null, whole: d?.total ?? null, top: a._landEl.getBoundingClientRect().top } })

test("a question that comes with the cards: its clock starts as it stands there, at the verdict, with its whole time", async ({ page }) => {
  // a low window (`_fold`): there the question still stands right under the moves, on the first screen. WAS 390x631, where it stood so until v1.435.0;
  // the page with its question under the video is the next test's
  await page.setViewportSize({ width: 1152, height: 500 })
  const j = await seat(page, "Closed Guard", "bottom", { beforeNavigate: real(page) }); await j.pick(MOVE)
  const { verdict, s } = await landed(j, page); let q = s, c = await clock(page)
  expect(c.top, "premise: the question stands on the first screen").toBeLessThan(470)
  while (c.left == null && q.now - verdict < 5) { q = await step(j, page, 40); c = await clock(page) }
  expect(q.now - verdict, "s from the verdict to the question's running clock").toBeLessThan(0.25)
  expect(c.whole! - c.left!, "ms of its time gone by then").toBeLessThan(100)
  expect(q.still, "premise: the light is still on its way").toBe(true)
})

test("the page with its question under the video: what stands at the verdict stands still, and the clock waits until the question is scrolled to", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page, "Closed Guard", "bottom", { beforeNavigate: real(page) }); await j.pick(MOVE)
  const { verdict, s } = await landed(j, page)
  expect(s.now - verdict, "s from the verdict to a card that takes a press").toBeLessThan(0.2)
  expect((await clock(page)).top, "premise: the question lies under the window's edge").toBeGreaterThan(631)
  for (let t = 0; t < 40; t++) {
    const q = await step(j, page, 100)
    expect(q.stands, `${(q.now - verdict).toFixed(1)} s after the verdict: the card, the question and the article stand where they came`).toEqual(s.stands)
    expect((await clock(page)).left, "a question nobody has seen has no clock").toBeNull()
  }
  await page.mouse.move(195, 560); await page.mouse.wheel(0, 400)
  await expect.poll(async () => (await clock(page)).top, { message: "premise: scrolled to" }).toBeLessThan(560)
  await j.advance(40); await j.advance(40); const c = await clock(page)
  expect(c.whole! - (c.left ?? 0), "ms gone of the clock of a question just scrolled to").toBeLessThan(100)
})

test("a press on a card's film button in the hand's first 0.4 s opens no film; after them it does, and plays no move", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = await seat(page, "Closed Guard", "bottom", { beforeNavigate: real(page) })
  // the 0.4 s are made 10 s longer here: a trip to the browser takes most of them (how long they are: the finger's test above)
  await page.evaluate(() => { const a = (window as any).__neural; let until = 0; Object.defineProperty(a, "_handNew", { configurable: true, get: () => until, set: (v) => { until = v + 10_000 } }) })
  await j.pick(MOVE); const { s } = await landed(j, page), film = page.locator("[data-tech] [data-choice-watch]").first(), b = (await film.boundingBox())!
  const tap = async () => { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); return page.evaluate(() => { const a = (window as any).__neural; return { film: !!a._filmTheater, fresh: a._handNew > performance.now() } }) }
  expect(await tap(), "nobody can have aimed at it yet").toEqual({ film: false, fresh: true })
  await page.evaluate(() => Object.defineProperty((window as any).__neural, "_handNew", { configurable: true, writable: true, value: 0 }))
  expect(await tap(), "0.4 s after the cards came the film opens").toEqual({ film: true, fresh: false })
  expect((await look(page)).commits, "and no move is played").toBe(s.commits)
})

/** The press of assistive software, as Firefox sends it: a mouse's `mousedown` and `click`, with no `pointerdown` before them. */
const press = (page: Page, selector: string) => page.evaluate((selector) => { const b = document.querySelector(selector)!, r = b.getBoundingClientRect()
  for (const type of ["mousedown", "mouseup", "click"]) b.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: r.x + r.width / 2, clientY: r.y + 9 })) }, selector)

test("a press of assistive software, which has no pointerdown: it opens the question and plays a card of a landing's hand", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await seat(page); await j.pick(MOVE); let { s } = await landed(j, page); await j.handTakesPress()
  const asks = () => page.evaluate(() => (window as any).__neural._landAsk)
  expect(await asks(), "premise: the question asks").toBe(true)
  await press(page, "[data-land-ask-go]"); expect(await asks(), "Answer for Points opens the question").toBe(false)
  await press(page, "[data-tech] .ng-choice-title-button"); expect((await look(page)).commits, "the card plays").toBe(s.commits + 1)
})

test("...also after a press that began while the hand was still coming, whose own click plays nothing", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await seat(page); await holdSum(page); await j.pick(MOVE); const from = await look(page); let s = from
  for (let i = 0; i < 200 && s.verdict == null; i++) s = await step(j, page, 40)
  expect([s.moves, s.press], "premise: the move landed, and its hand is not there yet").toEqual([from.moves + 1, false])
  const finger = (type: string) => page.evaluate((type) => { const c = type === "click" && document.querySelector("[data-tech] .ng-choice-title-button") || document.body
    c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 5, pointerType: "touch", isPrimary: true, detail: type === "click" ? 1 : 0 })) }, type)
  await finger("pointerdown"); await page.evaluate(() => (window as any).__sum())
  for (let i = 0; i < 50 && !s.press; i++) s = await step(j, page, 40)
  await j.handTakesPress(); await finger("click")
  expect([s.press, (await look(page)).commits], "a finger that was down before the hand stood plays no card of it").toEqual([true, s.commits])
  await press(page, "[data-tech] .ng-choice-title-button"); expect((await look(page)).commits, "the next press has nothing to do with it: the card plays").toBe(s.commits + 1)
})

test("a screen reader hears once that the move landed, from a region that was there before", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await seat(page)
  await page.evaluate(() => { const w = window as any, all = [...document.querySelectorAll("[role=status],[role=alert],[aria-live]")]; w.__heard = []
    new MutationObserver((list) => { for (const el of new Set(list.map((m) => all.find((e) => e.contains(m.target))))) if (el?.isConnected && /land/i.test(el.textContent!)) w.__heard.push(el.textContent) }).observe(document.body, { childList: true, characterData: true, subtree: true }) })
  await j.pick(MOVE); await landed(j, page); await j.advance(4000)
  await expect.poll(() => page.evaluate(() => (window as any).__heard), { message: "heard, once" }).toEqual([MOVE + " landed"])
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
