import { expect, test, type Page } from "@playwright/test"

/**
 * THE FRONT PAGE WAITS (v1.437.0), AND COUNTS DOWN (v1.440.0): neural/src/opening.src.js. "/" shows the whole map at rest; once it stands, a thin ring runs
 * out beside "Rolling in 5", 4, 3, 2, 1, and the roll starts. Any act ends the count for good, and nothing on the page is there to be pressed.
 *
 * HOW THESE RUN: AS A VISITOR'S PAGE. No test mode (there the setting "Start rolling when I open the app" stands on by default, so every journey of
 * the DSL begins as it always did, and is blind to this): a plain `page.goto("/")`, the app's own frame loop, real time, the first roll's draws
 * pinned by the production rig (`__NEURAL_RIG`), the network hermetic. A journey elsewhere that opens "/" like this and wants a hand runs the count
 * out (`pressStart`, e2e/front-page.ts). THE CLOCK IS THE RING, one Web Animation, so a test moves it on instead of waiting (`at`);
 * CLOCK alone waits its five seconds, by the wall.
 *
 * GONE WITH THE BUTTON (v1.440.0), its claims being about a press on it: two quick presses, a second press while the start is under way, a tap after a
 * flick, a finger lifted beside it, the lift of a tap that closed a page, Tab and Enter, a press while the map loads and its taking back, the roll begun
 * from a way back and where its place stands; and with the small play over the player, a practice begun by it while the map loads.
 *
 * GONE WITH THE SMALL LIGHTS (v1.440.1), which ran over the resting map: that they run from dot to dot and never over the count, that none is left in the
 * roll, once a hand has moved the map or thirty seconds after the last touch, that a touch brings them back. NOTHING MOVES BUT THE COUNT is their opposite.
 *
 * NOT CAUGHT BY ANY TEST: the whole close (`app._pullBack()`) run after an early act, where the app sends the camera alone to its rest. It shut the sidebar
 * until the second entry's mark was kept (`opening-sidebar-takes-the-mark`); since then nothing here sees it, so do not take it for covered.
 */
type W = any
const PHONE = { width: 390, height: 631, touch: true }, TALL = { width: 390, height: 691, touch: true }, PC = { width: 1440, height: 900, touch: false }
const on = (s: typeof PC) => ({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch, isMobile: s.touch })
const COUNT = "#ng-open div"   // (the ring and its words: on the screen while `#ng-open` says `data-count`)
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
const fill = "document.querySelector('#ng-open circle:last-child').getAnimations()[0]"
const clock = (page: Page): Promise<number> => page.evaluate(`${fill}?.currentTime ?? -1`) as Promise<number>
const at = (page: Page, ms: number) => page.evaluate(`void (${fill}.currentTime = ${ms})`)
/** what moves in the opening's own layer beside the ring: every animation and every fade that runs, by its element */
const moving = (page: Page) => page.evaluate(() => document.querySelector("#ng-open")!.getAnimations({ subtree: true }).filter((a) => a.playState === "running").map((a) => (a.effect as KeyframeEffect).target!).filter((e) => !e.matches("circle:last-child")).map((e) => e.localName))
/** the words of the count, or null where there is none */
const line = (page: Page) => page.evaluate(() => document.querySelector("#ng-open[data-on][data-count] b")?.textContent ?? null)
const counts = async (page: Page, what: string, as = /^Rolling in \d$/) => expect(await line(page) ?? "no count", what).toMatch(as)   // (a null would fail by the matcher's own words, not by these)
/** the count's last moment, and the roll it starts */
const start = async (page: Page) => { await counts(page, "premise: the count runs"); await at(page, 4990); await hand(page) }
/** the count is over, and out of sight; what is left is the map, which waits */
const quiet = async (page: Page, what: string) => { expect(await line(page), `${what}: no count`).toBeNull(); await expect.poll(() => page.locator(COUNT).evaluate((e) => getComputedStyle(e).opacity), { message: `${what}: it has faded away` }).toBe("0") }
const sent = (page: Page): Promise<W[]> => page.evaluate(() => [...(window as W).posthog].filter((c) => c[0] === "capture" && /^neural_(opening|roll_started)/.test(c[1])).map((c) => [c[1].replace("neural_", ""), ...(c[2]?.by ? [c[2].by] : [])]))
const rolls = async (page: Page) => (await sent(page)).filter((e) => e[0] === "roll_started").map((e) => e[1])
const state = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { path: location.pathname, place: a.currentPos == null ? null : a.nodes[a.currentPos].t, staged: a._staged ?? null, paused: !!a.paused, up: !!document.querySelector("#ng-open[data-on]") } })
const middle = async (page: Page) => { const b = (await page.locator(COUNT).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
const press = (page: Page, p: { x: number; y: number }, touch: boolean) => touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y)
const hand = (page: Page) => expect(page.locator("[data-tech]").first(), "the hand comes").toBeVisible({ timeout: 45_000 })
/** a point of the map with nothing near it, or a dot, both clear of the count; and no control within a finger's width, for the browser hands a touch beside one to it (the search's own button, the star at a name), and no number at the edge, which shows more map and closes nothing */
const spot = (page: Page, dot: boolean) => page.evaluate((dot) => {
  const a = (window as W).__neural, c = a.canvas.getBoundingClientRect(), all = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => { const p = a.pairMid(n), k = a.W / a.cam.vw; return { n, x: (p.x - a.cam.cx) * k + a.W / 2 + c.left, y: (p.y - a.cam.cy) * k + a.H / 2 + c.top } })
  if (dot) { const q = all.filter((d: W) => d.n.ty === "positions" && d.y > 90 && d.y < innerHeight - 190 && a._onMap(document.elementFromPoint(d.x, d.y))).sort((p: W, r: W) => r.n.siteDeg - p.n.siteDeg)[0]; return { x: q.x, y: q.y } }
  const at: W[] = [], was = a._hover, marks = a._marks || []; for (let x = 24; x < innerWidth - 24; x += 12) for (let y = 70; y < innerHeight - 190; y += 12) if ([[0, 0], [28, 0], [-28, 0], [0, 28], [0, -28]].every(([u, v]) => { const e = document.elementFromPoint(x + u, y + v); return !e || a._onMap(e) && !e.closest("button,[role=button],a") }) && !marks.some((m: W) => x > m.l - 28 && x < m.r + 28 && y > m.t - 28 && y < m.b + 28)) at.push({ x, y, d: Math.min(...all.map((q: W) => Math.hypot(q.x - x, q.y - y))) })
  // (by the app's own picker: a move's name is pressed as its ball is)
  try { const p = at.sort((q, r) => r.d - q.d).find((q) => { a._hover = null; a._updateHover({ type: "pointerup", clientX: q.x, clientY: q.y }); return !(a._hover?.idx >= 0) }); if (!p) throw new Error("no bare point of the map"); return { x: p.x, y: p.y } } finally { a._hover = was }
}, dot)

