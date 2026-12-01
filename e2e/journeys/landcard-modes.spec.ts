// == HARNESS CONSTRAINT: NO TESTED CONFIGURATION REPRODUCES PRODUCTION (D-D-05, corrected D-D-06) ==
//
// This spec requests 3 route(s) emitted TWICE - as `X.html` AND `X/index.html` - and the two are
// DIFFERENT DOCUMENTS, not copies (different `data-slug`; the folder copy usually lacks
// `#page-graph-data`). Which one you get depends on the server, and NO server we have tested
// serves what production serves:
//
//   production                  /X -> FLAT     /X/ -> FOLDER    both 200, NEITHER redirects
//   `serve` (ALL TEN configs)   /X -> FOLDER   /X/ -> FOLDER    /X.html -> 301 to /X -> FOLDER
//   `dev-serve.mjs`, NORMALLY   /X -> FOLDER   /X/ -> FOLDER    IDENTICAL - see below
//   `dev-serve.mjs`, PAIRED     /X -> FLAT     /X/ -> FOLDER    <- this one MATCHES production
//
// DEV-SERVE DOES NOT MATCH PRODUCTION, AND READING ITS SOURCE SUGGESTS IT DOES. `resolveHtml`
// (`scripts/dev-serve.mjs:352-363`) really does try `X.html` first for a bare route - but it has
// exactly ONE call site, `:387`, inside the paired-session branch guarded by `pairedToken()`. The
// normal static path is `:415`, `serveHandler(req, res, {public: STATIC_ROOT, etag: true})` -
// serve-handler, the SAME library `serve` uses, with cleanUrls left at default on purpose
// (`:412-413`: "cleanUrls and directoryListing are already serve-handler defaults - don't
// override"). THREE PEOPLE READ THAT FUNCTION AND NONE CHECKED WHETHER IT RUNS. CLAUDE.md 6.8:
// verifying that code says the right thing is not verifying that it executes.
//
// AND IT IS NOT A STABLE PROPERTY OF A MODE - IT IS A LIVE FLIP ON A 2-SECOND POLL.
// `pairedToken()` (`:211-217`) caches for 2000 ms and re-reads `e2e/paired/.session/bridge-token`
// on expiry, so dev-serve's URL RESOLUTION CHANGES WITHIN TWO SECONDS of that file appearing or
// vanishing, on a running server, with no restart. Note the DIRECTION: paired ON -> resolveHtml ->
// bare serves the FLAT file -> MATCHES PRODUCTION. Paired OFF -> serve-handler -> bare serves the
// FOLDER copy. SO ATTACHING THE DEBUGGER MAKES THE SERVER MORE FAITHFUL, NOT LESS - a defect that
// exists only in the folder copy would VANISH the moment someone attached paired debugging to
// investigate it, and return when they detached. The discrepancy hides from the one tool that
// would find it.
//
// SO THE ASSERTIONS BELOW RUN AGAINST THE FOLDER COPY, a strictly degraded clone - 1,506 of 1,518
// folder copies carry no `#page-graph-data` and pair deltas reach 35,637 bytes. No exposed spec
// references `#page-graph-data` or `__rollPositions`, so the known-missing block is asserted
// nowhere; but the documents differ by 6-25 KB, so anything asserting layout, element counts or
// positions could move if the resolver changes.
//
// Affected route(s) here: /Submissions/Americana/from-Kimura-Trap, /Submissions/Kimura, /Transitions/Side-Control-to-Mount
//
// DO NOT "FIX" THIS BY ADDING A TRAILING SLASH OR A `.html` SUFFIX. Under the CURRENT config both
// still land on the folder copy. Under `cleanUrls:false` the `.html` form DOES reach the flat file
// (200, no redirect) - but bare `/X` and `/X/` then return a DIRECTORY LISTING (~19 KB, "Files
// within ..."), trading an unreachable document for a canonical URL that serves a file index. A
// faithful harness needs rewrite rules, a different server, or a tree without the duplicates.
// None of those is measured yet; quartz-cto is not naming a fix until one is.
import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * LANDING-CARD PAGING + UNIFORM TECHNIQUE NAVIGATION (v1.130.0 → v1.132.0).
 *
 * Paging (survives from v1.131.0; the reveal/hide rung and the visible ‹dots› pager shipped
 * there and were retired the next day — owner: "I don't like that hide answers part … left
 * right scrolling should still work"): swipe / trackpad deltaX / ←→ page the CURRENT NODE's
 * own flashcard deck through `_landPageTo`, gestures only, no chrome.
 *
 * Navigation (v1.132.0, owner): "when you click on a transition or on a submission, you
 * navigate to it. The URL changes to it, and the landcard is standard." A technique click or
 * URL lands ON the technique — URL, camera, focus, a position-anatomy card — with the SEAT at
 * its origin, staged. v1.134.0's defender-arrival rush is superseded by the owner's
 * 2026-10-15 rule (v1.227.0): every navigation is calm; only an in-roll opponent catch
 * from another state in the same journey enables danger. Answering a dormant card
 * does not manufacture that provenance. Both halves use the generic card and paging.
 *
 * ECONOMY LAW: `land_q_answered` is challenge evidence and combo has no cap, so only the FIRST
 * card resolved per landing ticks combo and counts as evidence — later answers are named
 * `land_q_extra` and (v1.221.0) add only their smaller odds step (landing-deck-answers.spec.ts
 * pins the steps), and committing after any answer fires no `land_q_ignored`.
 *
 * Mutants this file must kill:
 *   M1 — momentum/evidence pay on every answered card (combo farm)           → journey 1
 *   M2 — the swipe fires on a vertical gesture (dominant-axis check gone)    → journey 2
 *   M3 — the capture-phase click suppressor is gone (a swipe is a pick)      → journey 2
 *   M4 — the paging branch drops !_landHidden() (pages an invisible card)    → journey 3
 *   M5 — a technique URL is rewritten to its origin (the pre-v1.132.0 yank)  → journey 5
 *   M6 — a dormant defender answer manufactures danger   → journey 6
 *   M7 — play on an attacker-staged technique does not commit the exchange   → journey 7
 *   M6b — a transition's Defender page enters the rush anyway (`ty` gate gone) → journey 6b
 *   M6c — enterDefense never late-binds the Defender deck (cold arrival: no drill) → journey 6
 *   M6d — renderLandCard ships defense without its shared chrome → journey 6
 *   M6e — renderLandCard mounts the Attacker deck in defense → journey 6 (both orders)
 *          Measured kill: cold rejects a premature attacker question; warm rejects the
 *          exact Attacker key at the rendered-deck assertion (J6-attacker-deck.log).
 *   M8 — the emitter ships paragraph display-answers again (_hard_clip gone:
 *        MC starves on 532 decks and recall shows at stage 0, inverting the
 *        recognise-first progression — the owner's Americana report)         → journey 5b
 *   M9 — the option-label pass draws over the focused pair (printed twice)   → journey 5
 *   M10 — the film ignores perspective-nested clips (technique film lost)    → journey 5
 *   m56_family_hub_wrong_family — a hub stages outside its family           → journey 8
 *
 * CI bd87d42d4 J6 classification: STALE SPEC. The former odds-residency-key assertion
 * fails on BOTH 79f7e09c4 and bd87d42d4 when the real Defender chunk arrives after entry
 * (j6-original-{reviewed,current}-red.log). Both apps render and credit the Defender
 * question in either order (ci-red-{reviewed,current}.log). J6 now proves the exact
 * authored/rendered/grading identity with cold AND warm entry, without changing odds.
 */

test.use({ hasTouch: true })

type W = Window & { __neural: any }

const count = (bs: Array<{ beat: string }>, name: string) =>
  bs.filter((b) => b.beat === name).length

/** paging + card state in one read */
const state = (page: any) =>
  page.evaluate(() => {
    const a = (window as W).__neural
    return {
      page: a._landPage,
      combo: a._combo || 0,
      pending: !!a._landPending,
      q: a._landQ ? a._landQ.card.q : null,
    }
  })

/** answer the mounted MC block correctly (the app's own truth names the right option) */
const answerCorrect = async (page: any) => {
  await journey(page).openQuestion()
  await page.evaluate(() => {
    const a = (window as W).__neural
    const btns = document.querySelectorAll("[data-land-mc-opt]")
    ;(btns[a._mc.correct] as HTMLElement).click()
  })
}

// ── 1. paging (keys) + the one-per-landing economy ───────────────────────────────────────────
test("arrows page the deck; only the first answer pays; commit fires no ignore", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: exercise the shown card in this existing journey.

  const deckLen = await page.evaluate(() => {
    const a = (window as W).__neural
    return a._landDeckCards(a._landQ.key).length
  })
  expect(deckLen, "the fixture deck is pageable").toBeGreaterThanOrEqual(3)

  const q0 = (await state(page)).q
  expect((await state(page)).page).toBe(0)

  // clamp at the left edge: ← pages nothing
  const b0 = await j.beats()
  await page.keyboard.press("ArrowLeft")
  expect(count(await j.beats(), "land_q_paged") - count(b0, "land_q_paged")).toBe(0)

  // → a different card; ← the SAME block back (option order identical: the re-parent cache)
  await page.keyboard.press("ArrowRight")
  await j.expectBeat("land_q_paged")
  const s1 = await state(page)
  expect(s1.page).toBe(1)
  expect(s1.q, "a different question").not.toBe(q0)
  const opts1 = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-land-mc-opt]")).map((b) => b.textContent),
  )
  await page.keyboard.press("ArrowLeft")
  expect((await state(page)).q, "the first card again").toBe(q0)
  await page.keyboard.press("ArrowRight")
  const opts1b = await page.evaluate(() =>
    Array.from(document.querySelectorAll("[data-land-mc-opt]")).map((b) => b.textContent),
  )
  expect(opts1b, "re-paging re-parents the same shuffle, never redraws").toEqual(opts1)

  // FIRST answer (on the paged card — whichever card it is, it is THE landing question)
  const preA = await j.beats()
  await answerCorrect(page)
  let bs = await j.beats()
  expect(count(bs, "land_q_answered") - count(preA, "land_q_answered"), "scored once").toBe(1)
  // v1.133.0: the refund is retired — answering disarms the question window instead
  expect(count(bs, "timer_refund") - count(preA, "timer_refund"), "no refund beat exists").toBe(0)
  const comboAfterFirst = (await state(page)).combo
  expect(comboAfterFirst, "the combo ticked").toBeGreaterThanOrEqual(1)
  expect((await state(page)).pending, "the landing is engaged").toBe(false)

  // SECOND answer (page back to card 0) — its odds step only: no second combo, no second evidence
  await page.keyboard.press("ArrowLeft")
  await answerCorrect(page)
  bs = await j.beats()
  expect(count(bs, "mc_correct"), "the grade itself ran").toBeGreaterThanOrEqual(2)
  expect(count(bs, "land_q_answered"), "still one scored landing answer").toBe(1)
  expect(count(bs, "land_q_extra"), "the later answer is named").toBe(1)
  expect(
    await page.evaluate(() => (window as W).__neural.beats.filter((b: any) => b.beat === "land_q_extra")[0].k),
    "…as the second card resolved this landing",
  ).toBe(2)
  expect(count(bs, "timer_refund"), "the refund beat is retired").toBe(0)
  expect((await state(page)).combo, "no combo farm").toBe(comboAfterFirst)

  // an answered card re-parents as its graded, disabled record
  await page.keyboard.press("ArrowRight")
  const graded = await page.evaluate(() => ({
    disabled: Array.from(document.querySelectorAll("[data-land-mc-opt]")).every(
      (b) => b.getAttribute("aria-disabled") === "true",
    ),
    result: !!document.querySelector("[data-land-q] [data-mc-result]"),
  }))
  expect(graded.result, "the graded state came back").toBe(true)
  expect(graded.disabled).toBe(true)

  // committing a move after answering fires no ignore-break
  const tech = await page.evaluate(() => {
    const a = (window as W).__neural
    return a.nodes[a.optionIdxs[0]].t
  })
  await j.pick(tech)
  await j.advance(500)
  expect(count(await j.beats(), "land_q_ignored"), "an engaged landing is never 'ignored'").toBe(0)
})

