import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { NG_FOLD } from "../../neural/src/fold.src.js"
import { openChoiceVideo } from "../fixtures/video-cards"

// THE SPACE ABOVE THE MOVES, A TEST OF TWO (v1.432.0): neural/src/fold.src.js holds the draw and the pick, `_readerBand` the map's share,
// `layoutNow` the order under the moves. Real content: a video is only there with it.
//   1. a new device on an article: its group's page from the first frame on, nothing moves for the draw, and one event   2. `today` is the page
//   as it was   3. the same group on every later page, told once   4. what is not counted, and the look link   5. a question taken up
//   6. a live catch keeps today's page   7. every other pick the table can hold   8. a story keeps today's page   9. a film opened is told
//   from every other press by `data-film-play`: it stands on whatever opens one, a move card's too, and on nothing else
// The units (tests/fold.test.mjs) hold whom it draws and the sums. Mutants: the rows `fold-*` of tests/artifacts/neural_app_mutants.mjs.
type W = any
const PLACE = "/Positions/Side-Control/Top", READY = '[data-reader][data-reader-ready="true"]', U = { today: 0.1, moves: 0.9 }, SIZES = [[390, 631], [1280, 800]] as const

/** What the page draws, frame by frame from its first: the map's share, and where the moves were laid out. */
const watch = () => {
  const w = window as W, log = (w.__seen = { bands: [] as number[], moves: [] as number[] }), add = (list: number[], n: number) => { if (list.at(-1) !== n) list.push(n) }
  const look = () => { requestAnimationFrame(look); const a = w.__neural; if (!a?.cam || !a.nodes) return; add(log.bands, Math.round(a._readerBand().height)); const row = a.optionsRef.current; if (row?.dataset.readerGamePart && row.offsetHeight > 99) add(log.moves, Math.round(row.offsetTop)) }
  requestAnimationFrame(look)
}
/** Every start script stays with the page, so each works on the storage once, at the load it was made for (`nth`). */
let opened = 0
/** `u`: the draw of a new device; `stored`: what the device holds. `library`: the statistics' library is there, or only its queue. */
async function open(page: Page, [width, height]: readonly [number, number], { path = PLACE, u, stored = {}, library = true, keep = false, intro, ...boot }: Record<string, any> = {}) {
  await page.setViewportSize({ width, height }); await page.emulateMedia({ reducedMotion: "reduce" }); const j = journey(page)
  await j.boot(path, { ...boot, preserveStorage: keep, beforeNavigate: async () => {
    await page.route("**/static/neural/content/*.json", (r) => r.continue())
    await page.addInitScript(({ u, stored, library, keep, intro, nth }) => {
      const w = window as W, q: any = (w.posthog = []), told = (...c: any[]) => { sessionStorage.setItem("__told", JSON.stringify([...JSON.parse(sessionStorage.getItem("__told") || "[]"), c])) }
      w.__NG_FOLD__ = u != null; w.__NG_INTRO__ = !!intro; w.__NEURAL_RIG = { ...(u != null && { fold: [u] }), ...(intro && { onboarding: [intro] }) }
      Object.assign(q, { capture: told, register: () => {}, config: {}, set_config: () => {}, ...(library && { __loaded: true }) })
      if (nth <= Number(sessionStorage.getItem("__nth"))) return; sessionStorage.setItem("__nth", String(nth))
      if (!keep) { sessionStorage.removeItem("__told"); for (const k of Object.keys(localStorage)) if (/^bjj/.test(k)) localStorage.removeItem(k) } for (const k in stored) localStorage.setItem(k, stored[k])
    }, { u, stored, library, keep, intro, nth: ++opened })
    await page.addInitScript(watch)
  } })
  return j
}
async function article(page: Page, size: readonly [number, number], opts: Record<string, any> = {}) {
  const j = await open(page, size, opts); await expect(page.locator(READY)).toBeVisible(); await expect(page.locator("#reader-hand-body [data-tech]").first()).toBeVisible(); await expect(page.locator(".ng-reader-media-home")).toBeVisible(); await j.readerLayoutSettled(); return j
}
type Box = { l: number; t: number; r: number; b: number }
const look = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, r = a._reader, box = (e: Element | null) => { if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === "hidden") return null; const q = e.getBoundingClientRect(); return q.height > 1 ? { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) } : null }
  const cards = [...document.querySelectorAll("#reader-hand-body [data-tech]")].map(box) as any[]
  return { group: a._foldG ?? null, band: Math.round(r.nodeBand.height), hand: box(a.optionsRef.current), first: cards[0], film: box(document.querySelector(".ng-reader-media-home")), name: box(document.querySelector(".ng-reader-media-home .ng-current-title")),
    card: box(a._landEl), asking: !!a._landEl?.hasAttribute("data-land-ask"), tiles: ([...r.body.children] as Element[]).map(box).filter(Boolean) as any[], scroll: r.root.scrollTop }
}) as Promise<{ group: string | null; band: number; hand: Box; first: Box; film: Box | null; name: Box | null; card: Box | null; asking: boolean; tiles: Box[]; scroll: number }>
/** the question's line is scrolled to where a hand reaches it */
const near = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop += a._landEl.getBoundingClientRect().top - innerHeight * 0.4 })
const told = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("__told") || "[]").filter((c: any) => c[0] === "neural_fold_drawn"))
const key = (page: Page) => page.evaluate(() => localStorage.getItem("bjj_fold"))
const over = (p: Box | null, q: Box | null) => !!p && !!q && p.l < q.r - 1 && p.r > q.l + 1 && p.t < q.b - 1 && p.b > q.t + 1
/** No part of the first screen, and no tile of the article, lies on another. (An asking question under the moves stands in their own band, by design.) */
const clash = (s: Awaited<ReturnType<typeof look>>) => { const all: [string, Box | null][] = [["moves", s.hand], ["video", s.film], ["question", s.card], ...s.tiles.map((t, i) => ["tile " + i, t] as [string, Box])]; return all.flatMap(([n, p], i) => all.slice(i + 1).filter(([, q]) => over(p, q)).map(([m]) => n + " on " + m)) }

