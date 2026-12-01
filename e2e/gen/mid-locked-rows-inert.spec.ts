/* @hyperspace {"theme":"unlock-economy","L":"curriculum-mid","F":"belt-path","B":"guard-limit"} @invariant "Evidence gates are enforced on ACTIONS, not styling: an unsatisfied unit's checkpoint button is disabled and a direct startCheckpoint call is economically inert (no checkpoint_start, no quiz, zero new beats), the unready capstone button is disabled and a direct startBeltTest call arms nothing (no belt_test_start, no _beltTest) — while lesson buttons are deliberately ungated and always open their INLINE study (v1.105.2: read-in-place + pane-aware locate — never a pane takeover)." */
import { test, expect } from "@playwright/test"
import { journey } from "../dsl"
import { curriculumMid, CURRICULUM } from "./personas"

/**
 * EVIDENCE GATES ARE ECONOMICALLY INERT — v1.74 retired the lock model (every track and
 * every lesson is open from day one); what remains gated is the checkpoint (needs every
 * live lesson done) and the capstone (needs every unit checkpoint). Those gates must gate
 * the ACTION, not just paint the button gray: a mid-curriculum white belt drives straight
 * into both shut gates — disabled-button DOM clicks AND ungated direct method calls — and
 * NOTHING moves: no deck, no session, no camera fly, no quiz, no test armed, zero new beats.
 *
 * Mechanism under test (neural/src/app.src.jsx + challenge-ui.src.js):
 *   - challengeCurriculumElement wires every checkpoint/capstone button's click handler
 *     UNCONDITIONALLY — the `disabled` property is the only DOM-level gate (a native
 *     el.click() on a disabled button dispatches nothing).
 *   - SHARP EDGE this spec exists for: the DEEPER gates. startCheckpoint re-checks
 *     `live.every(lessonDone)` and returns BEFORE its fx beat; startBeltTest re-checks
 *     `belt.units.every(unitComplete)` and returns BEFORE belt_test_start. A regression
 *     that drops either internal gate would let a stale/forged DOM click (or console call)
 *     start an unearned quiz or capstone; the direct-call legs catch it.
 *   - Lessons are deliberately UNGATED (v1.74 open-model): no [data-lesson] button is ever
 *     disabled, and openLessonStudy has no internal gate — clicking any lesson opens study.
 *     The two lesson-control legs pin that inversion (done U0 lesson + untouched U2 lesson).
 *   - Evidence lineage under curriculumMid: U0 complete (lessons + checkpoint seeded), U1
 *     half-drilled (no checkpoint) → U2's checkpoint is evidence-shut, and the white
 *     capstone (needs ALL unit checkpoints) is shut too.
 *   - Timing: openExplorer auto-pauses the game so the decision clock is frozen —
 *     advance(400) after each inert leg can surface no expiry_warning / auto_pick ambient
 *     beats, making beats.length delta 0 STRICTLY assertable.
 *
 * Rigs: none beyond land()'s built-ins (ai-skill/role/max-moves) — the challenges render
 * draws no RNG. All keys derive from the served curriculum fixture, never hardcoded.
 *
 * v1.70 re-validation note kept: the seed sets settings.landQuestions=false (no unrigged
 * land-mc-* draws), and clearLandCard() runs after land() before the explorer opens — the
 * unstyled landing card would otherwise intercept clicks on the top rows under the
 * harness's hermetic font-abort (probe-verified not user-facing).
 */

const WHITE: any = CURRICULUM.belts[0]
const U0: any = WHITE.units[0]
const U1: any = WHITE.units[1]
const U2: any = WHITE.units[2]
const U2_KEY = `${WHITE.id}/${U2.id}`
// first U2 lesson live in the default gi frame — its openability is then attributable to
// the open-model alone (the unit's checkpoint is shut, yet the lesson opens)
const OPEN_LESSON: string = (U2.lessons.find((l: any) => (l.frames || ["gi", "nogi"]).includes("gi")) || {}).deckKey
// unlocked-U0 delivery control: done lessons KEEP their handlers too
const CONTROL_LESSON: string = U0.lessons[0].deckKey

