import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/** MASTER THE GAME OPENS ON ITS FIRST CARD, AND THE MAP SHOWS THE NODE IN FOCUS ONE WAY (PUX1). The owner, 1 Dec 2026, about
 * the page under the belt line: "should instead show the first card open ready to be solved, with card navigation buttons on
 * the bottom there should only be space for the current and the next to peek after right? and it shows on the graph"; and
 * about the map: "whatever technique is open, just not with the article, which is equivalent to navigating the graph and
 * hovering it". The BUILT page, one seeded player (tests/_practice_order_fixture.mjs: owed cards at 8 positions), pressed the
 * way a player presses: a touch tap at 390x631, the mouse at 1440x900, at measured points.
 *   · as it opens: a card is open with no further press, answerable (its Reveal live); no place's row on screen; the belt
 *     line at the top with its edges on the count line's; the count ("n of 20 today") on screen; ONE peek, under the card,
 *     naming what › opens, and its press is ›; ≡ shows the list with what it held (the places' rows, Belt lessons, More new
 *     cards, Session details);
 *   · the card's node is the map's one look (`_lookAt`): the side the card asks about, named, lit (a computer: the drawer
 *     stands beside the map), framed inside the visible map; on a phone the camera goes there under the drawer; the next
 *     place's card moves it there; ≡ lets it go (no card is asked: the map holds no card's node);
 *   · a hover that settles is the same look: nothing at 200 ms, the orb at 600 ms, framed and lit; the pointer off the map
 *     for 0.7 s gives the look back to the asked card; and none of it touches the roll, the hand, the session or the article;
 *     over a running roll a resting pointer does nothing but name the orb, as before.
 * MUTANTS (built into the bundle, `npm run dev:neural:app`, run against this file under the lock; each red on the named test):
 *   PUX1-M1 the page never opens a card by itself (`ngMasterPaint`'s card-first condition false)   → "as it opens…"
 *   PUX1-M2 the peek names the ask after next (`ngNextAsk`: a deck's card + 3)                     → "as it opens…" at "the peek
 *           names what › opens"
 *   PUX1-M3 hover looks over a running roll too (`_tick` asks `ngHoverLook` unpaused)               → "a settled hover…" at "over a
 *           running roll a resting pointer moves nothing"
 * NON-KILL, recorded so nobody reads this file as covering it: hover's deafness after its own flight (`NG_HOVER.deaf`). The
 * jiggle step below is green without it on this fixture, because no orb lands under the still pointer after the flight; a
 * player meets it only where the flight slides another orb under the pointer, which no fixture here arranges.
 * NOT COVERED: the cloze as the first ask (these journeys answer cards: `knowsPlanMoves`; master-cloze.spec.ts opens it).
 * THE READER OF PR #494 (PUX1-R1, reports/review-pr494.md): its findings 1-6 are the R1- tests below, each red on the head it
 * was found on (3a82e83de) before its fix, each with its mutant (each red on the named test; the cloze's is in
 * map-cloze-place.spec.ts, PD2's in practice-drawer.spec.ts, the open card's place in practice-order.spec.ts):
 *   K1  ≡ does not spend the page's card-first (`_masterList` without `s.auto = 2`)              → R1-1 (all three)
 *   K2  a card's or hover's look outlives the held game (`paused` out of `_shownRow`)           → R1-2b
 *   K2rp that and `releaseCamera`'s end of a `by` look, both taken away                         → R1-2b, R1-2e
 *   K2h the look takes the camera's 7 s lease again (`holdCamera()` in `_lookAt`)               → R1-2a, R1-2b
 *   K2c a staged board's follow-cam takes the camera from a live look (updateCamera's line)     → R1-2c
 *   K3  a corridor door with a card open does not show the list (`openCorridor`)               → R1-3 (both)
 *   K4  `openMasterAt` leaves the queued card-first live (`s.auto = 1`)                         → R1-4
 *   K5  `_lookAt` frames an orb the ruleset does not draw (no `rsAllowsIdx`)                    → R1-5
 *   K6  no snap under reduced motion (`_lookAt`)                                                → R1-6
 * ROUND 2 (PUX1-R2):
 *   R2a a hover's look with the drawer shut too (`NG_HOVER.drawerOnly` false)                    → R2-1
 *   K2r a pan or the wheel no longer ends a `by` look (`releaseCamera`'s clear taken away)      → R2-2 (both)
 * NON-KILLS, recorded: K2 leaves R1-2a green (Esc also shuts the drawer, which ends a card's look by itself) and R1-2e green
 * (a played move releases the camera, `releaseCamera`, which ends a `by` look too: two lifters on that route, so only K2rp,
 * both taken away, turns it red; K2r alone leaves those two green, and R2-2 is its kill); the queued card-first's run-time re-checks other than `s.auto === 1` (a shelf or
 * the details fold opened, the drawer shut between the paint and the run: `!s.beltsOpen`, `!folds()`, `_sessionInline()`)
 * have no journey that presses between the paint and the microtask; a card's look asked for during the intro's first ~3 s
 * (updateCamera's handover) is not pressed by any journey here (they wait for the intro's deal).
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")

async function press(page: Page, selector: string, what: string, touch: boolean) {
  // THE DRAWER'S FIRST OPEN WAITS FOR ITS FOOT'S RULES (v1.392.0, D2: `data-foot-wait`, not shown and taking no press until
  // app/belt-art.js lands, at most 4 s): a control inside it is pressed once it shows, as a player's would be (R1-1 pressed
  // the Master the game row a few ms after the press that opened the drawer and asked for the module: opacity 0.00)
  await page.waitForFunction((sel) => !document.querySelector(sel)?.closest("[data-foot-wait]"), selector, { timeout: 6_000 })
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: "off screen", x, y }
    const top = document.elementFromPoint(x, y)
    let alpha = 1
    for (let n: HTMLElement | null = el; n; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity)
    if (alpha < 0.5) return { ok: false, why: "effective opacity " + alpha.toFixed(2), x, y }
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

async function setup(page: Page, o: { running?: boolean; moves?: boolean; path?: string; payloads?: W } = {}) {
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
  const fx = orderFixture(SERVED)
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page, { answerMode: "classic" } as const)
  await j.boot(o.path || "/", { initialState: { ...fx.blob, explored: [...fx.heavy, ...fx.light] }, ...(o.payloads ? { payloads: o.payloads } : {}) })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
  // the intro deals the first roll at about 3 s of its clock (`startRoll`, EARLY1); a player opens the drawer after it, so the
  // journeys do: its deal (and its camera's opening) is not a look's doing, and would read as one (NOT COVERED: an open in
  // those first seconds, where the deal's camera may take the map from a card's look)
  for (let i = 0; i < 12 && (await page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  expect(await page.evaluate(() => (window as W).__neural.currentPos != null), "premise: the intro has dealt its first roll").toBe(true)
  await j.advance(2000)
  if (!o.running) await page.evaluate(() => (window as W).__neural.setPaused(true))
  // these journeys answer CARDS: the player knows the moves the plan would ask (the cloze has its own journeys); not when the
  // planner is held (it is what knows the plan) or a journey asks for the cloze
  if (!o.moves && !o.payloads) await j.knowsPlanMoves()
  return { fx, j }
}

async function openMaster(page: Page, touch: boolean) {
  await press(page, ".ng-logo", "open the drawer", touch)
  await page.locator('[data-explore-stats] [data-b="due"]').scrollIntoViewIfNeeded()
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
}

/** the page as a player sees it: what is on screen, measured */
const page$ = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session
  const box = (el: Element | null) => { if (!el || !(el as HTMLElement).offsetParent) return null; const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height } }
  const shown = (sel: string) => [...document.querySelectorAll(sel)].filter((e) => (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().height > 0).length
  const mini = document.querySelector("[data-master-ask] [data-mini-deck]")
  return {
    list: !!(s && s.list), key: s ? s.keys[s.idx] : null, card: box(mini), reveal: shown("[data-master-dock] .mr:not([disabled])"),
    rows: shown("[data-master-row]"), belt: box(document.querySelector("[data-master-top] [data-belt-row]")), count: box(document.querySelector("[data-master-slim]")),
    countText: (document.querySelector("[data-plan-goal]") as HTMLElement | null)?.innerText || "",
    peeks: shown("[data-master-peek]"), peek: box(document.querySelector("[data-master-peek]")), peekText: (document.querySelector("[data-master-peek]") as HTMLElement | null)?.textContent || "",
    at: a._focusedMini && a._focusedMini() && a._focusedMini().at ? a._focusedMini().at() : null,
  }
})
/** the pumped clock RENDERS ONCE PER `advance()` (app `advance`: "sim every tick, RENDER once at the end"), and the light's first
 *  render only sets its fade clock (dt 0): two pumps, so the second render is the one that lights. A browser's rAF renders
 *  every frame, where the same fade takes its 250 ms. */
