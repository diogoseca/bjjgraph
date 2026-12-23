import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { barTakes, journey, masterListSeam } from "../dsl"

/** THE READER OF PR #526 (v1.400.0), FIXED AS COBBLER RULED (10 Dec 2026). The BUILT page, real presses at measured points.
 *  H1 (High; the owner's rule: a mis-tap must not send a year-old move back to one day with no way back). Show turns into "Try
 *  again" in the same box, so the second click of a double click, the second tap of a double tap, a held Space (its repeats) or a
 *  held ⏎ acted on a card nobody had looked at: "Try again" set the card's `again` with nothing on screen, and the next Show + ›
 *  wrote EVERY asked move as not had, back to one day; a held ⏎ graded clozes never seen as had. Fixed: a flip within 400 ms of
 *  the last is none (master-cloze.src.js `ngClozeFlip`); a held key's repeat (`_keyRepeat`) never acts on a practice card or a
 *  cloze (app.src.jsx `_onKey`); and once "Try again" is pressed, › writes every asked move not known: a plain › since v1.416.2 (the
 *  owner, 22 Dec 2026, on a phone's screenshot: the arrow as it was before Show), so only its accessible name says it before the press.
 *  The players' moves were known for a YEAR (365-day intervals), as the rule's own words have it.
 *  M1: a session whose last ask is a cloze: › grades it and leads on, to the list (`_masterList`, dev's "Next · the list").
 *  M2: the card's look reaches no other session: a System's review keeps its card dots and its tag chip's place; and a
 *  multiple choice's result is announced again (its `aria-live` region drawn, not `display:none`).
 *  L1: ← → on the list open nothing (on the goal-met list → started another round).
 *  L6, BACK TO THE OWNER'S U262 a (7 Dec 2026; Cobbler's re-check ruling, 14 Dec: his answer outranks the ruling of 10 Dec that
 *  made the ✕ keep the session, as on dev): while a practice card is up the sidebar's ✕ ("Fold the practice card") FOLDS THE
 *  CARD, as the dimmed part's press does, and the sidebar stays open on what it showed; with no card up the ✕ is "Close panel"
 *  again and closes the drawer. Esc is unchanged (it shuts the drawer and keeps the session, master-list.spec.ts). THE PHONE'S
 *  CONSEQUENCE, named and measured here at 390x631: the ✕ over a card does not hide the drawer, which stays up over 343 of the
 *  screen's 390 px (from its left edge; at 1440 it is a 360 px side panel); a second ✕ does. RED BEFORE on 417f86355's build
 *  (L6's ✕, "Close panel", the drawer shut, the session kept): at "named for what it does while a card is up" at both sizes.
 *  R1 (the re-check): two separate ⏎ presses within 400 ms on a cloze, the first its Show, graded every asked move "had" after a
 *  look nobody had: ⏎ steps only 400 ms after the last flip (since v1.416.2 the bar's one hold, app.src.jsx `_barTakes`). RED WITHOUT
 *  THE GUARD (on 417f86355's build, and the guard taken out of this build's source, built, gameplan.js 114423c0 served): at
 *  "the first ⏎ showed the cloze, and it is still the one open, ungraded" (the second ⏎, 161 ms on, graded it and stepped on).
 *  RED BEFORE (b49e0d25e's build, 10 Dec): each test at its first claim; the repro counts are in the archive's "Reader fixes".
 *  MUTANTS (H1, one per guard, on the served bundle, sha256 read): the 400 ms guard off → both double presses red; the repeat
 *  guard off → both held keys red; the label off → "› says Not known" red. */

type W = any
const DAY = 20774
const SERVED = resolve(__dirname, "../../source/public/static/neural")
const BAR = "[data-master-bar]"

