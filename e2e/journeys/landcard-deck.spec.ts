import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

// The harness omits dossiers, so these tests explicitly mount film. Geometry is sampled
// through actual layout/animation frames, including repeated docking (the original bounce).
// Touch dispatch in landcard-modes covers direction/click suppression; this file uses a
// real mouse wheel for momentum and real keyboard/mouse input for browsing and grading.
// Red-checked: restoring alternating docking, a frozen counter, four
// permanent backs, unconsumed wheel momentum, completion on browsing, or lost cached recall
// controls each makes its corresponding test fail. Restoring the in-card guide positions
// or the fixed-height scrollport fails the chevron and long-mobile-choice checks.
// v1.188.2: the face hugs its content above a 236px floor, so every per-card check here is a
// differential against the SAME card — two different cards of one deck legitimately differ by a
// line of question. The absolute numbers (the foot, the tray clearance) have their own test
// below; red-checked there against the old floor, the old padding and the old double-paid gap.
async function setup(page: Page, recall = false) {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: this journey deliberately answers/times the question.
  const total = await page.evaluate((recall) => {
    const a = (window as any).__neural
    const key = a._landQ.key, cards = a._landDeckCards(key)
    if (recall) {
      // A due, proven deck is the production recall entry.
      for (const c of cards) a._bumpStage(key, c, 2, 2)
      a._cardDue = () => true
      // Until v1.270.0 the entry here was a BLUE belt (`a.belts.held = { id: "blue", t: Date.now() }`), which switched timed recall
      // on; from U163 c ("everything opens", 13 Nov) to v1.282.0 it was the Recall Mode switch (`a.set("recallInPlay", true)`).
      // Since v1.282.0 nothing switches: Auto (the default) asks a card right twice front and back, so there is no entry to set.
      a._landQ = null
      a.renderLandCard(a.nodes[a.currentPos], "land", null)
    }
    a._renderLandFilm([{ id: "aQ2vFXXBn-o", title: "Test film", who: "Coach" }])
    a._dockLandCard(a._landEl)
    return cards.length
  }, recall)
  expect(total).toBeGreaterThan(5)
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await page.waitForTimeout(350) // initial entry motion, not the transition under test
  if (await page.locator('[data-reward-close]').isVisible()) await j.clickByMouse('[data-reward-close]', 'dismiss the harness visitor’s earned patch')
  // D-338 (owner), then U52 b: the article view reads Moves, the question, then Videos, so the deck
  // starts under the moves and can begin below the fold. Bring the face into the reader's view, as a
  // reader scrolls to it; a programmatic scroll is not a reading gesture and starts nothing.
  // U47 d + U52 b: this re-render is the tab's first landing, so it asks (no take-up yet; after one, a
  // landing shows its card directly). Take it up before bringing the face into view, so the reader
  // scrolls to the shown card rather than to the shorter asking line.
  await j.openQuestion()
  await page.locator('[data-landcard]').evaluate(e => e.scrollIntoView({ block: 'nearest' }))
  await j.readerLayoutSettled()
  return { j, total }
}

async function geometry(page: Page) {
  return page.evaluate(() => {
    const card = document.querySelector("[data-landcard]")!.getBoundingClientRect()
    const film = document.querySelector(".ng-landfilm")!.getBoundingClientRect()
    return { top: card.top, bottom: card.bottom, height: card.height, filmTop: film.top }
  })
}

// Keep the intended gesture cadence independent of CI/browser scheduling delays. Input
// still travels through the real mouse wheel; only Date.now's gesture clock is controlled.
function gestureWheel(page: Page) {
  let time = Date.now()
  return async (delta: number, gap = 40) => {
    time += gap
    await page.clock.setFixedTime(time)
    await page.evaluate(() => {
      (window as any).__deckWheelDelivered = false
      // Capture observes native delivery even when a broken reader later stops
      // bubbling after paging detaches the original target. Assert ownership below.
      document.addEventListener("wheel", () => { (window as any).__deckWheelDelivered = true }, { once: true, capture: true })
    })
    await page.mouse.wheel(delta, 0)
    await page.waitForFunction(() => (window as any).__deckWheelDelivered)
  }
}

