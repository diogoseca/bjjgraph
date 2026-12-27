import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE OTHER SIDE OF THE PLACE A ROLL BEGINS AT IS ONE PRESS AWAY (v1.430.2, `_otherSide`).
 * The front page deals a first place. A press on the pair's other orb left the roll for the bare map, where on a page opened by its
 * address the same press reads the other side: a dealt hand counts as played as soon as the clock runs over it. Now, until something is
 * played, that press reads the other side in a rolled place too.
 *
 * THE CLAIMS, by a real mouse at 1280x800 and 1440x900 and a real touch at 390x631, from the top and from the bottom:
 *  1. one press on the other orb: its address, its seat, its page, a held board with its hand; and the way back is one press too;
 *  2. every point of the other orb's drawn disc does it (the centre and eight points near its edge, each on a fresh roll);
 *  3. a resting mouse lights that orb, as a press there selects it;
 *  4. the roll given up had no move: no row in Last rolls, nothing in the day's count, and what the browser stores is as it was, leaf by
 *     leaf, but for the side now read, which joins the places seen as on any page that is read (and the text's own two clocks);
 *  5. the orb you stand on still leaves the roll, and so does the other orb once a move was played, though it missed and left the player
 *     where they stood (one state in the log: the commit alone says it).
 * WHERE THE REST IS READ: the states a browser is not needed for (the drawer open, a verdict, a second place, the pair drawn as one orb,
 * another place) in tests/hover_light.test.mjs; the bare map and another place, pressed, in esc-leaves-roll.spec.ts; a second place reached,
 * then the other orb pressed, in reading-meter.spec.ts ("its other side, Back onto it and a reload").
 * Mutants: `other-side-*` in tests/artifacts/neural_app_mutants.mjs.
 */
type W = any
type J = ReturnType<typeof journey>
const VIEWS = [{ width: 1280, height: 800, touch: false }, { width: 1440, height: 900, touch: false }, { width: 390, height: 631, touch: true }] as const
const SIDES = ["Top", "Bottom"] as const, other = (s: string) => s === "Top" ? "Bottom" : "Top"
const PLACE = "Side-Control"

/** What stands: the address, the seat, the board, the roll. */
const now = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { path: location.pathname, seat: a.currentPos >= 0 ? a.nodes[a.currentPos]?.role ?? null : null, plays: a.playerRole, roam: !!a._roam, held: !!a.paused && !a._played,
    hand: (a.optionIdxs || []).length > 0 }
})
/** The two orbs as the last frame drew them: where, and how wide (`_nodeHalfW`, the bare shape). The harness visitor's patch is a notice that
 *  lies over them on a phone; it is put away by its own cross first. */
async function orbs(page: Page, j: J) {
  await j.dismissReward("a patch over the pair")
  return page.evaluate(() => {
    const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, n = a.nodes[a.currentPos]
    const at = (q: W) => ({ idx: q.idx as number, x: c.left + a.W / 2 + (q.x - a.cam.cx) * s, y: c.top + a.H / 2 + (a._LY(q) - a.cam.cy) * s, r: a._nodeHalfW(q, s, a._nodeK, a._lodK, true) as number })
    return { own: at(n), other: at(a.nodes[n.pi]), apart: a._lodK as number }
  })
}
/** A roll of the app's own at Side Control, on this side, its hand dealt, the clock running and nothing played. */
async function dealt(page: Page, j: J, side: string, again = false) {   // (`again`: from a held board)
  await page.evaluate(() => { const a = (window as W).__neural; if (a._rig) a._rig.role = [] })   // (`land` queues a draw of its own behind this one)
  await j.rig("role", [side === "Top" ? 0 : 0.9])
  if (again) await page.evaluate(() => { const a = (window as W).__neural; a.optionIdxs = []; a.setPaused(false); a.rigStart(a.nodes.findIndex((n: W) => n.t === "Side Control Top")); a.startRoll() })
  await j.land("Side Control Top")
  await j.readerLayoutSettled()
  for (let i = 0; i < 60 && await page.evaluate(() => { const a = (window as W).__neural; return !!a._camOpen || a.camTarget && Math.abs(a.camTarget.vw - a.cam.vw) > a.cam.vw / 200 }); i++) await j.advance(100)
  await j.advance(300)
  expect(await now(page), `premise: a roll at Side Control, ${side}, its hand dealt and the clock running`)
    .toEqual({ path: `/Positions/${PLACE}/${side}`, seat: side.toLowerCase(), plays: side.toLowerCase(), roam: false, held: false, hand: true })
  const o = await orbs(page, j)
  expect(o.apart, "premise: the two orbs are drawn apart").toBeGreaterThan(0.95)
  return o
}
/** Pressed where the map itself is on top. */
async function press(page: Page, touch: boolean, x: number, y: number) {
  expect(await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y) as W; return e === (window as W).__neural.canvas ? "the map" : e?.outerHTML.slice(0, 200) }, [x, y]),
    `premise: on top at (${x.toFixed(0)}, ${y.toFixed(0)})`).toBe("the map")
  if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y)
}
const reads = (side: string) => ({ path: `/Positions/${PLACE}/${side}`, seat: side.toLowerCase(), plays: side.toLowerCase(), roam: false, held: true, hand: true })
/** Everything the browser stores, the places seen apart, without the two clocks that say when the text was written. */
const stored = (page: Page) => page.evaluate(() => {
  const all: W = Object.fromEntries(Object.keys(localStorage).sort().map((k) => { const t = localStorage.getItem(k)!; try { return [k, JSON.parse(t)] } catch { return [k, t] } }))
  const own = all["bjj-neural-owner:guest:progress"], seen = own.blob.explored
  delete own.savedAt; delete own.blob.updatedAt; delete own.blob.explored
  return { rest: all, seen: seen as string[] }
})
const filed = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { rows: (a._pastRolls || []).length, days: JSON.stringify(a._rollDays || {}),
  beats: (a.beats || []).map((b: W) => b.beat).filter((b: string) => b === "roll_archived" || b === "roll_discarded") } })

