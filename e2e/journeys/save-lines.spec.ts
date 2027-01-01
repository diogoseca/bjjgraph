import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { barTakes, journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/** THE SAVE LINES (SAVE1, v1.301.3; the owner's U215 a, 24 Nov: "Go"). Two quiet lines (three until v1.418.0), each at the moment a guest has just
 * made something he would lose, each naming it, never a modal: `_saveLineFor` and its header in app.src.jsx.
 *
 * What a player SEES and what a press does, on the served build, by mouse at 1440x900 and by touch at 390x631:
 *   belt   the first time his number shows (his first day), under Master the game's belt row: "Your belt lives in this browser
 *          only." (from v1.401.0 to v1.417 it stood in the drawer's foot too, over the badge's row, while no belt row was on
 *          screen; v1.418.0 put a guest's "Create account" there, and the line stays away while the button shows. The foot itself: guest-foot.spec.ts)
 *   list   GONE in v1.418.0 (it stood on the row of a guest's first list, "Kept in this browser only."): a guest needs a free account
 *          before the first list (list-door.spec.ts), so its moment comes on no build that has accounts. "list …" below pins that a
 *          build without them, which still makes the list, shows no line either
 *   done   a Master the game session's Done card: "Today's N answers are kept in this browser only."
 * UXLAB #81 (owner, 2026-12-04): the fourth, the badge's ("In this browser only: N cards …" over the badge on a later day), is gone,
 * so a later day's drawer opens with no line at all; the badge's own Save stays (since v1.418.0 under the practice card on a desktop; elsewhere the foot's Create account) and still opens the sign-in. (v1.401.0 drops it
 * here as the reader's v1.390.0 does: `_saveHeld` and `_placeBadgeLine` went, `_saveLater` reads the later day.)
 * and the rules: a Save opens the sign-in; one line on screen at a time; each
 * at most once a day (closing and reopening the drawer, and a reload, the same day show none); a ✕ hides that line for a
 * week (day 6 none, day 7 back); never for a signed-in player, and gone for good once anyone signed in on the browser. The
 * mark is written when a showing ends, so an open drawer writes nothing (belt-row.spec.ts compares storage across that).
 *
 * MUTANTS (one per line, each turned a named test here red against a green baseline; receipts in the PR):
 *   M1 belt   `_paintBeltRow` no longer calls `_placeBeltLine()`        → "belt …" red (the number lands after the open)
 *   M2 list   retired with the line (v1.418.0)
 *   M3 done   `_sessionDoneCard` no longer asks for the line           → "done …" red
 *   M4 ✕      a ✕ hides the line for 1 day instead of 7               → "✕ …" red (day 6 shows it; it was the badge line's test)
 *   M5 foot   `_footLineSeen` asks only whether the foot is on screen (v1.401.0's reader, finding 3)
 *                                                                     → was "foot …" red on the badge's line; EQUIVALENT on the
 *                                                                       belt's (Master the game's belt row takes it), 8 Dec
 *   M5b foot  `_placeBeltLine` reads no belt row                      → "foot … opened straight into Master the game" red
 *   M6 belt   `_layoutPane` no longer asks for the line (v1.418.0)    → "belt …" red: with the number in before Master the game opens,
 *                                                                       nothing else asks (save-line-shown, neural_app_mutants.mjs)
 *   (v1.418.0: M5's `_footLineSeen` is gone with the line's place in the foot, and M5b's row is the only place there is)
 * L1 (the independent reader of v1.401.0: a line spent while the drawer was still invisible, D2's wait): MOOT since D2's
 * re-ruling (14 Dec), as "L1 …" below claims: with app/belt-art.js held, his first number lands on the open drawer and the
 * line's showing is counted while the drawer is drawn. Mutant W1 (D2's wait brought back alone) → "L1 …" red, both views.
 * NOT PINNED: the line's look (the screens in the PR are the evidence); `pagehide`'s write of the mark (the drawer's close
 * writes the same mark, and that is what is asserted).
 * NOT SERVED HERE: the cloud (the auth fixture's account starts empty); dossiers (the harness's `{}`: no film strip).
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")
test.use({ hasTouch: true })
const VIEWS = [{ name: "1440 mouse", w: 1440, h: 900, touch: false }, { name: "390x631 touch", w: 390, h: 631, touch: true }]

/** the rating fixture's record (tests/_rating_fixture.mjs): `first` makes every answer today's (his first day) */
async function record(first: boolean) {
  const { ratingFixture } = await import("../../tests/_rating_fixture.mjs")
  const fx = ratingFixture(SERVED)
  const blob = JSON.parse(JSON.stringify(fx.blob))
  delete blob.lists
  if (first) {
    delete blob.days; delete blob.rollDays
    for (const cards of Object.values(blob.srs || {}) as W[]) for (const c of Object.values(cards) as W[]) if (Array.isArray(c)) c[2] = fx.day
    for (const seat of Object.values(blob.moves || {}) as W[]) for (const r of Object.values(seat) as W[]) if (Array.isArray(r)) r[2] = fx.day
  }
  return { blob, day: fx.day as number }
}
async function bootGuest(page: Page, fx: { blob: W; day: number }, day = fx.day, opts: W = {}) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, day)
  const j = journey(page)
  await j.boot("/", Object.assign({ initialState: fx.blob }, opts))
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && a.curriculum && a.belts && a._progressLoaded)
  }), { timeout: 60_000, message: "graph, decks, curriculum and progress in" }).toBe(true)
  return j
}
const setDay = (page: Page, d: number) => page.evaluate((x) => { (window as W).__NG_EPOCH_DAY__ = x }, d)
const marks = (page: Page) => page.evaluate(() => localStorage.getItem("bjj_save_lines"))
/** every save line in the page: its kind, its text, whether it is on screen */
const lines = (page: Page) => page.evaluate(() => [...document.querySelectorAll("[data-save-line]")].map((e) => ({
  kind: e.getAttribute("data-save-line"), text: ((e.querySelector(".ng-saveln-t") as HTMLElement)?.innerText || "").trim(), shown: e.getClientRects().length > 0 })))

