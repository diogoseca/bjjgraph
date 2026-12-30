import { expect, test, type Browser, type Page } from "@playwright/test"

/**
 * THE MAP STANDS STILL WHILE THE PAGE SLIDES OVER IT (v1.437.1). Found by pressing today's app: the edges of the map, where the dots out of
 * sight stand (edge-line.src.js), and the places a name may take were read from the cards where they are NOW, so with every step of a scroll
 * dots under the rising cards were pushed out beside them, names changed sides, and at a computer's size both came to stand under the
 * article's index like more of its lines. The map is drawn as if the page stood at its top: the cards cover what they cover.
 * What is held to that is what each frame DREW, in every frame of a scroll by a wheel or a finger, down to the end and back: every linked dot
 * where it stood, every number, every text written on the map (`fillText`), the star of the place, all within 1 px of the page at its top.
 * One thing gives way: NO NAME IS SEEN IN PIECES. One that a card, a line of the page or its index covers in part, the place's own with its role and
 * its star or a move's, goes whole in a fifth of a second and is written again at its own place when nothing covers it. Held to that at every
 * step of a scroll, and calm: the way there is in the unit test.
 * MUTANTS: rows `still-*` of tests/artifacts/neural_app_mutants.mjs. The rule itself without a browser: tests/edge_line.test.mjs.
 */
type W = Window & { __neural: any; [k: string]: any }
const ASHI = "/Positions/Ashi-Garami/Outside-Ashi-Garami/Top", SIDE = "/Positions/Side-Control/Top", MOVE = "/Transitions/Knee-Slice-Pass", FINISH = "/Submissions/Rear-Naked-Choke"
const at = (s: string) => { const [width, height] = s.split("x").map(Number); return { width, height } }

async function open(browser: Browser, size: string, path: string) {
  const viewport = at(size), phone = viewport.width < 700
  const page = await (await browser.newContext({ viewport, hasTouch: phone, isMobile: phone })).newPage()
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  await page.goto(path, { waitUntil: "commit" }); await arrived(page, path)
  return page
}
/** the app of this address is there, laid out and asleep, and watched: another page may be another app (`__neural`), and the one before it, looked at, would always stand still */
async function arrived(page: Page, path: string) {
  await expect.poll(() => { const u = new URL(page.url()); return u.pathname + u.hash }, { message: "premise: at the address" }).toBe(path)
  await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return !!(a && a._fr && a.nodes?.length > 1000 && a.introDone && a.focusIdx >= 0 && document.querySelector('[data-reader][data-reader-ready="true"] .ng-section-card')) }, null, { timeout: 120_000 })
  // (a page opened at a section shows no hand, whose painting asks for it elsewhere: its own scroll does)
  await expect.poll(() => page.evaluate(() => !!(window as unknown as W).__neural._edge), { message: "the edges of the map are there without a press", timeout: 30_000 }).toBe(true)
  await page.evaluate(watch); await asleep(page)
}
/** the map asleep, and no frame of it for 600 ms from here on: a name the layout let go may come back half a second later (`_planNames`), and that is no scroll's doing. (Counted afresh at every call: the page
 *  tells of a scroll a frame after it, and until then the map sleeps as it did) */
async function asleep(page: Page) {
  await page.evaluate(() => { (window as unknown as W).__neural.__d = null })
  await expect.poll(() => page.evaluate(() => { const a = (window as unknown as W).__neural, d = a._fr.drawn; if (a._zz == null || a.__d !== d) { a.__d = d; a.__q = performance.now(); return 0 } return performance.now() - a.__q }), { message: "the map falls asleep", timeout: 60_000, intervals: [100] }).toBeGreaterThan(600)
}

/** `__still()`: the frame just drawn, as it was drawn. `__judge(rest)`: what in it does not stand as in `rest`; `__whole(rest)`, once the map sleeps: a name in pieces, half there, or gone with nothing
 *  over it. With `__rest` set, every frame is judged as it is drawn (`__bad`) */
