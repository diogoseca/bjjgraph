import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { beginStory, storyTitle } from "../fixtures/intro-story"

/**
 * FROM THE PRESSED CARD TO THE PLACE IT LEADS TO THE ZOOM TURNS AT MOST ONCE (v1.437.2): out, as far as the picture needs, then in. One owner has
 * the camera for that stretch (`_shot`, app.src.jsx; the picture itself is `shot` and `compose`, reader.src.js). Found by playing: under the
 * introduction a countered move on a phone went 147 → 727 → 93 → 1114 → 144 → 224 map units wide, six turns in 15 s, and in an ordinary
 * roll out to 1117 of the map's 1724.
 *
 * WHAT IS MEASURED IS WHAT IS DRAWN: `cam`, after every step of the app's clock, never `camTarget` (CLAUDE.md §6.2). A turn is a change of direction by
 * more than 4 %, so a spring that settles is none. Everything is in times the roll's own zoom (`graphW * ROLL_ZOOM`, `rest`).
 *   · at most one turn, and it is a turn IN          · never wider than three times the rest (`NG_SHOT.max`), 5 % for a flight's swing
 *   · never closer than one stands at rest           · the light that travels is on the screen (0.4 s at most out of it)
 *   · the ring of the chance is all in the map that is to be seen, for as long as its needle runs: the introduction speaks of it
 *   · where the light goes to is never lost in motion (`straight`): once in the strip its dot stays in it, and its distance to where it will stand only shrinks
 *   · and it ends at the roll's own framing of the place, but for who is caught, whose ways out the app frames itself
 * NOT COVERED: the place one is caught in (`straight` leaves a catch out, and is red there without the `if`). The app frames a catch once, for the map as it is
 * then, and holds that for 7 s (`frameNodes`); the ways out come up right after it and nothing brings the place above them: it stands 82 px under the strip's
 * edge at 390x691 and 4 px at 1166x790 until the hold ends, and inside it at 1440x900.
 * Every draw that decides where an exchange goes is rigged, and that it went there is a premise.
 */
type W = any
type Sample = { go: number[]; cam: number[]; aim: number[]; strip: number[]; size: number[]; ring: number | null; t: number; vw: number; head: boolean | null; at: number; opp: boolean; caught: boolean; story: string }

/** One sample of what is drawn, in the page. */
const look = () => {
  const w = window as W
  w.__look = (a: W) => {
    const p = a.pulse && !a.pulse.done ? a.headPos() : null, z = a.W / a.cam.vw, x = p && (p.x - a.cam.cx) * z + a.W / 2, y = p && (p.y - a.cam.cy) * z + a.H / 2
    // the ring of the chance while its needle runs: px from it to the nearest edge of the map that is to be seen (its radius is draw()'s: 22 of the map's units, 44 px at least, 72 at most)
    const n = a._sweep && a.nodes[a._sweep.idx], R = Math.min(72, Math.max(44, 22 * z)), v = n && a._viewRect({ band: true }), rx = n && (n.x - a.cam.cx) * z + a.W / 2, ry = n && (a._LY(n) - a.cam.cy) * z + a.H / 2
    // where the light goes to now, or stands: the move while it waits for its verdict; the place one lands on, or stays in, for a move that has failed can leave one there
    const l = a.pulse, ex = a._execution, to = a.pairMid(a.nodes[l && !l.done ? l.path[l.seg + 1] : ex && !ex.result ? ex.idx : a.currentPos]), view = (c: any) => [c.cx, c.cy, c.vw], b = a._viewRect({ band: true })
    return { go: [to.x, to.y], cam: view(a.cam), aim: view(a.camTarget), strip: [b.left, b.top, b.right, b.bottom], size: [a.W, a.H], ring: n ? Math.round(Math.min(rx - R - v.left, v.right - rx - R, ry - R - v.top, v.bottom - ry - R)) : null, t: a.now, vw: a.cam.vw / (a.graphW * a.ROLL_ZOOM), head: p && x > 0 && x < a.W && y > 0 && y < a.H, at: a.currentPos, opp: a._chain?.opp != null, caught: !!a._dangerSet, story: document.querySelector("#ng-intro [data-words]:not(.ngi-out)")?.textContent || "" }
  }
}
/** The turns of the zoom: the widths at which it changes its direction. */
function turns(S: Sample[]) {
  const out: string[] = []; let lo = S[0].vw, hi = S[0].vw, way = 0
  for (const { vw } of S) {
    if (way >= 0) { hi = Math.max(hi, vw); if (vw < hi / 1.04) { if (way) out.push("in from " + hi.toFixed(2)); way = -1; lo = vw } }
    if (way <= 0) { lo = Math.min(lo, vw); if (vw > lo * 1.04) { if (way) out.push("out from " + lo.toFixed(2)); way = 1; hi = vw } }
  }
  return out
}
/** WHERE THE LIGHT GOES IS NEVER LOST IN MOTION: from when it is first seen in the strip of the map (between a story's bars, above a roll's cards) its dot stays in it, and
 *  goes straight to where it will stand: the distance only shrinks. A leg of the light at a time; the last is the place one lands on, until the end. */