for (const width of [1440, 390]) {
  for (const recall of [false, true]) {
    test(`${width}px ${recall ? "recall" : "MC"}: deck pages with stable docking and readable faces`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      const { j, total } = await setup(page, recall)
      await expect(page.locator("[data-land-count]")).toHaveText(`1/${total}`)
      await expect(page.locator("[data-land-back]")).toHaveCount(4)
      // Walk the entire deck, including 4 -> 3 -> 2 -> 1 -> 0 backs. No answering:
      // reaching the last card must not award completion or mastery.
      for (let index = 1; index < total; index++) {
        await page.keyboard.press("ArrowRight")
        await page.waitForFunction((index) => (window as any).__neural._landPage === index, index)
        await expect(page.locator("[data-land-count]")).toHaveText(`${index + 1}/${total}`)
        await expect(page.locator("[data-land-back]")).toHaveCount(Math.min(4, total - index - 1))
        if (recall && index === 1) await j.clickByMouse("[data-land-reveal]")
        const samples = await page.evaluate(async () => {
          const a = (window as any).__neural, samples = []
          for (let frame = 0; frame < 14; frame++) {
            a._dockLandCard(a._landEl)
            await new Promise(requestAnimationFrame)
            const c = a._landEl.getBoundingClientRect(), f = a._landFilmEl.getBoundingClientRect()
            samples.push({ top: c.top, bottom: c.bottom, height: c.height, filmTop: f.top, overflow: a._landEl.scrollHeight - a._landEl.clientHeight })
          }
          return samples
        })
        // D5-N2 (D-338): paging keeps the face inside the reader's scrollport (it used to scroll the deck away).
        // A face taller than the port (a revealed recall answer) may run past its bottom; its top may not leave.
        const port = await page.evaluate(() => { const a = (window as any).__neural, r = a._reader.root.getBoundingClientRect(), c = a._landEl.getBoundingClientRect(); return { top: c.top - r.top, below: r.bottom - c.top } })
        expect(port.top, `the face's top stays inside the reader's scrollport at card ${index + 1}`).toBeGreaterThanOrEqual(-1)
        expect(port.below, `the face is on screen at card ${index + 1}`).toBeGreaterThan(44)
        for (const sample of samples) {
          expect(sample.overflow, "the whole face fits without scrolling").toBeLessThanOrEqual(1)
          for (const key of ["top", "bottom", "height", "filmTop"] as const) {
            expect(Math.abs(sample[key] - samples[0][key]), `${key} at card ${index + 1}`).toBeLessThanOrEqual(1)
          }
        }
      }
      expect((await j.beats()).filter(b => b.beat === "land_deck_completed")).toHaveLength(0)
      // Backwards navigation restores the real cached card and its stack.
      await page.keyboard.press("ArrowLeft")
      await expect(page.locator("[data-land-back]")).toHaveCount(1)
      // FOLD1 (owner U136 a): this card is open and unanswered, so the first ✕ folds it back to its one line, as a fresh landing
      // asks: no backs, the arrows hidden. WAS: one ✕ put the card away, stack and arrows with it; that is now the second ✕.
      await j.clickByMouse("[data-land-close]", "the open card's ✕")
      await expect(page.locator("[data-land-ask-go]"), "the first ✕ folds it to its line").toBeVisible()
      await expect(page.locator("[data-land-back]"), "no backs under the line").toHaveCount(0)
      await expect(page.locator("[data-land-next]"), "no arrows on the line").toBeHidden()
      await j.readerLayoutSettled()
      await j.clickByMouse("[data-land-close]", "the line's ✕")
      await expect(page.locator(".ng-landstack")).toHaveCount(0)
      await expect(page.locator("[data-land-nav]")).toHaveCount(0)
    })
  }
}

