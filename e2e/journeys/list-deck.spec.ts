import { test, expect, type Page } from "@playwright/test"
import { barTakes, journey } from "../dsl"

/**
 * A LIST IS A DECK (LISTDECK1, v1.383.0). The owner, 7 Dec 2026: "any list can be turned into a deck for training. That can be
 * your game plan and you can train specifically those cards and techniques", "is it even necessary if we have lists that we can
 * flashcard study (make that pls!)" and "and also the normal flashcard review method!".
 *   · "Practice this list" leads a saved list's ⋮ menu ([data-list-menu-item="practice"]), shown and not choosable when the
 *     list has nothing to ask; an open list carries a clear button ([data-list-practice]); the row says how many of its cards
 *     are due ([data-list-due]).
 *   · The session asks Practice's way over the list only: what is due first, OLDEST first, then, once nothing in it is due,
 *     its new cards in the list's order (it goes on by itself); a learned card that is not due is not asked, and with nothing
 *     to ask the empty state says when the next is due. EVERY state offers every card anyway ([data-list-deck-all], the old
 *     drill; the orchestrator's ruling on the reader of PR #516, M1), and that drill asks every card even of a list whose
 *     lesson credit is full, as a real player's is (H1).
 *   · The row's due figure is the session's own due count (L2); a no-gi player's list never deals a gi-only technique (L7b);
 *     a press before the deck manifest lands opens and deals once it is in (L1); past midnight the session keeps counting
 *     (L4); an own list's practice has its own analytics event, the share funnel's stays a received class's (M2).
 *   · A card answered in a list is answered everywhere: the grade lands under the card's usual key, the day's due count
 *     falls by what was answered, and the row's due figure goes.
 * Every press is a player's: the mouse at 1440 (`clickByMouse`), a touch tap at a measured centre at 390x631. The list and
 * its schedule rows are SEEDED through the app's own model (setup only); answers are real presses ("Reveal", "Got it").
 * The order itself is pinned pure by tests/list_deck.test.mjs.
 *
 * Mutants (run 7 Dec 2026), each on a real rebuild (`npm run dev:neural:app`: a bare build.mjs refuses an edited app.src.jsx,
 * whose hash the model manifest pins, and then the spec runs on the OLD bundle — the first round's LDJ-1 and LDJ-3 "results"
 * were exactly that), red here; the clean build green after, app.src.jsx byte-identical:
 *   LDJ-1 the menu without "Practice this list"                              → "its menu leads with Practice this list" (both tests)
 *   LDJ-2 new cards dealt before the due ones (ngListDeckReview, new first)  → "the session asks what is due first"
 *   LDJ-3 no step from the due cards to the new ones (renderSession's hop)   → "…then the list's new cards, in its order"
 *   LDJ-4 (in lists-menu.spec.ts) the five-row menu left by its anchor over the hand at 390x631 → "the menu covers no card"
 * Added for the reader of PR #516, run the same way:
 *   LDJ-5 `rsAllowsIdx` dropped from `_listKeys`                             → "a no-gi player's list never deals a gi-only technique"
 *   LDJ-6 the every-card drill's done rule back to lesson credit (`lessonDone`) → "…every card anyway, though its lesson credit is full"
 *   LDJ-7 `_listKeys` strict before the manifest (no deck table, no keys)    → "a press before the deck manifest lands"
 *   LDJ-8 the day checks dropped (renderSession's and _gameplanProgress's)   → "past midnight the session keeps counting"
 *   LDJ-9 "Go through every card" only in the empty state                    → "every card anyway, in every state"
 *   LDJ-10 an own list's practice tracked as the share funnel's event        → "its own event, never the share funnel's"
 *   LDJ-11 (in play-from-row.spec.ts) the open list's button on the row's own line → "never on the row's own line"
 * Added for the reader's re-check (N1), run the same way:
 *   LDJ-12 `_listsCatchUp` redraws Explore again (`renderExplorer()`, its first body) → "…the figures land in place"
 *   NOT PINNED HERE: the app passing its live test into the list's due rows (`live: this._listLive()`, re-check N2). The
 *   module drops a row the test calls retired (tests/list_deck.test.mjs, LD-9); a journey would have to fake the rating's
 *   live set or a retired grade, so a mutant dropping `live:` at the app's two call sites survives these journeys.
 *   The H1 proof itself: the touch test with lesson credit seeded, run on the PR's head before the fix (d3fbbc54b), red.
 */