for (const size of SIZES) test.describe(`${size[0]}x${size[1]}`, () => {
  const pick = NG_FOLD[size[0] > 640 ? "pc" : "phone"] as any, phone = size[0] < 641

  test("a new device meets the page of `moves` from its first frame on, and is counted once", async ({ page }) => {
    await article(page, size, { u: U.moves }); const s = await look(page), seen = await page.evaluate(() => (window as W).__seen)
    expect([s.group, await key(page)], "drawn, and kept").toEqual(["moves", "moves"])
    expect(seen.bands, "one share of the map in every frame, the first one's").toEqual([s.band]); expect(seen.moves, "...and one place for the moves").toHaveLength(1)
    expect(Math.abs(s.film!.t - (size[1] - pick.peek)), "the video peeks out as far as the pick says: " + s.film!.t).toBeLessThanOrEqual(1); expect(s.name!.b, "...far enough to read its name").toBeLessThanOrEqual(size[1])
    expect([s.film!.l, s.film!.r], "the video is as wide as the page's box, which the moves share").toEqual([Math.min(s.first.l, s.film!.l), s.film!.r]); expect(Math.abs(s.film!.l - s.first.l)).toBeLessThanOrEqual(1); if (!phone) expect(s.film!.r - s.film!.l).toBeGreaterThan(800)
    expect(s.card!.r - s.card!.l, "the asking line has its place's whole width").toBeGreaterThan(phone ? 340 : 880)
    expect(s.asking, "premise: the question asks").toBe(true); expect(s.card!.t, "the question comes after the video").toBeGreaterThanOrEqual(s.film!.b); expect(Math.min(...s.tiles.map((t) => t.t)), "...and the article after the question").toBeGreaterThanOrEqual(s.card!.b); expect(clash(s), "nothing lies on anything").toEqual([])
    const t = await told(page); expect(t, "told once").toHaveLength(1); expect(t[0][1], "the draw's words, and its exposure").toEqual({ variant: "neural", app_version: t[0][1].app_version, group: "moves", how: "auto", loaded: true, "$feature/fold": "moves" }); expect(t[0][2], "it does not wait in the library").toEqual({ send_instantly: true })
  })

  test("`today` is the page as it was, and is counted the same way", async ({ page }) => {
    await article(page, size); const was = await look(page); expect([was.group, await key(page), await told(page)], "premise: nobody is drawn in a journey").toEqual([null, null, []])
    await article(page, size, { u: U.today }); const s = await look(page); expect({ ...s, group: null }, "the page of a device nobody drew").toEqual(was); expect(await key(page)).toBe("today")
    const t = await told(page); expect(t, "told once").toHaveLength(1); expect(t[0][1]).toMatchObject({ group: "today", how: "auto", loaded: true, "$feature/fold": "today" })
  })

  test("a question taken up opens where it asked, and nothing above it or beside it moves", async ({ page }) => {
    const j = await article(page, size, { stored: { bjj_fold: "moves" } }); expect(await told(page), "a device drawn before is not told again").toEqual([])
    await near(page); await j.readerLayoutSettled()
    const was = await look(page); expect(was.asking, "premise").toBe(true); await j.clickByMouse("[data-land-ask-go]"); await expect(page.locator("[data-land-ask]")).toHaveCount(0); await j.readerLayoutSettled(); const s = await look(page)
    expect([s.hand.t, s.film!.t, s.film!.b, s.card!.t], "the moves, the video and the question's own top stay").toEqual([was.hand.t, was.film!.t, was.film!.b, was.card!.t]); expect(s.card!.b - s.card!.t, "it is open").toBeGreaterThan(150); expect(clash(s), "nothing lies on the open question").toEqual([])
    if (!phone) { const right = (q: typeof s) => Math.min(...q.tiles.filter((t) => t.l > size[0] / 2).map((t) => t.t)); expect(right(s), "the article beside it stays where it was").toBe(right(was)); expect(right(s), "...and is beside it").toBeLessThan(s.card!.b) }
  })

  test("every other pick the table can hold lays out in its order, and nothing lies on anything", async ({ page }) => {
    const j = await article(page, size, { stored: { bjj_fold: "moves" } })
    for (const ask of ["moves", "video", "off"]) for (const video of phone ? ["full"] : ["right", "mid", "full"]) for (const peek of [pick.peek, 100]) {
      const name = `${ask}, ${video}, ${peek}`; await page.evaluate((row) => { const a = (window as W).__neural; a._fold = () => row; a._reader.layoutNow() }, { peek, ask, video }); await j.readerLayoutSettled(); const s = await look(page)
      expect(clash(s).filter((n) => ask !== "moves" || n !== "question on moves" && n !== "moves on question"), name + ": nothing lies on anything").toEqual([]); expect(s.film!.t, name + ": the video under the moves").toBeGreaterThanOrEqual(s.first.b)
      if (ask === "off") expect(s.card, name + ": no question").toBe(null); else expect(ask === "moves" ? s.card!.b <= s.film!.t || video === "right" : s.card!.t >= s.film!.b, name + ": the question's place").toBe(true)
      if (ask === "off" && video === "right") expect(Math.abs(Math.min(...s.tiles.map((t) => t.t)) - s.film!.t), name + ": the article begins beside the video").toBeLessThan(12)
      if (ask !== "moves") expect(Math.abs(s.film!.t - (size[1] - peek)), name + ": the video's edge").toBeLessThanOrEqual(1)
      if (!phone) { const w = s.film!.r - s.film!.l, mid = (s.film!.r + s.film!.l) / 2; if (video === "right") expect(s.film!.l, name).toBeGreaterThan(size[0] / 2); else { expect(Math.abs(mid - size[0] / 2), name + ": in the middle").toBeLessThanOrEqual(1); expect(video === "mid" ? w : w > 800, name + ": its width").toBe(video === "mid" ? 640 : true) } }
    }
  })
})

