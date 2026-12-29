import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { barTakes, journey, masterListSeam } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/** YOU AND YOUR BELT (v1.401.0; the owner's design lab "medal", 3-4 Dec 2026: #10, #11, #13, #26, #29, #30, #34, #37, #44, #46, #89).
 *
 * What a player sees and what a press does, on the served build at 1440x900 by mouse:
 *   1. THE PLAYER OPENS THE SIDEBAR: the belted avatar in the map's bottom-left corner sits on the very spot of the drawer
 *      foot's own avatar, and a press on it opens the drawer on its list; the play above it sits at the foot's play's height.
 *   2. THE PLAY OPENS MASTER THE GAME: a press on the map's play opens today's session in the drawer.
 *   3. THE SLAB SAYS A REAL PRACTICE COUNT: a card answered and graded in Master the game, by presses, moves the goal slab's
 *      "n of 20" by one, read against `practiceToday()`; while practising the slab says "n of 20 a day" and, once the number
 *      is in and 20 things are held, the days to the next step (v1.413.0: the answers the step needs, at the player's pace,
 *      never under the goal), against the app's own module asked in the page and Master the game's own belt row.
 *   4. THE BELT FOLLOWS REAL STATE: a record held at blue with two stripes, and one held at black, loaded through the app's
 *      own progress load (`initialState`, the guest blob), dress both avatars alike: the colour, white tape on the earned
 *      slots and a ghost on the rest, and on black no slots and the number (the unit's, for the same record) on a red tag
 *      inside the 48 px box.
 *   5. THE BELT IS DRAWN A MOMENT LATER, NEVER WRONG (v1.401.0, the owner's U264 a: the drawing and the slab's pace are the
 *      deferred `app/belt-art.js`): with that file held, the blue record's avatars already wear blue and two stripes as
 *      attributes and show their disc, with no belt drawn at all; the first press asks for the file; released, both avatars
 *      draw blue with tape on exactly two slots. The harness deals no hand on its own, so the press is the trigger here; the
 *      first-hand path (the value modules' start, one frame and a task after a playable hand) is what a real boot takes, and
 *      payload-first-hand.spec.ts keeps the file off the boot path.
 *   6. A FAILED LOAD IS ASKED AGAIN (the independent reader of v1.401.0, finding 2): the drawing's first request dropped, the
 *      discs stay alone, and the next intent (the drawer opened) sends a new request under its own URL (`&retry=1`) and draws
 *      the belt; the same URL again would be answered from the browser's module map, failed, with no request at all.
 * The pure half (the knot's contract, what an avatar wears, the next step, the pace) is tests/belt_avatar.test.mjs.
 *
 * Red-proof (each applied to the source, rebuilt, this file run, restored; all five RED at the test named, 4 Dec 2026, on a
 * build where this file is green; recorded in the archive entry, v1.401.0):
 *   E1 the player's press handler emptied (`_mapPlayer`)              → "the player opens the sidebar"
 *   E2 the play's press guard dropped (§6.1: the press reaches the map) → "the play opens Master the game"
 *   E3 the map avatar's top token off by 4 px (helmet.html)            → "on the very spot of the foot's avatar"
 *   E4 `_paintGoal` counts `this.cardsToday` (the day's first credits)  → "the slab says a real practice count"
 *   E5 `_paintYou` skips the map's avatar                              → "both avatars wear it"
 * v1.401.0 (the drawing deferred), each applied to the source, rebuilt, this file run, restored (recorded in the archive entry):
 *   E6 the drawing asked for at mount (`_ensureBeltArt()` on boot, the eager way)
 *                                                                      → "drawn a moment later" ("nothing has asked for the drawing")
 *   E7 two stripes taped on the wrong slots (helmet.html `:is(.sp3,.sp4)`) → "drawn a moment later" ("white tape on the earned slots")
 *   E8 no first-press trigger (`_ensureBeltArt` on pointerdown/keydown)    → "drawn a moment later" ("the first key asks for the drawing")
 *   E9 the seam's attribute dropped (`data-map-foot`)                      → "the player opens the sidebar" ("the corner's seat is the
 *                                                                         index's seam")
 * The reader's fix (v1.401.0), applied, rebuilt, run, restored:
 *   E10 the retry asks the same URL again (`&retry=N` dropped from `_ensureBeltArt`)
 *                                                                      → "a failed load … is asked again" ("the drawer's opening asks
 *                                                                         again, and the request goes out")
 * TOCR1 (v1.404.3) gave the seam a second writer, the legend (the index's foot on the right), and the read below now takes the
 * corner's box by its own mark and pins the set; each applied to the built bundle, this test run, restored (PR #553's reds):
 *   E11 the legend no longer the foot (`data-map-foot` off `.ng-legend`)  → "the player opens the sidebar" ("the corner's seat is the
 *                                                                         index's seam": others [])
 *   E12 a third writer (`data-map-foot` on `.ng-legendkey`)               → the same claim (others ["legend", "DIV.ng-legendkey"])
 * THE FORECAST (v1.413.0), each applied to app.src.jsx, rebuilt, the four slab tests run, restored; the others stay green:
 *   J1 the reviews owed not handed over                       → both "with a number, practising" tests, at the line
 *   J2 the faded points handed over as the recalled           → "… then ten days away", at the line
 *   J3 today's answers not handed over                        → "a good week and a big day", at the line
 *   J4 the fit with a pixel let stand, as before              → "the line never cuts"; red too with `scrollWidth` over
 *                                                                `clientWidth` alone, which rounds a part of a pixel away
 *   J5 the tooltip says the goal's pace whatever the pace     → "a good week and a big day", at the tooltip
 *   J6 days written where the forecast names none             → "under 20 things held", at the line
 *   7. THE PLAYER GIVES WAY TO A HOVERED PAIR'S NAME (v1.401.0's fix round; the orchestrator's ruling on hover-lights:666, "the
 *      map's player must give way"): at 1440 on Mount's page the mouse rests on Elbow Escape from Back's orb, next to the
 *      corner; its name keeps the side clear of the page (dev's side), its star is the press under its centre, and the player
 *      steps out while the name stands there (`data-yield`), back once the mouse leaves. Before the fix the name was mirrored
 *      onto the article, its star under the page's text (hover-lights "Mount's page…" red on CI, run 49346119723).
 *   H1 the player's box counted against the pointer's name again (`clear` without `!q.you`)
 *                                                                      → here at "its star is the press", and hover-lights:666
 *   H2 the player never yields (`_paintMapYou` without `data-yield`)   → here at "the player steps out"
 *      EVERY FRAME (v1.401.4, the reader's R2): frames drawn while the name stands there keep the player out. The step-aside
 *      test read the controls' boxes (`_nameBlocks().blocks`), which drop the player once it fades, so the next frame put it
 *      back: on dev v1.401.0's build, out and back every 0.2-0.3 s while frames ran, and over the name once they stopped
 *      (red at "every frame"). It reads the corner's own box now (`_nameBlocks().you`, shown or not).
 *   8. A SINGLE NAME MAKES IT STEP OUT TOO (v1.401.4, the reader's R2): zoomed out (`_lodK` under 0.5) a hovered pair is named
 *      by the single label, which never asked the corner. On the bare map (ESC2's free roam, the whole map), the camera panned
 *      so a node stands just over the player's corner, the first (by name width) whose single label, read in a frame drawn
 *      here, stands within 8 px of it (the pair's rule); the mouse rests on its orb: hovered, named alone, and the player steps
 *      out, every frame, gone once its fade ends, back once the mouse leaves. Red on dev v1.401.0's build at "the player steps
 *      out" (New York Entry from Rubber Guard, its name 6 px over the corner's top). With the test added it was still red there:
 *      the yield was written by `updateUiShift`, which runs before the draw, so it read the frame before, and the bare map
 *      sleeps once the mouse rests: the frame that drew the name was the last. `_paintMapYield` now follows `draw()` too.
 *   R2a the single label without the corner's test (`onYou` after `hx`) → here at "the player steps out"
 *   R2b the corner read from `blocks` again (`you` from `NB.blocks`)    → in 7 at "every frame" (here green: the bare map
 *                                                                         sleeps once the mouse rests, so no frame comes to flicker)
 *   R2c the yield written only by `updateUiShift` (no `_paintMapYield` after `draw()`) → here at "the player steps out"
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")

async function bootRecord(page: Page, lvl: number | null, payloads?: Record<string, { never?: boolean }>, record?: { day: number; blob: W }) {
  const { ratingFixture, ratingApp } = await import("../../tests/_rating_fixture.mjs")
  const fx = record || ratingFixture(SERVED)
  const a = ratingApp(SERVED, "gi")
  a.srs = fx.blob.srs; a.stage = fx.blob.stage; a.moves = fx.blob.moves; a._epochDay = () => fx.day
  const want = a.rating()
  expect([want.status, want.final], "the unit's construction reads the record").toEqual(["ok", true])
  const blob = JSON.parse(JSON.stringify(fx.blob))
  if (lvl != null) blob.belts = { won: {}, lvl: { n: lvl, t: 1 } }
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page)
  await j.boot("/", { initialState: blob, payloads })
  await expect.poll(() => page.evaluate(() => {
    const x = (window as W).__neural
    return !!(x && x.nodes && x.nodes.length && x.flashcards && x.flashcards.decks && x.curriculum && x.belts && x.belts.lvl && x._progressLoaded)
  }), { timeout: 60_000, message: "graph, decks, curriculum and the belt sync in" }).toBe(true)
  return { j, number: String(Math.floor(want.points)) }
}

/** both avatars, as painted and as drawn: the belt, the stripes' fills, the tag (the drawing is deferred: wait for `drawn` first) */
const avatars = (page: Page) => page.evaluate(() => [".ngAcctChip .ng-you-av", "[data-map-player] .ng-you-av"].map((sel) => {
  const el = document.querySelector(sel) as HTMLElement, fill = (s: string) => { const r = el.querySelector(s); return r ? getComputedStyle(r).fill : null }
  const slv = el.querySelector(".slv"), tag = el.querySelector("[data-belt-tag]") as HTMLElement, tr = tag ? tag.getBoundingClientRect() : null, box = el.getBoundingClientRect()
  return { belt: el.getAttribute("data-belt"), stripes: el.getAttribute("data-stripes"), state: el.getAttribute("data-belt-state"), number: el.getAttribute("data-belt-number"),
    cl: fill(".cl"), bar: slv ? getComputedStyle(slv).fill : null, slots: [".sp1", ".sp2", ".sp3", ".sp4"].map((s) => { const r = el.querySelector(s); return r ? (getComputedStyle(r).display === "none" ? "none" : getComputedStyle(r).fill) : null }),
    tag: !tag || !tr || getComputedStyle(tag).display === "none" ? null : { text: tag.textContent, size: getComputedStyle(tag).fontSize, nums: getComputedStyle(tag).fontVariantNumeric, bg: getComputedStyle(tag).backgroundColor,
      inside: tr.left >= box.left - 0.5 && tr.right <= box.left + 48.5 } }
}))
const TAPE = "rgb(241, 237, 226)", GHOST = "rgba(241, 237, 226, 0.1)"
/** the deferred drawing is in both avatars (`app/belt-art.js`, `_ensureBeltArt`) */
const drawn = (page: Page) => expect(page.locator(".ng-you-av .ng-belt-art"), "the belt is drawn in both avatars").toHaveCount(2, { timeout: 30_000 })

