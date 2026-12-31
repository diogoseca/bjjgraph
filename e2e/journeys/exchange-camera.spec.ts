import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { beginStory, storyTitle } from "../fixtures/intro-story"
import { expectPlaced, placed } from "../place-framing"

/**
 * FROM THE PRESSED CARD TO THE PLACE IT LEADS TO THE ZOOM TURNS AT MOST ONCE (v1.437.3): out, as far as the picture needs, then in. One owner has
 * the camera for that stretch (`_shot`, app.src.jsx; the picture itself is `shot` and `compose`, reader.src.js). Found by playing: under the
 * introduction a countered move on a phone went 147 → 727 → 93 → 1114 → 144 → 224 map units wide, six turns in 15 s, and in an ordinary
 * roll out to 1117 of the map's 1724.
 *
 * WHAT IS MEASURED IS WHAT IS DRAWN: `cam`, after every step of the app's clock, never `camTarget` (CLAUDE.md §6.2). A turn is a change of direction by
 * more than 4 %, so a spring that settles is none. Everything is in times the roll's own zoom (`graphW * ROLL_ZOOM`, `rest`).
 * WHAT ONE STANDS AT is each place's own since v1.439.0 (place-view.src.js: 0.7 to 4.5 times the roll's zoom, so that its moves have their names), no longer
 * the one `rest`. An exchange is held against the two it goes between: the one it is pressed in (`S[0]`) and the one it ends in (`own`, asked of the app).
 *   · at most one turn, and it is a turn IN          · never wider than three times the rest (`NG_SHOT.max`), or than one of the two is; 5 % for a flight's swing
 *   · never closer than the closer of the two        · the light that travels is on the screen (0.4 s at most out of it)
 *   · the ring of the chance is all in the map that is to be seen, for as long as its needle runs: the introduction speaks of it
 *   · where the light goes to is never lost in motion (`straight`): once in the strip its dot stays in it, and its distance to where it will stand only shrinks
 *   · and it ends at the app's own framing of the place
 * A CATCH IS A PLACE LIKE ANY OTHER, framed with the places its ways out lead to: nine seconds of it are looked at, for its old picture was held for seven (ten times the
 * rest, the place under the cards) and left then.
 * NOT CAUGHT HERE: a WRONG framing of a place. What one stands at is asked of the app itself, so whatever it answers is right here; that a place's framing holds
 * its ball, its name and its moves is place-view.spec.ts's to say (and tests/place_view.test.mjs's, for every side).
 * NO ROW HOLDS THIS ONE: a wait for the room only while no light is under way, and not within a leg of it, is red at "less motion at 1440: caught" in five runs of ten (9 px, a frame after
 * the first cut: the hand that goes is laid out then).
 * Every draw that decides where an exchange goes is rigged, and that it went there is a premise.
 */
type W = any
type Sample = { go: number[]; cam: number[]; aim: number[]; strip: number[]; size: number[]; ring: number | null; t: number; vw: number; head: boolean | null; at: number; opp: boolean; caught: boolean; named: boolean; story: string; waits: number | null; own?: number }

