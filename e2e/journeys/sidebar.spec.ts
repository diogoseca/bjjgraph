import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/**
 * THE DRAWER (owner A5 · E1 · T-b; U45, U46 b, U49 a, U51 e, U53 a, U56 e — v1.242.0). One list
 * replaced the pane's three tabs. Each claim is read off what the drawer RENDERED (rows, their
 * markers, their rects) or what the frame PUBLISHED (`_fogLow`), never recomputed here:
 *   1. One drawer icon opens it, and nothing on screen is labelled "Menu".
 *   2. The order: Search, Explore (expandable: Positions, Transitions, Submissions, Systems,
 *      Principles, Learning), Your lists, Last rolls; at the foot, the goal slab over the badge. Until v1.401.0 Practice
 *      (U60 b: no Train header; the Path row under it left in v1.287.0, owner 15 Nov, SET1 slice B) was the list's third
 *      row; the owner's lab "medal" (#10, #34) moved it to the foot as the goal slab, the same door.
 *   3. It draws over the map, the legend included, and the legend never moves.
 *   4. The goal slab shows today's cards before it is pressed, a real grade moves it, and the day's rolls survive a reload
 *      (SIDE-R2 M4). Until v1.401.0 the badge said both ("Today: 3 of 20 cards · 1 roll", owner U46 b); the lab's two-tier
 *      foot (#10) gave the cards to the slab and the line left, so the rolls are read as the kept count (`rollDays`).
 *   5. Practice (the goal slab, v1.401.0) carries the day's goal and the badge's avatar the worn belt; it and Last rolls
 *      open their views, and the brand leads back to the list (Path's row and its units words left with the Path, v1.287.0).
 *   6. A lit page (a principle) fades the rest of the map to ~20%, smoothly, not at once.
 *   7. Keyboard: real Tab presses walk the foot in reading order (the goal slab, the badge, the guest's link, the cog, then
 *      the last line: Feedback, Terms, Privacy, Contact, GitHub); Enter on the cog opens Settings with focus on General, Esc closes
 *      it and hands focus back to the cog with the drawer still open, and Terms works by key the same way. Until v1.409.0
 *      (SIDE2, the owner's 17 Dec) the badge and the cog opened a menu with its own arrow keys (SIDE-R2 M7).
 *   8. A guest's badge offers to log in, and to save once he has something here (the lab's #10; until v1.401.0 always
 *      "Save"); a signed-in player gets neither it nor the save toast.
 *   9. On a phone, a left swipe closes the drawer — but never mid-study (SIDE-R2 S1), never from a
 *      horizontal scroller, a vertical drag or a pinch, and a swipe is never a tap (the retired pager's
 *      guards, re-pinned on the gesture that replaced it).
 *  10. On a phone, the tap on the exposed strip that closes the drawer does only that: over a node it
 *      stages nothing, over the background it dismisses nothing (SIDE-R2 P1).
 *  11. The closed drawer's icon wears an amber dot while reviews are owed and today's goal is not met, and none when
 *      nothing is owed or the goal is met (until 13 Nov: "while reviews are owed", the goal not read; the orchestrator's
 *      decision, 13 Nov, after the owner's U171 a).
 *  12. Explore's fold survives a reload.
 *  13. SIDE-R3 N1: held concept headers reserve their height; Practice stays within 1px and a
 *      press aimed before the index lands still opens it (phone touch and desktop mouse).
 *  14. SIDE-R3 N3: a finger on the badge opens Settings on Account, and closing it leaves no focus ring on the badge
 *      (focus goes back only after a key's press, SIDE2; until v1.409.0: "without moving focus into its menu").
 *  10 also covers N2: closing the drawer leaves a replay running; a subsequent graph input stops it.
 * Claims 2 and 5 are @curated: the deploy gate's quick tests of the drawer and of the views it opens (U147 a, v1.263.0;
 * claim 5 since GATE6). Claims 3, 4 and 7 were too until v1.263.0; every claim runs in e2e-full, on each PR and each merge to dev.
 *
 * Harness: the DSL serves `{}` for dossier chunks; no claim here reads one. Systems and concepts
 * payloads are real, so the six categories are awaited, not assumed. No gameplay rng branch is
 * reached: every test pauses or opens the drawer (which pauses) before it reads anything.
 * Mutants: tests/artifacts/sidebar_mutants.md.
 */

type W = Window & { __neural: any }
const drawer = (page: Page) => page.evaluate(() => !!(window as W).__neural.deckShown)

for (const width of [390, 1440]) test.describe(`index landing ${width}`, () => {
  test.use({ viewport: { width, height: width === 390 ? 844 : 900 }, hasTouch: width === 390 })
  test("Practice stays under the arriving press when concepts land (SIDE-R3 N1)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    let release!: () => void, held = 0
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route("**/concepts.json", async route => { held++; await gate; await route.continue() })
    try {
      await openDrawer(j, page)
      await expect.poll(() => held, { message: "the real concepts request is held" }).toBe(1)
      await expect(page.locator('[data-explore-section="Systems"]')).toBeVisible()
      expect(await page.evaluate(() => ((window as W).__neural.concepts || []).length)).toBe(0)
      const practice = page.locator('[data-explore-stats] [data-b="due"]')
      const before = (await practice.boundingBox())!
      release()
      await expect(page.locator('[data-explore-section="Learning"]')).toBeVisible()
      const after = (await practice.boundingBox())!
      console.log(`[N1] ${width}: before=${before.y} after=${after.y} move=${after.y - before.y}`)
      expect(Math.abs(after.y - before.y), "Practice did not move when concepts landed").toBeLessThanOrEqual(1)
      const x = before.x + before.width / 2, y = before.y + before.height / 2
      if (width === 390) await page.touchscreen.tap(x, y)
      else await page.mouse.click(x, y)
      // v1.261.0 (owner U135 a): Practice is a view in the drawer and the brand names it, as it names Path
      await expect(page.locator(".ng-drill[data-practice-page]"), "the press aimed before landing opens Master the game (before: the brand read ‹ Master the game; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view)").toHaveCount(1)
    } finally { release() }
  })
})

async function openDrawer(j: any, page: Page) {
  await j.clickByMouse(".ng-logo", "the drawer icon")
  await expect(page.locator(".ng-drawer-head")).toBeVisible()
}
/** A press on a deck control that a deck landing may repaint: located afresh if a repaint replaced it. */
// L1-R0 (v1.290.0): the open card's buttons (Reveal, Review again, Got it, ‹ ›) are moved into the drawer's foot, one bar
// for the open ask (`_masterDock`): pressed there, `[data-master-bar]`, the same buttons with the same handlers
async function pressDeck(page: Page, j: any, sel: string, what: string) {
  for (let i = 0; ; i++) {
    try { await expect(page.locator(sel).first()).toBeVisible(); await page.locator(sel).first().scrollIntoViewIfNeeded(); await j.clickByMouse(sel, what); return }
    catch (e) { if (i >= 3 || !/not attached|detached/.test(String(e))) throw e }
  }
}

