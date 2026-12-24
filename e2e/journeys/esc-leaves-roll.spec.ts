import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * LEAVING A ROLL LEAVES NO TRACE (ESC2, v1.359.0). The owner, 4 Dec 2026:
 *   "Pressing Escape should, even when it says 'Starting the roll' and it hasn't shown us the roll yet and hasn't started
 *    zooming towards a node, already cancel it. It should stop showing 'Starting the roll' and stop showing or highlighting
 *    any node it has highlighted in the process yet."
 *   "At any point that we're playing the game, if I click Escape or if I click the graph, it exits it with no trace of it: no
 *    article, no selected node, no previous highlights, nothing." / "no toasts".
 * The orchestrator's ruling a on the survey: any press on the map during a roll, a node or empty, leaves it; a drag, a swipe or
 * a pinch only moves the camera. Three one-press paths went with it, named: a new roll at another place mid-roll (now two
 * presses: this one leaves, the next stages it on the bare map, as a press in free roam always did); a press on the node you
 * stand on rebuilding the roll; the end screen's press on a place staging it (restart-notice.spec.ts claim 2, rewritten).
 *
 * WHAT WAS WRONG, measured on v1.357.0 (the survey in the archive's v1.359.0 entry, 88 cases): Esc or a press on the bare map
 * before the start was picked closed the board, and the boot's intro handed over and dealt a roll anyway; during "Starting the
 * roll" or "Restarting the roll" the text stayed up for good with the start node named and starred (`_arriveLabelT` was ended
 * only by the timers the close had just dropped); on his turn "Your … failed / Opponent goes for …" stayed up for good; the
 * hand's light and its ripples stayed on the map ~3 s; and the press framed the node it closed, flying towards it mid-start.
 * This journey's first run on the fix found one more: on his turn the opponent's chain (OPP1) stayed named and lit for its
 * 0.6 s fade after the close (`_chainEnd` ends it; `_bareMap` now drops it).
 *
 * THE CLAIMS, at 1440x900 (mouse, and Esc) and 390x631 (touch, and Esc), each pressed once by a player's input:
 *  SINCE v1.422.0 (the opening turns about its place) the start is drawn on the first frame that holds curriculum.json, so the moment
 *  before it holds that file back; "Starting the roll" leaves as the board mounts (0.8 s after the pick), so the two moments after it
 *  are told by what the board does; and the pick comes while the map is still wider than the whole map, so "its radius never grows" is
 *  asked against the whole map's own scale (`curR`'s `whole`): the pull-back to the whole map may draw it up to that size, no larger.
 *  1. THE START, CANCELLED WHOLE. Esc and a press on the bare map at six moments of a boot's start (the intro before the pick;
 *     the pick; "Starting the roll" with the camera flying in; the board mounting; the hand dealt, the camera still on its way; the hand-over
 *     to the canvas label): the text goes, no node is named or lit, the start node's drawn radius never grows after the press
 *     (no camera move towards it starts or goes on), and NOTHING ARRIVES LATE: every 500 ms for 6 s no centre text, no
 *     announcer line, no hand, no name, no light, the address the map's, and no beat of a roll (`land`, `options_dealt`,
 *     `stakes`, `roll_staged`, `mc_shown`).
 *  2. ANY MOMENT, THE BARE MAP. The same two inputs on your turn, between turns (your move travelling), on his turn, at the
 *     end screen (the verdict, then the countdown) and at "Restarting the roll": at +0.1 s and at +6 s, no page (card, film,
 *     article section, index, hand), the address "/", no centre text, no announcer line, no notice, no drawer, no node named or
 *     marked by the frame (`_lastNameBoxes`, `_lastPairLabel`, `_lastRichLabel`; the pointer's own label set aside: a node under
 *     the mouse is named on the bare map as anywhere, its name, seat star and pair label), and NO LIGHT DRAWN: the frame
 *     creates no radial gradient on the map's canvas (in `draw()` every one is a roll's light: a lit node's bloom, the focus
 *     presence, a ripple's head, the pulse's head) and strokes nothing in "lighter" (a trail, a ripple, the sweep).
 *  3. A PRESS ON A NODE DURING A ROLL does the same (ruling a): another place, a move of your hand, the node you stand on, at
 *     the start, your turn, his turn and the end screen. A drag (1440) or a pinch (390) only moves the camera: the roll goes on.
 *     NOT A ROLL, kept as it was: a place's board held before its first move (a URL arrival): one press on another place
 *     stages it (and the pair's other half switches the seat, `readingOtherHalf`, pinned by its ten callers).
 *  4. NO TOAST: a notice up on your turn goes with the Esc, a notice held by his turn is not shown by the close's own releases
 *     (`clearTimers`, the chain's end), and neither is lost: the next roll shows it, whole.
 *  5. THE WAY BACK: after leaving at the end screen, one press on a place on the bare map starts a roll there (the hand dealt,
 *     the address the place's): the visible control that restarts a roll now that the end screen's press leaves.
 *  6. STORED AS TODAY (each moment): a roll left before its first landing files nothing; after a landing with no move played it
 *     is dropped (`roll_discarded`); after a move it joins Last rolls (`roll_archived`, one more row). The survey found these
 *     identical on v1.357.0 and with the change, 24 of 24.
 *  7. ROUND 2 (the reader of PR #508). Claim 2's bare map also reads the state's Win % (the win bar's marker and label until
 *     WINBAR3, v1.415.0, which retired the bar: now no bar at all, and the state's view blank, "—", what a film's seat row
 *     prints), momentum (no chip, no pop), the outcome flash and the slow-motion dim, at two more moments: your turn with its
 *     Win % worked out, and momentum ×2 (two landing questions answered right). Before the map exists a press and Esc do
 *     nothing (no error, no drag left behind, and the boot deals its roll). A start left before it was played does not make the
 *     next start say "Restarting the roll"; one played does. A right or a middle click is not a press. During a place's camera
 *     lease (Show on the map) a press on ANOTHER place leaves. A shut drawer's session rings go with the close. With the drawer
 *     open on a session (1440) the first press on the bare map only closes the drawer (UXLAB #25, U259 a, PR #513's M2): the
 *     roll, its page, the place, the hand and the rings stay, nothing is filed; the second leaves the roll, the rings go and
 *     the whole map is framed on the whole screen. Beside Master the game's drawer, which keeps (U258 a, U258-R1), the one
 *     press leaves the roll and the whole map is framed beside the drawer. Esc while the momentum pop or the outcome flash is
 *     up takes it at once.
 * HARNESS: frames and timers move only with `j.advance`; CSS transitions run on the wall clock, so the painted reads wait
 * 600 ms of real time first. Points are the app's own picker's (`_updateHover`) and `elementFromPoint`'s (the canvas).
 * Red-proof at the foot.
 */

type W = any
type J = ReturnType<typeof journey>

const VIEWS = [
  { name: "1440x900", viewport: { width: 1440, height: 900 }, touch: false },
  { name: "390x631", viewport: { width: 390, height: 631 }, touch: true },
] as const

/** One frame drawn (1/60 s of game clock) with the map canvas's light calls counted, and what the screen paints. */
const frame = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, w = window as W
  if (!w.__esc2Draw) {
    const P = CanvasRenderingContext2D.prototype as W, log = (w.__esc2Draw = { on: false, glows: 0, lines: 0 })
    const rg = P.createRadialGradient, st = P.stroke
    P.createRadialGradient = function (this: W) { if (log.on && this.canvas === a.canvas) log.glows++; return rg.apply(this, arguments as W) }
    P.stroke = function (this: W) { if (log.on && this.canvas === a.canvas && this.globalCompositeOperation === "lighter") log.lines++; return st.apply(this, arguments as W) }
  }
  const log = w.__esc2Draw
  log.glows = 0; log.lines = 0; log.on = true
  try { a.advance(1000 / 60) } finally { log.on = false }
  const eff = (el: W) => { let o = 1; for (let q = el; q && q.nodeType === 1; q = q.parentElement) o *= parseFloat(getComputedStyle(q).opacity); return o }
  const shown = (el: W) => {
    if (!el || !el.isConnected) return false
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el)
    return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && cs.display !== "none" && eff(el) > 0.05
  }
  const txt = (els: W[]) => els.map((e) => (e?.textContent || "").trim().replace(/\s+/g, " ")).filter(Boolean).join(" / ")
  // THE POINTER'S OWN LABEL IS NOT THE ROLL'S: a node under the mouse is named on the bare map as anywhere (its name, its
  // seat star, its pair's label). Set aside by `_hover` (the node and its pair's other half), and reported as `pointer`.
  const hv = a._hover && a._hover.idx >= 0 ? a._hover.idx : -1, hvs = new Set(hv >= 0 ? [hv, a.nodes[hv]?.pi] : [])
  const own = (b: W) => b.w === "hover" || (b.w === "star" && hvs.has(b.i))
  const pl = a._lastPairLabel && !(hvs.has(a._lastPairLabel.idx) && !a._lastPairLabel.focused) ? a._lastPairLabel : null
  return {
    pointer: hv >= 0 ? a.nodes[hv].t : null,
    url: location.pathname,
    center: shown(a.evCenterRef.current) ? txt([a.evcKickerRef.current, a.evcTextRef.current]) : "",
    ann: shown(a.evRef.current) ? txt([a.evKickerRef.current, a.evTextRef.current]) : "",
    notice: [...document.querySelectorAll(".ng-challenge-reward")].some(shown),
    card: shown(a._landEl), film: shown(a._landFilmEl),
    sections: [...document.querySelectorAll("[data-reader-body] > [data-section-type]")].filter(shown).length,
    index: shown(document.querySelector(".ng-reader-toc")),
    hand: [...(a.optionsRef.current as HTMLElement).querySelectorAll("[data-tech]")].filter(shown).length,
    drawer: !!a.deckShown,
    names: (a._lastNameBoxes || []).filter((b: W) => !own(b)).map((b: W) => b.w + ":" + (a.nodes[b.i]?.t || "?")),
    pair: pl ? pl.main : null, rich: a._lastRichLabel ? a._lastRichLabel.name : null,
    glows: log.glows, lines: log.lines,
    // ESC2-R2: the state's Win % (WINBAR3: no win bar by any of its names, and the view `_publishWinView` writes, which a film's
    // seat row prints), the momentum chip and its pop, the outcome flash (`flashFx`'s layer) and the slow-motion dim (`draw()`
    // dims the whole map from `_slowmo`, read at its source)
    win: { bar: document.querySelectorAll(".ng-winbar, [data-legend-win], [data-win-chance]").length, view: String(a.currentWinView().text) },
    momentum: [...document.querySelectorAll(".ng-momentum, .ng-combo-pop")].filter(shown).map((e) => (e.textContent || "").trim().replace(/\s+/g, " ")),
    flash: a.fxRef.current.style.opacity, dim: !!a._slowmo,
  }
})
/** The same frame without waiting for CSS: what a late arrival would put up (a hand, a name, a light, a centre or an
 *  announcer line whose inline target is shown), read every 500 ms of the game clock. */
const lateFrame = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, w = window as W, log = w.__esc2Draw
  log.glows = 0; log.lines = 0; log.on = true
  try { a.advance(1000 / 60) } finally { log.on = false }
  const up = (el: W) => !!el && el.style.opacity !== "0" && !!(el.textContent || "").trim()
  const hv = a._hover && a._hover.idx >= 0 ? a._hover.idx : -1, hvs = new Set(hv >= 0 ? [hv, a.nodes[hv]?.pi] : [])   // as frame()
  return {
    url: location.pathname, center: up(a.evCenterRef.current), ann: up(a.evRef.current),
    hand: [...(a.optionsRef.current as HTMLElement).querySelectorAll("[data-tech]")].filter((e: W) => e.isConnected && getComputedStyle(e).display !== "none" && getComputedStyle(e).visibility !== "hidden").length,
    names: (a._lastNameBoxes || []).filter((b: W) => b.w !== "hover" && !(b.w === "star" && hvs.has(b.i))).length, glows: log.glows, lines: log.lines,
  }
})
const realWait = (page: Page) => page.waitForTimeout(600)   // the CSS transitions (the announcer's .45 s) end on the wall clock