/** a press at the control's measured centre, which must be the control under the point */
async function press(page: Page, selector: string, what: string, touch: boolean) {
  await barTakes(page)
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
/** what is written today for these moves: how many had, how many not, and the intervals they now hold */
const written = (page: Page, moves: [string, string][]) => page.evaluate(({ ms, d }) => {
  const a = (window as W).__neural, rows = ms.map(([st, mv]: [string, string]) => ((a.moves || {})[st] || {})[mv]).filter((r: W) => Array.isArray(r) && r[2] === d)
  return { had: rows.filter((r: W) => r[3] === 1).length, not: rows.filter((r: W) => r[3] !== 1).length, ivl: [...new Set(rows.map((r: W) => r[1]))].sort() }
}, { ms: moves, d: DAY })
/** every move answered today, whichever cloze asked it */
const answeredToday = (page: Page) => page.evaluate((d) => {
  const a = (window as W).__neural, rows = Object.values(a.moves || {}).flatMap((m: W) => Object.values(m)).filter((r: W) => Array.isArray(r) && r[2] === d)
  const s = a._session, graded = s && s.cz ? [...s.cz.values()].filter((c: W) => c.done).length : 0
  return { rows: rows.length, had: rows.filter((r: W) => r[3] === 1).length, graded }
}, DAY)
/** a key held down: the first keydown, then `n` repeats ~33 ms apart (Playwright marks a keydown of a key already down `repeat`) */
async function hold(page: Page, key: string, n = 36) {
  await page.keyboard.down(key)
  for (let i = 0; i < n; i++) { await page.waitForTimeout(33); await page.keyboard.down(key) }
  await page.keyboard.up(key)
}
const note = (what: string, v: unknown) => { test.info().annotations.push({ type: "repro", description: what + " " + JSON.stringify(v) }); console.log("REPRO " + what + " " + JSON.stringify(v)) }

const PLACES = ["Mount|Bottom", "Side Control|Bottom", "Closed Guard|Bottom"]

test.describe("H1, 1440x900, mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("H1: a double click on Show is one Show; Show again and › write every move had", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, false)
    const c0 = (await cz(page))!
    const at = await centre(page, `${BAR} [data-cz-show]`)
    expect(at.ok, `premise: Show is under the point (${at.why})`).toBe(true)
    await page.mouse.dblclick(at.x, at.y)
    await page.waitForTimeout(450)
    const c1 = (await cz(page))!
    // the player sees the card as it is and shows it again if it is blurred, then leads on
    if (!c1.shown) await press(page, `${BAR} [data-cz-show]`, "Show (again)", false)
    const step = await page.locator(`${BAR} [data-cz-step]`).textContent()
    await press(page, `${BAR} [data-cz-step]`, "›", false)
    const w = await written(page, c0.asked)
    note("double click on Show:", { after: c1, step, asked: c0.asked.length, written: w })
    expect(c1.again, "H1: the second click of the double click marked nothing (no \"Try again\")").toBe(false)
    expect(w, "H1: › writes every asked move had, the year kept").toEqual({ had: c0.asked.length, not: 0, ivl: expect.any(Array) })
  })

  test("H1: a held Space is one Show; › then writes every move had", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, false)
    const c0 = (await cz(page))!
    expect(await page.evaluate(() => { const s = (window as W).__neural._session; return document.activeElement === s.czHost }), "premise: the cloze holds the keys").toBe(true)
    await hold(page, "Space")
    await page.waitForTimeout(450)
    const c1 = (await cz(page))!
    if (!c1.shown) await press(page, `${BAR} [data-cz-show]`, "Show (again)", false)
    await press(page, `${BAR} [data-cz-step]`, "›", false)
    const w = await written(page, c0.asked)
    note("held Space (1 + 36 repeats):", { after: c1, asked: c0.asked.length, written: w })
    expect([c1.shown, c1.showN, c1.again], "H1: a held Space is one Show: shown once, nothing marked").toEqual([true, 1, false])
    expect(w, "H1: › writes every asked move had").toEqual({ had: c0.asked.length, not: 0, ivl: expect.any(Array) })
  })

  test("H1: a held ⏎ on a cloze is one Show; it grades nothing", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, false)
    const c0 = (await cz(page))!
    const before = await answeredToday(page)
    expect(before.rows, "premise: nothing answered today").toBe(0)
    await hold(page, "Enter")
    await page.waitForTimeout(300)
    const c1 = await cz(page), after = await answeredToday(page)
    note("held Enter (1 + 36 repeats):", { first: c0.seat, now: c1 && c1.seat, after })
    expect(after, "H1: a held ⏎ grades no cloze the player never saw").toEqual({ rows: 0, had: 0, graded: 0 })
    expect(c1 && [c1.seat, c1.shown, c1.showN], "H1: the first cloze, shown once").toEqual([c0.seat, true, 1])
  })

  test("R1: two separate ⏎ presses about 150 ms apart on a cloze: the first shows, the second writes nothing; a ⏎ 450 ms on steps", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, false)
    const c0 = (await cz(page))!
    expect(await page.evaluate(() => { const s = (window as W).__neural._session; return document.activeElement === s.czHost }), "premise: the cloze holds the keys").toBe(true)
    // each ⏎'s keydown, as the page gets it: two presses (a keydown and a keyup each), not a held key's repeat
    await page.evaluate(() => { const w = window as W; w.__enter = []; window.addEventListener("keydown", (e) => { if (e.key === "Enter") w.__enter.push([Math.round(performance.now()), e.repeat]) }, true) })
    const record = () => page.evaluate(() => JSON.stringify((window as W).__neural.moves || {}))
    const r0 = await record()
    await page.keyboard.press("Enter")
    await page.waitForTimeout(150)
    await page.keyboard.press("Enter")
    await page.waitForTimeout(300)
    const keys = await page.evaluate(() => (window as W).__enter as [number, boolean][])
    const c1 = (await cz(page))!, r1 = await record()
    note("two ⏎ presses on a cloze:", { keydowns: keys, gap: keys.length === 2 ? keys[1][0] - keys[0][0] : null, after: c1 })
    expect([keys.length, keys.every((k) => !k[1]), keys.length === 2 && keys[1][0] - keys[0][0] < 400], "premise: two separate presses (no repeat), under 400 ms apart").toEqual([2, true, true])
    expect([c1.seat, c1.shown, c1.showN, c1.done], "R1: the first ⏎ showed the cloze, and it is still the one open, ungraded").toEqual([c0.seat, true, 1, false])
    expect(r1 === r0, "R1: the second ⏎ wrote nothing (the moves record unchanged)").toBe(true)
    await page.waitForTimeout(450)
    await page.keyboard.press("Enter")
    await expect.poll(() => written(page, c0.asked), { message: "a ⏎ 450 ms after the Show still steps, and grades what was shown: every asked move had" }).toEqual({ had: c0.asked.length, not: 0, ivl: expect.any(Array) })
  })

  test("H1: once Try again is pressed, › is the plain arrow, says what it writes to a screen reader, and writes that (1440x900)", async ({ page }) => {
    await label(page, false)
  })
})

