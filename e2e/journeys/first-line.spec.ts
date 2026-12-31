import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

// THE LINE ABOVE THE CARDS (v1.434.0): startHere in neural/src/reader.src.js says for whom and where, `paintChoiceValues` the badge's word.
//   1. a new device on a page: the words, the badge, one line that moves nothing, and gone for good with the first press   2. a place's side, and
//   a page without one   3. whoever has played, here or in an account on this device, has the page as it was   4. not in a roll, a live catch or a
//   story   5. a low window, whose question stands under the moves, has it too
// `keepTutorial` is a device that has played nothing: every other journey boots one that has.
// Mutants: the rows `first-line-*` of tests/artifacts/neural_app_mutants.mjs.
type W = any
const PLACE = "/Positions/Half-Guard/Bottom", READY = '[data-reader][data-reader-ready="true"]', LINE = ".ng-start-line"
const PHONE = { size: { width: 390, height: 631 }, touch: true, verb: "Tap" }, PC = { size: { width: 1440, height: 900 }, touch: false, verb: "Click" }

type Opts = { path?: string; keep?: boolean; played?: boolean; store?: Record<string, string>; ready?: boolean }
async function open(page: Page, { path = PLACE, keep = false, played = false, store = {}, ready = true }: Opts = {}) {
  const j = journey(page)
  await j.boot(path, { keepTutorial: !played, preserveStorage: keep, ...(Object.keys(store).length ? { beforeNavigate: async () => { await page.addInitScript((s) => { for (const k in s) localStorage.setItem(k, s[k]) }, store) } } : {}) })
  if (ready) { await expect(page.locator(READY)).toBeVisible(); await expect(page.locator("#reader-hand-body [data-tech]").first()).toBeVisible(); await j.advance(3000); await j.readerLayoutSettled() }
  return j
}
/** where everything of the first screen stands, and what the row says */
const look = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, row = a.optionsRef.current as HTMLElement, q = (s: string) => document.querySelector(s)
  const box = (e: Element | null) => { if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === "hidden") return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 2) / 2) }
  const title = row.querySelector('[data-choice-group="you"] > div')!, range = document.createRange(); range.selectNodeContents(title.firstChild!)
  return { band: box(a._reader.game)![1] + a._reader.root.scrollTop + a._readerBand().height, row: box(row)!, title: [range.getBoundingClientRect().left, range.getBoundingClientRect().top], cards: [...row.querySelectorAll("[data-tech]")].slice(0, 4).map(box), film: box(q(".ng-reader-media-home")), card: box(a._landEl),
    tiles: [...a._reader.body.children].slice(0, 4).map(box), scroll: a._reader.root.scrollHeight,
    badges: [...row.querySelectorAll("[data-choice-recommended]")].map((b) => b.textContent).filter(Boolean), says: [...row.querySelectorAll("[data-choice-execute]")].map((b) => (b.getAttribute("aria-label") || "").match(/Suggested|Start here/g) || []).flat(), line: q(".ng-start-line")?.textContent ?? null }
})
const without = (s: any) => { const { line, badges, says, ...rest } = s; return rest }
const press = async (page: Page, touch: boolean) => { const b = page.locator('#reader-hand-body [data-tech] [data-choice-execute]').first(); await (touch ? b.tap() : b.click()) }

