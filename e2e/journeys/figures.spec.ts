import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pressStart } from "../front-page"

/**
 * A FIGURE IN THE BALL YOU STAND ON (v1.441.0): neural/src/figures.src.js, with a store that stands in this file and shows the four neutral pictures of
 * e2e/fixtures/figures. What is asked for, what is given back and how a turn goes, frame by frame, needs no browser: tests/figures.test.mjs. Here, in the page as a
 * player has it and under a real hand: the figure comes and the map stands; the ball turns by what it is dragged, read from the three dots ON THE SCREEN (the side's
 * number in fives, dark to white); beside the ball the map drags; every failure is the map of today; one ring at most; nothing is drawn that nobody sees.
 * ("The map of today" is here the camera, the balls, their widths, and every name with its place. Dot for dot it cannot be: two visits without any store differ in
 * 77,000 dots of a phone's picture, for arrows run along the lines and strengths ease by the clock, and one name of Mount's thirteen comes in one visit and not in the next. That every line of every frame is today's is held in the units.)
 * The store's own address is empty (figures-store.src.js), so here it is named by the page's address, which may only name the machine the page comes from.
 */
type W = any
const PHONE = { width: 390, height: 691, touch: true, dpr: 2 }, PC = { width: 1440, height: 900, touch: false, dpr: 1 }
const HOST = "http://localhost:8133", STORE = HOST + "/figures-store/", FIX = join(__dirname, "../fixtures/figures")
const PLACE = "/Positions/Mount/Top", NEXT = "/Positions/Closed-Guard/Top", OTHER = "/Positions/Half-Guard/Top"
const ONE = JSON.parse(readFileSync(join(FIX, "manifest.json"), "utf8")).places["Positions/Example-Place/Top"]
const LIST = (keys: string[]) => JSON.stringify({ version: 1, places: Object.fromEntries(keys.map((k) => [k.slice(1), ONE])) })
/** how the store answers: "good", or one of the ways it can fail */
type How = "good" | "gone" | "404" | "slow" | "broken list" | "not in it" | "no picture"
type Opts = { path?: string; store?: How; word?: string | null; settle?: boolean }
const asked: string[] = [], said: string[] = [], broken: string[] = []

