import { expect, test, type Browser, type Page } from "@playwright/test"

/**
 * THE MAP SHOWS ITS DIRECTION (MAPL1, v1.417.0). Small lights run outward on the ways out of the place you stand on and inward on
 * the ways in; when they rest (45 s untouched, a window not in front, the page scrolled over the place) and under reduced motion,
 * a still arrowhead stands on each of the same lines at once. They have a canvas of their own over the map, so the map keeps
 * sleeping (SLEEP1). IN PRODUCTION MODE, as map-sleeps.spec.ts: no DSL boot, a real loop, the network hermetic.
 *
 * ONE LIGHT IN FROM EACH DIRECTION (v1.434.1): from every direction that has a way in, one light runs in, and no light ever runs the wrong way.
 * Of more than twelve ways in only the busiest from each 15 degrees carries lights (Side Control Top: 19 of 211); every line stays.
 *
 * THE CLAIM ON EVERY LINE THAT CARRIES LIGHTS: within any one second one is seen to run the right way for 6 px or more, on each
 * that shows 14 px of its line, at Rubber Guard Bottom (12 ways) and Open Guard Bottom (39), at 390x691 and 1280x800. Read twice
 * from each picture: `u`, where the app sets a light down, counted only if the layer is painted there and nothing of the page or
 * no name lies over it; `own`, from the pixels alone. So that a pixel says which line its light is on (all lines leave one point),
 * `paintByWay` gives every way a colour of its own through the map's one colour seam (`_mapColor`); the painter, its places, sizes
 * and strengths are the app's. WHICH lines are ways out and in is judged against the wire in tests/map_lights.test.mjs, with the
 * rest of what needs no browser (25 mutants of it, listed there).
 * OPEN GUARD BOTTOM, NOT SIDE CONTROL TOP (28 Dec 2026): since the ways to dots out of sight share the screen's edge (v1.426.0) the map draws
 * 19 to 31 ways at Side Control, not 235, and neither fault of a missing light showed there any more: `lights-whole-line` and
 * `lights-too-few` were both green. Looked for at 14 places and both sizes, on two maps: only Open Guard Bottom shows both, the whole
 * line on the computer (4 ways without a light for a second), too few on the phone (1 to 3). The app as it is keeps 9 px or more there.
 * Eight seconds are read here; a scan of 120 s at the four screens (22 Dec 2026, 236,600 seconds of a way) found none under 11 px.
 *
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs, `lights-*`), each RED at the claim named:
 *   lights-layer-a-control   the layer counted by `_nameBlocks`      → "the place is named"
 *   lights-layer-takes-press the layer without pointer-events none   → "what a press at the place meets"
 *   lights-wake-the-map      the lights' loop asks the map to draw   → "the map falls asleep, lights or not"
 *   lights-no-loop           painted with the map's frames only      → "pictures in 2 s"
 *   lights-whole-line        spread over the whole line              → "ways on which no light was seen to run" (1280x800)
 *   lights-too-few           one light or none on a rare way         → the same (390x691)
 *   lights-touch-unheard     a touch does not count                  → "a key: they run again"
 *   lights-focus-unheard     the window in front again, nothing runs → "the window in front again: they run"
 *   lights-on-every-way-in   a light on each of 211 ways in           → "lights in at once"
 *   lights-in-nowhere        none on any way in                      → "directions with a way in and no light from there"
 *   lights-over-names        a name's box is no hindrance            → "pixels of a light on a name"
 *   lights-while-travelling  lit while a move travels                → "a light or an arrowhead while the move travels"
 */
type W = Window & { __neural: any; [k: string]: any }
const RUBBER = "/Positions/Rubber-Guard/Bottom", SIDE = "/Positions/Side-Control/Top", OPEN = "/Positions/Open-Guard/Bottom"
const PHONE = { width: 390, height: 691 }, DESK = { width: 1280, height: 800 }

