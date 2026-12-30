import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * METER1 (v1.338.0): the monthly allowance of new pages (neural/src/meter.src.js says what counts and why; the wall is the
 * deferred reader's, `meter`, `wallUp`, `unwall` and `giveBack` in neural/src/reader.src.js). Built OFF: `NG_METER.on` is false,
 * and `?meter=on` turns it on for one visit, which is how every journey here turns it on.
 *
 * THE CLAIMS:
 *  1. Off: the article is today's, nothing is written and the meter decides nothing, with or without a spent month stored.
 *  2. The 30th new page counts and says it is the last; the 31st is walled: its name, its opening paragraph, one panel, one
 *     action, no section and no index row; it is not counted. From the 21st new page the page says how many are left.
 *  3. The wall and the quiet line stand under the game, never over it.
 *  4. A re-open is free: a page of a site counted this month (its other half, or its hub) opens whole and writes nothing.
 *  5. Principles, Learning and Systems are never counted or walled.
 *  6. A mastered page (the app's `_answered`: its half's deck all at stage 3) is free past the wall, never walled even for a
 *     moment; a walled page whose half is mastered while it is shown counts its cards, then opens in place.
 *  7. A counted page whose questions get answered gives its credit back, at once and on every later read (ruling 2).
 *  8. A new month (or a clock set back) starts a fresh count; storage that cannot be read, cannot be written, or is damaged
 *     walls nothing, and the meter says so once in the console.
 *  9. Only a place the player CHOSE counts. A map tap counts and walls; a landing a move reached is free and whole, and free
 *     for the rest of the month (ruling 3): Back onto it, its other side and a reload show it whole, Forward onto the chosen
 *     page walls again. `countRollLandings` turns it over (both ways pinned).
 * 10. Keep playing on a wall a MAP TAP made leaves the landing's question on screen and answerable, by mouse and by touch (the
 *     review of PR #479, F1), and brings the game into view; its button is reachable where it sits at 390x631.
 * 11. Every route in: a search hit, an article link and a family page count by their own address; Practice never meets the
 *     meter.
 * 12. The count never joins the saved progress (the blob that syncs): no stored value but `bjj_meter` carries a counted page.
 * EVERY JOURNEY FAILS IF THE METER DID NOTHING (the review: an all-"whole" journey passes on a build with no meter): each one
 * asserts a positive count in the same state (`_meterStat`: decisions, pages counted, walls built, faults; or a page counted
 * in storage; or a control page walled).
 * HARNESS: the DSL serves `{}` dossiers (no film) and wipes storage on every boot unless `preserveStorage`; the reader fetches
 * the real built pages. The day is the app's own seam (`__NG_EPOCH_DAY__`, read by `_epochDay`), fixed at 15 Dec 2026.
 * Mutants: the foot.
 */

type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const KEY = "bjj_meter"
const DAY = Date.UTC(2026, 11, 15) / 864e5, MONTH = "2026-12"
const seeds = (n: number) => Array.from({ length: n }, (_, i) => "/Positions/Seed-" + i)
const fakes = (n: number, m = MONTH) => JSON.stringify({ m, p: seeds(n) })
const CONTROL = "/Positions/Back-Control"   // a page no journey counts: the control that walls in a spent month

const atDay = (page: Page) => page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY)
const month = async (page: Page) => JSON.parse((await stored(page)) || "null") as { m: string; p: string[]; f?: string[] } | null
const seed = (page: Page, value: string | null) => page.evaluate(([k, v]) => { if (v == null) localStorage.removeItem(k!); else localStorage.setItem(k!, v) }, [KEY, value])
/** The meter's own counters this page load: decisions made with it on, pages counted, walls built, free verdicts, faults. */
const stat = (page: Page) => page.evaluate(() => ({ decided: 0, counted: 0, walled: 0, free: 0, faults: 0, ...((window as W).__neural?._meterStat || {}) }))

/** What the reader shows: the meter's parts, the article's sections and index rows, and the page it holds. */
const shown = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, r = a._reader
  return {
    path: r?.path as string, ready: r?.root.dataset.readerReady, walls: (window as W).__meterWalls as number,
    wall: !!document.querySelector("[data-meter-wall]"), left: document.querySelector("[data-meter-left]")?.getAttribute("data-meter-left") ?? null,
    leftText: document.querySelector("[data-meter-left]")?.textContent ?? null,
    wallText: document.querySelector("[data-meter-wall]")?.textContent ?? null,
    cards: document.querySelector("[data-meter-cards]")?.getAttribute("data-meter-cards") ?? null,
    sections: r ? r.articleEl.querySelectorAll(".ng-section-card[data-section-type]").length : 0,
    // the index's ARTICLE rows: Moves and Questions are the game's own parts and stay
    rows: a._readerTocEl ? a._readerTocEl.querySelectorAll("[data-toc-section]:not([data-toc-type=hand]):not([data-toc-type=card])").length : 0,
  }
})

/** Arrive on `path` by its URL with the allowance on for the visit, keeping what storage holds, and wait for its article. */
async function arrive(page: Page, j: ReturnType<typeof journey>, path: string, on = true) {
  await j.boot(path + (on ? "?meter=on" : ""), { preserveStorage: true })
  await expect(page.locator(READY), `the article of ${path} renders`).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  return shown(page)
}
/** The positive control: in a spent month, a page nobody counted is walled. Proves the meter is live in the state just asserted. */
async function controlWalls(page: Page, j: ReturnType<typeof journey>, why: string) {
  const s = await arrive(page, j, CONTROL)
  expect(s.wall, `control (${why}): in the same state a new page is walled, so the meter was live`).toBe(true)
  expect((await stat(page)).walled, `control (${why}): the meter built that wall`).toBe(1)
}
/** Wait for the reader to show a page under `site` (any of its halves), rendered. */
const pageOf = (page: Page, j: ReturnType<typeof journey>, site: string, what: string) =>
  expect.poll(async () => { await j.advance(100); const s = await shown(page); return s.ready === "true" ? s.path?.replace(/\/(Top|Bottom|Attacker|Defender)$/, "") : null },
    { timeout: 30_000, message: what }).toBe(site)

// EVERY WALL EVER BUILT ON THE PAGE, not only the one standing at the end: a mastered page walled and then opened in place by
// the next knowledge publish (`unwall`) reads "not walled" at rest, and that is how M3 first survived on a hub page (it was
// caught only on the Defender page, by timing). `walls` counts every [data-meter-wall] the document ever received.
test.beforeEach(async ({ page }) => {
  await atDay(page)
  await page.addInitScript(() => {
    const w = window as W
    w.__meterWalls = 0
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if ((n as Element).matches?.("[data-meter-wall]") || (n as Element).querySelector?.("[data-meter-wall]")) w.__meterWalls++ })
      .observe(document, { childList: true, subtree: true })
  })
})