async function open(page: Page, { path = PLACE, store = "good", word = STORE, settle = true }: Opts = {}) {
  asked.length = 0
  await page.addInitScript(() => {
    const w = window as W; if (w.__pics) return
    w.__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] }
    // every picture opened and given back: a ring is far larger than a still
    const all = new Set<W>(), make = w.createImageBitmap.bind(w), shut = ImageBitmap.prototype.close; w.__pics = { rings: () => [...all].filter((p) => p.width > 1000).length, all: () => all.size, most: 0 }
    w.createImageBitmap = async (...a: W[]) => { const p = await make(...a); all.add(p); w.__pics.most = Math.max(w.__pics.most, w.__pics.rings()); return p }
    ImageBitmap.prototype.close = function () { all.delete(this); return shut.call(this) }
    // what the figure's own file asks the clock for (the app asks for a frame sixty times a second by itself, at rest and without a store as well)
    w.__asks = 0; for (const k of ["requestAnimationFrame", "setTimeout"]) { const own = w[k].bind(w); w[k] = (...a: W[]) => { if (/\/figures\.js/.test((new Error().stack || "").split("\n").slice(2, 4).join())) w.__asks++; return own(...a) } }
  })
  await page.route("**/*", async (r) => {
    const u = r.request().url()
    if (u.startsWith(STORE)) {
      const f = u.slice(STORE.length); asked.push(f)
      if (store === "gone") return r.abort("connectionrefused").catch(() => {})
      if (store === "404") return r.fulfill({ status: 404, contentType: "text/html", body: "<h1>not here</h1>" })
      if (store === "slow") return   // (no answer, as long as the page stands)
      if (f === "manifest.json") return r.fulfill({ contentType: "application/json", body: store === "broken list" ? '{"version":1,"places":{' : LIST(store === "not in it" ? [OTHER] : [PLACE, NEXT]) })
      return store === "no picture" ? r.fulfill({ status: 404, body: "" }) : r.fulfill({ contentType: "image/webp", body: readFileSync(join(FIX, f)) })
    }
    if (/\/app\/figures\.js/.test(u)) asked.push("THE FILE")
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue().catch(() => {})
    if (/evil/.test(u)) asked.push(u)
    return /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.fulfill({ status: 200, contentType: "text/css", body: "" }) : r.abort()
  })
  await page.goto(path + (word == null ? "" : "?figures=" + encodeURIComponent(word)), { waitUntil: "commit" }); if (settle) await rests(page)
}
/** the hand is dealt, the files that hang on the map are there, and the map sleeps */
// (asked again and again, with nothing to await in the page: under load Chromium lets go of a wait of Playwright's own, and it ends at once, as if there were no hand)
const rests = async (page: Page) => { await expect.poll(() => page.evaluate(() => (document.querySelector("[data-tech]")?.getBoundingClientRect().width || 0) > 0).catch(() => false), { message: "the hand comes", timeout: 60_000 }).toBe(true); await page.waitForFunction(() => { const a = (window as W).__neural; return !!a._edge && !!a._placeView }, null, { timeout: 30_000 }); await asleep(page) }
// (says what it sees: an app that draws on is one thing, a browser that gives it no frame another)
const asleep = (page: Page) => expect.poll(() => page.evaluate(() => { const w = window as W, a = w.__neural, d = a._fr.drawn, q = w.__d !== d || a._zz == null; if (q) { w.__d = d; w.__q = performance.now() } return !q && performance.now() - w.__q > 400 ? "asleep" : JSON.stringify({ drawn: d, zz: a._zz, why: a._fr.why, woke: a._fr.woke, due: a._dueWhy, figure: a._figure }) }).catch(() => "no answer"), { message: "the map sleeps", timeout: 45_000 }).toBe("asleep")
const figure = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, f = a._figure; return f ? { ...f } as W : null })
const turns = async (page: Page, key = PLACE) => { await expect.poll(async () => { const f = await figure(page); return f && f.grow === 1 && f.ring && f.key }, { message: "the figure turns in the ball", timeout: 30_000 }).toBe(key.slice(1)); await asleep(page) }
/** where a ball stands on the screen, the camera, and how wide the place's ball is */
const at = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.focusIdx], p = a.nodes[n.pi], k = a.W / a.cam.vw, q = (m: W) => ({ x: (m.x - a.cam.cx) * k + a.W / 2, y: (a._LY(m) - a.cam.cy) * k + a.H / 2 }); return { ...q(n), pair: q(p), r: a._figure?.r as number, cam: [a.cam.cx, a.cam.cy, a.cam.vw] as number[], k, path: location.pathname } })
/** px of the screen between two cameras */
const apart = (p: number[], q: number[], w: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) * w / q[2] + Math.abs(p[2] / q[2] - 1) * w / 2
/** the side that is SEEN: the three dots of the ball, read from a picture of the screen */
async function side(page: Page) {
  // (the picture ends where the page does: at Mount, on a phone, the ball stands some pixels over its edge)
  const { x, y, r } = await at(page), l = Math.floor(x - r) - 2, clip = { x: l, y: Math.floor(y - r) - 2, width: Math.min(Math.ceil(2 * r) + 4, page.viewportSize()!.width - l), height: Math.ceil(2 * r) + 4 }, png = (await page.screenshot({ clip })).toString("base64")
  const v = await page.evaluate(async ({ png, x, y, r }) => { const i = new Image(); i.src = "data:image/png;base64," + png; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d")!, k = devicePixelRatio; g.drawImage(i, 0, 0)
    return [0.389, 0.5, 0.611].map((f) => { const d = g.getImageData(Math.round((x - r + f * 2 * r) * k) - 1, Math.round((y - r + 0.809 * 2 * r) * k) - 1, 2, 2).data; return (d[0] + d[4] + d[8] + d[12]) / 4 }) }, { png, x: x - clip.x, y: y - clip.y, r })
  const five = v.map((q) => Math.round((q - 39) / 49.5)); expect(v.every((q, i) => Math.abs(q - 39 - 49.5 * five[i]) < 14) && five.every((d) => d >= 0 && d < 5), `premise: three clear dots, not ${v}`).toBe(true); return five[0] * 25 + five[1] * 5 + five[2]
}
/** a hand: down, moved, up, each when it is said */
async function hand(page: Page, touch: boolean) {
  if (!touch) return { down: async (x: number, y: number) => { await page.mouse.move(x, y); await page.mouse.down() }, move: (x: number, y: number) => page.mouse.move(x, y), up: () => page.mouse.up() }
  const c = await page.context().newCDPSession(page), t = (type: string, p: W[]) => c.send("Input.dispatchTouchEvent", { type, touchPoints: p } as W)
  return { down: (x: number, y: number) => t("touchStart", [{ x, y }]), move: (x: number, y: number) => t("touchMove", [{ x, y }]), up: () => t("touchEnd", []) }
}
test.beforeEach(({ page }) => { broken.length = said.length = 0; page.on("pageerror", (e) => broken.push(e.stack || String(e))); page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) said.push(m.text()) }) })
test.afterEach(() => expect(broken, "no script of the page has failed").toEqual([]))

