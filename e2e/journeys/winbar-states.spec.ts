import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE WIN BAR, STATE BY STATE (WINPRAC: the orchestrator's brief WINBAR2, part 1, 2026-12-17). The owner: "the win/lose shouldnt be
 * shown when we're solving the daily practice / cards or wtv, it should only show when freely exploring and sidepanel is closed, no
 * article visible nor even that 'show article' shows cos none is selected". Measured on v1.404.0 with this file, his rule as said left
 * no state of a roll with the bar, and only states with no Win % in it (the opening, free roam, a phone's "Show on the map"), so the
 * orchestrator split it: PART 1 (here) puts the bar away in every practice state and whenever the drawer is open; a roll, a reference
 * page and free roam stay exactly as they were (WINBAR1's step aside under the column, WINFADE's 3 s fade beside a page, the map
 * alone keeping it), the roll's term one line of `_winbarShown` that part 2 changes by his answer. WINBAR2 is U137 a's name
 * (legend-search.spec.ts), so the code calls part 1 WINPRAC.
 *
 * ONE TEST PER STATE, at 1440x900 by mouse and 390x631 by touch (a state one size does not have is named where it is skipped). Each
 * reads the bar as the page has it (the writer's decision, `data-away` and `data-faded`, then its computed visibility once its .3s
 * transition is over) and the state's premises from the screen (the drawer, the article's box, the pill's box), never the app's
 * predicate (§6.3); each logs a `[winbar2]` line (the report's table). What each claims:
 *   absent  away from the state's first frame and 3.5 s on, hidden, out of the accessibility tree, no press reaches it; and in a
 *           practice or drawer state, no frame of it written otherwise (`sampleFrames`: no fade-in);
 *   shown   not away, drawn, and 3.5 s on still drawn (the map alone: nothing fades it);
 *   fades   as today beside a page at 1440 (WINFADE): not away, drawn at first, faded and hidden 3.5 s on.
 * HARNESS: frames move only with `j.advance` (the frame clock is pumped); the CSS transition runs on the browser's clock (read after
 * it). The DSL serves `{}` dossiers, so no film: a page on screen is the card, the moves and the article. WB2_SHOTS=<dir> saves a
 * frame of each state.
 * MUTANTS: at the foot.
 */

type W = any
type J = ReturnType<typeof journey>
const READY = '[data-reader][data-reader-ready="true"]'
const settle = async (j: J) => { await j.advance(50); await j.readerLayoutSettled(); await j.advance(50) }

/** The bar and the state's premises, from one moment. `on`: a box on screen and not hidden (the reader's own article test). */
const read = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, b = document.querySelector(".ng-winbar") as HTMLElement, cs = getComputedStyle(b), l = b.querySelector("[data-legend-win]")!
  const on = (el: Element | null | undefined) => {
    if (!el || !(el as HTMLElement).isConnected) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(el).visibility !== "hidden"
  }
  return { away: b.hasAttribute("data-away"), faded: b.hasAttribute("data-faded"), visibility: cs.visibility, opacity: Number(cs.opacity), chance: l.getAttribute("data-win-chance"),
    drawer: !!a.deckShown, study: !!(a.deck || a._session || a._checkpoint || a._studyOpen), look: !!a._czLookOn(), article: on(a._reader?.articleEl),
    card: on(a._landEl), hand: on(a.optionsRef.current) && !!a._handShown(), pill: on(document.querySelector("[data-card-article]")), alone: !!a._mapAlone(),
    roam: !!a._roam, off: !!a._studyRoll, now: a.now as number }
})
type R = Awaited<ReturnType<typeof read>>
const line = (s: R) => `away=${s.away} faded=${s.faded} vis=${s.visibility} op=${s.opacity} chance=${s.chance} | drawer=${s.drawer} study=${s.study} look=${s.look} ` +
  `article=${s.article} card=${s.card} hand=${s.hand} pill=${s.pill} alone=${s.alone} roam=${s.roam} off=${s.off}`
/** the transition (.3s each way) runs on the browser's clock: past it, what the page shows is settled */
const afterFade = (page: Page) => page.waitForTimeout(400)

/** One state, read now and 3.5 s of frames later (a fade would have run by then); logged, then its claim. `hold: false` reads it once
 *  (a state that ends by itself, as the opening does at its landing). */
