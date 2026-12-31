import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { stopQuestionScroll, watchQuestionScroll } from "../fixtures/question-geometry"

/**
 * FIVE MORE FAULTS OF THE ROLL AND THE PRACTICE CARD, found by pressing today's app (v1.416.3)
 *
 * G0. A press a moment too early never ends the roll. For up to 800 ms after a landing the new hand is held hidden while the
 *     article is laid out (`data-reader-pending`, app.src.jsx `_readerHold`). Hidden, it takes no press: the press went to the
 *     map behind it, where one press closes the page and files the roll. While the hand is held a press where the hand lies
 *     does nothing, judged at both ends of the press (`_mapWaits`). A drag pans, a pinch zooms, Esc closes, as ever.
 *     v1.430.1, ONE RULE WHILE THE CARDS COME: the hand's place takes no press, also while a landing still waits for its win chances and
 *     the table is empty (there it is the last hand's box: the next hand is laid in the same one); beside it the map does at once what
 *     it always does. Until then the held hand made the whole map deaf, and the empty table made none of it.
 * G1. Every answer of a question just taken up is on the screen, or, where the pane cannot hold the card, the card's top is at the
 *     pane's top. The card opened where its line stood, and only its first answer showed. The pane goes to the card in the press itself,
 *     so nothing moves afterwards (`_landReveal`). In every window since v1.435.0, when the question took its place under the video,
 *     mostly low in the window; until then a phone of 844 px and a computer opened the card in place.
 * G2. A second click on "Answer for Points" never loses the question. The button stands right of the open card at a computer's
 *     size, so the second click of a double click met the bare map, which closes the page. For as long as the answers are guarded
 *     after the take-up (`_landTapGuard`, 500 ms) a press on the map or on a place does nothing: the same `_mapWaits`.
 *     v1.427.0: nor does one on the card's own X, which stands under the link's left end where the article is late.
 *     v1.435.0: opened low in the window the card scrolls into view, and the article with it: what lies under the second click is then the
 *     article, and a link in it waits too (reader.src.js, its article's click listener). Opened further up the map is beside it, as it was.
 * G3 is in card-faults.spec.ts, beside the players it needs.
 * G4. The change that pops off a card's number is drawn over its own card. It hung left of the number, and the number stands at the
 *     card's left edge, so it lay over the card before, or was cut by the screen's edge. It rises from just above the number now.
 *
 * THE HOLD IS MADE LONG BY THE TEST, never by a wait: every article asked for after the first landing is kept back, and the clock
 * the hold counts with (`performance.now`) stands still from the moment the hand is held (`letGo` starts it again).
 *
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs, `fault2-*`), each red at its own claim:
 *   G0 hold-not-asked, at both sizes, and press-down-not-judged, lift-not-judged  → "the roll is still on, at its place and address"
 *      whole-map-waits (held), whole-map-waits-for-the-sum (waiting)              → "a press beside the hand… closes the page at once"
 *      empty-table-not-asked, at both sizes, and box-of-the-empty-row             → "a press while waiting: the roll is still on, …"
 *      old-box-kept, at both sizes (a hand's box outlives a turned phone)         → "after a resize the old box takes no press away …"
 *      finger-plays-the-hidden-card · enter-refused                               → "and no card was played by it" · "Enter on a card then plays it"
 *   G1 take-up-stays-put, take-up-by-the-700-line                                 → "each answer's four corners are on the screen"
 *      take-up-after-the-paint (the same scroll two frames late)                  → "the answers stand where they were first painted"
 *      high-card-from-its-end                                                     → "the card's top is at the pane's top"
 *      scrolls-with-all-in-view                                                   → covered-card.spec.ts, D-433 at 390x631
 *   G2 take-up-not-asked · hand-waits-too                                         → "the question is still open, …" · "the move is played"
 *      close-not-guarded                                                          → "the question is still open, …", the X
 *   G4 pop-left-of-its-number · pop-over-its-number                               → "stays inside its own card" · "does not cover the number"
 * NOT PINNED: a take-up at 641 to 1023 px wide, or on a phone on its side: nothing changed there, and nothing here says so.
 */

type W = any
const SIZES = [
  { name: "1440x900, mouse", width: 1440, height: 900, touch: false },
  { name: "390x631, touch", width: 390, height: 631, touch: true },
] as const
type At = { x: number; y: number }

const now = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, row = a.optionsRef.current as HTMLElement, cards = [...row.querySelectorAll("[data-tech]")] as HTMLElement[]
  return { held: row.hasAttribute("data-reader-pending"), cards: cards.length, shown: cards.filter((c) => getComputedStyle(c).visibility === "visible" && c.getClientRects().length > 0).length,
    roam: !!a._roam, address: location.pathname, stands: a.nodes[a.currentPos]?.id ?? null, states: (a.rollLog || []).length as number, played: !!a._played }
})
/** the press's two halves, by a real mouse or a real finger */
async function hand(page: Page, touch: boolean) {
  const cdp = touch ? await page.context().newCDPSession(page) : null
  return {
    down: async (at: At) => { if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] }); else { await page.mouse.move(at.x, at.y); await page.mouse.down() } },
    move: async (at: At) => { if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at] }); else await page.mouse.move(at.x, at.y) },
    up: async () => { if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); else await page.mouse.up() },
    pinch: async (a: At, b: At, to: [At, At]) => {
      const s = cdp || await page.context().newCDPSession(page), P = (p: At, id: number) => ({ ...p, id })
      await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [P(a, 1), P(b, 2)] })
      await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [P(to[0], 1), P(to[1], 2)] })
      await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    },
  }
}
/** the centre of the first card's box, and whether a press there reaches the map (the hand hidden) or the card */
const firstCard = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, c = a.optionsRef.current.querySelector("[data-tech]") as HTMLElement, t = c.querySelector(".ng-choice-title-button") || c, r = t.getBoundingClientRect()
  const at = { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }, e = document.elementFromPoint(at.x, at.y)
  return { ...at, map: a._onMap(e), card: !!e && c.contains(e), tech: c.getAttribute("data-tech") }
})
/** the next press's first half on the map itself: a finger near a control is given to the control by the browser, and a page still laying
 *  itself out can come under a mouse. A press that never reached the map would leave the roll alone whatever the rule says */
const onTheMap = async (page: Page, down: () => Promise<void>) => {
  await page.evaluate(() => { const w = window as W; w.__reached = null; document.addEventListener("pointerdown", (e) => { const t = e.target as Element; w.__reached = w.__neural.wrapRef.current.contains(t) && (w.__neural._onMap(t) || !t.closest("[data-reader],button,a")) || `not the map: ${t.outerHTML.slice(0, 90)} ${JSON.stringify(t.getBoundingClientRect())} at ${Math.round(e.clientX)}, ${Math.round(e.clientY)}` }, { once: true, capture: true }) })
  await down()
  expect(await page.evaluate(() => (window as W).__reached), "premise: the press reached the map").toBe(true)
}
type Box = { l: number; t: number; r: number; b: number }
/** where everything of the landing lies that the hold hides: the hand, the question, its buttons, the hand's cross */
const heldPlaces = (page: Page): Promise<Box[]> => page.evaluate(() => { const a = (window as W).__neural
  return [a.optionsRef.current, a._landEl, a._landStackEl, a._landNavEl, a._handCloseEl].filter(Boolean).map((x: Element) => x.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })) })