test("off: today's article, nothing written and nothing decided, with or without a spent month stored", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  for (const path of ["/Positions/Mount", "/Submissions/Americana", "/Transitions/100-percent-Sweep"]) {
    const s = await arrive(page, j, path, false)
    expect(s, `off: ${path} is whole, and no wall was ever built`).toMatchObject({ wall: false, left: null, walls: 0 })
    expect(s.sections, `off: ${path} has its sections`).toBeGreaterThan(2)
    expect(await stored(page), `off: ${path} writes nothing`).toBeNull()
    expect((await stat(page)).decided, `off: the meter decides nothing on ${path}`).toBe(0)
  }
  // THE FOOTPRINT, as a differential (the review: no storage or DOM diff): the same page, the same stored month, read with the
  // switch off and then on with the page already opened (so the meter decides it free): the article's DOM is the same once
  // render-numbered ids are set aside, and the set of stored keys differs by nothing (the meter writes nothing then).
  // THE ARTICLE IS READ IN ONE CANONICAL FORM: each element's attributes in name order, and `style`'s declarations in name order
  // (METER98, 16 Dec 2026). `innerHTML` writes attributes in the order they were first set, and that order is the history of
  // the layout passes, not the page. A tile laid out on the left by one pass and on the right by the next has `data-right`
  // removed and added again (reader.src.js's sortColumns pass toggles it), so it comes after `style`; a tile on the right from its first
  // pass keeps it before. Dev v1.402.0's push run (e2e-full, shard 4) differed in exactly that, on "Injury risks". The
  // elements, their order, every attribute's name and value, and the text are all still compared: each changed alone between
  // the two reads is red here (an attribute's value, one added, one removed, a text, two items swapped), and a reorder alone is green
  const footprint = () => page.evaluate(() => {
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
    const val = (a: Attr) => a.name === "style" ? a.value.split(";").map((d) => d.trim()).filter(Boolean).sort().join("; ") : a.value
    const canon = (n: Node): string => {
      if (n.nodeType === Node.TEXT_NODE) return esc((n as Text).data)
      if (n.nodeType === Node.COMMENT_NODE) return "<!--" + (n as Comment).data + "-->"
      if (n.nodeType !== Node.ELEMENT_NODE) return ""
      const e = n as Element, at = [...e.attributes].map((a) => a.name + '="' + esc(val(a)) + '"').sort()
      return "<" + e.localName + (at.length ? " " + at.join(" ") : "") + ">" + [...e.childNodes].map(canon).join("") + "</" + e.localName + ">"
    }
    return {
      article: [...(window as W).__neural._reader.articleEl.childNodes].map(canon).join("").replace(/reader-(section-)?\d+-/g, "reader-$1N-"),
      keys: Object.keys(localStorage).sort(),
    }
  })
  await seed(page, JSON.stringify({ m: MONTH, p: ["/Submissions/Americana"] }))
  await arrive(page, j, "/Submissions/Americana", false)
  const off = await footprint()
  expect((await stat(page)).decided, "off: nothing decided").toBe(0)
  await arrive(page, j, "/Submissions/Americana")
  expect(await stat(page), "on: the meter decided the opened page free").toMatchObject({ decided: 1, free: 1 })
  expect(await footprint(), "off and on-but-free: the same article, the same stored keys").toEqual(off)
  await seed(page, fakes(30))
  const s = await arrive(page, j, CONTROL, false)
  expect(s, "off: a spent month walls nothing").toMatchObject({ wall: false, left: null, walls: 0 })
  expect(await stored(page), "off: the stored month is untouched").toBe(fakes(30))
  expect((await stat(page)).decided, "off: nothing decided").toBe(0)
  await controlWalls(page, j, "the same spent month with the switch on for the visit")
})

test("the 30th new page counts and says it is the last; the 31st is walled and not counted", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(29))
  const last = await arrive(page, j, "/Positions/Mount")
  expect(last, "the 30th: whole, and it says so").toMatchObject({ wall: false, left: "0" })
  expect(last.leftText).toContain("Your last new page this month")
  expect((await month(page))!.p, "the 30th is counted, by its site").toEqual([...seeds(29), "/Positions/Mount"])
  expect((await stat(page)).counted, "the meter counted it").toBe(1)
  const before = await stored(page)
  const wall = await arrive(page, j, "/Submissions/Americana")
  expect(wall, "the 31st: walled, no section, no index row").toMatchObject({ wall: true, sections: 0, rows: 0, left: null })
  expect(wall.wallText).toContain("You've opened your 30 new pages for December.")
  expect(wall.wallText).toContain("New pages open again on 1 January.")
  expect(await page.locator("[data-meter-wall] .ng-meter-lead").count(), "the wall keeps the opening paragraph").toBe(1)
  expect(await page.locator("[data-meter-wall] [data-meter-action]").count(), "one action").toBe(1)
  await expect(page.locator("[data-meter-action]")).toHaveText("Keep playing")
  expect(await stored(page), "a walled page is not counted").toBe(before)
  expect((await stat(page)).walled, "the meter built the wall").toBe(1)
  // the replay and autocapture never record the count or the panel: the app's no-capture class (NG_NO_CAPTURE) is on both
  expect(await page.locator("[data-meter-wall] .ng-meter-panel.ph-no-capture").count(), "the wall's panel carries the no-capture class").toBe(1)
})

/** The boxes the meter's block (the wall, or the quiet line) must stand clear of: the question card, the hand and the film. */
const clearOfGame = (page: Page, sel = "[data-meter-wall]") => page.evaluate((sel) => {
  const a = (window as W).__neural, wall = document.querySelector(sel)?.getBoundingClientRect()
  const hits: string[] = []
  for (const [name, el] of [["card", a._landEl], ["hand", a.optionsRef.current], ["film", a._landFilmEl]] as const) {
    const b = (el as HTMLElement | null)?.getBoundingClientRect()
    if (!wall || !b || !b.width || !b.height || getComputedStyle(el as HTMLElement).visibility === "hidden") continue
    if (b.left < wall.right && b.right > wall.left && b.top < wall.bottom && b.bottom > wall.top) hits.push(name)
  }
  return { wall: !!wall, hits }
}, sel)

