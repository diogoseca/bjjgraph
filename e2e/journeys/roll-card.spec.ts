// == HARNESS CONSTRAINT: NO TESTED CONFIGURATION REPRODUCES PRODUCTION (D-D-05, corrected D-D-06) ==
//
// This spec requests 1 route(s) emitted TWICE - as `X.html` AND `X/index.html` - and the two are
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
// Affected route(s) here: /Positions/Side-Control
//
// DO NOT "FIX" THIS BY ADDING A TRAILING SLASH OR A `.html` SUFFIX. Under the CURRENT config both
// still land on the folder copy. Under `cleanUrls:false` the `.html` form DOES reach the flat file
// (200, no redirect) - but bare `/X` and `/X/` then return a DIRECTORY LISTING (~19 KB, "Files
// within ..."), trading an unreachable document for a canonical URL that serves a file index. A
// faithful harness needs rewrite rules, a different server, or a tree without the duplicates.
// None of those is measured yet; quartz-cto is not naming a fix until one is.
import { test, expect } from "@playwright/test"
import { expectPlaced } from "../place-framing"
import { journey } from "../dsl"

type Any = any

/**
 * THE TIMED LANDING CARD AND THE FULLER READING CARD ARE SEPARATE (v1.174.0), AND THEY SCROLL AS
 * ONE COLUMN (v1.175.0).
 *
 * v1.100.0 made the node itself the dossier. v1.101.0 moved those fuller rows into the landing
 * card. The owner's final boundary is stricter: “More shouldn't touch the landcard”; the small
 * control must expand itself into another landcard-shaped container — and that container is not
 * a scrollport: it is long, it runs under the fold, and reading it scrolls the screen (film,
 * timed card, second card and the pushed-down hand together).
 *
 * This file pins the complete boundary after the minimized-content merge: the roll settles close
 * enough for the graph to name the state, the timed card stays the persisted `card` layer, and
 * More morphs its own subordinate root-plane sibling into the second card of that column without
 * changing the timed card.
 */


/** Give the CURRENT state an authored dossier, so it actually has a `More` to open.
 *  The DSL serves `{}` for content chunks by design, and since v1.101.9 a state with nothing
 *  behind `More` renders no control at all — so a journey about the reading card authors one. */
const seedDossier = async (page: Any) => {
  await page.evaluate(() => {
    const a = (window as Any).__neural
    const key = a.deckKeyFor(a.nodes[a.currentPos]).key
    const w = window as Any
    w.NG_CONTENT = w.NG_CONTENT || {}
    w.NG_CONTENT.decks = w.NG_CONTENT.decks || {}
    w.NG_CONTENT.decks[key] = {
      def: "A seeded definition that gives this state enough authored depth to reveal deliberately.",
      principles: [
        "Keep a connected frame while pressure changes so the position remains stable through every adjustment and the next attack stays available.",
        "Control the near-side space before advancing so a defensive turn cannot recover the frames that were already removed.",
        "Move weight in small deliberate steps, preserving balance and alignment instead of reaching past the base for a finish.",
        "Read the opponent's strongest escape first and make the next control answer that route before adding another attack.",
      ],
      counters: [
        "A disciplined frame can make forward pressure expensive, so clear the frame before committing weight across it.",
        "A well-timed hip turn creates enough space to recover a knee line unless the upper body remains connected.",
        "Reaching without a stable base exposes a reversal, especially when the opponent can connect elbow and knee.",
      ],
      // a film row, so the reading column has all three of its root-plane members (v1.175.0)
      clips: [
        { id: "aQ2vFXXBn-o", title: "Countering a full inversion", who: "Gordon Ryan" },
        { id: "bQ2vFXXBn-o", title: "Second clip", who: "Someone" },
      ],
    }
    a._landQ = null
    a.renderLandCard(a.nodes[a.currentPos], "land", null)
  })
}

const landed = (page: Any) =>
  page.evaluate(() => {
    const a = (window as Any).__neural
    return { idx: a.currentPos, el: !!a._landEl }
  })