const boxOf = async (page: Page, part: "_landEl"): Promise<Box> => page.evaluate((part) => { const r = (window as W).__neural[part].getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }, part)
/** where the hand's row lies (with cards in it, or held hidden) */
const rowBox = (page: Page): Promise<Box> => page.evaluate(() => { const r = (window as W).__neural.optionsRef.current.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } })
/** a point of the bare map, 14 px clear of every node and of every control; `beside` some boxes, or `within` one: for a mouse 4 px clear and 16 below
 *  the box's top (an empty row is a strip of 16 px at the hand's top edge); for a `finger` 14 px clear all round, or the browser gives it to the control near it.
 *  A number on the map's edge is not bare map: a press there shows more map and closes nothing (one stood where the scrolled pane's test
 *  presses, and was never met while the patch's banner lay over it). `balls`: a point where a press would pick a place does as well */
const bare = (page: Page, o: { within?: Box; beside?: Box[]; finger?: boolean; balls?: boolean } = {}) => page.evaluate(({ within: I, beside: O, finger, balls }) => {
  const a = (window as W).__neural, was = a._hover, d = I && !finger ? 4 : 14, e = finger ? 10 : 0, ring = [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d], [e, e], [e, -e], [-e, e], [-e, -e]].slice(0, finger ? 9 : 5), q = I ? 5 : 13
  const lies = (x: number, y: number, b: Box, by: number) => x >= b.l - by && x <= b.r + by && y >= b.t - by && y <= b.b + by
  try {
    for (let y = I ? Math.ceil(I.t) + (finger ? 6 : 16) : 46; y < (I ? I.b - 6 : innerHeight - 30); y += q) for (let x = innerWidth - 24; x >= 20; x -= q)
      if ((!I || lies(x, y, I, -5)) && (O || []).every((b) => !lies(x, y, b, 6)) && ring.every(([dx, dy]) => { a._hover = null; const number = a._updateHover({ type: "pointerup", clientX: x + dx, clientY: y + dy }); return a._onMap(document.elementFromPoint(x + dx, y + dy)) && !number && (balls || !a._hover || a._hover.idx < 0) })) return { x, y }
    return null
  } finally { a._hover = was }
}, o)
/** a point of the map where a press picks a place; `beside` some boxes, or `within` one (there with 16 px of map around it: the browser gives a
 *  finger nearer than that to a control the control) */
const placeOn = (page: Page, other = false, beside?: Box[], within?: Box) => page.evaluate(({ other, O, I }) => {
  const a = (window as W).__neural, r = a.canvas.getBoundingClientRect(), k = a.W / a.cam.vw, ly = a._LY || ((n: W) => n.y), was = a._hover
  try {
    for (const n of a.nodes) {
      const x = r.left + (n.x - a.cam.cx) * k + a.W / 2, y = r.top + (ly(n) - a.cam.cy) * k + a.H / 2
      if (x < 14 || y < 46 || x > innerWidth - 14 || y > innerHeight - 14 || !a._onMap(document.elementFromPoint(x, y))) continue
      if (I && !(x >= I.l + 6 && x <= I.r - 6 && y >= I.t + 16 && y <= I.b - 6 && [[16, 0], [-16, 0], [0, 16], [0, -16]].every(([dx, dy]) => a._onMap(document.elementFromPoint(x + dx, y + dy))))) continue
      if ((O || []).some((b) => x >= b.l - 6 && x <= b.r + 6 && y >= b.t - 6 && y <= b.b + 6)) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      const i = a._hover ? a._hover.idx : -1
      if (i >= 0 && !(other && (i === a.currentPos || i === a.nodes[a.currentPos]?.pi))) return { x, y }   // `other`: not the place stood on, nor its other half
    }
    return null
  } finally { a._hover = was }
}, { other, O: beside, I: within })
/** from here on every article is kept back, and the hold's clock stops when a hand is held; the returned call lets both go */
async function holdNext(page: Page) {
  let free!: () => void
  const gate = new Promise<void>((r) => { free = r })
  await page.route((u) => /^\/(Positions|Transitions|Submissions)\/.+\/(Top|Bottom|Attacker|Defender)$/.test(u.pathname), async (route) => {
    if (route.request().resourceType() === "fetch") await gate
    await route.continue().catch(() => {})
  })
  await page.evaluate(() => {
    const w = window as W, row = w.__neural.optionsRef.current as HTMLElement, real = performance.now.bind(performance)
    let at: number | null = null, skip = 0
    performance.now = () => (at == null ? real() - skip : at)
    const mo = new MutationObserver(() => { if (at == null && row.hasAttribute("data-reader-pending")) at = real() - skip })
    mo.observe(row, { attributes: true, attributeFilter: ["data-reader-pending"] })
    w.__letGo = () => { mo.disconnect(); if (at != null) { skip = real() - at; at = null } }
  })
  return async () => { free(); await page.evaluate(() => (window as W).__letGo()) }
}
/** pumped until the hand is held (true) or shown (false), with cards in it. The steps toward a held hand are long (a loaded machine
 *  spent 20 s of its own on 3 s of the game's at 50 ms each): none can step over the hold, whose clock stands once it begins */
async function until(page: Page, j: W, held: boolean, what: string) {
  await expect.poll(async () => { await j.advance(held ? 300 : 16); const s = await now(page); return s.cards > 0 && s.held === held && (held || s.shown > 0) }, { message: what, timeout: 45_000, intervals: [20] }).toBe(true)
}
/** a transition onto another position is played from the hand on the table */
async function moveOn(page: Page, j: W) {
  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
  const move = await page.evaluate(() => { const a = (window as W).__neural
    const lands = (o: W) => { try { return a._tableLanding(a._actOf(o), a.playerRole, o.idx, a.currentPos) } catch { return -1 } }
    return (a._optList || []).filter((o: W) => a.nodes[o.idx].ty === "transitions" && lands(o) !== a.currentPos && a.nodes[lands(o)]?.ty === "positions").map((o: W) => a.nodes[o.idx].t as string).sort()[0] })
  expect(move, "premise: a transition onto another position is dealt").toBeTruthy()
  await j.pick(move)
}
/** a roll under way at Mount, a transition onto a position played, and the next hand dealt and held; `during` runs while the move is in
 *  flight, and is given where the last hand lay; `first` runs before all that */
async function heldAfterMove(page: Page, during?: (last: Box) => Promise<void>, first?: (j: W) => Promise<void>) {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown"); await j.readerLayoutSettled()
  if (first) await first(j)
  const letGo = await holdNext(page), was = await now(page), last = await rowBox(page)
  await moveOn(page, j)
  if (during) await during(last)
  await until(page, j, true, "premise: the next hand is dealt, and held")
  const s = await now(page)
  expect([s.stands !== was.stands, s.roam, s.played, s.shown], "premise: a new place, the roll under way, no card on the screen").toEqual([true, false, true, 0])
  return { j, letGo, s }
}
/** the sum is never ready, and the bound of a landing's wait (1.5 s of the real clock, or longer: `_waitForOdds`) never comes, until
 *  `__sum` gives both back */