async function bareMap(page: Page, what: string) {
  await realWait(page)
  const s = await frame(page)
  expect(s.url, `${what}: the address is the map's`).toBe("/")
  expect({ card: s.card, film: s.film, sections: s.sections, index: s.index, hand: s.hand }, `${what}: no page: no card, film, article section, index or hand`)
    .toEqual({ card: false, film: false, sections: 0, index: false, hand: 0 })
  expect(s.center, `${what}: no centre text`).toBe("")
  expect(s.ann, `${what}: no announcer line`).toBe("")
  expect(s.notice, `${what}: no notice`).toBe(false)
  expect(s.drawer, `${what}: no drawer opened`).toBe(false)
  expect(s.names, `${what}: no node named or marked by the frame`).toEqual([])
  expect([s.pair, s.rich], `${what}: no selected node's label`).toEqual([null, null])
  expect(s.glows, `${what}: no light drawn on the map (a lit node, the focus, a ripple, the pulse)`).toBe(0)
  expect(s.lines, `${what}: no trail, ripple or sweep line drawn`).toBe(0)
  expect(s.win, `${what}: no win bar, and the state's Win % blank as free roam has it (the view a film's seat row prints)`).toEqual({ bar: 0, view: "—" })
  expect(s.momentum, `${what}: no momentum chip or pop`).toEqual([])
  expect({ flash: s.flash, dim: s.dim }, `${what}: no outcome flash, no slow-motion dim`).toEqual({ flash: "0", dim: false })
}

const ROLL_BEATS = ["land", "options_dealt", "stakes", "roll_staged", "mc_shown"]
const beatN = (page: Page) => page.evaluate(() => ((window as W).__neural.beats || []).length)
const beatsSince = (page: Page, from: number) => page.evaluate((from) => ((window as W).__neural.beats || []).slice(from).map((b: W) => b.beat), from)
const lastRolls = (page: Page) => page.evaluate(() => ((window as W).__neural._pastRolls || []).length)
/** The drawn radius of the node you stand on (the camera `draw()` uses, `cam`; never `camTarget`, CLAUDE.md 6.2). */
const curR = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, n = a.currentPos != null && a.currentPos >= 0 ? a.nodes[a.currentPos] : null; return n ? n.r * a.W / a.cam.vw : null })

/** Points the app's own picker and the hit test agree on: a bare point (no orb within 14 px), another place, a move of the
 *  hand, the node you stand on. */
const points = (page: Page, skip: number[] = []) => page.evaluate((skip) => {
  const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, LY = a._LY || ((n: W) => n.y), was = a._hover
  const P = (n: W) => ({ x: rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y: rect.top + a.H / 2 + (LY(n) - a.cam.cy) * s })
  const inView = (p: W) => p.x > 24 && p.y > 70 && p.x < innerWidth - 24 && p.y < innerHeight - 24
  const picks = (p: W) => { a._hover = null; a._updateHover({ type: "pointerup", clientX: p.x, clientY: p.y }); return a._hover && a._hover.idx >= 0 ? a._hover.idx : -1 }
  const owns = (p: W) => document.elementFromPoint(p.x, p.y) === a.canvas
  // another place: a thumb's distance (24 px) from every control as well (v1.401.0, as map-cloze-look.spec.ts): the search icon
  // stands in the map's left column under the drawer button (the owner's lab "medal" #30), and a tap 9 px under it went to it
  // (Chromium's touch adjustment), so "the press landed on the map" failed at 390x631 for a place at (48, 115)
  const thumb = (p: W) => [[0, 0], [24, 0], [-24, 0], [0, 24], [0, -24]].every(([dx, dy]) => owns({ x: p.x + dx, y: p.y + dy }))
  const out: W = { bare: null, place: null, move: null, here: null }
  try {
    const cur = a.currentPos != null && a.currentPos >= 0 ? a.nodes[a.currentPos] : null
    const seat = new Set(cur ? [cur.idx, cur.pi] : []), hand = new Set(a.optionIdxs || [])
    if (cur) { const p = P(cur); if (inView(p) && owns(p) && seat.has(picks(p))) out.here = { ...p, t: cur.t } }
    for (const k of hand) { const n = a.nodes[k as number], p = P(n); if (inView(p) && owns(p) && picks(p) === k) { out.move = { ...p, t: n.t }; break } }
    const c = cur ? P(cur) : { x: innerWidth / 2, y: innerHeight / 2 }
    const pool = a.nodes.filter((n: W) => n.ty === "positions" && n.rep !== false && !seat.has(n.idx) && !hand.has(n.idx) && !skip.includes(n.idx) && a.rsAllows(n))
      .map((n: W) => ({ n, p: P(n) })).filter((q: W) => inView(q.p) && thumb(q.p))
      .sort((u: W, v: W) => Math.hypot(u.p.x - c.x, u.p.y - c.y) - Math.hypot(v.p.x - c.x, v.p.y - c.y))
    for (const q of pool) if (picks(q.p) === q.n.idx) { out.place = { ...q.p, t: q.n.t, idx: q.n.idx }; break }
    outer: for (let fy = 0.3; fy <= 0.8; fy += 0.04) for (let fx = 0.12; fx <= 0.88; fx += 0.04) {
      const x = innerWidth * fx, y = innerHeight * fy, ring = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]
      if (ring.every(([dx, dy]) => owns({ x: x + dx, y: y + dy }) && picks({ x: x + dx, y: y + dy }) < 0)) { out.bare = { x, y }; break outer }
    }
    // ...and the rest of the visible map when none of those is bare: on a phone the hand is up while the map is still wide (v1.422.0)
    if (!out.bare) finer: for (let y = 76; y <= innerHeight - 40; y += 9) for (let x = 24; x <= innerWidth - 24; x += 9)
      if ([[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([dx, dy]) => owns({ x: x + dx, y: y + dy }) && picks({ x: x + dx, y: y + dy }) < 0)) { out.bare = { x, y }; break finer }
  } finally { a._hover = was }
  return out
}, skip)