test("one drawer icon opens the drawer, and nothing is labelled Menu", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  const opener = page.locator(".ng-logo")
  await expect(opener).toHaveAttribute("aria-label", "Open the sidebar")
  expect((await opener.innerText()).trim(), "the opener is an icon, with no words").toBe("")
  await openDrawer(j, page)
  expect(await drawer(page)).toBe(true)
  const labelled = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((el) => {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ")
    return /\bmenu\b/i.test(own) || /\bmenu\b/i.test(el.getAttribute("aria-label") || "") || /\bmenu\b/i.test(el.getAttribute("title") || "")
  }).map((el) => el.outerHTML.slice(0, 80)))
  expect(labelled, "no visible word or accessible name says Menu").toEqual([])
  await j.clickByMouse(".ng-explorer-close", "the drawer's own close icon")
  expect(await drawer(page)).toBe(false)
})

// AN OPEN THAT NAMES NO VIEW LANDS ON THE LIST (SIDE-R2 M8): the phone dossier's ‹ Back and `openExplorer`
// pass no view, and a player with nothing stored used to land on Path. Read once the curriculum has landed,
// which is when the stored view is resolved, and before anything else opened the drawer.
test("an open that names no view lands on the drawer's list, never on Path", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural.curriculum)
  expect(await page.evaluate(() => (window as W).__neural._viewMode), "nothing stored: the list").toBe("explore")
  await page.evaluate(() => (window as W).__neural.openExplorer())
  await expect(page.locator("[data-drawer-explore]"), "a no-view open lands on the drawer's list").toBeVisible()
  await expect(page.locator(".ng-track-card")).toHaveCount(0)
})

test("the drawer lists Search, Explore, your lists and Last rolls, in that order, the goal slab and the badge at its foot, and no Path row @curated", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await openDrawer(j, page)
  const cats = page.locator(".ng-dr-sub > [data-explore-section]")
  await expect.poll(() => cats.count(), { message: "the six categories mount once their payloads land", timeout: 30_000 }).toBe(6)
  expect(await cats.evaluateAll((els) => els.map((e) => e.getAttribute("data-explore-section"))),
    "Explore's categories, in the owner's order").toEqual(["Positions", "Transitions", "Submissions", "Systems", "Principles", "Learning"])
  const order = await page.evaluate(() => {
    const pane = document.querySelector(".ng-drill")!
    // v1.401.0 (the lab's #10): Practice left the list for the foot, the goal slab over the badge
    const marks: [string, string][] = [["search", ".ng-explorer-search"], ["explore", "[data-drawer-explore]"],
      ["lists", '[data-explore-section="Your lists"]'], ["rolls", 'button[data-view="history"]']]
    return marks.map(([k, sel]) => {
      const els = pane.querySelectorAll(sel)
      return { k, n: els.length, top: els.length ? (els[0] as HTMLElement).getBoundingClientRect().top : -1 }
    })
  })
  for (const m of order) expect(m.n, m.k + " is there exactly once").toBe(1)
  for (let i = 1; i < order.length; i++) expect(order[i].top, order[i].k + " sits below " + order[i - 1].k).toBeGreaterThan(order[i - 1].top)
  const foot = await page.evaluate(() => {
    const top = (s: string) => document.querySelectorAll(s).length === 1 ? document.querySelector(s)!.getBoundingClientRect().top : -1
    return { join: top(".ng-acctwrap .ng-join"), slab: top('.ng-acctwrap [data-explore-stats] [data-b="due"]'), badge: top(".ng-acctwrap .ngAcctChip"), inList: document.querySelectorAll('.ng-learning-list [data-b="due"]').length }
  })
  // v1.418.0: a guest's foot has "Create account" on top and the goal on the badge's own row, in the place of the name
  // (guest-foot.spec.ts). Until then the slab stood over the badge for everyone, as it still does signed in (its claim 4)
  expect(foot.join, "a guest's Create account, once, on top of the foot").toBeGreaterThan(0)
  expect(foot.slab, "Practice is the goal slab, once, under it").toBeGreaterThan(foot.join)
  expect(foot.badge, "the badge on the goal's row, the drawer's last").toBe(foot.slab)
  expect(foot.inList, "no Practice row left in the list").toBe(0)
  // v1.287.0 (owner 15 Nov: "it's time to remove the Path section from the sidebar"): Practice was one of two rows here;
  // v1.401.0: it is the goal slab (until then "Practice is the only row", `[data-explore-stats] .ng-dr-row`)
  await expect(page.locator("[data-explore-stats]"), "Practice is one door, the goal slab").toHaveAttribute("data-goal-slab", "1")
  await expect(page.locator('[data-view="challenges"], [data-tab-sub]'), "no Path row anywhere in the drawer").toHaveCount(0)
  await expect(page.locator("[data-explore-stats] .ng-dr-label"), "U60 b: no Train header").toHaveCount(0)
  // THE WORD GAP (orchestrator SIDE-R1): Plus Jakarta Sans draws its space at 0.143em, so "Your lists"
  // read as one word. The harness aborts the Google font request, so the face here is a fallback with a
  // wide space and an absolute gap would pass without the fix (mutant D5 survived exactly that). The claim
  // is measured as a DIFFERENTIAL instead: the label's word gap minus the same words in the same computed
  // font with normal spacing — the extra tenth of an em the drawer adds, whichever face loaded.
  const gap = await page.evaluate(() => {
    const head = document.querySelector('[data-explore-section="Your lists"]')!
    const w = document.createTreeWalker(head, NodeFilter.SHOW_TEXT); let n: Node | null
    while ((n = w.nextNode())) if ((n.textContent || "").includes("Your lists")) break
    const between = (node: Node) => { const t = node.textContent!, i = t.indexOf(" "), r = (a: number) => { const g = document.createRange(); g.setStart(node, a); g.setEnd(node, a + 1); return g.getBoundingClientRect() }; return r(i + 1).left - r(i - 1).right }
    const cs = getComputedStyle(n!.parentElement!), ctl = document.createElement("span")
    ctl.style.cssText = "position:absolute;visibility:hidden;white-space:pre;word-spacing:normal"
    ctl.textContent = "Your lists"; n!.parentElement!.appendChild(ctl)   // the label's own font, by inheritance
    const control = between(ctl.firstChild!); ctl.remove()
    return (between(n!) - control) / parseFloat(cs.fontSize)
  })
  expect(gap, "the drawer adds about a tenth of an em to every word gap").toBeGreaterThanOrEqual(0.08)
  // Explore folds, and its fold is remembered
  await j.clickByMouse("[data-drawer-explore]", "Explore")
  await expect(page.locator(".ng-dr-sub")).toHaveCount(0)
  await expect(page.locator("[data-drawer-explore]")).toHaveAttribute("aria-expanded", "false")
  await j.clickByMouse("[data-drawer-explore]", "Explore again")
  await expect(cats).toHaveCount(6)
})