const holdSum = (page: Page) => page.evaluate(() => { const w = window as W, a = w.__neural, { ready, finish } = a._odds, timer = w.setTimeout, wait = a._waitForOdds
  a._odds.ready = a._odds.finish = () => false; w.__bounds = 0
  a._waitForOdds = (...x: unknown[]) => {
    w.setTimeout = (fn: () => void, ms?: number, ...more: unknown[]) => (ms! >= 1500 ? (w.__bounds++, 0) : timer(fn, ms, ...more))
    try { return wait.apply(a, x) } finally { w.setTimeout = timer } }
  w.__sum = () => { Object.assign(a._odds, { ready, finish }); delete a._waitForOdds; a._oddsLanding?.() } })
const waits = async (page: Page, j: W) => {
  await expect.poll(async () => { await j.advance(300); return page.evaluate(() => !!(window as W).__neural._oddsLanding) }, { message: "premise: the landing waits for its win chances", timeout: 45_000, intervals: [20] }).toBe(true)
  expect(await page.evaluate(() => (window as W).__bounds), "premise: the wait's own bound is held back too").toBe(1)
}
/** a roll under way at Mount, a transition onto a position played, and the landing waiting for its win chances: no card on the table.
 *  `last` is where the last hand lay; `letGo` gives the sum back, and the hand is dealt */
async function waitingAfterMove(page: Page, first?: (j: W) => Promise<void>) {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown"); await j.readerLayoutSettled()
  // the harness visitor's patch, announced at whatever comes next, lay over the map where the press went (one red in a full run)
  await j.dismissReward("a patch over the map")
  if (first) await first(j)
  const was = await now(page), last = await rowBox(page)
  await holdSum(page); await moveOn(page, j); await waits(page, j)
  const s = await now(page)
  expect([s.stands !== was.stands, s.roam, s.played, s.cards], "premise: a new place, the roll under way, no card on the table").toEqual([true, false, true, 0])
  return { j, s, last, letGo: () => page.evaluate(() => (window as W).__sum()) }
}
/** the roll goes on: the same place and address, and the hand arrives */
async function goesOn(page: Page, j: W, was: Awaited<ReturnType<typeof now>>, letGo: () => Promise<void>, what: string) {
  await j.advance(300)
  const s = await now(page)
  expect([s.roam, s.address, s.stands, s.states, s.cards], `${what}: the roll is still on, at its place and address`).toEqual([false, was.address, was.stands, was.states, was.cards])
  await letGo(); await until(page, j, false, `${what}: the hand arrives`)
  expect([(await now(page)).roam, (await now(page)).address], `${what}: and the roll with it`).toEqual([false, was.address])
  await j.handTakesPress()
}