async function open(browser: Browser, viewport: { width: number; height: number }, path: string, reducedMotion: "reduce" | "no-preference" = "no-preference") {
  const phone = viewport.width < 500
  const page = await (await browser.newContext({ viewport, hasTouch: phone, isMobile: phone, deviceScaleFactor: 2, reducedMotion })).newPage()
  if (reducedMotion === "reduce") await page.emulateMedia({ reducedMotion })
  await page.route("**/*", (r) => {
    const u = r.request().url()
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue()
    if (/fonts\.(googleapis|gstatic)\.com/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" })
    return r.abort()
  })
  await page.goto(path, { waitUntil: "commit" })
  await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return !!(a && a._fr && a.nodes?.length > 1000 && a.introDone && a.focusIdx >= 0) }, null, { timeout: 120_000 })
  await quiet(page, true)   // the hand settled
  await page.keyboard.press("Shift")   // a touch of the page: the 45 s start here
  return page
}

/** a colour of its own for every way (see the header), and the map asleep again after it */
async function paintByWay(page: Page) {
  await page.evaluate(() => {
    const a = (window as unknown as W).__neural, code = (a.__code = new Map(a._ways.map((w: any, i: number) => [w.n.idx, i])))
    a.__col ||= a._mapColor; a._mapColor = function (n: any, l: any) { const i = code.get(n.idx) as number; return i == null ? a.__col.call(a, n, l) : { r: 21 * (i % 12), g: 21 * (Math.floor(i / 12) % 12), b: 21 * Math.floor(i / 144) } }
    a.requestFrame("probe")
  })
  await quiet(page)
}
/** the map asleep, and no frame of it for 300 ms: what is painted after this the lights' own loop paints */
// (`lit`: the last touch stays new, so the lights go on while the map is waited for. They rest 45 s after it, and a map they had kept awake slept then, inside this wait: v1.424.3)
const quiet = (page: Page, lit = false) => expect.poll(() => page.evaluate((lit) => { const a = (window as unknown as W).__neural, d = a._fr.drawn; if (lit) a._touchT = a.now; if (a._zz == null || a.__d !== d) { a.__d = d; a.__q = performance.now(); return 0 } return performance.now() - a.__q }, lit), { message: "the map falls asleep, lights or not", timeout: 60_000, intervals: [100] }).toBeGreaterThan(300)

/** the lights' own loop, called as the browser calls it, at each of `at` (seconds on the app's clock), and the layer's pixels
 *  read after each. For every way, where along its line its shapes stand (px from the place), read twice: `u`, where the app sets
 *  one down on the bare map and the layer is painted there; `own`, the runs of the way's own colour, whatever the app says (a
 *  light under another way's is lost to that one). Moments, not real time: a slow machine then reads the same pictures as a quick one. (At rest no loop runs: the
 *  map's own frame paints them.) `still`: leave the last touch where it is */
