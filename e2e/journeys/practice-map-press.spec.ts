import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { barTakes, journey } from "../dsl"

/**
 * U258 a (owner, 2026-12-07): "during Master the game, a click on the bare map leaves the sidebar alone. It does not close and
 * the session does not end." The exception to UXLAB #25 (a click outside the drawer closes it, pane-law.spec.ts), read by dev's
 * own predicate (`_practiceInDrawer`: a practice session shown in the drawer, no checkpoint, no deck). By mouse at 1440x900,
 * where the bare map stands beside the drawer (the tap router's close, `attachInput` `end`), and by touch at 390x844, where
 * the drawer covers all but a strip and a tap there is the drawer's own, consumed (`closeDeckIfStudying`).
 * THE CLAIMS, at each: the same press with the drawer on its list closes it (the premise: the press is one the map takes, not
 * one lost); with Master the game open the drawer stays, on Master the game, and the session is the one that was open.
 * MUTANTS (each red here by name after a clean control): the router's close without `_practiceInDrawer` ("by mouse: the
 * drawer stays"); `closeDeckIfStudying` without it ("by touch: the drawer stays"); the bare map's `_tapBackground` given a
 * session-ending decline (`_bareMap` ending the session: "the session is the one that was open").
 * A PRESS ON A PLACE (U258-R1, the reader's finding 1: the owner's "a click on the map" has no exception for a place): by mouse
 * at 1440x900 a press on a place beside Master the game's drawer is a press on the map, the drawer, its view and its session
 * left as they were, nothing staged and the place not selected (it used to go on to the place: `stageRollAt` ended the session
 * and the drawer shut with it). Mutant: the router's place branch without `_practiceInDrawer` ("a press on a place: the drawer
 * stays..."). A phone's press is the strip's, consumed before any place is read (the touch claim above covers it whole).
 */

type W = any
const state = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { shown: !!a.deckShown, practice: !!a._practiceInDrawer(), same: !!a._session && a._session === (window as W).__openSession }
})

/** A point of bare map outside the drawer: the canvas owns it and the app's own picker finds no node there. */
const barePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
  try {
    for (let y = 120; y < innerHeight - 120; y += 23) for (let x = innerWidth - 8; x > ex.right + 4; x -= 9) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
    }
    return null
  } finally { a._hover = was }
})

/** A place beside the drawer, not the board's own (either half): the canvas owns the point and the app's own picker finds it there. */
const placePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
  const own = new Set([a.currentPos, a.focusIdx].flatMap((i: number) => (a.nodes[i] ? [i, a.nodes[i].pi] : [])))
  try {
    for (let y = 120; y < innerHeight - 120; y += 13) for (let x = innerWidth - 8; x > ex.right + 4; x -= 7) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (a._hover && a._hover.idx >= 0 && !own.has(a._hover.idx)) return { at: [x, y] as [number, number], idx: a._hover.idx as number, path: a._nodeUrlPath(a._hover.idx) as string }
    }
    return null
  } finally { a._hover = was }
})

test.describe("by mouse, 1440x900: a place", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a press on a place beside Master the game's drawer is a press on the map: the drawer, its view and its session stay, nothing is staged (U258-R1)", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    await j.boot("/")
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await j.openCorridor({ allBelts: false })
    await expect.poll(() => state(page).then((s) => s.shown && s.practice), { message: "premise: Master the game is open in the drawer" }).toBe(true)
    expect(await page.evaluate(() => { (window as W).__openSession = (window as W).__neural._session; return !!(window as W).__openSession }), "premise: a session is open").toBe(true)
    await j.advance(1500)
    const place = await placePoint(page)
    expect(place, "premise: a place drawn beside the drawer, the map itself under it").not.toBeNull()
    await page.mouse.move(place!.at[0] - 20, place!.at[1] - 20); await page.mouse.move(...place!.at)
    expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return h ? h.idx : -1 }), "premise: the map names the place under the pointer").toBe(place!.idx)
    const staged = () => page.evaluate(() => (((window as W).__neural.beats || []) as any[]).filter((b) => b.beat === "roll_staged").length)
    const n0 = await staged()
    await page.mouse.click(...place!.at); await j.advance(600)
    const after = await page.evaluate((k) => { const a = (window as W).__neural; return { staged: a.focusIdx === k || a.currentPos === k, path: location.pathname } }, place!.idx)
    expect({ ...(await state(page)), staged: (await staged()) - n0, selected: after.staged, opened: after.path === place!.path },
      "a press on a place: the drawer stays, on Master the game, the session is the one that was open, nothing staged, the place not opened")
      .toEqual({ shown: true, practice: true, same: true, staged: 0, selected: false, opened: false })
    await expect(page.locator("[data-practice-page]"), "and Master the game's page is on screen").toBeVisible()
    expect(errors, "no page error").toEqual([])
  })
})

for (const touch of [false, true]) {
  test.describe(touch ? "by touch, 390x844" : "by mouse, 1440x900", () => {
    test.use(touch ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } })
    test(`a press on the bare map leaves Master the game's drawer open and its session going (U258 a): ${touch ? "touch" : "mouse"}`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const j = journey(page)
      await j.boot("/")
      const pressAt = async (p: [number, number]) => { if (touch) await page.touchscreen.tap(...p); else await page.mouse.click(...p) }
      // THE PREMISE: the drawer on its list, the press on the bare map closes it
      await j.clickByMouse(".ng-logo", "the drawer icon")
      await expect.poll(() => state(page).then((s) => [s.shown, s.practice]), { message: "premise: the drawer is open on its list" }).toEqual([true, false])
      const at0 = await barePoint(page)
      expect(at0, "premise: a point of bare map outside the drawer").not.toBeNull()
      await pressAt(at0!); await j.advance(300)
      expect((await state(page)).shown, "premise: with the drawer on its list, the press closes it: the press is the map's").toBe(false)
      // THE CLAIM: Master the game open, the same press leaves it be
      await j.openCorridor({ allBelts: false })
      await expect.poll(() => state(page).then((s) => s.shown && s.practice), { message: "premise: Master the game is open in the drawer" }).toBe(true)
      expect(await page.evaluate(() => { (window as W).__openSession = (window as W).__neural._session; return !!(window as W).__openSession }), "premise: a session is open").toBe(true)
      const at = await barePoint(page)
      expect(at, "premise: a point of bare map outside the drawer").not.toBeNull()
      await pressAt(at!); await j.advance(300)
      expect(await state(page), `${touch ? "by touch" : "by mouse"}: the drawer stays, on Master the game, and the session is the one that was open`)
        .toEqual({ shown: true, practice: true, same: true })
      await pressAt(at!); await j.advance(300)
      expect(await state(page), "and a second press too").toEqual({ shown: true, practice: true, same: true })
      expect(errors, "no page error").toEqual([])
    })
  })
}

/**
 * PR #513's L3 (its independent reader: no journey reached the pair's own guard, so a mutant removing it survived). During Master
 * the game a press outside the drawer that is NOT the map (a box of the app's root plane, neither the canvas nor the reader) is the
 * reader's press-outside pair's, and the pair asks `_keepDrawer` itself: the drawer and the session stay. The pair is deferred with
 * the reader, installed with the first page, so a page is landed first (the U258 a test above boots on the map alone, where the
 * pair is not there yet, so a box beside the drawer there proves nothing about it: measured, its mutant survived there).
 * By mouse at 1440x900. MUTANT (red here by name after a clean control): the pair's guard removed ("by mouse: a click on a box
 * beside the drawer leaves Master the game's drawer and its session").
 */
test.describe("Master the game and the reader's pair, by mouse, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a click on a box beside Master the game's drawer leaves the drawer and its session (the reader's press-outside pair, U258 a)", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    expect(await page.evaluate(() => !!(window as W).__neural._reader?.hooked), "premise: the reader, and with it the press-outside pair, is installed").toBe(true)
    await j.openCorridor({ allBelts: false })
    await expect.poll(() => state(page).then((s) => s.shown && s.practice), { message: "premise: Master the game is open in the drawer" }).toBe(true)
    expect(await page.evaluate(() => { (window as W).__openSession = (window as W).__neural._session; return !!(window as W).__openSession }), "premise: a session is open").toBe(true)
    const beside = await page.evaluate(() => {
      const a = (window as W).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
      const d = document.createElement("div"); d.id = "mg-beside"
      Object.assign(d.style, { position: "fixed", left: ex.right + 160 + "px", top: "300px", width: "160px", height: "60px", zIndex: "89" })
      ;(a.__ngRoot || document.body).appendChild(d)
      const r = d.getBoundingClientRect()
      return { at: [r.left + 40, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 40, r.top + 30) === d }
    })
    expect(beside.top, "premise: the box beside the drawer is what the press meets").toBe(true)
    await page.mouse.click(...beside.at); await j.advance(300)
    await page.evaluate(() => document.getElementById("mg-beside")!.remove())
    expect(await state(page), "by mouse: a click on a box beside the drawer leaves Master the game's drawer and its session").toEqual({ shown: true, practice: true, same: true })
    expect(errors, "no page error").toEqual([])
  })
})

/**
 * A CHECKPOINT KEEPS ITS DRAWER (PR #513's independent reader, M1; the orchestrator's ruling, 7 Dec 2026: "a checkpoint quiz, or
 * a deck opened from a session, counts as 'keep the drawer': a click outside does not abandon it (dev never closed the drawer on
 * a map click on a computer)"). U258 a read dev's `_practiceInDrawer`, which is false during a checkpoint and over a session's
 * deck, so the first click outside such a drawer closed it, and the close cancelled the quiz (`setDeckOpen`: `_cancelCheckpoint`,
 * `checkpoint_abandoned`) and lost its progress. Every closer now asks one predicate, `_keepDrawer` (Master the game's session, a
 * checkpoint, a deck opened while a session is open): the map's tap router (its close and its place branch, `attachInput`
 * `end`), the reader's press-outside pair (reader.src.js), and a phone's strip tap (`closeDeckIfStudying`).
 * THE CLAIMS: a checkpoint started from Master the game, one answer in (its progress: the question it is on and its first-try
 * count), and the drawer, the quiz and its progress stay through: by mouse at 1440x900, a click on the bare map, on a place
 * and on a box beside the drawer (the pair's); by touch at 390x844, a tap on the strip. The quiz then goes on (the next answer
 * counts), and the drawer's own ✕ still cancels it (`checkpoint_abandoned`).
 * MUTANTS (each red here by name after a clean control): the router's predicate back to `_practiceInDrawer` ("by mouse: a click
 * on the bare map"); the pair's ("by mouse: a click on a box beside the drawer"); `closeDeckIfStudying`'s ("by touch: a tap on
 * the strip").
 */
