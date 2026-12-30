import { expect, test, type Browser, type Page } from "@playwright/test"

/**
 * ONE LINE OF MARKS ALONG EVERY EDGE OF THE MAP (EDGE1, v1.428.0), in the page as a player has it: the real cards, buttons, drawer and
 * hand. A move with a card in the hand whose dot is out of sight stands on the edge its line leaves by; dots that would touch are one
 * number. Nothing else has a mark (v1.434.1: until then the ways in and the listed moves without a card had numbers too, and those were
 * read as moves). The rule itself, frame by frame against the wire, needs no browser: tests/edge_line.test.mjs. Here:
 *   at rest and in EVERY frame the map draws under a real drag, at 390x631, 390x691 and 1280x800, Side Control Top (the busiest
 *   place) and Closed Guard Bottom (31 cards, marks on every edge): one line on each edge, no two marks touching, none under a card or a
 *   button (asked of the page itself, `elementFromPoint`), none on a name, every move out of sight counted once, and none for a dot
 *   that has no card in the hand;
 *   the same at 1440x900 and 1920x950, where the article's index stands beside the cards: no dot in plain sight is moved;
 *   what a press on a dot and on a number does; reduced motion; the drawer open, and every frame of its opening and shutting; the map
 *   asleep again after all of it;
 *   and the map without the marks' own file (edge-line.js, fetched after the first hand): as it was before there were any.
 *
 * MUTANTS of the served bundle (tests/artifacts/neural_app_mutants.mjs, `edge-*`), each RED at the claim named:
 *   edge-press-unheard               a number pressed does nothing            → "twice as much map" (1280x800)
 *   map-number-press-goes-on         the app goes on with it as with the bare map → "the press did nothing else"
 *   edge-touch-unheard               the map asks for dots only at a finger   → "twice as much map" (over the hand, a roll in play)
 *   edge-touch-heard-too-late        the map hears of it only after the hand  → the same
 *   edge-second-tap-forgotten        a second tap is a press like any other   → "SECOND TAP"
 *   edge-click-goes-on               the control gets the click of the finger → "SWITCH"
 *   edge-click-beside-goes-on        ...of one just beside the number's box   → "SWITCH"
 *   edge-under-a-button              marks do not keep off the buttons        → "a number under"
 *   edge-not-packed-on-the-way       not packed again while they slide        → "two marks touch"
 *   edge-under-the-drawer            the screen's edge under an open drawer   → "one line, beside the drawer"
 *   edge-ways-in-marked              a mark for every linked dot, as before v1.434.1 → "a mark for a dot without a card"
 *   edge-slides-under-reduced-motion a mark slides all the same               → "px between two frames of one camera"
 */
type W = Window & { __neural: any; [k: string]: any }
const SIDE = "/Positions/Side-Control/Top", GUARD = "/Positions/Closed-Guard/Bottom"
const BACK = "/Positions/Back-Control/Top"   // (a number of several stands over the hand's switch here once the map is drawn aside: `drawnAside`)
const SIZES = { "390x631": { width: 390, height: 631 }, "390x691": { width: 390, height: 691 }, "1280x800": { width: 1280, height: 800 },
  // (from 1350 px of free width on the article's index stands beside the cards: as tall as a card, and none)
  "1440x900": { width: 1440, height: 900 }, "1920x950": { width: 1920, height: 950 } } as const