/** a press the way a player makes it: the measured centre, nothing on top (the touch half of `j.clickByMouse`) */
async function press(page: Page, sel: string, what: string, touch: boolean) {
  await barTakes(page)
  if (!touch) return journey(page).clickByMouse(sel, what)
  const at = await page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length) as HTMLElement | undefined
    if (!el) return null
    el.scrollIntoView({ block: "nearest" })
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    const top = document.elementFromPoint(x, y)
    return top && (top === el || el.contains(top)) ? { x, y } : null
  }, sel)
  expect(at, what + ": its centre is on screen and nothing covers it").not.toBeNull()
  await page.touchscreen.tap(at!.x, at!.y)
}
async function openDrawer(page: Page, touch: boolean) {
  await press(page, ".ng-logo", "the drawer icon", touch)
  await expect(page.locator(".ng-drawer-head")).toBeVisible()
}
async function closeDrawer(page: Page, touch: boolean) {
  await press(page, ".ng-explorer-close", "the drawer's close", touch)
  await expect(page.locator(".ng-drawer-head")).toBeHidden()
}
/** Master the game, by the drawer's goal: its card with the belt row on top, where the belt's line stands */
async function openMaster(page: Page, touch: boolean) {
  await press(page, '[data-goal-slab] [data-b="due"]', "the goal, which opens Master the game", touch)
  await expect(page.locator("[data-practice-page]"), "Master the game").toHaveCount(1)
}
/** back to the drawer's list: the ✕ folds the card first (U262 a) */
async function foldMaster(page: Page, touch: boolean) {
  await press(page, ".ng-explorer-close", "the drawer's ✕, which folds the card", touch)
  await expect(page.locator("[data-practice-page]"), "the card folded").toHaveCount(0)
}
const inFoot = (page: Page) => page.locator(".ng-acctwrap [data-save-line]").count()
/** a line's two controls are 44 px targets: the control itself answers 21 px from its centre, each way */
async function reach(page: Page, sel: string) {
  return page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement
    el.scrollIntoView({ block: "center" })   // on a 631 px phone the line can sit under the fold: measured where he scrolls to it
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2
    const is = (x: number, y: number) => { const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)) }
    return [is(cx, cy - 21), is(cx, cy + 21), is(cx - 21, cy), is(cx + 21, cy)]
  }, sel)
}
/** the sign-in a Save opens, closed again */
async function signInOpened(page: Page) {
  await expect(page.locator("body")).toContainText("Create your account")
  await page.evaluate(() => (window as W).__neural.closeModal())
}