test("the roll settles ON the node, and the node names the state it is", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(2500)

  const m = await page.evaluate(() => {
    const a = (window as Any).__neural
    const n = a.nodes[a.focusIdx]
    const scale = a.W / a.cam.vw
    const card = a._landEl ? a._landEl.getBoundingClientRect() : null
    return {
      zoom: a.cam.vw / a.graphW,
      rollZoom: a.ROLL_ZOOM,
      sx: (n.x - a.cam.cx) * scale + a.W / 2,
      sy: (n.y - a.cam.cy) * scale + a.H / 2,
      rPx: n.r * scale,
      cardTop: card ? card.top : null,
      H: a.H,
      W: a.W,
    }
  })

  // a TENTH of the deepest read zoom (graphW * 0.0085) — the owner's number, and since v1.439.0 the zoom of a
  // place without its framing only (a late file, a film): with it a place stands as near as its moves' names allow
  expect(m.rollZoom, "ROLL_ZOOM is a tenth of the deepest read zoom").toBeCloseTo(0.085, 4)
  const p = await expectPlaced(page, "and the camera actually settles on the place with its moves")

  // ON SCREEN, and CLEAR OF THE CARD. The focus used to sit dead centre at y≈450 with the card
  // occupying y≈362..900 — behind the surface that talks about it, at every zoom.
  expect(m.sx, "the node is on screen horizontally").toBeGreaterThan(0)
  expect(m.sx).toBeLessThan(m.W)
  expect(m.sy, "and parked in the clear band near the top").toBeGreaterThan(0)
  expect(
    m.sy + m.rPx,
    `the whole node clears the top of the landing card (node bottom ${Math.round(m.sy + m.rPx)}, card top ${m.cardTop})`,
  ).toBeLessThan(m.cardTop)

  // ...and the graph still names the state, which is what licenses the card to drop it — but
  // since v1.114.0 it names it BESIDE the node, not inside it (owner: "we don't want content to
  // appear inside any node… the label, role and technique name, should appear to the right of
  // it… even when we zoom in or zoom out"). So the claim to check is that the focus label is
  // drawn at all, at this zoom, which the old `rPx > 20` in-node threshold used to SUPPRESS.
  // (v1.439.0: read off the pair as it is drawn; the zoom no longer says how large it is)
  expect(p.ball.r - p.ball.l, "the node is drawn at a size a label can hang off").toBeGreaterThan(20)
  const named = await page.evaluate(() => {
    const a = (window as Any).__neural
    const n = a.nodes[a.focusIdx]
    return {
      label: n.ty === "positions" ? a.posFamily(n.t) : a.displayName(n),
      role: a.roleLabel(),
      showLabels: a.cfg().showLabels !== false,
    }
  })
  expect(named.showLabels, "labels are on, so the focus carries one").toBe(true)
  expect(named.label, "and the graph names the state beside the node").toBeTruthy()
})

test("the landing card does not repeat what the graph already says", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(1200)

  // v1.101.1: a LANDING card has no header block at all — the question is the first thing in it
  await expect(
    page.locator("[data-land-id]"),
    "no meta row above the question on a landing",
  ).toHaveCount(0)
  // the card's CHROME, with the question's own words excluded: a flashcard is allowed to say
  // "the Mount position" — that is the question, not the card repeating the graph.
  const txt = await page.evaluate(() => {
    const c = document.querySelector("[data-landcard]") as HTMLElement
    if (!c) return ""
    const clone = c.cloneNode(true) as HTMLElement
    clone.querySelectorAll("[data-land-q]").forEach((q) => q.remove())
    return (clone.textContent || "").trim()
  })

  const name = await page.evaluate(() => {
    const a = (window as Any).__neural
    return a.posFamily(a.nodes[a.currentPos].t)
  })
  expect(name, "premise: the state has a name").toBeTruthy()
  expect(
    txt.includes(name),
    `the landing card does not print "${name}" (meta line was "${txt}")`,
  ).toBe(false)
  expect(
    /\b(top|bottom|attacking|defending)\b/i.test(txt),
    `nor the side (meta line was "${txt}")`,
  ).toBe(false)
  await expect(page.locator("[data-land-close]"), "a small way out, top right").toHaveCount(1)
})

/** The complete article owns native scrolling independently of the scored card.
 * The fixture still authors films; prose comes from the real published page.
 * D-318 retires the reading shelf: Questions now hides through its section eye.
 * The article lifetime and real mouse assertions remain unchanged. */