let refused = 0   // the marks' file, asked for and not given (`file` false)
async function open(browser: Browser, size: keyof typeof SIZES, path: string, reducedMotion: "reduce" | "no-preference" = "no-preference", file = true, newcomer = size !== "390x691") {
  const viewport = SIZES[size], phone = viewport.width < 500
  const page = await (await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, reducedMotion })).newPage()
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (!file && /\/edge-line\.js/.test(u)) { refused++; return r.abort() }
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  // 390x691 IS A PLAYER WHO HAS MADE A MOVE, the other sizes a newcomer. Over a newcomer's cards stands the line that says how to play one (v1.434.0,
  // first-line.spec.ts), and a mark keeps off whatever stands within 35 px of its edge: on a phone the line takes the whole of the cards' edge and
  // the marks stand on the sides. The tests of a mark OVER the cards are all at this size, and so are about everybody after their first move.
  if (!newcomer) await page.addInitScript(() => { if (!localStorage.getItem("bjj-neural-owner:guest:progress")) localStorage.setItem("bjj-neural-owner:guest:progress", JSON.stringify({ format: "bjj-progress-owner-v1", owner: { kind: "guest" }, blob: { v: 2, tut: { done: { commit: 1 } }, updatedAt: 1 }, savedAt: 1 })) })
  await page.goto(path, { waitUntil: "commit" })
  await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return !!(a && a._fr && a.nodes?.length > 1000 && a.introDone && a.focusIdx >= 0) }, null, { timeout: 120_000 })
  if (file) await page.waitForFunction(() => !!(window as unknown as W).__neural._edge, null, { timeout: 30_000 })
  // THE MARKS WAIT FOR A HAND (v1.439.0, place-view.src.js; the hand itself is place-view.spec.ts's): here it has moved the map, whatever comes after
  await page.waitForFunction(() => !!(window as unknown as W).__neural._placeView, null, { timeout: 30_000 })
  await page.evaluate(() => { const a = (window as unknown as W).__neural; Object.defineProperty(a, "_mapHand", { get: () => 1, set() {}, configurable: true }); a.requestFrame("a hand") })
  expect(await page.locator(".ng-start-line").count(), "premise: the first move's line stands on a newcomer's page alone").toBe(newcomer ? 1 : 0)
  await page.evaluate(watch); await asleep(page)
  return page
}
/** the map asleep, and no frame of it for 300 ms */
const asleep = (page: Page) => expect.poll(() => page.evaluate(() => { const a = (window as unknown as W).__neural, d = a._fr.drawn; if (a._zz == null || a.__d !== d) { a.__d = d; a.__q = performance.now(); return 0 } return performance.now() - a.__q }), { message: "the map falls asleep", timeout: 60_000, intervals: [100] }).toBeGreaterThan(300)

