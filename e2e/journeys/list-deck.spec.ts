import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * A LIST IS A DECK (LISTDECK1, v1.383.0). The owner, 7 Dec 2026: "any list can be turned into a deck for training. That can be
 * your game plan and you can train specifically those cards and techniques", "is it even necessary if we have lists that we can
 * flashcard study (make that pls!)" and "and also the normal flashcard review method!".
 *   · "Practice this list" leads a saved list's ⋮ menu ([data-list-menu-item="practice"]), shown and not choosable when the
 *     list has nothing to ask; an open list carries a clear button ([data-list-practice]); the row says how many of its cards
 *     are due ([data-list-due]).
 *   · The session asks Practice's way over the list only: what is due first, then, once nothing in it is due, its new cards
 *     in the list's order (it goes on by itself); a learned card that is not due is not asked, and with nothing to ask the
 *     empty state says when the next is due and offers every card anyway ([data-list-deck-all], the old drill).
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
  test("a saved list studied as a deck: its menu leads with Practice this list; the session asks what is due first, then the list's new cards, in its order; each answer counts everywhere", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await j.land("Mount Top")
    await page.evaluate(() => (window as W).__neural.set("mcMode", "classic"))
    // two Armbar cards and one Upa Escape card came due yesterday; two Americana cards are learned, due in 12 days
    const L = await seed(page, "Tuesday class: mount", NAMES, { "Armbar from Mount": [2, -1, 8], "Upa Escape": [1, -1, 4], "Americana from Mount": [2, 12, 18] })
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
    await j.clickByMouse(`${menu} [data-list-menu-item="practice"]`, "Practice this list")
    await expect(page.locator(menu), "a choice closes the menu").toHaveCount(0)

    // the session asks what is due first: Armbar's two cards (the bigger debt of the same day), then Upa Escape's
    await expect.poll(() => session(page).then((s) => s && s.phase), { timeout: 20_000 }).toBe("due")
    let s = await session(page)
    expect(s, "the session asks what is due first").toMatchObject({ list: L.id, keys: [armbar, upa], open: armbar, kind: "due" })
    expect(s!.sub, "it says what follows").toMatch(/^3 cards due · then \d+ new cards$/)

    const answered: { key: string; qh: string }[] = []
    for (let i = 0; i < 3; i++) answered.push(await answer(page, false))
    expect(answered.map((a) => a.key), "the due cards, in the session's order").toEqual([armbar, armbar, upa])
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

    // each answer counts everywhere: under the card's usual key, answered today, the day's due count down by three
    const after = await page.evaluate((answered) => {
      const a = (window as W).__neural, today = a._epochDay()
      return { rows: answered.map(({ key, qh }: W) => a.srs[key][qh][2] === today && a.srs[key][qh][0] > today), due: a.dueCount() }
    }, answered)
    expect(after.rows, "each grade is written under the card's own key, answered today, due later").toEqual([true, true, true])
    expect(after.due, "Master the game's due count fell by the three answered").toBe(before - 3)
    await page.evaluate(() => (window as W).__neural.openPane("explore"))
    await page.locator(row).scrollIntoViewIfNeeded()
    await expect(page.locator(`${row} [data-list-due]`), "and the row's due figure is gone").toHaveCount(0)
  })
})

test.describe("touch 390x631", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 631 } })
  test("the open list's button, a list with nothing due and nothing new, every card anyway, and an empty list (touch)", async ({ page }) => {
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