function watch() {
  const w = window as unknown as W, a = w.__neural; if (a.__watched) return
  a.__watched = true; w.__rest = null; const write = a.ctx.fillText, draw = a.draw; let ink: any[] = []
  a.ctx.fillText = function (s: string, x: number, y: number, ...more: any[]) {
    const m = this.getTransform(), X = (m.a * x + m.e) / a.dpr, Y = (m.d * y + m.f) / a.dpr
    ink.push({ s: String(s), a: this.globalAlpha, x: X, y: Y, number: /^\d+$/.test(String(s)) }); return write.call(this, s, x, y, ...more)
  }
  type Box = { l: number; r: number; t: number; b: number }
  // what of the page paints or writes over the map, by its own boxes: the cards, the lines of text between them, the hand's ✕ and the index. (The heading over the moves is one line, as wide as its group:
  // a move's name between its words would be one of them)
  const page = () => [...document.querySelectorAll<HTMLElement>(".ng-section-card,.ng-landfilm,.ng-landcard,.ng-optionrow *,.ng-optionrow [data-choice-group]>:first-child,.ng-start-line,[data-hand-close],.ng-reader-toc")].flatMap((e) => {
    if (e.matches(".ng-optionrow *:not([data-tech]):not([data-choice-group]>:first-child)") && (e.closest("[data-tech]") || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) || !(e as any).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return []
    const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 ? [{ l: r.left, r: r.right, t: r.top, b: r.bottom }] : []
  })
  const near = (all: Box[], q: Box, m: number) => all.some((b) => q.l < b.r + m && q.r > b.l - m && q.t < b.b + m && q.b > b.t - m)
  w.__still = () => {
    const sc = a.W / a.cam.vw, ok = a._rulesetMask(), dots: Record<string, number[]> = {}, labels: Record<string, any> = {}
    for (const k of new Set<number>(a.adj[a.focusIdx])) { if (!ok[k]) continue; const m = a._pins.get(k), n = a.nodes[k]; dots[k] = m ? [m.x, m.y, m.of.length] : [(n.x - a.cam.cx) * sc + a.W / 2, (a._LY(n) - a.cam.cy) * sc + a.H / 2, 0] }
    // (a label is all that is written of one thing, its star with it)
    for (const { g, w: what, i, l, r, t, b } of a._lastNameBoxes) { const L = (labels[g] ||= { what, i, name: a.graphName(a.nodes[i]), boxes: [] }); L.boxes.push({ l, r, t, b, star: what === "star" }) }
    return { dots, labels: Object.values(labels), ink: w.__ink, star: [...document.querySelectorAll("[data-seat-star]")].map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, +getComputedStyle(e).opacity] }) }
  }
  w.__judge = (rest: any, now = w.__still()) => {
    const bad: string[] = [], left = [...rest.ink]
    for (const k in rest.dots) { const p = rest.dots[k], q = now.dots[k]; if (!q) bad.push("a dot gone"); else if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1) bad.push(q[2] ? "a dot pushed" : "a dot let go"); else if (p[2] !== q[2]) bad.push("a number that counts anew") }
    for (const q of now.ink) { const i = left.findIndex((p) => p.s === q.s && Math.hypot(p.x - q.x, p.y - q.y) <= 1); if (i < 0) bad.push(`${q.s}: written where it did not stand`); else left.splice(i, 1) }
    for (const p of left) if (p.number) bad.push(`${p.s}: a number gone`)
    if (now.star.some((q: number[]) => !rest.star.some((p: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1))) bad.push("the star of the place moved")
    return bad
  }
  w.__whole = (rest: any, now = w.__still()) => {
    const bad: string[] = [], gone: string[] = [], over = page(), c = a.canvas.getBoundingClientRect(), on = (q: any, b: Box) => q.x > b.l - 1 && q.x < b.r + 1 && q.y > b.t - 1 && q.y < b.b + 9
    for (const L of rest.labels) {
      const boxes = L.boxes.map((b: any) => ({ ...b, l: b.l + c.left, r: b.r + c.left, t: b.t + c.top, b: b.b + c.top })), mine = (all: any[]) => all.filter((q) => !q.number && L.boxes.some((b: any) => !b.star && on(q, b))), was = mine(rest.ink), is = mine(now.ink)
      const star = L.boxes.find((b: any) => b.star), lit = star && now.star.find((q: number[]) => Math.abs(q[0] - c.left - star.l) < 2 && Math.abs(q[1] - c.top - star.t) < 2), whole = is.length === was.length && is.every((q) => q.a > 0.99) && (!star || lit?.[2] > 0.8), none = !is.length && !lit
      if (!whole && !none) bad.push(`${L.name}: half there (${is.length} of ${was.length} lines${star ? lit ? ", the star" : ", no star" : ""}; ${is.map((q) => q.a.toFixed(2))})`)
      if (none) gone.push(L.what); const cut = near(over, boxes[0], 0) || boxes.some((b: Box & { star: boolean }) => !b.star && near(over, b, 0))
      if (cut && !none) bad.push(`${L.name}: in pieces`); if (none && !boxes.some((b: Box) => near(over, b, 10))) bad.push(`${L.name}: gone, and nothing covers it`)
    }
    return { bad, gone }
  }
  a.draw = function (...p: any[]) { ink = []; const v = draw.apply(this, p); w.__ink = ink; if (w.__rest) { w.__bad.push(...w.__judge(w.__rest)); w.__seen++ } return v }
  // (a scroll asks the map for frames; one drawn here, so that there is something to read before the first)
  a.requestFrame("probe")
}
type Judged = { bad: string[]; gone: string[]; seen: number; top: number; under: number }
/** from now on every frame is held to the one that stands */
const hold = (page: Page) => page.evaluate(() => { const w = window as unknown as W; w.__rest = w.__still(); w.__bad = []; w.__seen = 0; return { dots: Object.keys(w.__rest.dots).length, ink: w.__rest.ink.length as number } })
/** what all the frames since then did that they should not have, and what the one that stands now shows of the names (`still`: the map sleeps); how far the page is, and how many of the linked dots lie under it */
const read = (page: Page, still = true) => page.evaluate((still) => {
  const w = window as unknown as W, a = w.__neural, now = still ? w.__whole(w.__rest) : { bad: [], gone: [] }
  const under = Object.values<number[]>(w.__rest.dots).filter(([x, y]) => { const e = document.elementFromPoint(x, y); return e && e.closest(".ng-reader") && !a._onMap(e) }).length
  const r = { bad: [...w.__bad, ...w.__judge(w.__rest), ...now.bad], gone: now.gone, seen: w.__seen, top: a._readerEl.scrollTop, under }; w.__bad = []; return r
}, still) as Promise<Judged>
const tally = (all: string[]) => Object.entries(all.reduce((m: Record<string, number>, s) => ((m[s] = (m[s] || 0) + 1), m), {})).map(([s, n]) => `${n}x ${s}`)
const clean = (j: Judged, what: string) => { const t = tally(j.bad); expect(t, [what, ...t.slice(0, 12)].join("; ")).toEqual([]) }