async function read(page: Page, at: number[], still = false) {
  await paintByWay(page)
  return page.evaluate(({ at, still }) => {
    const a = (window as unknown as W).__neural, cv = a._wayG.canvas, d = a.dpr, sc = a.W / a.cam.vw, zz = a._zz, touch = a._touchT
    const pt = (n: any) => [(n.x - a.cam.cx) * sc + a.W / 2, (a._LY(n) - a.cam.cy) * sc + a.H / 2], grey = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b
    const [x, y] = pt(a.nodes[a.focusIdx]), names = [...a._lastNameBoxes, ...new Set(a._pins?.values() || [])], bare = new Map<number, boolean>()
    // a player sees the map there: the page's topmost thing is the map (asked once a 2 px cell; a star's press area is
    // wider than its star and shows the map), and no name is written on it, nor a mark of a dot out of sight (EDGE1, `_pins`)
    const map = (px: number, py: number) => { const k = Math.floor(px / 2) * 1000 + Math.floor(py / 2); if (!bare.has(k)) { const e = document.elementFromPoint(px, py); bare.set(k, a._onMap(e) || !!e?.closest("[data-seat-star]")) }; return bare.get(k) && !names.some((b: any) => px > b.l && px < b.r && py > b.t && py < b.b) }
    const ways = a._ways.map((w: any) => { const [u, v] = [(w.x - a.cam.cx) * sc + a.W / 2, (w.y - a.cam.cy) * sc + a.H / 2], L = Math.hypot(u - x, v - y), c = a.__col.call(a, w.n); return { id: w.n.id as string, out: w.k > 0, r: w.r as number, L, ux: (u - x) / L, uy: (v - y) / L, seen: 0, lift: 0, lum: 0.55 * grey(c.r, c.g, c.b) + 0.45 * 255, seq: [] as { t: number; u: number[]; own: number[] }[] } })
    for (const w of ways) for (let u = a.nodes[a.focusIdx].r * a._nodeK * sc; u < w.L - 4; u += 2) { const px = x + w.ux * u, py = y + w.uy * u; if (px < 0 || py < 0 || px >= a.W || py >= a.H) break; if (map(px, py)) w.seen += 2 }
    // (which way a light runs is read off its colour: at full strength, also on a way IN, which is weaker while the rest of the map is dim, v1.439.0)
    const dims = a._dims, weak = dims?.low; if (dims) dims.low = 1
    // (the layer down to the hand, where the hand is all across under the place. v1.439.0: a place can stand beside the row, and then its lines run on down there, on the bare map)
    const hand = [...document.querySelectorAll(".ng-optionrow")].map((e) => e.getBoundingClientRect()), low = Math.ceil(Math.min(a.H, ...hand.filter((q) => q.top > y && q.left < x && q.right > x).map((q) => q.top)) * d)
    const under = a.ctx.getImageData(0, 0, cv.width, low).data
    a._zz = null; const raf = window.requestAnimationFrame; let loop: any = null, tick = performance.now()
    window.requestAnimationFrame = (fn: any) => { loop = fn; return 0 }
    // where the app sets each shape down, one path a way in the order of `_ways`: on the bare map, and painted (it may lie under
    // another way's: all lines leave one point)
    const g = a._wayG, begin = g.beginPath, move = g.moveTo, to = g.lineTo; let line = -1, set: { l: number; u: number; v: number }[] = []   // (`u`, `v`: the middle of its three corners)
    g.beginPath = function () { line++; return begin.call(this) }
    const corner = (c: any, u: number, v: number) => { const q = c.getTransform().transformPoint({ x: u, y: v }), e = set[set.length - 1]; e.u += q.x / 3; e.v += q.y / 3 }
    g.moveTo = function (u: number, v: number) { set.push({ l: line, u: 0, v: 0 }); corner(this, u, v); return move.call(this, u, v) }
    g.lineTo = function (u: number, v: number) { corner(this, u, v); return to.call(this, u, v) }
    for (const t of at) {
      a._now = 100 + t; if (!still) a._touchT = a._now
      line = -1; set = []; const paint = loop; loop = null; if (paint) paint((tick += 40)); else a.draw()
      const p = a._wayG.getImageData(0, 0, cv.width, low).data, own: number[][] = ways.map(() => [])
      const put: number[][] = ways.map(() => [])
      for (const { l, u, v } of set) if (map(u / d, v / d) && p[(Math.floor(v) * cv.width + Math.floor(u)) * 4 + 3] >= 85) put[l].push((u / d - x) * ways[l].ux + (v / d - y) * ways[l].uy)
      for (let i = 0, k = 0; i < p.length; i += 4, k++) {
        if (p[i + 3] < 85) continue   // (a third: a pixel of the faintest light at its full size, not a rim)
        const c = [0, 1, 2].map((j) => (p[i + j] - 114.75) / 0.55 / 21), q = c.map(Math.round)
        if (c.some((v, j) => Math.abs(v - q[j]) > 0.25)) continue   // two lights over each other
        const m = q[0] + 12 * q[1] + 144 * q[2], w = ways[m]; if (!w) continue
        const px = ((k % cv.width) + 0.5) / d, py = (Math.floor(k / cv.width) + 0.5) / d
        if (Math.abs((px - x) * w.uy - (py - y) * w.ux) >= 3 || !map(px, py)) continue
        w.lift = Math.max(w.lift, (p[i + 3] / 255) * (w.lum - grey(under[i], under[i + 1], under[i + 2])))
        own[m].push((px - x) * w.ux + (py - y) * w.uy)
      }
      own.forEach((us, i) => { us.sort((p, q) => p - q); const runs: number[][] = []; for (const u of us) { const r = runs[runs.length - 1]; if (r && u - r[r.length - 1] < 1.6) r.push(u); else runs.push([u]) } ways[i].seq.push({ t, u: put[i], own: runs.filter((r) => r.length > 1).map((r) => (r[0] + r[r.length - 1]) / 2) }) })
    }
    if (dims) dims.low = weak
    delete g.beginPath; delete g.moveTo; delete g.lineTo; window.requestAnimationFrame = raf; a._zz = zz; a._touchT = still ? touch : a.now; a.requestFrame("probe")
    return ways as { id: string; out: boolean; r: number; L: number; ux: number; uy: number; seen: number; lift: number; seq: { t: number; u: number[]; own: number[] }[] }[]
  }, { at, still })
}
type Way = Awaited<ReturnType<typeof read>>[number]
/** for each window of a second (a new one every quarter second): the furthest one light of the way was followed, its own way positive */
function followed(w: Way, by: "u" | "own") {
  type Mark = { t: number; u: number }; const tracks: Mark[][] = []; let open: Mark[][] = []
  for (const s of w.seq) {
    const next: Mark[][] = []
    for (const u of s[by]) {
      // the light it can be: where that one is by now, at the pace it was seen to run at (known after three pictures; before that,
      // no further than 32 px a second from where it was, and only from one picture to the next)
      const due = (k: Mark[]) => { const e = k[k.length - 1], o = k[Math.max(0, k.length - 8)]; return e.u + (k.length > 2 ? ((e.u - o.u) / (e.t - o.t)) * (s.t - e.t) : 0) }
      const off = (k: Mark[]) => Math.abs(due(k) - u), near = open.filter((k) => !next.includes(k) && off(k) < (k.length > 2 ? 1.6 : s.t - k[k.length - 1].t < 0.06 ? 2.4 : 0)).sort((p, q) => off(p) - off(q))[0]
      if (near) { near.push({ t: s.t, u }); next.push(near) } else { const k = [{ t: s.t, u }]; tracks.push(k); next.push(k) }
    }
    open = next.concat(open.filter((k) => !next.includes(k) && s.t - k[k.length - 1].t < 0.25))   // (a light crossing another one, or a name, is lost to the reader for some pictures)
  }
  const wins: number[] = [], end = w.seq[w.seq.length - 1].t
  for (let a = w.seq[0].t; a + 1 <= end + 1e-6; a += 0.25) { let best = 0; for (const k of tracks) { const p = k.filter((q) => q.t >= a - 1e-6 && q.t <= a + 1 + 1e-6); if (p.length > 1) { const m = p[p.length - 1].u - p[0].u; if (Math.abs(m) > Math.abs(best)) best = m } } wins.push(w.out ? best : -best) }
  return wins
}

