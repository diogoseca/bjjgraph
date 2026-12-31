import { expect, test, type Page } from "@playwright/test"
import { heldReward, barTakes, journey } from "../dsl"

/**
 * IN MASTER THE GAME THE MAP RINGS ONLY THE OPEN CARD'S PLACE (RINGS1, v1.404.1). The owner, 17 Dec 2026, on a frame of a
 * "Guess the moves" card at Side Control Bottom with six other places ringed around it: "what are these other techniques that
 * show this aureola? I assumed it'd be just side control and the 2 moves out of side control bot no? why not? ... fix".
 * The rings were `_sessionNodes`, every place of every card in the day's session, each on the half `nodeForKey` registers
 * first. Now `_sessionRings()` (app.src.jsx) rings the open card's place alone, on the card's side, while it is on screen;
 * a session that shows a SET on purpose (a System's review, a Path lesson) rings it whole, as before.
 * Read from what the frame PUBLISHED (`_lastSessionRings`: `set`, what the session rings; `drawn`, which of them the frame
 * stroked and weighs, the lit place's left out), never from `_sessionNodes` (CLAUDE.md 6.3). The card's place is the half its
 * side names (`_seatMember`, the cloze's and the card look's own seam, as map-cloze-place.spec.ts and practice-drawer.spec.ts
 * read it). The player: three places owe moves and cards (map-cloze-place.spec.ts's seeding, by the map's own ordinals), and
 * the deck of one of the open cloze's HIDDEN moves is due too, so the session holds an orb the cloze must not single out (L2).
 * Pressed by a real mouse at 1440x900 and a touch tap at 390x631, at points `elementFromPoint` confirms are the control.
 * The harness serves `{}` for dossiers: nothing here reads a film or an article.
 *
 * MUTANTS, each built alone into the served bundle, every one RED at the step named (the table: docs/Changelog-Archive.md,
 * v1.404.1):
 *   R1 every session place ringed in Master the game too (the old rule) → "1440…" and "390…" at "before Show: the cloze's
 *      place alone"; practice-page P1-F and practice-drawer PD2 at "…and only it"
 *   R2 the previous card's place left ringed                            → "1440…" and "390…" at "<card>: its place alone" (the set
 *      holds the previous card's place beside it)
 *   R3 a hidden move ringed before Show (the cloze's face-down orbs)    → "1440…" and "390…" at "before Show: the cloze's
 *      place alone"
 *   R4 the ring on the half `nodeForKey` registers (the top half of a "|Bottom" card) → "1440…" and "390…" at "before Show:
 *      the cloze's place alone"
 *   R5 the other places keep the session's weight (`_nodeHalfW` reading `_sessionNodes`) → "1440…" at "the other places
 *      carry no session weight"
 *   R6 the end card does not end it                                     → practice-page P1-C at "the session's end rings nothing"
 * NOT PINNED HERE: the checkpoint (`_checkpoint`; the derivation reads `_sessionInline`, which a checkpoint ends); the
 * session's other places named (nothing names one, before this change or after: asserted at 1440 as a guard, no mutant).
 */

type W = any
const DAY = 20774
const SEAT = "Mount|Bottom"
const PLACES = ["Mount|Bottom", "Side Control|Bottom", "Closed Guard|Bottom"]

async function press(page: Page, selector: string, what: string, touch: boolean, scroll = true) {
  await barTakes(page)
  if (selector !== "[data-master-list]" && await page.locator("[data-master-dock]").isVisible() && !(await page.locator(selector).first().isVisible())) await journey(page).masterList()
  if (scroll) await page.locator(selector).first().scrollIntoViewIfNeeded()
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: "off screen", x, y }
    const top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

/** the seeded player: at each place six moves (five owed, at the seat a sixth remembered and not due) and two cards due on the
 *  place's own deck; and two cards due on the deck of the seat's first owed move, a move its cloze hides; a daily goal of 60,
 *  so the plan takes every due deck as well as the moves. `live`: a roll landed
 *  there (the drawer is what holds it; a phone's look takes that hold); else the board staged at Half Guard, top */