/** the mouse where it points at nothing, whatever the page does: a name under it is written its own way (a finger that is up points at nothing) */
const aside = async (page: Page) => {
  if (page.viewportSize()!.width < 700) return
  const p = await page.evaluate(() => { const a = (window as unknown as W).__neural; for (let y = innerHeight - 6; y > 120; y -= 12) for (let x = 3; x < innerWidth; x += 60) { const e = document.elementFromPoint(x, y); if (e && a._onMap(e) && a._pickAt(x, y)[0] < 0) return { x, y } } return null })
  expect(p, "premise: a place that points at nothing").not.toBeNull(); await page.mouse.move(p!.x, p!.y)
}
/** down (or up) by `d` px with a wheel, or a finger where there is one, on the edge of a card: no link, no move and no word there to light anything. In steps, each on a
    card that is still there after it: a page going up brings the bare map under a wheel that waits, and there it zooms */
async function scroll(page: Page, d: number) {
  const top = () => page.evaluate(() => (window as unknown as W).__neural._readerEl.scrollTop as number), was = await top(), phone = page.viewportSize()!.width < 700, step = phone ? 170 : 80
  const cdp = phone ? await page.context().newCDPSession(page) : null
  for (let left = Math.abs(d); left > 0; left -= step) {
    const by = Math.sign(d) * Math.min(step, left), p = await page.evaluate((by) => {
      const cards = [...document.querySelectorAll(".ng-section-card")].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0), x = Math.min(...cards.map((r) => r.left)) + 4
      const on = (y: number) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest(".ng-section-card") && !e.closest("a,button") }
      for (let y = innerHeight - 24 - Math.abs(by); y > 100 + Math.max(0, by); y -= 6) if (on(y) && on(y + by / 2) && on(y + by)) return { x, y }
      return null
    }, by)
    // (at the top of a phone no card of the article may be in the window yet: that step is the page's own then)
    if (!p) await page.evaluate((d) => (window as unknown as W).__neural._readerEl.scrollBy(0, d), by)
    else if (cdp) {
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: y == null ? [] : [{ x: p.x, y, id: 1, radiusX: 1, radiusY: 1 }] })
      await touch("touchStart", p.y); for (let i = 1; i <= 10; i++) { await touch("touchMove", p.y - (by * i) / 10); await page.waitForTimeout(16) }
      await page.waitForTimeout(90); await touch("touchMove", p.y - by); await touch("touchEnd")   // (held a moment: no fling)
    } else { await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, by) }
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))
  }
  await cdp?.detach(); await aside(page); await asleep(page)
  if (d > 0) expect(await top(), "premise: the page went down").toBeGreaterThan(was + 20)
}
const end = (page: Page) => page.evaluate(() => { const e = (window as unknown as W).__neural._readerEl; return e.scrollHeight - e.clientHeight as number })
const leap = async (page: Page, y: number) => { await aside(page); await page.evaluate((y) => { (window as unknown as W).__neural._readerEl.scrollTop = y }, y); await asleep(page) }
/** down in steps, to the end, and back to the top in steps */
async function through(page: Page, what: string) {
  const rest = await hold(page), seen: Judged[] = []
  expect(rest.ink, "premise: names are written").toBeGreaterThan(0)
  for (const d of [150, 250, 500]) { if (d === 150 || seen[seen.length - 1].top + 200 < await end(page)) await scroll(page, d); const j = await read(page); seen.push(j); clean(j, `${what}, down at ${Math.round(j.top)} px`) }
  await leap(page, 1e6); let j = await read(page); seen.push(j); clean(j, `${what}, at the end (${Math.round(j.top)} px)`)
  await leap(page, 600); await scroll(page, -300); await scroll(page, -200); j = await read(page); clean(j, `${what}, up again at ${Math.round(j.top)} px`)
  await leap(page, 0); j = await read(page); clean(j, `${what}, back at the top`); expect(j.top).toBe(0); expect(j.gone, `${what}, back at the top: every name is there again`).toEqual([])
  expect(Math.max(...seen.map((s) => s.under)), "premise: the page has slid over linked dots").toBeGreaterThan(0)
  expect(j.seen, "premise: the map drew on the way").toBeGreaterThan(5)
  expect(seen.some((s) => s.gone.length > 0), "premise: a name was covered on the way").toBe(true)
}

