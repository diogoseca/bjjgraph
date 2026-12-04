import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** YOU AND YOUR BELT (v1.359.0; the owner's design lab "medal", 3-4 Dec 2026: #10, #11, #13, #26, #29, #30, #34, #37, #44, #46, #89).
 *
 * What a player sees and what a press does, on the served build at 1440x900 by mouse:
 *   1. THE PLAYER OPENS THE SIDEBAR: the belted avatar in the map's bottom-left corner sits on the very spot of the drawer
 *      foot's own avatar, and a press on it opens the drawer on its list; the play above it sits at the foot's play's height.
 *   2. THE PLAY OPENS MASTER THE GAME: a press on the map's play opens today's session in the drawer.
 *   3. THE SLAB SAYS A REAL PRACTICE COUNT: a card answered and graded in Master the game, by presses, moves the goal slab's
 *      "n of 20" by one, read against `practiceToday()`; while practising the slab says "today's goal" and, once the number
 *      is in, the days to the next step at the player's own pace, cross-checked against Master the game's own belt row.
 *   4. THE BELT FOLLOWS REAL STATE: a record held at blue with two stripes, and one held at black, loaded through the app's
 *      own progress load (`initialState`, the guest blob), dress both avatars alike: the colour, white tape on the earned
 *      slots and a ghost on the rest, and on black no slots and the number (the unit's, for the same record) on a red tag
 *      inside the 48 px box.
 * The pure half (the knot's contract, what an avatar wears, the next step, the pace) is tests/belt_avatar.test.mjs.
 *
 * Red-proof (each applied to the source, rebuilt, this file run, restored; all five RED at the test named, 4 Dec 2026, on a
 * build where this file is green; recorded in the archive entry, v1.359.0):
 *   E1 the player's press handler emptied (`_mapPlayer`)              → "the player opens the sidebar"
 *   E2 the play's press guard dropped (§6.1: the press reaches the map) → "the play opens Master the game"
 *   E3 the map avatar's top token off by 4 px (helmet.html)            → "on the very spot of the foot's avatar"
 *   E4 `_paintGoal` counts `this.cardsToday` (the day's first credits)  → "the slab says a real practice count"
 *   E5 `_paintYou` skips the map's avatar                              → "both avatars wear it"
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")

async function bootRecord(page: Page, lvl: number | null) {
  const { ratingFixture, ratingApp } = await import("../../tests/_rating_fixture.mjs")
  const fx = ratingFixture(SERVED)
  const a = ratingApp(SERVED, "gi")
  a.srs = fx.blob.srs; a.stage = fx.blob.stage; a.moves = fx.blob.moves; a._epochDay = () => fx.day
  const want = a.rating()
  expect([want.status, want.final], "the unit's construction reads the record").toEqual(["ok", true])
  const blob = JSON.parse(JSON.stringify(fx.blob))
  if (lvl != null) blob.belts = { won: {}, lvl: { n: lvl, t: 1 } }
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page)
  await j.boot("/", { initialState: blob })
  await expect.poll(() => page.evaluate(() => {
    const x = (window as W).__neural
    return !!(x && x.nodes && x.nodes.length && x.flashcards && x.flashcards.decks && x.curriculum && x.belts && x.belts.lvl && x._progressLoaded)
  }), { timeout: 60_000, message: "graph, decks, curriculum and the belt sync in" }).toBe(true)
  return { j, number: String(Math.floor(want.points)) }
}

/** both avatars, as painted and as drawn: the belt, the stripes' fills, the tag */
const avatars = (page: Page) => page.evaluate(() => [".ngAcctChip .ng-you-av", "[data-map-player] .ng-you-av"].map((sel) => {
  const el = document.querySelector(sel) as HTMLElement, fill = (s: string) => { const r = el.querySelector(s); return r ? getComputedStyle(r).fill : null }
  const slv = el.querySelector(".slv"), tag = el.querySelector("[data-belt-tag]") as HTMLElement, tr = tag.getBoundingClientRect(), box = el.getBoundingClientRect()
  return { belt: el.getAttribute("data-belt"), stripes: el.getAttribute("data-stripes"), state: el.getAttribute("data-belt-state"), number: el.getAttribute("data-belt-number"),
    cl: fill(".cl"), bar: slv ? getComputedStyle(slv).fill : null, slots: [".sp1", ".sp2", ".sp3", ".sp4"].map((s) => { const r = el.querySelector(s); return r ? (getComputedStyle(r).display === "none" ? "none" : getComputedStyle(r).fill) : null }),
    tag: getComputedStyle(tag).display === "none" ? null : { text: tag.textContent, size: getComputedStyle(tag).fontSize, nums: getComputedStyle(tag).fontVariantNumeric, bg: getComputedStyle(tag).backgroundColor,
      inside: tr.left >= box.left - 0.5 && tr.right <= box.left + 48.5 } }
}))
const TAPE = "rgb(241, 237, 226)", GHOST = "rgba(241, 237, 226, 0.1)"

test("the player opens the sidebar: on the foot avatar's very spot, and its press opens the drawer", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural?._progressLoaded)
  await expect(page.locator("[data-map-player]"), "the player holds the map's corner").toBeVisible()
  const shut = await page.evaluate(() => {
    const r = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return [b.left, b.top, b.width, b.height] }
    return { disc: r("[data-map-player] .ng-badge-av"), play: r("[data-map-play]"), seat: (window as W).__neural.mapYouSeat() }
  })
  expect(shut.seat && shut.seat.shown, "its seat is named and shown (mapYouSeat)").toBe(true)
  await j.clickByMouse("[data-map-player]", "the player on the map")
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "the press opens the drawer" }).toBe(true)
  await expect(page.locator(".ng-learning-list"), "on its list").toBeVisible()
  await expect(page.locator("[data-map-you]"), "the map's player steps back while the drawer holds the corner").toBeHidden()
  const open = await page.evaluate(() => {
    const r = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return [b.left, b.top, b.width, b.height] }
    return { disc: r(".ngAcctChip .ng-badge-av"), play: r("[data-goal-slab] .ng-goal-play") }
  })
  expect(open.disc, "on the very spot of the foot's avatar (#13)").toEqual(shut.disc)
  expect(shut.play[0] + shut.play[2] / 2, "the map's play is centred over the avatar").toBe(shut.disc[0] + shut.disc[2] / 2)
  expect(shut.play[1] + shut.play[3] / 2, "at the height of the foot's play (#30)").toBe(open.play[1] + open.play[3] / 2)
})