type Want = "shown" | "absent" | "fades"
async function claim(page: Page, j: J, state: string, want: Want, hold = true) {
  const vp = page.viewportSize()!, tag = `${vp.width}x${vp.height} ${state}`
  const first = await read(page)
  await afterFade(page)
  const at = await read(page)
  console.log(`[winbar2] ${tag} | now: ${line(at)}`)
  if (process.env.WB2_SHOTS) await page.screenshot({ path: `${process.env.WB2_SHOTS}/${vp.width}-${state.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png` })
  let later: R | null = null
  if (hold) {
    await j.advance(3500); await afterFade(page)
    later = await read(page)
    console.log(`[winbar2] ${tag} | +3.5 s: ${line(later)}`)
  }
  if (want === "absent") {
    expect(first.away, `${state}: the bar is away from the state's first frame (its decision, \`data-away\`)`).toBe(true)
    expect({ away: at.away, visibility: at.visibility }, `${state}: absent (hidden, out of hit-testing)`).toEqual({ away: true, visibility: "hidden" })
    if (later) expect({ away: later.away, visibility: later.visibility }, `${state}: and 3.5 s on still absent`).toEqual({ away: true, visibility: "hidden" })
    await expect(page.locator(".ng-winbar"), `${state}: out of the accessibility tree`).toBeHidden()
    expect(await page.evaluate(() => { const r = document.querySelector(".ng-winbar")!.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t?.closest(".ng-winbar") }),
      `${state}: no press reaches it`).toBe(false)
  } else if (want === "shown") {
    expect({ away: first.away, faded: first.faded, visibility: at.visibility, opacity: at.opacity }, `${state}: the bar shows`).toEqual({ away: false, faded: false, visibility: "visible", opacity: 1 })
    await expect(page.locator(".ng-winbar"), `${state}: a screen reader has it`).toBeVisible()
    if (later) expect({ away: later.away, faded: later.faded, visibility: later.visibility }, `${state}: and 3.5 s on it still shows (nothing fades it)`).toEqual({ away: false, faded: false, visibility: "visible" })
  } else {
    // as today beside a page: never put away, and faded by its own 3 s (WINFADE; when its count began is winbar-fade.spec.ts's claim,
    // and a state reached by pumped frames, as a number awaited here, can have spent them, so its shown moment is not read here)
    expect({ first: first.away, now: at.away }, `${state}: as today beside the page, the bar is not put away`).toEqual({ first: false, now: false })
    if (later) expect({ away: later.away, faded: later.faded, visibility: later.visibility }, `${state}: as today, 3.5 s on it has faded beside the page (WINFADE), not been put away`).toEqual({ away: false, faded: true, visibility: "hidden" })
  }
  return later || at
}

/** NO FADE-IN: from here on, every run of the legend's writer with the drawer open or a cloze's look on, and whether the bar was not
 *  away after it (a fade-in starts on such a frame); the frames of the move, besides, for the roll's own test */
const sampleFrames = (page: Page) => page.evaluate(() => {
  const w = window as W, a = w.__neural
  if (!w.__wb2f) {
    const f = a.updateUiShift
    a.updateUiShift = function (...x: unknown[]) {
      const r = f.apply(this, x), s = w.__wb2
      if (s) { const up = !document.querySelector(".ng-winbar")!.hasAttribute("data-away"); s.frames++; if (up) s.shown++; if ((a.deckShown || a._czLookOn()) && up) s.leak++ }
      return r
    }
    w.__wb2f = true
  }
  w.__wb2 = { frames: 0, shown: 0, leak: 0 }
})
const frames = (page: Page) => page.evaluate(() => ({ ...(window as W).__wb2 }) as { frames: number; shown: number; leak: number })
const noLeak = async (page: Page, state: string) => {
  const f = await frames(page)
  expect(f.frames, "premise: the writer ran").toBeGreaterThan(0)
  expect(f.leak, `${state}: no run of the writer with the drawer open or a look on left the bar back (no fade-in; ${f.frames} runs)`).toBe(0)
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
      if (document.elementFromPoint(x, y)?.tagName !== "CANVAS") continue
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
/** the bar's number worked out (a worker, on the wall clock), pumped */
const number = (page: Page, j: J) => expect.poll(async () => { await j.advance(50); return (await read(page)).chance }, { message: "premise: the bar's number is worked out", timeout: 60_000 }).toMatch(/\d/)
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
  for (let i = 0; i < 4 && (await page.locator("[data-reward-close]").isVisible()); i++) { await press(page, "[data-reward-close]", "put the reward away", touch); await page.waitForTimeout(150) }
  await j.advance(200)
}

