import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * METER1 (v1.309.0): the monthly allowance of new pages (neural/src/meter.src.js says what counts and why; the wall is the
 * deferred reader's, `meter` and `wallUp` in neural/src/reader.src.js). Built OFF: `NG_METER.on` is false, and `?meter=on`
 * turns it on for one visit, which is how every journey here turns it on.
 *
 * THE CLAIMS:
 *  1. Off: the article is today's and nothing is written (no `bjj_meter`, no meter DOM), with or without a spent month stored.
 *  2. The 30th new page counts and says it is the last; the 31st is walled: its name, its opening paragraph, one panel, one
 *     action, no section and no index row; it is not counted. From the 21st new page the page says how many are left.
 *  3. A re-open is free: a page of a site counted this month (its other half, or its hub) opens whole and writes nothing.
 *  4. Principles, Learning and Systems are never counted or walled.
 *  5. A mastered page (the app's `_answered`: its half's deck all at stage 3) is free past the wall, and a walled page whose
 *     half is mastered while it is shown opens in place; the wall counts the half's cards at that stage.
 *  6. A new month (or a clock set back) starts a fresh count; storage that cannot be read, cannot be written, or is damaged
 *     never walls anything.
 *  7. Only a place the player CHOSE counts: a map tap counts and walls, a landing reached by a move inside a roll is free and
 *     whole; `countRollLandings` turns that over (both ways pinned).
 *  8. The wall's one action is reachable where it sits (elementFromPoint over its box at 390x631) and Keep playing brings the
 *     game into view.
 *  9. The count never joins the saved progress (the blob that syncs): no stored value but `bjj_meter` carries a counted page.
 * HARNESS: the DSL serves `{}` dossiers (no film) and wipes storage on every boot unless `preserveStorage`; the reader fetches
 * the real built pages. The day is the app's own seam (`__NG_EPOCH_DAY__`, read by `_epochDay`), fixed at 15 Dec 2026.
 * Red-proof at the foot.
 */

type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const KEY = "bjj_meter"
const DAY = Date.UTC(2026, 11, 15) / 864e5, MONTH = "2026-12"
const fakes = (n: number, m = MONTH) => JSON.stringify({ m, p: Array.from({ length: n }, (_, i) => "/Positions/Seed-" + i) })

const atDay = (page: Page) => page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
const stored = (page: Page) => page.evaluate((k) => localStorage.getItem(k), KEY)
const seed = (page: Page, value: string | null) => page.evaluate(([k, v]) => { if (v == null) localStorage.removeItem(k!); else localStorage.setItem(k!, v) }, [KEY, value])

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

test("off: today's article and nothing written, with or without a spent month stored", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  // a fresh device, the allowance off: chosen pages of every metered kind write nothing and show no meter part
  for (const path of ["/Positions/Mount", "/Submissions/Americana", "/Transitions/100-percent-Sweep"]) {
    const s = await arrive(page, j, path, false)
    expect(s, `off: ${path} is whole, and no wall was ever built`).toMatchObject({ wall: false, left: null, walls: 0 })
    expect(s.sections, `off: ${path} has its sections`).toBeGreaterThan(2)
    expect(await stored(page), `off: ${path} writes nothing`).toBeNull()
  }
  // a spent month stored (a visit with the switch on, earlier): off, it is neither read into a wall nor written
  await seed(page, fakes(30))
  const s = await arrive(page, j, "/Positions/Back-Control", false)
  expect(s, "off: a spent month walls nothing").toMatchObject({ wall: false, left: null })
  expect(await stored(page), "off: the stored month is untouched").toBe(fakes(30))
})

