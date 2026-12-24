import { expect, test, type Browser, type Page } from "@playwright/test"

/**
 * ONE LINE OF MARKS ALONG EVERY EDGE OF THE MAP (EDGE1, v1.424.0), in the page as a player has it: the real cards, buttons, drawer and
 * hand. A dot linked to the place you stand on that is out of sight stands on the edge its line leaves by; dots that would touch are
 * one number. The rule itself, frame by frame against the wire, needs no browser: tests/edge_line.test.mjs (31 mutants). Here:
 *   at rest and in EVERY frame the map draws under a real drag, at 390x631, 390x691 and 1280x800, Side Control Top (the busiest
 *   place) and Rubber Guard Bottom: one line on each edge, no two marks touching, none under a card or a button (asked of the page
 *   itself, `elementFromPoint`), none on a name, and every dot out of sight counted once;
 *   what a press on a dot and on a number does; reduced motion; an open drawer; the map asleep again after all of it.
 *
 * MUTANTS of the served bundle (tests/artifacts/neural_app_mutants.mjs, `edge-*`), each RED at the claim named:
 *   edge-press-unheard               a number pressed does nothing            → "twice as much map" (1280x800)
 *   edge-touch-unheard               the map asks for dots only at a finger   → "twice as much map" (over the hand)
 *   edge-touch-heard-too-late        the map hears of it only after the hand  → the same
 *   edge-under-a-button              marks do not keep off the buttons        → "a number under"
 *   edge-not-packed-on-the-way       not packed again while they slide        → "two marks touch"
 *   edge-under-the-drawer            the screen's edge under an open drawer   → "one line, beside the drawer"
 *   edge-slides-under-reduced-motion a mark slides all the same               → "px between two frames of one camera"
 */
type W = Window & { __neural: any; [k: string]: any }
const SIDE = "/Positions/Side-Control/Top", RUBBER = "/Positions/Rubber-Guard/Bottom"
const SIZES = { "390x631": { width: 390, height: 631 }, "390x691": { width: 390, height: 691 }, "1280x800": { width: 1280, height: 800 } } as const

async function open(browser: Browser, size: keyof typeof SIZES, path: string, reducedMotion: "reduce" | "no-preference" = "no-preference") {
  const viewport = SIZES[size], phone = viewport.width < 500
  const page = await (await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, reducedMotion })).newPage()
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  await page.goto(path, { waitUntil: "commit" })
  await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return !!(a && a._fr && a.nodes?.length > 1000 && a.introDone && a.focusIdx >= 0) }, null, { timeout: 120_000 })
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
    const marks = [...new Set<any>(a._pins.values())], left = a._paneLayout().left, top = (x: number, y: number) => { const e = document.elementFromPoint(x + box.left, y + box.top); return e === cv || !!e?.closest("[data-seat-star]") }
    const held = marks.flatMap((m) => m.of.map((q: any) => q.k)), at = (n: any) => [(n.x - a.cam.cx) * sc + a.W / 2, (a._LY(n) - a.cam.cy) * sc + a.H / 2]
    if (new Set(held).size !== held.length) bad.push("a dot counted twice")
    // every linked dot off the screen is held; one in plain sight never is (the cards are one box, so a gap between two of them is not the map)
    const c = a.__cards()
    for (const k of new Set<number>(a.adj[a.focusIdx])) {
      if (!ok[k] || k === f.pi) continue; const [x, y] = at(a.nodes[k]), off = x < left || x > a.W || y < 0 || y > a.H
      if (off && !held.includes(k)) bad.push("a dot off the screen without a mark")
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
    return { bad, n: marks.length, held: held.length, marks: marks.map((m) => ({ x: m.x, y: m.y, l: m.l, r: m.r, t: m.t, b: m.b, k: m.k, n: m.of.length, out: !!m.out, id: m.e.id, c: m.e.c })) }
  }
  a.__cards = () => { const q = a._nameBlocks().blocks.filter((b: any) => b.r > a._paneLayout().left + 1 && b.b - b.t > 60 && (b.b - b.t) * (b.r - b.l) > 12e3 && b.b > a.H * 0.6); return q.length ? { l: Math.min(...q.map((b: any) => b.l)), r: Math.max(...q.map((b: any) => b.r)), t: Math.min(...q.map((b: any) => b.t)) } : null }
  w.__log = []; const draw = a.draw; a.draw = function (...p: any[]) { const v = draw.apply(this, p); if (w.__rec) w.__log.push(w.__edge()); return v }
}
type Frame = { bad: string[]; n: number; held: number; marks: { x: number; y: number; l: number; r: number; t: number; b: number; k: number; n: number; out: boolean; id: number; c: number }[] }
const now = (page: Page) => page.evaluate(() => (window as unknown as W).__edge()) as Promise<Frame>
const tally = (all: string[]) => Object.entries(all.reduce((m: Record<string, number>, s) => ((m[s] = (m[s] || 0) + 1), m), {})).map(([s, n]) => `${n}x ${s}`)
/** a point of the bare map: nothing of the page over it, and no dot, number or star in reach of a press there */
const bare = (page: Page) => page.evaluate(() => {
  const a = (window as unknown as W).__neural
  for (let y = 60; y < a.H - 40; y += 12) for (let x = 60; x < a.W - 40; x += 12) if (document.elementFromPoint(x, y) === a.canvas && a._pickAt(x, y)[0] < 0) return { x, y }
  return null
})
const focus = (page: Page) => page.evaluate(() => { const a = (window as unknown as W).__neural; return { idx: a.focusIdx as number, vw: a.cam.vw as number } })

