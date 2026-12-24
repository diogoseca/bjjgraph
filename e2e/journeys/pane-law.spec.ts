import { test, expect } from "@playwright/test"
import { handTakes, journey, recordDiff } from "../dsl"

/**
 * P0 — THE PANE LAW.
 *
 * The pane (flashcards sidebar — LEFT since v1.94.0) is MANUAL-ONLY. Before this phase it opened itself at
 * the start of a seeded roll, opened itself as a "save your progress" nudge, hid itself at
 * round end, and closed itself on assorted graph clicks — while never touching the clock.
 *
 * The law, in one line: nothing but the user opens or closes the pane; the pane being open
 * STOPS the game; closing it resumes the game ONLY if the pane is what stopped it.
 *
 * Rails: __neural.paused, .deckOpen, .deckShown, ._paneAutoPaused (one latch for the merged pane)
 * Beats: pane_paused, pane_resumed (save_hint retired with its toast, v1.301.3)
 */

const paused = (page: any) => page.evaluate(() => !!(window as any).__neural.paused)
const shown = (page: any) => page.evaluate(() => !!(window as any).__neural.deckShown)

test("opening the pane stops the game; closing it resumes the game", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: establish a question taken up with Answer for Points for the pane to decline.

  expect(await paused(page), "roll is live after landing").toBe(false)
  expect(await shown(page), "pane starts shut").toBe(false)

  // open it the way the user does: the top-left logo (the one pane opener — v1.99.0)
  await page.locator(".ng-logo").click()
  expect(await shown(page), "pane open after tab click").toBe(true)
  expect(await paused(page), "opening the pane stopped the game").toBe(true)
  await j.expectBeat("pane_paused")

  // v1.134.0: the question clock never pauses — opening the pane DECLINES the open question
  // (free), so nothing is draining behind the drawer and nothing was stolen either
  const t0 = await page.evaluate(() => (window as any).__neural._decision?.remaining ?? null)
  expect(t0, "the pane declined the question — no window is running").toBeNull()
  const beats = (await j.beats()).map((b: any) => b.beat)
  expect(beats, "and said so").toContain("land_q_declined")

  // close via the pane's ✕
  await page.locator(".ng-explorer-close").click()
  expect(await shown(page), "pane shut after ✕").toBe(false)
  expect(await paused(page), "closing the pane resumed the game").toBe(false)
  await j.expectBeat("pane_resumed")
})

test("closing the pane does NOT resume a roll the user paused by hand", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")

  // hand-pause FIRST (transport button seam), then open the pane on top of it
  await page.evaluate(() => (window as any).__neural.setPaused(true))
  await page.locator(".ng-logo").click()
  expect(await shown(page)).toBe(true)
  expect(
    await page.evaluate(() => !!(window as any).__neural._paneAutoPaused),
    "pane did not claim the pause",
  ).toBe(false)

  await page.evaluate(() => (window as any).__neural.setDeckOpen(false))
  expect(await paused(page), "the hand-pause survives closing the pane").toBe(true)
})

test("a round ending never hides the pane", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await page.locator(".ng-logo").click()
  expect(await shown(page)).toBe(true)

  // endRound is normally reached by the resolve path — which needs time, and time is frozen
  // while the pane is open. That is precisely the point: this rail asserts the round-end seam
  // itself no longer clears deckReady behind the user's back.
  await page.evaluate(() => (window as any).__neural.endRound("reset"))
  expect(await shown(page), "pane survives the round boundary").toBe(true)
  expect(
    await page.evaluate(() => !!(window as any).__neural.deckReady),
    "deckReady stays a data flag",
  ).toBe(true)
})

test("a new roll never opens the pane", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  expect(await shown(page)).toBe(false)

  // _openSidebarOnLand is the flag the "roll from here" confirm used to set to force the pane
  // open on the seeded landing. It may now only move FOCUS, never open.
  await j.rig("ai-skill", [0.5])
  await j.rig("role", [0])
  await j.rig("max-moves", [0.5])
  await page.evaluate(() => {
    const a = (window as any).__neural
    a._openSidebarOnLand = true
    a.startRoll()
  })
  for (let i = 0; i < 12; i++) {
    await j.advance(1000)
    if (await page.evaluate(() => ((window as any).__neural.optionIdxs || []).length > 0)) break
  }

  expect(await shown(page), "seeded roll landed with the pane still shut").toBe(false)
  expect(
    await paused(page),
    "and the new roll is live, not stopped by a pane it never opened",
  ).toBe(false)
})