for (const s of [PHONE, TALL, PC]) test.describe(`${s.width}x${s.height}`, () => {
  test.use(on(s))
  test("LOOK: the whole map at rest from its first picture, a ring and its number low in the middle, nothing to press, and nothing begins", async ({ page }) => {
    await open(page); await at(page, 0)
    const f = await page.evaluate((sel) => {
      const w = window as W, a = w.__neural, c = a.canvas.getBoundingClientRect(), box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), b = box(sel), disc = box("[data-map-player] .ng-badge-av"), ring = box("#ng-open svg"), k = a.W / a.cam.vw, words = document.querySelector("#ng-open b")!
      const dots = a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => a.pairMid(n)).map((q: W) => [(q.x - a.cam.cx) * k + a.W / 2 + c.left, (q.y - a.cam.cy) * k + a.H / 2 + c.top])
      const low: string[] = []; for (let x = innerWidth / 2 - 130; x <= innerWidth / 2 + 130; x += 10) for (let y = innerHeight - 130; y < innerHeight - 2; y += 8) { const e = document.elementFromPoint(x, y); if (!e || !a._onMap(e)) low.push(`${x},${y} ${(e as W)?.tagName}.${(e as W)?.className}`) }
      return { cams: w.__cams, n: dots.length, out: dots.filter(([x, y]: number[]) => x < 0 || x > innerWidth || y < 40 || y > b.top).length, wide: (Math.max(...dots.map((d: number[]) => d[0])) - Math.min(...dots.map((d: number[]) => d[0]))) / innerWidth,
        high: (Math.max(...dots.map((d: number[]) => d[1])) - Math.min(...dots.map((d: number[]) => d[1]))) / innerHeight, off: b.left + b.width / 2 - innerWidth / 2, beside: (b.top + b.bottom) / 2 - (disc.top + disc.bottom) / 2, gap: b.left - disc.right, ring: [ring.width, ring.height], px: getComputedStyle(words).fontSize,
        low, keys: document.querySelectorAll("#ng-open :is(button,a,input,[tabindex],[role=button])").length, hushed: [...document.querySelectorAll("#ng-open :is(b,i)")].every((e) => e.getAttribute("aria-hidden") === "true" && !e.closest("[aria-live],[role=status],[role=alert]")), said: document.querySelector("#ng-open [role=status]")!.textContent, corner: document.querySelectorAll("[data-map-you] button").length }
    }, COUNT)
    await counts(page, "the count, from its beginning", /^Rolling in [45]$/)
    expect(f.n, "premise: the map's places").toBeGreaterThan(500); expect(f.out, "every place is in sight, under the top row and above the count").toBe(0)
    expect(Math.max(f.wide, f.high), "...and the map fills the room it has").toBeGreaterThan(0.6)
    expect([...new Set(f.cams.map((c: W) => [c.cx, c.cy, c.vw].map((v) => Math.round(v * 100)).join()))].length, `AT REST: one camera on all ${f.cams.length} frames drawn`).toBe(1)
    expect(Math.abs(f.off), "in the middle").toBeLessThan(1); expect(Math.abs(f.beside), "at the height of the player's disc").toBeLessThan(3); expect(f.gap, "...and clear of it").toBeGreaterThan(20); expect([...f.ring, f.px]).toEqual([18, 18, "13px"])
    expect(f.low, "NOTHING AT THE BOTTOM CATCHES A PRESS: it is the map's, the count's own place too").toEqual([]); expect(f.keys, "...and nothing there takes the focus").toBe(0)
    expect(f.hushed, "a screen reader is not read the seconds").toBe(true); expect(f.said, "...it is told once").toBe("A roll starts in five seconds. Any key keeps you on the map.")
    expect(await state(page)).toMatchObject({ path: "/", place: null, staged: null, paused: true }); expect(await page.locator("[data-tech]").count()).toBe(0)
    expect(f.corner, "the player alone in the corner, no second play").toBe(1); expect(await sent(page)).toEqual([["opening_shown"]])
  })

  test("START: the count's end starts the roll as it always began, once, and Back leads to the opening, without the count, Forward to the place", async ({ page }) => {
    await open(page); await expect.poll(async () => { await at(page, 0); return page.evaluate(() => { const z = (window as W).__cams.slice(-20); return z.length === 20 && z.every((c: W) => c.on && Math.abs(c.vw / z[0].vw - 1) + Math.hypot(c.cx - z[0].cx, c.cy - z[0].cy) / c.vw < 1e-5) }) }, { message: "premise: the map rests, its count on it" }).toBe(true)
    const rest = await page.evaluate(() => { const c = (window as W).__cams.at(-1); return [c.cx, c.cy, c.vw] })
    await start(page); expect(await sent(page)).toEqual([["opening_shown"], ["roll_started", "clock"]]); await quiet(page, "in the roll")
    const there = await state(page); expect(there).toMatchObject({ paused: false, up: false }); expect(there.path).toMatch(/^\/Positions\//)
    // FLIGHT: it begins where the map rested. How far the resting map's middle goes from the last picture of the count to the first of the zoom, and
    // to the next (share of the window's short side): the zoom sets off gently, so a step there is the camera put somewhere else (0.12 without `x`, `y`). (The map
    // may be drawn, and be on its way in, before the small file has come: the last picture is where the opening goes, not the first without it)
    const steps = await page.evaluate((rest) => { const w = window as W, C = w.__cams, from = C.findIndex((c: W, i: number) => i && C[i - 1].on && !c.on), W = innerWidth, H = innerHeight, p = (c: W) => [(rest[0] - c.cx) * W / c.vw, (rest[1] - c.cy) * W / c.vw]
      return [0, 1].map((i) => { const [a, b] = [C[from - 1 + i], C[from + i]].map(p); return Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.min(W, H) }) }, rest)
    expect(Math.max(...steps), `FLIGHT: no jump (${steps.map((v: number) => v.toFixed(3))})`).toBeLessThan(0.05)
    await page.goBack(); await stands(page, "Back: the opening again"); await page.waitForTimeout(900)
    expect(await state(page), "Back: nothing begins by itself").toMatchObject({ path: "/", place: null, paused: true, up: true }); await quiet(page, "Back")
    await expect.poll(() => page.evaluate((r) => { const c = (window as W).__neural.cam; return Math.hypot(c.cx - r[0], c.cy - r[1]) / r[2] + Math.abs(c.vw / r[2] - 1) }, rest), { message: "...and its map where it rested" }).toBeLessThan(0.01)
    await page.goForward(); await expect.poll(async () => (await state(page)).path).toBe(there.path); await expect(page.locator("#ng-open[data-on]")).toHaveCount(0)
    expect(await rolls(page), "neither step draws a new roll by itself").toHaveLength(1)
  })

  test("DOT: a press on a dot opens its page and starts nothing, and Back leads to the opening", async ({ page }) => {
    await open(page); await press(page, await spot(page, true), s.touch)
    await expect.poll(async () => (await state(page)).path, { message: "its page" }).toMatch(/^\/Positions\//); expect(await state(page)).toMatchObject({ paused: true, up: false }); expect(await rolls(page)).toEqual([])
    await page.goBack(); await stands(page, "Back: the opening again"); await page.waitForTimeout(900); expect(await state(page)).toMatchObject({ path: "/", up: true }); expect(await rolls(page)).toEqual([]); await quiet(page, "Back")
  })
})