test("the player opens the sidebar: on the foot avatar's very spot, and its press opens the drawer", async ({ page }) => {
  const j = journey(page)
  // the belt's drawing held for the whole test (it never lands): the drawer and its foot are read without it
  await j.boot("/", { payloads: { "app/belt-art.js": { never: true } }, beforeNavigate: beforeNeuralAuthNavigate })
  await waitNeuralAuthOwner(page, null)
  await expect(page.locator("[data-map-player]"), "the player holds the map's corner").toBeVisible()
  const shut = await page.evaluate(() => {
    const r = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return [b.left, b.top, b.width, b.height] }
    // the reading index's seam (v1.401.0): the corner's box, the player's, carries `data-map-foot`, holding the play and the avatar.
    // TOCR1 (v1.404.3): the seam has TWO writers by design, one per corner the index can stand over: the player's (bottom left)
    // and the legend's (bottom right, where the index stands since TOCR1). This read took the page's first (`foot[0]`, "ONE box"):
    // it reads the corner's box by its own mark now, and pins the whole set, the player's and the legend's, so a third is caught.
    const foot = [...document.querySelectorAll("[data-map-foot]")], you = foot.filter((e) => e.hasAttribute("data-map-you")), box = you[0]?.getBoundingClientRect()
    return { disc: r("[data-map-player] .ng-badge-av"), play: r("[data-map-play]"),
      seam: { count: you.length, isYou: !!you[0]?.matches(".ng-mapyou"), visibility: you[0] ? getComputedStyle(you[0]).visibility : null,
        holds: !!box && r("[data-map-play]")[1] >= box.top && r("[data-map-player] .ng-badge-av")[1] + 38 <= box.bottom,
        others: foot.filter((e) => !you.includes(e)).map((e) => (e.matches(".ng-legend") ? "legend" : e.tagName + "." + e.className)) } }
  })
  expect(shut.seam, "the corner's seat is the index's seam, shown, and holds the play and the avatar").toEqual({ count: 1, isYou: true, visibility: "visible", holds: true, others: ["legend"] })
  await j.clickByMouse("[data-map-player]", "the player on the map")
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "the press opens the drawer" }).toBe(true)
  await expect(page.locator(".ng-learning-list"), "on its list").toBeVisible()
  await expect(page.locator("[data-map-you]"), "the map's player steps back while the drawer holds the corner").toBeHidden()
  // THE FOOT IS READ AT ONCE (D2 re-ruled, 14 Dec: the foot's rules are eager, and the drawer opened is drawn and pressable at
  // once). The press on the player is this boot's first press, which asks for app/belt-art.js; the drawer no longer waits for it
  // (D2 had it laid out but not shown, its foot unstyled, until that landed: "the drawer shows, its foot's rules in (belt-art.js
  // landed)" was read first, removed by the re-ruling). Read with the module held: on the build before the re-ruling (W2) this
  // read is red
  expect(await page.evaluate(() => !(window as W).__neural._beltArt), "premise: the belt's drawing is held").toBe(true)
  const drawn = await page.evaluate(() => {
    const d = document.querySelector(".ng-drill") as HTMLElement
    let op = 1; for (let e: HTMLElement | null = d; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity)
    return d.getClientRects().length > 0 && op > 0.01 && !d.hasAttribute("data-foot-wait")
  })
  expect(drawn, "the drawer is drawn on the press, its foot styled (nothing waits for belt-art.js)").toBe(true)
  const open = await page.evaluate(() => {
    const r = (s: string) => { const b = document.querySelector(s)!.getBoundingClientRect(); return [b.left, b.top, b.width, b.height] }
    return { disc: r(".ngAcctChip .ng-badge-av"), play: r("[data-goal-slab] .ng-goal-play") }
  })
  expect(open.disc, "on the very spot of the foot's avatar (#13)").toEqual(shut.disc)
  expect(shut.play[0] + shut.play[2] / 2, "the map's play is centred over the avatar").toBe(shut.disc[0] + shut.disc[2] / 2)
  // THE FOOT'S PLAY (#30) stands over the avatar signed in; a guest's goal is on the avatar's own row since v1.418.0, and what the
  // map's play stands beside there is "Create account"
  const join = await page.evaluate(() => { const b = document.querySelector(".ng-join")!.getBoundingClientRect(); return [b.top, b.bottom] })
  const at = shut.play[1] + shut.play[3] / 2
  expect(at > join[0] && at < join[1], `a guest's: at the height of Create account (${at} in ${join})`).toBe(true)
  await signInNeuralAuthSDK(page, "belt-avatar-a", { email: "player@example.com", name: "Player" })
  if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ngAcctChip b"), "premise: signed in, the drawer open").toHaveText("Player")
  await expect.poll(() => page.evaluate(() => { const b = document.querySelector("[data-goal-slab] .ng-goal-play")!.getBoundingClientRect(); return b.top + b.height / 2 }),
    { message: "signed in: at the height of the foot's play (#30)" }).toBe(at)
})

