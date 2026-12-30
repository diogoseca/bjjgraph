import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { barTakes, journey } from "../dsl"

/** FAULTS (v1.416.2): faults of the practice card, found by pressing today's app. The BUILT page, real presses at measured points.
 *  F6, A SECOND PRESS NEVER GRADES THE CARD. The foot's one bar is redrawn at once by a press, so the second of two quick presses
 *  met another control than the first: "Try again" shrank and the "Not known ›" of that day grew over its right third (graded not
 *  known, and walked on), → a moment after "Try again" did the same, and a recall card's Show splits into "Review again" and "Got
 *  it" in its own box (graded, at every point of it). The rule: after a redraw that changes what stands in the bar, no control of
 *  it takes a press for 400 ms, pointer and key alike (`_barTakes`, app.src.jsx, the one answer). A press in the hold is dropped,
 *  not kept for later; one after it acts as before. WHEN THE PRESS WAS MADE COUNTS, not when a busy page came to it ("the page
 *  busy"; the reader of PR #580, finding 4).
 *  RED BEFORE (v1.415.0's build): each "writes nothing" test, both sizes. The controls (450 ms apart) green on both.
 *  › IS A PLAIN ARROW IN EVERY STATE (the owner, 22 Dec 2026): its box, words and colours after Show and after "Try again" are those
 *  from before Show. What it writes has not changed, and practice-reader-fixes.spec.ts (H1) holds that.
 *  F1, A WRONG ANSWER ON THE CARD THAT FINISHES A PLACE CAN BE READ. The right answer was marked, and 520 ms later the session had
 *  walked on to the next place. Now a miss there waits as a miss on any other card does, for the press that moves on from any other
 *  card (›, →, ⏎, a swipe), and that press goes where the walk went. A right answer keeps the walk it had: one timer of 520 ms, read
 *  and fired by the test, never waited for.
 *  LOOKING BACK NEVER COSTS THE WAY ON (fix round 1; the reader of PR #580, findings 1, 2 and 5). The first version kept the walk in
 *  one slot, and ‹, ↑, a tick, another row or a cloze emptied it: › then went round the answered cards of a saved list for ever, or
 *  was off on the session's last card with a place unfinished. "one early card passed" is the owner's own path (22 Dec 2026).
 *  RED BEFORE, fix round 1: on v1.416.1's own build "one early card passed", all four ("two seconds on, the card and its marks are
 *  still in front of the player"); on this PR's first version every "looking back" path with a step back in it, the busy page's
 *  presses made in the hold, and the plain arrow. Green on both, as they must be: every "the control".
 *  F2, REDUCED MOTION MEANS THE CARD DOES NOT MOVE. The card, its answer and the right answer's emphasis rose 8 px under
 *  `prefers-reduced-motion` too. Now they fade over the same time, or stand still. Without the setting, today's motion: the figures
 *  below are v1.415.0's own, read off its bundle.
 *  F3, A RIGHT ANSWER NEVER PASSES THROUGH INVISIBLE. Its emphasis was the card's entrance, which starts at opacity 0, on an option
 *  already on screen. It keeps the 8 px rise and the .3 s, and loses the fade (`ngRightIn`, helmet.html).
 *  F4, THE CLOZE'S EASE THAT NEVER PLAYED IS GONE. Show and "Try again" draw the rows anew, so a new node is born sharp, or blurred:
 *  green before and after.
 *  F5, at the end: the map's one layout read for the legend's key stops when the key is gone.
 *  Every animation is frozen as it starts and then seeked, never slept through.
 *  RED BEFORE, the rest, on the same build: every F1 miss ("two seconds on, the card and its marks are still in front of the
 *  player"), both reduced-motion tests of F2, F3 ("never less than whole while its emphasis plays") and F5. Green on both, as they
 *  must be: a right answer's walk, a recall card's motion without the setting, F4.
 *  MUTANTS (tests/artifacts/neural_app_mutants.mjs, `fault-*`, served bundle, each on a green baseline and red at the claim quoted
 *  there): miss-walks (the walk starts by itself after a wrong answer) · right-held (it no longer starts after a right one) ·
 *  miss-graded-at-the-press, miss-graded-twice · way-on-lost-after-a-step-back, list-goes-round, last-place-has-no-way-back,
 *  press-forgets-the-walk, missed-card-forgotten, way-on-never-spent, walk-crosses-sessions · list-miss-redrawn, end-card-twice,
 *  end-event-twice · reduced-card-travels, reduced-right-travels · right-blinks · no-hold, clicks-act-in-the-hold,
 *  grades-act-in-the-hold, arrow-acts-in-the-hold · hold-reads-the-clock, key-hold-reads-the-clock, hold-clock-ahead · hold-too-long,
 *  hold-too-long-keys, late-press-dropped (a press made after the hold swallowed) · key-measured-when-gone. BY HAND, in gameplan.js,
 *  which the runner does not serve mutated: the old words put back on › (red here, "› is what it was before Show").
 *  NOT KILLED: F4 has no mutant. Its rule put back changes nothing on screen, which is why it went. The cloze's own two checks of the
 *  hold (`ngClozeFlip`, `ngClozePeek`) taken out: green here and in practice-reader-fixes.spec.ts, because the dock's listener and
 *  `_onKey` answer before them. They stand for a tap on the card's blurred answers, which grades nothing. */

type W = any
const DAY = 20774
const SERVED = resolve(__dirname, "../../source/public/static/neural")
const BAR = "[data-master-bar]"

/** a press at the control's measured centre, which must be the control under the point */
async function press(page: Page, selector: string, what: string, touch: boolean, at450 = false) {
  if (!at450) await barTakes(page)   // F6's own presses come 450 ms on whatever the bar says: a hold that lasts longer must fail them
  const at = await centre(page, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}
const centre = (page: Page, selector: string) => page.evaluate((sel) => {
  const el = document.querySelector(sel) as HTMLElement | null
  if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
  return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
}, selector)
const ready = (page: Page) => expect.poll(() => page.evaluate(() => {
  const a = (window as W).__neural
  return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
}), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)

/** six moves known for a year at each place, due today: the page opens on a "Guess the moves" card. `goal`: the day's goal */
async function movesPlayer(page: Page, places: string[], goal?: number) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = journey(page, { answerMode: "classic" })
  const stored = goal ? { settings: { dailyGoal: goal }, settingsAt: { dailyGoal: 5 } } : {}
  await j.boot("/", { initialState: { v: 2, explored: places, ...stored } })
  await ready(page)
  await page.evaluate((ps: string[]) => {
    const a = (window as W).__neural, d = a._epochDay()
    a.moves = a.moves || {}
    for (const k of ps) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, 365, d - 366 - n, 1, 365, 365] })
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
    a.setPaused(true)
  }, places)
  return j
}
/** practice-card-first.spec.ts's fixture player: owed cards at 8 positions, the plan's moves known, so the first ask is a card */
async function cardsPlayer(page: Page, mode: "classic" | "mc" = "classic") {
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
  const fx = orderFixture(SERVED)
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page, { answerMode: mode })
  await j.boot("/", { initialState: { ...fx.blob, explored: [...fx.heavy, ...fx.light] } })
  await ready(page)
  for (let i = 0; i < 12 && (await page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  await j.advance(2000)
  await page.evaluate(() => (window as W).__neural.setPaused(true))
  await j.knowsPlanMoves()
  return j
}
/** the drawer, then Master the game's row; returns once the first ask is open (a cloze, or a card's bar) and the plan settled */
async function openPractice(page: Page, j: ReturnType<typeof journey>, touch: boolean, cloze = true) {
  await press(page, ".ng-logo", "open the drawer", touch)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  const ask = cloze ? "[data-master-ask] [data-cloze]" : "[data-master-dock]"
  await expect(page.locator(ask), "the first ask is open").toBeVisible({ timeout: 30_000 })
  // the moves player is paused, so its price never lands (measured: `plan.value` pending 30 s on, the session untouched) and
  // no late swap can take the card; `planSettled` would wait on it for ever, as practice-card-over.spec.ts never calls it
  if (cloze) return
  await j.planSettled()
  await expect(page.locator(ask)).toBeVisible({ timeout: 30_000 })
}
/** the open cloze: its asked moves, its state */
const cz = (page: Page) => page.evaluate(() => {
  const s = (window as W).__neural._session, c = s && s.czOpen != null ? s.cz.get(s.czOpen) : null
  return c ? { seat: s.czOpen as string, asked: c.rows.filter((r: W) => r.ask).map((r: W) => [r.st, r.mv]) as [string, string][], shown: !!c.shown, showN: c.showN || 0, again: !!c.again, done: !!c.done } : null
})

const SIZES = [{ w: 1440, h: 900, touch: false }, { w: 390, h: 631, touch: true }]
const PLACES = ["Mount|Bottom", "Side Control|Bottom", "Closed Guard|Bottom"]
/** everything a grade writes: the moves' record and the cards' schedule */
const record = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return JSON.stringify([a.moves || {}, a.srs || {}]) })
/** the open cloze's asked moves as they are written today: had, and not */
const written = (page: Page, moves: [string, string][]) => page.evaluate(({ ms, d }) => {
  const a = (window as W).__neural, rows = ms.map(([st, mv]: [string, string]) => ((a.moves || {})[st] || {})[mv]).filter((r: W) => Array.isArray(r) && r[2] === d)
  return { had: rows.filter((r: W) => r[3] === 1).length, not: rows.filter((r: W) => r[3] !== 1).length }
}, { ms: moves, d: DAY })
/** the recall card in front of the player: its deck's place and card, whether it is shown, and how many grades today's schedule holds */
const mini = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, m = a._focusedMini(), d = a._epochDay()
  return { at: [a._session.idx, ...(m ? m.at() : [])], shown: !!document.querySelector(".ng-drill [data-mini-a]"), graded: Object.values(a.srs || {}).flatMap((x: W) => Object.values(x)).filter((r: W) => Array.isArray(r) && r[2] === d).length }
})
type CDP = import("@playwright/test").CDPSession
/** one real press at a point, sent whole and not waited for: a press waits in the browser while the page is busy, as a finger's does */
const send = (c: CDP, p: { x: number; y: number }, touch: boolean) => touch
  ? [c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] }), c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })]
  : (["mousePressed", "mouseReleased"] as const).map((type) => c.send("Input.dispatchMouseEvent", { type, ...p, button: "left", clickCount: 1 }))
/** two real presses at one point, 140 ms apart by this side's clock: which of the bar's controls each one met. The premise is read off
 *  the clicks' own stamps, the release the app judges, so a slow machine that handles them late is not taken for a slow player */
async function twice(page: Page, selector: string, at: number, touch: boolean) {
  const p = await page.evaluate(({ s, at }) => {
    const w = window as W, r = document.querySelector(s)!.getBoundingClientRect()
    w.__clicks = []
    window.addEventListener("click", (e) => w.__clicks.push([e.timeStamp, ((e.target as HTMLElement).closest("button")?.textContent || "none").trim()]), true)
    return { x: r.left + r.width * at, y: r.top + r.height / 2 }
  }, { s: selector, at })
  const c = await page.context().newCDPSession(page), first = send(c, p, touch)
  await new Promise((r) => setTimeout(r, 140))
  await Promise.all([...first, ...send(c, p, touch)])
  const clicks = () => page.evaluate(() => (window as W).__clicks as [number, string][])
  await expect.poll(async () => (await clicks()).length, { message: "premise: both presses reached the page" }).toBe(2)
  const d = await clicks()
  expect(d[1][0] - d[0][0] < 400, `premise: two presses under 400 ms apart (${JSON.stringify(d)})`).toBe(true)
  return d.map((x) => x[1])
}