/** `__edge()`: the frame just drawn, judged by the page. `__log`: the same of every frame from `__rec = true` on */
function watch() {
  const w = window as unknown as W, a = w.__neural
  w.__edge = () => {
    const sc = a.W / a.cam.vw, cv = a.canvas, box = cv.getBoundingClientRect(), f = a.nodes[a.focusIdx], ok = a._rulesetMask(), bad: string[] = []
    const marks = [...new Set<any>(a._pins.values())], left = a._paneLayout(true).left, top = (x: number, y: number) => { const e = document.elementFromPoint(x + box.left, y + box.top); return a._onMap(e) || !!e?.closest("[data-seat-star]") }
    const held = marks.flatMap((m) => m.of.map((q: any) => q.k)), at = (n: any) => [(n.x - a.cam.cx) * sc + a.W / 2, (a._LY(n) - a.cam.cy) * sc + a.H / 2]
    if (new Set(held).size !== held.length) bad.push("a dot counted twice")
    // every move of the hand whose dot is off the screen is held, and nothing that has no card; one in plain sight never is (the cards are one box, so a
    // gap between two of them is not the map)
    const c = a.__cards(), mine = new Set([...document.querySelectorAll('[data-choice-group="you"] [data-tech]')].map((e) => e.getAttribute("data-tech"))), card = (k: number) => mine.has(a.nodes[k].t)
    if (!mine.size) bad.push("premise: no card on the page"); if (held.some((k) => !card(k))) bad.push("a mark for a dot without a card")
    for (const k of new Set<number>(a.adj[a.focusIdx])) {
      if (!ok[k] || k === f.pi) continue; const [x, y] = at(a.nodes[k]), off = x < left || x > a.W || y < 0 || y > a.H
      if (off && card(k) && !held.includes(k)) bad.push("a move off the screen without a mark")
      if (!off && held.includes(k) && top(x, y) && !(c && x > c.l && x < c.r && y > c.t - 12)) bad.push("a dot in plain sight held")
    }
    const lines = new Map<number, number>()
    marks.forEach((m, i) => {
      const n = m.of.length, [x, y] = [m.x, m.y]
      if (lines.has(m.e.id) && lines.get(m.e.id) !== m.e.c) bad.push("a second line on an edge"); lines.set(m.e.id, m.e.c)
      if (n > 1 ? Math.min(...(m.e.i ? [Math.abs(m.t - m.e.c), Math.abs(m.b - m.e.c), Math.abs(m.y - m.e.c)] : [Math.abs(m.l - m.e.c), Math.abs(m.r - m.e.c)])) > 0.01 : Math.abs((m.e.i ? y : x) - m.e.c) > 0.01) bad.push("a mark off its line")
      for (const q of marks.slice(i + 1)) if (n < 2 && q.of.length < 2 ? Math.hypot(x - q.x, y - q.y) < m.a + q.a - 0.5 : m.l < q.r && q.l < m.r && m.t < q.b && q.t < m.b) bad.push("two marks touch")
      // what the page has at the mark: the map, over all of a number and at a dot's half on the screen
      const inn = m.e.n * 2, pts = n > 1 ? [[m.l + 1, m.t + 1], [m.r - 1, m.t + 1], [m.l + 1, m.b - 1], [m.r - 1, m.b - 1], [x, y]] : [m.e.i ? [x, y + inn] : [x + inn, y]]
      for (const [u, v] of pts) if (!top(u, v)) { const e = document.elementFromPoint(u + box.left, v + box.top); bad.push(`a ${n > 1 ? "number" : "dot"} under ${e ? (e as HTMLElement).className || e.tagName : "nothing"} at ${Math.round(u)}, ${Math.round(v)}`) }
      for (const b of a._lastNameBoxes) if (b.w !== "star" && m.l < b.r && b.l < m.r && m.t < b.b && b.t < m.b) bad.push(`a mark on a name (${b.w})`)
    })
    return { bad, n: marks.length, held: held.length, marks: marks.map((m) => ({ x: m.x, y: m.y, l: m.l, r: m.r, t: m.t, b: m.b, k: m.k, n: m.of.length, id: m.e.id, c: m.e.c })) }
  }
  // (the cards are what stands in the reader: the hand, the question, the film, the article)
  a.__cards = () => { const q = a._nameBlocks().blocks.filter((b: any) => b.b - b.t > 60 && a._readerEl.contains(b.el)); return q.length ? { l: Math.min(...q.map((b: any) => b.l)), r: Math.max(...q.map((b: any) => b.r)), t: Math.min(...q.map((b: any) => b.t)) } : null }
  w.__log = []; const draw = a.draw; a.draw = function (...p: any[]) { const v = draw.apply(this, p); if (w.__rec) w.__log.push(w.__edge()); return v }
}
type Frame = { bad: string[]; n: number; held: number; marks: { x: number; y: number; l: number; r: number; t: number; b: number; k: number; n: number; id: number; c: number }[] }
const now = (page: Page) => page.evaluate(() => (window as unknown as W).__edge()) as Promise<Frame>
const tally = (all: string[]) => Object.entries(all.reduce((m: Record<string, number>, s) => ((m[s] = (m[s] || 0) + 1), m), {})).map(([s, n]) => `${n}x ${s}`)
/** no fault; the message names those there are (the diff alone is not the assertion's own word) */
const clean = (bad: string[], what: string) => { const t = tally(bad); expect(t, [what, ...t].join("; ")).toEqual([]) }
/** a point of the bare map: nothing of the page over it, and no dot, number or star in reach of a press there */
const bare = (page: Page) => page.evaluate(() => {
  const a = (window as unknown as W).__neural
  for (let y = 60; y < a.H - 40; y += 12) for (let x = 60; x < a.W - 40; x += 12) if (a._onMap(document.elementFromPoint(x, y)) && a._pickAt(x, y)[0] < 0) return { x, y }
  return null
})
const focus = (page: Page) => page.evaluate(() => { const a = (window as unknown as W).__neural; return { idx: a.focusIdx as number, vw: a.cam.vw as number } })

for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) for (const path of SIZES[size].width > 1400 ? [GUARD] : [SIDE, GUARD])
  test(`${size} ${path}: one line on every edge, at rest and in every frame of a drag`, async ({ browser }) => {
    const page = await open(browser, size, path), rest = await now(page)
    if (SIZES[size].width > 1400) expect(await page.evaluate(() => { const r = (window as unknown as W).__neural._readerTocEl?.getBoundingClientRect(); return r ? Math.round(r.height) : 0 }), "premise: the article's index stands beside the cards").toBeGreaterThan(200)
    expect(rest.held, "premise: dots are out of sight here").toBeGreaterThan(5); clean(rest.bad, "at rest")
    const p = await bare(page); expect(p, "premise: some of the map is bare").toBeTruthy()
    await page.evaluate(() => { (window as unknown as W).__rec = true })
    await page.mouse.move(p!.x, p!.y); await page.mouse.down()
    for (const [dx, dy] of [[60, 20], [-40, 50], [-90, -10], [10, -50], [30, 0]]) await page.mouse.move(p!.x + dx, p!.y + dy, { steps: 12 })
    await page.mouse.up(); await asleep(page)
    const log = await page.evaluate(() => { const w = window as unknown as W; w.__rec = false; return w.__log }) as Frame[]
    expect(log.length, "premise: the map drew under the hand").toBeGreaterThan(20); expect(log.filter((f) => f.n).length, "premise: with marks on it").toBeGreaterThan(20)
    clean(log.flatMap((f) => f.bad), `in ${log.length} frames`)
    expect(await focus(page), "a drag selects nothing").toMatchObject({ idx: await page.evaluate(() => (window as unknown as W).__neural.currentPos) })
  })