test.describe("H1, 390x631, touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })

  test("H1: a double tap on Show is one Show; Show again and › write every move had", async ({ page }) => {
    const j = await movesPlayer(page, PLACES)
    await openPractice(page, j, true)
    const c0 = (await cz(page))!
    const at = await centre(page, `${BAR} [data-cz-show]`)
    expect(at.ok, `premise: Show is under the point (${at.why})`).toBe(true)
    await page.touchscreen.tap(at.x, at.y)
    await page.touchscreen.tap(at.x, at.y)
    await page.waitForTimeout(450)
    const c1 = (await cz(page))!
    if (!c1.shown) await press(page, `${BAR} [data-cz-show]`, "Show (again)", true)
    await press(page, `${BAR} [data-cz-step]`, "›", true)
    const w = await written(page, c0.asked)
    note("double tap on Show at 390x631:", { after: c1, asked: c0.asked.length, written: w })
    expect(c1.again, "H1: the second tap marked nothing (no \"Try again\")").toBe(false)
    expect(w, "H1: › writes every asked move had").toEqual({ had: c0.asked.length, not: 0, ivl: expect.any(Array) })
  })

  test("H1: once Try again is pressed, › writes \"not known\", its accessible name says so, and it fits at 390", async ({ page }) => {
    await label(page, true)
  })
})

/** Show, Try again (each a deliberate press, 450 ms apart): › is the plain arrow it was, whole, and its accessible name says what it
 *  will write; Show again: it still says so; › then writes every asked move not had, as it said */
async function label(page: Page, touch: boolean) {
  const j = await movesPlayer(page, PLACES)
  await openPractice(page, j, touch)
  const c0 = (await cz(page))!
  const step = `${BAR} [data-cz-step]`
  await expect(page.locator(step), "premise: › says nothing before a Try again").toHaveText("›")
  await press(page, `${BAR} [data-cz-show]`, "Show", touch)
  await page.waitForTimeout(450)
  await press(page, `${BAR} [data-cz-hide]`, "Try again", touch)
  await page.waitForTimeout(450)
  const says = () => page.evaluate((sel) => {
    const b = document.querySelector(sel) as HTMLElement, r = b.getBoundingClientRect(), bar = (b.parentElement as HTMLElement).getBoundingClientRect()
    return { text: (b.textContent || "").trim(), says: b.getAttribute("aria-label"), whole: b.scrollWidth <= b.clientWidth + 1, inBar: r.left >= bar.left - 0.5 && r.right <= bar.right + 0.5, inView: r.right <= innerWidth && r.left >= 0, ink: getComputedStyle(b).color }
  }, step)
  const s1 = await says()
  note("› after Try again:", s1)
  expect([s1.text, s1.says], "H1: a plain arrow, which says what it will write").toEqual(["›", "Next, and mark these moves not known"])
  expect([s1.whole, s1.inBar, s1.inView], "H1: whole, in the bar, on the screen").toEqual([true, true, true])
  await press(page, `${BAR} [data-cz-show]`, "Show again", touch)
  await page.waitForTimeout(450)
  expect((await says()).says, "H1: shown again, › still says it").toBe("Next, and mark these moves not known")
  await press(page, step, "›", touch)
  expect(await written(page, c0.asked), "› wrote what it said: every asked move not known").toEqual({ had: 0, not: c0.asked.length, ivl: expect.any(Array) })
}