// THE FOOT AND THE CLEARANCE (v1.188.2, owner: "there's this empty space after the last answer
// of the question and it's a bit annoying ... a lot of space between the land card and the
// choices"). Both numbers are read off the LIVE box, never recomputed from a stylesheet the app
// might not be using: the foot against the card's own side gutter, and the height against the
// box model, so a floor that pads the face out again cannot hide inside a plausible number.
for (const width of [1440, 390]) {
  // STALE CONTRACT (D-338): Questions follows Moves in the article view, so the deck sits tight
  // UNDER the tray (the one 16px deck gap) and its backs, which peek 3px per remaining card below
  // the face, stay clear of the article that follows. The face's own claims are unchanged.
  test(`${width}px: the deck face keeps its 1.5x foot and sits tight under the choices`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await setup(page)
    const m = await page.evaluate(() => {
      const a = (window as any).__neural
      const card = a._landEl, q = card.querySelector("[data-land-q]")
      const cs = getComputedStyle(card)
      const r = card.getBoundingClientRect(), qr = q.getBoundingClientRect()
      const row = a.optionsRef.current, rr = row.getBoundingClientRect()
      // the DEEPEST back is the first child: `_updateLandDeck` appends --back-index descending
      const deepest = document.querySelector(".ng-landstack")!.firstElementChild!.getBoundingClientRect()
      const article = a._reader.articleEl.getBoundingClientRect(), film = a._landFilmEl?.getClientRects().length ? a._landFilmEl.getBoundingClientRect() : null
      // U52 b (superseding D-368's stacked order): on a stacked stage the current card follows the face's backs
      const stacked = !!film && a._reader.game.dataset.mediaLayout === "stacked" && film.top >= r.bottom
      return {
        stacked, backTipToFilm: film ? film.top - deepest.bottom : null, filmToArticle: film ? article.top - film.bottom : null,
        side: parseFloat(cs.paddingLeft), foot: parseFloat(cs.paddingBottom),
        padTop: parseFloat(cs.paddingTop), border: parseFloat(cs.borderBottomWidth),
        height: r.height, face: qr.height, sizing: cs.boxSizing,
        underLastAnswer: r.bottom - qr.bottom,
        trayToFace: r.top - rr.bottom, backTipToArticle: article.top - deepest.bottom, backTipBelowFace: deepest.bottom - r.bottom,
        overflow: card.scrollHeight - card.clientHeight,
      }
    })
    expect(m.sizing, "the floor below is a BORDER-box height").toBe("border-box")
    // WIDTH4 (p5): on a phone the arrows stand inside the face, in a 32px lane of its side padding, so the side GUTTER (the owner's
    // word: the edge beside the text) is the padding less that lane: 44 - 32 = 12, the phone's gutter as before, and the foot still 18.
    const gutter = width < 600 ? m.side - 32 : m.side
    expect(m.foot, "the foot is 1.5x the side gutter").toBeCloseTo(gutter * 1.5, 1)
    // The face is its content plus its own padding, floored only by NG_LAND_DECK_MIN_H — which
    // an MC face always clears. Raising that floor back towards the retired fixed height, or
    // reintroducing any other reserved band under the answers, moves this by ~20px.
    const natural = 2 * m.border + m.padTop + m.face + m.foot
    expect(m.height, "nothing pads the face out").toBeCloseTo(Math.max(236, natural), 0)
    // …so the only band under the last answer is the foot, plus whatever the floor still owes a
    // short face. The harness's own deck runs short enough to be floored at both widths, which is
    // why this is a ceiling and not the equality: it is the floor's worst case, not the typical
    // one (production MC faces measure 193-232px of content at 1440x900 and clear 236 on their own).
    expect(m.underLastAnswer, "and nothing else is reserved under the last answer")
      .toBeLessThanOrEqual(Math.max(m.foot + m.border, 236 - m.padTop - m.face - m.border))
    expect(m.overflow, "the whole face still fits without scrolling").toBeLessThanOrEqual(1)
    // Tight under the hand: the one 16px deck gap at both widths, with the same 18 ceiling, so
    // the deck can never go back to paying the gap twice while staying green. STALE CONTRACT (D-368, layout C:
    // stacked, the current card sat between Moves and the face): U52 b puts the question straight after Moves
    // everywhere, so the face is tight under the Moves tray on a stacked stage too.
    expect(m.trayToFace, "the face sits tight under the Moves tray").toBeLessThanOrEqual(18)
    expect(m.trayToFace, "…and never under it").toBeGreaterThanOrEqual(0)
    expect(m.backTipBelowFace, "premise: the deepest back peeks below the face").toBeGreaterThan(0)
    // U47 d review: article-sections measures the asking face (no backs), so what follows a SHOWN deck's
    // backs is pinned here: the reader pays 3px per back first. Stacked (U52 b), the current card follows
    // them at the parts' 16px step and the article follows it at the 6px section token; with nothing after
    // the deck the article follows the backs at that token. Beside the Videos card (1440) the taller of the
    // two sets the article, so there it stays a clearance.
    if (m.stacked) {
      expect(m.backTipToFilm, "stacked: the current card follows the deck's backs at the parts' step").toBeCloseTo(16, 0)
      expect(m.filmToArticle, "…and the article follows it at the six-pixel token").toBeCloseTo(6, 0)
    } else if (width === 390) expect(m.backTipToArticle, "the article follows the deck's backs at the six-pixel token").toBeCloseTo(6, 0)
    else expect(m.backTipToArticle, "the deepest back stays clear of the article").toBeGreaterThanOrEqual(0)
  })
}

test("wheel momentum advances once; a fresh gesture advances again", async ({ page }) => {
  await setup(page)
  const wheel = gestureWheel(page)
  const card = await page.locator("[data-landcard]").boundingBox()
  await page.mouse.move(card!.x + card!.width / 2, card!.y + 35)
  // A single gesture with a >350ms inertial tail used to advance twice.
  for (const delta of [90, 64, 42, 25, 12, 5, 2]) {
    await wheel(delta, 90)
  }
  expect(await page.evaluate(() => (window as any).__neural._landPage)).toBe(1)
  await wheel(80, 350)
  await expect(page.locator("[data-land-position]")).toHaveAttribute("data-land-position", /^3\//)
  expect(await page.evaluate(() => !!(window as any).__neural._reader.interacting), "paging a replaced face remains game input").toBe(false)
})

test("answering the entire deck celebrates once, without paying extra roll rewards", async ({ page }) => {
  const { j, total } = await setup(page)
  for (let index = 0; index < total; index++) {
    const correct = await page.evaluate(() => (window as any).__neural._mc.correct)
    await j.clickByMouse(`[data-land-mc-opt="${correct}"]`)
    if (index < total - 1) {
      await page.keyboard.press("ArrowRight")
      await page.waitForFunction((index) => (window as any).__neural._landPage === index, index + 1)
      await page.waitForTimeout(200)
    }
  }
  await expect(page.locator("[data-land-count]")).toHaveAttribute("aria-label", new RegExp(`${total} answered this visit`))
  const beats = await j.beats()
  expect(beats.filter(b => b.beat === "land_deck_completed")).toHaveLength(1)
  expect(beats.filter(b => b.beat === "land_q_answered")).toHaveLength(1)
  expect(await page.evaluate(() => (window as any).__neural.evKickerRef.current.textContent)).toContain("Deck complete")
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("ArrowRight")
  expect((await j.beats()).filter(b => b.beat === "land_deck_completed")).toHaveLength(1)
})


test("recall keeps its keyboard controls when revisited, including with reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await setup(page, true)
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.press("Space")
  await expect(page.locator("[data-land-answer]")).toBeVisible()
  await page.keyboard.press("Space")
  await expect(page.locator("[data-land-answer]")).toBeHidden()
  expect(await page.evaluate(() => document.querySelector("[data-land-q]")!.getAnimations().length)).toBe(0)
})