// THE SAVE TOAST IS RETIRED (v1.301.3, SAVE1-R0, the orchestrator's ruling): this test pinned that `maybeShowSaveHint`'s
// toast ("Save your progress / Open the sidebar to keep it", fired after the second answered card) asked for the pane rather
// than forcing it open. The claim moved to the save lines, which stand only in a drawer the player opened himself
// (save-lines.spec.ts); what stays here is the law's half: answers at the old threshold open nothing, stop nothing, and
// nothing outside the drawer asks him to save.
test("answering cards never opens the pane, and nothing outside it asks to save", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")

  // two graded answers was the retired toast's threshold (noteCardAnswered is the UI grading choke)
  await page.evaluate(() => {
    const a = (window as any).__neural
    a.noteCardAnswered()
    a.noteCardAnswered()
  })
  await j.advance(500)

  expect((await j.beats()).map((b) => b.beat), "no save nudge beat").not.toContain("save_hint")
  expect(await page.evaluate(() => (window as any).__neural.evTextRef.current.textContent || ""), "the announcer asks nothing").not.toContain("Save your progress")
  expect(await page.locator("[data-save-line]").count(), "and no save line stands anywhere with the pane shut").toBe(0)
  expect(await shown(page), "answers did not open the pane").toBe(false)
  expect(await paused(page), "and did not stop the game").toBe(false)
})

/**
 * CLAIM CHANGED (UXLAB #25, owner 2026-12-04: "Sidebar closes on a press outside it"). This was "a graph click does not close
 * the pane on desktop" (PANE LAW), pinned through `closeDeckIfStudying()`. Now, at any width, a CLICK outside the drawer closes
 * it as its ✕ does: a press that lifts within 6px of where it went down. Asserted by a real mouse (the press-outside pair is a
 * document listener, so no seam can stand in for it):
 *  - a drag on the map pans the map and leaves the drawer open; a drag on a box beside the drawer (neither the map nor the
 *    reader) leaves it open too, and a click there closes it;
 *  - a press on the drawer, on the article, or while a menu is up over it (that press is the menu's; the account menu until v1.409.0, a list menu since) leaves it open (and a
 *    press on a menu's opener, the seat's star beside an open drawer: seat-star.spec.ts, "the press keeps the drawer open"),
 *    and a press on a box laid over the drawer (a toast over its top) is the drawer's;
 *  - a click on the bare map closes it and lets go of the pause the drawer took (`_paneAutoPaused`), and that is ALL it does
 *    (U259 a, owner 2026-12-07: "the first click on the bare map closes ONLY the sidebar; a second click closes the article"):
 *    the page stays; a second click closes it (BGCLOSE, map-press-closes-page.spec.ts, into free roam, whose clock is stopped).
 *    With the drawer shut the first click closes the page, as on dev (map-press-closes-page.spec.ts).
 * A press on the map is the tap router's (`attachInput`, `end`); every other press outside the drawer is the reader's
 * press-outside pair's (reader.src.js, `installReader`).
 * Mutants, red here by name: the router's close removed ("a click on the map closes the drawer"); the bare map's close not ALL
 * it does, `_tapBackground` run with it ("and only the drawer: the page stays"); the pair's 6px rule dropped, any lift closes
 * ("a drag on a box beside the drawer leaves it open"); the pair not installed ("a click on a box beside the drawer closes
 * it"); the reader not "inside" ("a press on the article"); the drawer's column not read ("a press on a box laid over the
 * drawer leaves it open").
 */
