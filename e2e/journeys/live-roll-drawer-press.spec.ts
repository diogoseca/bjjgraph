import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * DURING A LIVE ROLL THE FIRST PRESS ON THE MAP BESIDE THE OPEN DRAWER ONLY CLOSES IT (PR #513's independent reader, M2; the
 * orchestrator's ruling, 7 Dec 2026: "the first press on the map, bare OR on a place, only closes the drawer: it starts no new
 * roll and throws nothing away. The next press does what it does on dev").
 * UXLAB #25 made a press on the map close the drawer, and on a place the press went on, as dev routed it with the drawer open
 * ("the drawer holds the game"): `stageRollAt`, or `openDossier` on the orb you stand on, which also starts a fresh roll. At the
 * roll's zoom that orb is ~150 px across, so a click meant to dismiss the drawer often landed on it and the live roll ended:
 * ESC2's failure mode ("a press meant to leave mostly landed on one and started a new roll"), behind the drawer.
 * A LIVE ROLL is ESC2's ROLL, read in the router (`attachInput`, `end`): one starting or in play, i.e. not free roam or a
 * reference page (`_roam`) and not a board held before its first move (`paused`, never `_played`), where the drawer's own pause
 * (`_paneAutoPaused`, the pause its close gives back) does not count as holding the board. With the drawer shut that press
 * leaves the roll (ESC2); with it open it now only closes the drawer, so the next press is ESC2's, as on dev. ESC2's own
 * exception stands: the place the drawer showed (`_shownNode`, L3's "Show on the map") is pressed as named, in one press
 * (last-rolls-places.spec.ts, "a submission a roll passed through has Show on the map alone": the press on the named place
 * opens its card).
 * THE CLAIMS, at 1440x900 by a real mouse, a roll in play and the drawer opened by its icon (it holds the roll): a press on the
 * orb you stand on, on another place, and on the bare map each closes the drawer and does nothing else: the same roll goes on
 * (the place it stands on, its log, nothing staged, nothing filed, the clock running again). Then, the drawer shut, the next
 * press on a place does what dev does: it leaves the roll (ESC2: free roam, the address the site's root), and the press after
 * that, in free roam, stages the place.
 * THE CHECKERS OF THE FIXES (two more roads into the same press, each a live roll the first cut let through):
 *  - a press that shuts a menu (the badge's until v1.409.0, SIDE2; a list menu over the drawer since, `j.openListMenu`) over a
 *    live roll beside the open drawer: it was "spent", and a spent press went on
 *    to the place, filing the roll and staging a fresh one; now it shuts the menu and nothing else (only a film's spent press,
 *    which ended the film, goes on: map-press-closes-page.spec.ts, BGCLOSE-R1's F6);
 *  - a mouse resting on another place beside the drawer names it (the hover's look, `ngHoverLook`, while the drawer holds the
 *    clock), and the named place counted as one the drawer had shown (L3's exception), so a press on it filed the roll.
 * MUTANTS (red here by name after a clean control): the router's place branch routed as before with the drawer open (dev's
 * `!this.deckShown` in ESC2's test, the drawer's pause counted) → "the orb you stand on: the drawer closes, and the same roll
 * goes on"; every spent press exempt (`!(spent && this.deckShown)`, the first cut) → "a press that
 * shuts the menu shuts it, and the same roll goes on"; a hover's look exempt as a shown place → "the place a resting mouse
 * named: the drawer closes, and the same roll goes on".
 */

type W = any
test.use({ viewport: { width: 1440, height: 900 } })

const roll = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, beats = ((a.beats || []) as W[]).map((b) => b.beat as string)
  return {
    drawer: !!a.deckShown, stands: a.currentPos as number, log: ((a.rollLog || []) as W[]).map((h) => h.key as string).join(" > "),
    played: !!a._played, running: !a.paused, roam: !!a._roam,
    staged: beats.filter((b) => b === "roll_staged").length, filed: beats.filter((b) => b === "roll_archived" || b === "roll_discarded" || b === "roam_entered").length,
  }
})

/** A point on the map beside the drawer (when it shows) where the app's own picker finds `want` ("own": the orb the roll stands
 *  on; "other": a place that is not it, either half; "bare": no place). */
const point = (page: Page, want: "own" | "other" | "bare") => page.evaluate((want) => {
  const a = (window as W).__neural, was = a._hover
  const left = a.deckShown ? document.querySelector(".ng-explorer")!.getBoundingClientRect().right : 0
  const own = new Set([a.currentPos, a.focusIdx].flatMap((i: number) => (a.nodes[i] ? [i, a.nodes[i].pi] : [])))
  try {
    for (let y = 110; y < innerHeight - 110; y += 13) for (let x = innerWidth - 40; x > left + 6; x -= 7) {
      if (document.elementFromPoint(x, y) !== a.canvasRef.current) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      const i = a._hover ? a._hover.idx : -1
      if (want === "bare" ? i < 0 : want === "own" ? i === a.currentPos : i >= 0 && !own.has(i)) return { at: [x, y] as [number, number], idx: i }
    }
    return null
  } finally { a._hover = was }
}, want)

async function press(page: Page, j: ReturnType<typeof journey>, want: "own" | "other" | "bare", what: string) {
  const p = await point(page, want)
  expect(p, `premise: ${what} on the map, the map itself under it`).not.toBeNull()
  await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
  if (want !== "bare") expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return h ? h.idx : -1 }), `premise: the map names ${what} under the pointer`).toBe(p!.idx)
  await page.mouse.click(...p!.at); await j.advance(300)
  return p!
}