for (const v of VIEWS) test(`belt (${v.name}): his first number brings the line under Master the game's belt row, never in the foot, once a day; Save opens the sign-in`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  const fx = await record(true)
  await bootGuest(page, fx)
  // hold the live check until the drawer is open, so the number lands in front of him (the moment), as belt-row.spec.ts does
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  await page.route(/\/flashcards\/live-\d+\.json(\?.*)?$/, async (r) => {
    await gate
    const name = new URL(r.request().url()).pathname.split("/").pop()!
    await r.fulfill({ status: 200, contentType: "application/json", body: readFileSync(resolve(SERVED, "flashcards", name), "utf8") })
  })
  await openDrawer(page, v.touch)
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "wait")
  expect(await lines(page), "no number yet: no line").toEqual([])
  release()
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  // v1.418.0: the foot has the guest's button, so the line does not stand there, and the day is not spent on a line nobody saw
  await page.waitForTimeout(400)
  await expect(page.locator(".ng-acctwrap .ng-join"), "premise: the guest's Create account is in the foot").toBeVisible()
  expect(await lines(page), "the number is in and the button shows: no line").toEqual([])
  await openMaster(page, v.touch)
  await expect(page.locator('[data-save-line="belt"]')).toBeVisible()
  expect(await lines(page), "the one line, his belt's").toEqual([{ kind: "belt", text: "Your belt lives in this browser only.", shown: true }])
  expect(await page.locator('[data-save-line="belt"]').evaluate((el) => !!el.previousElementSibling?.matches("[data-belt-row]")), "it stands under Master the game's belt row").toBe(true)
  expect(await inFoot(page), "and not in the foot").toBe(0)
  const inside = await page.locator('[data-save-line="belt"]').evaluate((el) => { const r = el.getBoundingClientRect(), d = (el.closest(".ng-drill") as HTMLElement).getBoundingClientRect(); return r.left >= d.left && r.right <= d.right + 0.5 })
  expect(inside, "inside the drawer").toBe(true)
  for (const c of ['[data-save-line="belt"] [data-save-line-save]', '[data-save-line="belt"] [data-save-line-x]']) expect(await reach(page, c), c + ": a 44 px target").toEqual([true, true, true, true])
  expect(await marks(page), "an open drawer writes nothing").toBeNull()
  await press(page, '[data-save-line="belt"] [data-save-line-save]', "the belt line's Save", v.touch)
  await signInOpened(page)
  expect(await lines(page), "the line it answered is gone").toEqual([])
  // ONCE A DAY: closed and opened again, then a reload, the same day: none
  await foldMaster(page, v.touch)
  await closeDrawer(page, v.touch)
  expect(JSON.parse((await marks(page))!), "the day it showed is kept").toEqual({ belt: [fx.day, 0] })
  const again = async () => {
    await openDrawer(page, v.touch)
    await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
    await openMaster(page, v.touch)
    await page.waitForTimeout(400)
  }
  await again()
  expect(await lines(page), "the same day, reopened: none").toEqual([])
  await page.unroute(/\/flashcards\/live-\d+\.json(\?.*)?$/)
  await journey(page).boot("/", { preserveStorage: true })
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural?._progressLoaded)).toBe(true)
  await again()
  expect(await lines(page), "the same day, after a reload: none").toEqual([])
  // THE NEXT DAY is a later day: the belt's line is not shown, and nor is the badge's (UXLAB #81)
  await foldMaster(page, v.touch)
  await closeDrawer(page, v.touch)
  await setDay(page, fx.day + 1)
  await again()
  expect(await lines(page), "a later day: no line, the belt's or the badge's").toEqual([])
})