const SEES = 14   // px of its line a player can see: under it (a stub behind a name or a control) there is no room for a light
for (const [name, viewport] of [["390x691", PHONE], ["1280x800", DESK]] as const) for (const path of [RUBBER, OPEN])
  test(`${name} ${path}: within any one second, on every way drawn, a light is seen to run the right way`, async ({ browser }) => {
    const page = await open(browser, viewport, path), ways = await read(page, Array.from({ length: 161 }, (_, i) => i / 20)), judged = ways.filter((w) => w.seen >= SEES), all: number[] = [], own: number[] = [], bad: string[] = []
    for (const w of judged) {
      const f = followed(w, "u"), short = f.filter((m) => m < 6); all.push(...f); own.push(...followed(w, "own"))
      if (short.length) bad.push(`${w.out ? "out" : "in"} ${w.id}: ${short.length} of ${f.length} seconds, the least ${Math.min(...f).toFixed(1)} px (sees ${w.seen} of ${w.L.toFixed(0)} px, r ${w.r.toFixed(2)}, ${(w.seq.reduce((s, q) => s + q.u.length, 0) / w.seq.length).toFixed(1)} lights, none in ${w.seq.filter((q) => !q.u.length).length} of ${w.seq.length} pictures)`)
    }
    all.sort((p, q) => p - q)
    const lift = judged.map((w) => w.lift).sort((p, q) => p - q)
    console.log(`[map-lights] ${name} ${path}: ${ways.length} ways (${ways.filter((w) => w.out).length} out), ${judged.length} show ${SEES} px or more; in ${all.length} seconds of a way a light was followed ${all[0]?.toFixed(1)} px at least, median ${all[all.length >> 1]?.toFixed(1)}; lights seen at once ${Math.round(ways.reduce((s, w) => s + w.seq.reduce((p, q) => p + q.u.length, 0) / w.seq.length, 0))}; the brightest over the map: ${lift[0]?.toFixed(0)} levels of 255 at the faintest way, median ${lift[lift.length >> 1]?.toFixed(0)}; ways short of it: ${bad.length}; by its own colour alone, 6 px or more in ${((100 * own.filter((m) => m >= 6).length) / own.length).toFixed(2)}% of the seconds, the wrong way in ${own.filter((m) => m <= -6).length}`)
    expect(judged.length, "premise: ways to judge").toBeGreaterThan(5)
    expect(bad, "ways on which no light was seen to run the right way for 6 px within some second").toEqual([])
    expect(own.filter((m) => m >= 6).length / own.length, "the same by the colour of its pixels alone (a light under another's is lost there)").toBeGreaterThan(0.98)
    expect(lift[0], "the faintest way's light stands out from the map under it").toBeGreaterThan(30)
  })

