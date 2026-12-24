/** EVERY SCREEN: recipes for the inventory slice "map-a" (SCREENS1). Helpers and the rules for `via`: ./recipes.ts.
 *
 * The map's own states: the opening, a landing's question card and its answers, a catch, the hand, the film, and the boot's
 * loading and failure screens. Each setup is COPIED from the journey that already reaches the state (named beside it), so a
 * picture here is the state a spec already pins, reached the way that spec reaches it: the same rigs, seeds and payload
 * rules. Every press is a player's: a touch tap (390x631) or a mouse click (1440x900) at a measured centre that
 * `elementFromPoint` resolves to the control (`hit`). Frames move only with `j.advance` (CLAUDE.md 6.4); every gameplay draw
 * that could end an exchange early is rigged (6.3).
 *
 * WHAT THE HARNESS DOES NOT SERVE (6.4): dossier chunks are `{}` unless a recipe routes the real ones (`realContent`), so a
 * film or an authored article only shows where a recipe asks for it; every off-origin request is aborted, so YouTube posters
 * are blank and a real player never loads (the theater's player is a stand-in page that says so, `PLAYER_STAND_IN`).
 */
import { expect, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { beforeNeuralAuthNavigate, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"
import { bootVideoCards, CARD as VIDEO_CARD } from "../fixtures/video-cards"
import { type Ctx, type Recipe, BASE, signedIn } from "./recipes"

type W = any
type J = ReturnType<typeof journey>
const READY = '[data-reader][data-reader-ready="true"]'

// ---- boots and presses ------------------------------------------------------------------------------------------------
/** A guest booted by the journeys' DSL on `path`, with NO pump after it (a landing's `j.land` rigs its start before the
 *  opening's pick at 1.3 s, as every journey does it). */
async function boot(c: Ctx, path = "/", opts: Parameters<J["boot"]>[1] = {}) {
  c.j = journey(c.page)
  await c.j.boot(path, opts)
  return c.j
}
/** The real dossier chunks (the DSL serves `{}`): films, authored articles, defender decks. */
const realContent = async (p: Page) => { await p.route("**/static/neural/content/*.json", (r) => r.continue()) }

/** A player's press at the first visible match's measured centre: refused unless that point is the control or inside it
 *  (an intercepting ancestor or overlay is a failure, CLAUDE.md 6.1/6.3). A tap on touch, a mouse click otherwise. No pump. */
async function hit(c: Ctx, sel: string, what = sel) {
  const at = await c.page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => (e as HTMLElement).getClientRects().length && getComputedStyle(e).visibility !== "hidden") as HTMLElement | undefined
    if (!el) return { ok: false, why: "no visible element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: `its centre (${Math.round(x)},${Math.round(y)}) is off screen`, x, y }
    const top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), why: top ? `<${top.tagName.toLowerCase()} class="${String((top as HTMLElement).className).slice(0, 60)}"> owns that point` : "nothing is there", x, y }
  }, sel)
  if (!at.ok) throw new Error(`${what} is not pressable where it sits: ${at.why}`)
  if (c.touch) await c.page.touchscreen.tap(at.x, at.y)
  else await c.page.mouse.click(at.x, at.y)
}
/** Bring a control in the reader's column into view, as a reader's own scroll does (a programmatic scroll is not a reading
 *  gesture and starts nothing, landcard-deck.spec.ts), then let the reader lay out. */
async function inView(c: Ctx, sel: string, block: ScrollLogicalPosition = "center") {
  await c.page.locator(sel).first().evaluate((e, b) => e.scrollIntoView({ block: b, inline: "nearest", behavior: "instant" }), block)
  if (await c.page.evaluate(() => !!(window as W).__neural?._reader)) await c.j.readerLayoutSettled()
}
/** A reward notice minted by the harness's completed White objectives sits over everything: dismiss it, as a player would. */
async function dismissReward(c: Ctx) {
  if (await c.page.locator("[data-reward-close]").isVisible().catch(() => false)) {
    await hit(c, "[data-reward-close]", "dismiss the earned reward")
    await c.j.advance(300)
  }
}
/** A landing at a named position (the DSL's rigged start), the reader laid out, any reward notice dismissed. */
async function landAt(c: Ctx, position = "Mount Top", opts: Parameters<J["boot"]>[1] = {}) {
  const j = await boot(c, "/", opts)
  await j.land(position)
  await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  await dismissReward(c)
  return j
}
/** Take the landing's question up with "Answer for Points", the player's way (card-fold.spec.ts `takeUp`). A landing that is
 *  already showing its card is taken as it is. */