for (const size of ["390x691", "1280x800"] as const)
  test(`${size}: a number pressed shows twice as much map, the place still on it; a dot pressed is opened`, async ({ browser }) => {
    const page = await open(browser, size, SIDE), from = await focus(page), num = (await now(page)).marks.filter((m) => m.n > 1).sort((p, q) => q.n - p.n)[0]
    expect(num, "premise: a number is on the edge").toBeTruthy()
    const press = (x: number, y: number) => (size === "1280x800" ? page.mouse.click(x, y) : page.touchscreen.tap(x, y))
    const board = () => page.evaluate(() => [location.pathname, [...document.querySelectorAll("[data-tech]")].filter((e) => e.getBoundingClientRect().width > 60).length]), before = await board(); expect(before[1], "premise: a hand").toBeGreaterThan(0)
    await press((num.l + num.r) / 2, num.y)
    await expect.poll(async () => (await focus(page)).vw / from.vw, { message: "twice as much map", timeout: 15_000 }).toBeGreaterThan(1.97); await asleep(page)
    expect(await board(), "the press did nothing else: the page and its hand stay").toEqual(before)
    const wide = await focus(page); expect(wide.vw / from.vw, "and no more than twice").toBeLessThan(2.03); expect(wide.idx, "you still stand on the place").toBe(from.idx)
    const me = await page.evaluate(() => { const a = (window as unknown as W).__neural, n = a.nodes[a.focusIdx], k = a.W / a.cam.vw, x = (n.x - a.cam.cx) * k + a.W / 2, y = (a._LY(n) - a.cam.cy) * k + a.H / 2, e = document.elementFromPoint(x, y); return a._onMap(e) || !!e?.closest("[data-seat-star]") })
    expect(me, "the place is in plain sight").toBe(true); clean((await now(page)).bad, "one line, in the wider view too")
    const dot = (await now(page)).marks.find((m) => m.n < 2)
    expect(dot, "premise: a dot of its own on the edge").toBeTruthy()
    const v = SIZES[size]; await press(Math.max(2, Math.min(v.width - 2, dot!.x)), Math.max(2, Math.min(v.height - 2, dot!.y)))
    await expect.poll(async () => (await focus(page)).idx, { message: "the dot pressed is the one opened" }).toBe(dot!.k)
  })

for (const what of ["the first number", "the last number", "a dot", "a number, a roll in play,"] as const) test(`390x691: a finger on ${what} over the hand reaches the map, not the hand`, async ({ browser }) => {
  // a phone's browser gives a touch near a control to the control (its touch adjustment), and the marks over the cards stand 1 px above the
  // hand's row, which keeps its presses to itself. A finger has a width (here a CDP touch of radius 12); Playwright's own tap has none
  const page = await open(browser, "390x691", GUARD), cdp = await page.context().newCDPSession(page), from = await focus(page)
  await page.evaluate(() => { const w = window as unknown as W; w.__to = []; document.addEventListener("pointerdown", (e) => w.__to.push(w.__neural._onMap(e.target) ? "the map" : (e.target as HTMLElement).tagName), true) })
  if (/in play/.test(what)) {
    // (a board at rest lets every dot be pressed; a roll that runs none, and a number all the same. Started as a press on a card starts it)
    await page.evaluate(() => { const a = (window as unknown as W).__neural; a._reader.beginPlay(); a.setPaused(false) }); await expect.poll(() => page.evaluate(() => (window as unknown as W).__neural._played), { message: "premise: a roll in play" }).toBe(true)
  }
  const over = (await now(page)).marks.filter((m) => m.id === 3 && (what === "a dot" ? m.n < 2 : m.n > 1)), m = what === "the last number" ? over[over.length - 1] : over[0]; expect(m, "premise: a mark over the cards").toBeTruthy()
  const hand = () => page.evaluate(() => [...document.querySelectorAll("[data-tech]")].filter((e) => e.getBoundingClientRect().width > 60).length), cards = await hand(); expect(cards, "premise: a hand").toBeGreaterThan(0)
  expect(await page.evaluate((k) => (window as unknown as W).__neural._roam || (window as unknown as W).__neural.paused, m.k), "premise: the clock").toBe(!/in play/.test(what))
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: m.x, y: m.y, id: 1, radiusX: 12, radiusY: 12, force: 1 }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  if (what === "a dot") await expect.poll(async () => (await focus(page)).idx, { message: "a finger on a dot over the hand opens it", timeout: 15_000 }).toBe(m.k)
  else {
    await expect.poll(async () => (await focus(page)).vw / from.vw, { message: `the number ${m.n} at ${Math.round(m.x)}: twice as much map`, timeout: 15_000 }).toBeGreaterThan(1.97)
    expect([await hand(), (await focus(page)).idx], "the hand and its place stay").toEqual([cards, from.idx])
  }
  const to = await page.evaluate(() => (window as unknown as W).__to as string[])
  expect(to.length === 1 && to[0] !== "the map", `premise: the browser gave the touch to the hand (${JSON.stringify(to)})`).toBe(true)
})