test("the player gives way to a hovered pair's name: on Mount's page at 1440, Elbow Escape from Back's name keeps the clear side and its star takes the press", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Mount")
  await expect.poll(async () => { await j.advance(200); return page.evaluate(() => (window as W).__neural._reader?.root?.dataset.readerReady) },
    { message: "premise: the URL's page is read", timeout: 20_000 }).toBe("true")
  await j.readerLayoutSettled()
  await j.advance(2500)
  const cam = () => page.evaluate(() => { const a = (window as W).__neural; return [a.cam.cx, a.cam.cy, a.cam.vw, a.W / a.cam.vw] })
  await expect.poll(async () => {
    const a = await cam(); await j.advance(300); const b = await cam()
    return Math.max(Math.abs(b[0] - a[0]) * b[3], Math.abs(b[1] - a[1]) * b[3], Math.abs(b[2] / a[2] - 1) * 1e4) < 0.05
  }, { timeout: 30_000, message: "premise: the camera at rest" }).toBe(true)
  // v1.435.0: with the taller map this orb lies at the window's very foot, its name over the moves. A player who wants it drags the map up a little.
  const from = await page.evaluate(() => { const a = (window as W).__neural
    for (let y = 300; y < 560; y += 13) for (let x = 40; x < 240; x += 13) if (document.elementFromPoint(x, y) === a.canvas && a._pickAt(x, y)[0] < 0) return [x, y] as [number, number]
    return null })
  expect(from, "premise: a bare point of the map to drag from").not.toBeNull()
  await page.mouse.move(...from!); await page.mouse.down(); for (let i = 1; i <= 10; i++) await page.mouse.move(from![0], from![1] - 10 * i); await page.mouse.up(); await j.advance(400)
  const orb = await page.evaluate(() => {
    const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, n = a.nodes.find((x: W) => x.t === "Elbow Escape from Back")
    if (!n) return null
    const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s
    const you = document.querySelector("[data-map-you]")!.getBoundingClientRect()
    return { idx: n.idx, x, y, canvas: document.elementFromPoint(x, y) === a.canvas, near: x - you.right < 160 && y > you.top - 40 }
  })
  expect(orb && [orb.canvas, orb.near], "premise: Elbow Escape from Back's orb is on the map, next to the player's corner").toEqual([true, true])
  await page.mouse.move(orb!.x, orb!.y)
  await j.advance(100)
  await expect(page.locator(`[data-seat-star="${orb!.idx}"]`), "its name is up, with its star").toHaveCount(1)
  await j.advance(400)
  const read = await page.evaluate((i) => {
    const st = document.querySelector(`[data-seat-star="${i}"]`) as HTMLElement, r = st.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    const top = document.elementFromPoint(x, y) as HTMLElement | null, you = document.querySelector("[data-map-you]") as HTMLElement
    return { star: !!top && (top === st || st.contains(top)), under: top ? top.tagName.toLowerCase() + "." + String(top.className).slice(0, 30) : "none",
      hover: (window as W).__neural._hover?.idx ?? -1, yield: you.hasAttribute("data-yield"), shown: getComputedStyle(you).visibility }
  }, orb!.idx)
  expect(read.hover, "the pair is hovered").toBe(orb!.idx)
  expect(read.star, `its star is the press under its centre (${read.under})`).toBe(true)
  expect(read.yield, "the player steps out while the name stands on its corner").toBe(true)
  // EVERY FRAME (v1.401.4, R2): frames drawn while the name stands there keep the player out. The step-aside test read the
  // controls' boxes, which drop the player once it fades, so the next frame drawn put it back: out and back every 0.2-0.3 s
  const frames: boolean[] = []
  for (let k = 0; k < 20; k++) { await j.advance(100); frames.push(await page.evaluate(() => document.querySelector("[data-map-you]")!.hasAttribute("data-yield"))) }
  expect(frames, "the player stays out, every frame, while the name stands there (2 s of frames)").toEqual(frames.map(() => true))
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector("[data-map-you]")!).visibility), { message: "…and is gone once its fade ends (0.2 s)" }).toBe("hidden")
  // the mouse onto bare map (the canvas owns the point and the app's picker finds no node there: hover-lights' `emptyPoint`)
  const bare = await page.evaluate(() => {
    const a = (window as W).__neural, R = a._viewRect(), c = a.canvas.getBoundingClientRect(), keep = a._hover
    try {
      for (let y = R.top + 120; y < R.top + R.height - 120; y += 19) for (let x = R.left + 120; x < R.left + R.width - 120; x += 23) {
        if (document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
        if (!a._hover) return { x: c.left + x, y: c.top + y }
      }
    } finally { a._hover = keep }
    return null
  })
  expect(bare, "premise: a point of bare map").not.toBeNull()
  await page.mouse.move(bare!.x, bare!.y, { steps: 4 })
  await j.advance(600)
  expect(await page.evaluate(() => (window as W).__neural._hover?.idx ?? -1), "premise: the mouse is on bare map, nothing hovered").toBe(-1)
  await expect.poll(async () => {
    await j.advance(100)
    return page.evaluate(() => { const you = document.querySelector("[data-map-you]") as HTMLElement; return [you.hasAttribute("data-yield"), getComputedStyle(you).visibility] })
  }, { message: "the mouse gone, the player is back", timeout: 10_000 }).toEqual([false, "visible"])
})

test("the player gives way to a single name too: zoomed out on the bare map, a node's name just over the corner, and the player steps out, every frame", async ({ page }) => {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100)
  await page.keyboard.press("Escape")   // ESC2: the roll left, free roam, the camera pulled back to the whole map
  await j.advance(2500)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a._roam, !!a.deckShown] }), "premise: the bare map, the drawer shut").toEqual([true, false])
  const cam = () => page.evaluate(() => { const a = (window as W).__neural; return [a.cam.cx, a.cam.cy, a.cam.vw, a.W / a.cam.vw] })
  await expect.poll(async () => {
    const a = await cam(); await j.advance(300); const b = await cam()
    return Math.max(Math.abs(b[0] - a[0]) * b[3], Math.abs(b[1] - a[1]) * b[3], Math.abs(b[2] / a[2] - 1) * 1e4) < 0.05
  }, { timeout: 30_000, message: "premise: the camera at rest" }).toBe(true)
  // the node: the camera panned (as a drag leaves it) so its orb stands just over the player's corner; the first, by name width,
  // whose single label, read in a frame drawn here with the app's own pick at that point, stands within 8 px of the corner
  const spot = await page.evaluate(() => {
    const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), cam0 = { ...a.cam }
    const ye = document.querySelector("[data-map-you]")!.getBoundingClientRect(), Y = { l: ye.left - c.left, r: ye.right - c.left, t: ye.top - c.top, b: ye.bottom - c.top }
    a._nm = {}; a.draw()
    if (!(a._lodK < 0.5)) return { lod: a._lodK }
    const s = a.W / a.cam.vw, ctx = a.ctx, f = a.focusIdx
    ctx.font = "600 13px 'Plus Jakarta Sans', sans-serif"
    const cands = a.nodes.filter((n: W) => f < 0 || (n.idx !== f && n.idx !== a.nodes[f].pi)).map((n: W) => ({ n, w: ctx.measureText(a.graphName(n)).width }))
      .filter((x: W) => x.w > 60 && x.w < 300).sort((p: W, q: W) => p.w - q.w).slice(0, 200)
    try {
      for (const { n } of cands) for (const [sx, sy] of [[30, Y.t - 3], [40, Y.t - 5]]) {
        a.cam = { ...cam0, cx: n.x - (sx - a.W / 2) / s, cy: a._LY(n) - (sy - a.H / 2) / s }
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + sx, clientY: c.top + sy, pointerType: "mouse" })
        if (a._hover?.idx !== n.idx) continue
        a._nm = {}; a.draw()
        const b = a._lastHoverLabel?.idx === n.idx && (a._lastNameBoxes || []).find((q: W) => q.w === "hover" && q.i === n.idx)
        if (b && b.l < Y.r + 8 && b.r > Y.l - 8 && b.t < Y.b + 8 && b.b > Y.t - 8) return { idx: n.idx, t: n.t, x: c.left + sx, y: c.top + sy, cam: { cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw } }
      }
      return { tried: cands.length }
    } finally { a.cam = cam0; a._hover = null; a.draw() }
  })
  expect(spot, `premise: zoomed out, and a node whose single label stands within 8 px of the corner (${JSON.stringify(spot)})`).toHaveProperty("idx")
  const S = spot as { idx: number; t: string; x: number; y: number; cam: { cx: number; cy: number; vw: number } }
  test.info().annotations.push({ type: "measured", description: JSON.stringify(S) })
  await page.evaluate((k) => { const a = (window as W).__neural; a.cam = { ...a.cam, ...k, lvw: Math.log(k.vw) }; a.camTarget = { ...k } }, S.cam)
  await j.advance(300)
  await page.mouse.move(S.x, S.y)
  await j.advance(500)
  const read = await page.evaluate((i) => {
    const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), you = document.querySelector("[data-map-you]") as HTMLElement, y = you.getBoundingClientRect()
    const b = (a._lastNameBoxes || []).find((q: W) => q.w === "hover" && q.i === i)
    return { hover: a._hover?.idx ?? -1, single: a._lastHoverLabel?.idx === i,
      near: !!b && b.l + c.left < y.right + 8 && b.r + c.left > y.left - 8 && b.t + c.top < y.bottom + 8 && b.b + c.top > y.top - 8, yield: you.hasAttribute("data-yield") }
  }, S.idx)
  expect([read.hover, read.single], `${S.t} is hovered and named by the single label`).toEqual([S.idx, true])
  expect(read.near, "premise: its name stands within 8 px of the player's corner").toBe(true)
  expect(read.yield, "the player steps out while the name stands on its corner").toBe(true)
  const frames: boolean[] = []
  for (let k = 0; k < 20; k++) { await j.advance(100); frames.push(await page.evaluate(() => document.querySelector("[data-map-you]")!.hasAttribute("data-yield"))) }
  expect(frames, "the player stays out, every frame, while the name stands there (2 s of frames)").toEqual(frames.map(() => true))
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector("[data-map-you]")!).visibility), { message: "…and is gone once its fade ends (0.2 s)" }).toBe("hidden")
  const bare = await page.evaluate(() => {
    const a = (window as W).__neural, R = a._viewRect(), c = a.canvas.getBoundingClientRect(), keep = a._hover
    try {
      for (let y = R.top + 120; y < R.top + R.height - 120; y += 19) for (let x = R.left + 120; x < R.left + R.width - 120; x += 23) {
        if (document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
        if (!a._hover) return { x: c.left + x, y: c.top + y }
      }
    } finally { a._hover = keep }
    return null
  })
  expect(bare, "premise: a point of bare map").not.toBeNull()
  await page.mouse.move(bare!.x, bare!.y, { steps: 4 })
  await j.advance(600)
  expect(await page.evaluate(() => (window as W).__neural._hover?.idx ?? -1), "premise: the mouse is on bare map, nothing hovered").toBe(-1)
  await expect.poll(async () => {
    await j.advance(100)
    return page.evaluate(() => { const you = document.querySelector("[data-map-you]") as HTMLElement; return [you.hasAttribute("data-yield"), getComputedStyle(you).visibility] })
  }, { message: "the mouse gone, the player is back", timeout: 10_000 }).toEqual([false, "visible"])
})

