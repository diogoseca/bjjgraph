import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"
import { installNeuralAuthSDK, signInNeuralAuthSDK } from "../fixtures/neural-auth-sdk"

/**
 * A LIST IS A LIST (v1.437.2): it keeps techniques, lights them on the map and can be shared; it is not practised. Its cards
 * come in the daily practice like all others. From v1.383.0 until v1.437.1 a list's row said how many of its cards were due and
 * its menu, its open body and a class received by link each led to a practice of their own. This pins that none of them is there,
 * for a guest and for an account, with cards due in the list, learned, new, and with no technique in it, on a phone and on a computer:
 *   1. an own list: its row is its name and the number of its techniques, in the height it always had, also once the study runtime
 *      is in (the due figure landed late); its menu is Rename, Duplicate, Share link, Delete; open, it holds its techniques and
 *      nothing else; a press on the row lights it on the map and opens no session;
 *   2. a class received by link: Show on graph and Save, Save at the block's right edge, then its techniques and "Not for me";
 *   3. NOTHING STORED IS LOST: a card answered in a list's own practice before (the row it stored, read from v1.437.1 by pressing
 *      its button, Reveal and Got it) is asked by the daily practice on the day it falls due.
 * RED BEFORE (v1.437.1's build): every test of 1 and 2, both sizes; 3 is green on both, as it must be.
 * MUTANTS: tests/artifacts/neural_app_mutants.mjs, `list-only-*`.
 */
type W = any
const PROMISE = /practi[cs]e|drill|\bdue\b|every card/i
const NAMES = ["Americana from Mount", "Armbar from Mount", "Cross Collar Choke from Mount", "Upa Escape"]
const SIZES = [{ width: 390, height: 631, touch: true }, { width: 1440, height: 900, touch: false }]

/** three lists: cards due (two of one technique yesterday, one of another three days ago) beside new ones; all learned; empty */
const seed = (page: Page) => page.evaluate(async (names) => {
  const a = (window as W).__neural, today = a._epochDay(), at = (t: string) => a.nodes.find((n: W) => n.t === t)
  const rows = async (t: string, n: number, due: number, last: number) => {
    const k = a.deckKeyFor(at(t)).key; await a.hydrateDeck(k); a.srs[k] = a.srs[k] || {}
    for (const c of a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, n)) a.srs[k][a.cardKey(c)] = [today + due, 7, today - last]
  }
  const list = (name: string, ts: string[]) => { const id = a.newList(name); for (const t of ts) a.addToList(at(t).id, id); return id as string }
  await rows("Armbar from Mount", 2, -1, 8); await rows("Upa Escape", 1, -3, 6); await rows("Americana from Mount", 99, 12, 18)
  const L = { due: list("Tuesday class: mount", names), learned: list("Learned", ["Americana from Mount"]), empty: list("Empty for now", []) }
  a._listExpand().clear()
  return { ...L, dueCards: a.dueCount() as number }
}, NAMES)

/** what a player can read in a part of the page: its words, and what a pointer or a screen reader is told */
const said = (page: Page, sel: string) => page.evaluate((s) => [...document.querySelectorAll(s)].flatMap((r) => [r as HTMLElement, ...r.querySelectorAll<HTMLElement>("*")])
  .flatMap((e) => [[...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent!.trim()).join(" "), e.title || "", e.getAttribute("aria-label") || ""]).filter(Boolean), sel)

async function press(page: Page, sel: string, what: string, touch: boolean) {
  await page.locator(sel).first().scrollIntoViewIfNeeded()
  const at = await page.evaluate((s) => { const el = document.querySelector(s) as HTMLElement, r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, t = document.elementFromPoint(x, y); return { x, y, own: !!t && (t === el || el.contains(t)) } }, sel)
  expect(at.own, `${what}: the point under the press is its own`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y)
}
/** the drawer open, everything a late figure would wait for in: the study runtime, the deck manifest, the drawer's own files */
async function openDrawer(page: Page, touch: boolean) {
  await press(page, ".ng-logo", "the drawer", touch)
  await page.evaluate(() => (window as W).__neural._ensureSystems())
  await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!(a.deckShown && a.systems && a._gameplanRuntime && a.flashcards?.decks) }), { timeout: 30_000, message: "premise: the drawer and the runtime are in" }).toBe(true)
  await page.waitForTimeout(250)
}

