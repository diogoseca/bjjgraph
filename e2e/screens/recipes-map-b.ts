/** EVERY SCREEN: recipes for the inventory slice "map-b" (SCREENS1). Helpers and the rules for `via`: ./recipes.ts.
 *
 * Every setup here is copied from the journey that already reaches the state (named beside each recipe), with the same rigs,
 * seeds and payload rules; a recipe adds only the presses a player makes and a proof that the state is on screen when it returns
 * (the runner then pumps 600 ms of game clock and 700 ms of wall time before it shoots). */
import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { type Ctx, type Recipe, guest, press, readText, unreachable } from "./recipes"

type W = any
type J = ReturnType<typeof journey>
type BootOpts = Parameters<J["boot"]>[1]

// ---- local helpers ---------------------------------------------------------------------------------------------------
/** A guest booted on `path` exactly as the journeys boot (no extra pump: `j.land` rigs the start before the first roll). */
async function boot(c: Ctx, path = "/", opts: BootOpts = {}) {
  c.j = journey(c.page)
  await c.j.boot(path, opts)
  return c.j
}
/** A press (mouse click or touch tap at the measured centre) after bringing the control into its own scroller's view, the way a
 *  player scrolls a drawer list or the hand to it. */
async function tap(c: Ctx, sel: string, what = sel) {
  await c.page.locator(sel).filter({ visible: true }).first().scrollIntoViewIfNeeded({ timeout: 15_000 }).catch(() => {})
  await press(c, sel, what)
}
/** Rewards minted while building a fixture ride a toast at the top; put away like history-replay.spec.ts's `dismissRewards`. */
async function dismissRewards(c: Ctx) {
  for (let i = 0; i < 8; i++) {
    const left = await c.page.evaluate(() => {
      const b = document.querySelector("[data-reward-close]") as HTMLElement | null
      if (b) b.click()
      return document.querySelectorAll("[data-reward-close]").length
    })
    if (!left) return
    await c.page.waitForTimeout(60)
  }
}
/** A point of bare map (legend-search.spec.ts's `emptyMap`): the canvas owns it AND the app's own picker finds no node there. */
const bareMap = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  try {
    for (let y = 100; y < innerHeight - 60; y += 37) for (let x = innerWidth - 40; x > 40; x -= 53) {
      const e = document.elementFromPoint(x, y); if (e?.tagName !== "CANVAS") continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (!a._hover || a._hover.idx < 0) return [x, y] as [number, number]
    }
    return null
  } finally { a._hover = was }
})
async function pressAt(c: Ctx, p: [number, number]) {
  if (c.touch) await c.page.touchscreen.tap(p[0], p[1])
  else await c.page.mouse.click(p[0], p[1])
}
/** The drawer opened by its icon, the way a player does (a shut drawer only). */
async function openDrawer(c: Ctx) {
  if (!(await c.page.evaluate(() => !!(window as W).__neural.deckShown))) await tap(c, ".ng-logo", "the drawer icon")
  await c.j.advance(600)
}
/** One archived roll: history-replay.spec.ts's `archivedRoll` (land, real exchanges until the roll moved, then a fresh roll staged,
 *  which files the played one under Last rolls). Returns its timestamp. */
async function archivedRoll(c: Ctx) {
  const j = await boot(c, "/")
  await j.land("Mount Top")
  let moved = 1
  for (let n = 0; n < 5 && moved < 2; n++) {
    await j.rig("resolve", [0.01])   // the attempt lands
    await j.rig("outcome", [0.01])
    const titles = await j.optionTitles()
    if (!titles.length) throw new Error("no hand was dealt")
    await tap(c, `[data-tech="${titles[Math.min(n, titles.length - 1)]}"] .ng-choice-title-button`, "a move")
    await j.nextHand()
    moved = await c.page.evaluate(() => ((window as W).__neural.rollLog || []).length)
  }
  if (moved < 2) throw new Error("the roll never moved, so it has no edge to replay")
  await c.page.evaluate(() => { const a = (window as W).__neural; a.rollFromPosition(a.currentPos, true) })   // the journey's own filing step
  await j.advance(1500)
  await dismissRewards(c)
  const ts = await c.page.evaluate(() => ((window as W).__neural._pastRolls || [])[0]?.ts ?? null)
  if (ts == null) throw new Error("no roll was archived")
  return ts as number
}
const OFF = { v: 2, settings: { difficulty: "off" }, settingsAt: { difficulty: 5 } }   // opponent-off.spec.ts: Settings > Opponent = Off

