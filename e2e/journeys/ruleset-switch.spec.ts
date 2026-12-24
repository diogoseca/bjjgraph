import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * THE RULESET SWITCHED IN SETTINGS WITH A HAND ON THE TABLE (v1.424.13), each press as a player makes it: the cog, the General
 * group, Gi or No-gi, Escape. The cards are dealt again for the same seat and the same player; the question on the card, the
 * place, the count and the log stay. A place no-gi does not have keeps its cards until Settings is closed, then a new roll begins
 * and says why; a belt test in that roll is left as New roll leaves it, with nothing written; a page being read stays.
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
  await j.openSettings(undefined, "Settings, from the cog")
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