for (const V of SIZES) test.describe(`F6, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })

  /** a cloze shown once and long enough ago, with "Try again" in the bar */
  async function shown(page: Page) {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, V.touch)
    const c0 = (await cz(page))!
    await press(page, `${BAR} [data-cz-show]`, "Show", V.touch)
    await page.waitForTimeout(450)
    return c0
  }

  test("two quick presses on \"Try again\" write nothing: the card stays, covered; › 450 ms on grades it once", async ({ page }) => {
    const c0 = await shown(page), r0 = await record(page)
    const on = await twice(page, `${BAR} [data-cz-hide]`, 0.86, V.touch)
    expect([on[0].slice(0, 9), on[1].slice(0, 9)], "premise: the second press came down on what the first one's redraw put there").toEqual(["Try again", "Show spac"])
    await page.waitForTimeout(450)   // dropped, not kept for later
    const c1 = (await cz(page))!
    expect((await record(page)) === r0, "the second press on \"Try again\" wrote nothing").toBe(true)
    expect([c1.seat, c1.shown, c1.again, c1.done], "the same card, covered again, not graded").toEqual([c0.seat, false, true, false])
    await press(page, `${BAR} [data-cz-step]`, "›", V.touch, true)
    expect(await written(page, c0.asked), "a press after the hold acts: every asked move not known, once").toEqual({ had: 0, not: c0.asked.length })
  })

  // the owner, 22 Dec, on a phone's screenshot: › reads as it did before Show. What it writes is its accessible name's to say
  test("after Show and \"Try again\" › is the plain arrow it was before Show: its words, its box, its colours", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, V.touch)
    const look = () => page.evaluate((sel) => {
      const b = document.querySelector(sel) as HTMLButtonElement, r = b.getBoundingClientRect(), c = getComputedStyle(b)
      return { text: b.textContent, off: b.disabled, box: [r.x, r.y, r.width, r.height].map((x) => +x.toFixed(1)), look: [c.color, c.backgroundColor, c.borderColor, c.boxShadow, c.opacity, c.fontSize, c.fontWeight, c.padding] }
    }, `${BAR} [data-cz-step]`)
    const l0 = await look()
    expect(l0.text, "premise: a plain arrow before Show").toBe("›")
    await press(page, `${BAR} [data-cz-show]`, "Show", V.touch)
    await press(page, `${BAR} [data-cz-hide]`, "Try again", V.touch)
    await barTakes(page)
    expect((await cz(page))!.again, "premise: covered again, to be tried again").toBe(true)
    await expect.poll(look, { message: "› is what it was before Show" }).toEqual(l0)
    await expect(page.locator(`${BAR} [data-cz-step]`), "what it writes is said, not shown").toHaveAttribute("aria-label", "Next, and mark these moves not known")
  })

  // a look nobody had: › the moment after Show would write every asked move had
  test("› 140 ms after Show writes nothing and stays; 450 ms on it grades", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, V.touch)
    const c0 = (await cz(page))!, r0 = await record(page), p = await centre(page, `${BAR} [data-cz-step]`)
    await press(page, `${BAR} [data-cz-show]`, "Show", V.touch)
    await page.waitForTimeout(140)
    if (V.touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y)
    await page.waitForTimeout(450)
    const c1 = (await cz(page))!
    expect((await record(page)) === r0, "› in the hold wrote nothing").toBe(true)
    expect([c1.seat, c1.shown, c1.done], "the same card, shown").toEqual([c0.seat, true, false])
    await press(page, `${BAR} [data-cz-step]`, "›", V.touch, true)
    expect(await written(page, c0.asked), "› after the hold: every asked move had, once").toEqual({ had: c0.asked.length, not: 0 })
  })

  test("the keys keep the same hold: Space (\"Try again\"), then → or ⏎ 140 ms on, writes nothing; 450 ms on each acts", async ({ page }) => {
    const c0 = await shown(page), r0 = await record(page)
    await page.evaluate(() => { const w = window as W; w.__keys = []; window.addEventListener("keydown", (e) => w.__keys.push(e.timeStamp), true) })
    await page.keyboard.press("Space")
    await page.waitForTimeout(140)
    await page.keyboard.press("ArrowRight"); await page.keyboard.press("Enter")
    const keys = await page.evaluate(() => (window as W).__keys as number[])
    expect(keys.length === 3 && keys[2] - keys[0] < 390, `premise: three keys within the hold (${JSON.stringify(keys)})`).toBe(true)
    await page.waitForTimeout(450)
    const c1 = (await cz(page))!
    expect((await record(page)) === r0, "→ and ⏎ inside the hold wrote nothing").toBe(true)
    expect([c1.seat, c1.shown, c1.again, c1.done], "the same card, covered again, not graded").toEqual([c0.seat, false, true, false])
    await page.keyboard.press("Enter")
    expect((await cz(page))!.shown, "⏎ after the hold shows it").toBe(true)
    await page.waitForTimeout(450)
    await page.keyboard.press("ArrowRight")
    expect(await written(page, c0.asked), "→ after the hold grades it once, as › says").toEqual({ had: 0, not: c0.asked.length })
  })

  for (const [at, name] of [[0.15, "left"], [0.86, "right"]] as [number, string][])
    test(`two quick presses on a recall card's Show (its ${name}) grade nothing; the grade 450 ms on is written once`, async ({ page }) => {
      const j = await cardsPlayer(page)
      await openPractice(page, j, V.touch, false)
      const m0 = await mini(page), r0 = await record(page)
      const on = await twice(page, `${BAR} [data-mini-reveal]`, at, V.touch)
      expect(on[1], "premise: the second press came down on a grade").toMatch(at < 0.5 ? /^Review again/ : /^Got it/)
      await page.waitForTimeout(450)
      const m1 = await mini(page)
      expect((await record(page)) === r0, "the second press on Show wrote nothing").toBe(true)
      expect(m1, "the same card, shown, not graded").toEqual({ ...m0, shown: true })
      await press(page, `${BAR} [data-mini-got]`, "Got it", V.touch, true)
      expect((await mini(page)).graded, "a press after the hold acts, once").toBe(m0.graded + 1)
    })
})

// THE HOLD READS WHEN THE PRESS WAS MADE (fix round 1; the reader: two taps 131 ms apart, the page busy for 450 ms between them, wrote
// "Got it"). The second press waits in the browser while the page is busy, and is handled long after the hold's 400 ms: `late` ms from
// the first press to the second, `busy` ms of work as the first ends. Both presses go in without waiting for the page
async function whileBusy(page: Page, busy: number, late: number, press: (c: CDP, n: number) => Promise<unknown>[]) {
  await page.evaluate((busy) => {
    const w = window as W; w.__made = []
    for (const type of ["click", "keydown"]) {
      window.addEventListener(type, (e) => w.__made.push([e.timeStamp, performance.now()]), true)
      // (in the bubble phase, so after the app has drawn what the press asked for)
      window.addEventListener(type, () => { if (w.__made.length === 1) { const t = performance.now(); while (performance.now() - t < busy) { /* a slow phone's long task */ } } })
    }
  }, busy)
  const c = await page.context().newCDPSession(page), sent = press(c, 0)
  await new Promise((r) => setTimeout(r, late))
  await Promise.all([...sent, ...press(c, 1)])
  await page.waitForTimeout(600)
  const m = await page.evaluate(() => (window as W).__made as [number, number][])
  expect(m.length, "premise: both presses reached the page").toBe(2)
  return { apart: m[1][0] - m[0][0], handled: m[1][1] - m[0][1] }
}
for (const V of SIZES) test.describe(`F6, the page busy, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })
  for (const how of V.touch ? ["pointer"] : ["pointer", "key"]) for (const [late, busy] of [[131, 450], [520, 900]]) test(`Show, then a second ${how} press ${late} ms on, handled ${busy} ms on: ${late < 400 ? "grades nothing" : "grades once, as a press made after the hold"}`, async ({ page }) => {
    const j = await cardsPlayer(page)
    await openPractice(page, j, V.touch, false)
    await barTakes(page)
    const m0 = await mini(page), r0 = await record(page)
    const p = await page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { x: r.left + r.width * 0.86, y: r.top + r.height / 2 } }, `${BAR} [data-mini-reveal]`)
    const t = await whileBusy(page, busy, late, (c, n) => {
      if (how === "key") { const k = n ? { key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" } : { key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " }; return [c.send("Input.dispatchKeyEvent", { type: "keyDown", ...k }), c.send("Input.dispatchKeyEvent", { type: "keyUp", ...k })] }
      return send(c, p, V.touch)
    })
    expect(t.handled > 410 && (late < 400 ? t.apart < 390 : t.apart > 410), `premise: made ${late} ms apart, handled after the hold's 400 ms (${JSON.stringify(t)})`).toBe(true)
    const m1 = await mini(page)
    if (late < 400) {
      expect((await record(page)) === r0, "the second press, made in the hold, wrote nothing").toBe(true)
      expect(m1, "the same card, shown, not graded").toEqual({ ...m0, shown: true })
    } else expect(m1.graded, "a press made after the hold acts, once").toBe(m0.graded + 1)
  })

  // a screen reader's click, or a worker's message, can carry another clock than a finger's press (Safari's drift apart): the bar it
  // draws must not hold every press until the difference is made up
  test("a bar drawn by an event whose clock runs a minute ahead takes a press after the hold", async ({ page }) => {
    const j = await cardsPlayer(page)
    await openPractice(page, j, V.touch, false)
    await barTakes(page)
    const m0 = await mini(page)
    await page.evaluate((s) => {
      const e = new MouseEvent("click", { bubbles: true, cancelable: true })
      Object.defineProperty(e, "timeStamp", { value: performance.now() + 60_000 })
      document.querySelector(s)!.dispatchEvent(e)
    }, `${BAR} [data-mini-reveal]`)
    expect((await mini(page)).shown, "premise: that click showed the card").toBe(true)
    await page.waitForTimeout(450)
    await press(page, `${BAR} [data-mini-got]`, "Got it", V.touch, true)
    expect((await mini(page)).graded, "a press after the hold acts, whatever clock drew the bar").toBe(m0.graded + 1)
  })
})