test("the complete article renders automatically and survives the question lifetime", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await seedDossier(page)
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await expect(page.locator("[data-land-more]")).toHaveCount(0)
  await expect(page.locator("[data-reader-body]")).toContainText("Training")
  expect(await page.evaluate(() => !!(window as Any).__neural.paused), "rendering an article does not pause a live roll").toBe(false)
  // Compare the complete DOM text: expanded reading also reveals the How it works heading.
  const article = await page.locator("[data-reader-body]").textContent()
  // D-338: Questions has no header; the card closes with its own ✕.
  await page.locator('[data-land-close]').scrollIntoViewIfNeeded()
  await j.clickByMouse('[data-land-close]', "hide Questions with the card's ✕")
  await expect(page.locator("[data-landcard]")).toHaveCount(0)
  await expect(page.locator("[data-reader-body]")).toHaveText(article!)
  // D-338 (CI 11e7f83ff): the reader's bottom edge is now the closed Questions label, game input;
  // the wheel goes over reading on screen at arrival, the Videos section's own text, as in reading-mode.
  await page.locator("[data-reader]").evaluate(e => { e.scrollTop = 0 }) // the ✕ above scrolled the Videos text away
  await j.readerLayoutSettled()
  // STALE CONTRACT (D-368, layout C): nothing is lifted into the game; the Videos section opens the article after the
  // stage, below the fold here, and the whole game flow (its head included) is game input (gameInput). So the text is
  // brought into view first, by a programmatic scroll, which is not a reading input; the second wheel must still
  // continue the gesture in the native scrollport.
  // U65 note (owner, 2026-10-29): the duplicate credits tile is retired; wheel over How it works instead.
  const subtitle = page.locator('[data-reader-body] [data-section-type=overview] p').first()
  await subtitle.evaluate(e => e.scrollIntoView({ block: "center" }))
  await j.readerLayoutSettled()
  const r = await subtitle.boundingBox()
  expect(r && r.y + r.height / 2 < (page.viewportSize()?.height ?? 900), "premise: How it works text is on screen").toBe(true)
  await page.mouse.move(r!.x + r!.width / 2, r!.y + r!.height / 2)
  await page.mouse.wheel(0, 300)
  await expect(page.locator("[data-reader]")).toHaveAttribute("data-reading-expanded", "")
  const at = await page.locator("[data-reader]").evaluate(e => e.scrollTop)
  await page.mouse.wheel(0, 300)
  await expect.poll(() => page.locator("[data-reader]").evaluate(e => e.scrollTop)).toBeGreaterThan(at)
  await j.advance(20000)
  expect((await j.beats()).filter(b => b.beat === "land_q_expired")).toEqual([])
  await page.evaluate(() => (window as Any).__neural.clearOptions())
  await expect(page.locator("[data-reader-body]")).toHaveText(article!)
})

test("the film row rides the game card", async ({ page }) => {
  const j = journey(page)
  // the DSL serves `{}` for dossier chunks by design; this journey wants the real thing
  await j.boot("/", {
    routes: {},
  } as Any).catch(() => {})
  await page.unroute("**/static/neural/content/*.json").catch(() => {})
  await page.route("**/static/neural/content/*.json", (r: Any) =>
    r.fulfill({
      body: JSON.stringify({
        "Mount|Top": {
          def: "Master offensive strategies from top Mount.",
          clips: [{ id: "aaaaaaaaaaa", title: "Mount control", by: "Coach", vertical: false }],
        },
      }),
      contentType: "application/json",
    }),
  )
  await j.land("Mount Top")
  await j.advance(2000)

  // The same existing host belongs to the shared native game flow. STALE CONTRACT (D-338): with
  // the article shown it leads that flow in its Videos section, above Moves and Questions, never
  // beside or over the card (that layout is the map view's).
  const film = await page.evaluate(() => {
    const a = (window as Any).__neural
    const f = a._landFilmEl
    if (!f) return null
    const fr = f.getBoundingClientRect(), hr = a.optionsRef.current.getBoundingClientRect(), r = a._reader
    return { clips: f.querySelectorAll(".ng-clip").length,
             // The film's one home on a game page is the stage's media home. (A Videos-slot branch, r.videoCard, was dead: the reader
             // has had no videoCard since U65.)
             shared: f.parentElement === r.mediaHome && r.mediaHome.parentElement === r.game,
             // U104: the film starts level with the asking line, which lives in the Moves row's bottom band, so "below Moves" is
             // below the painted Moves cards, not the row's box (8px of empty band at 1440).
             layout: r.game.dataset.mediaLayout,
             belowMoves: fr.top >= Math.max(...[...a.optionsRef.current.querySelectorAll("[data-tech]")].map((c: Any) => c.getBoundingClientRect().bottom).filter((b: number) => b > 0), hr.top) - .5,
             inCard: !!(a._landEl && a._landEl.contains(f)) }
  })
  expect(film, "the film row is up").not.toBeNull()
  expect(film!.inCard, "outside the practice card").toBe(false)
  expect(film!.clips, "with the authored clip").toBeGreaterThan(0)
  expect(film!.shared, "one media host shares the scrollport with practice").toBe(true)
  // STALE CONTRACT (D-368, layout C, reversing D-338): Moves lead, and the current card is the stage after them,
  // beside the question where the width holds it, otherwise above it. U52 b: stacked, it follows the question.
  expect(["side-by-side", "stacked"], "the current card is the stage: beside the question or stacked after it").toContain(film!.layout)
  expect(film!.belowMoves, "Moves lead the flow, above the stage").toBe(true)
})

