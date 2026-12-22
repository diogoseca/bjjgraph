import { test, expect } from "@playwright/test"
import { journey } from "../dsl"

/**
 * THE THREE BOTTOM LAYERS ARE STICKY (v1.171.0, owner).
 * v1.227.0: the owner's 2026-10-15 journey rule supersedes v1.134.0.
 * The catch fixture supplies prior-play provenance; a navigation alone stays calm.
 *
 * "When he closes that he now only sees the outcomes … if he clicks another node at that
 * instance, then another row of videos and another row of multiple-choice cards will show up
 * and it shouldn't. It should still be collapsed." The film row, the question card and the hand
 * each collapse from their own ghost ✕ and come back from the dock at bottom-centre; the choice
 * is a setting (`landFilm` · `landCard` · `landHand`), so it survives the next landing, a reload
 * and (per-key LWW) another device. A collapsed CARD is not built: no question, no clock, no
 * miss, `land_q_skipped {reason:"collapsed"}`; expanding it mid-landing asks then. A collapsed
 * HAND is dealt and hidden — the roll waits — escapes included (v1.171.1, owner).
 *
 * Surfaces: [data-land-close] [data-film-close] [data-hand-close] [data-layer-dock]
 *           [data-layer-show=film|card|hand] [data-layer-toggle=hand] [data-shows-pick=…] · settings above
 * Seams:    setLayer · _layerOn · _handShown · _applyLayers · _syncHandLayer · _landDatum ·
 *           _renderLayerDock · renderLandCard's collapsed branch · _tapBackground (untouched)
 *
 * Every handle is clicked with `j.clickByMouse` — a control inside a fixed overlay is dead to a
 * real mouse unless `attachInput` names it (§6.1), and `locator.click()` cannot tell (§6.3).
 *
 * MUTANTS (a claim is gated only when its mutant turns a named test red — §8). 11 of 11 killed
 * at v1.171.0 (tests/artifacts has no runner for this; the table is in the archive entry):
 *   M1  delete the collapsed branch in renderLandCard      → "sticky" (card built), "asks nothing"
 *   M2  setLayer writes the value but forgets `this.set`    → "survives a reload" — pinned by the
 *       LWW STAMP assert, not by the reload: other writers save the blob within the window, so
 *       a bare `this.settings[k] = v` survives a reload and only loses cross-device
 *   M3  drop `_syncHandLayer()` from enterLand              → "survives a reload" — the hidden
 *       style LINGERS on the persistent tray across ordinary deals, so the only deal that can
 *       tell is the FIRST one on a fresh element ("independent" alone did NOT kill it)
 *   M4  drop `_handShown()` from the digit gate             → "independent" (`1` opens a sheet)
 *   M5  drop `_layerDockEl` from attachInput's list          → "sticky" (clickByMouse on the dock)
 *   M6  drop `this._bandBot = null` in setLayer              → "geometry" (band cache kept)
 *   M7  `_tapBackground` calls setLayer instead of clearing  → "a press on the map is a gesture" (was "background ladder")
 *   M8  the skip reason is not "collapsed"                   → "sticky" (reason)
 *   M9  `_dockLandCard` ignores the datum when the hand hides → "geometry" (card stays at 236)
 *   M10 drop the 44px box on the phone glyphs                → "phone"
 *   M11 `_handShown` forces the escapes visible (v1.171.0's rule) → "caught" (v1.171.1 reversed it)
 *   M12 the caught sentence keeps its "drill to loosen it" tail → "caught"
 * NOT PINNED HERE (by design): that the camera actually reclaims the freed band after a toggle —
 * the band is asserted DROPPED (`_bandBot === null`), not re-measured; the settings rows' copy;
 * and the film ✕ hiding while a clip is expanded (no clip plays under the harness).
 */

