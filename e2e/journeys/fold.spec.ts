import { expect, test, type Page } from "@playwright/test"
import { bring } from "../place-framing"
import { journey } from "../dsl"
import { openChoiceVideo } from "../fixtures/video-cards"

// THE SPACE ABOVE THE MOVES (a test of two pages in v1.432.0, the page for everybody since v1.435.0): `NG_SPACE` and `_fold` in neural/src/app.src.jsx
// say how much of the first screen the map takes and where not, `layoutNow` in neural/src/reader.src.js the order under the moves. Real content: a
// video is only there with it.
//   1. the page from its first frame on   2. a question taken up shows its answers; one put away   3. a page without moves, a live catch, a story and a low window
//   keep the question under the moves   4. a question below the window has no clock, and no letter answers it   5. the parts are met in the order they
//   stand in, by Tab, a screen reader and the index, and the paging keys turn the pages down to the question and up from it   6. a phone's own
//   bars   7. a film opened is told from every other press by `data-film-play`: it stands on whatever opens one, a move card's too, and on nothing else
// Gone with the draw (v1.435.0): its groups, its key, its event and the look links; the picks nobody was shown.
// The control in 4 is the page a low window has, asked for by the app's own switch (`before`).
// The units (tests/fold.test.mjs) hold the sums. Mutants: the rows `fold-*` of tests/artifacts/neural_app_mutants.mjs.
type W = any
const PLACE = "/Positions/Side-Control/Top", READY = '[data-reader][data-reader-ready="true"]', PEEK = 46, SIZES = [[390, 631], [1280, 800]] as const

/** What the page draws, frame by frame from its first: the map's share, and where the moves were laid out. */
const watch = () => {
  const w = window as W, log = (w.__seen = { bands: [] as number[], moves: [] as number[] }), add = (list: number[], n: number) => { if (list.at(-1) !== n) list.push(n) }
  const look = () => { requestAnimationFrame(look); const a = w.__neural; if (!a?.cam || !a.nodes) return; add(log.bands, Math.round(a._readerBand().height)); const row = a.optionsRef.current; if (row?.dataset.readerGamePart && row.offsetHeight > 99) add(log.moves, Math.round(row.offsetTop)) }
  requestAnimationFrame(look)
}
/** `intro`: the draw of a newcomer's introduction. */
async function open(page: Page, [width, height]: readonly [number, number], { path = PLACE, keep = false, intro, ...boot }: Record<string, any> = {}) {
  await page.setViewportSize({ width, height }); await page.emulateMedia({ reducedMotion: "reduce" }); const j = journey(page)
  await j.boot(path, { ...boot, preserveStorage: keep, beforeNavigate: async () => {
    await page.route("**/static/neural/content/*.json", (r) => r.continue())
    await page.addInitScript((intro) => { const w = window as W; w.__NG_INTRO__ = !!intro; if (intro) w.__NEURAL_RIG = { onboarding: [intro] } }, intro)
    await page.addInitScript(watch)
  } })
  return j
}
async function article(page: Page, size: readonly [number, number], opts: Record<string, any> = {}) {
  const j = await open(page, size, opts); await expect(page.locator(READY)).toBeVisible(); await expect(page.locator("#reader-hand-body [data-tech]").first()).toBeVisible(); await expect(page.locator(".ng-reader-media-home")).toBeVisible(); await j.readerLayoutSettled(); return j
}
/** the page a low window has, on this one: the question right under the moves */
const before = async (page: Page, j: ReturnType<typeof journey>) => { await page.evaluate(() => { const a = (window as W).__neural; a._fold = () => false; a._reader.layoutNow() }); await j.readerLayoutSettled() }
type Box = { l: number; t: number; r: number; b: number }
const look = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, r = a._reader, box = (e: Element | null) => { if (!e || !e.getClientRects().length || getComputedStyle(e).visibility === "hidden") return null; const q = e.getBoundingClientRect(); return q.height > 1 ? { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) } : null }
  const cards = [...document.querySelectorAll("#reader-hand-body [data-tech]")].map(box) as any[]
  return { band: Math.round(r.nodeBand.height), hand: box(a.optionsRef.current), first: cards[0], film: box(document.querySelector(".ng-reader-media-home")), name: box(document.querySelector(".ng-reader-media-home .ng-current-title")),
    card: box(a._landEl), asking: !!a._landEl?.hasAttribute("data-land-ask"), tiles: ([...r.body.children] as Element[]).map(box).filter(Boolean) as any[], scroll: r.root.scrollTop }
}) as Promise<{ band: number; hand: Box; first: Box; film: Box | null; name: Box | null; card: Box | null; asking: boolean; tiles: Box[]; scroll: number }>
/** the question's line is scrolled to where a hand reaches it */
const near = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop += a._landEl.getBoundingClientRect().top - innerHeight * 0.4 })
const over = (p: Box | null, q: Box | null) => !!p && !!q && p.l < q.r - 1 && p.r > q.l + 1 && p.t < q.b - 1 && p.b > q.t + 1
/** No part of the first screen, and no tile of the article, lies on another. (An asking question under the moves stands in their own band, by design.) */
const clash = (s: Awaited<ReturnType<typeof look>>) => { const all: [string, Box | null][] = [["moves", s.hand], ["video", s.film], ["question", s.card], ...s.tiles.map((t, i) => ["tile " + i, t] as [string, Box])]; return all.flatMap(([n, p], i) => all.slice(i + 1).filter(([, q]) => over(p, q)).map(([m]) => n + " on " + m)) }