for (const which of ["first", "last"] as const) test(`390x691: a second quick tap where the ${which} number over the hand was starts no roll`, async ({ browser }) => {
  // the first tap has moved the map, and the number has gone from under the finger: what lay there by then was opened. The two are 300 ms
  // apart by the finger's own clock (the stamp of the event), however slow the machine
  const page = await open(browser, "390x691", GUARD), cdp = await page.context().newCDPSession(page)
  await page.evaluate(() => { const w = window as unknown as W, a = w.__neural; w.__to = []; for (const n of ["pointerdown", "pointerup"]) document.addEventListener(n, (e: any) => w.__to.push({ n, t: e.timeStamp, map: a._onMap(e.target) || e.target === a.wrapRef.current, on: [...new Set<any>(a._pins.values())].some((m) => m.of[1] && e.clientX > m.l && e.clientX < m.r && e.clientY > m.t && e.clientY < m.b) }), true) })
  const over = (await now(page)).marks.filter((m) => m.id === 3 && m.n > 1), m = which === "last" ? over[over.length - 1] : over[0]; expect(m, "premise: a number over the cards").toBeTruthy()
  const board = () => page.evaluate(() => { const a = (window as unknown as W).__neural; return [location.pathname, a.focusIdx, a.currentPos, !!a._played, [...document.querySelectorAll("[data-tech]")].filter((e) => e.getBoundingClientRect().width > 60).length] }), before = await board(); expect(before[4], "premise: a hand").toBeGreaterThan(0)
  const at = Date.now() / 1000, tap = async (t: number, x: number, y: number) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", timestamp: t, touchPoints: [{ x, y, id: 1, radiusX: 12, radiusY: 12, force: 1 }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", timestamp: t + 0.05, touchPoints: [] }) }
  await tap(at, m.x, m.y); await page.waitForFunction((n) => (window as unknown as W).__to.length >= n, 2); await asleep(page)
  // the second finger comes down where, the map at rest, a press opens a place: the nearest such point to the first (a finger is that inexact, and
  // the rule covers 28 px). On the bare map beside it a second tap opens nothing whether it is the number's or not
  const spot = await page.evaluate(({ x, y }) => {
    const a = (window as unknown as W).__neural, number = (px: number, py: number) => [...new Set<any>(a._pins.values())].some((q) => q.of[1] && px > q.l - 2 && px < q.r + 2 && py > q.t - 2 && py < q.b + 2)
    for (let r = 0; r <= 24; r += 3) for (let k = 0; k < 24; k++) { const px = Math.round(x + r * Math.cos(k * Math.PI / 12)), py = Math.round(y + r * Math.sin(k * Math.PI / 12)); if (!number(px, py) && a._mapTouch({ pointerType: "touch", clientX: px, clientY: py }) >= 0) return { x: px, y: py, r } }
    return null
  }, { x: m.x, y: m.y }); console.log(`[edge-line] second tap, ${which}: ${JSON.stringify(spot)}`); expect(spot, "premise: a place lies under the second finger").toBeTruthy()
  await tap(at + 0.35, spot!.x, spot!.y); await page.waitForFunction((n) => (window as unknown as W).__to.length >= n, 4)
  const to = await page.evaluate(() => (window as unknown as W).__to as { n: string; t: number; map: boolean; on: boolean }[]), down = to.filter((e) => e.n === "pointerdown")
  expect(down.length, "premise: two taps").toBe(2); expect([down[0].on, down[0].map, down[1].on], `premise: the first finger on a number, given to the hand by the browser; the number gone at the second (${JSON.stringify(to)})`).toEqual([true, false, false])
  expect(Math.round(down[1].t - to[1].t), "premise: 300 ms after the first").toBeLessThan(450)
  await asleep(page); expect(await board(), "SECOND TAP: the page, its place and its hand stay, and no roll has begun").toEqual(before)
})