test("a question put away: its message has a place of its own, and nothing lies on it, whatever the video's width", async ({ page }) => {
  const j = await article(page, [1280, 800], { stored: { bjj_fold: "moves" } })   // (two columns: at 1000 px there is one, and no right column to stand in)
  await near(page); await j.readerLayoutSettled()
  await j.clickByMouse("[data-land-close]", "the asking line's X")   // (on an open question the first X only folds it back to this line)
  await expect.poll(() => page.evaluate(() => (window as W).__neural.get("landCard", true)), { message: "premise: questions are put away" }).toBe(false)
  // The part's label is on the page only while the message stands in it (reader.src.js): held here as a mouse over it holds it, and let go at the end.
  const hold = (on: boolean) => page.evaluate((on) => { const box = document.querySelector('[data-hidesec-notice="card"]'); box?.dispatchEvent(new PointerEvent(on ? "pointerenter" : "pointerleave", { pointerType: "mouse" })); return !!box }, on)
  expect(await hold(true), "premise: its message stands").toBe(true)
  for (const at of ["right", "mid", "full", "gone"]) {
    if (at === "gone") { await hold(false); await page.mouse.move(2, 2); await page.waitForFunction(() => !document.querySelector("[data-hidesec-notice]"), null, { timeout: 15_000 }) }
    else await page.evaluate((row) => { const a = (window as W).__neural; a._fold = () => row; a._reader.layoutNow() }, { peek: 46, ask: "video", video: at })
    await j.readerLayoutSettled(); const s = await look(page)
    const label = await page.evaluate(() => { const q = (window as W).__neural._reader.gameSections.find((p: any) => p.part === "card").card.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) } })
    expect([s.card, label.b > label.t], at + ": premise, the question is away, and its message there until it goes").toEqual([null, at !== "gone"]); expect(clash(s), at + ": nothing lies on anything").toEqual([])
    if (at === "right") expect(s.film!.l, "premise: the video stands in the right column").toBeGreaterThan(label.l + 100)
    if (at === "gone") expect(Math.abs(s.film!.t + s.scroll - (800 - 46)), "with no question the video looks out as far").toBeLessThanOrEqual(1)
    if (at !== "gone") expect([s.film!, ...s.tiles].filter((t) => over(t, label)), at + ": on its message").toEqual([])
  }
})