/** a guest who has never played, on Master the game's first ask, the plan landed for good */
async function guest(page: Page, touch: boolean, mode: "mc" | "auto") {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = journey(page, { answerMode: mode })
  await j.boot("/")
  await ready(page)
  await press(page, ".ng-logo", "open the drawer", touch)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-master-dock]"), "the first ask is open").toBeVisible({ timeout: 30_000 })
  // the plan lands twice in the first second or two and draws the open card anew, its deck loading: the first ask is taken once no
  // landing is on its way and it has stood 700 ms
  await j.planSettled()
  let was = ""
  await expect.poll(async () => { const now = JSON.stringify([await ask(page), await page.evaluate(() => !!(window as W).__neural._session.plan)]), same = now === was && !/null|false/.test(now); was = now; return same }, { message: "premise: the first ask has settled", intervals: [700], timeout: 30_000 }).toBe(true)
  return j
}
/** what asks now: a cloze, a card's place in its deck, or nothing yet */
const ask = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, s = a._session, m = a._focusedMini(); return s.czOpen != null ? "cloze " + s.czOpen : m ? (m.at() as number[]) : null })
/** the open ask left behind: passed over with ›, or answered right first. The answer that finishes a place walks on by itself, maybe
 *  while its marks are still being read (two decks can share a question, so not only from the last card): there › is never pressed */
async function leave(page: Page, touch: boolean, right: boolean) {
  const spot = async () => JSON.stringify([await page.evaluate(() => (window as W).__neural._session.idx), await ask(page)]), was = await spot(), g = (await front(page)).graded
  // what a red of "the answer took" says of itself: the count takes each question once a day, so 4 that stay 4 are a press that never reached the
  // app (no answer more graded) or a question two decks share, answered in both (one more graded, and the card another)
  const seen = () => page.evaluate(() => Object.keys((window as W).__neural._knowledgeAttempts || {}).length), before = [await seen(), await front(page)] as const
  const key = await page.evaluate(() => { const s = (window as W).__neural._session; return s.keys[s.idx] as string })
  if (right) {
    await expect(page.locator(OPT).first(), "premise: the card asks multiple choice").toBeVisible({ timeout: 30_000 })
    await answer(page, true, touch)
    try { await expect.poll(async () => (await front(page)).graded, { message: "premise: the answer took" }).toBeGreaterThan(g) }
    catch (e) { throw new Error(`premise: the answer took. Answers graded ${before[0]} -> ${await seen()} (the same: the press was lost; one more: a question already counted today). The card before ${JSON.stringify(before[1])}, after ${JSON.stringify(await front(page))}\n${(e as Error).message}`) }
  }
  if (!right || !(await page.evaluate((k) => { const a = (window as W).__neural; return a._sessionRowDone(a._session, k) }, key))) {
    await expect(page.locator(`${BAR} .mn`), "premise: the bar holds the ask's ›").toBeVisible({ timeout: 30_000 })
    await press(page, `${BAR} .mn`, "›", touch)
  }
  await expect.poll(spot, { message: "premise: the session moved on" }).not.toBe(was)
}
/** that guest at the first place's last card, every other answered right. `first`: at its first card instead, the others answered.
 *  `end`: at the session's LAST place instead, the places before it passed over with ›, unanswered */
async function lastCard(page: Page, touch: boolean, first = false, end = false) {
  const j = await guest(page, touch, "mc"), before = () => page.evaluate(() => { const s = (window as W).__neural._session; return s.idx < s.keys.length - 1 })
  for (let n = 0; n < (end ? 90 : 40); n++) {
    const at = await ask(page)
    if (!at) { await page.waitForTimeout(150); continue }
    const here = typeof at !== "string" && !(end && (await before())), last = here && at[0] === at[1] - 1
    if (last && !first) return j
    if (!last) { await leave(page, touch, here && (!first || (at[0] as number) > 0)); continue }
    // `first`: the deck's first card was passed over with ›; its last is answered, and ‹ comes back to the one left, in mid-deck
    await answer(page, true, touch)
    await expect(page.locator(`${OPT}[data-mc-result="correct"]`).first(), "premise: the answer took").toBeVisible()
    for (let k = at[0] as number; k > 0; k--) { await press(page, `${BAR} .mp`, "‹", touch); await expect.poll(() => ask(page), { message: "premise: ‹ steps back in the deck" }).toEqual([k - 1, at[1]]) }
    return j
  }
  throw new Error("premise: a place's last card within the steps allowed")
}
// (the open row's own options: a place passed over with › stays in the page, hidden, and so do its options)
const OPEN = '.ng-drill [data-session-row][aria-expanded="true"] + div', OPT = OPEN + " [data-practice-mc-opt]"
const LETTERS = ["a", "b", "c", "d"]
/** answers the open card, right or wrong, by a press on the option or by its letter */
async function answer(page: Page, right: boolean, touch: boolean, key = false) {
  const i = await page.evaluate((right) => { const m = (window as W).__neural._mc; return right ? m.correct : (m.correct + 1) % m.n }, right)
  if (key) await page.keyboard.press(LETTERS[i])
  else {
    // (in one step: Playwright's own scroll waits for still frames, and a deck drawn again between two of them loses the element)
    await page.evaluate(([o, i]) => document.querySelectorAll(o as string)[i as number]?.scrollIntoView({ block: "nearest" }), [OPT, i] as [string, number])
    await press(page, `${OPEN} [data-practice-mc-opt="${i}"]`, right ? "the right answer" : "a wrong answer", touch)
  }
}
/** what is in front of the player: the place, its card, the marks on the answers (a wrong one is marked by its kind), and how many
 *  answers the day has counted */
const front = (page: Page) => page.evaluate((opt) => {
  const a = (window as W).__neural, s = a._session, m = s.czOpen == null && a._focusedMini()
  const marks = [...document.querySelectorAll(opt)].filter((b) => (b as HTMLElement).offsetParent !== null).map((b) => (b.getAttribute("data-mc-result") || "").replace(/plausible|trap/, "wrong")).sort().join(" ").trim()
  return { place: a._masterSeatOf(s, s.keys[s.idx]), cloze: s.czOpen ?? null, q: document.querySelector(".ng-drill [data-mini-q]")?.textContent || "", at: m ? m.at() : null, marks, graded: a.practiceToday().done,
    done: a._sessionRowDone(s, s.keys[s.idx]) }
}, OPT)
/** the walk's own timer, held by the test: every 520 ms timer armed from here is kept, and runs only when the test fires it */
const holdWalk = (page: Page) => page.evaluate(() => {
  const w = window as W, real = w.setTimeout.bind(w), held: W[] = (w.__walk = [])
  w.setTimeout = (f: W, ms: number, ...x: W[]) => { if (ms !== 520) return real(f, ms, ...x); held.push(f); return real(() => {}, 1e8) }
})

for (const V of SIZES) test.describe(`F1, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })

  for (const [by, go] of [["presses", "›"], ["keys", "ArrowRight"], ["keys", "Enter"]] as [string, string][]) {
    if (V.touch && by === "keys") continue
    test(`a wrong answer on a place's last card stays to be read; ${go === "›" ? "› opens" : go + " alone opens"} the next place (${by})`, async ({ page }) => {
      await lastCard(page, V.touch)
      const f0 = await front(page)
      await answer(page, false, V.touch, by === "keys")
      const f1 = await front(page), r1 = await record(page)
      expect([f1.marks, f1.graded], "the right answer is marked and the grade written, at the answer").toEqual(["correct wrong", f0.graded + 1])
      expect([f0.done, f1.done], "premise: this answer finishes the place").toEqual([false, true])
      await page.waitForTimeout(2000)
      expect(await front(page), "two seconds on, the card and its marks are still in front of the player").toEqual(f1)
      if (by === "keys") await page.keyboard.press(go); else await press(page, `${BAR} .mn`, "›", V.touch)
      await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "the press that moves on opens the next place" }).not.toBe(f0.place)
      expect([(await front(page)).graded, (await record(page)) === r1], "and writes nothing: one grade, the answer's").toEqual([f0.graded + 1, true])
    })
  }

  // the session's LAST place, an earlier one unfinished: no ask follows this card, and the way on leads BACK. › must be on, or nothing
  // on the screen moves on (a phone has no → key): since fix round 1 it is on before the answer too, as a place is unfinished then
  test("a wrong answer on the session's very last card, an earlier place unfinished: › is on, and opens that place", async ({ page }) => {
    await lastCard(page, V.touch, false, true)
    const f0 = await front(page), off = () => page.evaluate((s) => (document.querySelector(s) as HTMLButtonElement).disabled, `${BAR} .mn`)
    const seats = await page.evaluate(() => { const a = (window as W).__neural, s = a._session; return { idx: s.idx, n: s.keys.length, open: s.keys.findIndex((k: string) => !a._sessionRowDone(s, k)) } })
    expect([seats.idx, seats.open >= 0 && seats.open < seats.n - 1, await off()], "premise: the last place's last card, an earlier place unfinished, › on").toEqual([seats.n - 1, true, false])
    await answer(page, false, V.touch)
    const f1 = await front(page)
    expect([f1.marks, f0.done, f1.done], "premise: the miss is marked, and finishes the place").toEqual(["correct wrong", false, true])
    expect(await off(), "› is on: a place is unfinished").toBe(false)
    await press(page, `${BAR} .mn`, "›", V.touch)
    await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "› opens a place still unfinished" }).not.toBe(f0.place)
    expect((await front(page)).graded, "one grade").toBe(f0.graded + 1)
  })

  test("a right answer on a place's last card walks on by itself, on one 520 ms timer, as before", async ({ page }) => {
    await lastCard(page, V.touch)
    const f0 = await front(page)
    await holdWalk(page)
    await answer(page, true, V.touch)
    const f1 = await front(page)
    expect([f0.done, f1.done], "premise: this answer finishes the place").toEqual([false, true])
    expect([f1.place, f1.graded, await page.evaluate(() => (window as W).__walk.length)], "graded at the answer, one walk of 520 ms armed, the card still there").toEqual([f0.place, f0.graded + 1, 1])
    await page.evaluate(() => (window as W).__walk[0]())
    const f2 = await front(page)
    expect(f2.cloze || f2.place, "the walk opens the next place").not.toBe(f0.place)
    expect(f2.graded, "one grade").toBe(f0.graded + 1)
  })
})