for (const s of [PHONE, PC]) test.describe(`${s.width}x${s.height}`, () => {
  test.use({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch, isMobile: s.touch, deviceScaleFactor: s.dpr })
  const FILES = ["THE FILE", "manifest.json", "stand-in/stand-in-128.webp", "stand-in/stand-in-128-120.webp"]

  test("COMES: nothing is asked for on the front page; at a place the file, the list, the still and the ring, in this order, and the map stands", async ({ page, context }) => {
    await open(page, { path: "/", settle: false }); await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!document.querySelector("#ng-open[data-on]") && a?.alpha === 1 && !!a._placeView }), { message: "the front page waits", timeout: 60_000 }).toBe(true); await page.waitForTimeout(1500)
    expect(asked, "FRONT PAGE: nothing").toEqual([]); await open(page); await turns(page); expect(asked, "ONE AFTER THE OTHER").toEqual(FILES); const now = await at(page); expect(now.r, "as wide as it is meant to be").toBeCloseTo(s.touch ? 32 : 36, 3)
    expect(Math.hypot(now.pair.x - now.x, now.pair.y - now.y), "the other ball stands clear of it").toBeGreaterThan(now.r + 3)
    const other = await context.newPage(); await open(other, { word: null }); const was = await at(other); expect(asked, "NO ADDRESS: not one request").toEqual([]); expect(apart(now.cam, was.cam, s.width), "THE MAP STANDS where it stands without").toBeLessThan(0.5); expect([now.x - was.x, now.y - was.y].every((d) => Math.abs(d) < 0.5), "and so does the ball's middle").toBe(true)
  })

  test("TURNS: a hand on the ball turns it by its width, and the map stands; beside the ball the map drags, and the figure has its own way", async ({ page }) => {
    await open(page); await turns(page); const h = await hand(page, s.touch), p = await at(page), F = async () => (await figure(page))!
    await h.down(p.x, p.y); await expect.poll(async () => (await F()).held, { message: "premise: held" }).toBe(true); const from = await side(page); expect(from, "what is seen is what it says").toBe((await F()).side)
    for (let i = 1; i <= 8; i++) await h.move(p.x + p.r * i / 8, p.y + i / 2); await page.waitForTimeout(150); expect((await side(page) - from + 120) % 120, "HALF THE BALL'S WIDTH: a quarter of a round, read from the dots").toBe(30)
    for (let i = 1; i <= 8; i++) await h.move(p.x + p.r - 1.5 * p.r * i / 8, p.y); await page.waitForTimeout(150); expect((await side(page) - from + 120) % 120, "and back past where it began").toBe(105)
    await h.up(); await page.waitForTimeout(600); const then = await at(page); expect(apart(then.cam, p.cam, s.width), "THE MAP STANDS").toBeLessThan(0.01); expect(then.path, "and no page has opened").toBe(PLACE); await asleep(page)
    const a = (await F()).side; await page.waitForTimeout(1500); const went = ((await F()).side - a + 120) % 120; expect(went, "BY ITSELF again").toBeGreaterThan(5); expect(went).toBeLessThan(25)
    // beside it: as near to its rim as nothing else lies under a finger
    const b = await page.evaluate(({ x, y, r }) => { const a = (window as W).__neural; for (let d = r + 4; d < r + 150; d += 4) for (let w = 0; w < 24; w++) { const u = x + d * Math.cos(w * Math.PI / 12), v = y + d * Math.sin(w * Math.PI / 12); if (u > 20 && u < innerWidth - 90 && v > 60 && [-14, 0, 14].every((i) => [-14, 0, 14].every((j) => a._onMap(document.elementFromPoint(u + i, v + j))))) return { u, v, d } } return null }, p); expect(b, "premise: bare map beside the ball").not.toBeNull()
    await h.down(b!.u, b!.v); for (let i = 1; i <= 8; i++) { await h.move(b!.u + 8 * i, b!.v); await page.waitForTimeout(16) } expect((await F()).held, "BESIDE IT: not held").toBe(false); await page.waitForTimeout(150); const moved = await at(page); await h.up(); expect(moved.x - p.x, "THE MAP DRAGS").toBeGreaterThan(40)
  })

  test("A TAP on the ball does what it did", async ({ page, context }) => {
    // (a tap on the place you stand on opens its page anew, which may look just as before: so what the map asks of the app is written down as well)
    const state = (p: Page) => p.evaluate(() => { const a = (window as W).__neural; return { path: location.pathname, at: a.focusIdx, seat: a.currentPos, paused: !!a.paused, cards: document.querySelectorAll("[data-tech]").length, calls: ((window as W).__calls || []).map(String) as string[] } })
    const tap = async (p: Page) => {
      await p.evaluate(() => { const w = window as W, a = w.__neural; w.__calls = []; for (const k of ["openDossier", "_tapBackground", "_closePage"]) { const own = a[k]; a[k] = function (...q: W[]) { w.__calls.push([k, ...q]); return own.apply(this, q) } } })
      const q = await at(p); if (s.touch) await p.touchscreen.tap(q.x, q.y); else await p.mouse.click(q.x, q.y); await p.waitForTimeout(1200); await asleep(p); return state(p) }
    const other = await context.newPage(); await open(other, { word: null }); const before = await state(other), today = await tap(other); expect(today.calls.length, "premise: a tap asks for something").toBeGreaterThan(0)
    await open(page); await turns(page); expect(await state(page), "premise: the same place before").toEqual(before); expect(await tap(page), "A TAP").toEqual(today)
  })

  test("FAILS: whatever the store does, the map is the one without it, and nobody hears of it", async ({ page }) => {
    const map = () => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.focusIdx], p = a.nodes[n.pi], k = a.W / a.cam.vw, c = document.querySelector(".ng-figure") as W, put = (m: W) => [(m.x - a.cam.cx) * k, (a._LY(m) - a.cam.cy) * k, m.r, a._nodeHalfW(m, k, a._nodeK, a._lodK, true)]
      return { cam: [a.cam.cx, a.cam.cy, a.cam.vw], ball: put(n), pair: put(p), letters: a.nameFontPx(n), own: a._lastPosCand && { at: a._lastPosCand.at, usual: a._lastPosCand.usual }, names: [...a._lastOptLabels].sort((x: number, y: number) => x - y), seen: c ? c.style.visibility !== "hidden" : false } })
    await open(page, { word: null }); await page.waitForTimeout(800); await asleep(page); const today = await map(); expect(today.names.length, "premise: names are written").toBeGreaterThan(3); expect(today.seen).toBe(false)
    for (const [store, files] of [["gone", 2], ["404", 2], ["slow", 2], ["broken list", 2], ["not in it", 2], ["no picture", 3]] as const) {
      await page.unrouteAll({ behavior: "ignoreErrors" }); await open(page, { store }); await expect.poll(() => asked.length, { message: `${store}: premise: it was asked`, timeout: 20_000 }).toBe(files); await page.waitForTimeout(800); await asleep(page)
      const { names, ...rest } = await map(), { names: had, ...was } = today; expect(rest, `${store.toUpperCase()}: the map of today`).toEqual(was); expect(had.filter((i: number) => !names.includes(i)).length, `${store.toUpperCase()}: its names (one comes and goes without any store)`).toBeLessThan(2); expect(asked.length, `${store}: NO SECOND TRY`).toBe(files); expect((await figure(page))!.grow, store).toBe(0); expect(said, `${store}: NOT A WORD`).toEqual([])
    }
  })

  test("ONE RING: given back as the place is left, and the next place has its own", async ({ page }) => {
    await open(page); await turns(page); const pics = () => page.evaluate(() => { const p = (window as W).__pics; return [p.rings(), p.all(), p.most] }); expect(await pics()).toEqual([1, 2, 1]); const go = (id: string) => page.evaluate((id) => { const a = (window as W).__neural; a.stageRollAt(a.nodes.findIndex((n: W) => n.id === id), "top") }, id)
    await go("Positions/Closed-Guard"); await turns(page, NEXT); expect(await pics(), "ONE, never two").toEqual([1, 2, 1]); await go("Positions/Half-Guard"); await expect.poll(async () => (await at(page)).path, { message: "premise: a place without a figure", timeout: 30_000 }).toBe(OTHER); await asleep(page); expect(await pics(), "GIVEN BACK").toEqual([0, 0, 1]); expect((await figure(page))!.grow).toBe(0)
  })

  test("UNSEEN: behind the article, and on a hidden page, not one frame is asked for", async ({ page }) => {
    await open(page); await turns(page); const count = async (ms: number) => { const q = () => page.evaluate(() => [(window as W).__neural._figure.painted, (window as W).__asks]), a = await q(); await page.waitForTimeout(ms); const b = await q(); return [b[0] - a[0], b[1] - a[1]] }
    const on = await count(1500); expect(on[0], "premise: it turns").toBeGreaterThan(15); expect(on[0], "...some twenty times a second, not sixty").toBeLessThan(45); expect(on[1], "premise: its asking is counted").toBeGreaterThan(15)
    await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")) }); await page.waitForTimeout(300); expect(await count(1500), "HIDDEN").toEqual([0, 0])
    await page.evaluate(() => { delete (document as W).hidden; document.dispatchEvent(new Event("visibilitychange")) }); await expect.poll(async () => (await count(400))[0], { message: "and on again" }).toBeGreaterThan(3)
    // a box over the ball alone, in the app's own root (what stands beside it on the page is not shown); then, where it lies over the ball, the app's article
    const lies = () => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.focusIdx], k = a.W / a.cam.vw, x = (n.x - a.cam.cx) * k + a.W / 2, y = (a._LY(n) - a.cam.cy) * k + a.H / 2; return [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22]].every(([u, v]) => !a._onMap(document.elementFromPoint(x + u, y + v))) })
    await page.evaluate(({ x, y }) => { const a = (window as W).__neural, d = document.createElement("div"); d.id = "over"; d.style.cssText = `position:fixed;z-index:9999;left:${x - 60}px;top:${y - 60}px;width:120px;height:120px;background:#123;pointer-events:auto`; a.wrapRef.current.parentElement.append(d); a.requestFrame("test") }, await at(page)); expect(await lies(), "premise: it lies over the ball").toBe(true); await asleep(page); expect(await count(1500), "COVERED").toEqual([0, 0])
    await page.evaluate(() => { document.getElementById("over")!.remove(); (window as W).__neural.requestFrame("test") }); await expect.poll(async () => (await count(400))[0], { message: "seen again" }).toBeGreaterThan(3)
    // (on a phone the article is drawn up over the map; on a computer it lies beside the ball, which goes on)
    if (!s.touch) return; await page.locator("[data-reader]").evaluate((e) => { e.scrollTop = 300 }); await expect.poll(lies, { message: "premise: the cards lie over the ball" }).toBe(true); await asleep(page); expect(await count(1500), "BEHIND THE ARTICLE").toEqual([0, 0])
  })

  test("LESS MOTION: the still, and nothing that moves", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }); await open(page); await expect.poll(async () => (await figure(page))?.grow, { message: "the figure is there", timeout: 30_000 }).toBe(1); await asleep(page); await page.waitForTimeout(2500); expect(asked, "NO RING").toEqual(FILES.slice(0, 3)); const f = (await figure(page))!; expect(f.ring).toBe(false); expect(await side(page), "the first side").toBe(0)
    const h = await hand(page, s.touch), p = await at(page); await h.down(p.x, p.y); for (let i = 1; i <= 6; i++) { await h.move(p.x - 8 * i, p.y); await page.waitForTimeout(16) } await page.waitForTimeout(150); expect(p.x - (await at(page)).x, "THE MAP DRAGS, from the ball as well").toBeGreaterThan(30); await h.up(); await asleep(page); expect(await side(page), "no hand turns it").toBe(0)
  })
})

test("NOT FROM A LINK: an address that names another machine is not asked for anything", async ({ page }) => {
  for (const word of ["https://evil.example/f/", "http://evil.localhost:8133/f/", "//evil.example/f/"]) { await page.unrouteAll({ behavior: "ignoreErrors" }); await open(page, { word }); await page.waitForTimeout(1500); expect(asked, word).toEqual([]); expect(await figure(page), word).toBeNull() }
})