test("the 30th new page counts and says it is the last; the 31st is walled and not counted", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(29))
  const last = await arrive(page, j, "/Positions/Mount")
  expect(last, "the 30th: whole, and it says so").toMatchObject({ wall: false, left: "0" })
  expect(last.leftText).toContain("Your last new page this month")
  expect(JSON.parse((await stored(page))!).p, "the 30th is counted, by its site").toEqual([...JSON.parse(fakes(29)).p, "/Positions/Mount"])
  const before = await stored(page)
  const wall = await arrive(page, j, "/Submissions/Americana")
  expect(wall, "the 31st: walled, no section, no index row").toMatchObject({ wall: true, sections: 0, rows: 0, left: null })
  expect(wall.wallText).toContain("You've opened your 30 new pages for December.")
  expect(wall.wallText).toContain("New pages open again on 1 January.")
  expect(await page.locator("[data-meter-wall] .ng-meter-lead").count(), "the wall keeps the opening paragraph").toBe(1)
  expect(await page.locator("[data-meter-wall] [data-meter-action]").count(), "one action").toBe(1)
  await expect(page.locator("[data-meter-action]")).toHaveText("Keep playing")
  expect(await stored(page), "a walled page is not counted").toBe(before)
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
    expect(await clearOfGame(page, "[data-meter-left]"), `the quiet line overlaps no part of the game at ${w}`).toEqual({ wall: true, hits: [] })
    await seed(page, fakes(30))
    await arrive(page, j, "/Submissions/Americana")
    expect(await clearOfGame(page), `the wall overlaps no part of the game at ${w}`).toEqual({ wall: true, hits: [] })
  }
})

test("a re-open is free: any page of a site counted this month opens whole and writes nothing", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  const month = JSON.stringify({ m: MONTH, p: [...JSON.parse(fakes(29)).p, "/Positions/Mount"] })
  await seed(page, month)
  for (const path of ["/Positions/Mount", "/Positions/Mount/Bottom", "/Positions/Mount/Top"]) {
    const s = await arrive(page, j, path)
    expect(s, `${path}: whole, and no wall was ever built`).toMatchObject({ wall: false, left: null, walls: 0 })
    expect(s.sections, `${path}: its sections`).toBeGreaterThan(2)
    expect(await stored(page), `${path}: nothing written`).toBe(month)
  }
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
  }
})

test("a mastered page is free past the wall; a walled page mastered while shown counts its cards, then opens in place", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(30))
  const PATH = "/Transitions/100-percent-Sweep"
  const walled = await arrive(page, j, PATH)
  expect(walled.wall, "premise: past the allowance, the page is walled").toBe(true)
  // Grades through the app's own seam for a stage change (`_bumpStageVer` publishes knowledge, as a grade does); the deck
  // key is the half's own, and the app's `_answered` is the oracle that the half is (or is not yet) mastered.
  const grade = (all: boolean) => page.evaluate(async ([path, all]) => {
    const a = (window as W).__neural, node = a.nodes[a._nodeAndRoleForPath(path).idx], key = node.t + "|Attacker"
    await a.hydrateDeck(key)
    const cards = a._cardsOf(a.flashcards.decks[key])
    a.stage[key] = a.stage[key] || {}
    for (const c of all ? cards : cards.slice(1)) a.stage[key][a.cardKey(c)] = 3
    a._bumpStageVer(); a._saveProgress()
    return { n: cards.length, answered: a._answered(node) }
  }, [PATH, all] as const)
  const some = await grade(false)
  expect(some.answered, "premise: one card short is not mastered").toBe(false)
  await expect.poll(async () => (await shown(page)).cards, { message: "the wall counts the half's cards at that stage" }).toBe(`${some.n - 1}/${some.n}`)
  expect((await shown(page)).wall, "one card short: still walled").toBe(true)
  const all = await grade(true)
  expect(all.answered, "premise: every card at stage 3 masters the half").toBe(true)
  await expect.poll(async () => { await j.advance(50); const s = await shown(page); return { wall: s.wall, many: s.sections > 2 } },
    { message: "mastered while shown: the page opens in place, whole" }).toEqual({ wall: false, many: true })
  expect(await stored(page), "opening in place counts nothing").toBe(fakes(30))
  for (const path of [PATH, PATH + "/Defender"]) {
    const s = await arrive(page, j, path)
    expect(s.wall, `mastered: ${path} is free past the wall (a Defender page reads its Attacker half)`).toBe(false)
    expect(s.walls, `mastered: ${path} is never walled, not even for a moment`).toBe(0)
    expect(await stored(page), `mastered: ${path} is not counted`).toBe(fakes(30))
  }
})