for (const [size, pages] of [["390x691", [ASHI, SIDE, MOVE, FINISH]], ["559x829", [ASHI, SIDE]], ["1166x790", [ASHI, SIDE]], ["1440x900", [ASHI, SIDE, MOVE, FINISH]], ["1920x1080", [ASHI]]] as const)
  for (const path of pages) test(`${size} ${path}: every dot, number and name stays where it stood, however far the page is scrolled`, async ({ browser }) => {
    const page = await open(browser, size, path)
    await through(page, "scrolled")
  })

for (const size of ["390x691", "1440x900"] as const) for (const path of [ASHI, SIDE]) test(`${size} ${path}: at every step of a scroll no name is in pieces, and none is gone that nothing covers`, async ({ browser }) => {
  const page = await open(browser, size, path), gone = new Set<string>(), bad: string[] = []; await hold(page); let whole = 0
  for (let y = 40; y <= 1000; y += 40) { await leap(page, y); const j = await read(page); bad.push(...j.bad.map((s) => `at ${y} px, ${s}`)); for (const what of j.gone) gone.add(what); if (!j.gone.includes("position")) whole++ }
  expect(bad.slice(0, 12)).toEqual([]); expect([...gone].sort(), "premise: the place's own name was covered, and a move's").toEqual(["move", "position"]); expect(whole, "premise: and the place's own was there for a while").toBeGreaterThan(0)
  await leap(page, 0); const j = await read(page); clean(j, "back at the top"); expect(j.gone).toEqual([])
})