const read = async (page: any) => {
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible();
  return page.evaluate(() => {
    const a = (window as any).__neural
    const beats = (a.beats || []).slice()
    return {
      card: !!a._landEl,
      cardEls: document.querySelectorAll("[data-landcard]").length,
      more: !!a._readerEl,
      moreOpen: !!a._reader?.interacting,
      // D-338: with the article shown the film lives in its Videos section, which hides its body.
      film: !!a._landFilmEl && a._landFilmEl.checkVisibility(),
      tray: (a.optionIdxs || []).length,
      trayVis: getComputedStyle(a.optionsRef.current).visibility,
      pick: !!a._optPick,
      pending: !!a._landPending,
      remaining: a._decision ? a._decision.remaining : "no-decision",
      landMc: !!(a._mc && a._mc.surface === "land"),
      landIdx: a._landIdx,
      cur: a.currentPos,
      // ...and the videos' one preference there is the section's (D-338), landFilm in the map view.
      keys: { film: a.get(a.get("readerBook", true) ? "readerSection.videos" : "landFilm", true), card: a.get("landCard", true), hand: a.get("landHand", true) },
      dock: Array.from(document.querySelectorAll("[data-layer-show]")).map((b: any) => b.getAttribute("data-layer-show")),
      dockEls: document.querySelectorAll("[data-layer-dock]").length,
      beats: beats.map((b: any) => b.beat),
      skips: beats.filter((b: any) => b.beat === "land_q_skipped").map((b: any) => b.reason),
      shown: beats.filter((b: any) => b.beat === "land_q_shown").length,
      answered: beats.filter((b: any) => b.beat === "land_q_answered").length,
      detail: !!a._detailCtx,
      bandBot: a._bandBot,
      roam: !!a._roam,
    }
  })
}

// D-318 U1(1), CI 48be3a910 (STALE CONTRACT): with the article shown (Book on, the default on
// every route) the reading shelf is gone; a closed Questions or Moves reopens from the label it
// leaves (D-338, which also removed the section eyes and headers).
// The dock keeps its claims in the MAP view (Book off), where it also restores the hidden article.
// No control turns Book off (D-338: no View menu), so the map view boots as a returning reader
// left it: the persisted setting the app reads. A dock claim with a reading twin runs in both.
// v1.253.0 (owner, U114 a, 2026-11-09): the shelf and the article's ✕ are retired, and with them the map view (Book off) these
// tests also ran in: readerBook is no longer read. One view is left, and no dock glyph exists in it (the hidden shelf's buttons were
// the glyphs these lists counted): a closed part comes back from its own label or index row.
type View = "reading"
const VIEWS: View[] = ["reading"]
const bootIn = (j: any, _view: View) => j.boot("/")
const docked = (_view: View, ..._parts: string[]): string[] => []
// STALE SPEC (D-355, U11, U131 b2): where the index shows (1440x900 here) its row carries the closed state and reopens a part.
// Without the index a closed part leaves no label (U131 b2): its message's Undo, then its Settings switch, reopen it.
const indexed = (page: any) => page.locator(".ng-reader-toc").isVisible()
const restore = async (page: any, j: any, view: View, part: "card" | "hand") => {
  // A catch can replace the article asynchronously. Choose its index/label only once that
  // article is published; the old hidden index is not evidence that the new page has no index.
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.readerLayoutSettled()
  if (await indexed(page)) return j.clickByMouse(`[data-toc-type="${part}"] a`, `the closed ${part === "card" ? "Questions" : "Moves"} index row`)
  // WAS (D-338): the label the closed part left. NOW (U131 b2): no label is left; while its message stands its Undo brings it back,
  // and after that its own Settings switch does.
  const message = `[data-hidesec-notice="${part}"] [data-hidesec-undo]`
  if (await page.locator(message).isVisible()) return j.clickByMouse(message, `the closed ${part === "card" ? "Questions" : "Moves"} message's Undo`)
  await page.evaluate(() => (window as any).__neural.openSettings("rolling"))
  // SETH2 B (v1.298.2): the card's switch is "During a roll, each place shows"; A question brings it back (the question was never off)
  const sw = part === "card" ? '[data-shows-pick="question"]' : `[data-layer-toggle="${part}"]`
  await page.locator(sw).scrollIntoViewIfNeeded()
  await j.clickByMouse(sw, `its Settings switch`)
  await page.keyboard.press("Escape")
}
const viewTitle = (_view: View) => " (reading view: the closed label)"

/** one deterministic hop through the tray (the returner spec's pattern): first transitions-type
 *  option, rigged to succeed, then wait for the next hand */