// CLAIM CHANGED (UXLAB #35, owner 2026-12-04): the legend stands at the bottom right now, out of the drawer's side (its key shows
// only its first 3 s, legend-search.spec.ts); "the drawer is on top of the legend" has nothing left to cover. What stays: the
// legend never moves for the drawer. Dev's assertion run on v1.395.0's merged build (8 Dec 2026, after a landing on Mount Top):
// red at "the drawer is on top of the legend", the legend's point (8px into its box at 1237, 765 of 1440x900) the map's canvas.
test("the drawer draws over the map, and the legend never moves", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  const box = () => page.evaluate(() => { const e = document.querySelector(".ng-legend")!, r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, shown: getComputedStyle(e).visibility } })
  const before = await box()
  expect(before.shown, "premise: the legend shows, inside its first 3 s").toBe("visible")
  await openDrawer(j, page)
  const after = await box()
  expect({ ...after, shown: 0 }, "the legend did not move").toEqual({ ...before, shown: 0 })
  const drawer = await page.locator(".ng-explorer").evaluate(e => e.getBoundingClientRect().right)
  expect(drawer, "the drawer opens on the other side of the screen").toBeLessThan(before.x)
})

test("the goal slab shows today's cards before it is pressed, a real grade moves it, and the day's rolls survive a reload", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.answerMode("classic")   // v1.282.0: written under Classic recall; Reveal and Got it below are its front and back
  await page.evaluate(async () => {
    const a = (window as W).__neural, day = a._epochDay()
    a.setPaused(true)
    a.srs = { "Seed|Top": { s0: [day + 1, 1, day], s1: [day + 1, 1, day], s2: [day + 1, 1, day] } }
    const key = Object.keys(a.flashcards.decks).find((k: string) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 2)
    await a.hydrateDecks([key])
    const c = a._cardsOf(a.flashcards.decks[key])[0]
    a.srs[key] = { [a.cardKey(c)]: [day - 2, 3, day - 5] }   // one review owed
    // one roll archived today through the real seam (`_closeRoll` counts the day's rolls, SIDE-R2 M4)
    a.rollLog = [{ name: "Mount", idx: 0, role: "Top" }, { name: "Armbar", idx: 0 }]; a._played = true; a._lastOutcome = "win"
    a._closeRoll()
    a.updateAccountUI()
  })
  await openDrawer(j, page)
  // v1.401.0: the slab's line (until then the badge's, "Today: 3 of 20 cards · 1 roll", owner U46 b; the lab's #10 and #34).
  // v1.418.0: a guest's says "today" (it stands in the name's place); signed in it is "3 of 20 · reach today's goal" as before
  const today = page.locator("[data-goal-slab] [data-goal-line]")
  const rolls = () => page.evaluate(() => { const a = (window as W).__neural; return (a._rollDays || {})[a._dayKey()] || 0 })
  await expect(today, "today, on the slab, unpressed").toHaveText("3 of 20 today")
  expect(await rolls(), "the day's roll, counted").toBe(1)
  expect(await page.evaluate(() => (window as W).__neural.modalRef.current.style.display), "no dialog is up").not.toBe("flex")
  // Practice: grade the owed review, then come home by the brand
  await j.knowsPlanMoves()   // L2 (v1.292.0): a place's moves come before its cards; this journey is about the cards
  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Practice")
  await j.startMaster()   // L1 (v1.290.0): the list's button opens the day's first card, as the row did by itself before
  await pressDeck(page, j, "[data-master-bar] [data-mini-reveal]", "Reveal")   // the pane chose the row; the mouse is measured
  await pressDeck(page, j, "[data-master-bar] [data-mini-got]", "Got it")
  await j.clickByMouse(".ng-drawer-brand", "the brand, home")
  await expect(page.locator("[data-drawer-explore]")).toBeVisible()
  await expect(today, "the grade moved the slab").toHaveText("4 of 20 today")
  // THE DAY'S ROLLS SURVIVE A RELOAD (SIDE-R2 M4): the shelf of past rolls is this visit's, the count is not
  await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1"))   // the app's own save, no flush of ours
  await page.reload()
  await page.waitForFunction(() => !!(window as W).__neural?.nodes?.length)
  expect(await page.evaluate(() => ((window as W).__neural._pastRolls || []).length), "premise: the shelf itself did not survive").toBe(0)
  await openDrawer(j, page)
  await expect(today, "the day's cards survived the reload").toHaveText("4 of 20 today")
  // the rolls no longer show in the foot (v1.401.0); the count is still kept and synced, and the save offer reads it (`_saveLater`)
  expect(await rolls(), "the day's roll survived the reload").toBe(1)
})

