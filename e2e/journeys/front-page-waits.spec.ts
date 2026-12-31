import { expect, test, type Page } from "@playwright/test"

/**
 * THE FRONT PAGE WAITS (v1.437.0): neural/src/opening.src.js. "/" shows the whole map at rest and one button, which fills in eight seconds; then
 * the roll starts. The front page used to throw a visitor into a roll before they could look around.
 *
 * HOW THESE RUN: AS A VISITOR'S PAGE. No test mode (there the setting "Start rolling when I open the app" stands on by default, so every journey of
 * the DSL begins as it always did, and is blind to this): a plain `page.goto("/")`, the app's own frame loop, real time, the first roll's draws
 * pinned by the production rig (`__NEURAL_RIG`), the network hermetic. A journey elsewhere that opens "/" like this and wants a hand presses the
 * button (`pressStart`, e2e/front-page.ts). THE CLOCK IS THE BUTTON'S FILL, one Web Animation, so a test moves it on instead of waiting (`at`);
 * CLOCK alone waits its eight seconds, by the wall.
 */
type W = any
const PHONE = { width: 390, height: 631, touch: true }, TALL = { width: 390, height: 691, touch: true }, PC = { width: 1440, height: 900, touch: false }
const on = (s: typeof PC) => ({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch, isMobile: s.touch })
const GO = "#ng-open button"
type Opts = { settings?: Record<string, unknown>; file?: "never" | number | Promise<unknown>; graph?: Promise<unknown>; weights?: number; path?: string; intro?: number; wait?: boolean }

const broken: string[] = []
test.beforeEach(({ page }) => { broken.length = 0; page.on("pageerror", (e) => broken.push(e.stack || String(e))) })
test.afterEach(() => expect(broken, "no script of the page has failed").toEqual([]))   // (an error in the opening's own frame leaves a page that looks right and answers nothing)

/** The front page, asked for as a visitor asks. `file`: opening.js never comes, or that many ms late; `graph`: the map's data waits for that; `weights`: the table a first place is drawn by, that many ms late. Resolves once the opening stands (not with `wait: false`). */
async function open(page: Page, { settings, file, graph, weights, path = "/", intro, wait = true }: Opts = {}) {
  const asked: string[] = []; page.on("request", (r) => { const m = /\/app\/(opening|intro(?:-\w+)?)\.js(\?|$)/.exec(r.url()); if (m) asked.push(m[1]) })
  await page.addInitScript(({ settings, intro }) => {
    const w = window as W; w.__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5], ...(intro == null ? {} : { onboarding: [intro] }) }; if (intro != null) w.__NG_INTRO__ = true
    if (settings && !localStorage.getItem("bjj-neural-owner:guest:progress")) localStorage.setItem("bjj-neural-owner:guest:progress", JSON.stringify({ format: "bjj-progress-owner-v1", owner: { kind: "guest" }, blob: { v: 2, settings, settingsAt: Object.fromEntries(Object.keys(settings).map((k) => [k, 100])), updatedAt: 100 }, savedAt: 0 }))
    const q: W = (w.posthog = []); q.capture = (...a: W[]) => q.push(["capture", ...a])   // (an array: a keyed build's loader takes it over, traps-playwright.md §6.4)
    // each frame: the camera, once the app has drawn; read by FLIGHT and LOOK
    const S: W[] = (w.__cams = []); const look = () => { const a = w.__neural; if (a?.cam && a._fr?.drawn) S.push({ cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw, on: !!document.querySelector("#ng-open[data-on]") }); requestAnimationFrame(look) }; requestAnimationFrame(look)
  }, { settings, intro })
  await page.route("**/*", async (r) => {
    const u = r.request().url()
    if (/\/app\/opening\.js/.test(u) && file) { if (file === "never") return r.abort(); await (typeof file === "number" ? new Promise((ok) => setTimeout(ok, file)) : file) }
    if (graph && /\/graph-data\.json/.test(u)) await graph
    if (weights && /\/curriculum\.json/.test(u)) await new Promise((ok) => setTimeout(ok, weights))   // (here, not by a route of the test's own: the last one made has the first word)
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue().catch(() => {})
    return /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.fulfill({ status: 200, contentType: "text/css", body: "" }) : r.abort()
  })
  await page.goto(path, { waitUntil: "commit" })
  if (wait) { await stands(page); await expect.poll(() => clock(page), { message: "premise: the clock runs" }).toBeGreaterThan(0) }
  return asked
}
const stands = (page: Page, what = "the opening stands, its map with it") => expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!document.querySelector("#ng-open[data-on]") && a?.nodes?.length > 1000 && a.alpha === 1 }), { message: what, timeout: 60_000 }).toBe(true)
const fill = "document.querySelector('#ng-open i').getAnimations()[0]"
const clock = (page: Page): Promise<number> => page.evaluate(`${fill}?.currentTime ?? -1`) as Promise<number>
const at = (page: Page, ms: number) => page.evaluate(`void (${fill}.currentTime = ${ms})`)
const line = (page: Page) => page.evaluate(() => document.querySelector("#ng-open p")!.textContent)
const sent = (page: Page): Promise<W[]> => page.evaluate(() => [...(window as W).posthog].filter((c) => c[0] === "capture" && /^neural_(opening|roll_started)/.test(c[1])).map((c) => [c[1].replace("neural_", ""), ...(c[2]?.by ? [c[2].by] : [])]))
const rolls = async (page: Page) => (await sent(page)).filter((e) => e[0] === "roll_started").map((e) => e[1])
const state = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { path: location.pathname, place: a.currentPos == null ? null : a.nodes[a.currentPos].t, staged: a._staged ?? null, paused: !!a.paused, up: !!document.querySelector("#ng-open[data-on]") } })
const middle = async (page: Page) => { const b = (await page.locator(GO).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
const press = (page: Page, p: { x: number; y: number }, touch: boolean) => touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y)
const hand = (page: Page) => expect(page.locator("[data-tech]").first(), "the hand comes").toBeVisible({ timeout: 45_000 })
/** a point of the map with nothing near it, or a dot, both clear of the button; and no control within a finger's width, for the browser hands a touch beside one to it (the search's own button, the star at a name), and no number at the edge, which shows more map and closes nothing */
const spot = (page: Page, dot: boolean) => page.evaluate((dot) => {
  const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), all = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => { const p = a.pairMid(n), k = a.W / a.cam.vw; return { n, x: (p.x - a.cam.cx) * k + a.W / 2 + c.left, y: (p.y - a.cam.cy) * k + a.H / 2 + c.top } })
  if (dot) { const q = all.filter((d: W) => d.n.ty === "positions" && d.y > 90 && d.y < innerHeight - 190 && a._onMap(document.elementFromPoint(d.x, d.y))).sort((p: W, r: W) => r.n.siteDeg - p.n.siteDeg)[0]; return { x: q.x, y: q.y } }
  const at: W[] = [], was = a._hover, marks = a._marks || []; for (let x = 24; x < innerWidth - 24; x += 12) for (let y = 70; y < innerHeight - 190; y += 12) if ([[0, 0], [28, 0], [-28, 0], [0, 28], [0, -28]].every(([u, v]) => { const e = document.elementFromPoint(x + u, y + v); return !e || a._onMap(e) && !e.closest("button,[role=button],a") }) && !marks.some((m: W) => x > m.l - 28 && x < m.r + 28 && y > m.t - 28 && y < m.b + 28)) at.push({ x, y, d: Math.min(...all.map((q: W) => Math.hypot(q.x - x, q.y - y))) })
  // (by the app's own picker: a move's name is pressed as its ball is)
  try { const p = at.sort((q, r) => r.d - q.d).find((q) => { a._hover = null; a._updateHover({ type: "pointerup", clientX: q.x, clientY: q.y }); return !(a._hover?.idx >= 0) }); if (!p) throw new Error("no bare point of the map"); return { x: p.x, y: p.y } } finally { a._hover = was }
}, dot)