for (const size of SIZES) test.describe(`${size[0]}x${size[1]}`, () => {
  const phone = size[0] < 641

  test("the map, the moves and the video's edge fill the first screen, from its first frame on", async ({ page }) => {
    await article(page, size); const s = await look(page), seen = await page.evaluate(() => (window as W).__seen)
    expect(seen.bands, "one share of the map in every frame, the first one's").toEqual([s.band]); expect(seen.moves, "...and one place for the moves").toHaveLength(1)
    expect(Math.abs(s.film!.t - (size[1] - PEEK)), "the video looks out: " + s.film!.t).toBeLessThanOrEqual(1); expect(s.name!.b, "...far enough to read its name").toBeLessThanOrEqual(size[1])
    expect([s.film!.l, s.film!.r], "the video is as wide as the page's box, which the moves share").toEqual([Math.min(s.first.l, s.film!.l), s.film!.r]); expect(Math.abs(s.film!.l - s.first.l)).toBeLessThanOrEqual(1); if (!phone) expect(s.film!.r - s.film!.l).toBeGreaterThan(800)
    expect(s.card!.r - s.card!.l, "the asking line has its place's whole width").toBeGreaterThan(phone ? 340 : 880)
    expect(s.asking, "premise: the question asks").toBe(true); expect(s.card!.t, "the question comes after the video").toBeGreaterThanOrEqual(s.film!.b); expect(Math.min(...s.tiles.map((t) => t.t)), "...and the article after the question").toBeGreaterThanOrEqual(s.card!.b); expect(clash(s), "nothing lies on anything").toEqual([])
  })

  test("a question taken up opens where it asked, and nothing above it or beside it moves", async ({ page }) => {
    const j = await article(page, size)
    await near(page); await j.readerLayoutSettled()
    const was = await look(page); expect(was.asking, "premise").toBe(true); await j.clickByMouse("[data-land-ask-go]"); await expect(page.locator("[data-land-ask]")).toHaveCount(0); await j.readerLayoutSettled(); const s = await look(page)
    expect([s.hand.t, s.film!.t, s.film!.b, s.card!.t], "the moves, the video and the question's own top stay").toEqual([was.hand.t, was.film!.t, was.film!.b, was.card!.t]); expect(s.card!.b - s.card!.t, "it is open").toBeGreaterThan(150); expect(clash(s), "nothing lies on the open question").toEqual([])
    if (!phone) { const right = (q: typeof s) => Math.min(...q.tiles.filter((t) => t.l > size[0] / 2).map((t) => t.t)); expect(right(s), "the article beside it stays where it was").toBe(right(was)); expect(right(s), "...and is beside it").toBeLessThan(s.card!.b) }
  })
})

for (const [width, height] of [[390, 631], [390, 844], [1280, 800]]) test(`a question taken up at the window's lower edge shows its answers, at ${width}x${height}`, async ({ page }) => {
  const j = await article(page, [width, height]); await page.evaluate(() => { const a = (window as W).__neural, r = a._reader.root; r.scrollTop += a._landEl.getBoundingClientRect().bottom - innerHeight + 4 }); await j.readerLayoutSettled()
  const at = () => page.evaluate(() => { const a = (window as W).__neural, v = a._reader.root.getBoundingClientRect(), c = a._landEl.getBoundingClientRect(), all = [...a._landEl.querySelectorAll("[data-land-mc-opt]")].map((b) => b.getBoundingClientRect()).filter((b) => b.height); return { asking: a._landEl.hasAttribute("data-land-ask"), top: c.top - v.top, bottom: c.bottom, first: all[0]?.top, last: all.at(-1)?.bottom, n: all.length, end: Math.min(innerHeight, v.bottom) } })
  expect((await at()).asking, "premise: the line asks").toBe(true); await j.clickByMouse("[data-land-ask-go]"); await expect(page.locator("[data-land-ask]")).toHaveCount(0); const s = await at()   // (in the press itself: no motion to wait for)
  expect(s.n, "premise: it has answers").toBeGreaterThan(1); expect(s.last! <= s.end || Math.abs(s.top - 6) <= 1, `every answer shows, or the card stands at the top of the pane: ${JSON.stringify(s)}`).toBe(true); expect(s.top, "...and the question with them").toBeGreaterThanOrEqual(0)
})

test("a question put away: its message has a place of its own, and nothing lies on it", async ({ page }) => {
  const j = await article(page, [1280, 800])
  await near(page); await j.readerLayoutSettled()
  await j.clickByMouse("[data-land-close]", "the asking line's X")   // (on an open question the first X only folds it back to this line)
  await expect.poll(() => page.evaluate(() => (window as W).__neural.get("landCard", true)), { message: "premise: questions are put away" }).toBe(false)
  // The part's label is on the page only while the message stands in it (reader.src.js): held here as a mouse over it holds it, and let go at the end.
  const hold = (on: boolean) => page.evaluate((on) => { const box = document.querySelector('[data-hidesec-notice="card"]'); box?.dispatchEvent(new PointerEvent(on ? "pointerenter" : "pointerleave", { pointerType: "mouse" })); return !!box }, on)
  expect(await hold(true), "premise: its message stands").toBe(true)
  for (const at of ["there", "gone"]) {
    if (at === "gone") { await hold(false); await page.mouse.move(2, 2); await page.waitForFunction(() => !document.querySelector("[data-hidesec-notice]"), null, { timeout: 15_000 }) }
    await j.readerLayoutSettled(); const s = await look(page)
    const label = await page.evaluate(() => { const q = (window as W).__neural._reader.gameSections.find((p: any) => p.part === "card").card.getBoundingClientRect(); return { l: Math.round(q.left), t: Math.round(q.top), r: Math.round(q.right), b: Math.round(q.bottom) } })
    expect([s.card, label.b > label.t], at + ": premise, the question is away, and its message there until it goes").toEqual([null, at !== "gone"]); expect(clash(s), at + ": nothing lies on anything").toEqual([])
    if (at === "gone") expect(Math.abs(s.film!.t + s.scroll - (800 - PEEK)), "with no question the video looks out as far").toBeLessThanOrEqual(1)
    if (at !== "gone") expect([s.film!, ...s.tiles].filter((t) => over(t, label)), at + ": on its message").toEqual([])
  }
})

for (const size of SIZES) test(`a page without a row of moves has no larger map, at ${size[0]}x${size[1]}`, async ({ page }) => {
  for (const path of ["/Principles/Base", "/Systems/10th-Planet-No-Gi-Guard-System"]) {
    const j = await open(page, size, { path }); await expect(page.locator(READY), path).toBeVisible(); await j.readerLayoutSettled()
    const at = () => page.evaluate(() => { const a = (window as any).__neural, r = a._reader; return { hand: (a.optionsRef.current?.offsetHeight || 0) > 99, band: r.nodeBand && Math.round(r.nodeBand.height), article: Math.round(r.articleEl.getBoundingClientRect().top) } }), was = await at()
    expect(was.hand, "premise: no moves on " + path).toBe(false); await before(page, j); expect(was, path).toEqual(await at())
  }
})

for (const [width, height] of [[844, 390], [1280, 480]]) test(`a window too low for it keeps the question under the moves, at ${width}x${height}`, async ({ page }) => {
  await article(page, [width, height]); const s = await look(page), was = { band: s.band, hand: s.hand, card: s.card }; expect(s.card!.t, "under the moves, in their own band").toBeLessThan(s.film!.t + 1); expect(s.film!.t, "the video no higher than the question").toBeGreaterThanOrEqual(s.hand.t)
  const j = journey(page); await before(page, j); const t = await look(page); expect(was).toEqual({ band: t.band, hand: t.hand, card: t.card })
})