// ── what the page is in, not only its size ──
const call = (page: Page, f: (a: any) => void) => page.evaluate(`(${f})(window.__neural)`)
const STATES: [string, string, string, (page: Page) => Promise<unknown>][] = [
  ["the question taken up before", "1440x900", SIDE, async (page) => { await page.locator("[data-land-ask-go]").click(); await expect(page.locator("[data-land-ask]")).toHaveCount(0) }],
  ["the question taken up before", "390x691", SIDE, async (page) => { await page.locator("[data-land-ask-go]").tap(); await expect(page.locator("[data-land-ask]")).toHaveCount(0) }],
  ["the moves put away", "1440x900", SIDE, (page) => call(page, (a) => a.setLayer("hand", false))],
  ["the moves put away", "390x691", ASHI, (page) => call(page, (a) => a.setLayer("hand", false))],
  ["every section of the article put away but one", "1440x900", ASHI, (page) => call(page, (a) => { for (const s of a._reader.sections.slice(1)) a._reader.toggleSection(s.type, false) })],
  ["the drawer open", "1920x1080", ASHI, async (page) => { await call(page, (a) => a.setDeckOpen(true)); await page.waitForTimeout(1200) }],
  ["the map dragged and zoomed", "1440x900", ASHI, async (page) => {
    await page.mouse.move(900, 130); await page.mouse.down(); await page.mouse.move(960, 190, { steps: 6 }); await page.mouse.up()
    await page.mouse.wheel(0, -240); await asleep(page); await page.mouse.move(4, 880)
  }],
]
for (const [what, size, path, into] of STATES) test(`${size}, ${what}: the map stands still under the page`, async ({ browser }) => {
  const look = () => page.evaluate(() => { const w = window as unknown as W; return JSON.stringify([w.__still(), w.__neural._readerEl.scrollHeight, w.__neural.deckShown]) })
  const page = await open(browser, size, path), was = await look()
  await into(page); await asleep(page); await leap(page, 0)
  expect(await look(), "premise: that is another map, or another page over it").not.toBe(was)
  await through(page, what)
})

test("1440x900, a roll in play: the map stands still under the page", async ({ browser }) => {
  const page = await open(browser, "1440x900", SIDE); await call(page, (a) => { a._reader.beginPlay(); a.setPaused(false) })
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__neural._played), { message: "premise: a roll in play" }).toBe(true)
  await page.waitForTimeout(1500); await hold(page)
  for (const y of [150, 400, 900, 0]) { await page.evaluate((y) => { (window as unknown as W).__neural._readerEl.scrollTop = y }, y); await page.waitForTimeout(500); clean(await read(page, false), `in play, at ${y} px`) }
})

/** the map as it stands now, scrolled, against the same page brought to its top: every dot and star where it is there, and no text that is not there */
async function sameAtTheTop(page: Page, what: string) {
  await asleep(page); const top = await page.evaluate(() => { const w = window as unknown as W; w.__rest = null; w.__one = w.__still(); return w.__neural._readerEl.scrollTop as number })
  expect(top, `premise: ${what}: the page is scrolled`).toBeGreaterThan(100); await leap(page, 0)
  const bad = await page.evaluate(() => { const w = window as unknown as W; return w.__judge(w.__still(), w.__one) }) as string[]
  clean({ bad, gone: [], seen: 0, top, under: 0 }, `${what}, at ${Math.round(top)} px`)
}
test("1440x900: what changes the page while it is scrolled moves the map at once: a part put away, a window of another size", async ({ browser }) => {
  const page = await open(browser, "1440x900", SIDE), was = await page.evaluate(() => JSON.stringify((window as unknown as W).__still().dots))
  await scroll(page, 300); await call(page, (a) => a.setLayer("hand", false)); await sameAtTheTop(page, "the moves put away")
  await scroll(page, 300); await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(400); await sameAtTheTop(page, "a smaller window")
  expect(await page.evaluate(() => JSON.stringify((window as unknown as W).__still().dots)), "premise: the map is another one by now").not.toBe(was)
})
test("a page that comes scrolled, by an address with a section or by Back, finds the map as it is at its top", async ({ browser }) => {
  const page = await open(browser, "1440x900", SIDE + "#key-offensive-principles"); await sameAtTheTop(page, "an address with a section")
  // Back to that address: the page stands at its section again
  const link = page.locator('.ng-reader-article a[href*="/Transitions/"]').first(), to = decodeURI(new URL((await link.getAttribute("href"))!, page.url()).pathname)
  await link.click(); await arrived(page, to); await page.goBack(); await arrived(page, SIDE + "#key-offensive-principles")
  expect(await page.evaluate(() => { const a = (window as unknown as W).__neural; return !!a.__watched && !a.__ngDestroyed }), "premise: the app looked at is the one on the screen").toBe(true); await sameAtTheTop(page, "Back")
})