test("the wall and the quiet line stand under the game, never over it, at 1440 and at 390x631", async ({ page }) => {
  const j = journey(page)
  for (const [w, h] of [[1440, 900], [390, 631]]) {
    await page.setViewportSize({ width: w, height: h })
    await j.boot("/")
    await seed(page, fakes(20))
    expect((await arrive(page, j, "/Submissions/Americana")).left, "premise: the 21st new page says how many are left").toBe("9")
    expect(await page.locator("[data-meter-left].ph-no-capture").count(), "the count line carries the no-capture class").toBe(1)
    expect(await clearOfGame(page, "[data-meter-left]"), `the quiet line overlaps no part of the game at ${w}`).toEqual({ wall: true, hits: [] })
    await seed(page, fakes(30))
    await arrive(page, j, "/Submissions/Americana")
    expect(await clearOfGame(page), `the wall overlaps no part of the game at ${w}`).toEqual({ wall: true, hits: [] })
  }
})

test("a re-open is free: any page of a site counted this month opens whole and writes nothing", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  const m = JSON.stringify({ m: MONTH, p: [...seeds(29), "/Positions/Mount"] })
  await seed(page, m)
  for (const path of ["/Positions/Mount", "/Positions/Mount/Bottom", "/Positions/Mount/Top"]) {
    const s = await arrive(page, j, path)
    expect(s, `${path}: whole, and no wall was ever built`).toMatchObject({ wall: false, left: null, walls: 0 })
    expect(s.sections, `${path}: its sections`).toBeGreaterThan(2)
    expect(await stored(page), `${path}: nothing written`).toBe(m)
    expect(await stat(page), `${path}: the meter decided it free`).toMatchObject({ decided: 1, free: 1, counted: 0 })
  }
  await controlWalls(page, j, "the month the re-opens ran in")
})

test("Principles, Learning and Systems are never counted or walled", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(30))
  for (const path of ["/Principles/Alignment", "/Learning/BJJ-Guard-Types-Explained", "/Systems/10th-Planet-Rubber-Guard-System"]) {
    const s = await arrive(page, j, path)
    expect(s.wall, `${path}: not walled`).toBe(false)
    expect(s.walls, `${path}: no wall was ever built`).toBe(0)
    expect(s.sections, `${path}: its sections`).toBeGreaterThan(0)
    expect(await stored(page), `${path}: nothing written`).toBe(fakes(30))
    expect((await stat(page)).decided, `${path}: not a metered kind, so nothing decided`).toBe(0)
  }
  await controlWalls(page, j, "the spent month the exempt pages ran in")
})

/** Master the Attacker half of a technique page through the app's own seam for a stage change (`_bumpStageVer` publishes
 *  knowledge, as a grade does), all its cards or all but one; the app's `_answered` is the oracle. */
const masterTechnique = (page: Page, path: string, all: boolean) => page.evaluate(async ([path, all]) => {
  const a = (window as W).__neural, node = a.nodes[a._nodeAndRoleForPath(path).idx], key = node.t + "|Attacker"
  await a.hydrateDeck(key)
  const cards = a._cardsOf(a.flashcards.decks[key])
  a.stage[key] = a.stage[key] || {}
  for (const c of all ? cards : cards.slice(1)) a.stage[key][a.cardKey(c)] = 3
  a._bumpStageVer(); a._saveProgress()
  return { n: cards.length, answered: a._answered(node) }
}, [path, all] as const)

test("a mastered page is free past the wall; a walled page mastered while shown counts its cards, then opens in place", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(30))
  const PATH = "/Transitions/100-percent-Sweep"
  const walled = await arrive(page, j, PATH)
  expect(walled.wall, "premise: past the allowance, the page is walled").toBe(true)
  expect((await stat(page)).walled, "the meter built that wall").toBe(1)
  const some = await masterTechnique(page, PATH, false)
  expect(some.answered, "premise: one card short is not mastered").toBe(false)
  await expect.poll(async () => (await shown(page)).cards, { message: "the wall counts the half's cards at that stage" }).toBe(`${some.n - 1}/${some.n}`)
  expect((await shown(page)).wall, "one card short: still walled").toBe(true)
  const all = await masterTechnique(page, PATH, true)
  expect(all.answered, "premise: every card at stage 3 masters the half").toBe(true)
  await expect.poll(async () => { await j.advance(50); const s = await shown(page); return { wall: s.wall, many: s.sections > 2 } },
    { message: "mastered while shown: the page opens in place, whole" }).toEqual({ wall: false, many: true })
  expect(await stored(page), "opening in place counts nothing").toBe(fakes(30))
  for (const path of [PATH, PATH + "/Defender"]) {
    const s = await arrive(page, j, path)
    expect(s.wall, `mastered: ${path} is free past the wall (a Defender page reads its Attacker half)`).toBe(false)
    expect(s.walls, `mastered: ${path} is never walled, not even for a moment`).toBe(0)
    expect(await stored(page), `mastered: ${path} is not counted`).toBe(fakes(30))
    expect(await stat(page), `mastered: the meter decided ${path} free`).toMatchObject({ decided: 1, free: 1 })
  }
})

test("a counted page whose questions get answered gives its credit back, and stays open: the count is its opened pages not mastered now", async ({ page }) => {
  const j = journey(page)
  const PATH = "/Transitions/100-percent-Sweep", opened = JSON.stringify({ m: MONTH, p: [...seeds(29), PATH] })
  await j.boot("/")
  await seed(page, opened)
  // its questions answered on the counted page itself (a re-open, whole), through the app's grade seam
  const s = await arrive(page, j, PATH)
  expect(s.wall, "premise: a counted page re-opens whole").toBe(false)
  expect((await masterTechnique(page, PATH, true)).answered, "premise: its half is mastered").toBe(true)
  for (let i = 0; i < 5; i++) await j.advance(50)
  expect(await stored(page), "the opened list is never trimmed: nothing is written when a page is mastered (N1)").toBe(opened)
  // the credit spent again: 30 opened, one mastered, so the next new page is the 30th used, not a wall
  const next = await arrive(page, j, "/Submissions/Americana")
  expect(next, "29 used and one mastered: the next new page is the 30th").toMatchObject({ wall: false, left: "0", walls: 0 })
  expect((await month(page))!.p, "kept whole, and this page added").toEqual([...seeds(29), PATH, "/Submissions/Americana"])
  expect((await stat(page)).counted, "the meter counted it").toBe(1)
  // the mastered page re-opens whole, and the next new page is walled: 30 used
  expect((await arrive(page, j, PATH)).wall, "the mastered page, still opened this month: whole").toBe(false)
  await controlWalls(page, j, "30 opened pages not mastered")
})