for (const size of SIZES) test(`a live catch has its question under the map, on the first screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const share = async () => page.evaluate(() => { const a = (window as W).__neural, c = a._landEl?.getBoundingClientRect(); return { catch: !!a._defensePressure, band: Math.round(a._reader.nodeBand.height), top: Math.round(c?.top ?? 1e9) } }), all: any[] = []
  for (const g of ["before", "now"]) {
    const j = await article(page, size, { path: "/Positions/Half-Guard/Bottom" }); if (g === "before") await before(page, j); await j.hydrateAll()
    await page.evaluate(() => { const a = (window as W).__neural; a.aiSkill = 0.13; a.maxMoves = 11; for (const [tag, v] of Object.entries({ resolve: [0.999], outcome: [0], "opp-finish": [0], "opp-sub-pick": [0.75], "opp-pick": [0], escape: [0] })) a.rig(tag, v) })
    all.push([(await share()).band]); await j.pick("Half Guard to Back Take"); await j.advanceUntil("caught", 40_000); await expect(page.locator("[data-land-q]")).toBeVisible(); await j.readerLayoutSettled(); all.at(-1).push(await share())
  }
  expect(all[1][0], "premise: before it, the two pages differ").toBeGreaterThan(all[0][0]); expect(all[0][1].catch, "premise: a live catch").toBe(true); expect(all[1][1], "the catch's own page is the one it always had").toEqual(all[0][1]); expect(all[1][1].top, "its question begins on the first screen").toBeLessThan(size[1] - 100)
})

// ITS PAGE IS ITS OWN UNTIL IT IS OVER. The question's own X ended the exception, and the page changed to the usual one under the player: the escapes 212 px
// down at 1440x900, 273 at 390x844, with the clock running and a second X under the pointer, and the message with Undo under the window.
/** Half Guard's bottom, a move played, and caught by it */
async function caught(page: Page, size: readonly [number, number], first?: (j: ReturnType<typeof journey>) => Promise<unknown>) {
  const j = await article(page, size, { path: "/Positions/Half-Guard/Bottom" }); await j.hydrateAll(); await first?.(j)
  await page.evaluate(() => { const a = (window as W).__neural; a.aiSkill = 0.13; a.maxMoves = 11; for (const [tag, v] of Object.entries({ resolve: [0.999], outcome: [0], "opp-finish": [0], "opp-sub-pick": [0.75], "opp-pick": [0], escape: [0] })) a.rig(tag, v) })
  await j.pick("Half Guard to Back Take"); await j.advanceUntil("caught", 40_000); await expect(page.locator("[data-tech]").first()).toBeVisible(); await j.readerLayoutSettled(); return j
}
const stand = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, top = (e: Element | null) => e?.getClientRects().length ? Math.round(e.getBoundingClientRect().top) : null, note = document.querySelector('[data-hidesec-notice="card"]')
  return { caught: !!a._defensePressure, asked: !!a._landEl, band: Math.round(a._reader.nodeBand.height), escapes: top(document.querySelector("[data-tech]")), scroll: a._reader.root.scrollTop, note: note && Math.round(note.getBoundingClientRect().bottom) } })
for (const size of [[390, 631], [390, 844], [1440, 900]] as const) test(`a question put away in a live catch moves no escape, and its Undo is on the screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await caught(page, size), was = await stand(page); expect([was.caught, was.asked], "premise: a live catch, with its question").toEqual([true, true])
  for (let i = 0; i < 2 && await page.evaluate(() => (window as W).__neural.get("landCard", true)); i++) { await j.clickByMouse("[data-land-close]", "the question's X"); await j.advance(50) }   // (an open one folds to its line first)
  await j.readerLayoutSettled(); const s = await stand(page)
  expect([s.caught, s.asked], "premise: the question is away, and the catch goes on").toEqual([true, false])
  expect([s.escapes, s.band, s.scroll], "the escapes, the map's share and the page stand as they did").toEqual([was.escapes, was.band, was.scroll])
  expect(s.note, "the message with Undo is there").not.toBeNull(); expect(s.note!, "...on the screen").toBeLessThanOrEqual(size[1])
  await page.mouse.move(2, 2); await page.waitForFunction(() => !document.querySelector("[data-hidesec-notice]"), null, { timeout: 15_000 }); await j.advance(50); await j.readerLayoutSettled()
  expect((await stand(page)).escapes, "...nor do they move as the message goes").toBe(was.escapes)
  await page.evaluate(() => (window as W).__neural.setLayer("card", true, "settings")); await j.advance(50); await j.readerLayoutSettled(); const back = await stand(page)
  expect([back.asked, back.escapes, back.band], "brought back, it has its place and they have theirs").toEqual([true, was.escapes, was.band])
})
// (an open card pushes the escapes down, 303px at 390x631; answered right or not answered, it folds to its line first, and a missed one goes with one X)
for (const size of [[390, 631], [390, 844]] as const) for (const how of ["missed", "answered right", "opened and not answered"]) test(`a question ${how} in a live catch and put away leaves the escapes where its one line had them, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await caught(page, size), was = await stand(page)
  await j.clickByMouse("[data-land-ask-go]", "Answer for Points"); await j.advance(100); await j.readerLayoutSettled()
  await expect.poll(() => page.evaluate(() => (window as W).__neural._landTapGuard("panic")), { message: "premise: the question's own guard against a double click is over" }).toBe(false)
  expect((await stand(page)).escapes!, "premise: the open card stands over the escapes, and pushes them down").toBeGreaterThan(was.escapes! + 200)
  if (how !== "opened and not answered") {
    const at = await page.evaluate((right) => { const m = (window as W).__neural._mc; return right ? m.correct : (m.correct + 1) % m.n }, how === "answered right")
    await j.clickByMouse(`[data-panic-mc-opt="${at}"]`, how); await j.advance(300); await j.readerLayoutSettled()
  }
  let presses = 0; for (; presses < 3 && (await stand(page)).asked; presses++) { await j.clickByMouse("[data-land-close]", "the question's X"); await j.advance(50); await j.readerLayoutSettled() }
  const s = await stand(page); expect([s.caught, s.asked, presses], "premise: put away, and the catch goes on").toEqual([true, false, how === "missed" ? 1 : 2])
  expect([s.escapes, s.band, s.scroll], "the escapes stand where they stood before the question was opened").toEqual([was.escapes, was.band, was.scroll])
  expect(s.note, "the message with Undo is there").not.toBeNull(); expect(s.note!, "...on the screen").toBeLessThanOrEqual(size[1])
})
test("caught with the questions put away before it: there is none to answer, and the page is the one it was", async ({ page }) => {
  let was: W; const j = await caught(page, [1280, 800], async (j) => { await page.evaluate(() => (window as W).__neural.setLayer("card", false, "settings")); await j.advance(50); await j.readerLayoutSettled(); was = await stand(page) })
  const s = await stand(page); expect([was.caught, s.caught, s.asked], "premise: caught, and nothing asked").toEqual([false, true, false]); expect(s.band, "the map's share").toBe(was.band)
  await page.evaluate(() => (window as W).__neural.setLayer("card", true, "settings")); await j.advance(50); await j.readerLayoutSettled(); expect((await stand(page)).band, "a question asked for in the catch comes to the first screen").toBeLessThan(was.band)
})

// THE ORDER CHANGES WITH THE WINDOW (a zoom to 200 % halves its height), and the question is what is moved in the page for it: taken out and put back it lost
// the keyboard's focus. `moveBefore` never takes it out; a browser without it gives the focus back.
for (const own of [true, false]) for (const size of [[1440, 900], [390, 844]] as const) test(`the focus stays in the question as the order changes, ${own ? "" : "in a browser without moveBefore, "}at ${size[0]}x${size[1]}`, async ({ page }) => {
  if (!own) await page.addInitScript(() => { delete (Element.prototype as W).moveBefore })
  const j = await article(page, size); expect(await page.evaluate(() => "moveBefore" in Element.prototype), "premise").toBe(own)
  const film = () => page.evaluate(() => { const a = (window as W).__neural; return !!(a._reader.game.querySelector(".ng-reader-media-home").compareDocumentPosition(a._landEl) & 4) })
  const turn = async (target: string | null) => {
    await page.evaluate((target) => { const w = window as W, r = w.__neural._reader.root; r.scrollTop = 0; (document.activeElement as HTMLElement)?.blur(); w.__on = target && document.querySelector(target); w.__on?.focus({ preventScroll: true }); w.__told = []
      w.__tell ??= (addEventListener("focusin", (e) => w.__told.push("in " + (e.target === w.__on)), true), addEventListener("focusout", (e) => w.__told.push("out " + (e.target === w.__on)), true), 1) }, target)
    const at: W[] = []
    for (const height of [480, size[1]]) { await page.setViewportSize({ width: size[0], height }); await j.advance(50); await j.readerLayoutSettled(); at.push([await film(), await page.evaluate(() => { const w = window as W; return [w.__neural._reader.root.scrollTop, w.__on ? document.activeElement === w.__on : null] })].flat()) }
    return { at, told: await page.evaluate(() => (window as W).__told as string[]) }
  }
  const check = async (what: string, target: string, none: W) => { const t = await turn(target)
    expect(t.at.map((q) => q[2]), what + " has the focus, in the low window and back in the high one").toEqual([true, true]); expect(t.at.map((q) => q[1]), what + ": the page is scrolled no other way than without a focus").toEqual(none.at.map((q: W) => q[1]))
    expect(t.told, what + ": " + (own ? "told once, as it was given" : "given back at once, each time")).toEqual(own ? [] : ["out true", "in true", "out true", "in true"]) }
  const asking = await turn(null); expect(asking.at.map((q) => q[0]), "premise: in the low window the question comes before the video, and after it again").toEqual([false, true])
  await check("Answer for Points", "[data-land-ask-go]", asking); await check("the line's X", "[data-land-close]", asking)
  await j.openQuestion(); await j.readerLayoutSettled(); const open = await turn(null)
  await check("an answer", '[data-land-mc-opt="1"]', open); await check("the next question's arrow", "[data-land-next]", open)
})

/** the question as it stands, and all that a miss would leave behind */
const state = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, c = a._landEl.getBoundingClientRect(); a._flushSave(); const blob = JSON.parse(localStorage.getItem("bjj-neural-owner:guest:progress")!).blob
  return { path: location.pathname, top: Math.round(c.top), left: a._decision?.remaining ?? null, answered: !!a._landQ.answered, combo: a._combo, reviews: JSON.stringify(blob.srs), told: a.beats.map((b: any) => b.beat).filter((b: string) => /^(expiry_warning|land_q_expired|land_q_declined|combo_break)$/.test(b)) } })
/** A question answered right, then a move played, and nothing touched on the page it leads to. */
async function played(page: Page, size: readonly [number, number], low = false) {
  const j = await article(page, size); if (low) await before(page, j); await j.hydrateAll(); await j.openQuestion(); await j.clickByMouse(`[data-land-mc-opt="${await page.evaluate(() => (window as W).__neural._mc.correct)}"]`, "the right answer")
  await page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop = 0; a.rig("resolve", [0.001]); a.rig("outcome", [0.01]) }); await j.readerLayoutSettled(); await j.pick("Americana from Side Control")
  for (let i = 0; i < 40 && await page.evaluate(() => { const a = (window as W).__neural; return !/^\/Submissions\/Americana/.test(location.pathname) || !a._landQ || !!a._landAsk }); i++) await j.advance(300)
  await j.readerLayoutSettled(); return j
}

// THE CLOCK OF A QUESTION NOBODY SEES. Once a question was taken up in a tab, every later place puts its own up open, and its clock ran at once:
// that is under the window, and a card nobody had seen was written as missed. The page a low window has is the control, by the same presses.
for (const size of SIZES) test(`a question below the window has no clock until it stands on the screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const now = () => state(page), next = (low: boolean) => played(page, size, low)
  const wait = async () => { for (let i = 0; i < 30; i++) await j.advance(50); const left = (await now()).left; for (let i = 0; i < 8; i++) await j.advance(2000); return left }   // (small steps first: within one `advance` the browser lays nothing out)
  let j = await next(true), was = await now(); expect([was.path, was.answered, was.top < size[1] - 100], "premise: the next place's question is open, and there on the screen").toEqual(["/Submissions/Americana/from-Side-Control", false, true])
  expect(await wait(), "premise: there its clock begins at once").toBeGreaterThan(11_000); let s = await now(); expect(s.told, "premise: by the same presses its clock runs out there").toEqual(["expiry_warning", "expiry_warning", "expiry_warning", "land_q_expired", "combo_break"]); expect(s.reviews, "...and is written as a miss").not.toBe(was.reviews)

  j = await next(false); was = await now(); expect([was.path, was.answered, was.combo], "premise: the same place, the question open").toEqual([s.path, false, 1]); expect(was.top, "premise: under the window").toBeGreaterThan(size[1])
  await wait(); s = await now(); expect(s, "17 seconds on: no clock, no warning, no miss, nothing written").toEqual({ ...was, left: null, told: [] }); expect(s.reviews.length, "the reviews are saved").toBeGreaterThan(20)
  // thrown past, its last 12 px under the window's top: no more a question one can read
  await page.evaluate(() => { const a = (window as W).__neural, r = a._reader.root; r.scrollTop += a._landEl.getBoundingClientRect().bottom - r.getBoundingClientRect().top - 12 }); await j.advance(50); s = await now(); expect([s.top < 0, s.answered, s.left], "nor does its last edge start one").toEqual([true, false, null]); await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); await j.advance(50)
  // scrolled to as a hand does it, by the wheel over the video; its edge alone, 20 px, is not a question one can read
  const scroll = async (by: number) => { const y = await page.evaluate(() => { const f = document.querySelector(".ng-reader-media-home")!.getBoundingClientRect(); return (Math.max(80, f.top) + Math.min(innerHeight, f.bottom)) / 2 }); await page.mouse.move(size[0] / 2, y); await page.mouse.wheel(0, by); await page.waitForTimeout(80); await j.readerLayoutSettled(); await j.advance(50) }
  while ((s = await now()).top > size[1] - 20) await scroll(Math.min(100, s.top - size[1] + 20)); await j.advance(500); s = await now(); expect([s.top, s.left], "its edge alone starts no clock").toEqual([size[1] - 20, null])
  // nor 50 px, more than the 46 a page without a video shows of it at arrival: its text is cut off there still
  await scroll(30); await j.advance(500); s = await now(); expect([s.top, s.left], "nor do 50 px of it").toEqual([size[1] - 50, null])
  await scroll(90); s = await now(); expect([s.top, s.answered], "premise: it stands on the screen").toEqual([size[1] - 140, false]); expect(s.left, "the clock begins there, with all its time").toBeGreaterThan(13_300)
  await j.advance(2000); expect(Math.round((s.left! - (await now()).left!) / 100), "...and runs").toBe(20); for (let i = 0; i < 6; i++) await j.advance(2000); expect((await now()).told, "...to its end, before a player who has seen it").toEqual(["expiry_warning", "expiry_warning", "expiry_warning", "land_q_expired", "combo_break"])
})