const hop = async (page: any, j: any, viaKeyboard = false) => {
  const t = await page.evaluate(() => {
    const a = (window as any).__neural
    for (const o of a.optionIdxs || []) {
      const n = a.nodes[typeof o === "number" ? o : o.idx]
      if (n && n.ty === "transitions") return n.t
    }
    return ""
  })
  expect(t, "a transitions-type option to hop on").not.toBe("")
  await j.rig("resolve", [0.01])
  await j.rig("outcome", [0.01])
  if (viaKeyboard) {
    // the tray may be hidden: commit through the deal's own pick closure, never through the DOM
    await page.evaluate((name: string) => {
      const a = (window as any).__neural
      const opt = (a._optList || []).find((o: any) => o.node && o.node.t === name)
      a._optPick(opt)
    }, t)
  } else {
    await j.pick(t)
  }
  await j.nextHand()
}

/** the DSL serves {} for content chunks, so a landing with film has to be authored
 *  (landcard-chrome.spec.ts's helper, verbatim) */
const seedFilm = (page: any) =>
  page.evaluate(() => {
    const a = (window as any).__neural
    const key = a.deckKeyFor(a.nodes[a.currentPos]).key
    const w = window as any
    w.NG_CONTENT = w.NG_CONTENT || {}
    w.NG_CONTENT.decks = w.NG_CONTENT.decks || {}
    w.NG_CONTENT.decks[key] = {
      def: "Seeded definition.",
      principles: ["P1", "P2"],
      counters: ["C1"],
      clips: [
        { id: "aQ2vFXXBn-o", title: "Countering a full inversion", who: "Gordon Ryan" },
        { id: "bQ2vFXXBn-o", title: "Second clip", who: "Someone" },
      ],
    }
    a._landQ = null
    a.renderLandCard(a.nodes[a.currentPos], "land", null)
  })

for (const view of VIEWS)
test(`the ✕ is sticky: the next landing builds no card and asks nothing, and the dock brings it back mid-landing${viewTitle(view)}`, async ({ page }) => {
  const j = journey(page)
  await bootIn(j, view)
  await j.land("Mount Top")
  const q0 = await j.landQuestion()
  expect(q0, "a fresh visitor's first landing asks (the on-phase is non-vacuous)").toBeTruthy()
  const s0 = await read(page)
  expect(s0.cardEls, "one card up to begin with").toBe(1)
  expect(s0.dockEls, "no shelf (retired, U114 a)").toBe(0)

  // ── the ✕, by mouse ──
  await j.clickByMouse("[data-land-close]", "the card's ✕")
  await j.advance(300)
  const s1 = await read(page)
  expect(s1.card, "the card is gone").toBe(false)
  expect(s1.keys.card, "…and the choice is persisted").toBe(false)
  expect(s1.tray, "the hand survived").toBeGreaterThan(0)
  expect(s1.beats, "the dismissal is named").toContain("land_dismissed")
  expect(s1.dock, "no dock glyph: the closed card's label or index row brings it back").toEqual(docked(view, "card"))
  if (await indexed(page)) await expect(page.locator('[data-toc-type="card"]'), "the closed card's index row shows it closed").toHaveAttribute("data-collapsed", "true")
  // WAS (D-338): "the closed card leaves its Questions label". NOW (U131 b2): it leaves its message in that place, and no label.
  else await expect(page.locator('[data-hidesec-notice="card"]'), "the closed card leaves its message").toBeVisible()
  expect(s1.landIdx, "the landing still knows its state (film + backfill invariant)").toBe(s1.cur)

  // ── the next landing: no card, a hand, the gap named ──
  await hop(page, j)
  const s2 = await read(page)
  expect(s2.card, "the next landing builds NO card").toBe(false)
  expect(s2.cardEls).toBe(0)
  expect(s2.tray, "but deals the hand").toBeGreaterThan(0)
  expect(s2.skips, "the skip is named with its own reason").toContain("collapsed")
  expect(s2.pending, "nothing pending").toBe(false)
  expect(s2.remaining, "no clock armed").toBe(null)
  expect(s2.landMc, "no land-surface MC truth").toBe(false)
  // the keys are dead: A grades nothing
  await page.keyboard.press("a")
  await j.advance(200)
  const s3 = await read(page)
  expect(s3.answered, "A–C grade nothing on a collapsed card").toBe(0)

  // ── expand from the dock (or the Questions eye), by mouse, mid-landing → THIS landing asks now ──
  await restore(page, j, view, "card")
  await j.advance(300)
  const q = await j.landQuestion()
  expect(q, "expanding mid-landing asks").toBeTruthy()
  await expect(page.locator("[data-land-q]"), "the question is on the table").toBeVisible()
  await j.openQuestion() // U47 d: restoring Questions rebuilds an asking card; Answer for Points arms its clock.
  const s4 = await read(page)
  expect(s4.keys.card).toBe(true)
  expect(s4.dockEls, "no shelf, with every layer open too").toBe(0)
  expect(s4.shown, "a second land_q_shown — the re-expanded landing's").toBeGreaterThan(s0.shown)
  expect(s4.remaining, "…and its clock armed").not.toBe(null)
  // Restoring a part focuses that part's own ✕ (the shelf it once stayed on is retired). Move into the question
  // before asserting the game keyboard shortcut.
  await page.locator("[data-land-mc-opt]").first().focus()
  await page.keyboard.press("abcd"[q!.correct])
  await j.advance(200)
  const s5 = await read(page)
  expect(s5.answered, "answered by key").toBe(1)
})