test("a node you are NOT standing on still opens the GAME CARD, never a second surface", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(1200)

  // a TECHNIQUE — what a coach taps in their class list. Since v1.132.0 it NAVIGATES: the
  // exchange stages ON the technique (URL, focus, camera), and the card — still the technique's,
  // star and all — arrives in the position card's exact anatomy: FOLDED (the owner retired the
  // auto-expand: "it automatically shows more instead of showing less").
  const tech = await page.evaluate(() => {
    const a = (window as Any).__neural
    // Choose a normal transition explicitly: arbitrary graph order can put a
    // submission-control escape first, which opens the defense surface instead.
    const n = a.nodes[a._idIndex.get("Transitions/Knee-Slice-Pass")]
    if (!n || n.idx === a.currentPos) throw new Error("Knee Slice Pass fixture is unavailable")
    // author something behind `More`, or v1.101.9 renders no `More` and nothing to unfold
    const w = window as Any
    w.NG_CONTENT = w.NG_CONTENT || {}; w.NG_CONTENT.decks = w.NG_CONTENT.decks || {}
    w.NG_CONTENT.decks[n.t] = { def: "Seeded.", principles: ["Seeded principle"] }
    a.openDossier(n.idx)
    return { id: n.id, t: n.t }
  })
  await j.advance(6500) // the star belongs to the graph label, which arrives after the camera flight

  const st = await page.evaluate(() => {
    const a = (window as Any).__neural
    const body = a._readerEl
    const add = document.querySelector("[data-seat-star]")
    // v1.255.1: "the in-node container is gone for good" and "no node-dossier sheet opens" went with the two surfaces
    // themselves (§6.8, deleted outright): with no element left, either assertion could only pass.
    return {
      card: !!a._landEl,
      unfolded: !!body,
      capture: add ? add.getAttribute("data-list-add") : null,
      zoom: a.cam.vw / a.graphW,
    }
  })
  expect(st.card, "the game card is what opens").toBe(true)
  expect(st.unfolded, "the full article is already present").toBe(true)
  expect(st.capture, "and the seat star captures the TECHNIQUE, not its origin position").toBe(tech.id)
  // flown TO the node, not INTO it: the old path drove the camera to graphW*0.0085
  expect(st.zoom, "the camera stops at reading distance, not inside the node").toBeGreaterThan(0.02)

  // ...and your OWN node, with the card dismissed, rebuilds it rather than reaching for a sheet.
  // That fallthrough is exactly how the sheet appeared over "Your current position".
  await page.evaluate(() => {
    const a = (window as Any).__neural
    // author something for THIS state too, so "unfolded" is a claim that can be made at all
    const key = a.deckKeyFor(a.nodes[a.currentPos]).key
    const w = window as Any
    w.NG_CONTENT = w.NG_CONTENT || {}; w.NG_CONTENT.decks = w.NG_CONTENT.decks || {}
    w.NG_CONTENT.decks[key] = { def: "Seeded.", principles: ["Seeded principle"] }
    a.clearLandCard()
    a.openDossier(a.currentPos)
  })
  await j.advance(400)
  const self = await page.evaluate(() => {
    const a = (window as Any).__neural
    const body = a._readerEl
    return { card: !!a._landEl, unfolded: !!body }
  })
  expect(self.card, "a dismissed card is rebuilt, not replaced").toBe(true)
  expect(self.unfolded, "the article survives rebuilding the question").toBe(true)
})

/**
 * THE SHEET'S OWN CONTROLS MUST SURVIVE THE CANVAS'S POINTER CAPTURE.
 *
 * `attachInput`'s pointerdown calls `setPointerCapture` on the app wrap, which retargets pointerup
 * — so the browser computes the click target from the down/up common ancestor and a listener on a
 * button INSIDE an overlay never fires. This repo has paid for it twice (the coach button in
 * v1.69.1, every control in the in-node dossier in v1.81.x). Making the sheet a desktop surface
 * exposed it a third time: "Add to today's class list" was visible, enabled, hit-testable — and
 * dead. Traced as `doc-down:dsListTxt` then `doc-click:` on an element with no class at all.
 */