for (const [name, viewport] of [["390x691", PHONE], ["1280x800", DESK]] as const)
  test(`${name} ${SIDE}: from every direction that has a way in one light runs in, and none runs the wrong way`, async ({ browser }) => {
    const page = await open(browser, viewport, SIDE), lit = await read(page, Array.from({ length: 41 }, (_, i) => i / 20)), ins = lit.filter((w) => !w.out)
    // every way in there is, lit or not: read off the graph, where its line runs on the page
    const all = await page.evaluate(() => {
      const a = (window as unknown as W).__neural, f = a.focusIdx, c = a.nodes[f], k = a.W / a.cam.vw, on = a._rulesetMask()
      return a.adj[f].filter((i: number) => on[i] && a._way(i, f) > 0 && !(a._way(f, i) > 0)).map((i: number) => { const n = a.nodes[i]; return { id: n.id as string, x: (n.x - c.x) * k, y: (a._LY(n) - a._LY(c)) * k } }) as { id: string; x: number; y: number }[]
    })
    expect(all.length, "premise: far more ways in than directions").toBeGreaterThan(100); expect(all.map((w) => w.id)).toEqual(expect.arrayContaining(ins.map((w) => w.id)))
    expect(ins.length, "lights in at once: lines that carry them").toBeLessThanOrEqual(24)
    const turn = (x: number, y: number) => (Math.atan2(y, x) * 180) / Math.PI, near = (p: number, q: number) => Math.abs(((p - q + 540) % 360) - 180)
    const dark = all.filter((w) => !ins.some((q) => near(turn(q.ux, q.uy), turn(w.x, w.y)) < 16))   // (15, and what the lift moves a dot on the page)
    expect(dark.map((w) => w.id), "directions with a way in and no light from there").toEqual([])
    const judged = lit.filter((w) => w.seen >= SEES), wrong = judged.filter((w) => Math.min(...followed(w, "u")) < 6); expect(judged.filter((w) => !w.out).length, "premise: ways in to judge").toBeGreaterThan(5)
    console.log(`[map-lights] ${name} ${SIDE}: ${ins.length} of ${all.length} ways in carry lights, ${judged.length} ways judged`)
    expect(wrong.map((w) => w.id), "ways on which no light ran the right way for 6 px within some second").toEqual([])
  })

