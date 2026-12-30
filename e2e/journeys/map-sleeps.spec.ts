import { expect, test, type Page } from "@playwright/test"
import { pressStart } from "../front-page"

/**
 * THE MAP SLEEPS WHEN IT IS STILL (SLEEP1, v1.388.0). The owner, 7 Dec: "when nothing is moving yeah, the map should stop
 * redrawing itself". Until v1.387 the app drew the whole map on every animation frame for as long as the page was open; on a
 * phone profile (CPU 4x) a frame is 0.1 to 0.4 s, so the page was always busy and a tap at rest waited for the frame in
 * progress. The loop now sleeps when nothing needs a frame and wakes on anything that does (`startLoop`, `requestFrame`,
 * `_live`, `_before` in neural/src/app.src.jsx; its header is THE INVENTORY).
 *
 * HOW THESE RUN: IN PRODUCTION MODE, and how it is entered. Test mode is `window.__NEURAL_TEST__`, which the DSL's
 * `journey(page).boot` sets before the app loads (e2e/dsl.ts) and the app reads through `isTest()`: there no loop runs at all
 * (the pump, `advance()`, draws on demand), `_fr` stays null, and every sleep path, the camera's arrival hold included, is off.
 * So every other journey is untouched by this change, AND BLIND TO IT: the reader of PR #518 found the hold freezing the
 * drawer's slide (H1) and the opening's zoom (H2) while every journey that frames the pane or the opening ran green in test
 * mode. This file never calls the DSL's boot: its own `boot()` is a plain `page.goto("/")`, so `startLoop` runs the rAF loop
 * and sets `_fr`, the first roll's draws pinned through the production pre-boot rig (`__NEURAL_RIG`, as
 * payload-first-hand.spec.ts), the network hermetic, and time REAL. The debug counter is `__neural._fr` ({ drawn, slept,
 * woke: { why: n }, why }); `_zz` is set exactly while the loop sleeps. A new claim about the loop, the camera's arrival or
 * anything production-only belongs here (or in tests/camera_rest.test.mjs, which drives `_camStep` with `_fr` set).
 *
 * THE CLAIMS, each red under the mutant named (a mutant of the app removing the one thing the claim is about), and WHERE it
 * goes red, as measured on 8 Dec (scratch/shared/sleep/mutants.py, every mutant's own run):
 *  1. ASLEEP AT REST, AND THE SLEEPING MAP IS THE MAP: after the boot no frame is drawn for 5 s of real time (`LONG_MS`; 1.5 s
 *     until v1.416.1, below), and a frame
 *     forced then is, pixel for pixel, the canvas that was left. A mover that forgot to say it moves would differ there: the
 *     general gate for every animation the inventory might have missed, here on the boot's own board. Its window, and the first
 *     of "due", `_again` and 13, opens once the page's own hand has settled (`handSettles`, 14's premise; 9 Dec 2026): nothing
 *     else in them waits for it. The stock claim was green 20 of 20 at --workers=1 on 6b1d4214c's build and every window of the
 *     stock file opened on a settled hand (probed), so it is a premise for a slower machine; with it 20 of 20. A mover that wakes
 *     the map more than once a second (M14's 23 wakes in 1.5 s) now goes red at that premise, not at the window (not re-run).
 *     The premise is bounded (LEGEND1): the quiet second must end within 3 s of the hand first settling, so a mover the hand
 *     starts cannot run on for most of the 20 s and still pass (1.0 to 2.3 s measured, loaded and unloaded).
 *       M0   `_frameFn` never sleeps                                          red at the boot's wait for sleep
 *       M13  the pulses on the wall clock (they move between the slept frame and the forced one)
 *                                                                             red at "the sleeping map is the map"
 *       M14  a write of the value already there counts as a change (the reader's layout pass rewrites its parts' attributes
 *            from its own frame)                                              red at "a frame was drawn at rest" (23 dom wakes)
 *     THE LONG WINDOW (WINBAR-F, v1.416.1; the independent reader of PR #576, finding 2). A window opens only where the map has no
 *     deadline of its own inside it (`restsFor`), so a map that wakes itself for ever on a deadline longer than the window was never
 *     seen (2 s, against windows of 1 and 1.5 s). This one is 5 s, so a waker of ANY period up to 5 s is
 *     red here, whichever way it wakes: by its own deadline, at the window's opening; by a plain timer, inside the window.
 *       MSELF2   a deadline 2 s on, asked for by every frame          red at "no wake of its own inside the next 5000 ms"
 *       MSELF45  a plain timer that asks for a frame every 4.5 s      red at "a frame was drawn at rest" (rows map-sleeps-self-*)
 *     (Against the 1.5 s window MSELF2 passed unseen; MSELF45 was red there only when its phase fell inside, about one run in three.)
 *  2. A WAKE FOR EACH WAKER (`wakesBy`): the act, outside any frame; then a frame is drawn; the waker the counter names is the
 *     one under test; and what the act changed is on the canvas. Where the act ALSO wakes the map another way in this harness
 *     (a beat, a DOM change), the picture arrives anyway and the kill is the COUNTER's: those are marked, so nobody reads them
 *     as proved by what a player sees.
 *       input      a pointer resting on an orb is named                       M1   red at the counter (a beat woke it too)
 *       resize     a resized canvas is drawn again (blank until then)         M2   red at the counter (so did a DOM change)
 *       shown      the page shown again draws                                 M3   red: no frame is drawn
 *       dom        a DOM change outside the app draws                         M4   red: no frame is drawn
 *       timer      a step on the app's own timer (`after`) is drawn           M5   red: no frame is drawn
 *       beat       a gameplay beat (`fx`) from outside a frame is drawn       M6   red: no frame is drawn
 *       flare      a node lit from outside a frame blooms                     M7   red: no frame is drawn
 *       setting    a setting written is drawn                                 M8   red: no frame is drawn
 *       knowledge  knowledge published (the gold outlines) is drawn           M9   red at the counter (a DOM change woke it too)
 *       due        the hover label goes 0.5 s after the pointer stopped, on a map asleep with it up (FLAKY2: its test's own
 *                  header)                                                    M10h red: the name stays; M10 red: the name stays
 *                  a dealt move's name that had to go is back 0.5 s later (its test's own header)   row map-sleeps-names-no-return
 *       camera     a flight started from a timer (`frameNodes`) is flown      M15  red: no frame is drawn
 *  3. A PULSE TRAVELS TO ITS END, NEVER FROZEN MID-FLIGHT: one leg sent from a plain timer (so only `startTravel`'s own
 *     wake sets it off), the camera held, nothing else moving; sampled every 10 ms, a pulse in flight on a sleeping map is
 *     frozen where it was drawn.
 *       M11  no `_live("travel")`                         red at "a pulse in flight on a sleeping map", 3 runs of 3
 *       M17  no wake in `startTravel`                     red at "a pulse in flight on a sleeping map", 3 runs of 3
 *     A MOVE PLAYED runs to its end under the same sampler, then the map sleeps and the slept map is the map. It is NOT
 *     M11's gate: in a real move the cards' transitions, the flares and the camera's follow cover most of the flight, and
 *     it caught M11 in 2 mutant runs of 5 (the rest flew covered, or froze and were revived by the next wake).
 *  4. A LIT NODE FADES OVER ITS 3.2 S, AWAKE THROUGH IT.   M12 no `_live("flare")`: red at "awake while the light fades"
 *  5. THE CAMERA ARRIVES: after its last visible move (0.05 px) the map sleeps within 90 frames, and the slept frame is the
 *     map; the springs alone approach for ever (~6 s here, ~25 s on a phone at a quarter speed). Measured 44 to 67 frames:
 *     the flight hands its last step's speed to the tracking spring, which carries the camera ~1.2 px past the target and
 *     back over ~1.2 s, as dev does (the arrival counts the camera's own step, H2, so it no longer stops dead the frame a
 *     flight ends at 0.33 px a frame), and the return crosses 0.05 px a frame or stays just under it.
 *     THE BOUND ASSUMES 60 FPS, as headless Chromium draws here: the springs run on time, so the same tail (0.7 to
 *     1.1 s) is twice the frames at 120 fps (the reader of PR #518 measured 125 there). On a faster display the claim
 *     is the same seconds.
 *       M16  NG_CAM_REST_PX = 0                     red at the boot's wait for sleep (the boot's own flight never arrives)
 *       M16b NG_CAM_REST_PX = 1e-6                  red at the bound: 171 frames (168 of them the camera's own)
 *  6. THE OPENING'S ZOOM IS FLOWN on every frame of it, sampled from the first frame drawn (H2: a directed pose hands a target
 *     equal to itself, so "at its target" read as arrived from frame 2, held 1.3 s, then cut 1.9x).
 *       R2   the arrival measure without the camera's own step          red: 70 frames before the pick held still
 *  7. THE DRAWER OPENED AT REST SLIDES THE MAP over its ease, by half its width, and back when it closes (H1: the hold
 *     returned before the display write, and the pane's inset reaches the screen only there).
 *       R1   the hold returns before the display write                  red: the map did not slide (720 to 720)
 *  8. A WAKER RUN BY EVERY FRAME DOES NOT KEEP A STILL MAP AWAKE (`_again`; a wrap of no size calls `resize()` every frame).
 *       MA   `_lv || _again || ++_calm` (the waker skips the count)      red at the wait for sleep
 *  9. context    a canvas whose context comes back is drawn             MC   red: no frame is drawn
 * 10. THE HOVER LOOK ENDS 0.7 S AFTER THE POINTER LEAVES THE WINDOW, on a map asleep when it left (`pointerout` wakes it).
 *       MP   `pointerout` not an input waker                            red: the look outlives 3 s
 * READER & CHROME (v1.395.0, PR #513): the branch's movers, audited against THE INVENTORY (its `legend` line). Measured 8 Dec,
 * each mutant built alone from source and run against its own claim, the bundle rebuilt clean after (cmp, 42 files):
 * 11. THE LEGEND'S KEY GOES AT ITS 3 S, ON A MAP ASLEEP WHEN THEY END (UXLAB #9/#35, M3). On the first map it is on screen from
 *     the boot's first frames and gone at its 3 s (`_legendAt`). (The Win/Lose bar beside it, read here as not put away with it,
 *     is retired since WINBAR3, v1.415.0: that claim and its mutant MBAR went with it.) No boot measured sleeps inside the 3 s
 *     ("/" sleeps at 6.8 s, an article at 3.7 s with the key already away, a legal page not at all), so on the bare map (Esc,
 *     free roam) its first frame is taken again, the map sleeps, and the key goes at its 3 s on its own deadline (`due`).
 *       MK   the 3 s as the bare subtraction (no `_within`)             red at "the key is gone 3 s after its first frame, on a map
 *                                                                      asleep when they end" (a harness row since WINBAR3,
 *                                                                      map-sleeps-mk-key-no-deadline: re-run on v1.415.0, the same)
 * 12. A PRESS ON THE BARE MAP BESIDE THE OPEN DRAWER CLOSES IT (UXLAB #25, U259 a; on dev a map press never closed it on a
 *     computer), the map sliding back by half the drawer with no frame jumping, and the roll goes on (M2: only the drawer).
 *       MPANE `updateUiShift` without `_live("pane")`                    red at "the map slid back by half the drawer" (12 of 150 px)
 *       MC   the router's close dropped (no `setDeckOpen(false, 1)`)    red at "the press closed the drawer"
 * 13. AN ARTICLE AND ITS INDEX ON SCREEN, THE MAP SLEEPS: at 1440x900; at 1440x520, the rows overflowing the band and its foot
 *     fading ("b"); and scrolled by a wheel over it ("tb"). The reader's layout runs from the map's frames, so a write of its
 *     that changes something every time keeps the map awake for ever (M14's gate).
 *       M14  every attribute record counts (dev's filter gone)          red at "a frame was drawn at rest" (dom 14), at 1440x900
 *       MB   the band's max-height half a pixel off every other layout  red at "a frame was drawn at rest" (dom 15), at 1440x900
 *       MF   `indexFade` without its change guard (removed, then set)   red at "a frame was drawn at rest" (dom 11), at 1440x520: the
 *            set's record has no old value, so dev's filter counts it; the guard, not the filter, holds the fade at rest
 *     RE-RUN ON v1.415.0 (WINBAR3: the windows open on `restsFor` where they waited for the bar's fade), as harness rows now
 *     (map-sleeps-m14-every-record in neural_app_mutants.mjs; map-sleeps-mb-band-wobble and map-sleeps-mf-fade-unguarded in
 *     article_sections_mutants.mjs): MF red at the window, "a frame was drawn at rest" (dom 6 inside it). M14 and MB red one step
 *     earlier, at "premise: the page's hand settles, the map asleep through a quiet second": since this test's first window waits for
 *     the hand (14's premise, 9 Dec), a map those two keep awake never reaches the window, on dev's spec as on this one. The test is
 *     red under all three; only MF is red at the window.
 * 14. A SECTION THAT ARRIVES LATE (v1.395.0: PR #519's Related principles, dev v1.393.0, merged here): the concepts index held
 *     until the map has slept with Hip Bump Sweep's article up, then let through; the section and its index row land (one
 *     `layoutNow`, the held line's one scroll), the map sleeps again, stays asleep, and the slept map is the map. NO MUTANT OF
 *     ITS OWN: the landing adds no writer of its own to the reader's layout (its card and row are laid out by the passes 13 gates,
 *     red there under M14, MB and MF; its scroll is one assignment), so a removal that keeps the map awake only here was not
 *     found; it is the regression gate for the late path in production mode. Green at --workers=1 on the merged tree (8 Dec 2026).
 *     Its first window waits for the page's own hand to settle (its win chances, its films' thumbnails: each a DOM change that
 *     wakes the map), which `boot`'s first sleep does not: without that wait red 20 of 20 at --workers=1 (9 Dec 2026, at that
 *     window, dom 2 to 4); with it 20 of 20, twice, in two sessions. MWAKE (the landing leaves a waker running, a probe, built
 *     alone after a green control) red at the window after the release (dom 20).
 * 15. THE HOVER'S PULSE (HOVER3, v1.399.0) IS A WAKER BY NAME, `hoverpulse`: a mouse resting on a move of the page's position
 *     (Mount's page) sends a dash every 2.6 s, THREE PER REST (HOVER6), then its way is drawn still and the map sleeps with the
 *     mouse on the node; each travels its whole way on frames of its own, the map ASLEEP between two and woken for the next by
 *     the pulse's own timer (`_due(t, "hoverpulse")`); once the mouse leaves, or the window loses focus, no pulse wakes it.
 *     Under reduced motion the way is drawn still, and the map sleeps with it lit. Mutants (scratch/practice-ux/hover3,
 *     mutate3.py W1 to W6, each its own run): see the test's header.
 * 16. THE ROLL'S PULSE (U272 b, v1.403.0) RIDES THE SAME WAKER: over a running roll a mouse resting on a dealt move is sent
 *     three pulses from where you stand, nothing lit; once spent nothing is left drawn and the map sleeps with the mouse on
 *     the move; once it leaves, no pulse wakes it ("rollpulse: ...").
 * WHAT IT DOES NOT SEE: the deferred bundle landing ("runtime"), the map's paint ("paint"), a re-ingest ("data") and a web
 * font landing ("font") have no journey of their own (each is a one-line wake at its seam, and each also changes the DOM or
 * comes with a beat); a CSS transition's window ("css", 0.6 s) is UNGUARDED here. A paused board's
 * frozen lift (M1 of the reader) and the hover look across a deploy (M3) are pinned without a browser:
 * tests/camera_rest.test.mjs and tests/hover_look.test.mjs. Test mode, where every other journey runs, has no loop: the
 * frame comparison of dev's build and this one there is scratch evidence in the PR body, not a gate.
 */

const RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] }

async function boot(page: Page, opts: { opening?: boolean; path?: string; legend?: boolean; held?: () => Promise<unknown> } = {}) {
  await page.addInitScript((rig) => { (window as any).__NEURAL_RIG = rig }, RIG)
  // THE LEGEND'S KEY ON THE FIRST MAP (header, 11): the first time it is seen on screen (on the map alone, not gone, its fade in
  // past half), and the first time it is gone, on the wall clock (`now`'s while the map sleeps), every 10 ms by a plain timer
  if (opts.legend) await page.addInitScript(() => {
    const w = window as any, S = (w.__keyS = { at: null as number | null, shown: null as number | null, gone: null as number | null })
    const look = () => {
      const a = w.__neural, k = a && a.legendRef && a.legendRef.current, t = performance.now() / 1000
      if (k && a._legendAt) {
        S.at = a._legendAt
        if (S.shown == null && !k.hasAttribute("data-away") && !k.hasAttribute("data-gone") && +getComputedStyle(k).opacity > 0.5) S.shown = t
        if (S.gone == null && k.hasAttribute("data-gone")) S.gone = t
      }
      if (S.gone == null) setTimeout(look, 10)
    }
    look()
  })
  // THE OPENING, frame by frame from the first: one sample per frame the app DREW (`_fr.drawn` moved), taken by a frame
  // callback asked for before the app's, so it reads what the previous frame left. It stops once the map first sleeps.
  if (opts.opening) await page.addInitScript(() => {
    const S: any[] = ((window as any).__openS = [])
    const look = () => {
      const a = (window as any).__neural
      if (a && a._fr && a.cam && (!S.length || S[S.length - 1].d !== a._fr.drawn))
        S.push({ d: a._fr.drawn, now: a.now, vw: a.cam.vw, poses: a._camPoses || 0, pick: a._camOpen ? a._camOpen.pick ?? null : undefined })
      if (!(a && a._zz != null && a.introDone)) requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  })
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  // a route of the claim's own over the hermetic one (Playwright matches the last registered first): claim 14 holds the
  // concepts index, then hands it on (`fallback`)
  if (opts.held) await opts.held()
  await page.goto(opts.path || "/", { waitUntil: "commit" })
  if (!opts.path) await pressStart(page)
  await page.waitForFunction(() => {
    const a = (window as any).__neural
    return !!(a && a._fr && a.nodes && a.nodes.length > 1000 && a.introDone)
  }, null, { timeout: 120_000 })
  await asleep(page)
}

type Stats = { drawn: number; slept: number; asleep: boolean; why: string | null; woke: Record<string, number> }
const stats = (page: Page): Promise<Stats> => page.evaluate(() => {
  const a = (window as any).__neural, f = a._fr
  return { drawn: f.drawn, slept: f.slept, asleep: a._zz != null, why: f.why, woke: { ...f.woke } }
})
const asleep = (page: Page, timeout = 30_000) =>
  page.waitForFunction(() => (window as any).__neural?._zz != null, null, { timeout })

/** the canvas, read back: an FNV hash of every pixel (what the player sees, not what the app believes it drew) */
const pixels = (page: Page): Promise<number> => page.evaluate(() => {
  const c = (window as any).__neural.canvas, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data
  let h = 0x811c9dc5
  for (let i = 0; i < d.length; i++) { h ^= d[i]; h = Math.imul(h, 16777619) }
  return h >>> 0
})

/** THE WINDOW OPENS AT REST (WINBAR3, in place of `barRests`, the bar's fade, which every window here asked first since WINFADE).
 *  A window claims that nothing wakes the map, so it opens on a map ASLEEP, with NO DEADLINE OF ITS OWN INSIDE THE WINDOW (`_dueT`,
 *  the time it set for its next wake: Infinity, or past the window's end with a quarter second to spare; while asleep `now` is the
 *  page's clock) and THE PAGE'S HAND AT REST (as `handSettles` reads it: the value line not working, the films' queue empty and
 *  none loading, every thumbnail done). `barRests` made each window wait for the bar's fade, 3 s past the hand's last value, and
 *  so, by the way, past the hand's own work and every shorter deadline. Without it, at --workers=2 on v1.415.0, windows opened
 *  with a wake still to come: "woke inside the window: {due: 1}" 2 of 2 on the drawer's press (the end of `userActiveNow`'s 4 s,
 *  by design: the follow camera takes over then) and {dom: 1} once after a move played (its next hand still arriving); green
 *  9 of 9 at --workers=1. `wakesBy` opens on it too. Both are the app's rule (a map asleep at a deadline wakes for it; a DOM change wakes it), so the window
 *  waits them out. A hand that never settles, or a deadline re-armed for ever that is never further off than the window and its
 *  quarter second, is red here (the wait's 30 s), never absorbed. A deadline further off than that is outside what THIS window
 *  claims, however often it comes back, so a slow waker needs a long window: `LONG_MS`, in the first test. */
const LONG_MS = 5000
async function restsFor(page: Page, ms: number) {
  const opened = await page.waitForFunction((ms) => {
    const a = (window as any).__neural, said = document.querySelector("[data-choice-value-status]")?.textContent || ""
    const hand = !/…$/.test(said) && !(a._choiceMediaQueue || []).length && !a._choiceMediaActive
      && [...document.querySelectorAll(".ng-choice-media img")].every((i) => (i as HTMLImageElement).complete)
    return a._zz != null && a._dueT - performance.now() / 1000 > ms / 1000 + 0.25 && hand
  }, ms, { timeout: 30_000 }).then(() => null, async (e: Error) => {
    if (e.name !== "TimeoutError") throw e
    return page.evaluate(() => { const a = (window as any).__neural
      return { asleep: a._zz != null, nextWakeIn: +(a._dueT - performance.now() / 1000).toFixed(2), by: a._dueWhy, woke: { ...a._fr.woke }, line: document.querySelector("[data-choice-value-status]")?.textContent || "" } })
  })
  expect(opened, `the map comes to rest, its hand settled, with no wake of its own inside the next ${ms} ms (30 s waited)`).toBeNull()
}

/** what woke the map between two readings, and how often */
const wokeInside = (s0: Stats, s1: Stats) => JSON.stringify(Object.fromEntries(Object.entries(s1.woke).filter(([k, v]) => v !== (s0.woke[k] || 0)).map(([k, v]) => [k, v - (s0.woke[k] || 0)])))

/** asleep for `ms` of real time: not one frame drawn, still asleep at the end */
async function staysAsleep(page: Page, ms = 1500) {
  await restsFor(page, ms)
  const s0 = await stats(page)
  await page.waitForTimeout(ms)
  const s1 = await stats(page)
  expect(s1.drawn, `a frame was drawn at rest (why: ${s1.why}, woke inside the window: ${wokeInside(s0, s1)}, in all: ${JSON.stringify(s1.woke)})`).toBe(s0.drawn)
  expect(s1.asleep).toBe(true)
}

/** THE PAGE'S OWN HAND SETTLES FIRST (the sync's verifier, 9 Dec 2026), a premise before a test's first window at rest: `boot`
 *  returns on the map's first sleep, and the page's hand can still be arriving then: its win chances land (the value line's sort
 *  press goes), and its choice cards' films are approved two at a time, each thumbnail's request aborted by the hermetic route
 *  (the image hidden). Each is a DOM change and wakes the map, as it must, so a window opened on them goes red: claim 14's red
 *  20 of 20 at --workers=1 on 10e498941's build ("a frame was drawn at rest", dom 2 to 4), and red with the index not held too.
 *  It waits for the hand: its value line no longer working ("Preparing…", "Calculating…" or "Updating win chances…"), the films'
 *  queue empty and none loading, every thumbnail done, then a quiet second asleep (20 s at most). It returns the wait in ms, or
 *  -1: each caller expects it as a premise, the line after. The windows and every claim after it are unchanged.
 *  BOUNDED (LEGEND1, PR #513's L-R3-1): from the hand first seen settled to the end of that quiet second may take at most
 *  `HAND_TO_SLEEP_MS`. Without it the 20 s absorbed a mover the hand's arrival starts that runs for a while and then stops (a map
 *  that sleeps LATE, not never), which no window after it could see. 3 s is the calm count (NG_SLEEP_CALM, 3 frames) plus the
 *  quiet second, with room for a loaded runner. */
const HAND_TO_SLEEP_MS = 3000
async function handSettles(page: Page): Promise<number> {
  const r = await page.evaluate(async () => {
    const a = (window as any).__neural, t0 = performance.now(), wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
    const said = () => document.querySelector("[data-choice-value-status]")?.textContent || ""
    const hand = () => !/…$/.test(said()) && !(a._choiceMediaQueue || []).length && !a._choiceMediaActive
      && [...document.querySelectorAll(".ng-choice-media img")].every((i) => (i as HTMLImageElement).complete)
    let held = -1, last = -1   // the hand first seen settled; and last seen settled again after it was not (measured, LEGEND1)
    while (performance.now() - t0 < 20_000) {
      if (!hand()) { last = -1; await wait(20); continue }
      if (held < 0) held = performance.now()
      if (last < 0) last = performance.now()
      if (a._zz == null) { await wait(20); continue }
      const d = a._fr.drawn
      await wait(1000)
      if (a._fr.drawn === d && a._zz != null && hand()) {
        const now = performance.now()
        return { ms: Math.round(now - t0), afterHand: Math.round(now - held), afterLast: Math.round(now - last) }
      }
    }
    return { ms: -1, afterHand: -1, afterLast: -1 }
  })
  console.log(`[map-sleeps] handSettles ${JSON.stringify(r)}`)
  if (r.ms >= 0) expect(r.afterHand, `premise: the map sleeps through its quiet second within ${HAND_TO_SLEEP_MS} ms of the page's hand settling (a mover the hand starts does not run on)`).toBeLessThanOrEqual(HAND_TO_SLEEP_MS)
  return r.ms
}

/** THE SLEEPING MAP IS THE MAP: a frame forced while asleep draws exactly the canvas that was left.
 *  Its two pictures are a window like the others (v1.435.7), so it opens on `restsFor`. Until then it opened on `asleep` alone, and a
 *  map asleep with a deadline of its own a moment ahead changes at it, as it must: "camera" was red twice on 29 Dec 2026, and 5 times
 *  in 60 with its timeline kept (1 worker, a quiet runner). Each time the camera had come to rest early, the map slept with two moves'
 *  names out of the way of others and due back 17 to 50 ms later (`_planNames`' half second), and they were written between the two
 *  pictures: 3,029 pixels, all in those names' boxes. Opened on `restsFor` it was the same picture 60 times in 60, 12 of them past such
 *  a deadline. A mover that never said so has no deadline to wait for, and is red here as before; the message says what woke the map. */
async function fixedPoint(page: Page) {
  await restsFor(page, 1000)
  const before = await pixels(page), s0 = await stats(page)
  await page.evaluate(() => (window as any).__neural.requestFrame("probe"))
  await page.waitForFunction((d) => (window as any).__neural._fr.drawn > d, s0.drawn)
  await asleep(page)
  const after = await pixels(page), s1 = await stats(page)
  expect(after, `a frame drawn later differs from the map that slept: a mover did not keep it awake (woke inside the window: ${wokeInside(s0, s1)})`).toBe(before)
}

/** the world point at the centre of the screen now, and its screen x where every frame from here leaves it (`cam`), in `__xs`; its
 *  first entry is where it stands before the press (the ease moves it on frame 1). The app's frame is wrapped ONCE and reads the point
 *  from the page: the loop hands its frame function over when it ASKS for a frame, so with a wrapper per recording a frame asked for
 *  before the second one still ran the first one's, and wrote the place of the first one's point into the second one's list: 180 px off
 *  for one frame, on a map that slid as it should (seen on a busy machine; the same with a frame asked for on purpose just before) */
const recordSlide = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, at = () => a.W / 2 + (a.__px - a.cam.cx) * a.W / a.cam.vw
  a.__px = a.cam.cx; a.__xs = [at()]
  if (!a.__ff) { const ff = (a.__ff = a._frameFn); a._frameFn = (ms: number) => { ff(ms); a.__xs.push(at()) } }
})