// ── 2. swipe pages horizontally; a swipe is not a pick ───────────────────────────────────────
test("a horizontal swipe pages, a vertical one scrolls, and a swipe never answers", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: exercise the shown card in this existing journey.

  const swipe = (x1: number, y1: number, x2: number, y2: number) =>
    page.evaluate(
      ([a, b, c, d]) => {
        const el = document.querySelector(".ng-landcard") as HTMLElement
        const mk = (x: number, y: number) =>
          new Touch({ identifier: 1, target: el, clientX: x, clientY: y })
        el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(a, b)], changedTouches: [mk(a, b)], bubbles: true }))
        el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [mk(c, d)], bubbles: true }))
      },
      [x1, y1, x2, y2] as const,
    )

  // leftward horizontal swipe → next card
  const b0 = await j.beats()
  await swipe(320, 420, 220, 425)
  let bs = await j.beats()
  expect(count(bs, "land_q_paged") - count(b0, "land_q_paged"), "swipe left pages forward").toBe(1)
  expect((await state(page)).page).toBe(1)

  // M2: a VERTICAL-dominant gesture must fall through to the card's own scroll — no page.
  // dx is deliberately past the 40px floor (60) so only the dominant-axis check rejects it:
  // a mutant that deletes that check cannot hide behind the floor.
  await swipe(320, 480, 260, 340)
  expect(count(await j.beats(), "land_q_paged") - count(bs, "land_q_paged"), "vertical does not page").toBe(0)

  // rightward swipe → back
  await swipe(220, 420, 330, 418)
  expect((await state(page)).page).toBe(0)

  // M3: a swipe whose synthesized click lands on an option must not answer it. At page 0 a
  // rightward gesture clamps to a no-op, so the block (and its button) stays in the DOM — the
  // exact case where the browser's synthesized click would land on a live option.
  const pre = await j.beats()
  await page.evaluate(() => {
    const el = document.querySelector(".ng-landcard") as HTMLElement
    const btn = document.querySelector("[data-land-mc-opt]") as HTMLElement
    const r = btn.getBoundingClientRect()
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    const mk = (x: number, y: number) => new Touch({ identifier: 1, target: btn, clientX: x, clientY: y })
    el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(cx - 120, cy)], changedTouches: [mk(cx - 120, cy)], bubbles: true }))
    el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [mk(cx, cy)], bubbles: true }))
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
  })
  const post = await j.beats()
  expect(count(post, "mc_correct") - count(pre, "mc_correct"), "the swipe answered nothing").toBe(0)
  expect(count(post, "mc_wrong") - count(pre, "mc_wrong")).toBe(0)
  // …and a PLAIN click (no movement) still answers: the suppressor resets itself
  await answerCorrect(page)
  expect(count(await j.beats(), "land_q_answered"), "a real click still lands").toBe(1)
})