test.describe("M1 and L1, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("M1: the session's last ask is a cloze: › grades it and leads on to the list; then → on the goal-met list starts nothing (L1)", async ({ page }) => {
    const j = await movesPlayer(page, ["Mount|Bottom"], 6)
    await openPractice(page, j, false)
    const c0 = (await cz(page))!
    await expect(page.locator(`${BAR} [data-cz-step]`), "premise: nothing after this cloze (› waits for a Show)").toBeDisabled()
    await press(page, `${BAR} [data-cz-show]`, "Show", false)
    await page.waitForTimeout(450)
    await press(page, `${BAR} [data-cz-step]`, "›", false)
    expect(await written(page, c0.asked), "premise: › graded the cloze").toEqual({ had: c0.asked.length, not: 0, ivl: expect.any(Array) })
    await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return { list: !!s.list, cz: s.czOpen } }), { message: "M1: › led on, to the list" }).toEqual({ list: true, cz: null })
    await expect(page.locator("[data-master-belts]"), "M1: the list is on screen").toBeVisible()
    const goal = await page.evaluate(() => { const t = (window as W).__neural.practiceToday(); return t.done >= t.goal })
    expect(goal, "premise: the day's goal is met").toBe(true)
    const keys = await page.evaluate(() => (window as W).__neural._session.keys.join(","))
    await page.locator("[data-master-belts]").evaluate((el) => (el as HTMLElement).blur())
    await page.keyboard.press("ArrowRight")
    await page.waitForTimeout(300)
    expect(await page.evaluate(() => { const s = (window as W).__neural._session; return { list: !!s.list, keys: s.keys.join(","), cz: s.czOpen } }), "L1: → on the goal-met list starts no round and opens nothing").toEqual({ list: true, keys, cz: null })
  })

  test("L1: ← → on the list open no card", async ({ page }) => {
    const j = await cardsPlayer(page)
    await openPractice(page, j, false, false)
    await masterListSeam(page)
    await expect(page.locator("[data-master-belts]"), "premise: the list").toBeVisible()
    for (const k of ["ArrowRight", "ArrowLeft"]) {
      await page.keyboard.press(k)
      await page.waitForTimeout(300)
      expect(await page.evaluate(() => { const s = (window as W).__neural._session; return { list: !!s.list, dock: !!(document.querySelector("[data-master-dock]") as HTMLElement | null)?.offsetParent } }), `L1: ${k} on the list opens no card`).toEqual({ list: true, dock: false })
    }
  })

  test("M2: a multiple choice's result is announced again: its live region drawn and saying it", async ({ page }) => {
    const j = await cardsPlayer(page, "mc")
    await openPractice(page, j, false, false)
    await expect(page.locator(".ng-drill [data-mini-deck] .mx-kind"), "premise: a multiple-choice card is open").toHaveText("Multiple choice")
    await press(page, ".ng-drill [data-practice-mc-opt]", "the first answer", false)
    await expect.poll(() => page.locator(".ng-drill [data-mc-result]").count(), { message: "premise: answered" }).toBeGreaterThan(0)
    const live = await page.evaluate(() => { const l = document.querySelector(".ng-drill [aria-label='Answer options'] > [aria-live]") as HTMLElement | null; return l ? { display: getComputedStyle(l).display, text: l.textContent } : null })
    expect(live && live.display, "M2: the multiple choice's live region is drawn (not display:none)").not.toBe("none")
    expect(live && live.text, "M2: and says the result (\"Correct.\" or \"Not this one…\")").toMatch(/^(Correct\.|Close|That one|Not this one)/)
  })

  test("M2: after Practice, a System's review keeps its card dots and its tag chip's place", async ({ page }) => {
    const j = await cardsPlayer(page)
    await openPractice(page, j, false, false)
    await press(page, ".ng-drill[data-practice-page] .ng-drawer-brand", "fold the card (the head)", false)
    await expect(page.locator("[data-practice-page]"), "premise: Practice folded, its look still in the page").toHaveCount(0)
    expect(await page.evaluate(() => !!document.getElementById("ng-master-look")), "premise: the card's look is in the page").toBe(true)
    // a System's "Review related technique cards" (`openSession("system:<id>")`, its press's own call)
    const sys = await page.evaluate(async () => { const a = (window as W).__neural; await a._ensureSystems(); const s = (a.systems || []).find((x: W) => x && x.id); if (s) a.openSession("system:" + s.id, s.name); return s ? s.id : null })
    expect(sys, "premise: a System to review").not.toBeNull()
    const deck = "[data-mini-deck]:not([data-mini-deck-state])"
    await expect.poll(() => page.locator(deck).count(), { timeout: 30_000, message: "premise: a card of the review is open" }).toBeGreaterThan(0)
    const read = () => page.locator(deck).first().evaluate((d) => {
      const dots = d.querySelector(":scope > div:has(> span.mt)") as HTMLElement | null, box = d.querySelector(":scope > div:has(> [data-mini-q])") as HTMLElement | null
      // the chip's place: a div in the card's box beside its question (a card with a tag draws its chip there)
      const probe = document.createElement("div"); box && box.insertBefore(probe, box.querySelector("[data-mini-q]"))
      const out = { practice: !!d.closest("[data-practice-page]"), dots: dots ? getComputedStyle(dots).display : null, chip: box ? getComputedStyle(probe).display : null }
      probe.remove()
      return out
    })
    // read once the card is drawn: a read in the frame the review lands in gave "" for both (run on b49e0d25e's rules: green
    // by that blank, so the claim is read on a drawn card now; with the rules unscoped again, red)
    await expect.poll(async () => { const l = await read(); return !!l.dots && !!l.chip }, { message: "premise: the review's card is drawn, its dots and its box styled" }).toBe(true)
    const look = await read()
    note("M2 a System's review after Practice:", look)
    expect(look.practice, "premise: not a Practice card").toBe(false)
    expect([look.dots !== null && look.dots !== "none", look.chip !== null && look.chip !== "none"], "M2: the review's card keeps its dots and its tag chip's place").toEqual([true, true])
  })
})

