import { expect, test, type Page } from "@playwright/test"
import { heldReward, journey } from "../dsl"

/**
 * THE WIN/LOSE BAR IS RETIRED (WINBAR3, v1.415.0). The owner, 2026-12-22, on "The win/lose bar during a roll": "Retire the bar
 * entirely: with your rule it would never show a number anyway. The Win % on each move card stays". So there is no bar in any state
 * and at any size: no element, no style, no timer, nothing a screen reader reads, nothing that takes a press. What the bar printed,
 * the state's own Win % (V(s)), stays on the cards: under max-win the suggested card's Win % IS it (hand-sorted.spec.ts), and the
 * film's seat row prints it (`currentWinView`, state-win.spec.ts).
 * This file was winbar-states.spec.ts (WINPRAC, PR #551: the bar away in every practice state and with the drawer open); its state
 * drivers are kept, and each state's claim is now "there is no bar". (One was dropped in v1.415.0 without being named, "a landing with
 * its card and its moves put away"; the independent reader of PR #576 found it, and WINBAR-F, v1.416.1, brought it back.)
 *
 * ONE TEST PER STATE, at 1440x900 by mouse and 390x631 by touch (a state one size does not have is named where it is skipped). The
 * states the brief names: a roll before its first hand (the opening), when a number is due (a landing, every card's Win % worked
 * out), with its card and its moves put away, across a move and after its end; the free map (free roam); a reference page; every practice state (Master the game's card,
 * its "Show article" and its article, a cloze and its look, a checkpoint, a deck, a list's drill); the side panel open and shut; and
 * opponent Off. Each state's premises are read from the screen (the drawer, the article's box, the pill's box), never from the app's
 * own answer (§6.3), and each logs a `[winbar3]` line.
 * WHAT "NO BAR" READS (`noBar`), at the state's first moment and again 3.5 s of frames later (the retired fade's 3 s, so a bar that
 * came back late or faded in would be seen): no element by any of the bar's names (`.ng-winbar`, its label `[data-legend-win]`, its
 * number `[data-win-chance]`); the legend's box holding its key and nothing else (so a bar back under another name is seen too); and
 * no text "Lose" on the page (what a screen reader walking it heard). In the drawer, practice and move states every run of the
 * legend's writer is sampled too (`sampleFrames`): a bar written on any frame between the two reads is seen.
 * WHAT STAYS (`cards`): in a roll, every own move card prints its Win % (digits), and the suggested card's is the state's own, the
 * number the film's seat row prints; after a move, the new decision's (so the state's number follows the decision, as the bar's
 * did: WINBAR1's "a resize that brings it back shows today's number", whose subject is gone, pinned that for the bar).
 * HARNESS: frames move only with `j.advance` (the frame clock is pumped). `j.land` rigs ai-skill and max-moves, so the worker's
 * values land (on the wall clock, polled while pumping). The DSL serves `{}` dossiers, so no film here: the seat row's figure is
 * state-win.spec.ts's, with real dossiers. WB3_SHOTS=<dir> saves a frame of each state.
 * MUTANTS: at the foot.
 */

type W = any
type J = ReturnType<typeof journey>
const READY = '[data-reader][data-reader-ready="true"]'
const settle = async (j: J) => { await j.advance(50); await j.readerLayoutSettled(); await j.advance(50) }

/** The bar, by every name it had, and the legend's box: what the page holds now. */
const barOf = (page: Page) => page.evaluate(() => {
  const legend = document.querySelector(".ng-legend")
  return {
    named: document.querySelectorAll(".ng-winbar, [data-legend-win], [data-win-chance]").length,
    legend: legend ? [...legend.children].map((c) => (c as HTMLElement).className || c.tagName) : null,
    lose: [...document.querySelectorAll("body *")].filter((e) => !e.children.length && (e.textContent || "").trim() === "Lose").length,
  }
})
const NONE = { named: 0, legend: ["ng-legendkey"], lose: 0 }