test("@curated Practice and Last rolls open their views, and the brand leads back", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.evaluate(async () => {
    const a = (window as W).__neural, day = a._epochDay()
    const key = Object.keys(a.flashcards.decks).find((k: string) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 2)
    await a.hydrateDecks([key])
    a.srs = { [key]: Object.fromEntries(a._cardsOf(a.flashcards.decks[key]).slice(0, 2).map((c: any) => [a.cardKey(c), [day - 1, 3, day - 4]])) }
    a.srs["Seed|Top"] = { s0: [day + 1, 1, day] }
  })
  await openDrawer(j, page)
  const practice = page.locator('[data-explore-stats] [data-b="due"]')
  // until v1.278.0 the row also carried the owed reviews ("2 due"); the owner took that count out of the drawer (U171 a)
  await expect(practice, "no due count on the slab (U171 a)").not.toContainText("due")
  // v1.401.0: the goal slab's line (until then the row's tail, "1/20"; the lab's #34); a guest's reads "today" since v1.418.0
  await expect(practice.locator("[data-goal-line]"), "the day's goal, up front").toHaveText("1 of 20 today")
  // v1.276.0 (ruled STAGE2-GO 3, one belt in the drawer): the worn belt was the "Master the game" row's (before:
  // `[data-path-belt] .ng-tab-belt[data-tab-belt='white'][data-tab-stripes='0']`). v1.287.0: the Path row that said its
  // course's units in words ("0 of 6 units") left the drawer with the Path (the first small loss, accepted). v1.401.0 (the
  // lab's #10, #89): the badge's avatar wears it (before: `[data-belt-row] .ng-belt[data-belt='white'][data-stripes='0']`)
  await expect(page.locator(".ngAcctChip .ng-you-av[data-belt='white'][data-stripes='0']"), "the worn belt, on the badge's avatar").toHaveCount(1)
  await expect(page.locator(".ng-learning-list [data-belt-row]"), "no belt row in the list").toHaveCount(0)
  await expect(page.locator("[data-path-belt], .ng-tab-belt"), "one belt in the drawer").toHaveCount(0)

  await j.clickByMouse('button[data-view="history"]', "Last rolls")
  await expect(page.locator(".ng-drawer-brand")).toHaveText("‹ Last rolls")
  await expect(page.locator("[data-hist-empty]")).toBeVisible()
  await j.clickByMouse(".ng-drawer-brand", "‹ Last rolls, home")

  await j.knowsPlanMoves()   // L2 (v1.292.0): a place's moves come before its cards; this journey is about the cards

  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Practice")
  // titled by what it holds: the compact head carries the belt, so the owed reviews head the card
  // section instead (practice-mix.spec pins the mix). v1.261.0 (owner U135 a): Practice is a view in the
  // drawer, as Path was, so "Practice" is in the brand ("‹ Practice"), no longer in the study head.
  await expect(page.locator(".ng-drill[data-practice-page]"), "the row opens the session (before: the brand read ‹ Master the game; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view)").toHaveCount(1)
  // until v1.278.0 titled by the owed reviews ("Due reviews · 2 cards"); Practice now goes position by position (U171 a),
  // so the card section is titled by the open card's position, the first of the plan's
  await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { message: "the worth plan lands" }).toBe("worth")
  const first = await page.evaluate(() => { const p = (window as W).__neural._session.plan; return p.visits[0].seat.replace("|", " \u00b7 ") + " \u00b7 position 1 of " + p.visits.length })
  // L1-R1 (the reader of PR #434, its finding 2): the slim line holds no text until the press, so the press comes first, as a player's does
  await j.startMaster()
  await expect(page.locator("[data-practice-section]"), "titled by the open card's position").toHaveText(first)
  // Practice's ‹ Back is the brand, a real button (SIDE-R2 P2): it takes focus, and Enter takes it home
  await page.locator("[data-pane-back]").focus()
  expect(await page.evaluate(() => document.activeElement?.getAttribute("data-pane-back")), "‹ Back takes focus").toBe("1")
  await page.keyboard.press("Enter")
  await expect(page.locator("[data-drawer-explore]"), "Enter on ‹ Back leaves the session").toBeVisible()
  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Practice, again")
  await expect(page.locator(".ng-drill[data-practice-page]"), "Master the game open (before: the brand read ‹ Master the game; v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view)").toHaveCount(1)
  await j.clickByMouse(".ng-drawer-brand", "the brand, out of the session")
  await expect(page.locator("[data-drawer-explore]")).toBeVisible()
})

// A REPAINT MID-PRESS MUST NOT SWALLOW THE PRESS (SIDE-R2 M10, FGD13's class): a residency or planner
// refresh repaints the Practice row in place, and a tail rewritten between pointerdown and pointerup
// leaves the browser no common target, so no click is dispatched at all. Nothing changed, nothing is written.
// Until v1.278.0 the press landed on the "N due" pill; the pill left the drawer (U171 a), so it lands on the row's
// count, the part `_paintTrain` rewrites (v1.401.0: the goal slab's line, `_paintGoal`; until then the row's tail).
// THE SEEDED ROW'S KEY (this test and two below, the same seed): a card's progress is keyed by `cardKey(c)` (CARD1-S2), which
// is its `k` once its question was reworded, NOT `qhash(c.q)`. They keyed by `qhash(q)` until WORD1 B4 (v1.369.0) reworded
// 3-4 Mount Top's first card (k 4515ff4a, qhash 90a1ccaa): the row then sat under a key no card has, nothing was owed, and
// "the closed drawer's icon wears an amber dot" went red (dueCount 0; 1 under cardKey, measured on that wire).
test("a repaint between pressing Practice and releasing it does not swallow the press", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.evaluate(async () => {
    const a = (window as W).__neural, day = a._epochDay()
    const key = Object.keys(a.flashcards.decks).find((k: string) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 2)
    await a.hydrateDecks([key])
    a.srs = { [key]: { [a.cardKey(a._cardsOf(a.flashcards.decks[key])[0])]: [day - 1, 3, day - 4] } }
  })
  await openDrawer(j, page)
  const pill = (await j.boxOf('[data-explore-stats] [data-b="due"] [data-goal-line]', "Practice's count, the part a repaint rewrites"))
  await page.mouse.move(pill.x + pill.width / 2, pill.y + pill.height / 2)
  await page.mouse.down()
  await page.evaluate(() => (window as W).__neural._paintTrain())
  await page.mouse.up()
  await expect(page.locator(".ng-drill[data-practice-page]"), "the press opened the session (v1.400.0, the owner's lab #65: the head keeps the BJJGraph logo over the practice card; the card names the view)").toHaveCount(1) // v1.261.0: the brand names the view; v1.276.0: "Master the game" (before: ‹ Practice)
})

test("a principle lights its places and fades the rest of the map to ~20%, smoothly", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await openDrawer(j, page)
  await expect(page.locator('[data-explore-section="Principles"]')).toBeVisible({ timeout: 30_000 })
  await j.clickByMouse('[data-explore-section="Principles"]', "Principles")
  const row = page.locator("[data-concept-row]").first()
  await expect(row).toBeVisible()
  await row.scrollIntoViewIfNeeded()
  await j.clickByMouse("[data-concept-row]", "the first principle")
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return a._focusIdxSet ? a._focusIdxSet.size : 0 }),
    { message: "the principle lights its places" }).toBeGreaterThan(0)
  // the frame's own fog level (`_fogLow`, published by draw), over 80 pumped frames from a fresh start
  const levels: number[] = await page.evaluate(() => {
    const a = (window as W).__neural, out: number[] = []
    a._fogMix = 0; a._fogT = performance.now(); a._fogS = (a.now || 0) * 1000
    // Observe every draw synchronously. Waiting on wall-clock timers let a busy CI browser skip
    // the fade's first frames altogether (0.20 on its first sample), although the ease was correct.
    // The existing pumped-time path is production code; this only chooses when its output is read.
    for (let i = 0; i < 80; i++) { a.advance(17); out.push(a._fogLow) }
    return out
  })
  console.log("[sidebar] fog levels: " + levels.filter((_, i) => i % 8 === 0).map((v) => v.toFixed(2)).join(" "))
  expect(levels[0], "not at once: the first frame is still mostly clear (at once would read 0.20)").toBeGreaterThan(0.5)
  expect(levels.some((v) => v > 0.3 && v < 0.9), "it passes through the values between").toBe(true)
  expect(levels[levels.length - 1], "and settles at ~20%").toBeCloseTo(0.2, 2)
})