// Mutant, recorded 2026-09-29: without the film strip's ResizeObserver re-dock (`_renderLandFilm`,
// v1.207.7) this goes red 3 of 3 on the landscape rotation — the resize dock reads the strip
// mid-transition, clamps it and parks it 4px inside the (18px taller) hand, 121 > 110.
test("responsive deck stays readable in the shared scrollport and rotates back", async ({ page }) => {
  const { j } = await setup(page)
  // Resize the SAME mounted deck: rotation must release the landscape column and keep the
  // selected card, rather than accidentally passing by rebuilding a fresh screen each time.
  await page.keyboard.press("ArrowRight")
  for (const viewport of [
    { width: 320, height: 568 }, { width: 390, height: 844 },
    { width: 768, height: 1024 }, { width: 1440, height: 900 },
    { width: 844, height: 390 }, { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    // Measure the flow from its top: the deck journeys' setup scrolls the face into view (D-338).
    await page.locator('[data-reader]').evaluate(e => { e.scrollTop = 0 })
    await j.readerLayoutSettled()
    await j.advance(100)
    const layout = await page.evaluate(() => {
      const a = (window as any).__neural
      const card = a._landEl.getBoundingClientRect(), film = a._landFilmEl.getBoundingClientRect()
      const hand = a.optionsRef.current.getBoundingClientRect()
      const stack = a._landStackEl.getBoundingClientRect(), video = a._reader.videoCard?.getBoundingClientRect()
      return {
        card: card.toJSON(), film: film.toJSON(), hand: hand.toJSON(), stack: stack.toJSON(), video: video?.toJSON() ?? null,
        beside: a._reader.game.dataset.mediaLayout === 'side-by-side',
        sameScrollport: a._reader.game.contains(a._landEl) && a._reader.game.contains(a._landFilmEl) && a._reader.game.contains(a.optionsRef.current),
        extent: a._reader.root.getBoundingClientRect().top + a._reader.root.scrollHeight - a._reader.root.scrollTop,
        page: a._landPage, backs: a._landStackEl.childElementCount,
        targets: [...a._landEl.querySelectorAll("[data-land-mc-opt]")].map((b: any) => b.getBoundingClientRect().height),
        overflow: a._landEl.scrollWidth - a._landEl.clientWidth,
      }
    })
    for (const rect of [layout.card, layout.film, layout.stack]) {
      expect(rect.top, `${viewport.width}px top`).toBeGreaterThanOrEqual(15)
      expect(rect.left).toBeGreaterThanOrEqual(0)
      expect(rect.right).toBeLessThanOrEqual(viewport.width)
      expect(rect.bottom, 'the native scrollport contains the complete surface').toBeLessThanOrEqual(layout.extent)
    }
    expect(layout.stack.left).toBeCloseTo(layout.card.left, 0)
    expect(layout.stack.height).toBeCloseTo(layout.card.height, 0)
    expect(layout.targets).toHaveLength(3)
    for (const height of layout.targets) expect(height).toBeGreaterThanOrEqual(44)
    expect(layout.overflow).toBeLessThanOrEqual(1)
    expect(layout.page).toBe(1)
    expect(layout.sameScrollport).toBe(true)
    // STALE CONTRACT (D-368, layout C, reversing D-338's Videos, Moves, Questions): Moves lead, and the stage
    // follows them at the parts' 16px step. The current card sits beside the question where the width holds
    // 400 + 60 + 390 (tops aligned). STALE CONTRACT (D-368: stacked, it sat 12px above the question): U52 b puts
    // the question straight after Moves, so stacked, the current card follows the question's backs at that step.
    const stageTop = Math.min(layout.film.top, layout.card.top)
    expect(stageTop - layout.hand.bottom, 'the stage follows Moves at the parts\' step').toBeCloseTo(16, 0)
    if (layout.beside) {
      // U104, U108 a (owner, 2026-11-09, replacing the film 60px left of the face): the question left and the video right, each a
      // column of the article grid, so the film starts past the open face's arrow lane and is as wide as that face and its lanes.
      // CARDWIDTH (v1.263.1): one 32px lane each side of the face, inside its column (WAS one 52px lane on its right).
      expect(layout.film.left - layout.card.right, 'beside: the film is right of the face, past its arrows\' lane').toBeGreaterThanOrEqual(52)
      expect(layout.film.width - layout.card.width, 'beside: equal columns, the face and its arrows\' two lanes').toBeCloseTo(64, 0)
      // v1.253.0 (owner, 2026-11-09): the one-line tease spans the row and the film starts under it, where it stays as the question
      // opens (tease-width.spec.ts pins that it does not move): beside the opened face it starts one tease line lower, never above it.
      expect(layout.film.top - layout.card.top, 'beside: the film starts within one tease line under the question\'s top').toBeGreaterThanOrEqual(0)
      expect(layout.film.top - layout.card.top, 'beside: the film starts within one tease line under the question\'s top').toBeLessThanOrEqual(30)
    } else expect(layout.film.top - (layout.card.bottom + 3 * layout.backs), 'stacked: the current card follows the question\'s backs at the parts\' step').toBeCloseTo(16, 0)
  }
})

test.describe("phone input", () => {
  test.use({ hasTouch: true })

  test("long mobile choices remain readable without an internal scrollport", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    const { j } = await setup(page)
    await page.evaluate(() => {
      const answer = document.querySelector("[data-land-mc-opt='2']")!
      answer.append(" Keep your weight balanced over both knees while maintaining control of the hips.")
      const a = (window as any).__neural
      a._dockLandCard(a._landEl)
    })
    await page.evaluate(() => new Promise(requestAnimationFrame))
    const card = page.locator("[data-landcard]")
    // D-318 reserves the arrival band instead of squeezing it. The old gesture
    // started at y520, below this 320px phone's reader end at y478 (on canvas).
    // Show the complete face, then keep the same native drag and geometry claims.
    await card.scrollIntoViewIfNeeded()
    await j.readerLayoutSettled()
    const before = await geometry(page)
    const last = page.locator("[data-land-mc-opt='2']")
    const layout = await card.evaluate(el => ({
      scrollHeight: el.scrollHeight, clientHeight: el.clientHeight,
      overflow: getComputedStyle(el).overflowY,
    }))
    expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight + 1)
    expect(layout.overflow).not.toMatch(/auto|scroll/)
    const touch = await page.context().newCDPSession(page)
    const touchY = before.top + 120
    expect(await card.evaluate((el, y) => el.contains(document.elementFromPoint(160, y)), touchY), 'the native drag starts on the visible question').toBe(true)
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 160, y: touchY }] })
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 160, y: touchY - 90 }] })
    await page.waitForTimeout(100)
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 160, y: touchY - 180 }] })
    // Hold before release: this is a reading drag, not an inertial fling through
    // the article. The old virtual column stopped at the end of the question.
    await page.waitForTimeout(120)
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    await expect.poll(async () => (await geometry(page)).top).toBeLessThan(before.top)
    expect(await card.evaluate(el => el.scrollTop)).toBe(0)
    await expect.poll(() => page.evaluate(() => {
      const a = (window as any).__neural
      return a._reader.root.scrollTop
    })).toBeGreaterThan(0)
    await expect.poll(async () => (await geometry(page)).top).toBeLessThan(before.top)
    expect(await card.evaluate(el => el.scrollTop)).toBe(0)
    expect(await page.evaluate(() => (window as any).__neural._landPage)).toBe(0)
    const answer = await last.boundingBox()
    const hand = await page.locator(".ng-optionrow").boundingBox()
    expect(answer!.height).toBeGreaterThan(44)
    // D-338: the deck follows the tray, so the long answer reads below it, never under it.
    expect(answer!.y).toBeGreaterThanOrEqual(hand!.y + hand!.height)
    const after = await geometry(page)
    expect(after.filmTop - before.filmTop).toBeCloseTo(after.top - before.top, 0)
    // A fresh tap after the drag must answer; the drag's synthetic click must not.
    expect((await j.beats()).filter(b => b.beat === "land_q_answered")).toHaveLength(0)
    const tap = { x: answer!.x + answer!.width / 2, y: answer!.y + answer!.height / 2 }
    await page.touchscreen.tap(tap.x, tap.y)
    await expect.poll(async () => (await j.beats()).filter(b => b.beat === "land_q_answered").length).toBe(1)
    await touch.detach()
  })
})