for (const size of SIZES) test.describe(`G0, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch })

  test("a press on the first card's place while the hand is held: the roll goes on, and after the hold the same press plays the card", async ({ page }) => {
    const { j, letGo, s } = await heldAfterMove(page), h = await hand(page, size.touch), at = await firstCard(page)
    expect(at.map, "premise: the press reaches the map behind the hidden card").toBe(true)
    await h.down(at); await h.up()
    await goesOn(page, j, s, letGo, "a press while held")
    await j.readerLayoutSettled()
    const card = await firstCard(page)
    expect(card.card, "premise: the card is under the press now").toBe(true)
    const beats = await page.evaluate(() => (window as W).__neural.beats.length)
    await h.down(card); await h.up(); await j.advance(300)
    expect(await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats), "control: after the hold the same press plays the card").toBe(1)
  })

  test("a press begun while the hand is held and ended after it does nothing either; the next press on the bare map closes the page, as ever", async ({ page }) => {
    const { j, letGo, s } = await heldAfterMove(page), h = await hand(page, size.touch), at = await firstCard(page)
    expect(at.map, "premise: the press reaches the map behind the hidden card").toBe(true)
    await j.handTakesPress()   // the hand is held for longer than its first 0.4 s, in which no press counts anyway (`_handNew`)
    await h.down(at)
    await letGo(); await until(page, j, false, "premise: the hand arrives under the press")
    const beats = await page.evaluate(() => (window as W).__neural.beats.length)
    await h.up(); await j.advance(300)
    const e = await now(page)
    expect([e.roam, e.address, e.stands], "the roll is still on, at its place and address").toEqual([false, s.address, s.stands])
    // a finger's lift makes the browser click whatever is under it NOW: the card nobody could see when it went down
    expect([e.cards, await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats)], "and no card was played by it").toEqual([s.cards, 0])
    const b = await bare(page); expect(b, "premise: a bare point of the map").not.toBeNull()
    await h.down(b!); await h.up(); await j.advance(300)
    const c = await now(page)
    expect([c.roam, c.address, c.cards], "control: a press on the bare map after the hold closes the page").toEqual([true, "/", 0])
  })

  test("a press begun before the hand is dealt and ended while it is held, on the hand's place, does nothing", async ({ page }) => {
    const h = await hand(page, size.touch)
    let at: At | null = null
    const { j, letGo, s } = await heldAfterMove(page, async (last) => { 
      // for a mouse well inside it: along the hand's edges stand the numbers of the map's edge line, and a press on one shows more map and ends nothing
      at = await bare(page, size.touch ? { within: last, finger: true } : { within: { l: last.l + 40, t: last.t + 40, r: last.r - 40, b: last.b - 40 } }); expect(at, "premise: a bare point of the map where the hand lies").not.toBeNull(); await onTheMap(page, () => h.down(at!)) })
    await h.up()
    await goesOn(page, j, s, letGo, "a press that ends while held")
  })

  test("while the hand is held a drag still pans and a pinch still zooms, and neither ends the roll", async ({ page }) => {
    const { j, letGo, s } = await heldAfterMove(page), h = await hand(page, size.touch), at = await firstCard(page)
    const cam = () => page.evaluate(() => { const c = (window as W).__neural.cam; return { cx: c.cx, vw: c.vw } })
    const c0 = await cam()
    await h.down(at); await h.move({ x: at.x - 40, y: at.y }); await h.move({ x: at.x - 80, y: at.y }); await h.up()
    const c1 = await cam()
    expect(c1.cx, "the drag moved the map").toBeGreaterThan(c0.cx + c0.vw * 0.03)
    if (size.touch) {
      const y = at.y
      await h.pinch({ x: 150, y }, { x: 230, y }, [{ x: 90, y }, { x: 290, y }])
      expect((await cam()).vw, "the pinch zoomed the map").toBeLessThan(c1.vw * 0.8)
    }
    await goesOn(page, j, s, letGo, "a drag while held")
    // the click refused after a held press is a pointer's: a key's plays the card
    const beats = await page.evaluate(() => { const a = (window as W).__neural; a.optionsRef.current.querySelector("button.ng-choice-execute").focus({ preventScroll: true }); return document.activeElement?.matches("button.ng-choice-execute") ? a.beats.length as number : -1 })
    expect(beats, "premise: a card has the keyboard").toBeGreaterThan(-1)
    await page.keyboard.press("Enter"); await j.advance(300)
    expect(await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats), "Enter on a card then plays it").toBe(1)
  })

  test("browsing: a place pressed beside another place's held hand and question opens at once", async ({ page }) => {
    const j = journey(page), h = await hand(page, size.touch)
    await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown")
    await page.keyboard.press("Escape"); await j.advance(3000)
    const letGo = await holdNext(page), first = await placeOn(page)
    expect(first, "premise: a place on the map").not.toBeNull()
    await h.down(first!); await h.up()
    await until(page, j, true, "premise: the place is staged, its hand held")
    const s = await now(page), other = await placeOn(page, true, await heldPlaces(page))
    expect([s.roam, s.played], "premise: a place being read, no move played").toEqual([false, false])
    expect(other, "premise: another place on the map, beside the hand and the question").not.toBeNull()
    await h.down(other!); await h.up(); await j.advance(300)
    const e = await now(page)
    expect([e.address !== s.address, e.address !== "/", e.stands !== s.stands], "the place pressed beside the held hand opens at once").toEqual([true, true, true])
    await letGo(); await until(page, j, false, "its hand arrives")
    expect([(await now(page)).address, (await now(page)).stands], "and it is the one that stays").toEqual([e.address, e.stands])
  })

  // at a computer's size: on a phone a Principle's page leaves no place on the map to press
  if (!size.touch) test("a Principle opened while the hand is held: its layout never lifts the hold's mark, and the map takes a press all the same", async ({ page }) => {
    const { j, letGo } = await heldAfterMove(page), h = await hand(page, size.touch)
    const ref = await page.evaluate(() => { const a = (window as W).__neural; a._readArticle("/Principles/Alignment", true, true); return a.optionsRef.current.hasAttribute("data-reader-pending") })
    expect(ref, "premise: the hold's mark was on the hand").toBe(true)
    await letGo()
    await expect.poll(async () => { await j.advance(50); return page.evaluate(() => { const a = (window as W).__neural; return [a._reader?.path, a._reader?.root.dataset.readerReady, a._roam] }) }, { message: "premise: the Principle is open, no roll", timeout: 15_000 }).toEqual(["/Principles/Alignment", "true", true])
    await page.evaluate(() => (window as W).__neural._reader.layoutNow())   // the layout the hold's own timer asks for
    const left = await page.evaluate(() => { const r = (window as W).__neural.optionsRef.current; return [r.hasAttribute("data-reader-pending"), r.querySelectorAll("[data-tech]").length] })
    expect(left, "premise: the mark is still on the row, with no card in it").toEqual([true, 0])
    // the whole map, at rest: the page's own framing leaves no place in the part of the map it does not cover
    await page.evaluate(() => (window as W).__neural._pullBack()); await j.advance(4000)
    // ...pressed where the empty row still lies with its mark, a strip across the map: no card lies hidden there
    const strip = await rowBox(page), node = await placeOn(page, false, undefined, { ...strip, t: strip.t - 4, b: strip.b + 4 })
    expect(node, "premise: a place on the map, on the row's strip").not.toBeNull()
    expect([node!.y > strip.t, node!.y < strip.b], "premise: inside the strip").toEqual([true, true])
    await h.down(node!); await h.up(); await j.advance(300)
    expect((await now(page)).address, "a press on a place opens it").toMatch(/^\/(Positions|Transitions|Submissions)\//)
  })

  test("Esc while the hand is held still closes the page, and the map then takes a press at once", async ({ page }) => {
    const { j } = await heldAfterMove(page), h = await hand(page, size.touch)
    await page.keyboard.press("Escape"); await j.advance(1500)
    const s = await now(page)
    expect([s.roam, s.address, s.cards], "Esc closes the page").toEqual([true, "/", 0])
    // the article is still kept back and the hold's clock still stands: nothing but the hand's own going can free the map
    const node = await placeOn(page)
    expect(node, "premise: a place on the map").not.toBeNull()
    await h.down(node!); await h.up(); await j.advance(300)
    const t = await now(page)
    expect([t.roam, t.address !== "/"], "a press on a place opens it").toEqual([false, true])
  })
})

for (const size of [{ name: "1280x800, mouse", width: 1280, height: 800, touch: false }, SIZES[1]]) test.describe(`G0, while the cards come, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch })

  test("a press beside the hand and the question while they are held closes the page at once, and nothing of it comes back", async ({ page }) => {
    const { j, letGo } = await heldAfterMove(page), h = await hand(page, size.touch), at = await bare(page, { beside: await heldPlaces(page) })
    expect(at, "premise: a bare point of the map beside the hand and the question").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up(); await j.advance(300)
    const s = await now(page)
    expect([s.roam, s.address, s.cards], "a press beside the hand closes the page at once").toEqual([true, "/", 0])
    await letGo(); await j.advance(2500)
    const e = await now(page)
    expect([e.roam, e.address, e.cards], "and it stays closed when the hold would have ended").toEqual([true, "/", 0])
  })

  test(`the question is held with the hand: a press where it will lie does nothing, and the question comes there (${size.touch ? "closed" : "open"})`, async ({ page }) => {
    const h = await hand(page, size.touch)
    // on a phone the closed question's line stands under the hand; on a computer the open card does, to answer with the mouse already there
    const { j, letGo, s } = await heldAfterMove(page, undefined, size.touch ? undefined : async (j) => { await j.clickByMouse("[data-land-ask-go]", "Answer for Points"); await j.advance(600) })
    // (`balls` since v1.439.0: a place is framed farther out, with its own moves. Of the held question 46 px look out over the window's foot at 1280x800, and every point of the
    // map there has a ball in a press's reach now, 28 px. It asks the same and more: a press let through there would open that place)
    const place = await boxOf(page, "_landEl"), at = await bare(page, { within: place, beside: [await rowBox(page)], finger: size.touch, balls: true })
    expect(at, "premise: the map lies under the held question, beside the hand").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up()
    await goesOn(page, j, s, letGo, "a press on the held question's place")
    await j.readerLayoutSettled()
    expect(await page.evaluate((at) => (window as W).__neural._landEl.contains(document.elementFromPoint(at.x, at.y)), at!), "the question stands where the press was").toBe(true)
  })

  // (at a computer's size: on a phone the article then covers that place whole)
  if (!size.touch) test("the hand put away with its cross: while the next landing waits no hand is coming, and the map takes a press where the last one lay", async ({ page }) => {
    const j = journey(page), h = await hand(page, size.touch)
    await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown"); await j.readerLayoutSettled()
    // a second place, so that the first hand's place is kept from its clearing
    const to = (t: string) => page.evaluate((t) => { const a = (window as W).__neural; a.rollFromPosition(a.nodes.findIndex((n: W) => n.t === t), false, "top") }, t)
    await to("Side Control Top"); await expect.poll(async () => { await j.advance(200); return page.evaluate(() => { const a = (window as W).__neural; return [a.nodes[a.currentPos].t, !!a._optionCards?.length] }) }, { message: "premise: the second place's hand" }).toEqual(["Side Control Top", true])
    await until(page, j, false, "premise: the second hand is shown"); await j.readerLayoutSettled()
    expect(await page.evaluate(() => !!(window as W).__neural._handBox), "premise: a hand's place is kept").toBe(true)
    const last = await rowBox(page)
    await page.evaluate(() => (window as W).__neural._handCloseEl.click())
    expect(await page.evaluate(() => (window as W).__neural._handShown()), "premise: the hand is put away").toBe(false)
    await holdSum(page)
    await to("Half Guard Top"); await waits(page, j)
    const at = await bare(page, { within: last }); expect(at, "premise: the map lies under a part of that place").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up(); await j.advance(300)
    const s = await now(page)
    expect([s.roam, s.address], "with the hand put away the press closes the page").toEqual([true, "/"])
  })

  test("the choices of a finish could not load: Retry takes a press, and the hand comes", async ({ page }) => {
    const j = journey(page), h = await hand(page, size.touch); let down = true, asked = 0
    await j.boot("/Submissions/Triangle-Choke/from-Triangle-Control/Defender", { beforeNavigate: async () => { await page.route(/submission-details\//, (route) => { asked++; return down ? route.fulfill({ status: 503, body: "" }) : route.fallback() }) } })
    const retry = page.locator("[data-retry-choices]")
    await expect.poll(async () => { await j.advance(200); return retry.isVisible() }, { message: "premise: the choices could not load", timeout: 30_000 }).toBe(true)
    await j.advance(1500); await j.readerLayoutSettled()
    down = false; const before = asked, b = (await retry.boundingBox())!, at = { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    expect(await page.evaluate((at) => document.elementFromPoint(at.x, at.y)?.matches("[data-retry-choices]"), at), "premise: Retry is under the press").toBe(true)
    await h.down(at); await h.up()
    await expect.poll(() => asked, { message: "Retry takes the press: the choices are asked for again" }).toBeGreaterThan(before)
    await until(page, j, false, "and the hand comes")
  })

  // (at a computer's size: on a phone the article then covers that place whole)
  if (!size.touch) test("beside choices that could not load the map takes a press where the last hand lay", async ({ page }) => {
    const j = journey(page), h = await hand(page, size.touch)
    await j.boot("/", { beforeNavigate: async () => { await page.route(/submission-details\//, (route) => route.fulfill({ status: 503, body: "" })) } })
    await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown"); await j.readerLayoutSettled()
    const last = await rowBox(page)
    await page.evaluate(() => { const a = (window as W).__neural; a.rollFromPosition(a.nodes.findIndex((n: W) => n.id === "Submissions/Triangle-Choke/from-Triangle-Control/Defender"), false) })
    await expect.poll(async () => { await j.advance(200); return page.locator("[data-retry-choices]").isVisible() }, { message: "premise: the choices could not load", timeout: 30_000 }).toBe(true)
    await j.advance(1500); await j.readerLayoutSettled()
    const at = await bare(page, { within: last }); expect(at, "premise: the map lies under a part of the last hand's place").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up(); await j.advance(300)
    const s = await now(page)
    expect([s.roam, s.address], "no hand comes by itself, and the press closes the page").toEqual([true, "/"])
  })

  test("the landing still waits for its win chances, the table empty: a press where the hand will lie does nothing, and the hand comes there", async ({ page }) => {
    const { j, letGo, s, last } = await waitingAfterMove(page), h = await hand(page, size.touch), at = await bare(page, { within: last, beside: size.touch ? [] : [await rowBox(page)], finger: size.touch })   // (on a phone the empty row spans the page: nothing lies beside it)
    expect(at, "premise: the map lies under a part of the hand's place, on a computer beside what the empty row takes of it").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up()
    let e = await now(page)
    expect([e.roam, e.address, e.stands, e.states], "a press while waiting: the roll is still on, at its place and address").toEqual([false, s.address, s.stands, s.states])
    await letGo(); await until(page, j, false, "the hand arrives"); await j.readerLayoutSettled()
    e = await now(page)
    expect([e.roam, e.stands], "and the roll with it").toEqual([false, s.stands])
    const row = await rowBox(page)
    expect([row.l, row.t, row.r, row.b].map(Math.round), "the hand lies where the last one lay").toEqual([last.l, last.t, last.r, last.b].map(Math.round))
  })

  // (on a phone alone the open question is lower than the screen, so that taking it up scrolls the pane)
  if (size.touch) test("the landing still waits for its win chances, the pane was scrolled to an open question: the next hand comes lower than the last one stood, and above it the map takes a press", async ({ page }) => {
    const h = await hand(page, true)
    const { j, last } = await waitingAfterMove(page, async (j) => { await j.clickByMouse("[data-land-ask-go]", "Answer for Points"); await j.advance(600) })
    // the article of the new place is laid out while this waits, and came under the press (2 of 40)
    await j.readerLayoutSettled()
    // the question's own guard against a double click (0.5 s of the real clock) is over, as it is for any player by a verdict; the steps of the
    // app's clock are quicker than that on a fast machine (1 of 1 red there since the hand comes with the verdict, v1.433.0)
    await expect.poll(() => page.evaluate(() => (window as W).__neural._landTapGuard("land")), { message: "premise: the question's own guard is over" }).toBe(false)
    const up = await page.evaluate(() => (window as W).__neural._reader.root.scrollTop), next = last.t + up
    expect(up, "premise: the pane is scrolled while it waits").toBeGreaterThan(40)
    // the pane stays scrolled while it waits, so some 20 px of the last hand's old place are left to the map, above the article
    // (moved up or down a little until one of its bare points lies there)
    const old = { ...last, t: last.t - 5, b: Math.min(last.b, next) - 8 }
    let at = await bare(page, { within: old, finger: true })
    for (let i = 0; !at && i < 20; i++) { await page.evaluate(() => { const c = (window as W).__neural.cam; c.cy += 12 * c.vw / innerWidth }); at = await bare(page, { within: old, finger: true }) }
    expect(at, "premise: the map lies where the last hand stood on the scrolled pane").not.toBeNull()
    expect([at!.y > last.t, at!.y < next], "premise: on the last hand's old place, above the next one's").toEqual([true, true])
    await onTheMap(page, () => h.down(at!)); await h.up(); await j.advance(300)
    const s = await now(page)
    expect([s.roam, s.address], "above the next hand's place the map takes the press, and the page closes").toEqual([true, "/"])
  })

  test("the landing still waits for its win chances: a press beside the hand's place closes the page at once, and no hand comes after it", async ({ page }) => {
    const { j, letGo, last } = await waitingAfterMove(page), h = await hand(page, size.touch), at = await bare(page, { beside: [last] })
    expect(at, "premise: a bare point of the map beside the hand's place").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up(); await j.advance(300)
    const s = await now(page)
    expect([s.roam, s.address, s.cards], "a press beside the hand's place closes the page at once").toEqual([true, "/", 0])
    await letGo(); await j.advance(2500)
    const e = await now(page)
    expect([e.roam, e.address, e.cards], "and no hand is laid down on the closed page").toEqual([true, "/", 0])
  })

  test("the landing waits, and the window has changed its size: the last hand's box is no place of a hand any more, the map takes a press there", async ({ page }) => {
    // a window made smaller; on a phone one made taller, as when a split screen ends: the row goes down with the window's foot, and the map comes down
    // over a part of the old box. (WAS a tall phone turned on its side: the row stood high enough to be on the turned screen; it no longer does.)
    const { j, last } = await waitingAfterMove(page), h = await hand(page, size.touch)
    await page.setViewportSize(size.touch ? { width: 390, height: 844 } : { width: size.width - 160, height: size.height - 90 }); await j.advance(600)
    const was = await now(page); expect([was.cards, was.roam], "premise: it still waits").toEqual([0, false])
    // the bare map, which closes the page, or, where that strip of map is full of them, a place, which opens
    const at = await bare(page, { within: last, finger: size.touch }) ?? await placeOn(page, true, undefined, last)
    expect(at, "premise: the map lies under a part of the old box").not.toBeNull()
    await onTheMap(page, () => h.down(at!)); await h.up(); await j.advance(300)
    const s = await now(page)
    expect(s.roam || s.stands !== was.stands, "after a resize the old box takes no press away from the map").toBe(true)
  })
})

/** every article asked for from here on is kept back (a first landing asks for it by a preload, v1.422.0) until `free` */
async function keepArticles(page: Page) {
  let free!: () => void; const gate = new Promise<void>((r) => { free = r }), held = { kept: 0, free: () => free() }
  await page.route((u) => /^\/(Positions|Transitions|Submissions)\/.+\/(Top|Bottom|Attacker|Defender)$/.test(u.pathname), async (route) => {
    if (route.request().resourceType() !== "document") { held.kept++; await gate }
    await route.continue().catch(() => {})
  })
  return held
}

test.describe("G2, 1440x900, mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  const question = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, el = a._landEl
    return { open: !!el && el.isConnected && !el.hasAttribute("data-land-ask") && getComputedStyle(el).visibility === "visible" && el.getClientRects().length > 0, hidden: a._landHidden(true), roam: !!a._roam, address: location.pathname, stands: a.nodes[a.currentPos]?.id ?? null } })
  /** a fresh guest's landing, its question asking; the page's clock stands still from here, moved by `to(ms)`. `up`: the player has
   *  scrolled the line to the middle of the window, where the card opens in place and the map lies beside it, under the end of a longer line */
  async function asking(page: Page, up = false) {
    const j = journey(page)
    await j.boot("/"); await j.land(up ? "Side Control Top" : "Mount Top"); await until(page, j, false, "premise: the hand is shown"); await j.readerLayoutSettled()
    if (up) {
      await expect.poll(async () => { await j.advance(200); return page.evaluate(() => (window as W).__neural._reader.articleEl.querySelectorAll(".ng-section-card").length) }, { message: "premise: the article is there, under the question", timeout: 15_000 }).toBeGreaterThan(2)
      await j.readerLayoutSettled(); await j.scrollTo("[data-land-ask-go]", { air: 400, what: "Answer for Points" })
    }
    const go = await page.evaluate(() => { const b = document.querySelector("[data-land-ask-go]") as HTMLElement, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, hit: b.contains(document.elementFromPoint(x, y)) } })
    expect(go.hit, "premise: Answer for Points is under the press").toBe(true)
    await page.evaluate(() => { const t = performance.now(); let d = 0; performance.now = () => t + d; (window as W).__to = (ms: number) => { d = ms } })
    return { j, go, to: (ms: number) => page.evaluate((ms) => (window as W).__to(ms), ms) }
  }
  const onMap = (page: Page, at: At) => page.evaluate((at) => (window as W).__neural._onMap(document.elementFromPoint(at.x, at.y)), at)

  test("a double click on Answer for Points, 120 ms apart: the question is open, and nothing of the map opened", async ({ page }) => {
    const { j, go, to } = await asking(page, true), was = await question(page)
    await page.mouse.click(go.x, go.y)
    expect(await question(page), "premise: the first click opened the question").toMatchObject({ open: true })
    await expect.poll(() => onMap(page, go), { message: "premise: the map is under the second click" }).toBe(true)   // (the clock stands: the guard cannot run out here)
    await to(120)
    await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 }); await j.advance(300)
    expect(await question(page), "the question is still open, the page and the address as they were").toEqual({ open: true, hidden: false, roam: false, address: was.address, stands: was.stands })
    await to(501); const b = await bare(page); expect(b, "premise: a bare point of the map").not.toBeNull()
    await page.mouse.click(b!.x, b!.y); await j.advance(300)
    expect(await question(page), "control: a click on the bare map after the guard closes the page, as today").toMatchObject({ open: false, roam: true, address: "/" })
  })

  test("a double click with the article beside the card: a link of the article under the second click leaves the question open, and leads on after the guard", async ({ page }) => {
    const { j, go, to } = await asking(page), was = await question(page)
    await page.mouse.click(go.x, go.y)
    expect(await question(page), "premise: the first click opened the question").toMatchObject({ open: true })
    // which words lie under the click is the page's: a link to another place is put there, over the article's own text
    const at = await page.evaluate(({ x, y }) => {
      const a = (window as W).__neural, art = a._reader.articleEl as HTMLElement, c = a._landEl.getBoundingClientRect(), l = document.createElement("a")
      l.href = "/Positions/Back-Control/Top"; l.textContent = "Back Control"; l.id = "zz-link"
      const b = art.getBoundingClientRect(), px = Math.max(x, c.right + 40); l.style.cssText = `position:absolute;left:${px - 30 - b.left}px;top:${y - 12 - b.top}px;width:60px;height:24px;z-index:5`
      if (getComputedStyle(art).position === "static") art.style.position = "relative"
      art.append(l); const e = document.elementFromPoint(px, y); return { x: px, y, hit: e === l }
    }, go)
    expect(at.hit, "premise: a link of the article is under the second click").toBe(true)
    await to(120); await page.mouse.click(at.x, at.y); await j.advance(300)
    expect(await question(page), "the question is still open, the page and the address as they were").toEqual({ open: true, hidden: false, roam: false, address: was.address, stands: was.stands })
    await to(501); await page.mouse.click(at.x, at.y)
    await expect.poll(async () => (await question(page)).address, { message: "control: after the guard the link leads on, as ever" }).toContain("Back-Control")
  })

  test("the card's own X waits as the map does: the second click of a double click on it leaves the question open, a click after the guard folds it", async ({ page }) => {
    const { j, go, to } = await asking(page), was = await question(page)
    await page.mouse.click(go.x, go.y)
    expect(await question(page), "premise: the first click opened the question").toMatchObject({ open: true })
    // where the card stands in the page's own column (a late article) its X is under the link's left end: the second click is put on the X
    const x = await page.evaluate(() => { const b = document.querySelector("[data-land-close]")!, r = b.getBoundingClientRect(), at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; return { ...at, hit: b.contains(document.elementFromPoint(at.x, at.y)) } })
    expect(x.hit, "premise: the card's X is under the second click").toBe(true)
    await to(120); await page.mouse.click(x.x, x.y); await j.advance(300)
    expect(await question(page), "the question is still open, the page and the address as they were").toEqual({ open: true, hidden: false, roam: false, address: was.address, stands: was.stands })
    await to(501); await page.mouse.click(x.x, x.y); await j.advance(300)
    expect(await question(page), "control: after the guard the X folds the question, as ever").toMatchObject({ open: false, roam: false })
  })

  test("only the map waits: a move pressed in the hand 120 ms after the take-up plays, as ever", async ({ page }) => {
    const { j, go, to } = await asking(page)
    await page.mouse.click(go.x, go.y); await to(120)
    const card = await firstCard(page), beats = await page.evaluate(() => (window as W).__neural.beats.length)
    expect(card.card, "premise: the card is under the press").toBe(true)
    await page.mouse.click(card.x, card.y); await j.advance(300)
    expect(await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats), "the move is played").toBe(1)
  })

  test("a press begun inside the guard and ended after it does nothing either", async ({ page }) => {
    const { j, go, to } = await asking(page, true), was = await question(page)
    await page.mouse.click(go.x, go.y)
    await expect.poll(() => onMap(page, go), { message: "premise: the map is under the second press" }).toBe(true)
    await to(450); await page.mouse.down(); await to(550); await page.mouse.up(); await j.advance(300)
    expect(await question(page), "the question is still open, the page and the address as they were").toEqual({ open: true, hidden: false, roam: false, address: was.address, stands: was.stands })
  })
})

