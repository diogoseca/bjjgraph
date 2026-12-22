import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { barTakes, journey } from "../dsl"

/** FAULTS (v1.416.2): faults of the practice card, found by pressing today's app. The BUILT page, real presses at measured points.
 *  F6, A SECOND PRESS NEVER GRADES THE CARD. The foot's one bar is redrawn at once by a press, so the second of two quick presses
 *  met another control than the first: "Try again" shrinks and "Not known ›" grows over its right third (graded not known, and
 *  walked on), → a moment after "Try again" did the same, and a recall card's Show splits into "Review again" and "Got it" in its
 *  own box (graded, at every point of it). The rule: after a redraw that changes what stands in the bar, no control of it takes a
 *  press for 400 ms, pointer and key alike (`_barTakes`, app.src.jsx, the one answer). A press in the hold is dropped, not kept
 *  for later; one after it acts as before.
 *  RED BEFORE (v1.415.0's build): each "writes nothing" test, both sizes. The controls (450 ms apart) green on both.
 *  F1, A WRONG ANSWER ON THE CARD THAT FINISHES A PLACE CAN BE READ. The right answer was marked, and 520 ms later the session had
 *  walked on to the next place. Now a miss there waits as a miss on any other card does, for the press that moves on from any other
 *  card (›, →, ⏎), and that press starts the same walk; on the session's very last card, where › is off, the held walk switches it
 *  on (the first version did not, and no test saw it: a phone had no way on). A right answer keeps the walk it had: one timer of 520 ms, read and fired
 *  by the test, never waited for.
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
 *  miss-graded-at-the-press, miss-graded-twice · walk-lost-to-a-landing, press-forgets-the-walk, held-walk-without-next, list-miss-redrawn · reduced-card-travels,
 *  reduced-right-travels · right-blinks · no-hold, grades-act-in-the-hold, arrow-acts-in-the-hold · hold-too-long,
 *  hold-too-long-keys (a press made after the hold swallowed) · key-measured-when-gone. BY HAND, in gameplan.js, which the runner
 *  does not serve mutated: the cloze's › acting inside the hold (red here, "the second press on "Try again" wrote nothing"), and its
 *  flip (red in practice-reader-fixes.spec.ts, H1).
 *  NOT KILLED: F4 has no mutant. Its rule put back changes nothing on screen, which is why it went. */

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
/** two real presses at one point, 140 ms apart: when each came down, and on which of the bar's controls */
async function twice(page: Page, selector: string, at: number, touch: boolean) {
  const p = await page.evaluate(({ s, at }) => {
    const w = window as W, r = document.querySelector(s)!.getBoundingClientRect()
    w.__downs = []
    window.addEventListener("pointerdown", (e) => w.__downs.push([performance.now(), ((e.target as HTMLElement).closest("button")?.textContent || "none").trim()]), true)
    return { x: r.left + r.width * at, y: r.top + r.height / 2 }
  }, { s: selector, at })
  const one = () => (touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y))
  await one(); await page.waitForTimeout(140); await one()
  const d = await page.evaluate(() => (window as W).__downs as [number, string][])
  expect(d.length === 2 && d[1][0] - d[0][0] < 400, `premise: two presses under 400 ms apart (${JSON.stringify(d)})`).toBe(true)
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
    expect([on[0].slice(0, 9), on[1]], "premise: the second press came down on what the first one's redraw put there").toEqual(["Try again", "Not known ›"])
    await page.waitForTimeout(450)   // dropped, not kept for later
    const c1 = (await cz(page))!
    expect((await record(page)) === r0, "the second press on \"Try again\" wrote nothing").toBe(true)
    expect([c1.seat, c1.shown, c1.again, c1.done], "the same card, covered again, not graded").toEqual([c0.seat, false, true, false])
    await press(page, `${BAR} [data-cz-step]`, "Not known ›", V.touch, true)
    expect(await written(page, c0.asked), "a press after the hold acts: every asked move not known, once").toEqual({ had: 0, not: c0.asked.length })
  })

  test("the keys keep the same hold: Space (\"Try again\"), then → or ⏎ 140 ms on, writes nothing; 450 ms on each acts", async ({ page }) => {
    const c0 = await shown(page), r0 = await record(page)
    await page.keyboard.press("Space")
    await page.waitForTimeout(140)
    await page.keyboard.press("ArrowRight"); await page.keyboard.press("Enter")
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

/** a guest who has never played, on multiple choice, at the first place's cards; every one but the last answered right. `end`: at the
 *  session's LAST place instead, the places before it passed over with ›, unanswered */
async function lastCard(page: Page, touch: boolean, first = false, end = false) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = journey(page, { answerMode: "mc" })
  await j.boot("/")
  await ready(page)
  await press(page, ".ng-logo", "open the drawer", touch)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-master-dock]"), "the first ask is open").toBeVisible({ timeout: 30_000 })
  // what asks now: a cloze, a card's place in its deck, or nothing yet. The plan lands twice in the first second or two and draws the
  // open card anew, so the first ask is taken once it has stood 700 ms; and nothing is pressed while nothing asks, or the › meant for
  // an empty page skips the card that has just landed, unanswered
  const ask = () => page.evaluate(() => { const a = (window as W).__neural, s = a._session, m = a._focusedMini(); return s.czOpen != null ? "cloze " + s.czOpen : m ? (m.at() as number[]) : null })
  let was = ""
  await expect.poll(async () => { const now = JSON.stringify([await ask(), await page.evaluate(() => !!(window as W).__neural._session.plan)]), same = now === was && !/null|false/.test(now); was = now; return same }, { message: "premise: the first ask has settled", intervals: [700], timeout: 30_000 }).toBe(true)
  const before = () => page.evaluate(() => { const s = (window as W).__neural._session; return s.idx < s.keys.length - 1 })
  for (let n = 0; n < (end ? 90 : 40); n++) {
    const at = await ask()
    if (!at) { await page.waitForTimeout(150); continue }
    if (typeof at !== "string" && !(end && await before())) {
      await expect(page.locator(OPT).first(), "premise: the card asks multiple choice").toBeVisible({ timeout: 30_000 })
      const last = at[0] === at[1] - 1
      if (last && !first) return j
      // `first`: the deck's first card is passed over with ›, the others answered, and ‹ comes back to it: the one left, in mid-deck
      if (!first || at[0] > 0) await answer(page, true, touch)
      // each must take, or the deck is not finished by the last one and there is no walk to test
      if (!first || at[0] > 0) await expect(page.locator(`${OPT}[data-mc-result="correct"]`).first(), "premise: the answer took").toBeVisible()
      if (last) {
        for (let k = at[0]; k > 0; k--) { await press(page, `${BAR} .mp`, "‹", touch); await expect.poll(ask, { message: "premise: ‹ steps back in the deck" }).toEqual([k - 1, at[1]]) }
        return j
      }
    }
    const spot = async () => JSON.stringify([await page.evaluate(() => (window as W).__neural._session.idx), await ask()]), was = await spot()
    await press(page, `${BAR} .mn`, "›", touch)
    await expect.poll(spot, { message: "premise: › moved on" }).not.toBe(was)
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
  return { place: a._masterSeatOf(s, s.keys[s.idx]), cloze: s.czOpen, q: document.querySelector(".ng-drill [data-mini-q]")?.textContent || "", at: m ? m.at() : null, marks, graded: a.practiceToday().done,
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

  // the session's LAST place, an earlier one unfinished: no ask follows this card, so › is off on it, and the walk leads BACK. A miss
  // that holds that walk must switch › on, or nothing on the screen moves on (a phone has no → key)
  test("a wrong answer on the session's very last card, an earlier place unfinished: › is on, and opens that place", async ({ page }) => {
    await lastCard(page, V.touch, false, true)
    const f0 = await front(page), off = () => page.evaluate((s) => (document.querySelector(s) as HTMLButtonElement).disabled, `${BAR} .mn`)
    const seats = await page.evaluate(() => { const a = (window as W).__neural, s = a._session; return { idx: s.idx, n: s.keys.length, open: s.keys.findIndex((k: string) => !a._sessionRowDone(s, k)) } })
    expect([seats.idx, seats.open >= 0 && seats.open < seats.n - 1, await off()], "premise: the last place's last card, an earlier place unfinished, › off").toEqual([seats.n - 1, true, true])
    await answer(page, false, V.touch)
    const f1 = await front(page)
    expect([f1.marks, f0.done, f1.done], "premise: the miss is marked, and finishes the place").toEqual(["correct wrong", false, true])
    expect(await off(), "› is on: the held walk is its press").toBe(false)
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

  // the finishing answer need not be the deck's last card: there › steps to the deck's next card on any other day, so only the held
  // walk opens the next place. The plan's landing draws the session's cards anew through the same opener as a press (`_practiceRefill`)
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