// ── 3. wheel + the branch order + the hidden-card gate ───────────────────────────────────────
test("trackpad deltaX pages once per gesture; arrows never page a hidden or studied card", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: exercise the shown card in this existing journey.

  // two quick wheel bursts = ONE page (accumulate + cooldown)
  const b0 = await j.beats()
  await page.evaluate(() => {
    const el = document.querySelector(".ng-landcard") as HTMLElement
    el.dispatchEvent(new WheelEvent("wheel", { deltaX: 120, deltaY: 4, bubbles: true }))
    el.dispatchEvent(new WheelEvent("wheel", { deltaX: 120, deltaY: 4, bubbles: true }))
  })
  expect(count(await j.beats(), "land_q_paged") - count(b0, "land_q_paged"), "one page per gesture").toBe(1)

  // a vertical wheel never pages
  const b1 = await j.beats()
  await page.evaluate(() => {
    const el = document.querySelector(".ng-landcard") as HTMLElement
    el.dispatchEvent(new WheelEvent("wheel", { deltaX: 3, deltaY: 140, bubbles: true }))
  })
  expect(count(await j.beats(), "land_q_paged") - count(b1, "land_q_paged")).toBe(0)

  // ← pages back on the card…
  await page.keyboard.press("ArrowLeft")
  expect((await state(page)).page).toBe(0)
  await j.expectBeat("land_q_paged")

  // …but with the study surface open, arrows belong to the DRILL (branch order).
  // openLessonStudy is the seam sessions/checkpoints use (mc-flashcards.spec's idiom);
  // isDrillOpen() is deckShown && deck, so a HOME open (deck:null) would not exercise it.
  await page.evaluate(() => {
    const a = (window as W).__neural
    const key = a.deckKeyFor(a.nodes[a.currentPos]).key
    const node = a.nodes[a.currentPos]
    a._lessonLive = a._lessonLive || (() => true)
    a.openLessonStudy(
      { deckKey: key, nodeId: node.id },
      { name: "t", lessons: [{ deckKey: key, nodeId: node.id }] },
      { id: "white" },
    )
  })
  await j.advance(800)
  await j.decksSettled()
  await page.waitForFunction(() => (((window as any).__neural || {}).deck || []).length > 0, null, {
    timeout: 20_000,
  })
  const drillOpen = await page.evaluate(() => (window as W).__neural.isDrillOpen())
  expect(drillOpen, "the study surface is up").toBe(true)
  const b2 = await j.beats()
  await page.keyboard.press("ArrowRight")
  expect(count(await j.beats(), "land_q_paged") - count(b2, "land_q_paged"), "the card did not steal the key").toBe(0)

  // M4's real kill: a card hidden by the tray suppression — no earlier arrow branch claims the
  // key there, so only the paging branch's own !_landHidden() gate keeps arrows off an
  // invisible card. (_standDown retired in v1.134.0 — a bg tap CLOSES now.)
  await page.evaluate(() => {
    const a = (window as W).__neural
    a.setDeckOpen(false)
    a._suppressTray(true)
  })
  await j.advance(200)
  const hiddenNow = await page.evaluate(() => (window as W).__neural._landHidden())
  expect(hiddenNow, "the stand-down hides the card").toBe(true)
  const b3 = await j.beats()
  await page.keyboard.press("ArrowRight")
  expect(count(await j.beats(), "land_q_paged") - count(b3, "land_q_paged"), "no paging a hidden card").toBe(0)
})