for (const size of SIZES) test.describe(`G4, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch })

  /** every pop frozen as it mounts and seeked through its flight; `rests`: also where it stands with no animation at all */
  const watch = (page: Page) => page.evaluate(() => {
    const w = window as W, box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
    w.__box = box; w.__pops = []
    new MutationObserver((rs) => { for (const r of rs) for (const n of Array.from(r.addedNodes)) {
      if (!(n instanceof HTMLElement) || !n.matches(".ng-hitpop")) continue
      const an = n.getAnimations(); an.forEach((x) => x.pause())
      const at = Array.from({ length: 23 }, (_, i) => { an.forEach((x) => { x.currentTime = Math.min(1099, i * 50) }); return box(n) })
      n.style.animation = "none"; at.push(box(n)); w.__pops.push({ text: n.textContent, moving: an.length, at }); n.remove()
    } }).observe(document.documentElement, { childList: true, subtree: true })
  })
  type B = { l: number; t: number; r: number; b: number }
  const within = (a: B, b: B) => a.l >= b.l - 0.5 && a.t >= b.t - 0.5 && a.r <= b.r + 0.5 && a.b <= b.b + 0.5
  const meet = (a: B, b: B) => a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5

  for (const n of [3, 6]) test(`a hand of ${n}: every card's pop stays inside its own card, on the screen, and off that card's number`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    const seat = await page.evaluate((n) => { const a = (window as W).__neural
      return a.nodes.filter((x: W, i: number) => x.ty === "positions" && / Top$/.test(x.t) && a.nodeForKey(x.t.replace(/ Top$/, "") + "|Top") === i && (a._dealtOrds(i, "top") || []).length === n).map((x: W) => x.t).sort()[0] }, n)
    expect(seat, `premise: a place that deals ${n}`).toBeTruthy()
    await j.land(seat); await until(page, j, false, "premise: the hand is shown"); await j.readerLayoutSettled()
    await watch(page)
    const cards = await page.evaluate(() => (window as W).__neural._optionCards.filter((o: W) => !o.opt.threat).length)
    expect(cards, "premise: the hand's own cards").toBe(n)
    for (let i = 0; i < n; i++) {
      await page.evaluate((i) => { const a = (window as W).__neural; a._trayStop?.(); a._optionCards.filter((o: W) => !o.opt.threat)[i].card.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" }) }, i)
      // the app's own hit, on this card, with the widest change and word it can print, and the usual one, up and down
      const got = await page.evaluate((i) => {
        const w = window as W, a = w.__neural, oc = a._optionCards.filter((o: W) => !o.opt.threat)[i], num = oc.card.querySelector(".ngodds"), was = num.textContent
        const card = w.__box(oc.card), number = w.__box(num); w.__pops.length = 0
        for (const [tone, from, to, word] of [["bad", "98", "10", "Submit"], ["good", "45", "49", oc.card.querySelector("[data-immediate-label]").textContent.replace(/\s*%$/, "")]]) {
          a._outcomeHit = { tone, t: performance.now(), hit: new Set() }
          a._cardHit(oc, num, from, to, word)
        }
        return new Promise<W>((done) => setTimeout(() => { num.textContent = was; done({ card, number, pops: w.__pops.slice(), text: oc.card.getAttribute("data-tech") }) }, 0))
      }, i)
      expect(got.pops.map((p: W) => p.moving), `premise: ${got.text}: two pops, each in motion`).toEqual([2, 2])
      expect(got.pops[0].text, "premise: the widest one").toBe("\u221288%submit")
      const screen = { l: 0, t: 0, r: size.width, b: size.height }
      for (const p of got.pops) {
        expect(p.at.filter((b: B) => !within(b, got.card)), `${got.text}: "${p.text}" stays inside its own card ${JSON.stringify(got.card)}`).toEqual([])
        expect(p.at.filter((b: B) => !within(b, screen)), `${got.text}: "${p.text}" is fully on the screen`).toEqual([])
        expect(p.at.filter((b: B) => meet(b, got.number)), `${got.text}: "${p.text}" does not cover the number ${JSON.stringify(got.number)}`).toEqual([])
      }
    }
  })
})

test.describe("G1", () => {
  type B = { l: number; t: number; r: number; b: number }
  const look = (page: Page) => page.evaluate(() => {
    const a = (window as W).__neural, el = a._landEl as HTMLElement, v = a._reader.root.getBoundingClientRect(), R = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
    const opts = [...el.querySelectorAll("[data-land-mc-opt]")] as HTMLElement[]
    return { asking: el.hasAttribute("data-land-ask"), pane: { t: Math.max(0, v.top), b: Math.min(innerHeight, v.bottom) }, card: R(el), scroll: a._reader.root.scrollTop as number, row: R(a.optionsRef.current),
      answers: opts.map(R),
      // four corners of each answer, 6 px in (its corners are round): how many of them a finger there would press
      seen: opts.map((o) => { const r = o.getBoundingClientRect(); return [[r.left + 6, r.top + 6], [r.right - 6, r.top + 6], [r.left + 6, r.bottom - 6], [r.right - 6, r.bottom - 6]].filter(([x, y]) => o.contains(document.elementFromPoint(x, y))).length }) }
  })
  /** a fresh guest's landing, its question asking; then a real press on Answer for Points, the guard's clock standing still from before it */
  async function takeUp(page: Page, seat: string | null, touch: boolean, at = "/", booted?: () => Promise<unknown>) {
    const j = journey(page)
    await j.boot(at); await j.rig("mc-pick", Array(40).fill(0)); await j.rig("mc-shuffle", Array(40).fill(0))   // the same card and answers every run
    await booted?.()
    if (seat) await j.land(seat)
    await until(page, j, false, "premise: the hand is shown"); await j.advance(1200); await j.readerLayoutSettled()
    // the line stands under the window's foot, more or less of it by the size: the player's own scroll brings it in (v1.435.0)
    expect((await look(page)).scroll, "premise: an arrival, nothing scrolled").toBe(0)
    await j.scrollTo("[data-land-ask-go]", { touch, what: "Answer for Points" })
    const was = await look(page), h = await hand(page, touch)
    expect(was.asking, "premise: the question is asking").toBe(true)
    const go = await page.evaluate(() => { const b = document.querySelector("[data-land-ask-go]") as HTMLElement, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, hit: b.contains(document.elementFromPoint(x, y)) } })
    expect(go.hit, "premise: Answer for Points is on the screen, under the press").toBe(true)
    await page.evaluate(() => {
      const w = window as W, t = performance.now(); let d = 0; performance.now = () => t + d; w.__to = (ms: number) => { d = ms }
      // the first frame the card's answers are painted in, whatever painted it
      w.__first = null; const see = () => { const el = w.__neural._landEl; if (el && !el.hasAttribute("data-land-ask")) w.__first = [...el.querySelectorAll("[data-land-mc-opt]")].map((e: any) => Math.round(e.getBoundingClientRect().top)); else requestAnimationFrame(see) }
      requestAnimationFrame(see)
    })
    await watchQuestionScroll(page)
    await h.down(go); await h.up()
    await expect.poll(async () => (await look(page)).asking, { message: "premise: the press took the question up" }).toBe(false)
    await expect.poll(() => page.evaluate(() => (window as W).__first)).not.toBeNull()
    return { j, was, first: await page.evaluate(() => (window as W).__first as number[]), to: (ms: number) => page.evaluate((ms) => (window as W).__to(ms), ms) }
  }
  const tops = (s: { answers: B[] }) => s.answers.map((b) => Math.round(b.t))

  // the usual card (236 px high) and the highest of the 48 landings measured (400 px). 390x844 and 1440x900 since v1.435.0: until then the line stood on
  // their first screen, the card opened in place there and nothing scrolled, though the highest card's last answer ran off at both (that was the claim here).
  for (const [w, h, touch] of [[390, 631, true], [390, 691, true], [390, 740, true], [390, 844, true], [1440, 900, false]] as const) for (const seat of ["Mount Top", "Guillotine Control Top"]) test.describe(`${w}x${h}, ${seat}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch })
    test("a question taken up shows every answer whole, and no answer moves after the first frame", async ({ page }) => {
      const { j, was, first, to } = await takeUp(page, seat, touch)
      await to(499); await j.readerLayoutSettled()
      const s = await look(page)
      expect([s.card.t - s.row.b, s.row.t + s.scroll], "the card opens one deck step under the row of moves, which has not moved on the page").toEqual([16, was.row.t + was.scroll])
      expect(s.answers.length, "premise: three answers").toBe(3)
      expect(s.card.b - s.card.t, "premise: the pane can hold the card").toBeLessThan(s.pane.b - s.pane.t)
      expect(s.seen, `each answer's four corners are on the screen: ${JSON.stringify(s.answers)} in ${JSON.stringify(s.pane)}`).toEqual([4, 4, 4])
      expect(s.card.t, "the question is on the screen too").toBeGreaterThanOrEqual(s.pane.t - 0.5)
      expect(tops(s), "the answers stand where they were first painted").toEqual(first)
      await to(3000); await j.advance(3000); await j.readerLayoutSettled()
      expect(tops(await look(page)), "no answer moves after the guard on them has lifted").toEqual(first)
      expect((await stopQuestionScroll(page)).writes.length, "one scroll, in the press itself, and none after it").toBeLessThanOrEqual(1)
    })
  })

  test.describe("390x631, the other ways in", () => {
    test.use({ viewport: { width: 390, height: 631 }, hasTouch: true })
    test("a visitor who came by a page's own link sees every answer too, and the roll still waits for them", async ({ page }) => {
      const { j, first, to } = await takeUp(page, null, true, "/Positions/Mount/Top")
      await to(3000); await j.advance(3000); await j.readerLayoutSettled()
      const s = await look(page)
      expect(s.seen, "each answer's four corners are on the screen").toEqual([4, 4, 4])
      expect(tops(s), "and none has moved").toEqual(first)
      expect(await page.evaluate(() => { const a = (window as W).__neural; return [!!a._readerIntent, !!a._played, a._decision?.remaining ?? null] }), "the scroll is not a reader's: nothing started").toEqual([true, false, null])
    })
    test("with the article still on its way every answer shows, and none moves when it comes", async ({ page }) => {
      let held!: Awaited<ReturnType<typeof keepArticles>>
      const { j, first, to } = await takeUp(page, "Mount Top", true, "/", async () => { held = await keepArticles(page) })
      const ends = () => page.evaluate(() => (window as W).__neural._reader.root.scrollHeight as number)
      const short = await ends(); expect(held.kept, "premise: an article is kept back").toBeGreaterThan(0)
      await to(499); await j.readerLayoutSettled()
      expect((await look(page)).seen, "each answer's four corners are on the screen").toEqual([4, 4, 4])
      held.free(); await expect.poll(async () => { await j.advance(100); return ends() }, { message: "premise: the article came" }).toBeGreaterThan(short + 500)
      await to(3000); await j.advance(1000); await j.readerLayoutSettled()
      expect(tops(await look(page)), "no answer moved").toEqual(first)
    })
  })

  test.describe("390x430, Guillotine Control Top", () => {
    test.use({ viewport: { width: 390, height: 430 }, hasTouch: true })
    test("a card the pane cannot hold opens with its top at the pane's top, and stays there", async ({ page }) => {
      const j = journey(page)
      await j.boot("/"); await j.land("Guillotine Control Top"); await until(page, j, false, "premise: the hand is shown"); await j.advance(1200); await j.readerLayoutSettled()
      // so short a phone does not show the asking line at arrival: the player's own scroll brings it in
      await page.locator("[data-land-ask-go]").evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" })); await j.readerLayoutSettled()
      await j.clickByMouse("[data-land-ask-go]", "Answer for Points"); await j.readerLayoutSettled()
      const s = await look(page)
      expect(s.card.b - s.card.t, "premise: the card is higher than the pane").toBeGreaterThan(s.pane.b - s.pane.t)
      expect(Math.abs(s.card.t - s.pane.t), `the card's top is at the pane's top: ${s.card.t}, ${s.pane.t}`).toBeLessThanOrEqual(6)
      await j.advance(3000)
      expect(tops(await look(page)), "and stays").toEqual(tops(s))
    })
  })
})