async function takeUp(c: Ctx) {
  const j = c.j
  await j.landSettled()
  const go = c.page.locator("[data-land-ask-go]")
  if (!(await go.count())) return
  await expect(go).toBeVisible()
  await inView(c, "[data-land-ask-go]")
  await hit(c, "[data-land-ask-go]", "Answer for Points")
  await expect(go).toHaveCount(0)
  await j.readerLayoutSettled()
  await j.tapGuardSettled()
}
/** Press the landing question's option `i` (0-based), brought into the reader's view first. */
async function answer(c: Ctx, i: number, attr = "data-land-mc-opt") {
  const sel = `[${attr}="${i}"]`
  await inView(c, sel)
  await hit(c, sel, `answer ${"ABCD"[i]}`)
}
/** Pump the game clock `step` ms at a time until `ok(read())`, at most `cap` ms of GAME time; names what it waited for. */
async function pumpUntil<T>(c: Ctx, read: () => Promise<T>, ok: (v: T) => boolean, what: string, step = 250, cap = 60_000) {
  let v = await read()
  for (let t = 0; !ok(v); t += step) {
    if (t >= cap) throw new Error(`${what}: not within ${cap / 1000} s of game time (last read ${JSON.stringify(v)})`)
    await c.j.advance(step)
    v = await read()
  }
  return v
}
const truth = (c: Ctx) => c.page.evaluate(() => { const m = (window as W).__neural._mc; return m ? { correct: m.correct as number, n: m.n as number, surface: m.surface as string } : null })

/** CAUGHT, the way defending-landing.spec.ts's `catchLoop` is: Half Guard, bottom, by URL with the real dossiers; the move
 *  "Half Guard to Back Take" pressed with its exchange rigged to fail into the opponent's Loop Choke (resolve .999, outcome 0,
 *  opp-finish 0, opp-sub-pick .75), and the escape drill's draws fixed. The drill question is taken up. */
