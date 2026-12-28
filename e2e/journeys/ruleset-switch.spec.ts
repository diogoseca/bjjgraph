import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { handNumbersIn, journey } from "../dsl"

/**
 * THE RULESET SWITCHED IN SETTINGS WITH A HAND ON THE TABLE (v1.425.4), each press as a player makes it: the cog, the General
 * group, Gi or No-gi, Escape. The cards are dealt again for the same seat and the same player; the question on the card, the
 * place, the count and the log stay. A place no-gi does not have keeps its cards until Settings is closed, then a new roll begins
 * and says why; a belt test in that roll is left as New roll leaves it, with nothing written; a page being read stays.
 * That new roll is not the player's own press: its clock runs although reading had stopped the one before, and what the drawer
 * shows, a practice or a unit's quiz, stays and goes on. A film playing over the hand keeps the cards under it from being pressed.
 * On the app before: the gi cards stayed on the table, and "Attack Cross Collar Choke" at Mount, played in no-gi, left the player
 * without a card until the roll began again by itself.
 * Every hand, both ways, and each rule with its mutants: tests/ruleset_switch.test.mjs.
 */
const CHOKE = "Cross Collar Choke from Mount"
const state = (page: Page) => page.evaluate(() => { const a = (window as any).__neural
  return { at: a.nodes[a.currentPos]?.t as string, role: a.playerRole as string, moves: a.moveCount as number, log: (a.rollLog || []).map((r: any) => r.key).join(" > "), test: !!a._beltTest } })
const mode = (page: Page) => page.evaluate(() => (window as any).__neural._giMode as string)
/** the player's own cards as they stand on the screen, by name */
const cards = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')].map((c) => c.getAttribute("data-tech") as string).sort())
const rolls = (page: Page) => page.evaluate(() => { const a = (window as any).__neural; return a.beats.filter((b: any) => b.beat === "seat_refused_ruleset").length as number })

/** a guest with every unit of the White belt complete (a belt test starts for nobody else, `startBeltTest`) and two tests lost */
function whiteReady() {
  const white = JSON.parse(readFileSync(resolve(__dirname, "../../source/public/static/neural/curriculum.json"), "utf8")).belts[0], prep: Record<string, number> = {}, units: Record<string, unknown> = {}
  for (const u of white.units) { units[`${white.id}/${u.id}`] = { checkpoint: true, t: 1 }; for (const l of u.lessons) prep[l.deckKey] = 3 }
  return { v: 2, prep, rec: { ...prep }, stage: {}, units, belts: { won: {}, held: { id: white.id, t: 1 }, gf: 1, attempts: { white: 2 } }, tut: { done: {} }, challenges: {}, badges: {}, coins: {}, days: {}, settings: {}, settingsAt: {}, updatedAt: 1 }
}

type J = ReturnType<typeof journey>
async function openGeneral(page: Page, j: J) {
  // on the page the drawer shows, a practice or a quiz too: the DSL's way goes by the drawer's list where the badge is not drawn
  if (await page.locator(".ng-you-cog").isVisible()) await j.clickByMouse(".ng-you-cog", "Settings, from the cog"); else await j.openSettings(undefined, "Settings, from the cog")
  await expect(page.locator('[data-settings-tab="app"]'), "the Settings UI has loaded").toBeVisible()
  await j.clickByMouse('[data-settings-tab="app"]', "the General group"); await j.settingsAtRest()
}
async function press(page: Page, name: "Gi" | "No-gi") {
  const b = page.locator("[data-settings-gi] button").filter({ hasText: new RegExp(`^${name}$`) })
  await b.scrollIntoViewIfNeeded(); await b.click()
  await expect.poll(() => mode(page), { message: `${name} is on` }).toBe(name === "Gi" ? "gi" : "nogi")
}
async function close(page: Page) {
  await page.keyboard.press("Escape")
  await expect(page.locator("[data-settings-gi]"), "Settings is closed").toBeHidden()
}
/** Settings closed the other way: a press beside its window, which also starts a stopped board where nothing is being read (`setPaused`) */
async function closeBeside(page: Page) {
  const at = await page.evaluate(() => { const m = (window as any).__neural.modalRef.current as HTMLElement
    for (let y = 8; y < innerHeight; y += 24) for (let x = 8; x < innerWidth; x += 24) if (document.elementFromPoint(x, y) === m) return { x, y }
    return null })
  expect(at, "premise: there is room beside the window").not.toBeNull(); await page.mouse.click(at!.x, at!.y)
  await expect(page.locator("[data-settings-gi]"), "Settings is closed").toBeHidden()
}
/** seated at `place` in `frame` with a hand on the screen */
async function seated(page: Page, j: J, frame: "gi" | "nogi", place: string) {
  await page.evaluate((f) => (window as any).__neural.setGiMode(f), frame); await j.land(place)
  await expect.poll(async () => { await j.advance(200); return (await cards(page)).length }, { message: "premise: a hand is dealt", timeout: 45_000 }).toBeGreaterThan(1)
}

