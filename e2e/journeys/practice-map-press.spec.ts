import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"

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
      if (!a._onMap(document.elementFromPoint(x, y))) continue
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
      if (!a._onMap(document.elementFromPoint(x, y))) continue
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
      if (!a._onMap(document.elementFromPoint(x, y))) continue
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

test.describe("a session's deck graded to its end, by mouse, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  // M1, to its end (pinned 8 Dec 2026): a unit's lesson deck, its session's, every card graded and "Session complete" on its end card, still keeps its drawer through a click on the bare map.
  test("a session's deck graded to its end keeps its drawer beside its end card (M1)", async ({ page }) => {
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
 * A PLAYED ROLL UNDER A KEEPING DRAWER (8 Dec 2026). A move is made first (a transition, its success rigged), so the roll is a played
 * one and Last rolls has something to file; then the drawer keeps: Master the game, or a unit's lesson deck (a session's deck, M1). By
 * mouse at 1440x900, the bare map then a place, or a place then the bare map. Beside a drawer that keeps, a press on the map, bare or
 * on a place, is the bare map's (`_tapBackground` → `_closePage`, U258-R1), so the FIRST press closes the page: the address the site's
 * root, free roam, the played roll filed in Last rolls once (`roll_archived`, one more on the shelf, nothing thrown away), nothing
 * staged; the drawer and what it shows stay, the same session. The SECOND press, in free roam beside the same drawer, does nothing
 * more. (A saved list's run and a received class's kept their drawer too from v1.395.0 until v1.437.2, when a list lost its practice;
 * their tests went with it.)
 */
const KINDS = ["Master the game", "a session's deck"] as const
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
      test(`${kind} over a played roll: ${first} first closes the page and files the roll once; the drawer and its session stay, nothing staged (U258-R1)`, async ({ page }) => {
        const errors: string[] = []
        page.on("pageerror", (e) => errors.push(e.message))
        const j = journey(page)
        await j.boot("/")
        await j.land("Mount Top")
        await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
        const log = await playOne(page, j)
        if (kind === "Master the game") await j.openCorridor({ allBelts: false })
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
        await press(second)
        expect(await underneath(page), `${kind}: then ${second}, in free roam beside the same drawer, does nothing more`).toEqual(closed)
        expect(errors, "no page error").toEqual([])
      })
    })
  }
}