for (const target of ["[data-land-q]>div:first-child", "[data-land-mc-opt='0']"]) {
  test(`three quick horizontal scrolls work without moving the cursor over ${target}`, async ({ page }) => {
    const { j, total } = await setup(page)
    const wheel = gestureWheel(page)
    const box = await page.locator(target).boundingBox()
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
    const before = await geometry(page)
    for (let gesture = 1; gesture <= 3; gesture++) {
      // Three deliberate impulses, each followed by its fading tail. No mousemove and
      // no 300ms idle between gestures: the next flick starts while the old tail was recent.
      for (const delta of [90, 45, 18, 4]) {
        await wheel(delta, gesture > 1 && delta === 90 ? 100 : 40)
      }
      await expect(page.locator("[data-land-position]")).toHaveAttribute("data-land-position", `${gesture + 1}/${total}`)
    }
    // Reversing direction should work immediately too, with the same stationary pointer.
    for (const card of [3, 2, 1]) {
      // each step is its own gesture, so each needs its own idle tail (see the momentum test)
      await wheel(-90, card === 3 ? 40 : 350)
      await expect(page.locator("[data-land-position]")).toHaveAttribute("data-land-position", `${card}/${total}`)
    }
    // Back on the card we started on, the dock has not drifted. Compare a card with ITSELF:
    // since v1.188.2 the face hugs its content down to a 236px floor, so a neighbour with one
    // more line of question legitimately stands ~20px taller (measured over 114 faces in 12
    // decks at 1440x900, question boxes take exactly three values — 193.2 / 212.8 / 232.4).
    // Asserting equality across two DIFFERENT cards would be asserting the retired fixed-height
    // viewport, which the foot trim replaced.
    expect(await geometry(page)).toEqual(before)
    expect((await j.beats()).filter(b => b.beat === "land_q_answered")).toHaveLength(0)
  })
}