export const recipes: Record<string, Recipe> = {
  // ---- the map's chrome ------------------------------------------------------------------------------------------------
  // A layer put away (the hand, a stored setting, as a player's ✕ leaves it) while reader.js has not loaded: the app shows the dock
  // from the first frame (`_loadProgress` -> `_renderLayerDock`), and `_renderLayerDock` returns at once once a reader exists. The
  // module is held open (a stalled connection), the same `never` rule the cold-start journeys use for their payloads.
  "layer-dock": {
    via: "fault",
    run: async (c) => {
      const j = await boot(c, "/", { initialState: { v: 2, settings: { landHand: false }, settingsAt: { landHand: 5 } }, payloads: { "**/app/reader.js*": { never: true } } })
      await j.advance(1200)
      await expect.poll(() => c.page.evaluate(() => { const a = (window as W).__neural; return { reader: !!a._reader, hand: a._layerOn("hand") } }),
        { message: "premise: no reader, the hand put away" }).toEqual({ reader: false, hand: false })
      await dismissRewards(c)
    },
  },
  // legend-search.spec.ts: on the bare map the key shows for its first 3 s of frames (boot + 1.2 s here, + the runner's 0.6 s).
  "legend-key": {
    via: "url",
    run: async (c) => {
      const j = await boot(c, "/")
      await j.advance(1200)
      const t = await c.page.evaluate(() => { const a = (window as W).__neural; return a.now - (a._legendAt || a.now) })
      if (t > 2.2) throw new Error(`the key's 3 s are nearly over already (${t.toFixed(2)} s)`)
    },
  },
  // legend-search.spec.ts / winbar-fold.spec.ts: a landing, then the bar's number worked out. At 390 the bar falls under the
  // reader's column and is away there (WINBAR1), and the map alone has it back: a press on bare map closes the page (U137 a).
  "win-bar": {
    via: "presses",
    run: async (c) => {
      const j = await boot(c, "/")
      await j.land("Mount Top")
      await dismissRewards(c)
      await expect.poll(async () => { await j.advance(50); return c.page.locator(".ng-winbar [data-legend-win]").getAttribute("data-win-chance") },
        { timeout: 60_000, message: "the bar's number is worked out" }).toMatch(/\d/)
      if (c.touch) {
        // At 390 a live decision always has the reader's column on screen, and the bar falls under it (WINBAR1, winbar-fold.spec.ts).
        // The map alone (a press on bare map, U137 a) brings the bar back, but that press closes the page and the decision with it,
        // so the bar there carries the dimmed marker and "Win" with no number (`_paintWinThermometer`: no snapshot). Both are read.
        const bar = () => c.page.evaluate(() => { const b = document.querySelector(".ng-winbar") as HTMLElement, l = b.querySelector("[data-legend-win]")
          return { away: b.hasAttribute("data-away"), visibility: getComputedStyle(b).visibility, label: (l?.textContent || "").trim(), alone: (window as any).__neural._mapAlone() } })
        await j.advance(50)
        const live = await bar()
        await j.advance(600)
        const p = await bareMap(c.page)
        if (!p) throw new Error("no point of bare map to close the page with")
        await pressAt(c, p)
        await j.readerLayoutSettled().catch(() => {})
        let roam = await bar()
        for (let i = 0; i < 20 && !(roam.alone && roam.visibility === "visible"); i++) { await j.advance(100); roam = await bar() }
        if (live.away && !/\d/.test(roam.label)) unreachable(`at 390x631 the live decision's bar is away under the reader's column (${JSON.stringify(live)}); `
          + `on the map alone it is back but the decision is closed with the page, so it reads "${roam.label}" with no number (${JSON.stringify(roam)})`)
      }
      await expect.poll(async () => { await j.advance(50); return c.page.evaluate(() => { const b = document.querySelector(".ng-winbar") as HTMLElement; return !b.hasAttribute("data-away") && getComputedStyle(b).visibility === "visible" && /\d/.test(b.querySelector("[data-legend-win]")?.getAttribute("data-win-chance") || "") }) },
        { timeout: 30_000, message: "the bar shows, with its number" }).toBe(true)
    },
  },
  // Always on the map. due-count-retired.spec.ts's seed lights the drawer's gold dot: an owed row in a real deck stays counted until
  // the drawer has read the deck, and today's goal is not met. The deck key and the day are read on a first boot, as that spec does.
  "top-left-buttons": {
    via: "url",
    marker: ".ng-logo [data-drawer-dot]",
    run: async (c) => {
      let j = await boot(c, "/")
      const p = await c.page.evaluate(() => {
        const a = (window as W).__neural
        const key = Object.keys(a.flashcards.decks).filter((k) => k.endsWith("|Attacker")).sort()[0]
        return { key, qh: a.qhash("screens: an owed card"), day: a._epochDay() }
      })
      j = await boot(c, "/", { initialState: { v: 2, srs: { [p.key]: { [p.qh]: [p.day - 2, 1, p.day - 3] } } } })
      await j.advance(1200)
      await expect(c.page.locator(".ng-search"), "the search button beside it").toBeVisible()
    },
  },
  // seat-star.spec.ts: a URL arrival on a place seats it, and the star stands beside the seat's name.
  "seat-star": {
    via: "url",
    run: async (c) => {
      const j = await boot(c, "/Positions/Mount/Top")
      await expect(c.page.locator('[data-reader-ready="true"]')).toBeVisible({ timeout: 15_000 })
      await j.advance(6500)
      await dismissRewards(c)
      await j.advance(600)
    },
  },
  // announcer-coherence.spec.ts / play-from-row.spec.ts: the drawer's Explore, its Transitions section, a technique row's ▶.
  "roll-from-confirm": {
    via: "presses",
    run: async (c) => {
      const j = await boot(c, "/")
      await j.land("Mount Top")
      await dismissRewards(c)
      await openDrawer(c)
      if (await c.page.locator('[data-drawer-explore][aria-expanded="false"]').isVisible()) await tap(c, '[data-drawer-explore][aria-expanded="false"]', "Explore")
      await tap(c, '[data-explore-section="Transitions"]', "Explore's Transitions")
      await j.advance(300)
      await tap(c, "[data-play-from]", "a technique's ▶")
      await expect(c.page.locator("[data-play-confirm] .ng-cf-yes"), "it asks first").toBeVisible()
    },
  },
  // history-replay.spec.ts: one archived roll, the drawer's Last rolls, its replay control.
  "replay-bar": {
    via: "presses",
    run: async (c) => {
      const ts = await archivedRoll(c)
      await openDrawer(c)
      await tap(c, '[data-view="history"]', "Last rolls")
      await expect(c.page.locator("[data-past-roll]").first()).toBeVisible()
      await c.j.advance(600)
      await tap(c, `[data-replay-roll="${ts}"]`, "the past roll's replay control")
      await c.j.advance(300)
      await c.page.waitForTimeout(120)   // the bar docks on a real animation frame (`_renderReplayBar`)
    },
  },
  // opponent-off.spec.ts ("a finish lands, its card stays, and the roll ends quietly with New roll"): Opponent Off, a submission
  // entered and finished; the study holds on its card with New roll and no restart.
  "study-roll-finish": {
    via: "presses",
    run: async (c) => {
      const j = await boot(c, "/", { initialState: OFF })
      await j.land("Mount Top")
      const sub = await c.page.evaluate(() => {
        const a = (window as W).__neural, opt = (a._optList || []).find((o: W) => o.node.ty === "submissions" && o.action !== "finish")
        return opt ? opt.node.t as string : null
      })
      if (!sub) throw new Error("no submission dealt at Mount, top")
      await j.rig("resolve", [0.999, 0.999])
      await tap(c, `[data-tech="${sub}"] .ng-choice-title-button`, "Enter " + sub)
      await j.nextHand(20000)   // standing in the submission: its one Finish
      await tap(c, `[data-choice-action="finish"] .ng-choice-title-button`, "Finish " + sub)
      await j.advanceUntil("study_finish", 16000)
      await j.advance(3000)
      expect(await c.page.evaluate(() => (window as W).__neural._lastOutcome), "the study is over").toBe("study")
    },
  },
}

// ---- reading: shared helpers -------------------------------------------------------------------------------------------
const READY = '.ng-reader[data-reader-ready="true"]'
/** the reader shows its article, laid out (CLAUDE.md 6.3: a press measured before the layout lands can hit the map) */
async function readerUp(c: Ctx) {
  await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await c.j.readerLayoutSettled()
}
/** pump the game clock while waiting for a condition (frames move only via advance) */
const until = (c: Ctx, fn: () => Promise<boolean>, message: string, timeout = 20_000) =>
  expect.poll(async () => { await c.j.advance(200); return fn() }, { timeout, message }).toBe(true)
/** the DSL serves `{}` for every dossier chunk; rows whose subject is that content let the built chunks through
 *  (related-principles.spec.ts). Registered in beforeNavigate, after the DSL's own routes, so it wins. */
const realChunks = async (p: Page) => { await p.route("**/static/neural/content/*.json", (r) => r.continue()) }
/** a body that fails to load: every dossier chunk answers 503 (learning-reader.spec.ts "explains a failed load") */
const failChunks = async (p: Page) => { await p.route("**/static/neural/content/*.json", (r) => r.fulfill({ status: 503, body: "unavailable" })) }
/** bring a control into the viewport (press() taps the centre and does not scroll), then let the reader lay out */
async function pressIn(c: Ctx, sel: string, what: string) {
  await c.page.locator(sel).filter({ visible: true }).first().scrollIntoViewIfNeeded()
  if (await c.page.evaluate(() => !!(window as W).__neural?._reader?.root)) await c.j.readerLayoutSettled()
  await press(c, sel, what)
}
/** the reader scrolled so `sel` stands `gap` px under its top, as a reader's own scroll would leave it */
async function scrollReaderTo(c: Ctx, sel: string, gap = 24) {
  await c.page.locator(sel).first().evaluate((el, g) => {
    const r = el.closest("[data-reader]") as HTMLElement
    r.scrollTop += el.getBoundingClientRect().top - r.getBoundingClientRect().top - g
  }, gap)
  await c.j.readerLayoutSettled()
}
const lit = (c: Ctx) => c.page.evaluate(() => ((window as W).__neural?._focusIdxSet?.size || 0) > 0)