/** what the layer holds now: its painted pixels, and the pictures the lights' own loop paints within `ms` (the map's own frames paint the layer too: those are `map`) */
const layer = (page: Page, ms: number) => page.evaluate(async (ms) => {
  const a = (window as unknown as W).__neural, g = a._wayG, cv = g.canvas, clear = g.clearRect, read = () => { const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n }
  let pics = 0; g.clearRect = function (...q: number[]) { if (q[2] === a.W && q[3] === a.H) pics++; return clear.apply(this, q as any) }
  const first = read(), d0 = a._fr.drawn; await new Promise((r) => setTimeout(r, ms)); delete g.clearRect
  return { first, last: read(), pics: pics - (a._fr.drawn - d0), map: a._fr.drawn - d0, asleep: a._zz != null }
}, ms)
/** the lights' own loop paints: more than five pictures, however slow the machine (how fast they RUN the measurements above read, on the app's clock) */
const runs = async (page: Page, why: string) => { let n = 0; await expect.poll(async () => (n += (await layer(page, 1000)).pics), { message: why, timeout: 15_000, intervals: [50] }).toBeGreaterThan(5) }
/** an arrowhead to be seen on every way that shows its line, the same two seconds later, and nothing painted again */
async function marks(page: Page, why: string) {
  await quiet(page)
  expect((await layer(page, 500)).pics, `${why}: nothing is painted again`).toBe(0)
  const judged = (await read(page, [0, 2], true)).filter((w) => w.seen >= SEES)
  expect(judged.length, `premise, ${why}: ways to judge`).toBeGreaterThan(5)
  expect(judged.filter((w) => !w.seq[0].u.length).map((w) => `${w.id} (sees ${w.seen} of ${w.L.toFixed(0)} px)`), `${why}: ways on which no arrowhead stands on the bare map`).toEqual([])
  const own = judged.filter((w) => w.seq[0].own.length).length
  console.log(`[map-lights] ${why}: ${judged.length} ways, an arrowhead on each; ${own} of them show in their own colour, the rest under another way's`)
  expect(own / judged.length, `${why}: arrowheads to be seen as their own way's`).toBeGreaterThan(0.75)
  for (const w of judged) expect(w.seq[1].u, `${why}: ${w.id} stands still`).toEqual(w.seq[0].u)
}

for (const [name, viewport] of [["390x691", PHONE], ["1280x800", DESK]] as const) {
  test(`${name}: the lights run while the map sleeps, 30 pictures a second at most; at rest arrowheads at once, never an empty line; a key sets them off again`, async ({ browser }) => {
    const page = await open(browser, viewport, SIDE); await quiet(page, true)
    // two seconds in which the lights ran and the map drew nothing: had the lights kept the map awake there would be none. (A
    // late change of the page draws a frame now and then, lights or not; so the first quiet stretch of five is taken)
    let run = await layer(page, 2000)
    for (let i = 0; i < 5 && run.map; i++) run = await layer(page, 2000)
    expect(run.map, "frames the map drew in 2 s of lights").toBe(0); expect(run.asleep).toBe(true)
    expect(run.pics, "pictures in 2 s").toBeLessThanOrEqual(61); expect(run.pics, "pictures in 2 s: they run").toBeGreaterThan(5)
    // the last touch 45 s ago: read the layer at every animation frame through the change
    const seen = await page.evaluate(async () => {
      const a = (window as unknown as W).__neural, g = a._wayG, cv = g.canvas, out: number[] = []; a._touchT = a.now - 45
      const t0 = performance.now(); while (performance.now() - t0 < 500) { await new Promise((r) => requestAnimationFrame(r)); const d = g.getImageData(0, 0, cv.width, Math.min(cv.height, 300 * a.dpr)).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; out.push(n) }
      return out
    })
    expect(Math.min(...seen), "the lines are never without a light or an arrowhead").toBeGreaterThan(100)
    await marks(page, "at rest")
    await page.keyboard.press("Shift"); await quiet(page)
    await runs(page, "a key: they run again")
    await page.evaluate(() => window.dispatchEvent(new Event("blur")))
    await marks(page, "a window not in front")
    await quiet(page); await page.evaluate(() => window.dispatchEvent(new Event("focus"))); await quiet(page)   // (first quiet: the reader's own last frame is over)
    await runs(page, "the window in front again: they run")
  })
  for (const path of [RUBBER, SIDE]) test(`${name} ${path}: arrowheads under reduced motion`, async ({ browser }) => {
    const page = await open(browser, viewport, path, "reduce")
    await marks(page, "reduced motion")
  })
}