test("gi to no-gi at Mount: the hand is dealt again, the question stays; Gi pressed again is the hand of before; a card played goes on", async ({ page }) => {
  const j = journey(page); await j.boot("/"); await seated(page, j, "gi", "Mount Top")
  const gi = await cards(page), was = await state(page); expect(gi, "premise: the choke is a card of gi").toContain(CHOKE)
  await page.evaluate(() => { const w = window as any; w.__q = w.__neural._landQ; w.__d = w.__neural._decision })
  await openGeneral(page, j); await press(page, "No-gi")
  const nogi = await cards(page)
  expect(nogi, "the choke is off the table").not.toContain(CHOKE); expect(nogi.length, "and cards are on it").toBeGreaterThan(1)
  expect(nogi.filter((c) => !gi.includes(c)).length + gi.filter((c) => !nogi.includes(c)).length, "premise: the two hands differ").toBeGreaterThan(0)
  expect(await state(page), "the seat, the player, the count and the log stay").toEqual(was)
  expect(await page.evaluate(() => { const w = window as any; return [w.__q === w.__neural._landQ, w.__d === w.__neural._decision, !!w.__q] }), "the same question, open as before").toEqual([true, true, true])
  await press(page, "Gi"); expect(await cards(page), "there and back: the hand of before").toEqual(gi)
  await press(page, "No-gi"); expect(await cards(page)).toEqual(nogi)
  await close(page); expect(await state(page)).toEqual(was); expect(await rolls(page), "no new roll").toBe(0)
  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.pick(nogi[0])
  await expect.poll(async () => { await j.advance(200); return (await state(page)).log !== was.log && (await cards(page)).length }, { message: "the card lands, and there are cards", timeout: 45_000 }).toBeTruthy()
})

test("no-gi to gi at Mount: gi's cards come onto the table, and one of them is played", async ({ page }) => {
  const j = journey(page); await j.boot("/"); await seated(page, j, "nogi", "Mount Top")
  const nogi = await cards(page), was = await state(page); expect(nogi, "premise: no choke in no-gi").not.toContain(CHOKE)
  await openGeneral(page, j); await press(page, "Gi")
  const gi = await cards(page); expect(gi, "the choke is on the table").toContain(CHOKE); expect(await state(page)).toEqual(was)
  await press(page, "No-gi"); expect(await cards(page), "there and back").toEqual(nogi)
  await press(page, "Gi"); await close(page); expect(await rolls(page), "no new roll").toBe(0)
  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.pick(CHOKE)
  await expect.poll(async () => { await j.advance(200); return (await state(page)).at }, { message: "the choke is taken", timeout: 45_000 }).toBe(CHOKE)
  await expect.poll(async () => { await j.advance(200); return (await cards(page)).length }, { message: "and holds its cards", timeout: 45_000 }).toBeGreaterThan(0)
})