// STALE CONTRACT (D-338): these are the game layers' keys and the restore dock, the map view's
// state. With the article shown the videos follow their section, so this boots in the map view.
test("the choice survives a reload (persisted, read live at the next landing)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  // the press waits for the reader's layout (CLAUDE.md 6.3, `clickByMouse` before a layout settles). OPEN1: `j.land` returns on
  // the game clock, and with the opening x0.4 it returns about 6 s of game time sooner, before the reader (a deferred module,
  // wall clock) has finished laying out the card it adopted: the card stood 24 px right of its place for one frame, the press
  // measured there and landed on the map behind the ✕ (`land_q_declined:bg`, the roll closed), so no stamp was written
  await j.readerLayoutSettled()
  // through the real handle, and through setLayer's OWN save — no _flushSave here, so a writer
  // that forgets `this.set` (M2) leaves nothing for the next boot to find
  await j.clickByMouse("[data-land-close]", "the card's ✕")
  await page.evaluate(() => { const a = (window as any).__neural; a.setLayer("film", false, "settings"); a.setLayer("hand", false, "test") })
  await j.advance(1200) // > the 400ms save debounce
  // the per-key TIMESTAMP is the cross-device half of the claim: without it the LWW merge lets a
  // stale device's value win (M2 writes the value and forgets the stamp — a reload alone cannot
  // tell, because other writers save the blob within the window)
  const stamped = await page.evaluate(() => { const a = (window as any).__neural; return { card: (a._settingsAt || {}).landCard || 0, film: (a._settingsAt || {}).landFilm || 0 } })
  expect(stamped.card, "landCard carries its LWW stamp").toBeGreaterThan(0)
  expect(stamped.film, "landFilm carries its LWW stamp").toBeGreaterThan(0)
  await j.boot("/", { preserveStorage: true })
  const keys = await page.evaluate(() => { const a = (window as any).__neural; return { card: a.get("landCard", true), film: a.get("landFilm", true), dock: document.querySelectorAll("[data-layer-show]").length } })
  expect(keys.card, "landCard came back off").toBe(false)
  expect(keys.film, "landFilm came back off").toBe(false)
  // The app's own dock (.ng-layerdock, not the retired shelf) is up from boot until the reader arrives, which removes it (U114 a).
  expect(keys.dock, "the dock is up from boot, before any landing").toBe(3)
  await j.land("Mount Top")
  const s = await read(page)
  expect(s.card, "no card on the first landing after the reload").toBe(false)
  expect(s.tray, "a hand, as always").toBeGreaterThan(0)
  // the tray is a FRESH element after a reload, so only the per-landing sync can hide it (M3)
  expect(s.trayVis, "…hidden by the first deal, from a persisted key").toBe("hidden")
  expect(s.dock).toEqual(docked("reading", "film", "card", "hand"))
})