const UNIT1 = (JSON.parse(readFileSync(resolve(__dirname, "../../source/public/static/neural/curriculum.json"), "utf8")) as W).belts[0].units[0]
const quiz = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, cp = a._checkpoint
  return { drawer: !!a.deckShown, quiz: !!cp && cp === (window as W).__cp, at: cp ? cp.i as number : -1, firstTry: cp ? cp.firstTry as number : -1,
    abandoned: (a.beats || []).filter((b: W) => b.beat === "checkpoint_abandoned").length as number }
})
async function answer(page: Page, j: ReturnType<typeof journey>) {
  await page.waitForFunction(() => { const a = (window as W).__neural; return !!a._mc && !!a._checkpoint }, null, { timeout: 20_000 })
  const right = await page.evaluate(() => (window as W).__neural._mc.correct as number)
  await j.clickByMouse(`[data-mc-opt="${right}"]`, "the checkpoint's right answer")
  await j.advance(700)
}
for (const touch of [false, true]) {
  test.describe(touch ? "a checkpoint, by touch, 390x844" : "a checkpoint, by mouse, 1440x900", () => {
    test.use(touch ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } })
    test(`a checkpoint started from Master the game keeps its drawer and its progress through a press outside it; the ✕ still cancels it (M1): ${touch ? "touch" : "mouse"}`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const j = journey(page)
      const prep: Record<string, number> = {}
      for (const l of UNIT1.lessons) prep[l.deckKey] = 3
      await j.boot("/", { initialState: { v: 2, prep, rec: { ...prep }, stage: {}, units: {}, belts: { won: {} }, days: {}, settings: {} } })
      await j.land("Mount Top")
      await j.rig("checkpoint-pick", [0.1, 0.3, 0.5, 0.7, 0.9, 0.2])
      await j.openCorridor()
      const cp = `[data-checkpoint="white/${UNIT1.id}"]`
      await page.locator(cp).first().scrollIntoViewIfNeeded()
      await j.clickByMouse(cp, "Start checkpoint, in Master the game")
      await j.decksSettled()
      await answer(page, j)
      await page.waitForFunction(() => { const a = (window as W).__neural; return !!a._mc && !!a._checkpoint }, null, { timeout: 20_000 })
      expect(await page.evaluate(() => { const a = (window as W).__neural, cp = a._checkpoint; (window as W).__cp = cp; return { from: !!cp?.fromPractice, at: cp?.i, firstTry: cp?.firstTry } }),
        "premise: a checkpoint started from Master the game, one right answer in").toEqual({ from: true, at: 1, firstTry: 1 })
      const kept = { drawer: true, quiz: true, at: 1, firstTry: 1, abandoned: 0 }
      expect(await quiz(page), "premise: the drawer shows the quiz").toEqual(kept)
      const bare = await barePoint(page)
      expect(bare, "premise: a point of bare map outside the drawer").not.toBeNull()
      if (touch) await page.touchscreen.tap(...bare!); else await page.mouse.click(...bare!)
      await j.advance(300)
      expect(await quiz(page), touch ? "by touch: a tap on the strip leaves the drawer, the quiz and its progress" : "by mouse: a click on the bare map leaves the drawer, the quiz and its progress").toEqual(kept)
      if (!touch) {
        const place = await placePoint(page)
        expect(place, "premise: a place drawn beside the drawer").not.toBeNull()
        await page.mouse.move(place!.at[0] - 20, place!.at[1] - 20); await page.mouse.move(...place!.at)
        await page.mouse.click(...place!.at); await j.advance(300)
        expect(await quiz(page), "by mouse: a click on a place leaves the drawer, the quiz and its progress").toEqual(kept)
        // a box beside the drawer, neither the map nor the reader (a fixture of the app's root plane): the reader's press-outside pair's
        const beside = await page.evaluate(() => {
          const a = (window as W).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
          const d = document.createElement("div"); d.id = "cp-beside"
          Object.assign(d.style, { position: "fixed", left: ex.right + 160 + "px", top: "300px", width: "160px", height: "60px", zIndex: "89" })
          ;(a.__ngRoot || document.body).appendChild(d)
          const r = d.getBoundingClientRect()
          return { at: [r.left + 40, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 40, r.top + 30) === d }
        })
        expect(beside.top, "premise: the box beside the drawer is what the press meets").toBe(true)
        await page.mouse.click(...beside.at); await j.advance(300)
        await page.evaluate(() => document.getElementById("cp-beside")!.remove())
        expect(await quiz(page), "by mouse: a click on a box beside the drawer leaves the drawer, the quiz and its progress").toEqual(kept)
      }
      await answer(page, j)
      expect(await quiz(page), "the quiz goes on: the next answer counts").toEqual({ ...kept, at: 2, firstTry: 2 })
      await j.clickByMouse(".ng-explorer-close", "the drawer's ✕")
      await j.advance(300)
      expect(await quiz(page), "the drawer's ✕ still cancels the quiz").toEqual({ drawer: false, quiz: false, at: -1, firstTry: -1, abandoned: 1 })
      expect(errors, "no page error").toEqual([])
    })
  })
}

/**
 * A SESSION'S DECK AND A DECK THAT IS NOT ONE (the checkers of M1's fix). The ruling: "a checkpoint quiz, or a deck opened from a
 * session, counts as keep the drawer". The first cut kept the drawer for ANY deck while a session was open (the Mastered deck
 * opened from the badge over a unit's lessons kept it, a deck as any other on dev), and it read the keep with the drawer shut too:
 * a session's deck or Master the game shut by Esc left a press on a place staging nothing. Now the keep is a session's own deck
 * (`_inSession`, set by `studyFromSession` and a checkpoint, cleared by `openStudy`), read only while the drawer shows.
 * THE CLAIMS, by mouse at 1440x900 in free roam: a unit's lesson deck (its session's) keeps the drawer through a click on the bare
 * map; shut by Esc, it (and Master the game) lets a press on a place stage there, as on dev; the Mastered deck opened over that
 * session is a deck as any: a click on the bare map closes the drawer. The lesson's deck is opened through `openLessonStudy`,
 * the seam a unit's next-lesson button calls (challenge-ui.src.js).
 * MUTANTS (red here by name after a clean control): `_keepDrawer` without a session's deck (`practice` alone) → "a session's
 * deck: a click on the bare map leaves the drawer and its deck"; the keep read with the drawer shut (the place branch's
 * `deckShown` dropped) → "shut by Esc: a press on a place stages there"; any deck while a session is open (`this.deck`, the
 * first cut) and `openStudy` leaving `_inSession` set → "the Mastered deck over a session: a click on the bare map closes the
 * drawer".
 */