test("keyboard: Tab walks the foot, every control once, Enter on the cog opens Settings and Esc hands focus back, and the last line works by key", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await page.waitForFunction(() => !!(window as W).__neural?._progressLoaded)
  await openDrawer(j, page)
  await page.locator(".ng-explorer-search input").focus()
  /** the focused control of the foot, named; "outside" anywhere else */
  const focused = () => page.evaluate(() => {
    const e = document.activeElement as HTMLElement | null
    if (!e || !e.closest(".ng-acctwrap")) return "outside"
    return e.matches(".ng-join") ? "join" : e.matches('[data-goal-slab] [data-b="due"]') ? "slab" : e.matches(".ngAcctChip") ? "badge" : e.matches(".ngSignupCta") ? "link"
      : e.matches(".ng-you-cog") ? "cog" : e.getAttribute("data-last") || (e.hasAttribute("data-gh-chip") ? "github" : e.tagName)
  })
  let presses = 0
  for (; presses < 80 && (await focused()) !== "join"; presses++) await page.keyboard.press("Tab")
  console.log("[sidebar] Tab presses from search to a guest's Create account: " + presses)
  const walk = [String(await focused())]
  for (let i = 0; i < 9; i++) { await page.keyboard.press("Tab"); walk.push(String(await focused())) }
  // v1.418.0: the button first. The order is the page's own, which is the drawn order of the signed-in foot; in a guest's, moved by
  // rules alone, "Log in" stands beside the button and the goal right of the badge, so Tab meets those two later and earlier than the eye
  expect(walk, "real Tab presses walk the foot, every control of it once").toEqual(["join", "slab", "badge", "link", "cog", "feedback", "terms", "privacy", "contact", "github"])
  for (const sel of ['[data-last="feedback"]', '[data-last="terms"]', '[data-last="privacy"]', '[data-last="contact"]', "[data-gh-chip]"]) {
    expect(["BUTTON", "A"], sel + " is a real control").toContain(await page.locator(".ng-last " + sel).evaluate((el) => el.tagName))
  }
  // Enter on the cog: Settings on General, focus on its group; Esc closes it, focus back on the cog, the drawer still open
  await page.locator(".ng-you-cog").focus()
  await page.keyboard.press("Enter")
  await expect(page.locator('[role="tab"][aria-selected="true"]'), "the cog opened Settings on General").toHaveAttribute("data-settings-tab", "app")
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-settings-tab") || null), { message: "focus on General" }).toBe("app")
  await page.keyboard.press("Escape")
  await expect.poll(() => page.evaluate(() => (window as W).__neural.modalRef.current.style.display)).not.toBe("flex")
  expect(await focused(), "focus is back on the cog").toBe("cog")
  expect(await drawer(page), "and the drawer is still open").toBe(true)
  // and by key to a link of the last line that works, focus back on it after Esc
  await page.keyboard.press("Tab"); await page.keyboard.press("Tab")
  expect(await focused()).toBe("terms")
  await page.keyboard.press("Enter")
  // LEGAL3 (v1.264.0): this found the typed box's "Terms of Use"; the box now shows the Terms page's own short version
  await expect(page.locator('.ng-legal[data-legal="terms"] [data-legal-short]')).not.toBeEmpty()
  await page.keyboard.press("Escape")
  await expect.poll(focused, { message: "focus is back on Terms" }).toBe("terms")
  expect(await drawer(page), "and the drawer is still open").toBe(true)
})

// The save toast's halves left with the toast (v1.301.3, SAVE1-R0): "a guest still gets the one save toast" and "no save
// toast for a signed-in player". The save lines that replace it are pinned by save-lines.spec.ts, the signed-in half included.
// v1.401.0 (the owner's lab "medal" #10, the lab's #2 rule): a guest with nothing here is offered "Log in", and "Save" (gold)
// once he has something at stake (an answer today, a number, a list, a card or a move stored); until then always "Save".
// v1.418.0: the guest's foot has the button "Create account", which is the save, from the first visit; the link beside it stays
// "Log in" whatever is stored, and the foot says where it is kept. The gold "Save" is left under Master the game's card, where the
// foot is the one of v1.409.0 and has no button.
test("a guest's foot offers the account and the log-in, and Save under the practice card once something is here; a signed-in player gets none", async ({ page }) => {
  const j = journey(page)
  await j.boot("/", { beforeNavigate: beforeNeuralAuthNavigate })
  await waitNeuralAuthOwner(page, null)
  await openDrawer(j, page)
  await expect(page.locator(".ngAcctChip")).toContainText("Guest")
  await expect(page.locator("[data-badge-save]"), "nothing here yet: log in").toHaveText("Log in")
  await j.clickByMouse("[data-badge-save]", "the guest's Log in")
  await expect(page.locator("body")).toContainText("Welcome back")
  await page.evaluate(() => (window as W).__neural.closeModal())
  // a card stored, through the app's own seam: now there is something to save
  await page.evaluate(async () => {
    const a = (window as W).__neural, day = a._epochDay()
    const key = Object.keys(a.flashcards.decks).find((k: string) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 1)
    await a.hydrateDecks([key])
    a.srs = { [key]: { [a.cardKey(a._cardsOf(a.flashcards.decks[key])[0])]: [day + 1, 1, day - 1] } }
    a.updateAccountUI()
  })
  await expect(page.locator("[data-goal-kept]"), "the foot says where it is kept").toHaveText("Kept in this browser only")
  await expect(page.locator("[data-badge-save]"), "the link is still the log-in: the button is the save").toHaveText("Log in")
  await j.clickByMouse(".ng-join", "the guest's Create account")
  await expect(page.locator("body")).toContainText("Create your account")
  await page.evaluate(() => (window as W).__neural.closeModal())
  await j.clickByMouse('[data-goal-slab] [data-b="due"]', "the goal")
  await expect(page.locator(".ng-drill[data-practice-page]"), "premise: Master the game is open").toHaveCount(1)
  await expect(page.locator(".ng-join"), "no button under the practice card").toBeHidden()
  await expect(page.locator("[data-badge-save]")).toHaveText("Save")
  await expect(page.locator("[data-badge-save]")).toHaveAttribute("data-cta", "save")
  await j.clickByMouse("[data-badge-save]", "the guest's Save")
  await expect(page.locator("body")).toContainText("Create your account")
  await page.evaluate(() => (window as W).__neural.closeModal())

  await signInNeuralAuthSDK(page, "sidebar-user", { email: "player@example.com", name: "Player" })
  await expect(page.locator(".ngAcctChip")).toContainText("Player")
  await expect(page.locator("[data-badge-save], .ng-join, [data-goal-kept]:not(:empty)").filter({ visible: true }), "no save offer once signed in").toHaveCount(0)
  await j.openSettings("account", "the signed-in badge")
  const account = page.locator('[data-settings-group="account"]')
  await expect(account.locator('[data-account="signout"]')).toHaveText("Sign out")
  await expect(account.locator('[data-account="create"], [data-account="login"]'), "neither Create account nor Log in when signed in").toHaveCount(0)
})