for (const view of VIEWS)
test(`the layers are independent: the film's ✕ keeps the card; the hand's ✕ hides a DEALT hand, kills the digits, and the roll still advances${viewTitle(view)}`, async ({ page }) => {
  const j = journey(page)
  await bootIn(j, view)
  await j.land("Mount Top")
  await seedFilm(page)
  await j.advance(400)
  expect((await read(page)).film, "film authored and up").toBe(true)
  expect((await read(page)).more, "the card's More sibling is authored too").toBe(true)

  // U65 note (owner, 2026-10-29): the duplicate credits tile is retired; the stage film owns its ✕.
  await j.clickByMouse('[data-film-close]', "the film's ✕")
  await j.advance(300)
  const f1 = await read(page)
  expect(f1.film, "the strip is gone").toBe(false)
  expect(f1.card, "the card is untouched").toBe(true)
  expect(f1.more, "film is independent: More stays with the card").toBe(true)
  expect(f1.keys.film).toBe(false)
  expect(f1.dock).toEqual(docked(view, "film"))
  // a re-render WITH film authored keeps its retained host hidden while the layer is off
  await seedFilm(page)
  await j.advance(300)
  const f2 = await read(page)
  expect(f2.film, "a re-render with film authored keeps the strip hidden").toBe(false)
  expect(f2.card).toBe(true)
  expect(f2.more, "a card rebuild preserves its independent More sibling").toBe(true)

  // ── the hand ──
  await j.clickByMouse("[data-hand-close]", "the hand's ✕")
  await j.advance(300)
  const h1 = await read(page)
  expect(h1.keys.hand).toBe(false)
  expect(h1.trayVis, "the tray is hidden — visibility, so it is out of hit-testing too").toBe("hidden")
  expect(h1.tray, "…but the hand is still DEALT").toBeGreaterThan(0)
  expect(h1.pick, "and still yours to play").toBe(true)
  expect(h1.dock).toEqual(docked(view, "film", "hand"))
  expect(h1.more, "hand is independent: More stays with the card").toBe(true)
  await page.keyboard.press("1")
  await j.advance(200)
  expect((await read(page)).detail, "a digit opens no sheet on a put-away hand").toBe(false)

  // the roll advances through the deal's own closure; the next landing deals AND hides again
  await hop(page, j, true)
  const h2 = await read(page)
  expect(h2.tray, "the next hand is dealt").toBeGreaterThan(0)
  expect(h2.trayVis, "…and hidden again (the layer is read per landing)").toBe("hidden")

  // back from the dock — the SAME hand, no re-deal
  const dealtBefore = (await read(page)).beats.filter((b: string) => b === "options_dealt").length
  await restore(page, j, view, "hand")
  await j.advance(300)
  const h3 = await read(page)
  expect(h3.trayVis).toBe("visible")
  expect(h3.tray).toBe(h2.tray)
  expect(h3.beats.filter((b: string) => b === "options_dealt").length, "no re-deal on expand").toBe(dealtBefore)
  expect(h3.dock).toEqual(docked(view, "film"))
})

// Reading view by nature (the article shown). D-318 U1(1), D-338: the videos, Questions and Moves
// close through their own ✕ (the shelf is gone with Book shown) and reopen from their labels.
test("the article survives minimizing the question, videos and moves", async ({ page }) => {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await read(page)
  await seedFilm(page); await j.advance(400)
  await page.evaluate(() => { (window as any).__articleBefore = document.querySelector("[data-reader-body]") })
  // U65 note: the stage film's own ✕ replaces the removed credits tile's control.
  await page.locator('[data-film-close]').scrollIntoViewIfNeeded()
  await j.clickByMouse('[data-film-close]', "the videos' ✕")
  for (const sel of ["[data-land-close]", "[data-hand-close]"]) {
    await page.locator(sel).scrollIntoViewIfNeeded(); await j.readerLayoutSettled()
    await j.clickByMouse(sel, sel === "[data-land-close]" ? "the card's ✕" : "the hand's ✕")
  }
  const hidden = await read(page)
  // With the article shown the videos' one preference is their section's (D-338), not landFilm.
  const videos = await page.evaluate(() => (window as any).__neural.get("readerSection.videos", true))
  expect([videos, hidden.keys.card, hidden.keys.hand], "all three parts minimized").toEqual([false, false, false])
  expect(await page.evaluate(() => document.querySelector("[data-reader-body]") === (window as any).__articleBefore)).toBe(true)
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await j.advance(12000)
  expect((await read(page)).beats).not.toContain("land_q_expired")
  await restore(page, j, "reading", "card")
  await expect(page.locator("[data-landcard]")).toBeVisible()
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
})