// The course's provider player and cover are third-party (the harness aborts off-origin), so they are STAND-INS, said on the
// picture itself; the app's own mount path (system-preview.js, its ready handshake) runs unchanged (systems-surface.spec.ts stubPreviews).
const STAND_IN = '<body style="margin:0;height:100vh;display:grid;place-items:center;background:#15151c;color:#9aa;font:15px system-ui">Course intro player (stand-in: the capture loads no third-party player)</body>'
const PLAYERJS = `window.playerjs = { Player: class { constructor() { this.cb = {} } on(n, f) { this.cb[n] = f; if (n === "ready") Promise.resolve().then(() => this.cb[n] === f && f()) } off(n) { delete this.cb[n] } play() {} pause() {} mute() {} destroy() { this.cb = {} } } };`
const COVER = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#3a2f4d"/><text x="160" y="96" fill="#cbb" font-family="sans-serif" font-size="14" text-anchor="middle">course cover (stand-in)</text></svg>'
async function stubCourseMedia(p: Page) {
  await p.route(/^https:\/\/(iframe|player)\.mediadelivery\.net\/embed\//, (r) => r.fulfill({ contentType: "text/html", body: STAND_IN }))
  await p.route("https://assets.mediadelivery.net/playerjs/player-0.1.0.min.js", (r) => r.fulfill({ contentType: "application/javascript", body: PLAYERJS }))
  await p.route(/^https:\/\/(www\.)?bjjfanatics\.com\/cdn\//, (r) => r.fulfill({ contentType: "image/svg+xml", body: COVER }))
}
const SYSTEM = "Systems/Danaher-Armbar-System"          // a course with a preview and a cover (its record and its guide dossier)
async function systemPanel(c: Ctx) {
  await guest(c, "/" + SYSTEM, { beforeNavigate: async (p) => { await realChunks(p); await stubCourseMedia(p) } })
  await readerUp(c); await dismissRewards(c)
  await pressIn(c, "[data-reader-study]", "Study tools")
  await until(c, () => c.page.locator(`[data-system-detail="${SYSTEM}"]`).isVisible(), "the System's panel opened")
  await until(c, async () => (await c.page.locator("[data-system-loading]").count()) === 0, "its guide landed (no loading line)")
}
// the monthly meter (reading-meter.spec.ts): the day is the app's seam, the month's opened pages are seeded, ?meter=on for the visit
const METER_DAY = Date.UTC(2026, 11, 15) / 864e5
async function meterPage(c: Ctx, path: string, opened: number) {
  await c.page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, METER_DAY)
  const j = await guest(c, "/")
  await c.page.evaluate((v) => localStorage.setItem("bjj_meter", v),
    JSON.stringify({ m: "2026-12", p: Array.from({ length: opened }, (_, i) => "/Positions/Seed-" + i) }))
  await j.boot(path + "?meter=on", { preserveStorage: true })
  await j.advance(1200)
  await readerUp(c)
}

Object.assign(recipes, {
  // a roll's landing from the front door: the article under the game controls (not dormant)
  "reader-article": { via: "presses", marker: ':not(.ng-reader-dormant) > .ng-reader[data-reader-ready="true"]', run: async (c) => {
    const j = await boot(c, "/")
    await j.land("Mount Top")
    await readerUp(c); await dismissRewards(c)
  } },
  // a node URL: seated, card and hand dormant, no clock (reading-contract.spec.ts)
  "reader-dormant-arrival": { via: "url", marker: '.ng-reader-dormant > .ng-reader[data-reader-ready="true"]', run: async (c) => {
    await guest(c, "/Positions/Mount/Top")
    await readerUp(c); await c.j.landSettled(); await c.j.advance(3000)
    await dismissRewards(c); await c.j.readerLayoutSettled()
  } },
  // the hub's own document is cached; its role page is fetched and held open for good (landcard-more-content.spec.ts)
  "reader-loading": { via: "fault", run: async (c) => {
    await guest(c, "/Transitions/Knee-Slice-Pass", { payloads: { "**/Transitions/Knee-Slice-Pass/Attacker": { never: true } } })
  } },
  "reader-fetch-failed": { via: "fault", run: async (c) => {
    await guest(c, "/Transitions/Knee-Slice-Pass", { beforeNavigate: async (p) => {
      await p.route("**/Transitions/Knee-Slice-Pass/Attacker", (r) => r.fulfill({ status: 503, contentType: "text/plain", body: "Unavailable" }))
    } })
  } },
  // reader.js refused (landcard-more-content.spec.ts): the modal with Retry reading
  "reader-module-failed": { via: "fault", run: async (c) => {
    await guest(c, "/Transitions/Knee-Slice-Pass", { beforeNavigate: async (p) => { await p.route(/\/app\/reader\.js(\?|$)/, (r) => r.abort()) } })
  } },
  // the index shows from 1,350 px of free width (article-sections.spec.ts)
  "reader-contents": { via: "url", run: async (c) => {
    await guest(c, "/Positions/Mount/Top")
    await readerUp(c); await c.j.advance(3000); await dismissRewards(c); await c.j.readerLayoutSettled()
  } },
  // a section's ✕ (article-grid.spec.ts): its message stands in its place for 5 s of wall time
  "reader-section-notice": { via: "presses", run: async (c) => {
    await guest(c, "/Positions/Mount/Top")
    await readerUp(c); await c.j.advance(3000)
    await scrollReaderTo(c, '[data-reader-body] [data-section-type="principles"]', 24)
    await dismissRewards(c)
    await press(c, '[data-section-toggle="principles"]', "the section's ✕")
    await expect(c.page.locator('[data-section-toggle="principles"]').first()).toHaveAttribute("aria-expanded", "false")
  } },
  // Hip Bump Sweep, which four principles name; Kuzushi's gist opened in place (related-principles.spec.ts)
  "reader-related-principles": { via: "presses", marker: '.ng-rp[data-principle="Principles/Kuzushi"][data-open]', run: async (c) => {
    await guest(c, "/Transitions/Hip-Bump-Sweep/Attacker", { beforeNavigate: realChunks })
    await readerUp(c); await dismissRewards(c)
    const links = '[data-reader-body] > .ng-section-card[data-section-type="principle-links"]'
    await expect(c.page.locator(links), "the move has its Related principles").toHaveCount(1)
    await scrollReaderTo(c, links, 120)
    await press(c, `${links} .ng-rp[data-principle="Principles/Kuzushi"] .ng-rp-name`, "Kuzushi")
  } },
  // 30 opened this month, the 31st walled (reading-meter.spec.ts)
  "reader-meter-wall": { via: "url", run: async (c) => {
    await meterPage(c, "/Submissions/Americana", 30)
    await c.page.locator("[data-meter-wall]").scrollIntoViewIfNeeded(); await c.j.readerLayoutSettled()
  } },
  // 20 opened, the 21st says how many are left (reading-meter.spec.ts)
  "reader-meter-left": { via: "url", run: async (c) => {
    await meterPage(c, "/Submissions/Americana", 20)
    await c.page.locator("[data-meter-left]").scrollIntoViewIfNeeded(); await c.j.readerLayoutSettled()
  } },
  // a Principle with its own node set (Wedges lights everything): its article, its techniques lit
  "concept-article": { via: "url", marker: '.ng-reader[data-reader-ready="true"][data-reader-path^="/Principles/"]', run: async (c) => {
    await guest(c, "/Principles/Hip-Pressure")
    await readerUp(c)
    await until(c, () => lit(c), "the principle's techniques are lit")
    await dismissRewards(c)
  } },
  "concept-detail": { via: "presses", marker: '[data-concept-detail="Principles/Hip-Pressure"]', run: async (c) => {
    await guest(c, "/Principles/Hip-Pressure", { beforeNavigate: realChunks })
    await readerUp(c); await dismissRewards(c)
    await pressIn(c, "[data-reader-study]", "Study tools")
    await until(c, () => c.page.locator("[data-concept-body]").first().isVisible(), "the concept's body landed")
  } },
  // only a LEARNING concept has the loading/failed line (renderConceptDetail: `learning && !body`)
  "concept-detail-failed": { via: "fault", marker: '[data-concept-retry="Learning/Funneling"]', run: async (c) => {
    await guest(c, "/Learning/Funneling", { beforeNavigate: failChunks })
    await readerUp(c); await dismissRewards(c)
    await pressIn(c, "[data-reader-study]", "Study tools")
    await until(c, () => c.page.locator("[data-concept-retry]").first().isVisible(), "the body failed: Retry")
  } },
  "system-article": { via: "url", marker: '.ng-reader[data-reader-ready="true"][data-reader-path^="/Systems/"]', run: async (c) => {
    await guest(c, "/" + SYSTEM)
    await readerUp(c)
    await until(c, () => lit(c), "the system's techniques are lit")
    await dismissRewards(c)
  } },
  // the panel, scrolled to its guide so it differs from system-preview's top
  "system-detail": { via: "presses", marker: `[data-system-detail="${SYSTEM}"]`, run: async (c) => {
    await systemPanel(c)
    await c.page.locator("[data-system-overview]").scrollIntoViewIfNeeded()
  } },
  "system-preview": { via: "presses", marker: "[data-system-media][data-system-preview] [data-system-player]", run: async (c) => {
    await systemPanel(c)
    await until(c, () => c.page.locator("[data-system-player]").isVisible(), "the intro's player mounted and reported ready")
  } },
  // a guide whose body fails (a System with no product, so no media above it)
  "system-detail-failed": { via: "fault", marker: "[data-system-retry]", run: async (c) => {
    await guest(c, "/Systems/Competition-Strategy", { beforeNavigate: failChunks })
    await readerUp(c); await dismissRewards(c)
    await pressIn(c, "[data-reader-study]", "Study tools")
    await until(c, () => c.page.locator("[data-system-retry]").isVisible(), "the guide failed: Retry guide")
  } },
} satisfies Record<string, Recipe>)

// ---- the roll: counting, choosing, ending ------------------------------------------------------------------------------
const counts = (c: Ctx) => c.page.evaluate(() => {
  const b = (window as W).__neural.beats || []
  let dealt = 0, ends = 0
  for (const x of b) { if (x.beat === "options_dealt") dealt++; else if (x.beat === "roll_end") ends++ }
  return { dealt, ends }
})
/** readerLayoutSettled has no cap of its own; a press must not hang the shot on it */
const layoutSettled = (c: Ctx) => Promise.race([c.j.readerLayoutSettled().catch(() => {}), new Promise((r) => setTimeout(r, 5000))])
/** A move of the player's own hand, by title: scrolled into the tray like a swipe, then a mouse click (clickByMouse) or a
 *  thumb tap at its measured centre (option-reach.spec.ts's way), refused when something else owns that point. */
async function choose(c: Ctx, title: string, what = "Choose " + title) {
  const q = JSON.stringify(title)
  const own = `[data-choice-group="you"] [data-tech=${q}] .ng-choice-title-button`
  const sel = (await c.page.locator(own).count()) ? own : `[data-tech=${q}] .ng-choice-title-button`
  await expect(c.page.locator(sel).first(), `${what}: its card is drawn`).toBeAttached({ timeout: 10_000 })
  // A hand dealt a moment ago can still be on its way in (its row laid out a frame later): scroll it like a swipe, and give
  // the game clock a beat between tries until the card's centre is on screen and the card owns it.
  let p: W = null
  for (let k = 0; k < 12; k++) {
    await c.page.evaluate((s) => document.querySelector(s)!.scrollIntoView({ block: "nearest", inline: "center" }), sel)
    await c.page.waitForTimeout(150)
    await layoutSettled(c)
    p = await c.page.evaluate((s) => {
      const el = document.querySelector(s) as HTMLElement, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
      const top = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) as HTMLElement | null : null
      const row = (window as W).__neural.optionsRef.current as HTMLElement | null
      return { x: Math.round(x), y: Math.round(y), ok: !!top && (top === el || el.contains(top)), who: top ? top.tagName.toLowerCase() + "." + String(top.className).slice(0, 40) : "nothing",
        row: row ? { left: row.scrollLeft, sw: row.scrollWidth, cw: row.clientWidth, ox: getComputedStyle(row).overflowX, l: Math.round(row.getBoundingClientRect().left), r: Math.round(row.getBoundingClientRect().right) } : null }
    }, sel)
    if (p.ok) break
    await c.j.advance(250)
  }
  if (!p.ok) throw new Error(`${what}: its centre (${p.x},${p.y}) in ${c.width}x${c.height} meets ${p.who} after 12 tries; the row ${JSON.stringify(p.row)}`)
  if (!c.touch) { await c.j.clickByMouse(sel, what); return }
  await c.page.touchscreen.tap(p.x, p.y)
}
/** Pump the game clock in `step` ms until `fn` answers (anything but null/false), at most `capMs` of game time. expect.poll's own
 *  back-off would spend its wall-clock timeout on a second or two of game time. */