type W = any
const NAMES = ["Americana from Mount", "Armbar from Mount", "Cross Collar Choke from Mount", "Upa Escape"]

/** A saved list of `names` and, per name, schedule rows for its first cards: { name: [count, dueIn, lastAgo] }. */
const seed = (page: Page, listName: string, names: string[], rows: Record<string, [number, number, number]>) =>
  page.evaluate(async ({ listName, names, rows }) => {
    const a = (window as W).__neural
    const id = a.newList(listName)
    const picks = names.map((t: string) => a.nodes.find((n: W) => n.t === t))
    if (picks.some((n: W) => !n)) return { id, missing: names.filter((_: string, i: number) => !picks[i]), keys: [], qs: {} }
    for (const n of picks) a.addToList(n.id, id)
    a._listExpand().clear()
    const today = a._epochDay(), qs: Record<string, string[]> = {}
    for (const [t, [n, dueIn, lastAgo]] of Object.entries(rows) as [string, [number, number, number]][]) {
      const k = a.deckKeyFor(picks[names.indexOf(t)]).key
      await a.hydrateDeck(k)
      const cards = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, n)
      a.srs[k] = a.srs[k] || {}
      qs[k] = cards.map((c: W) => a.cardKey(c))
      for (const q of qs[k]) a.srs[k][q] = [today + dueIn, 7, today - lastAgo]
    }
    return { id, missing: [], keys: picks.map((n: W) => a.deckKeyFor(n).key), qs }
  }, { listName, names, rows })

/** A press at the control's measured centre, after checking the point is the control's own (CLAUDE.md §6.1, §6.3). */
async function press(page: Page, selector: string, what: string, touch: boolean) {
  await barTakes(page)
  for (let i = 0; ; i++) {
    try { await page.locator(selector).first().scrollIntoViewIfNeeded({ timeout: 3_000 }); break }
    catch (e) { if (i >= 4) throw e; await page.waitForTimeout(250) }
  }
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0, h: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y, h: r.height }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
  return at
}

/** Every `track` call from here on, as [event, props] (the app's own analytics seam, wrapped; it still sends). */
const trackFrom = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, t = a.track.bind(a); (window as W).__tracked = []
  a.track = (e: string, p: unknown) => { (window as W).__tracked.push([e, p]); return t(e, p) }
})
const tracked = (page: Page) => page.evaluate(() => (window as W).__tracked as [string, W][])

const session = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session
  const open = document.querySelector('[data-session-row][aria-expanded="true"]')
  return s ? { list: s.deckList || null, keys: s.keys.slice(), phase: s.review ? s.review.phase : null, sub: s.sub || null,
    open: open ? open.getAttribute("data-session-row") : null, kind: open ? open.getAttribute("data-practice-kind") : null } : null
})

async function openPane(page: Page, touch: boolean) {
  await press(page, ".ng-logo", "the drawer", touch)
  await page.evaluate(() => (window as W).__neural._ensureSystems())
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural.systems), { timeout: 20_000 }).toBe(true)
  await page.waitForTimeout(80)
}

/** Answer the open card as a player does in front-and-back mode: Reveal, then Got it. Returns the card answered. */
async function answer(page: Page, touch: boolean) {
  const open = '[data-session-row][aria-expanded="true"] + div'
  // a technique just finished walks on to the next after a beat (`_sessionGraded`): wait for an open row still owing
  await expect(page.locator('[data-session-row][aria-expanded="true"]:not([data-session-done])')).toHaveCount(1, { timeout: 20_000 })
  await expect(page.locator(open + " [data-mini-reveal]")).toBeVisible({ timeout: 20_000 })
  const card = await page.evaluate(() => {
    const a = (window as W).__neural, key = document.querySelector('[data-session-row][aria-expanded="true"]')!.getAttribute("data-session-row")
    const st = a._deckState[key], s = a._session, planned = s.review && s.review.rows.find((r: W) => r.key === key)
    const cards = (a._cardsOf(a.flashcards.decks[key]) || []).filter((c: W) => !planned || planned.questions.includes(a.cardKey(c)))
    return { key, qh: a.cardKey(cards[st.idx]) }
  })
  await press(page, open + " [data-mini-reveal]", "Reveal", touch)
  await press(page, open + " [data-mini-got]", "Got it", touch)
  return card
}