test("during a live roll the first press on the map beside the open drawer only closes it; the next does what dev does (M2)", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(1500)
  const live = await roll(page)
  expect({ running: live.running, played: live.played, roam: live.roam, drawer: live.drawer }, "premise: a roll in play, the drawer shut").toEqual({ running: true, played: true, roam: false, drawer: false })
  for (const [want, what] of [["own", "the orb you stand on"], ["other", "another place"], ["bare", "the bare map"]] as const) {
    await j.clickByMouse(".ng-logo", "the drawer icon")
    expect(await roll(page), `premise: ${what}: the drawer holds the roll`).toEqual({ ...live, drawer: true, running: false })
    await press(page, j, want, what)
    expect(await roll(page), `${what}: the drawer closes, and the same roll goes on`).toEqual(live)
    await expect(page.locator('[data-reader][data-reader-ready="true"]'), `${what}: its page still shown`).toBeVisible()
  }
  // THE NEXT PRESS, THE DRAWER SHUT: what dev does there (ESC2, during a roll a press on a place leaves it)
  const path0 = await page.evaluate(() => location.pathname)
  expect(path0, "premise: the page of a place is open").not.toBe("/")
  await press(page, j, "other", "a place, the drawer shut")
  expect({ roam: (await roll(page)).roam, staged: (await roll(page)).staged }, "the next press does what dev does: it leaves the roll (ESC2), staging nothing").toEqual({ roam: true, staged: live.staged })
  await expect.poll(() => page.evaluate(() => location.pathname), { message: "and closes its page (BGCLOSE)" }).toBe("/")
  const there = await press(page, j, "other", "a place, in free roam")
  const now = await page.evaluate(() => { const a = (window as W).__neural; return { focus: a.focusIdx as number, staged: a._staged != null } })
  expect({ staged: (await roll(page)).staged - live.staged, there: (now.focus === there.idx || now.focus === (await page.evaluate((i) => (window as W).__neural.nodes[i].pi, there.idx))) && now.staged },
    "and the press after, in free roam, stages the place").toEqual({ staged: 1, there: true })
  expect(errors, "no page error").toEqual([])
})

test("a press that shuts a menu over a live roll beside the open drawer shuts the menu and does nothing else", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(1500)
  const live = await roll(page)
  expect({ running: live.running, played: live.played, roam: live.roam }, "premise: a roll in play").toEqual({ running: true, played: true, roam: false })
  await j.clickByMouse(".ng-logo", "the drawer icon")
  const p = await point(page, "own")
  expect(p, "premise: the orb you stand on, beside the drawer").not.toBeNull()
  await j.openListMenu()   // a menu over the drawer: the badge's until v1.409.0 (SIDE2), a list menu since, the one menu left that spends its press
  await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
  await page.mouse.click(...p!.at); await j.advance(300)
  await expect(page.locator("[data-list-picker]"), "the press shuts the menu").toHaveCount(0)
  expect(await roll(page), "a press that shuts the menu shuts it, and the same roll goes on").toEqual({ ...live, drawer: true, running: false })
  expect(errors, "no page error").toEqual([])
})

test("a place a resting mouse named beside the open drawer: the first press on it only closes the drawer", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(1500)
  const live = await roll(page)
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await j.advance(1500)   // the map's glide beside the opened drawer ends before a place is aimed at
  const p = await point(page, "other")
  expect(p, "premise: another place beside the drawer").not.toBeNull()
  await page.mouse.move(p!.at[0] - 20, p!.at[1] - 20); await page.mouse.move(...p!.at)
  // the hover settles (0.4 s) and its look frames the place it rests on
  for (let k = 0; k < 40 && !(await page.evaluate(() => (window as W).__neural._shown?.by === 2)); k++) { await j.advance(100); await page.waitForTimeout(30) }
  await j.advance(600)
  const named = await page.evaluate(() => {
    const a = (window as W).__neural, was = a._hover, n = a._shownNode(), by = a._shown?.by ?? null
    if (!n) return { at: [0, 0] as [number, number], under: -1, canvas: false, shown: null, by }
    const r = a.canvasRef.current.getBoundingClientRect(), k = a.W / a.cam.vw, ly = a._LY || ((q: W) => q.y)
    const x = Math.round(r.left + a.W / 2 + (n.x - a.cam.cx) * k), y = Math.round(r.top + a.H / 2 + (ly(n) - a.cam.cy) * k)
    try {
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      return { at: [x, y] as [number, number], under: a._hover ? a._hover.idx : -1, canvas: document.elementFromPoint(x, y) === a.canvasRef.current, shown: n.idx as number, by }
    } finally { a._hover = was }
  })
  expect({ named: named.shown != null && named.under === named.shown, canvas: named.canvas, by: named.by }, "premise: the resting mouse named a place (the hover's look), drawn beside the drawer")
    .toEqual({ named: true, canvas: true, by: 2 })
  await page.mouse.move(named.at[0] + 20, named.at[1] + 20); await page.mouse.move(...named.at)
  await page.mouse.click(...named.at); await j.advance(300)
  const r = await roll(page)
  expect({ drawer: r.drawer, stands: r.stands, log: r.log, staged: r.staged, filed: r.filed, roam: r.roam }, "the place a resting mouse named: the drawer closes, and the same roll goes on")
    .toEqual({ drawer: false, stands: live.stands, log: live.log, staged: live.staged, filed: live.filed, roam: false })
  expect(errors, "no page error").toEqual([])
})