/** Learn a deck to stage `stage` on every card, or on every card but the first (left at 2: one wrong answer from 3 does that,
 *  knowledge-profile.src.js `ngKnowledgeApplyGrade`), through the app's own stage seam; returns its size. */
const learnDeck = (page: Page, key: string, stage = 3, oneShort = false) => page.evaluate(async ([key, stage, short]) => {
  const a = (window as W).__neural
  await a.hydrateDeck(key)
  const cards = a._cardsOf(a.flashcards.decks[key])
  a.stage[key] = a.stage[key] || {}
  cards.forEach((c: unknown, i: number) => { a.stage[key][a.cardKey(c)] = short && i === 0 ? 2 : stage })
  a._bumpStageVer(); a._saveProgress()
  return cards.length
}, [key, stage, oneShort] as const)
const halvesAnswered = (page: Page, site: string) => page.evaluate((site) => {
  const a = (window as W).__neural, n = a.nodes[a._nodeAndRoleForPath(site).idx], o = a.nodes[n.pi]
  return { [n.role]: a._answered(n), [o.role]: a._answered(o) }
}, site)

test("a position with ONE half mastered gives its credit back, and its other half and its hub stay open (N1)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, JSON.stringify({ m: MONTH, p: [...seeds(29), "/Positions/Mount"] }))
  expect((await arrive(page, j, "/Positions/Mount/Bottom")).wall, "premise: an opened page re-opens whole").toBe(false)
  await learnDeck(page, "Mount|Bottom")
  expect(await halvesAnswered(page, "/Positions/Mount"), "premise: only the Bottom half is mastered").toEqual({ top: false, bottom: true })
  // the credit comes back: one more new page is the 30th used
  expect((await arrive(page, j, "/Submissions/Americana")), "one half mastered gives the site's credit back: this is the 30th").toMatchObject({ wall: false, left: "0" })
  // the site stays OPENED: its other half and its hub re-open whole, never walled (the re-check's P6 walled both)
  for (const path of ["/Positions/Mount/Top", "/Positions/Mount", "/Positions/Mount/Bottom"]) {
    const r = await arrive(page, j, path)
    expect(r, `${path}: opened this month, so whole, and no wall was ever built`).toMatchObject({ wall: false, walls: 0 })
    expect(await stat(page), `${path}: the meter decided it free`).toMatchObject({ decided: 1, free: 1, counted: 0 })
  }
  await controlWalls(page, j, "30 used after the credit came back")
})

test("a never-opened position with ONE half mastered adds nothing to the count: past the limit, its other half and its hub show whole (P9)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await learnDeck(page, "Mount|Bottom")
  expect(await halvesAnswered(page, "/Positions/Mount"), "premise: only the Bottom half is mastered").toEqual({ top: false, bottom: true })
  await seed(page, fakes(30))
  // the ONE count rule decides both: Mount adds nothing to the count, so no page of it walls, and none is added
  for (const path of ["/Positions/Mount/Top", "/Positions/Mount", "/Positions/Mount/Bottom"]) {
    const r = await arrive(page, j, path)
    expect(r, `${path}: its site adds nothing to the count, so past the limit it is whole, never walled`).toMatchObject({ wall: false, walls: 0 })
    expect(await stored(page), `${path}: nothing counted`).toBe(fakes(30))
    expect(await stat(page), `${path}: the meter decided it free`).toMatchObject({ decided: 1, free: 1, counted: 0 })
  }
  await controlWalls(page, j, "the same spent month")
})

test("a mastered page that loses one card's stage (one wrong answer) re-opens whole, and counts again (N1)", async ({ page }) => {
  const j = journey(page)
  const PATH = "/Transitions/100-percent-Sweep"
  await j.boot("/")
  await seed(page, JSON.stringify({ m: MONTH, p: [...seeds(29), PATH] }))
  await arrive(page, j, PATH)
  // the technique's own deck: its Attacker half's (the app's name for it, read in the page)
  const KEY = await page.evaluate((p) => { const a = (window as W).__neural; return a.nodes[a._nodeAndRoleForPath(p).idx].t + "|Attacker" }, PATH)
  await learnDeck(page, KEY)
  expect((await arrive(page, j, "/Submissions/Americana")).left, "premise: mastered, its credit came back: Americana is the 30th").toBe("0")
  await learnDeck(page, KEY, 3, true)
  expect(await page.evaluate((p) => { const a = (window as W).__neural; return a._answered(a.nodes[a._nodeAndRoleForPath(p).idx]) }, PATH), "premise: one card at 2, not mastered").toBe(false)
  const again = await arrive(page, j, PATH)
  expect(again, "opened this month, so whole after one wrong answer (the re-check's P8 walled it)").toMatchObject({ wall: false, walls: 0 })
  expect(await stat(page), "decided free, nothing counted").toMatchObject({ decided: 1, free: 1, counted: 0 })
  // it counts again: 31 opened and none mastered, so the next new page is walled
  await controlWalls(page, j, "the lost mastery charged the count again")
})

test("a new month, or a clock set back, starts a fresh count", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  for (const m of ["2026-11", "2027-01"]) {
    await seed(page, JSON.stringify({ m, p: seeds(30), f: ["/Positions/Mount"] }))
    const s = await arrive(page, j, "/Positions/Mount")
    expect(s.wall, `a spent ${m} walls nothing in ${MONTH}`).toBe(false)
    expect(await month(page), `the count starts again in ${MONTH} (stored ${m}), both lists`).toEqual({ m: MONTH, p: ["/Positions/Mount"], f: [] })
    expect((await stat(page)).counted, "the meter counted the page afresh").toBe(1)
  }
})