// A PAGE COMES AT ITS TOP, WHATEVER WAS PRESSED ON THE ONE BEFORE. Once a question was taken up in a tab, every later page puts its own up open. Its card is built at a
// spot of its own, hidden, 188px down the pane, before it is laid out, and a page whose video was there by then took that spot for the place where the question was being
// read and went after it: scrolled by 425 to 1,019px, the map gone. Found by pressing the preview. On the tests' clock the win chances are finished at once, and the
// question was laid out before the video came: they take 0.9 s here, as they do for a player.
const slow = (page: Page, ms = 900) => page.evaluate((ms) => { const a = (window as W).__neural, o = a._odds, { ready, finish } = o, wait = a._waitForOdds; o.ready = o.finish = () => false
  a._waitForOdds = (...x: any[]) => { const r = wait.apply(a, x); if (r) setTimeout(() => { Object.assign(o, { ready, finish }); delete a._waitForOdds; a._oddsLanding?.() }, ms); return r } }, ms)
/** a press on the article's link to `to`, one that stands on one line: the middle of its box is then on it */
const link = async (page: Page, j: ReturnType<typeof journey>, to: string) => {
  await page.evaluate((to) => { const all = [...document.querySelectorAll<HTMLAnchorElement>("[data-reader-body] a[href]")]; all.forEach((e) => e.removeAttribute("data-go")); const it = all.find((e) => new URL(e.href).pathname === to && e.getClientRects().length === 1); it?.setAttribute("data-go", ""); it?.scrollIntoView({ block: "center" }) }, to)
  await j.readerLayoutSettled(); await slow(page); await j.clickByMouse("[data-go]", "a link to " + to); return to
}
const SIDE = "/Positions/Side-Control", KNEE = "/Positions/Knee-on-Belly"   // each has a link to the other
const WAYS: Record<string, (page: Page, j: ReturnType<typeof journey>) => Promise<string>> = {
  // (its question and its video come between two frames, as on a busy phone: laid out one after the other, the video is in its place before the question is)
  "a page not seen, by a link,": async (page, j) => {
    await page.evaluate(() => { const a = (window as W).__neural, r = a._reader, lay = r.layoutNow, q = a._landEl, film = a._landFilmEl, is = (now: unknown, was: unknown) => !!now && now !== was; r.layoutNow = function (...x: any[]) { const both = +is(a._landEl, q) + +is(a._landFilmEl, film); if (both === 1) return; if (both) r.layoutNow = lay; return lay.apply(r, x) } })
    return link(page, j, KNEE)
  },
  "a page seen before, by a link,": async (page, j) => { await came(page, j, await link(page, j, KNEE)); return link(page, j, SIDE) },
  "a page seen before, by the search,": async (page, j) => {
    await came(page, j, await link(page, j, KNEE)); await slow(page); await j.clickByMouse(".ng-search", "the search icon"); await page.keyboard.type("Side Control", { delay: 20 })
    await expect(page.locator("[data-search-row]").first()).toBeVisible(); await page.keyboard.press("Enter"); return SIDE
  },
  "a place seen before, by a move played,": async (page, j) => {
    await came(page, j, await link(page, j, KNEE)); await came(page, j, await link(page, j, SIDE))
    await page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop = 0; a.rig("resolve", [0.001]); a.rig("outcome", [0.01]) }); await j.readerLayoutSettled(); await slow(page); await j.pick("Knee on Belly"); return KNEE
  },
}
/** the page at `to` is there, its question and its video with it */
async function came(page: Page, j: ReturnType<typeof journey>, to: string, film = true) {
  const there = () => page.evaluate(({ to, film }) => { const a = (window as W).__neural, r = a._reader; return r.root.dataset.readerReady === "true" && r.path.startsWith(to) && location.pathname.startsWith(to) && !!a._landEl && !a._landEl.hasAttribute("data-reader-pending") && !!document.querySelector("#reader-hand-body [data-tech]") && (!film || !!a._landFilmEl?.getClientRects().length) }, { to, film })
  for (let i = 0; i < 400 && !await there(); i++) { await j.advance(40); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))) }
  expect(await there(), "premise: the page at " + to + " is there, with its question" + (film ? " and its video" : "")).toBe(true); await j.readerLayoutSettled()
}
for (const size of [[390, 691], [1440, 900]] as const) for (const [way, go] of Object.entries(WAYS)) test(`after a question was taken up, ${way} comes at its top, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size); await j.openQuestion(); await j.tapGuardSettled(); await came(page, j, await go(page, j))
  const s = await look(page); expect(s.asking, "premise: its question lies open").toBe(false)
  expect([s.scroll, Math.abs(s.film!.t - (size[1] - PEEK)) <= 1], "the page stands at its top, the moves at the bottom of the first screen").toEqual([0, true])
})

// What that hold is for stays, from the press on: no frame has drawn the open question yet, and the video comes in over it. Scrolled back up, where 46 px of the same
// question look out at the foot of the first screen, nobody is reading it: held there, the page would go down by the video's height.
for (const size of [[390, 691], [1440, 900]] as const) for (const back of [false, true]) test(`a question taken up ${back ? "and scrolled back from lets the video in under the moves" : "stands still under a video that comes in the same moment"}, at ${size[0]}x${size[1]}`, async ({ page }) => {
  await page.setViewportSize({ width: size[0], height: size[1] }); await page.emulateMedia({ reducedMotion: "reduce" }); const j = journey(page); await j.boot(PLACE); await j.readerLayoutSettled()
  await page.route("**/static/neural/content/*.json", (r) => r.continue())   // (from here on: the harness's own answer to the page was that there are none)
  const s = await page.evaluate(async (back) => {
    const a = (window as W).__neural, r = a._reader, key = a.deckKeyFor(a.nodes[a._landIdx]).key, decks = await (await fetch(a._dataBase() + "content/" + a.qhash(key) + ".json")).json()
    const top = () => Math.round(a._landEl.getBoundingClientRect().top), film = () => Math.round(a._landFilmEl?.getClientRects()[0]?.height || 0), was = { film: film(), ask: !!a._landAsk, seen: !!a._landQ.seen }
    r.root.scrollTop += top() - Math.round(innerHeight * .4); r.layoutNow(); a._landEl.querySelector("[data-land-ask-text]").click(); r.layoutNow(); if (back) { r.root.scrollTop = 0; r.layoutNow() } const at = top()
    window.NG_CONTENT = { decks } as W; a.onContentReady(); r.layoutNow(); return { was, open: !a._landAsk, at, film: film(), now: top(), scroll: r.root.scrollTop }
  }, back)
  expect(s.was, "premise: a page without its video, the question not taken up").toEqual({ film: 0, ask: true, seen: false }); expect([s.open, s.film > 200], "premise: taken up, and the video is there").toEqual([true, true])
  if (back) { expect(size[1] - s.at, "premise: its edge looks out").toBe(PEEK); expect([s.scroll, s.now > size[1]], "the page stays at its top, the question goes under the window").toEqual([0, true]); return }
  expect(s.at > 100 && s.at < size[1] - 100, "premise: on the screen").toBe(true); expect(Math.abs(s.now - s.at), "the question stands where it was pressed").toBeLessThanOrEqual(1)
})

// The same on a page come to by a link, where no frame says that a question was seen: its video takes longer than the 0.8 s the page waits for it. Scrolled to and
// answered, in a tab where one was taken up before (a video whose file comes before the answer gets its place with it); or at the top of the page with the moves put
// away, where the question stands in the window: answered, or taken up there.
const LATE = { "scrolled to and answered": [0, 1, 0], "scrolled to, answered with its video's file in,": [0, 1, 1], "answered at the top, the moves put away,": [1, 1, 0], "taken up at the top, the moves put away,": [1, 0, 0] }
for (const size of [[390, 691], [1440, 900]] as const) for (const [how, [top, answer, first]] of Object.entries(LATE)) test(`on a page come to by a link, a question ${how} stands still under its late video, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size); let go = () => {}; const gate = new Promise<void>((r) => (go = r)); await page.route("**/static/neural/content/*.json", async (r) => { await gate; await r.continue() })
  if (answer) { await j.openQuestion(); await j.tapGuardSettled() }
  if (top) await page.evaluate(() => (window as W).__neural.setLayer("hand", false, "x"))
  await came(page, j, await link(page, j, KNEE), false); if (!top) await near(page); await j.readerLayoutSettled()
  const at = () => page.evaluate(() => { const a = (window as W).__neural; return { q: Math.round(a._landEl.getBoundingClientRect().top), made: !!a._landFilmEl, film: Math.round(a._landFilmEl?.getClientRects()[0]?.height || 0), ask: !!a._landAsk, answered: !!a._landQ?.answered, scroll: Math.round(a._reader.root.scrollTop) } })
  const come = async (what: "made" | "film") => { go(); for (let i = 0; i < 200 && !(await at())[what]; i++) { await j.advance(40); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))) } }
  if (first) await come("made"); const was = await at()
  expect([was.made, was.film, was.ask, was.answered, was.scroll > 0, was.q > 60 && was.q < size[1] - 100], "premise: a question on the screen, its video not there").toEqual([!!first, 0, !answer, false, !top, true])
  await j.clickByMouse(answer ? "[data-land-mc-opt]" : "[data-land-ask-text]", "the question"); await come("film"); await j.readerLayoutSettled(); const now = await at()
  expect([now.film > 200, now.ask, now.answered], "premise: pressed, and the video is there").toEqual([true, false, !!answer]); expect(Math.abs(now.q - was.q), `the question stands where it was pressed (${was.q}, now ${now.q})`).toBeLessThanOrEqual(2)
})