for (const s of [PHONE, TALL, PC]) test.describe(`${s.width}x${s.height}`, () => {
  test.use(on(s))
  const Tap = s.touch ? "Tap" : "Click"

  test("LOOK: the whole map at rest from its first picture, one button and one line, and nothing begins", async ({ page }) => {
    await open(page)
    expect(await page.locator(GO).innerText()).toBe("Start rolling")
    expect(await line(page)).toMatch(new RegExp(`^Starts in [5-8] s\\. ${Tap} anywhere to look around first\\.$`))
    const f = await page.evaluate((go) => {
      const w = window as W, a = w.__neural, c = a.canvas.getBoundingClientRect(), b = document.querySelector(go)!.getBoundingClientRect(), p = document.querySelector("#ng-open p")!.getBoundingClientRect(), k = a.W / a.cam.vw
      const dots = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => a.pairMid(n)).map((q: W) => [(q.x - a.cam.cx) * k + a.W / 2 + c.left, (q.y - a.cam.cy) * k + a.H / 2 + c.top])
      const hit = [[0.5, 0.5], [0.06, 0.5], [0.94, 0.5], [0.5, 0.06], [0.5, 0.94]].filter(([u, v]) => (document.elementFromPoint(b.left + u * b.width, b.top + v * b.height) as W)?.closest(go)).length
      return { cams: w.__cams, n: dots.length, out: dots.filter(([x, y]: number[]) => x < 0 || x > innerWidth || y < 40 || y > b.top).length, wide: (Math.max(...dots.map((d: number[]) => d[0])) - Math.min(...dots.map((d: number[]) => d[0]))) / innerWidth,
        high: (Math.max(...dots.map((d: number[]) => d[1])) - Math.min(...dots.map((d: number[]) => d[1]))) / innerHeight, b: { h: b.height, off: b.left + b.width / 2 - innerWidth / 2, low: innerHeight - b.bottom }, p: { l: p.left, r: innerWidth - p.right, t: p.top - b.bottom, low: innerHeight - p.bottom }, hit,
        live: document.querySelector("#ng-open")!.closest("[aria-live],[role=status],[role=alert]") || document.querySelector("#ng-open [aria-live],#ng-open [role=status],#ng-open [role=alert]") }
    }, GO)
    expect(f.n, "premise: the map's places").toBeGreaterThan(500); expect(f.out, "every place is in sight, under the top row and above the button").toBe(0)
    expect(Math.max(f.wide, f.high), "...and the map fills the room it has").toBeGreaterThan(0.6)
    expect([...new Set(f.cams.map((c: W) => [c.cx, c.cy, c.vw].map((v) => Math.round(v * 100)).join()))].length, `AT REST: one camera on all ${f.cams.length} frames drawn`).toBe(1)
    expect(f.hit, "the button is under a finger at its middle and its four edges").toBe(5); expect(f.b.h).toBeGreaterThanOrEqual(44); expect(Math.abs(f.b.off), "bottom centre").toBeLessThan(1); expect(f.b.low).toBeLessThan(90)
    expect(f.p.t, "the line stands under it").toBeGreaterThan(4); expect(Math.min(f.p.l, f.p.r, f.p.low), "...whole").toBeGreaterThan(4)
    expect(f.live, "a screen reader is not read the seconds").toBeNull()
    expect(await state(page)).toMatchObject({ path: "/", place: null, staged: null, paused: true }); expect(await page.locator("[data-tech]").count()).toBe(0)
    // ONE PLAY MARK: the small one beside the player starts today's session; while the button stands it wears another sign, and it is there for a press as before
    const small = page.locator(".ng-mapyou-play"), sign = () => small.locator("path").getAttribute("d"), name = await small.getAttribute("aria-label"), was = await sign()
    expect(name).toContain("today's session"); await expect(small).toBeVisible(); expect(was, "one play mark while the button stands").not.toMatch(/^M8 5/)
    expect(await sent(page)).toEqual([["opening_shown"]])
    await press(page, await middle(page), s.touch); await hand(page); expect(await sign(), "in the roll it is the play mark again").toMatch(/^M8 5/); expect(await small.getAttribute("aria-label")).toBe(name)
  })

  test("PRESS: the button starts the roll as it always began, once, and Back leads to the opening, Forward to the place", async ({ page }) => {
    await open(page); await expect.poll(() => page.evaluate(() => { const z = (window as W).__cams.slice(-20); return z.length === 20 && z.every((c: W) => c.on && Math.abs(c.vw / z[0].vw - 1) + Math.hypot(c.cx - z[0].cx, c.cy - z[0].cy) / c.vw < 1e-5) }), { message: "premise: the map rests, its button on it" }).toBe(true)
    const rest = await page.evaluate(() => { const c = (window as W).__cams.at(-1); return [c.cx, c.cy, c.vw] }), m = await middle(page)
    await press(page, m, s.touch); await page.waitForTimeout(60); await press(page, m, s.touch)   // two quick presses
    await hand(page); expect(await sent(page)).toEqual([["opening_shown"], ["roll_started", "button"]])
    const there = await state(page); expect(there).toMatchObject({ paused: false, up: false }); expect(there.path).toMatch(/^\/Positions\//)
    // FLIGHT: it begins where the map rested. How far the resting map's middle goes from the last picture before the press to the first of the zoom, and
    // to the next (share of the window's short side): the zoom sets off gently, so a step there is the camera put somewhere else (0.12 without `x`, `y`). (The map
    // may be drawn, and be on its way in, before the button's file has come: the press is where the button goes, not the first picture without it)
    const steps = await page.evaluate((rest) => { const w = window as W, C = w.__cams, from = C.findIndex((c: W, i: number) => i && C[i - 1].on && !c.on), W = innerWidth, H = innerHeight, p = (c: W) => [(rest[0] - c.cx) * W / c.vw, (rest[1] - c.cy) * W / c.vw]
      return [0, 1].map((i) => { const [a, b] = [C[from - 1 + i], C[from + i]].map(p); return Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.min(W, H) }) }, rest)
    expect(Math.max(...steps), `FLIGHT: no jump (${steps.map((v: number) => v.toFixed(3))})`).toBeLessThan(0.05)
    await page.goBack(); await stands(page, "Back: the opening again"); await page.waitForTimeout(400)   // (a press left waiting would start its roll in the next frame)
    expect(await state(page), "Back: nothing begins by itself").toMatchObject({ path: "/", place: null, paused: true, up: true }); expect(await line(page), "...its clock over").toBe(`or ${Tap.toLowerCase()} any dot to look around`)
    await expect.poll(() => page.evaluate((r) => { const c = (window as W).__neural.cam; return Math.hypot(c.cx - r[0], c.cy - r[1]) / r[2] + Math.abs(c.vw / r[2] - 1) }, rest), { message: "...and its map where it rested" }).toBeLessThan(0.01)
    await page.goForward(); await expect.poll(async () => (await state(page)).path).toBe(there.path); await expect(page.locator("#ng-open[data-on]")).toHaveCount(0)
    expect(await rolls(page), "neither step draws a new roll by itself").toHaveLength(1)
  })

  test("DOT: a press on a dot opens its page and starts nothing, and Back leads to the opening", async ({ page }) => {
    await open(page); await press(page, await spot(page, true), s.touch)
    await expect.poll(async () => (await state(page)).path, { message: "its page" }).toMatch(/^\/Positions\//); expect(await state(page)).toMatchObject({ paused: true, up: false }); expect(await rolls(page)).toEqual([])
    await page.goBack(); await stands(page, "Back: the opening again"); await page.waitForTimeout(400); expect(await state(page)).toMatchObject({ path: "/", up: true }); expect(await rolls(page)).toEqual([])
  })
})

// WHAT ENDS THE CLOCK, FOR GOOD: the act comes with half a second to go, and more than that second later nothing has begun
type P = { x: number; y: number }
type Act = [string, (page: Page, touch: boolean, bare: P, button: P) => Promise<unknown>]
const drag = async (page: Page, from: { x: number; y: number }, touch: boolean) => {
  if (!touch) { await page.mouse.move(from.x, from.y); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(from.x - 15 * i, from.y - 20 * i); await page.mouse.up(); return }
  const cdp = await page.context().newCDPSession(page); let t = Date.now() / 1000 - 0.03   // (its own times, 4 ms apart: as fast a flick on every machine)
  const send = (type: string, x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type: type as W, timestamp: (t += 0.004), touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
  await send("touchStart", from.x, from.y); for (let i = 1; i <= 6; i++) await send("touchMove", from.x - 15 * i, from.y - 20 * i); await send("touchEnd", 0, 0)
}
const ACTS: Act[] = [
  ["a press on the bare map", (p, t, bare) => press(p, bare, t)],
  ["a drag of the map", (p, t, bare) => drag(p, bare, t)],
  ["a drag that begins on the button", (p, t, _, button) => drag(p, button, t)],
  ["a key", (p) => p.keyboard.press("Shift")],
  ["the focus on the button", (p) => p.locator(GO).focus()],
  ["the drawer", (p) => p.evaluate(() => (window as W).__neural.openPane())],   // (opened by the app itself: a press on its own button is a press)
]
for (const s of [PHONE, PC]) test.describe(`ENDS ${s.width}x${s.height}`, () => {
  test.use(on(s))
  for (const [what, act] of [...ACTS, ...(s.touch ? [] : [["the wheel", async (p, _, bare) => { await p.mouse.move(bare.x, bare.y); await p.mouse.wheel(0, 40) }] as Act])]) test(what, async ({ page }) => {
    await open(page); const bare = await spot(page, false), button = await middle(page); await at(page, 7500); await act(page, s.touch, bare, button); await page.waitForTimeout(1300)
    expect(await rolls(page), "no roll begins").toEqual([]); expect(await state(page)).toMatchObject({ path: "/", place: null, up: true })
    expect(await line(page)).toBe(`or ${s.touch ? "tap" : "click"} any dot to look around`); await expect(page.locator(GO), "the button stays").toBeVisible()
    if (what === "the drawer") return void expect(await page.evaluate(() => (window as W).__neural.deckShown), "premise: the drawer stands open").toBe(true)
    await press(page, await middle(page), s.touch); await hand(page); expect(await rolls(page), "...and still starts it").toEqual(["button"])
  })
})

test.describe("the clock", () => {
  test.use(on(PHONE))
  test("CLOCK: eight seconds by the wall from the map's standing, told in words and by the fill, then the roll, once", async ({ page }) => {
    await page.addInitScript(() => { const w = window as W, L: W[] = (w.__told = []); const look = () => { const a = w.__neural, p = document.querySelector("#ng-open[data-on] p")?.textContent, i = document.querySelector("#ng-open i"); if (p && a?.nodes?.length && p !== L.at(-1)?.p) L.push({ p, t: performance.now(), wide: new DOMMatrix(getComputedStyle(i!).transform).a }); if (a?.currentPos != null && !w.__began) w.__began = performance.now(); requestAnimationFrame(look) }; requestAnimationFrame(look) })
    await open(page); await expect.poll(() => rolls(page), { timeout: 15_000 }).toEqual(["clock"]); await hand(page)
    const { told, began } = await page.evaluate(() => ({ told: (window as W).__told, began: (window as W).__began })), secs = told.filter((l: W) => /^Starts in/.test(l.p)), n = secs.map((l: W) => +/\d+/.exec(l.p)![0])
    expect(n, "every second in its turn").toEqual([8, 7, 6, 5, 4, 3, 2, 1]); const took = (began - secs[0].t) / 1000; expect(took, `eight seconds (${took.toFixed(2)})`).toBeGreaterThan(7.7); expect(took).toBeLessThan(9.2)
    expect(secs.every((l: W) => Math.abs(l.wide - (8 - +/\d+/.exec(l.p)![0]) / 8) < 0.08), `the fill keeps step: ${secs.map((l: W) => l.wide.toFixed(2))}`).toBe(true)
    expect(await sent(page)).toEqual([["opening_shown"], ["roll_started", "clock"]])
  })

  test("AT ONCE: a press in the very moment the clock ends is one roll", async ({ page }) => {
    await open(page); const m = await middle(page)
    await at(page, 7990); await press(page, m, true); await hand(page); await page.waitForTimeout(600); expect(await rolls(page)).toHaveLength(1)
  })

  test("OUT OF SIGHT it stands still, and goes on with the page", async ({ page }) => {
    await open(page); const hide = (v: boolean) => page.evaluate((v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")) }, v)
    await at(page, 7000); await hide(true); await page.waitForTimeout(100); const was = await clock(page);   // (an animation stops with the next frame)
    await page.waitForTimeout(1500); expect(await clock(page), "out of sight the clock stands").toBe(was); expect(await rolls(page)).toEqual([])
    await hide(false); await expect.poll(() => rolls(page)).toEqual(["clock"])
  })

  test("CALM: under reduced motion nothing runs and nothing fills, the seconds count in words, and the roll begins", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await open(page)
    const look = () => page.evaluate(() => ({ lit: document.querySelector("#ng-open span")!.getAnimations({ subtree: true }).length, fill: document.querySelector("#ng-open i")!.checkVisibility(), p: document.querySelector("#ng-open p")!.textContent }))
    const one = await look(); await page.waitForTimeout(1600); const two = await look()
    expect([one.lit, two.lit, one.fill, two.fill]).toEqual([0, 0, false, false]); expect(one.p).toMatch(/^Starts in \d s\./); expect(two.p).not.toBe(one.p)
    await at(page, 7900); await expect.poll(() => rolls(page)).toEqual(["clock"]); await hand(page)
  })

  test("LIGHTS run over the map from place to place while it rests, the map asleep under them; none once a hand has moved it, and none in the roll", async ({ page }) => {
    await open(page)
    /** the lights in sight, each with its place on the screen and what it is farthest from: a dot of the map at both its ends (px) */
    const lit = () => page.evaluate(() => { const b = document.querySelector("#ng-open button")!.getBoundingClientRect(); return [...document.querySelectorAll("#ng-open em")].filter((e) => e.checkVisibility() && +getComputedStyle(e).opacity > 0.2).map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, b: b.top } }) })
    await expect.poll(async () => (await lit()).length, { message: "lights" }).toBeGreaterThan(2); const all = await lit()
    expect(all.filter((l) => l.x < 0 || l.x > 390 || l.y < 40 || l.y > l.b), "over the map, never over the button").toEqual([])
    const ends = await page.evaluate(() => { const a = (window as W).__neural, k = a.W / a.cam.vw, c = a.canvas.getBoundingClientRect(), dots = a.nodes.map((n: W) => a.pairMid(n)).map((p: W) => [(p.x - a.cam.cx) * k + a.W / 2 + c.left, (p.y - a.cam.cy) * k + a.H / 2 + c.top])
      return [...document.querySelectorAll("#ng-open em")].flatMap((e) => e.getAnimations()).flatMap((an) => (an.effect as KeyframeEffect).getKeyframes().filter((f) => f.transform && /translate/.test(String(f.transform))).map((f) => { const m = new DOMMatrix(String(f.transform)); return Math.min(...dots.map((d: number[]) => Math.hypot(d[0] - m.e, d[1] - m.f))) })) })
    expect(ends.length, "premise: their ways were read").toBeGreaterThan(8); expect(Math.max(...ends), "every light runs from dot to dot").toBeLessThan(1)
    // THE MAP SLEEPS under them and under the seconds: three seconds with no wake of its own ahead (as map-sleeps.spec.ts opens its windows), the clock running
    await at(page, 0); await page.waitForFunction(() => { const a = (window as W).__neural; return a._zz != null && a._dueT - performance.now() / 1000 > 3.25 }, undefined, { timeout: 20_000 }); await at(page, 0)
    const fr = () => page.evaluate(() => { const f = (window as W).__neural._fr; return { drawn: f.drawn, woke: { ...f.woke }, p: document.querySelector("#ng-open p")!.textContent } }), was = await fr(); await page.waitForTimeout(3000); const is = await fr()
    expect((await lit()).length, "...they still run").toBeGreaterThan(0); expect(is.p, "premise: the seconds went on").not.toBe(was.p)
    expect(is.drawn, `THE MAP SLEEPS under them (woke before ${JSON.stringify(was.woke)}, after ${JSON.stringify(is.woke)})`).toBe(was.drawn); await page.keyboard.press("Shift")
    await drag(page, await spot(page, false), true); await expect.poll(async () => (await lit()).length, { message: "the map moved by hand: none" }).toBe(0)
    await press(page, await middle(page), true); await hand(page); expect(await page.locator("#ng-open").evaluate((e) => getComputedStyle(e).opacity)).toBe("0"); expect(await lit()).toEqual([])
  })
})