const deckOf = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { drawer: !!a.deckShown, deck: !!(a.deck && a.deck.length), key: a._posKey as string | null, session: !!a._session, inSession: !!a._inSession, keep: !!a._keepDrawer() }
})
const stagedN = (page: Page) => page.evaluate(() => (((window as W).__neural.beats || []) as W[]).filter((b) => b.beat === "roll_staged").length)
/** A place anywhere on the map (beside the drawer when it shows), not the board's own: the canvas owns the point, the picker finds it. */
const anyPlace = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, left = a.deckShown ? document.querySelector(".ng-explorer")!.getBoundingClientRect().right : 0
  const own = new Set([a.currentPos, a.focusIdx].flatMap((i: number) => (a.nodes[i] ? [i, a.nodes[i].pi] : [])))
  try {
    for (let y = 120; y < innerHeight - 120; y += 13) for (let x = innerWidth - 30; x > left + 6; x -= 7) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (a._hover && a._hover.idx >= 0 && !own.has(a._hover.idx)) return { at: [x, y] as [number, number], idx: a._hover.idx as number, pi: a.nodes[a._hover.idx].pi as number }
    }
    return null
  } finally { a._hover = was }
})
async function freeRoam(page: Page, j: ReturnType<typeof journey>, initialState?: object) {
  await j.boot("/", initialState ? { initialState } : {})
  await j.land("Mount Top"); await j.advance(1000)
  await page.keyboard.press("Escape"); await j.advance(800)
  expect(await page.evaluate(() => !!(window as W).__neural._roam), "premise: free roam (Esc left the roll)").toBe(true)
}
async function lessonDeck(page: Page, j: ReturnType<typeof journey>) {
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await page.evaluate(() => {
    const a = (window as W).__neural, dk = Object.keys(a._lessonIndex || {})[0], e = a._lessonIndex[dk]
    a.openLessonStudy({ deckKey: dk, nodeId: e.nodeId }, { name: e.unit, lessons: [{ deckKey: dk, nodeId: e.nodeId }] }, { id: e.belt })
  })
  await j.advance(600); await j.decksSettled()
  await page.waitForFunction(() => (((window as W).__neural || {}).deck || []).length > 0, null, { timeout: 20_000 })
}
test.describe("a session's deck and a deck that is not one, by mouse, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a session's deck keeps its drawer through a click on the bare map (M1)", async ({ page }) => {
    const j = journey(page)
    await freeRoam(page, j)
    await lessonDeck(page, j)
    const d0 = await deckOf(page)
    expect({ ...d0, keep: true }, "premise: a unit's lesson deck, its session's").toEqual({ ...d0, drawer: true, deck: true, session: true, inSession: true, keep: true })
    const bare = await barePoint(page)
    expect(bare, "premise: a point of bare map outside the drawer").not.toBeNull()
    await page.mouse.click(...bare!); await j.advance(300)
    expect(await deckOf(page), "a session's deck: a click on the bare map leaves the drawer and its deck").toEqual({ ...d0, keep: true })
  })
  for (const kind of ["a session's deck", "Master the game"] as const) {
    test(`${kind} shut by Esc: a press on a place stages there, as on dev`, async ({ page }) => {
      const j = journey(page)
      await freeRoam(page, j)
      if (kind === "Master the game") await j.openCorridor(); else await lessonDeck(page, j)
      expect((await deckOf(page)).keep, `premise: ${kind} keeps its drawer`).toBe(true)
      for (let i = 0; i < 3 && (await deckOf(page)).drawer; i++) { await page.keyboard.press("Escape"); await j.advance(500) }
      expect((await deckOf(page)).drawer, `premise: ${kind}: Esc shut the drawer`).toBe(false)
      const n0 = await stagedN(page), p = await anyPlace(page)
      expect(p, "premise: a place on the map").not.toBeNull()
      await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
      await page.mouse.click(...p!.at); await j.advance(800)
      const f = await page.evaluate(() => (window as W).__neural.focusIdx as number)
      expect({ staged: (await stagedN(page)) - n0, there: f === p!.idx || f === p!.pi }, `${kind} shut by Esc: a press on a place stages there`).toEqual({ staged: 1, there: true })
    })
  }
  test("the Mastered deck opened over a session's is a deck as any: a click on the bare map closes the drawer", async ({ page }) => {
    const j = journey(page)
    const prep: Record<string, number> = {}
    for (const l of UNIT1.lessons) prep[l.deckKey] = 3
    await freeRoam(page, j, { v: 2, prep, rec: { ...prep }, stage: {}, units: {}, belts: { won: {} }, days: {}, settings: {} })
    await lessonDeck(page, j)
    expect((await deckOf(page)).inSession, "premise: the session's own deck open").toBe(true)
    await j.openAccount("the badge: Settings, Account"); await j.advance(200)   // SIDE2 (v1.409.0): the badge's menu until then
    await j.clickByMouse('[data-settings-group="account"] [data-account="mastered"]', "Mastered: Show them"); await j.advance(300)
    const row = await page.evaluate(() => {
      const card = (window as W).__neural.modalCardRef.current as HTMLElement
      const r = [...card.querySelectorAll("div")].find((d) => (d as HTMLElement).style.cursor === "pointer") as HTMLElement | undefined
      if (!r) return null
      const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] as [number, number]
    })
    expect(row, "premise: a Mastered row").not.toBeNull()
    await page.mouse.click(...row!); await j.advance(600); await j.decksSettled(); await j.advance(200)
    const d = await deckOf(page)
    expect({ drawer: d.drawer, deck: d.deck, session: d.session, key: d.key !== null }, `premise: the Mastered deck open, the session still open under it (its own deck's mark: ${d.inSession})`)
      .toEqual({ drawer: true, deck: true, session: true, key: true })
    const bare = await barePoint(page)
    expect(bare, "premise: a point of bare map outside the drawer").not.toBeNull()
    await page.mouse.click(...bare!); await j.advance(300)
    expect((await deckOf(page)).drawer, "the Mastered deck over a session: a click on the bare map closes the drawer").toBe(false)
  })
})

// CONTENT-CAPSTONE'S REAL BREAK (CI run 47898072344, content-capstone.spec.ts:527), BY TOUCH. The router's place branch reads the
// keep only while the drawer shows (`!(this.deckShown && this._keepDrawer())`, `attachInput` `end`), and a phone's tap reaches the
// same line: Master the game opened in free roam and shut by Esc, a tap on a place stages there, as on dev (the CI triage measured
// staged 0 at 390x844 on c86c6e24a's bundle, where the branch read `_practiceInDrawer` alone, and a staged roll on dev). The mouse
// case is "Master the game shut by Esc" above. Added at v1.395.0, and run (8 Dec 2026): green in the checker's run of three
// different tests, once each, on scratch copies served on 8485 (the two by mouse, "a session's deck shut by Esc" and "Master the
// game shut by Esc", and this touch test), and 1 of 1 as the control (local config, port 8491, under the lock); its mutant, the
// place branch without `deckShown` (`!this._keepDrawer()`),
// rebuilt into the served bundle and run alone, red at "Master the game shut by Esc, by touch: a tap on a place stages there"
// (staged 0, not there); the source restored, the build back byte-identical.
test.describe("Master the game shut by Esc, by touch, 390x844", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test("Master the game shut by Esc: a tap on a place stages there, as on dev", async ({ page }) => {
    const j = journey(page)
    await freeRoam(page, j)
    await j.openCorridor()
    expect((await deckOf(page)).keep, "premise: Master the game keeps its drawer").toBe(true)
    for (let i = 0; i < 3 && (await deckOf(page)).drawer; i++) { await page.keyboard.press("Escape"); await j.advance(500) }
    expect((await deckOf(page)).drawer, "premise: Master the game: Esc shut the drawer").toBe(false)
    const n0 = await stagedN(page), p = await anyPlace(page)
    expect(p, "premise: a place on the map").not.toBeNull()
    await page.touchscreen.tap(...p!.at); await j.advance(800)
    const f = await page.evaluate(() => (window as W).__neural.focusIdx as number)
    expect({ staged: (await stagedN(page)) - n0, there: f === p!.idx || f === p!.pi }, "Master the game shut by Esc, by touch: a tap on a place stages there").toEqual({ staged: 1, there: true })
  })
})

/**
 * A LIST RUN KEEPS ITS DRAWER (LAB ANSWER 9 a; the orchestrator, 8 Dec 2026: "A list run keeps the drawer exactly as a session
 * deck does under M1 (one term in _keepDrawer) ...; Esc, the close button and Back still end it; on a phone a strip tap keeps it
 * too, for the same reason"). A saved list's run (LISTDECK1: "Practice this list" from its ⋮ menu, "Go through every card" inside
 * the run) is a `_session` with `deckList`, which no term of `_keepDrawer` read: the first click outside the drawer closed it and
 * the run with it, where dev, whose map press never closed the drawer on a computer, kept it (a phone's strip tap closed it on
 * both). The term: `s.deckList && !this._studyOpen`, a list run from the press that opens it (`openListSession`) to one of its
 * exits, whatever it shows (its loading, its rows, its empty state, its end card), as a session's deck keeps from its cold start
 * to "Session complete", with no other deck over it (`_studyOpen`: a deck opened from the badge is a deck as any). The first cut
 * (a1ea67911) kept only while the run's rows were drawn (`asking`); the check of it measured a press beside "Loading cards…" and
 * beside the end card closing the drawer where a session's deck kept, against the ruling's "exactly" (second round, 8 Dec 2026).
 * THE CLAIMS, for each control, one answer in: by mouse at 1440x900 a click on the bare map, on a place, and on a box beside the
 * drawer (a page landed first, so the reader's pair is installed), each in its own test; by touch at 390x844 a tap on the strip.
 * After each the drawer is open on the same run with its progress (the card it is on, the answers given), nothing staged and
 * nothing filed in Last rolls, and the next answer counts in place. Each of the drawer's own ways out still ends the run, as on
 * dev: Esc (and a place pressed then stages there: the keep is read only while the drawer shows), its ✕, and ‹ Back. WHILE ITS
 * CARDS LOAD (the list's cold decks held), a click on the bare map and a phone's strip tap leave the drawer on the loading run,
 * which fills in place, its first answer counting; Esc and the ✕ end it. A FINISHED run keeps its drawer beside its end card, as
 * a session's deck graded to its end does (pinned beside it), and its ✕ ends it. A list merely open on its page keeps nothing
 * (a click on the bare map closes the drawer), nor does the Mastered deck opened over a run.
 * RED BEFORE. First round (f38d36686's build, local config, port 8491, 8 Dec 2026): 9 of 10 red, each at its keep claim: the six
 * by mouse at "by mouse: a click on ... leaves the drawer open on the run" (drawer false), the two by touch at "by touch: a tap on
 * the strip ..." (drawer false, run false: the strip's close ended the run), the finished run's first press at "while it asks, the
 * run keeps its drawer" (drawer false); the deck over a run green (it claims a close). Second round (dc69d4bae's build, 8 Dec
 * 2026): both loading tests red at their keep claim (by mouse drawer false, loading false, the run kept hidden; by touch drawer,
 * run and list gone); the finished run's old claim, "a finished list run keeps nothing: beside its end card a click on the bare
 * map closes the drawer", run as it stood on the new build: red (expected false, received true), restated (the ruling's "exactly").
 * Green after: the file whole 72 of 72 over three repeats; these 13, 65 of 65 over five (local config, port 8491).
 * MUTANTS (second round, 8 Dec 2026; each a replacement in app.src.jsx built with dev:neural:app and run alone after a green
 * control, the served neural.js fetched from the run's own server while it ran and matching the mutant's build, the source
 * restored by git checkout and rebuilt, the build back byte-identical by sha256, 565 of 565): MA, the term removed → 11 of these
 * 13 red, each at its keep claim (drawer false; by touch the run and its list gone too; the finished run at "while it asks"), the
 * graded session deck and the deck over a run green (its first run: ten, the eleventh red in its setup, `paneSettled`); MN, the
 * narrowing back (`asking` set and read: dc69d4bae's term, its neural.js byte-identical to dc69d4bae's) → red at both loading
 * tests' keep claims (drawer false, loading false; by touch the run gone too) and at "a finished list run keeps its drawer:
 * beside its end card ..." (drawer false, end false), the other ten green; MC, `!this._studyOpen` dropped → red at "the Mastered
 * deck over a list run: a click on the bare map closes the drawer" (expected false, received true); MD, the router's place branch
 * reading the keep with the drawer shut (`!this._keepDrawer()`) → red at both "a list run shut by Esc: a press on a place stages
 * there" (staged 0, not there). The first round's four, on a1ea67911's term, were red the same way (the term removed, `asking`
 * never cleared, no `_studyOpen`, the place branch without `deckShown`).
 */