for (const v of VIEWS) test(`L1 (${v.name}): a line is spent only while the drawer is drawn: the drawing held, his first number landing on the open drawer`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  const fx = await record(true)
  await bootGuest(page, fx, fx.day, { payloads: { "app/belt-art.js": { never: true } } })
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  await page.route(/\/flashcards\/live-\d+\.json(\?.*)?$/, async (r) => {
    await gate
    const name = new URL(r.request().url()).pathname.split("/").pop()!
    await r.fulfill({ status: 200, contentType: "application/json", body: readFileSync(resolve(SERVED, "flashcards", name), "utf8") })
  })
  // every showing counted (`neural_save_line_shown`, the day's mark written with it), with whether the drawer was drawn then
  await page.evaluate(() => {
    const a = (window as W).__neural, t = a.track.bind(a), w = window as W
    w.__shown = []
    a.track = (ev: string, p: W) => {
      if (ev === "neural_save_line_shown") {
        const d = document.querySelector(".ng-drill") as HTMLElement
        let op = 1; for (let e: HTMLElement | null = d; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity)
        w.__shown.push({ line: p && p.line, drawn: d.getClientRects().length > 0 && op > 0.01 && !d.hasAttribute("data-foot-wait") })
      }
      return t(ev, p)
    }
  })
  await openDrawer(page, v.touch)
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "wait")
  await openMaster(page, v.touch)   // where the line stands since v1.418.0
  expect(await page.evaluate(() => !(window as W).__neural._beltArt), "premise: the drawing is held").toBe(true)
  release()
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await expect.poll(() => page.evaluate(() => (window as W).__shown.length), { message: "premise: his first number's line was shown" }).toBeGreaterThan(0)
  const shown: W[] = await page.evaluate(() => (window as W).__shown)
  expect(shown.filter((x) => !x.drawn), "every showing counted while the drawer is drawn: never one spent unseen").toEqual([])
  expect(await lines(page), "the one line, his belt's, on screen").toEqual([{ kind: "belt", text: "Your belt lives in this browser only.", shown: true }])
})

for (const v of VIEWS) test(`list (${v.name}): on a build without accounts a guest's first list is made as ever, and no line stands on it (v1.418.0)`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  const fx = await record(true)
  await bootGuest(page, fx)
  await openDrawer(page, v.touch)
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  expect(await page.evaluate(() => [!!(window as W).__SUPABASE_URL, (window as W).__neural._saveLineOk()]), "premise: no accounts here, and nothing else holds a line back").toEqual([false, true])
  await press(page, "[data-lists-new]", "New list", v.touch)
  await expect(page.locator("[data-list-rename]"), "the list is made at once").toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-list-row]")).toHaveCount(1)
  // the first technique goes in (the star's own seam, `addToList`): from v1.301.3 the line stood here from this moment on
  await page.evaluate(() => {
    const a = (window as W).__neural, id = a.listsArray()[0], n = a.nodes.find((x: W) => /^Transitions\//.test(x.id)) || a.nodes[40]
    a.addToList(n.id, id); a._expandList(id); a._refreshListSurfaces()
  })
  await expect(page.locator("[data-list-row]"), "the list, holding one").toContainText("1")
  await page.waitForTimeout(400)
  expect(await lines(page), "and no line anywhere").toEqual([])
})

