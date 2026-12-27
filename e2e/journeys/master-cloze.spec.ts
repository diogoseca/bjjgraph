import { expect, test, type Page } from "@playwright/test"
import { readFileSync, readdirSync } from "node:fs"
import { resolve } from "node:path"
import { barTakes, handShown, journey, masterListSeam } from "../dsl"

/** THE CLOZE (L2, v1.292.0): a position's moves, asked in Master the game's list. The owner's U198 (a cloze, Show then Hide),
 * U200 (six techniques, six points), U201 b (Bars, and where a move takes you once revealed) and U204 a (a quiet second
 * line: an arrow, the place, the role in words; a submission its triangle and its name). The drawings are the spec
 * (design/master-r2 cloze v1, design/master-r4/spec.md); the orchestrator's rulings are in master-cloze.src.js's header.
 * The BUILT page, on real content: a player who has been to five positions and owes six moves at each (rows of a week
 * ago in the `moves` record, by the map's own ordinals), pressed the way a player presses: a touch tap at 390x631, the
 * mouse at 1440x900, at measured points.
 *   · a cloze of six writes six rows and adds six to the day; Hide writes nothing; Show, Hide, Show keeps the taps;
 *   · Undo takes the confirm back, byte for byte (the record, the undelivered-answers journal, the day's count);
 *   · the second line is absent before Show and present after: the place and the role, checked on five positions against
 *     the AUTHORED tables (content/Transitions/*.json, read here: not the wire the page reads); a row that leads to a
 *     finish is two lines high with its triangle and no role; what gives way, on the longest real rows (spec.md);
 *     reduced motion; the accessible name; the "Had it?" toggle and the name are different targets;
 *   · the map beside an open cloze (1440): the hand face down, no name, hover label or gold mark on a hidden move, read
 *     from the DOM and from what the frame drew (`_lastOptLabels`, `_lastHoverLabel`, `_lastMapMarks`); after Show the hand
 *     is face up again (the place lit and its shown moves named since v1.296.0: e2e/journeys/map-cloze-place.spec.ts).
 *     Since v1.298.0 (L2b S4, ruling (a)) a bar under the pointer lights where its move lives, the place and that orb
 *     alone, with no name (the map's names read too, `_lastNameBoxes`), gold, hover label or line: e2e/journeys/
 *     map-row-way.spec.ts's W4 and W5 are red here too.
 *   · a place the day's goal cuts asks the plan's share of its moves, then what it still owes, at its row's press, until
 *     nothing is due; a place entered from another asks its moves first, by ↓ and by the walk after a deck's last answer;
 *     no arrow key steps off a cloze between Show and Done.
 * MUTANTS (each applied alone, built into the bundle, run against this file under the lock; red at the named step; the
 * clean code green before and after each batch):
 *   L2-a  one point for six (the day's count takes a cloze as one answer)   → "a cloze of six…" at "six answers are six of the day's 20"
 *   L2-b  Hide grades (Hide writes the taps as answers)                      → at "Hide is a view, never a grade: nothing a player owns moved"
 *   L2-c  the row written at the wrong index (a card's row form for a move)  → at "four of them a Yes"
 *   L2-d  the journal line dropped                                           → at "one journal line an answer"
 *   L2-e  a null cell asked as a move (the planner, practice-queue.src.js)   → UNITS: tests/practice_queue.test.mjs, "S0: a dealt move
 *         is priced by the game itself…" and "S0: on the real wire…".
 *   L2-p  the cloze builder's own guard removed (a move the hand deals and this ruleset's game does not price is listed) →
 *         "a move the hand deals and this ruleset's game does not price…" at "Buggy Choke: it is never a bar" (listed as a row at all). (L2-R1, ruling 8: my
 *         first note said no gi hand holds such a move. Wrong: in gi 11 seats hold 18 dealt moves with no price, heel hooks
 *         mostly, and the guard is reached there; no-gi holds none. Counted by tests/master_cloze.test.mjs, printed each run.)
 *   L2-f  the badge without moves                                            → at "and the badge's today counts the six moves"
 *   L2-g  the second line shown before Show                                  → at "a bar: no name, no second line, 36 px" and, in
 *         "where a move takes you…", at "<place>: no second line before Show"
 *   L2-h  a side on a finish. As DATA (the seam hands a role for a submission) it SURVIVED this file: the page never draws a
 *         finish's role, so nothing here can see it. It is red in tests/master_cloze.test.mjs ("the seam: where a row leads…",
 *         L2-12). As DRAWN (L2-h2, a side tag on a finish's line) → "where a move takes you…" at "<move>: its finish, no role…"
 *   L2-i  the wrong side's tag                                               → at "<place> › <move>: the place and the role, as authored"
 *   L2-j  the hand face up during a cloze                                    → "the hand is face down…" at "the hand is face down, whole"
 *   L2-k  Undo leaving a row changed                                         → at "Undo restores what a player owns, byte for byte"
 *   L2-m  a place entered by a key or by the walk opens its card             → "a place entered from another…" at "↓ onto another place
 *         opens its cloze: the moves first"; L2-m2 (the walk alone) → at "the walk after A's last card asks B's moves first…"
 *   L2-n  a cut place's next press reads the plan's list whole               → "a place the day's goal cuts…" at "no move is asked
 *         twice in a day" (the fault as it was first found, the list read whole and then filtered to nothing, was red at "the
 *         press opens blanks to say: never a cloze already confirmed", 2 of 2 on the code before the fix)
 *   L2-o  the keys step off a cloze that is shown and not confirmed          → at "ArrowRight does not step off a cloze that is shown…"
 *   (L2-12a, the up and down keys, is master-list.spec.ts's.) The writer's own arithmetic is tests/master_cloze.test.mjs.
 * L2-R1 (the reader of PR #438 and the orchestrator's rulings, 18 Nov):
 *   L2-R1a the seat's existence read per answer            → "new moves at a place the record holds nothing for…" at "Undo: the
 *          seat the confirm made is gone, not left empty" (and two units)
 *   L2-R1g Undo without its place above the first row      → "a cloze of six…" at "Undo is the control 21 px from its centre…"
 *   L2-R1h the small line longer while nothing is tapped   → at "no row moves at the first Had it?"
 *   L2-R1i a hidden tab leaves the Undo on the line        → "the tab hidden while an Undo is offered…" at "back on the tab: the
 *          line has no Undo"
 *   L2-R1j the hand's title keeps the roll's switch        → "the hand is face down…" at "the hand's title says what the map is doing"
 *   L2-R1k a card a cloze holds down offers a reveal       → at "no face-down card says a hover reveals it, and none wears a badge"
 *          (run again in L2-R2 at its new place, `_hideHow`: red there and at "no card says a hover reveals it while the cloze is hidden")
 *   (the push's hold, the journal put back whole and a control position as a place are units: tests/progress_owner.integration
 *   .test.mjs L2-R1a to L2-R1f, tests/master_cloze.test.mjs L2-14. "A control position drawn as a finish" SURVIVES this file,
 *   17 of 17 on the reader's served bundle: no row of these five places' first six moves leads to a control position. It
 *   is red only in the whole-wire unit.)
 * BELTROW (v1.292.1): the repaint aimed at the first belt row in the page again → "the list's own belt row prints the current
 *   number after a cloze's Done…" at "the list's own row prints the number as it is after Done, not as it was when the page opened"
 * L2-R2 (the reader's re-read: a player whose own setting hides their moves):
 *   L2-R2d a card that stays down never takes "cz"         → "…for a player whose own setting hides their moves" at "no card says
 *          a hover reveals it while the cloze is hidden"
 *   L2-R2e a card that stays down never leaves "cz"        → at "after Show the cards are still down: the player's own setting"
 *          (the step that reads what each down card carries: "badge" again)
 *   L2-R2f a card turned up before the cloze stays up      → at "a card turned up before the cloze opened is face down again"
 * SINCE v1.400.0 (the owner's design lab, 3 to 4 Dec 2026; "Guess the moves"): the cloze is a card over the dimmed sidebar,
 * and L2's own controls are reversed by the owner's newer word. The bars are the real answers, blurred 5 px and out of the
 * accessibility tree (#50); there is no "Had it?" toggle, no Done, no Next, and no Undo line or "back on …" times (#52, #76):
 * one action at a time, Show, then ›, and › grades every asked move had, unless Space after Show ("Try again", the old
 * Hide's button, `data-cz-hide`) hid them again, then none had. Show changes only the blur and the highlight (#72, so no fade);
 * a cloze met again is hidden again, Show / Hide (#77); only ← → change the card (#61). The tests below keep L2's claims on
 * what is written and what the map shows, pressed the new way; the ones whose subject is gone are retired with it: Undo's
 * exactness (L2-k, L2-R1a, L2-R1g, L2-R1i), the line's height at the first tap (L2-R1h), the toggle's target and the fade.
 * Those mutants are retired with them. The new card's own journeys: practice-card-over.spec.ts.
 * NOT COVERED here: a player on "Multiple choice" (no cloze until L4: tests/practice_queue.test.mjs pins the plan); a player
 *   with no stored answer at all (the plan is the older order until a first answer: cards only); a row lighting its way (L2b S4;
 *   the camera at a cloze is map-cloze-place.spec.ts's); another tab or device taking a confirm in before its Undo; the push itself (a journey's
 *   player is a guest: the units hold a cloud); the page's own article and clip titles beside the list, which can name a
 *   move; which font face was drawn for the give-way measure; hit targets at 1440 beyond the ones measured here.
 */