test("a new month, or a clock set back, starts a fresh count", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  for (const m of ["2026-11", "2027-01"]) {
    await seed(page, fakes(30, m))
    const s = await arrive(page, j, "/Positions/Mount")
    expect(s.wall, `a spent ${m} walls nothing in ${MONTH}`).toBe(false)
    expect(await stored(page), `the count starts again in ${MONTH} (stored ${m})`).toBe(JSON.stringify({ m: MONTH, p: ["/Positions/Mount"] }))
  }
})

test("fail open: storage that cannot be read, cannot be written, or is damaged walls nothing", async ({ page }) => {
  const j = journey(page)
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
  expect((await arrive(page, j, "/Positions/Mount")).wall, "unreadable: a spent month walls nothing").toBe(false)
  expect(await look(), "unreadable: nothing written").toBe(fakes(30))
  await page.evaluate(([k, v]) => { localStorage[k!] = v }, [KEY, fakes(29)])
  await mode("write")
  for (const path of ["/Positions/Mount", "/Submissions/Americana"]) {
    expect((await arrive(page, j, path)).wall, `storage full: ${path} opens`).toBe(false)
    expect(await look(), `storage full: ${path} is not counted`).toBe(fakes(29))
  }
  await mode("")
  await page.evaluate(([k]) => { localStorage[k!] = "{" }, [KEY])
  expect((await arrive(page, j, "/Positions/Mount")).wall, "damaged: nothing walled").toBe(false)
  expect(await look(), "damaged: an empty month, and this page its first").toBe(JSON.stringify({ m: MONTH, p: ["/Positions/Mount"] }))
})

/** The point where node `idx` is drawn (through the frame's own lift, `_LY`), checked against the app's picker and the canvas. */
const nodePoint = (page: Page, idx: number) => page.evaluate((idx) => {
  const a = (window as W).__neural, n = a.nodes[idx], rect = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, was = a._hover
  const x = rect.left + a.W / 2 + (n.x - a.cam.cx) * s, y = rect.top + a.H / 2 + ((a._LY ? a._LY(n) : n.y) - a.cam.cy) * s
  try {
    a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
    const picked = a._hover?.idx, top = document.elementFromPoint(x, y)?.tagName
    return { x: Math.round(x), y: Math.round(y), ok: picked === idx && top === "CANVAS" && x > 0 && y > 0 && x < innerWidth && y < innerHeight }
  } finally { a._hover = was }
}, idx)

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
}