test.describe("a tap right after a flick of the map", () => {
  test.use(on(PHONE))
  // Where a page keeps a finger's moves for itself (`touch-action: none`, the map), the browser takes a tap up to half a second or more after a fast
  // flick for the end of that flick and sends no click, on a page with nothing of ours too. The lift itself always comes: the button answers to it.
  test("FLICK: the button starts the roll, once", async ({ page }) => {
    await open(page); const m = await middle(page), bare = await spot(page, false)
    await page.evaluate(() => addEventListener("click", () => { (window as W).__clicks = ((window as W).__clicks || 0) + 1 }, true))
    await drag(page, bare, true); await press(page, m, true)
    await expect.poll(() => rolls(page), { message: "a tap right after a flick starts the roll", timeout: 8000 }).toEqual(["button"]); await hand(page); expect(await rolls(page)).toEqual(["button"])
    test.info().annotations.push({ type: "clicks the browser sent", description: String(await page.evaluate(() => (window as W).__clicks || 0)) })
  })
  test("SLIDE: a finger that comes down on the button and lifts beside it starts nothing", async ({ page }) => {
    await open(page); await drag(page, await middle(page), true); await page.waitForTimeout(900); expect(await rolls(page), "a finger lifted beside the button starts nothing").toEqual([]); expect(await state(page)).toMatchObject({ path: "/", up: true })
  })
})