test("the seat's capture star really is clickable, by mouse", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.advance(1200)

  const id = await page.evaluate(() => {
    const a = (window as Any).__neural
    const n = a.nodes[a._idIndex.get("Transitions/Knee-Slice-Pass")]
    if (!n || n.idx === a.currentPos) throw new Error("Knee Slice Pass fixture is unavailable")
    // EXACTLY one list, so a capture is one tap and not the destination picker
    a.lists = {}
    a.newList()
    a.openDossier(n.idx)
    return n.id
  })
  await j.advance(6500) // wait for the graph seat label, not just the independently mounted card
  // the card enters on a REAL-time CSS animation (ngCardInX, .28s) and `advance` pumps the
  // SIMULATED clock — so a click dispatched immediately lands on a card still fading in
  await page.waitForTimeout(400)
  // …AND THE DECK CHUNKS MUST HAVE LANDED (v1.171.0). The hand's warm-up fetches resolve on the
  // REAL clock, each batch fires onFlashcardsReady → buildDrillPanel → applyDeckVisibility,
  // which closes an open picker ("an anchored chooser cannot outlive the surface it hangs off").
  // A batch landing a few ms AFTER the click below closed the picker this test then looked for —
  // a race the 400ms above won by luck until a heavier bundle lost it 4 of 4 runs. Wait for the
  // in-flight map to drain, so the click is the last thing that happens to the card.
  await page.waitForFunction(() => {
    const a = (window as Any).__neural
    return !a._hydrateRefresh && !Object.keys(a._deckWaits || {}).length
  }, null, { timeout: 15000 })
  await page.waitForTimeout(100)

  const sel = `[data-list-add="${id}"][data-list-surface="seat"]`
  await j.clickByMouse(sel, "the seat's capture star")
  await j.advance(200)
  // v1.101.9: the `+` NEVER files on its own — it asks. One list still asks, because "the last
  // list you touched" is not a destination the user chose.
  await expect(page.locator("[data-list-picker]"), "the star asks where it goes").toHaveCount(1)
  expect(
    await page.evaluate(() =>
      Object.values((window as Any).__neural.lists || {}).some((l: Any) => (l.items || []).length),
    ),
    "and files nothing until a list is picked",
  ).toBe(false)
  await j.clickByMouse("[data-list-pick]", "the destination the reader chose")
  await j.advance(300)
  expect(
    await page.evaluate((nid: string) => {
      const a = (window as Any).__neural
      return Object.values(a.lists || {}).some((l: Any) => (l.items || []).indexOf(nid) >= 0)
    }, id),
    "the technique a coach read about lands in their class list",
  ).toBe(true)
  await j.expectBeat("list_item_added")
})

/**
 * THE CORNER CLEARANCE IS THE QUESTION'S, NOT THE BLOCK'S. `[data-land-q]` wraps the question
 * line AND the three answers; putting the `padding-right` that clears the `+`/✕ on the wrapper
 * inset the answers too — and they are `white-space:nowrap` with an ellipsis, so 54px of padding
 * is 54px of answer text that stops being readable. Only the line that actually runs under the
 * corner controls pays for them.
 */
test("only the question line clears the corner controls — the answers get their width back", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openQuestion() // U47 d: the answers lay out once the question is taken up
  await j.advance(1500)

  const m = await page.evaluate(() => {
    const wrap = document.querySelector("[data-land-q]") as HTMLElement
    if (!wrap) return null
    const qt = wrap.firstElementChild as HTMLElement
    const opt = wrap.querySelector("[data-land-mc-opt]") as HTMLElement
    const corner = document.querySelector("[data-land-corner]") as HTMLElement
    if (!opt || !corner) return null
    // where the question's TEXT ends, not where its box does — padding is inside the rect
    const range = document.createRange()
    range.selectNodeContents(qt)
    return {
      wrapPad: getComputedStyle(wrap).paddingRight,
      qtPad: getComputedStyle(qt).paddingRight,
      optWidth: Math.round(opt.getBoundingClientRect().width),
      wrapWidth: Math.round(wrap.getBoundingClientRect().width),
      textRight: Math.round(range.getBoundingClientRect().right),
      cornerLeft: Math.round(corner.getBoundingClientRect().left),
    }
  })
  expect(m, "a multiple-choice question is on the card").not.toBeNull()

  expect(m!.wrapPad, "the block does not inset the answers").toBe("0px")
  expect(
    m!.optWidth,
    `an answer spans the card's full width (${m!.optWidth} of ${m!.wrapWidth})`,
  ).toBe(m!.wrapWidth)
  expect(m!.qtPad, "the question line carries the clearance instead").toBe("54px")
  expect(
    m!.textRight,
    `and its text really stops before the corner (text ends ${m!.textRight}, corner starts ${m!.cornerLeft})`,
  ).toBeLessThanOrEqual(m!.cornerLeft)
})

/** Native article scrolling replaces the former virtual More column. These
 * checks measure the rendered viewport and the last paragraph's reachability. */
for (const height of [900, 720]) {
  test(`the complete article has a native scrollport at ${height}px tall`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height })
    const j = journey(page)
    await j.boot("/Positions/Mount/Top")
    await j.advance(5000)
    await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
    // D-338 retired the Focus click this used to enter reading with; focusing the prose reads.
    await page.locator("[data-reader-body]").focus()
    await page.keyboard.press("Control+End")
    await expect.poll(() => page.locator("[data-reader]").evaluate(e => e.scrollHeight - e.clientHeight - e.scrollTop), { message: "native scrolling reaches the article end" }).toBeLessThan(2)
    const end = await page.locator("[data-reader]").evaluate(e => ({ top: e.getBoundingClientRect().top, bottom: e.getBoundingClientRect().bottom, scroll: e.scrollTop, remaining: e.scrollHeight - e.clientHeight - e.scrollTop }))
    expect(end.top).toBeGreaterThanOrEqual(0)
    // v1.253.0 (owner, 2026-11-09): with the shelf's reservation retired the scrollport runs to the fold, so it may end at it.
    expect(end.bottom).toBeLessThanOrEqual(height)
    expect(end.scroll).toBeGreaterThan(0)
    expect(end.remaining).toBeLessThan(2)
  })
}