// STALE TIMING (v1.228.0): the integrated core read the beat before a cold
// defender pool completed. The native-key trace records _landPageTo=true, then
// _landWarmP, then page 1 and one beat. Await that published completion, never
// the asserted beat count; the keyboard action and exact one-page claim stay.
// ── 4. defense shares the deck controls ────────────────────────────────────────────────────────────
test("the generic defending card pages its own deck with the same arrows", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: exercise the shown card in this existing journey.
  await page.evaluate(() => {
    const a = (window as W).__neural
    const sub = a.adj[a.currentPos].find((k: number) => a.nodes[k].ty === "submissions")
    a.enterDefense(sub != null ? sub : a.nodes.findIndex((n: any) => n.ty === "submissions"))
  })
  await j.advance(300)
  await expect(page.locator('[data-landcard="defense"]'), "the panic card is up").toBeVisible()
  // STALE TIMING (H46, 2026-10-21): the card's SHELL is visible one deck fetch before its question
  // docks, and an arrow with no question pages nothing (correctly). Delaying that fetch 1.5s
  // reproduced the red exactly (no question at the press, 0 pages, "1/5"); settling first paged
  // once (probe H48). The press now waits for the question, as a premise.
  await j.landSettled()
  expect(await page.evaluate(() => { const a = (window as W).__neural; return { page: a._landPage, q: !!a._landEl?.querySelector("[data-land-q]") } }),
    "premise: the defender's question is mounted at its first card").toEqual({ page: 0, q: true })
  await j.openQuestion() // U47 d: the defender deck pages once its card is shown
  const b0 = await j.beats()
  await page.keyboard.press("ArrowRight")
  await j.landSettled()
  expect(count(await j.beats(), "land_q_paged") - count(b0, "land_q_paged"), "arrows page the defender deck").toBe(1)
})

// ── 5. a technique URL lands ON the technique ────────────────────────────────────────────────
test("a technique page keeps its URL and stages the exchange, card standard", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/Transitions/Side-Control-to-Mount")
  await j.advance(6000)
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.body.getBoundingClientRect().top)
    await j.advance(400)
  }
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  const a = await page.evaluate(() => {
    const app = (window as W).__neural
    const more = document.querySelector("[data-reader-body]") as HTMLElement | null
    return {
      url: location.pathname,
      posTy: app.nodes[app.currentPos].ty,
      pos: app.nodes[app.currentPos].t,
      paused: app.paused,
      focus: app.focusIdx >= 0 ? app.nodes[app.focusIdx].t : null,
      staged: app._stagedTech ? { t: app.nodes[app._stagedTech.idx].t, side: app._stagedTech.side } : null,
      cardAbout: app._landIdx != null && app.nodes[app._landIdx] ? app.nodes[app._landIdx].t : null,
      mode: (document.querySelector("[data-landcard]") as HTMLElement | null)?.getAttribute("data-landcard"),
      header: !!document.querySelector("[data-land-id]"),
      playBtn: !!document.querySelector("[data-land-play]"),
      article: !!more,
    }
  })
  // M5: the pre-v1.132.0 behaviour REWROTE the address to /Positions/Side-Control — the owner:
  // "the URL doesn't change, and is still in the same position, which is unrelated"
  expect(a.url, "the address bar still names the technique").toBe("/Transitions/Side-Control-to-Mount")
  expect(a.staged?.t, "the exchange is staged on it").toBe("Side Control to Mount")
  expect(a.staged?.side, "on the performing side").toBe("attacker")
  expect(a.focus, "the graph focus IS the technique").toBe("Side Control to Mount")
  expect(a.cardAbout, "the card reads the technique").toBe("Side Control to Mount")
  expect(a.mode).toBe("attempt")
  expect(a.header, "no header — position-card anatomy").toBe(false)
  expect(a.playBtn, "no 'Roll from here'").toBe(false)
  expect(a.article, "the full article is already rendered beside the game").toBe(true)
  expect(a.posTy, "the seat is a real position").toBe("positions")
  expect(a.pos, "…the technique's origin").toContain("Side Control")
  expect(a.paused, "staged: clock held until play").toBe(true)

  // M8 — A DELIBERATELY-OPENED TECHNIQUE CARD IS NEVER EMPTY. Its deck may not be able to build
  // an honest MC (the answer_line content debt: paragraph answers fail every length filter, the
  // owner's Americana report) — then the recall block asks instead. Assert the SHAPE (some
  // question block exists), not which format: content work may later make MC viable here.
  const qBlock = await page.evaluate(() => ({
    q: !!document.querySelector("[data-land-q]"),
    mc: !!document.querySelector("[data-land-mc-opt]"),
    recall: !!document.querySelector("[data-land-recall]"),
  }))
  expect(qBlock.q, "the card asks something").toBe(true)
  expect(qBlock.mc || qBlock.recall, "…as MC or as recall — never an empty card").toBe(true)

  // M9 — the option-label pass yields to the focused pair: the staged technique is a dealt
  // option AND the focus, and drawing both names is the "printed twice" defect. The renderer
  // publishes what it drew (_lastOptLabels / _lastPairLabel — the v1.129.x seam).
  await page.evaluate(() => document.body.getBoundingClientRect().top)
  await j.advance(300)
  const labels = await page.evaluate(() => {
    const app = (window as W).__neural
    const pair = app._lastPairLabel
    const opts = app._lastOptLabels
    const focusPair = app.nodes[app.focusIdx].pairId
    return {
      pairIdx: pair ? pair.idx : null,
      optHasFocus: !!(opts && (opts.includes(app.focusIdx) ||
        opts.some((i2: number) => focusPair && app.nodes[i2].pairId === focusPair))),
      optDrew: !!(opts && opts.length),
    }
  })
  expect(labels.pairIdx, "the pair group names the focused technique").not.toBeNull()
  expect(labels.optHasFocus, "and no option label prints its name a second time").toBe(false)
  expect(labels.optDrew, "…while the other dealt options keep their labels").toBe(true)

  // M10 — a technique's film lives under its PERSPECTIVES in the content chunk
  // (perspectives.attacker.clips — measured: 1 of 1,326 technique entries carry a top-level
  // `clips`). The DSL serves {} for content, so author one and let the backfill dock it.
  await page.evaluate(() => {
    const app = (window as W).__neural
    const key = app.deckKeyFor(app.nodes[app._landIdx]).key.split("|")[0]
    const w = window as any
    w.NG_CONTENT = w.NG_CONTENT || {}
    w.NG_CONTENT.decks = w.NG_CONTENT.decks || {}
    w.NG_CONTENT.decks["Side Control to Mount"] = {
      perspectives: { attacker: { clips: [{ id: "dQw4w9WgXcQ", title: "Seeded clip", by: "Test" }] } },
    }
    void key
    app.onContentReady()
  })
  await j.advance(400)
  await expect(
    page.locator("[data-land-film]"),
    "perspective-nested clips reach the strip",
  ).toBeVisible()
})