test.describe("the later file, the setting, the start and the introduction", () => {
  test.use(on(PHONE))
  test("NO FILE: the roll starts by itself as it always did", async ({ page }) => {
    await open(page, { file: "never", wait: false }); await hand(page); expect(await sent(page)).toEqual([["roll_started", "auto"]])
  })
  test("A LATE FILE: the roll has begun by itself, the file takes nothing away, and is there for the way back", async ({ page }) => {
    await open(page, { file: 9000, wait: false }); await hand(page); expect(await sent(page)).toEqual([["roll_started", "auto"]]); const was = await state(page)
    await expect.poll(() => page.locator("#ng-open").count(), { message: "it has come", timeout: 20_000 }).toBe(1); await page.waitForTimeout(300)
    expect(await state(page)).toEqual({ ...was, up: false }); expect(await rolls(page)).toEqual(["auto"])
  })
  test("A SLOW FILE, inside the opening's own second: the opening, and no roll by itself", async ({ page }) => {
    await open(page, { file: 700 }); expect(await rolls(page)).toEqual([]); expect(await sent(page)).toEqual([["opening_shown"]])
  })
  test("A FILE THAT COMES AS THE APP'S OWN OPENING HAS BEGUN: that one is taken back, the map rests and sleeps, and the button starts one roll", async ({ page }) => {
    let come!: () => void; const file = new Promise<void>((ok) => { come = ok }); await open(page, { file, wait: false })
    // (its limit is held off here, so that a slow machine meets the same moment: the app's opening minted, no place chosen yet)
    await page.waitForFunction(() => { const a = (window as W).__neural; if (!a?._camOpen || !a._introHold) return false; a._introHold = () => true; return !a.introDone }, undefined, { timeout: 30_000, polling: 16 }); await page.waitForTimeout(400); come()
    await stands(page); expect(await rolls(page)).toEqual([]); await page.keyboard.press("Shift")
    await expect.poll(() => page.evaluate(() => (window as W).__neural._zz != null), { message: "the map sleeps", timeout: 20_000 }).toBe(true)
    await press(page, await middle(page), true); await hand(page); expect(await rolls(page)).toEqual(["button"])
  })
  test("MOUNTED AGAIN on the same page (a sign-in, the router): the opening stands with its clock over, and is not counted again", async ({ page }) => {
    await open(page); await page.keyboard.press("Shift"); await page.evaluate(() => { const w = window as W; w.__neural.__old = true; w.__neural.destroy(); w.__mountNeural() })   // (as the account's host and the router do)
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a && !a.__old }), { message: "premise: a new app", timeout: 20_000 }).toBe(true); await stands(page, "the opening again")
    expect(await line(page)).toBe("or tap any dot to look around"); expect(await page.locator("#ng-open").count(), "the old one is gone").toBe(1); expect(await sent(page)).toEqual([["opening_shown"]])
    await press(page, await middle(page), true); await hand(page); expect(await rolls(page)).toEqual(["button"]); expect(await page.evaluate(() => !!(window as W).__neural._refPage), "a roll like any other").toBe(false)
  })
  test("THE SETTING on: the roll starts at once, and the file is never asked for; its row is in Settings, off by default", async ({ page }) => {
    const asked = await open(page, { settings: { rollOnOpen: true }, wait: false }); await hand(page); await page.waitForTimeout(500); expect(asked).toEqual([]); expect(await sent(page)).toEqual([["roll_started", "auto"]])
    await page.evaluate(() => { const a = (window as W).__neural; a.set("rollOnOpen", false); a.openSettings("rolling") })
    const row = page.locator(".ng-set-row", { hasText: "Start rolling when I open the app" }); await expect(row).toBeVisible({ timeout: 20_000 })
    await row.getByRole("button", { name: "On", exact: true }).click()
    await expect.poll(() => page.evaluate(() => (window as W).__neural.get("rollOnOpen", false))).toBe(true)
  })
  for (const [from, says, place] of [["standing", "Start rolling from standing", /Standing Position/], ["weak", "Start rolling at a weak spot", /./]] as const) test(`START FROM ${from}: the button says so, and does so`, async ({ page }) => {
    await open(page, { settings: { startFrom: from } }); expect(await page.locator(GO).innerText()).toBe(says)
    await press(page, await middle(page), true); await hand(page); expect((await state(page)).place).toMatch(place); expect(await rolls(page)).toEqual(["button"])
  })
  test("THE INTRODUCTION: whom it draws no story for gets the opening, and is counted as before; a story comes instead of it", async ({ page, browser }) => {
    const drawn = (p: Page) => p.evaluate(() => [...(window as W).posthog].filter((c) => c[1] === "neural_onboarding_drawn").map((c) => c[2].group))
    const asked = await open(page, { intro: 0.1 }); await expect.poll(() => drawn(page)).toEqual(["today"]); expect(asked).toEqual(["intro", "opening"]); expect(await sent(page)).toEqual([["opening_shown"]])
    const other = await (await browser.newContext(on(PHONE))).newPage(), got = await open(other, { intro: 0.6, wait: false }); await expect(other.locator("#ng-intro")).toBeVisible({ timeout: 60_000 }); expect(got).toEqual(["intro", "intro-film"]); expect(await other.locator("#ng-open").count()).toBe(0); await other.context().close()
  })
  test("KEYS: the button is there at once, Tab ends the clock, Enter starts the roll", async ({ page }) => {
    await open(page); await at(page, 7000); await page.locator(GO).focus(); await page.waitForTimeout(1300); expect(await rolls(page)).toEqual([]); await expect(page.getByRole("button", { name: "Start rolling", exact: true })).toBeFocused()
    await page.keyboard.press("Enter"); await hand(page); expect(await rolls(page)).toEqual(["button"])
  })
})