for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) for (const path of [SIDE, RUBBER])
  test(`${size} ${path}: one line on every edge, at rest and in every frame of a drag`, async ({ browser }) => {
    const page = await open(browser, size, path), rest = await now(page)
    expect(rest.held, "premise: dots are out of sight here").toBeGreaterThan(5); expect(tally(rest.bad), "at rest").toEqual([])
    const p = await bare(page); expect(p, "premise: some of the map is bare").toBeTruthy()
    await page.evaluate(() => { (window as unknown as W).__rec = true })
    await page.mouse.move(p!.x, p!.y); await page.mouse.down()
    for (const [dx, dy] of [[60, 20], [-40, 50], [-90, -10], [10, -50], [30, 0]]) await page.mouse.move(p!.x + dx, p!.y + dy, { steps: 12 })
    await page.mouse.up(); await asleep(page)
    const log = await page.evaluate(() => { const w = window as unknown as W; w.__rec = false; return w.__log }) as Frame[]
    expect(log.length, "premise: the map drew under the hand").toBeGreaterThan(20); expect(log.filter((f) => f.n).length, "premise: with marks on it").toBeGreaterThan(20)
    expect(tally(log.flatMap((f) => f.bad)), `in ${log.length} frames`).toEqual([])
    expect(await focus(page), "a drag selects nothing").toMatchObject({ idx: await page.evaluate(() => (window as unknown as W).__neural.currentPos) })
  })

for (const size of ["390x691", "1280x800"] as const)
  test(`${size}: a number pressed shows twice as much map, the place still on it; a dot pressed is opened`, async ({ browser }) => {
    const page = await open(browser, size, SIDE), from = await focus(page), num = (await now(page)).marks.filter((m) => m.n > 1).sort((p, q) => q.n - p.n)[0]
    expect(num, "premise: a number is on the edge").toBeTruthy()
    const press = (x: number, y: number) => (size === "1280x800" ? page.mouse.click(x, y) : page.touchscreen.tap(x, y))
    await press((num.l + num.r) / 2, num.y)
    await expect.poll(async () => (await focus(page)).vw / from.vw, { message: "twice as much map", timeout: 15_000 }).toBeGreaterThan(1.97); await asleep(page)
    const wide = await focus(page); expect(wide.vw / from.vw).toBeLessThan(2.03); expect(wide.idx, "you still stand on the place").toBe(from.idx)
    const me = await page.evaluate(() => { const a = (window as unknown as W).__neural, n = a.nodes[a.focusIdx], k = a.W / a.cam.vw, x = (n.x - a.cam.cx) * k + a.W / 2, y = (a._LY(n) - a.cam.cy) * k + a.H / 2, e = document.elementFromPoint(x, y); return e === a.canvas || !!e?.closest("[data-seat-star]") })
    expect(me, "the place is in plain sight").toBe(true); expect(tally((await now(page)).bad), "one line, in the wider view too").toEqual([])
    const dot = (await now(page)).marks.find((m) => m.n < 2 && m.out) || (await now(page)).marks.find((m) => m.n < 2)
    expect(dot, "premise: a dot of its own on the edge").toBeTruthy()
    const v = SIZES[size]; await press(Math.max(2, Math.min(v.width - 2, dot!.x)), Math.max(2, Math.min(v.height - 2, dot!.y)))
    await expect.poll(async () => (await focus(page)).idx, { message: "the dot pressed is the one opened" }).toBe(dot!.k)
  })