const settle = async (j: W) => { await j.advance(1500); await j.advance(1500) }
/** the map's one look: the node it holds (`_shownNode`), its frame's own light, and where the frame put it on screen */
const look = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, n = a._shownNode && a._shownNode(), L = a._lastLight
  const ly = a._LY || ((q: W) => q.y), sc = a.W / a.cam.vw
  const xy = n ? { x: (n.x - a.cam.cx) * sc + a.W / 2, y: (ly(n) - a.cam.cy) * sc + a.H / 2 } : null
  const v = a._viewRect ? a._viewRect(null) : null, pane = a.deckShown && !a.isMobile() ? a.sbOffset() : 0
  return { id: n ? n.id : null, idx: n ? n.idx : -1, by: a._shown ? a._shown.by : null, lit: L ? { k: L.k, place: (L.holes || []).filter((h: W) => h.place).map((h: W) => h.i) } : null, xy, view: v && { l: Math.max(v.left, pane), r: v.right, t: v.top, b: v.bottom } }
})
/** what a look must never touch: the roll, the hand, the session, the article */
const roll = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { pos: a.currentPos, focus: a.focusIdx, log: (a.rollLog || []).length, deck: !!a.deck, paused: !!a.paused, opts: (a.optionIdxs || []).length, session: !!a._session, keys: a._session ? a._session.keys.length : 0 }
})
/** the node a deck key names on the side it asks about (as the app's own `_seatMember` resolves it) */
const seatOf = (page: Page, key: string) => page.evaluate((k) => { const a = (window as W).__neural, i = a.nodeForKey(k); return a.nodes[a._seatMember(i, k.endsWith("|Bottom") ? "bottom" : "top")].id }, key)