// ── 5b. the owner's exact report: a starved deck still asks ──────────────────────────────────
test("the owner's Americana page asks MULTIPLE CHOICE — recognition first, always", async ({
  page,
}) => {
  const j = journey(page)
  // Americana from Kimura Trap|Attacker was the owner's report twice over: first an EMPTY card
  // (411-char paragraph answers starve every MC length filter), then — with the recall fallback
  // alone — "Show answer" at stage 0, inverting the recognise-first progression ("It should
  // have shown me multiple choice … then I finally start to show actual Anki flashcards").
  // The emitter's _hard_clip bridge makes every display answer one-line-comparable, so the MC
  // builds: corpus viability measured 96.3% → 100.0%, worklist 110 → 0. The recall block
  // remains only as a last-resort safety net with no live trigger in this corpus.
  await j.boot("/Submissions/Americana/from-Kimura-Trap")
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.advance(6000)
  await j.landQuestion()
  const s = await page.evaluate(() => ({
    about: (window as W).__neural._landIdx != null
      ? (window as W).__neural.nodes[(window as W).__neural._landIdx].t : null,
    q: !!document.querySelector("[data-land-q]"),
    mcOpts: document.querySelectorAll("[data-land-mc-opt]").length,
    recall: !!document.querySelector("[data-land-recall]"),
  }))
  expect(s.about).toBe("Americana from Kimura Trap")
  expect(s.q, "the card asks something").toBe(true)
  // EXACTLY three since v1.148.0: MC_DISTRACTORS = 2 equals the pooler's own recall floor, so a
  // block is either full width or it is not an MC block at all — the degraded 3-of-4 case is gone.
  expect(s.mcOpts, "…as MULTIPLE CHOICE — recognition comes first").toBe(3)
  expect(s.recall, "no stage-0 recall — flashcards are the earned graduation").toBe(false)
})

// ── 5c. a card right twice asks front and back in a roll (the answer mode, v1.282.0) ──────────────────────────────────
// Until v1.270.0 a blue belt switched timed recall on ("recall comes with rank", v1.133.0); from v1.270.0 to v1.282 it was
// Recall mode's switch alone (U163 c). Since v1.282.0 (rulings R2, SET1-GO) the ANSWER MODE decides, one switch for every
// card: Auto, the default for nothing stored, asks a card right twice (stage 2) front and back in a roll, which is what
// Recall mode On did here; a belt still decides nothing; Multiple choice keeps it multiple choice. The stored-value cases
// (Recall on a new card, the old switch stored Off) are answer-mode.spec.ts's.
test("a card right twice asks front and back in a roll under Auto; a belt decides nothing; Multiple choice keeps it multiple choice", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: exercise the shown card in this existing journey.
  const shape = () => page.evaluate(() => ({
    mc: !!document.querySelector("[data-land-mc-opt]"),
    recall: !!document.querySelector("[data-land-recall]"),
  }))
  expect(await shape(), "a new card asks multiple choice first, under Auto").toEqual({ mc: true, recall: false })

  // prove the current card to stage 2 (the MC cap), then re-mount: a WHITE belt, nothing stored for the mode
  await page.evaluate(() => {
    const a = (window as W).__neural
    const q = a._landQ
    a._bumpStage(q.key, q.card, 2, 2)
    // questionFor re-asks a proven card only when DUE — pin the due seam to this card
    const provenQ = q.card.q
    // the app hands `_cardDue` the card since v1.303.0 (CARD1-S2, `cardKey`): a text from an older caller still reads
    a._cardDue = (k: string, qq: any) => (qq && typeof qq === "object" ? qq.q : qq) === provenQ
    a._landQ = null
    a.renderLandCard(a.nodes[a.currentPos], "land", null)
  })
  await j.landQuestion()
  await j.openQuestion()
  const auto = await page.evaluate(() => ({
    mc: !!document.querySelector("[data-land-mc-opt]"),
    recall: !!document.querySelector("[data-land-recall]"),
    armed: (window as W).__neural._decision?.remaining != null,
  }))
  expect(auto.recall, "Auto: a card right twice asks front and back in a roll, a white belt included").toBe(true)
  expect(auto.mc).toBe(false)
  expect(auto.armed, "…and the question is on the clock").toBe(true)

  // the same card under a BLUE belt earned now: the belt decides nothing
  await page.evaluate(() => {
    const a = (window as W).__neural
    a.belts.held = { id: "blue", t: Date.now() }
    a._landQ = null
    a.renderLandCard(a.nodes[a.currentPos], "land", null)
  })
  await j.landQuestion()
  expect(await shape(), "a blue belt changes nothing").toEqual({ mc: false, recall: true })

  // Multiple choice, pressed: the card right twice stays multiple choice
  await page.evaluate(() => {
    const a = (window as W).__neural
    a.set("mcMode", "mc")
    a._landQ = null
    a.renderLandCard(a.nodes[a.currentPos], "land", null)
  })
  await j.landQuestion()
  expect(await shape(), "Multiple choice keeps it multiple choice in a roll").toEqual({ mc: true, recall: false })
})