/** `points()` with another place in it: when the roll's zoom shows none (Mount's neighbours are off screen or under the
 *  page), a real wheel on a bare point pulls the camera back a step (a wheel only moves the camera, the roll goes on). */
async function withPlace(page: Page, j: J) {
  let pts = await points(page)
  for (let i = 0; i < 6 && !pts.place; i++) {
    const at = pts.bare || { x: (await page.evaluate(() => innerWidth)) / 2, y: 120 }
    await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, 300); await j.advance(150)
    pts = await points(page)
  }
  return pts
}

/** `points()` with the node you stand on pressable: at 390 the roll's framing can leave its orb under the page, so a real
 *  drag on a bare point (a drag only moves the camera, the roll goes on) brings it to the middle of the visible map. */
async function withHere(page: Page, j: J) {
  let pts = await points(page)
  for (let i = 0; i < 3 && !pts.here && pts.bare; i++) {
    const d = await page.evaluate(() => {
      const a = (window as W).__neural, n = a.nodes[a.currentPos], rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, R = a._viewRect()
      const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + ((a._LY ? a._LY(n) : n.y) - a.cam.cy) * s
      return { dx: R.left + R.width / 2 - x, dy: R.top + R.height / 2 - y }
    })
    const vp = page.viewportSize()!, b = pts.bare!   // the drag's end kept inside the viewport
    const k = Math.min(1, 0.9 * Math.min((d.dx > 0 ? vp.width - b.x : b.x) / Math.max(1, Math.abs(d.dx)), (d.dy > 0 ? vp.height - b.y : b.y) / Math.max(1, Math.abs(d.dy))))
    await page.mouse.move(b.x, b.y); await page.mouse.down()
    for (let t = 1; t <= 6; t++) await page.mouse.move(b.x + d.dx * k * t / 6, b.y + d.dy * k * t / 6)
    await page.mouse.up(); await j.advance(50)
    pts = await points(page)
  }
  return pts
}

// ── THE MOMENTS ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const rigStart = (page: Page, title: string) => page.evaluate((title) => {
  const a = (window as W).__neural, m = a.nodes.filter((n: W) => n.ty === "positions" && n.rep && n.t === title)
  if (m.length !== 1) throw new Error("expected one " + title + ", got " + m.length)
  a.rigStart(m[0].idx)
}, title)
/** `curR` with the whole map as wide as the screen: the bare map's rest is never closer (`_pullBack` frames every place, with room) */
const wholeR = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos]; return n ? n.r * a.W / a.graphW : null })
/** the boot's own clock: 0 until its first sized frame starts it (`startTime`) */
const elapsed = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return a.startTime == null ? 0 : a.now - a.startTime })
async function cold(page: Page, j: J, held = false) {
  // `held`: the file the draw of the start waits for never comes, so the start is drawn 1.3 s in and not on the first frame
  await j.boot("/", held ? { payloads: { "curriculum.json": { never: true } } } : {})
  await j.rig("ai-skill", [0.5]); await j.rig("role", [0]); await j.rig("max-moves", [0.5])
  await rigStart(page, "Mount Top")
}
async function afterPick(page: Page, j: J, ms: number) {
  await cold(page, j)
  for (let i = 0; i < 40 && !(await page.evaluate(() => (window as W).__neural._camOpen?.pick != null)); i++) await j.advance(50)
  expect(await page.evaluate(() => (window as W).__neural._camOpen?.pick != null), "premise: the start was picked").toBe(true)
  if (ms) await j.advance(ms)
}
async function yours(page: Page, j: J) { await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100) }
async function myMove(page: Page, j: J) {
  await yours(page, j)
  await j.rig("resolve", [0.999]); await j.rig("outcome", [0.55, 0.5]); await j.rig("opp-finish", [0.99]); await j.rig("opp-pick", [0.0])
  await j.pick("Gift Wrap")
}
/** The landing's question answered right by its key, as momentum.spec.ts does (the question mounts once its deck is in). */
async function answerRight(page: Page, j: J) {
  await expect.poll(async () => { await j.advance(100); return page.evaluate(() => (window as W).__neural._mc?.surface === "land") },
    { message: "premise: a live landing question", timeout: 20_000 }).toBe(true)
  const mc = await page.evaluate(() => { const m = (window as W).__neural._mc; return { correct: m.correct as number } })
  await j.openQuestion()
  await page.keyboard.press("abcd"[mc.correct])
}
/** One move played to a new place (a transition, its success rigged), the next hand dealt: momentum.spec.ts's step. */
async function nextPlace(page: Page, j: J) {
  const t = await page.evaluate(() => { const a = (window as W).__neural; for (const i of a.optionIdxs || []) if (a.nodes[i].ty === "transitions") return a.nodes[i].t; return "" })
  expect(t, "premise: a transition to play").toBeTruthy()
  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.rig("opp-finish", [0.99])
  await j.pick(t)
  await j.nextHand()
}
const center = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return a.evCenterRef.current.style.opacity === "0" ? "" : (a.evcKickerRef.current.textContent || "") + " / " + (a.evcTextRef.current.textContent || "") })
const ann = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return a.evRef.current.style.opacity === "0" ? "" : (a.evKickerRef.current.textContent || "") + " / " + (a.evTextRef.current.textContent || "") })