async function setup(page: Page, live?: string) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/", { initialState: { v: 2, explored: PLACES } })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
  if (live) await j.land(live)
  else await j.advance(12000)   // the root intro finishes before a seat is staged
  const seeded = await page.evaluate(async ({ places, seat, live }: W) => {
    const a = (window as W).__neural, d = a._epochDay(), out: W = { dealt: {}, hiddenKey: null }
    a.moves = a.moves || {}
    a.settings.dailyGoal = 60   // the seventeen owed moves fill a goal of 20 (each is one, U200): room for every due deck too
    const due = async (k: string) => {
      await a.hydrateDeck(k)
      a.srs[k] = a.srs[k] || {}
      for (const c of (a._cardsOf(a.flashcards.decks[k]) || []).slice(0, 2)) a.srs[k][a.cardKey(c)] = [d - 3, 7, d - 10]
    }
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = k === seat && n === 5 ? [d + 30, 30, d - 1, 1, 30, 30] : [d - 1 - n, 7, d - 8 - n, 1, 7, 7] })
      out.dealt[k] = dl.length
      await due(k)
      if (k === seat) {
        // the seat's first owed move whose deck holds cards, resolved as the cloze resolves a move (its dealt card, by the map's
        // ordinal): its deck is due too
        const opts = a._dealtOpts(i, role) || []
        for (const m of dl.slice(0, 5)) {
          const opt = opts.find((x: W) => String(a._ordById.get(a.siteIdOf(a.nodes[x.idx].id))) === String(m))
          if (!opt) continue
          const k2 = a.deckKeyFor(a.nodes[opt.idx]).key
          await a.hydrateDeck(k2)
          if (!(a._cardsOf(a.flashcards.decks[k2]) || []).length) continue
          out.hiddenKey = k2; out.hiddenIdx = opt.idx; await due(k2); break
        }
      }
    }
    a._movesRev = (a._movesRev || 0) + 1; a._bumpStageVer && a._bumpStageVer()
    a._saveProgress(); a._flushSave()
    if (!live) a.stageRollAt(a.nodeForKey("Half Guard|Top"), "top")   // as a press on its place on the map stages it
    return out
  }, { places: PLACES, seat: SEAT, live })
  for (const k of PLACES) expect(seeded.dealt[k], `premise: ${k} deals at least six moves`).toBeGreaterThanOrEqual(6)
  expect(seeded.hiddenKey, "premise: the seat's first owed move has a deck").toBeTruthy()
  if (!live) { for (let i = 0; i < 16; i++) { await j.advance(1000); if (await page.evaluate(() => ((window as W).__neural.optionIdxs || []).length > 0)) break } }
  await j.advance(2500)
  return { j, hiddenKey: seeded.hiddenKey as string }
}
async function openCloze(page: Page, touch: boolean) {
  await press(page, ".ng-logo", "open the drawer", touch, false)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000, message: "the worth plan lands" }).toBe("worth")
  await journey(page).masterList()   // the page opens on its first ask; the places' rows wait on the list
  await expect(page.locator(`[data-master-row="${SEAT}"]`).first(), "the place's row is painted").toBeVisible({ timeout: 30_000 })
  await press(page, `[data-master-row="${SEAT}"]`, "the place's row", touch)
  await expect(page.locator(`[data-cloze="${SEAT}"]`), "its cloze is open").toBeVisible()
  for (let i = 0; i < 4 && (await heldReward(page)); i++) { await press(page, "[data-reward-close]", "put the earned reward away", touch, false); await page.waitForTimeout(150) }
}

/** what the last frame rang (`_lastSessionRings`), the open card and its place (the half its side names), the session's places,
 *  the open cloze's face-down orbs (each and its pair's other half), the lit place, what the frame named, and each session
 *  place's width as the names measure it against its bare silhouette (`_nodeHalfW`: the session's weight is x3) */