for (const size of SIZES) test.describe(`${size.width}x${size.height}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch })

  for (const who of ["guest", "account"] as const) test(`1: an own list offers no practice and no due figure (${who})`, async ({ page }) => {
    const j = journey(page)
    if (who === "account") await installNeuralAuthSDK(page)
    await j.boot("/")
    await j.land("Mount Top")
    if (who === "account") await signInNeuralAuthSDK(page, "a-list-player", { email: "player@example.com", name: "Player" })
    const L = await seed(page)
    expect(L.dueCards, "premise: three cards of the list are due").toBe(3)
    await openDrawer(page, size.touch)

    for (const [id, name, n] of [[L.due, "Tuesday class: mount", 4], [L.learned, "Learned", 1], [L.empty, "Empty for now", 0]] as const) {
      const row = `[data-list-row="${id}"]`
      await page.locator(row).scrollIntoViewIfNeeded()
      expect((await page.locator(row).innerText()).split(/\s*\n\s*/).filter(Boolean), `${name}: the row is its name and how many techniques it holds`).toEqual([name, String(n)])
      expect(Math.round((await page.locator(row).boundingBox())!.height), `${name}: in the height it always had`).toBe(size.touch ? 44 : 38)

      await press(page, `[data-list-menu="${id}"]`, "⋮", size.touch)
      const menu = `[data-list-menu-open="${id}"]`
      await expect(page.locator(`${menu} [data-list-menu-item]`), `${name}: its menu`).toHaveText(["Rename", "Duplicate", "Share link", "Delete"])
      expect((await said(page, menu)).filter((t) => PROMISE.test(t)), `${name}: its menu promises no practice`).toEqual([])
      await page.keyboard.press("Escape")
      await expect(page.locator(menu)).toHaveCount(0)

      await press(page, `[data-list-open="${id}"]`, "the arrow", size.touch)
      const inside = await page.evaluate((id) => [...document.querySelector(`[data-list-items="${id}"]`)!.children].map((e) => ["data-list-itemrow", "data-list-empty"].find((k) => e.hasAttribute(k) || e.querySelector(`[${k}]`)) || "<" + e.tagName.toLowerCase() + "> " + e.textContent), id)
      expect(inside, `${name}: open, it holds its techniques and nothing else`).toEqual(n ? Array(n).fill("data-list-itemrow") : ["data-list-empty"])
      expect((await said(page, row)).filter((t) => PROMISE.test(t)), `${name}: nothing in it promises a practice or a due card`).toEqual([])
      await press(page, `[data-list-open="${id}"]`, "the arrow again", size.touch)
    }

    // the row's own press does what it did: the list lit on the map, no session
    await press(page, `[data-list-name="${L.due}"]`, "the list's name", size.touch)
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a._listFocusId, a._session] }), "a press on the row lights the list and opens no session").toEqual([L.due, null])
  })

  test("2: a class received by link: Show on graph and Save, no practice", async ({ page }) => {
    const j = journey(page), shell = readFileSync(resolve(__dirname, "../../source/public/l.html"))
    await j.boot("/")
    await j.land("Mount Top")
    const code = await page.evaluate((names) => { const a = (window as W).__neural, id = a.newList(); for (const t of names) a.addToList(a.nodes.find((n: W) => n.t === t).id, id); return a.listShareCode(id) as string }, NAMES)
    await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))   // the `/l/* /l.html 200` rewrite
    await j.boot(`/l/${code}`)
    await expect.poll(() => page.evaluate(() => (window as W).__neural._sharedIncoming?.ids.length), { timeout: 30_000 }).toBe(4)
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, '[data-share-open="class"]', "Class ▸", size.touch)
    const block = "[data-shared-list]"
    await expect(page.locator(block)).toBeVisible()
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._gameplanRuntime), { timeout: 30_000, message: "premise: the study runtime is in" }).toBe(true)
    await page.waitForTimeout(250)

    const at = await page.evaluate((s) => {
      const box = document.querySelector(s) as HTMLElement, save = box.querySelector("[data-shared-save]") as HTMLElement, acts = save.parentElement!, st = getComputedStyle(box), b = box.getBoundingClientRect(), v = save.getBoundingClientRect()
      return { acts: [...acts.children].map((e) => e.textContent), gap: Math.round(b.right - parseFloat(st.paddingRight) - parseFloat(st.borderRightWidth) - v.right), same: Math.abs((acts.firstElementChild as HTMLElement).getBoundingClientRect().top - v.top) < 2 }
    }, block)
    expect(at.acts.map((t) => t!.replace("◉ On graph", "Show on graph")), "its two actions").toEqual(["Show on graph", "Save"])
    expect([at.gap, at.same], "Save stands at the block's right edge, on the same line").toEqual([0, true])
    expect((await said(page, block)).filter((t) => PROMISE.test(t)), "nothing in it promises a practice").toEqual([])
    expect(await page.locator(`${block} [data-shared-item]`).count(), "its techniques").toBe(4)
  })
})

// ── what a list's own practice stored, asked by the daily practice ──────────────────────────────────────────────────────
// `[due day, interval, day answered]` under the card's own key in the deck's own row: read out of the browser's storage after a press
// on "Practice this list", Reveal and Got it in v1.437.1, on a card never seen before: [D + 1, 1, D] for an answer given on day D.
test("3: a card answered in a list's practice before is asked by the daily practice on its day", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/")
  const card = await page.evaluate(async () => {
    const a = (window as W).__neural, k = a.deckKeyFor(a.nodes.find((n: W) => n.t === "Upa Escape")).key; await a.hydrateDeck(k)
    const c = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q)[1]
    return { k, qh: a.cardKey(c) as string, q: c.q as string, day: a._epochDay() as number }
  })
  const stored = { format: "bjj-progress-owner-v1", owner: { kind: "guest" }, savedAt: 0,
    blob: { v: 2, settings: {}, settingsAt: {}, updatedAt: 100, srs: { [card.k]: { [card.qh]: [card.day, 1, card.day - 1] } } } }
  await j.boot("/", { preserveStorage: true, beforeNavigate: async () => { await page.addInitScript((s) => { if (!sessionStorage.getItem("__put")) { sessionStorage.setItem("__put", "1"); localStorage.setItem("bjj-neural-owner:guest:progress", s) } }, JSON.stringify(stored)) } })
  await j.land("Mount Top")
  expect(await page.evaluate(({ k, qh }) => (window as W).__neural.srs?.[k]?.[qh], card), "premise: the stored answer is read back").toEqual([card.day, 1, card.day - 1])
  await openDrawer(page, false)
  await press(page, '[data-explore-stats] [data-b="due"]', "Master the game", false)
  await j.startMaster()
  await expect.poll(() => page.evaluate(({ k, qh }) => { const p = (window as W).__neural._session?.plan; return !!p && p.due.some((r: W) => r.key === k && r.questions.includes(qh)) }, card), { timeout: 30_000, message: "the daily practice asks it today" }).toBe(true)
  await expect(page.locator("[data-mini-q]:visible"), "and it is the card on the page").toHaveText(card.q, { timeout: 20_000 })
})