/**
 * TAPPING A TECHNIQUE NAVIGATES TO IT (v1.132.0 — this REVERSES v1.129.1's read-in-place rule,
 * by the owner's own correction: "when you click on a transition or on a submission, you navigate
 * to it. The URL changes to it, and the landcard is standard.")
 *
 * The tap lands ON the technique: URL = its page, camera/focus = its node, the card = the
 * position card's exact anatomy (no header, no "Roll from here", folded) — while the SEAT stays
 * the technique's origin position (the engine's states are positions), staged and paused. Play
 * ran the exchange (retired with the transport in v1.134.0 — the staged card itself is the go).
 */
test("tapping a transition navigates to it — URL, focus and a standard staged card", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom")
  await j.advance(6000)
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => document.body.getBoundingClientRect().top)
    await j.advance(400)
  }

  const target = await page.evaluate(() => {
    const a: any = (window as any).__neural
    const scale = a.W / a.cam.vw
    for (const n of a.nodes) {
      // This journey asserts staging at an origin position. Submissions are
      // playable states themselves, so they cannot be this fixture's subject.
      if (n.ty !== "transitions" || !a.rsAllowsIdx(n.idx)) continue
      const sx = (n.x - a.cam.cx) * scale + a.W / 2
      const sy = (a._LY(n) - a.cam.cy) * scale + a.H / 2
      if (sx > 120 && sx < a.W - 320 && sy > 90 && sy < a.H - 340) {
        // The flashcard can cover a node inside these viewport bounds. A real
        // graph tap must reach the canvas, not a question or answer above it.
        const hit = document.elementFromPoint(sx, sy)
        if (!a._onMap(hit) && hit !== a.wrapRef.current) continue
        return { sx, sy, t: n.t, ty: n.ty, idx: n.idx }
      }
    }
    return null
  })
  expect(target, "there is a technique on screen to tap").not.toBeNull()

  await page.mouse.click(target!.sx, target!.sy)
  await j.advance(2000)

  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural
    const card = document.querySelector("[data-landcard]") as HTMLElement | null
    const more = document.querySelector("[data-land-more-body]") as HTMLElement | null
    return {
      url: location.pathname,
      posTy: a.nodes[a.currentPos].ty,
      paused: a.paused,
      focus: a.focusIdx >= 0 ? a.nodes[a.focusIdx] : null,
      staged: a._stagedTech ? a.nodes[a._stagedTech.idx].t : null,
      mode: card ? card.getAttribute("data-landcard") : null,
      cardAbout: a._landIdx != null && a.nodes[a._landIdx] ? a.nodes[a._landIdx].t : null,
      header: !!document.querySelector("[data-land-id]"),
      playBtn: !!document.querySelector("[data-land-play]"),
      folded: !more || more.style.display === "none",
    }
  })
  // the tap may land on either half of the technique's pair — same site, either member
  const site = (t: string) => t
  expect(after.url, "the URL follows the tapped technique").not.toBe("/Positions/Side-Control")
  expect(after.staged, "the exchange is staged on the tapped technique").toBe(site(target!.t))
  expect(after.cardAbout, "the card reads the technique").toBe(target!.t)
  expect(after.mode, "in the technique skin").toBe("attempt")
  expect(after.header, "with NO header — the graph names the focus").toBe(false)
  expect(after.playBtn, "and NO 'Roll from here' — play is the one go control").toBe(false)
  expect(after.folded, "folded, exactly like a position's card").toBe(true)
  expect(after.posTy, "the seat under it is a real position").toBe("positions")
  expect(after.paused, "staged: the clock is held until play").toBe(true)
  expect(after.focus && after.focus.t, "the graph focus IS the technique").toBe(target!.t)
})

/**
 * A MOUSE CAN DRAG THE HAND (v1.129.1).
 *
 * Owner: "Seems like I'm not able to scroll the options horizontally anymore. Either dragging or
 * horizontally scrolling is not working."
 *
 * The WHEEL was fine — measured, a vertical wheel moved `scrollLeft` 0 -> 351 and a horizontal one
 * -> 675. DRAGGING never worked: 0 -> 0 across a 600px press-and-drag, because no browser
 * drag-scrolls an `overflow-x: auto` element with a mouse. v1.123.0 built a drag for this and
 * reverted it, correctly — that one was written for TOUCH, where the browser already scrolls
 * natively, so its own mutants could not kill its test. Mouse is the case that is really broken and
 * really testable.
 */