// ── 6. v1.134.0 arrival rush superseded: every content arrival starts calm ───────────────────
// CI bd87d42d4: the former `_panicKey` assertion confused frozen entry-time odds residency
// with the rendered/grading key. Holding the actual Defender chunk reproduces its null failure
// on BOTH 79f7e09c4 and bd87d42d4; reversing the fetch order passes it on both. Neither head
// changes that assignment. Check both orders, the authored question, the mounted MC truth,
// and the real mouse grade. Never warm everything to conceal a wrong-deck race.
for (const cold of [true, false]) test(`a defender content arrival stays calm after an answer (${cold ? "cold" : "warm"} deck)`, async ({ page }) => {
  const j = journey(page)
  const key = "Kimura from Knee on Belly|Defender"
  // Emitted qhash(key) chunk, served by the DSL's real per-deck residency path.
  const chunk = "flashcards/7620da91.json"
  const authored = JSON.parse(readFileSync(resolve(__dirname, "../../source/public/static/neural", chunk), "utf8"))[key].cards
  const held = cold ? chunk : "submission-details/"
  // Owner 2026-10-15: arrival and its first answer/escape have no opponent catch provenance.
  await j.boot("/Submissions/Kimura/from-Knee-on-Belly/Defender", { payloads: { [held]: { never: true } } })
  await j.advance(8000)
  await expect.poll(() => j.payloadTimeline().filter(e => e.url.includes(held) && e.releasedAtMs === null).length).toBeGreaterThan(0)
  if (!cold) {
    await page.waitForFunction(k => (window as W).__neural._deckHasCards(k), key)
    j.releasePayload(held)
  }
  // The sim clock cannot finish the real submission-choices fetch. Wait for its
  // automatic defense handoff; no click or direct state mutation may start it.
  await page.waitForFunction(() => {
    const a = (window as W).__neural
    return a?._defendSub != null && !a._waitingSubmission
  }, null, { timeout: 20000 })
  expect(await page.evaluate(() => (window as W).__neural._panicKey), "odds residency freezes at entry in either fetch order").toBe(cold ? null : key)
  if (cold) {
    await expect(page.locator("[data-land-q]")).toHaveCount(0)
    j.releasePayload(held)
  }
  const s = await page.evaluate(() => {
    const a = (window as W).__neural
    return {
      defense: a._defendSub != null,
      vignette: !!document.querySelector(".ng-vignette"),
      beats: (a.beats || []).map((b: any) => b.beat),
      escapes: (a.optionIdxs || []).length,
    }
  })
  expect(s.defense, "the catch is prepared").toBe(true)
  expect(s.vignette, "reading has no pressure effect").toBe(false)
  expect(s.beats).not.toContain("defend_start")
  expect(s.beats).not.toContain("caught")
  expect(s.escapes, "the escape hand is dealt — untimed").toBeGreaterThan(0)

  // ── THE DRILL OPENS WHEN ITS DECK LANDS, WITH THE LANDING CARD'S CHROME ──────────────────
  // Owner, on /Submissions/Americana/from-Modified-Scarf-Hold/Defender: "the choices row is
  // also missing here? why?" — a URL arrival has no travel window, so the Defender chunk was
  // still in flight when enterDefense chose its frozen odds key, and the drill silently never
  // opened (vignette, Caught, one escape, no question). The renderer late-binds the Defender deck
  // independently of that odds key; this test observes its actual rendered and credited key.
  // The wait below is REAL time (the chunk is a fetch); sim-time advances do not move it.
  // Kills: dropping the late-bind (no [data-landcard="defense"] ever on a cold arrival) and dropping
  // `_landCardChrome` from the shared defense renderer (no private drill chrome).
  await page.waitForFunction(() => !!document.querySelector('[data-landcard="defense"]'), null, { timeout: 20000 })
  // The DSL serves `{}` for dossier chunks. Author one defender read so this test can distinguish
  // the shared More seam from the legitimate "nothing more, no control" degradation.
  await page.evaluate(() => {
    const a = (window as W).__neural
    const sub = a.nodes[a._defendSub]
    const w = window as any
    w.NG_CONTENT = w.NG_CONTENT || {}
    w.NG_CONTENT.decks = w.NG_CONTENT.decks || {}
    w.NG_CONTENT.decks[sub.t] = {
      def: "Keep the threatened joint aligned while making space to recover a safe defensive frame.",
      counters: ["Clear the controlling grip before turning into the escape."],
    }
    a.onContentReady([sub.t])
  })
  await j.advance(600)
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.openQuestion()
  await expect(page.locator('[data-landcard="defense"] [data-panic-mc-opt]').first()).toBeVisible()
  const d = await page.evaluate(() => {
    const a = (window as W).__neural
    const card = document.querySelector('[data-landcard="defense"]') as HTMLElement
    const more = a._readerEl as HTMLElement | null
    const question = card.querySelector("[data-land-q]")!
    const mc = (question.querySelector('[role="radiogroup"]') as any).__ngMc
    return {
      key: a._landQ.key, mcKey: mc.key, qhash: mc.qhash, correct: mc.correct,
      question: question.firstElementChild!.textContent,
      cardsToday: a.cardsToday || 0,
      shownKeys: a.beats.filter((b: any) => b.beat === "mc_shown" && b.surface === "panic").map((b: any) => b.deckKey),
      mc: card.querySelectorAll("[data-panic-mc-opt], [data-panic-reveal]").length,
      close: !!card.querySelector("[data-land-close]"),
      add: !!card.querySelector("[data-list-add]"),
      more: !!more && !card.contains(more) && !!more.querySelector("[data-reader-body]"),
      foot: !!card.querySelector("[data-land-foot]"),
      beats: (a.beats || []).map((b: any) => b.beat),
    }
  })
  expect(d.key, "the rendered question belongs to this exact Defender deck").toBe(key)
  expect(d.mcKey, "the mounted options' own click closure grades this exact Defender deck").toBe(key)
  expect(authored.map((c: any) => c.q), "the visible question is authored for the Defender").toContain(d.question)
  expect(d.shownKeys.length).toBeGreaterThan(0)
  expect([...new Set(d.shownKeys)], "no transient panic question used another deck").toEqual([key])
  expect(d.beats).toContain("panic_drill_opened")
  expect(d.mc, "the question is on the table — choices, or the recall fallback").toBeGreaterThan(0)
  expect(d.close && !d.add && d.more && !d.foot, "the drill has a close control and an independent article; capture belongs to the graph seat").toBe(true)
  await j.clickByMouse(`[data-panic-mc-opt="${d.correct}"]`, "answer the dormant defender question")
  const credited = await page.evaluate(() => {
    const a = (window as W).__neural
    return { cardsToday: a.cardsToday, stage: a.stage,
      correct: a.beats.filter((b: any) => b.beat === "mc_correct").map((b: any) => ({ deckKey: b.deckKey, qhash: b.qhash })) }
  })
  expect(credited.cardsToday).toBe(d.cardsToday + 1)
  expect(credited.correct, "the mouse answer actually credits the rendered Defender question").toEqual([{ deckKey: key, qhash: d.qhash }])
  expect(credited.stage, "no attacker or prior-position grade is written").toEqual({ [key]: { [d.qhash]: 1 } })
  expect(await page.evaluate(() => {
    const a = (window as W).__neural
    return { reading: a._readerIntent, paused: a.paused, vignette: !!document.querySelector('.ng-vignette'), catches: a.beats.filter((b: any) => b.beat === 'defend_start').length }
  })).toEqual({ reading: false, paused: false, vignette: false, catches: 0 })
  // the ✕ hides the drill by MOUSE (§6.1: the card is a fixed overlay under attachInput's
  // capture) — the catch stays live and the escapes stay dealt.
  // FOLD1 (owner U136 a): the right answer dealt the drill's next question on the same card (_defenseAnswered), open and
  // unanswered, so the first ✕ folds it back to its one line; the second hides the drill. WAS: one ✕ hid it.
  await j.clickByMouse("[data-land-close]", "the drill's ✕ on its next, open question")
  const folded = await page.evaluate(() => {
    const a = (window as W).__neural
    return { card: !!document.querySelector('[data-landcard="defense"][data-land-ask]'), defense: a._defendSub != null, escapes: (a.optionIdxs || []).length }
  })
  expect([folded.card, folded.defense], "the first ✕ folds the drill's open question to its line, still caught").toEqual([true, true])
  expect(folded.escapes, "…and the escapes stay dealt").toBeGreaterThan(0)
  await j.readerLayoutSettled()
  await j.clickByMouse("[data-land-close]", "the drill's line's ✕")
  const closed = await page.evaluate(() => {
    const a = (window as W).__neural
    return { card: !!document.querySelector('[data-landcard="defense"]'), defense: a._defendSub != null, escapes: (a.optionIdxs || []).length }
  })
  expect(closed.card, "✕ hides the drill").toBe(false)
  expect(closed.defense, "…but you are still caught").toBe(true)
  expect(closed.escapes, "…and the escapes are still yours to pick").toBeGreaterThan(0)
})