/** One sample of what is drawn, in the page. */
const look = () => {
  const w = window as W
  /** how wide the app has the place one is in, in times the roll's zoom */
  w.__own = (a: W, i = a.currentPos) => a.rollCamTarget(a.pairMid(a.nodes[i]), false, i).vw / (a.graphW * a.ROLL_ZOOM)
  /** The camera is at rest: no flight, and it stands where it was going. (Asked of `_camM` until 31 Dec, a field the app does not have: always yes, and one roll began with the camera still on its way in) */
  w.__rests = (a: W) => { const c = a.cam, t = a.camTarget; return !!a._cm && !a._cm.flight && Math.abs(c.vw / t.vw - 1) < 0.005 && Math.hypot(c.cx - t.cx, c.cy - t.cy) < c.vw * 0.005 }
  w.__look = (a: W) => {
    const p = a.pulse && !a.pulse.done ? a.headPos() : null, z = a.W / a.cam.vw, x = p && (p.x - a.cam.cx) * z + a.W / 2, y = p && (p.y - a.cam.cy) * z + a.H / 2
    // the ring of the chance while its needle runs: px from it to the nearest edge of the map that is to be seen (its radius is draw()'s: 22 of the map's units, 44 px at least, 72 at most)
    const n = a._sweep && a.nodes[a._sweep.idx], R = Math.min(72, Math.max(44, 22 * z)), v = n && a._viewRect({ band: true }), rx = n && (n.x - a.cam.cx) * z + a.W / 2, ry = n && (a._LY(n) - a.cam.cy) * z + a.H / 2
    // where the light goes to now, or stands: the move while it waits for its verdict; the place one lands on, or stays in, for a move that has failed can leave one there
    const l = a.pulse, ex = a._execution, to = a.pairMid(a.nodes[l && !l.done ? l.path[l.seg + 1] : ex && !ex.result ? ex.idx : a.currentPos]), view = (c: any) => [c.cx, c.cy, c.vw]
    // the strip of the map that is to be seen: between a story's bars, above a roll's cards. (With its last words a story asks for the page's own strip, and still holds the cards of that
    // page back, clipped, behind its bars: until they come up the strip is the one there was. Read without this, the place stood "21 px under the cards" for a quarter of a second in which there were none.
    // Its words gone, its bars are too, and the camera is on its way to where the page has the place: what lies in either strip is free then. A place that rose past the bar that was no more counted as lost)
    const r = a._viewRect({ band: true }), nb = a._reader?.nodeBand, away = document.querySelector("#ng-intro") && getComputedStyle(document.querySelector("#reader-hand-body") || document.body).clipPath !== "none"
    const story = document.querySelector("#ng-intro [data-words]:not(.ngi-out)")?.textContent || "", old = away && nb && r.top === nb.top && r.bottom === nb.bottom ? w.__strip : null
    const b = !old ? (w.__strip = r) : story ? old : { left: Math.min(old.left, r.left), top: Math.min(old.top, r.top), right: Math.max(old.right, r.right), bottom: Math.max(old.bottom, r.bottom) }
    // (seconds until the map wakes by itself, asked in a frame in which the picture waits for its room; Infinity: it would sleep on. What the frames before asked for is forgotten)
    const waits = ex && Math.hypot(a.cam.cx - a.camTarget.cx, a.cam.cy - a.camTarget.cy) * z > 2 ? Math.min(99, a._dueT - a.now) : null; a._dueT = Infinity
    return { waits, go: [to.x, to.y], cam: view(a.cam), aim: view(a.camTarget), strip: [b.left, b.top, b.right, b.bottom], size: [a.W, a.H], ring: n ? Math.round(Math.min(rx - R - v.left, v.right - rx - R, ry - R - v.top, v.bottom - ry - R)) : null, t: a.now, vw: a.cam.vw / (a.graphW * a.ROLL_ZOOM), head: p && x > 0 && x < a.W && y > 0 && y < a.H, at: a.currentPos, opp: a._chain?.opp != null, caught: !!a._dangerSet, named: (a._lastNameBoxes || []).some((q: any) => q.w === "position" && q.i === a.currentPos), story }
  }
}
/** The words of the page that lie over the name the map writes at the place one stands in, or that it writes none. */
const overName = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, q = (a._lastNameBoxes || []).find((q: any) => q.w === "position" && q.i === a.currentPos), y = a.canvas.getBoundingClientRect().top, out: string[] = []; if (!q) return ["no name"]
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (walk.nextNode()) {
    const t = walk.currentNode as Text, p = t.parentElement; if (!t.data.trim() || !p || p.closest("#quartz-root,[hidden],script,style") || !p.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const of = document.createRange(); of.selectNodeContents(t); for (const r of of.getClientRects()) if (r.left < q.r && r.right > q.l && r.top < q.b + y && r.bottom > q.t + y) out.push(t.data.trim().slice(0, 40))
  }
  return out
})
/** The turns of the zoom: the widths at which it changes its direction. */
function turns(S: Sample[]) {
  const out: string[] = []; let lo = S[0].vw, hi = S[0].vw, way = 0
  for (const { vw } of S) {
    if (way >= 0) { hi = Math.max(hi, vw); if (vw < hi / 1.04) { if (way) out.push("in from " + hi.toFixed(2)); way = -1; lo = vw } }
    if (way <= 0) { lo = Math.min(lo, vw); if (vw > lo * 1.04) { if (way) out.push("out from " + lo.toFixed(2)); way = 1; hi = vw } }
  }
  return out
}
/** How near the top of the map a place may stand (`t` in place-view.src.js), right of the two controls: over the strip of the page's cards, which begins at 72 on a phone. Open Guard's
 *  bottom side is at 67 there. (That no place comes under a control, or closer to the top, is reckoned for every one of them in tests/place_view.test.mjs) */