// ...and one that is only being read, nothing pressed: the video whose file is in gets its place with the next layout, here as a phone's bars go and the window grows.
for (const size of [[390, 691], [1440, 900]] as const) test(`on a page come to by a link, a question scrolled to and read stands still as its late video gets its place, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size); let go = () => {}; const gate = new Promise<void>((r) => (go = r)); await page.route("**/static/neural/content/*.json", async (r) => { await gate; await r.continue() })
  await j.openQuestion(); await j.tapGuardSettled(); await came(page, j, await link(page, j, KNEE), false); await near(page); await j.readerLayoutSettled(); go()
  const at = () => page.evaluate(() => { const a = (window as W).__neural; return { q: Math.round(a._landEl.getBoundingClientRect().top), made: !!a._landFilmEl, film: (a._landFilmEl?.getClientRects()[0]?.height || 0) > 200, answered: !!a._landQ?.answered } })
  for (let i = 0; i < 200 && !(await at()).made; i++) { await j.advance(40); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))) }
  const was = await at(); expect({ ...was, q: 0 }, "premise: the file is in, the video has no place yet").toEqual({ q: 0, made: true, film: false, answered: false })
  await page.setViewportSize({ width: size[0], height: size[1] + 56 }); await expect.poll(async () => (await at()).film, "premise: the video is there").toBe(true); await j.readerLayoutSettled()
  expect(Math.abs((await at()).q - was.q), "the question stands where it was read").toBeLessThanOrEqual(2)
})

// ...and where nobody has touched the page, the page keeps its top and the question goes down: with the moves put away it stands in the window at once.
for (const size of [[390, 691], [1440, 900]] as const) test(`on a page come to by a link, nothing touched, the moves put away, the page keeps its top under its late video, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size); let go = () => {}; const gate = new Promise<void>((r) => (go = r)); await page.route("**/static/neural/content/*.json", async (r) => { await gate; await r.continue() })
  await j.openQuestion(); await j.tapGuardSettled(); await page.evaluate(() => (window as W).__neural.setLayer("hand", false, "x")); await came(page, j, await link(page, j, KNEE), false)
  const at = () => page.evaluate(() => { const a = (window as W).__neural; return { q: Math.round(a._landEl.getBoundingClientRect().top), film: (a._landFilmEl?.getClientRects()[0]?.height || 0) > 200, scroll: Math.round(a._reader.root.scrollTop) } })
  const was = await at(); expect([was.film, was.scroll, was.q < size[1] - 100], "premise: its question in the window, its video not there").toEqual([false, 0, true])
  go(); for (let i = 0; i < 200 && !(await at()).film; i++) { await j.advance(40); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))) }
  await j.readerLayoutSettled(); const now = await at(); expect(now.film, "premise: the video is there").toBe(true); expect(now.scroll, "the page keeps its top").toBe(0)
})