test("the play opens Master the game, and the slab says a real practice count", async ({ page }) => {
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural?.curriculum && !!(window as W).__neural._progressLoaded)
  await j.knowsPlanMoves()
  const before = await page.evaluate(() => Object.assign({ credits: (window as W).__neural.cardsToday || 0 }, (window as W).__neural.practiceToday()))
  await j.clickByMouse("[data-map-play]", "the play on the map")
  await expect(page.locator("[data-practice-page]"), "the press opens Master the game").toHaveCount(1)
  await expect(page.locator(".ng-drawer-brand")).toHaveText("‹ Master the game")
  await expect(page.locator("[data-goal-slab]"), "the slab knows it is practising (#44)").toHaveAttribute("data-practicing", "")
  expect(await page.evaluate(() => (window as W).__neural.practiceOpen()), "practiceOpen() says so too").toBe(true)
  await expect(page.locator("[data-goal-line]")).toHaveText(new RegExp("^" + before.done + " of " + before.goal + " today's goal"))
  // the drill foot's own colour (#46)
  expect(await page.locator("[data-goal-slab] button").evaluate((e) => getComputedStyle(e).backgroundImage)).toContain("rgba(15, 17, 30, 0.55)")
  // ONE CARD, answered and graded by presses: a MISS, which today's goal counts (mistakes included) and the day's first-credit
  // counter (`cardsToday`, the count the old badge line read) does not, so the slab can only be right by reading the goal's own
  await j.startMaster()
  await expect(page.locator("[data-master-bar] [data-mini-reveal]:visible")).toHaveCount(1, { timeout: 10_000 })
  await j.clickByMouse("[data-master-bar] [data-mini-reveal]", "reveal")
  await j.clickByMouse("[data-master-bar] [data-mini-again]", "grade it missed")
  await expect.poll(() => page.evaluate(() => (window as W).__neural.practiceToday().done), { message: "premise: the miss counts today" }).toBe(before.done + 1)
  expect(await page.evaluate(() => (window as W).__neural.cardsToday || 0), "premise: a miss is no first credit").toBe(before.credits)
  await expect(page.locator("[data-goal-line]"), "the slab moves with it").toHaveText(new RegExp("^" + (before.done + 1) + " of " + before.goal + " today's goal"))
  const fit = await page.locator("[data-goal-line]").evaluate((e) => ({ over: e.scrollWidth > e.clientWidth + 1, size: parseFloat(getComputedStyle(e).fontSize) }))
  expect(fit.over || fit.size < 10.5, "the line never cuts, and never steps below 10.5 px").toBe(false)
  // back to the list: the slab's own words again, with the same count
  await j.clickByMouse(".ng-drawer-brand", "back to the drawer's list")
  await expect(page.locator("[data-goal-slab]")).not.toHaveAttribute("data-practicing", "")
  await expect(page.locator("[data-goal-line]")).toHaveText((before.done + 1) + " of " + before.goal + " · reach today's goal")
})