async function pumpUntil<T>(c: Ctx, step: number, capMs: number, fn: () => Promise<T | null | false>, message: string): Promise<T> {
  for (let spent = 0; ; spent += step) {
    const v = await fn()
    if (v != null && v !== false) return v as T
    if (spent >= capMs) throw new Error(`${message} (not within ${capMs} ms of game time)`)
    await c.j.advance(step)
  }
}
/** after a press: pump until the next hand of the player's is dealt, or the round ends */
async function afterMove(c: Ctx, t0: { dealt: number; ends: number }, capMs = 30_000): Promise<"hand" | "end"> {
  for (let spent = 0; spent < capMs; spent += 400) {
    await c.j.advance(400)
    const s = await c.page.evaluate(({ d0, e0 }) => {
      const a = (window as W).__neural, b = a.beats || []
      let d = 0, e = 0
      for (const x of b) { if (x.beat === "options_dealt") d++; else if (x.beat === "roll_end") e++ }
      return { end: e > e0, hand: d > d0 && (a._optList || []).length > 0 && !a._execution && !a._sweep }
    }, { d0: t0.dealt, e0: t0.ends })
    if (s.end) return "end"
    if (s.hand) { await c.page.evaluate(() => (window as W).__neural.landSettled?.()); return "hand" }
  }
  throw new Error(`neither a new hand nor the round's end within ${capMs} ms of game time`)
}
async function untilEnd(c: Ctx, e0: number, capMs = 30_000) {
  for (let spent = 0; spent < capMs; spent += 400) {
    if ((await counts(c)).ends > e0) return
    await c.j.advance(400)
  }
  throw new Error(`the round never ended within ${capMs} ms of game time`)
}
/** a safe move: a transition whose result is a place; failing that (a submission state) any own card, played as a miss */
const safeMove = (c: Ctx) => c.page.evaluate(() => {
  const a = (window as W).__neural, own = (a._optList || []).filter((o: W) => !o.threat && o.node)
  const tr = own.filter((o: W) => o.node.ty === "transitions")
  const toPlace = tr.find((o: W) => { const r = a.resultPos(o.node.idx, a.currentPos); return r >= 0 && a.nodes[r] && a.nodes[r].ty === "positions" })
  const pick = toPlace || tr[0]
  if (pick) return { title: pick.node.t as string, miss: false }
  return own[0] ? { title: own[0].node.t as string, miss: true } : null
})
/** Play safe moves (every draw rigged: a hit, its first success row, the opponent never finishing) until the round ends on
 *  its move budget. Returns the moves played. */
async function playOutTheBudget(c: Ctx, maxPicks: number) {
  for (let m = 0; m < maxPicks; m++) {
    const t0 = await counts(c), pick = await safeMove(c)
    if (!pick) throw new Error(`move ${m + 1}: no card of the player's to press`)
    await c.j.rig("resolve", [pick.miss ? 0.99 : 0.01]); await c.j.rig("outcome", [0.01])
    await c.j.rig("opp-finish", [0.99]); await c.j.rig("opp-sub-pick", [0.99])
    await choose(c, pick.title)
    if ((await afterMove(c, t0)) === "end") return m + 1
  }
  throw new Error(`the round did not end in ${maxPicks} moves`)
}
/** The round's end is up (endZoom, the outcome, the centre at opacity 1, its words); then pump until "New roll in 3s…"
 *  shows under the verdict, which then holds a further second of game time (endRound: the tick at hold − 3 s). */