type W = any
const ROOT = resolve(__dirname, "../..")
const PLACES = ["Mount|Bottom", "Side Control|Bottom", "Closed Guard|Bottom", "Half Guard|Bottom", "Back Control|Top"]
const DAY = 20774
const dot = (seat: string) => seat.replace("|", " · ")

async function press(page: Page, selector: string, what: string, touch: boolean, scroll = true) {
  await barTakes(page)
  // PUX1: while an ask is open the list (the places' rows, its button, Belt lessons, More new cards, the details) waits behind ≡
  // in the navigation; a target of the list not on screen then is reached the way a player reaches it, ≡ first
  if (selector !== "[data-master-list]" && await page.locator("[data-master-dock]").isVisible() && !(await page.locator(selector).first().isVisible())) await masterListSeam(page)
  if (scroll) await page.locator(selector).first().scrollIntoViewIfNeeded()
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: "off screen", x, y }
    const top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

/** the seeded player. `at`: a roll staged at that seat (the map's hand is then that position's) */
async function setup(page: Page, opts: { at?: string; reduced?: boolean; cards?: string[]; goal?: number; hide?: boolean; old?: boolean } = {}) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  if (opts.reduced) await page.emulateMedia({ reducedMotion: "reduce" })
  const j = journey(page, { answerMode: "classic" })
  // `goal`: the day's goal; `hide`: the player's own setting hides their moves ("Your moves · Hidden")
  const settings: Record<string, unknown> = { ...(opts.goal ? { dailyGoal: opts.goal } : {}), ...(opts.hide ? { hideMoves: true } : {}) }
  const stored = Object.keys(settings).length ? { settings, settingsAt: Object.fromEntries(Object.keys(settings).map((k) => [k, 5])) } : {}
  await j.boot("/", { initialState: { v: 2, explored: PLACES, ...stored } })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural
    return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
  }), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)
  if (opts.at) await j.advance(12000)   // the root intro finishes before a seat is staged, as landing-card.spec does
  // `old`: the six moves at each place were known for a YEAR (a "did not" on them moves the number by whole points)
  const hands = await page.evaluate(({ places, at, ivl }: W) => {
    const a = (window as W).__neural, d = a._epochDay(), out: Record<string, string[]> = {}
    a.moves = a.moves || {}
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, ivl, d - 1 - ivl - n, 1, ivl, ivl] })
      out[k] = dl
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()   // the record is this player's stored one (L2-R1: a confirm and its Undo are compared on everything stored)
    if (at) a.rollFromPosition(a.nodeForKey(at), true, at.endsWith("|Bottom") ? "bottom" : "top")
    else a.setPaused(true)
    return out
  }, { places: PLACES, at: opts.at || null, ivl: opts.old ? 365 : 7 })
  for (const k of PLACES) expect(hands[k].length, `premise: ${k} deals at least six moves`).toBeGreaterThanOrEqual(6)
  // `cards`: two cards due at each of these places too (answered ten days ago, a week's interval)
  if (opts.cards) {
    const due = await page.evaluate(async (seats: string[]) => {
      const a = (window as W).__neural, day = a._epochDay(), out: number[] = []
      for (const seat of seats) {
        await a.hydrateDeck(seat)
        a.srs[seat] = a.srs[seat] || {}
        for (const c of (a._cardsOf(a.flashcards.decks[seat]) || []).slice(0, 2)) a.srs[seat][a.cardKey(c)] = [day - 3, 7, day - 10]
        out.push(Object.keys(a.srs[seat]).length)
      }
      a._bumpStageVer && a._bumpStageVer()
      return out
    }, opts.cards)
    expect(due, "premise: two cards due at each").toEqual(opts.cards.map(() => 2))
  }
  return { j, hands }
}
async function openMaster(page: Page, touch: boolean) {
  await press(page, ".ng-logo", "open the drawer", touch, false)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000, message: "the worth plan lands" }).toBe("worth")
  await journey(page).masterList()   // PUX1: the page opens on its first ask (a cloze here); the places' rows wait behind ≡
  await expect(page.locator('[data-master-row][data-master-group="plan"]').first(), "the rows are painted").toBeVisible({ timeout: 30_000 })
}
async function openCloze(page: Page, seat: string, touch: boolean) {
  await press(page, `[data-master-row="${seat}"]`, "the place's row", touch)
  await expect(page.locator(`[data-cloze="${seat}"]`), "its cloze is open").toBeVisible()
}
/** what a player owns that a cloze can touch: the moves record, the undelivered-answers journal's entries, the day's count */
const owned = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, key = Object.keys(localStorage).find((k) => /pending$/.test(k))
  const j = key ? JSON.parse(localStorage.getItem(key) || "{}") : {}
  return { moves: JSON.stringify(a.moves), journal: JSON.stringify(j.e || []), done: a.practiceToday().done, srs: JSON.stringify(a.srs) }
})
/** every authored move, by its title: content/Transitions and content/Submissions, whatever the folder (tracked source, so
 *  a CI shard has it; read at first use, never at module load: every worker loads every spec file) */