test("fail open: storage that cannot be read, cannot be written, or is damaged walls nothing, and the meter says so once", async ({ page }) => {
  const j = journey(page)
  const said: string[] = []
  page.on("console", (m) => { if (m.type() === "warning" && m.text().startsWith("[meter] fell open")) said.push(m.text()) })
  // Storage.prototype is what the meter calls; a property read or write of the key goes round it, so the journey can still look
  await page.addInitScript((k) => {
    const w = window as W, get = Storage.prototype.getItem, set = Storage.prototype.setItem
    Storage.prototype.getItem = function (key: string) { if (key === k && sessionStorage["__meter_fail"] === "read") throw new Error("denied"); return get.call(this, key) }
    Storage.prototype.setItem = function (key: string, v: string) { if (key === k && sessionStorage["__meter_fail"] === "write") throw new DOMException("full", "QuotaExceededError"); return set.call(this, key, v) }
    w.__meterLook = () => localStorage[k] ?? null
  }, KEY)
  const mode = (m: string) => page.evaluate((m) => { sessionStorage["__meter_fail"] = m }, m)
  const look = () => page.evaluate(() => (window as W).__meterLook())
  await j.boot("/")
  await page.evaluate(([k, v]) => { localStorage[k!] = v }, [KEY, fakes(30)])
  await mode("read")
  said.length = 0
  expect((await arrive(page, j, "/Positions/Mount")).wall, "unreadable: a spent month walls nothing").toBe(false)
  expect(await look(), "unreadable: nothing written").toBe(fakes(30))
  expect((await stat(page)).faults, "unreadable: the meter fell open and counted the fault").toBeGreaterThan(0)
  expect(said.length, "unreadable: said once in the console").toBe(1)
  await page.evaluate(([k, v]) => { localStorage[k!] = v }, [KEY, fakes(29)])
  await mode("write")
  for (const path of ["/Positions/Mount", "/Submissions/Americana"]) {
    said.length = 0
    expect((await arrive(page, j, path)).wall, `storage full: ${path} opens`).toBe(false)
    expect(await look(), `storage full: ${path} is not counted`).toBe(fakes(29))
    expect((await stat(page)).faults, `storage full: the meter fell open on ${path} and counted it`).toBeGreaterThan(0)
    expect(said.length, `storage full: said once on ${path}`).toBe(1)
  }
  await mode("")
  await page.evaluate(([k]) => { localStorage[k!] = "{" }, [KEY])
  said.length = 0
  expect((await arrive(page, j, "/Positions/Mount")).wall, "damaged: nothing walled").toBe(false)
  expect(JSON.parse(await look()), "damaged: an empty month, and this page its first").toEqual({ m: MONTH, p: ["/Positions/Mount"], f: [] })
  expect(said.length, "damaged: said once").toBe(1)
  await page.evaluate(([k, v]) => { localStorage[k!] = v }, [KEY, fakes(30)])
  await controlWalls(page, j, "storage working again, a spent month")
})

/** The point where node `idx` is drawn (through the frame's own lift, `_LY`), checked against the app's picker and the canvas. */
const nodePoint = (page: Page, idx: number) => page.evaluate((idx) => {
  const a = (window as W).__neural, n = a.nodes[idx], rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, was = a._hover
  const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + ((a._LY ? a._LY(n) : n.y) - a.cam.cy) * s
  try {
    a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
    const picked = a._hover?.idx, at = document.elementFromPoint(x, y), top = a._onMap(at) ? "the map" : at?.tagName
    return { x: Math.round(x), y: Math.round(y), ok: picked === idx && top === "the map" && x > 0 && y > 0 && x < innerWidth && y < innerHeight }
  } finally { a._hover = was }
}, idx)
/** A place of another site the player can press on the map: drawn on screen, the canvas owns the point, the app's picker
 *  gives the point to that orb. Positions first (a landing question); a dealt move's orb if no position is pressable. */
const pressablePlace = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, was = a._hover
  const here = a.siteIdOf(a.nodes[a.currentPos].id), dealt = new Set(a.optionIdxs || [])
  try {
    for (const want of ["positions", "dealt"]) for (const n of a.nodes) {
      if (!n || (want === "positions" ? n.ty !== "positions" || n.rep === false : !dealt.has(n.idx)) || a.siteIdOf(n.id) === here || !a.rsAllows(n)) continue
      const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + ((a._LY ? a._LY(n) : n.y) - a.cam.cy) * s
      if (x < 24 || y < 24 || x > innerWidth - 24 || y > innerHeight - 24 || !(window as any).__neural._onMap(document.elementFromPoint(x, y))) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      if (a._hover?.idx === n.idx) return { idx: n.idx, site: "/" + a._pageSlug(a.siteIdOf(n.id)), x: Math.round(x), y: Math.round(y) }
    }
    return null
  } finally { a._hover = was }
})
const tap = (page: Page, touch: boolean, x: number, y: number) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
/** ESC2 (v1.359.0, the orchestrator's ruling a on the owner's "if I click the graph, it exits it with no trace"): DURING A
 *  ROLL a press on the map, on a node too, leaves the roll for the bare map, so a place pressed mid-roll takes two presses
 *  (the first lost one-press path the ruling names): this press, asserted to leave (free roam, the address the map's, the
 *  page put away), then the camera's pull-back to the whole map. A board held before its first move, or a page opened on
 *  purpose, is not a roll: there one press still stages. Until v1.359.0 the callers below pressed once mid-roll. */
async function leaveByPress(page: Page, j: ReturnType<typeof journey>, touch: boolean, x: number, y: number, what: string) {
  await tap(page, touch, x, y)
  await j.advance(300)
  expect(await page.evaluate(() => { const a = (window as W).__neural; return { roam: !!a._roam, url: location.pathname, shown: a._shownNode() } }),
    `${what} during the roll leaves it for the bare map`).toEqual({ roam: true, url: "/", shown: null })
  await j.advance(3000)   // the pull-back to the whole map
}
/** Press a place on the map the way a player does, and wait for its page; mid-roll, the first press leaves (above). */
async function pressPlace(page: Page, j: ReturnType<typeof journey>, touch = false, midRoll = false) {
  if (midRoll) {
    const first = await pressablePlace(page)
    expect(first, "premise: a place of another site is pressable on the map").not.toBeNull()
    await leaveByPress(page, j, touch, first!.x, first!.y, "a press on a place")
  }
  const at = await pressablePlace(page)
  expect(at, "premise: a place of another site is pressable on the map").not.toBeNull()
  await tap(page, touch, at!.x, at!.y)
  await pageOf(page, j, at!.site, "the press lands on the pressed place and its page renders")
  await j.readerLayoutSettled()
  return at!
}

