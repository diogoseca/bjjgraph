import { test, expect, type Page } from "@playwright/test"
import { TITLE, beginStory, storyTitle } from "../fixtures/intro-story"

/**
 * THE INTRODUCTION NEVER LOOKS STUCK (v1.437.3): six marks at the foot of the screen, one for each step, and "Next" beside a quieter "Skip" (`count`, `takes`, `press`,
 * intro.src.js; `marks`, intro-film.src.js). What the story says and does is introduction.spec.ts's.
 *   1  the present step's mark fills while the step runs, and FULL MEANS IT GOES ON: within 150 ms, on every step that goes on by itself. It never goes back, those passed are
 *      full, those to come empty, and in the last seconds, where the time is known to the end, it runs evenly, as a clock does
 *   2  a step that waits for the player claims no time: its mark breathes, there is no Next, and what one can press is what moves
 *   3  Next goes on at once, stands in one place, and nothing else moves when it comes   4  one press is one step   5  a page in the background: all of it stands still
 *   6  with less motion nothing breathes, and the marks fill all the same   7  what is read out
 *   8  a tap on Next right after a flick of the map goes on too, though the browser sends no click for it (front-page-waits.spec.ts, FLICK)
 */
type W = any
type Frame = { t: number; fills: number[]; now: number; waits: boolean; title: string; going: boolean; next: number[] | null; words: number[] | null }

/** Every frame: how far each mark is, as drawn; the words that stand, and whether they are on their way out; Next, where one can press it. */
const watch = (page: Page) => page.evaluate(() => {
  const w = window as W, S: any[] = (w.__steps = [])
  const box = (e: Element | null) => { const r = e?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10) : null }
  const f = () => {
    requestAnimationFrame(f); const root = document.querySelector("#ng-intro"), marks = root ? [...root.querySelectorAll<HTMLElement>(".ngf-steps i")] : []; if (!marks.length) return
    const all = [...root!.querySelectorAll("[data-words]")], words = all.filter((e) => !e.classList.contains("ngi-out")).at(-1) || null, next = root!.querySelector<HTMLElement>(".ngi-next"), waits = marks.findIndex((e) => e.classList.contains("ngf-wait"))
    const fills = marks.map((e, i) => (i === waits ? 0 : e.firstElementChild!.getBoundingClientRect().width / e.getBoundingClientRect().width)), begun = fills.findLastIndex((v) => v > 1e-4)   // (never "the first that is not full": a mark full too early would then count as the next step)
    S.push({ t: performance.now(), fills, now: waits >= 0 ? waits : Math.max(0, begun), waits: waits >= 0, title: words?.querySelector("h2")?.textContent || "", going: all.length > 0 && !words, next: next?.classList.contains("ngi-on") && (next as any).checkVisibility({ checkVisibilityCSS: true }) ? box(next) : null, words: box(words) })
  }; f()
})
const frames = (page: Page) => page.evaluate(() => (window as W).__steps as Frame[])
const DRAWS = { resolve: [0.999, 0.999], outcome: Array(6).fill(0.95), "opp-finish": [0.999, 0.999], "opp-pick": [0, 0] }
const card = (page: Page) => page.locator("[data-tech] .ng-choice-title-button").first()
const next = (page: Page) => page.getByRole("button", { name: "Next", exact: true })