test("a click on the map closes the pane on desktop; a drag, the drawer, the article and a menu over it do not", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.readerLayoutSettled()
  const reward = await page.evaluate(() => { const b = document.querySelector("[data-reward-close]"), r = b?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] as [number, number] : null })
  if (reward) { await page.mouse.click(...reward); await j.advance(600); await j.readerLayoutSettled() }
  await j.clickByMouse(".ng-logo", "the drawer icon")
  expect(await shown(page), "premise: the drawer is open").toBe(true)
  expect(await paused(page), "premise: and it stopped the game").toBe(true)
  // a point of bare map: the canvas owns it and the app's own picker finds no node there
  const barePoint = () => page.evaluate(() => {
    const a = (window as any).__neural, was = a._hover, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
    const left = a.deckShown ? ex.right : 0
    try {
      for (let y = 120; y < innerHeight - 80; y += 37) for (let x = innerWidth - 60; x > left + 80; x -= 53) {
        if (document.elementFromPoint(x, y)?.tagName !== "CANVAS") continue
        a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
        if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
      }
      return null
    } finally { a._hover = was }
  })
  const bare = await barePoint()
  expect(bare, "premise: a point of bare map beside the drawer").not.toBeNull()
  const [x, y] = bare!
  // A DRAG: down, 60px away in steps, up — the map's pan
  const cam0 = await page.evaluate(() => { const c = (window as any).__neural.cam; return [c.cx, c.cy] })
  await page.mouse.move(x, y); await page.mouse.down()
  for (let i = 1; i <= 6; i++) await page.mouse.move(x - i * 10, y + i * 4)
  await page.mouse.up(); await j.advance(100)
  expect(await shown(page), "a drag pans the map and leaves the drawer open").toBe(true)
  const cam1 = await page.evaluate(() => { const c = (window as any).__neural.cam; return [c.cx, c.cy] })
  expect(cam1, "premise: the drag was the map's pan").not.toEqual(cam0)
  // A PRESS ON THE DRAWER (its list, away from any control) and ON THE ARTICLE
  const inDrawer = await page.evaluate(() => { const r = document.querySelector(".ng-explorer")!.getBoundingClientRect(); return [r.right - 6, r.bottom - 6] as [number, number] })
  await page.mouse.click(...inDrawer); await j.advance(100)
  expect(await shown(page), "a press on the drawer leaves it open").toBe(true)
  // A BOX LAID OVER THE DRAWER: a fixture of the app's root plane (where the reward card stands), not the drawer's child nor the
  // map's (whose own press would go on into the map), over its list; a press there is the drawer's, by where it lands
  const over = await page.evaluate(() => {
    const a = (window as any).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
    const d = document.createElement("div"); d.id = "pl-over"
    Object.assign(d.style, { position: "fixed", left: ex.left + 40 + "px", top: ex.bottom - 120 + "px", width: "160px", height: "60px", zIndex: "89" })
    ;(a.__ngRoot || document.body).appendChild(d)
    const r = d.getBoundingClientRect()
    return { at: [r.left + 80, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 80, r.top + 30) === d }
  })
  expect(over.top, "premise: the box is what the press meets").toBe(true)
  await page.mouse.click(...over.at); await j.advance(100)
  await page.evaluate(() => document.getElementById("pl-over")!.remove())
  expect(await shown(page), "a press on a box laid over the drawer leaves it open").toBe(true)
  const onArticle = await page.evaluate(() => {
    const body = document.querySelector("[data-reader-body]") as HTMLElement, r = body.getBoundingClientRect(), ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
    for (let yy = Math.max(r.top + 8, 40); yy < Math.min(r.bottom, innerHeight) - 8; yy += 23) for (let xx = Math.max(r.left, ex.right) + 8; xx < r.right - 8; xx += 31) {
      // plain text of the article: no control between the point and the article's body (the reader's own scroller is focusable)
      let e = document.elementFromPoint(xx, yy) as HTMLElement | null
      if (!e || !body.contains(e)) continue
      while (e && e !== body && !e.matches('a,button,input,select,textarea,summary,video,iframe,[role=button],[role=link],[tabindex]')) e = e.parentElement
      if (e === body) return [xx, yy] as [number, number]
    }
    return null
  })
  expect(onArticle, "premise: a plain point of the article beside the drawer").not.toBeNull()
  await page.mouse.click(...onArticle!); await j.advance(100)
  expect(await shown(page), "a press on the article leaves the drawer open").toBe(true)
  // A BOX BESIDE THE DRAWER, neither the map nor the reader (a fixture of the app's root plane): the reader's press-outside pair
  // takes it. A press that moves 7px before it lifts is a drag and leaves the drawer; a click closes it
  const beside = await page.evaluate(() => {
    const a = (window as any).__neural, ex = document.querySelector(".ng-explorer")!.getBoundingClientRect()
    const d = document.createElement("div"); d.id = "pl-beside"
    Object.assign(d.style, { position: "fixed", left: ex.right + 160 + "px", top: "300px", width: "160px", height: "60px", zIndex: "89" })
    ;(a.__ngRoot || document.body).appendChild(d)
    const r = d.getBoundingClientRect()
    return { at: [r.left + 40, r.top + 30] as [number, number], top: document.elementFromPoint(r.left + 40, r.top + 30) === d }
  })
  expect(beside.top, "premise: the box beside the drawer is what the press meets").toBe(true)
  await page.mouse.move(...beside.at); await page.mouse.down(); await page.mouse.move(beside.at[0] + 7, beside.at[1]); await page.mouse.up(); await j.advance(100)
  expect(await shown(page), "a drag on a box beside the drawer leaves it open").toBe(true)
  await page.mouse.click(...beside.at); await j.advance(100)
  expect(await shown(page), "a click on a box beside the drawer closes it").toBe(false)
  await page.evaluate(() => document.getElementById("pl-beside")!.remove())
  await j.clickByMouse(".ng-logo", "the drawer icon")
  expect(await shown(page), "premise: the drawer is open again").toBe(true)
  // A MENU UP OVER THE DRAWER (the account menu until v1.409.0, SIDE2; a list menu since, `j.openListMenu`): a press outside it
  // closes the menu, and only the menu
  await j.openListMenu()
  await page.mouse.click(x, y); await j.advance(100)
  await expect(page.locator("[data-list-picker]"), "premise: that press closed the menu").toHaveCount(0)
  expect(await shown(page), "the press that closes a menu leaves the drawer open").toBe(true)
  // A CLICK ON THE BARE MAP: the drawer, and only the drawer (U259 a)
  const path0 = await page.evaluate(() => location.pathname)
  expect(path0, "premise: the page of a place is open").not.toBe("/")
  await page.mouse.click(x, y); await j.advance(100)
  expect(await shown(page), "a click on the map closes the drawer").toBe(false)
  expect(await page.evaluate(() => (window as any).__neural._paneAutoPaused), "and lets go of the pause the drawer took, as its ✕ does").toBe(false)
  await j.advance(600)
  expect([await page.evaluate(() => location.pathname), await page.evaluate(() => !!(window as any).__neural._roam)],
    "and only the drawer: the page stays (U259 a)").toEqual([path0, false])
  await expect(page.locator('[data-reader][data-reader-ready="true"]'), "its article still shown").toBeVisible()
  // A SECOND CLICK ON THE BARE MAP (the drawer gone, the camera moved with it: a bare point found again) closes the page
  const again = await barePoint()
  expect(again, "premise: a point of bare map with the drawer shut").not.toBeNull()
  await page.mouse.click(...again!); await j.advance(100)
  await expect.poll(() => page.evaluate(() => location.pathname), { message: "a second click closes the page (BGCLOSE)" }).toBe("/")
  // (the map alone is free roam, whose own clock is stopped: `_enterRoam`, U123. The pause after this press is the roam's, not the drawer's)
  expect(await page.evaluate(() => (window as any).__neural._roam), "the press went on to the map: free roam").toBe(true)
})