test("the measured reader and shelf reserve the final paragraph's space", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await read(page)
  // D-338 retired the Focus click this used to enter reading with; focusing the prose reads.
  await expect(page.locator('[data-reader-ready="true"]')).toBeVisible()
  await page.locator("[data-reader-body]").focus()
  await page.keyboard.press("Control+End")
  // STALE CONTRACT (D-318 U1(1)): with Book shown there is no shelf to reserve (the old claim's
  // rect measured 0x0). The flow ends clear of the bottom controls that share its column instead.
  // WINBAR1 (owner, 2026-11-11): on a phone the win bar was the one such control, and it was put away under the column, so the
  // premise "the phone has bottom controls under the column" and "the article ends above the screen's bottom" were REPLACED: any
  // visible control under the column is still cleared, and with none the article runs to the bottom edge. WINBAR3 (v1.415.0)
  // retired the bar: REMOVED, "WINBAR1: under the column the win bar is away" (twice) and the bar from the controls (there is no
  // bar: winbar-retired.spec.ts).
  await j.advance(50)   // a pumped frame for the bottom chrome's writer
  const boxes = await page.evaluate(() => {
    const a = (window as any).__neural, r = document.querySelector("[data-reader]")!.getBoundingClientRect()
    const col = document.querySelector(".ng-reader-article")!.getBoundingClientRect()
    const controls = [a.accountRef.current, a.shareCueRef.current]
      .filter((el: any) => el && getComputedStyle(el).visibility !== "hidden")
      .map((el: any) => el.getBoundingClientRect()).filter((b: any) => b.height && b.left < col.right && b.right > col.left)
      .map((b: any) => ({ top: b.top, bottom: b.bottom }))
    return { articleBottom: r.bottom, shelf: document.querySelectorAll("[data-layer-dock]").length, controls, H: innerHeight }
  })
  expect(boxes.shelf, "no shelf (retired, U114 a)").toBe(0)
  for (const c of boxes.controls) expect(boxes.articleBottom, JSON.stringify(boxes)).toBeLessThanOrEqual(c.top - 6)
  if (!boxes.controls.length) expect(Math.abs(boxes.H - boxes.articleBottom), "nothing under the column: the article runs to the bottom edge " + JSON.stringify(boxes)).toBeLessThanOrEqual(0.5)
})

// v1.253.0 (U114 a, #354's review finding 4): the retired ✕ and shelf were the only writers of readerBook, landMap and landFeedback, and
// the app reads none of the three now, so a returning player who saved any of them "off" is stranded nowhere. NOTE for every spec
// whose quiet fixture still carries landFeedback:false: it quiets nothing any more; toasts show in those runs. (WINBAR3, v1.415.0:
// the win bar is retired, so "the win bar shows" is REMOVED from this test's claim and its title.)
// WINBAR-F (v1.416.1; the independent reader of PR #576, finding 1): the bar had been the only evidence here that `landFeedback` is
// ignored. The evidence is now the feedback a player gets for a move: they press one, it lands, and the toast at the top of the map
// says so, on screen (its paint read, not its text alone: the old "off" hid it with `visibility`, its text still written).
// MUTANTS (tests/artifacts/neural_app_mutants.mjs), each red at "the move's toast is on screen": winbarf-feedback-hidden (the toast
// hidden while the key is off, as the reader's `ng-reader-no-feedback` did until v1.253.0) and winbarf-feedback-unsaid (nothing said).
test("a saved \"off\" for the retired controls strands nobody: the article, the map and a move's feedback all show", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = journey(page)
  await j.boot("/Positions/Mount/Top", { initialState: { v: 2, settings: { readerBook: false, landMap: false, landFeedback: false }, settingsAt: {} } })
  await expect(page.locator('[data-reader-ready="true"]'), "the reader is up").toBeVisible()
  await j.readerLayoutSettled()
  const seen = await page.evaluate(() => {
    const a = (window as any).__neural, vis = (e: Element | null) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[hidden]")
    return { saved: [a.get("readerBook", true), a.get("landMap", true), a.get("landFeedback", true)], article: vis(a._reader.articleEl) && !!a._reader.body?.children.length,
      map: vis(a.wrapRef.current.querySelector("canvas")) }
  })
  expect(seen.saved, "premise: all three saved off").toEqual([false, false, false])
  expect({ article: seen.article, map: seen.map }, "the article and the map both show").toEqual({ article: true, map: true })
  // the feedback: a move pressed with the mouse, rigged to land, and what the page says of it
  await j.land("Mount Top")
  await j.readerLayoutSettled()
  const move = await page.evaluate(() => { const a = (window as any).__neural, o = (a._optList || []).find((o: any) => o.node.ty === "transitions"); return o ? o.node.t : null })
  expect(move, "premise: a transition is dealt").not.toBeNull()
  await j.rig("resolve", [0]); await j.rig("outcome", Array(32).fill(0))
  const card = `[data-tech="${move}"] .ng-choice-title-button`
  await page.locator(card).scrollIntoViewIfNeeded()
  await j.clickByMouse(card, "choose " + move)
  await j.advanceUntil("sweep_start", 20000, 40)
  await j.advance(1081)
  const toast = () => page.evaluate(() => {
    const el = document.querySelector(".ng-evtoast") as HTMLElement, r = el.getBoundingClientRect(), c = getComputedStyle(el)
    return { says: /Transition lands/i.test(el.textContent || ""), visible: el.checkVisibility() && c.visibility === "visible", opaque: +c.opacity > 0.9,
      onScreen: r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth }
  })
  await expect.poll(toast, { message: "the move's toast is on screen, with the feedback saved off", timeout: 5000 }).toEqual({ says: true, visible: true, opaque: true, onScreen: true })
  expect(await page.evaluate(() => (window as any).__neural.get("landFeedback", true)), "and the saved \"off\" is still there, unread").toBe(false)
})