const TOP = 40, CONTROLS = 90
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
      const p = on(s, s.cam), [l, bar, r, b] = s.strip, t = last && !s.story && p[0] > CONTROLS ? Math.min(TOP, bar) : bar, over = Math.max(l - p[0], p[0] - r, t - p[1], p[1] - b); if (over <= 0) seen = true; else if (seen) out = Math.max(out, over)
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
function calm(S: Sample[], what: string, { caught = false, needle = true } = {}) {
  const ends = [S[0].vw, S.at(-1)!.own!], near = Math.min(1, ...ends), far = Math.max(3, ...ends), t = turns(S); expect(ends.every((v) => v > 0.5 && v < 5), `premise, ${what}: what one stands at, before and after (${ends})`).toBe(true)
  expect(S.length, `premise, ${what}: the frames were looked at`).toBeGreaterThan(60)
  expect(t.length, `${what}: the zoom turns at most once (${t.join(", ")})`).toBeLessThanOrEqual(1)
  expect(t.filter((q) => /^out/.test(q)), `${what}: ...and that turn goes in`).toEqual([])
  expect(Math.max(...S.map((s) => s.vw)), `${what}: never the whole map, three times the rest at most, or what one stands at`).toBeLessThanOrEqual(far * 1.05)
  expect(Math.min(...S.map((s) => s.vw)), `${what}: never closer than one stands, before or after`).toBeGreaterThanOrEqual(near * 0.97)
  const rings = S.map((s) => s.ring).filter((v) => v != null); if (needle) expect(rings.length, `premise, ${what}: the needle ran`).toBeGreaterThan(10); expect(Math.min(0, ...rings), `${what}: the ring of the chance is never cut off, px over the edge`).toBe(0)
  let off = 0, most = 0, was = S[0].t; for (const s of S) { off = s.head === false ? off + s.t - was : 0; most = Math.max(most, off); was = s.t }
  expect(S.some((s) => s.head != null), `premise, ${what}: a light travelled`).toBe(true); expect(most, `${what}: seconds the light was off the screen`).toBeLessThan(0.4)
  straight(S, what)
  // (who is caught comes to rest once: no stop on the way, and nothing that goes on after it)
  if (caught) {
    const C = S.slice(S.findIndex((s) => s.caught)), px = (a: Sample, b: Sample) => Math.max(Math.hypot(a.cam[0] - b.cam[0], a.cam[1] - b.cam[1]) * a.size[0] / a.cam[2], Math.abs(Math.log(a.vw / b.vw)) * 400)
    const rest = C.findIndex((s, i) => { const to = C.findIndex((q) => q.t >= s.t + 0.5); return to > i && C.slice(i, to).every((q) => px(q, s) < 2) })
    expect(rest, `premise, ${what}: the camera comes to rest`).toBeGreaterThanOrEqual(0)
    expect(Math.round(Math.max(...C.slice(rest).map((s) => px(s, C[rest])))), `${what}: where it rests it stays, px it went on after ${(C[rest].t - C[0].t).toFixed(1)} s`).toBeLessThanOrEqual(4)
    // (the red veil over whoever is caught is a tint, not a thing that lies on the map: counted as one it put out every name. A story's own words may take the name's room)
    if (!S.some((s) => s.story)) expect(C.slice(rest).filter((s) => !s.named).length, `${what}: at rest its name stands beside it, frames without it of ${C.length - rest}`).toBe(0)
  }
  home(S, what)
}
/** The last frame shows the place as the app frames it. */
const home = (S: Sample[], what: string) => { const { vw, own } = S.at(-1)!; expect(own, `premise, ${what}: the app has a framing of the place`).toBeGreaterThan(0.5); expect(Math.abs(vw / own! - 1), `${what}: it ends at the place's own framing (${vw.toFixed(2)} for ${own!.toFixed(2)})`).toBeLessThan(0.06) }
/** The way of a move, by the draws. `ty`: what kind of card is pressed. */
const WAYS = {
  "countered, to a place": { draws: { resolve: [0.999], outcome: Array(6).fill(0.95), "opp-finish": [0.999], "opp-pick": [0] }, ty: "transitions", opp: true, caught: false },
  "countered, to a finish": { draws: { resolve: [0.999], outcome: Array(6).fill(0.95), "opp-finish": [0], "opp-sub-pick": [0] }, ty: "transitions", opp: true, caught: true },
  "it works": { draws: { resolve: [0], outcome: Array(6).fill(0) }, ty: "transitions", opp: false, caught: false },
  "an attack is entered": { draws: { resolve: [0], outcome: Array(6).fill(0) }, ty: "submissions", opp: false, caught: false },
} as const
const SIZES = [[390, 691, true], [1166, 790, false], [1440, 900, false]] as const