test("sustained horizontal scrolling keeps advancing with a stationary cursor", async ({ page }) => {
  await setup(page)
  const wheel = gestureWheel(page)
  const box = await page.locator("[data-land-mc-opt='0']").boundingBox()
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
  for (let i = 0; i < 7; i++) {
    await wheel(70, 90)
  }
  expect(await page.evaluate(() => (window as any).__neural._landPage)).toBeGreaterThanOrEqual(3)
})

for (const recall of [false, true]) {
  test(`paging resets the ${recall ? "recall" : "MC"} countdown and clears the old warning`, async ({ page }) => {
    const { j } = await setup(page, recall)
    if (recall) await page.evaluate(() => {
      const a = (window as any).__neural
      a._landDeckCards(a._landQ.key)[1].a = "Frame and balance"
    })
    await j.engage()
    // Reproduce the report: leave the old card in its final second with its warning visible.
    await page.evaluate(() => { (window as any).__neural._decision.remaining = 1000 })
    await j.advance(200)
    await expect(page.locator("[data-landcard]")).toHaveClass(/ng-clock-hot/)
    const left0 = await page.evaluate(() => (window as any).__neural._decision.remaining)
    await page.keyboard.press("ArrowRight")
    await page.waitForFunction(() => (window as any).__neural._landPage === 1)
    const fresh = await page.evaluate(() => {
      const a = (window as any).__neural
      return { remaining: a._decision.remaining, total: a._decision.total,
        bar: a._landClockEl.style.transform, warning: a._evCountdown }
    })
    expect(fresh.total).toBeGreaterThan(3000)
    expect(fresh.remaining).toBe(fresh.total)
    expect(fresh.bar).toBe("scaleX(1)")
    expect(fresh.warning).toBeNull()
    await expect(page.locator("[data-landcard]")).not.toHaveClass(/ng-clock-hot/)
    await j.advance(1200)
    expect((await j.beats()).filter(b => b.beat === "land_q_expired")).toHaveLength(0)
    expect(await page.evaluate(() => (window as any).__neural._decision.remaining)).toBeLessThan(fresh.total)

    // ONE WINDOW PER CARD (v1.221.0; until then a cached card was refilled, so paging back and forth
    // bought unlimited time): an unanswered cached card RESUMES what it had left, and an edge gesture
    // is not a new card. No game time passes between these reads, so each resume is exact.
    const left1 = await page.evaluate(() => (window as any).__neural._decision.remaining)
    await page.keyboard.press("ArrowLeft")
    expect(await page.evaluate(() => (window as any).__neural._decision.remaining), "card 0 resumes, it is not refilled").toBe(left0)
    await page.keyboard.press("ArrowLeft")
    expect(await page.evaluate(() => (window as any).__neural._decision.remaining), "an edge gesture is not a new card").toBe(left0)
    await page.keyboard.press("ArrowRight")
    expect(await page.evaluate(() => (window as any).__neural._decision.remaining), "card 1 resumes too").toBe(left1)

    const answer = async () => {
      if (recall) {
        await j.clickByMouse("[data-land-reveal]")
        await j.clickByMouse("[data-land-got]")
      } else {
        const correct = await page.evaluate(() => (window as any).__neural._mc.correct)
        await j.clickByMouse(`[data-land-mc-opt='${correct}']`)
      }
    }
    // Answer the first question and a later one. BOTH stop their own clocks.
    await answer()
    await page.keyboard.press("ArrowLeft")
    await page.waitForTimeout(200)
    await answer()
    expect(await page.evaluate(() => (window as any).__neural._decision.remaining)).toBeNull()
    await page.keyboard.press("ArrowRight")
    expect(await page.evaluate(() => (window as any).__neural._decision.remaining)).toBeNull()
    expect((await j.beats()).filter(b => b.beat === "land_q_answered")).toHaveLength(1)
  })
}

test("loading the next card pauses expiry, then starts its full countdown", async ({ page }) => {
  const { j } = await setup(page)
  await j.engage()
  await page.evaluate(() => {
    const a = (window as any).__neural
    a._decision.remaining = 500
    const originalWarm = a._warmMcPool, originalReady = a.mcPoolWarm
    a.mcPoolWarm = () => false
    a._warmMcPool = () => new Promise<void>(resolve => {
      ;(window as any).releasePage = () => {
        a.mcPoolWarm = originalReady; a._warmMcPool = originalWarm; resolve()
      }
    })
  })
  await page.keyboard.press("ArrowRight")
  expect(await page.evaluate(() => (window as any).__neural._decision.remaining)).toBeNull()
  await j.advance(2000)
  expect((await j.beats()).filter(b => b.beat === "land_q_expired")).toHaveLength(0)
  await page.evaluate(() => (window as any).releasePage())
  await page.waitForFunction(() => (window as any).__neural._landPage === 1)
  expect(await page.evaluate(() => {
    const d = (window as any).__neural._decision
    return d.remaining === d.total && d.remaining > 3000
  })).toBe(true)
})

