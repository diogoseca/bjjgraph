import { expect, test, type Page } from "@playwright/test"

/** v1.231.0 — feedback_owner_rules_reverse_shipped_contracts.
 * Reverses v1.218.1 Inspect / shifted digits and v1.220.0's sheet and 0.6 ratio.
 * D-318 removes Choose/Read: the card commits except for its film's button, in the picture's corner since v1.432.0 (WAS a circle in its middle).
 * Real mouse input covers the face and play. Synthetic curation flags are
 * test data, served through the real dossier fetch/cache, never a renderer stub.
 * One-host movement and pause/fallback are shared with reading-media-placement.
 * Source mutation runner: tests/artifacts/video_cards_mutants.py. Every mutant
 * requires its named failure and an unaffected passing browser control.
 */
import { bootVideoCards as boot, NAME, CARD } from "../fixtures/video-cards"

const state = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural
  return { hand: a._choiceHandId, moves: a.moveCount, commits: a.beats.filter((b: any) => b.beat === "commit").length,
    executing: !!a._execution, sheet: !!a._detailCtx,
    order: a._optionCards.map((c: any) => c.opt.node.t), answers: a.beats.filter((b: any) => b.beat === "land_q_answered").length }
})

// U8: use the actual frame and poster rectangles, including Quartz's global
// image styles. A standalone specimen omitted that stylesheet and hid the
// vertical margin leak. The oracle is equal visible insets, not a CSS value.
for (const width of [320, 390, 768, 1024, 1440]) for (const currentClips of [1, 2] as const) {
  test(`U8 posters stay centered inside every film frame (${width}px, ${currentClips} current clips)`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 900 })
    await boot(page, "approved", { currentClips })
    const images = page.locator(`${CARD} img, [data-land-film] img`)
    for (const phase of ["unavailable", "decoded"]) {
      if (phase === "decoded") await images.evaluateAll(async images => {
        // The harness blocks external posters. Give the same real image nodes
        // a 4:3 decoded source as well: intrinsic grid sizing changes on load.
        const source = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><path fill="#345" d="M0 0h480v360H0z"/></svg>')
        await Promise.all(images.map(async node => {
          const img = node as HTMLImageElement
          img.loading = "eager"; img.src = source
          await img.decode()
          img.style.removeProperty("visibility") // clear the preceding unavailable-poster fixture
        }))
      })
      const posters = await images.evaluateAll(images => images.map(img => {
        const frame = img.closest(".ng-choice-media,.ng-clip")!.getBoundingClientRect()
        const r = img.getBoundingClientRect()
        return { top: r.top - frame.top, bottom: frame.bottom - r.bottom,
          left: r.left - frame.left, right: frame.right - r.right, width: r.width, height: r.height }
      }))
      expect(posters.length, "the choice poster and every current-node poster").toBe(currentClips + 1)
      for (const poster of posters) {
        expect(poster.width).toBeGreaterThan(0)
        expect(poster.height).toBeGreaterThan(0)
        expect(Math.abs(poster.top - poster.bottom), phase + JSON.stringify(poster)).toBeLessThan(.5)
        expect(Math.abs(poster.left - poster.right), phase + JSON.stringify(poster)).toBeLessThan(.5)
      }
    }
    const winColumns = await page.locator(`${CARD} .ng-choice-stat:last-child, [data-land-film] .ng-current-stat`).evaluateAll(columns => columns.map(column => {
      const range = document.createRange()
      range.selectNodeContents(column.firstElementChild!)
      const labelRight = range.getBoundingClientRect().right
      range.selectNodeContents(column.querySelector("strong")!)
      return { right: column.getBoundingClientRect().right, labelRight, valueRight: range.getBoundingClientRect().right }
    }))
    expect(winColumns).toHaveLength(2)
    for (const column of winColumns) {
      expect(Math.abs(column.right - column.labelRight), "Win label reaches the column's right edge").toBeLessThan(.5)
      expect(Math.abs(column.right - column.valueRight), "Win value reaches the same right edge").toBeLessThan(.5)
    }
  })
}