test("a guard no-gi does not have: pressed back before closing nothing has happened; closed in no-gi a new roll begins and says why", async ({ page }) => {
  const j = journey(page); await j.boot("/"); await seated(page, j, "gi", "Lasso Guard Top")
  const gi = await cards(page), was = await state(page)
  await openGeneral(page, j); await press(page, "No-gi"); expect(await cards(page), "the press alone leaves the cards").toEqual(gi)
  await press(page, "Gi"); await close(page); expect([await cards(page), await state(page), await rolls(page)], "back to gi and closed: nothing has happened").toEqual([gi, was, 0])
  await openGeneral(page, j); await press(page, "No-gi"); await close(page)
  expect(await rolls(page), "one new roll").toBe(1)
  const said = page.getByText("is gi-only — you are training no-gi"); await expect(said, "and it says why, on the screen").toBeVisible()
  await expect(page.getByText("Lasso Guard", { exact: false }).first()).toBeVisible()
  await page.evaluate(() => (window as any).__neural.setDeckOpen(false))
  await expect.poll(async () => { await j.advance(500); return (await cards(page)).length }, { message: "the new roll deals a hand", timeout: 45_000 }).toBeGreaterThan(0)
  const now = await state(page); expect(now.at, "in another place").not.toBe(was.at); expect(now.moves).toBe(0)
  expect(await page.evaluate(() => { const a = (window as any).__neural; return a.rsAllowsIdx(a.currentPos) }), "one that no-gi has").toBe(true)
})

// Settings closes with the step, but the seat is left by the step itself: no new roll begins on the way out (v1.430.14).
test("Back with Settings still open on such a guard: the page is there, and no roll was begun", async ({ page }) => {
  const j = journey(page); await j.boot("/"); await seated(page, j, "gi", "Lasso Guard Top")
  await page.evaluate(() => { const at = location.href; history.replaceState({}, "", "/Positions/Mount/Top"); history.pushState({}, "", at) })   // (an entry before this one, in the same document)
  await openGeneral(page, j); await press(page, "No-gi")
  await page.evaluate(() => { const w = window as any, a = w.__neural, was = a.track; w.__begun = 0; w.__app = a; a.track = function (name: string, ...x: any[]) { if (name === "neural_roll_started") w.__begun++; return was.call(a, name, ...x) } })
  await page.goBack(); await expect(page.locator('[data-reader][data-reader-ready="true"]')).toHaveAttribute("data-reader-path", "/Positions/Mount/Top", { timeout: 30_000 })
  await expect(page.locator("[data-settings-gi]"), "Settings went with the step").toBeHidden(); await j.advance(3000)
  expect(await page.evaluate(() => { const w = window as any; return { begun: w.__begun, same: w.__app === w.__neural, at: w.__neural.nodes[w.__neural.currentPos]?.t } }), "no roll begun on the way out").toEqual({ begun: 0, same: true, at: "Mount Top" })
  expect(await rolls(page), "and none refused").toBe(0)
})

test("a belt test on such a guard: closing Settings in no-gi leaves it exactly as New roll does, and nothing is written", async ({ page }) => {
  const j = journey(page); await j.boot("/", { initialState: whiteReady() }); await seated(page, j, "gi", "Mount Top")
  await page.waitForFunction(() => !!(window as any).__neural?.curriculum, null, { timeout: 30_000 })
  // the fixture is authored: no belt test starts on a place that needs the gi, so White's start is moved to one
  await page.evaluate(() => { const t = (window as any).__neural.curriculum.belts[0].test; t.startNodeId = "Positions/Spider-Guard"; t.startDeckKey = "Spider Guard|Bottom" })
  const written = () => page.evaluate(() => { const a = (window as any).__neural; a._flushSave()
    const kept = JSON.parse(localStorage.getItem("bjj-neural-owner:guest:progress") || "null")?.blob?.belts
    return { attempts: [a.belts?.attempts, kept?.attempts], won: [a.belts?.won, kept?.won], verdicts: a.beats.filter((b: any) => /^belt_test_(won|lost)$/.test(b.beat)).length, ladder: JSON.stringify(a.ladderState()) } })
  const begin = async (what: string) => {
    await page.evaluate(() => (window as any).__neural.startBeltTest("white"))
    await expect.poll(async () => { await j.advance(300); return (await cards(page)).length > 0 && (await state(page)).at }, { message: `${what}: the test's hand`, timeout: 45_000 }).toBe("Spider Guard Top")
    expect((await state(page)).test, `${what}: a belt test`).toBe(true)
  }
  const before = await written(); expect([before.attempts, before.won], "premise: two tests lost, none won, in the app and as stored").toEqual([[{ white: 2 }, { white: 2 }], [{}, {}]])
  await begin("New roll"); await page.evaluate(() => (window as any).__neural.resetRoll()); await j.advance(300)
  const byHand = { ...(await written()), test: (await state(page)).test }; expect(byHand, "New roll: the test is cancelled, nothing is written").toEqual({ ...before, test: false })
  await begin("the switch"); await openGeneral(page, j); await press(page, "No-gi"); expect((await state(page)).test, "the press alone leaves the test").toBe(true)
  await close(page); expect(await rolls(page), "a new roll").toBe(1)
  expect({ ...(await written()), test: (await state(page)).test }, "the same as New roll").toEqual(byHand)
})