// WHAT ENDS THE CLOCK, FOR GOOD: the act comes with half a second to go, and more than that second later nothing has begun
type P = { x: number; y: number }
type Act = [string, (page: Page, touch: boolean, bare: P, low: P) => Promise<unknown>]
const drag = async (page: Page, from: { x: number; y: number }, touch: boolean) => {
  if (!touch) { await page.mouse.move(from.x, from.y); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(from.x - 15 * i, from.y - 20 * i); await page.mouse.up(); return }
  const cdp = await page.context().newCDPSession(page); let t = Date.now() / 1000 - 0.03   // (its own times, 4 ms apart: as fast a flick on every machine)
  const send = (type: string, x: number, y: number) => cdp.send("Input.dispatchTouchEvent", { type: type as W, timestamp: (t += 0.004), touchPoints: type === "touchEnd" ? [] : [{ x, y }] })
  await send("touchStart", from.x, from.y); for (let i = 1; i <= 6; i++) await send("touchMove", from.x - 15 * i, from.y - 20 * i); await send("touchEnd", 0, 0)
}
const ACTS: Act[] = [
  ["a press on the bare map", (p, t, bare) => press(p, bare, t)],
  ["a drag of the map", (p, t, bare) => drag(p, bare, t)],
  ["a press where the count stands", (p, t, _, low) => press(p, low, t)],
  ["a drag that begins where the count stands", (p, t, _, low) => drag(p, low, t)],
  ["a key", (p) => p.keyboard.press("Shift")],
  ["the drawer", (p) => p.evaluate(() => (window as W).__neural.openPane())],   // (opened by the app itself: a press on its own button is a press)
  ["a dialog", (p) => p.evaluate(() => (window as W).__neural.openSettings())],
]
for (const s of [PHONE, PC]) test.describe(`ENDS ${s.width}x${s.height}`, () => {
  test.use(on(s))
  for (const [what, act] of [...ACTS, ...(s.touch ? [] : [["the wheel", async (p, _, bare) => { await p.mouse.move(bare.x, bare.y); await p.mouse.wheel(0, 40) }] as Act])]) test(what, async ({ page }) => {
    await open(page); await at(page, 0); const bare = await spot(page, false), low = await middle(page); await at(page, 4500); await act(page, s.touch, bare, low); await page.waitForTimeout(1300)
    expect(await rolls(page), "no roll begins").toEqual([]); expect(await state(page)).toMatchObject({ path: "/", place: null, up: true }); await quiet(page, "after the act")
    await page.waitForTimeout(700); await quiet(page, "...and it does not come back")
    if (what === "the drawer") expect(await page.evaluate(() => (window as W).__neural.deckShown), "premise: the drawer stands open").toBe(true)
  })
  if (!s.touch) test("NO ACT: a mouse that only moves, over the map and its dots, ends nothing: the roll begins", async ({ page }) => {
    await open(page); await at(page, 0); const bare = await spot(page, false), dot = await spot(page, true); await at(page, 3500)
    for (let i = 0; i < 6; i++) { const q = i % 2 ? bare : dot; await page.mouse.move(q.x, q.y, { steps: 4 }); await page.waitForTimeout(60) }
    await counts(page, "the count goes on under the mouse"); await expect.poll(() => rolls(page), { message: "...to its end" }).toEqual(["clock"])
  })
})