test("the play opens Master the game, and the slab says a real practice count", async ({ page }) => {
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural?.curriculum && !!(window as W).__neural._progressLoaded)
  await j.knowsPlanMoves()
  const before = await page.evaluate(() => Object.assign({ credits: (window as W).__neural.cardsToday || 0 }, (window as W).__neural.practiceToday()))
  await j.clickByMouse("[data-map-play]", "the play on the map")
  await expect(page.locator("[data-practice-page]"), "the press opens Master the game").toHaveCount(1)
  await expect(page.locator(".ng-drill[data-practice-page]"), "the press opens today's session (before: the brand read ‹ Master the game; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view)").toHaveCount(1)
  await expect(page.locator("[data-goal-slab]"), "the slab knows it is practising (#44)").toHaveAttribute("data-practicing", "")
  expect(await page.evaluate(() => (window as W).__neural.practiceOpen()), "practiceOpen() says so too").toBe(true)
  await expect(page.locator("[data-goal-line]")).toHaveText(new RegExp("^" + before.done + " of " + before.goal + " a day( · |$)"))
  // THE SLAB CLOSES THE CARD (v1.401.0, LAB PARITY against 3987; the owner's lab #38, #58): under the card it is the card's
  // own bottom, one sheet with it: the card's #0b0d18 (#58 took the drill foot's colour, #46, off the whole card), the card's
  // sides and a hairline over it, the card's lower corners, no gap under the bar, and its play turned into a ⌄ (a press folds
  // the card). These are the lab's computed values at 1440x900 and 390x631; before, a box of its own (#191d31 under a 0.55
  // veil, 12 px corners all round, 9 px below the bar, the play) stood under the card
  await page.mouse.move(5, 5)
  const slabLook = () => page.locator("[data-goal-slab] button").evaluate((e) => {
    const cs = getComputedStyle(e), r = e.getBoundingClientRect(), play = e.querySelector(".ng-goal-play")!, chev = getComputedStyle(play, "::before")
    const bar = document.querySelector(".ng-drill > .ng-pane-drillhead + div + div")!.getBoundingClientRect()
    return { bg: cs.backgroundColor, image: cs.backgroundImage, top: cs.borderTopColor, sides: [cs.borderLeftColor, cs.borderRightColor, cs.borderBottomColor],
      corners: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].join(" "),
      underBar: Math.round(r.top - bar.bottom), edges: [Math.round(r.left - bar.left), Math.round(r.right - bar.right)],
      play: getComputedStyle(play.querySelector("svg")!).display,
      chevron: [chev.content, chev.width, chev.height, chev.borderRightWidth, chev.borderBottomWidth, chev.borderTopWidth, chev.transform] }
  })
  const LAB = { bg: "rgb(11, 13, 24)", image: "none", top: "rgba(150, 170, 210, 0.1)", sides: ["rgba(150, 170, 210, 0.16)", "rgba(150, 170, 210, 0.16)", "rgba(150, 170, 210, 0.16)"],
    corners: "0px 0px 12px 12px", underBar: 0, edges: [0, 0], play: "none", chevron: ['""', "8px", "8px", "1px", "1px", "0px", "matrix(0.707107, 0.707107, -0.707107, 0.707107, 0, -2)"] }
  expect(await slabLook(), "the slab is the card's bottom, the lab's").toEqual(LAB)
  await page.hover("[data-goal-slab] button")
  await page.waitForTimeout(300)
  expect(await slabLook(), "hovered, it stays the card's (the lab's: only the ⌄ lights)").toEqual(LAB)
  await page.mouse.move(5, 5)
  // ONE CARD, answered and graded by presses: a MISS, which today's goal counts (mistakes included) and the day's first-credit
  // counter (`cardsToday`, the count the old badge line read) does not, so the slab can only be right by reading the goal's own
  await j.startMaster()
  await expect(page.locator("[data-master-bar] [data-mini-reveal]:visible")).toHaveCount(1, { timeout: 10_000 })
  await j.clickByMouse("[data-master-bar] [data-mini-reveal]", "reveal")
  await j.clickByMouse("[data-master-bar] [data-mini-again]", "grade it missed")
  await expect.poll(() => page.evaluate(() => (window as W).__neural.practiceToday().done), { message: "premise: the miss counts today" }).toBe(before.done + 1)
  expect(await page.evaluate(() => (window as W).__neural.cardsToday || 0), "premise: a miss is no first credit").toBe(before.credits)
  await expect(page.locator("[data-goal-line]"), "the slab moves with it").toHaveText(new RegExp("^" + (before.done + 1) + " of " + before.goal + " a day( · |$)"))
  const fit = await page.locator("[data-goal-line]").evaluate((e) => ({ over: e.scrollWidth > e.clientWidth, size: parseFloat(getComputedStyle(e).fontSize) }))
  expect(fit.over || fit.size < 10.5, "the line never cuts, and never steps below 10.5 px").toBe(false)
  // back to the list: the slab's own words again, with the same count
  await j.clickByMouse(".ng-drawer-brand", "back to the drawer's list")
  await expect(page.locator("[data-goal-slab]")).not.toHaveAttribute("data-practicing", "")
  await expect(page.locator("[data-goal-line]")).toHaveText((before.done + 1) + " of " + before.goal + " today")   // a guest's words (v1.418.0)
})