// ── 6b. defending a TRANSITION is not a catch ────────────────────────────────────────────────
/* Owner, on /Transitions/Modified-Scarf-to-Kesa-Gatame/Defender: the panic drill opened
 * ("Defend it — beat the clock", vignette, red clock) and the state sat BEHIND the card. Both
 * came from one line: the staged-defender branch called enterDefense for every technique type,
 * while the roll loop itself (opponentDefend) only ever rushes over a SUBMISSION — a transition
 * is played as a positional move. So the arrival is the ordinary staged landing: attempt card
 * from the defender perspective, no rush, paused, and the camera on rollCamTarget's band-aware
 * composition rather than frameNodes' whole-viewport fit.
 * Kills M6b (drop the `ty === "submissions"` gate → defense live, vignette, `caught` beat).
 * The camera half reads the node through `pairMid` (§6.2) and requires it ABOVE the docked
 * card's top edge — the differential the owner saw, not a camTarget read.
 * ROLLCARD (1 Dec 2026): THE ARRIVAL IS WALL-CLOCK. A page address is staged inside `reader.open`, once the lazily
 * imported reader.js has arrived; pumping the game clock does not settle a download, so the boot waits for the reader to
 * be ready before the pumps and the one read. THE CLAIM IS UNCHANGED: the same arrival, read after it has happened.
 * Measured with reader.js held 1.5 s by the harness: red without the wait, green with it.
 */
test("arriving on a TRANSITION's defending side is a calm staged landing — no rush, state above the card", async ({ page }) => {
  const j = journey(page)
  // `Kuzure Kesa Gatame to Kesa Gatame`, the same node the owner reported as `Modified Scarf to
  // Kesa Gatame` — its position was one of three filed twice and collapsed onto the judo name
  // (v1.176.0). Subject unchanged: a TOP-authored transition, so its Defender seat is bottom.
  await j.boot("/Transitions/Kuzure-Kesa-Gatame-to-Kesa-Gatame/Defender")
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.advance(8000)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.body.getBoundingClientRect().top) // force layout between frames (§6.2)
    await j.advance(400)
  }
  const s = await page.evaluate(() => {
    const a = (window as W).__neural
    const card = document.querySelector("[data-landcard]") as HTMLElement | null
    const st = a._stagedTech
    const n = st ? a.nodes[st.idx] : null
    const W = a.W, H = a.H, scale = W / a.cam.vw
    const m = n ? a.pairMid(n) : null
    const y = m ? Math.round(H / 2 + (m.y - a.cam.cy) * scale) : null
    return {
      defense: a._defendSub != null,
      vignette: !!document.querySelector(".ng-vignette"),
      panic: !!document.querySelector('[data-landcard="defense"]'),
      beats: (a.beats || []).map((b: any) => b.beat),
      paused: a.paused,
      staged: n ? { t: n.t, ty: n.ty, side: st.side } : null,
      mode: card ? card.getAttribute("data-landcard") : null,
      cardAbout: a._landIdx != null && a.nodes[a._landIdx] ? a.nodes[a._landIdx].t : null,
      role: a.playerRole,
      hand: (a.optionIdxs || []).length,
      nodeY: y,
      cardTop: card ? Math.round(card.getBoundingClientRect().top) : null,
      H,
    }
  })
  expect(s.staged, "the transition is staged from the defending seat").toEqual({ t: "Kuzure Kesa Gatame to Kesa Gatame", ty: "transitions", side: "defender" })
  expect(s.role, "…which is the seat opposite its top-authored origin").toBe("bottom")
  expect(s.defense, "NOT a catch").toBe(false)
  expect(s.vignette, "no vignette").toBe(false)
  expect(s.panic, "no panic drill card").toBe(false)
  expect(s.beats, "the rush never announced itself").not.toContain("caught")
  expect(s.beats).not.toContain("defend_start")
  expect(s.paused, "staged and paused — play waits for the button like any other arrival").toBe(true)
  expect(s.mode, "an ordinary attempt card…").toBe("attempt")
  expect(s.cardAbout, "…about the technique").toBe("Kuzure Kesa Gatame to Kesa Gatame")
  expect(s.hand, "your hand from the defending seat is dealt").toBeGreaterThan(0)
  expect(s.cardTop, "the card is docked").toBeGreaterThan(0)
  expect(s.nodeY, "the state sits ABOVE the card, in the free band — not behind it").toBeLessThan(s.cardTop!)
  expect(s.nodeY!).toBeGreaterThan(0)
})