for (const { size, touch, verb } of [PHONE, PC]) test.describe(`${size.width}x${size.height}`, () => {
  test.use({ viewport: size, hasTouch: touch, isMobile: touch })

  test("a new device reads one line and Start here, nothing on the page moves for them, and the first press ends both for good", async ({ page }) => {
    const j = await open(page), s = await look(page), line = page.locator(LINE)
    expect(s.line, "the words").toBe(`You are on the bottom. ${verb} a move to play it.`); await expect(line).toBeVisible()
    expect(s.badges, "one badge, its new word").toEqual(["Start here"]); expect(s.says, "...and the card's own name says it, once").toEqual(["Start here"])
    const at = await line.evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height } })
    expect(at.h, "one line of text").toBeLessThan(30); expect(at.t, "under the map's share").toBeGreaterThanOrEqual(s.band - 1); expect(at.b, "over the row's title").toBeLessThanOrEqual(s.title[1]); expect(at.r, "inside the screen").toBeLessThanOrEqual(size.width - 8)
    expect(Math.abs(at.l - s.title[0]), "it begins where the title does").toBeLessThanOrEqual(1); expect(s.cards[0]![3], "the cards are on the first screen").toBeLessThanOrEqual(size.height)
    expect(await line.evaluate((e) => [e.closest("[aria-live],[role=status],[role=alert]"), e.contains(document.activeElement), (e as HTMLElement).tabIndex >= 0]), "no live region, and no focus").toEqual([null, false, false])
    await press(page, touch); await j.advance(400); await expect(line, "gone with the press").toHaveCount(0)
    await page.evaluate(() => (window as W).__neural._flushSave()); await open(page, { keep: true }); const again = await look(page)
    expect([again.line, again.badges], "the next visit is today's page").toEqual([null, ["Suggested"]])
    // last, for it marks the device as one that has played everything
    await open(page, { played: true }); const today = await look(page)
    expect([today.line, today.badges], "premise: somebody who has played has neither").toEqual([null, ["Suggested"]]); expect(without(s), "everything stands where it stands for them").toEqual(without(today))
  })

  test("from the press to the next hand no frame has the line over an empty row, and the new hand comes without it", async ({ page }) => {
    const j = await open(page); await page.evaluate(() => { const a = (window as W).__neural; a.rig("resolve", [0.999]); a.rig("outcome", [0]) })
    await page.evaluate(() => {
      const w = window as W, S: any[] = w.__S = []
      const look = () => { const n = document.querySelectorAll(".ng-optionrow [data-tech]").length, l = document.querySelector(".ng-start-line")?.getBoundingClientRect(), s = { n, line: l ? Math.round(l.top) : null, badges: [...document.querySelectorAll("[data-choice-recommended]")].map((b) => b.textContent).filter(Boolean).join() }; if (JSON.stringify(s) !== JSON.stringify(S.at(-1))) S.push(s); requestAnimationFrame(look) }
      requestAnimationFrame(look)
    })
    await page.waitForTimeout(100); await press(page, touch)
    await expect.poll(async () => { await j.advance(40); return page.evaluate(() => { const S = (window as W).__S, e = S.findIndex((s: W) => !s.n); return e > 0 && S.slice(e).some((s: W) => s.n && s.badges) }) }, { message: "premise: the hand goes and the next one comes", timeout: 20_000, intervals: [20] }).toBe(true)
    const S: { n: number; line: number | null; badges: string }[] = await page.evaluate(() => (window as W).__S), gone = S.findIndex((s) => !s.n)
    expect(S[0], "premise: the line stood over the first hand").toMatchObject({ badges: "Start here" }); expect(new Set(S.slice(0, gone).map((s) => s.line)).size, "it does not move while it stands").toBe(1)
    expect(S.slice(gone).filter((s) => s.line != null || /Start/.test(s.badges)), "no line and no Start here once the cards are gone").toEqual([])
  })

  test("a page without a side says what a press does, and no more", async ({ page }) => {
    for (const [path, words] of [["/Positions/Mount/Top", "You are on top. "], ["/Transitions/Scissor-Sweep", "You are on the bottom. "], ["/Submissions/Armbar", ""], ["/Positions/Standing-Position", ""]] as const) {
      await open(page, { path }); expect((await look(page)).line, path).toBe(`${words}${verb} a move to play it.`)
      const r = await page.locator(LINE).boundingBox(); expect(r!.height, path + ": one line").toBeLessThan(30); expect(r!.x + r!.width).toBeLessThanOrEqual(size.width - 8)
    }
  })
})