/** From the press on: every frame until the next hand has stood for `sec` seconds.
 *  (A reward's notice lies over the place on a phone, and leaves by itself after 4.8 s of the wall's clock: nine seconds pumped are over sooner. Here it leaves as it comes, by its own way out.)
 *  `paced`: one frame of the page to every frame of the map, as in the app, for who counts the frames in which the map moves: the reader lays the page out anew in the page's own.
 *  With two or more of the map's between, the words of a result stood half laid out for 0.07 to 0.14 s of the map's clock, where a player's stand so for a frame or two. */
const film = (page: Page, sec = 2.5, paced = false) => page.evaluate(async ([sec, paced]) => {
  const w = window as W, a = w.__neural, S: any[] = [w.__look(a)]; let stood = 0, begun = false
  for (let i = 0; i < 1100 && stood < sec; i++) {
    if (a._challengeRewardEl) a._challengeRewardDismiss()
    a.advance(1000 / 30); S.push(w.__look(a)); if (paced) await new Promise((ok) => requestAnimationFrame(ok)); else if (i % 2) await new Promise((ok) => setTimeout(ok, 4)); begun ||= !!a._execution
    const live = begun && !a._execution && !(a.pulse && !a.pulse.done) && (a._optionCards || []).some((c: any) => c.card?.isConnected && !c.opt.threat)
    stood = live ? stood + 1 / 30 : 0
  }
  S.at(-1).own = w.__own(a)
  return S
}, [sec, paced] as const)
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
        await expect.poll(async () => { await j.advance(300); return page.evaluate(() => { const a = (window as W).__neural; return (a._optionCards || []).length > 0 && !(a.pulse && !a.pulse.done) && a._arriveGlideUntil == null && (window as W).__rests(a) }) }, { timeout: 30_000, message: "premise: a hand, and a camera at rest" }).toBe(true)
        await j.advance(1500); for (const [tag, v] of Object.entries(is.draws)) await j.rig(tag, miss && tag === "outcome" ? Array(6).fill(miss) : [...v])
        const move = await press(page, is); what = `${side}, ${move}, ${way}`; expect(move, `premise: ${side} has a card of the kind`).toBeTruthy()
        S = await film(page, is.caught ? 9 : 2.5); if (!is.caught || S.some((s) => s.caught)) break
      }
      expect([S.some((s) => s.opp), S.some((s) => s.caught)], `premise, ${what}: it went that way`).toEqual([is.opp, is.caught])
      calm(S, what, { ...is, needle: is.ty === "transitions" })   // (an attack is entered without a needle)
      if (!is.caught) continue
      expect(await overName(page), `${what}: no word of the page lies over the name of the place`).toEqual([])
      // ...and the way out: from the catch's own picture to the place it leads to
      // (whoever has just looked elsewhere on the map, as by a number at its edge, goes along with the light too: a pick lets go of the camera, whatever held it)
      if (side === "bottom") await page.evaluate(() => { const a = (window as W).__neural; a.camTarget = { ...a.camTarget, cx: a.camTarget.cx + a.camTarget.vw * 4 }; a.holdCamera(6) })
      await j.rig("escape", [0]); await j.rig("resolve", [0]); expect(await press(page, { action: "escape" }), "premise: there is a way out").toBeTruthy()
      const E = await film(page), t = turns(E); expect(E.at(-1)!.caught, "premise: out of it").toBe(false)
      let off = 0, most = 0; for (let i = 1; i < E.length; i++) { off = E[i].head === false ? off + E[i].t - E[i - 1].t : 0; most = Math.max(most, off) }
      expect(E.some((s) => s.head != null), `premise, ${what}, and out of it: a light travelled`).toBe(true); expect(most, `${what}, and out of it: seconds the light was off the screen`).toBeLessThan(0.6)
      expect(t.length, `${what}, and out of it: the zoom turns at most once (${t.join(", ")})`).toBeLessThanOrEqual(1); expect(Math.min(...E.map((s) => s.vw)), `${what}, and out of it: never closer than one stands, before (${E[0].vw}) or after (${E.at(-1)!.own})`).toBeGreaterThanOrEqual(Math.min(1, E[0].vw, E.at(-1)!.own!) * 0.97); home(E, `${what}, and out of it`)
    }
  })
})