test("done (1440 mouse): a Master the game session's Done card says what he just remembered is kept here", async ({ page }) => {
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural.curriculum && !!(window as W).__neural._progressLoaded)
  // practice-page.spec.ts's P1-C recipe: one card left of today's 20, so the session is that card
  await page.evaluate(async () => {
    const a = (window as W).__neural
    await a._ensureGameplanRuntime()
    a.setPaused(true)
    a.srs = {}; a.prep = {}; a.stage = {}; a.rec = {}; a.units = {}
    a.belts = { held: { id: "white", t: 1 }, gf: 1, won: {} }
    a._gameplanProvider = null; a._miniGraded = new Set(); a.settings.dailyGoal = 20
    const day = a._epochDay()
    const keys = a.curriculum.belts.find((b: W) => b.id === "black").units.flatMap((u: W) => u.lessons).filter((l: W) => a._lessonLive(l)).map((l: W) => l.deckKey)
    const picked = [...new Set(keys)].slice(0, 1) as string[]
    await a.hydrateDecks(picked)
    for (const key of picked) { const c = a._cardsOf(a.flashcards.decks[key])[0]; a.srs[key] = { [a.cardKey(c)]: [day - 1, 3, day - 4] } }
    a.srs["Previous practice|Top"] = Object.fromEntries(Array.from({ length: 19 }, (_, i) => ["prior" + i, [day + 1, 1, day]]))
    a.setViewMode("explore")
  })
  await j.knowsPlanMoves()
  await openDrawer(page, false)
  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Master the game")
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await j.startMaster()   // PUX1: the page opens on its first card by itself once the plan is in; before it, its button
  const held = await page.evaluate(() => (window as W).__neural._session.plan.total)
  for (let i = 0; i < held; i++) {
    await expect(page.locator("[data-master-bar] [data-mini-reveal]:visible")).toHaveCount(1, { timeout: 5_000 })
    await j.clickByMouse("[data-master-bar] [data-mini-reveal]", "reveal")
    await j.clickByMouse("[data-master-bar] [data-mini-got]", "grade")
    if (i < held - 1) await page.waitForTimeout(700)
  }
  await expect(page.locator("[data-session-complete]")).toHaveCount(1)
  await expect(page.locator('[data-session-complete] [data-save-line="done"]')).toBeVisible()
  const done = await lines(page)
  expect(done.map((l) => [l.kind, l.shown]), "one line, in the Done card").toEqual([["done", true]])
  // v1.401.0: the goal slab counts them (until then the badge's "Today: N of 20 cards", `[data-badge-today]`)
  const today = Number((await page.locator("[data-goal-slab] [data-goal-line]").innerText()).match(/^(\d+) of/)![1])
  expect(today, "premise: the day's answers").toBeGreaterThanOrEqual(20)
  expect(done[0].text, "it names today's answers as the goal slab counts them").toBe(`Today's ${today} answers are kept in this browser only.`)
  await page.locator("[data-session-complete]").evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)))
  await page.locator('[data-save-line="done"]').scrollIntoViewIfNeeded()
  await j.clickByMouse('[data-save-line="done"] [data-save-line-save]', "the Done line's Save")
  await signInOpened(page)
  expect(await lines(page), "the line it answered is gone").toEqual([])
})

/** his FIRST day again on day `x`: every answer of `record(true)` re-dated to it, so the belt's line is owed on `x` by every rule
 * but the one under test (`_saveLater()` is false) */
const firstDay = (page: Page, x: number) => page.evaluate((x) => {
  const a = (window as W).__neural; (window as W).__NG_EPOCH_DAY__ = x
  for (const cards of Object.values(a.srs || {}) as W[]) for (const c of Object.values(cards || {}) as W[]) if (Array.isArray(c)) c[2] = x
  for (const seat of Object.values(a.moves || {}) as W[]) for (const r of Object.values(seat || {}) as W[]) if (Array.isArray(r)) r[2] = x
  return a._saveLater()
}, x)