test("a page being read that needs the gi: closing Settings in no-gi leaves the page and its board", async ({ page }) => {
  const j = journey(page); await page.addInitScript(() => localStorage.setItem("bjj_gi_mode", "gi")); await j.boot("/Positions/Lasso-Guard/Bottom")
  await expect.poll(async () => { await j.advance(300); return (await cards(page)).length }, { message: "premise: the page's board has its cards", timeout: 45_000 }).toBeGreaterThan(0)
  const was = await state(page), url = page.url(), gi = await cards(page); expect(was.at, "premise").toBe("Lasso Guard Top")
  for (const [how, shut] of [["Escape", close], ["a press beside the window", closeBeside]] as const) {
    await openGeneral(page, j); await press(page, "No-gi"); await shut(page); await j.advance(1500)
    expect(await rolls(page), `${how}: no new roll`).toBe(0); expect(page.url(), `${how}: the same address`).toBe(url); expect([(await state(page)).at, await cards(page)], how).toEqual([was.at, gi])
    await openGeneral(page, j); await press(page, "Gi"); await close(page)
  }
})

/** a point on the article's own words, clear of the game's parts and of every link */
const words = (page: Page) => page.evaluate(() => { const root = (window as any).__neural._reader.root as HTMLElement, b = root.getBoundingClientRect()
  for (let y = Math.min(b.bottom, innerHeight) - 12; y > b.top + 12; y -= 14) for (let x = b.left + 30; x < b.right - 30; x += 40) { const e = document.elementFromPoint(x, y); if (e?.closest("article") && root.contains(e) && !e.closest("a,button")) return { x, y } }
  return null })
async function openDrawer(page: Page, j: J) { await j.clickByMouse(".ng-logo", "the drawer's icon"); await expect.poll(() => page.evaluate(() => !!(window as any).__neural.deckShown)).toBe(true) }
/** the guard's hand, then No-gi in Settings, closed: the new roll has begun */
async function leave(page: Page, j: J) { await openGeneral(page, j); await press(page, "No-gi"); await close(page); expect(await rolls(page), "a new roll").toBe(1) }

for (const phone of [false, true]) test.describe(phone ? "a phone" : "a desktop", () => {
  test.use(phone ? { viewport: { width: 390, height: 631 }, hasTouch: true } : { viewport: { width: 1440, height: 900 } })
  test("reading had stopped the roll: the new roll's clock runs once the drawer is closed, and a hand is dealt", async ({ page }) => {
    const j = journey(page); await j.boot("/"); await seated(page, j, "gi", "Lasso Guard Top"); await j.readerLayoutSettled(); await j.advance(600)
    let at = await words(page)
    if (!at) { await page.evaluate(() => { const r = (window as any).__neural._reader.root; r.scrollTop = r.scrollHeight / 2 }); await j.readerLayoutSettled(); at = await words(page) }
    expect(at, "premise: words of the article on the screen").not.toBeNull()
    if (phone) await page.touchscreen.tap(at!.x, at!.y); else { await page.mouse.move(at!.x, at!.y); await page.mouse.wheel(0, 120) }
    await expect.poll(() => page.evaluate(() => (window as any).__neural.paused), { message: "premise: the article stops the roll" }).toBe(true)
    await openDrawer(page, j); await leave(page, j)
    await j.clickByMouse(".ng-explorer-close", "the drawer's close"); await expect.poll(() => page.evaluate(() => !!(window as any).__neural.deckShown)).toBe(false)
    await expect.poll(async () => { await j.advance(500); return (await cards(page)).length }, { message: "the new roll deals a hand", timeout: 45_000 }).toBeGreaterThan(0)
    expect(await page.evaluate(() => (window as any).__neural.paused), "and its clock runs").toBe(false)
  })
})