async function holdEnd(c: Ctx, kinds: string[], words: RegExp) {
  const s = await c.page.evaluate(() => {
    const a = (window as W).__neural, box = a.evCenterRef.current
    return { end: !!a.endZoom, out: a._lastOutcome, centre: box?.style.opacity, text: (box?.textContent || "").replace(/\s+/g, " ").trim() }
  })
  expect(s.end && s.centre === "1", `the round's end is up: ${JSON.stringify(s)}`).toBe(true)
  expect(kinds, `the outcome: ${JSON.stringify(s)}`).toContain(s.out)
  expect(s.text, "the verdict's words").toMatch(words)
  for (let spent = 0; ; spent += 200) {
    const t = await c.page.evaluate(() => { const a = (window as W).__neural; return { ev: (a.evRef.current?.textContent || "").replace(/\s+/g, " "), op: a.evRef.current?.style.opacity, end: !!a.endZoom, centre: a.evCenterRef.current?.style.opacity } })
    if (/New roll in 3s/.test(t.ev) && t.op === "1" && t.centre === "1") return
    if (!t.end || spent > 12_000) throw new Error(`the countdown never showed under the verdict: ${JSON.stringify(t)}`)
    await c.j.advance(200)
  }
}
// the content capstone (content-capstone.spec.ts: capstoneReadyBlob, openTrack, awaitCapstoneHand)
const curriculum = () => JSON.parse(readText("source/public/static/neural/curriculum.json"))
function capstoneReadyBlob(track: W) {
  const prep: Record<string, number> = {}, units: Record<string, W> = {}
  for (const unit of track.units) {
    units[`${track.id}/${unit.id}`] = { checkpoint: true, t: 1 }
    for (const lesson of unit.lessons) prep[lesson.deckKey] = 3
  }
  return { v: 2, prep, rec: { ...prep }, stage: {}, units, belts: { won: {}, held: { id: track.id, t: 1 }, gf: 1 },
    tut: { done: {} }, challenges: {}, badges: {}, coins: {}, days: {}, settings: {}, settingsAt: {}, updatedAt: 1 }
}
/** A player with every White checkpoint passed: Master the game's corridor, the White track, Start capstone; the hand dealt. */
async function startCapstone(c: Ctx) {
  const WHITE = curriculum().belts[0]
  const j = await boot(c, "/", { initialState: capstoneReadyBlob(WHITE) })
  await j.land("Mount Top")
  await c.page.evaluate((id) => { (window as W).__neural.settings.challengeSelectedTrack = id }, WHITE.id)   // openTrack names the track first
  await j.openCorridor()
  const card = `.ng-track-card[data-track="${WHITE.id}"]`, btn = `[data-capstone="${WHITE.id}"] button`
  if (!(await c.page.locator(btn).isVisible())) {
    await c.page.locator(card).first().scrollIntoViewIfNeeded()
    await press(c, card, "the White track")
  }
  await c.page.locator(btn).scrollIntoViewIfNeeded()
  await expect(c.page.locator(btn), "Start capstone is offered").toBeEnabled({ timeout: 10_000 })
  await press(c, btn, "Start capstone")
  await j.advanceUntil("belt_test_start", 20_000)
  const ready = await c.page.evaluate(() => {
    const a = (window as W).__neural, start = a.beats.findLastIndex((b: W) => b.beat === "belt_test_start")
    return !!a._beltTest && start >= 0 && a.optionIdxs.length > 0 && a.beats.slice(start + 1).some((b: W) => b.beat === "options_dealt")
  })
  if (!ready) await j.nextHand(30_000)
  else await c.page.evaluate(() => (window as W).__neural.landSettled?.())
  return WHITE
}
// share links (share-lists.spec.ts / share-mobile.spec.ts: the /l/* -> l.html rewrite the Pages Function does in production)
/** Registered from boot's `beforeNavigate`, AFTER the DSL's routes, so it is matched first (Playwright: last-first). */
async function serveShell(page: Page) {
  if ((page as W).__screensShell) return
  ;(page as W).__screensShell = true
  const body = readText("source/public/l.html")
  await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body }))
}
/** A coach's 5-technique class, its share code, a clipped copy and a code from a newer graph (share-lists.spec.ts). */
async function codes(c: Ctx) {
  await guest(c, "/")
  return c.page.evaluate(() => {
    const a = (window as W).__neural
    const usable = a.nodes.filter((x: W) => typeof x.o === "number" && (x.ty === "transitions" || x.ty === "submissions")).sort((p: W, q: W) => p.o - q.o)
    const step = Math.max(1, Math.floor(usable.length / 5)), ids: string[] = []
    for (let i = 0; ids.length < 5 && i * step < usable.length; i++) ids.push(usable[i * step].id)
    const lid = a.newList(); for (const id of ids) a.addToList(id, lid)
    const code = a.listShareCode(lid) as string
    return { code, clipped: code.slice(0, Math.floor(code.length / 2)), stale: (window as W).NGLists.ngListEncodeOrdinals([9_000_001, 9_000_002]) as string }
  })
}
/** A stranger (storage wiped by boot) opening /l/<code>. */
const arrive = (c: Ctx, code: string, opts: { preserveStorage?: boolean } = {}) =>
  guest(c, `/l/${code}`, { ...opts, beforeNavigate: serveShell })
/** Pump until the announcer says `re` at full opacity (a share arrival's sentence is held for the first landing). */
async function untilAnnounced(c: Ctx, re: RegExp, capMs = 20_000) {
  for (let spent = 0; ; spent += 400) {
    const s = await c.page.evaluate(() => { const el = (window as W).__neural.evRef.current; return { text: (el?.textContent || "").replace(/\s+/g, " ").trim(), op: el?.style.opacity } })
    if (re.test(s.text) && s.op === "1") return s.text
    if (spent >= capMs) throw new Error(`the announcer never said ${re} (last: "${s.text}" at opacity ${s.op})`)
    await c.j.advance(400)
  }
}
const closeDrawer = async (c: Ctx) => {
  if (await c.page.evaluate(() => !!(window as W).__neural.deckShown)) await press(c, ".ng-explorer-close", "close the drawer")
}
/** Save a received class the way the recipient does: wide, the open drawer's Save; phone, Class ▸ first. */
async function saveArrival(c: Ctx) {
  if (!(await c.page.evaluate(() => !!(window as W).__neural.deckShown))) await press(c, '[data-share-open="class"]', "Class ▸")
  // FOUND (SCREENS1): at 390x631 the drawer opens the shared class with Save's centre at y 621, under the sticky account
  // footer (.ng-acctwrap owns that point), so a phone player must scroll the drawer before Save can be pressed. A player
  // scrolls: bring it to the middle of its scroller, then press it where it is drawn.
  const save = c.page.locator("[data-shared-save]").filter({ visible: true }).first()
  // a player SCROLLS: a real scroll gesture (a finger's swipe on touch, the wheel on a mouse) inside the drawer's list, up
  // by the drawer's height, so Save comes up past the account footer if the list lets it
  // the list that holds Save, once it can scroll (the drawer is still laying out its rows for a moment after it opens);
  // the swipe starts 100 px below the list's top, well clear of the account footer, where a thumb would start it
  let lst: { x: number; y: number; before: number | null } = { x: 0, y: 0, before: null }
  for (let k = 0; k < 15 && lst.before === null; k++) {
    lst = await save.evaluate((el: HTMLElement) => {
      let sc: HTMLElement | null = el.parentElement
      while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
      if (!sc) return { x: 0, y: 0, before: null }
      const r = sc.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + 100, before: sc.scrollTop }
    })
    if (lst.before === null) { await c.page.waitForTimeout(200); await c.j.advance(100) }
  }
  if (lst.before === null) throw new Error("Save sits in no list that scrolls")
  // question-off-screen.spec.ts's finger: `Input.synthesizeScrollGesture` scrolls nothing in headless Chromium (that spec
  // measured it), a CDP touch drag held still before the lift does. On a mouse, the wheel at the same point.
  if (c.touch) {
    const cdp = await c.page.context().newCDPSession(c.page)
    const t = (type: string, y?: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: Math.round(lst.x), y }] })
    await t("touchStart", Math.round(lst.y) + 250)
    for (let i = 1; i <= 12; i++) { await t("touchMove", Math.round(lst.y) + 250 - (i * 250) / 12); await c.page.waitForTimeout(16) }
    await c.page.waitForTimeout(150)
    await t("touchEnd")
  } else {
    await c.page.mouse.move(lst.x, lst.y); await c.page.mouse.wheel(0, 400)
  }
  await c.page.waitForTimeout(300); await c.j.advance(200); await c.page.waitForTimeout(200)
  // what a thumb can reach: the part of Save no other element owns, sampled down its vertical centre line
  const reach = await save.evaluate((el: HTMLElement) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, free: number[] = []
    for (let y = Math.ceil(r.top) + 1; y < r.bottom - 1; y += 2) { const t = document.elementFromPoint(x, y); if (t && (t === el || el.contains(t))) free.push(y) }
    let sc: HTMLElement | null = el.parentElement
    while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
    const foot = document.querySelector(".ng-acctwrap")?.getBoundingClientRect()
    return { x, top: r.top, bottom: r.bottom, free, footTop: foot ? foot.top : null,
      scroller: sc ? { top: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight, cls: String(sc.className).slice(0, 30) } : null }
  })
  if (reach.free.length * 2 < reach.bottom - reach.top - 4) {
    const s = reach.scroller
    console.log(`[screens] FINDING ${c.row.id} ${c.size}: after a ${c.touch ? "swipe" : "wheel"} up (the list was at ${lst.before}), Save spans y ${Math.round(reach.top)}-${Math.round(reach.bottom)}, the account footer starts at ${reach.footTop == null ? "?" : Math.round(reach.footTop)}; ${reach.free.length * 2} px of it can be pressed; its scroller ${s ? `${s.cls} is at ${Math.round(s.top)} of ${Math.round(s.max)}` : "is none"}`)
  }
  if (!reach.free.length) throw new Error(`Save cannot be pressed anywhere: ${JSON.stringify(reach)}`)
  const y = reach.free[Math.floor(reach.free.length / 2)]
  if (c.touch) await c.page.touchscreen.tap(reach.x, y); else await c.page.mouse.click(reach.x, y)
  await c.j.advance(300)
  const n = await pumpUntil(c, 200, 4_000, async () => { const k = await c.page.evaluate(() => Object.keys((window as W).__neural.lists || {}).length); return k >= 1 ? k : null }, "the class is saved: no list after Save")
  expect(n, "the class is saved, once").toBe(1)
}
/** A control that may still be sliding in (the phone's drawer): wait until its box holds still across two reads, then hit()
 *  it at its measured centre, refusing a point another element owns. */