// UXLAB #81 (v1.401.0 here, as the reader's v1.390.0): the badge's test, "a later day names what is kept here; its Save is the
// badge's; a ✕ hides it for a week", is restated on the belt's line (the ✕'s week) and on a later day showing no line at all
for (const v of VIEWS) test(`✕ (${v.name}): a line's ✕ hides it for a week; a later day puts no line anywhere, and the way to an account stays`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  const fx = await record(true)
  const d = fx.day
  await bootGuest(page, fx, d)
  await openDrawer(page, v.touch)
  await openMaster(page, v.touch)
  await expect(page.locator('[data-save-line="belt"]')).toBeVisible({ timeout: 30_000 })
  // THE ✕: gone, and written at once
  await press(page, '[data-save-line="belt"] [data-save-line-x]', "the belt line's ✕", v.touch)
  expect(await lines(page), "gone").toEqual([])
  expect(JSON.parse((await marks(page))!), "hidden the day it was shown").toEqual({ belt: [d, d] })
  // A WEEK: day 6 none, day 7 back, each his first day
  await foldMaster(page, v.touch)
  await closeDrawer(page, v.touch)
  expect(await firstDay(page, d + 6), "premise: day 6 is a first day").toBe(false)
  await openDrawer(page, v.touch)
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await openMaster(page, v.touch)
  await page.waitForTimeout(600)
  expect(await lines(page), "six days on: none").toEqual([])
  await foldMaster(page, v.touch)
  await closeDrawer(page, v.touch)
  expect(await firstDay(page, d + 7), "premise: day 7 is a first day").toBe(false)
  await openDrawer(page, v.touch)
  await openMaster(page, v.touch)
  await expect(page.locator('[data-save-line="belt"]'), "seven days on: back").toBeVisible({ timeout: 30_000 })
  // UXLAB #81: A LATER DAY (his answers from day 7 now behind him) shows no line, the badge's included; the badge's Save stays
  // where the foot has no button, under the practice card (v1.418.0; until then on the drawer's list as well)
  await foldMaster(page, v.touch)
  await closeDrawer(page, v.touch)
  await setDay(page, d + 8)
  expect(await page.evaluate(() => (window as W).__neural._saveLater()), "premise: a later day, holding answered cards").toBe(true)
  await openDrawer(page, v.touch)
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await openMaster(page, v.touch)
  await page.waitForTimeout(600)
  expect(await lines(page), "a later day: no line").toEqual([])
  expect(await page.evaluate(() => document.querySelector(".ng-acctwrap .ng-saveln")), "nothing over the badge").toBeNull()
  // on a phone the practice card lies over the badge's row (v1.400.0), its Save with it; on a desktop the row stands under the card
  if (!v.touch) {
    expect(await reach(page, "[data-badge-save]"), "the badge's Save is a 44 px target").toEqual([true, true, true, true])
    await press(page, "[data-badge-save]", "the badge's Save", v.touch)
    await signInOpened(page)
  }
  await foldMaster(page, v.touch)
  expect(await lines(page), "a later day, the drawer's list: no line").toEqual([])
  await press(page, ".ng-acctwrap .ng-join", "the foot's Create account", v.touch)
  await signInOpened(page)
})