const rings = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session, R = a._lastSessionRings
  const key = s ? (s.czOpen != null ? s.czOpen : s.keys[s.idx]) : null, hub = key ? a.nodeForKey(key) : -1
  const place = hub >= 0 ? a._seatMember(hub, key.endsWith("|Bottom") ? "bottom" : "top") : -1
  const c = s && s.czOpen != null && s.cz ? s.cz.get(s.czOpen) : null
  const down: number[] = c ? [...c.down] : []
  const ratio = (i: number) => { const n = a.nodes[i]; return a._nodeHalfW(n, 1, 1, 1) / a._nodeHalfW(n, 1, 1, 1, true) }
  const session: number[] = (a._sessionNodes || []).slice()
  return { card: s ? (s.czOpen != null ? "cz:" + s.czOpen : "deck:" + key + "#" + (a._deckState?.[key]?.idx ?? 0)) : null, key, place,
    set: R ? R.set.slice() : null, drawn: R ? R.drawn.slice() : null, session, down, shown: c ? !!c.shown : null, list: s ? !!s.list : null,
    lit: a._lastLight ? a._lastLight.place : null, named: (a._lastNameBoxes || []).map((b: W) => b.i as number),
    weight: Object.fromEntries(session.map((i) => [i, +ratio(i).toFixed(2)])), placeWeight: place >= 0 ? +ratio(place).toFixed(2) : null,
    look: !!a._czLookOn(), drawer: !!a.deckShown }
})
type Rings = Awaited<ReturnType<typeof rings>>
/** the other places of the session: neither the card's place nor its pair's other half */
const others = (page: Page, r: Rings) => page.evaluate(({ session, place }) => {
  const a = (window as W).__neural, pi = a.nodes[place].pi
  return session.filter((i: number) => i !== place && i !== pi)
}, { session: r.session, place: r.place })

/** one card on: the open card's › (a real press), then frames until the open card is another */
async function next(page: Page, j: W, touch: boolean, from: string) {
  await press(page, "[data-master-bar] [data-cz-step], [data-master-bar] .mn", "›", touch, false)   // (a cloze's › or a card's)
  for (let i = 0; i < 20; i++) { await j.advance(100); if ((await rings(page)).card !== from) return }
}