/** Master the game's list open with a number: the slab practising, the belt row's own words read, the deferred pace landed. */
async function practising(page: Page, j: ReturnType<typeof journey>) {
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ngAcctChip .ng-you-av"), "the number lands on the avatar").toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await j.clickByMouse('[data-goal-slab] [data-b="due"]', "the goal slab")
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await j.masterList()
  await expect(page.locator("[data-master-top] [data-belt-row]")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  // the pace comes with the deferred drawing (v1.401.0), which the drawer's opening asked for: the days join the count
  await drawn(page)
  await expect(page.locator("[data-goal-line]"), "the line's tooltip names the step's points").toHaveAttribute("title", / points to /, { timeout: 30_000 })
  const row = await page.evaluate(() => (document.querySelector("[data-master-top] [data-belt-line] > div") as HTMLElement).innerText.replace(/\u00a0/g, " ").trim())
  // the row's own words: "<n> to your <k> stripe · …" or "<n> to <belt>"
  const m = /^(\d+) to (?:your )?(1st stripe|2nd stripe|3rd stripe|4th stripe|blue|purple|brown|black)\b/.exec(row)
  expect(m, "the row names its next step: " + row).not.toBeNull()
  return { to: Number(m![1]), step: m![2] }
}
/** the slab's line and tooltip as shown, and what the app's own module makes of the state the page holds for that step; `far`: the same
 *  at each of that many distances, the line painted by the app with its next step put there */
const forecast = (page: Page, to: number, far = 0) => page.evaluate(({ to, far }) => {
  const a = (window as W).__neural, A = a._beltArt, r = a._beltReading, line = document.querySelector("[data-goal-line]") as HTMLElement, today = a.practiceToday()
  // everything he holds as just answered: the app's own rating, asked on a day before every answer (it is asked again after)
  a._epochDay = () => 0
  let kept; try { kept = a.rating().points } finally { delete a._epochDay }
  const due = A.ngBeltDue(a.srs, a.moves, a._epochDay()), paceOf = (stored: number) => A.ngBeltPaceOf(r, { ...a._days, [a._dayKey()]: stored }, today.goal, (d: Date) => a._dayKey(d)), right = (a._days || {})[a._dayKey()] || 0, pace = paceOf(right)
  const days = (x: object) => A.ngBeltForecast({ to, points: r.points, items: r.counts.weighted, kept, due, pace: pace.pace, done: today.done, ...x })
  // the line until v1.413.0: the points over (cards a day over the last 14 completed days × what a held thing is worth)
  const now = new Date(), past = [...Array(14)].map((_, i) => a._days[a._dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1 - i))] || 0)
  const before = Math.ceil(to / ((past.reduce((s, n) => s + n, 0) / 14) * (r.points - 1000) / r.counts.weighted))
  const shown = { line: line.textContent, tip: line.title }, mid = Math.min(today.goal - 1, today.done + 19)
  const at = [...Array(far)].map((_, i) => {
    const step = { to: i + 1, label: "there" }
    a._beltArt = { ...A, ngBeltNextStep: () => step }
    try { a._paintGoal() } finally { a._beltArt = A }
    return { to: step.to, line: line.textContent, days: days(step), over: days({ ...step, done: 0 }), mid: days({ ...step, done: mid }) }
  })
  if (far) a._paintGoal()
  return { ...shown, at, right, done: today.done, goal: today.goal, items: r.counts.weighted, points: r.points, kept, pace, days: days({}), before,
    without: { reviews: days({ due: [] }), recalled: days({ kept: r.points }), today: days({ pace: paceOf(0).pace }), missed: days({ pace: paceOf(today.done).pace }) } }
}, { to, far })

// TWO RECORDS AUTHORED BY RULE (tests/_rating_fixture.mjs `forecastFixture`: 110 things held and more, by the payload's own weights) on
// which each thing the days are made of tells: after ten days away, the reviews owed and the faded points; on a big day after a
// good week, his own pace, today's right answers and its misses. Each is asserted to tell (`without`), so a slab that dropped one goes red here.
// (The first one's three weeks are of 15 cards a day since v1.423.0, 10 before: with a new thing counted at half a held one the days
// came down from over 81 to 66, too near the old line's 54 at 10 a day; at 15 that line says 36. The ten days away leave the pace at the goal.)
for (const v of [
  { name: "three weeks of practice, then ten days away: the days if he meets the goal", away: 10, today: 0, days: [...Array(21).fill(15), ...Array(10).fill(0)], own: false, missed: 0 },
  { name: "a good week and a big day: the days at his own pace, today in it", away: 0, today: 70, missed: 20, days: [...Array(14).fill(10), ...Array(7).fill(20)], own: true },
]) test(`with a number, practising: ${v.name}`, async ({ page }) => {
  const { forecastFixture } = await import("../../tests/_rating_fixture.mjs")
  const fx = forecastFixture(SERVED, v), now = new Date()
  const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
  const days: Record<string, number> = {}
  v.days.forEach((n, i) => { if (n) days[key(new Date(now.getFullYear(), now.getMonth(), now.getDate() - v.days.length + i))] = n })
  if (v.today) days[key(now)] = v.today - v.missed   // the store counts the right ones, the goal's count all of them
  Object.assign(fx.blob, { days })
  const { j } = await bootRecord(page, null, undefined, fx)
  const { to, step } = await practising(page, j), got = await forecast(page, to, 60)
  expect([got.done, got.goal], "premise: today's count, against the goal").toEqual([v.today, 20])
  expect(got.right, "premise: today's right cards, as the app stores them").toBe(v.today - v.missed)
  expect(got.pace.source, "premise: whose pace the days hold at").toBe(v.own ? "own" : "goal")
  expect(got.days, "premise: the days are named").toBeGreaterThan(1)
  expect(got.days, "premise: the record tells the new days from the old line's").toBeGreaterThan(1.5 * got.before)
  expect(got.without.reviews, "premise: the reviews owed tell").toBeLessThan(got.days)
  if (v.own) expect(got.without.today, "premise: today's answers tell").toBeGreaterThan(got.days)
  if (v.own) expect(got.without.missed, "premise: today's misses read as right would tell").toBeLessThan(got.days)
  else expect(got.without.recalled, "premise: reading the faded points as recalled tells").toBeGreaterThan(got.days)
  // THE LINE: the count, the goal as a pace, and the days to the step the belt row beside it names
  expect(got.line).toBe(`${v.today} of 20 a day · ${got.days} days to ${step}`)
  expect(got.tip, "the points behind the days, the belt row's (#42), and whose pace they hold at")
    .toBe(`${to} points to ${step} · ${got.days} days at ${v.own ? "your week's pace, " + Math.round(got.pace.pace) : "today's goal, 20"} a day`)
  // TODAY'S ANSWERS, AT SIXTY DISTANCES (v1.423.0). What they change is a day's reviews at one end of the days, so at one step they
  // tell or not by luck: on the big day at 21 of the first sixty points, and seldom further off (a point away the days are 8, and 1
  // with today left out). So the app's own line is read at each distance, against the module's days with today's answers in
  const tells = got.at.filter((x) => (v.own ? x.over : x.mid) !== x.days).length
  expect(tells, v.own ? "premise: that today is over tells" : "premise: nineteen answers taken off a reading that does not hold them tell").toBeGreaterThan(10)
  expect(got.at.map((x) => x.line), "the line at every distance").toEqual(got.at.map((x) => `${v.today} of 20 a day · ${x.days} day${x.days === 1 ? "" : "s"} to there`))
  // THE DAYS NEVER GO UP IN THE MIDDLE OF A SESSION (v1.423.0): the count moves with every answer and the reading does not, so the days
  // hold today's answers as of the reading. Painted at one and at nineteen answers more, all missed and all right, on the same reading
  for (const more of [1, 19]) for (const right of [0, more]) {
    const line = await page.evaluate(({ done, right }) => {
      const a = (window as W).__neural, was = a.practiceToday(), days = a._days, k = a._dayKey(); a.practiceToday = () => ({ ...was, done })
      a._days = { ...days, [k]: (days[k] || 0) + right }
      try { a._paintGoal() } finally { delete a.practiceToday; a._days = days }
      return document.querySelector("[data-goal-line]")!.textContent!
    }, { done: v.today + more, right })
    const m = /^(\d+) of 20 a day · (\d+) days? to /.exec(line)
    expect(m, line).not.toBeNull()
    expect(Number(m![1]), "premise: the count moved").toBe(v.today + more)
    if (right) expect(Number(m![2]), "a higher pace, never more days: " + line).toBeLessThanOrEqual(got.days)
    else expect(Number(m![2]), "a miss moves no day: " + line).toBe(got.days)
  }
})

test("with a number but under 20 things held: the count alone, the points on its tooltip, against Master the game's own belt row", async ({ page }) => {
  const { j } = await bootRecord(page, null)
  const { to, step } = await practising(page, j), got = await forecast(page, to)
  expect(got.items, "premise: a small record, priced").toBeGreaterThan(0)
  expect(got.items, "premise: a small record, priced").toBeLessThan(20)
  expect(got.line, "no days").toBe(`${got.done} of ${got.goal} a day`)
  expect(got.tip).toBe(`${to} points to ${step}`)
})