// THE FOOT STAYS ON MASTER THE GAME'S PAGE (v1.401.0), ITS LINE DOES NOT (challenge-ui.css): a drawer opened straight onto that
// page (until v1.440.0 by the map's small play; now by the player and the goal slab, pressed one after the other) must not spend a line there that nobody sees (the independent reader of v1.401.0, finding 3: the
// badge's line was placed hidden, its day marked and `neural_save_line_shown` sent, and the list showed none that day). The
// badge's line went with UXLAB #81 (v1.401.0 here); restated on the belt's (8 Dec). Master the game draws its own belt row on
// top of its card (PUX1), so there the belt's line stands under that row, seen, and the foot is not where it goes; the day it
// marks is a day it was seen. The first restatement read "no belt row on screen (the card is up)": false at 1440 and at
// 390x631, measured, so it was put this way. M5 (`_footLineSeen` without its practice half) is EQUIVALENT on this flow (the
// row takes the line); M5b, the belt's line reading no belt row, is RED at "the belt's line, on Master the game's page".
for (const v of VIEWS) test(`foot (${v.name}): a drawer opened straight into Master the game spends no line it cannot show`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  const fx = await record(true)
  await bootGuest(page, fx)
  const shown: string[] = []
  await page.exposeFunction("__lineShown", (line: string) => { shown.push(line) })
  await page.evaluate(() => { const a = (window as W).__neural, track = a.track.bind(a); a.track = (n: string, p: W) => { if (n === "neural_save_line_shown") (window as W).__lineShown(p.line); return track(n, p) } })
  expect(await page.evaluate(() => (window as W).__neural._saveLater()), "premise: his first day, the belt's").toBe(false)
  await press(page, "[data-map-player]", "the map's player", v.touch)
  await press(page, '[data-goal-slab] [data-b="due"]', "the goal, which opens Master the game", v.touch)
  await expect(page.locator("[data-practice-page]"), "the drawer opens on Master the game's page").toHaveCount(1)
  await expect(page.locator(".ng-acctwrap"), "premise: the foot is on screen there (v1.401.0)").toBeVisible()
  await expect(page.locator(".ngAcctChip .ng-you-av"), "premise: his number is in").toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await expect(page.locator('[data-practice-page] [data-save-line="belt"]'), "the belt's line, on Master the game's page").toBeVisible()
  const at = await page.evaluate(() => { const l = document.querySelector('[data-save-line="belt"]')!; return { underRow: !!l.previousElementSibling?.matches("[data-belt-row]"), inFoot: !!l.closest(".ng-acctwrap") } })
  expect(at, "under Master the game's own belt row, not in the foot, where the page hides a line").toEqual({ underRow: true, inFoot: false })
  expect((await lines(page)).map((l) => [l.kind, l.shown]), "one line, on screen").toEqual([["belt", true]])
  expect(shown, "counted once, a line seen").toEqual(["belt"])
  // THE ✕ FOLDS THE CARD FIRST (dev v1.400.0, U262 a: "the drawer's ✕ folds the card as the dimmed part does, and the drawer
  // stays open"); the next ✕ closes the drawer. STALE SPEC: one ✕ ran first on the merge's build (fac103dcb), red at
  // closeDrawer's "the drawer head is hidden", at 1440 and at 390x631
  await press(page, ".ng-explorer-close", "the drawer's ✕, which folds the card", v.touch)
  await expect(page.locator("[data-practice-page]"), "the ✕ folds the card").toHaveCount(0)
  await closeDrawer(page, v.touch)
  expect(await marks(page), "the day is marked for a line seen").not.toBeNull()
  // the same day, the drawer's list: none again (once a day)
  await openDrawer(page, v.touch)
  await page.waitForTimeout(600)
  expect(await lines(page), "once a day: none on the list after").toEqual([])
})

test("never for a signed-in player, and gone for good once he signed in on this browser", async ({ page }) => {
  const fx = await record(true)
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page)
  await j.boot("/", { beforeNavigate: beforeNeuralAuthNavigate, initialState: fx.blob })
  await waitNeuralAuthOwner(page, null)
  // the control: the same guest, the same day, sees the belt's line (his first day; the badge's line went in UXLAB #81)
  await openDrawer(page, false)
  await openMaster(page, false)
  await expect(page.locator('[data-save-line="belt"]'), "control: a guest on his first day sees it").toBeVisible({ timeout: 30_000 })
  await foldMaster(page, false)
  await closeDrawer(page, false)
  await signInNeuralAuthSDK(page, "save-lines-user", { email: "player@example.com", name: "Player" })
  expect(JSON.parse((await marks(page))!).in, "a sign-in is written at once").toBe(1)
  // signed in, on a first day no line has shown: nothing, wherever a line would stand
  await firstDay(page, fx.day + 30)
  await openDrawer(page, false)
  await openMaster(page, false)
  await page.waitForTimeout(600)
  expect(await lines(page), "signed in: none").toEqual([])
  await foldMaster(page, false)
  await page.evaluate(() => { const a = (window as W).__neural, id = a.newList("Mine"), n = a.nodes.find((x: W) => /^Transitions\//.test(x.id)); a.addToList(n.id, id); a._refreshListSurfaces() })
  expect(await lines(page), "nor a list's").toEqual([])
  await closeDrawer(page, false)
  // signed out again, a guest on this browser: still none (gone for good)
  await page.evaluate(() => (window as W).__bjjAuth.signOut())
  await waitNeuralAuthOwner(page, null)
  await firstDay(page, fx.day + 60)
  await openDrawer(page, false)
  await openMaster(page, false)
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a.user, a._saveLater(), Object.values(a.srs || {}).some((d: W) => Object.keys(d || {}).length > 0)] }), "premise: a guest again, on his first day, holding cards (the belt line's every other condition)").toEqual([false, false, true])
  expect(await lines(page), "a guest again on this browser: none").toEqual([])
})