async function caught(c: Ctx) {
  const j = await boot(c, "/Positions/Half-Guard/Bottom", { beforeNavigate: realContent })
  await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.hydrateAll()
  await c.page.evaluate(() => {
    const a = (window as W).__neural
    a.aiSkill = .13; a.maxMoves = 11   // URL staging drew these before any rig could be queued (catchLoop does the same)
    const rigs: Record<string, number[]> = { resolve: [.999], outcome: [0], "opp-finish": [0], "opp-sub-pick": [.75], "opp-pick": [0], escape: [0],
      "panic-mc-pick": Array(40).fill(.23), "panic-mc-shuffle": Array(40).fill(.61) }
    for (const [tag, values] of Object.entries(rigs)) a.rig(tag, values)
    if (!a._optionCards.find((o: W) => o.opt.node.t === "Half Guard to Back Take" && !o.opt.threat)) throw new Error("the authored move Half Guard to Back Take is not dealt")
  })
  await c.page.locator('[data-tech="Half Guard to Back Take"]').evaluate((el) => el.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" }))
  await j.readerLayoutSettled()
  await hit(c, '[data-tech="Half Guard to Back Take"] .ng-choice-title-button', "Half Guard to Back Take")
  await j.advanceUntil("caught", 20_000, 100)
  await takeUp(c)
  await expect(c.page.locator("[data-panic-mc-opt]").first()).toBeVisible({ timeout: 15_000 })
  await j.advance(17)   // the parked drill clock arms on the frame after the reader publishes (catchLoop, D-351)
  await expect(c.page.locator(".ng-evtoast")).toContainText("Caught")
  return j
}

/** A part's ✕ on the reader's page (hidden-sections.spec.ts): Mount, top, by URL with its real film; the part brought into
 *  view, its ✕ pressed. The message stands five seconds of WALL clock. */
async function closePart(c: Ctx, close: string, body: string) {
  const j = await boot(c, "/Positions/Mount/Top", { beforeNavigate: realContent })
  await j.advance(5000)
  await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await expect(c.page.locator("[data-film-close]"), "premise: Mount, top, has its film").toHaveCount(1, { timeout: 20_000 })
  await j.readerLayoutSettled()
  await dismissReward(c)
  await c.page.evaluate((sel) => {
    const root = document.querySelector("[data-reader]") as HTMLElement, el = document.querySelector(sel) as HTMLElement
    root.scrollTop += el.getBoundingClientRect().top - root.getBoundingClientRect().top - 120
  }, body)
  await j.readerLayoutSettled(); await j.advance(40); await j.readerLayoutSettled()
  await hit(c, close, "the part's ✕")
  await j.readerLayoutSettled()
}

// ---- the video theater ------------------------------------------------------------------------------------------------
const THEATER_PATH = "/Transitions/Knee-Slice-Pass/Attacker"
const FILM = "[data-land-film]:not([data-reference-film])"
/** The provider's API, as video-theater.spec.ts stubs it: it loads on Play, replaces its host with an iframe and reports
 *  ready. The iframe is a stand-in page: the capture loads nothing from YouTube. */
const YT_API = `window.__players=[]; window.YT={Player:function(host,opts){
  const f=document.createElement('iframe'), r={vars:opts.playerVars,play:0,destroy:0};
  window.__players.push(r); f.src='https://www.youtube.com/embed/'+opts.videoId;
  this.getIframe=()=>f; this.playVideo=()=>{r.play++}; this.pauseVideo=()=>{};
  this.destroy=()=>{r.destroy++; f.remove()}; f.onload=()=>opts.events.onReady({target:this});
  host.replaceWith(f);
}}; window.onYouTubeIframeAPIReady();`
const PLAYER_STAND_IN = '<!doctype html><meta charset="utf-8"><title>Player stand-in</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#8b97b0;font:14px/1.5 system-ui,sans-serif;text-align:center">' +
  '<div>YouTube player<br><small>(a stand-in: the screen capture loads no third-party video)</small></div></body>'
async function theaterBoot(c: Ctx, provider: boolean) {
  const j = await boot(c, THEATER_PATH, { beforeNavigate: async (p) => {
    await realContent(p)
    if (provider) {
      await p.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: YT_API }))
      await p.route("https://www.youtube.com/embed/**", (r) => r.fulfill({ contentType: "text/html", body: PLAYER_STAND_IN }))
    }
  } })
  await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await expect(c.page.locator(FILM + " [data-film-play]").first()).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  await dismissReward(c)
  await inView(c, FILM + " [data-film-play]")
  await hit(c, FILM + " [data-film-play]", "the video card's play circle")
  await expect(c.page.locator("dialog.ng-video-theater[open]")).toBeVisible({ timeout: 10_000 })
  return j
}

// ---- Master the game's cloze beside the map (master-cloze.spec.ts's seeded player) -----------------------------------
const CZ_PLACES = ["Mount|Bottom", "Side Control|Bottom", "Closed Guard|Bottom", "Half Guard|Bottom", "Back Control|Top"]
const CZ_SEAT = "Mount|Bottom"