type Moment = { name: string; start?: true; files: "nothing" | "dropped" | "Last rolls"; go: (page: Page, j: J) => Promise<void> }
const START: Moment[] = [
  { name: "the intro, before the start is picked", start: true, files: "nothing", go: async (page, j) => {
    await cold(page, j, true)
    for (let i = 0; i < 20 && (await elapsed(page)) < 0.6; i++) await j.advance(Math.max(16, Math.round((0.6 - (await elapsed(page))) * 1000)))
    expect(await elapsed(page), "premise: 0.6 s into the boot's intro").toBeGreaterThanOrEqual(0.6)
    expect(await page.evaluate(() => (window as W).__neural._camOpen?.pick == null), "premise: nothing picked yet").toBe(true)
  } },
  { name: "the pick (Starting the roll, the place just named)", start: true, files: "nothing", go: async (page, j) => {
    await afterPick(page, j, 50); expect(await center(page), "premise").toMatch(/Starting the roll/)
  } },
  { name: "Starting the roll, the camera flying in", start: true, files: "nothing", go: async (page, j) => {
    await afterPick(page, j, 400); expect(await center(page), "premise").toMatch(/Starting the roll/)
  } },
  { name: "the board mounting", start: true, files: "dropped", go: async (page, j) => {
    await afterPick(page, j, 900)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a._landIdx === a.currentPos, a.wrapRef.current.dataset.ngOpen] }), "premise: landed, its board not in sight yet").toEqual([true, "faint"])
    // no frame comes while this journey's clock stands, and the board lets taps through only until the last resort
    // (NG_CAM_OPEN_STALL_MS, real time): waited out, so that a point chosen on the bare map is still one when it is pressed
    await page.waitForFunction(() => (window as W).__neural.wrapRef.current.dataset.ngOpen !== "faint")
  } },
  { name: "the hand dealt, the camera still on its way", start: true, files: "dropped", go: async (page, j) => {
    // the board waits for the reader and its files, which come in real time: the game clock goes 20 ms a look until it is up
    await afterPick(page, j, 900)
    for (let i = 0; i < 60 && !(await frame(page)).hand; i++) { await page.waitForTimeout(80); await j.advance(20) }
    expect(await page.evaluate(() => { const op = (window as W).__neural._camOpen; return !!op && !op.landed }), "premise: the camera is still on its way").toBe(true)
    expect((await frame(page)).hand, "premise: the hand is dealt").toBeGreaterThan(0)
  } },
  { name: "the hand-over to the canvas label", start: true, files: "dropped", go: async (page, j) => { await afterPick(page, j, 1750) } },
]
const ROLL: Moment[] = [
  { name: "your turn", files: "dropped", go: async (page, j) => {
    await yours(page, j); expect((await frame(page)).hand, "premise: your hand").toBeGreaterThan(0)
  } },
  { name: "between turns (your move travelling)", files: "Last rolls", go: async (page, j) => {
    await myMove(page, j); await j.advance(250)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return a.activeMove?.verb === "Attacking" && !!a.pulse && !a.pulse.done }), "premise: your move in flight").toBe(true)
  } },
  { name: "his turn", files: "Last rolls", go: async (page, j) => {
    await myMove(page, j)
    for (let i = 0; i < 80; i++) { await j.advance(100); if (/Opponent goes for/.test(await ann(page))) break }
    expect(await ann(page), "premise: his move announced").toMatch(/Opponent goes for/)
  } },
  { name: "the end screen's verdict", files: "Last rolls", go: async (page, j) => {
    await yours(page, j); await page.evaluate(() => (window as W).__neural.endRound("win", "Armbar")); await j.advance(700)
    expect(await center(page), "premise: the verdict").toMatch(/You finished it/)
  } },
  { name: "the end screen's countdown", files: "Last rolls", go: async (page, j) => {
    await yours(page, j); await page.evaluate(() => (window as W).__neural.endRound("win", "Armbar")); await j.advance(4300)
    expect(await ann(page), "premise: the countdown").toMatch(/New roll in/)
  } },
  { name: "Restarting the roll", files: "nothing", go: async (page, j) => {
    await yours(page, j); await page.evaluate(() => (window as W).__neural.endRound("reset"))
    const r0 = await page.evaluate(() => (window as W).__neural._rollsBegun)
    for (let i = 0; i < 120 && !(await page.evaluate((r0) => (window as W).__neural._rollsBegun > r0, r0)); i++) await j.advance(100)
    await j.advance(300)
    expect(await center(page), "premise").toMatch(/Restarting the roll/)
  } },
  // ESC2-R2 (the reader of PR #508, F2): the win bar kept the left roll's marker and its "Win NN%" on the bare map (the bar is
  // retired since WINBAR3; the state's view is what keeps the number now)
  { name: "your turn, its Win % worked out", files: "dropped", go: async (page, j) => {
    await yours(page, j)
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => String((window as W).__neural.currentWinView().text)) },
      { message: "premise: the state's Win % is worked out", timeout: 30_000 }).toMatch(/\d/)
  } },
  // ESC2-R2 (F10): the momentum chip ("×2 momentum · +N%") stayed top right on the bare map
  { name: "momentum ×2 (two landing questions answered right)", files: "Last rolls", go: async (page, j) => {
    await yours(page, j)
    await answerRight(page, j); await nextPlace(page, j); await answerRight(page, j); await j.advance(300)
    expect(await page.evaluate(() => (window as W).__neural._combo), "premise: momentum ×2").toBe(2)
    await realWait(page)
    expect((await frame(page)).momentum.join(" "), "premise: the chip is up").toMatch(/momentum/)
  } },
]

/** Pressed, and the press checked to have landed on the map: a surface still rising on the wall clock (the hand at 390, the
 *  reader) can take a point between `points()` and the press, and a press it takes is not a press on the map. */
async function press(page: Page, touch: boolean, p: { x: number; y: number }) {
  await page.evaluate(() => {
    const w = window as W; w.__escDown = null
    addEventListener("pointerdown", (e) => { const t = e.target as W; w.__escDown = t === w.__neural.canvas ? "canvas" : `${t?.tagName}.${String(t?.className || "").slice(0, 40)}` }, { capture: true, once: true })
  })
  if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y)
  expect(await page.evaluate(() => (window as W).__escDown), `premise: the press at (${Math.round(p.x)}, ${Math.round(p.y)}) landed on the map`).toBe("canvas")
}

/** Pressed once, the bare map at once and for 6 s: nothing arrives late, no roll begins, the start node never grows. */
async function leaves(page: Page, j: J, m: Moment, input: () => Promise<void>, what: string) {
  const b0 = await beatN(page), rows0 = await lastRolls(page), r0 = await curR(page), whole = r0 == null ? 0 : (await wholeR(page))!
  await input()
  await j.advance(100)
  const r1 = await curR(page)
  await bareMap(page, `${what}, +0.1 s`)
  const late: string[] = [], radii: number[] = r1 == null ? [] : [r1]
  for (let t = 500; t <= 6000; t += 500) {
    await j.advance(500)
    const s = await lateFrame(page)
    if (s.url !== "/" || s.center || s.ann || s.hand || s.names || s.glows || s.lines) late.push(`+${t / 1000} s: ${JSON.stringify(s)}`)
    if (t <= 2000) { const r = await curR(page); if (r != null) radii.push(r) }
  }
  expect(late, `${what}: nothing arrives late`).toEqual([])
  await bareMap(page, `${what}, +6 s`)
  const beats = await beatsSince(page, b0)
  expect(beats.filter((b) => ROLL_BEATS.includes(b)), `${what}: no roll begins after the press`).toEqual([])
  if (m.start && r0 != null) expect(Math.max(...radii), `${what}: the start node's drawn radius never grows after the press (${r0.toFixed(1)} px at it), but to the whole map's (${whole.toFixed(1)} px)`).toBeLessThanOrEqual(Math.max(r0, whole) * 1.02)
  // stored as today (claim 6)
  const filed = beats.filter((b) => b === "roll_archived" || b === "roll_discarded")
  if (m.files === "nothing") expect(filed, `${what}: a roll never landed files nothing`).toEqual([])
  if (m.files === "dropped") expect(filed, `${what}: a roll landed and never played is dropped, as today`).toEqual(["roll_discarded"])
  if (m.files === "Last rolls") expect(filed, `${what}: a roll played joins Last rolls, as today`).toEqual(["roll_archived"])
  expect(await lastRolls(page), `${what}: Last rolls' rows`).toBe(rows0 + (m.files === "Last rolls" ? 1 : 0))
}