for (const [w, h] of [[390, 691], [1440, 900]] as const) test.describe(`${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700 })

  test("full means it goes on: every mark is full within 150 ms of its step's end, and never before", async ({ page }) => {
    test.setTimeout(150_000)
    await beginStory(page, "watch", { draws: DRAWS }); await watch(page); await storyTitle(page, /^Your turn$/); await page.waitForTimeout(700); await card(page).click()
    await storyTitle(page, /^Not this time$/); await expect(page.locator("#ng-intro")).toHaveCount(0, { timeout: 30_000 })
    // THE PREMISES ask for what the claims need and not for a quick machine: five frames in the 2.1 s a straight line is read from, with which come at least 90 in all and 8 to a step.
    // Read on 20 recorded runs, their frames thinned out: a mark that is late, or uneven, or full too early is red at five as at a hundred, and a sound one is green; at three or four a
    // sound one can be red too, for its full mark falls between two frames
    const S = await frames(page), ends: Record<number, number> = {}; expect(S.length, "premise: the frames were looked at").toBeGreaterThan(80)
    for (let i = 1; i < S.length; i++) {
      const a = S[i - 1], b = S[i]
      if (a.now === b.now && !a.waits && !b.waits) expect(b.fills[b.now], `mark ${b.now + 1} never goes back`).toBeGreaterThanOrEqual(a.fills[a.now] - 0.002)
      expect(b.now, "the steps come in their order").toBeGreaterThanOrEqual(a.now)
      expect(b.fills.slice(0, b.now).every((v) => v > 0.999) && b.fills.slice(b.now + 1).every((v) => v < 0.001), `those passed are full and those to come empty: ${b.fills.map((v) => v.toFixed(2))}`).toBe(true)
    }
    const TITLES = ["This is jiu-jitsu", "You start here", "Every technique has two sides", "", "", "Not this time"]
    for (const k of [0, 1, 2, 4, 5]) {
      // the step goes on: its last words begin to leave, or the next step's mark begins (the story's own end, after the last)
      const mine = S.filter((s) => s.now === k && !s.waits), said = TITLES[k] ? S.findIndex((s) => s.title === TITLES[k]) : -1, leave = said >= 0 ? S.findIndex((s, i) => i > said && s.title !== TITLES[k]) : -1
      const first = S.findIndex((s) => s.now > k), at = [leave, first].filter((i) => i > 0).map((i) => S[i].t), end = ends[k] = at.length ? Math.min(...at) : S.at(-1)!.t, full = S.find((s) => s.fills[k] > 0.995)!.t
      const near = S.filter((s) => Math.abs(s.t - end) < 700), frame = Math.max(0, ...near.slice(1).map((s, i) => s.t - near[i].t))
      // (a machine that draws four frames a second is late twice: its timer waits for the frame being drawn, and the new mark is seen in the frame after that. So two frames, and no third, are as good as 150 ms)
      const drawn = S.filter((s) => s.t > Math.min(end, full) && s.t <= Math.max(end, full)).length
      expect(mine.length, `premise: step ${k + 1} was seen`).toBeGreaterThanOrEqual(8); expect(drawn <= 2 ? 0 : Math.abs(end - full), `step ${k + 1}: ms between its full mark and its going on, ${drawn} frames apart, but for one frame of ${Math.round(frame)}`).toBeLessThanOrEqual(150 + frame)
      // A CLOCK: where nothing is left to guess the mark goes in a straight line. A frame shows the mark as the frame before it drew it, so it may lie off that line by the longest frame
      // (by a ratio of paces over half a second, one frame of 130 ms on a slow machine was a red)
      if (k === 4) continue; const last = mine.filter((s) => end - s.t < 2500 && end - s.t > 400), a = last[0], z = last.at(-1)!; expect(last.length, "premise: frames enough for a straight line").toBeGreaterThanOrEqual(5)
      const pace = (z.fills[k] - a.fills[k]) / (z.t - a.t), slow = Math.max(...last.slice(1).map((s, i) => s.t - last[i].t)), off = Math.max(...last.map((s) => Math.abs(s.fills[k] - a.fills[k] - pace * (s.t - a.t)))) / pace
      expect(off, `step ${k + 1}: it runs evenly, ms off a straight line, but for one frame of ${Math.round(slow)}`).toBeLessThanOrEqual(60 + slow)
      // ...and is due when the step goes on. (A mark that is LATE is not seen above: the step that goes on draws it full, from wherever it was)
      const due = z.t + (1 - z.fills[k]) / pace - end
      expect(due, `step ${k + 1}: ms its mark still had to go when it went on, but for one frame of ${Math.round(slow)}`).toBeLessThanOrEqual(150 + slow)
    }
    // while the move plays and is answered there are no words to go on from for seconds, and time is seen to pass all the while
    const plays = S.filter((s) => s.now === 4); let still = 0, most = 0; for (let i = 1; i < plays.length; i++) { still = plays[i].fills[4] - plays[i - 1].fills[4] > 1e-5 ? 0 : still + plays[i].t - plays[i - 1].t; most = Math.max(most, still) }
    expect(plays.at(-1)!.t - plays[0].t, "premise: the move and its answer take their time").toBeGreaterThan(8000); expect(most, "ms the mark stood still while the move played").toBeLessThan(400)
  })

  test("where a choice stands no time is claimed and there is no Next: the mark breathes, and what one can press is what moves", async ({ page }) => {
    await beginStory(page, "pick", { draws: DRAWS }); await watch(page); await storyTitle(page, /two sides/)
    const breath = () => page.evaluate(async () => { const e = document.querySelector("#ng-intro .ngf-wait b")!, seen: number[] = []; for (let i = 0; i < 26; i++) { seen.push(+getComputedStyle(e).opacity); await new Promise((ok) => setTimeout(ok, 100)) } return Math.max(...seen) - Math.min(...seen) })
    await expect(page.locator(".ngf-wait")).toHaveCount(1); expect(await breath(), "the mark breathes").toBeGreaterThan(0.3); await expect(next(page), "no Next where a side is to be picked").toHaveCount(0)
    expect(await page.evaluate(async () => { const b = [...document.querySelectorAll(".ngi-side")], seen = new Set<string>(); for (let i = 0; i < 30; i++) { seen.add(b.map((e) => +e.classList.contains("ngi-lit")).join("")); await new Promise((ok) => setTimeout(ok, 100)) } return [...seen].sort() }), "the two buttons light up in turn, with their dots").toEqual(["00", "01", "10"])
    // a press beside them goes nowhere
    await page.mouse.click(w / 2, h * 0.2); await page.waitForTimeout(600); await storyTitle(page, /two sides/)
    await page.locator(".ngi-side").nth(1).click(); await storyTitle(page, /^Your turn$/)
    await expect(page.locator(".ngf-wait")).toHaveCount(1); expect(await breath()).toBeGreaterThan(0.3); await expect(next(page), "...nor where a move is").toHaveCount(0)
    expect(await page.evaluate(() => [...document.querySelectorAll("[data-tech]")].map((e) => e.getAnimations().filter((x) => x.playState === "running" && (x.effect as KeyframeEffect).getKeyframes().some((k) => k.boxShadow)).length)), "every card shines").toEqual(expect.arrayContaining([1])); await card(page).click()
    const S = await frames(page); expect(S.filter((s) => s.waits && s.next).length, "in no frame that waits is there a Next").toBe(0); expect(S.filter((s) => s.waits).length, "premise").toBeGreaterThan(100)
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("[data-tech]")].some((e) => e.getAnimations().some((x) => (x.effect as KeyframeEffect).getKeyframes().some((k) => k.boxShadow)))), { message: "...and none once it is picked" }).toBe(false)
  })

  nextInOnePlace()
})
// (short phones, where the last line of the words came to lie under it)
for (const [w, h] of [[390, 631], [360, 560], [320, 568]] as const) test.describe(`${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })
  nextInOnePlace()
})
function nextInOnePlace() {
  test("Next goes on at once, in one place for the thumb, and nothing moves when it comes", async ({ page }) => {
    await beginStory(page, "watch", { draws: DRAWS }); await watch(page); const seen: string[] = []
    for (const [now, then] of [[/^This is jiu-jitsu$/, /^You start here$/], [/^You start here$/, /two sides/], [/two sides/, /^Your turn$/]]) {
      await storyTitle(page, now); await expect(next(page)).toBeVisible(); await page.waitForTimeout(620)   // (its words are at rest)
      const it = await page.evaluate(() => {
        const e = document.querySelector<HTMLElement>(".ngi-next")!, b = e.getBoundingClientRect(), over: string[] = [], range = (q: Element) => { const r = document.createRange(); r.selectNodeContents(q); return r.getBoundingClientRect() }; let lost = 0, points = 0
        for (let x = b.left + b.height / 2; x < b.right - b.height / 2; x += 5) for (let y = b.top + 1; y < b.bottom; y += 5) { points++; if (document.elementFromPoint(x, y) !== e) lost++ }
        for (const q of document.querySelectorAll("#ng-intro :is([data-words] :is(h2,p span),.ngi-skip,.ngf-steps)")) { const r = range(q); if (r.width && r.left < b.right + 4 && r.right > b.left - 4 && r.top < b.bottom && r.bottom > b.top) over.push(q.textContent || q.className) }
        return { tall: b.height >= 44, inside: b.right <= innerWidth && b.bottom <= innerHeight, thumb: b.top > innerHeight * 0.75 && b.left > innerWidth / 2, points, lost, over }
      })
      expect(it.points, "premise").toBeGreaterThan(30); expect(it, "Next: large enough for a finger, low and to the right, nothing over it and it over nothing").toEqual({ tall: true, inside: true, thumb: true, points: it.points, lost: 0, over: [] })
      const t = await page.evaluate(() => performance.now()); await next(page).click(); await expect.poll(async () => (await frames(page)).filter((s) => s.t > t && !now.test(s.title)).length > 0, { timeout: 900, message: "it goes on at once" }).toBe(true); seen.push(String(now)); await storyTitle(page, then)
    }
    const S = await frames(page), places = new Set(S.filter((s) => s.next).map((s) => String(s.next))); expect(seen.length).toBe(3); expect([...places].length, "one place, in every frame it can be pressed: " + [...places].join(" | ")).toBe(1)
    for (let i = 1; i < S.length; i++) if (!S[i - 1].next && S[i].next && S[i].words && S[i - 1].words && S[i].title === S[i - 1].title) expect(S[i].words!.slice(0, 1).concat(S[i].words![2]), "nothing moves when it comes").toEqual(S[i - 1].words!.slice(0, 1).concat(S[i - 1].words![2]))
  })
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 691 }, hasTouch: true, isMobile: true })

  test("one press is one step: a second one right after it does not take the next words away", async ({ page }) => {
    // (with less motion the next words stand within a tenth of a second: nothing but the 400 ms is between them and the second press)
    await beginStory(page, "watch", { draws: DRAWS, reduced: true }); await watch(page); await storyTitle(page, /^This is jiu-jitsu$/); await expect(next(page)).toBeVisible()
    await page.evaluate(async () => { const b = document.querySelector<HTMLElement>(".ngi-next")!; b.click(); for (let i = 0; i < 40; i++) { await new Promise((ok) => setTimeout(ok, 10)); if (b.classList.contains("ngi-on")) break } (window as W).__after = document.querySelector("#ng-intro [data-words]:not(.ngi-out) h2")?.textContent; b.click() })
    expect(await page.evaluate(() => (window as W).__after), "premise: the second press came when the next words stood already").toBe("You start here")
    await page.waitForTimeout(900); expect(await page.locator(TITLE).last().textContent(), "a second press right after the first does not take the next words away").toBe("You start here"); await next(page).click(); await storyTitle(page, /two sides/)
  })

  test("a tap on Next right after a flick of the map goes on, one step", async ({ page }) => {
    const { width: w, height: h } = page.viewportSize()!
    await beginStory(page, "watch", { draws: DRAWS }); await watch(page); await storyTitle(page, /^This is jiu-jitsu$/); await expect(next(page)).toBeVisible()
    await page.evaluate(() => addEventListener("click", () => { (window as W).__clicks = ((window as W).__clicks || 0) + 1 }, true))
    const b = (await next(page).boundingBox())!, cdp = await page.context().newCDPSession(page); let t = Date.now() / 1000 - 0.05   // (its own times, 4 ms apart: as fast a flick on every machine)
    const send = (type: string, x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type: type as W, timestamp: (t += 0.004), touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
    await send("touchStart", w / 2, h * 0.4); for (let i = 1; i <= 6; i++) await send("touchMove", w / 2 - 15 * i, h * 0.4 - 20 * i); await send("touchEnd", 0, 0)
    await send("touchStart", b.x + b.width / 2, b.y + b.height / 2); const far = (await frames(page)).at(-1)!; await send("touchEnd", 0, 0)
    expect([far.title, far.fills[0] < 0.7], "premise: the step would not have gone on by itself yet").toEqual(["This is jiu-jitsu", true])
    await expect.poll(() => page.evaluate(() => document.querySelector("#ng-intro .ngi-next")!.classList.contains("ngi-on")), { message: "a tap right after a flick goes on", timeout: 900 }).toBe(false)
    await storyTitle(page, /^You start here$/); await page.waitForTimeout(700); expect(await page.locator(TITLE).last().textContent(), "one step, not two").toBe("You start here")
    test.info().annotations.push({ type: "clicks the browser sent", description: String(await page.evaluate(() => (window as W).__clicks || 0)) })
  })

  test("a page in the background: the words, the wait and the mark stand still, and go on from there", async ({ page }) => {
    await beginStory(page, "watch", { draws: DRAWS }); await watch(page); await storyTitle(page, /^This is jiu-jitsu$/); await page.waitForTimeout(1500)
    const away = (on: boolean) => page.evaluate((on) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => on }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (on ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")) }, on)
    await away(true); await page.waitForTimeout(100); const a = (await frames(page)).at(-1)!; await page.waitForTimeout(5000); const b = (await frames(page)).at(-1)!
    expect(b.title, "5 s later the same words stand").toBe("This is jiu-jitsu"); expect(b.fills[0], "...and the mark stands where it stood").toBeCloseTo(a.fills[0], 3); expect(a.fills[0], "premise: it was on its way").toBeGreaterThan(0.1); expect(a.fills[0]).toBeLessThan(0.95)
    await away(false); const t = await page.evaluate(() => performance.now()); await storyTitle(page, /^You start here$/)
    const S = await frames(page), on = S.find((s) => s.t > t && s.now === 1)!, full = S.find((s) => s.fills[0] > 0.995)!; expect(on.t - t, "it goes on for what was left of it").toBeGreaterThan(600); expect(on.t - full.t, "...and full still means it goes on").toBeLessThanOrEqual(150)
  })

  test("with less motion nothing breathes, the marks fill all the same; and what is read out", async ({ page }) => {
    await beginStory(page, "pick", { draws: DRAWS, reduced: true }); await watch(page); await storyTitle(page, /two sides/); await page.waitForTimeout(400)
    expect(await page.locator(".ngf-wait b").evaluate((e) => [getComputedStyle(e).animationName, +getComputedStyle(e).opacity > 0.2]), "the mark that waits is lit, and stands").toEqual(["none", true])
    const S = await frames(page), first = S.filter((s) => s.now === 0).map((s) => s.fills[0]); expect(new Set(first.map((v) => v.toFixed(2))).size, "the first mark filled as time went by").toBeGreaterThan(20)
    // the marks are a picture of the time: hidden from who listens. The buttons have their names, and the line that tells the words stays
    expect(await page.evaluate(() => ({ marks: document.querySelector("#ng-intro .ngf-steps")!.getAttribute("aria-hidden"), read: document.querySelector("#ng-intro .ngi-sr")!.textContent }))).toEqual({ marks: "true", read: expect.stringContaining("Every technique has two sides") })
    await expect(page.getByRole("button", { name: "Skip the introduction", exact: true })).toHaveCount(1); await page.locator(".ngi-side").first().click(); await storyTitle(page, /^Your turn$/)
    expect(await page.evaluate(() => [...document.querySelectorAll("[data-tech]")].flatMap((e) => e.getAnimations()).filter((x) => (x.effect as KeyframeEffect).getKeyframes().some((k) => k.boxShadow)).length), "no card shines").toBe(0)
  })
})