/** Land at Mount Top by a roll's own start (rigged, not staged: a free landing). */
async function landMountTop(page: Page, j: ReturnType<typeof journey>) {
  await j.land("Mount Top")
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
}
/** From Mount Top, play a move that reaches a new position, and wait for that landing's page. */
async function rollToNewPosition(page: Page, j: ReturnType<typeof journey>) {
  const start = await page.evaluate(() => (window as W).__neural.currentPos)
  await j.rig("resolve", [0]); await j.rig("outcome", Array(32).fill(0)); await j.rig("opp-finish", [0.99])
  const opt = await page.evaluate(() => {
    const a = (window as W).__neural, dealt = (a.optionIdxs || []).map((i: number) => a.nodes[i].t)
    return ["Mount to Knee on Belly", "Mount to 3-4 Mount"].find((t) => dealt.includes(t)) ?? null
  })
  expect(opt, "premise: the hand deals a move to another position").toBeTruthy()
  await j.readerLayoutSettled()
  await j.pick(opt!)
  for (let i = 0; i < 40; i++) await j.advance(150)
  await expect.poll(async () => { await j.advance(150); return page.evaluate((s) => { const a = (window as W).__neural, r = a._reader
    return { landed: a._landIdx === a.currentPos && a.currentPos !== s, ready: r.root.dataset.readerReady, path: r.path } }, start) },
    { timeout: 20_000, intervals: [100], message: "the move landed and its article rendered" })
    .toMatchObject({ landed: true, ready: "true", path: expect.stringMatching(/^\/Positions\/(Knee-on-Belly|Mount\/3-4-Mount)/) })
  await j.readerLayoutSettled()
  return (await shown(page)).path
}
const siteOf = (path: string) => path.replace(/\/(Top|Bottom|Attacker|Defender)$/, "")

test("only a chosen place counts: the app's own start and the landings moves reach are free and whole, a map tap is walled", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  // A START THE APP CHOSE IS FREE (P11): the front door's first roll (startRoll; rigged to Mount Top here, as `land` does) is
  // not a chosen page: its site joins the free list, nothing is counted
  expect(await month(page), "the app's own start is free: in the free list, not counted").toEqual({ m: MONTH, p: [], f: ["/Positions/Mount"] })
  expect(await stat(page), "the meter decided it free").toMatchObject({ counted: 0, free: 1 })
  await seed(page, fakes(30))
  // the allowance spent: a landing a move reaches is still free and whole
  const landed = await rollToNewPosition(page, j)
  const roll = await shown(page)
  expect(roll, "past the allowance, a roll landing is whole, and no wall was ever built").toMatchObject({ wall: false, walls: 0 })
  expect(roll.sections, "a roll landing keeps its sections").toBeGreaterThan(2)
  expect(await month(page), "a roll landing is not counted; its site joins the free list").toEqual({ m: MONTH, p: seeds(30), f: [siteOf(landed)] })
  // the same page opened on purpose while it is on screen whole (the entry a search hit and a Browse row call): it stays whole
  await page.evaluate((p) => { (window as W).__neural._readArticle(p, true, true, "search") }, landed)
  await expect.poll(async () => { await j.advance(50); const s = await shown(page); return { path: s.path, ready: s.ready } }).toEqual({ path: landed, ready: "true" })
  await j.readerLayoutSettled()
  expect((await shown(page)).wall, "the page on screen, opened again on purpose, is not walled under the player").toBe(false)
  // a map tap on another place stages it: a chosen page, and past the allowance it is walled
  await pressPlace(page, j)
  expect((await shown(page)).wall, "a map tap past the allowance is walled").toBe(true)
  expect((await month(page))!.p, "a walled page is not counted").toEqual(seeds(30))
  expect((await stat(page)).walled, "the meter built that wall").toBeGreaterThan(0)
})

test("Explore's Play from starts a roll at a chosen place: past the allowance it is walled, and nothing joins the free list (N2)", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  await seed(page, fakes(30))
  // Explore's Positions section, as play-from-row.spec.ts opens it; then a row's ▶ and the confirm's Start, by mouse
  await page.evaluate(() => (window as W).__neural.openPane("explore"))
  await page.waitForTimeout(300)
  await page.evaluate(() => { ([...document.querySelectorAll("[data-explore-section]")].find((e) => (e.textContent || "").startsWith("Positions")) as HTMLElement)?.click() })
  await page.waitForTimeout(500)
  const id = await page.evaluate(() => {
    const a = (window as W).__neural, here = a.siteIdOf(a.nodes[a.currentPos].id)
    const b = [...document.querySelectorAll("[data-play-from]")].find((e) => /^Positions\//.test(e.getAttribute("data-play-from") || "") && a.siteIdOf(e.getAttribute("data-play-from")) !== here) as HTMLElement | undefined
    b?.scrollIntoView({ block: "center" })
    return b?.getAttribute("data-play-from") ?? null
  })
  expect(id, "premise: a position row with its play").not.toBeNull()
  const site = await page.evaluate((id) => "/" + (window as W).__neural._pageSlug((window as W).__neural.siteIdOf(id)), id)
  await j.clickByMouse(`[data-play-from="${id}"]`, "the row's Play from")
  await j.clickByMouse(".ng-cf-yes", "Start roll")
  await pageOf(page, j, site, "the roll starts at the chosen place and its page renders")
  await j.readerLayoutSettled()
  expect(await page.evaluate(() => (window as W).__neural.moveCount || 0), "premise: no move was played").toBe(0)
  expect((await shown(page)).wall, "the place a roll starts from is chosen: past the allowance, walled").toBe(true)
  const held = (await month(page))!
  expect({ p: held.p, f: held.f ?? [] }, "not counted (walled), and not freed: the free list stays empty").toEqual({ p: seeds(30), f: [] })
  // and later by its address, both halves: still walled (nothing freed it)
  for (const half of ["/Top", "/Bottom"]) expect((await arrive(page, j, site + half)).wall, `${site + half} later by its address: walled`).toBe(true)
})

test("countRollLandings turns it over: a roll landing then counts", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  await page.evaluate(() => { (window as W).__neural._meterCfg.countRollLandings = true })
  await seed(page, fakes(29))
  await rollToNewPosition(page, j)
  const s = await shown(page), p = (await month(page))!.p
  expect(s, "counted: the last new page, whole, and it says so").toMatchObject({ wall: false, left: "0" })
  expect(p.length, "the roll landing is counted").toBe(30)
  expect(p[29], "by its site").toMatch(/^\/Positions\/(Knee-on-Belly|Mount)$/)
})