/** The state's premises, from one moment. `on`: a box on screen and not hidden (the reader's own article test). */
const read = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  const on = (el: Element | null | undefined) => {
    if (!el || !(el as HTMLElement).isConnected) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(el).visibility !== "hidden"
  }
  return { drawer: !!a.deckShown, study: !!(a.deck || a._session || a._checkpoint || a._studyOpen), look: !!a._czLookOn(), article: on(a._reader?.articleEl),
    card: on(a._landEl), hand: on(a.optionsRef.current) && !!a._handShown(), pill: on(document.querySelector("[data-card-article]")), alone: !!a._mapAlone(),
    roam: !!a._roam, off: !!a._studyRoll, now: a.now as number }
})
type R = Awaited<ReturnType<typeof read>>
const line = (s: R) => `drawer=${s.drawer} study=${s.study} look=${s.look} article=${s.article} card=${s.card} hand=${s.hand} pill=${s.pill} alone=${s.alone} roam=${s.roam} off=${s.off}`

/** THE CLAIM: no bar, now and 3.5 s of frames later (`hold: false` reads it once, for a state that ends by itself). */
async function noBar(page: Page, j: J, state: string, hold = true) {
  const vp = page.viewportSize()!, tag = `${vp.width}x${vp.height} ${state}`
  const first = await barOf(page)
  console.log(`[winbar3] ${tag} | ${line(await read(page))} | bar: ${JSON.stringify(first)}`)
  if (process.env.WB3_SHOTS) await page.screenshot({ path: `${process.env.WB3_SHOTS}/${vp.width}-${state.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png` })
  expect(first, `${state}: there is no win bar (no element by its names, the legend's box its key alone, no "Lose")`).toEqual(NONE)
  if (!hold) return
  await j.advance(3500)
  expect(await barOf(page), `${state}: and 3.5 s of frames later there is still none (no fade-in, no late writer)`).toEqual(NONE)
}

/** NO FRAME WITH A BAR: from here on, every run of the legend's writer, and whether it left anything of a bar in the page. */
const sampleFrames = (page: Page) => page.evaluate(() => {
  const w = window as W, a = w.__neural
  if (!w.__wb3f) {
    const f = a.updateUiShift
    a.updateUiShift = function (...x: unknown[]) {
      const r = f.apply(this, x), s = w.__wb3
      if (s) {
        s.frames++
        const legend = document.querySelector(".ng-legend")
        if (document.querySelector(".ng-winbar, [data-legend-win], [data-win-chance]") || (legend && legend.children.length !== 1)) s.leak++
      }
      return r
    }
    w.__wb3f = true
  }
  w.__wb3 = { frames: 0, leak: 0 }
})
const frames = (page: Page) => page.evaluate(() => ({ ...(window as W).__wb3 }) as { frames: number; leak: number })
const noLeak = async (page: Page, state: string, least = 1) => {
  const f = await frames(page)
  expect(f.frames, "premise: the legend's writer ran").toBeGreaterThanOrEqual(least)
  expect(f.leak, `${state}: no run of the legend's writer left a bar in the page (${f.frames} runs)`).toBe(0)
}

/** WHAT STAYS: the own cards' Win %, which is the suggested one, and the state's own number (the film's seat row's figure). */
const cards = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, own = [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')] as HTMLElement[]
  const best = own.filter((c) => (c.querySelector("[data-choice-recommended]")?.textContent || "") !== "")
  return { n: own.length, wins: own.map((c) => (c.querySelector("[data-choice-win]")?.textContent || "").trim()),
    best: best.map((c) => (c.querySelector("[data-choice-win]")?.textContent || "").trim()), state: String(a.currentWinView().text),
    hand: own.map((c) => c.getAttribute("data-tech")).join("|") }
})
type C = Awaited<ReturnType<typeof cards>>
const valued = (c: C) => c.n > 0 && c.wins.every((w) => /^\d+$/.test(w))
async function winOnCards(page: Page, j: J, what: string, not = "") {
  await expect.poll(async () => { await j.advance(50); const c = await cards(page); return c.hand !== not && valued(c) },
    { message: `${what}: every move card gets its Win %`, timeout: 60_000 }).toBe(true)
  const c = await cards(page)
  console.log(`[winbar3] ${what}: ${JSON.stringify(c)}`)
  expect(c.wins.filter((w) => !/^\d+$/.test(w)), `${what}: the Win % is on every move card`).toEqual([])
  expect(c.best.length, `${what}: one card is suggested`).toBe(1)
  expect(c.state.replace(/%/g, ""), `${what}: the state's own Win % (the film's seat row's) is the suggested card's`).toBe(c.best[0])
  return c
}