test.describe("1440 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a saved list studied as a deck: its menu leads with Practice this list; the session asks what is due first, oldest first, then the list's new cards, in its order; every card anyway, in every state; each answer counts everywhere", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    // two Armbar cards came due yesterday and one Upa Escape card three days ago; two Americana cards are learned, due in 12
    // days. Oldest first is Upa Escape, last in the list, with the smaller debt: neither the list's order nor size puts it first
    const L = await seed(page, "Tuesday class: mount", NAMES, { "Armbar from Mount": [2, -1, 8], "Upa Escape": [1, -3, 6], "Americana from Mount": [2, 12, 18] })
    expect(L.missing, "premise: the four techniques are on the wire").toEqual([])
    const [americana, armbar, choke, upa] = L.keys
    const before = await page.evaluate(() => (window as W).__neural.dueCount())
    await openPane(page, false)

    const row = `[data-list-row="${L.id}"]`
    await page.locator(row).scrollIntoViewIfNeeded()
    await expect(page.locator(`${row} [data-list-due]`), "the row says how many of its cards are due").toHaveText("3 due")

    // its menu leads with Practice this list
    await j.clickByMouse(`[data-list-menu="${L.id}"]`, "⋮")
    const menu = `[data-list-menu-open="${L.id}"]`
    await expect(page.locator(menu)).toBeVisible()
    expect(await page.locator(`${menu} [data-list-menu-item]`).allTextContents(), "its menu leads with Practice this list").toEqual(["Practice this list", "Rename", "Duplicate", "Share link", "Delete"])
    await trackFrom(page)
    await j.clickByMouse(`${menu} [data-list-menu-item="practice"]`, "Practice this list")
    await expect(page.locator(menu), "a choice closes the menu").toHaveCount(0)
    const events = (await tracked(page)).filter(([e]) => /list_drill|list_practice/.test(e))
    expect(events, "its own event, never the share funnel's").toEqual([["neural_list_practice_opened", { techniques: 4 }]])

    // the session asks what is due first, oldest first: Upa Escape's card (three days overdue), then Armbar's two
    await expect.poll(() => session(page).then((s) => s && s.phase), { timeout: 20_000 }).toBe("due")
    let s = await session(page)
    expect(s, "the session asks what is due first, oldest first").toMatchObject({ list: L.id, keys: [upa, armbar], open: upa, kind: "due" })
    expect(s!.sub, "it says what follows").toMatch(/^3 cards due · then \d+ new cards$/)
    await expect(page.locator("[data-list-deck-all]"), "every card anyway, in every state: while cards are due").toHaveCount(1)

    const answered: { key: string; qh: string }[] = []
    for (let i = 0; i < 3; i++) answered.push(await answer(page, false))
    expect(answered.map((a) => a.key), "the due cards, in the session's order").toEqual([upa, armbar, armbar])
    expect(answered.map((a) => a.qh).sort(), "exactly the cards that were due").toEqual([...L.qs[armbar], ...L.qs[upa]].sort())

    // …then the list's new cards, in its order (it goes on by itself)
    await expect.poll(() => session(page).then((x) => x && x.phase), { message: "…then the list's new cards, in its order", timeout: 10_000 }).toBe("new")
    s = await session(page)
    expect(s!.keys, "every technique with a card never answered, in the list's order").toEqual([americana, armbar, choke, upa])
    expect(s!.kind).toBe("new")
    const fresh = await page.evaluate(({ americana, learned }) => {
      const a = (window as W).__neural, row = a._session.review.rows.find((r: W) => r.key === americana)
      return { learnedAsked: learned.filter((q: string) => row.questions.includes(q)).length, n: row.questions.length }
    }, { americana, learned: L.qs[americana] })
    expect(fresh.learnedAsked, "a learned card that is not due is not asked").toBe(0)
    expect(fresh.n).toBeGreaterThan(0)
    await expect(page.locator("[data-list-deck-all]"), "every card anyway, in every state: on the new cards").toHaveCount(1)

    // each answer counts everywhere: under the card's usual key, answered today, the day's due count down by three
    const after = await page.evaluate((answered) => {
      const a = (window as W).__neural, today = a._epochDay()
      return { rows: answered.map(({ key, qh }: W) => a.srs[key][qh][2] === today && a.srs[key][qh][0] > today), due: a.dueCount() }
    }, answered)
    expect(after.rows, "each grade is written under the card's own key, answered today, due later").toEqual([true, true, true])
    expect(after.due, "Master the game's due count fell by the three answered").toBe(before - 3)

    // every card anyway, whatever is due: the whole list, Americana's learned cards included
    await page.locator("[data-list-deck-all]").scrollIntoViewIfNeeded()
    await barTakes(page)   // (the list drew itself again under the last "Got it": it takes no press for the bar's own 400 ms, v1.416.3)
    await j.clickByMouse("[data-list-deck-all]", "Go through every card")
    await expect.poll(() => session(page).then((x) => x && x.keys.join()), { timeout: 10_000 }).toBe(L.keys.join())
    expect(await page.evaluate(() => { const s = (window as W).__neural._session; return [s.review, s.drillAll] }), "every card, no obligation").toEqual([null, true])
    await page.evaluate(() => (window as W).__neural.openPane("explore"))
    await page.locator(row).scrollIntoViewIfNeeded()
    await expect(page.locator(`${row} [data-list-due]`), "and the row's due figure is gone").toHaveCount(0)
  })

  test("a press before the deck manifest lands opens at once and deals the list once the cards are in", async ({ page }) => {
    // the window a share link's recipient presses in (the reader of PR #516, L1): the manifest is held back, the list made
    const j = journey(page)
    await j.boot("/", { payloads: { "flashcards/_index.json": { never: true } } })
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))   // front and back: Reveal, then Got it
    const L = await page.evaluate((names) => {
      const a = (window as W).__neural, id = a.newList("Before the cards"), keys: string[] = []
      for (const t of names) { const n = a.nodes.find((x: W) => x.t === t); a.addToList(n.id, id); keys.push(a.deckKeyFor(n).key) }
      a._listExpand().clear()
      return { id, keys, manifest: !!(a.flashcards && a.flashcards.decks) }
    }, ["Armbar from Mount", "Upa Escape"])
    expect(L.manifest, "premise: the deck manifest has not landed").toBe(false)
    await openPane(page, false)
    await page.locator(`[data-list-row="${L.id}"]`).scrollIntoViewIfNeeded()
    await j.clickByMouse(`[data-list-menu="${L.id}"]`, "⋮")
    const item = `[data-list-menu-open="${L.id}"] [data-list-menu-item="practice"]`
    await expect(page.locator(item), "a press before the deck manifest lands: Practice this list can be chosen").toBeEnabled()
    await j.clickByMouse(item, "Practice this list")
    await expect(page.locator("[data-session-empty]"), "it opens at once, loading").toHaveText("Loading cards…")
    j.releasePayload("flashcards/_index.json")
    await expect.poll(() => session(page).then((s) => s && s.phase), { message: "…and deals the list once the cards are in", timeout: 20_000 }).toBe("new")
    expect((await session(page))!.keys, "every technique's new cards, in the list's order").toEqual(L.keys)
    await answer(page, false)
  })

  test("the lists' due figures land in place when the study runtime does: a rename being typed keeps its field, text and caret, and the list keeps its scroll", async ({ page }) => {
    // the reader's re-check, N1: the runtime is fetched when the drawer opens and lands later (seconds on a slow phone). The
    // rows drawn before it have no due figure; when it lands, the figures must be PAINTED, never Explore redrawn under a hand
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    let release!: () => void, asked = 0
    const gate = new Promise<void>((r) => { release = r })
    await page.route("**/app/gameplan.js*", async (route) => { asked++; await gate; await route.continue() })   // after boot's routes: it wins
    try {
      const L = await seed(page, "Due when it lands", ["Armbar from Mount"], { "Armbar from Mount": [1, -1, 5] })
      const R = await seed(page, "Being renamed", ["Upa Escape"], {})
      expect(await page.evaluate(() => !!(window as W).__neural._gameplanRuntime), "premise: no study runtime yet").toBe(false)
      await openPane(page, false)
      await expect.poll(() => asked, { message: "premise: the drawer's opening asked for the runtime, and it is held" }).toBeGreaterThan(0)
      const row = `[data-list-row="${L.id}"]`
      await page.locator(`[data-list-row="${R.id}"]`).scrollIntoViewIfNeeded()
      await expect(page.locator(`${row} [data-list-due]`), "premise: no figure before the runtime").toHaveCount(0)

      // a rename being typed: ⋮ → Rename, a new name typed over the old, the caret moved back two letters
      await j.clickByMouse(`[data-list-menu="${R.id}"]`, "⋮")
      await j.clickByMouse(`[data-list-menu-open="${R.id}"] [data-list-menu-item="rename"]`, "Rename")
      const inp = `[data-list-rename="${R.id}"]`
      await expect(page.locator(inp)).toBeFocused()
      await page.keyboard.type("Tuesday")
      await barTakes(page); await page.keyboard.press("ArrowLeft")
      await barTakes(page); await page.keyboard.press("ArrowLeft")
      // the scroll and the two rows as they stand, marked, so a redraw (a new element) cannot pass as the same
      const before = await page.evaluate(({ row, inp }) => {
        const el = document.querySelector(row) as W, field = document.querySelector(inp) as W
        el.__n1 = 1; field.__n1 = 1
        let sc: W = el.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
        return { scroll: sc ? sc.scrollTop : null }
      }, { row, inp })

      release()
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural._gameplanRuntime), { message: "the runtime landed", timeout: 20_000 }).toBe(true)
      await expect(page.locator(`${row} [data-list-due]`), "the figure arrives with the runtime").toHaveText("1 due", { timeout: 10_000 })
      const after = await page.evaluate(({ row, inp }) => {
        const el = document.querySelector(row) as W, field = document.querySelector(inp) as W, f = document.activeElement as W
        let sc: W = el && el.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement
        return { sameRow: !!(el && el.__n1), sameField: !!(field && field.__n1), focused: f === field, value: field && field.value,
          caret: field ? [field.selectionStart, field.selectionEnd] : null, scroll: sc ? sc.scrollTop : null }
      }, { row, inp })
      expect([after.sameRow, after.sameField], "the figures land in place: the rows are the same elements, nothing redrawn").toEqual([true, true])
      expect({ focused: after.focused, value: after.value, caret: after.caret }, "a rename being typed keeps its field, text and caret").toEqual({ focused: true, value: "Tuesday", caret: [5, 5] })
      expect(after.scroll, "the list keeps its scroll").toBe(before.scroll)
      await barTakes(page); await page.keyboard.press("Enter")
      await expect(page.locator(`[data-list-name="${R.id}"]`), "…and the rename commits as typed").toHaveText("Tuesday")
    } finally { release() }
  })

  test("a no-gi player's list never deals a gi-only technique; past midnight the session keeps counting", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    // Cross Collar Choke from Mount is gi-only (a collar choke): due yesterday. Upa Escape's card came due two days ago
    const L = await seed(page, "No-gi Tuesday", ["Cross Collar Choke from Mount", "Upa Escape"], { "Cross Collar Choke from Mount": [1, -1, 5], "Upa Escape": [1, -2, 6] })
    const G = await seed(page, "Gi only", ["Cross Collar Choke from Mount"], {})
    expect([L.missing, G.missing], "premise: both techniques are on the wire").toEqual([[], []])
    const [choke, upa] = L.keys
    await page.evaluate(() => (window as W).__neural.setGiMode("nogi"))
    expect(await page.evaluate(({ choke, upa }) => {
      const a = (window as W).__neural, idx = (t: string) => a.nodes.findIndex((n: W) => n.t === t)
      return [a.rsAllowsIdx(idx("Cross Collar Choke from Mount")), a.rsAllowsIdx(idx("Upa Escape")), !!a.flashcards.decks[choke], !!a.flashcards.decks[upa]]
    }, { choke, upa }), "premise: in no-gi the choke is masked and Upa Escape is not; both have decks").toEqual([false, true, true, true])
    await openPane(page, false)

    await page.locator(`[data-list-row="${L.id}"]`).scrollIntoViewIfNeeded()
    await expect(page.locator(`[data-list-row="${L.id}"] [data-list-due]`), "a no-gi player's list never deals a gi-only technique: the figure counts Upa Escape only").toHaveText("1 due")
    await expect(page.locator(`[data-list-row="${G.id}"] [data-list-due]`), "a list of gi-only techniques owes nothing in no-gi").toHaveCount(0)
    await page.locator(`[data-list-row="${G.id}"]`).scrollIntoViewIfNeeded()
    await j.clickByMouse(`[data-list-menu="${G.id}"]`, "⋮ of the gi-only list")
    await expect(page.locator(`[data-list-menu-open="${G.id}"] [data-list-menu-item="practice"]`), "a no-gi player's list never deals a gi-only technique: nothing to practise").toBeDisabled()
    await page.keyboard.press("Escape")

    await page.locator(`[data-list-row="${L.id}"]`).scrollIntoViewIfNeeded()
    await j.clickByMouse(`[data-list-menu="${L.id}"]`, "⋮")
    await j.clickByMouse(`[data-list-menu-open="${L.id}"] [data-list-menu-item="practice"]`, "Practice this list")
    await expect.poll(() => session(page).then((s) => s && s.phase), { timeout: 20_000 }).toBe("due")
    const s = await page.evaluate(() => { const s = (window as W).__neural._session; return { keys: s.keys, all: s.all, day: s.review.day } })
    expect([s.keys, s.all], "a no-gi player's list never deals a gi-only technique").toEqual([[upa], [upa]])

    // past midnight the session keeps counting: the day turns while it is open, the card is answered on the new day, and the
    // session takes the list's obligation again for that day (the card answered is not asked again)
    await page.evaluate((d) => { (window as W).__neural._epochDay = () => d }, s.day + 1)
    const card = await answer(page, false)
    await expect.poll(() => page.evaluate(() => (window as W).__neural._session.review.day), { message: "past midnight the session keeps counting", timeout: 10_000 }).toBe(s.day + 1)
    expect(await page.evaluate((qh) => { const r = (window as W).__neural._session.review; return r.questions.includes(qh) }, card.qh), "the card answered on the new day is not asked again").toBe(false)
  })
})