const RUN_LIST = ["Armbar from Mount", "Upa Escape", "Americana from Mount", "Cross Collar Choke from Mount", "Ezekiel Choke from Mount", "Elbow Escape from Mount"]
/** A saved list made through the app's own functions, and per name schedule rows for its first cards: { name: [count, dueIn, lastAgo] }. */
const seedList = (page: Page, listName: string, names: string[], rows: Record<string, [number, number, number]>) =>
  page.evaluate(async ({ listName, names, rows }) => {
    const a = (window as W).__neural, id = a.newList(listName)
    const picks = names.map((t: string) => a.nodes.find((n: W) => n.t === t))
    if (picks.some((n: W) => !n)) return { id, missing: names.filter((_: string, i: number) => !picks[i]), keys: [] as string[] }
    for (const n of picks) a.addToList(n.id, id)
    a._listExpand().clear()
    const today = a._epochDay()
    for (const [t, [n, dueIn, lastAgo]] of Object.entries(rows) as [string, [number, number, number]][]) {
      const k = a.deckKeyFor(picks[names.indexOf(t)]).key
      await a.hydrateDeck(k)
      a.srs[k] = a.srs[k] || {}
      for (const c of a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, n)) a.srs[k][a.cardKey(c)] = [today + dueIn, 7, today - lastAgo]
    }
    return { id, missing: [] as string[], keys: picks.map((n: W) => a.deckKeyFor(n).key) as string[] }
  }, { listName, names, rows })
/** A press at the control's measured centre, the point checked as the control's own (CLAUDE.md §6.1, §6.3): a click, or a tap. */
async function hit(page: Page, j: ReturnType<typeof journey>, sel: string, what: string, touch: boolean) {
  await barTakes(page)
  await page.locator(sel).first().scrollIntoViewIfNeeded()
  if (!touch) { await j.clickByMouse(sel, what); return }
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), x, y }
  }, sel)
  expect(at.ok, `${what}: the point under the tap is the control's`).toBe(true)
  await page.touchscreen.tap(at.x, at.y)
}
/** The run as the drawer shows it: open, the same run, its rows, the card it is on, and the answers given today in the list. */
const runOf = (page: Page, keys: string[]) => page.evaluate((keys) => {
  const a = (window as W).__neural, s = a._session, today = a._epochDay(), row = document.querySelector('[data-session-row][aria-expanded="true"]')
  const key = row && row.getAttribute("data-session-row")
  let answered = 0
  for (const k of keys) for (const r of Object.values(a.srs[k] || {}) as W[]) if (Array.isArray(r) && r[2] === today) answered++
  return { drawer: !!a.deckShown, run: !!s && s === (window as W).__run, list: s ? (s.deckList as string) || null : null, rows: !!(document.querySelector("[data-session]") as HTMLElement | null)?.offsetParent,
    card: key && a._deckState && a._deckState[key] ? key + " #" + a._deckState[key].idx : null, answered }
}, keys)
/** A point of the map's strip beside a phone's drawer with no control within a finger's reach (24 px): a tap is adjusted to a
 *  control near it (measured: the reward card's ✕, 7 px off, took a tap meant for the strip, and the drawer stayed for that). */
const stripPoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
  const control = (x: number, y: number) => { const t = document.elementFromPoint(x, y) as HTMLElement | null; return !!t && t !== a.canvasRef.current && !!t.closest("button,a,input,select,textarea,[role=button],[tabindex]") }
  const ring = [[0, 0], [-24, 0], [24, 0], [0, -24], [0, 24], [-17, -17], [17, -17], [-17, 17], [17, 17]]
  try {
    for (let y = 120; y < innerHeight - 120; y += 23) for (let x = innerWidth - 8; x > ex.right + 4; x -= 9) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current || ring.some(([dx, dy]) => control(x + dx, y + dy))) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
    }
    return null
  } finally { a._hover = was }
})
const filedN = (page: Page) => page.evaluate(() => (((window as W).__neural.beats || []) as W[]).filter((b) => b.beat === "roll_archived").length)
/** Answer the open card as a player does in front-and-back mode: Reveal, then Got it. */
async function answerCard(page: Page, j: ReturnType<typeof journey>, touch: boolean) {
  const open = '[data-session-row][aria-expanded="true"] + div'
  await expect(page.locator('[data-session-row][aria-expanded="true"]:not([data-session-done])')).toHaveCount(1, { timeout: 20_000 })
  await expect(page.locator(open + " [data-mini-reveal]")).toBeVisible({ timeout: 20_000 })
  await hit(page, j, open + " [data-mini-reveal]", "Reveal", touch)
  await hit(page, j, open + " [data-mini-got]", "Got it", touch)
  await j.advance(300)
}
/** The drawer's Explore pane as it stays: drawn again when the Systems land (`_onSystems`) and when the Principles do (`_onConcepts`),
 *  both in before a press is aimed at a list's row. The setup waited for the Systems alone, and once (the first mutant run of LAB
 *  ANSWER 9 a's second round, 8 Dec 2026) the Principles' redraw replaced the list's ⋮ while the press was being aimed ("Element is
 *  not attached to the DOM"); a probe of the served build (18 openings) saw the lists drawn four times after the drawer icon (its
 *  opening, a held job, the Systems', the Principles'), the last as late as 304 ms. A player's press is not lost there
 *  (`_afterPress` holds a redraw for a press in flight). The Principles are set and drawn in one task (`_onConcepts`). */
async function paneSettled(page: Page) {
  await page.evaluate(() => { const a = (window as W).__neural; a._ensureSystems(); a._ensureConcepts() })
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a.systems && (!!(a.concepts && a.concepts.length) || !!a._conceptsMissing) }), { timeout: 20_000 }).toBe(true)
}
/** Boot, land a page (the reader's pair comes with it), the list made, the drawer opened on it. */
async function listReady(page: Page, j: ReturnType<typeof journey>, touch: boolean, initialState?: object) {
  await j.boot("/", initialState ? { initialState } : {})
  await j.land("Mount Top")
  await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  // Armbar's first three cards came due three days ago and Upa Escape's first yesterday: four due, oldest first
  const L = await seedList(page, "Mount, the whole class", RUN_LIST, { "Armbar from Mount": [3, -3, 9], "Upa Escape": [1, -1, 6] })
  expect(L.missing, "premise: the six techniques are on the wire").toEqual([])
  await hit(page, j, ".ng-logo", "the drawer icon", touch)
  await paneSettled(page)
  return L
}
/** The run started by `ctrl` from the list's ⋮ menu, one answer in; `__run` is the run the drawer must keep. */
async function startRun(page: Page, j: ReturnType<typeof journey>, L: { id: string; keys: string[] }, ctrl: string, touch: boolean) {
  await hit(page, j, `[data-list-menu="${L.id}"]`, "the list's ⋮", touch)
  await hit(page, j, `[data-list-menu-open="${L.id}"] [data-list-menu-item="practice"]`, "Practice this list", touch)
  await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.review?.phase), { timeout: 20_000 }).toBe("due")
  if (ctrl === "Go through every card") {
    await hit(page, j, "[data-list-deck-all]", "Go through every card", touch)
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._session?.drillAll), { timeout: 10_000 }).toBe(true)
  }
  await answerCard(page, j, touch)
  await page.evaluate(() => { (window as W).__run = (window as W).__neural._session })
  const r = await runOf(page, L.keys)
  expect({ drawer: r.drawer, run: r.run, list: r.list, rows: r.rows, answered: r.answered }, `premise: ${ctrl}: the run open in the drawer, one answer in`)
    .toEqual({ drawer: true, run: true, list: L.id, rows: true, answered: 1 })
  return r
}
const CONTROLS = ["Practice this list", "Go through every card"] as const
for (const ctrl of CONTROLS) {
  test.describe(`a list run (${ctrl}), by mouse, 1440x900`, () => {
    test.use({ viewport: { width: 1440, height: 900 } })
    for (const [where, out] of [["the bare map", "Esc"], ["a place", "its ✕"], ["a box beside the drawer", "‹ Back"]] as const) {
      test(`${ctrl}: a click on ${where} leaves the drawer on the run; ${out} still ends it (LAB ANSWER 9 a)`, async ({ page }) => {
        const errors: string[] = []
        page.on("pageerror", (e) => errors.push(e.message))
        const j = journey(page)
        const L = await listReady(page, j, false)
        if (where === "the bare map") {
          // the list merely open on its page keeps nothing: the click closes the drawer (UXLAB #25), and the drawer icon brings it back
          await hit(page, j, `[data-list-open="${L.id}"]`, "the list's chevron", false); await j.advance(600)
          const p0 = await barePoint(page)
          expect(p0, "premise: a point of bare map outside the drawer").not.toBeNull()
          await page.mouse.click(...p0!); await j.advance(300)
          expect(await page.evaluate(() => ({ drawer: !!(window as W).__neural.deckShown, keep: !!(window as W).__neural._keepDrawer() })), "a list open on its page keeps nothing: a click on the bare map closes the drawer").toEqual({ drawer: false, keep: false })
          await hit(page, j, ".ng-logo", "the drawer icon", false); await j.advance(300)
        }
        const r0 = await startRun(page, j, L, ctrl, false)
        const n0 = await stagedN(page), f0 = await filedN(page)
        if (where === "the bare map") {
          const p = await barePoint(page)
          expect(p, "premise: a point of bare map outside the drawer").not.toBeNull()
          await page.mouse.click(...p!)
        } else if (where === "a place") {
          const p = await placePoint(page)
          expect(p, "premise: a place drawn beside the drawer").not.toBeNull()
          await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
          await page.mouse.click(...p!.at)
        } else {
          expect(await page.evaluate(() => !!(window as W).__neural._reader?.hooked), "premise: the reader, and with it the press-outside pair, is installed").toBe(true)
          const beside = await page.evaluate(() => {
            const a = (window as W).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
            const d = document.createElement("div"); d.id = "lr-beside"
            Object.assign(d.style, { position: "fixed", left: ex.right + 160 + "px", top: "300px", width: "160px", height: "60px", zIndex: "89" })
            ;(a.__ngRoot || document.body).appendChild(d)
            const r = d.getBoundingClientRect()
            return { at: [r.left + 40, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 40, r.top + 30) === d }
          })
          expect(beside.top, "premise: the box beside the drawer is what the press meets").toBe(true)
          await page.mouse.click(...beside.at)
          await page.evaluate(() => document.getElementById("lr-beside")!.remove())
        }
        await j.advance(300)
        expect({ ...(await runOf(page, L.keys)), staged: (await stagedN(page)) - n0, filed: (await filedN(page)) - f0 },
          `by mouse: a click on ${where} leaves the drawer open on the run, its progress kept, nothing staged or filed (${ctrl})`).toEqual({ ...r0, staged: 0, filed: 0 })
        await answerCard(page, j, false)
        expect((await runOf(page, L.keys)), "the run goes on: the next answer counts, in place").toMatchObject({ drawer: true, run: true, rows: true, answered: 2 })
        if (out === "Esc") {
          await page.keyboard.press("Escape"); await j.advance(500)
          expect((await runOf(page, L.keys)).drawer, "Esc still ends the run: the drawer shuts, as on dev").toBe(false)
          const s0 = await stagedN(page), p = await anyPlace(page)
          expect(p, "premise: a place on the map").not.toBeNull()
          await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
          await page.mouse.click(...p!.at); await j.advance(800)
          const f = await page.evaluate(() => (window as W).__neural.focusIdx as number)
          expect({ staged: (await stagedN(page)) - s0, there: f === p!.idx || f === p!.pi }, "a list run shut by Esc: a press on a place stages there, as on dev").toEqual({ staged: 1, there: true })
        } else if (out === "its ✕") {
          await j.clickByMouse(".ng-explorer-close", "the drawer's ✕"); await j.advance(500)
          expect((await runOf(page, L.keys)).drawer, "the drawer's ✕ still ends the run: the drawer shuts, as on dev").toBe(false)
          await j.clickByMouse(".ng-logo", "the drawer icon"); await j.advance(300)
          expect(await page.evaluate(() => ({ drawer: !!(window as W).__neural.deckShown, run: !!(window as W).__neural._session })), "...and the drawer opened again shows no run").toEqual({ drawer: true, run: false })
        } else {
          await j.clickByMouse("[data-pane-back]", "‹ Back"); await j.advance(500)
          expect(await page.evaluate(() => ({ drawer: !!(window as W).__neural.deckShown, run: !!(window as W).__neural._session, view: (window as W).__neural._viewMode })), "‹ Back still ends the run: the drawer stays, on Explore, as on dev").toEqual({ drawer: true, run: false, view: "explore" })
        }
        expect(errors, "no page error").toEqual([])
      })
    }
  })
  test.describe(`a list run (${ctrl}), by touch, 390x844`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
    test(`${ctrl}: a tap on the strip leaves the drawer on the run; its ✕ still ends it (LAB ANSWER 9 a)`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const j = journey(page)
      const L = await listReady(page, j, true)
      const r0 = await startRun(page, j, L, ctrl, true)
      const n0 = await stagedN(page), f0 = await filedN(page)
      const p = await stripPoint(page)
      expect(p, "premise: a point of the map's strip beside the drawer, no control within a finger's reach").not.toBeNull()
      await page.touchscreen.tap(...p!); await j.advance(300)
      expect({ ...(await runOf(page, L.keys)), staged: (await stagedN(page)) - n0, filed: (await filedN(page)) - f0 },
        `by touch: a tap on the strip leaves the drawer open on the run, its progress kept, nothing staged or filed (${ctrl})`).toEqual({ ...r0, staged: 0, filed: 0 })
      await answerCard(page, j, true)
      expect((await runOf(page, L.keys)), "the run goes on: the next answer counts, in place").toMatchObject({ drawer: true, run: true, rows: true, answered: 2 })
      await hit(page, j, ".ng-explorer-close", "the drawer's ✕", true); await j.advance(500)
      expect((await runOf(page, L.keys)).drawer, "the drawer's ✕ still ends the run: the drawer shuts, as on dev").toBe(false)
      expect(errors, "no page error").toEqual([])
    })
  })
}
/** Hold every deck chunk the app asks for from `on` (the manifest passes), each until `release`: a deck not in yet stays out.
 *  Registered after the boot, so it sees a request before the harness's own route and hands it on (`fallback`). */