test("a gentle second scroll can build gradually out of the previous momentum tail", async ({ page }) => {
  await setup(page)
  const wheel = gestureWheel(page)
  const box = await page.locator("[data-land-mc-opt='0']").boundingBox()
  await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2)
  for (const delta of [90, 40, 12, 4]) {
    await wheel(delta, 40)
  }
  for (const delta of [4, 6, 8, 10, 12, 14, 16, 18, 20]) {
    await wheel(delta, 20)
  }
  expect(await page.evaluate(() => (window as any).__neural._landPage)).toBe(2)
})

for (const width of [1440, 390, 320]) {
  // v1.253.0 (owner, 2026-11-09): at a deck boundary an arrow stays, disabled; hidden, a second press there reached the map and
  // closed the card and the film. deck-boundary.spec.ts pins what that press does.
  test(`${width}px chevrons are clickable, keep focus, and stand disabled at deck boundaries`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const { j, total } = await setup(page)
    const prev = page.locator("[data-land-prev]"), next = page.locator("[data-land-next]")
    await expect(page.locator("[data-land-nav]")).toHaveCount(1)
    await expect(prev).toHaveAttribute("aria-disabled", "true")
    await expect(next).toHaveAttribute("aria-disabled", "false")
    await expect(page.locator("[data-landcard] [data-land-nav]")).toHaveCount(0)
    const box = await next.boundingBox()
    const face = await page.locator("[data-landcard]").boundingBox()
    // CARDWIDTH (v1.263.1): the target abuts the face (WAS 8px clear of it, so this read toBeGreaterThan), never over it. WIDTH4
    // (p5): on a phone it stands over the face's own right padding, its outer 12px past the edge (card-section.spec.ts pins the rest).
    if (width < 600) expect(box!.x + box!.width - (face!.x + face!.width), "phone: Next reaches 12px past the face's right edge").toBeCloseTo(12, 0)
    else expect(box!.x, "Next stands beside the face, never over it").toBeGreaterThanOrEqual(face!.x + face!.width - 0.5)
    expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    expect(box!.y + box!.height / 2).toBeCloseTo(face!.y + face!.height / 2, 0)
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    await j.clickByMouse("[data-land-next]")
    await expect(prev).toHaveAttribute("aria-disabled", "false")
    // DECK1 (v1.265.2): every aim that follows a page waits for the reader to lay that page out (see the walk below).
    await j.readerLayoutSettled()
    const left = await prev.boundingBox()
    if (width === 1440) {
      // v1.252.1, #346's review (finding 1): from 1,350px free the reader's index holds the margin left of the face, and Previous sat
      // 40px inside it; it then took the right lane, one target above Next. CARDWIDTH (v1.263.1): the face stands one lane inside the
      // grid, so Previous is back on its own side, in that lane, clear of the index (deck-arrows-index.spec.ts).
      // TOCR1 (owner, 2026-12-17): the index stands in the RIGHT margin now, so the arrow on that side is the one that must clear it:
      // Next's whole target stays left of the index (WAS "Previous right of the index", while the index held the left margin).
      // Not a gate against Next pushed out of its lane: on deck-arrows-index's page Next stands mid-column, 496px short of the index,
      // and a 32px push of it passed there (NON-KILL, recorded in that spec); not measured on this page.
      await expect(page.locator(".ng-reader-toc"), "premise: the index stands beside the grid at 1440").toBeVisible()
      const toc = await page.locator(".ng-reader-toc").boundingBox()
      expect(box!.x + box!.width, "Next left of the index").toBeLessThanOrEqual(toc!.x + 0.5)
      expect(left!.x + left!.width, "Previous in the face's left lane").toBeLessThanOrEqual(face!.x + 0.5)
      expect(left!.y, "Previous level with Next").toBeCloseTo(box!.y, 0)
    } else {
      expect(left!.x).toBeGreaterThanOrEqual(0)
      // CARDWIDTH: abutting the face (WAS toBeLessThan, 8px clear). WIDTH4 (p5): on a phone over the face's left padding, 12px out.
      expect(face!.x - left!.x, "phone: Previous reaches 12px past the face's left edge").toBeCloseTo(12, 0)
    }
    await expect(page.locator("[data-land-position]")).toHaveAttribute("data-land-position", `2/${total}`)
    await j.clickByMouse("[data-land-prev]")
    await expect(prev).toHaveAttribute("aria-disabled", "true")
    // Focus is handed to the remaining arrow. Enter activates it through native button behavior.
    await expect(next).toBeFocused()
    await page.keyboard.press("Enter")
    await expect(page.locator("[data-land-position]")).toHaveAttribute("data-land-position", `2/${total}`)
    await page.evaluate(() => (window as any).__neural._suppressLand(true))
    await expect(next).toBeHidden()
    expect(await next.evaluate(el => {
      const b = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
    })).toBe(false)
    await page.evaluate(() => (window as any).__neural._suppressLand(false))
    // DECK1 (v1.265.2): AIM AT THE PAGE THAT IS LAID OUT. A Next press mounts the new card in its own task, so the wait below passes
    // at once (waitForFunction tests before any frame), while the arrows' place for that card (the nav's height and --guide-y) is
    // written by the reader's NEXT frame (reader.src.js layoutNow). Without the settle, clickByMouse could measure Next where the
    // previous card had it and press after that frame moved it: CLAUDE.md §6.3, "a spot no frame ever paints". At 320 the third card
    // (the tall draw of its unrigged answers) puts Next's top at 646 against the second card's 621, 25px, more than half its 44px, so
    // the press at y 643 landed on the card, 3px above Next, and the wait for page 3 ran out. Recorded over 100 unrigged runs (496
    // presses): 16 aims came before the new card's layout, the layout always landed before the press, and only the +25px one missed
    // (aimed 14.5ms after the page changed, pressed 27ms after the press before); the 15 others moved 8 to 17px and still hit. 2 of 16
    // runs on 13 Nov, and dev's push-run 43361724381 the same night (card 3 of 8, "Upright posture decides the pin" on two lines: the
    // tall draw). Rigged (the pass held, released right after the measure, the draws pinned to the tall card): 10 of 10 red here,
    // always the card at y 643; released right before it, 10 of 10 green. This press aims at a spot no frame painted for the card:
    // the spec's timing. NOT pinned here: a thumb that taps twice at ONE spot, 150 or 300ms apart, also misses on the tall draw
    // (the arrow moved 25px), 12 of 12, mouse and touch; that is where the arrows stand, an owner's call (docs/Changelog-Archive.md).
    for (let index = 2; index < total; index++) {
      await j.readerLayoutSettled()
      await j.clickByMouse("[data-land-next]")
      await page.waitForFunction((index) => (window as any).__neural._landPage === index, index)
    }
    await expect(next).toHaveAttribute("aria-disabled", "true")
    await expect(prev).toHaveAttribute("aria-disabled", "false")
    await expect(prev).toBeFocused()
    await j.readerLayoutSettled()
    await j.clickByMouse("[data-land-prev]")
    await expect(next).toHaveAttribute("aria-disabled", "false")
    expect((await j.beats()).filter(b => b.beat === "land_q_answered")).toHaveLength(0)
  })
}