// BGCLOSE (v1.294.0): "the background ladder stays per-landing: a tap closes THIS card, the next landing has one". The ladder is
// one press now and it closes the whole page, so the next landing is no longer a hop from the hand it left (there is no
// hand): it is the place's own node, landed on again. The claim kept is the one this file is about: a press on the map is
// a gesture, never a preference (M7: `_tapBackground` calls setLayer instead of clearing → red here).
test("a press on the map is a gesture, not a preference: it closes this page, the layers stay on, and the next landing has its card", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await page.evaluate(() => (window as any).__neural._tapBackground())
  await j.advance(300)
  const s1 = await page.evaluate(() => { const a = (window as any).__neural; return { card: !!a._landEl, roam: !!a._roam, keys: { card: a.get("landCard", true), film: a.get(a.get("readerBook", true) ? "readerSection.videos" : "landFilm", true), hand: a.get("landHand", true) } } })
  expect([s1.card, s1.roam], "the press closes the card with the page").toEqual([false, true])
  expect(s1.keys, "…as a gesture, not a preference: every layer's key is still on").toEqual({ card: true, film: true, hand: true })
  // v1.253.0: the shelf it checked survives is retired (U114 a); the per-landing claim is the card's, below.
  await expect(page.locator("[data-layer-show]")).toHaveCount(0)
  await page.evaluate(() => { const a = (window as any).__neural; a.stageRollAt(a.currentPos) })
  await j.advance(2000)
  const s2 = await read(page)
  expect(s2.card, "the next landing has its card").toBe(true)
})

test("the settings rows mirror the keys, both ways", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await page.evaluate(() => (window as any).__neural.openSettings("rolling"))
  await j.advance(300)
  // SETH2 B (v1.298.2): the card's row is "During a roll, each place shows", which publishes the choice it shows
  const row = page.locator("[data-settings-shows]")
  await expect(row).toHaveAttribute("data-settings-shows", "question")
  await page.locator('[data-shows-pick="none"]').click()
  await j.advance(300)
  await expect(page.locator("[data-settings-shows]")).toHaveAttribute("data-settings-shows", "none")
  const s = await read(page)
  expect(s.keys.card).toBe(false)
  expect(s.card, "the live card went with it").toBe(false)
  expect(s.dock, "no dock glyph (U114 a)").toEqual([])
  await page.evaluate(() => (window as any).__neural.setLayer("card", true, "test"))
  await page.evaluate(() => (window as any).__neural.renderSettings())
  await expect(page.locator("[data-settings-shows]"), "a change from the board shows in the row").toHaveAttribute("data-settings-shows", "question")
})