// ── 7. the finishing side = Finish it, in the hand ───────────────────────────────────────────
test("a staged technique's own card is the go — highlighted, then committed in place", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/Transitions/Side-Control-to-Mount")
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.advance(8000)
  const hl = await page.evaluate(() => {
    const a = (window as W).__neural
    const st = a._stagedTech
    const oc = (a._optionCards || []).find((c: any) => c.opt && st && c.opt.idx === st.idx)
    return {
      staged: st ? a.nodes[st.idx].t : null,
      eyebrow: oc ? (oc.card.querySelector("[data-cat]") || {}).textContent : null,
      accent: oc ? oc.card.style.borderColor : null,
    }
  })
  expect(hl.staged, "the exchange is staged").toBe("Side Control to Mount")
  // STALE SPEC (v1.230.0, feat/video-cards): a choice card carries no category eyebrow (video-cards:79), so the
  // commit verb it wore is gone and the staged card's go is its action accent (_highlightStagedCard).
  expect(hl.eyebrow, "the video card has no eyebrow to wear a verb").toBeUndefined()
  expect(hl.accent, "its card wears the action accent").toContain("126, 160, 255")
  // committing THAT card runs the exchange IN PLACE — no travel back to the origin
  const path = await page.evaluate(() => {
    const a = (window as W).__neural
    const st = a._stagedTech
    const opt = (a._optList || []).find((o: any) => o.idx === st.idx)
    a._optPick(opt)
    return a.pulse ? a.pulse.path.map((i: number) => a.nodes[i].t) : null
  })
  expect(path, "the pulse never leaves the technique").toEqual(["Side Control to Mount", "Side Control to Mount"])
  await j.advance(3000)
  expect((await j.beats()).map((b) => b.beat), "the commit is a real commit").toContain("commit")
})

// ── 8. a family hub resolves to a member, never a random start ───────────────────────────────
test("a family-hub URL lands on the family, not on a random weighted start", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Submissions/Kimura")
  // The deferred reader seats URL arrivals; pumping simulated time cannot await its import.
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible({ timeout: 15000 })
  await j.advance(6000)
  const a = await page.evaluate(() => {
    const app = (window as W).__neural
    return {
      paused: app.paused,
      staged: app._stagedTech ? app.nodes[app._stagedTech.idx].id : null,
      focusId: app.focusIdx >= 0 ? app.nodes[app.focusIdx].id : null,
    }
  })
  // the pre-v1.132.0 behaviour: the hub resolved to NOTHING → a random weighted start, roll
  // RUNNING, with the address bar still naming the family (measured: Electric Chair Top)
  expect(a.staged, "a Kimura variant is staged").toMatch(/^Submissions\/Kimura\//)
  expect(a.paused, "staged and paused — not a running random roll").toBe(true)
})

/* J8 — v1.134.0's three unpinned claims, pinned in one boot.
 * (1) The Win–Lose meter is mirrored at the writer: Win (blue) rides LEFT, so a
 *     30%-toward-win marker paints at left:70%. Kills: dropping the `100 -` mirror.
 * (2) The question clock is PAUSE-IMMUNE — "that's our test to the user" (owner):
 *     setPaused(true) does not stop the drain. Kills: an `if (paused) return` in
 *     _tickDecision.
 * (3) The last three seconds pulse the card itself — ng-clock-hot goes on at ≤3s
 *     and comes off with the disarm. Kills: dropping the hot-class add.
 */
test("the meter mirrors Win-left, and the clock drains through pause into the hot pulse", async ({
  page,
}) => {
  const j = journey(page)
  // Keep the gameplay clock contract; content URLs now wait for a game action.
  await j.boot("/")
  await j.advance(12000) // finish the root intro before replacing its board
  await j.landQuestion()
  await page.evaluate(() => { const a = (window as W).__neural; a.rollFromPosition(a.nodes.findIndex((n: any) => n.id === "Positions/Side-Control"), true, "bottom") })
  await j.landQuestion()
  await j.advance(6000)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.body.getBoundingClientRect().top)
    await j.advance(400)
  }

  await j.engage() // v1.137.0: the clock waits for the player — this journey plays one
  // (1) the mirrored meter
  const left = await page.evaluate(async () => {
    const a: any = (window as any).__neural
    a.adv = { cur: 30, target: 30, shown: true, glow: 0, glowMag: 1, sign: 1 }
    a.updateAdvMarker()
    return a.legendMarkRef.current.style.left
  })
  expect(parseFloat(left), "30 toward Win paints at left:70% — Win rides LEFT").toBeCloseTo(70, 0)

  // (2) pause immunity — the drain continues while paused
  await j.openQuestion()
  const armed = await page.evaluate(() => {
    const a: any = (window as any).__neural
    return !!(a._decision && a._decision.total)
  })
  expect(armed, "the landing question armed a clock").toBe(true)
  const drain = await page.evaluate(() => {
    const a: any = (window as any).__neural
    a.setPaused(true)
    const before = a._decision.remaining
    return { before, paused: a.paused }
  })
  expect(drain.paused).toBe(true)
  await j.advance(1200)
  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural
    const r = a._decision ? a._decision.remaining : 0
    a.setPaused(false)
    return r
  })
  expect(after, "the clock drained THROUGH the pause").toBeLessThan(drain.before - 500)

  // (3) the hot pulse at ≤3s, released by the disarm
  await page.evaluate(() => {
    const a: any = (window as any).__neural
    a._decision.remaining = 2500
    a._barF = -1
  })
  await j.advance(400)
  expect(
    await page.evaluate(() => (window as any).__neural._landEl.classList.contains("ng-clock-hot")),
    "the card pulses in the last three seconds",
  ).toBe(true)
  await page.evaluate(() => (window as any).__neural._declineLandQ("test"))
  await j.advance(200)
  expect(
    await page.evaluate(() => {
      const a: any = (window as any).__neural
      return a._landEl ? a._landEl.classList.contains("ng-clock-hot") : false
    }),
    "the disarm takes the pulse with it",
  ).toBe(false)
})