test.describe("F1, more, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // the finishing answer need not be the deck's last card: there › steps to the deck's next card on any other day, so only the
  // way on from the missed card opens the next place. The plan's landing draws the session's cards anew through the same opener as a press (`_practiceRefill`)
  for (const again of [false, true]) test(`a miss that finishes the place from the middle of its deck${again ? ", then its session is drawn again" : ""}: › opens the next place`, async ({ page }) => {
    await lastCard(page, false, true)
    const f0 = await front(page)
    await answer(page, false, false)
    const f1 = await front(page)
    expect([f0.at, f0.done, f1.done], "premise: this answer finishes the place, on the deck's first card").toEqual([[0, (f0.at as number[])[1]], false, true])
    if (again) {
      await page.evaluate(() => { const a = (window as W).__neural; a._practiceRefill(a._session) })
      const f = await front(page)
      expect([f.place, f.at], "premise: drawn again, on the same card").toEqual([f0.place, f0.at])
    }
    await press(page, `${BAR} .mn`, "›", false)
    const f2 = await front(page)
    expect(f2.cloze || f2.place, "› opens the next place").not.toBe(f0.place)
    expect(f2.graded, "one grade").toBe(f0.graded + 1)
  })

  // the foot's › on a deck's last card steps into the NEXT place, the walk goes to the next UNFINISHED one: only where the next is
  // finished already do the two part
  for (const right of [false, true]) test(`${right ? "the control: a right answer" : "a miss"} that finishes a place, the next one finished already: ${right ? "it walks" : "› goes"} past that one, to the next unfinished`, async ({ page }) => {
    await lastCard(page, false)
    const places = () => page.evaluate(() => { const a = (window as W).__neural, s = a._session; return { idx: s.idx as number, done: s.keys.slice(0, 3).map((k: string) => a._sessionRowDone(s, k)) as boolean[] } })
    const last = (await ask(page)) as number[]
    await leave(page, false, false)
    for (let n = 0; n < 40 && (await places()).idx < 2; n++) {
      const at = await ask(page)
      if (at) await leave(page, false, Array.isArray(at)); else await page.waitForTimeout(150)
    }
    for (let n = 0; n < 20 && ((await places()).idx > 0 || typeof (await ask(page)) === "string"); n++) {
      const was = JSON.stringify([(await places()).idx, await ask(page)])
      await press(page, `${BAR} .mp`, "‹", false)
      await expect.poll(async () => { const at = await ask(page); return at ? JSON.stringify([(await places()).idx, at]) : was }, { message: "premise: ‹ steps back" }).not.toBe(was)
    }
    expect([await places(), await ask(page)], "premise: back on the first place's last card, the second place finished, the third not").toEqual([{ idx: 0, done: [false, true, false] }, last])
    await answer(page, right, false)
    await expect.poll(async () => (await places()).done[0], { message: "premise: the answer finishes the first place" }).toBe(true)
    if (!right) await press(page, `${BAR} .mn`, "›", false)
    await expect.poll(async () => (await places()).idx, { message: "past the finished place, to the next unfinished" }).toBe(2)
  })

  test("\"Review again\" on a place's last card stays to be read too; › opens what the walk would have", async ({ page }) => {
    const j = await cardsPlayer(page)
    await openPractice(page, j, false, false)
    for (let n = 0; n < 12; n++) {
      const [, at, of] = (await mini(page)).at
      await press(page, `${BAR} [data-mini-reveal]`, "Show", false); await page.waitForTimeout(450)
      if (at === of - 1) break
      await press(page, `${BAR} [data-mini-got]`, "Got it", false); await page.waitForTimeout(450)
    }
    const m0 = await mini(page)
    await press(page, `${BAR} [data-mini-again]`, "Review again", false)
    const m1 = await mini(page)
    expect([m1.at, m1.shown, m1.graded], "graded at the press, the answer still shown").toEqual([m0.at, true, m0.graded + 1])
    await page.waitForTimeout(2000)
    expect(await mini(page), "two seconds on, the same card, its answer shown").toEqual(m1)
    await press(page, `${BAR} .mn`, "›", false)
    await expect.poll(async () => JSON.stringify([(await front(page)).cloze, (await mini(page)).at]), { message: "› moves on" }).not.toBe(JSON.stringify([null, m0.at]))
    expect((await mini(page)).graded, "one grade").toBe(m0.graded + 1)
  })

  // a saved list's session is not Master the game: its cards keep their own ‹ ›, and the answer that ends its due cards goes on to its
  // new ones (or to its end card) by drawing the session again, at once, which took the card away with it
  test("a saved list: a miss on its last due card stays to be read; › goes on to the list's new cards", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    // one card due since yesterday, the deck's others new
    const seeded = await page.evaluate(async () => {
      const a = (window as W).__neural, n = a.nodes.find((x: W) => x.t === "Upa Escape"), id = a.newList("One due"), d = a._epochDay()
      a.addToList(n.id, id)
      const k = a.deckKeyFor(n).key
      await a.hydrateDeck(k)
      const qs = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).map((c: W) => a.cardKey(c))
      a.srs[k] = { ...(a.srs[k] || {}), [qs[0]]: [d - 1, 7, d - 5] }
      a.openPane("explore"); a.openListSession(id)
      return { k, q: qs[0], n: qs.length }
    })
    expect(seeded.n, "premise: the deck holds new cards too").toBeGreaterThan(1)
    const list = () => page.evaluate(({ k, q }) => {
      const a = (window as W).__neural, s = a._session, d = a._epochDay()
      return { phase: s.review ? s.review.phase : null, shown: !!document.querySelector(".ng-drill [data-mini-a]"), q: document.querySelector(".ng-drill [data-mini-q]")?.textContent || "", graded: a.srs[k][q][2] === d }
    }, seeded)
    await expect.poll(async () => (await list()).phase, { message: "premise: the list asks what is due first", timeout: 20_000 }).toBe("due")
    await press(page, `${OPEN} [data-mini-reveal]`, "Show", false)
    await press(page, `${OPEN} [data-mini-again]`, "Review again", false)
    const l1 = await list()
    expect(l1, "graded at the press, the answer still shown").toMatchObject({ phase: "due", shown: true, graded: true })
    await page.waitForTimeout(2000)
    expect(await list(), "two seconds on, the same card, its answer shown").toEqual(l1)
    await press(page, `${OPEN} .mn`, "›", false)
    await expect.poll(async () => (await list()).phase, { message: "› goes on to the list's new cards" }).toBe("new")
  })
})

/** a press on a control the player would scroll to first */
async function reach(page: Page, selector: string, what: string, touch: boolean) {
  // opening a row scrolls the list once, one frame later (`_scrollFocusedDeck`; 158 px on the phone): a point measured before that
  // frame is not where the control stands when the press lands (CI, two tests red), so the frame passes first
  await page.evaluate(async (sel) => {
    for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r))
    document.querySelector(sel)?.scrollIntoView({ block: "center" })
  }, selector)
  await press(page, selector, what, touch)
}
/** a finger drawn 120 px across the open card, as a player swipes: left is the next card, right the one before */
async function swipe(page: Page, left: boolean) {
  const p = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement
    el.scrollIntoView({ block: "center" })
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, on = (x: number) => !!document.elementFromPoint(x, y)?.closest("[data-mini-deck]")
    return { x, y, ok: on(x - 60) && on(x + 60) }
  }, OPEN + " [data-mini-q]")
  expect(p.ok, "premise: the finger is on the card").toBe(true)
  const c = await page.context().newCDPSession(page), d = left ? -60 : 60, at = (x: number) => [{ x, y: p.y }]
  // (sent together: a drag of more than 700 ms is no swipe)
  await Promise.all([c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(p.x - d) }), ...[-0.4, 0.3, 1].map((f) => c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(p.x + d * f) })), c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })])
  await c.detach()
}
/** a saved list's session, classic mode: `due[i]` cards due in its i-th technique; `news`: the decks' other cards are new, else they are
 *  not due for a month. Every event the page sends is kept from here on */
async function listOf(page: Page, due: number[], news: boolean) {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
  const n = await page.evaluate(async ({ due, news }) => {
    const w = window as W, a = w.__neural, id = a.newList("My guard"), d = a._epochDay(), send = a.track.bind(a), n: number[] = []
    w.__sent = []; a.track = (name: string, props: W) => { w.__sent.push(name); return send(name, props) }
    for (const [i, t] of ["Upa Escape", "Elbow Escape from Mount"].slice(0, due.length).entries()) {
      const node = a.nodes.find((x: W) => x.t === t), k = a.deckKeyFor(node).key
      a.addToList(node.id, id); await a.hydrateDeck(k)
      const qs = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).map((c: W) => a.cardKey(c))
      a.srs[k] = Object.fromEntries(qs.flatMap((q: string, c: number) => (c < due[i] ? [[q, [d - 1, 7, d - 5]]] : news ? [] : [[q, [d + 30, 60, d - 5]]])))
      n.push(qs.length)
    }
    a.openPane("explore"); a.openListSession(id)
    return n
  }, { due, news })
  expect(n.length === due.length && n.every((x) => x > 2), "premise: the list's decks hold more cards than are due").toBe(true)
  await expect.poll(async () => (await list(page)).phase, { message: "premise: the list asks what is due first", timeout: 20_000 }).toBe("due")
}
/** ... its due cards answered to the end, the last a miss (or "Got it"): one technique with two due cards, or two with one each */
async function listAtItsEnd(page: Page, touch: boolean, rows: 1 | 2, news: boolean, right: boolean) {
  await listOf(page, rows === 1 ? [2] : [1, 1], news)
  const spot = async () => { const l = await list(page); return JSON.stringify([l.idx, l.at]) }, was = await spot()
  await reach(page, `${OPEN} [data-mini-reveal]`, "Show", touch)
  await reach(page, `${OPEN} [data-mini-got]`, "Got it", touch)
  // (15 s: the walk's 520 ms timer has run 2.5 s late on a machine at load 30, and a red here says nothing of the way on)
  await expect.poll(spot, { message: "premise: the second due card", timeout: 15_000 }).not.toBe(was)
  await reach(page, `${OPEN} [data-mini-reveal]`, "Show", touch)
  await reach(page, `${OPEN} [data-mini-${right ? "got" : "again"}]`, right ? "Got it" : "Review again", touch)
}
/** the list's session as the player has it: what it asks, the open technique and card, the end cards on the page and those sent */
const list = (page: Page) => page.evaluate(() => {
  const w = window as W, a = w.__neural, s = a._session, m = a._focusedMini()
  return { phase: s.review ? s.review.phase : null, idx: s.idx, at: m ? m.at() : null, shown: !!document.querySelector(".ng-drill [data-mini-a]"),
    ends: document.querySelectorAll(".ng-drill [data-session-complete]").length, sent: (w.__sent || []).filter((x: string) => x === "neural_session_completed").length }
})
/** Master the game as a new guest has it (answer mode auto): the first place's moves and its first card passed with ›, every card after
 *  them answered right, up to the session's very last, which is left asking. Returns the first place */
async function onePassed(page: Page, touch: boolean) {
  await guest(page, touch, "auto")
  let seat = ""
  for (let n = 0; n < 90; n++) {
    const at = await ask(page), card = Array.isArray(at)
    if (!at) { await page.waitForTimeout(150); continue }
    if (card && at[0] === at[1] - 1 && (await page.evaluate(() => { const s = (window as W).__neural._session; return s.idx === s.keys.length - 1 }))) return seat
    const right = card && !!seat
    if (card && !seat) seat = (await front(page)).place as string
    await leave(page, touch, right)
  }
  throw new Error("premise: the session's last card within the steps allowed")
}