for (const [width, height] of [[1440, 900], [390, 844]]) {
  test(`video choice: only the film's button watches, the card commits (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const errors: string[] = []; page.on("pageerror", e => errors.push(e.message))
    const j = await boot(page)
    const watch = page.locator(`${CARD} [data-choice-watch]`)
    await expect(watch).toBeVisible()
    await expect(page.locator(`${CARD} img`)).toHaveCount(1)
    await expect(page.locator(`${CARD} [data-cat], ${CARD} [data-choice-inspect]`)).toHaveCount(0)
    await expect(page.locator(`${CARD} footer, ${CARD} a, ${CARD} [data-choice-read]`)).toHaveCount(0)
    await expect(page.locator(`${CARD} [data-choice-execute]`)).toHaveCount(1)
    await expect(page.locator(`${CARD} [data-choice-shape]`)).toHaveAttribute("data-choice-shape", "diamond")
    const shortcut = await page.evaluate(() => (window as any).__neural._optionCards.find((c: any) => c.node.t === "Consolidate Mount").num)
    await expect(page.locator(`${CARD} [data-choice-shape] [data-choice-number]`)).toHaveText(shortcut <= 9 ? String(shortcut) : "")
    const button = await watch.boundingBox(), media = await page.locator(`${CARD} [data-choice-media]`).boundingBox()
    expect(button!.width).toBe(44); expect(button!.height).toBe(44)
    expect(button!.x + 44, "in the picture's lower corner").toBeCloseTo(media!.x + media!.width, 0)
    expect(button!.y + 44).toBeCloseTo(media!.y + media!.height, 0)
    await expect(page.locator('[data-choice-group="you"] > div').first()).toContainText("Your moves")
    const before = await state(page)
    await j.clickByMouse(`${CARD} [data-choice-watch]`, "Watch the approved front")
    // VID1 (owner, 15 Nov: "it should start automatically, not wait for me to press play a second time ... use the same
    // mechanism the video card for the current node uses"): the play circle opens the theater and the video plays.
    // WAS (v1.231.0 to v1.280.0): `[data-choice-viewer]` visible, `vars.autoplay` 0 and `play` 0 (the move's modal waited
    // for the player's own Play). Run against the VID1 build with only its selectors moved, it failed with autoplay 1, play 1.
    await expect(page.locator(".ng-video-theater")).toBeVisible()
    await expect.poll(() => page.evaluate(() => (window as any).__players.length)).toBe(1)
    await expect.poll(() => page.evaluate(() => (window as any).__players[0].play)).toBe(1)
    expect(await page.evaluate(() => (window as any).__players[0])).toMatchObject({
      id: "aaaaaaaaaaa", vars: { autoplay: 1, controls: 1 }, play: 1, state: 1,
    }) // The approved 600-second front wins over the 20-second alternate.
    const playerInsets = await page.locator(".ng-video-theater iframe").evaluate(player => {
      const r = player.getBoundingClientRect(), frame = player.closest(".ngPlayerHost")!.getBoundingClientRect()
      return [r.top - frame.top, frame.bottom - r.bottom, r.left - frame.left, frame.right - r.right]
    })
    expect(playerInsets.every(inset => Math.abs(inset) < .5), "playback fills the frame without clipping an iframe border").toBe(true)
    await page.keyboard.press("1"); await page.keyboard.press("Shift+Digit1"); await page.keyboard.press("x"); await page.keyboard.press("a")
    expect(await state(page)).toEqual(before)
    // The theater's one ✕ (WAS: the modal's own `[data-watch-close]`, one of its two), pressed once the 360ms zoom has
    // finished, as openChoiceVideo's is: a ✕ measured mid-zoom is pressed where it no longer is, on the video, and the
    // theater stays open (seen once, in the viewer_focus_wrap mutant run, whose mutant cannot touch a mouse press).
    await page.locator(".ng-video-theater").evaluate(async d => { await Promise.all(d.getAnimations().map(a => a.finished)) })
    await j.clickByMouse(".ng-video-theater .ngClipX", "Close the video")
    await expect(watch).toBeFocused()
    expect(await page.evaluate(() => (window as any).__players[0].destroy)).toBe(1)

    await j.clickByMouse(`${CARD} .ng-choice-title-button`, "Choose the move")
    expect((await state(page)).commits).toBe(before.commits + 1)
    await expect(page.locator("[data-executing-tech]")).toHaveAttribute("data-executing-tech", NAME)
    await expect(page.locator("[data-executing-tech] [data-cat]")).toHaveText("Executing…")
    await expect(page.locator("[data-executing-tech] .ng-choice-watch")).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test(`current card: one full video plus a ten percent peek, title and Win fixed (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const j = await boot(page)
    const frame = page.locator("[data-land-film]")
    await expect(frame).toBeVisible()
    const before = await page.evaluate(() => {
      const a = (window as any).__neural, f = a._landFilmEl, row = f.querySelector(".ng-cliprow"), clips = row.querySelectorAll(".ng-clip")
      const r = row.getBoundingClientRect(), one = clips[0].getBoundingClientRect(), two = clips[1].getBoundingClientRect()
      return { count: clips.length, peek: (r.right - two.left) / two.width, full: one.width <= r.width, height: a.currentFilmHeight(),
        title: f.querySelector(".ng-current-title").textContent, win: f.querySelector("[data-current-film-win]").textContent }
    })
    expect(before.count).toBeGreaterThan(1)
    expect(before.full).toBe(true)
    expect(before.peek).toBeGreaterThan(.085)
    expect(before.peek).toBeLessThan(.115)
    await expect(frame.locator("[data-choice-execute], [data-immediate-label]")).toHaveCount(0)
    await expect(frame.locator("[data-choice-shape]")).toHaveAttribute("data-choice-shape", "circle")
    await expect(frame.locator("[data-choice-number]")).toHaveCount(0)
    await expect(frame.locator(".ng-current-title")).toHaveText("Mount")
    await j.clickByMouse("[data-film-next]", "Next current-node video")
    await expect.poll(() => frame.locator(".ng-cliprow").evaluate(el => el.scrollLeft)).toBeGreaterThan(20)
    await expect(frame.locator(".ng-current-title")).toHaveText(before.title)
    await expect(frame.locator("[data-current-film-win]")).toHaveText(before.win)
    await expect(page.locator("[data-land-film]")).toHaveCount(1)
  })

  test(`A uses the measured media height and preserves the outside deck arrows (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    const errors: string[] = []; page.on("pageerror", e => errors.push(e.message))
    const j = await boot(page, "approved", { revealChoice: false })
    // U52 b: an asking question is a quiet line in the column's width, with no deck arrows to keep; the deck face
    // and its outside arrows are what this measures, so take the question up first.
    await j.openQuestion()
    await expect(page.locator("[data-land-film]")).toBeVisible()
    const geometry = () => page.evaluate(() => {
      const a = (window as any).__neural, media = a._landFilmEl.getBoundingClientRect(), face = a._landEl.getBoundingClientRect(), grid = a._reader.body.getBoundingClientRect()
      return { mediaWidth: media.width, mediaHeight: media.height, reportedHeight: a.currentFilmHeight(), faceWidth: face.width,
        faceLeft: face.left, mediaRight: media.right, gridLeft: grid.left, gridRight: grid.right,
        // U52 b (superseding D-368's stacked order): stacked, the current card follows the question and its backs
        // at the parts' step
        followGap: media.top - face.bottom - 3 * (a._landStackEl?.childElementCount || 0),
        step: a._landEl.classList.contains("ng-land-deck") ? 16 : a.isMobile() ? 8 : 12,
        layout: a._reader.game.dataset.mediaLayout, hosts: document.querySelectorAll("[data-land-film]").length }
    })
    await expect.poll(async () => (await geometry()).layout).toBe(width > 640 ? "side-by-side" : "stacked")
    const g = await geometry()
    expect(g.hosts).toBe(1)
    expect(g.reportedHeight, "the reader is told the film's measured height").toBe(g.mediaHeight)
    if (width > 640) {
      // U104, U108 a (owner, 2026-11-09, replacing the film-left stage and its 400px film): the question left and the video right,
      // each in a column of the article's grid, and the two span the grid. CARDWIDTH (owner, 2026-11-12, v1.263.1): the question's
      // column is its section, the face with one 32px lane per deck arrow inside it, so the film is the face and its two lanes.
      // WAS: the face started on the grid's edge and kept one 52px lane on its right (card-section.spec.ts pins the lanes).
      expect(Math.abs(g.faceLeft - 32 - g.gridLeft), "the face starts one arrow's lane in from the grid's left edge").toBeLessThanOrEqual(1)
      expect(Math.abs(g.mediaRight - g.gridRight), "the film ends on the grid's right edge").toBeLessThanOrEqual(1)
      expect(g.mediaWidth, "equal columns: the film is the face and its arrows' two lanes").toBeCloseTo(g.faceWidth + 64, 0)
    } else {
      // The owner's U154 e (13 Nov 2026, WIDTH4's p5): on a phone the film and the face are the Moves row's 366px at 390.
      // WAS (to v1.264.5): the film 358px (min(496, free - 32)) and the face 302 (the row less two 32px arrow lanes; 286 before CARDWIDTH).
      // Control: width5-cards-film-lost (tests/artifacts/article_sections_mutants.mjs), killed at the film's 366px.
      expect(g.mediaWidth, "U154 e: on a phone the film is the Moves row's 366px").toBe(366)
      expect(g.faceWidth, "U154 e: on a phone the face is the Moves row's 366px").toBe(366)
      // The film 8px wider keeps its 16:9 poster, so it is about 4px taller. WAS 219.94 at 358px.
      expect(g.mediaHeight, "U154 e: the 366px film keeps its 16:9 poster").toBeCloseTo(224.0, 0)
      expect(g.followGap, "stacked: the current card follows the question at the parts' step").toBeCloseTo(g.step, 0)
    }
    // The unchanged landcard-deck journeys pin the 44px arrow hit targets.
    // Flush observer/layout frames to catch a host resize feedback loop.
    await page.evaluate(async () => { for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame) })
    expect(await geometry()).toEqual(g)
    expect(errors).toEqual([])
  })
}

// VID1: the move's video is the theater, with ONE Close before the player. WAS (v1.231.0 to v1.280.0) this walked the modal's
// three stops: its Close, the player and the player's own inner Close (the second ✕ the owner photographed); that walk
// failed on the VID1 build at the modal's Close (no `[data-choice-viewer]`). The claim is unchanged: the keyboard can leave
// the cross-origin player for Close, come back, and close without reaching the page.
test("keyboard can leave cross-origin playback and close the modal without reaching the page", async ({ page }) => {
  const errors: string[] = []; page.on("pageerror", e => errors.push(e.message))
  await boot(page, "approved", { crossOriginPlayer: true })
  const watch = page.locator(`${CARD} [data-choice-watch]`)
  // Establish the source control as the starting point. Every transition into,
  // within and out of the viewer below is a real browser keyboard action.
  await watch.focus()
  const before = await state(page)
  await page.keyboard.press("Enter")
  const dialog = page.locator(".ng-video-theater"), close = dialog.locator(".ngClipX")
  await expect(dialog).toBeVisible()
  await expect(close).toBeFocused()
  await expect(dialog.getByRole("button", { name: "Close video", exact: true }), "one Close").toHaveCount(1)
  const player = dialog.locator("[data-test-player]")
  await expect(player).toHaveAttribute("src", "https://www.youtube-nocookie.com/embed/aaaaaaaaaaa")
  const play = page.frameLocator(".ng-video-theater [data-test-player]").getByRole("button", { name: "Play video" })
  await expect(play).toBeVisible()
  expect(await play.evaluate(() => location.origin)).not.toBe(new URL(page.url()).origin)
  await expect.poll(() => page.evaluate(() => (window as any).__players[0].play), { message: "the Enter that opened it played it" }).toBe(1)
  await page.keyboard.press("Tab")
  await expect(play).toBeFocused()
  await page.keyboard.press("Enter")
  await expect.poll(() => page.evaluate(() => (window as any).__players[0].play)).toBe(2)
  // Escape inside the provider is not a reliable parent-dialog exit. The Close
  // control directly precedes the iframe, so Shift+Tab is an explicit exit path.
  await page.keyboard.press("Shift+Tab")
  await expect(close).toBeFocused()
  // ...and the wrap (moved from the modal to the theater): Shift+Tab on the first stop goes back to the player, never to
  // the page. The wrap can focus the iframe, not a control inside another origin's document (asserting the provider's Play
  // here failed on the VID1 build: "inactive"). From the frame, Shift+Tab walks the provider's own controls from its
  // last (this fixture has one, Play; asserting Close here failed on the VID1 build: "inactive"), and the next leaves the
  // player for Close again.
  await page.keyboard.press("Shift+Tab")
  await expect(player, "the wrap lands on the player").toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(play, "inside the player, from its last control").toBeFocused()
  await page.keyboard.press("Shift+Tab")
  await expect(close).toBeFocused()
  expect(await state(page)).toEqual(before)
  await page.keyboard.press("Enter")
  await expect(dialog).toHaveCount(0)
  await expect(watch).toBeFocused()
  expect(await state(page)).toEqual(before)
  expect(await page.evaluate(() => (window as any).__players[0].destroy)).toBe(1)
  expect(errors).toEqual([])
})

for (const front of ["later", "opposite", "none"] as const) {
  test(`an ${front} front is suppressed, and its empty media still commits the card`, async ({ page }) => {
    const j = await boot(page, front)
    await expect(page.locator(`${CARD} [data-choice-watch], ${CARD} img`)).toHaveCount(0)
    const before = await state(page)
    await page.keyboard.press("Shift+Digit1")
    expect(await state(page)).toEqual(before)
    await j.clickByMouse(`${CARD} [data-choice-media]`, "Choose through the empty media region")
    expect((await state(page)).commits).toBe(before.commits + 1)
  })
}

// The middle of a card plays the move (v1.432.0; it opened the film). The film's button is pressed on all its 44px, edges and corners, a
// pixel past them is the move's, and what is drawn of it lies inside them. Mutants: film_in_the_middle, film_small_target.
for (const [width, height] of [[1440, 900], [390, 631]]) {
  test(`the film's button is the picture's corner to its edges, and the middle plays the move (${width}x${height})`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await boot(page); await expect(page.locator(`${CARD} [data-choice-watch]`)).toBeVisible()
    await page.locator(CARD).evaluate(card => card.scrollIntoView({ inline: "start", block: "nearest" }))
    const before = await state(page)
    const at = await page.locator(CARD).evaluate(card => {
      const b = card.querySelector("[data-choice-watch]")!.getBoundingClientRect(), m = card.querySelector("[data-choice-media]")!.getBoundingClientRect(), d = card.querySelector("[data-choice-watch] svg")!.getBoundingClientRect()
      const hit = (x: number, y: number) => { const e = document.elementFromPoint(x, y); return !e || !card.contains(e) ? "not the card" : e.closest("[data-choice-watch]") ? "film" : e.closest("[data-choice-execute]") ? "move" : "nothing" }
      const xs = [b.left + 1, b.left + 22, b.right - 1], ys = [b.top + 1, b.top + 22, b.bottom - 1], x = m.left + m.width / 2, y = m.top + m.height / 2
      return { size: [b.width, b.height], corner: [m.right - b.right, m.bottom - b.bottom].map(Math.round), inside: xs.flatMap(x => ys.map(y => hit(x, y))), past: [...ys.map(y => hit(b.left - 1, y)), ...xs.map(x => hit(x, b.top - 1)), ...xs.map(x => hit(x, b.bottom + 1))], middle: hit(x, y), x, y, drawn: d.left >= b.left && d.right <= b.right && d.top >= b.top && d.bottom <= b.bottom && d.width > 20 }
    })
    expect([at.size, at.corner], "44 by 44px, in the picture's lower corner").toEqual([[44, 44], [0, 0]])
    expect(at.inside, "the film's, at its edges and corners").toEqual(Array(9).fill("film")); expect(at.past, "a pixel past them is the move's").toEqual(Array(9).fill("move")); expect(at.drawn, "its sign is drawn inside them").toBe(true)
    expect(at.middle, "the middle of the picture is the move's").toBe("move"); await page.mouse.click(at.x, at.y)
    expect((await state(page)).commits, "...and plays it").toBe(before.commits + 1); await expect(page.locator(".ng-video-theater")).toHaveCount(0)
  })
}

for (const region of ["poster", "statistics", "border"] as const) {
  test(`clicking the ${region} outside Play commits exactly once`, async ({ page }) => {
    await boot(page)
    // This is a card interaction check, not the integrated first-view fold check.
    // Expose the selected card at the rail's start, clear of the legacy dock.
    await page.locator(CARD).evaluate(card => card.scrollIntoView({ inline: "start", block: "nearest" }))
    const before = await state(page)
    const point = await page.locator(CARD).evaluate((card, region) => {
      const target = region === "poster" ? card.querySelector("[data-choice-media]")! : region === "statistics" ? card.querySelector("[data-choice-value]")! : card
      const r = target.getBoundingClientRect(), x = r.left + (region === "border" ? .5 : 12), y = r.top + r.height / 2
      const hit = document.elementFromPoint(x, y)
      return { x, y, card: !!hit && card.contains(hit), play: !!hit?.closest("[data-choice-watch]") }
    }, region)
    expect(point.card).toBe(true); expect(point.play).toBe(false)
    await page.mouse.click(point.x, point.y)
    expect((await state(page)).commits).toBe(before.commits + 1)
    await page.mouse.click(point.x, point.y)
    expect((await state(page)).commits).toBe(before.commits + 1)
  })
}

// From the title and from the middle of the picture: a browser drags an image itself, and the row stopped there after some 30 px.
for (const [from, part] of [["title", ".ngchoice-title"], ["picture", "[data-choice-media] img"]]) test(`dragging the hand across a card never commits or opens its video, from its ${from}`, async ({ page }) => {
  await boot(page)
  if (from === "picture") await page.locator(`${CARD} ${part}`).evaluate(async (i: HTMLImageElement) => { i.onerror = null; i.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#345"/></svg>'); await i.decode(); i.style.visibility = "" })   // (the harness serves no pictures, and the app hides one that did not come)
  const before = await state(page), left = () => page.evaluate(() => (window as any).__neural.optionsRef.current.scrollLeft), was = await left(), r = (await page.locator(`${CARD} ${part}`).boundingBox())!, x = r.x + r.width / 2, y = r.y + r.height / 2
  expect(await page.evaluate(([x, y, part, card]) => { const e = document.elementFromPoint(+x, +y); return !!e && e === document.querySelector(card + " " + part) || !!e?.closest(card + " .ngchoice-title") }, [x, y, part, CARD]), `premise: the press lies on the ${from}`).toBe(true)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x - 120, y, { steps: 12 })
  expect(await left() - was, "the row follows the hand all the way").toBeGreaterThan(100)
  await page.mouse.up()
  expect(await state(page)).toEqual(before)
  await expect(page.locator(".ng-video-theater")).toHaveCount(0)
})

test.describe("by touch", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 631 } })
  test("a tap on the film's button opens the film, and one on the picture plays the move", async ({ page }) => {
    await boot(page); const before = await state(page), tap = async (sel: string) => { const r = (await page.locator(sel).boundingBox())!; await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2) }
    await page.locator(CARD).evaluate(card => card.scrollIntoView({ inline: "start", block: "nearest" })); await tap(`${CARD} [data-choice-watch]`)
    await expect(page.locator(".ng-video-theater")).toHaveCount(1); expect(await state(page), "no move was played").toEqual(before)
    await page.locator(".ng-video-theater").evaluate(async d => { await Promise.all(d.getAnimations().map(a => a.finished)) }); await tap(".ng-video-theater .ngClipX"); await expect(page.locator(".ng-video-theater")).toHaveCount(0)
    await tap(`${CARD} [data-choice-media]`); expect((await state(page)).commits, "the picture plays the move").toBe(before.commits + 1); await expect(page.locator(".ng-video-theater")).toHaveCount(0)
  })
})