// A CARD THAT IS STILL BEING BUILT IS NO PLACE TO READ. It lies hidden 188px down the pane until the pass that publishes it. On a page that is scrolled already the
// page went after it from there: to 720 and 1,019px, as the player's own place was pressed on the map again, and for a frame as a move was played.
for (const size of [[390, 691], [1440, 900]] as const) for (const move of [false, true]) test(`a page scrolled a little ${move ? "never goes further down as a move is played" : "stays there as its own place is pressed on the map"}, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size); await j.openQuestion(); await j.tapGuardSettled(); await page.evaluate(() => { const a = (window as W).__neural; a._reader.root.scrollTop = 150; a.rig("resolve", [0.001]); a.rig("outcome", [0.01]) }); await j.readerLayoutSettled(); await slow(page)
  // every pass of the page's layout from here on, whether or not a frame shows it
  await page.evaluate(() => { const w = window as W, r = w.__neural._reader, lay = r.layoutNow; w.__tops = [Math.round(r.root.scrollTop)]; w.__card = w.__neural._landEl; r.layoutNow = function (...x: any[]) { const o = lay.apply(r, x); w.__tops.push(Math.round(r.root.scrollTop)); return o } })
  const tops = () => page.evaluate(() => (window as W).__tops as number[]); expect(await tops(), "premise: scrolled a little").toEqual([150])
  if (move) { await j.pick("Americana from Side Control"); await came(page, j, "/Submissions/Americana/from-Side-Control") } else {
    await bring(page, j, { x: size[0] / 2, y: 150 })   // (the scrolled page lies over the foot of the map, where the place may stand)
    const p = await page.evaluate(() => { const a = (window as W).__neural, r = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, n = a.nodes[a.currentPos], x = r.left + a.W / 2 + (n.x - a.cam.cx) * s, y = r.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s; return { x, y, bare: a._onMap(document.elementFromPoint(x, y)) } })
    expect(p.bare, "premise: the place is there to press").toBe(true); await page.mouse.click(p.x, p.y)
    const dealt = () => page.evaluate(() => { const w = window as W, a = w.__neural; return a._landEl && a._landEl !== w.__card && !a._landEl.hasAttribute("data-reader-pending") && !!a._landFilmEl?.getClientRects().length })
    for (let i = 0; i < 300 && !await dealt(); i++) { await j.advance(40); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => setTimeout(r)))) }
    expect(await dealt(), "premise: the place is dealt again").toBe(true); await j.readerLayoutSettled(); expect((await tops()).at(-1), "the page stands where it was").toBe(150)
  }
  expect(Math.max(...await tops()), "no pass took the page further down").toBeLessThanOrEqual(150)
})

// A LETTER ANSWERS WHAT STANDS OR HAS STOOD ON THE SCREEN. The same place as above: a letter pressed there answered a question nobody had seen, and wrote it.
for (const size of SIZES) test(`a letter answers no question that has not stood on the screen, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const press = async (right: boolean) => { const [c, n] = await page.evaluate(() => { const m = (window as W).__neural._mc; return [m.correct, m.n] }); await page.keyboard.press("abc"[right ? c : (c + 1) % n]); await j.advance(200) }
  let j = await played(page, size); for (let i = 0; i < 10; i++) await j.advance(50); const was = await state(page); expect([was.answered, was.combo, was.top > size[1]], "premise: an open question under the window").toEqual([false, 1, true])
  await press(false); expect(await state(page), "a wrong letter: nothing is answered, nothing broken, no review written").toEqual(was)
  await near(page); await j.readerLayoutSettled(); await j.advance(50); await press(false); let s = await state(page); expect([s.answered, s.told], "scrolled to, the same letter answers it").toEqual([true, ["combo_break"]]); expect(s.reviews, "...and is written").not.toBe(was.reviews)
  // a page come to by its address, in the same tab: the question is open there too, its clock waits for the first answer, and a letter is one
  for (const low of [true, false]) {
    j = await article(page, size, { keep: true }); if (low) await before(page, j); await j.hydrateAll(); await j.advance(50); s = await state(page)
    expect([s.path, s.answered, s.left, s.top < size[1] - 100], "premise: an open question without a clock, on the screen only under the moves").toEqual([PLACE, false, null, low])
    await press(true); expect((await state(page)).answered, "a letter answers it only where it can be seen").toBe(low)
  }
})