for (const size of SIZES) test(`a page without a row of moves is today's page in both groups, at ${size[0]}x${size[1]}`, async ({ page }) => {
  for (const path of ["/Principles/Base", "/Systems/10th-Planet-No-Gi-Guard-System"]) {
    const seen: any[] = []
    for (const g of ["today", "moves"]) { const j = await open(page, size, { path, stored: { bjj_fold: g } }); await expect(page.locator(READY), path).toBeVisible(); await j.readerLayoutSettled(); seen.push(await page.evaluate(() => { const a = (window as any).__neural, r = a._reader; return { hand: (a.optionsRef.current?.offsetHeight || 0) > 99, band: r.nodeBand && Math.round(r.nodeBand.height), article: Math.round(r.articleEl.getBoundingClientRect().top) } })) }
    expect(seen[0].hand, "premise: no moves on " + path).toBe(false); expect(seen[1], path).toEqual(seen[0])
  }
})

test("a device keeps its group on every later page, and is told once", async ({ page }) => {
  await article(page, SIZES[0], { u: U.moves }); expect(await told(page)).toHaveLength(1)
  for (const path of [PLACE, "/Transitions/Knee-Slice-Pass"]) { await article(page, SIZES[0], { path, u: U.today, keep: true }); expect([(await look(page)).group, await key(page), (await told(page)).length], path).toEqual(["moves", "moves", 1]) }
})

test("the library still on its way is said, an article without moves and the front page count nobody, and a look link keeps nothing", async ({ page }) => {
  await article(page, SIZES[0], { u: U.moves, library: false }); expect((await told(page)).map((c: any) => c[1])).toEqual([expect.objectContaining({ group: "moves", loaded: false })]); expect(Object.keys((await told(page))[0][1]), "no exposure of a draw that may be lost").not.toContain("$feature/fold")
  for (const path of ["/Principles/Base", "/"]) { const j = await open(page, SIZES[0], { path, u: U.moves }); await j.advance(500); expect([await key(page), await told(page)], path).toEqual([null, []]) }
  const j = await open(page, SIZES[0], { path: "/Positions/No-Such-Place", u: U.moves }); await expect.poll(() => page.evaluate(() => (window as W).__neural._reader?.nodeBand?.height ?? 0), { message: "premise: the page is laid out" }).toBeGreaterThan(0); await j.advance(1500)
  expect([await page.evaluate(() => (window as W).__neural.optionsRef.current.offsetHeight < 99), await told(page)], "an address with no place behind it has no moves, and counts nobody").toEqual([true, []])
  await article(page, SIZES[0], { path: PLACE + "?fold=moves", u: U.today }); expect([(await look(page)).group, await key(page), await told(page)]).toEqual(["moves", null, []])
})