test("a mouse can drag the option row, and a drag is not a pick", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Side Control Top")
  await j.advance(1200)

  const t = await page.evaluate(() => {
    const a: any = (window as any).__neural
    const r = a.optionsRef.current
    const b = r.getBoundingClientRect()
    return {
      left: r.scrollLeft,
      overflow: r.scrollWidth - r.clientWidth,
      cy: (b.top + b.bottom) / 2,
      pos: a.nodes[a.currentPos].t,
      moves: a.moveCount,
    }
  })
  expect(t.overflow, "this hand really does overflow the tray").toBeGreaterThan(200)
  expect(t.left, "and starts at the left").toBe(0)

  await page.mouse.move(1000, t.cy)
  await page.mouse.down()
  for (let x = 1000; x >= 400; x -= 60) {
    await page.mouse.move(x, t.cy)
    await j.advance(16)
  }
  await page.mouse.up()
  await j.advance(300)

  const after = await page.evaluate(() => {
    const a: any = (window as any).__neural
    return {
      left: a.optionsRef.current.scrollLeft,
      pos: a.nodes[a.currentPos].t,
      moves: a.moveCount,
    }
  })
  expect(after.left, `the drag scrolled the hand (0 -> ${Math.round(after.left)})`).toBeGreaterThan(200)
  // A DRAG IS NOT A PICK. Without the capture-phase click suppressor every drag that ended over a
  // card would COMMIT that move — worse than not being able to scroll at all.
  expect(after.pos, "and committed nothing").toBe(t.pos)
  expect(after.moves, "no move was spent").toBe(t.moves)
})

/**
 * THE BACKGROUND LADDER (v1.134.0, owner). The v1.129.5 stand-down/restore latch pair is gone —
 * "clicking once on the bg of the graph will close the card, clicking it again will deselect
 * and zoom out a little." Click 1: the card CLOSES (question declined, free) and the hand
 * stays. Click 2: FREE ROAM — tray cleared, camera pulled back on where you stood. A node
 * click from roam stages fresh, exactly like roam-and-stage always did.
 * v1.227.0: the owner's 2026-10-15 journey rule supersedes v1.134.0's same-node
 * restore. Every orb click starts a new journey, including the current position
 * after dismissal. Its legal hand membership stays exact; the new deal can rank
 * those choices using the latest odds. M17 restores the old card-only branch and
 * fails the fresh-journey assertion below.
 */