test("on a phone, a left swipe closes the drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const j = journey(page)
  await j.boot("/")
  await openDrawer(j, page)
  const box = (await page.locator(".ng-drill").boundingBox())!
  const y = box.y + box.height * 0.6
  // a rightward drag pages nothing and closes nothing
  await page.evaluate(([x1, x2, yy]) => {
    const el = document.querySelector(".ng-drill") as HTMLElement
    const t = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy })
    el.dispatchEvent(new TouchEvent("touchstart", { changedTouches: [t(x1)], bubbles: true }))
    el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [t(x2)], bubbles: true }))
  }, [box.x + 60, box.x + 220, y])
  expect(await drawer(page), "a rightward swipe leaves it open").toBe(true)
  await page.evaluate(([x1, x2, yy]) => {
    const el = document.querySelector(".ng-drill") as HTMLElement
    const t = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy })
    el.dispatchEvent(new TouchEvent("touchstart", { changedTouches: [t(x1)], bubbles: true }))
    el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [t(x2)], bubbles: true }))
  }, [box.x + 220, box.x + 60, y])
  expect(await drawer(page), "a leftward swipe closes it").toBe(false)
  // the 88vw drawer leaves a strip of graph exposed, and a tap there closes it (inventory row 4)
  await openDrawer(j, page)
  await page.mouse.click(386, 420)
  await expect.poll(() => drawer(page), { message: "a tap on the exposed strip closes the drawer" }).toBe(false)
  // the legend's key is hidden on a phone (row 144). Until WINBAR3 (v1.415.0) the Win/Lose bar was read here staying past the
  // key's 3 s on the map alone (PR #513's M3; harness row winbar-hidden-with-key-sidebar, STEADIED 8 Dec 2026 by reading the pump,
  // its premises and the claim in one task). The owner retired the bar (2026-12-22: "Retire the bar entirely"): REMOVED, "the
  // Win/Lose bar stays" and its premise "the map alone"; REPLACED by "there is no Win/Lose bar", past the key's 3 s, read in the
  // same one task (winbar-retired.spec.ts holds it in every state).
  await expect(page.locator(".ng-legendkey")).toBeHidden()
  const past = await page.evaluate(() => {
    const a = (window as W).__neural
    a.advance(3200)
    return { t: a.now - a._legendAt, bar: document.querySelectorAll(".ng-winbar, [data-legend-win], [data-win-chance]").length }
  })
  expect(past.t, "premise: past the key's 3 s").toBeGreaterThan(3)
  expect(past.bar, "there is no Win/Lose bar, past the key's 3 s too (WINBAR3)").toBe(0)
})

/** A touch drag dispatched on `sel`, bubbling to the drawer (the retired pager spec's idiom). Two
 *  fingers when `pinch`: the second arrives as its own touchstart, as a browser delivers it. */
const swipe = (page: Page, sel: string, x1: number, y1: number, x2: number, y2: number, pinch = false) =>
  page.evaluate(([s, a, b, c, d, two]) => {
    const el = document.querySelector(s as string) as HTMLElement
    if (!el) throw new Error("no element for " + s)
    const mk = (id: number, x: number, y: number) => new Touch({ identifier: id, target: el, clientX: x, clientY: y })
    el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(1, a as number, b as number)], changedTouches: [mk(1, a as number, b as number)], bubbles: true }))
    if (two) el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(1, a as number, b as number), mk(2, (a as number) - 60, b as number)], changedTouches: [mk(2, (a as number) - 60, b as number)], bubbles: true }))
    el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [mk(1, c as number, d as number)], bubbles: true }))
  }, [sel, x1, y1, x2, y2, pinch] as const)