test("a page a roll landed on is free for the rest of the month: its other side, Back onto it and a reload show it whole", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  await seed(page, fakes(30))
  const landed = await rollToNewPosition(page, j), site = siteOf(landed)
  expect((await month(page))!.f, "premise: the landing's site is in the month's free list").toEqual([site])
  // ITS OTHER SIDE, pressed on the map (at 1440 the pair's two orbs are told apart). Mid-roll that press leaves the roll
  // (ESC2, `leaveByPress`); the other side is then pressed on the bare map, its pair brought apart again by a real wheel
  const other = await page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].pi as number })
  const at0 = await nodePoint(page, other)
  expect(at0.ok, `premise: the other side's orb is pressable ${JSON.stringify(at0)}`).toBe(true)
  await leaveByPress(page, j, false, at0.x, at0.y, "a press on the other side")
  // (the whole map draws a pair as one site, where a press takes its first half: wheeled in until the two are drawn apart)
  const apart = () => page.evaluate(() => (window as W).__neural._lodK >= 0.95)
  let at = await nodePoint(page, other)
  for (let i = 0; i < 30 && !(at.ok && await apart()); i++) { await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, -200); await j.advance(100); at = await nodePoint(page, other) }
  expect(at.ok && await apart(), `premise, on the bare map: the other side's orb is drawn apart and pressable ${JSON.stringify(at)}`).toBe(true)
  await page.mouse.click(at.x, at.y)
  await expect.poll(async () => { await j.advance(100); const s = await shown(page); return s.ready === "true" && s.path !== landed ? siteOf(s.path) : null },
    { timeout: 30_000, message: "the press opens the other side of the landed place" }).toBe(site)
  await j.readerLayoutSettled()
  expect((await shown(page)), "the other side of a landed place is whole, never walled").toMatchObject({ wall: false, walls: 0 })
  // A MAP TAP ELSEWHERE walls (the meter is live), then BACK onto the landed page shows it whole, FORWARD walls again
  const chosen = await pressPlace(page, j)
  expect((await shown(page)).wall, "control: a chosen new place past the allowance is walled").toBe(true)
  const step = async (go: () => Promise<unknown>, want: string, what: string) => {
    // The app that is up answers a history step itself (v1.435.8, back-keeps-app.spec.ts): it is marked, and only it is asked. (Until then the
    // router mounted the next app for each step, while the one before it opened the article too, for the moment until it was replaced.)
    await page.evaluate(() => { (window as W).__neural.__up = true })
    await go()
    await expect.poll(async () => {
      await page.waitForTimeout(100); await j.advance(150).catch(() => {})
      return page.evaluate(() => { const a = (window as W).__neural, r = a?._reader; return a && !a.__up ? "a new app" : r?.root.dataset.readerReady === "true" ? r.path : null }).catch(() => null)
    }, { timeout: 30_000, message: what }).toMatch(new RegExp("^" + want.replace(/[/-]/g, "\\$&")))
    await j.readerLayoutSettled()
    expect(await page.evaluate(() => !!(window as W).__neural.__up), what + ", in the app that was up").toBe(true)
    return shown(page)
  }
  expect((await step(() => page.goBack(), site, "Back returns to the landed page")).wall, "Back onto a page a roll landed on: whole").toBe(false)
  expect((await step(() => page.goForward(), chosen.site, "Forward returns to the chosen page")).wall, "Forward onto the chosen new page: walled again").toBe(true)
  // A RELOAD, or a phone restoring the tab: the landed page by its address
  const again = await arrive(page, j, landed)
  expect(again, "a reload of a page a roll landed on this month: whole").toMatchObject({ wall: false, walls: 0 })
  expect(await stat(page), "the meter decided it free, from the free list").toMatchObject({ decided: 1, free: 1 })
  expect((await month(page))!.p, "and nothing counted along the way").toEqual(seeds(30))
})

/** The state of the landing's question: asked, answered, declines so far. */
const question = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { asked: !!a._landQ, answered: !!a._landQ?.answered, declined: (a.beats || []).filter((b: { beat: string }) => b.beat === "land_q_declined").length,
    card: !!a._landEl?.isConnected, interacting: !!a._reader?.interacting }
})
async function keepPlayingKeepsTheQuestion(page: Page, touch: boolean) {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  await seed(page, fakes(30))
  await pressPlace(page, j, touch, true)   // mid-roll: the first press leaves, the second stages (ESC2)
  expect((await shown(page)).wall, "premise: the map tap's page is walled").toBe(true)
  await expect.poll(async () => { await j.advance(100); return (await question(page)).asked }, { message: "premise: the landing asks its question" }).toBe(true)
  const before = await question(page)
  expect(before, "premise: the question is open").toMatchObject({ asked: true, answered: false, card: true })
  await page.evaluate(() => document.querySelector("[data-meter-action]")!.scrollIntoView({ block: "center" }))
  await j.readerLayoutSettled()
  if (!touch) await j.clickByMouse("[data-meter-action]", "Keep playing")
  else {
    const at = await page.evaluate(() => {
      const b = document.querySelector("[data-meter-action]") as HTMLElement, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
      const top = document.elementFromPoint(x, y)
      return { x, y, ok: !!top && (top === b || b.contains(top)) }
    })
    expect(at.ok, "Keep playing is reachable by touch where it sits").toBe(true)
    await page.touchscreen.tap(at.x, at.y)
  }
  await j.advance(300)
  expect(await question(page), "Keep playing leaves the question on screen and open: nothing declined, nothing read").toEqual({ ...before, interacting: false })
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural, r = a._reader, g = r.game.getBoundingClientRect().top - r.root.getBoundingClientRect().top
    const card = a._landEl?.getBoundingClientRect()
    return { gameAtTop: Math.abs(g) <= 8, cardInView: !!card && card.bottom > 0 && card.top < innerHeight }
  }), { message: "Keep playing: the game at the reader's top, the question's card in view" }).toEqual({ gameAtTop: true, cardInView: true })
}
test("Keep playing on a wall a map tap made leaves the landing's question answerable (mouse, 1440)", async ({ page }) => {
  await keepPlayingKeepsTheQuestion(page, false)
})
test.describe("by touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  test("Keep playing on a wall a map tap made leaves the landing's question answerable (touch, 390x631)", async ({ page }) => {
    await keepPlayingKeepsTheQuestion(page, true)
  })
})

test("the wall's one action is reachable where it sits at 390x631", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(30))
  expect((await arrive(page, j, "/Submissions/Americana")).wall, "premise: walled").toBe(true)
  await page.evaluate(() => document.querySelector("[data-meter-action]")!.scrollIntoView({ block: "center" }))
  await j.readerLayoutSettled()
  // one frame of the app's own (v1.401.0): the map's player gives the bottom-left corner to the article that reaches it, read
  // every frame (`_paintMapYou`); a page runs its frames, the harness only when advanced
  await j.advance(16)
  const grid = await page.evaluate(() => {
    const b = document.querySelector("[data-meter-action]") as HTMLElement, r = b.getBoundingClientRect(), miss: string[] = []
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
      // 3px in: the button's corners are rounded (8px), and a point outside the curve is rightly not the button's
      const x = r.left + 3 + (r.width - 6) * i / 4, y = r.top + 3 + (r.height - 6) * k / 2, e = document.elementFromPoint(x, y)
      if (!e || !(e === b || b.contains(e))) miss.push(`${Math.round(x)},${Math.round(y)}: ${e?.tagName}.${(e as HTMLElement)?.className}`)
    }
    return { miss, h: r.height }
  })
  expect(grid.miss, "every sampled point of the button, its edges included, is the button's").toEqual([])
  expect(grid.h, "a 44px target").toBeGreaterThanOrEqual(44)
  await j.clickByMouse("[data-meter-action]", "Keep playing")
  expect(await stored(page), "Keep playing writes nothing").toBe(fakes(30))
})