test("390x691: a page over the map: no light runs, and they run again when it is gone; the drawer over it: the layer is empty", async ({ browser }) => {
  const page = await open(browser, PHONE, RUBBER), covered = () => page.evaluate(() => { const a = (window as unknown as W).__neural, n = a.nodes[a.focusIdx], k = a.W / a.cam.vw; return !a._onMap(document.elementFromPoint((n.x - a.cam.cx) * k + a.W / 2, (a._LY(n) - a.cam.cy) * k + a.H / 2)) })
  expect(await covered(), "premise: the place is in view").toBe(false)
  // (v1.435.0: a taller map, its place further from the page's edge: scrolled until the page lies over it, 400 px then)
  let far = 0
  await page.mouse.move(195, 640); while (far < 1200 && !(await covered())) { await page.mouse.wheel(0, 200); far += 200; await page.waitForTimeout(350) }
  await page.waitForTimeout(350); await quiet(page)
  expect(await covered(), "premise: the page lies over the place").toBe(true)
  expect((await layer(page, 1000)).pics, "a page over the place: nothing is painted").toBe(0)
  await page.mouse.wheel(0, -far); await page.waitForTimeout(700)
  expect(await covered()).toBe(false); await runs(page, "the page gone: they run")
  await page.evaluate(() => (window as unknown as W).__neural.setDeckOpen(true)); await page.waitForTimeout(1200); await quiet(page)
  expect(await layer(page, 1000), "the drawer takes a phone's screen").toMatchObject({ first: 0, last: 0, pics: 0 })
})

test("1280x800: the names stand, and a press and a drag go to the map under the lights", async ({ browser }) => {
  const page = await open(browser, DESK, RUBBER)
  const at = await page.evaluate(() => {
    const a = (window as unknown as W).__neural, k = a.W / a.cam.vw, names = (a._lastNameBoxes || []).map((b: any) => b.w)
    const orbs = a._ways.filter((w: any) => w.k > 0).map((w: any) => ({ id: w.n.id, idx: w.n.idx, x: (w.n.x - a.cam.cx) * k + a.W / 2, y: (a._LY(w.n) - a.cam.cy) * k + a.H / 2 })).filter((o: any) => o.x > 200 && o.x < 1100 && o.y > 20 && a._onMap(document.elementFromPoint(o.x, o.y)) && a._pickAt(o.x, o.y)[0] === o.idx)
    const n = a.nodes[a.focusIdx], top = document.elementFromPoint((n.x - a.cam.cx) * k + a.W / 2, (a._LY(n) - a.cam.cy) * k + a.H / 2)
    return { names, press: a._onMap(top) ? "the map" : top === a._wayG.canvas ? "the lights' layer" : String(top?.className), orb: orbs[0] }
  })
  expect(at.press, "what a press at the place meets").toBe("the map")
  expect(at.names, "the place is named").toContain("position"); expect(at.names, "and its moves").toContain("move")
  expect(at.orb, "premise: a way's orb in reach").toBeTruthy()
  // the glass over the names: the names' boxes, 4 px in from each side (a light is 3.6 px long and stops with its middle at the box),
  // read off the layer in twenty pictures of a second, and at rest
  const inked = (rest: boolean) => page.evaluate(async (rest) => {
    const a = (window as unknown as W).__neural, g = a._wayG, d = a.dpr; if (rest) { a._touchT = a.now - 45; a.requestFrame("probe") }
    let on = 0, all = 0; await new Promise((r) => setTimeout(r, 200))
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 50)); const p = g.getImageData(0, 0, g.canvas.width, g.canvas.height).data; for (let k = 3; k < p.length; k += 4) if (p[k] > 60) all++
      for (const b of a._lastNameBoxes) { const x = Math.max(0, Math.ceil((b.l + 4) * d)), y = Math.max(0, Math.ceil((b.t + 4) * d)), w = Math.floor((b.r - 4) * d) - x, h = Math.floor((b.b - 4) * d) - y; if (w > 0 && h > 0) { const q = g.getImageData(x, y, w, h).data; for (let k = 3; k < q.length; k += 4) if (q[k] > 0) on++ } }
    }
    return { on, all }
  }, rest)
  for (const rest of [false, true]) { const r = await inked(rest); expect(r.all, "premise: the layer is painted").toBeGreaterThan(500); expect(r.on, `pixels of ${rest ? "an arrowhead" : "a light"} on a name`).toBe(0) }
  await page.keyboard.press("Shift")
  const cam = () => page.evaluate(() => { const c = (window as unknown as W).__neural.cam; return [c.cx, c.cy] }), c0 = await cam()
  await page.mouse.move(150, 200); await page.mouse.down(); await page.mouse.move(190, 220, { steps: 4 }); await page.mouse.move(230, 240, { steps: 4 }); await page.mouse.up()
  const c1 = await cam(); expect(Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), "the drag moved the map").toBeGreaterThan(2)
  const o = await page.evaluate((i) => { const a = (window as unknown as W).__neural, k = a.W / a.cam.vw, n = a.nodes[i]; return { x: (n.x - a.cam.cx) * k + a.W / 2, y: (a._LY(n) - a.cam.cy) * k + a.H / 2 } }, at.orb.idx)
  await page.mouse.click(o.x, o.y)
  await expect.poll(() => page.evaluate(() => (window as unknown as W).__neural.focusIdx), { message: "the press picked the orb under the lights" }).toBe(at.orb.idx)
})