for (const touch of [true, false]) {
  test.describe(touch ? "390x631, touch" : "1440x900, mouse", () => {
    test.use(touch ? { viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } })

    test(`as it opens: the first card, the belt line on top, the count, one peek, the list behind ≡ (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const { j } = await setup(page)
      await openMaster(page, touch)
      await expect(page.locator("[data-master-dock]"), "a card is open with no further press").toBeVisible({ timeout: 30_000 })
      await j.advance(1500)
      const p = await page$(page)
      expect(p.list, "the page is not the list").toBe(false)
      expect(p.card, "the card is on screen").not.toBeNull()
      expect(p.reveal, "the card is answerable at once: its Reveal is live in the foot").toBe(1)
      expect(p.rows, "no place's row is on screen while a card is open").toBe(0)
      // THE BELT LINE (the owner: "aligned to the top… left and right margins… smaller than the next or previous elements
      // which fits strange"): on top, its edges on the count line's (dev v1.338.0: 57 to 314 against 16 to 326 at 390x631)
      expect(p.belt && p.count && p.belt.b <= p.count.t, "the belt line sits above the count").toBe(true)
      expect(p.belt && p.card && p.belt.b <= p.card.t, "and above the card").toBe(true)
      expect([Math.round(p.belt!.l), Math.round(p.belt!.r)], "its left and right edges are the count line's").toEqual([Math.round(p.count!.l), Math.round(p.count!.r)])
      expect(p.countText, "the count is on screen: numbers up front").toMatch(/\d+ of \d+ today/)
      // ONLY THE NEXT ONE PEEKS, under the card, and names what › opens
      expect(p.peeks, "exactly one peek").toBe(1)
      expect(p.peek && p.card && p.peek.t >= p.card.b, "the peek is under the card").toBe(true)
      expect(p.at, "premise: the open deck has a next card").not.toBeNull()
      const want = p.at![0] < p.at![1] - 1 ? "card " + (p.at![0] + 2) + " of " + p.at![1] : null
      expect(want, "premise: the first deck holds more than one card here (3 owed)").not.toBeNull()
      expect(p.peekText, "the peek names what › opens").toContain(want!)
      await press(page, "[data-master-peek]", "the peek", touch)
      await j.advance(800)
      const q = await page$(page)
      expect([q.key, q.at && q.at[0]], "the peek's press is ›: the same deck's next card").toEqual([p.key, p.at![0] + 1])
      // ≡: the list, with what it held
      await press(page, "[data-master-list]", "≡ in the navigation", touch)
      await j.advance(800)
      const l = await page$(page)
      expect(l.list, "≡ shows the list").toBe(true)
      expect(l.rows, "the places' rows are there").toBeGreaterThan(4)
      for (const [sel, what] of [["[data-master-belts]", "Belt lessons"], ["[data-plan-more]", "More new cards"], ["[data-practice-details]", "Session details & queue"], ["[data-master-start]", "the button back to today's card"]] as const)
        await expect(page.locator(sel), `${what} is on the list`).toBeVisible()
      expect(l.belt, "the belt line is on the list too").not.toBeNull()
    })

    test(`the card's node is the map's one look, on the side it asks about (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const { j } = await setup(page)
      await openMaster(page, touch)
      await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
      await settle(j)
      const p = await page$(page), m = await look(page), want = await seatOf(page, p.key!)
      expect([m.id, m.by], "the map holds the card's node, on its side, as a Practice card's look").toEqual([want, 1])
      if (touch) {
        // the drawer is the screen: nothing lit under it; the camera is at the node for when it shuts
        expect(m.lit, "no light under a phone's drawer").toBeNull()
      } else {
        expect(m.lit && m.lit.k > 0.9 && m.lit.place.includes(m.idx), "lit: its pair stands clear").toBe(true)
        expect(m.xy!.x > m.view!.l && m.xy!.x < m.view!.r && m.xy!.y > m.view!.t && m.xy!.y < m.view!.b, `framed inside the visible map (${JSON.stringify(m.xy)} in ${JSON.stringify(m.view)})`).toBe(true)
      }
      // the next deck's card moves the look with it
      const next = await page.evaluate(() => { const a = (window as W).__neural, s = a._session; return s.keys.findIndex((k: string, i: number) => i > s.idx && a._masterSeatOf(s, k) !== a._masterSeatOf(s, s.keys[s.idx])) })
      expect(next, "premise: the session holds a second place").toBeGreaterThan(0)
      await page.evaluate((i) => { const a = (window as W).__neural; a._sessionOpeners[i]() }, next)
      await settle(j)
      const k2 = await page.evaluate(() => { const a = (window as W).__neural; return a._session.keys[a._session.idx] })
      expect((await look(page)).id, "the next place's card: the look moved to it").toBe(await seatOf(page, k2))
      // ≡: no card is asked, and the map lets the card's node go (the first cut kept it named over the list and a cloze)
      await press(page, "[data-master-list]", "≡ in the navigation", touch)
      await j.advance(300)
      expect((await look(page)).id, "the list shown: the map holds no card's node").toBeNull()
    })

    if (!touch) test("a settled hover is the same look, and touches nothing of the roll (mouse)", async ({ page }) => {
      const { j } = await setup(page)
      await openMaster(page, false)
      await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
      await settle(j)
      const card = await look(page), r0 = await roll(page)
      // an orb on the visible map that is not the card's: one of the moves its light shows, on screen and clear of the drawer
      const tgt = await page.evaluate(() => {
        const a = (window as W).__neural, L = a._lastLight, pane = a.sbOffset()
        const h = (L && L.holes || []).find((x: W) => !x.place && x.x > pane + 40 && x.x < innerWidth - 40 && x.y > 80 && x.y < innerHeight - 120)
        return h ? { i: h.i, x: h.x, y: h.y, id: a.nodes[h.i].id } : null
      })
      expect(tgt, "premise: the card's light shows a move on the visible map").not.toBeNull()
      await page.mouse.move(tgt!.x - 30, tgt!.y - 30)
      await page.mouse.move(tgt!.x, tgt!.y)
      await j.advance(200)
      expect((await look(page)).id, "at 200 ms nothing has moved: the look is still the card's").toBe(card.id)
      await j.advance(400)
      const h = await look(page)
      expect([h.id, h.by], "at 600 ms the hovered orb is the look").toEqual([tgt!.id, 2])
      await j.advance(2500)
      const h2 = await look(page)
      expect(h2.lit && h2.lit.k > 0.9 && h2.lit.place.includes(h2.idx), "lit, as the card's node was").toBe(true)
      expect(h2.xy!.x > h2.view!.l && h2.xy!.x < h2.view!.r && h2.xy!.y > h2.view!.t && h2.xy!.y < h2.view!.b, "framed inside the visible map").toBe(true)
      expect(await roll(page), "the roll, the hand, the session and the article untouched by a hover").toEqual(r0)
      // a jiggle after the flight: no second flight (see the header's NON-KILL)
      await page.mouse.move(tgt!.x + 6, tgt!.y + 4)
      await j.advance(1500)
      expect((await look(page)).id, "a 7 px jiggle keeps the look").toBe(tgt!.id)
      // the pointer onto the drawer: at 0.5 s the look stays; past 0.7 s it goes back to the asked card
      await page.mouse.move(180, 500)
      await j.advance(500)
      expect((await look(page)).id, "0.5 s off the map: the look stays").toBe(tgt!.id)
      await j.advance(600)
      const back = await look(page)
      expect([back.id, back.by], "1.1 s off the map: the look is the asked card's again").toEqual([card.id, 1])
      expect(await roll(page), "and still nothing of the roll touched").toEqual(r0)
      // OVER A RUNNING ROLL a resting pointer names, and moves nothing (PUX1-M3). Counted as FLIGHTS (`hover_look`, one beat a
      // flight, through a wrapper so the beat buffer's trimming cannot hide one): a look begun over a running roll is ended by
      // the roll's own camera within a frame, so "no look held now" passed with the mutant in (the first cut of this step)
      await page.evaluate(() => { const a = (window as W).__neural, f = a.fx; (window as W).__flights = 0; a.fx = function (b: string, p: W) { if (b === "hover_look") (window as W).__flights++; return f.call(this, b, p) } })
      await page.evaluate(() => { const a = (window as W).__neural; a.setDeckOpen(false) })
      await page.evaluate(() => { const a = (window as W).__neural; a.setPaused(false) })
      await j.advance(1000)
      const run = await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes.find((q: W) => q.ty === "positions" && q.idx !== a.focusIdx && q.pi !== a.focusIdx && a.rsAllowsIdx(q.idx)); const ly = a._LY || ((q: W) => q.y), sc = a.W / a.cam.vw; return { id: n.id, x: (n.x - a.cam.cx) * sc + a.W / 2, y: (ly(n) - a.cam.cy) * sc + a.H / 2, shown: a._shown ? a._shown.i : null, paused: a.paused } })
      expect(run.paused, "premise: the roll runs").toBe(false)
      // the pointer a mouse on the map (moved there for real), and the app's own hover record on a position orb that is not
      // the one stood on (the orb may sit under the running roll's own overlays, where no pointer reaches it): the same input
      // the frame reads, held 0.9 s, well past the 0.4 s settle
      await page.mouse.move(700, 200); await page.mouse.move(720, 210)
      await page.evaluate((id) => { const a = (window as W).__neural, n = a.nodes.find((q: W) => q.id === id); a._hover = { idx: n.idx, t: a.now } }, run.id)
      await j.advance(900)
      expect(await page.evaluate(() => (window as W).__flights), "over a running roll a resting pointer moves nothing").toBe(0)
    })
  })
}