async function steadyHit(c: Ctx, sel: string, what: string) {
  const loc = c.page.locator(sel).filter({ visible: true }).first()
  await expect(loc, `${what} shows`).toBeVisible({ timeout: 15_000 })
  let last = ""
  for (let k = 0; k < 20; k++) {
    const b = await loc.boundingBox(), key = b ? [b.x, b.y, b.width, b.height].map(Math.round).join(",") : ""
    if (key && key === last) break
    last = key
    await c.page.waitForTimeout(150); await c.j.advance(100)
  }
  const p = await loc.evaluate((el: HTMLElement) => {
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y) as HTMLElement | null
    return { ok: !!top && (top === el || el.contains(top)), x, y, why: top ? `${top.tagName}.${String(top.className || "").slice(0, 40)}` : "nothing" }
  })
  if (!p.ok) throw new Error(`${what} is not reachable where it sits (${p.why} owns its centre ${Math.round(p.x)},${Math.round(p.y)})`)
  if (c.touch) await c.page.touchscreen.tap(p.x, p.y); else await c.page.mouse.click(p.x, p.y)
  await c.j.advance(300)
}

Object.assign(recipes, {
  // ---- the roll's ends ----
  "capstone-roll": { via: "presses", run: async (c) => {
    test.setTimeout(240_000)
    const WHITE = await startCapstone(c)
    const s = await c.page.evaluate(() => { const a = (window as W).__neural; return { live: !!a._beltTest, belt: a._beltTest?.beltId, max: a.maxMoves, said: (a.evRef.current?.textContent || "").replace(/\s+/g, " ").trim(), centre: a.evCenterRef.current?.style.opacity } })
    console.log(`[screens] capstone-roll ${c.size}: ${JSON.stringify(s)}`)
    expect({ live: s.live, belt: s.belt, max: s.max }, "the White capstone runs on its own budget").toEqual({ live: true, belt: WHITE.id, max: WHITE.test.maxMoves })
  } },
  "end-win": { via: "presses", expectText: "You finished it", run: async (c) => {
    const j = await boot(c, "/"); await j.land("Mount Top")
    const sub = await c.page.evaluate(() => (window as W).__neural._optList?.find((o: W) => !o.threat && o.node.ty === "submissions")?.node.t || null)
    if (!sub) throw new Error("premise: a submission in the Mount Top hand (stakes-impact.spec.ts)")
    await j.rig("resolve", [0.01, 0.01]); await j.rig("outcome", [0.01, 0.01]); await j.rig("opp-finish", [0.99, 0.99])
    const t0 = await counts(c)
    await choose(c, sub)                                   // the submission state
    if ((await afterMove(c, t0)) === "hand") {
      const fin = await c.page.evaluate((n) => { const own = (window as W).__neural._optList || []; return (own.find((o: W) => o.node.t === n) || own.find((o: W) => o.node.ty === "submissions"))?.node.t || null }, sub)
      if (!fin) throw new Error("premise: the finish is dealt in the submission state")
      await choose(c, fin)                                 // its Finish
      await untilEnd(c, t0.ends)
    }
    await holdEnd(c, ["win"], /You finished it/)
  } },
  "end-lose": { via: "presses", expectText: "You got caught", run: async (c) => {
    const j = await boot(c, "/"); await j.land("Mount Top")
    const move = await c.page.evaluate(() => { const own = (window as W).__neural._optList || []; return (own.find((o: W) => o.node.t === "Consolidate Mount") || own.find((o: W) => o.node.ty === "transitions"))?.node.t || null })
    if (!move) throw new Error("premise: a transition in the Mount Top hand")
    // stakes-impact.spec.ts: a miss, the opponent finishes, the escape fails
    await j.rig("resolve", [0.99]); await j.rig("outcome", [0.99]); await j.rig("opp-finish", [0.01]); await j.rig("opp-sub-pick", [0.01])
    const e0 = (await counts(c)).ends
    await choose(c, move)
    await j.advanceUntil("caught", 20_000)
    await j.advance(800)
    await j.rig("escape", [0.99, 0.99, 0.99])
    const esc = await c.page.evaluate(() => (window as W).__neural._optList?.find((o: W) => !o.threat)?.node.t || null)
    if (!esc) throw new Error("premise: an escape is dealt once caught")
    await choose(c, esc, "the escape")
    await untilEnd(c, e0)
    await holdEnd(c, ["lose"], /You got caught/)
  } },
  "end-reset": { via: "presses", expectText: "Roll complete", run: async (c) => {
    test.setTimeout(300_000)
    const j = await boot(c, "/")
    await j.rig("max-moves", [0])                          // ahead of land()'s 0.5: the smallest budget
    await j.land("Mount Top")
    const moves = await playOutTheBudget(c, 16)
    console.log(`[screens] end-reset ${c.size}: the budget ran out after ${moves} moves`)
    await holdEnd(c, ["reset"], /Roll complete/)
  } },
  "end-belt-test": { via: "presses", run: async (c) => {
    test.setTimeout(400_000)
    await startCapstone(c)
    const b0 = await c.page.evaluate(() => (window as W).__neural.beats.length)
    const moves = await playOutTheBudget(c, 22)              // White's moves, no tap: the verdict is on points
    const verdict = await c.page.evaluate((k) => (window as W).__neural.beats.slice(k).map((b: W) => b.beat).filter((b: string) => b.startsWith("belt_test")), b0)
    console.log(`[screens] end-belt-test ${c.size}: ${moves} moves, ${JSON.stringify(verdict)}`)
    expect(verdict.some((b: string) => b === "belt_test_won" || b === "belt_test_lost"), "the capstone's verdict").toBe(true)
    await holdEnd(c, ["win", "lose"], /Won on points|Not yet/)
  } },
  // ---- share links ----
  "share-arrival-wide": { via: "url", marker: "[data-shared-list]", run: async (c) => {
    const k = await codes(c)
    await arrive(c, k.code)
    const s = await c.page.evaluate(() => { const a = (window as W).__neural; return { ids: (a._sharedIncoming?.ids || []).length, lit: a._focusIdxSet?.size || 0, drawer: !!a.deckShown, view: a._viewMode } })
    expect(s, "the class arrived lit, the drawer open on Explore (share-lists.spec.ts)").toEqual({ ids: 5, lit: s.lit, drawer: true, view: "explore" })
    expect(s.lit).toBeGreaterThan(0)
  } },
  "share-arrival-phone": { via: "url", run: async (c) => {
    const k = await codes(c)
    await arrive(c, k.code)
    await untilAnnounced(c, /Shared with you[\s\S]*5 techniques/i)   // held for the first landing (share-mobile.spec.ts)
    const s = await c.page.evaluate(() => { const a = (window as W).__neural; return { lit: a._focusIdxSet?.size || 0, drawer: !!a.deckShown } })
    expect(s.drawer, "a phone ends on the lit graph, no drawer").toBe(false)
    expect(s.lit).toBeGreaterThan(0)
  } },
  "share-already-saved": { via: "url", marker: '.ng-evtoast:has-text("Already saved")', run: async (c) => {
    const k = await codes(c)
    await arrive(c, k.code)
    await saveArrival(c)
    await arrive(c, k.code, { preserveStorage: true })      // the same link again, the saved list kept (share-lists.spec.ts)
    await untilAnnounced(c, c.touch ? /Already saved[\s\S]*lit on the graph/i : /Already saved[\s\S]*in your Lists/i, c.touch ? 20_000 : 3_000)
  } },
  "share-broken": { via: "url", marker: '[data-share-open="broken"]', run: async (c) => {
    const k = await codes(c)
    await arrive(c, k.clipped)                                // a real code cut in half (share-mobile.spec.ts)
    expect(await c.page.evaluate(() => (window as W).__neural._sharedBroken?.clipped), "read as a clipped link").toBe(true)
    await closeDrawer(c)                                     // wide: the arrival opened the drawer, and the pill hides under it
    await untilAnnounced(c, /incomplete/i)                    // "This link is incomplete", held for the first landing
  } },
  "share-stale": { via: "url", marker: '[data-share-open="stale"]', run: async (c) => {
    const k = await codes(c)
    await arrive(c, k.stale)                                  // valid, but no ordinal this build knows (share-lists.spec.ts)
    expect(await c.page.evaluate(() => ((window as W).__neural._sharedStale?.unknown || []).length), "read as a newer link").toBe(2)
    await closeDrawer(c)
  } },
  "share-cue": { via: "url", run: async (c) => {
    const k = await codes(c)
    await arrive(c, k.code)
    await saveArrival(c)                                     // the cue follows the class into the recipient's Lists
    await closeDrawer(c)
    await expect(c.page.locator('.ng-sharecue [data-share-cue="class"]'), "◉ N lights the saved class again").toContainText("5")
  } },
} satisfies Record<string, Recipe>)