test("long recall answers grow the card and scroll with the whole column", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  const { j } = await setup(page, true)
  await page.evaluate(() => {
    const a = (window as any).__neural
    a._landDeckCards(a._landQ.key)[1].a = "Keep your balance and maintain the frame. ".repeat(35)
  })
  // The DSL boot pre-completes the White track, so the landing's first beat mints the harness
  // visitor's White Foundations patch, whose phone toast (`.ng-challenge-reward`, top:82px, full
  // width, ~102px tall, 4.8s) covers the deck's top band. Since v1.207.0 the hand's header is 18px
  // taller (the 24px title carrying the win-chance status), so this face is 18px shorter and centres
  // its chevron at y=183 — one pixel inside that toast (dev: 192, clear of it). Dismiss it the way a
  // player would, so the mouse-reachability claim below is about THIS deck, not a passing toast.
  if (await page.locator("[data-reward-close]").isVisible())
    await j.clickByMouse("[data-reward-close]", "dismiss the harness visitor's earned patch")
  await expect(page.locator(".ng-challenge-reward")).toHaveCount(0)
  await j.clickByMouse("[data-land-next]")
  await j.readerLayoutSettled()
  // With the reserved node band, Show answer starts at y533 below the y478 flow end.
  // Scroll it into view; the following native click must still own its centre.
  await page.locator("[data-land-reveal]").scrollIntoViewIfNeeded()
  await j.clickByMouse("[data-land-reveal]")
  await j.readerLayoutSettled()
  const card = page.locator("[data-landcard]")
  const before = await geometry(page)
  expect(before.height).toBeGreaterThan(568)
  expect(await card.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await page.mouse.move(160, before.top + 70)
  await page.mouse.wheel(0, 6000)
  await expect.poll(async () => (await geometry(page)).top).toBeLessThan(0)
  expect(await card.evaluate(el => el.scrollTop)).toBe(0)
  await page.keyboard.press("Home")
  await expect.poll(async () => (await geometry(page)).top).toBeGreaterThan(0)
  await page.keyboard.press("End")
  await j.clickByMouse("[data-land-got]")
  // Paging restores the next face to the start of the column.
  await page.keyboard.press("ArrowLeft")
  await expect.poll(async () => (await geometry(page)).top).toBeGreaterThan(0)
  await expect(page.locator("[data-land-prev]")).toHaveAttribute("aria-disabled", "true")
})