test("a practice open in the drawer: the new roll leaves it on its card, and it goes on", async ({ page }) => {
  const j = journey(page); await j.boot("/"); await j.answerMode("classic"); await seated(page, j, "gi", "Lasso Guard Top"); await openDrawer(page, j)
  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Master the game")
  const card = page.locator("[data-master-ask] :is([data-mini-deck],[data-cloze])").locator("visible=true").first(); await expect(card, "premise: a practice card is up").toBeVisible({ timeout: 45_000 }); await j.planSettled()
  const was = await card.innerText(); await page.evaluate(() => { const w = window as any; w.__practice = w.__neural._session }); await leave(page, j); await j.advance(300)
  // the practice itself, first: the card of one that has ended stays drawn for a moment, and a look at the card alone met it there
  expect(await page.evaluate(() => { const w = window as any; return !!w.__practice && w.__neural._session === w.__practice }), "the practice is still open").toBe(true)
  await expect(card, "on the same card").toHaveText(was, { useInnerText: true })
  await page.locator("[data-master-bar] :is([data-mini-reveal],[data-cz-show])").locator("visible=true").first().click()
  await expect(page.locator("[data-master-bar] :is([data-mini-got],[data-cz-hide])").locator("visible=true").first(), "Show shows its answer").toBeVisible()
})

test("a unit's quiz open in the drawer: the new roll leaves it on its question, and the answer brings the next", async ({ page }) => {
  const white = JSON.parse(readFileSync(resolve(__dirname, "../../source/public/static/neural/curriculum.json"), "utf8")).belts[0], unit = white.units[0], j = journey(page)
  await j.boot("/", { initialState: { ...whiteReady(), units: {} } }); await seated(page, j, "gi", "Lasso Guard Top")
  await j.openCorridor(); await page.locator(`[data-checkpoint="${white.id}/${unit.id}"]`).first().click(); await j.advance(400)
  const quiz = () => page.evaluate(() => { const a = (window as any).__neural, q = a._checkpoint; return q ? { i: q.i, of: q.picks.length, card: a._posKey } : null })
  await expect(page.locator(".ng-drill [data-mc-opt]").first(), "premise: a quiz question is up").toBeVisible(); const was = await quiz(); expect(was, "premise").toMatchObject({ i: 0 })
  await leave(page, j); await j.advance(300); expect(await quiz(), "the quiz is where it was").toEqual(was)
  await page.locator(".ng-drill [data-mc-opt]").nth(await page.evaluate(() => (window as any).__neural._mc.correct)).click(); await j.advance(900)
  expect(await quiz(), "the answer brings its second question").toMatchObject({ i: 1, of: was!.of }); await expect(page.locator(".ng-drill [data-mc-opt]").first()).toBeVisible()
})

test("a page kept at such a guard, then played: Practice opened next stays open, and the roll goes on", async ({ page }) => {
  const j = journey(page); await page.addInitScript(() => localStorage.setItem("bjj_gi_mode", "gi")); await j.boot("/Positions/Lasso-Guard/Bottom")
  await expect.poll(async () => { await j.advance(300); return (await cards(page)).length }, { message: "premise: the page's board has its cards", timeout: 45_000 }).toBeGreaterThan(0); await j.readerLayoutSettled()
  await openGeneral(page, j); await press(page, "No-gi"); await close(page); expect(await rolls(page), "premise: the page is kept").toBe(0)
  if (await page.evaluate(() => !!(window as any).__neural.deckShown)) await j.clickByMouse(".ng-explorer-close", "the drawer's close")
  await j.openQuestion()
  const q = await j.landQuestion(); expect(q, "premise: the page asks a question").not.toBeNull(); await j.pressAnswer(`[data-land-mc-opt="${q!.correct}"]`, "its right answer")
  await expect.poll(() => page.evaluate(() => (window as any).__neural._played), { message: "premise: the answer starts the roll" }).toBe(true)
  const was = await state(page); await openDrawer(page, j); await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Master the game")
  await expect(page.locator("[data-master-ask] :is([data-mini-deck],[data-cloze])").locator("visible=true").first(), "Practice is open").toBeVisible({ timeout: 45_000 })
  expect(await rolls(page), "no new roll").toBe(0); expect((await state(page)).at, "the same place").toBe(was.at)
})