for (const size of ["390x691", "1440x900"] as const) test(`${size}: a dot in sight is opened where it is drawn, one under the page takes no press`, async ({ browser }) => {
  const page = await open(browser, size, SIDE), press = (p: { x: number; y: number }) => (size === "390x691" ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y))
  const state = () => page.evaluate(() => { const a = (window as unknown as W).__neural; return { vw: a.cam.vw as number, idx: a.focusIdx as number } }), was = await state()
  await scroll(page, size === "390x691" ? 150 : 600); const down = await page.evaluate(() => (window as unknown as W).__neural._readerEl.scrollTop as number)
  // every linked dot and number where it is drawn: what the page has there, and for those under a card the nearest point of the bare map
  const dots = await page.evaluate(() => {
    const w = window as unknown as W, a = w.__neural, s = w.__still().dots, on = (x: number, y: number) => { const e = document.elementFromPoint(x, y); return e ? a._onMap(e) ? "map" : e.closest(".ng-reader") ? e.closest(".ng-section-card,.ng-landfilm,.ng-landcard,[data-tech]") ? "page" : "strip" : "other" : "off" }
    return Object.entries<number[]>(s).map(([k, [x, y, n]]) => {
      let near: any = null
      if (on(x, y) === "page") for (let r = 4; r <= 26 && !near; r += 2) for (let i = 0; i < 24 && !near; i++) { const X = x + r * Math.cos(i * Math.PI / 12), Y = y + r * Math.sin(i * Math.PI / 12), m = a._pins.get(+k), half = m ? Math.max(m.a, m.b) : a._nodeHalfW(a.nodes[k], a.W / a.cam.vw, a._nodeK, a._lodK, 1)
        if (on(X, Y) === "map" && r > half + 1 && Object.values<number[]>(s).every(([u, v]) => (u === x && v === y) || Math.hypot(u - X, v - Y) > 30)) near = { x: X, y: Y } }
      return { k: +k, x, y, n, on: on(x, y), quiet: !document.elementFromPoint(x, y)?.closest("a,button,[data-tech],[role=button]"), near }
    })
  })
  // (between the cards of the moves the page is see-through, and a press there is the map's)
  const under = dots.filter((d) => d.on === "page"), beside = dots.filter((d) => d.near), sight = dots.filter((d) => d.on === "map" && d.n < 2)
  console.log(`[map-stands-still] ${size}, ${Math.round(down)} px down: ${under.length} dots under the page, ${beside.length} of them with bare map in reach, ${sight.length} in sight`)
  expect(under.length, "premise: a dot under the page").toBeGreaterThan(0); expect(beside.length, "premise: bare map in reach of a covered dot").toBeGreaterThan(0); expect(sight.length, "premise: a dot in sight").toBeGreaterThan(0)
  const word = under.find((d) => d.quiet); if (word) { await press(word); await asleep(page); expect(await state(), "a press on the card is the card's").toEqual(was) }
  const picks = await page.evaluate((all) => all.map((d) => (window as unknown as W).__neural._pickAt(d.near.x, d.near.y)[0] === d.k), beside)
  expect(picks.filter(Boolean).length, "beside the card, a press finds no dot that is under it").toBe(0)
  await leap(page, down); const d = sight[0]; await press(d)
  await expect.poll(async () => (await state()).idx, { message: "the dot in sight is the one opened" }).toBe(d.k)
})