const SIZES = [{ width: 1440, height: 900, touch: false }, { width: 390, height: 631, touch: true }]
for (const V of SIZES) {
  const desk = !V.touch
  /** beside a node's page, as today: at 1440 the bar shows and WINFADE fades it 3 s after its value; at 390 it falls under the
   *  reader's column and is away (WINBAR1) */
  const besidePage: Want = desk ? "fades" : "absent"
  test.describe(`${V.width}x${V.height}, by ${V.touch ? "touch" : "mouse"}`, () => {
    test.use({ viewport: { width: V.width, height: V.height }, hasTouch: V.touch, isMobile: V.touch })

    // ── A ROLL, A PAGE, FREE ROAM: as they were (the roll's term, part 2) ──────────────────────────────────────────────────────
    test(`the opening at "/", before the first landing: as today, shown (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await j.advance(800)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study, alone: s.alone }, "premise: the opening, before its landing: the map alone, the drawer shut").toEqual({ drawer: false, study: false, alone: true })
      await claim(page, j, "the opening, before the first landing", "shown", false)
    })

    test(`a landing, its card, its moves and the article: as today (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await number(page, j)
      const s = await read(page)
      expect({ drawer: s.drawer, alone: s.alone, article: s.article }, "premise: a node's page on screen, the drawer shut").toEqual({ drawer: false, alone: false, article: true })
      await claim(page, j, "a landing", besidePage)
    })

    test(`a landing with its card and its moves put away: as today (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await number(page, j)
      if (await page.locator("[data-land-close]").isVisible()) await press(page, "[data-land-close]", "the card's ✕", V.touch)
      await settle(j)
      if (await page.locator("[data-hand-close]").isVisible()) await press(page, "[data-hand-close]", "the moves' ✕", V.touch)
      await settle(j)
      await number(page, j)   // (the bar's count starts again from its value: a change of the layers can bring a new one)
      const s = await read(page)
      expect({ card: s.card, hand: s.hand, drawer: s.drawer, article: s.article }, "premise: the card and the moves put away, the article on screen, the drawer shut").toEqual({ card: false, hand: false, drawer: false, article: true })
      await claim(page, j, "a landing, its card and moves put away", besidePage)
    })

    test(`a move from one landing to the next: as today (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await number(page, j)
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
      const f = await frames(page)
      console.log(`[winbar2] ${V.width} a move between landings: frames=${f.frames} not-away=${f.shown}`)
      expect(f.frames, "premise: the writer ran through the move").toBeGreaterThan(20)
      // at 1440 the page leaves the bar room (never under the column), at 390 the column covers it: the move changes neither
      expect(f.shown, desk ? "as today at 1440: not away on any frame of the move (WINFADE may fade it)" : "as today at 390: away on every frame of the move (under the column)").toBe(desk ? f.frames : 0)
    })

    test(`free roam, a press on the bare map: as today, shown (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await number(page, j)
      await roam(page, j, V.touch)
      await claim(page, j, "free roam", "shown")
    })

    test(`a reference page (a Principle): as today (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/Principles/Compression-Locks", { keepTutorial: true })
      await expect(page.locator(READY)).toBeVisible({ timeout: 30_000 })
      await settle(j)
      const s = await read(page)
      expect({ drawer: s.drawer, article: s.article }, "premise: the Principle's article on screen, the drawer shut").toEqual({ drawer: false, article: true })
      await claim(page, j, "a Principle's page", besidePage)
    })

    test(`opponent Off, a study roll: as today, away (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/", { initialState: { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } }, keepTutorial: true })
      await j.land("Mount Top")
      expect(await page.evaluate(() => (window as W).__neural._studyRoll), "premise: Off is a study").toBe(true)
      await settle(j)
      await claim(page, j, "opponent Off, a landing", "absent")
      await roam(page, j, V.touch)
      await claim(page, j, "opponent Off, free roam", "absent")
    })

    // ── THE DRAWER AND PRACTICE: away (part 1) ─────────────────────────────────────────────────────────────────────────────
    test(`the drawer open on its list: away; shut again: back (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await roam(page, j, V.touch)
      await sampleFrames(page)
      await press(page, ".ng-logo", "the drawer icon", V.touch)
      await j.advance(400)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study, alone: s.alone }, "premise: the drawer on its list, no practice, the map alone beside it").toEqual({ drawer: true, study: false, alone: true })
      await claim(page, j, "the drawer open on its list", "absent")
      await noLeak(page, "the drawer open on its list")
      await press(page, ".ng-explorer-close", "the drawer's ✕", V.touch)
      await j.advance(400)
      expect((await read(page)).drawer, "premise: the drawer shut").toBe(false)
      await claim(page, j, "the drawer shut again, free roam", "shown")
    })

    test(`"Show on the map", a look from the drawer: away beside the drawer, as today where the look shuts it (${V.width})`, async ({ page }) => {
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
      await claim(page, j, "Show on the map", desk ? "absent" : "shown")
      await noLeak(page, "Show on the map")
    })

    test(`Master the game: a card${desk ? ', "Show article" on screen' : ""}: away; the drawer shut: back (${V.width})`, async ({ page }) => {
      const j = await cardsPlayer(page)
      await sampleFrames(page)
      await openMaster(page, j, V.touch)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study, pill: s.pill }, "premise: a practice card in the drawer" + (desk ? ', "Show article" on screen' : "")).toEqual({ drawer: true, study: true, pill: desk })
      await claim(page, j, "Master the game, a card", "absent")
      await noLeak(page, "Master the game, a card")
      // the ✕ of a practice view leaves the practice for the drawer's list; a second shuts the drawer
      for (let i = 0; i < 3 && (await read(page)).drawer; i++) { await press(page, ".ng-explorer-close", "the drawer's ✕", V.touch); await j.advance(400) }
      await settle(j)
      const t = await read(page)
      expect({ drawer: t.drawer, pill: t.pill, look: t.look }, "premise: the drawer shut, no pill, no look: no practice on screen (a session kept behind the shut drawer is not)").toEqual({ drawer: false, pill: false, look: false })
      await claim(page, j, "Master the game shut", t.alone ? "shown" : besidePage)
    })

    test(`Master the game: the card's article shown, "Hide article": away (${V.width})`, async ({ page }) => {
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
      await claim(page, j, "Master the game, the card's article shown", "absent")
      await noLeak(page, "Master the game, the card's article shown")
    })

    test(`a cloze${desk ? "" : ", then its look (the drawer shut on the cloze)"}: away (${V.width})`, async ({ page }) => {
      const j = await movesPlayer(page)
      await sampleFrames(page)
      await openMaster(page, j, V.touch, true)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study }, "premise: a cloze open in the drawer").toEqual({ drawer: true, study: true })
      await claim(page, j, "a cloze", "absent")
      if (desk) { await noLeak(page, "a cloze"); return }   // a computer has no Map press: its map stands beside the drawer (map-cloze-look.spec.ts, M10)
      await press(page, "[data-cz-map]", "the cloze's Map", true)
      await j.advance(600)
      const t = await read(page)
      expect({ drawer: t.drawer, look: t.look, alone: t.alone }, "premise: the look: the drawer shut on the cloze, the map alone").toEqual({ drawer: false, look: true, alone: true })
      await claim(page, j, "a cloze's look", "absent")
      await noLeak(page, "a cloze and its look")
    })

    test(`a checkpoint quiz: away (${V.width})`, async ({ page }) => {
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
      await claim(page, j, "a checkpoint", "absent")
      await noLeak(page, "a checkpoint")
    })

    test(`a deck: away (${V.width})`, async ({ page }) => {
      const j = journey(page)
      await landed(page, j)
      await sampleFrames(page)
      await page.evaluate(() => { const a = (window as W).__neural; a.openStudy(a.deckKeyFor(a.nodes[a.currentPos]).key) })
      await j.advance(400)
      const s = await read(page)
      expect({ drawer: s.drawer, study: s.study }, "premise: a deck in the drawer").toEqual({ drawer: true, study: true })
      await claim(page, j, "a deck", "absent")
      await noLeak(page, "a deck")
    })

    test(`a list's drill: away (${V.width})`, async ({ page }) => {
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
      await claim(page, j, "a list's drill", "absent")
      await noLeak(page, "a list's drill")
    })
  })
}