// BGCLOSE (v1.294.0; the owner, 19 Nov 2026). This journey was THE pin of the background ladder of v1.134.0: "background taps:
// close the card, then free roam, and a node click stages fresh". Tap 1 closed the card and kept the hand (asserted: the hand
// survived, roam false); tap 2 was free roam. The owner replaced his ladder: one press on the bare map closes the page whole.
// Re-pointed, claim by claim: the same-node orb's fresh journey with the same hand (it never needed the first tap: asserted
// as loaded now); ONE press reaches what the second tap reached (the card and the hand gone, both steps' beats, free roam);
// a node click from there stages fresh. What is no longer claimed, because it is no longer true: "the hand survived" a
// press on the map. The address, the title, Back and Forward are map-press-closes-page.spec.ts's.
// ROLLCARD (1 Dec 2026, dev 64cf05bde's push run, shard 4: "the card is up to begin with", false, at 757 ms; 1 red in 644
// e2e-full runs since 14 Oct). THE ARRIVAL IS WALL-CLOCK: on a page address the first hand and this card are dealt inside
// `reader.open`, which runs only once the lazily imported reader.js has arrived (`_readArticle`, since v1.225.0). Pumping the
// game clock does not settle a download, so the read below raced the module and once lost. The boot now waits for the reader
// to be ready, as the commit-camera test below always has and url-arrival.spec.ts has since v1.225.0. THE CLAIM IS UNCHANGED:
// the card must still be up to begin with; only the moment of the read moved, to after the arrival. Measured with reader.js
// held 1.5 s by the harness: red without the wait (CI's error), green with it.
test("one press on the bare map closes the card and the hand at once (free roam), and a node click stages fresh", async ({
  page,
}) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom")
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.advance(6000)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => document.body.getBoundingClientRect().top)
    await j.advance(400)
  }
  expect(
    await page.evaluate(() => !!(window as any).__neural._landEl),
    "the card is up to begin with",
  ).toBe(true)

  // Drive real pointer input: calling stageRollAt directly bypasses the same-node
  // shortcut in attachInput/openDossier, which was the broken route after free roam.
  const clickBackground = async () => {
    const point = await page.evaluate(() => {
      const a: any = (window as any).__neural
      for (let y = 100; y < a.H - 100; y += 40) {
        for (let x = 100; x < a.W - 100; x += 40) {
          const hit = document.elementFromPoint(x, y)
          if (!a._onMap(hit) && hit !== a.wrapRef.current) continue
          a._updateHover({ clientX: x, clientY: y })
          if (!a._hover) return { x, y }
        }
      }
      return null
    })
    expect(point, "an unobstructed empty point on the graph").not.toBeNull()
    await page.mouse.click(point!.x, point!.y)
  }
  const clickCurrentNode = async () => {
    const point = await page.evaluate(() => {
      const a: any = (window as any).__neural
      const n = a.nodes[a.currentPos]
      const rect = a.canvas.getBoundingClientRect()
      const scale = a.W / a.cam.vw
      const x = rect.left + (n.x - a.cam.cx) * scale + a.W / 2
      const y = rect.top + (a._LY(n) - a.cam.cy) * scale + a.H / 2
      const hit = document.elementFromPoint(x, y)
      return { x, y, reachable: a._onMap(hit) || hit === a.wrapRef.current }
    })
    expect(point.reachable, "the current node is reachable by mouse").toBe(true)
    await page.mouse.click(point.x, point.y)
  }

  // The same-node orb starts a fresh journey with exactly the same legal choices.
  const beforeRestage = await page.evaluate(() => {
    const a = (window as any).__neural
    return { journey: a._journeyId, hand: a.optionIdxs.slice() }
  })
  await clickCurrentNode()
  await expect(page.locator("[data-landcard]")).toBeVisible()
  const restaged = await page.evaluate(() => {
    const a = (window as any).__neural
    return { journey: a._journeyId, hand: a.optionIdxs.slice(), paused: a.paused, played: a._played }
  })
  expect(restaged.journey, "the orb click starts a fresh journey").toBeGreaterThan(beforeRestage.journey)
  expect(restaged.hand.sort((a: number, b: number) => a - b), "exact legal hand membership survives the restage")
    .toEqual(beforeRestage.hand.sort((a: number, b: number) => a - b))
  expect({ paused: restaged.paused, played: restaged.played }).toEqual({ paused: true, played: false })

  // ONE press: the card and the hand go together, with both steps' beats, and the board is in free roam
  const from = await page.evaluate(() => ((window as any).__neural.beats || []).length)
  await clickBackground()
  await j.advance(300)
  const after = await page.evaluate((from) => {
    const a: any = (window as any).__neural
    return { card: !!a._landEl, roam: !!a._roam, tray: (a.optionIdxs || []).length, beats: (a.beats || []).slice(from).map((b: any) => b.beat) }
  }, from)
  expect([after.card, after.tray, after.roam], "one press: the card closed, no hand left, free roam").toEqual([false, 0, true])
  expect(after.beats, "the dismissal is named").toContain("land_dismissed")
  expect(after.beats).toContain("roam_entered")

  // a node click stages fresh — the surfaces come back whole
  await clickCurrentNode()
  await j.advance(2000)
  const back = await page.evaluate(() => {
    const a: any = (window as any).__neural
    const c = document.querySelector("[data-landcard]") as HTMLElement | null
    return { roam: !!a._roam, card: !!c && getComputedStyle(c).visibility !== "hidden", tray: (a.optionIdxs || []).length }
  })
  expect(back.roam, "roam ends on a stage").toBe(false)
  expect(back.card, "the card is back").toBe(true)
  await expect(page.locator("[data-landcard]")).toBeVisible()
  expect(back.tray, "and the hand with it").toBeGreaterThan(0)
})

/**
 * THE COMMIT HANDS THE CAMERA TO THE ROLL (v1.135.1). Owner: "when I pick one of the options,
 * the camera doesn't immediately follow the signal that's pulsing … It's very bad gameplay."
 * The pick's click wrote `lastInteract`, and userActiveNow() is the one condition that
 * suppresses the follow-cam — 4 game-seconds of frozen camera while the pulse left. Committing
 * now ages the latch out and releases any focus lease (the ownership doctrine's "asking to go
 * somewhere else is a decision" case), so the follow-cam tracks the travel from frame one.
 * Mutant that must die: dropping the releaseCamera + lastInteract aging from enterAttempt.
 */
test("the commit hands the camera to the roll", async ({ page }) => {
  const j = journey(page)
  await j.boot("/Positions/Side-Control/Bottom")
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.advance(6000)
  const res = await page.evaluate(() => {
    const a: any = (window as any).__neural
    if (!a._optList || !a._optList.length) return null
    a.holdCamera()                 // a standing lease, as a share flight would leave
    a.lastInteract = a.now         // the pick's own click, as attachInput writes it
    const activeBefore = a.userActiveNow()
    a.enterAttempt(a._optList[0])
    return { activeBefore, activeAfter: a.userActiveNow(), held: a.camHeld() }
  })
  expect(res, "a dealt hand to commit from").not.toBeNull()
  expect(res!.activeBefore, "the click really had latched activity").toBe(true)
  expect(res!.activeAfter, "the commit aged the latch — the follow-cam is free").toBe(false)
  expect(res!.held, "and the focus lease is released").toBe(false)
})