async function holdDecks(page: Page) {
  const h = { on: false, held: [] as string[], waiting: [] as (() => void)[] }
  await page.route("**/flashcards/*.json", async (r) => {
    if (!h.on || /\/_index\.json/.test(r.request().url())) return r.fallback()
    h.held.push(new URL(r.request().url()).pathname.split("/").pop()!)
    await new Promise<void>((res) => h.waiting.push(res))
    try { await r.fallback() } catch { /* the page went away */ }
  })
  return { h, release: () => { h.on = false; for (const go of h.waiting.splice(0)) go() } }
}
/** The run while its cards load: open, the same run, and its one line, "Loading cards…". */
const loadingOf = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session, e = document.querySelector("[data-session-empty]") as HTMLElement | null
  return { drawer: !!a.deckShown, run: !!s && s === (window as W).__run, list: s ? (s.deckList as string) || null : null, loading: !!e?.offsetParent && e.textContent === "Loading cards…" }
})
for (const touch of [false, true]) {
  test.describe(`a list run while its cards load, ${touch ? "by touch, 390x844" : "by mouse, 1440x900"}`, () => {
    test.use(touch ? { hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } } : { viewport: { width: 1440, height: 900 } })
    test(`a list run keeps its drawer while its cards load: ${touch ? "a tap on the strip" : "a click on the bare map"} leaves it loading, the cards fill in place and the first answer counts; ${touch ? "its ✕" : "Esc"} ends it (LAB ANSWER 9 a)`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const j = journey(page)
      const L = await listReady(page, j, touch)
      const hold = await holdDecks(page)
      const cold = await page.evaluate((keys) => keys.filter((k: string) => !(window as W).__neural._deckResident(k)), L.keys)
      expect(cold.length, `premise: a deck of the list is not in yet (${cold.join(", ")})`).toBeGreaterThan(0)
      hold.h.on = true
      await hit(page, j, `[data-list-menu="${L.id}"]`, "the list's ⋮", touch)
      await hit(page, j, `[data-list-menu-open="${L.id}"] [data-list-menu-item="practice"]`, "Practice this list", touch)
      await j.advance(300)
      await page.evaluate(() => { (window as W).__run = (window as W).__neural._session })
      await expect.poll(() => hold.h.held.length, { message: "premise: the list's cold decks were asked for, and are held" }).toBeGreaterThan(0)
      expect(await loadingOf(page), "premise: the run open in the drawer, its cards loading").toEqual({ drawer: true, run: true, list: L.id, loading: true })
      const n0 = await stagedN(page), f0 = await filedN(page)
      const p = touch ? await stripPoint(page) : await barePoint(page)
      expect(p, touch ? "premise: a point of the map's strip beside the drawer, no control within a finger's reach" : "premise: a point of bare map outside the drawer").not.toBeNull()
      if (touch) await page.touchscreen.tap(...p!); else await page.mouse.click(...p!)
      await j.advance(300)
      expect({ ...(await loadingOf(page)), staged: (await stagedN(page)) - n0, filed: (await filedN(page)) - f0 },
        `${touch ? "by touch: a tap on the strip" : "by mouse: a click on the bare map"} leaves the drawer open on the run, its cards still loading, nothing staged or filed`)
        .toEqual({ drawer: true, run: true, list: L.id, loading: true, staged: 0, filed: 0 })
      hold.release()
      await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.review?.phase), { timeout: 20_000, message: "the cards land" }).toBe("due")
      expect(await runOf(page, L.keys), "the run fills in place, in the same drawer").toMatchObject({ drawer: true, run: true, list: L.id, rows: true, answered: 0 })
      await answerCard(page, j, touch)
      expect(await runOf(page, L.keys), "its first answer counts").toMatchObject({ drawer: true, run: true, rows: true, answered: 1 })
      if (touch) await hit(page, j, ".ng-explorer-close", "the drawer's ✕", true); else await page.keyboard.press("Escape")
      await j.advance(500)
      expect((await runOf(page, L.keys)).drawer, `${touch ? "the drawer's ✕" : "Esc"} still ends the run: the drawer shuts, as on dev`).toBe(false)
      expect(errors, "no page error").toEqual([])
    })
  })
}
test.describe("a list run that has finished, and a deck over a run, by mouse, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  // RESTATED (LAB ANSWER 9 a's second round, 8 Dec 2026). It claimed "a finished list run keeps nothing: beside its end card a click
  // on the bare map closes the drawer", true under the first cut's `asking`. The ruling's word is "exactly as a session deck does
  // under M1", and a session's deck graded to its end keeps its drawer beside "Session complete" (the check's measure; pinned in the
  // next test), so a list run keeps from the press that opens it to an exit (MEDAL-LAB's decision). The old claim, run as it stood
  // on the new build: red (expected false, received true: the drawer stayed on the end card).
  test("a finished list run keeps its drawer as a session's deck graded to its end does: beside its end card a click on the bare map leaves it; its ✕ ends it (LAB ANSWER 9 a)", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    // every card of Upa Escape learned, due in 9 days, but its first, due yesterday: one card to ask, and nothing new after it
    const L = await page.evaluate(async () => {
      const a = (window as W).__neural, n = a.nodes.find((x: W) => x.t === "Upa Escape"), k = a.deckKeyFor(n).key, id = a.newList("Upa, one card due")
      a.addToList(n.id, id); a._listExpand().clear()
      await a.hydrateDeck(k)
      const today = a._epochDay(), qs = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).map((c: W) => a.cardKey(c))
      a.srs[k] = {}
      qs.forEach((q: string, i: number) => { a.srs[k][q] = i ? [today + 9, 7, today - 5] : [today - 1, 7, today - 6] })
      return { id, keys: [k] }
    })
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await paneSettled(page)
    await hit(page, j, `[data-list-menu="${L.id}"]`, "the list's ⋮", false)
    await hit(page, j, `[data-list-menu-open="${L.id}"] [data-list-menu-item="practice"]`, "Practice this list", false)
    await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.review?.phase), { timeout: 20_000 }).toBe("due")
    await page.evaluate(() => { (window as W).__run = (window as W).__neural._session })
    const p0 = await barePoint(page)
    expect(p0, "premise: a point of bare map outside the drawer").not.toBeNull()
    await page.mouse.click(...p0!); await j.advance(300)
    expect(await runOf(page, L.keys), "while it asks, the run keeps its drawer: a click on the bare map leaves it").toMatchObject({ drawer: true, run: true, rows: true, answered: 0 })
    await answerCard(page, j, false)
    await expect(page.locator("[data-session-complete]"), "premise: the run finished, its end card shown").toBeVisible({ timeout: 10_000 })
    const end = () => page.evaluate(() => {
      const a = (window as W).__neural, e = document.querySelector("[data-session-complete]") as HTMLElement | null
      return { drawer: !!a.deckShown, run: !!a._session && a._session === (window as W).__run, end: !!e?.offsetParent }
    })
    const n0 = await stagedN(page), f0 = await filedN(page)
    const p = await barePoint(page)
    expect(p, "premise: a point of bare map outside the drawer").not.toBeNull()
    await page.mouse.click(...p!); await j.advance(300)
    expect({ ...(await end()), staged: (await stagedN(page)) - n0, filed: (await filedN(page)) - f0 },
      "a finished list run keeps its drawer: beside its end card a click on the bare map leaves the drawer open on the end card, nothing staged or filed")
      .toEqual({ drawer: true, run: true, end: true, staged: 0, filed: 0 })
    await j.clickByMouse(".ng-explorer-close", "the drawer's ✕"); await j.advance(500)
    expect((await end()).drawer, "the drawer's ✕ still ends the finished run: the drawer shuts").toBe(false)
    await j.clickByMouse(".ng-logo", "the drawer icon"); await j.advance(300)
    expect(await page.evaluate(() => ({ drawer: !!(window as W).__neural.deckShown, run: !!(window as W).__neural._session })), "...and the drawer opened again shows no run").toEqual({ drawer: true, run: false })
    expect(errors, "no page error").toEqual([])
  })
  // M1'S OWN FACT THE RESTATEMENT ABOVE RESTS ON (the check's deckdone measure, 8 Dec 2026, pinned here): a unit's lesson deck, its
  // session's, every card graded and "Session complete" on its end card, still keeps its drawer through a click on the bare map.
  test("a session's deck graded to its end keeps its drawer beside its end card, as a finished list run does (M1, LAB ANSWER 9 a)", async ({ page }) => {
    const j = journey(page)
    await freeRoam(page, j)
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    await lessonDeck(page, j)
    await page.evaluate(() => { (window as W).__neural.drillFootRef.current.dataset.studyFoot = "1" })
    const done = page.locator("[data-session-complete]")
    let graded = 0
    for (; graded < 40 && !(await done.isVisible()); graded++) {
      await expect(page.locator(".ng-drill [data-study-foot] [data-reveal]"), "premise: the next card asks").toBeVisible({ timeout: 20_000 })
      await j.studyGrade(); await j.advance(400)
    }
    await expect(done, `premise: every card graded (${graded}), the session's end card shown`).toContainText("Session complete")
    const d0 = await deckOf(page)
    expect({ drawer: d0.drawer, session: d0.session, inSession: d0.inSession, keep: d0.keep }, "premise: the session's own deck, graded to its end, keeps")
      .toEqual({ drawer: true, session: true, inSession: true, keep: true })
    const bare = await barePoint(page)
    expect(bare, "premise: a point of bare map outside the drawer").not.toBeNull()
    await page.mouse.click(...bare!); await j.advance(300)
    expect({ ...(await deckOf(page)), end: await done.isVisible() }, "a session's deck graded to its end: a click on the bare map leaves the drawer on its end card").toEqual({ ...d0, end: true })
  })
  test("the Mastered deck opened over a list run is a deck as any: a click on the bare map closes the drawer (LAB ANSWER 9 a)", async ({ page }) => {
    const j = journey(page)
    const prep: Record<string, number> = {}
    for (const l of UNIT1.lessons) prep[l.deckKey] = 3
    const L = await listReady(page, j, false, { v: 2, prep, rec: { ...prep }, stage: {}, units: {}, belts: { won: {} }, days: {}, settings: {} })
    await startRun(page, j, L, "Practice this list", false)
    await j.openAccount("the badge: Settings, Account"); await j.advance(200)   // SIDE2 (v1.409.0): the badge's menu until then
    await j.clickByMouse('[data-settings-group="account"] [data-account="mastered"]', "Mastered: Show them"); await j.advance(300)
    const row = await page.evaluate(() => {
      const card = (window as W).__neural.modalCardRef.current as HTMLElement
      const r = [...card.querySelectorAll("div")].find((d) => (d as HTMLElement).style.cursor === "pointer") as HTMLElement | undefined
      if (!r) return null
      const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2] as [number, number]
    })
    expect(row, "premise: a Mastered row").not.toBeNull()
    await page.mouse.click(...row!); await j.advance(600); await j.decksSettled(); await j.advance(200)
    const d = await deckOf(page)
    expect({ drawer: d.drawer, deck: d.deck, run: await page.evaluate(() => (window as W).__neural._session === (window as W).__run) }, "premise: the Mastered deck open, the list run still open under it")
      .toEqual({ drawer: true, deck: true, run: true })
    const bare = await barePoint(page)
    expect(bare, "premise: a point of bare map outside the drawer").not.toBeNull()
    await page.mouse.click(...bare!); await j.advance(300)
    expect((await deckOf(page)).drawer, "the Mastered deck over a list run: a click on the bare map closes the drawer").toBe(false)
  })
})