// LOOKING BACK NEVER COSTS THE WAY ON (fix round 1). The first version held the walk in one slot, and ‹, ↑, a press on another row and
// a tick each lost it or misled it. › now works it out where it stands
for (const V of SIZES) test.describe(`F1, looking back, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })

  // as the owner met it: "when i answer a multiple choice question wrong it seems to redirect me back to the first card i had answered"
  for (const back of [false, true]) test(`one early card passed, the session's last card wrong: it stays${back ? ", through ‹ and ›," : ""} until › goes to the first place`, async ({ page }) => {
    const seat = await onePassed(page, V.touch), f0 = await front(page)
    await answer(page, false, V.touch)
    const f1 = await front(page)
    expect([f1.marks, f0.done, f1.done], "premise: the miss is marked, and finishes the place").toEqual(["correct wrong", false, true])
    await page.waitForTimeout(2000)
    expect(await front(page), "two seconds on, the card and its marks are still in front of the player").toEqual(f1)
    if (back) {
      await press(page, `${BAR} .mp`, "‹", V.touch)
      expect((await front(page)).at, "‹ steps back in the deck").toEqual([(f0.at as number[])[0] - 1, (f0.at as number[])[1]])
      await press(page, `${BAR} .mn`, "›", V.touch)
      expect((await front(page)).at, "› steps on to the missed card").toEqual(f0.at)
      await page.waitForTimeout(700)
      expect([(await front(page)).place, (await front(page)).at], "and nothing goes on by itself").toEqual([f0.place, f0.at])
    }
    await expect(page.locator(`${BAR} .mn`), "› is on while a place is unfinished").toBeEnabled()
    await press(page, `${BAR} .mn`, "›", V.touch)
    await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "› goes to the first place" }).toBe(seat)
    expect((await front(page)).graded, "one grade").toBe(f0.graded + 1)
  })

  test("the control: the same last card right goes to the first place by itself, once", async ({ page }) => {
    const seat = await onePassed(page, V.touch), f0 = await front(page)
    await answer(page, true, V.touch)
    await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "the walk opened the first place" }).toBe(seat)
    const f = await front(page)
    await page.waitForTimeout(900)
    expect([await front(page), f.graded], "one walk, one grade").toEqual([f, f0.graded + 1])
  })

  for (const right of [false, true]) test(`${right ? "the control: a place finished right" : "a miss that finishes a place"}, then ‹ to its first card: › steps through its cards, and from the last goes on`, async ({ page }) => {
    await lastCard(page, V.touch)
    const f0 = await front(page), n = (f0.at as number[])[1]
    await answer(page, right, V.touch)
    if (right) {
      await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "a right answer walks on by itself" }).not.toBe(f0.place)
      await press(page, `${BAR} .mp`, "‹", V.touch)
      await expect.poll(async () => { const f = await front(page); return [f.cloze, f.place, f.at] }, { message: "‹ leads back to the place's last card" }).toEqual([null, f0.place, [n - 1, n]])
    }
    for (let i = n - 2; i >= 0; i--) {
      await press(page, `${BAR} .mp`, "‹", V.touch)
      const f = await front(page)
      expect([f.cloze, f.place, f.at], "‹ steps back through them").toEqual([null, f0.place, [i, n]])
    }
    for (let i = 0; i < n; i++) {
      const f = await front(page)
      expect([f.cloze, f.place, f.at], "› steps through the cards as on any deck").toEqual([null, f0.place, [i, n]])
      await press(page, `${BAR} .mn`, "›", V.touch)
    }
    await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "with no card left ahead › goes on" }).not.toBe(f0.place)
    expect((await front(page)).graded, "one grade").toBe(f0.graded + 1)
  })

  const WAYS = ["‹", "a tick", "another row", ...(V.touch ? ["a swipe"] : ["↑", "the keys ← → ⏎"])]
  for (const news of [true, false]) {
    const on = async (page: Page) => {
      await expect.poll(async () => { const l = await list(page); return [l.phase, l.ends, l.sent] }, { message: news ? "› goes on to the list's new cards" : "› goes on to the end card" }).toEqual(news ? ["new", 0, 0] : ["due", 1, 1])
      await page.waitForTimeout(700)
      const l = await list(page)
      expect([l.phase, l.ends, l.sent], "drawn once, sent once").toEqual(news ? ["new", 0, 0] : ["due", 1, 1])
    }
    const what = news ? "its new cards" : "its end card, once"
    for (const way of WAYS) test(`a saved list ends on a miss, then ${way}: › still leads to ${what}`, async ({ page }) => {
      const rows = way === "another row" || way === "↑" ? 2 : 1
      await listAtItsEnd(page, V.touch, rows, news, false)
      const held = await list(page), row = (i: number) => reach(page, `.ng-drill [data-session-row][data-session-idx="${i}"]`, `row ${i + 1}`, V.touch)
      expect([held.phase, held.idx, held.at, held.shown], "premise: the miss stays, its answer shown").toEqual(["due", rows - 1, rows === 1 ? [1, 2] : [0, 1], true])
      const stands = async (idx: number, at: number[], what: string) => {
        await expect.poll(async () => { const l = await list(page); return [l.phase, l.idx, l.at, l.ends] }, { message: what }).toEqual(["due", idx, at, 0])
      }
      if (way === "‹") {
        await reach(page, `${OPEN} .mp`, "‹", V.touch); await stands(0, [0, 2], "‹ steps back")
        await page.waitForTimeout(700); await stands(0, [0, 2], "nothing goes on by itself")
        await reach(page, `${OPEN} .mn`, "›", V.touch); await stands(0, [1, 2], "› steps on to the missed card")
        await reach(page, `${OPEN} .mn`, "›", V.touch)
      } else if (way === "a tick") {
        await reach(page, `${OPEN} .mt[data-i="0"]`, "the first tick", V.touch); await stands(0, [0, 2], "the tick opens its card")
        await reach(page, `${OPEN} .mn`, "›", V.touch); await stands(0, [1, 2], "› steps on, as on any deck")
        await reach(page, `${OPEN} .mn`, "›", V.touch)
      } else if (way === "another row") {
        await row(0); await stands(0, [0, 1], "the other row opens")
        await row(1); await stands(1, [0, 1], "and the missed card's own again")
        await row(0); await stands(0, [0, 1], "and the other")
        await reach(page, `${OPEN} .mn`, "›", V.touch)
      } else if (way === "↑") {
        await page.keyboard.press("ArrowUp"); await stands(0, [0, 1], "↑ opens the row above")
        await page.waitForTimeout(700); await stands(0, [0, 1], "nothing goes on by itself")
        await reach(page, `${OPEN} .mn`, "›", V.touch)
      } else if (way === "a swipe") {
        await swipe(page, false); await stands(0, [0, 2], "a swipe steps back")
        await swipe(page, true); await stands(0, [1, 2], "a swipe steps on to the missed card")
        await swipe(page, true)
      } else {
        await page.keyboard.press("ArrowLeft"); await stands(0, [0, 2], "← steps back")
        await page.keyboard.press("ArrowRight"); await stands(0, [1, 2], "→ steps on to the missed card")
        await page.keyboard.press("Enter")
        expect((await list(page)).shown, "⏎ shows it").toBe(true)
        await page.keyboard.press("Enter")
      }
      await on(page)
    })
    test(`the control: the list's last due card right leads to ${what}, at once`, async ({ page }) => {
      await listAtItsEnd(page, V.touch, 1, news, true)
      await on(page)
    })
  }
})

test.describe("F1, looking back, more, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // the missed card in mid-deck: the way on is on the card itself, whatever was looked at in between
  test("a miss in mid-deck that finishes its place, a look at what comes before it, back to it: › goes on", async ({ page }) => {
    await lastCard(page, false, true, true)
    const f0 = await front(page), n = (f0.at as number[])[1], at = async () => { const f = await front(page); return [f.cloze, f.place, f.at] }
    await answer(page, false, false)
    expect([f0.at, (await front(page)).done], "premise: this answer finishes the place, on the deck's first card").toEqual([[0, n], true])
    await press(page, `${BAR} .mp`, "‹", false)
    await expect.poll(at, { message: "‹ leads back to what comes before it" }).not.toEqual([null, f0.place, [0, n]])
    await press(page, `${BAR} .mn`, "›", false)
    await expect.poll(at, { message: "› leads on to the missed card" }).toEqual([null, f0.place, [0, n]])
    await press(page, `${BAR} .mn`, "›", false)
    await expect.poll(async () => { const f = await front(page); return f.cloze || f.place }, { message: "› on the missed card goes on" }).not.toBe(f0.place)
    expect((await front(page)).graded, "one grade").toBe(f0.graded + 1)
  })

  // ... and once it has been taken the technique's cards are paged like any other's, or › on that card would lead away at every look back
  test("a list's technique finished by a miss in mid-deck: › on that card goes on to the next one, once; later its cards page like any other's", async ({ page }) => {
    const row = (i: number) => reach(page, `.ng-drill [data-session-row][data-session-idx="${i}"]`, `row ${i + 1}`, false), next = () => reach(page, `${OPEN} .mn`, "›", false)
    const stands = (idx: number, at: number[], what: string) => expect.poll(async () => { const l = await list(page); return [l.phase, l.idx, l.at] }, { message: what }).toEqual(["due", idx, at])
    await listOf(page, [2, 1], false)
    await next(); await stands(0, [1, 2], "premise: the first card passed")
    await reach(page, `${OPEN} [data-mini-reveal]`, "Show", false); await reach(page, `${OPEN} [data-mini-got]`, "Got it", false)
    await stands(0, [0, 2], "premise: the deck comes round to the card passed")
    await reach(page, `${OPEN} [data-mini-reveal]`, "Show", false); await reach(page, `${OPEN} [data-mini-again]`, "Review again", false)
    await page.waitForTimeout(700); await stands(0, [0, 2], "the miss stays")
    await reach(page, `${OPEN} .mt[data-i="1"]`, "the second tick", false); await stands(0, [1, 2], "the tick opens its card")
    await reach(page, `${OPEN} .mp`, "‹", false); await stands(0, [0, 2], "‹ steps back to the missed card")
    await next(); await stands(1, [0, 1], "› on it goes on to the next technique")
    await row(0); await stands(0, [0, 2], "the first one opened again, on that card")
    await next(); await stands(0, [1, 2], "the way on was taken: › steps to the next card")
    await next(); await stands(1, [0, 1], "and from the last card on to what is unfinished, never round")
  })

  // what a session remembers is its own: the next one, on the same technique and the same card, starts from nothing
  test("a miss held in one list leads nowhere in the next: › steps through the cards", async ({ page }) => {
    await listAtItsEnd(page, false, 1, false, false)
    const missed = await page.evaluate(() => { const a = (window as W).__neural, s = a._session, k = s.keys[s.idx]; return a._deckState[k].q as string })
    const k = await page.evaluate(async () => {
      const a = (window as W).__neural, d = a._epochDay(), id = a.newList("Another"), names = ["Upa Escape", "Elbow Escape from Mount"]
      const keys = names.map((t) => { const n = a.nodes.find((x: W) => x.t === t); a.addToList(n.id, id); return a.deckKeyFor(n).key })
      await a.hydrateDecks(keys)
      // every card of the first technique answered today, the missed one where the last session left it
      for (const c of a._cardsOf(a.flashcards.decks[keys[0]])) { const q = a.cardKey(c), r = a.srs[keys[0]][q]; if (!r || r[2] !== d) a.srs[keys[0]][q] = [d + 7, 7, d] }
      a.openListSession(id)
      return keys[0]
    })
    await reach(page, "[data-list-deck-all]", "Go through every card", false)
    const l0 = await list(page), n = (l0.at as number[])[1]
    expect([await page.evaluate((k) => { const a = (window as W).__neural, s = a._session; return s.drillAll && s.keys[s.idx] === k && a._sessionRowDone(s, k) }, k), n > 2], "premise: every card of it, all answered today").toEqual([true, true])
    const at = await page.evaluate(({ k, q }) => { const a = (window as W).__neural; return a._cardsOf(a.flashcards.decks[k]).findIndex((c: W) => c.q === q) }, { k, q: missed })
    expect(at >= 0 && at < n - 1, `premise: the card missed in the other list, with cards ahead (${at + 1} of ${n})`).toBe(true)
    await reach(page, `${OPEN} .mt[data-i="${at}"]`, "its tick", false)
    await reach(page, `${OPEN} .mn`, "›", false)
    const l = await list(page)
    expect([l.idx, l.at, l.ends], "› steps to the next card of the same technique").toEqual([0, [at + 1, n], 0])
  })
})