test("a search hit is a chosen page: past the allowance it is walled", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await seed(page, fakes(30))
  await j.clickByMouse(".ng-search", "the search icon")
  await expect(page.locator(".ng-explorer-search input")).toBeFocused()
  await page.keyboard.type("side control")
  await expect(page.locator(".ng-learning-list")).toContainText(/\d+ results?/)
  await j.clickByMouse('div:has(> [data-search-row="Positions/Side-Control"]) [data-seat-press="top"]', "Side Control's Top press")
  await pageOf(page, j, "/Positions/Side-Control", "the hit opens Side Control's page")
  await j.readerLayoutSettled()
  expect((await shown(page)).wall, "a search hit past the allowance is walled").toBe(true)
  expect((await month(page))!.p, "and not counted").toEqual(seeds(30))
  expect((await stat(page)).walled, "the meter built that wall").toBe(1)
})

/** A link in the article to another metered site no list holds: marked, brought into view, pressed by mouse. */
async function pressArticleLink(page: Page, j: ReturnType<typeof journey>) {
  const href = await page.evaluate(() => {
    const r = (window as W).__neural._reader, here = r.path.replace(/\/(Top|Bottom|Attacker|Defender)$/, ""), held = JSON.parse(localStorage.getItem("bjj_meter") || "{}")
    const taken = new Set([...(held.p || []), ...(held.f || [])])
    for (const a of r.articleEl.querySelectorAll("[data-reader-body] a[href]") as NodeListOf<HTMLAnchorElement>) {
      const u = new URL(a.href), site = decodeURI(u.pathname).replace(/\.html$/, "").replace(/\/(Top|Bottom|Attacker|Defender)$/, "")
      if (u.origin !== location.origin || !/^\/(Positions|Transitions|Submissions)\//.test(site) || site === here || taken.has(site) || a.target === "_blank") continue
      // one line: a link that wraps has a box whose centre can be bare text around it (a table cell measured so), not the link
      if (a.getClientRects().length !== 1) continue
      a.setAttribute("data-meter-test-link", ""); a.scrollIntoView({ block: "center" })
      return site
    }
    return null
  })
  expect(href, "premise: the article links to another metered page").not.toBeNull()
  await j.readerLayoutSettled()
  await j.clickByMouse("[data-meter-test-link]", "a link in the article")
  await pageOf(page, j, href!, "the link opens its page")
  await j.readerLayoutSettled()
  return href!
}
test("a link inside an article is a chosen page: it counts, and past the allowance it is walled", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(28))
  expect((await arrive(page, j, "/Submissions/Americana")).left, "premise: the 29th").toBe("1")
  const first = await pressArticleLink(page, j)
  expect((await shown(page)), "the 30th, through a link: whole, and it says it is the last").toMatchObject({ wall: false, left: "0" })
  expect((await month(page))!.p, "counted by its site").toEqual([...seeds(28), "/Submissions/Americana", first])
  await pressArticleLink(page, j)
  expect((await shown(page)).wall, "the 31st, through a link: walled").toBe(true)
  expect((await month(page))!.p.length, "and not counted").toBe(30)
})

test("a family page counts by its own address", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(29))
  expect((await arrive(page, j, "/Submissions/Kimura")), "the family page, the 30th: whole").toMatchObject({ wall: false, left: "0" })
  expect((await month(page))!.p, "counted under the family's own address").toEqual([...seeds(29), "/Submissions/Kimura"])
  expect((await arrive(page, j, "/Submissions/Kimura/from-Armbar-Control")).wall, "a member of the family is its own page: walled past the allowance").toBe(true)
})

test("Practice never meets the meter: its cards open no page", async ({ page }) => {
  const j = journey(page)
  // opened as Practice's own journeys open it (practice-drawer.spec.ts): a landed board ("on a bare boot, advance() starts the roll
  // that retires the session"), the drawer, the Practice row, its button
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  await seed(page, fakes(30))
  const before = await stat(page)
  await j.knowsPlanMoves()   // so its first press opens a card, as practice-drawer.spec.ts's openPractice does
  await j.clickByMouse(".ng-logo", "open the drawer")
  await j.clickByMouse('[data-explore-stats] [data-b="due"]', "Practice")
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await page.waitForFunction(() => !!(window as W).__neural._session?.plan, null, { timeout: 30_000 })
  await j.startMaster()
  await j.advance(1500)
  expect(await stat(page), "Practice opened its first card: the meter decided nothing").toEqual(before)
  expect((await shown(page)).walls, "and no wall was built").toBe(0)
  expect(await stored(page), "and nothing written").toBe(fakes(30))
  await controlWalls(page, j, "the spent month Practice ran in")
})

test("the count never joins the saved progress: no stored value but bjj_meter carries the month's pages", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  for (const path of ["/Positions/Mount", "/Submissions/Americana"]) await arrive(page, j, path)
  const leak = await page.evaluate((k) => {
    const a = (window as W).__neural
    a._saveProgress()
    const sites = JSON.parse(localStorage.getItem(k)!).p as string[], out: string[] = [], keys: string[] = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)!; if (key === k) continue
      keys.push(key)
      const v = localStorage.getItem(key) || ""
      if (v.includes(JSON.stringify(sites).slice(1, -1))) out.push(key + " holds the month's pages")
      if (/meter/i.test(v) || /meter/i.test(key)) out.push(key + " names the meter")
    }
    return { sites, out, keys }
  }, KEY)
  expect(leak.sites, "premise: two pages counted").toEqual(["/Positions/Mount", "/Submissions/Americana"])
  expect(leak.keys.some((k) => /progress/.test(k)), "premise: the saved progress is in storage").toBe(true)
  expect(leak.out, "no other stored value carries the count").toEqual([])
})

/*
 * MUTANTS. Each is applied to one committed file, the bundle rebuilt, the spec run, the file restored with git checkout. The
 * logs, with the test each one turned red, are kept outside the repo in /home/user/tmp-pw/meter/mutants/, and the table is in
 * the seat's report.
 */