/** the map drawn aside until a number of several stands over the hand's switch (v1.439.0: a place comes with its moves in sight, and no place's own framing
 *  has one there). Looked for on the page's own camera, which is put back; then drawn there by the mouse, as a player does it */
async function drawnAside(page: Page) {
  const p = (await bare(page))!, at = await page.evaluate(({ x, y }) => {
    const w = window as unknown as W, a = w.__neural, s = a.W / a.cam.vw, was = { ...a.cam }, t = a.now, q = document.querySelector("[data-hide-switch]")!.getBoundingClientRect()
    let best: { dx: number; dy: number; d: number } | null = null, read = 0
    for (const dy of [0, 30, 60, 90, 120, -30]) for (let i = 0; i <= 32; i++) {
      const dx = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 7; if (x + dx < 4 || x + dx > a.W - 4 || y + dy < 4) continue
      Object.assign(a.cam, { cx: was.cx - dx / s, cy: was.cy - dy / s }); for (let k = 0; k < 2; k++) { a.now += 1; a.draw() }
      read++; const f = w.__edge(); if (f.bad.length) continue
      for (const m of f.marks) if (m.id === 3 && m.n > 1) { const d = Math.hypot(Math.max(q.left - m.x, 0, m.x - q.right), Math.max(q.top - m.y, 0, m.y - q.bottom)); if (!best || d < best.d - 0.5) best = { dx, dy, d } }
    }
    Object.assign(a.cam, was); a.now = t; a.draw(); return { ...best, read }
  }, p)
  console.log(`[edge-line] drawn aside from ${JSON.stringify(p)}: ${JSON.stringify(at)}`); expect(at.d, `premise: a number of several right over the hand's switch (${at.read} places of the map read)`).toBeLessThan(16)
  await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(p.x + at.dx!, p.y + at.dy!, { steps: 6 }); await page.waitForTimeout(120); await page.mouse.up(); await asleep(page)
}

for (const where of ["on", "just beside"] as const) test(`390x691: a finger ${where} the number beside the hand's switch shows more map and leaves the switch alone, a second quick tap too`, async ({ browser }) => {
  // the browser gives a finger of 18 px there to "Shown", and its click with it, whoever holds the pointer: the number's press hid the moves as well.
  // A press up to 28 px from a number is the number's too, so its click is as well: a few px outside its box the switch still got it
  const page = await open(browser, "390x691", BACK), cdp = await page.context().newCDPSession(page); await drawnAside(page); const from = await focus(page)
  await page.evaluate(() => { const w = window as unknown as W; w.__to = []; for (const n of ["pointerdown", "click"]) document.addEventListener(n, (e) => w.__to.push(n + " " + !!(e.target as HTMLElement).closest?.("[data-hide-switch]")), true) })
  const at = await page.evaluate(() => { const r = document.querySelector("[data-hide-switch]")!.getBoundingClientRect(); return (r.left + r.right) / 2 })
  const m = (await now(page)).marks.filter((q) => q.id === 3 && q.n > 1).sort((p, q) => Math.abs(p.x - at) - Math.abs(q.x - at))[0]; expect(m, "premise: a number over the hand").toBeTruthy()
  const hidden = () => page.evaluate(() => [!!(window as unknown as W).__neural._hideMoves(), document.querySelector("[data-hide-switch]")!.textContent, location.pathname]), before = await hidden()
  let p = { x: m.x, y: m.y }
  const tap = async (t: number) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", timestamp: t, touchPoints: [{ ...p, id: 1, radiusX: 18, radiusY: 18, force: 1 }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", timestamp: t + 0.05, touchPoints: [] }) }
  if (where === "just beside") {
    // the points 2 to 6 px outside the box where a press is the number's, the nearest to the switch first; and of them the first one whose finger the
    // browser gives to the switch, found by taps that nothing in the page hears
    const near = await page.evaluate((m) => {
      const a = (window as unknown as W).__neural, s = document.querySelector("[data-hide-switch]")!.getBoundingClientRect(), out: { x: number; y: number; d: number }[] = []
      const off = (x: number, y: number, q: { l: number; r: number; t: number; b: number }) => Math.hypot(Math.max(q.l - x, 0, x - q.r), Math.max(q.t - y, 0, y - q.b))
      for (let x = Math.floor(m.l) - 6; x <= m.r + 6; x++) for (let y = Math.floor(m.t) - 6; y <= m.b + 6; y++) { const g = off(x, y, m); if (g >= 2 && g <= 6 && a._pins.get(a._pickAt(x, y)[0])?.k === m.k && a._mapTouch({ pointerType: "touch", clientX: x, clientY: y }) >= 0) out.push({ x, y, d: off(x, y, { l: s.left, r: s.right, t: s.top, b: s.bottom }) }) }
      const w = window as unknown as W; w.__dry = 1; for (const n of ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup", "click"]) window.addEventListener(n, (e) => { if (!w.__dry) return; if (n === "pointerdown") w.__got = !!(e.target as HTMLElement).closest?.("[data-hide-switch]"); e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault() }, { capture: true, passive: false })
      return out.sort((p, q) => p.d - q.d)
    }, m); let given = false, tried = 0
    for (const q of near.slice(0, 60)) { p = { x: q.x, y: q.y }; tried++; await tap(Date.now() / 1000); if ((given = await page.evaluate(() => (window as unknown as W).__got))) break }
    console.log(`[edge-line] beside the number: ${near.length} points, tap ${tried} at ${JSON.stringify(p)}, its box ${JSON.stringify([m.l, m.r, m.t, m.b].map(Math.round))}`)
    expect(given, "premise: a finger beside the number that the browser gives to the switch").toBe(true)
    await page.waitForTimeout(600); expect(await page.evaluate(() => { const w = window as unknown as W; w.__dry = 0; return w.__to.length }), "premise: nothing heard yet").toBe(0); expect([(await focus(page)).vw, await hidden()], "premise: nothing done yet").toEqual([from.vw, before])
  }
  const t = Date.now() / 1000
  await tap(t); await expect.poll(() => page.evaluate(() => (window as unknown as W).__to.length), { message: "premise: a press and its click" }).toBe(2)
  expect(await page.evaluate(() => (window as unknown as W).__to), "premise: the browser gave the finger to the switch, and its click").toEqual(["pointerdown true", "click true"])
  expect(await hidden(), "SWITCH: the number's press leaves it").toEqual(before)
  await tap(t + 0.35); await expect.poll(async () => (await focus(page)).vw / from.vw, { message: "the number was heard: more map", timeout: 15_000 }).toBeGreaterThan(1.97); await asleep(page)
  expect(await hidden(), "SWITCH: the second tap leaves it too").toEqual(before)
})