for (const v of VIEWS) test.describe(v.name, () => {
  test.use(v.touch ? { viewport: v.viewport, hasTouch: true, isMobile: true } : { viewport: v.viewport })

  // claims 1, 2 and 6: Esc and the bare map, every moment
  for (const m of [...START, ...ROLL]) for (const input of ["Esc", "a press on the bare map"] as const) {
    test(`${input} at ${m.name} leaves the bare map, and nothing arrives late`, async ({ page }) => {
      const j = journey(page)
      await m.go(page, j)
      // the page's surfaces at rest before the point is chosen: they rise on the wall clock while the game clock (the moment)
      // stands still, and at 390 the hand rising under "the hand dealt" took 2 of 6 points chosen mid-rise (the premise in
      // `press`: "STRONG.ngodds", the card's odds, not the map)
      await realWait(page)
      const pts = await points(page)
      if (input === "a press on the bare map") expect(pts.bare, "a bare point of the map").not.toBeNull()
      await leaves(page, j, m, () => input === "Esc" ? page.keyboard.press("Escape") : press(page, v.touch, pts.bare!), `${input} at ${m.name}`)
    })
  }

  // claim 3: a node, during a roll
  const NODE_AT = [START[2], ROLL[0], ROLL[1], ROLL[2], ROLL[3]]
  for (const m of NODE_AT) for (const which of ["place", "move", "here"] as const) {
    if (which !== "place" && m !== ROLL[0]) continue
    const label = { place: "another place", move: "a move of your hand", here: "the node you stand on" }[which]
    test(`a press on ${label} at ${m.name} leaves the bare map`, async ({ page }) => {
      const j = journey(page)
      await m.go(page, j)
      await realWait(page)   // the surfaces at rest before the point is chosen (above)
      const pts = which === "place" ? await withPlace(page, j) : which === "here" ? await withHere(page, j) : await points(page)
      expect(pts[which], `${label} on screen, pressable`).not.toBeNull()
      await leaves(page, j, m, () => press(page, v.touch, pts[which]), `a press on ${label} (${pts[which].t}) at ${m.name}`)
    })
  }

  test(`${v.touch ? "a pinch" : "a drag"} on your turn only moves the camera: the roll goes on`, async ({ page }) => {
    const j = journey(page)
    await yours(page, j)
    const pts = await points(page)
    expect(pts.bare, "a bare point to start from").not.toBeNull()
    const cam0 = await page.evaluate(() => { const a = (window as W).__neural; return { cx: a.cam.cx, vw: a.cam.vw } })
    const { x, y } = pts.bare!
    if (v.touch) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x - 30, y, id: 1 }, { x: x + 30, y, id: 2 }] })
      for (let k = 1; k <= 6; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - 30 - k * 12, y, id: 1 }, { x: x + 30 + k * 12, y, id: 2 }] })
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      await cdp.detach()
    } else { await page.mouse.move(x, y); await page.mouse.down(); for (let k = 1; k <= 8; k++) await page.mouse.move(x + k * 10, y - k * 6); await page.mouse.up() }
    await j.advance(100); await realWait(page)
    const s = await frame(page), cam1 = await page.evaluate(() => { const a = (window as W).__neural; return { cx: a.cam.cx, vw: a.cam.vw } })
    expect(v.touch ? Math.abs(cam1.vw - cam0.vw) : Math.abs(cam1.cx - cam0.cx), "the camera moved").toBeGreaterThan(1)
    expect(s.url, "the roll's address stays").toMatch(/^\/Positions\/Mount\//)
    expect(s.hand, "the hand stays").toBeGreaterThan(0)
  })

  test("a place's board held before its first move is not a roll: one press on another place stages it", async ({ page }) => {
    const j = journey(page)
    await j.boot("/Positions/Mount/Top")
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => (window as W).__neural._reader?.root?.dataset.readerReady) },
      { message: "premise: the URL's page is read", timeout: 20_000 }).toBe("true")
    await j.readerLayoutSettled()
    expect(await page.evaluate(() => { const a = (window as W).__neural; return a.paused && !a._played && !a._roam }), "premise: the URL's board, held, not played").toBe(true)
    // its opening flown to its rest: on the whole map, as it starts, every place stands within a thumb of another control at 390
    for (let i = 0; i < 60 && (await page.evaluate(() => !!(window as W).__neural._camOpen)); i++) await j.advance(100)
    const pts = await withPlace(page, j)
    expect(pts.place, "another place on screen").not.toBeNull()
    await press(page, v.touch, pts.place)
    await j.advance(3000)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].pairId === a.nodes[a._staged].pairId && a._staged != null }), `${pts.place.t} is staged`).toBe(true)
    expect((await frame(page)).url, "the address is the pressed place's").not.toBe("/")
  })

  // claim 4: no toast, none lost
  test("a notice up on your turn goes with the Esc, and the next roll shows it", async ({ page }) => {
    const j = journey(page)
    await yours(page, j)
    await page.evaluate(() => (window as W).__neural.queueChallengeReward("patch", "white-foundations"))
    await j.advance(300)
    await expect(page.locator(".ng-challenge-reward"), "premise: the notice is up").toBeVisible({ timeout: 3000 })
    await page.keyboard.press("Escape")
    await j.advance(100)
    await bareMap(page, "Esc with a notice up, +0.1 s")
    await j.advance(6000)
    await bareMap(page, "Esc with a notice up, +6 s")
    const pts = await points(page)
    expect(pts.place, "a place on the bare map").not.toBeNull()
    await press(page, v.touch, pts.place)
    await j.advance(1500)
    await expect(page.locator(".ng-challenge-reward"), "the next roll shows the notice, nothing lost").toBeVisible({ timeout: 3000 })
  })
  test("a notice held by his turn is not shown by the close, and the next roll shows it", async ({ page }) => {
    const j = journey(page)
    await myMove(page, j)
    let raised = false
    for (let i = 0; i < 80 && !raised; i++) {
      await j.advance(100)
      if (await page.evaluate(() => (window as W).__neural.activeMove?.verb === "Defending")) { raised = true; await page.evaluate(() => (window as W).__neural.queueChallengeReward("patch", "white-foundations")) }
    }
    expect(raised, "premise: a notice raised during his turn").toBe(true)
    await j.advance(100)
    expect((await frame(page)).notice, "premise: held by his turn").toBe(false)
    const pts = await points(page)
    expect(pts.bare, "a bare point").not.toBeNull()
    await press(page, v.touch, pts.bare!)
    for (const t of [100, 1000, 6000]) { await j.advance(t === 100 ? 100 : t === 1000 ? 900 : 5000); await bareMap(page, `the close on his turn with a notice held, +${t / 1000} s`) }
    const p2 = await points(page)
    expect(p2.place, "a place on the bare map").not.toBeNull()
    await press(page, v.touch, p2.place)
    await j.advance(1500)
    await expect(page.locator(".ng-challenge-reward"), "the next roll shows the notice, nothing lost").toBeVisible({ timeout: 3000 })
  })

  // claim 5: the way back
  test("after leaving at the end screen, one press on a place on the bare map starts a roll there", async ({ page }) => {
    const j = journey(page)
    await ROLL[3].go(page, j)
    const pts = await points(page)
    expect(pts.place, "a place").not.toBeNull()
    await press(page, v.touch, pts.place)
    await j.advance(100)
    await bareMap(page, "the end screen's press")
    await j.advance(2000)
    const p2 = await points(page)
    expect(p2.place, "a place on the bare map").not.toBeNull()
    const b0 = await beatN(page)
    await press(page, v.touch, p2.place)
    await j.advance(3000); await realWait(page)
    const s = await frame(page)
    expect(await beatsSince(page, b0), "a roll is staged there").toContain("roll_staged")
    expect(s.url, `the address is ${p2.place.t}'s`).not.toBe("/")
    expect(s.hand, "the hand is dealt").toBeGreaterThan(0)
  })

  // ── ESC2-R2 (the reader of PR #508) ───────────────────────────────────────────────────────────────────────────────────
  // F1: before ingest the canvas takes a press (the loader takes none), and the close threw in `_pullBack` with no nodes,
  // which left `attachInput`'s drag half ended and the boot's intro handing over to nothing
  test("before the map exists, a press on it and Esc do nothing: no error, no drag left behind, and the boot deals its roll", async ({ page }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const j = journey(page)
    await j.boot("/", { unready: true, payloads: { "graph-data.json": { never: true } } })
    await expect(page.locator(".ng-logo"), "premise: the app is on screen").toBeVisible({ timeout: 20_000 })
    expect(await page.evaluate(() => Array.isArray((window as W).__neural?.nodes)), "premise: the map's data has not landed").toBe(false)
    const vp = page.viewportSize()!, at = { x: Math.round(vp.width * 0.6), y: Math.round(vp.height * 0.55) }
    expect(await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.tagName, at), "premise: the map's canvas takes the press").toBe("CANVAS")
    if (v.touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y)
    await page.keyboard.press("Escape")
    await j.releasePayload("graph-data.json")
    await expect.poll(() => page.evaluate(() => Array.isArray((window as W).__neural?.nodes) && (window as W).__neural.nodes.length > 0),
      { message: "the map's data lands", timeout: 30_000 }).toBe(true)
    expect(errors, "no error thrown by the press or the Esc").toEqual([])
    if (!v.touch) {   // a drag left half ended pans on a plain move: none here
      await j.advance(100)
      const cam0 = await page.evaluate(() => { const a = (window as W).__neural; return { cx: a.cam.cx, cy: a.cam.cy } })
      for (let k = 1; k <= 6; k++) await page.mouse.move(at.x + k * 25, at.y - k * 15)
      const cam1 = await page.evaluate(() => { const a = (window as W).__neural; return { cx: a.cam.cx, cy: a.cam.cy } })
      expect(cam1, "a mouse moved with no button held moves no camera").toEqual(cam0)
    }
    await expect.poll(async () => { await j.advance(500); return page.evaluate(() => { const a = (window as W).__neural; return !a._roam && (a.optionIdxs || []).length > 0 }) },
      { message: "the boot deals the root's roll, as with no press", timeout: 30_000 }).toBe(true)
    expect(errors, "and none after").toEqual([])
  })

  // the kicker: "Restarting the roll" only after a roll PLAYED past its start (`_everPlayed`); a start left before it, even
  // with its hand dealt and the clock going, is not an earlier roll
  test("a start left before it was played does not make the next one a restart; one played does", async ({ page }) => {
    const j = journey(page)
    await START[4].go(page, j)
    await page.keyboard.press("Escape"); await j.advance(200)
    expect(await page.evaluate(() => (window as W).__neural._roam), "premise: left with its hand dealt, before it was played").toBe(true)
    await rigStart(page, "Mount Top")   // a rigged start, never a weak spot (its kicker names the spot)
    await page.evaluate(() => (window as W).__neural.resetRoll()); await j.advance(300)
    expect(await center(page), "the next start: nothing was started before it").toMatch(/^Starting the roll/)
    await expect.poll(async () => { await j.advance(300); return page.evaluate(() => { const a = (window as W).__neural; return (a.optionIdxs || []).length > 0 && a._arriveGlideUntil == null }) },
      { message: "premise: that roll is past its start, its hand dealt", timeout: 20_000 }).toBe(true)
    await j.advance(500)
    await page.keyboard.press("Escape"); await j.advance(200)
    await rigStart(page, "Mount Top")
    await page.evaluate(() => (window as W).__neural.resetRoll()); await j.advance(300)
    expect(await center(page), "after a roll played, the next start is a restart").toMatch(/^Restarting the roll/)
  })

  test("a right or a middle click on the map, bare or on a place, is not a press: the roll goes on", async ({ page }) => {
    test.skip(v.touch, "a mouse's buttons")
    const j = journey(page)
    await yours(page, j); await realWait(page)
    const pts = await withPlace(page, j)
    expect([pts.bare, pts.place].every(Boolean), "a bare point and a place on screen").toBe(true)
    for (const button of ["right", "middle"] as const) for (const [what, p] of [["the bare map", pts.bare!], [`a place (${pts.place!.t})`, pts.place!]] as const) {
      await page.mouse.click(p.x, p.y, { button }); await j.advance(100)
      const s = await frame(page)
      expect({ roam: await page.evaluate(() => !!(window as W).__neural._roam), url: /^\/Positions\/Mount\//.test(s.url), hand: s.hand > 0 },
        `a ${button} click on ${what}: the roll goes on, where it was`).toEqual({ roam: false, url: true, hand: true })
    }
  })

  // R2-3 (ESC2-R3, the reader of PR #508): where the context menu opens on mousedown the page may never see the right button's
  // pointerup, so the map keeps that pointer in hand (`ptrs`). Headless Chromium always sends it, so the lost one is made the
  // one way a page can: a right-button pointerdown dispatched on the canvas, with no pointerup after it. The next REAL left
  // click comes from the same pointer (the mouse's id, read from its own pointerdown), and it is a press: it leaves.
  test("a right press whose pointerup never came does not make the next left click a right one: it leaves", async ({ page }) => {
    test.skip(v.touch, "a mouse's buttons")
    const j = journey(page)
    await yours(page, j); await realWait(page)
    const pts = await points(page)
    expect(pts.bare, "a bare point on screen").not.toBeNull()
    await page.mouse.move(pts.bare!.x, pts.bare!.y)
    await page.evaluate(({ x, y }) => {
      const w = window as W
      addEventListener("pointerdown", (e) => { if (e.isTrusted && w.__realId == null) w.__realId = e.pointerId }, { capture: true })
      w.__neural.canvas.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true, pointerId: 1,
        pointerType: "mouse", isPrimary: true, button: 2, buttons: 2, clientX: x, clientY: y }))
    }, pts.bare!)
    await j.advance(100)
    expect(await page.evaluate(() => !!(window as W).__neural._roam), "premise: the right press alone did not leave").toBe(false)
    await leaves(page, j, ROLL[0], () => page.mouse.click(pts.bare!.x, pts.bare!.y), "a left click after a right press with no pointerup")
    expect(await page.evaluate(() => (window as W).__realId), "premise: the left click came from the pointer the map still held").toBe(1)
  })

  // F3: the shown-place exemption (`_shownNode`, pressed as named) is for that place alone; during its camera lease a press on
  // ANOTHER place leaves as anywhere in a roll
  test("while a place is shown on the map (its camera lease), a press on another place leaves the roll", async ({ page }) => {
    const j = journey(page)
    await yours(page, j); await realWait(page)
    const a0 = await withPlace(page, j)
    expect(a0.place, "premise: a place to show").not.toBeNull()
    const shownIdx = a0.place!.idx
    await page.evaluate((i) => (window as W).__neural._showPlace(i), shownIdx)   // a Last rolls row's "Show on the map"
    await j.advance(1200); await realWait(page)
    const sh = await page.evaluate(() => { const a = (window as W).__neural, n = a._shownNode(); return n ? { idx: n.idx, pi: n.pi } : null })
    expect(sh?.idx, "premise: the place is shown, its lease live").toBe(shownIdx)
    const pts = await points(page, [sh!.idx, sh!.pi])
    expect(pts.place, "another place on screen").not.toBeNull()
    await leaves(page, j, ROLL[0], () => press(page, v.touch, pts.place), `a press on another place (${pts.place.t}) while ${a0.place!.t} is shown`)
  })

  // F9 (drawer shut): a session's rings (`_sessionNodes`) under a shut drawer mark nothing open (every way back in retires it)
  test("a session's rings left on the map by a shut drawer go with the close", async ({ page }) => {
    const j = journey(page)
    await yours(page, j)
    await page.evaluate(() => (window as W).__neural.openSession("explored", "Explored"))
    await j.advance(300); await realWait(page)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return !!a.deckShown && (a._sessionNodes || []).length > 0 }), "premise: a session open, its places ringed").toBe(true)
    await page.keyboard.press("Escape"); await j.advance(300); await realWait(page)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { drawer: !!a.deckShown, rings: (a._sessionNodes || []).length > 0, roll: !a._roam } }),
      "premise: Esc shut the drawer; the rings stay on the roll's map").toEqual({ drawer: false, rings: true, roll: true })
    await page.keyboard.press("Escape"); await j.advance(100)
    await bareMap(page, "Esc with a shut session's rings")
    expect(await page.evaluate(() => (window as W).__neural._sessionNodes), "no session rings: `draw()` rings `_sessionNodes`").toBeNull()
  })

  // F9 (drawer open), since UXLAB #25, U259 a and PR #513's M2: beside a session's list a press on the map closes the drawer
  // (U259 a: with a page open, the bare map's first click closes only the drawer, a second closes the page; a list is not a
  // deck), and during a live roll that first press does nothing else (M2: "it starts no new roll and throws nothing away"): the
  // roll and its page go on, the place, the hand and the session's rings stay (the shut drawer's, F9 above), no roll beat and
  // nothing filed, 3 s on. The SECOND press is ESC2's, the drawer shut: it leaves the roll, the shut drawer's rings go with it
  // (F9 above), and the whole map is framed on the whole screen (no drawer beside it: the pull-back's box from 0). Before #25
  // one press did both, the drawer kept and the map framed beside it: that framing is Master the game's now (below), the
  // drawer that keeps. (The CI triage of run 47898072344 wrote and ran these claims on c86c6e24a's bundle, all green.)
  test("with the drawer open on a session, the first press on the bare map only closes the drawer: the roll goes on, the rings stay; the second leaves the roll", async ({ page }) => {
    test.skip(v.touch, "at 390 the drawer is the screen: a press beside it shuts it and does nothing else (SIDE-R2 P1)")
    const j = journey(page)
    await yours(page, j)
    await page.evaluate(() => (window as W).__neural.openSession("explored", "Explored"))
    await j.advance(300); await realWait(page)
    const rings0 = await page.evaluate(() => ((window as W).__neural._sessionNodes || []).length)
    expect(rings0, "premise: a session open, its places ringed").toBeGreaterThan(0)
    const s0 = await page.evaluate(() => { const a = (window as W).__neural; return { here: a.currentPos, edge: Math.round(a.drillRef.current.getBoundingClientRect().right) } })
    expect(s0.edge, "premise: the drawer docked on the left").toBeGreaterThan(200)
    const pts = await points(page), url0 = await page.evaluate(() => location.pathname)
    expect(pts.bare, "a bare point beside the drawer").not.toBeNull()
    const b0 = await beatN(page), rows0 = await lastRolls(page)
    await press(page, false, pts.bare!)
    await j.advance(300)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { roam: !!a._roam, drawer: !!a.deckShown, url: location.pathname, rings: (a._sessionNodes || []).length } }),
      "the drawer closes and nothing else: the roll and its page go on, the rings stay").toEqual({ roam: false, drawer: false, url: url0, rings: rings0 })
    await j.advance(2700)   // 3 s on: as long as a press's pull-back runs (NG_ESC_PULL, 2.5 s), and nothing of the first comes late
    const s1 = await page.evaluate(() => { const a = (window as W).__neural; return { roam: !!a._roam, drawer: !!a.deckShown, url: location.pathname, rings: (a._sessionNodes || []).length, here: a.currentPos, hand: (a.optionIdxs || []).length > 0 } })
    expect({ roam: s1.roam, url: s1.url, drawer: s1.drawer }, "the first press closes only the drawer: the roll and its page stay (U259 a; M2)").toEqual({ roam: false, url: url0, drawer: false })
    expect({ rings: s1.rings, here: s1.here, hand: s1.hand }, "nothing thrown away: the session's rings, the place and the hand").toEqual({ rings: rings0, here: s0.here, hand: true })
    expect((await beatsSince(page, b0)).filter((b: string) => ROLL_BEATS.includes(b) || b === "roll_archived" || b === "roll_discarded"), "no new roll, nothing filed").toEqual([])
    expect(await lastRolls(page), "Last rolls' rows").toBe(rows0)
    const pts2 = await points(page)
    expect(pts2.bare, "a bare point for the second press").not.toBeNull()
    await leaves(page, j, ROLL[0], () => press(page, false, pts2.bare!), "the second press on the bare map")
    const s2 = await page.evaluate(() => {
      const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), k = a.W / a.cam.vw, LY = a._LY || ((n: W) => n.y)
      const ns = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx))
      const xs = ns.map((n: W) => rect.left + a.W / 2 + (n.x - a.cam.cx) * k), ys = ns.map((n: W) => rect.top + a.H / 2 + (LY(n) - a.cam.cy) * k)
      return { ringsNull: a._sessionNodes == null, minX: Math.round(Math.min(...xs)), maxX: Math.round(Math.max(...xs)), minY: Math.round(Math.min(...ys)), maxY: Math.round(Math.max(...ys)) }
    })
    expect(s2.ringsNull, "the shut drawer's session rings go with the close (as \"a session's rings left on the map by a shut drawer\")").toBe(true)
    const vp = page.viewportSize()!
    expect([s2.minX >= -2, s2.maxX <= vp.width + 2, s2.minY >= 62, s2.maxY <= vp.height + 2], `the whole map framed on the whole screen (${s2.minX}..${s2.maxX}, ${s2.minY}..${s2.maxY})`).toEqual([true, true, true, true])
    // ...AND AT THE WHOLE SCREEN'S SIZE (R9x, at the foot): the pull-back fits every place at padding 1.3 in the box from 0 to W
    // under the top row, so a map wider than that box's shape (its width binds the fit, whatever the scale) is W / 1.3 wide. Inside
    // the screen alone, a map framed beside the shut drawer's last edge passed (830 px of 1108 at 1440). Tolerance: 1% of the fit,
    // from the clean build's numbers (the foot).
    const wide = s2.maxX - s2.minX, fit = vp.width / 1.3
    expect(wide / (s2.maxY - s2.minY), "premise: the map is wider than the screen's shape under the top row, so its width binds the fit").toBeGreaterThan(vp.width / (vp.height - 64))
    expect(Math.abs(wide - fit), `the whole map as wide as the whole screen's fit, W / 1.3 = ${fit.toFixed(1)} px (it spans ${wide})`).toBeLessThanOrEqual(fit * 0.01)
  })

  // F7 and R9: where the drawer KEEPS (Master the game, `_keepDrawer`) a press on the bare map during a roll leaves the roll as
  // the bare map does (ESC2) and the drawer stays: U258 a (owner, 7 Dec 2026: during Master the game a click on the map leaves
  // the drawer, its card and session alone) and U258-R1 (a press on a place there is a press on the bare map), so the press is
  // `_tapBackground`'s, the page closing and the session kept (`attachInput` `end`). The whole map is framed in the part of the
  // screen beside the drawer: the framing assertions the drawer-open session test carried before UXLAB #25, moved here verbatim.
  test("with Master the game open, a press on the bare map leaves the roll: the drawer stays, and the whole map is framed beside it", async ({ page }) => {
    test.skip(v.touch, "at 390 the drawer is the screen: a press beside it is the drawer's own (SIDE-R2 P1)")
    const j = journey(page)
    await yours(page, j)
    await j.openCorridor()
    await j.advance(300); await realWait(page)
    const rings0 = await page.evaluate(() => ((window as W).__neural._sessionNodes || []).length)
    // dev's premise, moved here with the framing (the move had dropped it, so "its rings stay" could hold as 0 == 0)
    expect(rings0, "premise: a session open, its places ringed").toBeGreaterThan(0)
    const edge = await page.evaluate(() => Math.round((window as W).__neural.drillRef.current.getBoundingClientRect().right))
    expect(edge, "premise: the drawer docked on the left").toBeGreaterThan(200)
    expect(await page.evaluate(() => !!(window as W).__neural._roam), "premise: the roll is on").toBe(false)
    const pts = await points(page)
    expect(pts.bare, "a bare point beside the drawer").not.toBeNull()
    await press(page, false, pts.bare!)
    await j.advance(3000)   // NG_ESC_PULL is 2.5 s; nothing pressed meanwhile (a press stops the pull, `_pullStop`)
    const s = await page.evaluate(() => {
      const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), k = a.W / a.cam.vw, LY = a._LY || ((n: W) => n.y)
      const xs = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => rect.left + a.W / 2 + (n.x - a.cam.cx) * k)
      const ys = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => rect.top + a.H / 2 + (LY(n) - a.cam.cy) * k)
      return { roam: !!a._roam, url: location.pathname, drawer: !!a.deckShown, shown: a._sessionShown(), rings: (a._sessionNodes || []).length,
        minX: Math.round(Math.min(...xs)), maxX: Math.round(Math.max(...xs)), minY: Math.round(Math.min(...ys)), maxY: Math.round(Math.max(...ys)) }
    })
    expect({ roam: s.roam, url: s.url, drawer: s.drawer }, "the roll left, the drawer open beside the map").toEqual({ roam: true, url: "/", drawer: true })
    expect({ shown: s.shown, rings: s.rings }, "the session the drawer shows is open: its rings stay").toEqual({ shown: true, rings: rings0 })
    const vp = page.viewportSize()!
    expect(s.minX, `every place of the map beside the drawer (its edge at ${edge} px; the map spans ${s.minX}..${s.maxX})`).toBeGreaterThanOrEqual(edge - 2)
    expect(s.maxX, "and inside the screen").toBeLessThanOrEqual(vp.width + 2)
    expect([s.minY >= 62, s.maxY <= vp.height + 2], `under the top row and inside the screen (${s.minY}..${s.maxY})`).toEqual([true, true])
  })

  // THE MOMENTUM POP (`_comboPop`): its fade is a 1.15 s CSS animation on the wall clock, its removal a game-clock timer that
  // the close drops (`clearTimers`). The momentum moment above presses after the surfaces' rest, when the fade has run out,
  // so this one presses while the pop is up: the close takes it at once, and it does not finish its fade on the bare map
  test("Esc while the momentum pop is up takes it at once", async ({ page }) => {
    const j = journey(page)
    await yours(page, j)
    await answerRight(page, j); await nextPlace(page, j); await answerRight(page, j)
    await expect.poll(async () => (await frame(page)).momentum.some((t: string) => /^MOMENTUM ×2/.test(t)),
      { message: "premise: the pop up (MOMENTUM ×2, its name)", timeout: 2_000 }).toBe(true)
    await page.keyboard.press("Escape")
    await j.advance(100)
    expect(await page.evaluate(() => !!(window as W).__neural._roam), "the roll left").toBe(true)
    expect((await frame(page)).momentum, "+0.1 s: no momentum chip or pop").toEqual([])
  })

  // THE OUTCOME FLASH (`flashFx`: a tint over the whole map, faded by `updateFlash` over 1.1 s of the game clock, which runs in
  // free roam too, so a close that left it would let it finish on the bare map). No moment above has one up when it presses
  // (the moments come to rest first), so this one presses while it is: a move landed that moved the value 0.02 or more
  test("Esc while the outcome flash is up takes it at once", async ({ page }) => {
    const j = journey(page)
    await yours(page, j)
    let up = false
    for (let k = 0; k < 4 && !up; k++) {
      const t = await page.evaluate(() => { const a = (window as W).__neural; for (const i of a.optionIdxs || []) if (a.nodes[i].ty === "transitions") return a.nodes[i].t; return "" })
      expect(t, "premise: a transition to play").toBeTruthy()
      await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.rig("opp-finish", [0.99])
      await j.pick(t)
      for (let i = 0; i < 80 && !up; i++) { await j.advance(50); up = await page.evaluate(() => !!(window as W).__neural.flash) }
      if (!up) await j.nextHand()
    }
    expect(up, "premise: an outcome flash up").toBe(true)
    expect((await frame(page)).flash, "premise: its tint drawn").not.toBe("0")
    await page.keyboard.press("Escape")
    await j.advance(100)
    expect(await page.evaluate(() => !!(window as W).__neural._roam), "the roll left").toBe(true)
    const s = await frame(page)
    expect({ flash: s.flash, dim: s.dim }, "+0.1 s: no outcome flash, no slow-motion dim").toEqual({ flash: "0", dim: false })
  })
})