for (const size of SIZES) test(`a live catch keeps today's page, its question on the first screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const share = async () => page.evaluate(() => { const a = (window as W).__neural, c = a._landEl?.getBoundingClientRect(); return { catch: !!a._defensePressure, band: Math.round(a._reader.nodeBand.height), top: Math.round(c?.top ?? 1e9) } }), all: any[] = []
  for (const g of ["today", "moves"]) {
    const j = await article(page, size, { path: "/Positions/Half-Guard/Bottom", stored: { bjj_fold: g } }); await j.hydrateAll()
    await page.evaluate(() => { const a = (window as W).__neural; a.aiSkill = 0.13; a.maxMoves = 11; for (const [tag, v] of Object.entries({ resolve: [0.999], outcome: [0], "opp-finish": [0], "opp-sub-pick": [0.75], "opp-pick": [0], escape: [0] })) a.rig(tag, v) })
    all.push([(await share()).band]); await j.pick("Half Guard to Back Take"); await j.advanceUntil("caught", 40_000); await expect(page.locator("[data-land-q]")).toBeVisible(); await j.readerLayoutSettled(); all.at(-1).push(await share())
  }
  expect(all[1][0], "premise: before it, the two pages differ").toBeGreaterThan(all[0][0]); expect(all[0][1].catch, "premise: a live catch").toBe(true); expect(all[1][1], "the catch's own page is today's").toEqual(all[0][1]); expect(all[1][1].top, "its question begins on the first screen").toBeLessThan(size[1] - 100)
})

/** the question as it stands, and all that a miss would leave behind */
const state = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, c = a._landEl.getBoundingClientRect(); a._flushSave(); const blob = JSON.parse(localStorage.getItem("bjj-neural-owner:guest:progress")!).blob
  return { path: location.pathname, top: Math.round(c.top), left: a._decision?.remaining ?? null, answered: !!a._landQ.answered, combo: a._combo, reviews: JSON.stringify(blob.srs), named: Object.entries(localStorage).filter(([k, v]) => k !== "bjj_fold" && (k + v).includes("bjj_fold")).length, told: a.beats.map((b: any) => b.beat).filter((b: string) => /^(expiry_warning|land_q_expired|land_q_declined|combo_break)$/.test(b)) } })
/** A question answered right, then a move played, and nothing touched on the page it leads to. */
async function played(page: Page, size: readonly [number, number], g: string) {
  const j = await article(page, size, { stored: { bjj_fold: g } }); await j.hydrateAll(); await j.openQuestion(); await j.clickByMouse(`[data-land-mc-opt="${await page.evaluate(() => (window as W).__neural._mc.correct)}"]`, "the right answer")
  await page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop = 0; a.rig("resolve", [0.001]); a.rig("outcome", [0.01]) }); await j.readerLayoutSettled(); await j.pick("Americana from Side Control")
  for (let i = 0; i < 40 && await page.evaluate(() => { const a = (window as W).__neural; return !/^\/Submissions\/Americana/.test(location.pathname) || !a._landQ || !!a._landAsk }); i++) await j.advance(300)
  await j.readerLayoutSettled(); return j
}

// THE CLOCK OF A QUESTION NOBODY SEES. Once a question was taken up in a tab, every later place puts its own up open, and its clock ran at once:
// in `moves` that was under the window, and a card nobody had seen was written as missed. `today` is the control, by the same presses.
for (const size of SIZES) test(`a question below the window has no clock until it stands on the screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const now = () => state(page), next = (g: string) => played(page, size, g)
  const wait = async () => { for (let i = 0; i < 30; i++) await j.advance(50); const left = (await now()).left; for (let i = 0; i < 8; i++) await j.advance(2000); return left }   // (small steps first: within one `advance` the browser lays nothing out)
  let j = await next("today"), was = await now(); expect([was.path, was.answered, was.top < size[1] - 100], "premise: the next place's question is open, and in `today` on the screen").toEqual(["/Submissions/Americana/from-Side-Control", false, true])
  expect(await wait(), "premise: there its clock begins at once").toBeGreaterThan(11_000); let s = await now(); expect(s.told, "premise: by the same presses its clock runs out in `today`").toEqual(["expiry_warning", "expiry_warning", "expiry_warning", "land_q_expired", "combo_break"]); expect(s.reviews, "...and is written as a miss").not.toBe(was.reviews)

  j = await next("moves"); was = await now(); expect([was.path, was.answered, was.combo], "premise: the same place, the question open").toEqual([s.path, false, 1]); expect(was.top, "premise: under the window").toBeGreaterThan(size[1])
  await wait(); s = await now(); expect(s, "17 seconds on: no clock, no warning, no miss, nothing written").toEqual({ ...was, left: null, told: [] }); expect([s.reviews.length > 20, s.named], "the reviews are saved, and the group in none of what is saved").toEqual([true, 0])
  // thrown past, its last 12 px under the window's top: no more a question one can read
  await page.evaluate(() => { const a = (window as W).__neural, r = a._reader.root; r.scrollTop += a._landEl.getBoundingClientRect().bottom - r.getBoundingClientRect().top - 12 }); await j.advance(50); s = await now(); expect([s.top < 0, s.answered, s.left], "nor does its last edge start one").toEqual([true, false, null]); await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); await j.advance(50)
  // scrolled to as a hand does it, by the wheel over the video; its edge alone, 20 px, is not a question one can read
  const scroll = async (by: number) => { const y = await page.evaluate(() => { const f = document.querySelector(".ng-reader-media-home")!.getBoundingClientRect(); return (Math.max(80, f.top) + Math.min(innerHeight, f.bottom)) / 2 }); await page.mouse.move(size[0] / 2, y); await page.mouse.wheel(0, by); await page.waitForTimeout(80); await j.readerLayoutSettled(); await j.advance(50) }
  while ((s = await now()).top > size[1] - 20) await scroll(Math.min(100, s.top - size[1] + 20)); await j.advance(500); s = await now(); expect([s.top, s.left], "its edge alone starts no clock").toEqual([size[1] - 20, null])
  await scroll(120); s = await now(); expect([s.top, s.answered], "premise: it stands on the screen").toEqual([size[1] - 140, false]); expect(s.left, "the clock begins there, with all its time").toBeGreaterThan(13_300)
  await j.advance(2000); expect(Math.round((s.left! - (await now()).left!) / 100), "...and runs").toBe(20); for (let i = 0; i < 6; i++) await j.advance(2000); expect((await now()).told, "...to its end, before a player who has seen it").toEqual(["expiry_warning", "expiry_warning", "expiry_warning", "land_q_expired", "combo_break"])
})