test("390x691, reduced motion: a mark never slides", async ({ browser }) => {
  const page = await open(browser, "390x691", GUARD, "reduce"), p = await bare(page), first = await now(page)
  expect(first.n, "premise: marks").toBeGreaterThan(3)
  // the same camera, drawn again a second later (a mark that slides has moved on by then): every mark where the first of the two frames had it, at each step of a drag
  await page.mouse.move(p!.x, p!.y); await page.mouse.down(); const moved: number[] = []
  for (const dx of [30, 60, 20, -40]) {
    await page.mouse.move(p!.x + dx, p!.y + 10, { steps: 3 })
    moved.push(await page.evaluate(() => { const w = window as unknown as W, a = w.__neural; a.draw(); const one = w.__edge().marks; a.now += 1; a.draw(); a.now -= 1; const two = w.__edge().marks; return Math.max(...one.map((m: any) => { const q = two.find((z: any) => z.k === m.k); return q ? Math.hypot(q.x - m.x, q.y - m.y) : 99 })) }))
  }
  await page.mouse.up(); expect(Math.max(...moved), "px between two frames of one camera").toBeLessThan(0.01)
})

test("1280x800, the drawer open: the map's left edge is the drawer's", async ({ browser }) => {
  const page = await open(browser, "1280x800", SIDE); await page.evaluate(() => (window as unknown as W).__neural.setDeckOpen(true)); await page.waitForTimeout(1200); await asleep(page)
  const f = await now(page), left = await page.evaluate(() => (window as unknown as W).__neural._paneLayout().left); expect(left, "premise: a drawer beside the map").toBeGreaterThan(200)
  clean(f.bad, "one line, beside the drawer"); expect(f.marks.filter((m) => m.id === 0).length, "marks on the drawer's edge").toBeGreaterThan(0); expect(f.marks.every((m) => m.r > left && (m.id !== 0 || m.c === left))).toBe(true)
})

for (const size of ["1280x800", "1920x950"] as const) test(`${size}, the drawer opens and shuts beside the map: the marks are right from the first frame`, async ({ browser }) => {
  const page = await open(browser, size, GUARD)
  for (const to of [true, false]) {
    await page.evaluate((v) => { const w = window as unknown as W; w.__log = []; w.__rec = true; w.__neural.setDeckOpen(v) }, to); await page.waitForTimeout(400); await asleep(page)
    const log = await page.evaluate(() => { const w = window as unknown as W; w.__rec = false; return w.__log }) as Frame[]
    expect(log.length, "premise: the map drew while the page moved over").toBeGreaterThan(10); expect(Math.min(...log.map((f) => f.n)), "marks on every frame").toBeGreaterThan(0)
    clean(log.flatMap((f) => f.bad), `${to ? "opened" : "shut"}: in ${log.length} frames`)
  }
})