test("Esc closes the pane once no overlay is up", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await page.locator(".ng-logo").click()
  expect(await shown(page)).toBe(true)

  await page.keyboard.press("Escape")
  expect(await shown(page), "Esc closed the pane").toBe(false)
  expect(await paused(page), "and resumed the game it stopped").toBe(false)
})

/**
 * A CLOCK THAT RUNS IS NOBODY'S, AND A KEY TAKES THE ROAD ITS PRESS TAKES (FOLLOW1, v1.293.1).
 *
 * With the drawer open beside the board (a desktop) the drawer holds the roll, and a move played from the hand started
 * the clock with the drawer's latch still set: measured on dev v1.292.1 and on v1.293.0 at 1440 and at 1024, 1 of 1 each,
 * by a mouse press on the card AND by its digit (they are one road, `activateOption`). Shutting the drawer afterwards
 * "resumed" a roll that was already running and beat `pane_resumed` for it. And where the drawer IS the screen (a window
 * of a phone's width) it covers the hand: at 600 and at 640 wide no card can be reached by a press (0 of 18), yet a digit
 * played one unseen (600 wide, 1 of 1).
 * AS IT IS AT 390 (the reader of PR #441, on dev's build and on this one alike): the drawer is 343 px wide there, the ends
 * of two of the hand's 18 cards show beside it, and a touch on one plays it with the drawer open, while its digit is
 * refused. The rule built here was by WIDTH (`isMobile`), not by reach. FOLLOW2 (v1.293.3) asks it BY REACH at
 * `activateOption`, for a digit, a click and a touch (option-reach.spec.ts): the journeys below are unchanged and still
 * hold (at 600 the drawer is the screen, and no card's middle is in reach).
 *
 * The survey behind "one rule, not a patch for 1": 14 key listeners in the build inputs and the window ladder's 14
 * branches, read whole. The digits 1 to 9 are the only keys that act on the roll while the drawer holds it; A to C, Enter,
 * Space, P, the four arrows, X, PageDown and Home changed nothing in a probe (paused, latch, moves, log, execution, the
 * open question, the position: all as they were), each being scoped to the drawer's own surface or standing down with
 * the landing card.
 *
 * Mutants (each alone, in the served bundle, a clean control first):
 *   H1 the clock's start leaves the drawer's latch set (`setPaused`) → both roads at "the drawer's claim on the clock is
 *      over: the roll is not running with the pause still set"
 *   H2 a digit plays a card the drawer covers (the ladder's digit branch) → "…its digit plays nothing" at "no digit played
 *      a card nobody could press"
 * NOT COVERED: a real phone has no keyboard to press a digit with; the covered case is asserted in a mouse window of a
 * phone's width, which is where a keyboard meets it. The touch at 390 on a card's end beside the drawer (above), and a
 * card partly under the drawer at 641 played by its digit: option-reach.spec.ts (FOLLOW2).
 */