test("mid-curriculum: shut checkpoint/capstone gates are inert to clicks AND direct calls — gates gate actions, not styling", async ({
  page,
}) => {
  // ── curriculum facts the evidence lineage leans on — fail loudly here if the corpus shifts ──
  expect(WHITE.units.length, "white defines units 0/1/2 for the frontier").toBeGreaterThanOrEqual(3)
  expect(OPEN_LESSON, "U2 defines a gi-live lesson to click").toBeTruthy()
  expect(CONTROL_LESSON, "U0 defines the done control lesson").toBeTruthy()
  expect(CONTROL_LESSON, "control and untouched lessons are distinct decks").not.toBe(OPEN_LESSON)
  expect((U0.lessons[0].frames || ["gi", "nogi"]).includes("gi"), "control lesson live in default gi frame").toBe(true)
  expect(WHITE.test, "white defines a capstone test block (the shut capstone button)").toBeTruthy()

  const j = journey(page)
  const seed: any = curriculumMid()
  seed.settings.landQuestions = false // v1.68 landing MC off — no unrigged draws, no land beats
  await j.boot("/", { initialState: seed })
  await j.land("Mount Top")
  // drop the v1.68 landing card — harness-only obstruction over the top rows (see header)
  await page.evaluate(() => (window as any).__neural.clearLandCard())

  // open the explorer's CHALLENGES view (curriculum loaded → challenges is the default mode);
  // openExplorer auto-pauses the game — the freeze that makes beat-count strictness safe
  // Drawer (U51 e / U56 e): open the corridor explicitly; opening the drawer alone shows the home list.
  await j.openCorridor() // v1.287.0: the Path row left the drawer; its corridor is Master the game's, opened by its row (the DSL's one door)
  await expect(page.locator("[data-view]").first()).toBeVisible()
  await j.expectBeat("challenges_opened")
  // THE PANE'S SLIDE MOVES camTarget ON ITS OWN (v1.189.0 4f41a4ccc "Keep gameplay beside the
  // learning pane"): `updateCamera` re-applies `_paneCameraTarget` every frame, shifting cx by
  // the pane's EASED width (`uiShift`, τ 0.4s, snapped within 0.001). A baseline taken mid-slide
  // read that ambient drift as a fly — measured with NO click: cx -245.8 → -257.4 → -261.6 →
  // -263.2 → -263.8 → -264.0 over 6×400ms, zero new beats. Settle the slide FIRST, and prove it
  // settled, so every leg below still measures only what ITS action moved (same claim).
  for (let k = 0; k < 40; k++) {
    if (await page.evaluate(() => (window as any).__neural.uiShift === 1)) break
    await j.advance(400)
  }
  expect(await page.evaluate(() => (window as any).__neural.uiShift), "pane slide settled before the baseline").toBe(1)

  // ── guard the lineage: U0 cleared, U1 the open frontier, U2's gate + the capstone SHUT ──
  const cp = (uk: string) => page.locator(`[data-checkpoint="${uk}"]`).first()
  expect(await cp(`${WHITE.id}/${U0.id}`).textContent(), "U0 checkpoint cleared (seeded)").toContain("cleared")
  expect(await cp(`${WHITE.id}/${U1.id}`).textContent(), "U1 not cleared (the frontier)").not.toContain("cleared")
  expect(await cp(U2_KEY).isDisabled(), "U2 checkpoint button evidence-shut").toBe(true)
  expect(await cp(U2_KEY).textContent(), "U2 checkpoint not cleared").not.toContain("cleared")
  const capBtn = page.locator(`[data-capstone="${WHITE.id}"] button`).first()
  expect(await capBtn.isDisabled(), "white capstone button shut (needs every unit checkpoint)").toBe(true)
  // the open-model half: NO lesson button anywhere is disabled — lessons are ungated by design
  expect(await page.locator("[data-lesson][disabled]").count(), "zero disabled lesson buttons").toBe(0)

  // ── economic baseline ──
  const snap = () =>
    page.evaluate(() => {
      const a = (window as any).__neural
      return {
        deckOpen: !!a.deckOpen,
        deck: !!a.deck, // v1.76.0: deckOpen is the PANE rail; a live deck marks study takeover
        posKey: a._posKey ?? null,
        camCx: a.camTarget.cx,
        camCy: a.camTarget.cy,
        // a STUDY session the probes could start (Master the game's own session holds the corridor since v1.287.0, and is not one)
        session: !!(a._session && !a._session.practice),
        checkpoint: !!a._checkpoint,
        beltTest: !!a._beltTest,
        beats: (a.beats || []).length,
        paused: !!a.paused,
      }
    })
  const base = await snap()
  expect(base.paused, "explorer auto-paused the clock — advance() can't tick the decision timer").toBe(true)
  // v1.76.0: the merged pane IS open (deckOpen = the pane rail) — study takeover is the gate
  expect(base.deckOpen, "the merged pane is open for browsing").toBe(true)
  expect(base.deck, "no study deck open before the probes").toBe(false)
  expect(base.session, "no study session before the probes").toBe(false)
  expect(base.checkpoint, "no checkpoint quiz before the probes").toBe(false)
  expect(base.beltTest, "no belt test armed before the probes").toBe(false)
  expect(base.posKey, "control deck is not already the current deck").not.toBe(CONTROL_LESSON)

  const expectInert = async (what: string) => {
    const post = await snap()
    expect(post.deck, `${what}: no study takeover`).toBe(false)
    expect(post.posKey, `${what}: _posKey unchanged`).toBe(base.posKey)
    expect(Math.abs(post.camCx - base.camCx), `${what}: no camera fly (cx)`).toBeLessThanOrEqual(1)
    expect(Math.abs(post.camCy - base.camCy), `${what}: no camera fly (cy)`).toBeLessThanOrEqual(1)
    expect(post.session, `${what}: no session started`).toBe(false)
    expect(post.checkpoint, `${what}: no checkpoint quiz`).toBe(false)
    expect(post.beltTest, `${what}: no belt test armed`).toBe(false)
    expect(post.beats, `${what}: STRICTLY zero new beats`).toBe(base.beats)
    // every real success path either takes the pane over (openLessonStudy, startCheckpoint —
    // study takeover hides the tab nav) or closes it (startBeltTest) — the nav staying
    // visible is itself gate-held proof
    await expect(page.locator("[data-view]").first(), `${what}: tab nav still visible`).toBeVisible()
  }

  // ── leg 1a: native click on the DISABLED U2 checkpoint button (dispatches nothing) ──
  await page.evaluate((uk) => {
    const el = document.querySelector(`[data-checkpoint="${uk}"]`) as HTMLButtonElement
    el.click()
  }, U2_KEY)
  await j.advance(400)
  await expectInert("disabled checkpoint click")

  // ── leg 1b: the DEEPER gate — an ungated direct startCheckpoint call is refused inside ──
  await page.evaluate(([beltId, unitId]) => {
    const a = (window as any).__neural
    const belt = a.curriculum.belts.find((b: any) => b.id === beltId)
    a.startCheckpoint(beltId, belt.units.find((u: any) => u.id === unitId))
  }, [WHITE.id, U2.id] as const)
  // a gate-less startCheckpoint defers on COLD decks (hydrateDecks → re-entry), so without this
  // settle the unearned quiz started one leg LATE and the red was blamed on the capstone click
  // (gate-drop mutant d-mut2-gate, measured). Settle, so this leg owns its own verdict.
  await j.decksSettled()
  await j.advance(400)
  await expectInert("direct startCheckpoint call")

  // ── leg 2a: native click on the DISABLED capstone button ──
  await page.evaluate((beltId) => {
    const el = document.querySelector(`[data-capstone="${beltId}"] button`) as HTMLButtonElement
    el.click()
  }, WHITE.id)
  await j.advance(400)
  await expectInert("disabled capstone click")

  // ── leg 2b: the DEEPER gate — an ungated direct startBeltTest call is refused inside ──
  await page.evaluate((beltId) => (window as any).__neural.startBeltTest(beltId), WHITE.id)
  await j.advance(400)
  await expectInert("direct startBeltTest call")

  // beat-name census across the whole gated phase: the gated beats never fired at all
  const beats = await j.beats()
  expect(beats.filter((b) => b.beat === "checkpoint_start"), "no checkpoint_start ever").toHaveLength(0)
  expect(beats.filter((b) => b.beat === "belt_test_start"), "no belt_test_start ever").toHaveLength(0)

  // ── delivery control A (red-proof in green): the done U0 lesson's SAME click machinery
  //    is ALIVE — the inert legs above weren't vacuous. v1.105.2: the row's verb is INLINE
  //    read + pane-aware locate now (no takeover), so "alive" means the mini-deck opened. ──
  await page.locator(`[data-lesson="${CONTROL_LESSON}"]`).first().click()
  await j.advance(400)
  expect(
    await page.evaluate((dk) => !!document.querySelector(`[data-mini-deck="${dk}"], [data-mini-deck-state]`), CONTROL_LESSON),
    "control A: done lesson opened its inline Q&A",
  ).toBe(true)
  // a takeover is a deck, a checkpoint or the study view; Master the game, which holds the corridor since v1.287.0, is itself a
  // session and stays on screen
  expect(
    await page.evaluate(() => { const a = (window as any).__neural; return !!(a.deck || a._checkpoint || a._studyOpen) || !a._practiceInDrawer() }),
    "control A: and never took the pane over",
  ).toBe(false)

  // ── delivery control B (the open-model inversion): an UNTOUCHED U2 lesson opens too —
  //    its unit's checkpoint is shut, yet the lesson is deliberately ungated ──
  // PUX1 (v1.347.0): control A's lesson opened as Master the game's card, and the card view keeps the shelf behind ≡ in the
  // navigation; the player reaches U2's row the way the page offers it, ≡, the shelf still unfolded (`s.beltsOpen`). The claim
  // is unchanged: the untouched lesson's row is live and opens its inline Q&A. (Until PUX1 the shelf stayed under the card.)
  await j.masterList()
  await page
    .locator(`.ng-challenge-group:has([data-lesson="${OPEN_LESSON}"])`)
    .first()
    .evaluate((el) => ((el as HTMLDetailsElement).open = true)) // U2's group is collapsed by default
  await page.locator(`[data-lesson="${OPEN_LESSON}"]`).first().click()
  await j.advance(400)
  expect(
    await page.evaluate((dk) => !!document.querySelector(`[data-mini-deck="${dk}"], [data-mini-deck-state]`), OPEN_LESSON),
    "control B: untouched lesson opened its inline Q&A too",
  ).toBe(true)
})