let SOURCE_: Map<string, { kind: "transition" | "submission"; file: string }> | null = null
const SOURCE = { get: (title: string) => (SOURCE_ || (SOURCE_ = readSource())).get(title) }
const readSource = () => {
  const out = new Map<string, { kind: "transition" | "submission"; file: string }>()
  for (const [dir, kind] of [["content/Transitions", "transition"], ["content/Submissions", "submission"]] as const)
    for (const f of readdirSync(resolve(ROOT, dir), { recursive: true }) as string[])
      if (f.endsWith(".json")) { try { const d = JSON.parse(readFileSync(resolve(ROOT, dir, f), "utf8")); if (d && typeof d.name === "string" && !out.has(d.name)) out.set(d.name, { kind, file: resolve(ROOT, dir, f) }) } catch { /* not a move's file */ } }
  return out
}
/** EVERYTHING STORED, every key of localStorage in order, with the two times a save writes taken out (the record's
 *  `updatedAt`, the envelope's `savedAt`): what "exactly" leaves out after an Undo, and nothing else (L2-R1, finding 1) */
const storedWhole = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural; if (a._flushSave) a._flushSave()
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(localStorage).sort()) {
    let x: W = localStorage.getItem(k)
    try { x = JSON.parse(x) } catch { /* not JSON: kept as text */ }
    if (x && typeof x === "object" && x.blob && typeof x.blob === "object") { delete x.savedAt; delete x.blob.updatedAt }
    out[k] = x
  }
  return JSON.stringify(out)
})
/** hide the tab, then show it again, as the browser tells a page (coldstart-spine.spec.ts's way) */
const tabAway = (page: Page) => page.evaluate(() => {
  const set = (v: string) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => v }); Object.defineProperty(document, "hidden", { configurable: true, get: () => v === "hidden" }); document.dispatchEvent(new Event("visibilitychange")) }
  set("hidden"); set("visible")
})
/** the tops of the cloze's rows, to a tenth of a pixel */
const rowTops = (page: Page) => page.locator("[data-cz-row]").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top * 10) / 10))
/** the same tops, from the cloze's own top: what a scroll of the drawer leaves as it was */
const rowOffsets = (page: Page) => page.locator("[data-cz-row]").evaluateAll((els) => els.map((e) => Math.round((e.getBoundingClientRect().top - e.closest("[data-cloze]")!.getBoundingClientRect().top) * 10) / 10))

/** a transition's authored success outcomes, from the content source (NOT the wire): [to, probability] best first, ties in authored order.
 *  `title`: the move's full title (the row shows its own name, without the "from <position>" tail). null: not a transition */
function authored(title: string): [string, number][] | null {
  const src = SOURCE.get(title)
  if (!src || src.kind !== "transition") return null
  const d = JSON.parse(readFileSync(src.file, "utf8"))
  const ok = (d.outcomes || []).map((o: W, i: number) => [o.to, typeof o.probability === "object" && o.probability ? o.probability.gi : o.probability, i, o.result])
    .filter((o: W) => o[3] === "success" && typeof o[1] === "number")
  ok.sort((a: W, b: W) => b[1] - a[1] || a[2] - b[2])
  return ok.map((o: W) => [o[0], o[1]])
}
const rowsOf = (page: Page) => page.locator("[data-cz-row]").evaluateAll((els) => els.map((el) => {
  const q = (s: string) => el.querySelector(s), all = (s: string) => [...el.querySelectorAll(s)]
  return { kind: el.getAttribute("data-cz-row"), label: el.getAttribute("aria-label"), name: q(".nm")?.textContent || null, bar: el.hasAttribute("data-hid"), shy: q(".tw")?.getAttribute("aria-hidden") === "true", h: Math.round(el.getBoundingClientRect().height * 10) / 10,
    line: !!q(".d2"), arrow: !!q(".d2 .ar"), tri: !!q(".d2 .tri"), places: all(".d2 .pl").map((p) => p.textContent), roles: all(".d2 .rt").map((p) => p.textContent),
    or: !!q(".d2 .or"), orRole: !!q(".d2 .or .rt"), over: q(".d2") ? q(".d2")!.scrollWidth > q(".d2")!.clientWidth + 0.5 : false,
    had: el.hasAttribute("data-had"), when: q(".tl")?.textContent || null, tog: q("[data-cz-had]")?.textContent || null }
}))

/** the open cloze's moves, in its rows' order: each one's full title (the authored file's name), and the row the record holds for it */
const movesOf = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session, c = s.cz.get(s.czOpen)
  return c.rows.map((r: W) => ({ title: a.nodes[r.idx].t as string, row: ((a.moves[r.st] || {})[r.mv] || null) as number[] | null }))
})