// ───── THE WAY BACK, AND THEN THE BUTTON ─────
// WHOEVER STANDS ON "/" WITH THE OPENING ON THE SCREEN CAN START, whatever way led there. After a page had been read the button did nothing
// (the reader still had the clock), and after a practice begun here there was no button at all; both stood behind journeys that
// looked at the opening after a way back and never pressed it. So here it is a table: a way out, a way back, and then THE PRESS.
const tap = async (page: Page, sel: string, touch: boolean) => { const b = (await page.locator(sel).first().boundingBox())!; await press(page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, touch) }
const elsewhere = (page: Page, from = "/") => expect.poll(async () => (await state(page)).path, { message: "premise: another page", timeout: 20_000 }).not.toBe(from)
const read = async (page: Page) => { await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a._readerIntent && a._reader?.root.dataset.readerReady === "true" }), { message: "premise: its page is read", timeout: 20_000 }).toBe(true); await page.waitForTimeout(300) }
/** the camera stands: two looks 700 ms apart see the same picture. (Pressed while it flew to a place, some 260 px in 60 ms, a bare point of the map had a dot under it by then) */
const stood = async (page: Page) => { let was = [NaN, NaN, NaN]; await expect.poll(async () => { const now = await page.evaluate(() => { const { cx, cy, vw } = (window as W).__neural.cam; return [cx, cy, vw] }), same = now.every((v, i) => Math.abs(v - was[i]) < now[2] * 1e-4); was = now; return same }, { message: "premise: the camera has come to rest", intervals: [700], timeout: 20_000 }).toBe(true) }
const OUT: Record<string, (page: Page, touch: boolean) => Promise<unknown>> = {
  "a search": async (p, t) => { await tap(p, ".ng-search", t); await p.waitForTimeout(400); await p.keyboard.type("armbar from mount"); await p.waitForTimeout(500); await p.keyboard.press("Enter"); await elsewhere(p); await read(p) },
  "a dot": async (p, t) => { await press(p, await spot(p, true), t); await elsewhere(p); await hand(p); await p.waitForTimeout(600) },
  "a link": async (p, t) => {
    await OUT["a dot"](p, t); const was = (await state(p)).path
    await expect(p.locator('#neural-root [data-reader][data-reader-ready="true"]'), "premise: its article is there (seconds after the hand, on a busy machine)").toBeVisible({ timeout: 30_000 })
    await p.evaluate(() => { const a = [...document.querySelectorAll<HTMLAnchorElement>("#neural-root [data-reader] a[href]")].find((e) => /^\/(Positions|Transitions|Submissions)\/./.test(new URL(e.href).pathname) && !new URL(e.href).pathname.startsWith(location.pathname.split("/").slice(0, 3).join("/")) && e.checkVisibility())!; a.dataset.on = "link"; a.scrollIntoView({ block: "center" }) })
    await p.locator("[data-on=link]").click(); await elsewhere(p, was); await read(p)
  },
  "a roll": async (p, t) => { await press(p, await middle(p), t); await hand(p); await p.waitForTimeout(600) },
  "a practice": async (p, t) => { await tap(p, ".ng-mapyou-play", t); await elsewhere(p); await expect.poll(() => p.evaluate(() => (window as W).__neural.practiceOpen())).toBe(true); await p.waitForTimeout(500) },
}
const HOME: Record<string, (page: Page, touch: boolean) => Promise<unknown>> = {
  Back: (p) => p.goBack({ waitUntil: "commit" }), Forward: (p) => p.goForward({ waitUntil: "commit" }), Esc: (p) => p.keyboard.press("Escape"),
  // (a search leaves a phone's drawer open over its page: the strip of map beside it closes the drawer, as ever, and the next press is the map's)
  "a press on the map": async (p, t) => { const over = () => p.evaluate((t) => t && (window as W).__neural.deckShown, t); if (await over()) { await press(p, { x: p.viewportSize()!.width - 14, y: 300 }, t); await expect.poll(over, { message: "premise: the drawer closed" }).toBe(false); await p.waitForTimeout(600) }
    await stood(p); const at = await spot(p, false); await p.evaluate(() => { const w = window as W; w.__got = null; addEventListener("pointerdown", (e) => { w.__got = w.__neural._onMap(e.target) ? "the map" : String((e.target as W).className || (e.target as W).tagName) }, { capture: true, once: true }) })
    await press(p, at, t); expect(await p.evaluate(() => (window as W).__got), "premise: who got the press").toBe("the map") }, "the logo": (p, t) => tap(p, ".ng-logo", t),
}
/** out, then the ways back; `pc`: on a computer too */
const TABLE: [string, string[], boolean?][] = [
  ["a search", ["Back"], true], ["a search", ["Esc"], true], ["a search", ["a press on the map"]], ["a search", ["Back", "Forward", "Back"]],
  ["a dot", ["Back"]], ["a dot", ["Esc"]], ["a dot", ["a press on the map"], true], ["a dot", ["Back", "Forward", "Back"], true], ["a dot", ["Esc", "Back", "Back"]],
  ["a link", ["Back", "Back"], true], ["a link", ["Esc"]],
  ["a roll", ["Back"], true], ["a roll", ["Esc"]], ["a roll", ["a press on the map"]], ["a roll", ["Back", "Forward", "Back"]],
  ["a practice", ["Esc"], true], ["a practice", ["Back"], true], ["a practice", ["Back", "Forward", "Back"]], ["a practice", ["the logo", "Esc"], true],
]
for (const s of [PHONE, PC]) test.describe(`WAY BACK ${s.width}x${s.height}`, () => {
  test.use(on(s))
  for (const [out, ways, pc] of TABLE) if (pc || s.touch) test(`${out}, ${ways.join(", ")}: the front page waits again, and its button starts a roll`, async ({ page }) => {
    await open(page); await OUT[out](page, s.touch)
    for (const w of ways) { await HOME[w](page, s.touch); await page.waitForTimeout(w === ways.at(-1) ? 0 : 900) }
    await stands(page, "the opening stands again"); await page.waitForTimeout(500)
    const n = (await rolls(page)).length; expect(await state(page), "it waits, and nothing begins by itself").toMatchObject({ path: "/", paused: true, up: true }); expect(await page.locator("[data-tech]").count(), "no hand").toBe(0)
    expect(n, "premise: the rolls begun until here").toBe(out === "a roll" ? 1 : 0); expect(await line(page), "its clock over").toBe(`or ${s.touch ? "tap" : "click"} any dot to look around`)
    await press(page, await middle(page), s.touch)
    await expect(page.locator("[data-tech]").first(), "THE PRESS: a hand comes").toBeVisible({ timeout: 20_000 })
    expect(await state(page), "...in a roll that runs").toMatchObject({ paused: false, up: false }); expect((await rolls(page)).slice(n), "one roll, by the button").toEqual(["button"])
    expect(await page.evaluate(() => !!(window as W).__neural._refPage), "framed as a roll, not as a page of ideas").toBe(false)
  })

  test("THE SAME PLACE: a roll begun after a way back stands on the screen where the first one stood", async ({ page }) => {
    const y = async () => { await hand(page); let was = NaN; await expect.poll(async () => { const now = await page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.currentPos], p = a.pairMid(n); return (p.y - a.cam.cy) * a.W / a.cam.vw + a.H / 2 }), still = Math.abs(now - was) < 0.05; was = now; return still }, { message: "premise: the camera has come to rest", intervals: [700], timeout: 20_000 }).toBe(true); return was }
    await open(page, { settings: { startFrom: "standing" } }); await press(page, await middle(page), s.touch); const first = await y(), side = () => page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].id }), at1 = await side()
    // (the side is drawn 50/50 for every roll, and each side of a place stands on the map with its own moves, v1.439.0: the same draw both times)
    await page.goBack({ waitUntil: "commit" }); await stands(page); await page.evaluate(() => (window as W).__neural.rig("role", [0])); await press(page, await middle(page), s.touch); const again = await y()
    expect(await side(), "premise: the same place, from the same side").toBe(at1); expect(Math.abs(again - first), `the place stands as at first (${first.toFixed(1)}, ${again.toFixed(1)})`).toBeLessThan(3)
  })
})