test.describe("the clock", () => {
  test.use(on(PHONE))
  test("CLOCK: five seconds by the wall from the picture on which the map has come up whole, told in words and by the ring, then the roll, once", async ({ page }) => {
    await page.addInitScript(() => { const w = window as W, L: W[] = (w.__told = []), G: W = (w.__gap = { ms: 0 }); let last = performance.now(); const look = () => { const now = performance.now(); if (w.__up && !w.__began && now - last > G.ms) Object.assign(G, { ms: Math.round(now - last), at: Math.round(last - w.__up) }); last = now; const a = w.__neural, o = document.querySelector("#ng-open[data-on]"), p = o?.hasAttribute("data-count") ? o.querySelector("b")!.textContent : null; if (o && a?.nodes?.length) { if (a.alpha === 1) w.__up ??= performance.now(); else if (p) w.__early = a.alpha }; if (p && p !== L.at(-1)?.p) L.push({ p, t: performance.now(), gone: -parseFloat(getComputedStyle(o!.querySelector("circle:last-child")!).strokeDashoffset) }); if (a?.currentPos != null && !w.__began) w.__began = performance.now(); requestAnimationFrame(look) }; requestAnimationFrame(look) })
    await open(page); await expect.poll(() => rolls(page), { timeout: 15_000 }).toEqual(["clock"]); await hand(page)
    const { told, began, up, early, gap } = await page.evaluate(() => { const w = window as W; return { told: w.__told, began: w.__began, up: w.__up, early: w.__early ?? null, gap: w.__gap } }), n = told.map((l: W) => +/\d+/.exec(l.p)![0])
    expect(early, "no count over a map that is still coming up").toBeNull()
    expect(n, `every second in its turn (told at ${told.map((l: W) => Math.round(l.t - up))} ms, the roll at ${Math.round(began - up)}; the longest time without a picture ${gap.ms} ms, at ${gap.at})`).toEqual([5, 4, 3, 2, 1]); const took = (began - up) / 1000; expect(took, `five seconds from the map's standing (${took.toFixed(2)})`).toBeGreaterThan(4.9); expect(took).toBeLessThan(6)
    expect(told.every((l: W) => Math.abs(l.gone - (5 - +/\d+/.exec(l.p)![0]) / 5) < 0.06), `the ring keeps step: ${told.map((l: W) => l.gone.toFixed(2))}`).toBe(true)
    expect(await sent(page)).toEqual([["opening_shown"], ["roll_started", "clock"]])
  })

  test("OUT OF SIGHT it stands still, and goes on with the page", async ({ page }) => {
    await open(page); const hide = (v: boolean) => page.evaluate((v) => { Object.defineProperty(document, "hidden", { configurable: true, get: () => v }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")) }, v)
    await at(page, 4000); await hide(true); await page.waitForTimeout(100); const was = await clock(page);   // (an animation stops with the next frame)
    await page.waitForTimeout(1500); expect(await clock(page), "out of sight the clock stands").toBe(was); expect(await rolls(page)).toEqual([])
    await hide(false); await expect.poll(() => rolls(page)).toEqual(["clock"])
  })

  test("CALM: under reduced motion nothing runs and there is no ring, the seconds count in words, and the roll begins", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await open(page)
    const look = () => page.evaluate(() => ({ fill: document.querySelector("#ng-open i")!.checkVisibility(), p: document.querySelector("#ng-open[data-count] b")?.textContent }))
    await expect.poll(() => moving(page), { message: "nothing moves" }).toEqual([]); const one = await look(); await page.waitForTimeout(1600); const two = await look()
    expect(await moving(page), "...nor a second and a half later").toEqual([]); expect([one.fill, two.fill]).toEqual([false, false]); expect(one.p).toMatch(/^Rolling in \d$/); expect(two.p).not.toBe(one.p)
    await at(page, 4900); await expect.poll(() => rolls(page)).toEqual(["clock"]); await hand(page)
  })

  // The resting map stands still, and a page at rest asks for nothing (v1.440.1; small lights ran over it until then)
  test("NOTHING MOVES BUT THE COUNT: under it the map sleeps; when it has ended nothing moves at all, no frame is asked for and no timer comes back, after a tap as after a key", async ({ page }) => {
    await page.addInitScript(() => { const w = window as W, raf = w.requestAnimationFrame.bind(w), late = w.setTimeout.bind(w); w.__asked = { raf: 0, late: 0 }; w.requestAnimationFrame = (f: W) => { if (f.name !== "look") w.__asked.raf++; return raf(f) }; w.setTimeout = (f: W, ms: number, ...a: W[]) => { w.__asked.late++; return late(f, ms, ...a) } })
    await open(page)
    const asked = () => page.evaluate(() => { const f = (window as W).__neural._fr; return { ...(window as W).__asked, drawn: f.drawn, woke: JSON.stringify(f.woke), p: document.querySelector("#ng-open[data-count] b")?.textContent } })
    /** three seconds in which the app has no wake of its own ahead (as map-sleeps.spec.ts opens its windows), looked at ten times */
    const window3 = async (counting: boolean) => {
      await page.waitForFunction((c) => { const a = (window as W).__neural; if (c) document.querySelector("#ng-open circle:last-child")!.getAnimations()[0].currentTime = 0; return a._zz != null && a._dueT - performance.now() / 1000 > 3.25 }, counting, { timeout: 20_000 })
      await expect.poll(() => moving(page), { message: counting ? "under the count nothing moves but the ring" : "the count over, nothing moves" }).toEqual([]); if (counting) await at(page, 0)
      const was = await asked(), seen: string[] = []; for (let i = 0; i < 10; i++) { await page.waitForTimeout(300); seen.push(...await moving(page)) } return { was, is: await asked(), seen }
    }
    const one = await window3(true); expect(one.is.p, "premise: the seconds went on").not.toBe(one.was.p); expect(one.seen, "under the count nothing moves but the ring").toEqual([])
    expect(one.is.drawn - one.was.drawn, `THE MAP SLEEPS under the count (woke before ${one.was.woke}, after ${one.is.woke})`).toBe(0)
    for (const [what, act] of [["a key", () => page.keyboard.press("Shift")], ["a tap", async () => press(page, await spot(page, false), true)]] as const) {
      await act(); await quiet(page, what); const z = await window3(false); expect(z.seen, `after ${what} nothing moves`).toEqual([])
      expect([z.is.raf - z.was.raf, z.is.drawn - z.was.drawn], `after ${what} the map sleeps, and nothing asks for a frame`).toEqual([0, 0]); expect(z.is.late - z.was.late, `after ${what} nothing comes back by a timer`).toBeLessThan(4)
    }
    expect(await rolls(page)).toEqual([])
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
  test("A FILE THAT COMES AS THE APP'S OWN OPENING HAS BEGUN: that one is taken back, the map rests and sleeps, and the count starts one roll", async ({ page }) => {
    let come!: () => void; const file = new Promise<void>((ok) => { come = ok }); await open(page, { file, wait: false })
    // (its limit is held off here, so that a slow machine meets the same moment: the app's opening minted, no place chosen yet)
    await page.waitForFunction(() => { const a = (window as W).__neural; if (!a?._camOpen || !a._introHold) return false; a._introHold = () => true; return !a.introDone }, undefined, { timeout: 30_000, polling: 16 }); await page.waitForTimeout(400); come()
    await stands(page); expect(await rolls(page)).toEqual([])
    await expect.poll(async () => { await at(page, 0); return page.evaluate(() => (window as W).__neural._zz != null) }, { message: "the map sleeps", timeout: 20_000 }).toBe(true)
    await start(page); expect(await rolls(page)).toEqual(["clock"])
  })
  test("MOUNTED AGAIN on the same page (a sign-in, the router): the opening stands without its count, and is not counted again", async ({ page }) => {
    await open(page); await page.keyboard.press("Shift"); await page.evaluate(() => { const w = window as W; w.__neural.__old = true; w.__neural.destroy(); w.__mountNeural() })   // (as the account's host and the router do)
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a && !a.__old }), { message: "premise: a new app", timeout: 20_000 }).toBe(true); await stands(page, "the opening again")
    await page.waitForTimeout(900); await quiet(page, "a new app on the same page"); expect(await page.locator("#ng-open").count(), "the old one is gone").toBe(1); expect(await sent(page)).toEqual([["opening_shown"]])
  })
  test("THE SETTING on: the roll starts at once, and the file is never asked for; its row is in Settings, off by default", async ({ page }) => {
    const asked = await open(page, { settings: { rollOnOpen: true }, wait: false }); await hand(page); await page.waitForTimeout(500); expect(asked).toEqual([]); expect(await sent(page)).toEqual([["roll_started", "auto"]])
    await page.evaluate(() => { const a = (window as W).__neural; a.set("rollOnOpen", false); a.openSettings("rolling") })
    const row = page.locator(".ng-set-row", { hasText: "Start rolling when I open the app" }); await expect(row).toBeVisible({ timeout: 20_000 })
    await row.getByRole("button", { name: "On", exact: true }).click()
    await expect.poll(() => page.evaluate(() => (window as W).__neural.get("rollOnOpen", false))).toBe(true)
  })
  for (const [from, place] of [["standing", /Standing Position/], ["weak", /./]] as const) test(`START FROM ${from}: the roll begins there`, async ({ page }) => {
    await open(page, { settings: { startFrom: from } }); await start(page); expect((await state(page)).place).toMatch(place); expect(await rolls(page)).toEqual(["clock"])
  })
  test("THE INTRODUCTION: whom it draws no story for gets the opening, and is counted as before; a story comes instead of it", async ({ page, browser }) => {
    const drawn = (p: Page) => p.evaluate(() => [...(window as W).posthog].filter((c) => c[1] === "neural_onboarding_drawn").map((c) => c[2].group))
    const asked = await open(page, { intro: 0.1 }); await expect.poll(() => drawn(page)).toEqual(["today"]); expect(asked).toEqual(["intro", "opening"]); expect(await sent(page)).toEqual([["opening_shown"]])
    const other = await (await browser.newContext(on(PHONE))).newPage(), got = await open(other, { intro: 0.6, wait: false }); await expect(other.locator("#ng-intro")).toBeVisible({ timeout: 60_000 }); expect(got).toEqual(["intro", "intro-film"]); expect(await other.locator("#ng-open").count()).toBe(0); await other.context().close()
  })
})

// ───── THE WAY BACK, AND THEN THE MAP ─────
// WHOEVER STANDS ON "/" STANDS BEFORE A MAP THAT ANSWERS, whatever way led there, and nothing begins by itself. Journeys that looked at the opening after
// a way back and never pressed anything once missed two faults that stood behind it. So here it is a table: a way out, a way back, and then A PRESS ON A DOT.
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
  "a roll": async (p) => { await start(p); await p.waitForTimeout(600) },
  "a practice": async (p, t) => { await tap(p, "[data-map-player]", t); await expect(p.locator('[data-goal-slab] [data-b="due"]'), "premise: the drawer, and today's session at its foot").toBeVisible(); await p.waitForTimeout(400); await tap(p, '[data-goal-slab] [data-b="due"]', t); await elsewhere(p); await expect.poll(() => p.evaluate(() => (window as W).__neural.practiceOpen())).toBe(true); await p.waitForTimeout(500) },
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
  for (const [out, ways, pc] of TABLE) if (pc || s.touch) test(`${out}, ${ways.join(", ")}: the front page waits again, without its count, and a dot opens its page`, async ({ page }) => {
    await open(page); await OUT[out](page, s.touch)
    for (const w of ways) { await HOME[w](page, s.touch); await page.waitForTimeout(w === ways.at(-1) ? 0 : 900) }
    await stands(page, "the opening stands again"); await page.waitForTimeout(500)
    const n = (await rolls(page)).length; expect(await state(page), "it waits, and nothing begins by itself").toMatchObject({ path: "/", paused: true, up: true }); expect(await page.locator("[data-tech]").count(), "no hand").toBe(0)
    expect(n, "premise: the rolls begun until here").toBe(out === "a roll" ? 1 : 0); await quiet(page, "back here")
    await stood(page); await press(page, await spot(page, true), s.touch); await elsewhere(page)
    await expect(page.locator("[data-tech]").first(), "THE PRESS: its page comes, with its moves").toBeVisible({ timeout: 20_000 }); expect(await state(page)).toMatchObject({ up: false })
    expect((await rolls(page)).length, "no roll begins by itself").toBe(n); expect(await page.evaluate(() => !!(window as W).__neural._refPage), "framed as a place, not as a page of ideas").toBe(false)
  })
})