test.describe("touch 390x631", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 631 } })
  test("the open list's button, a list with nothing due and nothing new, every card anyway, though its lesson credit is full, and an empty list (touch)", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    // every card of Upa Escape learned, the next due in 9 days
    const all = await page.evaluate(async () => {
      const a = (window as W).__neural, n = a.nodes.find((x: W) => x.t === "Upa Escape"), k = a.deckKeyFor(n).key
      await a.hydrateDeck(k); return a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).length
    })
    const L = await seed(page, "Escapes, all learned", ["Upa Escape"], { "Upa Escape": [all, 9, 5] })
    // …and, as a real player who learned them has, the deck's lesson credit (`prep`, one per right answer) full. Without it the
    // every-card drill passed while it opened on "Session complete" for every real player (the reader of PR #516, H1)
    expect(await page.evaluate((k) => {
      const a = (window as W).__neural; a.prep = a.prep || {}; a.prep[k] = Math.max(a.prep[k] || 0, a._deckGoal(k)); return a.lessonDone(k)
    }, L.keys[0]), "premise: the deck's lesson credit is full").toBe(true)
    const E = await page.evaluate(() => { const a = (window as W).__neural, id = a.newList("Empty for now"); a._listExpand().clear(); return id })
    await openPane(page, true)

    // the open list's one clear press: a thumb tall, nothing due so no figure
    await press(page, `[data-list-open="${L.id}"]`, "open the list", true)
    const go = `[data-list-practice="${L.id}"]`
    await expect(page.locator(go)).toHaveText("Practice this list")
    expect((await page.locator(go).boundingBox())!.height, "a thumb tall").toBeGreaterThanOrEqual(44)
    await expect(page.locator(`[data-list-row="${L.id}"] [data-list-due]`), "nothing due, no figure").toHaveCount(0)
    await press(page, go, "Practice this list", true)

    // nothing to ask: it says when the next card is due, and offers every card anyway
    await expect(page.locator("[data-session-empty]"), "it says when the next card is due").toHaveText("Nothing in this list is due. The next one is due in 9 days.", { timeout: 20_000 })
    await press(page, "[data-list-deck-all]", "Go through every card", true)
    await expect.poll(() => session(page).then((s) => s && s.keys.length)).toBe(1)
    expect((await session(page))!.phase, "the whole list, as the old drill dealt it").toBeNull()
    await expect(page.locator("[data-session-complete]"), "every card anyway, though its lesson credit is full: never Session complete").toHaveCount(0)
    const before = await page.evaluate((k) => JSON.stringify((window as W).__neural.srs[k]), L.keys[0])
    await answer(page, true)
    expect(await page.evaluate((k) => JSON.stringify((window as W).__neural.srs[k]), L.keys[0]), "a card answered anyway is a grade").not.toBe(before)

    // an empty list: Practice this list is shown and cannot be chosen, and its open body has no button
    await page.evaluate(() => (window as W).__neural.openPane("explore"))
    await press(page, `[data-list-menu="${E}"]`, "⋮ of the empty list", true)
    const item = `[data-list-menu-open="${E}"] [data-list-menu-item="practice"]`
    await expect(page.locator(item)).toHaveText("Practice this list")
    await expect(page.locator(item), "shown, not choosable").toBeDisabled()
    await page.keyboard.press("Escape")
    await press(page, `[data-list-open="${E}"]`, "open the empty list", true)
    await expect(page.locator(`[data-list-empty="${E}"]`)).toBeVisible()
    await expect(page.locator(`[data-list-practice="${E}"]`), "nothing to ask, no button").toHaveCount(0)
  })
})