// 360x572 and 375x553 since v1.439.0: a place is framed for itself now, down to the end of the map's share, and the line's second row reaches 18 px over that end. It lay over
// the word of the place's side by 8 px. The framing knows of the line before it stands (first-line.src.js), so nothing moves when it comes, nor when it goes
for (const [width, height] of [[360, 640], [320, 568], [360, 572], [375, 553]]) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height }, hasTouch: true, isMobile: true })
  test("a narrow phone: two lines at most, clear of the place's name, of the row's title and of the cards", async ({ page }) => {
    const j = await open(page), s = await look(page), r = (await page.locator(LINE).boundingBox())!
    expect(r.height, "two lines at most").toBeLessThan(50); expect(r.x + r.width, "inside the screen").toBeLessThanOrEqual(width); expect(s.title[1] - r.y - r.height, "over the row's title").toBeGreaterThanOrEqual(0)
    const name = await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], y = (a._LY(n) - a.cam.cy) * a.W / a.cam.vw + a.H / 2; return a.canvas.getBoundingClientRect().top + y })
    const stands = () => page.evaluate(() => { const a = (window as W).__neural, t = a.canvas.getBoundingClientRect().top, q = (a._lastNameBoxes || []).find((b: W) => b.w === "position"); return { name: q ? [q.t + t, q.b + t] : null, cam: [a.cam.cx, a.cam.cy, a.cam.vw] } }), was = await stands()
    expect(was.name, "premise: the place's name is written").not.toBeNull(); expect(was.name![1], "the place's whole name, its side's word too, ends above the line").toBeLessThanOrEqual(r.y)
    expect(r.y - name, "under the place itself, and its name's two rows").toBeGreaterThan(30); expect(s.cards[0]![3], "the cards are on the first screen").toBeLessThanOrEqual(height)
    // whoever has played has no line: on the same page the map stays as it stands when it goes
    await page.evaluate(() => { const a = (window as W).__neural; a.tut = { ...a.tut, done: { ...a.tut?.done, commit: 1 } }; a._reader.layoutNow() }); await expect(page.locator(LINE), "premise: the line is gone").toHaveCount(0)
    await j.advance(3000); expect((await stands()).cam, "the map does not move when the line goes").toEqual(was.cam)
    console.log("NARROW", JSON.stringify({ width, line: r, title: s.title, node: name, cards: s.cards[0] }))
  })
})

for (const [width, height] of [[844, 390], [1280, 480]]) test.describe(`${width}x${height}`, () => {
  test.use({ viewport: { width, height } })
  test("a low window has it over the same row", async ({ page }) => {
    await open(page); const s = await look(page), r = (await page.locator(LINE).boundingBox())!; expect(s.badges).toEqual(["Start here"]); expect(r.height, "one line").toBeLessThan(30)
    expect(r.y, "under the map's share").toBeGreaterThanOrEqual(s.band - 1); expect(s.title[1] - r.y - r.height, "over the row's title").toBeGreaterThanOrEqual(0)
  })
})