/** How far the map moves from one frame to the next, in px on the screen and in shares of its width; and the longest run of frames in which it moves at all. */
function moves(S: Sample[], over = 1) {
  let run = 0, most = 0, frames = 0, px = 0
  for (let i = 1; i < S.length; i++) {
    const [ax, ay, av] = S[i - 1].cam, [bx, by, bv] = S[i].cam, d = (Math.hypot(bx - ax, by - ay) * S[i].size[0]) / bv
    if (d > over || Math.abs(bv / av - 1) > 0.004) { run++; frames++; px += d } else run = 0
    most = Math.max(most, run)
  }
  return { most, frames, px: Math.round(px) }
}
/** The frames in which it moved, for a red to say when: seconds, px, the zoom in shares of the rest. */
const when = (S: Sample[]) => S.map((s, i) => { const m = i ? moves([S[i - 1], s], 4) : null; return m?.frames ? `${(s.t - S[0].t).toFixed(2)} s ${m.px} px ${s.vw.toFixed(2)}` : "" }).filter(Boolean).slice(0, 40).join(" | ")
/** In a place, its hand dealt and the camera at rest; the draws of a way set. */
async function stand(page: Page, j: ReturnType<typeof journey>, draws: Record<string, readonly number[]>, place = "side-control", side = "top") {
  await page.evaluate(([place, side]) => { const a = (window as W).__neural; a.clearTimers(); a.rollFromPosition(a.posNodeForId(place), false, side) }, [place, side])
  await expect.poll(async () => { await j.advance(300); return page.evaluate(() => { const a = (window as W).__neural; return (a._optionCards || []).length > 0 && !(a.pulse && !a.pulse.done) && a._arriveGlideUntil == null && (window as W).__rests(a) }) }, { timeout: 30_000, message: "premise: a hand, and a camera at rest" }).toBe(true)
  await j.advance(1500); for (const [tag, v] of Object.entries(draws)) await j.rig(tag, [...v])
}
const pressNamed = (page: Page, name: string) => page.evaluate((name) => { const a = (window as W).__neural, c = a._optionCards.find((c: any) => !c.opt.threat && c.opt.idx != null && a.nodes[c.opt.idx].t === name); if (!c) return false; a._optPick(c.opt); return true }, name)