for (const touch of [true, false]) {
  test.describe(touch ? "390x631, touch" : "1440x900, mouse", () => {
    test.use(touch ? { viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } })
    const tag = touch ? "touch" : "mouse"

    test(`a cloze of six: its answers blurred, Show, Try again writes nothing, › writes the six and adds six (${tag})`, async ({ page }) => {
      const errors: string[] = []
      page.on("pageerror", (e) => errors.push(String(e.message || e)))
      await setup(page)
      await openMaster(page, touch)
      await expect(page.locator('[data-master-row="Mount|Bottom"] small'), "the place says what it owes: its six moves").toHaveText(/^6 due/)
      await openCloze(page, "Mount|Bottom", touch)
      // BEFORE SHOW (#50): each asked move's real answer, blurred, out of the accessibility tree, named only as "Hidden move i of 6"
      let rows = await rowsOf(page)
      expect(rows.length, "six rows").toBe(6)
      rows.forEach((r, i) => expect([r.bar, r.shy, r.label], "a hidden move: blurred, not read out").toEqual([true, true, `Hidden move ${i + 1} of 6`]))
      const look = await page.locator("[data-cloze] [data-cz-row] .tw").first().evaluate((el) => { const c = getComputedStyle(el); return [c.filter, c.userSelect] })
      expect(look, "blurred 5 px, and not selectable").toEqual(["blur(5px)", "none"])
      await expect(page.locator("[data-cloze] .mx-czq"), "the question names the count and the place (#78)").toContainText("Can you guess these 6 moves")
      await expect(page.locator("[data-cloze] .mx-where")).toHaveText("from Mount Bottom?")
      const before = await owned(page), tops = await rowTops(page)
      // SHOW: the blur goes, nothing else moves (#72), and nothing is written
      await press(page, "[data-master-bar] [data-cz-show]", "Show", touch, false)
      rows = await rowsOf(page)
      for (const r of rows) expect([r.bar, r.shy, !!r.name, r.line], `${r.name}: in sight, named, its second line`).toEqual([false, false, true, true])
      expect(await rowTops(page), "Show changes nothing but the answers: no row moves").toEqual(tops)
      expect(await owned(page), "Show is a view, never a grade: nothing a player owns moved").toEqual(before)
      // one action at a time (#52): the middle is Try again, › leads
      await expect(page.locator("[data-master-bar] [data-cz-hide]")).toContainText("Try again")
      await expect(page.locator("[data-master-bar] [data-cz-step]"), "› leads on").toHaveAttribute("data-lead", "")
      // TRY AGAIN: blurred again, nothing written
      // a flip within 400 ms of the last is none since H1 (the reader of PR #526, Cobbler's ruling, 10 Dec 2026;
      // master-cloze.src.js `ngClozeFlip`): each flip here a deliberate press, 450 ms after the last. Run first as it
      // was, on the fix's build: red at the flip
      await page.waitForTimeout(450)
      await press(page, "[data-master-bar] [data-cz-hide]", "Try again", touch, false)
      expect((await rowsOf(page)).every((r) => r.bar && r.shy), "Try again blurs every answer again").toBe(true)
      expect(await owned(page), "Try again writes nothing either").toEqual(before)
      await page.waitForTimeout(450)   // H1: a deliberate flip, 450 ms after the last
      await press(page, "[data-master-bar] [data-cz-show]", "Show again", touch, false)
      expect(await owned(page), "still nothing written").toEqual(before)
      // ›: six rows, each answered today, none had (the card was hidden again), six of the day's 20
      await press(page, "[data-master-bar] [data-cz-step]", "›", touch, false)
      const after = await owned(page)
      const wrote = await page.evaluate((d) => { const a = (window as W).__neural; return Object.values(a.moves).flatMap((m: W) => Object.values(m)).filter((r: W) => r[2] === d).map((r: W) => r[3]) }, DAY)
      expect(wrote.length, "a cloze of six writes six rows, each answered today").toBe(6)
      expect(wrote.filter((x) => x === 1).length, "none of them a Yes: Try again was pressed").toBe(0)
      expect(after.done - before.done, "six answers are six of the day's 20").toBe(6)
      expect(JSON.parse(after.journal).length - JSON.parse(before.journal).length, "one journal line an answer").toBe(6)
      await expect(page.locator("[data-plan-goal]"), "the day's count reads the six").toContainText("6 of 20 today")
      // v1.401.0: the goal slab's line (until then the badge's "Today: 6 of 20 cards", `[data-badge-today]`; the lab's #10, #34)
      await expect(page.locator("[data-goal-slab] [data-goal-line]"), "and the goal slab counts the six moves").toContainText("6 of 20")
      // › moved on: the place is left, and its row counts what is left
      await expect(page.locator('[data-cloze="Mount|Bottom"]'), "the place is left").toBeHidden()
      await expect(page.locator('[data-master-row="Mount|Bottom"] small')).not.toHaveText(/^6 due/)
      expect(errors, "no page error").toEqual([])
    })

    test(`where a move takes you: the place and the role on five positions, against the authored tables; a finish; what gives way (${tag})`, async ({ page }) => {
      await setup(page, { goal: 60 })   // a goal that holds all thirty: at 20 the day's goal cuts the third place to two (the journey below)
      await openMaster(page, touch)
      let checked = 0, finishes = 0, seconds = 0, own = 0
      const way: Record<string, { or: boolean; orRole: boolean }> = {}
      for (const seat of PLACES) {
        await openCloze(page, seat, touch)
        await expect(page.locator("[data-cloze] [data-cz-row=ask]:not([data-hid])"), `${seat}: no answer in sight before Show`).toHaveCount(0)
        await press(page, "[data-master-bar] [data-cz-show]", "Show", touch, false)
        const rows = await rowsOf(page), held = await movesOf(page)
        expect(rows.length, `${seat}: six rows`).toBe(6)
        for (const [ri, r] of rows.entries()) {
          expect([r.h >= 44, r.line, r.arrow, r.over], `${seat} › ${r.name}: two lines (44 px or more), its arrow, nothing cut off`).toEqual([true, true, true, false])
          const title = held[ri].title, src = SOURCE.get(title)
          expect(src, `${seat} › ${title}: premise: the move has an authored file`).toBeTruthy()
          if (src!.kind === "submission") {   // a submission dealt as a move is its own finish: its triangle and its name, no role
            expect([r.tri, r.roles.length, r.or], `${title}: its finish, no role, no second place`).toEqual([true, 0, false])
            expect(r.label, "its accessible name").toBe(`${r.name}, leads to the ${r.places[0]} finish`)
            expect(title.startsWith(r.places[0]!), `${title}: the finish is the submission itself (${r.places[0]})`).toBe(true)
            finishes++; own++
            continue
          }
          const want = authored(title)!
          const [to, , ] = want[0], m = to.match(/^(.*)\/(Top|Bottom)$/)
          expect(m, `${r.name}: its authored success outcome is a seat (${to})`).not.toBeNull()
          // a move that leads to a position is a place with its side, the control position a submission is held from
          // included (L2-R1, ruling 5): never the triangle. The whole wire is tests/master_cloze.test.mjs's.
          expect(r.tri, `${seat} › ${r.name}: a move that leads to a position wears no triangle`).toBe(false)
          {
            expect([r.places[0], r.roles[0]], `${seat} › ${r.name}: the place and the role, as authored`).toEqual([m![1], m![2].toLowerCase()])
            expect(r.label, "its accessible name").toBe(`${r.name}, leads to ${m![1]}, ${m![2].toLowerCase()}`)
          }
          if (want[1] && want[1][1] >= 25) { seconds++; way[r.name!] = { or: r.or, orRole: r.orRole } } else expect(r.or, `${r.name}: no second place under 25`).toBe(false)
          checked++
        }
        // graded, as a player leaves it (›): the next row's press opens the next place
        await press(page, "[data-master-bar] [data-cz-step]", "›", touch, false)
      }
      expect(checked + own, "every row of the five clozes was read").toBe(30)
      expect(checked, "rows checked against their authored table").toBeGreaterThanOrEqual(15)
      expect(finishes, "a row that leads to a finish was among them").toBeGreaterThan(0)
      expect(seconds, "rows with a second place of 25 or more were among them").toBeGreaterThan(0)
      // WHAT GIVES WAY, IN ORDER: a second place's role never stands where the second place had to go. (Since v1.400.0 the row has
      // no "Had it?" beside it, #52: the row is always at its full width, and the claims about the toggle's room are retired)
      for (const [name, w] of Object.entries(way)) expect(!w.or && w.orRole, `${name}: no role without its place`).toBe(false)
      console.log("WAY " + tag + " " + JSON.stringify(way))
      expect(way["Mount Escape to Half Guard Back Take"], "premise: the longest real row was among the checked").toBeTruthy()
    })

    // A ROW'S COUNT IS REACHABLE BY ITS OWN PRESS, for moves as for cards (L1-R2's rule): at a goal of 20 the plan asks six
    // moves at two places and two at a third, whose row still says "6 due". Its press asks the plan's two; with those
    // confirmed the row says "4 due", and its next press asks those four as a new cloze (never the confirmed one, never a
    // move answered today), until the row says nothing is due.
    test(`a place the day's goal cuts: its row's press asks the plan's share, then what it still owes, until nothing is due (${tag})`, async ({ page }) => {
      await setup(page)
      await openMaster(page, touch)
      const cut = await page.evaluate(() => {
        const a = (window as W).__neural, s = a._session, n: Record<string, number> = {}
        for (const m of s.plan.moves || []) n[m.seat] = (n[m.seat] || 0) + 1
        const seat = Object.keys(n).find((k) => n[k] < 6)
        return seat ? { seat, asked: n[seat], total: (s.plan.moves || []).length as number } : null
      })
      expect(cut, "premise: at a goal of 20 the plan asks fewer than six moves at one place that owes six").not.toBeNull()
      const row = `[data-master-row="${cut!.seat}"]`, bar = "[data-master-dock] [data-master-bar]"
      await expect(page.locator(`${row} small`), "premise: its row says it owes six").toHaveText(/^6 due/)
      let left = 6
      const seen: string[] = []
      for (let press_ = 0; press_ < 4 && left > 0; press_++) {
        await press(page, row, "the row that says it owes", touch)
        await expect(page.locator(`[data-cloze="${cut!.seat}"]`), "its cloze opens").toBeVisible()
        const rows = (await rowsOf(page)).filter((r) => r.kind === "ask")
        expect(rows.every((r) => r.bar), "the press opens hidden answers to say: never a cloze already graded").toBe(true)
        expect([rows.length > 0, rows.length <= left], `the press asks moves the row counts (${rows.length} of the ${left} it says)`).toEqual([true, true])
        if (press_ === 0) expect(rows.length, "the first press asks the plan's share").toBe(cut!.asked)
        await press(page, `${bar} [data-cz-show]`, "Show", touch, false)
        const asked = await page.evaluate(() => { const a = (window as W).__neural, s = a._session; return s.cz.get(s.czOpen).rows.filter((r: W) => r.ask).map((r: W) => a.nodes[r.idx].t as string) })
        expect(asked.filter((x) => seen.includes(x)), "no move is asked twice in a day").toEqual([])
        seen.push(...asked)
        await press(page, `${bar} [data-cz-step]`, "›: graded", touch, false)
        left -= rows.length
        if (left > 0) await expect(page.locator(`${row} small`), "the row counts down to what is left").toHaveText(new RegExp("^" + left + " due"))
      }
      expect(left, "every move the row counted was reached by its press").toBe(0)
      await expect(page.locator(`${row} small`), "the row says nothing is due").not.toHaveText(/\d+ due/)
      expect(seen.length, "six different moves were asked").toBe(new Set(seen).size)
      expect((await owned(page)).done, "and each was one of the day's answers").toBe(6)
    })

    // (RETIRED v1.400.0, the owner's lab #76: the Undo line went with the tallies after a graded cloze, so L2-R1's two Undo
    // journeys, "new moves at a place the record holds nothing for: Done, then Undo…" and "the tab hidden while an Undo is
    // offered…", have no subject left. A grade is final as a card's is; since v1.400.0 nothing holds its push either: the trim took the
    // hold with `_ungradeMoves`, app.src.jsx `_gradeMoves`.)

    test(`a move the hand deals and this ruleset's game does not price is never a bar and never in sight (${tag})`, async ({ page }) => {
      await setup(page, { goal: 60 })
      const bare = await page.evaluate((places: string[]) => {
        const a = (window as W).__neural, d = a._epochDay(), game = a._ratingGame(a._giMode === "nogi" ? "nogi" : "gi")
        for (const k of places) {
          const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", st = a._ordById.get(a.siteIdOf(a.nodes[i].id)) + "/" + role, hand = game.seats.get(st)
          if (!hand) continue
          const price = new Map<string, unknown>([...hand].map(([mv, w]: [unknown, unknown]) => [String(mv), w]))
          for (const o of a._dealtOpts(i, role) || []) {
            const ord = String(a._ordById.get(a.siteIdOf(a.nodes[o.idx].id)))
            if (price.has(ord) && typeof price.get(ord) !== "number") {
              (a.moves[st] = a.moves[st] || {})[ord] = [d + 20, 30, d - 10, 1, 30, 30]   // a Yes of ten days ago, not due: "in sight" if it were listed
              a._movesRev = (a._movesRev || 0) + 1
              return { seat: k, title: a.nodes[o.idx].t as string, st, ord }
            }
          }
        }
        return null
      }, PLACES)
      expect(bare, "premise: one of the five places deals a move this ruleset's game does not price").not.toBeNull()
      await openMaster(page, touch)
      await openCloze(page, bare!.seat, touch)
      const asked = (await rowsOf(page)).filter((r) => r.kind === "ask").length
      expect(asked, "premise: the place asks its six due moves").toBe(6)
      await press(page, "[data-master-bar] [data-cz-show]", "Show", touch, false)
      const held = await movesOf(page), rows = await rowsOf(page)
      expect(held.map((m) => m.title).includes(bare!.title), `${bare!.title}: it is never a bar`).toBe(false)
      expect(rows.filter((r) => r.kind === "solid").length, "it is never in sight either").toBe(0)
      expect(rows.length, "the rows are the six asked").toBe(6)
    })

    // v1.292.1 (BELTROW): THE LIST'S OWN BELT ROW PRINTS THE NUMBER AS IT IS NOW, after a cloze's Done and after its Undo.
    // The list button's reading was painted into the drawer's row (the first belt row in the page, hidden there), and the
    // row on screen kept the number from when the page opened. A player who knew six moves a place for a YEAR: a "did
    // not" on six of them moves the number by whole points (the record is rigged, never the app).
    // v1.400.0: graded by Show, Try again, Show, › (none had); the card shows no belt line (#45), so the list's own row is the
    // one read; the Undo half is retired (#76)
    test(`the list's own belt row prints the current number after a cloze is graded (${tag})`, async ({ page }) => {
      await setup(page, { old: true })
      await openMaster(page, touch)
      const bar = "[data-master-dock] [data-master-bar]"
      const row = () => page.evaluate(() => {
        const a = (window as W).__neural, el = document.querySelector("[data-master-top] [data-belt-number]") as HTMLElement | null
        return { now: String(Math.floor(a.rating().points)), exact: a.rating().points as number, n: el ? el.getAttribute("data-belt-number") : null, on: !!el && !!el.offsetParent && el.getClientRects().length > 0 }
      })
      await expect.poll(async () => (await row()).n, { timeout: 15_000, message: "premise: the list's own row prints a number" }).toMatch(/^\d{4}$/)
      const A = await row()
      expect([A.on, A.n], "premise: as the page opens, the row on screen prints the current number").toEqual([true, A.now])
      // GRADED at Mount, none had: the number goes down by whole points; back on the list the row reads it
      await openCloze(page, "Mount|Bottom", touch)
      await press(page, `${bar} [data-cz-show]`, "Show", touch, false)
      await page.waitForTimeout(450)   // H1: a deliberate flip, 450 ms after the last
      await press(page, `${bar} [data-cz-hide]`, "Try again", touch, false)
      await page.waitForTimeout(450)   // H1: a deliberate flip, 450 ms after the last
      await press(page, `${bar} [data-cz-show]`, "Show", touch, false)
      await press(page, `${bar} [data-cz-step]`, "›", touch, false)
      const B = await row()
      expect(Number(B.now), `premise: six "did not" moved the number by a whole point or more (${A.now} → ${B.now})`).toBeLessThan(Number(A.now))
      await masterListSeam(page)
      await expect.poll(async () => { const r = await row(); return [r.on, r.n] }, { timeout: 15_000, message: "the list's own row prints the number as it is after the grade, not as it was when the page opened" }).toEqual([true, B.now])
    })

    // MOVES BEFORE CARDS AT A POSITION (S0's law), whichever way the place is entered: its row's press opens the cloze
    // (`_masterGo`), and so do the two ways that land on a DECK without a press on the row, ↓ ↑ and the walk after a deck's
    // last answer (`_czEnter`). A player who owes six moves at five places and two cards at two of them, a goal of 60.
    // v1.400.0 (#61): the key is → (↓ no longer pages Master the game), stepping past A's last card
    test(`a place entered from another asks its moves first: by →, and by the walk after a deck's last answer (${tag})`, async ({ page }) => {
      test.setTimeout(120_000)
      await setup(page, { cards: ["Mount|Bottom", "Side Control|Bottom"], goal: 60 })
      await openMaster(page, touch)
      const bar = "[data-master-dock] [data-master-bar]"
      const state = () => page.evaluate(() => {
        const a = (window as W).__neural, s = a._session
        return { cloze: s.czOpen as string | null, card: !!(a._openMini && document.querySelector("[data-mini-q]") && (document.querySelector("[data-mini-q]") as HTMLElement).offsetParent),
          seat: s.czOpen != null ? s.czOpen : (a._masterSeatOf(s, s.keys[s.idx]) as string), seats: s.keys.map((k: string) => a._masterSeatOf(s, k)) as string[], idx: s.idx as number,
          done: s.keys.map((k: string) => !!a._sessionRowDone(s, k)) as boolean[] }
      })
      const s0 = await state()
      // two decks side by side in the session, at two places
      const i = s0.seats.findIndex((x, n) => !!x && !!s0.seats[n + 1] && s0.seats[n + 1] !== x)
      expect(i, `premise: the session holds two decks side by side at two places (${JSON.stringify(s0.seats)})`).toBeGreaterThanOrEqual(0)
      const A = s0.seats[i], B = s0.seats[i + 1]
      // A, by its row: its moves first (the row's press), then its cards
      await openCloze(page, A, touch)
      await press(page, `${bar} [data-cz-show]`, "Show", touch, false)
      await press(page, `${bar} [data-cz-step]`, "›: graded, then its cards", touch, false)
      await expect.poll(async () => { const s = await state(); return [s.cloze, s.card, s.seat] }, { message: "premise: A's moves answered, its first card is open" }).toEqual([null, true, A])
      // → past A's last card lands on B's deck: B's moves first, never its card
      await expect.poll(async () => (await state()).idx, { message: "premise: the open deck is the one beside B's" }).toBe(i)
      for (let n = 0; n < 4 && (await state()).seat === A; n++) { await barTakes(page); await page.keyboard.press("ArrowRight"); await page.waitForTimeout(300) }
      await expect(page.locator(`[data-cloze="${B}"]`), "→ onto another place opens its cloze: the moves first").toBeVisible()
      expect((await state()).card, "and no card of it is open").toBe(false)
      expect((await rowsOf(page)).every((r) => r.bar || r.kind === "solid"), "its asked moves are hidden: nothing was shown or answered by the key").toBe(true)
      // back to A by its row: its moves are answered, so its cards open; answer them to the deck's last
      await press(page, `[data-master-row="${A}"]`, "A's row again", touch)
      await expect.poll(async () => { const s = await state(); return [s.cloze, s.card, s.seat] }, { message: "premise: A's row opens its card now" }).toEqual([null, true, A])
      for (let n = 0; n < 8; n++) {
        const s = await state()
        if (s.cloze != null || s.seat !== A) break
        await press(page, `${bar} [data-mini-reveal]`, "Reveal", touch, false)
        await press(page, `${bar} [data-mini-got]`, "Got it", touch, false)
        await page.waitForTimeout(900)   // the walk after a deck's last answer (520 ms)
      }
      const end = await state()
      expect(end.done[i], "premise: A's deck is answered").toBe(true)
      expect([end.cloze, end.card], "the walk after A's last card asks B's moves first, never its card").toEqual([B, false])
      await expect(page.locator(`[data-cloze="${B}"]`)).toBeVisible()
    })

    // v1.400.0: L2's fade of the second line and the "Had it?" toggle's target are gone (#72, #52); a press on a hidden answer is
    // Show, on a phone too. (Until v1.416.2 this read a 0.2 s ease on the blur off the stylesheet; it never played, the rows being
    // drawn anew, and is gone: what is on screen, before and after, is card-faults.spec.ts's F4.)
    test(`a press on a hidden answer is Show, and takes the blur off (${tag})`, async ({ page }) => {
      await setup(page)
      await openMaster(page, touch)
      await openCloze(page, "Mount|Bottom", touch)
      const blur = () => page.locator('[data-cloze] [data-cz-row="ask"] .tw').first().evaluate((el) => getComputedStyle(el).filter)
      expect(await blur(), "premise: blurred").toBe("blur(5px)")
      await press(page, "[data-cloze] [data-cz-row] .tw", "a hidden answer", touch, false)
      expect((await rowsOf(page)).some((r) => r.bar), "a press on a hidden answer is Show").toBe(false)
      expect(await blur(), "the blur is off").toBe("none")
      expect((await owned(page)).done, "and writes nothing").toBe(0)
    })
  })
}