// A LETTER ANSWERS WHAT STANDS OR HAS STOOD ON THE SCREEN. The same place as above: a letter pressed there answered a question nobody had seen, and wrote it.
for (const size of SIZES) test(`a letter answers no question that has not stood on the screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const press = async (right: boolean) => { const [c, n] = await page.evaluate(() => { const m = (window as W).__neural._mc; return [m.correct, m.n] }); await page.keyboard.press("abc"[right ? c : (c + 1) % n]); await j.advance(200) }
  let j = await played(page, size, "moves"); for (let i = 0; i < 10; i++) await j.advance(50); const was = await state(page); expect([was.answered, was.combo, was.top > size[1]], "premise: an open question under the window").toEqual([false, 1, true])
  await press(false); expect(await state(page), "a wrong letter: nothing is answered, nothing broken, no review written").toEqual(was)
  await near(page); await j.readerLayoutSettled(); await j.advance(50); await press(false); let s = await state(page); expect([s.answered, s.told], "scrolled to, the same letter answers it").toEqual([true, ["combo_break"]]); expect(s.reviews, "...and is written").not.toBe(was.reviews)
  // a page come to by its address, in the same tab: the question is open there too, its clock waits for the first answer, and a letter is one
  for (const g of ["today", "moves"]) {
    j = await article(page, size, { stored: { bjj_fold: g }, keep: true }); await j.hydrateAll(); await j.advance(50); s = await state(page)
    expect([s.path, s.answered, s.left, s.top < size[1] - 100], `premise: in the group ${g} an open question without a clock`).toEqual([PLACE, false, null, g === "today"])
    await press(true); expect((await state(page)).answered, `${g}: a letter answers it only where it can be seen`).toBe(g === "today")
  }
})

for (const size of SIZES) test(`the line being read stands still while a phone's own bars come and go, and another window is composed anew, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size, { stored: { bjj_fold: "moves" } }), to = async (width: number, height: number) => { await page.setViewportSize({ width, height }); await j.readerLayoutSettled() }
  const line = () => page.evaluate(() => { const w = window as W; w.__line ||= [...w.__neural._reader.articleEl.querySelectorAll("p")].find((e: any) => e.getClientRects().length && e.getBoundingClientRect().top > 150); return w.__line.getBoundingClientRect().top })
  await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 1500 }); await j.readerLayoutSettled(); const was = await line(); expect(was, "premise: a line is being read").toBeLessThan(size[1])
  if (size[0] < 641) for (const h of [60, 0, 110, 0]) { await to(size[0], size[1] + h); expect(await line(), `the window ${h} px higher`).toBe(was) }
  // a window made another one is composed anew: its width, or a height no bar explains; a computer's has no such bars, so every height
  await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); const edge = async () => (await look(page)).film!.t
  for (const [w, h] of [[size[0] + 20, size[1] + 60], [size[0] + 20, size[1] + 200], ...(size[0] > 640 ? [[size[0] + 20, size[1] + 90], [size[0] + 20, size[1] - 20]] : [])]) { await to(w, h); expect(Math.abs(await edge() - (h - 46)), `the video looks out of a window of ${w}x${h}`).toBeLessThanOrEqual(1) }
})