for (const size of [{ width: 1440, height: 900, touch: false }, { width: 390, height: 631, touch: true }]) {
  test.describe(`${size.width}x${size.height}, ${size.touch ? "touch" : "mouse"}`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })

    test(`${size.width}: Master the game rings the open card's place alone: a cloze before and after Show, then each card in turn, then the list`, async ({ page }) => {
      const { j, hiddenKey } = await setup(page, size.touch ? "Half Guard Top" : undefined)
      await openCloze(page, size.touch)
      await j.advance(1500)
      let r = await rings(page)
      const hiddenNode = await page.evaluate((k) => (window as W).__neural.nodeForKey(k), hiddenKey)
      expect(r.session.length, "premise: the session holds several places").toBeGreaterThanOrEqual(3)
      expect(r.down.length, "premise: the cloze hides moves").toBeGreaterThan(0)
      const keys = await page.evaluate(() => (window as W).__neural._session.keys.slice())
      expect(r.session.some((i) => r.down.includes(i)),
        `premise: the session holds a deck of a move the cloze hides (${hiddenKey}: ${hiddenNode}; hidden ${r.down.join(",")}; keys ${keys.join(" / ")})`).toBe(true)
      expect([r.card, r.shown, r.list], "premise: the cloze is the open card, not shown").toEqual(["cz:" + SEAT, false, false])
      expect(r.set, "before Show: the cloze's place alone, on the card's side (no other place, no hidden move)").toEqual([r.place])
      expect(r.drawn, "before Show: and its ring is drawn").toEqual([r.place])
      const rest = await others(page, r)
      expect(rest.length, "premise: other places in the session").toBeGreaterThan(0)
      if (!size.touch) {
        expect(rest.map((i) => r.weight[i] >= 2.9), "the other places carry no session weight (x3)").toEqual(rest.map(() => false))
        expect(r.placeWeight, "the card's place carries it").toBeGreaterThanOrEqual(2.9)
        expect(r.named.filter((i) => rest.includes(i)), "no other place of the session is named").toEqual([])
      }

      // a phone's look at the cloze before Show: the drawer shut, the place lit (its hidden moves pale marks, S3), its ring not
      // drawn, still the session's one place
      if (size.touch) {
        await press(page, "[data-cz-map]", "Map", true)
        await j.advance(1500)
        r = await rings(page)
        expect([r.look, r.drawer, r.lit], "premise: the look is on, the drawer shut, the place lit").toEqual([true, false, r.place])
        expect([r.set, r.drawn], "the look: the place the session's one, its ring not drawn (lit)").toEqual([[r.place], []])
        await press(page, "[data-cz-back]", "back to the moves", true, false)
        await j.advance(800)
        expect((await rings(page)).drawer, "premise: the drawer is back on the cloze").toBe(true)
      }

      // Show: the place stays the session's one; on a computer it is lit (the light draws it and its moves) and its ring is not
      await press(page, "[data-master-bar] [data-cz-show]", "Show", size.touch, false)
      await j.advance(1000)
      r = await rings(page)
      expect(r.set, "after Show: the cloze's place alone").toEqual([r.place])
      if (!size.touch) {
        expect(r.lit, "after Show: the place is lit").toBe(r.place)
        expect(r.drawn, "after Show: the lit place's ring is not drawn").toEqual([])
      } else expect(r.drawn, "after Show under a phone's drawer (nothing is lit there): its ring").toEqual([r.place])

      // each card in turn: its place alone, the previous card's gone
      const seen = new Set<number>([r.place])
      for (let step = 0; step < 6; step++) {
        const before = await rings(page)
        await next(page, j, size.touch, before.card!)
        r = await rings(page)
        if (r.card === before.card || r.list) break
        expect(r.set, `${r.card}: its place alone`).toEqual([r.place])
        if (r.place !== before.place) expect(r.set, `${r.card}: the previous card's place is not ringed`).not.toContain(before.place)
        seen.add(r.place)
      }
      expect(seen.size, "the walk reached cards at several places").toBeGreaterThanOrEqual(2)

      // the list (no card open): nothing of the session is ringed
      await journey(page).masterList()
      await j.advance(300)
      r = await rings(page)
      expect([r.list, r.set], "the list: no card open, nothing ringed").toEqual([true, null])
    })

    test(`${size.width}: a System's review still rings its whole set`, async ({ page }) => {
      const j = journey(page, { answerMode: "classic" })
      await j.boot("/")
      await expect.poll(() => page.evaluate(() => !!((window as W).__neural?.nodes?.length && (window as W).__neural.flashcards?.decks)), { timeout: 60_000 }).toBe(true)
      await j.land("Mount Top")
      const ids = await page.evaluate(async (id) => {
        const a = (window as W).__neural
        a.openPane("explore"); await a._ensureSystems(); await a.openSystem(id)
        a.openSession("system:" + id, "Armbar system")
        return (a._session.keys as string[]).map((k) => a.nodeForKey(k) as number).filter((i) => i >= 0 && a.rsAllowsIdx(i))
      }, "Systems/Danaher-Armbar-System")
      await j.advance(1200)
      const r = await rings(page)
      expect(new Set(ids).size, "premise: the review holds several places").toBeGreaterThan(2)
      expect([...(r.set || [])].sort(), "the review rings its whole set, not the open card's place alone").toEqual([...new Set(ids)].sort())
      expect([...(r.drawn || [])].sort(), "and draws every ring").toEqual([...new Set(ids)].sort())
    })
  })
}