/* MUTANTS (v1.404.2, on its own served bundle, through the repo's harness: tests/artifacts/neural_app_mutants.mjs, the winprac-*
 * rows, each against a green unmutated baseline of the same test, `--max-failures=1`):
 *   winprac-practice-shown     practice shows the bar (the drawer term spared for a session, the look's dropped)
 *                                                        red at "Master the game, a card: the bar is away from the state's first frame"
 *   winprac-drawer-shown       the drawer term dropped   red at "the drawer open on its list: the bar is away ..."
 *   winprac-pill-shown         "Show article" on screen shows it      red at "Master the game, a card: ..." (1440; the pill's only size)
 *   winprac-article-shown      an article in practice shows it        red at "Master the game, the card's article shown: ..."
 *   winprac-look-shown         the look's term dropped   red at "a cloze's look: ..." (390; a computer has no look)
 *   winprac-roll-moved         the roll's term = the map alone (part 2 c)   red at "a landing: as today beside the page, the bar is not put away"
 *   winprac-roll-never-under   the roll's term = true (no step aside)        red at "a landing: the bar is away ..." (390)
 * NOT KILLED, recorded so nobody reads this file as covering them:
 *   - an article exempting the drawer term ALONE: the card's article stands under the bar at 1440, so the roll's term puts it
 *     away there too (an equivalent mutant at that state); the harness row mutates both answers of the state;
 *   - a fade-in BETWEEN two runs of the writer: `sampleFrames` reads the bar after each run, so a write skipped by one of the
 *     off-frame callers (the drawer, the layers, a resize) and made good by the next frame is not seen;
 *   - "Show article" with the drawer shut: no such state exists (the pill is shown only under an open practice card, so the drawer
 *     term covers it; a term of its own would be an equivalent mutant everywhere).
 */