function straight(S: Sample[], what: string) {
  const legs: Sample[][] = []; for (const s of S) { const was = legs.at(-1)?.[0].go; if (was && Math.hypot(was[0] - s.go[0], was[1] - s.go[1]) < 1) legs.at(-1)!.push(s); else legs.push([s]) }
  for (let k = legs.length - 1; k >= 0; k--) if (legs[k].length < 6 && legs.length > 1) legs.splice(k, 1)   // (a frame or two between two lights)
  const on = (s: Sample, [cx, cy, vw]: number[]) => [((s.go[0] - cx) * s.size[0]) / vw + s.size[0] / 2, ((s.go[1] - cy) * s.size[0]) / vw + s.size[1] / 2]
  const far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]); let still = 0
  legs.forEach((leg, k) => {
    const last = k === legs.length - 1, who = `${what}, leg ${k + 1} of ${legs.length}`; let seen = false, out = 0, least = Infinity, grew = 0, stand: number[] | null = null, was = leg[0].strip
    const way = leg.filter((_, i) => i % Math.ceil(leg.length / 14) === 0).map((s) => `${(s.t - leg[0].t).toFixed(1)}s ${on(s, s.cam).map(Math.round)}`).join(" | ") + ` (strip ${leg[0].strip.map(Math.round)})`
    for (const s of leg) {
      if (s.strip.some((v, i) => Math.abs(v - was[i]) > 2)) seen = false; was = s.strip   // (another strip: a story's bars open, the cards come. The camera brings it in again)
      const p = on(s, s.cam), [l, t, r, b] = s.strip, over = Math.max(l - p[0], p[0] - r, t - p[1], p[1] - b); if (over <= 0) seen = true; else if (seen) out = Math.max(out, over)
      // (on the way: where the light meets it. In the place: where the camera is about to bring it, which a new strip may move)
      const rest = last ? on(s, s.aim) : on(leg.at(-1)!, leg.at(-1)!.cam); if (!stand || far(rest, stand) > 2) least = Infinity; else if (last) still++; stand = rest
      const d = far(p, rest); least = Math.min(least, d); grew = Math.max(grew, d - least)
    }
    expect(seen, `${who}: it is seen, and in the strip as it is at last: ${way}`).toBe(true)
    expect(Math.round(out), `${who}: where the light goes never leaves the strip again, px out of it: ${way}`).toBeLessThanOrEqual(2)
    expect(Math.round(grew), `${who}: ...and goes straight to where it will stand, px it went away from there: ${way}`).toBeLessThanOrEqual(8)
  })
  expect(still, `premise, ${what}: frames in the place`).toBeGreaterThan(20)
}
function calm(S: Sample[], what: string, { caught = false, end = true, needle = true } = {}) {
  const until = caught ? S.findIndex((s) => s.caught) : S.length, mine = S.slice(0, until < 0 ? S.length : until), start = S[0].vw, t = turns(S)
  expect(S.length, `premise, ${what}: the frames were looked at`).toBeGreaterThan(60)
  expect(t.length, `${what}: the zoom turns at most once (${t.join(", ")})`).toBeLessThanOrEqual(1)
  expect(t.filter((q) => /^out/.test(q)), `${what}: ...and that turn goes in`).toEqual([])
  expect(Math.max(...mine.map((s) => s.vw)), `${what}: never the whole map, three times the rest at most`).toBeLessThanOrEqual(Math.max(3, start) * 1.05)
  expect(Math.min(...S.map((s) => s.vw)), `${what}: never closer than one stands at rest`).toBeGreaterThanOrEqual(0.97)
  const rings = S.map((s) => s.ring).filter((v) => v != null); if (needle) expect(rings.length, `premise, ${what}: the needle ran`).toBeGreaterThan(10); expect(Math.min(0, ...rings), `${what}: the ring of the chance is never cut off, px over the edge`).toBe(0)
  let off = 0, most = 0, was = S[0].t; for (const s of S) { off = s.head === false ? off + s.t - was : 0; most = Math.max(most, off); was = s.t }
  expect(S.some((s) => s.head != null), `premise, ${what}: a light travelled`).toBe(true); expect(most, `${what}: seconds the light was off the screen`).toBeLessThan(0.4)
  if (!caught) straight(S, what)
  if (end && !caught) expect(S.at(-1)!.vw, `${what}: it ends at the roll's own framing`).toBeLessThan(1.06)
}
/** The way of a move, by the draws. `ty`: what kind of card is pressed. */
const WAYS = {
  "countered, to a place": { draws: { resolve: [0.999], outcome: Array(6).fill(0.95), "opp-finish": [0.999], "opp-pick": [0] }, ty: "transitions", opp: true, caught: false },
  "countered, to a finish": { draws: { resolve: [0.999], outcome: Array(6).fill(0.95), "opp-finish": [0], "opp-sub-pick": [0] }, ty: "transitions", opp: true, caught: true },
  "it works": { draws: { resolve: [0], outcome: Array(6).fill(0) }, ty: "transitions", opp: false, caught: false },
  "an attack is entered": { draws: { resolve: [0], outcome: Array(6).fill(0) }, ty: "submissions", opp: false, caught: false },
} as const
const SIZES = [[390, 691, true], [1166, 790, false], [1440, 900, false]] as const