test("only a chosen place counts: a roll's landings are free and whole, a map tap is counted and walled", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  expect(await stored(page), "a roll's start counts nothing").toBeNull()
  await seed(page, fakes(30))
  // the allowance spent: a landing a move reaches is still free and whole
  await rollToNewPosition(page, j)
  const roll = await shown(page)
  expect(roll, "past the allowance, a roll landing is whole, and no wall was ever built").toMatchObject({ wall: false, walls: 0 })
  expect(roll.sections, "a roll landing keeps its sections").toBeGreaterThan(2)
  expect(await stored(page), "a roll landing writes nothing").toBe(fakes(30))
  // the same page opened on purpose while it is on screen whole (the entry a search hit and a Browse row call): it stays whole
  const here = (await shown(page)).path
  await page.evaluate((p) => { (window as W).__neural._readArticle(p, true, true, "search") }, here)
  await expect.poll(async () => { await j.advance(50); const s = await shown(page); return { path: s.path, ready: s.ready } }).toEqual({ path: here, ready: "true" })
  await j.readerLayoutSettled()
  expect((await shown(page)).wall, "the page on screen, opened again on purpose, is not walled under the player").toBe(false)
  expect(await stored(page), "and nothing is written").toBe(fakes(30))
  // a map tap on a dealt move's orb stages that place: a chosen page, and past the allowance it is walled
  const target = await page.evaluate(() => { const a = (window as W).__neural; return (a.optionIdxs || []).slice() as number[] })
  let at: Awaited<ReturnType<typeof nodePoint>> | null = null, idx = -1
  for (const i of target) { const p = await nodePoint(page, i); if (p.ok) { at = p; idx = i; break } }
  expect(at, "premise: a dealt move's orb is pressable on the map").not.toBeNull()
  const site = await page.evaluate((i) => { const a = (window as W).__neural; return "/" + a._pageSlug(a.siteIdOf(a.nodes[i].id)) }, idx)
  await page.mouse.click(at!.x, at!.y)
  await expect.poll(async () => { await j.advance(100); const s = await shown(page); return { ready: s.ready, path: s.path?.replace(/\/(Top|Bottom|Attacker|Defender)$/, "") } },
    { timeout: 20_000, message: "the tap lands on the pressed place and its page renders" }).toEqual({ ready: "true", path: site })
  expect((await shown(page)).wall, "a map tap past the allowance is walled").toBe(true)
  expect(await stored(page), "a walled page is not counted").toBe(fakes(30))
})

test("countRollLandings turns it over: a roll landing then counts", async ({ page }) => {
  const j = journey(page)
  await j.boot("/?meter=on")
  await landMountTop(page, j)
  await page.evaluate(() => { (window as W).__neural._meterCfg.countRollLandings = true })
  await seed(page, fakes(29))
  await rollToNewPosition(page, j)
  const s = await shown(page), p = JSON.parse((await stored(page))!).p as string[]
  expect(s, "counted: the last new page, whole, and it says so").toMatchObject({ wall: false, left: "0" })
  expect(p.length, "the roll landing is counted").toBe(30)
  expect(p[29], "by its site").toMatch(/^\/Positions\/(Knee-on-Belly|Mount)$/)
})

test("the wall's one action is reachable where it sits at 390x631, and Keep playing brings the game into view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 631 })
  const j = journey(page)
  await j.boot("/")
  await seed(page, fakes(30))
  await arrive(page, j, "/Submissions/Americana")
  await page.evaluate(() => document.querySelector("[data-meter-action]")!.scrollIntoView({ block: "center" }))
  await j.readerLayoutSettled()
  const grid = await page.evaluate(() => {
    const b = document.querySelector("[data-meter-action]") as HTMLElement, r = b.getBoundingClientRect(), miss: string[] = []
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) {
      // 3px in: the button's corners are rounded (8px), and a point outside the curve is rightly not the button's
      const x = r.left + 3 + (r.width - 6) * i / 4, y = r.top + 3 + (r.height - 6) * k / 2, e = document.elementFromPoint(x, y)
      if (!e || !(e === b || b.contains(e))) miss.push(`${Math.round(x)},${Math.round(y)}: ${e?.tagName}.${(e as HTMLElement)?.className}`)
    }
    return { miss, h: r.height, w: r.width }
  })
  expect(grid.miss, "every sampled point of the button, its edges included, is the button's").toEqual([])
  expect(grid.h, "a 44px target").toBeGreaterThanOrEqual(44)
  await j.clickByMouse("[data-meter-action]", "Keep playing")
  await expect.poll(() => page.evaluate(() => {
    const a = (window as W).__neural, r = a._reader, g = r.game.getBoundingClientRect().top - r.root.getBoundingClientRect().top
    const card = a._landEl?.getBoundingClientRect()
    return { gameAtTop: Math.abs(g) <= 8, cardInView: !!card && card.bottom > 0 && card.top < innerHeight }
  }), { message: "Keep playing: the game block at the reader's top, the question card in view" }).toEqual({ gameAtTop: true, cardInView: true })
  expect(await stored(page), "Keep playing writes nothing").toBe(fakes(30))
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