async function press(page: Page, sel: string, what: string, touch: boolean) {
  const at = await page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null
    if (!el) return null
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y)
    return t && (t === el || el.contains(t)) ? [x, y] as [number, number] : null
  }, sel)
  expect(at, `${what}: the point under the press is the control`).not.toBeNull()
  if (touch) await page.touchscreen.tap(...at!); else await page.mouse.click(...at!)
}

/** A point of bare map: the canvas owns it AND the app's own picker finds no node there (free-roam-article.spec.ts). */
const bareMap = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  try {
    for (let y = 80; y < innerHeight - 80; y += 23) for (let x = innerWidth - 40; x > 40; x -= 29) {
      if (!(window as any).__neural._onMap(document.elementFromPoint(x, y))) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [Math.round(x), Math.round(y)] as [number, number]
    }
    return null
  } finally { a._hover = was }
})
async function landed(page: Page, j: J) {
  await j.boot("/")
  await j.land("Mount Top")
  await expect(page.locator(READY)).toBeVisible()
  await settle(j)
}
/** free roam as a player reaches it: one press on bare map (BGCLOSE: the page closes whole, `_enterRoam`) */
async function roam(page: Page, j: J, touch: boolean) {
  await j.advance(600)
  const at = await bareMap(page)
  expect(at, "premise: bare map to press").not.toBeNull()
  if (touch) await page.touchscreen.tap(...at!); else await page.mouse.click(...at!)
  await settle(j)
  const s = await read(page)
  expect({ roam: s.roam, alone: s.alone, drawer: s.drawer }, "premise: free roam, the map alone, the drawer shut").toEqual({ roam: true, alone: true, drawer: false })
}
const ready = (page: Page) => expect.poll(() => page.evaluate(() => {
  const a = (window as W).__neural
  return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
}), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
/** practice-list-route.spec.ts's player: cards due at eight places (tests/_practice_order_fixture.mjs), the board paused */
async function cardsPlayer(page: Page) {
  const { resolve } = await import("node:path")
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
  const fx = orderFixture(resolve(__dirname, "../../source/public/static/neural"))
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/", { initialState: { ...fx.blob, explored: [...fx.heavy, ...fx.light] } })
  await ready(page)
  for (let i = 0; i < 12 && (await page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  await j.advance(2000)
  await page.evaluate(() => (window as W).__neural.setPaused(true))
  await j.knowsPlanMoves()
  return j
}
/** map-cloze-look.spec.ts's player: six moves owed at three places, so Master the game's first ask is a cloze */
async function movesPlayer(page: Page) {
  const PLACES = ["Side Control|Bottom", "Mount|Bottom", "Closed Guard|Bottom"]
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, 20774)
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/", { initialState: { v: 2, explored: PLACES } })
  await ready(page)
  await page.evaluate((places: string[]) => {
    const a = (window as W).__neural, d = a._epochDay()
    a.moves = a.moves || {}
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, 7, d - 8 - n, 1, 7, 7] })
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
    a.setPaused(true)
  }, PLACES)
  return j
}
/** the drawer by its icon, then Master the game's row; returns once its first ask is open (a card's bar, or a cloze) */
async function openMaster(page: Page, j: J, touch: boolean, cloze = false) {
  await press(page, ".ng-logo", "the drawer icon", touch)
  await j.advance(200)
  await page.locator('[data-explore-stats] [data-b="due"]').scrollIntoViewIfNeeded()
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  const ask = cloze ? "[data-master-ask] [data-cloze]" : "[data-master-dock]"
  await expect(page.locator(ask), "its first ask opens with no further press").toBeVisible({ timeout: 30_000 })
  await j.planSettled()
  await expect(page.locator(ask)).toBeVisible({ timeout: 30_000 })
  for (let i = 0; i < 4 && (await heldReward(page)); i++) { await press(page, "[data-reward-close]", "put the reward away", touch); await page.waitForTimeout(150) }
  await j.advance(200)
}