test("1280x800: a number pressed beside the open drawer leaves it open; the bare map shuts it", async ({ browser }) => {
  const page = await open(browser, "1280x800", SIDE); await page.evaluate(() => (window as unknown as W).__neural.setDeckOpen(true)); await page.waitForTimeout(400); await asleep(page)
  const shown = () => page.evaluate(() => (window as unknown as W).__neural.deckShown as boolean), from = await focus(page), num = (await now(page)).marks.filter((m) => m.n > 1).sort((p, q) => q.n - p.n)[0]
  expect(num, "premise: a number beside the drawer").toBeTruthy(); expect(await shown()).toBe(true)
  await page.mouse.click((num.l + num.r) / 2, num.y)
  await expect.poll(async () => (await focus(page)).vw / from.vw, { message: "more map", timeout: 15_000 }).toBeGreaterThan(1.9); expect(await shown(), "the drawer stays").toBe(true); await asleep(page)
  const p = await bare(page); expect(p, "premise: some of the map is bare").toBeTruthy(); await page.mouse.click(p!.x, p!.y)
  await expect.poll(shown, { message: "a press on the bare map shuts it" }).toBe(false)
})

for (const size of ["390x631", "390x691", "1280x800"] as const) test(`${size}, a newcomer: no mark stands on the line over the cards, and none touches it`, async ({ browser }) => {
  const page = await open(browser, size, GUARD, "no-preference", true, true), line = (await page.locator(".ng-start-line").boundingBox())!
  const over = (ms: Frame["marks"]) => ms.filter((m) => m.r > line.x && m.l < line.x + line.width && m.b > line.y && m.t < line.y + line.height), f = await now(page)
  expect(f.marks.length, "premise: the map's edges carry marks").toBeGreaterThan(0); expect(over(f.marks), "no mark on the line, and none touches it").toEqual([]); clean(f.bad, "and every edge is one line")
  // the control: with the line gone the marks may stand where it stood, and on this phone they do
  if (size === "390x691") { await page.addStyleTag({ content: ".ng-start-line { display:none !important; }" }); await expect.poll(async () => { await page.evaluate(() => (window as unknown as W).__neural.draw()); return over((await now(page)).marks).length }, { message: "premise: without the line marks stand in its place" }).toBeGreaterThan(0) }
})

test("390x691, the marks' file does not come: the map draws, sleeps and takes a press as before", async ({ browser }) => {
  refused = 0; const errors: string[] = []
  const page = await open(browser, "390x691", SIDE, "no-preference", false); page.on("pageerror", (e) => errors.push(e.message))
  await expect.poll(() => refused, { message: "premise: the file was asked for", timeout: 20_000 }).toBeGreaterThan(0)
  const f = await page.evaluate(() => { const a = (window as unknown as W).__neural; a.draw(); return { hook: !!a._edge, pins: a._pins?.size || 0, lent: a.nodes.filter((n: any) => n.pin).length, ways: a._ways.length } })
  expect(f, "no mark and nothing lent; the place's lines drawn").toMatchObject({ hook: false, pins: 0, lent: 0 }); expect(f.ways).toBeGreaterThan(3)
  // a dot in plain sight, pressed with a finger, is opened
  const from = await focus(page), dot = await page.evaluate(() => {
    const a = (window as unknown as W).__neural, k = a.W / a.cam.vw, ok = a._rulesetMask()
    for (const i of a.adj[a.focusIdx]) { const n = a.nodes[i], x = (n.x - a.cam.cx) * k + a.W / 2, y = (a._LY(n) - a.cam.cy) * k + a.H / 2; if (ok[i] && i !== a.nodes[a.focusIdx].pi && x > 8 && x < a.W - 8 && y > 60 && a._onMap(document.elementFromPoint(x, y)) && a._pickAt(x, y)[0] === i) return { i, x, y } }
    return null
  }); expect(dot, "premise: a linked dot in plain sight").toBeTruthy()
  await page.touchscreen.tap(dot!.x, dot!.y); await expect.poll(async () => (await focus(page)).idx, { message: "the dot pressed is opened" }).toBe(dot!.i); expect(dot!.i).not.toBe(from.idx)
  expect(errors, "no error on the page").toEqual([])
})