test.describe("a practice begun on the front page", () => {
  test.use(on(PHONE))
  test("ITS WAY OUT: Back from the front page it leaves behind is one step off the site, however often it was opened, and the practice goes on where it was", async ({ page }) => {
    await open(page); await OUT["a practice"](page, true); const card = () => page.evaluate(() => { const s = (window as W).__neural._session; return s && [s.idx || 0, s.keys.length, s.czOpen ?? null].join() }), was = await card(); expect(was, "premise: a session").toBeTruthy()
    for (let i = 0; i < 2; i++) { await page.keyboard.press("Escape"); await stands(page); expect(await state(page)).toMatchObject({ path: "/", up: true }); if (!i) { await tap(page, ".ng-mapyou-play", true); await page.waitForTimeout(900); expect(await card(), "the practice goes on where it was").toBe(was) } }
    await page.waitForTimeout(500); await page.goBack({ waitUntil: "commit" }).catch(() => {}); await expect.poll(() => page.url(), { message: "one Back leaves the site" }).toBe("about:blank")
  })
  test("BEGUN WHILE THE MAP LOADS: with its drawer closed there is a way on", async ({ page }) => {
    let come!: () => void; await open(page, { graph: new Promise<void>((ok) => { come = ok }), wait: false }); await expect(page.locator(GO)).toBeVisible({ timeout: 20_000 }); await tap(page, ".ng-mapyou-play", true); await page.waitForTimeout(300); await expect(page.locator(".ng-mapyou-play"), "the press shows").toHaveAttribute("aria-busy", "true"); come()
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural.nodes && (window as W).__neural.practiceOpen()), { message: "pressed before the map is there, it opens with it", timeout: 40_000 }).toBe(true); await page.waitForTimeout(2500); await page.keyboard.press("Escape")
    await expect.poll(async () => (await state(page)).up || (await page.locator("[data-tech]").count()) > 0, { message: "the button, or a roll that runs", timeout: 15_000 }).toBe(true)
    if ((await state(page)).up) { await press(page, await middle(page), true); await hand(page) }
  })
})