/** orbs drawn on the open map, as early-presses.spec.ts finds them: the frame's own published `_LY`, the point hit-tested as
 *  the canvas, never the seat's pair or a dealt move. Which of them the map NAMES under a pointer is the map's to say (`_hover`). */
const openOrbs = (page: Page) => page.evaluate(() => {
  const a = (window as any).__neural, k = a.W / a.cam.vw, out: { idx: number; x: number; y: number }[] = []
  const cur = a.nodes[a.currentPos], deal = new Set(a.optionIdxs || [])
  for (const n of a.nodes) {
    if (!a.rsAllowsIdx(n.idx) || n.idx === a.currentPos || n.idx === a.focusIdx || deal.has(n.idx)) continue
    if (cur && (n.pi === cur.pi || n.pairId === cur.id || n.id === cur.pairId)) continue
    const x = a.W / 2 + (n.x - a.cam.cx) * k, y = a.H / 2 + (a._LY(n) - a.cam.cy) * k
    if (x < 40 || y < 40 || x > innerWidth - 40 || y > innerHeight - 40) continue
    if (a._onMap(document.elementFromPoint(x, y))) out.push({ idx: n.idx, x, y })
    if (out.length >= 12) break
  }
  return out
})
const openOrb = async (page: Page) => (await openOrbs(page))[0] || null

/** at rest (`restsFor`: no deadline of the map's own within the next second, the hand settled: so only `act` can wake it); then
 *  `act` (outside any frame); then a frame is drawn and the named waker is the one that woke the map. (WINBAR3: on `asleep` alone,
 *  "timer" was woken by {dom: 1} once at --workers=1, its 0.2 s overtaken by the hand still arriving; `barRests` had waited it out.) */
async function wakesBy(page: Page, why: string, act: () => Promise<unknown>) {
  await restsFor(page, 1000)
  const s0 = await stats(page)
  await act()
  await page.waitForFunction((d) => (window as any).__neural._fr.drawn > d, s0.drawn, { timeout: 5_000 })
  const s1 = await stats(page)
  expect(s1.woke[why] || 0, `woken by ${JSON.stringify(s1.woke)}, not "${why}"`).toBe((s0.woke[why] || 0) + 1)
}

/** a place lit as "suggested" (its ring), written straight into the app's state: no waker of its own, so only the waker
 *  under test can get it drawn */
const ringOn = (idx: number) => { const a = (window as any).__neural; a._sessionNodes = [idx] }