test("with a number, practising: the days to the next step at his own pace, against Master the game's own belt row", async ({ page }) => {
  const { j } = await bootRecord(page, null)
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ngAcctChip .ng-you-av"), "the number lands on the avatar").toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await j.clickByMouse('[data-goal-slab] [data-b="due"]', "the goal slab")
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await j.masterList()
  const row = page.locator("[data-master-top] [data-belt-row]")
  await expect(row).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  const got = await page.evaluate(() => {
    const a = (window as W).__neural, r = a._beltReading
    const first = (document.querySelector("[data-master-top] [data-belt-line] > div") as HTMLElement).innerText.replace(/ /g, " ").trim()
    return { first, points: r.points, items: r.counts.weighted, goal: a.practiceGoal(), done: a.practiceToday().done, days: a._days || {}, line: (document.querySelector("[data-goal-line]") as HTMLElement).textContent,
      tip: (document.querySelector("[data-goal-line]") as HTMLElement).title }
  })
  // the row's own words: "<n> to your <k> stripe · …" or "<n> to <belt>"
  const m = /^(\d+) to (?:your )?(1st stripe|2nd stripe|3rd stripe|4th stripe|blue|purple|brown|black)\b/.exec(got.first)
  expect(m, "the row names its next step: " + got.first).not.toBeNull()
  // the pace, computed here from what the page holds: his worth per item, times the goal (this record has no completed day
  // in the window, so the fallback) — never the lab's assumed 20 points a day
  const today = new Date(), completed = Object.entries(got.days).filter(([k, n]) => (n as number) > 0 && k < `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`)
  expect(completed, "premise: the record has no completed day counted").toEqual([])
  const perDay = got.goal * (got.points - 1000) / got.items, d = Math.max(1, Math.ceil(Number(m![1]) / perDay))
  expect(got.line).toBe(`${got.done} of ${got.goal} today's goal · ${d} ${d === 1 ? "day" : "days"} to ${m![2]}`)
  expect(got.tip, "the points behind the days, on the line (#42)").toBe(`${m![1]} points to ${m![2]}`)
})

test("the belt follows real state: blue with two stripes on both avatars, from a record loaded as the app loads one", async ({ page }) => {
  await bootRecord(page, 7)
  const [foot, map] = await avatars(page)
  expect(foot, "both avatars wear it").toEqual(map)
  expect([foot.belt, foot.stripes, foot.cl], "blue, two stripes, in the belt row's colour").toEqual(["blue", "2", "rgb(44, 82, 153)"])
  expect(foot.slots, "white tape on the earned slots, a ghost on the rest").toEqual([TAPE, TAPE, GHOST, GHOST])
  expect([foot.bar, foot.tag], "a black rank bar, no tag").toEqual(["rgb(20, 20, 24)", null])
})

test("the belt follows real state: black wears no stripes, and its number on the red tag inside the avatar", async ({ page }) => {
  const { j, number } = await bootRecord(page, 20)
  // the number is read where it always is, when the drawer opens (never on the boot path)
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  const [foot, map] = await avatars(page)
  expect(foot, "both avatars wear it").toEqual(map)
  expect([foot.belt, foot.stripes, foot.number], "black, no stripes, the unit's number for the same record").toEqual(["black", "0", number])
  expect(foot.slots, "no slots on black").toEqual(["none", "none", "none", "none"])
  expect(foot.bar, "the red bar").toBe("rgb(179, 38, 45)")
  expect(foot.tag, "the number on a red tag, 8.5 px tabular figures, inside the 48 px box (#37)").toEqual({ text: number, size: "8.5px", nums: "tabular-nums", bg: "rgb(184, 40, 47)", inside: true })
})