// ───── ONE PRESS, ONE ROLL ─────
for (const s of [PHONE, PC]) test.describe(`ONE PRESS ${s.width}x${s.height}`, () => {
  test.use(on(s))
  for (const ms of [300, 700, 1000, 1500]) test(`a second press ${ms} ms after the first neither closes the start nor starts another`, async ({ page }) => {
    await open(page); const m = await middle(page); await press(page, m, s.touch); await page.waitForTimeout(ms); const early = !(await page.locator("[data-tech]").count()); await press(page, m, s.touch)
    test.info().annotations.push({ type: "the hand was still on its way", description: String(early) }); await hand(page); await page.waitForTimeout(500)
    expect(await rolls(page), "one roll").toEqual(["button"]); expect(await state(page), "...and it runs").toMatchObject({ up: false })
    // (where the hand was there already, the second press was a card's, and the roll may have gone on to a move or a catch)
    if (early) expect((await state(page)).path).toMatch(/^\/Positions\//); else expect((await state(page)).path, "the roll goes on").not.toBe("/")
  })
})
test.describe("a tablet under a finger", () => {
  test.use(on({ width: 1180, height: 820, touch: true }))
  test("LIFTED OVER IT: the tap that closes a page and brings the button up under the finger does not press it", async ({ page }) => {
    await open(page); const m = await middle(page); await OUT["a dot"](page, true)
    // (the close is the tap's own, on its lift: here by the page's own hand, so that the tap may land wherever the button will stand)
    await page.evaluate(() => addEventListener("pointerup", () => { const w = window as W; w.__neural._closePage(); w.__closed = document.querySelector("#ng-open[data-on]") != null }, { capture: true, once: true }))
    await press(page, m, true); await stands(page, "the tap closed the page and pressed nothing: the opening stands"); expect(await page.evaluate(() => (window as W).__closed), "premise: it stood there before the click").toBe(true); await page.waitForTimeout(900)
    expect(await rolls(page), "no roll").toEqual([]); expect(await state(page)).toMatchObject({ path: "/", up: true })
  })
})

// ───── WHOSE PRESS, WHOSE CLOCK ─────
test.describe("a roll begins from the opening on the screen, and from nothing else", () => {
  test.use(on(PHONE))
  test("MOUNTED ANEW UNDER A RUNNING CLOCK: the new opening's clock runs to its own end, and starts the roll", async ({ page }) => {
    await open(page); await at(page, 6500); await page.evaluate(() => { const w = window as W; w.__neural.__old = true; w.__neural.destroy(); w.__mountNeural() })
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a && !a.__old }), { message: "premise: a new app", timeout: 20_000 }).toBe(true); await stands(page); await page.waitForTimeout(1700)
    expect(await line(page), "the old one's end ends nothing here").toMatch(/^Starts in \d s\./); expect(await rolls(page)).toEqual([])
    await at(page, 7900); await expect.poll(() => rolls(page), { message: "a full button starts the roll" }).toEqual(["clock"]); await hand(page); expect(await sent(page)).toEqual([["opening_shown"], ["roll_started", "clock"]])
  })
  test("A WORD LEFT OVER: pressed while the start still waits, then a dot: that page opens, and Back starts nothing by itself", async ({ page }) => {
    let come!: () => void; await open(page, { graph: new Promise<void>((ok) => { come = ok }), weights: 20_000, wait: false }); await expect(page.locator(GO)).toBeVisible({ timeout: 20_000 }); await press(page, await middle(page), true); come()
    await page.waitForFunction(() => (window as W).__neural?.nodes?.length > 1000 && (window as W).__neural.introDone, undefined, { timeout: 40_000, polling: 16 }); await press(page, await spot(page, true), true); await elsewhere(page)
    await page.waitForTimeout(600); await page.goBack({ waitUntil: "commit" }); await stands(page); await page.waitForTimeout(2000); expect(await rolls(page), "nothing begins by itself").toEqual([]); expect(await state(page)).toMatchObject({ path: "/", up: true })
  })
  test("PRESSED WHILE THE MAP LOADS: the button says so, no dots are promised, and one roll starts with the map", async ({ page }) => {
    let come!: () => void; await open(page, { graph: new Promise<void>((ok) => { come = ok }), wait: false }); await expect(page.locator(GO)).toBeVisible({ timeout: 20_000 }); expect(await page.locator(GO).innerText()).toBe("Start rolling")
    await press(page, await middle(page), true); await page.waitForTimeout(300); expect(await page.locator(GO).innerText(), "the press counted").toBe("Starting the roll\u2026"); expect(await line(page)).toBe("The map is still loading")
    come(); await hand(page); expect(await rolls(page)).toEqual(["button"])
  })
  test("...AND TAKEN BACK by whatever is pressed after it", async ({ page }) => {
    let come!: () => void; await open(page, { graph: new Promise<void>((ok) => { come = ok }), wait: false }); await expect(page.locator(GO)).toBeVisible({ timeout: 20_000 }); await press(page, await middle(page), true); await page.waitForTimeout(200); await press(page, { x: 200, y: 260 }, true); await page.waitForTimeout(200)
    expect(await page.locator(GO).innerText(), "the button says what is true").toBe("Start rolling"); expect(await line(page), "no promise of dots that are not there").toBe("The map is still loading")
    come(); await stands(page); await page.waitForTimeout(2200); expect(await rolls(page), "the later press is the player's word").toEqual([]); expect(await line(page)).toBe("or tap any dot to look around")
  })
  for (const [what, sel] of [["Search", ".ng-search"], ["the sidebar's button", ".ng-logo"], ["the player", ".ng-mapyou-me"]]) test(`FOCUS set on ${what} by assistive software, with no key: the clock is over`, async ({ page }) => {
    await open(page); await at(page, 7400); await page.evaluate((s) => { const e = document.querySelector<HTMLElement>(s)!; (e.matches("button,a,[tabindex]") ? e : e.querySelector<HTMLElement>("button,a,[tabindex]")!).focus() }, sel); expect(await page.evaluate(() => document.activeElement !== document.body), "premise: focused").toBe(true)
    await page.waitForTimeout(1300); expect(await rolls(page), "no roll begins").toEqual([]); expect(await line(page)).toBe("or tap any dot to look around")
  })
  test("A PAGE ASKED FOR AND NOT YET THERE, then the button: the press is the player's last word, and a hand comes", async ({ page }) => {
    await open(page); let come!: () => void; const wait = new Promise<void>((ok) => { come = ok }); await page.route(/\/(Positions|Transitions|Submissions)\//, async (r) => { await wait; await r.continue().catch(() => {}) })
    // (a page the app has no title for yet: its address waits for it, and the front page stands under the reader's empty ground until then)
    await page.evaluate(() => { void (window as W).__neural._readArticle("/Submissions/Armbar-from-Mount", true, true) }); await page.waitForTimeout(600); expect(await state(page), "premise: still here, its page on its way").toMatchObject({ path: "/", up: true })
    await press(page, await middle(page), true); await hand(page); expect(await state(page)).toMatchObject({ paused: false, up: false }); const at1 = (await state(page)).path; come(); await page.waitForTimeout(1500); expect((await state(page)).path, "the page it left does not come after it").toBe(at1)
  })
  test("AN UNKNOWN WORD in ?onboarding= is as none: the map waits, and nobody is drawn", async ({ page }) => {
    await open(page, { path: "/?onboarding=nonsense" }); expect(await sent(page)).toEqual([["opening_shown"]]); expect(await page.evaluate(() => (window as W).posthog.filter((c: W) => /onboarding/.test(c[1])).length)).toBe(0)
  })
  test("THE LIGHTS stop thirty seconds after the last touch, and then the page asks for no frame and no timer of its own", async ({ page }) => {
    test.setTimeout(120_000)
    await page.addInitScript(() => { const w = window as W, raf = w.requestAnimationFrame.bind(w), late = w.setTimeout.bind(w); w.__asked = { raf: 0, late: 0 }; w.requestAnimationFrame = (f: W) => { if (f.name !== "look") w.__asked.raf++; return raf(f) }; w.setTimeout = (f: W, ms: number, ...a: W[]) => { w.__asked.late++; return late(f, ms, ...a) } })
    await open(page); await page.keyboard.press("Shift"); const lit = () => page.evaluate(() => [...document.querySelectorAll("#ng-open em")].flatMap((e) => e.getAnimations()).filter((a) => a.playState === "running").length)
    await page.waitForTimeout(24_000); expect(await lit(), "twenty-four seconds after it they still run").toBeGreaterThan(0)
    await page.waitForTimeout(10_000); expect(await lit(), "thirty-four seconds after it the last ones have run out").toBe(0)
    const asked = () => page.evaluate(() => ({ ...(window as W).__asked, drawn: (window as W).__neural._fr.drawn })), was = await asked(); await page.waitForTimeout(3000); const is = await asked()
    expect([is.raf - was.raf, is.drawn - was.drawn], "the map sleeps, and nothing asks for a frame").toEqual([0, 0]); expect(is.late - was.late, "...nor comes back by a timer").toBeLessThan(4)
    await press(page, await spot(page, false), true); await expect.poll(lit, { message: "a touch brings them back", timeout: 8000 }).toBeGreaterThan(0)
  })
})