// ── THE READER OF PR #494 (PUX1-R1, 1 Dec 2026; reports/review-pr494.md): each finding reproduced here first, red on the
// build it was found on, then fixed. Pressed the way a player presses; ≡ is pressed ONCE where a bounce is the claim (the DSL's
// `masterList()` retries, which would press past it).
const flights = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, f = a.fx; (window as W).__flights = 0; (window as W).__firsts = 0
  a.fx = function (b: string, p: W) { if (b === "hover_look") (window as W).__flights++; if (b === "master_card_first") (window as W).__firsts++; return f.call(this, b, p) } })
const listShown = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session, vis = (q: string) => { const e = document.querySelector(q) as HTMLElement | null; return !!e && e.offsetParent !== null && e.getBoundingClientRect().height > 0 }
  return { list: !!(s && s.list), belts: vis("[data-master-belts]"), dock: vis("[data-master-dock]") }
})

for (const touch of [true, false]) {
  test.describe(touch ? "the reader's findings, 390x631, touch" : "the reader's findings, 1440x900, mouse", () => {
    test.use(touch ? { viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } })

    // FINDING 1, route H: a corridor door (the list, its shelf unfolded), the shelf folded, "Start today's session", then ≡ ONCE
    // (PLAN2 round 2: at 390x631 More's price, landing after the frame once its button is in view, repainted the list after the
    // fold, and card first opened a card by itself: unfolding the shelf now spends card first, `_masterBelts`. Mutant SB, that
    // spend taken away: this test red at the touch size, the mouse size green, its price landing before the fold)
    test(`R1-1: ≡ shows the list at its first press after a card the player opened (a corridor door, then the button) (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const { j } = await setup(page)
      await press(page, ".ng-logo", "open the drawer", touch)
      await flights(page)
      await page.evaluate(() => (window as W).__neural.openCorridor())   // a corridor door's own effect (View Collection, an objective)
      await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return !!(s && s.plan && s.view) }), { timeout: 30_000, message: "the plan is in" }).toBe(true)
      await j.advance(600)
      expect((await listShown(page)).list, "premise: a corridor door shows the list").toBe(true)
      await page.locator("[data-master-belts]").scrollIntoViewIfNeeded()
      await press(page, "[data-master-belts]", "Belt lessons: the shelf folded", touch)
      await page.locator("[data-master-start]").scrollIntoViewIfNeeded()
      await press(page, "[data-master-start]", "Start today's session", touch)
      await expect(page.locator("[data-master-dock]"), "premise: the button opened a card").toBeVisible()
      await j.advance(600)
      await press(page, "[data-master-list]", "≡, once", touch)
      await j.advance(800)
      expect(await listShown(page), "one press of ≡ shows the list, and nothing opens a card again").toEqual({ list: true, belts: true, dock: false })
      expect(await page.evaluate(() => (window as W).__firsts), "no card-first open after the player's own card").toBe(0)
    })

    // FINDING 3: "View Collection" on a reward card while a card is open: the corridor's door
    test(`R1-3: View Collection while a card is open shows the list and its shelf (${touch ? "touch" : "mouse"})`, async ({ page }) => {
      const { j } = await setup(page)
      await openMaster(page, touch)
      await expect(page.locator("[data-master-dock]"), "premise: a card is open").toBeVisible({ timeout: 30_000 })
      await j.advance(600)
      await page.evaluate(() => (window as W).__neural.queueChallengeReward("coin", "frame-job"))
      await press(page, "[data-reward-collection]", "View Collection", touch)
      await j.advance(800)
      const shelf = "[data-practice-page] [data-rewards-shelf]"
      const st = await page.evaluate((q) => { const d = document.querySelector(q) as HTMLDetailsElement | null; const r = d && d.getBoundingClientRect(); return { open: !!d && d.open, shown: !!d && d.offsetParent !== null && !!r && r.height > 0 } }, shelf)
      expect([(await listShown(page)).list, st.open, st.shown], "the list shows, its rewards shelf open and on screen").toEqual([true, true, true])
    })
  })
}

test.describe("the reader's findings, 1440x900, mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // FINDING 1, route A: the button pressed before the planner is in; the plan lands; then ≡ ONCE
  test("R1-1: ≡ shows the list at its first press after a card opened before the plan landed", async ({ page }) => {
    const { j } = await setup(page, { payloads: { "app/gameplan.js": { never: true } } })
    await press(page, ".ng-logo", "open the drawer", false)
    await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", false)
    await expect(page.locator("[data-master-start]"), "premise: the planner is held, the list shows its button").toBeEnabled({ timeout: 30_000 })
    await press(page, "[data-master-start]", "Start today's session, the planner not in", false)
    await expect(page.locator("[data-master-dock]"), "premise: the button opened a card").toBeVisible()
    await flights(page)
    j.releasePayload("app/gameplan.js")
    await expect.poll(() => page.evaluate(() => { const s = (window as W).__neural._session; return !!(s && s.plan && s.view) }), { timeout: 30_000, message: "the plan lands" }).toBe(true)
    await j.advance(800)
    await press(page, "[data-master-list]", "≡, once", false)
    await j.advance(800)
    expect(await listShown(page), "one press of ≡ shows the list").toEqual({ list: true, belts: true, dock: false })
    expect(await page.evaluate(() => (window as W).__firsts), "no card-first open after the player's own card").toBe(0)
  })

  // FINDING 2 (a): a card's look, then Esc while the roll the drawer paused waits: the roll runs and the look lets the camera go
  test("R1-2a: Esc after a card's look: the roll runs, and the look's hold and name are gone", async ({ page }) => {
    const { j } = await setup(page, { running: true })
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    const t = await page.evaluate(() => { const a = (window as W).__neural; (window as W).__lookT = a._shown && a._shown.t; return { by: a._shown && a._shown.by, paused: a.paused, pane: a._paneAutoPaused } })
    expect(t, "premise: a card's look, the game held by the drawer").toEqual({ by: 1, paused: true, pane: true })
    await page.keyboard.press("Escape")
    await j.advance(500)
    const after = await page.evaluate(() => { const a = (window as W).__neural; return { paused: a.paused, held: a.camHeld(), shown: !!a._shownNode(), lit: !!(a._lastLight && a._lastLight.k > 0 && (a._lastLight.holes || []).some((h: W) => h.place)) } })
    expect(after, "the roll runs; the look holds no camera, names nothing and lights nothing").toEqual({ paused: false, held: false, shown: false, lit: false })
  })

  // FINDING 2 (b): a hover's look, then Esc: the same
  test("R1-2b: Esc after a settled hover's look: the roll runs, and the hover's hold and name are gone", async ({ page }) => {
    const { j } = await setup(page, { running: true })
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    const tgt = await page.evaluate(() => {
      const a = (window as W).__neural, L = a._lastLight, pane = a.sbOffset()
      const h = (L && L.holes || []).find((x: W) => !x.place && x.x > pane + 40 && x.x < innerWidth - 40 && x.y > 80 && x.y < innerHeight - 120)
      return h ? { x: h.x, y: h.y } : null
    })
    expect(tgt, "premise: a move on the visible map").not.toBeNull()
    await page.mouse.move(tgt!.x - 30, tgt!.y - 30); await page.mouse.move(tgt!.x, tgt!.y)
    await j.advance(600)
    expect(await page.evaluate(() => { const a = (window as W).__neural; (window as W).__lookT = a._shown && a._shown.t; return a._shown && a._shown.by }), "premise: a hover's look").toBe(2)
    await page.keyboard.press("Escape")
    await j.advance(500)
    const after = await page.evaluate(() => { const a = (window as W).__neural; return { paused: a.paused, held: a.camHeld(), shown: !!a._shownNode(), lit: !!(a._lastLight && a._lastLight.k > 0 && (a._lastLight.holes || []).some((h: W) => h.place)) } })
    expect(after, "the roll runs; the hover's look holds no camera, names nothing and lights nothing").toEqual({ paused: false, held: false, shown: false, lit: false })
  })

  // FINDING 2 (a'): the other way the game resumes under a card: a move played from the hand beside the open drawer (a computer;
  // S2-R1's case for the cloze, map-cloze-place.spec.ts). Esc above also shuts the drawer, which ends a card's look by itself;
  // here the card stays open, and only the game running can end its look
  test("R1-2e: a move played beside an open card: the game runs, and the card's look names, lights and holds nothing", async ({ page }) => {
    const { j } = await setup(page)
    // a board staged at a place, its hand dealt (as a press on the place stages it; map-cloze-place.spec.ts's setup)
    await page.evaluate(() => { const a = (window as W).__neural; a.stageRollAt(a.nodeForKey("Half Guard|Top"), "top") })
    for (let i = 0; i < 16; i++) { await j.advance(1000); if (await page.evaluate(() => ((window as W).__neural.optionIdxs || []).length > 0)) break }
    await j.advance(2500)
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    expect((await look(page)).by, "premise: a card's look").toBe(1)
    const t = await page.evaluate(() => {
      const a = (window as W).__neural
      for (const i of a.optionIdxs || []) {
        const e = document.querySelector(`[data-tech="${a.nodes[i].t}"] .ng-choice-title-button`) as HTMLElement | null, r = e && e.getBoundingClientRect()
        const top = r && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
        if (r && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && top && e!.contains(top)) return a.nodes[i].t as string
      }
      return ""
    })
    expect(t, "premise: a card of the hand dealt beside the drawer, where the mouse reaches it").not.toBe("")
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    await j.pick(t)
    await j.advance(200)
    const after = await page.evaluate(() => { const a = (window as W).__neural; return { paused: a.paused, card: !!document.querySelector("[data-master-dock]")?.getClientRects().length, shown: !!a._shownNode(), lit: !!(a._lastLight && a._lastLight.k > 0 && (a._lastLight.holes || []).some((h: W) => h.place)) } })
    // (no read of `camHeld()` here: a played move may take the roll's own lease; the look takes none, R1-2a)
    expect(after, "the game runs beside the open card; the card's look names nothing and lights nothing").toEqual({ paused: false, card: true, shown: false, lit: false })
  })

  // FINDING 2 (c): a page arrival (a staged board), a card open past the hold: the card's node stays framed and lit
  test("R1-2c: on a page arrival, a card's look keeps its node framed past the hold: the staged board's camera does not take it back", async ({ page }) => {
    const { j } = await setup(page, { path: "/Positions/Mount/Top" })
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    expect((await look(page)).by, "premise: a card's look").toBe(1)
    await j.advance(4000); await j.advance(4000); await j.advance(1500)
    const m = await look(page)
    expect(m.lit && m.lit.place.includes(m.idx), "the card's node is still lit").toBe(true)
    expect(m.xy!.x > m.view!.l && m.xy!.x < m.view!.r && m.xy!.y > m.view!.t && m.xy!.y < m.view!.b, `and still framed in the visible map past the 7 s hold (${JSON.stringify(m.xy)} in ${JSON.stringify(m.view)})`).toBe(true)
  })

  // FINDING 4: Last rolls' door (`openMasterAt`) opens its place, and nothing else first
  test("R1-4: openMasterAt opens the place asked for and never today's first one first", async ({ page }) => {
    const { j } = await setup(page)
    await press(page, ".ng-logo", "open the drawer", false)
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._gameplanRuntime), { timeout: 30_000 }).toBe(true)
    const want = await page.evaluate(() => { const a = (window as W).__neural, v = a.planSummary().visits; return { second: v[1].seat, first: v[0].seat } })
    expect(want.second, "premise: the plan's second place is not its first").not.toBe(want.first)
    await flights(page)
    await page.evaluate(() => { const a = (window as W).__neural, f = a._lookAt; (window as W).__looks = []; a._lookAt = function (i: number, by: number, rid: W) { (window as W).__looks.push(a.nodes[i].id); return f.call(this, i, by, rid) } })
    await page.evaluate((k) => (window as W).__neural.openMasterAt(k), want.second)
    await expect(page.locator("[data-master-dock]"), "the place opens").toBeVisible({ timeout: 30_000 })
    await j.advance(800)
    const r = await page.evaluate(() => ({ firsts: (window as W).__firsts, looks: (window as W).__looks, open: (() => { const a = (window as W).__neural, s = a._session; return s.czOpen != null ? s.czOpen : a._masterSeatOf(s, s.keys[s.idx]) })() }))
    expect(r.open, "the place asked for is the one open").toBe(want.second)
    expect(r.firsts, "no card-first open was run").toBe(0)
    const seconds = await page.evaluate((k) => { const a = (window as W).__neural, i = a.nodeForKey(k); return [a.nodes[i].id, a.nodes[a.nodes[i].pi]?.id].filter(Boolean) }, want.second)
    expect(r.looks.every((id: string) => seconds.includes(id)), `the map was only ever sent to the place asked for (${JSON.stringify(r.looks)})`).toBe(true)
  })

  // FINDING 5: no-gi: a card whose orb the ruleset does not draw names nothing on the map
  test("R1-5: no-gi: a card whose orb the map does not draw is not the map's look", async ({ page }) => {
    const { j } = await setup(page)
    await page.evaluate(() => (window as W).__neural.setGiMode("nogi"))
    await j.advance(600)
    const key = await page.evaluate(() => {
      const a = (window as W).__neural
      for (const k of Object.keys(a._lessonIndex || {})) {
        const i = a.nodeForKey(k); if (i < 0) continue
        const m = a._seatMember(i, k.endsWith("|Bottom") ? "bottom" : "top")
        if (!a.rsAllowsIdx(m) && a.beltUnlocked(a._lessonIndex[k].belt)) return k
      }
      return null
    })
    expect(key, "premise: a lesson whose orb no-gi does not draw").not.toBeNull()
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    await page.evaluate((k) => (window as W).__neural._practiceLesson(k), key)
    await j.advance(800)
    expect(await page.evaluate((k) => { const s = (window as W).__neural._session; return s.keys[s.idx] }, key), "premise: the lesson's card is the open one").toBe(key)
    // nothing is the map's look: not the hidden orb, and not the card before's either (that would name what is not asked)
    const n = await page.evaluate(() => { const a = (window as W).__neural, n = a._shownNode(); return n ? { id: n.id, drawn: a.rsAllowsIdx(n.idx) } : null })
    expect(n, "the map names no orb for a card whose orb it does not draw").toBeNull()
  })

  // ROUND 2 (PUX1-R2, the reader's R2-1 and the orchestrator's call, until the owner settles hover in the lab): a HOVER's look
  // only while the drawer is open (`NG_HOVER.drawerOnly`). On a page arrival the board is held with the article and its
  // question up; with gameplan.js in (the drawer opened once loads it), a mouse resting on another node flew the camera off
  // the page's own position and dimmed the map. The drawer open, the hover works as before.
  test("R2-1: on a page arrival, the drawer shut, a resting mouse moves nothing; the drawer open, the hover's look comes", async ({ page }) => {
    const { j } = await setup(page, { path: "/Positions/Mount" })
    await page.evaluate(() => (window as W).__neural._ensureGameplanRuntime())   // what the drawer's first open loads
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._gameplanRuntime), { timeout: 30_000, message: "premise: gameplan.js is in" }).toBe(true)
    const staged = () => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a._staged], p = a.pairMid(n), sc = a.W / a.cam.vw; return { at: a._staged, x: a.W / 2 + (p.x - a.cam.cx) * sc, y: a.H / 2 + (p.y - a.cam.cy) * sc, deck: !!a.deckShown, paused: !!a.paused } })
    const s0 = await staged()
    expect([s0.at != null, s0.deck, s0.paused], "premise: a staged board, held, the drawer shut").toEqual([true, false, true])
    await flights(page)
    const orb = () => page.evaluate(() => {
      const a = (window as W).__neural, R = a._viewRect(), sc = a.W / a.cam.vw, c = a.canvas.getBoundingClientRect(), st = a.nodes[a._staged]
      const mine = new Set([a._staged, st.pi, a.focusIdx])
      for (const n of a.nodes) {
        if (n.rep === false || mine.has(n.idx) || mine.has(n.pi) || !a.rsAllowsIdx(n.idx)) continue
        const p = a.pairMid(n), x = c.left + a.W / 2 + (p.x - a.cam.cx) * sc, y = c.top + a.H / 2 + (p.y - a.cam.cy) * sc
        if (x < c.left + R.left + 60 || x > c.left + R.left + R.width - 60 || y < c.top + R.top + 60 || y > c.top + R.top + R.height - 60) continue
        if (document.elementFromPoint(x, y) !== a.canvas) continue
        a._updateHover({ clientX: x, clientY: y }); const h = a._hover && a._hover.idx; a._hover = null
        if (h != null && h >= 0 && !mine.has(h)) return { x, y, id: n.id }
      }
      return null
    })
    const t = await orb()
    expect(t, "premise: another node on the visible map, the map itself under it").not.toBeNull()
    await page.mouse.move(t!.x - 20, t!.y - 20); await page.mouse.move(t!.x, t!.y)
    await j.advance(200)
    expect(await page.evaluate(() => { const h = (window as W).__neural._hover; return !!h && h.idx >= 0 }), `premise: the pointer is over a node (${t!.id})`).toBe(true)
    await j.advance(1200)
    const s1 = await staged()
    expect(await page.evaluate(() => (window as W).__flights), "the drawer shut: no hover's look").toBe(0)
    expect(await page.evaluate(() => { const s = (window as W).__neural._shown; return s ? s.by ?? 0 : null }), "nothing is the map's look").toBeNull()
    expect(Math.hypot(s1.x - s0.x, s1.y - s0.y), "and the page's own position has not moved on the map").toBeLessThan(4)
    // the drawer open: the same resting pointer, on a node beside the drawer, is the map's look
    await press(page, ".ng-logo", "open the drawer", false)
    await j.advance(1500)
    const t2 = await orb()
    expect(t2, "premise: a node on the visible map beside the drawer").not.toBeNull()
    await page.mouse.move(t2!.x - 20, t2!.y - 20); await page.mouse.move(t2!.x, t2!.y)
    await j.advance(900)
    expect(await page.evaluate(() => (window as W).__flights), "the drawer open: the hover's look").toBeGreaterThanOrEqual(1)
    expect(await page.evaluate(() => { const s = (window as W).__neural._shown; return s && s.by }), "a hover's look is the map's look").toBe(2)
  })

  // ROUND 2 (the reader's K2r): a pan ends a card's look, as it ends every hold (`releaseCamera`), the drawer open: a drag on
  // the map, or one notch of the wheel; the pointer then goes back to the drawer, so the hover's own leave rule is not it
  for (const how of ["drag", "wheel"] as const) test(`R2-2: a ${how} on the map ends the card's look (the drawer open)`, async ({ page }) => {
    const { j } = await setup(page)
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a._shown && a._shown.by, !!a._shownNode()] }), "premise: a card's look, named").toEqual([1, true])
    const p = await page.evaluate(() => {
      const a = (window as W).__neural, c = a.canvas.getBoundingClientRect()
      for (let y = 300; y < innerHeight - 200; y += 17) for (let x = a.sbOffset() + 200; x < innerWidth - 80; x += 23) {
        if (document.elementFromPoint(x, y) !== a.canvas) continue
        a._updateHover({ clientX: x, clientY: y }); const h = a._hover && a._hover.idx >= 0; a._hover = null
        if (!h) return { x, y }
      }
      return null
    })
    expect(p, "premise: a free point of the map beside the drawer").not.toBeNull()
    await page.mouse.move(p!.x, p!.y)
    if (how === "drag") { await page.mouse.down(); await page.mouse.move(p!.x + 60, p!.y + 20, { steps: 6 }); await page.mouse.up() }
    else await page.mouse.wheel(0, 240)
    await page.mouse.move(150, 500)
    await j.advance(300)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return { shown: !!a._shownNode(), by: a._shown ? a._shown.by : null } }), `the ${how} ended the card's look`).toEqual({ shown: false, by: null })
  })

  // FINDING 6: reduced motion: a look is put there at once, as the app's other camera moves are (`_pullBack`, `_chainFrame`)
  test("R1-6: reduced motion: a card's look and a settled hover's look move the camera at once, with no flight", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const { j } = await setup(page)
    expect(await page.evaluate(() => (window as W).__neural._reducedMotion()), "premise: the app reads reduced motion").toBe(true)
    await openMaster(page, false)
    await expect(page.locator("[data-master-dock]")).toBeVisible({ timeout: 30_000 })
    await settle(j)
    const gap = () => page.evaluate(() => { const a = (window as W).__neural, c = a.cam, t = a.camTarget; return { by: a._shown && a._shown.by, d: Math.hypot(c.cx - t.cx, c.cy - t.cy) / t.vw + Math.abs(Math.log(c.vw / t.vw)) } })
    // the card's look: read in the same task as the press that made it, before any frame could fly
    const card = await page.evaluate(() => { const a = (window as W).__neural, s = a._session; a._cardLook(s.keys[s.idx]); const c = a.cam, t = a.camTarget; return Math.hypot(c.cx - t.cx, c.cy - t.cy) / t.vw + Math.abs(Math.log(c.vw / t.vw)) })
    expect(card, "the card's look: the camera is on its framing at once").toBeLessThan(1e-6)
    const tgt = await page.evaluate(() => {
      const a = (window as W).__neural, L = a._lastLight, pane = a.sbOffset()
      const h = (L && L.holes || []).find((x: W) => !x.place && x.x > pane + 40 && x.x < innerWidth - 40 && x.y > 80 && x.y < innerHeight - 120)
      return h ? { x: h.x, y: h.y } : null
    })
    expect(tgt, "premise: a move on the visible map").not.toBeNull()
    await page.mouse.move(tgt!.x - 30, tgt!.y - 30); await page.mouse.move(tgt!.x, tgt!.y)
    await j.advance(450)
    const h = await gap()
    expect(h.by, "premise: a hover's look").toBe(2)
    expect(h.d, "the hover's look: the camera is on its framing at once, no flight").toBeLessThan(1e-6)
  })
})