for (const [name, viewport] of [["390x691", PHONE], ["1280x800", DESK]] as const)
  test(`${name}: while a move travels the lines are bare, and the lights are back with the next hand`, async ({ browser }) => {
    const page = await open(browser, viewport, RUBBER)
    await page.evaluate(() => {
      const w = window as unknown as W, a = w.__neural, S: any[] = (w.__S = []), g = a._wayG, cv = g.canvas
      // (a move is committed between two frames: the layer is judged from the first frame drawn after that)
      let from = 0; const look = () => { const on = a.pulse && !a.pulse.done; if (!on) from = 0; else from ||= a._fr.drawn + 1; const p = on && a._fr.drawn >= from; if (p || S.length < 5 || a.activeMove) { const d = g.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; S.push({ p: !!p, n }) } requestAnimationFrame(look) }
      requestAnimationFrame(look)
    })
    // a move that is no submission, made (its draw is fixed), so that the roll goes on with a new hand
    const b = await page.evaluate(() => {
      const a = (window as unknown as W).__neural; a.rig("resolve", [0, 0, 0, 0]); a.rig("outcome", [0, 0, 0, 0]); a.rig("opp-finish", [0.999, 0.999, 0.999])
      const r = [...document.querySelectorAll<HTMLElement>("[data-tech]")].filter((e) => !/submissions/i.test(e.outerHTML.slice(0, 400)) && a.optionIdxs.some((i: number) => a.nodes[i].ty === "transitions" && e.textContent!.includes(a.splitName(a.nodes[i].t).main))).map((e) => e.getBoundingClientRect()).find((q) => q.width > 60 && q.left >= 0 && q.right <= innerWidth && q.top < innerHeight - 40)!
      return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 40) }
    })
    await page.waitForTimeout(300)
    await page.mouse.click(b.x, b.y)
    await page.waitForFunction(() => { const a = (window as unknown as W).__neural; return (window as unknown as W).__S.some((s: any) => s.p) && !a.activeMove && !a.pulse && a.optionIdxs.length }, null, { timeout: 60_000 })
    const S = await page.evaluate(() => (window as unknown as W).__S as { p: boolean; n: number }[]), go = S.filter((s) => s.p)
    expect(S[0].n, "premise: the lights ran before the move").toBeGreaterThan(20)
    expect(go.length, "premise: the move was seen to travel").toBeGreaterThan(5)
    expect(Math.max(...go.map((s) => s.n)), "a light or an arrowhead while the move travels").toBe(0)
    if (await page.evaluate(() => (window as unknown as W).__neural._ways.length > 0)) await expect.poll(async () => (await layer(page, 200)).last, { message: "landed: the lights are back on the lines", timeout: 15_000 }).toBeGreaterThan(20)
  })