for (const v of [{ w: 1440, h: 900, touch: false }, { w: 390, h: 631, touch: true }]) {
  test.describe(`L6, ${v.w}x${v.h}`, () => {
    test.use(v.touch ? { viewport: { width: v.w, height: v.h }, hasTouch: true, isMobile: true } : { viewport: { width: v.w, height: v.h } })

    test(`L6, back to U262 a: the ✕ folds the card and the sidebar stays open on what it showed; with no card up it closes the drawer (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cardsPlayer(page)
      await openPractice(page, j, v.touch, false)
      expect(await page.evaluate(() => !!(window as W).__neural._session), "premise: a session, its card up").toBe(true)
      // the ✕ at its measured centre (it is dimmed behind the card, as the head is: L7)
      const x = await centre(page, ".ng-explorer-close")
      expect(x.ok, `premise: the ✕ is under the point (${x.why})`).toBe(true)
      await expect(page.locator(".ng-explorer-close"), "U262 a: named for what it does while a card is up").toHaveAttribute("aria-label", "Fold the practice card")
      if (v.touch) await page.touchscreen.tap(x.x, x.y); else await page.mouse.click(x.x, x.y)
      await expect(page.locator("[data-practice-page]"), "U262 a: the ✕ folds the card").toHaveCount(0)
      const after = await page.evaluate(() => {
        const a = (window as W).__neural, list = document.querySelector(".ng-learning-list") as HTMLElement, d = document.querySelector(".ng-explorer") as HTMLElement
        const r = d.getBoundingClientRect()
        return { open: !!a.deckShown, session: !!a._session, list: !!list.offsetParent && !list.inert, drawer: [Math.round(r.left), Math.round(r.width)], vw: innerWidth }
      })
      note(`L6 the drawer after the ✕'s fold at ${v.w}x${v.h} ([left, width] against the viewport's width):`, after)
      expect([after.open, after.session, after.list], "U262 a: the session folded, the sidebar open on its list, live again").toEqual([true, false, true])
      // the phone's consequence, measured: after the ✕ the drawer is still up over most of a phone's screen (343 of 390 px, from
      // its left edge, 14 Dec), where at 1440 it is a side panel (360 of 1440 px)
      expect(after.drawer[0] <= 0 && after.drawer[1] / after.vw > 0.8, `the drawer up after the ✕'s fold covers most of the width at 390 and not at 1440 (${after.drawer[1]} of ${after.vw} px)`).toBe(v.touch)
      await expect(page.locator(".ng-explorer-close"), "no card up: the ✕ is the drawer's close again").toHaveAttribute("aria-label", "Close panel")
      await press(page, ".ng-explorer-close", "the ✕ again", v.touch)
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "with no card up, the ✕ closes the drawer" }).toBe(false)
    })
  })
}