// RED-PROOF (v1.359.0; each one replacement in neural/src, rebuilt into the served bundle under the build lock, the named
// tests run at both sizes, the source restored and rebuilt after; every red at the claim it names, none at a premise):
//  K1  `_bareMap` without `introDone = true`: red at all four "at the intro, before the start is picked" (+1 s: the boot's
//      intro hands over anyway, the centre back: a late arrival)
//  K2b `_bareMap` without `_endArrival`: red at all six "at Starting the roll, the camera flying in" (+0.1 s: the start node
//      still named, "position:Mount Top")
//  K6  `_closePage` without `_pullBack`: red at the same six (the start node's drawn radius grows after the press: 8.5 to
//      73.7 px at 1440, 2.3 to 20.0 at 390: the camera still flying in)
//  K2  no node's light cleared: red at "Esc at your turn" and "…the end screen's verdict", both sizes (+0.1 s: lit nodes still
//      named, "lit:Cross Collar Choke from Mount", "lit:S-Mount Transition": a highlight left)
//  K8  the opponent's ended chain kept: red at all four "Esc / a press on the bare map at his turn" ("chain:Mount Top")
//  K3  the announcer not hidden: red at both "Esc at his turn" ("Your Gift Wrap failed / Opponent goes for …")
//  K9  `_bareMap` without its centre line: red at 22, every start and restart moment, both sizes (+0.1 s: "Starting the
//      roll / Mount", "Restarting the roll / …" still up)
//  K3b the notice queue not held (`_rewardBare` unread): red at both "a notice held by his turn…" (a toast up at +0.1 s)
//  K3c the hold never lifted (`_noticesBack` empty): red at both "a notice up on your turn…" (the next roll never shows it)
//  K4  `_enterRoam` without `_putReaderAway(true)`: red at both "Esc at your turn" (the page left open: 11 article
//      sections and the index)
//  K5  the node branch never leaves (`if (false)`): red at all six node presses at your turn (another place, a move of your
//      hand, the node you stand on: the address the node's)
//  K5b `_tapBackground` without `_closePage`: red at both "a press on the bare map at your turn" (the click path not wired:
//      the address the place's)
//  K7  the held board not exempt: red at both "a place's board held before its first move…" (one press left instead of
//      staging)
// NON-KILL here: none of the 13. The one that moved is restart-notice.spec.ts's M2 (`clearTimers`' end-screen lines), named
// there.
// ROUND 2 (the reader of PR #508), each as above:
//  R1  `_closePage` without its map check: red at both "before the map exists…" (the press and the Esc throw "Cannot read
//      properties of undefined (reading 'filter')" in `_pullBack`)
//  R2  `_bareMap` without the win bar's line: red at all four "…its Win % on the win bar" (+0.1 s: "Win 90%", the marker up);
//      WINBAR3 (v1.415.0): the line is `_publishWinView(null)`, the moment "…its Win % worked out"; re-run (winbar3-baremap-keeps-view,
//      1440): red at "no win bar, and the state's Win % blank as free roam has it"
//  R2b the label left, the marker hidden; R2c the marker left (`adv.shown` kept): RETIRED with the bar (WINBAR3), their code
//      gone. R2b's finding stands for the view: a value refresh landing after the close repaints it through the value painter
//      (`_publishWinView(complete ? snapshot : null)`, no cards left: blank), a second writer on its own timing
//  R3  `_bareMap` without momentum's line: red at all four "…momentum ×2…" ("×2momentum · +3%")
//  R3b the pop left (its removal timer goes with `clearTimers`): red at both "Esc while the momentum pop is up…" ("MOMENTUM
//      ×2DOUBLE COMBO!…"); green at the momentum moment, whose press comes after the pop's 1.15 s fade (wall clock) has run
//  R4  `_bareMap` without the dim and the flash: red at the four "…the end screen's verdict" (the dim, `_slowmo`) and at both
//      "Esc while the outcome flash is up…"
//  R4b the flash alone left: red at both "Esc while the outcome flash is up…" (+0.1 s: its tint at 0.069); green at every
//      moment, none having a flash up when it presses
//  R5  a shut drawer's session rings kept: red at both "a session's rings left…"
//  R5b every session's rings taken: red at "with the drawer open on a session…" (1440: the rings 0); since PR #513's M2
//      at "with Master the game open…", whose premise "a session open, its places ringed" (dropped in the move, back since
//      the sync of 8 Dec 2026, green) keeps "its rings stay" from holding as 0 == 0; R5b not re-run there
//  R6  the kicker reading `_rollsBegun > 1` again: red at both "a start left before it was played…" ("Restarting the roll /
//      Mount" after a start left unplayed)
//  R6b `_everPlayed` set with any hand dealt (no arrival check): red at the same two
//  R7  no button check: red at "a right or a middle click…" (1440: the right click left the roll)
//  R8  every place exempt while one is shown: red at both "while a place is shown…" (another place, "Chill Dog Top", staged)
//  R9  the pull-back's box from 0: red at "with the drawer open on a session…", since PR #513's M2 "with Master the game
//      open…" (the map spans 346..1454 px, the drawer's edge
//      at 360)
//  (v1.395.0: "with the drawer open on a session…" gained the second press, whose shut drawer's rings are R5's claim and whose
//      whole-screen framing is the pull-back's with no drawer. Run there at 1440x900, each alone after a green control (local
//      config, port 8491, under the lock, 8 Dec 2026; the source restored, the build back byte-identical): R5 red at "the shut
//      drawer's session rings go with the close" (false); K6 (`_closePage` without `_pullBack`) red at "the whole map framed on
//      the whole screen" (-1424..3356, -772..1846: no pull-back); R9x, R9's dual (the pull-back's box beside the drawer's last
//      edge, 360, though it is shut), SURVIVED: the map framed 305..1135 x 255..710, inside the screen at the width beside the
//      drawer, where the fix frames 166..1274 x 179..786; the claim read only that every place is inside the screen)
//  R9x KILLED (v1.395.0, LAB ANSWER 9 a's round, 8 Dec 2026): the claim added after it, "the whole map as wide as the whole
//      screen's fit, W / 1.3", with its premise that the map is wider than the screen's shape under the top row (1108 / 607 =
//      1.83 against 1440 / 836 = 1.72, so its width binds the fit at any scale). The clean build, three runs: 166..1274, 1108 px
//      against 1107.7, 0.3 px off (the two edges rounded); the tolerance, 1% of the fit (11.1 px), is 37 times that, and R9x,
//      run alone after a green control (local config, port 8491, under the lock; the source restored by git checkout and
//      rebuilt, the build back byte-identical by sha256), red there: it spans 830, 277.7 px short (25 times the tolerance).
// NON-KILL here: none (R9x above is killed). R10 (`clearOptions`' countdown release) is named in announcer-coherence.spec.ts,
// M2a-c in restart-notice.spec.ts.
// ROUND 3 (the reader's round 2, R2-3):
//  R11 `aside` set only with no pointer in hand (round 2's line): red at "a right press whose pointerup never came…" (the
//      left click stayed in the roll: the address "/Positions/Mount/Top" at +0.1 s)