/** every animation on the page from here on is frozen at its first instant, to be seeked by the test */
async function freeze(page: Page) {
  const c = await page.context().newCDPSession(page)
  await c.send("Animation.enable"); await c.send("Animation.setPlaybackRate", { playbackRate: 0 })
}
/** the one animation of an element by its name, read at five points of its time: how far it stands from its place, and its opacity */
const seek = (page: Page, selector: string, name: string) => page.evaluate(({ sel, name }) => {
  const el = document.querySelector(sel) as HTMLElement, all = el.getAnimations().filter((x) => (x as CSSAnimation).animationName === name)
  if (all.length !== 1) return { runs: all.length, ms: 0, at: [] as W[] }
  const an = all[0], ms = Number(an.effect!.getTiming().duration)
  an.pause()
  return { runs: 1, ms, at: [0, 0.25, 0.5, 0.75, 1].map((f) => {
    an.currentTime = f === 1 ? ms - 1 : ms * f
    const c = getComputedStyle(el), m = new DOMMatrix(c.transform === "none" ? "" : c.transform)
    return [+m.e.toFixed(2), +m.f.toFixed(2), +Math.hypot(m.a, m.b).toFixed(3), +(+c.opacity).toFixed(3)]
  }) }
}, { sel: selector, name })
// [x, y, scale, opacity] at 0, 1/4, 1/2, 3/4 of the time and 1 ms before its end: v1.415.0's own, `ease` over 8 px
const RISE = [[0, 8, 1], [0, 4.73, 1], [0, 1.58, 1], [0, 0.32, 1], [0, 0, 1]]
const still = (r: { at: number[][] }) => r.at.map((x) => x.slice(0, 3))

for (const reduced of [false, true]) test.describe(`F2 and F3, ${reduced ? "reduced motion" : "motion as it is"}`, () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })

  test(`a recall card's answer ${reduced ? "fades in where it stands" : "rises 8 px as it fades, as before"}`, async ({ page }) => {
    if (reduced) await page.emulateMedia({ reducedMotion: "reduce" })
    const j = await cardsPlayer(page)
    await openPractice(page, j, true, false)
    expect(await page.evaluate(() => (window as W).__neural._reducedMotion()), "premise: the app reads the setting").toBe(reduced)
    await page.waitForTimeout(450)
    await freeze(page)
    await press(page, `${BAR} [data-mini-reveal]`, "Show", true)
    const r = await seek(page, ".ng-drill [data-mini-a]", "ngCardIn")
    expect([r.runs, r.ms], "premise: its one entrance, 220 ms").toEqual([1, 220])
    expect(still(r), reduced ? "nothing travels or scales" : "today's rise, point for point").toEqual(reduced ? RISE.map(() => [0, 0, 1]) : RISE)
    expect(r.at.map((x) => x[3]), "and it fades from 0 to 1, as before").toEqual([0, 0.409, 0.802, 0.96, 1])
  })

  test(`the right answer ${reduced ? "is marked where it stands" : "rises 8 px"}, and is never less than whole`, async ({ page }) => {
    if (reduced) await page.emulateMedia({ reducedMotion: "reduce" })
    await lastCard(page, true)
    const right = `.ng-drill [data-practice-mc-opt="${await page.evaluate(() => (window as W).__neural._mc.correct)}"]`
    await holdWalk(page)   // the place's walk would draw the next card over it, 520 ms on
    const before = await page.locator(right).evaluate((el) => +getComputedStyle(el).opacity)
    await freeze(page)
    await answer(page, true, true)
    await expect(page.locator(right)).toHaveAttribute("data-mc-result", "correct")
    const name = await page.locator(right).evaluate((el) => getComputedStyle(el).animationName), r = await seek(page, right, name)
    expect([before, r.runs, r.ms], "premise: whole before the press; its one emphasis, 300 ms").toEqual([1, 1, 300])
    expect(r.at.map((x) => x[3]), "never less than whole while its emphasis plays").toEqual([1, 1, 1, 1, 1])
    expect(still(r), reduced ? "nothing travels or scales" : "today's rise, point for point").toEqual(reduced ? RISE.map(() => [0, 0, 1]) : RISE)
  })
})

test.describe("F4, 390x631, touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  test("Show draws the answers sharp and \"Try again\" blurred, from their first instant to the end, with nothing easing", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, true)
    await page.evaluate(() => { document.querySelectorAll("[data-cloze] .tw").forEach((el) => ((el as W).__old = true)) })
    const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-cloze] [data-cz-row="ask"] .tw')].map((el) => [getComputedStyle(el).filter, el.getAnimations().length, !!(el as W).__old].join(" ")))
    const all = async (what: string) => { const r = await rows(); expect(r.length, "premise: asked moves").toBeGreaterThan(1); expect(new Set(r).size, "premise: one look").toBe(1); return [what, r[0]] }
    await freeze(page)
    for (const [sel, name, look] of [["data-cz-show", "Show", "none"], ["data-cz-hide", "Try again", "blur(5px)"]]) {
      await page.waitForTimeout(450)
      await press(page, `${BAR} [${sel}]`, name, true)
      expect(await all("at once"), `${name}: new nodes, at their look at once`).toEqual(["at once", look + " 0 false"])
      await page.waitForTimeout(300)
      expect(await all("at the end"), `${name}: and at the end`).toEqual(["at the end", look + " 0 false"])
    }
  })
})

// F5, THE MAP STOPS MEASURING FOR A KEY THAT IS GONE (the reader of PR #576, finding 7). `_mapAlone` reads up to four boxes and their
// styles for one reader, the legend's key, which leaves for good after its first 3 s; it was asked on every drawn frame all visit long.
test("F5: once the legend's key is gone, a frame no longer measures for it; while it can show, each frame does", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(4000)
  await j.readerLayoutSettled()
  const frames = (n: number) => page.evaluate((n) => {
    const a = (window as W).__neural, P = Element.prototype, rect = P.getBoundingClientRect, style = window.getComputedStyle, ask = a._mapAlone, c = { asks: 0, reads: 0 }
    P.getBoundingClientRect = function () { c.reads++; return rect.call(this) }
    window.getComputedStyle = function (e: Element, p?: string | null) { c.reads++; return style.call(window, e, p) } as typeof window.getComputedStyle
    a._mapAlone = function () { c.asks++; return ask.call(a) }
    try { for (let i = 0; i < n; i++) a.updateUiShift(1 / 60) } finally { P.getBoundingClientRect = rect; window.getComputedStyle = style; delete a._mapAlone }
    return { gone: a.legendRef.current.hasAttribute("data-gone"), asks: c.asks / n, reads: c.reads / n }
  }, n)
  const after = await frames(10)
  await page.evaluate(() => { const a = (window as W).__neural; a._legendAt = a.now })   // its 3 s taken again
  const during = await frames(10)
  console.log("[F5] layout reads a frame at rest, the key gone and the key due", JSON.stringify([after, during]))
  expect([after.gone, after.asks], "the key gone: nothing is measured for it").toEqual([true, 0])
  expect([during.gone, during.asks], "control: while it can show, once a frame").toEqual([false, 1])
  expect(during.reads - after.reads, "the reads it saves on every drawn frame").toBeGreaterThanOrEqual(2)
})

/** G3 (v1.416.3): ‹ AND ← GIVE ONE ANSWER. On the first place's first card ‹ was off while ← stepped back onto that place's "Guess the
 *  moves" card. ‹ is on whenever ← would step, off when it would not: one function, `_masterBack`, read by the key and the button.
 *  MUTANTS (`fault2-back-*`): back-by-the-old-rule, back-forgets-the-moves → "‹ is on where ← steps"; back-always-on → "‹ off, and ←
 *  does nothing". By hand, in gameplan.js (that runner does not serve it mutated): the moves asked by TAKING the step → "premise: the
 *  session's first card, no moves open" and "→ comes back". NOT KILLED, equivalent: ← not asking `_masterBack`; where it says no, ← has
 *  nowhere to go, and did nothing before it was asked. */