const pane = (page: any) => page.evaluate(() => {
  const a = (window as any).__neural
  return { drawer: !!a.deckShown, paused: !!a.paused, latch: !!a._paneAutoPaused, moves: a.moveCount as number, running: !!a._execution || !!a.pulse }
})
const resumed = async (j: any) => (await j.beats()).filter((b: any) => b.beat === "pane_resumed").length
/** the whole record as the next save would write it, without the save's own clock */
const stored = (page: any) => page.evaluate(() => {
  const a = (window as any).__neural, at = a._progressAt, b = JSON.parse(JSON.stringify(a._progressBlob()))
  a._progressAt = at
  delete b.updatedAt
  return b as Record<string, unknown>
})
/** where the hand's first card is, and whether a press at its middle would reach it */
const firstCard = (page: any) => page.evaluate(() => {
  const a = (window as any).__neural, oc = (a._optionCards || []).find((c: any) => !c.opt.threat), card = oc && (oc.card as HTMLElement)
  if (!card) return null
  const b = (card.querySelector(".ng-choice-title-button") as HTMLElement) || card, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  const top = document.elementFromPoint(x, y)
  return { tech: oc.opt.node.t as string, x, y, reachable: !!top && (top === b || b.contains(top) || card.contains(top)) }
})

for (const road of ["a press on its card", "its digit"]) {
  test(`a move played beside the open drawer ends the drawer's claim on the clock: by ${road}`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.locator(".ng-logo").click()
    await j.advance(1500) // the hand slides clear of the drawer
    expect(await pane(page), "premise: the drawer holds the roll").toMatchObject({ drawer: true, paused: true, latch: true, moves: 0 })
    const card = await firstCard(page)
    expect(card, "premise: a hand is dealt").not.toBeNull()
    expect(card!.reachable, "premise: beside the drawer the hand's first card can be pressed").toBe(true)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    if (road === "its digit") {
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await handTakes(page)   // not in the half second after the sort (press-after-sort.spec.ts)
      await page.keyboard.press("1")
    } else await j.clickByMouse(`[data-tech="${card!.tech}"] .ng-choice-title-button`, "the hand's first card, beside the open drawer")
    await j.advance(300)
    const after = await pane(page)
    expect(after.moves > 0 || after.running, "the move is played").toBe(true)
    expect(after.paused, "and the clock runs: a move is how a held roll goes on").toBe(false)
    expect(after.latch, "the drawer's claim on the clock is over: the roll is not running with the pause still set").toBe(false)
    expect(after.drawer, "the drawer stays where it is").toBe(true)
    // shutting the drawer has no pause left to give back: it resumes nothing and says nothing
    await j.clickByMouse(".ng-explorer-close", "shut the drawer")
    expect(await pane(page), "the drawer is shut and the roll runs on").toMatchObject({ drawer: false, paused: false, latch: false })
    expect(await resumed(j), "shutting it resumed nothing, and beat nothing").toBe(0)
    // ...and the law is whole again at the next opening: open = the game stops, close = it resumes
    await j.nextHand()
    expect((await pane(page)).moves, "premise: that one move was played out").toBe(1)
    await page.locator(".ng-logo").click()
    expect(await pane(page), "opened again, the drawer stops the game and holds it").toMatchObject({ drawer: true, paused: true, latch: true })
    await j.clickByMouse(".ng-explorer-close", "shut the drawer")
    expect(await pane(page), "and shutting it resumes, as it always does").toMatchObject({ drawer: false, paused: false, latch: false })
    expect(await resumed(j), "said once").toBe(1)
  })
}