test("two tabs opened at once: only the one whose group the device kept is told", async ({ page }) => {
  await page.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (k === "bjj_fold" && !(window as W).__other) { (window as W).__other = 1; setTimeout(() => set.call(localStorage, k, v === "moves" ? "today" : "moves")) } } })   // the other tab's draw, a moment later
  await article(page, SIZES[0], { u: U.moves }); expect([(await look(page)).group, await key(page)], "premise: this page drew one group, and the device kept the other").toEqual(["moves", "today"]); expect(await told(page), "nothing told").toEqual([])
})

for (const g of ["today", "moves"]) test(`whatever opens a film carries data-film-play, and nothing else does, in the group ${g}`, async ({ page }) => {
  const j = await article(page, SIZES[1], { stored: { bjj_fold: g } }); await j.hydrateAll(); const move = (await page.locator("#reader-hand-body [data-tech]").first().getAttribute("data-tech"))!
  await openChoiceVideo(page, move)   // (gives the move a film of its own, and opens it)
  const x = await page.evaluate(() => { const b = document.querySelector(".ng-video-theater .ngClipX")!; return [!!b.closest("[data-film-play]"), !!b.querySelector("[data-film-play]")] }); expect(x, "closing a film is not opening one").toEqual([false, false])
  await j.clickByMouse(".ng-video-theater .ngClipX", "Close the film"); await expect(page.locator(".ng-video-theater")).toHaveCount(0); await j.readerLayoutSettled()
  // every control of the films and of the move cards but the moves themselves is pressed, and what asks for a film is written down in its place
  const seen = await page.evaluate(() => {
    const a = (window as W).__neural, was = a.expandClip, name = (b: Element) => (b.closest("[data-tech]") ? "move card: " : "film: ") + (b.getAttribute("aria-label") || b.textContent!.trim()), all = [...document.querySelectorAll(".ng-landfilm button, [data-tech] button:not(.ng-choice-title-button)")] as HTMLElement[]
    const marked = [...document.querySelectorAll("[data-film-play]")].map(name)   // (read first: a press may put the hand away)
    let opens = false; a.expandClip = () => { opens = true }; const open = all.filter((b) => { opens = false; b.click(); return opens }).map(name); a.expandClip = was
    return { open, marked, pressed: all.length }
  })
  expect([seen.open.some((n) => n.startsWith("film")), seen.open.some((n) => n.startsWith("move card"))], "premise: a film under the moves and one on a move card were opened, of " + seen.pressed).toEqual([true, true]); expect(seen.marked.sort(), "whatever opens a film is marked, and nothing else").toEqual(seen.open.sort())
})

test("a device of this test meets its introduction as any other, and a story keeps today's page while it stands", async ({ page }) => {
  await open(page, SIZES[0], { path: "/", stored: { bjj_fold: "moves" }, intro: 0.6, keepTutorial: true }); await page.evaluate(() => { setInterval(() => { const a = (window as W).__neural; if (a?.nodes?.length && !a.__ngDestroyed) a.advance(50) }, 50) })   // (the harness holds the app's clock)
  const share = () => page.evaluate(() => { const a = (window as W).__neural; return [!!a._fold(), Math.round(a._readerBand().height)] })
  await expect(page.locator("#ng-intro [data-words] h2")).toBeVisible({ timeout: 60_000 }); expect(await share(), "today's page under a story").toEqual([false, 186])
  await page.getByRole("button", { name: "Skip the introduction" }).click(); await expect(page.locator("#ng-intro")).toHaveCount(0); await expect.poll(share).toEqual([true, 257])
})