for (const [w, h, touch] of [SIZES[0], SIZES[2]]) test.describe(`${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch })

  // WITH LESS MOTION THE MAP IS PLACED, IT DOES NOT TRAVEL: the picture stands where the light goes to from when it sets out, and the place one lands on is there at once
  // (px from 4 on: how far the two dots of a place lie apart goes with the zoom and is known one frame after it, which puts the picture right by 2)
  for (const way of ["it works", "countered, to a place"] as const) test(`less motion at ${w}: ${way}, and the map is placed at once and stands`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); const j = journey(page); await j.boot("/"); await page.evaluate(look); await j.land("Side Control Top")
    for (const move of ["Side Control to Kuzure Kesa Gatame", "Side Control to Mount", "Side Control to North-South"]) {
      await stand(page, j, WAYS[way].draws); expect(await pressNamed(page, move), `premise: ${move} is in the hand`).toBe(true)
      const S = await film(page), m = moves(S, 4), what = `${move}, ${way}`; expect(S.length, `premise, ${what}: the frames were looked at`).toBeGreaterThan(60)
      expect([S.some((s) => s.head != null), S.some((s) => s.opp)], `premise, ${what}: a light travelled, and it went that way`).toEqual([true, WAYS[way].opp])
      expect(m.most, `${what}: frames in a row in which the map moves (${JSON.stringify(m)})`).toBeLessThanOrEqual(1)
      expect(Math.max(...S.map((s) => s.vw)), `${what}: three times the rest at most, or what one stands at`).toBeLessThanOrEqual(Math.max(3, S[0].vw, S.at(-1)!.own!) + 0.05); home(S, what)
    }
  })

  // ...AND SO IT IS WITH A CATCH: the place one is caught in is there at once, and stays as the ways out come up and for nine seconds after; and so is the place a way out leads to
  test(`less motion at ${w}: caught, and out of it, and the map is placed at once and stands`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); const j = journey(page); await j.boot("/"); await page.evaluate(look); await j.land("Side Control Top")
    let waited = 0
    for (const [place, side] of [["closed-guard", "top"], ["side-control", "bottom"]]) {
      const way = WAYS["countered, to a finish"]; let S: Sample[] = [], what = ""
      for (const miss of [0.95, 0.55, 0.75, 0.35]) {
        await stand(page, j, { ...way.draws, outcome: Array(6).fill(miss) }, place, side)
        const move = await press(page, way); expect(move, `premise: ${place}, ${side}, has a card of the kind`).toBeTruthy(); what = `${place}, ${side}, ${move}`
        S = await film(page, 9, true); if (S.some((s) => s.caught)) break
      }
      expect(S.some((s) => s.caught), `premise, ${what}: caught`).toBe(true)
      const m = moves(S, 4), at = when(S)
      expect(m.most, `${what}: caught, frames in a row in which the map moves (${JSON.stringify(m)}): ${at}`).toBeLessThanOrEqual(1)
      expect(Math.max(...S.map((s) => s.vw)), `${what}: caught, three times the rest at most, or what one stands at`).toBeLessThanOrEqual(Math.max(3, S[0].vw, S.at(-1)!.own!) + 0.05); home(S, `${what}: caught`)
      await j.rig("escape", [0]); await j.rig("resolve", [0]); expect(await press(page, { action: "escape" }), "premise: there is a way out").toBeTruthy()
      const E = await film(page, 2.5, true), e = moves(E, 4); expect(E.at(-1)!.caught, `premise, ${what}: out of it`).toBe(false)
      expect(e.most, `${what}: out of it, frames in a row in which the map moves (${JSON.stringify(e)}): ${when(E)}`).toBeLessThanOrEqual(1)
      // to the way out, clear of the result's words if they come over it, and home: the words come up over two or three frames, and the map does not go along with each
      expect(e.frames, `${what}: out of it, cuts in all: ${when(E)}`).toBeLessThanOrEqual(3)
      // (a map in which nothing moves goes to sleep: one that waits says when it is to be woken, or its last cut does not come)
      // (the card names the attack one gets out of, and the picture is made for the place the light goes to: with the other it lay 420 to 1,049 px away, and that place off the screen)
      const light = E.slice(2).filter((s) => s.head != null), gone = light.filter((s) => { const z = s.size[0] / s.cam[2], x = (s.go[0] - s.cam[0]) * z + s.size[0] / 2, y = (s.go[1] - s.cam[1]) * z + s.size[1] / 2; return x < 0 || x > s.size[0] || y < 0 || y > s.size[1] })
      expect(light.length, `premise, ${what}: the light of the way out travels`).toBeGreaterThan(20)
      expect(gone.length, `${what}: out of it, frames in which the place the light goes to is off the screen, of ${light.length}`).toBe(0)
      const waits = E.filter((s) => s.waits != null).map((s) => s.waits!); waited += waits.length
      expect(Math.max(0, ...waits), `${what}: out of it, seconds until a map that waits wakes by itself`).toBeLessThanOrEqual(0.11)
    }
    if (w === 390) expect(waited, "premise: on a phone the words of a result come over the way out, and the map waited for them").toBeGreaterThan(0)
  })

  // YOUR OWN MOVE THAT MISSED STAYS IN THE PICTURE while the opponent answers it, wherever the whole exchange fits into three times the rest. (Where it does not, the picture goes with
  // the light: opponent-turn-chain.spec.ts, S1.) This one needs a picture wider than the rest, and one of the opponent's way alone would leave it out: by 114 px at 390, 434 at 1440
  test(`your own move that missed stays in the picture with the opponent's answer at ${w}`, async ({ page }) => {
    const j = journey(page); await j.boot("/"); await page.evaluate(look); await j.land("Half Guard Top")
    await stand(page, j, { resolve: [0.999], outcome: [0.55, 0.5, 0.5, 0.5], "opp-finish": [0.99], "opp-pick": [0] }, "half-guard", "bottom")
    expect(await pressNamed(page, "Half Guard to Jailbreak"), "premise: the move is in the hand").toBe(true)
    const r = await page.evaluate(async () => {
      const a = (window as W).__neural, over: number[] = [], widths: number[] = [], from = a.currentPos; let own = -1
      for (let i = 0; i < 400; i++) {
        a.advance(1000 / 30); if (i % 2) await new Promise((ok) => setTimeout(ok, 4)); if (own < 0 && a._execution) own = a._execution.idx
        const c = a.cam, t = a.camTarget, z = a.W / c.vw; if (!(a._chain?.opp != null && a.pulse && !a.pulse.done)) { if (over.length) break; continue }
        if (Math.abs(c.vw - t.vw) > 1 || Math.hypot(c.cx - t.cx, c.cy - t.cy) * z > 4) continue   // (on its way there)
        const v = a._viewRect({ band: true }); widths.push(c.vw / (a.graphW * a.ROLL_ZOOM))
        over.push(Math.max(...[from, own].map((k) => { const m = a.pairMid(a.nodes[k]), x = (m.x - c.cx) * z + a.W / 2, y = (m.y - c.cy) * z + a.H / 2; return Math.max(v.left - x, x - v.right, v.top - y, y - v.bottom) })))
      }
      return { own, stayed: a.currentPos === from, frames: over.length, worst: Math.round(Math.max(...over)), width: Math.max(...widths) }
    })
    expect([r.own >= 0, r.stayed, r.frames > 15], `premise: a move that missed and left you there, and the answer was looked at (${JSON.stringify(r)})`).toEqual([true, true, true])
    expect([r.width > 1.1, r.width < 2.95], `premise: the picture is wider than the rest, and all of it fits (${r.width.toFixed(2)})`).toEqual([true, true])
    expect(r.worst, "px your place or your move lay out of the strip while the opponent answered").toBeLessThanOrEqual(0)
  })

  // THE GAME STANDS, THE PAGE DOES NOT: what is read under a stopped move leaves the map alone, as over a landing (v1.437.1)
  test(`a move stopped in its middle at ${w}: the page scrolls, and the map stands`, async ({ page }) => {
    const j = journey(page); await j.boot("/"); await page.evaluate(look); await j.land("Side Control Top"); await stand(page, j, WAYS["countered, to a place"].draws); expect(await press(page, { ty: "transitions" }), "premise: a card is pressed").toBeTruthy()
    await expect.poll(async () => { await j.advance(200); return page.evaluate(() => !!(window as W).__neural._sweep) }, { timeout: 30_000, intervals: [30], message: "premise: the needle runs" }).toBe(true)
    await j.advance(300); await page.evaluate(() => (window as W).__neural.setPaused(true)); await j.advance(600)
    const S = (await page.evaluate(async () => {
      const w = window as W, a = w.__neural, r = a._reader.root, S = [w.__look(a)], top = r.scrollTop
      for (let i = 0; i < 24; i++) { if (i < 8) r.scrollTop += 45; await new Promise((ok) => setTimeout(ok, 16)); a.advance(1000 / 30); S.push(w.__look(a)) }
      return { S, by: r.scrollTop - top, paused: a.paused, on: !!a._execution }
    })) as W
    expect([S.by > 150, S.paused, S.on], `premise: the page went ${S.by} px, the game stands, and the move is under way`).toEqual([true, true, true])
    const m = moves(S.S); expect(m.px, `px the map moved under a page that scrolls (${JSON.stringify(m)})`).toBeLessThanOrEqual(1)
    await page.evaluate(() => (window as W).__neural.setPaused(false)); home(await film(page), "...and the move goes on to its end")
  })

  // the place is reached though its choices are not: the picture does not stay out until Retry is pressed
  test(`the choices of an attack do not load at ${w}: the picture goes home all the same`, async ({ page }) => {
    const j = journey(page); await j.boot("/", { beforeNavigate: async () => { await page.route(/submission-details\//, (route) => route.fulfill({ status: 503, body: "" })) } })
    await page.evaluate(look); await j.land("Side Control Top"); await stand(page, j, WAYS["an attack is entered"].draws); await press(page, { ty: "submissions" })
    await expect.poll(async () => { await j.advance(200); return page.locator("[data-retry-choices]").isVisible() }, { timeout: 30_000, message: "premise: the choices could not load" }).toBe(true)
    await j.advance(4000); const s = (await page.evaluate(() => { const w = window as W; return { ...w.__look(w.__neural), own: w.__own(w.__neural) } })) as Sample
    const x = ((s.go[0] - s.cam[0]) * s.size[0]) / s.cam[2] + s.size[0] / 2, y = ((s.go[1] - s.cam[1]) * s.size[0]) / s.cam[2] + s.size[1] / 2, [l, t, r, b] = s.strip
    home([s], "four seconds later"); expect(x > l && x < r && y > t && y < b, `...with the place in the strip (${[x, y].map(Math.round)} in ${s.strip.map(Math.round)})`).toBe(true)
  })
})

// THE LOW PHONES: 80 px of the map are free there, between the line that says who is caught and the cards with their question. The place, its two balls and its name stand in them
// (every finish there is, by the frame's own boxes: tests/place_view.test.mjs, CAUGHT)
for (const [w, h] of [[320, 568], [375, 553]] as const) test.describe(`${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true })

  test(`caught at ${w}x${h}: the place stands between the line that says so and the cards`, async ({ page }) => {
    const j = journey(page); await j.boot("/"); await page.evaluate(look); await j.land("Side Control Top"); const way = WAYS["countered, to a finish"]
    for (const [place, side] of [["closed-guard", "top"], ["side-control", "bottom"]]) {
      let S: Sample[] = [], what = ""
      for (const miss of [0.95, 0.55, 0.75, 0.35]) {
        await stand(page, j, { ...way.draws, outcome: Array(6).fill(miss) }, place, side); const move = await press(page, way); expect(move, `premise: ${place}, ${side}, has a card of the kind`).toBeTruthy(); what = `${place}, ${side}, ${move}`
        S = await film(page, 3); if (S.some((s) => s.caught)) break
      }
      expect(S.some((s) => s.caught), `premise, ${what}: caught`).toBe(true)
      const line = await page.evaluate(() => { const r = document.querySelector(".ng-evtoast")!.getBoundingClientRect(); return { b: Math.round(r.bottom), on: (document.querySelector(".ng-evtoast") as HTMLElement).style.opacity, says: document.querySelector(".ng-evtoast")!.textContent!.includes("locked in") } })
      expect([line.on, line.says], `premise, ${what}: the line stands`).toEqual(["1", true])
      expect((await placed(page)).name?.t, `${what}: its name begins under the line, which ends at ${line.b}`).toBeGreaterThanOrEqual(line.b)
      await expectPlaced(page, what, { moves: 0 }); expect(await overName(page), `${what}: no word of the page lies over the name of the place`).toEqual([])
      calm(S, what, { caught: true })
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
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return (a._optionCards || []).length > 0 && (window as W).__rests(a) }), { message: "premise: the hand stands" }).toBe(true); await page.waitForTimeout(600)
    await page.evaluate(() => { const w = window as W; w.__S = [w.__look(w.__neural)]; w.__each.push((a: any) => w.__S.push(w.__look(a))) })
    // (the first card is not the same one in every run, and where the light goes hangs on it: Ghost Escape, first in 5 runs of 40, leads to the place that stands highest)
    const cards = page.locator("[data-choice-group=you] [data-tech] .ng-choice-title-button, [data-tech] .ng-choice-title-button"), high = w === 390 && way === "it works"
    await (high ? cards.filter({ hasText: "Ghost Escape" }) : cards).first().click()
    await storyTitle(page, needle > 0.5 ? (finish ? /^Not this time$/ : /^They caught you$/) : /^(It worked|They tapped)/)
    // (to the end of the last words and what comes after them, where the story gives the camera back)
    await expect(page.locator("#ng-intro")).toHaveCount(0, { timeout: 30_000 }); await page.waitForTimeout(1500)
    let S = (await page.evaluate(() => (window as W).__S)) as Sample[]
    if (high) expect(await page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].t }), "premise: the place that stands high").toContain("Open Guard")
    if (way === "the finish works") S = S.slice(0, S.findLastIndex((s) => s.story) + 1)   // (a roll that is won is followed by the next one at once, elsewhere)
    S.at(-1)!.own = await page.evaluate((i) => { const w = window as W; return w.__own(w.__neural, i) }, S.at(-1)!.at)
    expect(S.some((s) => /Every move has a chance/.test(s.story)), "premise: the words of the chance stood over it").toBe(true)
    // (the line that says who is caught in what is held back under a story, and there when it is over: the place was framed for the story's page, as if no line would come)
    if (needle > 0.5 && !finish) {
      const line = await page.evaluate(() => { const e = document.querySelector<HTMLElement>(".ng-evtoast")!; return { b: Math.round(e.getBoundingClientRect().bottom), says: /locked in/.test(e.textContent || "") && e.style.opacity === "1" && getComputedStyle(e).clipPath === "none" } })
      expect(line.says, "premise: the line stands").toBe(true); expect(await overName(page), `${group}, ${side}, ${way}: no word of the page lies over the name of the place, the story over`).toEqual([])
    }
    calm(S, `${group}, ${side}, ${way}`, { caught: needle > 0.5 && !finish })
  })
})