// ---- the roll's moments (announcer, floats, combo, flash, reward, sweep, the opponent's turn, roam, lights) --------------
/** Measured press (tap on touch, click on mouse) after a scroll-into-view, refusing a point another element owns (clickByMouse's rule). */
async function hit(c: Ctx, sel: string, what: string) {
  const loc = c.page.locator(sel).first()
  await expect(loc, `${what} shows`).toBeVisible({ timeout: 15_000 })
  await loc.scrollIntoViewIfNeeded()
  if (await c.page.evaluate(() => !!(window as W).__neural?._reader)) await layoutSettled(c)
  const p = await c.page.evaluate((s) => {
    const el = document.querySelector(s) as HTMLElement | null
    if (!el) return { ok: false, x: 0, y: 0, why: "absent" }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y) as HTMLElement | null
    return { ok: !!top && (top === el || el.contains(top)), x, y, why: top ? `${top.tagName}.${String(top.className || "").slice(0, 40)}` : "nothing" }
  }, sel)
  if (!p.ok) throw new Error(`${what} is not reachable where it sits (${p.why} owns its centre)`)
  if (c.touch) await c.page.touchscreen.tap(p.x, p.y); else await c.page.mouse.click(p.x, p.y)
}
/** A roll at Mount Top, its hand dealt (esc-leaves-roll.spec.ts `yours`), booted without guest()'s pump, which can let the intro
 *  pick its own start (NG_CAM_OPEN_PICK 1.3 s) before land() rigs Mount Top. */
async function yours(c: Ctx, opts: BootOpts = {}) {
  const j = await boot(c, "/", opts)
  await j.land("Mount Top")
  await layoutSettled(c)
  await j.advance(100)
  await dismissRewards(c)
  return j
}
const pick = (c: Ctx, tech: string) => hit(c, `[data-tech="${tech}"] .ng-choice-title-button`, "Choose " + tech)
/** esc-leaves-roll.spec.ts `answerRight`: the landing's question answered right by its key, as momentum.spec.ts does. */
async function answerRight(c: Ctx) {
  await expect.poll(async () => { await c.j.advance(100); return c.page.evaluate(() => (window as W).__neural._mc?.surface === "land") },
    { message: "a live landing question", timeout: 20_000 }).toBe(true)
  const k = await c.page.evaluate(() => (window as W).__neural._mc.correct as number)
  await c.j.openQuestion()
  await c.page.keyboard.press("abcd"[k])
}
/** esc-leaves-roll.spec.ts `nextPlace`: the hand's first transition, success rigged, the next hand dealt. */
async function nextPlace(c: Ctx) {
  const t = await c.page.evaluate(() => { const a = (window as W).__neural; for (const i of a.optionIdxs || []) if (a.nodes[i].ty === "transitions") return a.nodes[i].t; return "" })
  if (!t) throw new Error("no transition in the hand to play")
  await c.j.rig("resolve", [0.01]); await c.j.rig("outcome", [0.01]); await c.j.rig("opp-finish", [0.99])
  await pick(c, t)
  await c.j.nextHand()
  await dismissRewards(c)
}
/** esc-leaves-roll.spec.ts `points().bare`: the canvas owns the point and its 14 px ring, and the app's picker finds no node there. */
const barePoint = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover
  const owns = (x: number, y: number) => document.elementFromPoint(x, y) === a.canvas
  const picks = (x: number, y: number) => { a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y }); return a._hover && a._hover.idx >= 0 ? a._hover.idx : -1 }
  try {
    for (let fy = 0.3; fy <= 0.8; fy += 0.04) for (let fx = 0.12; fx <= 0.88; fx += 0.04) {
      const x = innerWidth * fx, y = innerHeight * fy
      if ([[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]].every(([dx, dy]) => owns(x + dx, y + dy) && picks(x + dx, y + dy) < 0)) return { x, y }
    }
  } finally { a._hover = was }
  return null
})
/** hover-lights.spec.ts `camAtRest` */
async function camAtRest(c: Ctx) {
  const cam = () => c.page.evaluate(() => { const a = (window as W).__neural; return [a.cam.cx, a.cam.cy, a.cam.vw, a.W / a.cam.vw] })
  await expect.poll(async () => { const p = await cam(); await c.j.advance(300); const q = await cam()
    return Math.max(Math.abs(q[0] - p[0]) * q[3], Math.abs(q[1] - p[1]) * q[3], Math.abs(q[2] / p[2] - 1) * 1e4) < 0.05 },
    { timeout: 30_000, message: "the camera at rest" }).toBe(true)
}
/** hover-lights.spec.ts `target`: a node 80 px inside the visible map, the canvas owning its point, the app's picker answering it, >=2 edges. */
async function restTarget(page: Page) {
  const r = await page.evaluate(() => {
    const a = (window as W).__neural, R = a._viewRect(), c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, ly = a._LY, m = 80
    const f = a.focusIdx, mine = new Set([f, f >= 0 ? a.nodes[f].pi : -1]), keep = a._hover, out: W[] = []
    try {
      for (const n of a.nodes) {
        if (mine.has(n.idx) || mine.has(n.pi) || !a.rsAllowsIdx(n.idx)) continue
        const x = a.W / 2 + (n.x - a.cam.cx) * sc, y = a.H / 2 + (ly(n) - a.cam.cy) * sc
        if (x < R.left + m || x > R.left + R.width - m || y < R.top + m || y > R.top + R.height - m) continue
        if (document.elementFromPoint(c.left + x, c.top + y) !== a.canvas) continue
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
        if (!a._hover || a._hover.idx !== n.idx) continue
        const edges = [...new Set(a.adj[n.idx] || [])].filter((k: W) => a.rsAllowsIdx(k)).length
        if (edges >= 2) out.push({ idx: n.idx, x: c.left + x, y: c.top + y, edges })
      }
    } finally { a._hover = keep }
    out.sort((p: W, q: W) => q.edges - p.edges)
    return out[0] || null
  })
  if (!r) throw new Error("no node the mouse can rest on")
  return r as { idx: number; x: number; y: number }
}