/**
 * N1 (PR #513's independent reader, Re-check 2: version skew in the reader's pair). `reader.js` is fetched as
 * `app/reader.js?v=<the app's version>` (`_appAsset`) when the first page comes, and the server holds only the new file, so a tab
 * opened before this deploy that lands its first page after it runs this branch's pair against an app with no `_keepDrawer`:
 * every press made while its drawer showed threw "app._keepDrawer is not a function" in the pair's capture listener, and the
 * close the pair decides never came. The pair now asks `_keepDrawer` where the app has it, and where it does not the drawer keeps,
 * so the pair never arms: that app had no pair (dev's reader closes nothing on a press outside the drawer). Its one other read of
 * the app that dev lacked, `_pressAway`, is a field: absent, it is never equal to a press's time.
 * CLAIM CHANGED (the sync's verifier, 9 Dec 2026, "the mixed tab behaves as dev": FAILS): the first cut fell back to
 * `_practiceInDrawer` (the reader's suggested fix, the orchestrator's step 2), which keeps Master the game alone, so in dev's app
 * with this reader a box beside a list's drawer closed it and one beside a checkpoint's closed it and abandoned the quiz
 * (`checkpoint_abandoned` 1), where dev's own reader keeps both. That test's list claim ("the click closes it, as
 * `_practiceInDrawer` (false) says") was run first on the new reader and went red as it must (shown true, no error); it now says
 * the drawer stays, as dev's, and the checkpoint is a claim of its own.
 * THE CLAIMS, by mouse at 1440x900, the branch's reader against this app with `_keepDrawer` shadowed by `undefined` on the
 * instance for the press alone (its other callers, the map's router and a phone's strip tap, are not reached by a press on a
 * box beside the drawer): the drawer on its list, a click on a box beside it leaves it; Master the game open, the same click leaves
 * the drawer and its session; a checkpoint started from Master the game, one answer in, the same click leaves the drawer, the
 * quiz and its progress, nothing abandoned; no page error. Probed in dev 6644f4317's app with this reader (scratch, 9 Dec): the
 * list and the checkpoint kept, as on dev; with the first cut, closed and abandoned.
 * RED WITHOUT THE FALLBACK (9 Dec 2026, each built alone after a green control of both tests, the served reader.js the mutant's by
 * sha256, the source restored and the build back byte-identical; local config, port 8491): MN1, the pair's call back to a bare
 * `app._keepDrawer()`, red at the list claim and the checkpoint's (errors ["a._keepDrawer is not a function"]); MN1P, the first
 * cut's `_practiceInDrawer`, red at the list claim (shown false) and the checkpoint's (the drawer shut, the quiz gone, abandoned 1).
 */