test.describe("phone 390x844", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test("a finger on the badge opens Settings on Account, and closing it leaves no focus ring on the badge (SIDE-R3 N3)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await openDrawer(j, page)
    const badge = (await j.boxOf(".ngAcctChip", "the badge"))!
    await page.touchscreen.tap(badge.x + badge.width / 2, badge.y + badge.height / 2)
    await expect(page.locator('[role="tab"][aria-selected="true"]'), "the badge opened Settings on Account").toHaveAttribute("data-settings-tab", "account")
    const x = (await j.boxOf(".ng-set-x", "Settings' close"))!
    await page.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2)
    await expect.poll(() => page.evaluate(() => (window as W).__neural.modalRef.current.style.display)).not.toBe("flex")
    const focus = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      return { keyboard: !!(window as W).__neural._kbNav, badge: el.matches(".ngAcctChip"), visible: el.matches(":focus-visible") }
    })
    console.log("[N3] touch focus " + JSON.stringify(focus))
    expect(focus.keyboard, "premise: a finger, not keyboard navigation").toBe(false)
    expect(focus.badge, "a tap's Settings hands no focus back to the badge").toBe(false)
    expect(focus.visible, "no focus-visible ring after the touch").toBe(false)
  })

  test("a left swipe mid-Practice keeps the drawer and the session (SIDE-R2 S1)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await page.evaluate(async () => {
      const a = (window as W).__neural, day = a._epochDay()
      const key = Object.keys(a.flashcards.decks).find((k: string) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 2)
      await a.hydrateDecks([key])
      a.srs = { [key]: { [a.cardKey(a._cardsOf(a.flashcards.decks[key])[0])]: [day - 1, 3, day - 4] } }
    })
    await openDrawer(j, page)
      await j.knowsPlanMoves()   // L2 (v1.292.0): a place's moves come before its cards; this journey is about the cards
      await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Practice")
    await j.startMaster()   // L1 (v1.290.0): the list's button opens the day's first card, as the row did by itself before
    // L1-R0: the open card's deck row is not drawn when it only repeats its place, so the open session shows by its card
    await expect(page.locator("[data-mini-q]:visible")).toHaveCount(1)
    await page.evaluate(() => { (window as any).__practice = (window as W).__neural._session })
    const box = (await page.locator(".ng-drill").boundingBox())!
    await swipe(page, ".ng-drill", box.x + 260, box.y + box.height * 0.6, box.x + 60, box.y + box.height * 0.6 + 4)
    expect(await page.evaluate(() => ({ shown: !!(window as W).__neural.deckShown, same: (window as any).__practice === (window as W).__neural._session })),
      "the swipe left the drawer open and the session whole").toEqual({ shown: true, same: true })
    // and the same swipe on the home list still closes it, so the claim above is about the guard
    await page.waitForTimeout(750)   // past the swipe's click-suppressor latch (700ms): a tap just after a swipe is eaten
    await j.clickByMouse(".ng-drawer-brand", "the brand, home")
    await expect(page.locator("[data-drawer-explore]")).toBeVisible()
    await swipe(page, ".ng-drill", box.x + 260, box.y + box.height * 0.6, box.x + 60, box.y + box.height * 0.6 + 4)
    expect(await drawer(page), "off the session, a left swipe closes the drawer").toBe(false)
  })

  test("the left swipe's guards: a horizontal scroller, a vertical drag and a pinch keep the drawer; a swipe is not a tap", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await openDrawer(j, page)
    const box = (await page.locator(".ng-drill").boundingBox())!
    const y = box.y + box.height * 0.55
    // a mostly vertical drag belongs to the scroller, even drifting left past 40px
    await swipe(page, ".ng-drill", box.x + 240, y - 120, box.x + 180, y + 120)
    expect(await drawer(page), "a vertical-dominant drag keeps the drawer").toBe(true)
    // a pinch is not a swipe
    await swipe(page, ".ng-drill", box.x + 260, y, box.x + 60, y, true)
    expect(await drawer(page), "a two-finger gesture keeps the drawer").toBe(true)
    // a drag begun inside a horizontal scroller is that scroller's. No row in the drawer scrolls sideways
    // today, so one is stood up: the guard reads the ELEMENT's overflow, which is what is built here.
    await page.evaluate(() => {
      const list = (window as W).__neural.explorerListRef.current as HTMLElement
      const row = document.createElement("div"); row.setAttribute("data-test-hscroll", "1")
      row.style.cssText = "display:flex;gap:8px;overflow-x:auto;height:80px;"
      for (let i = 0; i < 8; i++) { const c = document.createElement("div"); c.style.cssText = "flex:none;width:200px;height:60px;background:#234;"; row.appendChild(c) }
      list.insertBefore(row, list.firstChild)
    })
    const strip = (await page.locator("[data-test-hscroll]").boundingBox())!
    await swipe(page, "[data-test-hscroll]", strip.x + strip.width - 20, strip.y + 40, strip.x + 20, strip.y + 42)
    expect(await drawer(page), "the scroller kept its own gesture").toBe(true)
    // A SWIPE IS NOT A TAP: a drag that closes nothing (vertical-dominant) and lifts over a drawer row
    // must not press it with the click the browser synthesises after it… (the row was the Path's until it left the
    // drawer in v1.287.0; Last rolls, the other row that opens a view, stands in)
    const path = (await page.locator('button[data-view="history"]').boundingBox())!
    await page.evaluate(([x, y1, y2]) => {
      const el = document.querySelector('button[data-view="history"]') as HTMLElement
      const mk = (yy: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy })
      el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(y1)], changedTouches: [mk(y1)], bubbles: true }))
      el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [mk(y2)], bubbles: true }))
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    }, [path.x + path.width / 2, path.y + path.height / 2 - 60, path.y + path.height / 2] as const)
    expect(await page.evaluate(() => (window as W).__neural._viewMode), "the swipe pressed nothing").toBe("explore")
    // …while a 10px wobble is still a press (the browser's own tap slop is ~8-10px)
    await page.evaluate(([x, yy]) => {
      const el = document.querySelector('button[data-view="history"]') as HTMLElement
      const mk = (dx: number) => new Touch({ identifier: 1, target: el, clientX: x + dx, clientY: yy })
      el.dispatchEvent(new TouchEvent("touchstart", { touches: [mk(0)], changedTouches: [mk(0)], bubbles: true }))
      el.dispatchEvent(new TouchEvent("touchend", { changedTouches: [mk(-10)], bubbles: true }))
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))
    }, [path.x + path.width / 2, path.y + path.height / 2] as const)
    expect(await page.evaluate(() => (window as W).__neural._viewMode), "a 10px wobble is a press").toBe("history")
  })

  test("the tap on the exposed strip that closes the drawer does only that (SIDE-R2 P1)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await j.advance(500)
    const state = () => page.evaluate(() => { const a = (window as W).__neural; return { pos: a.nodes[a.currentPos]?.id, roam: !!a._roam } })
    const quiet = async (b0: number) => (await j.beats()).slice(b0).map((b: any) => b.beat).filter((b: string) => b !== "pane_resumed")
    for (const what of ["node", "background"]) {
      await openDrawer(j, page)
      const right = await page.locator(".ng-drill").evaluate((el) => el.getBoundingClientRect().right)
      // the exposed strip's canvas: a node (not the one we stand on) brought to (366, 150), or open ground
      const pt = await page.evaluate(({ what, right }) => {
        const a = (window as W).__neural, scale = a.W / a.cam.vw, cur = a.nodes[a.currentPos]
        const at = (n: any) => ({ x: (n.x - a.cam.cx) * scale + a.W / 2, y: (a._LY(n) - a.cam.cy) * scale + a.H / 2 })
        if (what === "node") {
          const n = a.nodes.filter((n: any) => n.idx !== a.currentPos && n.z > 0 && a.rsAllowsIdx(n.idx) && n.ty === "positions")
            .sort((p: any, q: any) => Math.hypot(p.x - cur.x, p.y - cur.y) - Math.hypot(q.x - cur.x, q.y - cur.y))[0]
          const p = at(n)
          a.cam.cx += (p.x - 366) / scale; a.cam.cy += (p.y - 150) / scale
          a.camTarget.cx = a.cam.cx; a.camTarget.cy = a.cam.cy; a.camTarget.vw = a.cam.vw
          return { x: 366, y: 150 }
        }
        const x = (right + a.W) / 2
        for (let y = 50; y < 260; y += 10) if (a.nodes.every((n: any) => Math.hypot(at(n).x - x, at(n).y - y) > 45)) return { x, y }
        return null
      }, { what, right })
      expect(pt, "premise: a " + what + " point in the strip").not.toBeNull()
      if (what === "node") await j.advance(50)
      const hit = await page.evaluate(({ x, y }) => { const a = (window as W).__neural, h = document.elementFromPoint(x, y); return h === a.canvas || h === a.wrapRef.current }, pt!)
      expect(hit, "premise: the point is exposed map, not a card or the drawer").toBe(true)
      if (what === "node") expect(await page.evaluate(({ x, y }) => {
        const a = (window as W).__neural, scale = a.W / a.cam.vw
        return a.nodes.some((n: any) => n.idx !== a.currentPos && Math.hypot((n.x - a.cam.cx) * scale + a.W / 2 - x, (a._LY(n) - a.cam.cy) * scale + a.H / 2 - y) < 6)
      }, pt!), "premise: a node sits under the point").toBe(true)
      const before = await state(), b0 = (await j.beats()).length
      await page.mouse.click(pt!.x, pt!.y)
      await j.advance(600)
      expect(await drawer(page), "the " + what + " tap closed the drawer").toBe(false)
      expect(await state(), "and changed nothing on the map").toEqual(before)
      expect(await quiet(b0), "nothing staged, nothing dismissed").toEqual([])
    }
    // N2: a short real replay, with two graph states. Closing the drawer is how a phone watches it.
    await openDrawer(j, page)
    expect(await page.evaluate(() => {
      const a = (window as W).__neural
      const log = ["Mount", "Side Control"].map(name => {
        const n = a.nodes.find((n: any) => n.ty === "positions" && n.rep !== false && a.graphName(n) === name)
        return { idx: n.idx, name, role: "Top" }
      })
      return a.startReplay({ ts: 1, log })
    }), "premise: a replay started").toBe(true)
    const right = await page.locator(".ng-drill").evaluate(el => el.getBoundingClientRect().right)
    const pt = { x: Math.ceil(right + (390 - right) * .9), y: 150 }
    expect(await page.evaluate(p => document.elementFromPoint(p.x, p.y) === (window as W).__neural.canvas, pt), "premise: exposed canvas").toBe(true)
    await page.touchscreen.tap(pt.x, pt.y)
    expect(await drawer(page), "the closing tap closed the drawer").toBe(false)
    expect(await page.evaluate(() => !!(window as W).__neural._replay), "N2: closing the drawer keeps the replay").toBe(true)
    await j.advance(1700)
    expect(await page.evaluate(() => (window as W).__neural._replay?.i), "the replay continues to its next step").toBeGreaterThan(0)
    await page.mouse.click(pt.x, pt.y)
    expect(await page.evaluate(() => !!(window as W).__neural._replay), "a subsequent graph input still stops the replay").toBe(false)
  })

  for (const gesture of ["mouse pan", "touch pan", "touch pinch"]) test(`D2: a continuous closing ${gesture} stops replay`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await openDrawer(j, page)
    expect(await page.evaluate(() => {
      const a = (window as W).__neural
      const log = ["Mount", "Side Control", "Closed Guard"].map(name => {
        const n = a.nodes.find((n: any) => n.ty === "positions" && n.rep !== false && a.graphName(n) === name)
        return { idx: n.idx, name, role: "Top" }
      })
      return a.startReplay({ ts: 1, log })
    }), "premise: a three-position replay started").toBe(true)
    const right = await page.locator(".ng-drill").evaluate(el => el.getBoundingClientRect().right)
    const p = { x: Math.ceil(right + (390 - right) * .9), y: 180, id: 1 }
    const snapshot = () => page.evaluate(() => {
      const a = (window as W).__neural
      return { replay: !!a._replay, drawer: a.deckShown, cy: a.cam.cy, width: a.cam.vw }
    })
    expect(await page.evaluate(p => document.elementFromPoint(p.x, p.y) === (window as W).__neural.canvas, p),
      "premise: the gesture starts on exposed canvas").toBe(true)
    const before = await snapshot()
    const cdp = gesture.startsWith("touch") ? await page.context().newCDPSession(page) : null
    try {
      if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p] })
      else { await page.mouse.move(p.x, p.y); await page.mouse.down() }
      expect(await snapshot(), "D2: the initial closing press preserves replay").toMatchObject({ replay: true, drawer: false })
      if (gesture === "touch pinch") {
        const second = { x: p.x - 50, y: p.y, id: 2 }
        expect(await page.evaluate(p => document.elementFromPoint(p.x, p.y) === (window as W).__neural.canvas, second),
          "premise: the second finger also reaches canvas").toBe(true)
        await cdp!.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p, second] })
        await cdp!.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...p, y: p.y + 100 }, { ...second, y: second.y - 100 }] })
      } else if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...p, y: p.y + 100 }] })
      else await page.mouse.move(p.x, p.y + 100, { steps: 8 })
      const dragged = await snapshot()
      expect(gesture === "touch pinch" ? dragged.width : dragged.cy, "the continuous gesture moves the camera").not.toBe(gesture === "touch pinch" ? before.width : before.cy)
      expect(dragged.replay, "D2: a continuous closing gesture stops replay on movement").toBe(false)
    } finally {
      if (cdp) { await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await cdp.detach() }
      else await page.mouse.up()
    }
    const beats = await j.beats()
    expect(beats.filter((b: any) => b.beat === "roll_replay_end").map((b: any) => b.reason), "the gesture ends the film as player input").toEqual(["input"])
    await j.advance(1700)
    expect((await snapshot()).replay, "the film stays stopped after its next step was due").toBe(false)
    expect((await j.beats()).filter((b: any) => b.beat === "roll_replay_end")).toHaveLength(1)
  })

  test("the closed drawer's icon wears an amber dot while reviews are owed and the goal is not met, and none otherwise", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    const dot = page.locator(".ng-logo [data-drawer-dot]")
    await expect(dot, "nothing owed: no dot").toBeHidden()
    await page.evaluate(async () => {
      const a = (window as W).__neural, day = a._epochDay()
      const key = Object.keys(a.flashcards.decks).find((k: string) => k.endsWith("|Top") && a._deckCardCount(a.flashcards.decks[k]) >= 2)
      await a.hydrateDecks([key])
      a.srs = { [key]: { [a.cardKey(a._cardsOf(a.flashcards.decks[key])[0])]: [day - 1, 3, day - 4] } }
      a.updateAccountUI()
    })
    await expect(dot, "a review owed: the dot").toBeVisible()
    const [r, g, bl] = (await dot.evaluate((el) => getComputedStyle(el).backgroundColor)).match(/\d+/g)!.map(Number)
    expect(r > 200 && r > g && g > bl + 40, "amber: warm, red over green over blue").toBe(true)
    // the goal met (20 answered today), the review still owed: no dot. Until 13 Nov it stayed lit while anything was owed;
    // the orchestrator's decision, after the owner's U171 a, is "lit until today's goal is met" (practice-order.spec.ts pins
    // the edge, one answer short and at the goal, by real presses)
    await page.evaluate(() => {
      const a = (window as W).__neural, day = a._epochDay()
      a.srs["Seed|Top"] = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["today" + i, [day + 1, 1, day]]))
      a.updateAccountUI()
    })
    expect(await page.evaluate(() => (window as W).__neural.dueCount()), "premise: the review is still owed").toBeGreaterThan(0)
    await expect(dot, "the goal met: no dot, owed or not").toBeHidden()
    await page.evaluate(() => { const a = (window as W).__neural; a.srs = {}; a.updateAccountUI() })
    await expect(dot, "paid off: gone").toBeHidden()
  })

  test("Explore's fold survives a reload", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await openDrawer(j, page)
    await expect(page.locator("[data-drawer-explore]")).toHaveAttribute("aria-expanded", "true")
    await j.clickByMouse("[data-drawer-explore]", "Explore, folded")
    await expect(page.locator(".ng-dr-sub")).toHaveCount(0)
    await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1"))   // the app's own save, no flush of ours
    await page.reload()
    await page.waitForFunction(() => !!(window as W).__neural?.nodes?.length)
    await openDrawer(j, page)
    await expect(page.locator("[data-drawer-explore]"), "still folded after the reload").toHaveAttribute("aria-expanded", "false")
    await expect(page.locator(".ng-dr-sub")).toHaveCount(0)
  })
})