const SIZES = [{ width: 1440, height: 900, touch: false }, { width: 390, height: 631, touch: true }]
for (const V of SIZES) {
  const desk = !V.touch
  test.describe(`${V.width}x${V.height}, by ${V.touch ? "touch" : "mouse"}`, () => {
    test.use({ viewport: { width: V.width, height: V.height }, hasTouch: V.touch, isMobile: V.touch })

    // ── A ROLL: before its first hand, a number due, across a move, after its end ──────────────────────────────────────────
    test(`a roll, before its first hand (the opening at "/"): no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await j.advance(800)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study, alone: s.alone }, "premise: the opening, before its landing: the map alone, the drawer shut").toEqual({ drawer: false, study: false, alone: true })
      await noBar(page, j, "a roll, before its first hand", false)
    })

    test(`a roll, a number due: the Win % on every move card, and no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await winOnCards(page, j, "a landing")
      const s = await read(page)
      expect({ drawer: s.drawer, alone: s.alone, article: s.article, off: s.off }, "premise: a Normal roll's landing, its page on screen, the drawer shut").toEqual({ drawer: false, alone: false, article: true, off: false })
      await noBar(page, j, "a roll, a number due")
      await winOnCards(page, j, "a landing, 3.5 s on")
    })

    test(`a roll, a landing with its card and its moves put away: no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await winOnCards(page, j, "a landing, before its parts are put away")
      if (await page.locator("[data-land-close]").isVisible()) await press(page, "[data-land-close]", "the card's ✕", V.touch)
      await settle(j)
      if (await page.locator("[data-hand-close]").isVisible()) await press(page, "[data-hand-close]", "the moves' ✕", V.touch)
      await settle(j)
      const s = await read(page)
      expect({ card: s.card, hand: s.hand, drawer: s.drawer, article: s.article }, "premise: the card and the moves put away, the article on screen, the drawer shut").toEqual({ card: false, hand: false, drawer: false, article: true })
      await noBar(page, j, "a landing, its card and moves put away")
    })

    test(`a roll, a move to the next place: no bar on any frame, and the new decision's Win % on every card (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      const first = await winOnCards(page, j, "the first decision")
      await j.rig("resolve", [0]); await j.rig("outcome", Array(32).fill(0)); await j.rig("opp-finish", [0.99])
      const move = await page.evaluate(() => {
        const a = (window as W).__neural, dealt = (a.optionIdxs || []).map((i: number) => a.nodes[i].t)
        return ["Mount to Knee on Belly", "Mount to 3-4 Mount", "Mount to S-Mount"].find(t => dealt.includes(t)) ?? null
      })
      expect(move, "premise: the hand deals a move to another position").toBeTruthy()
      await sampleFrames(page)
      await j.pick(move!)
      await j.nextHand(30000)
      await settle(j)
      const second = await winOnCards(page, j, "the next decision", first.hand)
      await noLeak(page, "a move between landings", 20)
      expect(second.best[0], `premise: the two decisions print different numbers ${JSON.stringify({ first: first.best, second: second.best })}`).not.toBe(first.best[0])
      await noBar(page, j, "a roll, the next place")
    })

    // A DECK THAT COMES IN HOLDS THE HAND'S REFRESHES BACK (`_residencyHold`, 250 ms after the last one), and the deal's own was one of
    // them: the cards had their Win % and none was suggested until the hold was over. Read before any frame is drawn.
    test(`a roll, a hand dealt while a deck comes in: the suggestion stands on it from the first (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      const first = await winOnCards(page, j, "the first decision")
      await j.rig("resolve", [0]); await j.rig("outcome", Array(32).fill(0)); await j.rig("opp-finish", [0.99])
      const move = await page.evaluate(() => {
        const w = window as W, a = w.__neural, deal = a.renderChoiceGroups
        a.renderChoiceGroups = function (...x: unknown[]) {
          this._residencyChanged()   // as the deck of the frame before leaves it
          const r = deal.apply(this, x)
          Promise.resolve().then(() => {
            const own = [...document.querySelectorAll('[data-choice-group="you"] [data-tech]')]
            w.__wb3deal ??= { held: !!a._residencyHold, wins: own.filter((c) => /^\d+$/.test((c.querySelector("[data-choice-win]")?.textContent || "").trim())).length, n: own.length,
              best: own.filter((c) => c.querySelector("[data-choice-recommended]")?.textContent).length }
          })
          return r
        }
        return (a.optionIdxs || []).map((i: number) => a.nodes[i].t).find((t: string) => t === "Mount to Knee on Belly") ?? null
      })
      expect(move, "premise: the hand deals a move to another position").toBeTruthy()
      await j.pick(move!)
      await j.nextHand(30000)
      const deal = await page.evaluate(() => (window as W).__wb3deal)
      expect(deal?.n, "premise: the next hand was dealt").toBeGreaterThan(0)
      expect([deal.held, deal.wins], "premise: the deck's hold is on, and every card has its Win %").toEqual([true, deal.n])
      expect(deal.best, "its suggested card says so before its first frame").toBe(1)
      expect((await cards(page)).hand, "premise: it is another hand").not.toBe(first.hand)
    })

    test(`a roll, after its end: no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await winOnCards(page, j, "before the end")
      await sampleFrames(page)
      await page.evaluate(() => (window as W).__neural.endRound("win", "Armbar"))
      await j.advance(700)
      const center = await page.evaluate(() => { const a = (window as W).__neural; return a.evCenterRef.current.style.opacity === "0" ? "" : (a.evcTextRef.current.textContent || "") })
      expect(center, "premise: the end screen's verdict").toMatch(/You finished it/)
      await noBar(page, j, "a roll, after its end")
      await noLeak(page, "the end screen")
    })

    // ── THE FREE MAP, A REFERENCE PAGE, OPPONENT OFF ───────────────────────────────────────────────────────────────────────
    test(`the free map (free roam, a press on bare map): no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await roam(page, j, V.touch)
      await noBar(page, j, "the free map")
    })

    test(`a reference page (a Principle): no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/Principles/Compression-Locks", { keepTutorial: true })
      await expect(page.locator(READY)).toBeVisible({ timeout: 30_000 })
      await settle(j)
      const s = await read(page)
      expect({ drawer: s.drawer, article: s.article }, "premise: the Principle's article on screen, the drawer shut").toEqual({ drawer: false, article: true })
      await noBar(page, j, "a Principle's page")
    })

    test(`opponent Off, a study roll: no bar, on its landing and on the free map (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/", { initialState: { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } }, keepTutorial: true })
      await j.land("Mount Top")
      expect(await page.evaluate(() => (window as W).__neural._studyRoll), "premise: Off is a study").toBe(true)
      await settle(j)
      await noBar(page, j, "opponent Off, a landing")
      await roam(page, j, V.touch)
      await noBar(page, j, "opponent Off, free roam")
    })

    // ── THE SIDE PANEL AND PRACTICE ────────────────────────────────────────────────────────────────────────────────────────
    test(`the side panel open on its list, then shut: no bar either way (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await roam(page, j, V.touch)
      await sampleFrames(page)
      await press(page, ".ng-logo", "the drawer icon", V.touch)
      await j.advance(400)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study, alone: s.alone }, "premise: the drawer on its list, no practice, the map alone beside it").toEqual({ drawer: true, study: false, alone: true })
      await noBar(page, j, "the side panel open on its list")
      await press(page, ".ng-explorer-close", "the drawer's ✕", V.touch)
      await j.advance(400)
      expect((await read(page)).drawer, "premise: the drawer shut").toBe(false)
      await noBar(page, j, "the side panel shut again, free roam")
      await noLeak(page, "the side panel open, then shut")
    })

    test(`"Show on the map", a look from the side panel: no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await roam(page, j, V.touch)
      await press(page, ".ng-logo", "the drawer icon", V.touch)
      await j.advance(400)
      await sampleFrames(page)
      await page.evaluate(() => { const a = (window as W).__neural; a._showPlace(a.nodes.findIndex((n: W) => n.ty === "positions" && n.t === "Side Control")) })
      await j.advance(800)
      const s = await read(page)
      expect({ study: s.study, drawer: s.drawer, alone: s.alone }, "premise: no practice; a computer keeps the drawer beside the map, a phone's look shuts it on the map alone").toEqual({ study: false, drawer: desk, alone: true })
      await noBar(page, j, "Show on the map")
      await noLeak(page, "Show on the map")
    })

    test(`Master the game: a card${desk ? ', "Show article" on screen' : ""}, then the side panel shut: no bar (${V.width})`, async ({ page }) => {
      const j = await cardsPlayer(page)
      await sampleFrames(page)
      await openMaster(page, j, V.touch)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study, pill: s.pill }, "premise: a practice card in the drawer" + (desk ? ', "Show article" on screen' : "")).toEqual({ drawer: true, study: true, pill: desk })
      await noBar(page, j, "Master the game, a card")
      // the ✕ of a practice view leaves the practice for the drawer's list; a second shuts the drawer
      for (let i = 0; i < 3 && (await read(page)).drawer; i++) { await press(page, ".ng-explorer-close", "the drawer's ✕", V.touch); await j.advance(400) }
      await settle(j)
      const t = await read(page)
      expect({ drawer: t.drawer, pill: t.pill, look: t.look }, "premise: the drawer shut, no pill, no look").toEqual({ drawer: false, pill: false, look: false })
      await noBar(page, j, "Master the game shut")
      await noLeak(page, "Master the game, a card, then shut")
    })

    test(`Master the game: the card's article shown, "Hide article": no bar (${V.width})`, async ({ page }) => {
      test.skip(!desk, "the pill is a computer's (1024 px and up, master-list.src.js): a phone's card has no Show article")
      const j = await cardsPlayer(page)
      await openMaster(page, j, false)
      await sampleFrames(page)
      await press(page, "[data-card-article]", "Show article", false)
      await expect(page.locator("[data-card-article]")).toHaveAccessibleName("Hide article")
      await expect(page.locator(READY)).toBeVisible({ timeout: 30_000 })
      await settle(j)
      const s = await read(page)
      expect({ drawer: s.drawer, article: s.article, pill: s.pill }, "premise: the card's article beside it, the pill on screen").toEqual({ drawer: true, article: true, pill: true })
      await noBar(page, j, "Master the game, the card's article shown")
      await noLeak(page, "Master the game, the card's article shown")
    })

    test(`a cloze${desk ? "" : ", then its look (the side panel shut on the cloze)"}: no bar (${V.width})`, async ({ page }) => {
      const j = await movesPlayer(page)
      await sampleFrames(page)
      await openMaster(page, j, V.touch, true)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study }, "premise: a cloze open in the drawer").toEqual({ drawer: true, study: true })
      await noBar(page, j, "a cloze")
      if (desk) { await noLeak(page, "a cloze"); return }   // a computer has no Map press: its map stands beside the drawer (map-cloze-look.spec.ts, M10)
      await press(page, "[data-cz-map]", "the cloze's Map", true)
      await j.advance(600)
      const t = await read(page)
      expect({ drawer: t.drawer, look: t.look, alone: t.alone }, "premise: the look: the drawer shut on the cloze, the map alone").toEqual({ drawer: false, look: true, alone: true })
      await noBar(page, j, "a cloze's look")
      await noLeak(page, "a cloze and its look")
    })

    test(`a checkpoint quiz: no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await ready(page)
      await sampleFrames(page)
      // the unit's lessons done (review-fixes.spec.ts's player: three cards of each), so its checkpoint can start; through its seam
      await page.evaluate(() => {
        const a = (window as W).__neural, b = a.curriculum.belts[0], u = b.units[0]
        for (const l of u.lessons) a.prep[l.deckKey] = 3
        a.startCheckpoint(b.id, u)
      })
      await expect.poll(async () => { await j.advance(200); return page.evaluate(() => !!(window as W).__neural._checkpoint) }, { message: "premise: the checkpoint starts", timeout: 30_000 }).toBe(true)
      await j.advance(400)
      await expect(page.locator("[data-mc-opt]").first(), "premise: the quiz asks").toBeVisible({ timeout: 20_000 })
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study }, "premise: a checkpoint in the drawer").toEqual({ drawer: true, study: true })
      await noBar(page, j, "a checkpoint")
      await noLeak(page, "a checkpoint")
    })

    test(`a deck: no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await sampleFrames(page)
      await page.evaluate(() => { const a = (window as W).__neural; a.openStudy(a.deckKeyFor(a.nodes[a.currentPos]).key) })
      await j.advance(400)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study }, "premise: a deck in the drawer").toEqual({ drawer: true, study: true })
      await noBar(page, j, "a deck")
      await noLeak(page, "a deck")
    })

    test(`a list's drill: no bar (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      const id = await page.evaluate(() => {
        const a = (window as W).__neural, id = a.newList("Drill")
        const picks = a.nodes.filter((n: W) => { const k = a.deckKeyFor(n).key; return k && a.flashcards.decks[k] && a.flashcards.decks[k].n >= 3 && a.rsAllowsIdx(n.idx) }).slice(0, 3)
        for (const n of picks) a.addToList(n.id, id)
        return id
      })
      await sampleFrames(page)
      await page.evaluate((lid) => (window as W).__neural.openListSession(lid), id)
      await expect(page.locator('[data-session-row][aria-expanded="true"] + div [data-practice-mc-opt]').first(), "premise: the drill asks").toBeVisible({ timeout: 20_000 })
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study }, "premise: a list's drill in the drawer").toEqual({ drawer: true, study: true })
      await noBar(page, j, "a list's drill")
      await noLeak(page, "a list's drill")
    })
  })
}

/* MUTANTS (v1.415.0, each alone on the served bundle against a green unmutated baseline of the same test, killed only at the named
 * claim; the rows are in tests/artifacts/neural_app_mutants.mjs, `winbar3-*`), all at 1440:
 *   winbar3-bar-back (the bar's element back in the legend, before its key) ... killed: "a roll, a number due: there is no win bar"
 *   winbar3-win-off-cards (a card's Win slot left out) .......................... killed: "a landing: every move card gets its Win %"
 *   winbar3-view-unpublished (`currentWinView` always "—") .................... killed: "a landing: the state's own Win % (the film's
 *                                                                                seat row's) is the suggested card's"
 *   winbar3-view-sticks (the first decision's view never replaced) ............. killed: "the next decision: the state's own Win % ...
 *                                                                                is the suggested card's"
 * Elsewhere for the same change: opponent-off's two, esc-leaves-roll's R2, state-win's seat-win-unwired, map-sleeps' M10.
 * NOT KILLED HERE: nothing. NOT PROBED: a bar under another class name and outside the legend (the legend's children and the leaf
 * "Lose" are read; elsewhere only the three names are).
 */