for (const v of VIEWS) test.describe(`${v.width}x${v.height}, ${v.touch ? "touch" : "mouse"}`, () => {
  test.use({ viewport: { width: v.width, height: v.height }, ...(v.touch ? { hasTouch: true, isMobile: true } : {}) })

  for (const side of SIDES) test(`a roll begins at the ${side}: one press on the other orb reads the other side, and one press goes back`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    const o = await dealt(page, j, side)
    await j.advance(3000); await page.waitForTimeout(600)   // what the landing itself had to store is stored (its savers wait half a second)
    const keep = await stored(page), before = await filed(page)
    if (!v.touch) {
      await page.mouse.move(o.other.x - 60, o.other.y - 60); await page.mouse.move(o.other.x, o.other.y); await j.advance(100)
      expect(await page.evaluate(() => (window as W).__neural._lastHoverLit), "a resting mouse lights the other orb").toBe(o.other.idx)
    }
    await press(page, v.touch, o.other.x, o.other.y)
    await j.advance(300)
    expect(await now(page), "one press reads the other side: its address, its seat, its hand, the board held").toEqual(reads(other(side)))
    await j.readerLayoutSettled()
    await j.advance(3000); await page.waitForTimeout(600)
    expect(await filed(page), "the roll given up had no move: no row in Last rolls, nothing in the day's count").toEqual({ ...before, beats: [...before.beats, "roll_discarded"] })
    const kept = await stored(page)
    expect(kept.rest, "what the browser stores is as it was").toEqual(keep.rest)
    expect([keep.seen, kept.seen], "but for the side now read, among the places seen").toEqual([[`Side Control|${side}`], [`Side Control|${side}`, `Side Control|${other(side)}`]])
    const b = await orbs(page, j)
    await press(page, v.touch, b.other.x, b.other.y)
    await j.advance(300)
    expect(await now(page), "and one press goes back").toEqual(reads(side))
  })

  test("the whole drawn disc of the other orb is pressed as that orb, each point on a fresh roll", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    const got: string[] = [], points = [[0, 0], ...Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)])]
    let left = true   // the page is fresh, or a press closed it: a roll of the page's own beginning; else one more from the held board
    for (const [k, [dx, dy]] of points.entries()) {
      if (left && k) await j.boot("/")
      const side = SIDES[k % 2], { other: o } = await dealt(page, j, side, !left)
      await press(page, v.touch, o.x + dx * o.r * 0.9, o.y + dy * o.r * 0.9)
      await j.advance(300)
      const s = await now(page)
      left = s.roam
      if (s.path !== `/Positions/${PLACE}/${other(side)}` || !s.held) got.push(`${side}, (${dx.toFixed(2)}, ${dy.toFixed(2)}) of ${o.r.toFixed(1)} px: ${JSON.stringify(s)}`)
    }
    expect(got, `none of ${points.length} presses on the disc leaves the roll`).toEqual([])
  })

  test("the orb you stand on leaves the roll, and so does the other one after a move that missed where you stood", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    const o = await dealt(page, j, "Top")
    await press(page, v.touch, o.own.x, o.own.y)
    await j.advance(300)
    expect(await now(page), "the orb you stand on: the bare map").toMatchObject({ path: "/", roam: true })
    await j.boot("/")
    await dealt(page, j, "Top")
    // a committed move, still in the player's own place: the log has its one state, and only the commit says that something was played
    await page.evaluate(() => { const a = (window as W).__neural; a._optPick(a._optList[0]) })
    await j.advance(50)
    const s = await page.evaluate(() => { const a = (window as W).__neural; return { log: a.rollLog.length, seat: a.nodes[a.currentPos].id, drawer: !!a.deckShown, paused: !!a.paused } })
    expect(s, "premise: a move is on its way, the player still where they stood").toEqual({ log: 1, seat: `Positions/${PLACE}`, drawer: false, paused: false })
    const p = await orbs(page, j)
    expect(p.apart, "premise: the two orbs are drawn apart").toBeGreaterThan(0.95)
    await press(page, v.touch, p.other.x, p.other.y)
    await j.advance(300)
    expect(await now(page), "something was played: the other orb leaves as any place does").toMatchObject({ path: "/", roam: true })
  })
})