test.describe("a practice begun on the front page", () => {
  test.use(on(PHONE))
  test("ITS WAY OUT: Back from the front page it leaves behind is one step off the site, however often it was opened, and the practice goes on where it was", async ({ page }) => {
    await open(page); await OUT["a practice"](page, true); const card = () => page.evaluate(() => { const s = (window as W).__neural._session; return s && [s.idx || 0, s.keys.length, s.czOpen ?? null].join() }), was = await card(); expect(was, "premise: a session").toBeTruthy()
    for (let i = 0; i < 2; i++) { await page.keyboard.press("Escape"); await stands(page); expect(await state(page)).toMatchObject({ path: "/", up: true }); if (!i) { await OUT["a practice"](page, true); await page.waitForTimeout(400); expect(await card(), "the practice goes on where it was").toBe(was) } }
    // (today's session is begun from the sidebar, which gives a session left open its address back as it opens: that wrote over the mark of the second entry,
    // so each practice left one more front page behind, and Back went from one to the next: v1.440.0)
    expect(await page.evaluate(() => history.length), "two entries of the front page at the most, after the empty page the visit began on").toBe(3)
    await tap(page, "[data-map-player]", true); await page.waitForTimeout(600); await page.keyboard.press("Escape"); await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "premise: the sidebar, looked at and shut" }).toBe(false); await stands(page)
    await page.waitForTimeout(500); await page.goBack({ waitUntil: "commit" }).catch(() => {}); await expect.poll(() => page.url(), { message: "one Back leaves the site" }).toBe("about:blank")
  })
})