for (const V of SIZES) test.describe(`G3, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })

  /** the ask in front of the player, and whether ‹ is on */
  const ask = (page: Page) => page.evaluate((bar) => {
    const a = (window as W).__neural, s = a._session, m = a._focusedMini(), b = document.querySelector(bar + " .mp") as HTMLButtonElement
    return { place: s.czOpen != null ? "the moves of " + s.czOpen : s.keys[s.idx], card: s.czOpen != null ? 0 : m ? m.at()[0] : -1, on: !!b && !b.disabled }
  }, BAR)
  const where = (x: { place: string; card: number }) => x.place + " #" + x.card
  /** `movesPlayer`, with two cards of each place due as well: a place asks its moves, then its cards */
  async function bothPlayer(page: Page) {
    const j = await movesPlayer(page, PLACES)
    await page.evaluate(async (ps: string[]) => {
      const a = (window as W).__neural, d = a._epochDay()
      for (const k of ps) {
        await a.hydrateDeck(k)
        const qs = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).map((c: W) => a.cardKey(c))
        a.srs[k] = Object.fromEntries(qs.slice(0, 2).map((q: string) => [q, [d - 1, 7, d - 8]]))
      }
      a._saveProgress(); a._flushSave()
    }, PLACES)
    return j
  }
  const key = async (page: Page, k: string) => { await barTakes(page); await page.keyboard.press(k); await page.waitForTimeout(60) }

  test("on the session's first card, moves asked before it, ‹ is on, and a press on it lands where ← lands", async ({ page }) => {
    const j = await bothPlayer(page)
    await openPractice(page, j, V.touch)
    let card = await ask(page)
    expect([card.place.startsWith("the moves of"), card.on], "premise: the first ask is a place's moves, nothing before it").toEqual([true, false])
    for (let n = 0; n < 8 && card.place.startsWith("the moves of"); n++) { await key(page, "ArrowRight"); card = await ask(page) }
    expect([await cz(page), ...(await mini(page)).at.slice(0, 2)], "premise: the session's first card, no moves open").toEqual([null, 0, 0])
    expect(card.on, "‹ is on where ← steps").toBe(true)
    await key(page, "ArrowLeft")
    const byKey = await ask(page)
    expect(byKey.place, "premise: ← steps back onto moves").toMatch(/^the moves of /)
    await key(page, "ArrowRight")
    expect(where(await ask(page)), "premise: → is back on the card").toBe(where(card))
    await press(page, `${BAR} .mp`, "‹", V.touch)
    expect(where(await ask(page)), "a press on ‹ lands where ← landed").toBe(where(byKey))
  })

  for (const [who, moves, asks] of [["its moves, then its cards", true, 9], ["cards alone", false, 6]] as const)
    test(`at every ask of a walk (${who}) ‹ is on exactly where ← steps; at the first it is off, and ← does nothing`, async ({ page }) => {
      const j = await (moves ? bothPlayer(page) : cardsPlayer(page))
      await openPractice(page, j, V.touch, moves)
      const said: [string, boolean, boolean][] = []
      for (let n = 0; n < asks; n++) {
        const here = await ask(page)
        await key(page, "ArrowLeft")
        const left = await ask(page), steps = where(left) !== where(here)
        said.push([where(here), here.on, steps])
        if (steps) { await key(page, "ArrowRight"); expect(where(await ask(page)), "premise: → comes back").toBe(where(here)) }
        await key(page, "ArrowRight")
      }
      const names = said.map((x) => x[0])
      expect([new Set(names).size > 4, names.some((x) => x.startsWith("the moves of")), names.some((x) => !x.startsWith("the moves of"))], `premise: the walk met more than four asks, and the kinds it should (${JSON.stringify(said)})`).toEqual([true, moves, true])
      expect(said[0].slice(1), "the first ask, nothing before it: ‹ off, and ← does nothing").toEqual([false, false])
      expect(said.filter((x) => x[1] !== x[2]), "‹ and ← agree at every ask").toEqual([])
    })
})

/** THE READER'S THREE SMALL FINDINGS ON PR #580 (v1.416.3).
 *  THE MOVES PASSED: a place's "Guess the moves" card passed with ›, every card answered: › was off on the session's last card, no end
 *  card came, and nothing led back to the moves. › leads to the first moves still owed, by the count a place's row shows
 *  (`ngClozeOwed`, master-cloze.src.js); what ends a day, and what is written, have not changed.
 *  THE SECOND TAP: › after a miss on a list's last due card draws the list again under the finger, and on a phone "Go through every
 *  card" came to stand there: a quick second tap took every card of the list in place of its new ones. The list takes no press within
 *  the bar's own hold of such a redraw, by the same stamps (`_held`).
 *  THE COUNTS: that card being read, its row was ticked while the head still said 0/1 and the foot "0 of 1".
 *  RED BEFORE (v1.416.2's build), at the first claim after the premises: every "the moves passed", every "a quick second press", every "a
 *  list's counts". Green on both, as it must be: "a list as it opens holds nothing".
 *  MUTANTS (`fault2-*`): moves-passed-no-way, moves-passed-not-led-to, moves-owed-for-ever, last-answer-forgotten · list-takes-the-second-press,
 *  list-holds-as-it-opens · counts-wait. BY HAND, in gameplan.js, which the runner does not serve mutated: `ngClozeOwed` counting the
 *  day's plan alone → "› is on while a place owes moves"; taking the first place that owes, the day's own or not → "until the day ends ›
 *  leads to the day's own moves". */
for (const V of SIZES) test.describe(`the moves passed, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })

  // `mid`: a card of the second place is passed as well, so the last one open stands in mid-session, answered cards after it
  for (const [how, right, mid] of [["wrong", false, false], ["right", true, false], ["right, in mid-session", true, true]] as const) test(`every card answered, the last one ${how}: › leads back to the moves passed, and with them the session ends, once`, async ({ page }) => {
    await guest(page, V.touch, "auto")
    await page.evaluate(() => { const w = window as W, a = w.__neural, send = a.track.bind(a); w.__sent = []; a.track = (n: string, p: W) => { w.__sent.push(n); return send(n, p) } })
    let seat = "", passed = !mid
    const last = () => page.evaluate(() => {
      const a = (window as W).__neural, s = a._session, m = a._focusedMini(), open = s.live.rows.flatMap((r: W) => r.remaining.map((q: string) => r.key + " " + q))
      return open.length === 1 && open[0] === s.keys[s.idx] + " " + a.cardKey(m.card())
    })
    for (let n = 0; ; n++) {
      expect(n, "premise: the session's last card within the steps allowed").toBeLessThan(90)
      const at = await ask(page)
      if (!at) { await page.waitForTimeout(150); continue }
      if (typeof at === "string") {
        // the first moves passed unseen; any others shown and left with ›, which grades them
        if (!seat) seat = at
        else await press(page, `${BAR} [data-cz-show]`, "Show", V.touch)
        await press(page, `${BAR} .mn`, "›", V.touch)
        await expect.poll(() => ask(page), { message: "premise: › left the moves" }).not.toBe(at)
        continue
      }
      if (await last()) break
      const pass = !passed && (await page.evaluate(() => (window as W).__neural._session.idx)) === 1
      await leave(page, V.touch, !pass)
      if (pass) passed = true
    }
    expect([seat.startsWith("cloze "), passed], "premise: the first place's moves were asked, and passed; and the second place's card").toEqual([true, true])
    expect(await page.evaluate(() => { const s = (window as W).__neural._session; return s.idx === s.keys.length - 1 }), "premise: where the last open card stands").toBe(!mid)
    const state = () => page.evaluate(() => { const w = window as W; return [document.querySelectorAll("[data-session-complete]").length, w.__sent.filter((x: string) => x === "neural_session_completed").length] })
    const here = await ask(page), graded = (await front(page)).graded
    await answer(page, right, V.touch)
    await expect.poll(async () => (await front(page)).graded, { message: "premise: the answer took" }).toBe(graded + 1)
    await page.waitForTimeout(900)
    expect([await ask(page), await state()], "the card stays, and the day is not done: its moves are owed").toEqual([here, [0, 0]])
    await expect(page.locator(`${BAR} .mn`), "› is on while a place's moves are owed").toBeEnabled()
    await press(page, `${BAR} .mn`, "›", V.touch)
    await expect.poll(() => ask(page), { message: "› leads to the moves passed" }).toBe(seat)
    expect((await front(page)).graded, "nothing written by the way there").toBe(graded + 1)
    await press(page, `${BAR} [data-cz-show]`, "Show", V.touch)
    await press(page, `${BAR} .mn`, "›", V.touch)
    await expect.poll(state, { message: "the moves answered, the session ends, once" }).toEqual([1, 1])
    // and with nothing owed anywhere › is off on the session's last card, as it was
    for (let n = 0; n < 60 && (await page.locator(`${BAR} .mn`).isEnabled()); n++) await press(page, `${BAR} .mn`, "›", V.touch)
    await expect(page.locator(`${BAR} .mn`), "nothing owed anywhere: › is off at the session's end").toBeDisabled()
    expect([await page.evaluate(() => { const s = (window as W).__neural._session; return s.idx === s.keys.length - 1 }), await state()], "and that is the last card's, the day ended once").toEqual([true, [1, 1]])
  })
})

/** NOTHING PASSED AT ALL: the places after the session's last card had moves to ask, → stepped on to them, and › was off (found while
 *  this was tested). The day's own moves come before those a place owes beyond the day */
test("the moves passed: moves after the session's last card are led to by ›, the day's own first; the day ended, those a place still owes", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = await movesPlayer(page, PLACES, 14)
  await page.evaluate(async (ps: string[]) => {   // four cards of each place too, worth more than some of its moves
    const a = (window as W).__neural, d = a._epochDay()
    for (const k of ps) { await a.hydrateDeck(k); a.srs[k] = Object.fromEntries(a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, 4).map((c: W) => [a.cardKey(c), [d - 40, 60, d - 100]])) }
    a._saveProgress(); a._flushSave()
  }, PLACES)
  await openPractice(page, j, false)
  /** the open moves' place, the end card, and the places with moves left: the day's own, and all that is owed */
  const state = () => page.evaluate(() => {
    const a = (window as W).__neural, s = a._session, day = a._epochDay(), left = (l: W[]) => [...new Set(l.filter((m) => { const r = ((a.moves || {})[m.key] || {})[m.move]; return !(Array.isArray(r) && r[2] === day) }).map((m) => m.seat as string))]
    return { cz: s.czOpen as string | null, last: s.czOpen == null && s.idx === s.keys.length - 1, end: document.querySelectorAll("[data-session-complete]").length, cards: s.live.total, day: left(s.plan.moves), owed: left([...s.owedMoves.values()].flat()) }
  })
  const strays: string[] = []
  let led = 0
  for (let n = 0; n < 40; n++) {
    const s = await state(), g = (await mini(page)).graded
    if (s.end) break
    if (s.cz && !s.day.includes(s.cz)) strays.push(s.cz)
    // (a card answered already, met again on the way to the next moves, is passed)
    const card = !s.cz && !(await page.evaluate(() => { const a = (window as W).__neural, s = a._session; return a._gradedToday(s.keys[s.idx], a._focusedMini().card()) }))
    if (s.cz || card) await press(page, `${BAR} ${s.cz ? "[data-cz-show]" : "[data-mini-reveal]"}`, "Show", false)
    if (card) { await press(page, `${BAR} [data-mini-got]`, "Got it", false); await expect.poll(async () => (await mini(page)).graded).toBeGreaterThan(g); await page.waitForTimeout(700); continue }
    if (s.last && s.day.length) { led++; await expect(page.locator(`${BAR} .mn`), "› is on at the session's last card while the day still asks moves").toBeEnabled() }
    await press(page, `${BAR} .mn`, "›", false)
  }
  expect(led, "premise: the session's last card came before some of the day's moves").toBeGreaterThan(0)
  expect(strays, "until the day ends › leads to the day's own moves").toEqual([])
  const s = await state()
  expect([s.end, s.day, s.cards > 0, s.owed.length > 0], "premise: the day ended, with cards in it, and a place still owes moves").toEqual([1, [], true, true])
  for (let n = 0; n < 20 && !(await state()).last; n++) await press(page, `${BAR} .mn`, "›", false)
  await expect(page.locator(`${BAR} .mn`), "› is on while a place owes moves").toBeEnabled()
  await press(page, `${BAR} .mn`, "›", false)
  await expect.poll(async () => s.owed.includes((await state()).cz || ""), { message: "› leads to the moves still owed" }).toBe(true)
  expect((await state()).end, "the day stays ended").toBe(1)
})