// THE LINE NEVER CUTS (#44): any overflow draws the ellipsis over its last letters, a part of a pixel too (seen at 311, 320 and 329
// px wide, where `scrollWidth` and `clientWidth` round to one number), so the words' exact width is held against the box's. The app's
// own fit is asked at 120 widths, whole pixels and parts of one, from where the line fits whole down past its smallest size,
// whatever font the page has (the harness serves none)
test("the line never cuts, at 120 widths: it fits, or it is at its smallest size", async ({ page }) => {
  const { forecastFixture } = await import("../../tests/_rating_fixture.mjs")
  const { j } = await bootRecord(page, null, undefined, forecastFixture(SERVED))
  await practising(page, j)
  await expect(page.locator("[data-goal-line]"), "premise: the long line, with its days").toHaveText(/^0 of 20 a day · \d+ days to 1st stripe$/)
  const got = await page.evaluate(() => {
    const a = (window as W).__neural, line = document.querySelector("[data-goal-line]") as HTMLElement, words = document.createRange()
    words.selectNodeContents(line); line.style.fontSize = ""
    const wide = (x: Range | Element) => x.getBoundingClientRect().width, whole = wide(words)   // what the words take at the full size
    return { whole, fits: [...Array(120)].map((_, i) => {
      line.style.width = whole + 20 - i * 0.95 + "px"; a._fitGoalLine(line)
      return { box: wide(line), words: wide(words), size: parseFloat(getComputedStyle(line).fontSize) }
    }) }
  })
  const count = (f: (x: { size: number }) => boolean) => got.fits.filter(f).length
  expect([count((x) => x.size === 13), count((x) => x.size < 13 && x.size > 10.5), count((x) => x.size === 10.5)].every((n) => n > 10), "premise: full, stepped down and smallest are all in the sweep").toBe(true)
  expect(got.fits.filter((x) => x.words > x.box && x.size > 10.5), "widths where the line is cut with room to step down (" + got.whole + " px of words)").toEqual([])
})

test("the belt is drawn a moment later, never wrong: blue with two stripes, from a record loaded as the app loads one", async ({ page }) => {
  const { j } = await bootRecord(page, 7, { "app/belt-art.js": { never: true } })
  // BEFORE THE DRAWING: what the avatars wear is already written, the disc shows, and no belt is drawn (none to be wrong)
  const before = await page.evaluate(() => [".ngAcctChip .ng-you-av", "[data-map-player] .ng-you-av"].map((sel) => {
    const el = document.querySelector(sel) as HTMLElement, disc = getComputedStyle(el.querySelector(".ng-badge-av")!)
    return { belt: el.getAttribute("data-belt"), stripes: el.getAttribute("data-stripes"), drawn: el.querySelectorAll(".ng-belt-art,[data-belt-tag]").length, disc: [disc.width, disc.height] }
  }))
  expect(before, "blue and two stripes written, the 38 px disc, nothing drawn").toEqual([0, 1].map(() => ({ belt: "blue", stripes: "2", drawn: 0, disc: ["38px", "38px"] })))
  // the map's disc is on screen (the foot's waits in the shut drawer)
  const disc = await page.locator("[data-map-player] .ng-badge-av").boundingBox()
  expect([disc?.width, disc?.height], "the map's disc shows on its own").toEqual([38, 38])
  const asked = () => j.payloadTimeline().filter((e) => /\/app\/belt-art\.js/.test(e.url)).length
  expect(asked(), "nothing has asked for the drawing: no hand dealt, no input").toBe(0)
  // THE FIRST PRESS ASKS FOR IT (a key: the drawer icon would hide the map's avatar); held, still nothing drawn
  await page.keyboard.press("Shift")
  await expect.poll(asked, { message: "the first key asks for the drawing" }).toBe(1)
  expect(await page.locator(".ng-you-av .ng-belt-art").count(), "held: still nothing drawn").toBe(0)
  // LANDED: both avatars draw the belt they already wore
  j.releasePayload("app/belt-art.js")
  await drawn(page)
  const [foot, map] = await avatars(page)
  expect(foot, "both avatars wear it").toEqual(map)
  expect([foot.belt, foot.stripes, foot.cl], "blue, two stripes, in the belt row's colour").toEqual(["blue", "2", "rgb(44, 82, 153)"])
  expect(foot.slots, "white tape on the earned slots, a ghost on the rest").toEqual([TAPE, TAPE, GHOST, GHOST])
  expect([foot.bar, foot.tag], "a black rank bar, no tag").toEqual(["rgb(20, 20, 24)", null])
})

test("a failed load of the drawing is asked again, under its own URL, at the next intent: the disc stays until then", async ({ page }) => {
  const { j } = await bootRecord(page, 7)
  // THE FIRST REQUEST FAILS (a dropped connection), every later one is served. Routed after the boot, which asks for nothing
  // ("drawn a moment later" pins that), so this handler sees every request the app makes for the file.
  const urls: string[] = []
  await page.route(/\/app\/belt-art\.js/, (r) => { urls.push(r.request().url()); return urls.length === 1 ? r.abort() : r.fallback() })
  const warned = new Promise<void>((ok) => page.on("console", (m) => { if (m.type() === "warning" && m.text().includes("[belt] the drawing could not load")) ok() }))
  await page.keyboard.press("Shift")
  await warned
  expect(urls.length, "the first key asked once, and that load failed").toBe(1)
  expect(await page.locator(".ng-you-av .ng-belt-art").count(), "after the failure: the discs alone, nothing half drawn").toBe(0)
  // THE NEXT INTENT (the drawer opened) asks again, and the request goes out: the same URL would be answered by the browser's
  // module map with the same failure and no request at all (the reader's finding 2), so the retry carries its own
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect.poll(() => urls.length, { message: "the drawer's opening asks again, and the request goes out" }).toBe(2)
  expect(new URL(urls[1]).searchParams.get("retry"), "under its own URL").toBe("1")
  expect(new URL(urls[1]).searchParams.get("v"), "the same version").toBe(new URL(urls[0]).searchParams.get("v"))
  await drawn(page)
  const [foot, map] = await avatars(page)
  expect(foot, "both avatars wear it").toEqual(map)
  expect([foot.belt, foot.stripes, foot.slots], "the belt they already wore, drawn").toEqual(["blue", "2", [TAPE, TAPE, GHOST, GHOST]])
})

test("the belt follows real state: black wears no stripes, and its number on the red tag inside the avatar", async ({ page }) => {
  const { j, number } = await bootRecord(page, 20)
  // the number is read where it always is, when the drawer opens (never on the boot path); the drawer asks for the drawing too
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await drawn(page)
  const [foot, map] = await avatars(page)
  expect(foot, "both avatars wear it").toEqual(map)
  expect([foot.belt, foot.stripes, foot.number], "black, no stripes, the unit's number for the same record").toEqual(["black", "0", number])
  expect(foot.slots, "no slots on black").toEqual(["none", "none", "none", "none"])
  expect(foot.bar, "the red bar").toBe("rgb(179, 38, 45)")
  expect(foot.tag, "the number on a red tag, 8.5 px tabular figures, inside the 48 px box (#37)").toEqual({ text: number, size: "8.5px", nums: "tabular-nums", bg: "rgb(184, 40, 47)", inside: true })
})