export const recipes: Record<string, Recipe> = {
  // ---- the opening (opening-camera.spec.ts) ----------------------------------------------------------------------------
  "opening-first": { via: "url", expectText: "Starting the roll", run: async (c) => {
    const j = await boot(c, "/")
    // the first roll's pick comes 1.3 s in at the latest (NG_CAM_OPEN_PICK); stop just after it: the kicker up, the map gliding, the board
    // still to come (the runner's settle adds 0.6 s, short of the reveal at pick + 0.8 s)
    await pumpUntil(c, () => c.page.evaluate(() => { const o = (window as W).__neural._camOpen; return !!o && o.pick != null && !o.restart }), (v) => v,
      "the first roll's opening picks its place", 100, 10_000)
    await j.advance(100)
    const k = await c.page.evaluate(() => { const a = (window as W).__neural; return { kicker: a.evcKickerRef.current.textContent, shown: a.evCenterRef.current.style.opacity } })
    expect(k, "the centre says Starting the roll").toEqual({ kicker: "Starting the roll", shown: "1" })
  } },
  "opening-restart": { via: "presses", expectText: "Restarting the roll", run: async (c) => {
    // golden-path.spec.ts's win path: a dealt submission at Mount, top, entered and finished, the exchange rigged to land
    const j = await landAt(c, "Mount Top")
    const sub = await c.page.evaluate(() => {
      const a = (window as W).__neural
      const o = (a._optionCards || []).find((x: W) => !x.opt.threat && x.opt.node?.ty === "submissions")
      return o ? o.opt.node.t as string : null
    })
    if (!sub) throw new Error("no submission dealt at Mount, top")
    await j.rig("resolve", [0.01, 0.01, 0.01]); await j.rig("outcome", [0.01, 0.01, 0.01])
    await j.rig("opp-finish", [0.99, 0.99, 0.99]); await j.rig("escape", [0.99, 0.99])
    await inView(c, `[data-tech="${sub}"]`)
    await hit(c, `[data-tech="${sub}"] .ng-choice-title-button`, "the submission")
    await j.advance(3000)
    await inView(c, `[data-tech="${sub}"]`)
    await hit(c, `[data-tech="${sub}"] .ng-choice-title-button`, "Finish")
    await j.advanceUntil("roll_end", 20_000, 200)
    await dismissReward(c)
    // the verdict, the countdown, then the next roll's restart opening (restart-notice.spec.ts: the new roll at ~7.4 s)
    await pumpUntil(c, async () => { await dismissReward(c); return c.page.evaluate(() => { const o = (window as W).__neural._camOpen; return !!o && !!o.restart && o.pick != null }) }, (v) => v,
      "the next roll starts with the restart's opening", 200, 30_000)
    await j.advance(100)
    expect(await c.page.evaluate(() => (window as W).__neural.evcKickerRef.current.textContent)).toBe("Restarting the roll")
  } },

  // ---- the landing card (landing-card.spec.ts, ask-line.spec.ts, landcard-deck.spec.ts) ---------------------------------
  "land-ask-line": { via: "presses", run: async (c) => { await landAt(c) } },
  "land-question-mc": { via: "presses", run: async (c) => { await landAt(c); await takeUp(c) } },
  "land-question-recall": { via: "presses", run: async (c) => {
    // Settings > Answer mode = Recall, as a stored choice (answer-mode.spec.ts seeds it so: "classic")
    await landAt(c, "Mount Top", { initialState: { v: 2, settings: { mcMode: "classic" }, settingsAt: { mcMode: 5 } } })
    await takeUp(c)
  } },
  "land-answer-correct": { via: "presses", run: async (c) => {
    await landAt(c); await takeUp(c)
    const t = await truth(c); if (!t || t.surface !== "land") throw new Error("no landing question to answer")
    await answer(c, t.correct)
  } },
  "land-answer-wrong": { via: "presses", run: async (c) => {
    await landAt(c); await takeUp(c)
    const t = await truth(c); if (!t || t.surface !== "land") throw new Error("no landing question to answer")
    await answer(c, (t.correct + 1) % t.n)
  } },
  "land-clock-hot": { via: "presses", run: async (c) => {
    const j = await landAt(c); await takeUp(c)
    // the clock drains on the game clock; stop inside its last 3 s with room for the runner's 0.6 s settle
    await pumpUntil(c, () => c.page.evaluate(() => (window as W).__neural._decision?.remaining ?? -1), (v) => v >= 0 && v < 2600,
      "the question clock reaches its last 2.6 s", 250, 30_000)
    const left = await c.page.evaluate(() => (window as W).__neural._decision?.remaining)
    expect(left, "still running").toBeGreaterThan(1500)
  } },
  "land-expired": { via: "presses", run: async (c) => {
    const j = await landAt(c); await takeUp(c)
    await pumpUntil(c, () => j.sawBeat("land_q_expired"), (v) => v, "the question clock runs out", 500, 30_000)
  } },
  "land-paging": { via: "presses", marker: ".ng-landnav[data-land-nav] [data-land-prev]:not([hidden])", run: async (c) => {
    const j = await landAt(c); await takeUp(c)
    await inView(c, "[data-land-next]")
    await hit(c, "[data-land-next]", "the next card's chevron")
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._landPage)).toBe(1)
    await j.readerLayoutSettled()
  } },
  "land-deck-complete": { via: "presses", marker: ".ng-evtoast", expectText: "Deck complete", run: async (c) => {
    const j = await landAt(c); await takeUp(c)
    const total = await c.page.evaluate(() => { const a = (window as W).__neural; return a._landDeckCards(a._landQ.key).length as number })
    for (let i = 0; i < total; i++) {
      const t = await truth(c); if (!t) throw new Error(`card ${i + 1} of ${total} asks nothing`)
      await answer(c, t.correct)
      if (i < total - 1) {
        await inView(c, "[data-land-next]")
        await hit(c, "[data-land-next]", "the next card's chevron")
        await expect.poll(() => c.page.evaluate(() => (window as W).__neural._landPage)).toBe(i + 1)
        await j.readerLayoutSettled(); await j.tapGuardSettled()
      }
    }
    await expect.poll(() => j.sawBeat("land_deck_completed")).toBe(true)
  } },
  "land-card-only": { via: "presses", marker: ".ng-landcard[data-landcard]:not(:has([data-land-q]))", run: async (c) => {
    // Settings > Rolling > During a roll, each place shows = The card only (landQuestions off, the card on)
    await landAt(c, "Mount Top", { initialState: { v: 2, settings: { landQuestions: false }, settingsAt: { landQuestions: 5 } } })
    await expect(c.page.locator("[data-land-q]")).toHaveCount(0)
  } },
  "land-card-hidden-notice": { via: "presses", run: async (c) => { await closePart(c, "[data-land-close]", ".ng-landcard") } },
  "land-attempt": { via: "url", run: async (c) => {
    // landcard-modes.spec.ts: a technique's own address stages its exchange on the performing side
    const j = await boot(c, "/Transitions/Side-Control-to-Mount")
    await j.advance(6000)
    for (let i = 0; i < 4; i++) { await c.page.evaluate(() => document.body.getBoundingClientRect().top); await j.advance(400) }
    await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
    await j.readerLayoutSettled(); await dismissReward(c)
    await takeUp(c)
  } },
  "land-defense-calm": { via: "url", marker: '[data-landcard="defense"]', run: async (c) => {
    // defending-landing.spec.ts `calm`: the defender's own page, nothing caught
    const j = await boot(c, "/Submissions/Loop-Choke/from-Half-Guard/Defender", { beforeNavigate: realContent })
    await expect(c.page.locator("[data-land-q]")).toBeVisible({ timeout: 20_000 })
    await expect(c.page.locator(READY)).toBeVisible()
    await j.readerLayoutSettled(); await dismissReward(c)
    const s = await c.page.evaluate(() => { const a = (window as W).__neural; return { pressure: !!a._defensePressure, vignette: !!a._vignetteEl } })
    expect(s, "calm: no pressure, no vignette").toEqual({ pressure: false, vignette: false })
  } },

  // ---- a catch (defending-landing.spec.ts `catchLoop`) --------------------------------------------------------------------
  "caught-live-drill": { via: "presses", marker: '[data-landcard="defense"] [data-panic-mc-opt]', run: async (c) => { await caught(c) } },
  "caught-drill-answered": { via: "presses", run: async (c) => {
    await caught(c)
    // a WRONG pick: its reveal stays (a right one deals the next card at once, and the answered face is gone)
    const t = await truth(c); if (!t) throw new Error("the drill asks nothing")
    await answer(c, (t.correct + 1) % t.n, "data-panic-mc-opt")
  } },
  "caught-drill-expired": { via: "presses", marker: '[data-panic-mc-opt][data-mc-result="correct"][aria-disabled="true"]', run: async (c) => {
    const j = await caught(c)
    await pumpUntil(c, () => c.page.locator('[data-panic-mc-opt][data-mc-result="correct"][aria-disabled="true"]').count(), (v) => v > 0,
      "the drill's clock runs out", 500, 30_000)
  } },
  "danger-vignette": { via: "presses", run: async (c) => { await caught(c) } },
  // the inventory's marker names the wrap in prose; the attribute itself is the state (reader.src.js `layoutNow`)
  "phone-catch-layout": { via: "presses", marker: "[data-phone-catch]", run: async (c) => { await caught(c) } },
  "hand-escape-tray": { via: "url", run: async (c) => {
    // submission-choices.spec.ts: the defender's own page deals the escapes from the submission you are in
    const j = await boot(c, "/Submissions/Triangle-Choke/from-Triangle-Control/Defender")
    await j.advance(4000)
    await expect(c.page.locator('[data-choice-group="you"]')).toContainText("Posture up", { timeout: 20_000 })
    // the escapes' win chances come from a worker on the WALL clock: wait until no card still says pending
    await expect.poll(() => c.page.locator('[data-choice-group="you"] .ng-choice-card[data-choice-action="escape"] [data-choice-value][data-status="pending"]').count(),
      { timeout: 45_000, message: "the escapes' win chances land" }).toBe(0)
    await j.readerLayoutSettled(); await dismissReward(c)
  } },

  // ---- the hand -----------------------------------------------------------------------------------------------------------
  "hand-your-moves": { via: "presses", run: async (c) => { await landAt(c) } },
  "hand-threats": { via: "url", run: async (c) => {
    // submission-choices.spec.ts: in a triangle the opponent's two threats are its escapes, each with your win chance
    const j = await boot(c, "/Submissions/Triangle-Choke/from-Triangle-Control/Attacker")
    await j.advance(4000)
    await expect(c.page.locator('[data-choice-group="opponent"] [data-opponent-threat]').first()).toBeVisible({ timeout: 20_000 })
    // the win chances come from a worker on the WALL clock (submission-choices.spec.ts polls them for up to 45 s)
    await expect.poll(() => c.page.locator('[data-choice-group="opponent"] [data-threat-win]').allTextContents(),
      { timeout: 45_000, message: "the threats' win chances land" }).toEqual([expect.stringMatching(/^\d+$/), expect.stringMatching(/^\d+$/)])
    await j.readerLayoutSettled(); await dismissReward(c)
    await inView(c, '[data-choice-group="opponent"]')
  } },
  "hand-value-status": { via: "presses", marker: "[data-choice-value-status]", run: async (c) => { await landAt(c) } },
  "hand-hidden-moves": { via: "presses", marker: ".ng-choice-card[data-hide]", run: async (c) => {
    // Settings > Rolling > Hide moves until I look = On (hidden-moves.spec.ts seeds it so)
    await landAt(c, "Mount Top", { initialState: { v: 2, settings: { hideMoves: true }, settingsAt: { hideMoves: 1 } } })
  } },
  "hand-hidden-ask": { via: "presses", run: async (c) => {
    const j = await landAt(c, "Mount Top", { initialState: { v: 2, settings: { hideMoves: true }, settingsAt: { hideMoves: 1 } } })
    await expect.poll(() => c.page.evaluate(() => ((window as W).__neural._optionCards || []).filter((o: W) => !o.opt.threat).length)).toBeGreaterThan(1)
    // the hand can re-sort once when its win chances land (a worker, wall clock): let them land before pointing (6.3, nth())
    await expect.poll(() => c.page.locator('[data-choice-group="you"] [data-choice-value][data-status="pending"]').count(),
      { timeout: 45_000, message: "the hand's win chances land" }).toBe(0)
    await j.advance(100)
    // hidden-moves.spec.ts `pointOn`: a face-down card's title row; a hover turns it up (mouse), the first tap does (touch)
    const p = await c.page.evaluate(() => {
      const card = [...document.querySelectorAll(".ng-choice-card[data-hide]:not([data-opponent-threat])")]
        .find((e) => !e.hasAttribute("data-revealed") && (e as HTMLElement).getClientRects().length) as HTMLElement | undefined
      if (!card) return null
      card.scrollIntoView({ inline: "nearest", block: "nearest" })
      const r = card.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 22, top = document.elementFromPoint(x, y)
      return { x, y, ok: !!top && card.contains(top) }
    })
    if (!p || !p.ok) throw new Error("no face-down card's title row is reachable")
    await j.readerLayoutSettled()
    if (c.touch) await c.page.touchscreen.tap(p.x, p.y)
    else await c.page.mouse.move(p.x, p.y)
    await expect(c.page.locator(".ng-choice-card[data-asking] [data-choice-grade]").first()).toBeVisible()
  } },
  "hand-executing": { via: "presses", run: async (c) => {
    const j = await landAt(c)
    // a dealt own move, its exchange rigged to land (the opponent cannot finish meanwhile)
    const t = await c.page.evaluate(() => { const a = (window as W).__neural; const o = (a._optionCards || []).find((x: W) => !x.opt.threat && x.opt.node?.ty === "transitions"); return o ? o.opt.node.t as string : null })
    if (!t) throw new Error("no transition dealt at Mount, top")
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01]); await j.rig("opp-finish", [0.99, 0.99])
    await inView(c, `[data-tech="${t}"]`)
    await hit(c, `[data-tech="${t}"] .ng-choice-title-button`, t)
    await j.advance(100)   // the stand-in reads "Executing…" through the 1.08 s sweep; the runner's settle stays inside it
  } },
  "hand-loading-submission": { via: "fault", marker: '[role="status"]:has-text("Loading submission choices")', run: async (c) => {
    // submission-choices.spec.ts: the submission's choices file held (a slow connection), the hand waits for it
    const j = await boot(c, "/Submissions/Triangle-Choke/from-Triangle-Control/Defender", { payloads: { "**/submission-details/*.json": { never: true } } })
    await j.advance(4000)
    await expect(c.page.locator('[data-choice-group]')).toHaveCount(0)
  } },
  "hand-closed-notice": { via: "presses", marker: '[data-hidesec-notice="hand"]', run: async (c) => { await closePart(c, "[data-hand-close]", ".ng-optionrow") } },
  "hand-cloze-face-down": { via: "presses", run: async (c) => {
    // master-cloze.spec.ts (1440): a player who owes six moves at each of five places, the roll standing at Mount, bottom;
    // Master the game opened from the drawer and the place's cloze opened from its row: the map's hand goes face down
    const page = c.page
    await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, 20774)
    c.j = journey(page, { answerMode: "classic" })
    const j = c.j
    await j.boot("/", { initialState: { v: 2, explored: CZ_PLACES } })
    await expect.poll(() => page.evaluate(() => {
      const a = (window as W).__neural
      return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
    }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
    await j.advance(12000)
    await page.evaluate(({ places, at }: W) => {
      const a = (window as W).__neural, d = a._epochDay()
      a.moves = a.moves || {}
      for (const k of places) {
        const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
        const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
        dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, 7, d - 8 - n, 1, 7, 7] })
      }
      a._movesRev = (a._movesRev || 0) + 1
      a._saveProgress(); a._flushSave()
      a.rollFromPosition(a.nodeForKey(at), true, at.endsWith("|Bottom") ? "bottom" : "top")
    }, { places: CZ_PLACES, at: CZ_SEAT })
    for (let i = 0; i < 16; i++) { await j.advance(1000); if (await page.evaluate(() => ((window as W).__neural.optionIdxs || []).length > 0)) break }
    await j.advance(2500)
    await dismissReward(c)
    await hit(c, ".ng-logo", "the drawer icon")
    await inView(c, '[data-explore-stats] [data-b="due"]')
    await hit(c, '[data-explore-stats] [data-b="due"]', "Master the game")
    await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000, message: "the plan lands" }).toBe("worth")
    await j.masterList()
    await expect(page.locator(`[data-master-row="${CZ_SEAT}"]`).first()).toBeVisible({ timeout: 30_000 })
    await page.locator(`[data-master-row="${CZ_SEAT}"]`).first().scrollIntoViewIfNeeded()
    await hit(c, `[data-master-row="${CZ_SEAT}"]`, "the place's row")
    await expect(page.locator(`[data-cloze="${CZ_SEAT}"]`), "its cloze is open").toBeVisible()
    await j.advance(600)
  } },

  // ---- the film -----------------------------------------------------------------------------------------------------------
  "film-card": { via: "url", run: async (c) => {
    const j = await boot(c, "/Positions/Mount/Top", { beforeNavigate: realContent })
    await j.advance(5000)
    await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
    await expect(c.page.locator(".ng-landfilm .ng-clip").first()).toBeVisible({ timeout: 20_000 })
    await j.readerLayoutSettled(); await dismissReward(c)
    await inView(c, ".ng-landfilm[data-land-film]", "start")
  } },
  "film-none": { via: "url", run: async (c) => {
    // defending-landing.spec.ts: the curated empty defender of Kuzure Kesa Gatame to Kesa Gatame has no clip
    const j = await boot(c, "/Transitions/Kuzure-Kesa-Gatame-to-Kesa-Gatame/Defender", { beforeNavigate: realContent })
    await j.advance(4000)
    await expect(c.page.locator(READY)).toBeVisible({ timeout: 20_000 })
    await expect(c.page.locator(".ng-landfilm .ng-film-none [data-film-suggest]")).toBeVisible({ timeout: 20_000 })
    await j.readerLayoutSettled(); await dismissReward(c)
    await inView(c, ".ng-film-none")
  } },
  "film-closed-notice": { via: "presses", marker: '[data-hidesec-notice="videos"]', run: async (c) => { await closePart(c, "[data-film-close]", "[data-land-media-slot]") } },
  "film-theater": { via: "presses", run: async (c) => {
    await theaterBoot(c, true)
    await expect(c.page.locator("dialog.ng-video-theater iframe")).toBeVisible({ timeout: 10_000 })
  } },
  "film-theater-failed": { via: "fault", marker: 'dialog.ng-video-theater[open] a[href^="https://www.youtube.com/watch"]', run: async (c) => {
    // the provider's script never loads (the harness aborts every off-origin request, as a content blocker does)
    await theaterBoot(c, false)
    await expect(c.page.locator("dialog.ng-video-theater a[href^=\"https://www.youtube.com/watch\"]")).toBeVisible({ timeout: 15_000 })
  } },
  "choice-watch": { via: "presses", run: async (c) => {
    // video-cards fixture: Consolidate Mount's own approved clip; its card's play circle opens the theater (player stubbed)
    c.j = await bootVideoCards(c.page, "approved")
    await c.j.readerLayoutSettled(); await dismissReward(c)
    await inView(c, `${VIDEO_CARD} [data-choice-watch]`)
    await hit(c, `${VIDEO_CARD} [data-choice-watch]`, "the move's play circle")
    await expect(c.page.locator("dialog.ng-video-theater[open]")).toBeVisible({ timeout: 10_000 })
  } },

  // ---- loading and errors -------------------------------------------------------------------------------------------------
  "boot-loading": { via: "fault", marker: 'div[role="status"][aria-live="polite"]:has-text("Loading the graph")', run: async (c) => {
    // the graph file held for good (a stalled connection): the loader stays up; no frame pump, there is nothing to advance
    c.j = journey(c.page)
    await c.j.boot("/", { unready: true, payloads: { "graph-data.json": { never: true } } })
    c.j = null as unknown as J
  } },
  "boot-failed-static-page": { via: "fault", marker: 'html[data-variant="legacy"] article', run: async (c) => {
    // the graph file refused on every one of the app's five tries (400 ms apart, wall clock): the app removes itself
    await c.page.route(/^(?!https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/, (r) => r.abort())
    await c.page.route("**/graph-data.json", (r) => r.abort())
    await c.page.goto(BASE + "/Positions/Mount", { waitUntil: "load" })
    await expect(c.page.locator('html[data-variant="legacy"]')).toHaveCount(1, { timeout: 20_000 })
    await expect(c.page.locator("#neural-root")).toHaveCount(0)
  } },
  "progress-hold": { via: "fault", run: async (c) => {
    // auth-owner.spec.ts: a device holding a stored session whose identity read fails on the next load
    c.j = journey(c.page)
    await c.j.boot("/", { beforeNavigate: beforeNeuralAuthNavigate })
    await waitNeuralAuthOwner(c.page, null)
    await c.page.evaluate(() => {
      const w = window as W, a = w.__neural
      a.setPaused(true); a.clearTimers(); a._flushSave()
      localStorage.setItem("sb-auth-owner-fixture-auth-token", JSON.stringify({ access_token: "stale-synthetic-token" }))
      w.__authOwnerFixture.failSessions(true)
      sessionStorage.setItem("__ng_keep", "1")
    })
    await c.page.reload({ waitUntil: "domcontentloaded" })
    await expect(c.page.locator("#neural-progress-recovery")).toContainText("Your saved progress needs attention", { timeout: 30_000 })
  } },
  "local-only-banner": { via: "fault", run: async (c) => {
    // auth-owner.spec.ts: the auth fixture's player signed in on this device, then a load with the sign-in SDK unreachable
    const j = await signedIn(c, "/")
    await c.page.evaluate(() => {
      const w = window as W, a = w.__neural
      w.__authOwnerFixture.blockSdk()
      a.setPaused(true); a.clearTimers(); a._flushSave()
      sessionStorage.setItem("__ng_keep", "1")
    })
    await c.page.reload({ waitUntil: "domcontentloaded" })
    await expect.poll(() => c.page.evaluate(() => { const a = (window as W).__neural; return !!a && !!a._progressLoaded && !!a._progressLocalOnly && !!a.nodes?.length }),
      { timeout: 30_000, message: "the app plays this device's copy of the account" }).toBe(true)
    await expect(c.page.locator("[data-local-only]")).toContainText("Can’t reach your account")
    for (let i = 0; i < 16; i++) { await j.advance(500); if (await c.page.evaluate(() => ((window as W).__neural.optionIdxs || []).length > 0)) break }
    await dismissReward(c)
  } },
  "category-hub-arrival": { via: "url", marker: '.ng-drill [data-explore-section="Positions"][aria-expanded="true"]', run: async (c) => {
    const j = await boot(c, "/Positions")
    await j.advance(1500)
  } },
}