test.describe("1440x900, mouse: the map beside an open cloze", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  // ruling 7: while a cloze is open and not shown, nothing on the map names, lights or singles out one of its hidden moves;
  // but a bar under the pointer lights where its move lives, and that alone (L2b S4, ruling (a))
  test("the hand is face down, and the map draws no name, hover label or gold mark on a hidden move; after Show, as today", async ({ page }) => {
    const { j } = await setup(page, { at: "Mount|Bottom" })
    for (let i = 0; i < 16; i++) { await j.advance(1000); if (await page.evaluate(() => ((window as W).__neural.optionIdxs || []).length > 0)) break }
    await j.advance(2500)
    const map = () => page.evaluate(() => {
      const a = (window as W).__neural, c = a._session && a._session.cz && a._session.czOpen != null ? a._session.cz.get(a._session.czOpen) : null
      const hidden = new Set<number>(c ? c.rows.filter((r: W) => r.ask).map((r: W) => r.idx) : [])
      return { hand: (a._optionCards || []).length, down: (a._optionCards || []).filter((x: W) => x.card.hasAttribute("data-hide") && !x.card.hasAttribute("data-revealed")).length,
        cardNames: (a._optionCards || []).filter((x: W) => hidden.has(x.opt.idx) && !x.card.hasAttribute("data-hide")).length,
        named: (a._lastOptLabels || []).filter((l: W) => hidden.has(l.idx)).length, boxes: (a._lastNameBoxes || []).filter((b: W) => hidden.has(b.i)).length, marks: (a._lastMapMarks || []).filter((m: W) => hidden.has(m.idx)).length,
        hover: a._lastHoverLabel ? hidden.has(a._lastHoverLabel.idx) : false, hidden: hidden.size, labels: (a._lastOptLabels || []).length, allMarks: (a._lastMapMarks || []).length }
    })
    const open = await page.evaluate(() => { const a = (window as W).__neural; return { hand: (a._optionCards || []).length, down: (a._optionCards || []).filter((x: W) => x.card.hasAttribute("data-hide")).length } })
    expect(open.hand, "premise: the roll stands at Mount, bottom, its hand dealt").toBeGreaterThanOrEqual(6)
    expect(open.down, "premise: the hand is face up (rolls show their moves)").toBe(0)
    // THE MAP'S OWN WORDS OVER THE HAND (L2-R1, ruling 6): the title's switch, and what a face-down card's badge says
    const words = () => page.evaluate(() => {
      const title = document.querySelector('[data-choice-group="you"] > div') as HTMLElement, sw = title.querySelector("[data-hide-switch]") as HTMLButtonElement
      const down = [...document.querySelectorAll(".ng-choice-card[data-hide]:not([data-revealed])")]
      const says = down.map((c) => { const b = c.querySelector(".ng-choice-badge"); return b ? getComputedStyle(b, "::after").content + "|" + getComputedStyle(b).visibility : "" })
      // `sw`: the switch's own words (the title's other half says "Preparing…", "Calculating win chances…" or how the hand is sorted, by itself)
      return { title: (title.textContent || "").replace(/\s+/g, " ").trim(), sw: (sw.textContent || "").replace(/\s+/g, " ").trim(), press: !sw.disabled, label: sw.getAttribute("aria-label"),
        reveal: says.filter((x) => /reveal/i.test(x) && !/hidden$/.test(x)).length, badges: says.filter((x) => x && !/hidden$/.test(x)).length }
    })
    const roll = await words()
    expect([/^Your moves ?· ?Shown/.test(roll.title), roll.press], `premise: the roll's own title and switch ("${roll.title}")`).toEqual([true, true])
    await openMaster(page, false)
    await openCloze(page, "Mount|Bottom", false)
    await j.advance(600)
    let m = await map()
    expect(m.hidden, "premise: six hidden moves").toBe(6)
    expect([m.down, m.cardNames], "the hand is face down, whole").toEqual([m.hand, 0])
    expect([m.named, m.boxes, m.marks], "the frame drew no name (a card's label or the map's names) and no gold mark on a hidden move").toEqual([0, 0, 0])
    // the map says what it is doing: words in the switch's place, nothing to press, and no card offers a reveal a hover
    // cannot give (nor does one card wear a badge the others do not)
    let w = await words()
    expect(/^Your moves ?· ?face down while you answer/.test(w.title), `the hand's title says what the map is doing ("${w.title}")`).toBe(true)
    expect([w.press, w.label], "it is words, not a switch to press").toEqual([false, "Moves face down while you answer"])
    expect([w.reveal, w.badges], "no face-down card says a hover reveals it, and none wears a badge").toEqual([0, 0])
    // a pointer on a hidden move's orb: no label
    const orb = await page.evaluate(() => {
      const a = (window as W).__neural, c = a._session.cz.get(a._session.czOpen), i = c.rows.find((r: W) => r.ask).idx, n = a.nodes[i], sc = a.W / a.cam.vw
      const r = a.canvasRef.current.getBoundingClientRect()
      return { x: r.left + (n.x - a.cam.cx) * sc + a.W / 2, y: r.top + (a._LY(n) - a.cam.cy) * sc + a.H / 2, w: innerWidth, h: innerHeight }
    })
    if (orb.x > 380 && orb.x < orb.w && orb.y > 0 && orb.y < orb.h) { await page.mouse.move(orb.x, orb.y); await j.advance(400); expect((await map()).hover, "no hover label on a hidden move").toBe(false) }
    // a look does not turn a card up
    const card = await page.evaluate(() => { const c = (window as W).__neural._optionCards[0].card.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 } })
    await page.mouse.move(card.x, card.y); await j.advance(400)
    m = await map()
    expect([m.down, m.named], "a pointer on a card turns nothing up and names nothing").toEqual([m.hand, 0])
    // A HIDDEN MOVE UNDER THE POINTER (L2b S4, ruling (a); since v1.400.0 its blurred answer, #50, where the bar was): the map
    // lights WHERE its move lives, the place and that one orb standing clear, and singles it out no further: no name, no gold,
    // no hover label, no line, the hand still face down
    const bar = await page.evaluate(() => {
      const el = document.querySelector('[data-cz-row="ask"][data-hid]') as HTMLElement, b = (el.querySelector(".tw") as HTMLElement).getBoundingClientRect(), x = b.left + Math.min(30, b.width / 2), y = b.top + b.height / 2
      return { x, y, i: [...document.querySelectorAll("[data-cz-row]")].indexOf(el), on: el.contains(document.elementFromPoint(x, y)) }
    })
    expect(bar.on, "premise: the point is on the hidden answer").toBe(true)
    await page.mouse.move(bar.x, bar.y); await j.advance(400)
    m = await map()
    const lit = await page.evaluate((i) => {
      const a = (window as W).__neural, L = a._lastLight, c = a._session.cz.get(a._session.czOpen)
      return { move: c.rows[i].idx, L: L ? { k: L.k, moves: L.holes.filter((h: W) => !h.place).map((h: W) => h.i).concat(L.marks.map((x: W) => x.i)), gold: L.marks.filter((x: W) => x.gold).length, way: L.way } : null }
    }, bar.i)
    expect(lit.L && [lit.L.k, lit.L.moves], "a hidden move lights where it lives: that one orb").toEqual([1, [lit.move]])
    expect([lit.L!.gold, lit.L!.way], "no gold on it, no line").toEqual([0, null])
    expect([m.down, m.named, m.boxes, m.marks, m.hover], "and still no name, no gold mark, no hover label, the hand face down").toEqual([m.hand, 0, 0, 0, false])
    await page.mouse.move(200, 400)
    // after Show the map is as it is today
    await press(page, "[data-master-bar] [data-cz-show]", "Show", false, false)
    await j.advance(600)
    m = await map()
    expect(m.down, "after Show the hand is face up again").toBe(0)
    w = await words()
    expect([w.sw, w.press, w.label], "after Show the roll's own words and switch are back").toEqual([roll.sw, true, roll.label])
    await page.waitForTimeout(450)   // H1: a deliberate flip, 450 ms after the last
    await press(page, "[data-master-bar] [data-cz-hide]", "Hide", false, false)
    await j.advance(400)
    expect((await map()).down, "Hide turns it down again").toBe(m.hand)
    await masterListSeam(page)
    await j.advance(400)
    expect(await page.evaluate(() => ((window as W).__neural._optionCards || []).filter((x: W) => x.card.hasAttribute("data-hide")).length), "the place left: the hand is as it was").toBe(0)
    w = await words()
    expect([w.sw, w.press, w.label], "and the roll's own words and switch are back when the place is closed").toEqual([roll.sw, true, roll.label])
  })

  // L2-R2 (the reader's re-read of PR #438, its one fix; ruling 6): A PLAYER WHOSE OWN SETTING HIDES THEIR MOVES. Every
  // card of theirs is down already, and what a down card says about a look was written only when a card was TURNED
  // down: so the suggested card kept "Hover to reveal" through a hidden cloze, where a hover reveals nothing (4 of 4
  // readings). And the mirror: a card that took the cloze's mark kept it after Show, where a hover does reveal.
  test("…for a player whose own setting hides their moves: no card offers a reveal during the hidden cloze, and the offer is back after Show and after the place closes", async ({ page }) => {
    const { j } = await setup(page, { at: "Mount|Bottom", hide: true })
    for (let i = 0; i < 16; i++) { await j.advance(1000); if (await page.evaluate(() => ((window as W).__neural.optionIdxs || []).length > 0)) break }
    await j.advance(2500)
    const hand = () => page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-choice-group="you"] .ng-choice-card')] as HTMLElement[]
      // (what the badge says, read from its own rule: since v1.400.0 the owner's lab #48 puts the whole option row away while a
      // card is open, so its visibility no longer tells the cloze's hiding (data-hide=cz, which says nothing) from that)
      const says = (c: HTMLElement) => { const b = c.querySelector(".ng-choice-badge"); return b && (c.getAttribute("data-hide") !== "cz" || getComputedStyle(b).visibility !== "hidden") ? getComputedStyle(b, "::after").content : "" }
      return { n: cards.length, down: cards.filter((c) => c.hasAttribute("data-hide") && !c.hasAttribute("data-revealed")).length, up: cards.filter((c) => c.hasAttribute("data-revealed")).length,
        how: [...new Set(cards.map((c) => c.getAttribute("data-hide")))].sort().join(","), offers: cards.filter((c) => c.hasAttribute("data-hide") && !c.hasAttribute("data-revealed") && /reveal/i.test(says(c))).length,
        away: !!cards[0] && getComputedStyle(cards[0]).visibility === "hidden" }
    })
    const first = () => page.evaluate(() => { const c = document.querySelector('[data-choice-group="you"] .ng-choice-card')!.getBoundingClientRect(); return { x: c.left + c.width / 2, y: c.top + c.height / 2 } })
    const hover = async () => { const c = await first(); await page.mouse.move(c.x, c.y); await j.advance(300); const h = await hand(); await page.mouse.move(200, 400); await j.advance(300); return h }
    let h = await hand()
    expect(h.n, "premise: the roll stands at Mount, bottom, its hand dealt").toBeGreaterThanOrEqual(6)
    expect([h.down, h.how], "premise: this player's own setting holds every card down").toEqual([h.n, "badge"])
    // (the "Suggested" badge lands with the hand's win chances, a few seconds after the deal: hidden-moves.spec.ts waits the same way)
    await expect.poll(async () => (await hand()).offers, { timeout: 30_000, message: "premise: a down card offers its reveal (the suggested one says \"Hover to reveal\")" }).toBeGreaterThan(0)
    await handShown(page, "premise: Mount, bottom")   // the badge comes with the cards, and the cards while the row is still held hidden (v1.429.0)
    expect((await hover()).up, "premise: a hover turns a card up").toBe(1)
    // one card turned up by the keyboard stays up (no pointer leaves it): the state a hidden cloze must not leave on screen
    await page.locator('[data-choice-group="you"] .ng-choice-card [data-choice-execute]').first().focus()
    await barTakes(page); await page.keyboard.press("Enter")
    await j.advance(300)
    expect((await hand()).up, "premise: a card turned up by the keyboard stays up").toBe(1)
    await openMaster(page, false)
    await openCloze(page, "Mount|Bottom", false)
    await j.advance(600)
    h = await hand()
    expect(h.up, "a card turned up before the cloze opened is face down again").toBe(0)
    expect(h.down, "the hand is face down, whole").toBe(h.n)
    expect([h.offers, h.how], "no card says a hover reveals it while the cloze is hidden").toEqual([0, "cz"])
    expect((await hover()).up, "and a hover reveals nothing").toBe(0)
    // after Show the hand is this player's own again: still down (their setting), and the offer and the reveal are back
    await press(page, "[data-master-bar] [data-cz-show]", "Show", false, false)
    await j.advance(600)
    h = await hand()
    expect([h.down, h.how], "after Show the cards are still down: the player's own setting").toEqual([h.n, "badge"])
    expect(h.offers, "after Show the badge is back on a card that is still down").toBeGreaterThan(0)
    // (a hover after Show, RETIRED v1.400.0: the owner's lab #48 puts the hand away while a card is open; the place closed, below, hovers)
    expect(h.away, "the hand is put away while the card is open (#48)").toBe(true)
    // Hide: held down by the cloze again; then the place closed: the player's own hand
    await page.waitForTimeout(450)   // H1: a deliberate flip, 450 ms after the last
    await press(page, "[data-master-bar] [data-cz-hide]", "Hide", false, false)
    await j.advance(400)
    h = await hand()
    expect([h.offers, h.how], "Hide: no offer again").toEqual([0, "cz"])
    await masterListSeam(page)
    await j.advance(400)
    h = await hand()
    expect([h.down, h.how, h.offers > 0], "the place closed: the cards down by the player's setting, the offer back").toEqual([h.n, "badge", true])
    expect((await hover()).up, "and a hover reveals").toBe(1)
    // (this page's hand is the reader's: since v1.400.0 its article stays away after the card, the owner's lab #48, and its game does not)
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".ng-reader")!).visibility), "the article stays away after the card (#48)").toBe("hidden")
  })
})