test.describe("the reader's pair against an app from before the deploy, by mouse, 1440x900 (N1)", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  /** a click on a box beside the drawer, the app without `_keepDrawer` while it is made */
  async function besideClick(page: Page, j: ReturnType<typeof journey>) {
    const beside = await page.evaluate(() => {
      const a = (window as W).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
      const d = document.createElement("div"); d.id = "n1-beside"
      Object.assign(d.style, { position: "fixed", left: ex.right + 160 + "px", top: "300px", width: "160px", height: "60px", zIndex: "89" })
      ;(a.__ngRoot || document.body).appendChild(d)
      a._keepDrawer = undefined
      const r = d.getBoundingClientRect()
      return { at: [r.left + 40, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 40, r.top + 30) === d, gone: typeof a._keepDrawer }
    })
    expect(beside, "premise: the box beside the drawer is what the press meets, and the app has no `_keepDrawer`").toMatchObject({ top: true, gone: "undefined" })
    await page.mouse.click(...beside.at); await j.advance(300)
    await page.evaluate(() => { const a = (window as W).__neural; delete a._keepDrawer; document.getElementById("n1-beside")!.remove() })
  }
  test("an app with no `_keepDrawer`: a click on a box beside the drawer throws nothing and closes nothing, as dev's reader (N1)", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    expect(await page.evaluate(() => !!(window as W).__neural._reader?.hooked), "premise: the reader, and with it the press-outside pair, is installed").toBe(true)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await expect.poll(() => state(page).then((s) => [s.shown, s.practice]), { message: "premise: the drawer is open on its list" }).toEqual([true, false])
    await besideClick(page, j)
    expect({ shown: (await state(page)).shown, errors }, "the drawer on its list: the click leaves it, as dev's reader does, and throws nothing").toEqual({ shown: true, errors: [] })
    await j.openCorridor({ allBelts: false })
    await expect.poll(() => state(page).then((s) => s.shown && s.practice), { message: "premise: Master the game is open in the drawer" }).toBe(true)
    expect(await page.evaluate(() => { (window as W).__openSession = (window as W).__neural._session; return !!(window as W).__openSession }), "premise: a session is open").toBe(true)
    await besideClick(page, j)
    expect({ ...(await state(page)), errors }, "Master the game: the click leaves the drawer and its session, and throws nothing")
      .toEqual({ shown: true, practice: true, same: true, errors: [] })
  })
  test("an app with no `_keepDrawer`: a checkpoint keeps its drawer, the quiz and its progress through a click on a box beside it (N1)", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    const prep: Record<string, number> = {}
    for (const l of UNIT1.lessons) prep[l.deckKey] = 3
    await j.boot("/", { initialState: { v: 2, prep, rec: { ...prep }, stage: {}, units: {}, belts: { won: {} }, days: {}, settings: {} } })
    await j.land("Mount Top")
    await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
    expect(await page.evaluate(() => !!(window as W).__neural._reader?.hooked), "premise: the reader, and with it the press-outside pair, is installed").toBe(true)
    await j.rig("checkpoint-pick", [0.1, 0.3, 0.5, 0.7, 0.9, 0.2])
    await j.openCorridor()
    const cp = `[data-checkpoint="white/${UNIT1.id}"]`
    await page.locator(cp).first().scrollIntoViewIfNeeded()
    await j.clickByMouse(cp, "Start checkpoint, in Master the game")
    await j.decksSettled()
    await answer(page, j)
    await page.waitForFunction(() => { const a = (window as W).__neural; return !!a._mc && !!a._checkpoint }, null, { timeout: 20_000 })
    await page.evaluate(() => { (window as W).__cp = (window as W).__neural._checkpoint })
    const kept = { drawer: true, quiz: true, at: 1, firstTry: 1, abandoned: 0 }
    expect(await quiz(page), "premise: the drawer shows the quiz, one right answer in").toEqual(kept)
    await besideClick(page, j)
    expect({ ...(await quiz(page)), errors }, "a checkpoint: the click leaves the drawer, the quiz and its progress, nothing abandoned, and throws nothing")
      .toEqual({ ...kept, errors: [] })
  })
})

/**
 * A RECEIVED CLASS'S RUN KEEPS ITS DRAWER (LAB ANSWER 9 a's untested case, PR #513's independent reader, Re-check 2: "No spec runs
 * this case ... but the code path is identical"). A shared class's link (`/l/<code>`, built as share-lists.spec.ts builds one: a
 * coach's list of the six techniques above, `listShareCode`) opens on a fresh device with the drawer on the class, and its "Drill
 * these" (`[data-shared-drill]`) is `openListSession("__shared")`: a run whose `deckList` is the truthy "__shared", kept by the
 * same term as an own list's (`s.deckList && !this._studyOpen`). The recipient has studied these moves before (their first cards
 * due, seeded on the recipient's device as the own list's tests seed theirs), so the run asks at once.
 * THE CLAIMS, one answer in: by mouse at 1440x900 a click on the bare map, on a place, and on a box beside the drawer (a page
 * landed first, so the reader's pair is installed: on the link's arrival nothing is; the page is the class's first place,
 * pressed on the map, H1's walk, and the drawer opened again on the class), each in its own test; by touch at 390x844 a tap on
 * the strip. After each the drawer is open on the same run with its progress, nothing staged and nothing filed, and the next
 * answer counts in place. Each of the drawer's own ways out still ends it: Esc (and a place pressed then stages there), its ✕,
 * and ‹ Back (the drawer stays, on Explore). On a phone nothing opens at the link's arrival: its "Class ▸" opens the drawer on
 * the class. MUTANT MA (8 Dec 2026, built alone and run after a green control, as above: the list-run term removed from
 * `_keepDrawer`, `s.deckList && !this._studyOpen`): red at all four keep claims (by mouse the drawer shut, the run's rows gone;
 * by touch the run and its list gone too: drawer false, run false, list null).
 */
/** The class's link opened as a player opens it, the moves' first cards due on the recipient's device, "Drill these" pressed,
 *  one answer in. `landed`: a page landed first (the class's first lit place pressed on the map, the drawer opened again). */
async function receivedRun(page: Page, j: ReturnType<typeof journey>, touch: boolean, landed = false) {
  await j.boot("/")
  await j.land("Mount Top")
  const code = await page.evaluate((names) => {
    const a = (window as W).__neural, id = a.newList()
    for (const t of names) a.addToList(a.nodes.find((n: W) => n.t === t).id, id)
    return a.listShareCode(id) as string
  }, RUN_LIST)
  // the site serves `/l/<code>` with its link shell (source/public/l.html); the test server serves files only
  const shell = readFileSync(resolve(__dirname, "../../source/public/l.html"))
  await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))
  await j.boot(`/l/${code}`)
  await j.advance(3000)
  await expect.poll(() => page.evaluate(() => ((window as W).__neural._sharedIncoming?.ids || []).length), { message: "premise: the link's class arrived" }).toBe(RUN_LIST.length)
  await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
  const keys = await page.evaluate(async () => {
    const a = (window as W).__neural, nodes = ((a._sharedIncoming?.ids || []) as string[]).map((id: string) => a.nodes.find((n: W) => n.id === id))
    const today = a._epochDay(), out: string[] = []
    for (const n of nodes) {
      const k = a.deckKeyFor(n).key; out.push(k)
      if (n.t !== "Armbar from Mount" && n.t !== "Upa Escape") continue
      await a.hydrateDeck(k)
      a.srs[k] = a.srs[k] || {}
      for (const c of a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, n.t === "Upa Escape" ? 1 : 3)) a.srs[k][a.cardKey(c)] = [today - (n.t === "Upa Escape" ? 1 : 3), 7, today - 9]
    }
    return out
  })
  expect(keys.length, "premise: the link resolved to the six techniques").toBe(RUN_LIST.length)
  // at a computer the class's drawer is open at arrival; on a phone nothing auto-opens, and "Class ▸" opens it on the class
  if (touch && !(await page.evaluate(() => !!(window as W).__neural.deckShown))) { await hit(page, j, "[data-share-open]", "Class ▸", true); await j.advance(600) }
  expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: the class's drawer open").toBe(true)
  if (landed) {
    // H1's walk: the class's first lit place pressed beside its drawer stages there (its page lands, and the reader with it), the
    // drawer closes and the class stays lit; the drawer icon opens it again on the class
    const lit = await page.evaluate(() => {
      const a = (window as W).__neural, was = a._hover, set = a._focusIdxSet, left = document.querySelector(".ng-explorer")!.getBoundingClientRect().right
      try {
        for (let y = 90; y < innerHeight - 90; y += 5) for (let x = innerWidth - 8; x > left + 8; x -= 5) {
          if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
          a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
          if (a._hover && a._hover.idx >= 0 && set && set.has(a._hover.idx)) return [x, y] as [number, number]
        }
        return null
      } finally { a._hover = was }
    })
    expect(lit, "premise: a lit place of the class beside its drawer").not.toBeNull()
    await page.mouse.move(lit![0] - 20, lit![1] - 20); await page.mouse.move(...lit!)
    await page.mouse.click(...lit!); await j.advance(1500)
    await expect(page.locator('[data-reader][data-reader-ready="true"]'), "premise: the place's page landed").toBeVisible({ timeout: 20_000 })
    expect(await page.evaluate(() => !!(window as W).__neural._reader?.hooked), "premise: the reader, and with it the press-outside pair, is installed").toBe(true)
    await hit(page, j, ".ng-logo", "the drawer icon", touch); await j.advance(300)
  }
  await paneSettled(page)
  await hit(page, j, "[data-shared-drill]", "Drill these", touch)
  await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.review?.phase), { timeout: 20_000 }).toBe("due")
  await answerCard(page, j, touch)
  await page.evaluate(() => { (window as W).__run = (window as W).__neural._session })
  const r = await runOf(page, keys)
  expect({ drawer: r.drawer, run: r.run, list: r.list, rows: r.rows, answered: r.answered }, "premise: the received class's run open in the drawer, one answer in")
    .toEqual({ drawer: true, run: true, list: "__shared", rows: true, answered: 1 })
  return { keys, r0: r }
}
test.describe("a received class's run, by mouse, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  for (const [where, out] of [["the bare map", "Esc"], ["a place", "its ✕"], ["a box beside the drawer", "‹ Back"]] as const) {
    test(`a received class's run ("Drill these"): a click on ${where} leaves the drawer on the run; ${out} still ends it (LAB ANSWER 9 a)`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(e.message))
      const j = journey(page)
      const { keys, r0 } = await receivedRun(page, j, false, where === "a box beside the drawer")
      const n0 = await stagedN(page), f0 = await filedN(page)
      if (where === "the bare map") {
        const p = await barePoint(page)
        expect(p, "premise: a point of bare map outside the drawer").not.toBeNull()
        await page.mouse.click(...p!)
      } else if (where === "a place") {
        const p = await placePoint(page)
        expect(p, "premise: a place drawn beside the drawer").not.toBeNull()
        await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
        await page.mouse.click(...p!.at)
      } else {
        const beside = await page.evaluate(() => {
          const a = (window as W).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
          const d = document.createElement("div"); d.id = "rc-beside"
          Object.assign(d.style, { position: "fixed", left: ex.right + 160 + "px", top: "300px", width: "160px", height: "60px", zIndex: "89" })
          ;(a.__ngRoot || document.body).appendChild(d)
          const r = d.getBoundingClientRect()
          return { at: [r.left + 40, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 40, r.top + 30) === d }
        })
        expect(beside.top, "premise: the box beside the drawer is what the press meets").toBe(true)
        await page.mouse.click(...beside.at)
        await page.evaluate(() => document.getElementById("rc-beside")!.remove())
      }
      await j.advance(300)
      expect({ ...(await runOf(page, keys)), staged: (await stagedN(page)) - n0, filed: (await filedN(page)) - f0 },
        `by mouse: a click on ${where} leaves the drawer open on the received class's run, its progress kept, nothing staged or filed`).toEqual({ ...r0, staged: 0, filed: 0 })
      await answerCard(page, j, false)
      expect(await runOf(page, keys), "the run goes on: the next answer counts, in place").toMatchObject({ drawer: true, run: true, list: "__shared", rows: true, answered: 2 })
      if (out === "Esc") {
        await page.keyboard.press("Escape"); await j.advance(500)
        expect((await runOf(page, keys)).drawer, "Esc still ends the run: the drawer shuts, as on dev").toBe(false)
        const s0 = await stagedN(page), p = await anyPlace(page)
        expect(p, "premise: a place on the map").not.toBeNull()
        await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
        await page.mouse.click(...p!.at); await j.advance(800)
        const f = await page.evaluate(() => (window as W).__neural.focusIdx as number)
        expect({ staged: (await stagedN(page)) - s0, there: f === p!.idx || f === p!.pi }, "a received class's run shut by Esc: a press on a place stages there, as on dev").toEqual({ staged: 1, there: true })
      } else if (out === "its ✕") {
        await j.clickByMouse(".ng-explorer-close", "the drawer's ✕"); await j.advance(500)
        expect((await runOf(page, keys)).drawer, "the drawer's ✕ still ends the run: the drawer shuts, as on dev").toBe(false)
        await j.clickByMouse(".ng-logo", "the drawer icon"); await j.advance(300)
        expect(await page.evaluate(() => ({ drawer: !!(window as W).__neural.deckShown, run: !!(window as W).__neural._session })), "...and the drawer opened again shows no run").toEqual({ drawer: true, run: false })
      } else {
        await j.clickByMouse("[data-pane-back]", "‹ Back"); await j.advance(500)
        expect(await page.evaluate(() => ({ drawer: !!(window as W).__neural.deckShown, run: !!(window as W).__neural._session, view: (window as W).__neural._viewMode })), "‹ Back still ends the run: the drawer stays, on Explore, as on dev").toEqual({ drawer: true, run: false, view: "explore" })
      }
      expect(errors, "no page error").toEqual([])
    })
  }
})
test.describe("a received class's run, by touch, 390x844", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  test(`a received class's run ("Drill these"): a tap on the strip leaves the drawer on the run; its ✕ still ends it (LAB ANSWER 9 a)`, async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    const { keys, r0 } = await receivedRun(page, j, true)
    const n0 = await stagedN(page), f0 = await filedN(page)
    const p = await stripPoint(page)
    expect(p, "premise: a point of the map's strip beside the drawer, no control within a finger's reach").not.toBeNull()
    await page.touchscreen.tap(...p!); await j.advance(300)
    expect({ ...(await runOf(page, keys)), staged: (await stagedN(page)) - n0, filed: (await filedN(page)) - f0 },
      "by touch: a tap on the strip leaves the drawer open on the received class's run, its progress kept, nothing staged or filed").toEqual({ ...r0, staged: 0, filed: 0 })
    await answerCard(page, j, true)
    expect(await runOf(page, keys), "the run goes on: the next answer counts, in place").toMatchObject({ drawer: true, run: true, list: "__shared", rows: true, answered: 2 })
    await hit(page, j, ".ng-explorer-close", "the drawer's ✕", true); await j.advance(500)
    expect((await runOf(page, keys)).drawer, "the drawer's ✕ still ends the run: the drawer shuts, as on dev").toBe(false)
    expect(errors, "no page error").toEqual([])
  })
})