for (const V of [...SIZES, { w: 390, h: 844, touch: true }]) test.describe(`a list drawn again under the finger, ${V.w}x${V.h}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })
  for (const [what, news, sel] of [["Go through every card", true, "[data-list-deck-all]"], ["Close", false, "[data-session-complete] > button:last-child"]] as const)
    test(`a quick second press on the last › does not take "${what}"; 450 ms on it acts`, async ({ page }) => {
      await listOf(page, [1], news)
      const n = await page.evaluate(() => (window as W).__neural._session.review.more as number)
      await reach(page, `${OPEN} [data-mini-reveal]`, "Show", V.touch)
      await reach(page, `${OPEN} [data-mini-again]`, "Review again", V.touch)
      await page.evaluate(async (sel) => { for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r)); document.querySelector(sel)!.scrollIntoView({ block: "center" }) }, `${OPEN} .mn`)
      // what the redraw brings under the finger is a matter of a few pixels (met as it stood at 390x631 and 390x844, one due card, the
      // least scroll), so the control is moved there once the first press is done; both presses are real
      await page.evaluate((sel) => window.addEventListener("click", (e) => setTimeout(() => {
        const b = document.querySelector(sel) as HTMLElement, r = b.getBoundingClientRect()
        b.style.translate = `${e.clientX - r.left - r.width / 2}px ${e.clientY - r.top - r.height / 2}px`
      }), { capture: true, once: true }), sel)
      const met = await twice(page, `${OPEN} .mn`, 0.5, V.touch)
      expect(met[1], "premise: the list was drawn again, and the control stood under the finger").toBe(what)
      await page.waitForTimeout(450)
      const now = () => page.evaluate(() => { const s = (window as W).__neural._session; return !s ? "closed" : !s.review ? "every card" : s.review.phase + " " + (document.querySelector("[data-session-complete]") ? "ended" : s.review.count) })
      expect(await now(), "what › asked for, and nothing more").toBe(news ? "new " + n : "due ended")
      await page.evaluate((sel) => { (document.querySelector(sel) as HTMLElement).style.translate = "" }, sel)
      await reach(page, sel, what, V.touch)
      await expect.poll(now, { message: "after the hold it acts" }).toBe(news ? "every card" : "closed")
    })
})
test("a list as it opens holds nothing: \"Go through every card\" takes a press the moment it is there", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await page.evaluate(async () => {
    const w = window as W, a = w.__neural, id = a.newList("My guard"), node = a.nodes.find((x: W) => x.t === "Upa Escape"), k = a.deckKeyFor(node).key
    a.addToList(node.id, id); await a.hydrateDeck(k)
    const seen = new MutationObserver(() => { const b = document.querySelector("[data-list-deck-all]") as HTMLElement | null; if (b) { seen.disconnect(); w.__pressed = true; b.click() } })
    seen.observe(document.body, { subtree: true, childList: true })
    a.openPane("explore"); a.openListSession(id)
  })
  await expect.poll(() => page.evaluate(() => (window as W).__pressed), { message: "premise: the list opened with its button", timeout: 20_000 }).toBe(true)
  expect(await page.evaluate(() => (window as W).__neural._session.drillAll), "the press was taken").toBe(true)
})

for (const V of SIZES) test.describe(`a list's counts, ${V.w}x${V.h}, ${V.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: V.w, height: V.h }, ...(V.touch ? { hasTouch: true, isMobile: true } : {}) })
  for (const rows of [1, 2] as const) test(`${rows === 1 ? "one technique" : "two techniques"}, the last card missed: the ticks, the head and the foot say one number at every moment`, async ({ page }) => {
    await listOf(page, rows === 1 ? [2] : [1, 1], false)
    // read after every change of the page, once whoever made it is done: ticks, the head's count, the foot's
    await page.evaluate(() => {
      const w = window as W, seen: string[] = (w.__counts = [])
      const read = () => {
        const s = w.__neural._session; if (!document.querySelector(".ng-drill [data-session-row]")) return
        const head = [...w.__neural.drillHeadRef.current.querySelectorAll("span")].map((e: W) => e.textContent.match(/^(\d+)\/(\d+)$/)).filter(Boolean).map((m: W) => m[1] + " of " + m[2]).join(), foot = document.querySelector("[data-session-foot] span")!.textContent
        const now = [document.querySelectorAll(".ng-drill [data-session-tick]").length + " of " + s.keys.length, head, foot].join(" | ")
        if (seen[seen.length - 1] !== now) seen.push(now)
      }
      read(); new MutationObserver(read).observe(document.querySelector(".ng-drill")!, { subtree: true, childList: true, characterData: true, attributes: true })
    })
    const spot = async () => { const l = await list(page); return JSON.stringify([l.idx, l.at]) }, was = await spot()
    await reach(page, `${OPEN} [data-mini-reveal]`, "Show", V.touch)
    await reach(page, `${OPEN} [data-mini-got]`, "Got it", V.touch)
    await expect.poll(spot, { message: "premise: the second due card", timeout: 15_000 }).not.toBe(was)
    await reach(page, `${OPEN} [data-mini-reveal]`, "Show", V.touch)
    await reach(page, `${OPEN} [data-mini-again]`, "Review again", V.touch)
    await page.waitForTimeout(700)
    const l = await list(page)
    expect([l.idx, l.shown, l.ends], "premise: the missed card is still being read").toEqual([rows - 1, true, 0])
    const say = (k: number) => Array(3).fill(`${k} of ${rows}`).join(" | ")
    expect(await page.evaluate(() => (window as W).__counts), "one number, whichever is read").toEqual(rows === 1 ? [say(0), say(1)] : [say(0), say(1), say(2)])
  })
})

/** THE RULESET CHANGED IN MID-SESSION (v1.424.5). A session under way keeps the plan it was made with, so changed from gi to no-gi it held
 *  moves no-gi does not deal. A place that owed only such moves had no "Guess the moves" card to open, yet it counted as owing them: the ›
 *  before it stayed lit and did nothing, or, where the day began with them, every card was answered and the day never ended. A move is
 *  asked, and holds the day's end, only where the ruleset played now deals it (`_moveOwed`). The day here is answered whole, whatever else
 *  the plan put in it (new moves of other places too). The rule itself, both rulesets and both lists: tests/master_cloze.test.mjs.
 *  RED BEFORE (v1.424.4's build): the same walk, every card answered, and no end card. MUTANT: `small-day-held-by-the-other-ruleset`
 *  → "the end card comes, once". */
test("gi changed to no-gi in mid-session, a place owing only moves no-gi does not deal: no lit › is dead, and the day ends once", async ({ page }) => {
  test.setTimeout(240_000)
  await page.setViewportSize({ width: 1440, height: 900 })
  const FIRST = "Mount|Bottom", GI = "Open Guard|Bottom"
  const j = await movesPlayer(page, [])
  const only = await page.evaluate(async ([first, place]: string[]) => {
    const a = (window as W).__neural, d = a._epochDay(), i = a.nodeForKey(place), st = a._ordById.get(a.siteIdOf(a.nodes[i].id)) + "/bottom"
    const dealt = (f: string) => { a.setGiMode(f); return new Map([...(a._ratingGame(f).seats.get(st) || [])].filter(([, w]: W) => typeof w === "number")) }
    const no = dealt("nogi"), only = [...dealt("gi").keys()].filter((m) => !no.has(m))   // back in gi, where the session is made
    a.moves = { [st]: Object.fromEntries(only.map((m, n) => [m, [d - 1 - n, 365, d - 366 - n, 1, 365, 365]])) }; a._movesRev = (a._movesRev || 0) + 1
    for (const [k, n] of [[first, 4], [place, 2]] as [string, number][]) { await a.hydrateDeck(k); a.srs[k] = Object.fromEntries(a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, n).map((c: W) => [a.cardKey(c), [d - 40, 60, d - 100]])) }
    a._saveProgress(); a._flushSave()
    const w = window as W, send = a.track.bind(a); w.__sent = []; a.track = (n: string, p: W) => { w.__sent.push(n); return send(n, p) }
    return only
  }, [FIRST, GI])
  expect(only.length, "premise: the place is dealt moves in gi that no-gi does not deal it").toBeGreaterThan(0)
  await openPractice(page, j, false, false)
  const now = () => page.evaluate((bar) => {
    const a = (window as W).__neural, s = a._session, m = a._focusedMini(), b = document.querySelector(bar + " .mn") as HTMLButtonElement, c = s.czOpen != null ? s.cz.get(s.czOpen) : null
    const seats = a._ratingGame("nogi").seats, asked = c ? c.rows.filter((r: W) => r.ask) : []
    return { cz: (s.czOpen ?? null) as string | null, open: !!(c || m), at: JSON.stringify([s.czOpen ?? null, s.idx, m ? m.at() : null]), lit: !!b && !b.disabled, answered: c ? !!c.done : !!m?.card && a._gradedToday(s.keys[s.idx], m.card()),
      not: asked.filter((r: W) => typeof seats.get(r.st)?.get(r.mv) !== "number").map((r: W) => [s.czOpen, r.mv]),
      end: document.querySelectorAll("[data-session-complete]").length, sent: (window as W).__sent.filter((x: string) => x === "neural_session_completed").length }
  }, BAR)
  const step = async (sel: string, what: string) => { await press(page, `${BAR} ${sel}`, what, false); await page.waitForTimeout(80) }
  // a grade's walk to the next card is over when that card is open, or the end card stands; 0.7 s and it leads nowhere (v1.424.7: that was the pause after every grade)
  const walked = async (from: string) => { for (const t0 = Date.now(); Date.now() - t0 < 700; await page.waitForTimeout(50)) { const s = await now(); if (s.end || (s.open && s.at !== from)) return } }
  // the session is under way and keeps its plan; the place's moves, where the day begins with them, are passed: still owed, and none is open
  for (let n = 0; n < 4 && (await now()).cz; n++) await step(".mn", "›")
  await step(".mn", "›")
  expect((await now()).cz, "premise: a card is open, not a place's moves").toBeNull()
  expect(await page.evaluate((k) => (window as W).__neural._session.plan.moves.filter((m: W) => m.seat === k).length, GI), "premise: the day asks the place's moves").toBeGreaterThan(0)
  await page.evaluate(() => (window as W).__neural.setGiMode("nogi"))
  // every card answered, moves cards of other places too: Show, Got it, or for moves Show and the › that grades; from the last one back with ‹ to those passed
  const walk: string[] = [], dead: string[] = [], not: W[] = []
  let back = false
  for (let n = 0; n < 90 && !(await now()).end && !dead.length; n++) {
    const at = await now(); walk.push(at.at); not.push(...at.not)
    // no card is open, and none comes: the list is the page, as it is once the last card is answered; the end card stands on it, or the day never ends
    if (!at.open) { await page.waitForTimeout(1500); if ((await now()).open) continue; break }
    if (!at.answered) {
      if (at.cz) { await step("[data-cz-show]", "Show"); await step(".mn", "› after Show"); await walked(at.at); continue }
      const g = (await mini(page)).graded
      await step("[data-mini-reveal]", "Show"); await step("[data-mini-got]", "Got it")
      await expect.poll(async () => (await mini(page)).graded, { message: "premise: the grade took" }).toBeGreaterThan(g); await walked(at.at)
      continue
    }
    if (!at.lit) { if (back) break; back = true }
    if (back && (await page.locator(`${BAR} .mp`).isDisabled())) break
    await step(back ? ".mp" : ".mn", back ? "‹" : "›")
    if (!back && !(await now()).end && (await now()).at === at.at) dead.push(at.at)
  }
  const e = await now(), trail = JSON.stringify({ e, walk })
  if (process.env.NG_TRAIL) console.log("TRAIL", trail)
  expect(dead, `every lit › leads somewhere (${trail})`).toEqual([])
  expect(not, "no move is asked that no-gi does not deal").toEqual([])
  expect([e.end, e.sent], `every card answered: the end card comes, once (${trail})`).toEqual([1, 1])
  expect(await page.evaluate((k) => { const a = (window as W).__neural, st = a._ordById.get(a.siteIdOf(a.nodes[a.nodeForKey(k)].id)) + "/bottom"; return Object.values(a.moves[st]).map((r: W) => r[1]) }, GI), "the moves' rows are as they were, for gi").toEqual(only.map(() => 365))
})