/** From the press on: every frame until the next hand has stood for 2.5 s. */
const film = (page: Page) => page.evaluate(async () => {
  const w = window as W, a = w.__neural, S: any[] = [w.__look(a)]; let stood = 0, begun = false
  for (let i = 0; i < 900 && stood < 2.5; i++) {
    a.advance(1000 / 30); S.push(w.__look(a)); if (i % 2) await new Promise((ok) => setTimeout(ok, 4)); begun ||= !!a._execution
    const live = begun && !a._execution && !(a.pulse && !a.pulse.done) && (a._optionCards || []).some((c: any) => c.card?.isConnected && !c.opt.threat)
    stood = live ? stood + 1 / 30 : 0
  }
  return S
})
const press = (page: Page, of: { ty?: string; action?: string }) => page.evaluate(({ ty, action }) => {
  const a = (window as W).__neural, c = a._optionCards.find((c: any) => !c.opt.threat && c.opt.idx != null && (action ? c.opt.action === action : a.nodes[c.opt.idx].ty === ty)); if (!c) return null
  a._optPick(c.opt); return a.nodes[c.opt.idx].t as string
}, of)

for (const [w, h, touch] of SIZES) test.describe(`${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })

  for (const [way, is] of Object.entries(WAYS)) test(`a roll at ${w}: ${way}, and the zoom turns at most once`, async ({ page }) => {
    const j = journey(page); await j.boot("/"); await page.evaluate(look); await j.land("Side Control Top")
    for (const side of is.ty === "submissions" ? ["top"] : ["top", "bottom"]) {   // (from the bottom of Side Control there is no attack)
      // (the opponent goes for a finish only from a seat that has one. After a miss they have: against the top in Closed Guard, against the bottom in Side Control,
      // which is what the graph says of every move there. The draws of a miss are tried in turn, until one of them leads there)
      const place = is.caught && side === "top" ? "closed-guard" : "side-control"
      let S: Sample[] = [], what = ""
      for (const miss of is.caught ? [0.95, 0.55, 0.75, 0.35] : [0]) {
        await page.evaluate(([place, side]) => { const a = (window as W).__neural; a.clearTimers(); a.rollFromPosition(a.posNodeForId(place), false, side) }, [place, side])
        await expect.poll(async () => { await j.advance(300); return page.evaluate(() => { const a = (window as W).__neural; return (a._optionCards || []).length > 0 && !(a.pulse && !a.pulse.done) && a._arriveGlideUntil == null && !a._camM?.flight }) }, { timeout: 30_000, message: "premise: a hand, and a camera at rest" }).toBe(true)
        await j.advance(1500); for (const [tag, v] of Object.entries(is.draws)) await j.rig(tag, miss && tag === "outcome" ? Array(6).fill(miss) : [...v])
        const move = await press(page, is); what = `${side}, ${move}, ${way}`; expect(move, `premise: ${side} has a card of the kind`).toBeTruthy()
        S = await film(page); if (!is.caught || S.some((s) => s.caught)) break
      }
      expect([S.some((s) => s.opp), S.some((s) => s.caught)], `premise, ${what}: it went that way`).toEqual([is.opp, is.caught])
      calm(S, what, { ...is, needle: is.ty === "transitions" })   // (an attack is entered without a needle)
      if (!is.caught) continue
      // ...and the way out: from the catch's own picture to the place it leads to
      await j.rig("escape", [0]); await j.rig("resolve", [0]); expect(await press(page, { action: "escape" }), "premise: there is a way out").toBeTruthy()
      const E = await film(page), t = turns(E); expect(E.at(-1)!.caught, "premise: out of it").toBe(false)
      expect(t.length, `${what}, and out of it: the zoom turns at most once (${t.join(", ")})`).toBeLessThanOrEqual(1); expect(Math.min(...E.map((s) => s.vw)), "...and never closer than one stands").toBeGreaterThanOrEqual(0.97)
    }
  })
})

/** The story's own cases: the group, the side, and what the needle and the opponent draw (introduction.spec.ts's `OPP`). */
const STORY = [
  [390, 691, "pick", "Bottom", "countered, to a place", 0.999, 0.95, 0.999], [390, 691, "watch", "Top", "countered, to a place", 0.999, 0.95, 0.999], [390, 691, "pick", "Bottom", "countered, to a finish", 0.999, 0.95, 0],
  [390, 691, "pick", "Bottom", "it works", 0.01, 0, 0.999], [390, 691, "watch", "Top", "missed, and the opponent escapes", 0.999, 0.001, 0.999],
  [1166, 790, "pick", "Top", "countered, to a place", 0.999, 0.95, 0.999], [1440, 900, "pick", "Top", "countered, to a place", 0.999, 0.95, 0.999], [1440, 900, "watch", "Top", "countered, to a finish", 0.999, 0.95, 0],
  [1440, 900, "pick", "Bottom", "it works", 0.01, 0, 0.999], [390, 691, "watch", "Top", "the finish works", 0.01, 0, 0.999],
] as const
for (const [w, h, group, side, way, needle, outcome, finish] of STORY) test.describe("the introduction", () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700 })

  test(`${group} at ${w}, ${side}: ${way}, and the zoom turns at most once`, async ({ page }) => {
    await beginStory(page, group, { draws: { resolve: [needle, needle], outcome: Array(6).fill(outcome), "opp-finish": [finish, finish], "opp-sub-pick": [0, 0], "opp-pick": [0, 0] } })
    await page.evaluate(look); await storyTitle(page, /two sides/); if (group === "pick") await page.locator(".ngi-side", { hasText: side }).click()
    await storyTitle(page, /^Your turn$/)
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return (a._optionCards || []).length > 0 && !a._camM?.flight }), { message: "premise: the hand stands" }).toBe(true); await page.waitForTimeout(600)
    await page.evaluate(() => { const w = window as W; w.__S = [w.__look(w.__neural)]; w.__each.push((a: any) => w.__S.push(w.__look(a))) })
    await page.locator("[data-choice-group=you] [data-tech] .ng-choice-title-button, [data-tech] .ng-choice-title-button").first().click()
    await storyTitle(page, needle > 0.5 ? (finish ? /^Not this time$/ : /^They caught you$/) : /^(It worked|They tapped)/)
    // (to the end of the last words and what comes after them, where the story gives the camera back)
    await expect(page.locator("#ng-intro")).toHaveCount(0, { timeout: 30_000 }); await page.waitForTimeout(1500)
    let S = (await page.evaluate(() => (window as W).__S)) as Sample[]
    if (way === "the finish works") S = S.slice(0, S.findLastIndex((s) => s.story) + 1)   // (a roll that is won is followed by the next one at once, elsewhere)
    expect(S.some((s) => /Every move has a chance/.test(s.story)), "premise: the words of the chance stood over it").toBe(true)
    calm(S, `${group}, ${side}, ${way}`, { caught: needle > 0.5 && !finish, end: true })
  })
})