/** the escapes on the table: each name with its win chance and its own chance, as printed */
const escapes = (page: Page) => page.evaluate(() => [...document.querySelectorAll('[data-choice-group="you"] .ng-choice-card')].map((c) => [".ngchoice-title", "[data-choice-win]", ".ngodds"].map((s) => (c.querySelector(s)?.textContent || "").trim()).join(" ")))
test("caught in a finish at the switch: the escapes stay where they lie and show the new ruleset's numbers, and those of the next answer too", async ({ page }) => {
  const j = journey(page), FINISH = "Heel Hook from Kneebar Control"; await j.boot("/"); await seated(page, j, "gi", "Mount Top")
  const deal = async () => { await page.evaluate((t) => { const a = (window as any).__neural, n = a.nodes.find((n: any) => n.ty === "submissions" && n.rep && n.t === t); a.playerRole = n.fromRole === "top" ? "bottom" : "top"; a.enterDefense(n.idx) }, FINISH)
    await expect.poll(async () => (await escapes(page)).filter((c) => /\d+ \d+$/.test(c)).length, { message: "premise: the escapes, with their numbers" }).toBeGreaterThan(1); await handNumbersIn(page, "premise: the escapes' win chances"); return escapes(page) }
  const names = (list: string[]) => list.map((c) => c.replace(/( [\d<>—]+){2}$/, "")), sorted = (list: string[]) => [...list].sort()
  const gi = await deal()
  await openGeneral(page, j); await press(page, "No-gi"); await close(page)
  await expect.poll(async () => (await escapes(page)).join(), { message: "the switch: the numbers follow the ruleset" }).not.toBe(gi.join())
  // until the new sum is in, the old win chances stay up beside the new escape chances, marked as being updated
  await handNumbersIn(page, "the switch: the new ruleset's win chances are in")
  const switched = await escapes(page); expect(names(switched), "and no card has moved").toEqual(names(gi))
  // the truth to hold them against: the same finish dealt in no-gi, in the same roll
  expect(sorted(switched), "what the same finish shows when it is dealt in no-gi").toEqual(sorted(await deal()))
  await openGeneral(page, j); await press(page, "Gi"); await close(page); await openGeneral(page, j); await press(page, "No-gi"); await close(page); await handNumbersIn(page, "there and back: the win chances are in")
  const before = await escapes(page)
  await page.evaluate(() => { const a = (window as any).__neural; a.prep = { ...(a.prep || {}), [a._panicKey]: 12 }; a._bumpStageVer(); a._publishKnowledge("answer") })
  await expect.poll(async () => (await escapes(page)).join(), { message: "an answer after the switch: the numbers follow it" }).not.toBe(before.join()); await handNumbersIn(page, "the answer's win chances are in")
  const answered = await escapes(page); expect(sorted(answered), "what the same finish shows when it is dealt after that answer").toEqual(sorted(await deal()))
})

test("a film over the hand: the cards dealt again under it cannot be pressed, and can when it ends", async ({ page }) => {
  const j = journey(page); await j.boot("/"); await seated(page, j, "gi", "Mount Top"); const first = await state(page)
  await j.rig("resolve", [0.99]); await j.pick((await cards(page))[0])
  await expect.poll(async () => { await j.advance(300); const n = (await cards(page)).length; return n > 0 && (await state(page)).log !== first.log && page.evaluate(() => { const a = (window as any).__neural; return a.rollLog.length > 1 && a.rsAllowsIdx(a.currentPos) }) }, { message: "premise: a second hand", timeout: 45_000 }).toBe(true)
  await openDrawer(page, j); expect(await page.evaluate(() => { const a = (window as any).__neural; return !!a.startReplay({ ts: 1, log: a.rollLog.slice(), outcome: null }) }), "premise: the film plays").toBe(true); await j.advance(100)
  const tray = () => page.evaluate(() => { const a = (window as any).__neural; return [!!a._replay, getComputedStyle(a.optionsRef.current).pointerEvents] })
  expect(await tray(), "premise: under a film no card can be pressed").toEqual([true, "none"])
  await openGeneral(page, j); await press(page, "No-gi"); expect(await tray(), "nor after the switch").toEqual([true, "none"]); await close(page); expect(await tray()).toEqual([true, "none"])
  await page.evaluate(() => (window as any).__neural.stopReplay("test")); expect((await tray())[1], "the film over: the cards can be pressed").toBe("auto")
})