test.describe("the map sleeps when it is still (SLEEP1)", () => {
  test("asleep at rest, and the sleeping map is the map", async ({ page }) => {
    await boot(page)
    const settled = await handSettles(page)
    expect(settled, "premise: the page's hand settles, the map asleep through a quiet second").toBeGreaterThanOrEqual(0)
    await staysAsleep(page, LONG_MS)
    await fixedPoint(page)
  })

  /** a pointer brought to rest on an orb the map names (`_hover`); the label the frame drew for it, or null */
  const hovered = (page: Page) => page.evaluate(() => { const a = (window as any).__neural; return a._hover && a._hover.idx >= 0 ? a._hover.idx : null })
  /** the orb is named by what the frame drew: the hover label, or its pair's group (a pair member is named by its pair's
   *  label, as map-names.spec.ts reads it) */
  const named = (page: Page, idx: number) => page.evaluate((idx) => {
    const a = (window as any).__neural, n = a.nodes[idx], h = a._lastHoverLabel, p = a._lastPairLabel
    return !!((h && (h.idx === idx || h.idx === n.pi)) || (p && (p.idx === idx || p.idx === n.pi)))
  }, idx)
  async function restOnOrb(page: Page, wake = false) {
    for (const o of await openOrbs(page)) {
      if (wake) await wakesBy(page, "input", () => page.mouse.move(o.x, o.y))
      else await page.mouse.move(o.x, o.y)
      const h = await hovered(page)
      if (h != null) return h
    }
    throw new Error("premise: the map names no orb under any of the drawn places")
  }

  test("input: a pointer resting on an orb is named at once", async ({ page }) => {
    await boot(page)
    const h = await restOnOrb(page, true)
    await expect.poll(() => named(page, h), { message: "the orb under the pointer is named", timeout: 2_000 }).toBe(true)
  })

  /** THE WINDOW OPENS AT REST, AND THE MAP SLEEPS WITH THE NAME UP (FLAKY2, v1.408.4, 17 Dec 2026). Red once in dev's own push
   *  run at v1.408.0 (shard 3: "Expected: > 1, Received: 1" at the `due` count), on a tree its PR run had passed. WHAT DREW THE
   *  FRAME: the Win/Lose bar's fade (WINFADE; the bar is retired since WINBAR3, so that waker is gone too). This case rested the pointer straight after `handSettles`, the one window of this
   *  file that did not ask `barRests` first, and the bar was always still counting down there: logged 10 of 10 at --workers=1,
   *  the rest 1.70 to 1.75 s after its count began (`_winAt`), its fade due 1.25 to 1.30 s after the rest. A slower runner moves
   *  the rest later in that count, and the fade's frame (a `due` of its own, `_within`) starts a CSS transition, which keeps
   *  the map live for 0.6 s ("css", `_cssT`): across the label's half second, so the label went on time on a "css" frame and
   *  no deadline drew it. If the fade's own `due` came before the count was read, the count did not move: that red. If after,
   *  the count moved and the case passed, though the bar's deadline, not the label's, had woken the map. Forced by hand (the
   *  bar shown, its 3 s spent, so it fades on the rest's first frame): the stock case red 4 of 4 at the count, the label going
   *  about 0.51 s after the rest on "css" frames. THE CLASS: test timing, the spec's "no event from here on" not true beside a counting bar; the
   *  app's rule holds (`_before`/`_within`: a map ASLEEP at a deadline wakes for it; one awake draws the change on its running
   *  frame), and the label went on time in every run. THE FIX, on signals the app owns: the window opens as every other window
   *  here does (`asleep`; `barRests` before it until WINBAR3), the map must be ASLEEP WITH THE NAME STILL UP (from there only a deadline can draw
   *  its end), and between that sleep and the name gone ONLY `due` may have woken it. So a competing wake is now a named red
   *  (the premise, or the wakers that grew), never a count that passes or fails by chance.
   *  MUTANTS (built alone into the served bundle): M10h the label's half second without its deadline (`_within` replaced by the
   *  bare subtraction) red at "the name goes"; M10 no timer for any deadline red at `barRests` until WINBAR3 (the bar's fade
   *  was a deadline too, so the window never opened), and since then at "the name goes" (re-run on v1.415.0). NOT KILLED HERE: nothing (the forced bar fade above, re-run against this case, is red at
   *  "the map sleeps with the name still up"). */
  test("due: the pointer's label goes half a second after it stopped, with no event", async ({ page }) => {
    await boot(page)
    const settled = await handSettles(page)
    expect(settled, "premise: the page's hand settles, the map asleep through a quiet second").toBeGreaterThanOrEqual(0)
    await asleep(page)
    const h = await restOnOrb(page)
    await expect.poll(() => named(page, h), { timeout: 2_000 }).toBe(true)
    // the pointer stays: no event from here on. The map sleeps with the name up, so only a deadline can draw its end
    await asleep(page)
    const s0 = await stats(page)
    expect(await named(page, h), "premise: the map sleeps with the name still up, inside its half second").toBe(true)
    await expect.poll(() => named(page, h), { message: "the name goes, drawn by a frame nothing but its deadline asked for", timeout: 3_000 }).toBe(false)
    const s1 = await stats(page), grew = Object.keys(s1.woke).filter((k) => s1.woke[k] !== (s0.woke[k] || 0))
    expect(grew, `between the sleep with the name up and the name gone only a deadline woke the map (woke ${JSON.stringify(s0.woke)} -> ${JSON.stringify(s1.woke)})`).toEqual(["due"])
    await staysAsleep(page, 1000)
  })

  /** A NAME THAT HAD TO GO COMES BACK HALF A SECOND LATER, ON A MAP ASLEEP BY THEN (v1.435.7). A dealt move's name with no room is not
   *  written, and may come back at rest 0.5 s after it left (`_planNames`): no event comes then, so only its own deadline can wake the
   *  map to write it. Here a see-through box over the whole map takes every place a name could stand, and goes the moment they are gone.
   *  First left alone: the names are back, and only `due` woke the map. Then a picture asked for (`fixedPoint`) with that deadline a few
   *  hundredths of a second ahead: it waits for the names, where one opened on `asleep` is red.
   *  MUTANT (a row, map-sleeps-names-no-return): the wait without its deadline, red at "the names are back". */
  test("due: a name that had to go comes back half a second later, on a map asleep, and a picture asked for just before waits for it", async ({ page }) => {
    await boot(page)
    const names = () => page.evaluate(() => ((window as any).__neural._lastNameBoxes || []).filter((b: any) => b.w === "move").map((b: any) => b.i).sort())
    // every dealt move's name out of its place, for as long as it takes them to go; then the map asleep, the names still away
    const push = async () => {
      await restsFor(page, 1000)
      const had = await names()
      await page.evaluate(async () => {
        const a = (window as any).__neural, box = document.createElement("div"), t0 = performance.now()
        box.style.cssText = "position:absolute;inset:0;pointer-events:none"
        a.wrapRef.current.append(box)
        while (a._lastNameBoxes.some((b: any) => b.w === "move") && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 2))
        box.remove()
      })
      await asleep(page)
      expect(await names(), "premise: the map sleeps, the names still away").toEqual([])
      return had
    }
    const had = await push(), s0 = await stats(page)
    expect(had.length, "premise: a dealt move is named at rest").toBeGreaterThan(0)
    await expect.poll(names, { message: "the names are back, written by a frame nothing but their deadline asked for", timeout: 3_000 }).toEqual(had)
    expect(Object.keys(JSON.parse(wokeInside(s0, await stats(page)))), "what woke the map for them").toEqual(["due"])
    expect(await push()).toEqual(had)
    await page.waitForFunction(() => { const a = (window as any).__neural; return a._zz != null && a._dueT - performance.now() / 1000 < 0.06 }, null, { timeout: 3_000 })
    await fixedPoint(page)
    expect(await names(), "the names are in the picture").toEqual(had)
  })

  test("resize: a resized canvas is drawn again", async ({ page }) => {
    await boot(page)
    const w0 = await page.evaluate(() => (window as any).__neural.canvas.width)
    await wakesBy(page, "resize", () => page.setViewportSize({ width: 1200, height: 800 }))
    await asleep(page)
    const px = await page.evaluate(() => { const a = (window as any).__neural, c = a.canvas; return { w: c.width, want: a.W * a.dpr, centre: Array.from(c.getContext("2d").getImageData(c.width >> 1, c.height >> 1, 1, 1).data) } })
    expect(px.w, "premise: the canvas was given a new size").not.toBe(w0)
    expect(px.w).toBe(px.want)
    expect(px.centre[3], "the centre pixel is painted (a canvas given a new size is transparent until a frame draws it)").toBe(255)
    await fixedPoint(page)
  })

  test("shown: the page shown again draws", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    await wakesBy(page, "shown", () => page.evaluate((i) => { ((window as any).__neural._sessionNodes = [i]); document.dispatchEvent(new Event("visibilitychange")) }, o!.idx))
  })

  test("dom: a change to the page outside the app draws", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    const p0 = await pixels(page)
    await wakesBy(page, "dom", () => page.evaluate((i) => { ((window as any).__neural._sessionNodes = [i]); const d = document.createElement("div"); d.id = "sleep-probe"; document.body.appendChild(d) }, o!.idx))
    await asleep(page)
    expect(await pixels(page), "the ring the DOM change woke the map for is drawn").not.toBe(p0)
  })

  for (const [why, call] of [
    ["timer", (i: number) => { const a = (window as any).__neural; a.after(0.2, () => { a._sessionNodes = [i] }, true) }],
    ["beat", (i: number) => { setTimeout(() => { const a = (window as any).__neural; a._sessionNodes = [i]; a.fx("sleep_probe", {}) }, 50) }],
    ["setting", (i: number) => { setTimeout(() => { const a = (window as any).__neural; a._sessionNodes = [i]; a.set("sleepProbe", 1) }, 50) }],
    ["knowledge", (i: number) => { setTimeout(() => { const a = (window as any).__neural; a._sessionNodes = [i]; a._publishKnowledge("sleep-probe") }, 50) }],
  ] as const) {
    test(`${why}: a change that comes with it is drawn`, async ({ page }) => {
      await boot(page)
      const o = await openOrb(page)
      const p0 = await pixels(page)
      await wakesBy(page, why, () => page.evaluate(call, o!.idx))
      await asleep(page)
      expect(await pixels(page), `the ring set with the ${why} is drawn`).not.toBe(p0)
      await fixedPoint(page)
    })
  }

  test("flare: a node lit from outside a frame blooms, and fades over its 3.2 s awake", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    await wakesBy(page, "flare", () => page.evaluate((i) => { setTimeout(() => (window as any).__neural.flare(i), 50) }, o!.idx))
    const d1 = (await stats(page)).drawn
    await page.waitForTimeout(1500)
    const s2 = await stats(page)
    expect(s2.asleep, "awake while the light fades").toBe(false)
    expect(s2.drawn - d1, "frames drawn through the fade").toBeGreaterThan(10)
    await asleep(page, 10_000)
    await fixedPoint(page)
  })

  test("camera: a flight started outside any frame runs to its end, and its last fraction of a pixel keeps no frame going", async ({ page }) => {
    await boot(page)
    // every frame's camera move, in screen px, read from what the frame left (`cam`), not from the springs
    // ...and whether the camera itself said it moves on that frame, and what moved first (`_fr.why`): the frames after its last
    // visible move are the camera's own only where it says so
    await page.evaluate(() => {
      const a = (window as any).__neural, ff = a._frameFn, live = a._live; let p: number[] | null = null, cam = false
      a.__camMoves = []; a.__camLive = []; a.__why = []
      a._live = function (why: string) { if (why === "camera") cam = true; return live.call(this, why) }
      a._frameFn = (ms: number) => {
        cam = false
        ff(ms)
        const c = [a.cam.cx, a.cam.cy, a.cam.vw]
        if (p) { a.__camMoves.push((Math.abs(c[0] - p[0]) + Math.abs(c[1] - p[1])) * a.W / c[2] + Math.abs(Math.log(c[2] / p[2])) * a.W); a.__camLive.push(cam); a.__why.push(a._fr.why) }
        p = c
      }
    })
    // three far places framed from a timer, as a fetch's answer would (`frameNodes` takes the camera's lease)
    await wakesBy(page, "camera", () => page.evaluate(() => {
      setTimeout(() => { const a = (window as any).__neural, far = a.nodes.filter((n: any) => a.rsAllowsIdx(n.idx)).slice(-3).map((n: any) => n.idx); a.frameNodes(far) }, 50)
    }))
    await asleep(page, 20_000)
    const moves: number[] = await page.evaluate(() => (window as any).__neural.__camMoves)
    const camLive: boolean[] = await page.evaluate(() => (window as any).__neural.__camLive)
    const whys: (string | null)[] = await page.evaluate(() => (window as any).__neural.__why)
    expect(moves.reduce((s, m) => s + m, 0), "premise: the camera flew").toBeGreaterThan(50)
    // the last frame that moved the camera by a twentieth of a pixel or more: after it, the map sleeps within 1.5 s (the
    // springs reach NG_CAM_REST_PX, then NG_SLEEP_CALM calm frames), where an exact spring left alone runs for hundreds. The
    // bound is the law's, not a margin on one run: from a return at 0.05 px a frame (~0.6 px still to go, the spring's tail
    // shrinking ~8% a frame) to 0.02 px is ~45 frames, and ~65 when the last such frame is the overshoot's way out
    // (header, 5). Frames at 60 fps: the springs run on time, so 120 fps doubles the count (the header says so)
    let last = -1
    moves.forEach((m, i) => { if (m >= 0.05) last = i })
    const after = whys.slice(last + 1), tally: Record<string, number> = {}
    after.forEach((w) => { tally[w || "(calm)"] = (tally[w || "(calm)"] || 0) + 1 })
    const own = camLive.slice(last + 1).filter(Boolean).length
    const seen = `moves: ${moves.slice(last, last + 6).map((m) => m.toFixed(4)).join(" ")} ... ${moves.slice(-4).map((m) => m.toFixed(4)).join(" ")}; after it, what moved first: ${JSON.stringify(tally)}; the camera said it moves on ${own}`
    expect(moves.length - 1 - last, `frames drawn after the camera's last visible move (${seen})`).toBeLessThan(90)
    await fixedPoint(page)
  })

  test("travel: a pulse sent from outside any frame travels to its end, never frozen mid-flight", async ({ page }) => {
    await boot(page)
    // nothing else moves: the camera held where it is (a lease, so it does not follow the pulse's head), the boot's light long
    // faded (the map slept), no card in motion. Past the edge's 0.38 s tension only the travel can keep the map awake.
    await page.evaluate(() => (window as any).__neural.holdCamera(120))
    await asleep(page)
    const leg = await page.evaluate(() => {
      const a = (window as any).__neural, from = a.nodes[a.currentPos]
      // one leg of 2 to 4 s (`updateTravel`: its length / 175 at signal speed 1, never under 0.6 s)
      const far = (n: any) => Math.hypot(n.x - from.x, n.y - from.y)
      const to = a.nodes.find((n: any) => a.rsAllowsIdx(n.idx) && far(n) > 350 && far(n) < 700)
      return to ? { from: from.idx, to: to.idx } : null
    })
    expect(leg, "premise: a place 350 to 700 away").not.toBeNull()
    await page.evaluate(({ from, to }) => {
      const a = (window as any).__neural, out: any[] = (a.__frozen = [])
      a.__flight = 0; a.__seen = [Infinity, 0]; a.__arrived = false; a.__sent = performance.now() + 50; a.__took = -1
      a.__probe = setInterval(() => {
        const p = a.pulse
        if (!p || p.done || a.paused) return
        a.__flight++; a.__seen = [Math.min(a.__seen[0], performance.now()), performance.now()]
        if (a._zz != null && out.length < 5) out.push({ seg: p.seg, t: +p.t.toFixed(3), woke: { ...a._fr.woke } })
      }, 10)
      // a plain timer, not the app's `after` (which wakes the map itself): only `startTravel`'s own wake can set it off
      setTimeout(() => a.startTravel([from, to], () => { a.__arrived = true; a.__took = Math.round(performance.now() - a.__sent) }), 50)
    }, leg!)
    // until it arrives or is seen frozen (a frozen pulse may never arrive: the freeze is the claim, so it is asserted first)
    await expect.poll(() => page.evaluate(() => { const a = (window as any).__neural; return a.__arrived || a.__frozen.length > 0 }), { timeout: 15_000 }).toBe(true)
    const flight = await page.evaluate(() => { const a = (window as any).__neural; clearInterval(a.__probe); return { looks: a.__flight, seen: Math.round(a.__seen[1] - a.__seen[0]), frozen: a.__frozen, arrived: a.__arrived, took: a.__took } })
    expect(flight.frozen, "a pulse in flight on a sleeping map (frozen where it was drawn)").toEqual([])
    expect(flight.arrived, "the pulse arrived").toBe(true)
    // (by the clock: 100 looks of 10 ms stood for the second, and a busy machine took 76 in a flight of 4.9 s)
    expect(flight.seen > 1000 && flight.looks > 20, `premise: the pulse was seen in flight for over a second, more than 20 times (${JSON.stringify(flight)})`).toBe(true)
    await asleep(page, 10_000)
    await fixedPoint(page)
  })

  test("a move played runs to its end, then the map sleeps", async ({ page }) => {
    await boot(page)
    const card = page.locator("[data-tech]").first()
    await card.waitFor({ state: "visible", timeout: 30_000 })
    const box = (await card.boundingBox())!
    const beats0 = await page.evaluate(() => (window as any).__neural.beats.length)
    // THE PULSE NEVER STANDS STILL MID-FLIGHT: sampled every 10 ms from the press, a pulse in flight (`pulse`, not `done`, the
    // game not held) on a map that is asleep is a pulse frozen where it was drawn. Waiting for the move to end cannot see that:
    // a frozen pulse is revived by whatever wakes the map next (a deadline, a beat), and the move still ends: the end-only
    // version of this test killed M11 in one mutant run of two.
    await page.evaluate(() => {
      const a = (window as any).__neural, out: any[] = (a.__frozen = [])
      a.__flight = 0
      a.__probe = setInterval(() => {
        const p = a.pulse
        if (!p || p.done || a.paused) return
        a.__flight++
        if (a._zz != null && out.length < 5) out.push({ seg: p.seg, t: +p.t.toFixed(3), lastWhy: a._fr.why, woke: { ...a._fr.woke } })
      }, 10)
    })
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    // the move resolves: the next hand is dealt (or the roll ends), which only the travel's arrival sets off
    await expect.poll(() => page.evaluate((n) => (window as any).__neural.beats.slice(n).some((b: any) => b.beat === "options_dealt" || b.beat === "roll_end"), beats0),
      { message: "the move ran to its end on a map that was asleep when it was played", timeout: 30_000 }).toBe(true)
    const flight = await page.evaluate(() => { const a = (window as any).__neural; clearInterval(a.__probe); return { samples: a.__flight, frozen: a.__frozen } })
    expect(flight.samples, "premise: a pulse was seen in flight").toBeGreaterThan(20)
    expect(flight.frozen, "a pulse in flight on a sleeping map (frozen where it was drawn)").toEqual([])
    await asleep(page, 30_000)
    await staysAsleep(page, 1000)
    await fixedPoint(page)
  })

  // ── the camera's arrival and what still moves the picture at rest (the reader of PR #518: H1, H2) ──────────────────────
  test("the opening's zoom is flown on every frame of it, never held and then cut", async ({ page }) => {
    await boot(page, { opening: true })
    const S: any[] = await page.evaluate(() => (window as any).__openS)
    const directed = S.filter((x, i) => i > 0 && x.poses > S[i - 1].poses)
    // (over 20 since v1.422.0: it is 2.4 s from its pick, 3.7 s at the latest, where it was always 3.7 s and the bound 30: the same rate)
    expect(directed.length, "premise: the opening was a directed pose (`_openingFrame`), frame by frame").toBeGreaterThan(20)
    // before the pick the pose zooms in on every frame: a frame whose clock moved and whose view did not is the camera held
    const held: any[] = [], cuts: any[] = []
    S.forEach((x, i) => {
      if (i === 0 || !(x.poses > S[i - 1].poses)) return
      const p = S[i - 1], dt = x.now - p.now
      if (p.pick === null && x.pick === null && dt > 0 && x.vw === p.vw) held.push({ i, now: +x.now.toFixed(3), vw: Math.round(x.vw) })
      // camera-continuity.spec.ts's bound, 1.07 a frame at 60 fps, stated per 60th of a second (time here is REAL)
      const r = Math.abs(Math.log(x.vw / p.vw)) / Math.max(1, dt * 60)
      if (r > Math.log(1.07)) cuts.push({ i, ratio: +(x.vw / p.vw).toFixed(3), dtMs: Math.round(dt * 1000) })
    })
    expect(held.slice(0, 4), `frames before the pick where the zoom stood still (${held.length})`).toEqual([])
    expect(cuts.slice(0, 4), `frames whose zoom changed more than 1.07 per 60th of a second (${cuts.length})`).toEqual([])
    await fixedPoint(page)
  })

  test("the drawer opened at rest: the map slides with it over its ease, and back when it closes", async ({ page }) => {
    await boot(page)
    const read = () => page.evaluate(() => { const a = (window as any).__neural, xs: number[] = a.__xs; let jump = 0; for (let i = 1; i < xs.length; i++) jump = Math.max(jump, Math.abs(xs[i] - xs[i - 1])); return { n: xs.length, first: xs[0], last: xs[xs.length - 1], jump, left: a._paneLayout().left, shown: a.deckShown } })
    await recordSlide(page)
    const box = (await page.locator(".ng-logo").boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await asleep(page, 15_000)
    const o = await read()
    expect(o.shown, "premise: the drawer is open").toBe(true)
    expect(o.left, "premise: it takes room on the left (desktop)").toBeGreaterThan(200)
    // the slide is the pane's inset, half its width; nothing else moves the camera here (the game pauses, the pane law)
    expect(Math.abs(o.last - o.first - o.left / 2), `the map slid by half the drawer (${JSON.stringify(o)})`).toBeLessThan(3)
    // NO FRAME JUMPS: the ease (`updateUiShift`, 0.4 s) moves the map by at most 180 * (1 - e^(-0.05 / 0.4)) = 21.2 px in one
    // frame, at `_tick`'s longest step (dt clamped at 0.05 s: a slow headless frame reaches it, measured 21.15 px); the
    // fault this pins moved it 0 px through the ease, then the whole 180 at once
    expect(o.jump, `no frame of the slide jumps (${JSON.stringify(o)})`).toBeLessThan(45)
    await fixedPoint(page)
    await recordSlide(page)
    await page.keyboard.press("Escape")
    await asleep(page, 15_000)
    const c = await read()
    expect(c.shown, "premise: the drawer is shut").toBe(false)
    expect(Math.abs(c.first - c.last - o.left / 2), `the map slid back (${JSON.stringify(c)})`).toBeLessThan(3)
    expect(c.jump, `no frame of the slide back jumps (${JSON.stringify(c)})`).toBeLessThan(45)
    await fixedPoint(page)
  })

  // ── wakers the reader of PR #518 found missing or unbounded ────────────────────────────────────────────────────────────
  test("a waker run by every frame does not keep a still map awake (`_again`)", async ({ page }) => {
    await boot(page)
    const settled = await handSettles(page)
    expect(settled, "premise: the page's hand settles, the map asleep through a quiet second").toBeGreaterThanOrEqual(0)
    // a wrap of no size: every frame then finds the canvas the wrong size and calls `resize()`, which asks for a frame
    // (`requestFrame("resize")`) from inside the frame running, and returns (nothing to size)
    // (the article's index fades each row by how much of its part is in view, 0.3 s, and a fade keeps the map awake, as it must: with the page
    // away and back the rows go down and up again, and the last of it began 50 ms after the map had fallen asleep, between the two pictures)
    const rows = () => page.evaluate(() => { const r = [...document.querySelectorAll<HTMLElement>(".ng-reader-toc-row")]; return r.map((e) => e.style.opacity + (e.getAnimations().length ? " on its way" : "")).join() })
    const lit = await rows(); expect(lit, "premise: the index beside the page, its rows at rest").toMatch(/^[\d.]+(,[\d.]+)+$/)
    await page.evaluate(() => { (window as any).__neural.wrapRef.current.style.display = "none" })
    await asleep(page, 5_000)
    await staysAsleep(page, 1000)
    await page.evaluate(() => { (window as any).__neural.wrapRef.current.style.display = "" })
    await expect.poll(rows, { message: "the index's rows are back as they were" }).toBe(lit)
    await asleep(page, 5_000)
    await fixedPoint(page)
  })

  test("context: a canvas whose context comes back is drawn again", async ({ page }) => {
    await boot(page)
    const o = await openOrb(page)
    const p0 = await pixels(page)
    // (a 2D context cannot be lost on purpose; its event is what the browser sends when the GPU gives it back, blank)
    await wakesBy(page, "context", () => page.evaluate((i) => { const a = (window as any).__neural; a._sessionNodes = [i]; a.canvas.dispatchEvent(new Event("contextrestored")) }, o!.idx))
    await asleep(page)
    expect(await pixels(page), "the ring set with it is drawn").not.toBe(p0)
    await fixedPoint(page)
  })

  test("the hover look ends 0.7 s after the pointer leaves the window, on a map that was asleep", async ({ page }) => {
    await boot(page)
    const box = (await page.locator(".ng-logo").boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.waitForFunction(() => { const a = (window as any).__neural; return a.deckShown && a.paused && a._gameplanRuntime?.ngHoverLook }, null, { timeout: 30_000 })
    await asleep(page, 15_000)
    // the look: a mouse resting 0.4 s on an orb with the drawer open (PUX1, master-list.src.js)
    let looked = false
    for (const o of await openOrbs(page)) {
      await page.mouse.move(o.x, o.y)
      looked = await page.waitForFunction(() => (window as any).__neural._shown?.by === 2, null, { timeout: 2_000 }).then(() => true, () => false)
      if (looked) break
    }
    expect(looked, "premise: a resting mouse brought up the look").toBe(true)
    // ...and the map asleep with NO deadline pending (`_dueT`, the earliest `_due` the last frame asked for): the look's own
    // camera lease, the hover label's half second and `userActiveNow`'s 4 s each wake the map when they end, and any of them
    // would end the look too (measured: without the `pointerout` waker the look still ended, on one of those)
    await page.waitForFunction(() => { const a = (window as any).__neural; return a._zz != null && a._dueT === Infinity }, null, { timeout: 20_000 })
    // the pointer leaves the window (no element under it): the event a browser sends, on the map's canvas
    await page.evaluate(() => (window as any).__neural.canvas.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: null })))
    await expect.poll(() => page.evaluate(() => (window as any).__neural._shown?.by ?? null), { message: "the look ended, on the map's own deadline", timeout: 3_000 }).not.toBe(2)
    await asleep(page, 5_000)
    await fixedPoint(page)
  })

  // ── THE HOVER'S PULSE (HOVER3): a waker by name ──────────────────────────────────────────────────────────────────
  /** Mount's page, its board held and its position in focus; a move of it on screen (a directed edge from the focus,
   *  `_edgeW`), where the canvas owns the point and the picker names it, the longest way first (120 px or more) */
  async function mountMove(page: Page) {
    await boot(page, { path: "/Positions/Mount" })
    // the cards' figures land late (a worker's answer, "Works —" -> a figure), and each landing is a DOM change that wakes the
    // map: measured on dev v1.393.0 on this box, up to a second after the boot's first sleep (the same landing reds claim 1
    // here on dev's own app). So the premise is a QUIET map: asleep, and not one frame drawn for 2 s, before the mouse comes
    let quiet = false
    for (let i = 0; i < 15 && !quiet; i++) {
      await asleep(page)
      const d0 = (await stats(page)).drawn
      await page.waitForTimeout(2_000)
      const s = await stats(page)
      quiet = s.asleep && s.drawn === d0
    }
    expect(quiet, "premise: the page settled (asleep, no frame drawn for 2 s)").toBe(true)
    const t = await page.evaluate(() => {
      const a = (window as any).__neural, c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, f = a.focusIdx, keep = a._hover, out: any[] = []
      if (!(f >= 0 && a.paused)) return { premise: [f, !!a.paused] }
      const S = (q: any, y: number) => ({ x: a.W / 2 + (q.x - a.cam.cx) * sc, y: a.H / 2 + (y - a.cam.cy) * sc }), f0 = S(a.nodes[f], a.nodes[f].y)
      try {
        for (const n of a.nodes) {
          const hp = a._hoverPath(f, n.idx)
          if (!hp || hp.length !== 2) continue
          const p = S(n, a._LY(n)), e = S(n, n.y)
          if (p.x < 20 || p.y < 20 || p.x > a.W - 20 || p.y > a.H - 20) continue
          if (!a._onMap(document.elementFromPoint(c.left + p.x, c.top + p.y))) continue
          a._hover = null; a._updateHover({ type: "probe", clientX: c.left + p.x, clientY: c.top + p.y, pointerType: "mouse" })
          if (a._hover && a._hover.idx === n.idx) out.push({ idx: n.idx, id: n.id, x: c.left + p.x, y: c.top + p.y, len: Math.hypot(e.x - f0.x, e.y - f0.y) })
        }
      } finally { a._hover = keep }
      out.sort((p, q) => q.len - p.len)
      return out.find((o) => o.len >= 120) || null
    })
    expect(t && !t.premise ? "found" : JSON.stringify(t), "premise: Mount's board held, its position in focus, a move of it on screen 120 px or more away").toBe("found")
    return t as { idx: number; id: string; x: number; y: number; len: number }
  }
  /** every frame the loop draws from here on: its clock, the pulse's place on its way (k, -1 between two; null with none), the
   *  node lit, the sleeps so far, and what moved FIRST in it (`_fr.why`) */
  const sampleFrames = (page: Page) => page.evaluate(() => {
    const a = (window as any).__neural, ff = a._frameFn
    a.__hp = []
    a._frameFn = (ms: number) => { ff(ms); const p = a._lastHoverPulse; a.__hp.push({ t: ms / 1000, now: a.now, k: p ? p.k : null, lit: a._lastHoverLit, slept: a._fr.slept, why: a._fr.why }) }
  })
  /** THE BROWSER'S OWN FRAMES beside the map's, from here until `pulsesOf` reads them: a bare requestAnimationFrame, which wakes nothing
   *  of the map's. It runs before the mouse rests: started after it, on a slow machine it missed the start of pulse 1. A
   *  machine that stalls gives no frame to either of them, so a pulse is held to the frames there WERE, never to a length of time:
   *  measured by the time between two frames, a stall of 0.25 s inside pulse 1 and one over the last 0.12 s of pulse 3 were both red
   *  on a correct build (a shared runner, 23 Dec 2026). Replayed with a stall put into the map's own frame, on two builds: 24 pulses,
   *  not one frame of the browser's without its dash, and the old measure red in all 8 runs. What it does not see: work of the map's own
   *  that holds the browser up, since that takes the frame from both.
   *  Mutants (rows `map-sleeps-pulse-*` of tests/artifacts/neural_app_mutants.mjs, each on both tests): a pulse that sleeps between two
   *  of its frames, and one that ends at 0.89 of its way; both red at "on every frame the browser drew". One 0.3 s late: the measure's own
   *  test, below, at 60, 47, 20 and 10 frames a second. */
  const browserFrames = (page: Page) => page.evaluate(() => {
    const B: number[] = ((window as any).__raf = [])
    const tick = (ms: number) => { B.push(ms / 1000); if ((window as any).__raf === B) requestAnimationFrame(tick) }
    requestAnimationFrame(tick)
  })
  type Pulse = { frames: number; soon: number; first: number; missed: number; off: number }
  /** three pulses from a rest at `rest`, each against the browser's frames of its 1.1 s (`all`; `dash`, the map's with a dash, and where it
   *  was): how many there were, and in its first 0.15 s; how many had passed when the dash first showed (its timer wakes the map),
   *  how many after that had no dash, and how far its place was from the clock's */
  const readPulses = (all: number[], dash: [number, number][], rest: number): Pulse[] => [0, 1, 2].map((i) => {
    const k = new Map(dash), from = rest + 0.35 + 2.6 * i, B = all.filter((t) => t > from && t < from + 1.1), first = B.findIndex((t) => k.has(t)), on = first < 0 ? [] : B.slice(first)
    return { frames: B.length, soon: B.filter((t) => t < from + 0.15).length, first, missed: on.filter((t) => !k.has(t)).length, off: +Math.max(0, ...on.filter((t) => k.has(t)).map((t) => Math.abs(k.get(t)! - (t - from) / 1.1))).toFixed(3) }
  })
  /** on time, frames missed, in its place. On time: after no more frames than its first 0.15 s had (9 at 60 a second, 3 at 20; a fixed 9 was
   *  most of a pulse on a slow machine, so one 0.3 s late passed), and one frame always: a timer that comes due while the browser is held
   *  up is heard after the first frame that follows */
  const verdict = (f: Pulse) => [f.first >= 0 && f.first <= Math.max(1, f.soon), f.missed, f.off < 0.01]

  test("the pulse's measure, on frames made up: a correct pulse passes at any speed and through a stall, a late, short or broken one does not", () => {
    const rest = 100, read = (fps: number, { late = 0, end = 1.1, stall = [0, 0], deaf = 0, skip = 0 } = {}) => {
      const all: number[] = []; for (let t = rest - 1; t < rest + 10; t += 1 / fps) if (t - rest <= stall[0] || t - rest >= stall[1]) all.push(t)
      const after = all.find((t) => t - rest >= stall[1])   // (`deaf`: the first frame after a stall, drawn before the timer is heard)
      const dash = all.map((t) => [t, (t - rest - 0.35) % 2.6 / 1.1] as [number, number]).filter(([t, k], n) => t > rest + 0.35 && k * 1.1 > late && k * 1.1 < end && !(deaf && t === after) && !(skip && n % skip === 0))
      return readPulses(all, dash, rest).every((f) => JSON.stringify(verdict(f)) === "[true,0,true]")
    }
    for (const fps of [60, 47, 20, 10, 5]) {
      expect(read(fps), `a correct pulse, ${fps} frames a second`).toBe(true)
      expect(read(fps, { stall: [0.2, 0.6], deaf: 1 }), `...the machine held up as it begins, ${fps}`).toBe(true); expect(read(fps, { stall: [6.5, 6.8] }), `...and over its end, ${fps}`).toBe(true)
      if (fps < 10) continue   // (under 10 a second 0.3 s is a frame or two: nobody could tell)
      expect(read(fps, { late: 0.3 }), `0.3 s late, ${fps}`).toBe(false); expect(read(fps, { skip: 4 }), `every fourth frame without it, ${fps}`).toBe(false)
      if (fps > 10) expect(read(fps, { end: 0.98 }), `ends at 0.89 of its way, ${fps}`).toBe(false)
    }
  })
  const pulsesOf = async (page: Page, rest: number) => {
    const [all, dash] = await page.evaluate(() => { const w = window as any, all = w.__raf; w.__raf = null; return [all, w.__neural.__hp.filter((f: any) => f.k != null && f.k >= 0).map((f: any) => [f.t, f.k])] }) as [number[], [number, number][]]
    if (!(all[0] < rest)) throw Error("the browser's frames must be recorded from before the rest (browserFrames)")
    const pulses = readPulses(all, dash, rest)
    // (66 at 60 a second; 5 to 47 seen on a busy machine. Asked here and not beside the claim: the mutants' harness looks for a claim's
    // words in the whole message, and Playwright prints the lines around the one that failed)
    expect(Math.min(...pulses.map((f) => f.frames)), `premise: the browser drew frames during each pulse: ${JSON.stringify(pulses)}`).toBeGreaterThan(2)
    return pulses
  }
  /** ...each begins within 0.15 s of its time, is on every frame from there to its end, and is where the clock says */
  const wholeWay = (pulses: Pulse[]) => pulses.forEach((f, i) => {
    expect(verdict(f), `pulse ${i + 1} on time and its whole way, on every frame the browser drew: ${JSON.stringify(pulses)}`).toEqual([true, 0, true])
  })
  const framesSince = (page: Page, n: number) => page.evaluate((n) => (window as any).__neural.__hp.slice(n), n)
  /** a point of the canvas where the picker names nothing (the mouse's way out) */
  const emptyPoint = (page: Page) => page.evaluate(() => {
    const a = (window as any).__neural, c = a.canvas.getBoundingClientRect(), keep = a._hover
    try {
      for (let y = 60; y < a.H - 40; y += 37) for (let x = 40; x < a.W - 40; x += 41) {
        if (!a._onMap(document.elementFromPoint(c.left + x, c.top + y))) continue
        a._hover = null; a._updateHover({ type: "probe", clientX: c.left + x, clientY: c.top + y, pointerType: "mouse" })
        if (!a._hover) return { x: c.left + x, y: c.top + y }
      }
    } finally { a._hover = keep }
    return null
  })

  /*
   * Mutants (each built into the bundle; scratch/practice-ux/hover3/mutate3.py, mutants3.sh):
   *   W1  no `_live("hoverpulse")`: a pulse in flight is left frozen         red at "each pulse travels its whole way"
   *   W2  no `_due` between two pulses: the map sleeps and none comes back   red at "a pulse every 2.6 s" (none: the first is due too)
   *   W3  `_live` between two pulses as well: awake the whole hover          red at "asleep between two pulses" (71, 72 frames)
   *   W4  the pulse keeps the last lit node after the leave (P4) and wakes   red at "no pulse woke the map after the leave, nor kept a frame going"
   *   W5  the pulse's timer unnamed (`_due(t)`)                              red at "woken by its own name" ({ due: 3 })
   *   W6  live under reduced motion too                                      red at "asleep with the still way drawn"
   *   X1  no cap (HOVER6, NG_HOVER_PULSES): a pulse every 2.6 s for ever     red at "three pulses per rest"
   *   X2  the window's blur ignored                                          red at "after the blur: no dash"
   *   O1  an element coming under a still mouse ignored (HOVER6 L3)          red at "under the box: no rest"
   *   J1  the pulses' clock not carried (every move a new rest; HOVER7 R3)    red at "a jitter is no new rest"
   *       (since v1.424.3 a row of tests/artifacts/neural_app_mutants.mjs: map-sleeps-jitter-new-rest)
   *   Measured on the build (3 runs): pulses at 0.36 to 0.38, 2.95 to 2.96 and 5.56 to 5.58 s after the rest, 43 to 54 frames
   *   each from k 0.01 to 0.99 (the longest step 0.05 s), 3 or 4 calm frames between two, then asleep; 3 `hoverpulse` wakes.
   */
  test("hoverpulse: a resting mouse sends a pulse every 2.6 s, the map asleep between two; once the mouse leaves, it sleeps for good", async ({ page }) => {
    const t = await mountMove(page)
    await sampleFrames(page)
    await asleep(page)
    await browserFrames(page)
    await wakesBy(page, "input", () => page.mouse.move(t.x, t.y))
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverLit), { message: `premise: ${t.id} lit`, timeout: 2_000 }).toBe(t.idx)
    const s0 = await stats(page), rest = await page.evaluate(() => (window as any).__neural._hover.t)
    await page.waitForTimeout(7_200)   // three pulses: 0.35, 2.95 and 5.55 s after the rest, each 1.1 s along (the last ends at 6.65)
    const s1 = await stats(page)
    // ...and NO MORE (HOVER6, NG_HOVER_PULSES): a fourth would start at 8.15 s and end at 9.25; the mouse stays
    await page.waitForTimeout(3_300)
    const s2 = await stats(page)
    const F: { now: number; k: number | null; lit: number; slept: number; why: string | null }[] = (await page.evaluate(() => (window as any).__neural.__hp)).filter((f: any) => f.now >= rest && f.now < rest + 7.2)
    const late: typeof F = (await page.evaluate(() => (window as any).__neural.__hp)).filter((f: any) => f.now >= rest + 6.75)
    // the flights: runs of frames with the dash on its way
    const flights: (typeof F)[] = []
    F.forEach((f, i) => { if (f.k != null && f.k >= 0) { if (!(i > 0 && F[i - 1].k != null && F[i - 1].k! >= 0)) flights.push([]); flights[flights.length - 1].push(f) } })
    const seen = flights.map((fl) => ({ at: +(fl[0].now - rest).toFixed(3), k0: +fl[0].k!.toFixed(3), k1: +fl[fl.length - 1].k!.toFixed(3), frames: fl.length, gap: +Math.max(0, ...fl.slice(1).map((f, i) => f.now - fl[i].now)).toFixed(3) }))
    const between = flights.slice(1).map((fl, i) => F.slice(F.indexOf(flights[i][flights[i].length - 1]) + 1, F.indexOf(fl[0])))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, flights: seen, framesBetween: between.map((b) => b.length), woke: s1.woke, slept: s1.slept - s0.slept }) })
    expect(F.every((f) => f.lit === t.idx), "premise: the node stayed lit").toBe(true)
    // first that each pulse drawn ran its whole way (a pulse frozen mid-flight also ends the run of pulses: read it as itself)
    wholeWay(await pulsesOf(page, rest))
    expect(seen.length, `a pulse every 2.6 s: ${JSON.stringify(seen)}`).toBeGreaterThanOrEqual(3)
    // between two pulses: the calm frames, then asleep until the pulse's own timer
    for (const b of between.slice(0, 2)) expect([b.length <= 8, b.length > 0 && b[b.length - 1].slept > b[0].slept], `asleep between two pulses (frames ${between.map((x) => x.length)})`).toEqual([true, true])
    expect((s1.woke.hoverpulse || 0) - (s0.woke.hoverpulse || 0), `woken by its own name: ${JSON.stringify(s1.woke)}`).toBeGreaterThanOrEqual(2)
    // THREE PULSES PER REST, then the way still and the map asleep with the mouse on the node (the pulse's own reasons: a figure
    // the page lands meanwhile wakes the map for itself)
    expect([late.filter((f) => f.k != null && f.k >= 0).length, late.filter((f) => f.why === "hoverpulse").length, (s2.woke.hoverpulse || 0) - (s1.woke.hoverpulse || 0)],
      `three pulses per rest: after the third no dash, no frame the pulse kept going, no wake by its name (${late.length} frames drawn after it)`).toEqual([0, 0, 0])
    expect(await page.evaluate(() => { const a = (window as any).__neural, p = a._lastHoverPulse; return [a._lastHoverLit, p && p.path.length, p && p.k] }),
      "after the third, the node still lit and its way drawn still").toEqual([t.idx, 2, null])
    await asleep(page, 5_000)
    // the mouse leaves for a point the map names nothing at
    const out = await emptyPoint(page)
    expect(out, "premise: a point of the canvas with nothing under it").not.toBeNull()
    await page.mouse.move(out!.x, out!.y)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverLit), { timeout: 2_000 }).toBe(-1)
    const w0 = (await stats(page)).woke.hoverpulse || 0, n0 = (await framesSince(page, 0)).length
    await page.waitForTimeout(5_500)   // two pulses' time, and past the pointer's own 4 s deadline (`userActiveNow`)
    // THE PULSE'S OWN reasons, not "no frame at all": the page may still land a figure (a DOM change wakes the map), and that
    // is no part of this claim (an assertion stricter than its claim goes red on a correct build)
    const after = await framesSince(page, n0)
    expect([((await stats(page)).woke.hoverpulse || 0) - w0, after.filter((f: any) => f.why === "hoverpulse").length], "no pulse woke the map after the leave, nor kept a frame going").toEqual([0, 0])
    expect(await page.evaluate(() => (window as any).__neural._lastHoverPulse)).toBeNull()
    await asleep(page, 10_000)
    await fixedPoint(page)
  })

  // A 1 px JITTER ON THE NODE IS NO NEW REST (HOVER7, the reader's R3 of PR #511's re-check): every move rewrote the rest's
  // time, and the pulses counted from it, so a hand that never quite stops (a trackpad, a mouse on a soft desk) began three
  // more each time. The pulses now count from `_hover.pt`, carried while the hover stays on its node; leaving and coming back
  // starts them again (the claim above, its leave). Jittered back and forth 1 px every 500 ms for 10 s, then still.
  test("hoverpulse: a 1 px jitter on the node is no new rest: three pulses from the first, then the way still, and the map asleep once the mouse stops", async ({ page }) => {
    const t = await mountMove(page)
    await sampleFrames(page)
    await asleep(page)
    await page.mouse.move(t.x, t.y)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverLit), { message: `premise: ${t.id} lit`, timeout: 2_000 }).toBe(t.idx)
    const rest = await page.evaluate(() => (window as any).__neural._hover.pt)
    const held: number[] = []
    for (let i = 1; i <= 20; i++) {
      await page.waitForTimeout(500)
      await page.mouse.move(t.x + (i % 2), t.y)
      held.push(await page.evaluate(() => { const a = (window as any).__neural; return a._hover ? a._hover.idx : -1 }))
    }
    expect(held, "premise: every jitter on the node").toEqual(held.map(() => t.idx))
    const F: { now: number; k: number | null; lit: number; why: string | null }[] = (await page.evaluate(() => (window as any).__neural.__hp)).filter((f: any) => f.now >= rest)
    // a pulse began `k` of its 1.1 s before the frame that shows it: its own start, not the first frame drawn of it. (Until v1.424.3 it was that
    // frame's time: a machine that stood still for 0.2 s as the third pulse began gave it a late start, red on a correct app.)
    const starts = F.filter((f, i) => f.k != null && f.k >= 0 && !(i > 0 && F[i - 1].k != null && F[i - 1].k! >= 0)).map((f) => +(f.now - rest - 1.1 * f.k!).toFixed(3))
    const late = F.filter((f) => f.now >= rest + 6.75)
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: t.id, pulseStarts: starts, framesAfterThird: late.length }) })
    expect([F.length > 0 && F.every((f) => f.lit === t.idx), starts.length >= 2, late.length > 0],
      `premise: the node lit throughout, its pulses drawn, and frames drawn after the third (the jitter's own wakes): ${JSON.stringify(starts)}`).toEqual([true, true, true])
    expect([starts.filter((s) => s > 5.55 + 0.05).length, late.filter((f) => f.k != null && f.k >= 0).length, late.filter((f) => f.why === "hoverpulse").length],
      `a jitter is no new rest: no pulse starts after the third, no dash after it, no frame the pulse kept going (starts ${JSON.stringify(starts)}, ${late.length} frames after the third)`).toEqual([0, 0, 0])
    const w0 = (await stats(page)).woke.hoverpulse || 0
    await asleep(page, 10_000)
    expect([((await stats(page)).woke.hoverpulse || 0) - w0, await page.evaluate(() => { const a = (window as any).__neural, p = a._lastHoverPulse; return [a._lastHoverLit, p && p.path.length, p && p.k] })],
      "the mouse still: asleep, the node still lit and its way drawn still, no wake by the pulse's name").toEqual([0, [t.idx, 2, null]])
    await fixedPoint(page)
  })

  test("hoverpulse under reduced motion: the way drawn still, and the map asleep with it lit", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const t = await mountMove(page)
    await sampleFrames(page)
    await page.mouse.move(t.x, t.y)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverLit), { message: `premise: ${t.id} lit`, timeout: 2_000 }).toBe(t.idx)
    expect(await page.evaluate(() => { const p = (window as any).__neural._lastHoverPulse; return p && [p.path.length, p.k] }), "the way, drawn still").toEqual([2, null])
    // 3 s with the way lit: no frame the pulse kept going, no wake by its name (the pulse's OWN reasons: a figure the page lands
    // meanwhile wakes the map for itself, and is no part of this claim), then asleep with the node still lit
    const w0 = (await stats(page)).woke.hoverpulse || 0
    await page.waitForTimeout(3_000)
    const F = await framesSince(page, 0)
    expect([F.filter((f: any) => f.why === "hoverpulse").length, ((await stats(page)).woke.hoverpulse || 0) - w0],
      `asleep with the still way drawn: frames the pulse kept going, and its wakes (${F.length} frames drawn)`).toEqual([0, 0])
    await asleep(page, 10_000)
    expect(await page.evaluate(() => (window as any).__neural._lastHoverLit), "the node still lit").toBe(t.idx)
    await fixedPoint(page)
  })

  test("hoverpulse: a window that loses focus draws the way still at once, and the map sleeps with the mouse on the node", async ({ page }) => {
    const t = await mountMove(page)
    await sampleFrames(page)
    await page.mouse.move(t.x, t.y)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverLit), { message: `premise: ${t.id} lit`, timeout: 2_000 }).toBe(t.idx)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverPulse?.k ?? -1), { message: "premise: the first pulse under way", timeout: 3_000 }).toBeGreaterThanOrEqual(0)
    const w0 = (await stats(page)).woke.hoverpulse || 0
    const n0 = await page.evaluate(() => { window.dispatchEvent(new Event("blur")); return (window as any).__neural.__hp.length })
    await page.waitForTimeout(6_000)   // two more pulses' time
    const F = await framesSince(page, n0)
    expect([F.filter((f: any) => f.k != null && f.k >= 0).length, F.filter((f: any) => f.why === "hoverpulse").length, ((await stats(page)).woke.hoverpulse || 0) - w0],
      `after the blur: no dash, no frame the pulse kept going, no wake by its name (${F.length} frames drawn)`).toEqual([0, 0, 0])
    expect(await page.evaluate(() => { const a = (window as any).__neural, p = a._lastHoverPulse; return [a._lastHoverLit, p && p.k] }), "the node still lit, its way still").toEqual([t.idx, null])
    await asleep(page, 5_000)
    await fixedPoint(page)
  })

  test("hoverpulse: an element that comes under the still mouse ends the light and the pulse, and the map sleeps", async ({ page }) => {
    const t = await mountMove(page)
    await sampleFrames(page)
    await page.mouse.move(t.x, t.y)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastHoverPulse?.k ?? -1), { message: `premise: ${t.id} lit, its first pulse under way`, timeout: 3_000 }).toBeGreaterThanOrEqual(0)
    // a box mounted in the map's wrap under the mouse (as a card, a menu or a sheet the app mounts there): no move comes
    const n0 = await page.evaluate((p) => {
      const a = (window as any).__neural, d = document.createElement("div")
      Object.assign(d.style, { position: "fixed", left: `${p.x - 60}px`, top: `${p.y - 60}px`, width: "120px", height: "120px", background: "#222", zIndex: "50" })
      d.setAttribute("data-probe-box", ""); a.wrapRef.current.appendChild(d)
      return a.__hp.length
    }, t)
    expect(await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.hasAttribute("data-probe-box"), t), "premise: the box under the mouse").toBe(true)
    await expect.poll(() => page.evaluate(() => { const a = (window as any).__neural; return [a._hover ? a._hover.idx : -1, a._lastHoverLit, a._lastHoverPulse] }),
      { message: "under the box: no rest, nothing lit, no pulse", timeout: 2_000 }).toEqual([-1, -1, null])
    await asleep(page, 5_000)
    const w0 = (await stats(page)).woke.hoverpulse || 0
    await page.waitForTimeout(3_000)
    const F = await framesSince(page, n0)
    expect([F.filter((f: any) => f.k != null && f.k >= 0 && f.now > (F[0]?.now ?? 0) + 0.2).length, ((await stats(page)).woke.hoverpulse || 0) - w0], "no pulse beneath it, no wake by its name").toEqual([0, 0])
    await fixedPoint(page)
  })

  // ── the movers of READER & CHROME (v1.395.0, PR #513), in production mode (header, 11 and 12) ──────────────────────────
  /** the legend's key as the screen has it (`updateUiShift`, its one writer), and the map's clock */
  const legend = (page: Page) => page.evaluate(() => {
    const a = (window as any).__neural, k = a.legendRef.current as HTMLElement, ks = getComputedStyle(k)
    return { gone: k.hasAttribute("data-gone"), away: k.hasAttribute("data-away"), alone: !!a._mapAlone(), keyVis: ks.visibility, keyOp: +ks.opacity, at: a._legendAt, now: a.now, dueT: a._dueT }
  })

  // THE ROLL'S PULSE (U272 b, v1.403.0; claim 16): over the boot's own roll, its hand dealt and the map asleep as it waits for a
  // pick, a mouse resting on a dealt move lights nothing (ESC2) and is sent the hover's pulse from where you stand: three, each
  // on frames of its own, woken by the pulse's name and asleep between; once spent NOTHING is left drawn across the hand (no
  // still way, `from` unset) and the map sleeps with the mouse on the move; once the mouse leaves, no pulse wakes it. RP1 (the
  // roll's pulse off) red at "the roll's pulse sent"; RP3 (the still way drawn once spent) red at "nothing left drawn".
  test("rollpulse: over a roll's dealt hand a resting mouse on a move is sent three pulses from where you stand, nothing lit, the map asleep between them and after", async ({ page }) => {
    await boot(page)
    expect(await handSettles(page), "premise: the page's hand settled").toBeGreaterThanOrEqual(0)
    const t = await page.evaluate(() => {
      const a = (window as any).__neural, c = a.canvas.getBoundingClientRect(), sc = a.W / a.cam.vw, f = a.currentPos, keep = a._hover, out: any[] = []
      if (a.paused || a._roam || !(a.optionIdxs || []).length) return { premise: [!!a.paused, !!a._roam, (a.optionIdxs || []).length] }
      const S = (q: any, y: number) => ({ x: a.W / 2 + (q.x - a.cam.cx) * sc, y: a.H / 2 + (y - a.cam.cy) * sc }), f0 = S(a.nodes[f], a.nodes[f].y)
      try {
        for (const i of a.optionIdxs) {
          const n = a.nodes[i], hp = a._hoverPath(f, i)
          if (!hp || hp.length !== 2) continue
          const p = S(n, a._LY(n)), e = S(n, n.y)
          if (p.x < 20 || p.y < 20 || p.x > a.W - 20 || p.y > a.H - 20) continue
          if (!a._onMap(document.elementFromPoint(c.left + p.x, c.top + p.y))) continue
          a._hover = null; a._updateHover({ type: "probe", clientX: c.left + p.x, clientY: c.top + p.y, pointerType: "mouse" })
          if (a._hover && a._hover.idx === n.idx) out.push({ idx: n.idx, id: n.id, x: c.left + p.x, y: c.top + p.y, len: Math.hypot(e.x - f0.x, e.y - f0.y) })
        }
      } finally { a._hover = keep }
      out.sort((p, q) => q.len - p.len)
      return out.find((o) => o.len >= 80) || null
    })
    expect(t && !(t as any).premise ? "found" : JSON.stringify(t), "premise: the roll in play, a dealt move on screen with an edge from where you stand, 80 px or more away").toBe("found")
    const m = t as { idx: number; id: string; x: number; y: number; len: number }
    await sampleFrames(page)
    await browserFrames(page)
    await wakesBy(page, "input", () => page.mouse.move(m.x, m.y))
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastRollPulse), { message: `the roll's pulse sent to ${m.id}`, timeout: 2_000 }).toBe(m.idx)
    const s0 = await stats(page), rest = await page.evaluate(() => (window as any).__neural._hover.pt)
    await page.waitForTimeout(7_200)   // three pulses: 0.35, 2.95 and 5.55 s after the rest, each 1.1 s along
    const s1 = await stats(page)
    await page.waitForTimeout(3_300)   // a fourth would start at 8.15 s
    const s2 = await stats(page)
    const all: any[] = await page.evaluate(() => (window as any).__neural.__hp)
    const F = all.filter((f) => f.now >= rest && f.now < rest + 7.2), late = all.filter((f) => f.now >= rest + 6.75)
    const flights: any[][] = []
    F.forEach((f, i) => { if (f.k != null && f.k >= 0) { if (!(i > 0 && F[i - 1].k != null && F[i - 1].k >= 0)) flights.push([]); flights[flights.length - 1].push(f) } })
    const seen = flights.map((fl) => ({ at: +(fl[0].now - rest).toFixed(3), k0: +fl[0].k.toFixed(3), k1: +fl[fl.length - 1].k.toFixed(3), frames: fl.length, gap: +Math.max(0, ...fl.slice(1).map((f, i) => f.now - fl[i].now)).toFixed(3) }))
    test.info().annotations.push({ type: "measured", description: JSON.stringify({ node: m.id, flights: seen, woke: s1.woke }) })
    expect(F.every((f) => f.lit === -1), "nothing lit over the roll, the whole while").toBe(true)
    expect(seen.length, `three pulses: ${JSON.stringify(seen)}`).toBe(3)
    wholeWay(await pulsesOf(page, rest))
    expect((s1.woke.hoverpulse || 0) - (s0.woke.hoverpulse || 0), `woken by its own name: ${JSON.stringify(s1.woke)}`).toBeGreaterThanOrEqual(2)
    expect([late.filter((f) => f.k != null && f.k >= 0).length, late.filter((f) => f.why === "hoverpulse").length, (s2.woke.hoverpulse || 0) - (s1.woke.hoverpulse || 0)],
      "after the third: no dash, no frame the pulse kept going, no wake by its name").toEqual([0, 0, 0])
    expect(await page.evaluate(() => { const a = (window as any).__neural, p = a._lastHoverPulse; return [a._lastHoverLit, a._lastRollPulse, p && p.path.length, p && p.k, p && p.from ? 1 : 0] }),
      "spent, the mouse still on the move: nothing lit, the way published with no phase, nothing left drawn").toEqual([-1, m.idx, 2, null, 0])
    await asleep(page, 5_000)
    const out = await emptyPoint(page)
    expect(out, "premise: a point of the canvas with nothing under it").not.toBeNull()
    await page.mouse.move(out!.x, out!.y)
    await expect.poll(() => page.evaluate(() => (window as any).__neural._lastRollPulse), { timeout: 2_000 }).toBe(-1)
    const w0 = (await stats(page)).woke.hoverpulse || 0, n0 = (await framesSince(page, 0)).length
    await page.waitForTimeout(5_500)
    const after = await framesSince(page, n0)
    expect([((await stats(page)).woke.hoverpulse || 0) - w0, after.filter((f: any) => f.why === "hoverpulse").length], "no pulse woke the map after the leave, nor kept a frame going").toEqual([0, 0])
    await asleep(page, 10_000)
    await fixedPoint(page)
  })

  test("the legend's key goes 3 s after its first frame, on a map asleep when they end", async ({ page }) => {
    await boot(page, { legend: true })
    // THE FIRST MAP: the key was on screen from the boot's first frames and went at its 3 s (`_legendAt`), the map awake through
    // them (the opening and the first landing). REMOVED (WINBAR3, v1.415.0): "the Win/Lose bar is not put away with the key (M3)"
    // here and "the Win/Lose bar stays (M3)" on the bare map below; there is no bar (winbar-retired.spec.ts: the free map, a roll)
    const k = await page.evaluate(() => (window as any).__keyS)
    expect(k.shown, `the key shows on the first map (${JSON.stringify(k)})`).not.toBeNull()
    expect(k.gone - k.at, `the key is gone at its 3 s on the first map (${JSON.stringify(k)})`).toBeGreaterThan(2.98)
    expect(k.gone - k.at, `the key is gone at its 3 s on the first map (${JSON.stringify(k)})`).toBeLessThan(3.3)
    // THE BARE MAP: Esc leaves the roll (free roam), the map alone, where the key would show but for its 3 s; asleep with no
    // deadline pending (`_dueT`: `userActiveNow`'s 4 s after the key press is the last), so only the key's own can wake it below
    await page.keyboard.press("Escape")
    await page.waitForFunction(() => { const a = (window as any).__neural; return a._roam && a._zz != null && a._dueT === Infinity }, null, { timeout: 20_000 })
    const r = await legend(page)
    // (asked of the map itself since v1.416.2: `data-away` is written only while the key can still show, and keeps its last value after)
    expect(r.alone && r.gone && r.keyVis === "hidden", `premise: the map alone, the key gone for the visit (${JSON.stringify(r)})`).toBe(true)
    // A KEY WHOSE 3 S END ON A SLEEPING MAP. No boot measured sleeps inside them ("/" at 6.8 s, an article at 3.7 s with the key
    // already away, a legal page never), so its first frame is taken again here (`_legendAt`): its attribute lifted from outside
    // a frame wakes the map once ("dom"), and that frame is the key's first
    await page.evaluate(() => {
      const a = (window as any).__neural, k = a.legendRef.current as HTMLElement; a.__goneAt = null
      new MutationObserver(() => { if (k.hasAttribute("data-gone") && a.__goneAt == null) a.__goneAt = { t: performance.now() / 1000, woke: { ...a._fr.woke } } })
        .observe(k, { attributes: true, attributeFilter: ["data-gone"] })
      a._legendAt = 0; k.removeAttribute("data-gone")
    })
    await expect.poll(async () => { const s = await legend(page); return !s.gone && !s.away && s.keyVis === "visible" && s.keyOp > 0.9 },
      { message: "premise: the key shows again, on the map alone", timeout: 3_000 }).toBe(true)
    // ...and the map falls asleep inside its 3 s (the fade in and its CSS window, ~0.7 s)
    await asleep(page, 2_500)
    const s0 = await legend(page), d0 = (await stats(page)).woke.due || 0
    expect(s0.now - s0.at, `premise: asleep before the key's 3 s end (${JSON.stringify(s0)})`).toBeLessThan(2.8)
    // THE CLAIM: the key goes at its 3 s, on a map asleep when they end
    await expect.poll(() => page.evaluate(() => (window as any).__neural.__goneAt != null),
      { message: "the key is gone 3 s after its first frame, on a map asleep when they end", timeout: 5_000 }).toBe(true)
    const g = await page.evaluate(() => (window as any).__neural.__goneAt)
    expect(g.t - s0.at, `gone at its 3 s, neither before nor late (${JSON.stringify({ g, s0 })})`).toBeGreaterThan(2.98)
    expect(g.t - s0.at, `gone at its 3 s, neither before nor late (${JSON.stringify({ g, s0 })})`).toBeLessThan(3.4)
    // ...on the map's own deadline: it slept with the key's 3 s as its next (`_dueT`), and that woke it ("due")
    expect(Math.abs(s0.dueT - s0.at - 3), `the sleeping map's next deadline is the key's 3 s (${JSON.stringify(s0)})`).toBeLessThan(1e-6)
    expect(g.woke.due || 0, `woken for it by its deadline: ${JSON.stringify(g.woke)}`).toBe(d0 + 1)
    await asleep(page, 5_000)
    const e = await legend(page)
    expect(e.gone && e.keyVis === "hidden", `the key is hidden for the visit (${JSON.stringify(e)})`).toBe(true)
    await staysAsleep(page, 1000)
    await fixedPoint(page)
  })

  test("a press on the bare map beside the open drawer closes it, the map sliding back over its ease, and the roll goes on", async ({ page }) => {
    await boot(page)
    const read = () => page.evaluate(() => { const a = (window as any).__neural, xs: number[] = a.__xs; let jump = 0; for (let i = 1; i < xs.length; i++) jump = Math.max(jump, Math.abs(xs[i] - xs[i - 1])); return { n: xs.length, first: xs[0], last: xs[xs.length - 1], jump, left: a._paneLayout().left, shown: a.deckShown, roll: !a._roam && a.currentPos != null && !!a._landEl?.isConnected } })
    const logo = (await page.locator(".ng-logo").boundingBox())!
    await page.mouse.click(logo.x + logo.width / 2, logo.y + logo.height / 2)
    await asleep(page, 15_000)
    const left = await page.evaluate(() => (window as any).__neural._paneLayout().left)
    expect(left, "premise: the drawer is open, on the left (desktop)").toBeGreaterThan(200)
    // a spot of the bare map beside it: the canvas there, and no place the map names under the pointer (its own hit test)
    let spot: { x: number; y: number } | null = null
    for (const [fx, fy] of [[0.55, 0.2], [0.85, 0.25], [0.6, 0.8], [0.9, 0.7], [0.7, 0.15], [0.5, 0.85]]) {
      const x = left + (1440 - left) * fx, y = 900 * fy
      if (!(await page.evaluate(([x, y]) => (window as any).__neural._onMap(document.elementFromPoint(x, y)), [x, y]))) continue
      await page.mouse.move(x, y)
      await asleep(page, 15_000)
      if (await page.evaluate(() => { const h = (window as any).__neural._hover; return !h || !(h.idx >= 0) })) { spot = { x, y }; break }
    }
    expect(spot, "premise: a spot of the bare map beside the drawer").not.toBeNull()
    await page.waitForFunction(() => { const a = (window as any).__neural; return a._zz != null && a._dueT === Infinity }, null, { timeout: 20_000 })
    await recordSlide(page)
    await page.mouse.down(); await page.mouse.up()
    await asleep(page, 15_000)
    const c = await read()
    expect(c.shown, `the press closed the drawer (UXLAB #25, U259 a) (${JSON.stringify(c)})`).toBe(false)
    expect(c.roll, `...and only the drawer: the roll goes on (M2) (${JSON.stringify(c)})`).toBe(true)
    expect(Math.abs(c.first - c.last - left / 2), `the map slid back by half the drawer (${JSON.stringify(c)})`).toBeLessThan(3)
    expect(c.jump, `no frame of the slide back jumps (${JSON.stringify(c)})`).toBeLessThan(45)
    await staysAsleep(page, 1000)
    await fixedPoint(page)
  })

  /** the reader's index (its band, `layoutNow`; its fade, `indexFade`) */
  const index = (page: Page) => page.evaluate(() => {
    const t = document.querySelector(".ng-reader-toc") as HTMLElement | null, r = t && t.getBoundingClientRect()
    return t && r ? { shown: !t.hidden && r.height > 0 && getComputedStyle(t).visibility === "visible", over: t.scrollHeight - t.clientHeight, scroll: t.scrollTop,
      fade: t.getAttribute("data-toc-fade"), x: r.left + r.width / 2, y: r.top + r.height / 2 } : null
  })

  test("an article and its index on screen: the map sleeps, the reader's layout and the index's fade waking nothing at rest", async ({ page }) => {
    await boot(page, { path: "/Positions/Side-Control/Bottom" })
    await expect(page.locator('[data-reader][data-reader-ready="true"]'), "premise: the article is open").toBeVisible()
    await expect.poll(async () => (await index(page))?.shown, { message: "premise: its index stands beside it", timeout: 10_000 }).toBe(true)
    const settled = await handSettles(page)
    expect(settled, "premise: the page's hand settles, the map asleep through a quiet second").toBeGreaterThanOrEqual(0)
    await staysAsleep(page, 1500)
    await fixedPoint(page)
    // A SHORT SCREEN: the rows overflow the band, and its foot fades
    await page.setViewportSize({ width: 1440, height: 520 })
    // the band laid out at 520 before the sleep is read: `asleep` alone can resolve on the sleep from BEFORE the resize (the
    // reader lays out from its ResizeObserver a frame or two later), and the read below then saw the band at 900 (LAB ANSWER 9
    // a's round, 8 Dec 2026, --workers=1: red 5 of 25, over 0, no fade, `asleep` back 17-20 ms after the resize with 0-1 frames
    // drawn; the band laid out unasked by 75-80 ms, over 63, "b"). The read and its claims below are unchanged; with this wait
    // 20 of 20 and the file 22 of 22 at --workers=1, and MF (header, 13) still red at 1440x520 (dom 13).
    await expect.poll(async () => (await index(page))!.over, { message: "the band laid out at 1440x520", timeout: 5_000 }).toBeGreaterThan(40)
    await asleep(page, 15_000)
    const i0 = (await index(page))!
    expect(i0.over, `premise: the rows overflow the band at 1440x520 (${JSON.stringify(i0)})`).toBeGreaterThan(40)
    expect(i0.fade, "its foot fades").toBe("b")
    await staysAsleep(page, 1000)
    // SCROLLED by a wheel over it: both edges fade (written on its own scroll), and the map falls asleep again
    await page.mouse.move(i0.x, i0.y)
    await page.mouse.wheel(0, 20)
    await expect.poll(async () => (await index(page))!.fade, { message: "scrolled a little: both edges fade", timeout: 3_000 }).toBe("tb")
    await asleep(page, 15_000)
    await staysAsleep(page, 1500)
    await fixedPoint(page)
  })

  test("a section that arrives late: laid out where the article stands, and the map sleeps again (PR #519's Related principles)", async ({ page }) => {
    // PR #519 (dev v1.393.0) draws a technique's article without waiting for the concepts index and lands its Related principles
    // when it comes (the reader's lateLinks lays out the card, its index row, one `layoutNow`, the held line put back by a scroll of the reader).
    // Held here until the map has slept with the article up, then released: the reader's layout and its scroll wake the map
    // as any page change does, and it sleeps again; at rest, nothing it brought keeps a frame going.
    let release!: () => void
    const gate = new Promise<void>((done) => { release = done })
    await boot(page, { path: "/Transitions/Hip-Bump-Sweep/Attacker", held: () => page.route("**/static/neural/concepts.json", async (r) => { await gate; await r.fallback() }) })
    await expect(page.locator('[data-reader][data-reader-ready="true"]'), "premise: the article is open").toBeVisible()
    const LINKS = '[data-reader-body] > .ng-section-card[data-section-type="principle-links"]'
    expect(await page.locator(LINKS).count(), "premise: drawn without its Related principles, the index held").toBe(0)
    await expect.poll(async () => (await index(page))?.shown, { message: "premise: its index stands beside it", timeout: 10_000 }).toBe(true)
    const settled = await handSettles(page)
    expect(settled, "premise: the page's hand settles, the map asleep through a quiet second").toBeGreaterThanOrEqual(0)
    await staysAsleep(page, 1000)
    const rows0 = await page.locator(".ng-reader-toc-row").count()
    release()
    await expect(page.locator(LINKS), "the section arrives").toHaveCount(1)
    await expect.poll(() => page.locator(".ng-reader-toc-row").count(), { message: "its index row with it" }).toBe(rows0 + 1)
    await asleep(page, 15_000)
    await staysAsleep(page, 1500)
    await fixedPoint(page)
  })
})