for (const size of SIZES) test(`the line being read stands still while a phone's own bars come and go, and another window is composed anew, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size), to = async (width: number, height: number) => { await page.setViewportSize({ width, height }); await j.readerLayoutSettled() }
  const line = () => page.evaluate(() => { const w = window as W; w.__line ||= [...w.__neural._reader.articleEl.querySelectorAll("p")].find((e: any) => e.getClientRects().length && e.getBoundingClientRect().top > 150); return w.__line.getBoundingClientRect().top })
  await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 1500 }); await j.readerLayoutSettled(); const was = await line(); expect(was, "premise: a line is being read").toBeLessThan(size[1])
  if (size[0] < 641) for (const h of [60, 0, 110, 0]) { await to(size[0], size[1] + h); expect(await line(), `the window ${h} px higher`).toBe(was) }
  // a window made another one is composed anew: its width, or a height no bar explains; a computer's has no such bars, so every height
  await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); const edge = async () => (await look(page)).film!.t
  for (const [w, h] of [[size[0] + 20, size[1] + 60], [size[0] + 20, size[1] + 200], ...(size[0] > 640 ? [[size[0] + 20, size[1] + 90], [size[0] + 20, size[1] - 20]] : [])]) { await to(w, h); expect(Math.abs(await edge() - (h - PEEK)), `the video looks out of a window of ${w}x${h}`).toBeLessThanOrEqual(1) }
})

test("whatever opens a film carries data-film-play, and nothing else does", async ({ page }) => {
  const j = await article(page, SIZES[1]); await j.hydrateAll(); const move = (await page.locator("#reader-hand-body [data-tech]").first().getAttribute("data-tech"))!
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

test("a story keeps the question under the moves while it stands", async ({ page }) => {
  await open(page, SIZES[0], { path: "/", intro: 0.6, keepTutorial: true }); await page.evaluate(() => { setInterval(() => { const a = (window as W).__neural; if (a?.nodes?.length && !a.__ngDestroyed) a.advance(50) }, 50) })   // (the harness holds the app's clock)
  const share = () => page.evaluate(() => { const a = (window as W).__neural; return [!!a._fold(), Math.round(a._readerBand().height)] })
  await expect(page.locator("#ng-intro [data-words] h2")).toBeVisible({ timeout: 60_000 }); expect(await share(), "the map's share under a story").toEqual([false, 186])
  await page.getByRole("button", { name: "Skip the introduction" }).click(); await expect(page.locator("#ng-intro")).toHaveCount(0); await expect.poll(share).toEqual([true, 257])
})

// THE PARTS ARE MET AS THEY STAND. The page's own order was moves, question, video while the video stood under the question.
for (const size of [[390, 631], [1440, 900]] as const) test(`Tab, a screen reader and the index meet moves, video, question, article, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size), parts = () => page.evaluate(() => {
    const a = (window as W).__neural, r = a._reader, at: [string, Element][] = [["moves", a.optionsRef.current], ["video", r.mediaHome], ["question", a._landEl], ["article", r.articleEl]]
    const page = at.sort((x, y) => (x[1].compareDocumentPosition(y[1]) & 4 ? -1 : 1)).map(([n]) => n).join()
    const top = at.filter(([n]) => n !== "article").sort((x, y) => x[1].getBoundingClientRect().top - y[1].getBoundingClientRect().top).map(([n]) => n).join()
    return { page, top, index: [...r.contents.querySelectorAll("[data-section-link]")].slice(0, 3).map((e: any) => e.textContent).join() }
  })
  expect(await parts(), "as they stand").toEqual({ page: "moves,video,question,article", top: "moves,video,question", index: "Moves,Video,Questions" })
  // Tab itself, from the last move's own controls on: into the video, then the question
  await page.evaluate(() => { const all = [...document.querySelectorAll("#reader-hand-body button")].filter((b: any) => b.offsetParent && b.tabIndex >= 0) as HTMLElement[]; all.at(-1)!.focus() })
  const met: string[] = []
  for (let i = 0; i < 40 && met.at(-1) !== "question"; i++) { await page.keyboard.press("Tab"); const at = await page.evaluate(() => { const a = (window as W).__neural, e = document.activeElement!; return a._reader.mediaHome.contains(e) ? "video" : a._landEl.contains(e) ? "question" : a._reader.articleEl.contains(e) ? "article" : "" }); if (at && at !== met.at(-1)) met.push(at) }
  expect(met, "Tab goes through the video to the question").toEqual(["video", "question"])
  // a window made too low: the question stands under the moves, and is met there; and back
  const film = await page.evaluate(() => { const w = window as W; w.__film = w.__neural._landFilmEl; return !!w.__film })
  await page.setViewportSize({ width: size[0], height: 480 }); await j.readerLayoutSettled(); expect(await parts(), "in a low window").toMatchObject({ page: "moves,question,video,article", index: "Moves,Questions,Video" })
  await page.setViewportSize({ width: size[0], height: size[1] }); await j.readerLayoutSettled(); expect(await parts(), "...and back").toMatchObject({ page: "moves,video,question,article", index: "Moves,Video,Questions" })
  await page.evaluate(() => { (window as W).__neural._reader.root.scrollTop = 0 }); await j.readerLayoutSettled(); expect(Math.abs((await look(page)).film!.t - (size[1] - PEEK)), "the video looks out as before").toBeLessThanOrEqual(1)
  expect([film, await page.evaluate(() => (window as W).__film === (window as W).__neural._landFilmEl)], "the video itself never moved").toEqual([true, true])
})