for (const view of VIEWS)
test(`caught with the hand put away: the escape tray stays away too, and a collapsed card skips the drill by name${viewTitle(view)}`, async ({ page }) => {
  const j = journey(page)
  await bootIn(j, view)
  await j.land("Mount Top")
  await page.evaluate(() => { const a = (window as any).__neural; a.setLayer("hand", false, "test"); a.setLayer("card", false, "test") })
  await j.advance(200)
  expect((await read(page)).trayVis).toBe("hidden")
  await page.evaluate(() => {
    const a = (window as any).__neural
    a._rollActed = true
    a.enterDefense(a.nodes.findIndex((n: any) => n.ty === "submissions"), a._catchProvenance())
  })
  // Cold submission choices load over the network; a simulated frame advance does not
  // await that response. Observe the completed catch before checking its hidden layers.
  await expect.poll(() => page.evaluate(() => (window as any).__neural._defendSub != null)).toBe(true)
  await j.advance(400)
  const d = await page.evaluate(() => {
    const a = (window as any).__neural
    return {
      vis: getComputedStyle(a.optionsRef.current).visibility,
      escapes: a.optionsRef.current.children.length,
      defend: a._defendSub != null,
      handX: a._handCloseEl ? getComputedStyle(a._handCloseEl).visibility : "none",
      panic: a._landEl?.getAttribute("data-landcard") === "defense",
      skipped: (a.beats || []).filter((b: any) => b.beat === "panic_skipped").map((b: any) => b.reason),
    }
  })
  expect(d.defend).toBe(true)
  expect(d.escapes, "escapes dealt — the roll state is whole").toBeGreaterThan(0)
  // v1.171.1 (owner): "if I didn't ask to see outcomes don't show them to me" — caught or not.
  // v1.171.0 forced the escapes visible here; a Defender URL arrival with only the videos on
  // showed the escape tray, and that was the wrong call.
  expect(d.vis, "the escape tray stays AWAY under a put-away hand").toBe("hidden")
  expect(d.handX, "and no hand ✕ over a hidden tray").not.toBe("visible")
  expect(d.panic, "no drill on a collapsed card").toBe(false)
  expect(d.skipped, "…and the gap is named").toContain("collapsed")
  const said = await page.evaluate(() => { const a = (window as any).__neural; const t = a.evTextRef && a.evTextRef.current; return t ? t.textContent : "" })
  expect(said, "the announcer names the catch and nothing more (v1.171.1)").toMatch(/ locked in$/)

  // and the dock (or the Moves eye) brings the escapes back, mid-defence
  await restore(page, j, view, "hand")
  await j.advance(200)
  expect((await read(page)).trayVis, "the escapes are there to be chosen once asked for").toBe("visible")
})

test.describe("phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
  test("the hand X owns its centre beside a full-width card, and minimizing it keeps More", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await seedFilm(page)
    await j.advance(600)
    // D-318 keeps the arrival band and named headers in flow. At 390px this
    // hand begins at y724 and its close target is clipped by the y754 flow end.
    // Bring the hand into view before testing the unchanged overlap/mouse claim.
    await page.locator('[data-reader-game-part="hand"]').scrollIntoViewIfNeeded()
    await j.readerLayoutSettled()
    await j.advance(16) // publish the normal updateUiShift frame that docks the external hand X
    const g = await page.evaluate(() => {
      const a = (window as any).__neural
      const x = a._handCloseEl as HTMLElement
      const xr = x.getBoundingClientRect()
      const hit = document.elementFromPoint(xr.left + xr.width / 2, xr.top + xr.height / 2)
      return {
        own: hit === x || x.contains(hit),
        more: !!a._readerEl,
      }
    })
    expect(g.own, "the timed card does not intercept the hand X").toBe(true)
    expect(g.more, "premise: More is present").toBe(true)
    await j.clickByMouse("[data-hand-close]", "the phone hand X")
    await j.advance(300)
    const s = await read(page)
    expect(s.keys.hand, "the real mouse click minimizes the hand").toBe(false)
    expect(s.trayVis).toBe("hidden")
    expect(s.card, "the card remains").toBe(true)
    expect(s.more, "and its More sibling remains").toBe(true)
  })
  // v1.253.0: "every dock glyph is a 44px thumb target" was the MAP view's (Book off), retired with the shelf (U114 a).

})