test.describe("who does not get it", () => {
  test.use({ viewport: PC.size })

  test("a move played from a submission's page counts as one", async ({ page }) => {
    const j = await open(page, { path: "/Submissions/Armbar" }); await expect(page.locator(LINE)).toHaveCount(1); await press(page, false); await j.advance(400)
    await page.evaluate(() => (window as W).__neural._flushSave()); expect(await page.evaluate(() => Object.keys((window as W).__neural.flow || {}).length), "premise: the exchange ledger knows nothing of it").toBe(0)
    await open(page, { keep: true }); expect((await look(page)).line, "the next visit has no line").toBeNull()
  })

  test("a device that holds an account's progress has played", async ({ page }) => {
    await open(page, { store: { "bjj-neural-owner:account:x:progress": "{}" } }); const s = await look(page); expect([s.line, s.badges], "the page as it was").toEqual([null, ["Suggested"]])
  })

  test("not in a roll, and not in the one the front page begins", async ({ page }) => {
    const j = await open(page, { path: "/", ready: false }); await j.land("Mount Top"); await j.advance(3000)
    await expect(page.locator(".ng-optionrow [data-tech]").first(), "premise: a hand stands").toBeVisible(); await expect(page.locator(LINE), "the front page's roll has no line").toHaveCount(0)
    expect(await page.locator("[data-choice-recommended]").allTextContents()).not.toContain("Start here")
  })

  test("a roll begun from the page is a roll: today's hand", async ({ page }) => {
    const j = await open(page); await expect(page.locator(LINE)).toHaveCount(1)
    await page.evaluate(() => { const a = (window as W).__neural; a.playFrom(a.nodes.findIndex((n: W) => n.ty === "positions" && n.t === "Mount Top"), "top") }); await j.advance(6000);   // (Start roll, in the drawer)
    await j.readerLayoutSettled()
    await expect(page.locator(".ng-optionrow [data-tech]").first(), "premise: a hand stands").toBeVisible(); expect(await page.evaluate(() => (window as W).__neural.rollLog.length), "premise: nothing has been played in it").toBe(1)
    await expect(page.locator(LINE)).toHaveCount(0); expect(await page.locator("[data-choice-recommended]").allTextContents()).not.toContain("Start here")
  })

  test("not in a live catch", async ({ page }) => {
    const j = await open(page); await j.hydrateAll()
    await page.evaluate(() => { const a = (window as W).__neural; a.aiSkill = 0.13; a.maxMoves = 11; for (const [tag, v] of Object.entries({ resolve: [0.999], outcome: [0], "opp-finish": [0], "opp-sub-pick": [0.75], "opp-pick": [0], escape: [0] })) a.rig(tag, v) })
    await j.pick("Half Guard to Back Take"); await j.advanceUntil("caught", 40_000); await j.advance(1500); expect(await page.evaluate(() => { const a = (window as W).__neural; a.tut = { done: {} }; a._rollActed = false; a.rollLog = a.rollLog.slice(-1); a._readerIntent = true; a._reader.layoutNow(); return !!a._defensePressure }), "premise: a live catch, on a page asked for by somebody who has played nothing").toBe(true)
    await expect(page.locator("#reader-hand-body [data-tech]").first()).toBeVisible(); await expect(page.locator(LINE), "a live catch has no line").toHaveCount(0)
  })

  test("not in a study: with the opponent Off no move is counted, so it would never end", async ({ page }) => {
    await open(page); await expect(page.locator(LINE)).toHaveCount(1); await page.evaluate(() => { const a = (window as W).__neural; a.set("difficulty", "off"); a._flushSave() })
    await open(page, { keep: true }); expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a._studyRoll, !!a.tut?.done?.commit, a._readerIntent] }), "premise: a study, on a page asked for, by somebody who has played nothing").toEqual([true, false, true])
    expect((await look(page)).line, "a study has no line").toBeNull()
  })

  for (const group of ["watch", "pick"]) test(`not in a story: ${group}`, async ({ page }) => {
    await open(page, { path: `${PLACE}?onboarding=${group}`, ready: false }); await page.evaluate(() => { setInterval(() => { const a = (window as W).__neural; if (a?.nodes?.length && !a.__ngDestroyed) a.advance(50) }, 50) })
    const offer = page.locator("[data-intro-offer] button"); await expect(offer, "premise: the story is offered").toBeVisible({ timeout: 30_000 }); await expect(page.locator(LINE), "the page itself has the line").toHaveCount(1); await offer.click()
    await expect(page.locator("#ng-intro")).toBeVisible({ timeout: 30_000 })
    const seen = await page.evaluate(async () => { const all = new Set<string>(); for (const end = Date.now() + 6000; Date.now() < end;) { await new Promise(requestAnimationFrame); if (!document.querySelector("#ng-intro")) continue; if (document.querySelector(".ng-start-line")) all.add("line"); for (const b of document.querySelectorAll("[data-choice-recommended]")) if (b.textContent) all.add(b.textContent) } return [...all] })
    expect(seen.length, "premise: a hand stood under the story").toBeGreaterThan(0); expect(seen, "neither the line nor its badge, in any frame").toEqual(["Suggested"])
  })
})