test("a hand narrower than the page: the asking line keeps the video's edges, at 1440x900", async ({ page }) => {
  await article(page, [1440, 900], { path: "/Submissions/Armbar" }); const s = await look(page), label = await page.evaluate(() => (window as W).__neural.optionsRef.current.firstElementChild.getBoundingClientRect().left)
  expect(label - s.film!.l, "premise: the moves' label stands further in than the video").toBeGreaterThan(20); expect(Math.abs(s.card!.l - s.film!.l), "it begins at the video's edge").toBeLessThanOrEqual(2); expect(s.card!.r, "and ends inside the page").toBeLessThanOrEqual(s.film!.r + 1)
})

for (const size of SIZES) test(`the paging keys turn the pages down to the question, and back up from it, at ${size[0]}x${size[1]}`, async ({ page }) => {
  const j = await article(page, size), at = () => page.evaluate(() => { const a = (window as W).__neural, r = a._reader.root; return { scroll: Math.round(r.scrollTop), page: r.clientHeight, start: a._landEl.offsetTop - 6 } })
  const key = async (k: string) => { await page.evaluate(() => { (document.activeElement as HTMLElement)?.blur(); (window as W).__neural._reader.interacting = false }); await page.keyboard.press(k); await j.readerLayoutSettled(); return (await at()).scroll }
  const { page: high, start } = await at(); expect(start, "premise: the question lies under the window").toBeGreaterThan(high - 44)
  let was = 0; for (let i = 0; i < 9 && was < start; i++) { const now = await key("PageDown"); expect(now - was, "a page at a time, past nothing").toBeLessThan(high); expect(now, "...on its way down").toBeGreaterThan(was); expect(now, "...and not past the question").toBeLessThanOrEqual(start); was = now }
  expect(was, "to the question's top").toBe(start); expect(await key("PageUp"), "from there PageUp goes on up").toBe(Math.max(0, Math.round(start - high * .85)))
  await key("End"); expect((await at()).scroll, "End reads to the question's end, not the article's").toBeLessThan(start + 1200); await page.evaluate((y) => { (window as W).__neural._reader.root.scrollTop = y }, start); expect(await key("Home"), "and Home from it goes to the moves").toBe(0)
})