/** a press the way a player makes it on a phone: a tap at the measured centre, nothing on top (save-lines.spec.ts' `press`) */
async function tap(page: Page, sel: string, what: string) {
  await barTakes(page)
  const at = await page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length) as HTMLElement | undefined
    if (!el) return null
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null
    const top = document.elementFromPoint(x, y)
    return top && (top === el || el.contains(top)) ? { x, y } : null
  }, sel)
  expect(at, what + ": its centre is on screen and nothing covers it").not.toBeNull()
  await page.touchscreen.tap(at!.x, at!.y)
}
/** the drawer's foot as a player sees it: the slab and the you row, each shown or not, and where the slab ends */
const foot = (page: Page) => page.evaluate(() => {
  const box = (s: string) => { const e = document.querySelector(s) as HTMLElement; const r = e.getBoundingClientRect(); return { shown: e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden", top: r.top, bottom: r.bottom } }
  const slab = box("[data-goal-slab]"), you = box("[data-you-row]"), wrap = box(".ng-acctwrap")
  return { slab: slab.shown, you: you.shown, slabOnScreen: slab.shown && slab.top >= 0 && slab.bottom <= innerHeight, slabLast: Math.round(wrap.bottom - slab.bottom) }
})

/**
 * Q5 A (the owner, 8 Dec 2026): "on a short phone, while a card is open, the foot shows only the goal slab (its press still folds
 * the card) and the you row hides; it returns when the card folds. Pinned at 390x631 by a journey." A short phone is one under
 * 700 px tall (APTS-R4: the real p10 is 631), at a phone's width (640 px or less, `isMobile`); the card is Master the game's, in
 * the drawer (`data-practice-page`; the page wears `data-master-card` while a card is open, PUX1). FOLDED HERE BY ≡ (back to
 * Master the game's list, `[data-master-list]`): the card folds and the page stays, so the you row is back on it; then the
 * drawer's back leaves the page. The slab's own press folding the card is the practice branch's (its capture press on
 * `[data-goal-slab]`); on this branch the slab's press is Master the game's door (`_goalPress`), so int-uxlab pins that fold.
 * The first cut keyed the rule on the slab's `data-practicing` (the whole page): it folded by the drawer's back only, and on
 * the list behind ≡, no card open, the you row stayed hidden (RED here at "the you row is back once the card folds").
 * Red-proof (v1.401.0, recorded in the archive entry): the build before the rule, RED at "the you row hides while the card is
 * open"; Q5-M1 the short line at 600 px (helmet.html, `max-height:699px` → `600px`) → RED at "the you row hides while the card is
 * open"; Q5-M2 the rule's `:has([data-master-card])` dropped (the whole page) → RED at "the you row is back once the card folds".
 */
test.describe("a short phone while a card is open: the foot is the goal slab alone (Q5 a)", () => {
  test.use({ hasTouch: true })
  for (const v of [{ w: 390, h: 631, short: true }, { w: 390, h: 844, short: false }]) test(`${v.w}x${v.h}: ${v.short ? "the you row hides while the card is open and returns when it folds" : "not short: the you row stays"}`, async ({ page }) => {
    await page.setViewportSize({ width: v.w, height: v.h })
    const j = journey(page, { answerMode: "classic" })
    await j.boot("/")
    await page.waitForFunction(() => !!(window as W).__neural?.curriculum && !!(window as W).__neural._progressLoaded)
    await j.knowsPlanMoves()
    await tap(page, ".ng-logo", "the drawer icon")
    await expect(page.locator(".ng-drawer-head")).toBeVisible()
    expect(await foot(page), "the drawer's list: both tiers").toMatchObject({ slab: true, you: true })
    await tap(page, '[data-goal-slab] [data-b="due"]', "the goal slab")
    await expect(page.locator("[data-practice-page]"), "the slab opens Master the game").toHaveCount(1)
    await j.startMaster(true)
    await expect(page.locator("[data-goal-slab]"), "premise: the slab knows Master the game is open").toHaveAttribute("data-practicing", "")
    await expect(page.locator("[data-practice-page] [data-master-card]"), "premise: a card is open (PUX1)").toHaveCount(1)
    if (v.short) {
      await expect(page.locator("[data-you-row]"), "the you row hides while the card is open").toBeHidden()
      expect(await foot(page), "the foot is the slab alone, on screen, its last row").toEqual({ slab: true, you: false, slabOnScreen: true, slabLast: 12 })
    } else {
      await expect(page.locator("[data-you-row]"), "not short: the you row stays").toBeVisible()
      expect(await foot(page), "both tiers").toMatchObject({ slab: true, you: true })
    }
    // THE CARD FOLDS INTO MASTER THE GAME'S LIST: the page stays, no card is open, the you row is back. Through the app's seam to the
    // list (`masterListSeam`, what its own doors call: the goal met, the last ask graded): no press of the open card leads to it
    // since v1.400.0 (the owner's lab #43, his U280 d; until then ≡, `[data-master-list]`, pressed here)
    await masterListSeam(page)
    await expect(page.locator("[data-practice-page] [data-master-card]"), "the card folded").toHaveCount(0)
    await expect(page.locator("[data-practice-page]"), "premise: still on Master the game's page").toHaveCount(1)
    await expect(page.locator("[data-you-row]"), "the you row is back once the card folds").toBeVisible()
    expect(await foot(page), "both tiers").toMatchObject({ slab: true, you: true })
    // and out of Master the game (the drawer's back, `drawerHome`): both tiers still
    await tap(page, ".ng-drawer-brand", "the drawer's back")
    await expect(page.locator("[data-practice-page]"), "the page left").toHaveCount(0)
    await expect(page.locator("[data-goal-slab]")).not.toHaveAttribute("data-practicing", "")
    expect(await foot(page), "both tiers").toMatchObject({ slab: true, you: true })
  })
})

/**
 * Q8 A (the owner, 8 Dec 2026): "keep the label where the lab had it; the map shows a black belt's number from the start (not
 * only after the drawer has opened once); the label goes back to 11px so the digits sit centred; a journey for each".
 * FROM THE START: the number was read only when the drawer opened (`_askBeltRow`), so the map's player wore a black belt with
 * no tag until then. A black belt's row is now asked when the drawing lands (`_ensureBeltArt`: after the first hand, or at the
 * first press or key; never on the boot path), and asked once more when the game comes in if it was early (`_syncBelt`). The
 * harness deals no hand on its own, so the first key is the start here.
 * THE LABEL (the lab's elo-tag-fit: left 24, top 38, 8.5 px tabular figures on an 11 px line) is 11 px tall again (12 px since
 * this branch's first cut, which put the digits half a pixel high); its digits' ink centre is measured against its box: the baseline read off a
 * zero-size marker in the tag, the digits' ink above it from the face the tag is drawn in (`measureText`).
 * Red-proof (v1.401.0, recorded in the archive entry): the build before, RED at "the number on the map's player, the drawer
 * never opened" (1440 and 390) and at "the label is 11 px"; Q8-M1 no black ask when the drawing lands (`_ensureBeltArt`) → RED
 * at the first; Q8-M2 the label 12 px again (helmet.html) → RED at the second.
 */
for (const v of [{ name: "1440", w: 1440, h: 900 }, { name: "390", w: 390, h: 844 }]) test(`a black belt's number is on the map's player from the start, the drawer never opened (${v.name}, Q8 a)`, async ({ page }) => {
  await page.setViewportSize({ width: v.w, height: v.h })
  const { j, number } = await bootRecord(page, 20)
  expect(await page.evaluate(() => (window as W).__neural.beltWorn().level), "premise: a black belt").toBe(20)
  // THE START: the first key (the harness deals no hand by itself; a real visit's first hand asks the same)
  await page.keyboard.press("Shift")
  await drawn(page)
  const tag = page.locator("[data-map-player] [data-belt-tag]")
  await expect(tag, "the number on the map's player, the drawer never opened").toHaveText(number, { timeout: 30_000 })
  await expect(tag, "on screen").toBeVisible()
  await expect(page.locator("[data-map-player] .ng-you-av"), "the avatar says it").toHaveAttribute("data-belt-number", number)
  expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "the drawer never opened").toBe(false)
  await expect(page.locator(".ng-drawer-head")).toBeHidden()
  await expect(page.locator("[data-map-player]"), "its name says the rating").toHaveAttribute("aria-label", `You, Black belt, rating ${number}: open the sidebar`)
  void j
})

test("a black belt's label is 11 px and its digits sit centred in it (Q8 a)", async ({ page }) => {
  const { j, number } = await bootRecord(page, 20)
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ngAcctChip .ng-you-av")).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
  await drawn(page)
  const fit = await page.locator(".ngAcctChip [data-belt-tag]").evaluate((tag: HTMLElement) => {
    const cs = getComputedStyle(tag), r = tag.getBoundingClientRect()
    const mark = document.createElement("span"); mark.style.cssText = "display:inline-block;width:0;height:0;vertical-align:baseline"
    tag.appendChild(mark); const base = mark.getBoundingClientRect().bottom; mark.remove()
    const ctx = document.createElement("canvas").getContext("2d")!
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    const m = ctx.measureText(tag.textContent || "")
    return { text: tag.textContent, left: tag.offsetLeft, top: tag.offsetTop, height: cs.height, line: cs.lineHeight, size: cs.fontSize,
      d: (base - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2) - (r.top + r.height / 2) }
  })
  expect([fit.text, fit.left, fit.top, fit.size, fit.line], "where the lab had it: 24, 38, 8.5 px on an 11 px line").toEqual([number, 24, 38, "8.5px", "11px"])
  // within half a pixel, read to 0.01 px: the baseline sits on the pixel grid, so in an odd-height box the best is a half pixel
  const off = Math.round(Math.abs(fit.d) * 100) / 100
  expect(off, `the digits' centre within 0.5 px of the label's (${Math.abs(fit.d).toFixed(3)} px ${fit.d < 0 ? "high" : "low"})`).toBeLessThanOrEqual(0.5)
  expect(fit.height, "the label is 11 px").toBe("11px")
})

/**
 * LAB PARITY AT 390x631 (v1.401.0, the phone's map player and rail against the lab on 3987, the owner's "medal" lab, read as a
 * client; the landing put aside on both pages by a tap on the bare map, BGCLOSE). What a player sees of the map's rail and of the
 * drawer's foot, as the lab computes it; at 1440x900 by mouse too, where the hover and the press show:
 *   - THE MAP'S PLAY (#26, #29): an outline glyph with no shadow under it (the lab's `.mxp-go`: filter none; the logo and the
 *     search keep theirs), lit rgba(255,255,255,.06) and white under the mouse, pressed to 0.95. Before: the map icons' drop
 *     shadow (0 1px 3px rgba(0,0,0,.7)), lit .07, no press.
 *   - THE MAP'S DISC (#11's `.mxp-av`): a 1 px dark ring and nothing round it; the foot's disc keeps its glow (#10's `.mxr7-av`:
 *     the ring and 0 0 3px 1px rgba(0,0,0,.3)). Before: the foot's glow on both.
 *   - THE MAP'S TAG, a black belt's number (#11's `.mxp-elo`, placed by #37): one soft shadow, 0 1px 3px rgba(0,0,0,.55); the
 *     foot's keeps #10's (0 1px 2px and a .5 px light hairline inside). Before: the foot's on both.
 *   - THE FOOT (#2's bottom block, under #10 and #12's two tiers): a band darkening downward, linear-gradient(180deg,
 *     rgba(15,17,30,.2), rgba(15,17,30,.6)) on no colour; while Master the game is open (#38) no band at all, the slab the
 *     card's own bottom. Before: a flat rgba(15,17,30,.35), the card open or not.
 * Each claim soft, so every one shows. Red first on the build before the fixes (served neural.css 0ecf1b0e, belt-art.js aad0472e),
 * at every claim above (5 by touch, 7 by mouse), the foot's own disc and tag green; green with the fixes (neural.css b0b0ac7a,
 * belt-art.js af9f7069). Each fix then taken out alone, built and served, red at its claim only, the source restored (cmp):
 * M1 the play's (neural.css 4a754a70) → "no shadow under the glyph", "under the mouse", "pressed"; M2 the disc's (neural.css
 * 80d0d80a) → "the map's disc"; M3 the tag's (belt-art.js 1f241ec9) → "the map's tag"; M4 the band (belt-art.js 4c8ce7bb) →
 * "the foot: a band"; M5 practising's none (belt-art.js 1c23290d) → "practising, the foot is no band".
 */
test.describe("LAB PARITY (v1.401.0): the map's rail and the drawer's foot wear the lab's computed values", () => {
  test.use({ hasTouch: true })
  const LOOK = {
    play: { filter: "none", transition: "opacity 0.2s, filter 0.15s, transform 0.15s" },
    playHover: { bg: "rgba(255, 255, 255, 0.06)", color: "rgb(255, 255, 255)", filter: "none" },
    playPressed: "matrix(0.95, 0, 0, 0.95, 0, 0)",
    mapDisc: "rgba(0, 0, 0, 0.32) 0px 0px 0px 1px",
    // a guest's disc is the quiet grey of v1.418.0; signed in it keeps the lab's glow (guest-foot.spec.ts claim 4 pins it:
    // "rgba(0, 0, 0, 0.32) 0px 0px 0px 1px, rgba(0, 0, 0, 0.3) 0px 0px 3px 1px")
    footDisc: "rgba(150, 170, 210, 0.2) 0px 0px 0px 1px inset",
    mapTag: "rgba(0, 0, 0, 0.55) 0px 1px 3px 0px",
    footTag: "rgba(0, 0, 0, 0.55) 0px 1px 2px 0px, rgba(255, 255, 255, 0.2) 0px 0px 0px 0.5px inset",
    foot: { bg: "rgba(0, 0, 0, 0)", image: "linear-gradient(rgba(15, 17, 30, 0.2), rgba(15, 17, 30, 0.6))" },
    footPractising: { bg: "rgba(0, 0, 0, 0)", image: "none" },
  }
  const style = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => {
    const c = getComputedStyle(e)
    return { filter: c.filter, transition: c.transition, bg: c.backgroundColor, image: c.backgroundImage, color: c.color, shadow: c.boxShadow, transform: c.transform }
  })
  for (const v of [{ name: "390x631, by touch", w: 390, h: 631, touch: true }, { name: "1440x900, by mouse", w: 1440, h: 900, touch: false }]) test(`${v.name}`, async ({ page }) => {
    await page.setViewportSize({ width: v.w, height: v.h })
    const { j, number } = await bootRecord(page, 20)
    await page.keyboard.press("Shift")   // the first key asks for the drawing (the harness deals no hand by itself)
    await drawn(page)
    await expect(page.locator("[data-map-player] [data-belt-tag]"), "premise: a black belt's number on the map's player").toHaveText(number, { timeout: 30_000 })
    await expect(page.locator("[data-map-player]"), "premise: the player holds the map's corner").toBeVisible()
    // THE MAP'S RAIL
    const play = await style(page, "[data-map-play]")
    expect.soft({ filter: play.filter, transition: play.transition }, "the map's play: no shadow under the glyph (the lab's #29)").toEqual(LOOK.play)
    expect.soft((await style(page, "[data-map-player] .ng-badge-av")).shadow, "the map's disc: a 1 px dark ring, no glow (the lab's #11)").toBe(LOOK.mapDisc)
    expect.soft((await style(page, "[data-map-player] [data-belt-tag]")).shadow, "the map's tag: one soft shadow (the lab's #11)").toBe(LOOK.mapTag)
    if (!v.touch) {
      const at = await page.locator("[data-map-play]").evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
      await page.mouse.move(at.x, at.y)
      await expect.poll(async () => (await style(page, "[data-map-play]")).color, { message: "premise: the mouse is over the play" }).toBe(LOOK.playHover.color)
      const lit = await style(page, "[data-map-play]")
      expect.soft({ bg: lit.bg, color: lit.color, filter: lit.filter }, "the map's play under the mouse: lit .06, white, still no shadow (the lab's #29)").toEqual(LOOK.playHover)
      await page.mouse.down()
      // the press eases in (the lab's transform .15s): read until it lands, or 2 s, then claimed
      const pressed = await expect.poll(async () => (await style(page, "[data-map-play]")).transform, { timeout: 2_000 }).toBe(LOOK.playPressed)
        .then(() => LOOK.playPressed, async () => (await style(page, "[data-map-play]")).transform)
      expect.soft(pressed, "the map's play pressed: 0.95 (the lab's #26)").toBe(LOOK.playPressed)
      await page.mouse.move(v.w / 2, v.h / 2)
      await page.mouse.up()
      expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: a press let go off the play opens nothing").toBe(false)
    }
    // THE DRAWER'S FOOT, opened from the map's player as a player opens it
    if (v.touch) await tap(page, "[data-map-player]", "the player on the map")
    else await j.clickByMouse("[data-map-player]", "the player on the map")
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._beltArt && !!(window as W).__neural.deckShown && !document.querySelector(".ng-drill")!.hasAttribute("data-foot-wait")),
      { message: "premise: the drawer shows, the belt's drawing in (the foot's tag)" }).toBe(true)
    expect.soft((await style(page, ".ngAcctChip .ng-badge-av")).shadow, "the foot's disc, a guest's (signed in: the lab's #10)").toBe(LOOK.footDisc)
    expect.soft((await style(page, ".ngAcctChip [data-belt-tag]")).shadow, "the foot's tag keeps its own (the lab's #10)").toBe(LOOK.footTag)
    const wrap = await style(page, ".ng-acctwrap")
    expect.soft({ bg: wrap.bg, image: wrap.image }, "the foot: a band darkening downward (the lab's #2 under #10, #12)").toEqual(LOOK.foot)
    // ...and while Master the game is open: the slab is the card's bottom, the foot no band (#38)
    if (v.touch) await tap(page, '[data-goal-slab] [data-b="due"]', "the goal slab")
    else await j.clickByMouse('[data-goal-slab] [data-b="due"]', "the goal slab")
    await expect(page.locator("[data-goal-slab]"), "premise: Master the game is open").toHaveAttribute("data-practicing", "")
    const open = await style(page, ".ng-acctwrap")
    expect.soft({ bg: open.bg, image: open.image }, "practising, the foot is no band: the slab is the card's own bottom (the lab's #38)").toEqual(LOOK.footPractising)
  })
})