/**
 * A PLAYED ROLL UNDER A KEEPING DRAWER (LAB ANSWER 9 a's untested case, PR #513's independent reader, Re-check 2: "the 9 a tests
 * use `j.land` and make no move, so their `filed: 0` holds without a roll to file"). A move is made first (a transition, its
 * success rigged), so the roll is a played one and Last rolls has something to file; then the drawer keeps: a list run (each of
 * its controls), and beside it, for the same presses, Master the game and a unit's lesson deck (a session's deck, M1). By mouse
 * at 1440x900, the bare map then a place, or a place then the bare map. The reader's reading, measured here: beside a drawer that
 * keeps, a press on the map, bare or on a place, is the bare map's (`_tapBackground` → `_closePage`, U258-R1), so the FIRST press
 * closes the page: the address the site's root, free roam, the played roll filed in Last rolls once (`roll_archived`, one more
 * on the shelf, nothing thrown away), nothing staged; the drawer and what it shows stay, the same session (a list run's progress
 * whole, and its next answer counts). The SECOND press, in free roam beside the same drawer, does nothing more.
 * ON DEV (6644f4317, measured before the merge by a scratch probe of the same steps, never committed; dev has no keep, and on a
 * computer its map press never closed the drawer): the bare map's press did the same there (the page closed, the played roll
 * filed once, the drawer and its run or session kept); a place, first or second, staged there: the played roll filed (first) or
 * none to file (second, from free roam), a new roll's page up, and the list run, Master the game or the session ended with it
 * (`same` false; the session's deck left open), the drawer on Explore. On this branch the four drawers read alike, a list run
 * exactly as Master the game and a session's deck (the same probe, the same presses: path "/", roam, one `roll_archived`, one
 * more on the shelf, nothing staged, the same session, and nothing more on the second press).
 * MUTANT MA (the list-run term removed, as above): red at the four list-run tests' first claim (the drawer shut, the page still
 * up, nothing filed: the press that only closes the drawer, U259 a and M2); Master the game and a session's deck green.
 */
const KINDS = ["a list run (Practice this list)", "a list run (Go through every card)", "Master the game", "a session's deck"] as const
async function playOne(page: Page, j: ReturnType<typeof journey>) {
  const t = await page.evaluate(() => { const a = (window as W).__neural; for (const i of a.optionIdxs || []) if (a.nodes[i].ty === "transitions") return a.nodes[i].t; return "" })
  expect(t, "premise: a transition to play").toBeTruthy()
  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.rig("opp-finish", [0.99])
  await j.pick(t)
  await j.nextHand()
  const r = await page.evaluate(() => { const a = (window as W).__neural; return { played: !!a._played, log: (a.rollLog || []).length, roam: !!a._roam } })
  expect(r.played && !r.roam && r.log >= 2, `premise: a played roll, one move made (${JSON.stringify(r)})`).toBe(true)
  return r.log
}
/** What a press beside the keeping drawer can touch: the page, the roll and its filing, a staging, the drawer and its session. */
const underneath = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, beats = ((a.beats || []) as W[]).map((b) => b.beat as string)
  return { path: location.pathname, roam: !!a._roam, filed: beats.filter((b) => b === "roll_archived").length, dropped: beats.filter((b) => b === "roll_discarded").length,
    shelf: (a._pastRolls || []).length, staged: beats.filter((b) => b === "roll_staged").length, drawer: !!a.deckShown, same: !!a._session && a._session === (window as W).__held }
})
for (const kind of KINDS) {
  for (const first of ["the bare map", "a place"] as const) {
    test.describe(`${kind} over a played roll, by mouse, 1440x900`, () => {
      test.use({ viewport: { width: 1440, height: 900 } })
      test(`${kind} over a played roll: ${first} first closes the page and files the roll once; the drawer and its ${kind.startsWith("a list run") ? "run" : "session"} stay, nothing staged (LAB ANSWER 9 a, U258-R1)`, async ({ page }) => {
        const errors: string[] = []
        page.on("pageerror", (e) => errors.push(e.message))
        const j = journey(page)
        let L: { id: string; keys: string[] } | null = null, r0: W = null
        await j.boot("/")
        await j.land("Mount Top")
        await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
        const log = await playOne(page, j)
        if (kind.startsWith("a list run")) {
          L = await seedList(page, "Mount, the whole class", RUN_LIST, { "Armbar from Mount": [3, -3, 9], "Upa Escape": [1, -1, 6] })
          await hit(page, j, ".ng-logo", "the drawer icon", false)
          await paneSettled(page)
          r0 = await startRun(page, j, L, kind === "a list run (Go through every card)" ? "Go through every card" : "Practice this list", false)
        } else if (kind === "Master the game") await j.openCorridor({ allBelts: false })
        else await lessonDeck(page, j)
        await page.evaluate(() => { (window as W).__held = (window as W).__neural._session })
        const u0 = await underneath(page)
        expect({ roam: u0.roam, drawer: u0.drawer, same: u0.same, page: u0.path !== "/" },
          `premise: ${kind} open in the drawer over the played roll, its page up`).toEqual({ roam: false, drawer: true, same: true, page: true })
        const press = async (which: string) => {
          if (which === "the bare map") {
            const p = await barePoint(page)
            expect(p, "premise: a point of bare map beside the drawer").not.toBeNull()
            await page.mouse.click(...p!)
          } else {
            const p = await placePoint(page)
            expect(p, "premise: a place drawn beside the drawer").not.toBeNull()
            await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
            await page.mouse.click(...p!.at)
          }
          await j.advance(800)
        }
        const second = first === "the bare map" ? "a place" : "the bare map"
        await press(first)
        const closed = { ...u0, path: "/", roam: true, filed: u0.filed + 1, shelf: u0.shelf + 1 }
        expect(await underneath(page), `${kind}: ${first} closes the page and files the played roll once (Last rolls one more), nothing staged; the drawer and its session stay`).toEqual(closed)
        expect(await page.evaluate(() => (((window as W).__neural._pastRolls || [])[0]?.log || []).length), "the roll filed is the one played").toBe(log)
        if (L) expect(await runOf(page, L.keys), `${kind}: the run's progress is whole`).toEqual(r0)
        await press(second)
        expect(await underneath(page), `${kind}: then ${second}, in free roam beside the same drawer, does nothing more`).toEqual(closed)
        if (L) {
          await answerCard(page, j, false)
          expect(await runOf(page, L.keys), "the run goes on: the next answer counts, in place").toMatchObject({ drawer: true, run: true, rows: true, answered: 2 })
        }
        expect(errors, "no page error").toEqual([])
      })
    })
  }
}