test.describe("a window of a phone's width, by mouse and keyboard (600x800)", () => {
  test.use({ viewport: { width: 600, height: 800 } })
  test("where the drawer covers the hand no press can reach a card, and its digit plays nothing", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.locator(".ng-logo").click()
    await j.advance(1500)
    expect(await pane(page), "premise: the drawer holds the roll").toMatchObject({ drawer: true, paused: true, latch: true, moves: 0 })
    const card = await firstCard(page)
    expect(card, "premise: a hand is dealt").not.toBeNull()
    expect(card!.reachable, "premise: the drawer covers the hand's first card: a press at its middle does not reach it").toBe(false)
    const before = await stored(page), was = await page.evaluate(() => { const a = (window as any).__neural; return { log: (a.rollLog || []).map((h: any) => h.key), stands: a.currentPos, hand: (a.optionIdxs || []).join(",") } })
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    for (const k of "123456789") { await page.keyboard.press(k); await j.advance(300) }
    expect(await pane(page), "no digit played a card nobody could press").toMatchObject({ drawer: true, paused: true, latch: true, moves: 0, running: false })
    expect(await page.evaluate(() => { const a = (window as any).__neural; return { log: (a.rollLog || []).map((h: any) => h.key), stands: a.currentPos, hand: (a.optionIdxs || []).join(",") } }), "the roll is as it was").toEqual(was)
    const now = await stored(page)
    expect(Object.keys(before).length, "premise: the record is read whole").toBeGreaterThan(15)
    expect(recordDiff(before, now), "and nothing is stored").toEqual([])   // by value (ORDER1: e2e/dsl.ts)
    // with the drawer shut the hand is the player's again, and its digit plays as ever
    await j.clickByMouse(".ng-explorer-close", "shut the drawer")
    expect(await pane(page), "shutting the drawer resumes the roll it held").toMatchObject({ drawer: false, paused: false, latch: false })
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    await handTakes(page)   // not in the half second after the sort (press-after-sort.spec.ts)
    await page.keyboard.press("1")
    await j.nextHand()
    expect((await pane(page)).moves, "with the drawer shut the digit plays its card, as ever").toBe(1)
  })
})

// NOTHING IS STORED DIFFERENTLY BY THE ROAD. The record's only run-to-run noise is its clocks (epoch-millisecond stamps: a
// challenge's `t`, the belt's `gf`, `openAt`): measured, the SAME road played twice differs in exactly those, so they are set
// to 0 on both sides and the same road twice is this test's own premise. What FOLLOW1 does change is a beat, not a stored
// field of these runs: shutting the drawer after such a move no longer beats `pane_resumed` (asserted above).
test("the same move stores the same whichever road plays it beside the open drawer: a press on its card, or its digit", async ({ browser, baseURL }) => {
  const play = async (road: string) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } }), page = await ctx.newPage()
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.locator(".ng-logo").click()
    await j.advance(1500)
    const card = await firstCard(page)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    if (road === "digit") { await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); await handTakes(page); await page.keyboard.press("1") }
    else await j.clickByMouse(`[data-tech="${card!.tech}"] .ng-choice-title-button`, "the hand's first card")
    await j.advance(300)
    await j.clickByMouse(".ng-explorer-close", "shut the drawer")
    await j.nextHand()
    const rec = JSON.parse(JSON.stringify(await stored(page), (_k, v) => (typeof v === "number" && v > 1e12 ? 0 : v))) as Record<string, unknown>
    const out = { rec, moves: (await pane(page)).moves, log: await page.evaluate(() => ((window as any).__neural.rollLog || []).map((h: any) => h.key)), beats: (await j.beats()).map((b: any) => b.beat as string) }
    await ctx.close()
    return out
  }
  // BY VALUE, whatever order a field's keys were written in, and each difference named with both values (ORDER1,
  // v1.294.0: `recordDiff`, e2e/dsl.ts). Three visits are compared here; the boot writes two of `belts`' keys in either order.
  const differ = recordDiff
  const a = await play("press"), b = await play("digit"), c = await play("press")
  expect(a.moves, "premise: each road played one move").toBe(1)
  expect(Object.keys(a.rec).length, "premise: the record is read whole").toBeGreaterThan(15)
  expect(differ(a.rec, c.rec), "premise: the same road twice stores the same, its clocks apart").toEqual([])
  expect(b.log, "the same roll either way").toEqual(a.log)
  expect(differ(a.rec, b.rec), "the digit stores what the press stores").toEqual([])
  expect(b.beats, "and beats what the press beats").toEqual(a.beats)
})