// ───── WHOSE CLOCK ─────
test.describe("a roll begins from the opening on the screen, and from nothing else", () => {
  test.use(on(PHONE))
  test("MOUNTED ANEW UNDER A RUNNING CLOCK: the new opening's clock runs to its own end, and starts the roll", async ({ page }) => {
    await open(page); await at(page, 3800); await page.evaluate(() => { const w = window as W; w.__neural.__old = true; w.__neural.destroy(); w.__mountNeural() })
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!a && !a.__old }), { message: "premise: a new app", timeout: 20_000 }).toBe(true); await stands(page); await page.waitForTimeout(1700)
    await counts(page, "the old one's end ends nothing here"); expect(await rolls(page)).toEqual([])
    await at(page, 4900); await expect.poll(() => rolls(page), { message: "its own end starts the roll" }).toEqual(["clock"]); await hand(page); expect(await sent(page)).toEqual([["opening_shown"], ["roll_started", "clock"]])
  })
  test("AN ACT WHILE THE MAP LOADS: the map comes and rests, with no count over it, and nothing begins", async ({ page }) => {
    let come!: () => void; await open(page, { graph: new Promise<void>((ok) => { come = ok }), wait: false }); await expect(page.locator("#ng-open[data-on]")).toBeAttached({ timeout: 20_000 }); await page.waitForTimeout(600)
    expect(await line(page), "no count before there is a map").toBeNull(); expect(await clock(page)).toBe(0); await press(page, { x: 200, y: 260 }, true); await page.waitForTimeout(200)
    come(); await stands(page); await page.waitForTimeout(1500); await quiet(page, "the press came first"); expect(await rolls(page)).toEqual([])
  })
  // AN EARLY ACT ENDS THE COUNT, NOT THE MAP'S WAY TO ITS REST (v1.440.0). Where the small file comes once the map is on its way in, the map flies to its rest; a key
  // or a press in those seconds stopped it where it was: small for good (2 of 7 tries by hand)
  test("AN EARLY ACT: the map still comes to its rest, after a key and after a tap; where a hand has moved it, it stays", async ({ page }) => {
    let come!: () => void; await open(page, { file: new Promise<void>((ok) => { come = ok }), wait: false })
    await page.waitForFunction(() => { const a = (window as W).__neural; if (!a?._camOpen || !a._introHold) return false; a._introHold = () => true; return !a.introDone && a.alpha > 0.3 }, undefined, { timeout: 30_000, polling: 16 }); come()
    const flies = () => page.waitForFunction(() => { const a = (window as W).__neural; return !!document.querySelector("#ng-open[data-on]") && a.now < a._pull }, undefined, { timeout: 20_000, polling: 16 })
    /** how far the picture is from the map's rest: the share of its width, and of its middle */
    const off = () => page.evaluate(() => { const a = (window as W).__neural, t = a._fitView(a.nodes.filter((n: W) => n.rep !== false && a.rsAllowsIdx(n.idx)).map((n: W) => n.idx), { box: { left: 0, top: 64, width: a.W, height: a.H - 200, padding: 1.12 } }); return Math.abs(a.cam.vw / t.vw - 1) + Math.hypot(a.cam.cx - t.cx, a.cam.cy - t.cy) / t.vw })
    await flies(); await page.keyboard.press("Shift"); expect(await off(), "premise: the key came on the way").toBeGreaterThan(0.01)
    await expect.poll(off, { message: "after a key the map comes to its rest", timeout: 8000 }).toBeLessThan(0.002); await quiet(page, "after the key")
    const away = async () => { await page.evaluate(() => { const a = (window as W).__neural, vw = a.cam.vw * 1.7; Object.assign(a.cam, { vw, lvw: Math.log(vw) }); a._pullBack() }); await flies(); expect(await off(), "premise: on its way again").toBeGreaterThan(0.1) }
    await away(); await press(page, { x: 330, y: 120 }, true); await expect.poll(off, { message: "after a tap too", timeout: 8000 }).toBeLessThan(0.002)
    await away(); await drag(page, { x: 330, y: 200 }, true); await page.waitForTimeout(3500); expect(await off(), "a hand moved it: it stays where the hand left it").toBeGreaterThan(0.05); expect(await rolls(page)).toEqual([])
  })
  for (const [what, sel] of [["Search", ".ng-search"], ["the sidebar's button", ".ng-logo"], ["the player", ".ng-mapyou-me"]]) test(`FOCUS set on ${what} by assistive software, with no key: the clock is over`, async ({ page }) => {
    await open(page); await at(page, 4400); await page.evaluate((s) => { const e = document.querySelector<HTMLElement>(s)!; (e.matches("button,a,[tabindex]") ? e : e.querySelector<HTMLElement>("button,a,[tabindex]")!).focus() }, sel); expect(await page.evaluate(() => document.activeElement !== document.body), "premise: focused").toBe(true)
    await page.waitForTimeout(1300); expect(await rolls(page), "no roll begins").toEqual([]); await quiet(page, "the focus is an act")
  })
  test("A PAGE ASKED FOR AND NOT YET THERE as the count runs out: the roll comes, and the page does not come after it", async ({ page }) => {
    await open(page); let come!: () => void; const wait = new Promise<void>((ok) => { come = ok }); await page.route(/\/(Positions|Transitions|Submissions)\//, async (r) => { await wait; await r.continue().catch(() => {}) })
    await page.evaluate(() => { void (window as W).__neural._readArticle("/Submissions/Armbar-from-Mount", true, true) }); await page.waitForTimeout(600); expect(await state(page), "premise: still here, its page on its way").toMatchObject({ path: "/", up: true })
    await start(page); expect(await state(page)).toMatchObject({ paused: false, up: false }); const at1 = (await state(page)).path; come(); await page.waitForTimeout(1500); expect((await state(page)).path, "the page it left does not come after it").toBe(at1)
  })
  test("AN UNKNOWN WORD in ?onboarding= is as none: the map waits, and nobody is drawn", async ({ page }) => {
    await open(page, { path: "/?onboarding=nonsense" }); expect(await sent(page)).toEqual([["opening_shown"]]); expect(await page.evaluate(() => (window as W).posthog.filter((c: W) => /onboarding/.test(c[1])).length)).toBe(0)
  })
})