test("390x691: a finger on a number over the hand presses the number, not the hand", async ({ browser }) => {
  // a phone's browser gives a touch near a control to the control (its touch adjustment), and the numbers over the cards stand 1 px above the
  // hand's row, which keeps its presses to itself. A finger has a width (here a CDP touch of radius 12); Playwright's own tap has none
  const page = await open(browser, "390x691", SIDE), cdp = await page.context().newCDPSession(page), from = await focus(page), home = await page.evaluate(() => ({ ...(window as unknown as W).__neural.cam }))
  await page.evaluate(() => { const w = window as unknown as W; w.__to = []; document.addEventListener("pointerdown", (e) => w.__to.push(e.target === w.__neural.canvas ? "" : (e.target as HTMLElement).tagName), true) })
  const low = (await now(page)).marks.filter((m) => m.n > 1 && m.id === 3); expect(low.length, "premise: numbers over the cards").toBeGreaterThan(2)
  const hand = () => page.evaluate(() => [...document.querySelectorAll("[data-tech]")].filter((e) => e.getBoundingClientRect().width > 60).length), cards = await hand(); expect(cards, "premise: a hand").toBeGreaterThan(0)
  const finger = async (x: number, y: number) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1, radiusX: 12, radiusY: 12, force: 1 }] }); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) }
  for (const m of low) {
    await finger(m.x, m.y)
    await expect.poll(async () => (await focus(page)).vw / from.vw, { message: `the number ${m.n} at ${Math.round(m.x)}: twice as much map`, timeout: 15_000 }).toBeGreaterThan(1.97)
    expect(await hand(), "the hand stays").toBe(cards); expect((await focus(page)).idx).toBe(from.idx)
    await page.evaluate((c) => { const a = (window as unknown as W).__neural; a.camTarget = null; a.cam = { ...c }; a.requestFrame("probe") }, home); await asleep(page)
    expect((await now(page)).marks.some((q) => q.n === m.n && Math.abs(q.x - m.x) < 1), "premise: the same map again").toBe(true)
  }
  // and a dot of its own there is opened
  const dot = (await now(page)).marks.find((m) => m.n < 2 && m.id === 3); expect(dot, "premise: a dot of its own over the cards").toBeTruthy()
  await finger(dot!.x, dot!.y); await expect.poll(async () => (await focus(page)).idx, { message: "a finger on a dot over the hand opens it" }).toBe(dot!.k)
  const to = await page.evaluate(() => (window as unknown as W).__to as string[])
  expect(to.filter(Boolean).length, `premise: the browser gave these touches to the hand (${JSON.stringify(to)})`).toBeGreaterThan(low.length)
})

test("390x691, reduced motion: a mark never slides", async ({ browser }) => {
  const page = await open(browser, "390x691", SIDE, "reduce"), p = await bare(page), first = await now(page)
  expect(first.n, "premise: marks").toBeGreaterThan(3)
  // the same camera, drawn again: every mark where the first of the two frames had it, at each step of a drag
  await page.mouse.move(p!.x, p!.y); await page.mouse.down(); const moved: number[] = []
  for (const dx of [30, 60, 20, -40]) {
    await page.mouse.move(p!.x + dx, p!.y + 10, { steps: 3 })
    moved.push(await page.evaluate(() => { const w = window as unknown as W, a = w.__neural; a.draw(); const one = w.__edge().marks; a.draw(); const two = w.__edge().marks; return Math.max(...one.map((m: any) => { const q = two.find((z: any) => z.k === m.k); return q ? Math.hypot(q.x - m.x, q.y - m.y) : 99 })) }))
  }
  await page.mouse.up(); expect(Math.max(...moved), "px between two frames of one camera").toBeLessThan(0.01)
})

test("1280x800, the drawer open: the map's left edge is the drawer's", async ({ browser }) => {
  const page = await open(browser, "1280x800", SIDE); await page.evaluate(() => (window as unknown as W).__neural.setDeckOpen(true)); await page.waitForTimeout(1200); await asleep(page)
  const f = await now(page), left = await page.evaluate(() => (window as unknown as W).__neural._paneLayout().left); expect(left, "premise: a drawer beside the map").toBeGreaterThan(200)
  expect(tally(f.bad), "one line, beside the drawer").toEqual([]); expect(f.marks.filter((m) => m.id === 0).length, "marks on the drawer's edge").toBeGreaterThan(0); expect(f.marks.every((m) => m.r > left && (m.id !== 0 || m.c === left))).toBe(true)
})