Object.assign(recipes, {
  // "You go for Gift Wrap", held by the execution that owns it until the sweep's verdict (setEvent / clearExecution, game clock).
  // The inventory's "(inline opacity 1)" is no selector: the inline style is matched instead.
  "announcer": { via: "presses", marker: '.ng-evtoast[style*="opacity: 1"]', run: async (c) => {
    const j = await yours(c)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.rig("opp-finish", [0.99]); await j.rig("opp-pick", [0])
    await pick(c, "Gift Wrap")
    await j.advance(200)
    await expect.poll(() => c.page.evaluate(() => { const a = (window as W).__neural; return [(a.evKickerRef.current?.textContent || "").trim(), a.evRef.current?.style.opacity] }),
      { message: "the announcer says you go for it" }).toEqual(["You go for", "1"])
  } },
  // The question's clock (game clock) is brought to ~0.3 s from expiry; the runner's own advance(600) expires it, so the cause
  // ("too slow") and the pops are ~0.75-0.9 s into their 1.3 s / 1.1 s wall-clock fades when shot (outcome-on-cards.spec.ts).
  // marker "": the float appears DURING the runner's 600 ms settle (the clock is left 300 ms short of expiry), so no marker
  // can be checked before it; the recipe proves the clock will run out inside that settle instead
  "outcome-floats": { via: "presses", marker: "", run: async (c) => {
    const j = await yours(c)
    await j.openQuestion()
    expect(await j.landQuestion(), "the landing asks a question").not.toBeNull()
    await j.advance(200)
    await c.page.locator("[data-landcard]").evaluate((e) => e.scrollIntoView({ block: "nearest" }))
    await layoutSettled(c)
    const left = await c.page.evaluate(() => { const a = (window as W).__neural, d = a._decision; return d && d.remaining != null && a._landQ && !a._landQ.answered ? d.remaining as number : null })
    expect(left, "the question's clock runs").not.toBeNull()
    if (left! > 350) await j.advance(Math.round(left! - 300))
    const s = await c.page.evaluate(() => { const a = (window as W).__neural; return { left: a._decision?.remaining ?? null, answered: !!a._landQ?.answered } })
    expect(s.answered, "not expired yet").toBe(false)
    expect(s.left, "expires inside the runner's 600 ms").toBeGreaterThan(0)
    expect(s.left).toBeLessThan(550)
  } },
  // The burst's fade is a 1.15 s WALL-clock CSS animation; under reduced motion (a player's own setting, helmet.html) it stands at its
  // hold frame until its GAME-clock timer (1.2 s) takes it, so it is still up after the runner's settle.
  "combo-pop": { via: "presses", run: async (c) => {
    await yours(c); await answerRight(c); await nextPlace(c)
    await c.page.emulateMedia({ reducedMotion: "reduce" })
    await answerRight(c)
    await expect(c.page.locator('.ng-combo-pop[data-combo-pop="2"]')).toBeVisible()
  } },
  "momentum-chip": { via: "presses", run: async (c) => {
    await yours(c); await answerRight(c); await nextPlace(c); await answerRight(c)
    await c.j.advance(1300)   // the burst's own game-clock timer (1.2 s) takes it; the chip stays for the roll
    expect(await c.page.evaluate(() => (window as W).__neural._combo), "momentum x2").toBe(2)
  } },
  // flashFx decays on the GAME clock over 1.1 s; the counter's arrival (where the flash fires) is put ~450 ms into the runner's
  // advance, from the travel pulse's own measured progress (opponent-turn-chain.spec.ts mountCase: Gift Wrap countered to Half Guard).
  "dominance-flash": { via: "presses", run: async (c) => {
    const j = await yours(c)
    const ti = await c.page.evaluate((t) => { const a = (window as W).__neural, oc = (a._optionCards || []).find((o: W) => !o.opt.threat && o.opt.node?.t === t); return oc ? oc.opt.idx : -1 }, "Gift Wrap")
    expect(ti, "Gift Wrap dealt").toBeGreaterThanOrEqual(0)
    await j.rig("resolve", [0.999]); await j.rig("outcome", [0.9, 0.5]); await j.rig("opp-finish", [0.99]); await j.rig("opp-pick", [0.0])
    await pick(c, "Gift Wrap")
    const inFlight = () => c.page.evaluate((ti) => { const a = (window as W).__neural, p = a.pulse; return !a._sweep && !!p && !p.done && p.path[0] === ti && p.t > 0 && !a.flash ? p.t as number : null }, ti)
    // the travel to the move (0.38 s hold + >=0.6 s) + 0.35 s + the 1.08 s sweep, then the counter's travel sets off
    const t1 = await pumpUntil(c, 40, 15_000, inFlight, "the counter's travel, from the move to where it sends him")
    await j.advance(40); const t2 = await inFlight()
    expect(t2, "still in flight, no flash yet").not.toBeNull()
    const left = (1 - t2!) / ((t2! - t1) / 40)   // game ms to the arrival
    console.log(`[screens] dominance-flash ${c.size}: the counter arrives in ${Math.round(left)} ms of game time`)
    if (left > 470) await j.advance(Math.round(left - 450))
  } },
  // The White track's 20 objectives completed exactly as dsl.ts boot does for every other journey; the player's press (Answer for
  // Points) is the beat the patch is minted on. 4.8 s wall-clock life: shot ~1.5 s in.
  "reward-toast": { via: "presses", run: async (c) => {
    const j = await boot(c, "/", { keepTutorial: true })
    await j.land("Mount Top")
    await layoutSettled(c)
    await c.page.evaluate(() => { const a = (window as W).__neural; a.tut = { done: {} }; for (const s of a.TUTORIAL) a.tut.done[s.id] = 1; a._syncWhiteChallengeCompatibility(Date.now()); a.tutHidden = true; a.renderTutorial() })
    await j.openQuestion()
    await expect.poll(async () => { if (await c.page.locator('.ng-challenge-reward[data-reward="patch"]').isVisible()) return true; await j.advance(200); return false },
      { timeout: 20_000, message: "PATCH EARNED shows" }).toBe(true)
  } },
  "white-challenges-card": { via: "internal", run: async (c) => {
    await guest(c, "/", { keepTutorial: true })
    const r = await c.page.evaluate(() => { const a = (window as W).__neural; a.tutHidden = false; const cur = a.tutCurrent(); a.renderTutorial(); return { cur: cur ? cur.id : null, built: document.querySelectorAll(".ng-tut").length } })
    if (!r.built) unreachable(`dead code: neural/build/build.mjs concatenates challenge-feedback.src.js after app.src.jsx, and its Object.assign(Component.prototype, ...) replaces renderTutorial with a remover; called here with White incomplete (step ${r.cur}) and tutHidden false, it built ${r.built} .ng-tut`)
  } },
  "execution-sweep": { via: "presses", run: async (c) => {
    const j = await yours(c)
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.rig("opp-finish", [0.99]); await j.rig("opp-pick", [0])
    await pick(c, "Gift Wrap")
    // travel (0.38 s edge hold + >=0.6 s) + 0.35 s, then the 1.08 s sweep; returned at its start, shot ~0.6 s in (game clock)
    await pumpUntil(c, 50, 10_000, () => c.page.evaluate(() => { const a = (window as W).__neural; return !!a._execution && !!a._sweep }), "the band and needle sweep")
  } },
  "opponent-turn": { via: "presses", run: async (c) => {
    const j = await yours(c)
    // opponent-turn-chain.spec.ts mountCase(0.55, 0.2): Gift Wrap misses and stays; his move lands you in Closed Guard, bottom
    await j.rig("resolve", [0.999]); await j.rig("outcome", [0.55, 0.2]); await j.rig("opp-finish", [0.99]); await j.rig("opp-pick", [0.0])
    await pick(c, "Gift Wrap")
    await pumpUntil(c, 100, 20_000, () => c.page.evaluate(() => { const a = (window as W).__neural; return a.activeMove?.verb === "Defending" && !!a.pulse && !a.pulse.done && !!a._chain && !a._chain.ended }),
      "the opponent goes for his move, the chain open")
    await j.advance(200)   // his legs are capped at 1.0 s each (NG_CHAIN.leg), so +0.6 s is still his travel
    const s = await c.page.evaluate(() => { const a = (window as W).__neural; return { legs: a._lastChain?.legs?.length || 0, text: (a.evTextRef.current?.textContent || "").trim() } })
    expect(s.legs, "the chain's legs drawn (_lastChain)").toBeGreaterThanOrEqual(2)
    expect(s.text).toMatch(/^Opponent goes for /)
  } },
  "free-roam": { via: "presses", run: async (c) => {
    const j = await yours(c)
    await c.page.waitForTimeout(600)   // the surfaces at rest before the point is chosen (esc-leaves-roll.spec.ts)
    if (c.touch) {
      const p = await barePoint(c.page)
      if (!p) throw new Error("no bare point of the map on screen")
      await c.page.touchscreen.tap(p.x, p.y)
    } else await c.page.keyboard.press("Escape")
    await j.advance(100)
    await expect.poll(() => c.page.evaluate(() => { const a = (window as W).__neural; return [!!a._roam, !!a.deckShown, location.pathname] })).toEqual([true, false, "/"])
    await j.advance(2400)   // the pull-back to the whole map (hover-lights.spec.ts `bare`)
  } },
  "lit-set": { via: "url", run: async (c) => {
    const j = await guest(c, "/Principles/Action-and-Reaction")   // 41 techniques referenced (concepts.json)
    await expect.poll(async () => { await j.advance(200); return c.page.evaluate(() => (window as W).__neural._focusIdxSet?.size || 0) },
      { timeout: 20_000, message: "the principle lights its techniques" }).toBeGreaterThan(0)
    await j.advance(3000)   // concepts-surface.spec.ts pumps 4 s after arrival
  } },
  "hover-lights": { via: "presses", run: async (c) => {
    if (c.touch) unreachable("a hover needs a mouse")
    const j = await yours(c)
    await c.page.keyboard.press("Escape")   // hover-lights.spec.ts `bare`: the bare map, where a resting mouse lights
    await j.advance(2500)
    expect(await c.page.evaluate(() => { const a = (window as W).__neural; return [!!a._roam, !!a.deckShown] })).toEqual([true, false])
    await camAtRest(c)
    const t = await restTarget(c.page)
    await c.page.mouse.move(t.x - 20, t.y - 20); await c.page.mouse.move(t.x, t.y); await j.advance(100)
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._lastHoverLit ?? -1), { message: "the frame lights the hovered node" }).toBe(t.idx)
  } },
} satisfies Record<string, Recipe>)
