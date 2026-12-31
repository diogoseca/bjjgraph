import { expect, test, type Page } from "@playwright/test"
import { pressStart } from "../front-page"
import { expectPlaced } from "../place-framing"

/**
 * A PLACE STANDS ON THE MAP WITH ITS OWN MOVES (v1.439.0): neural/src/place-view.src.js, asked for beside the graph. Which framing names what, on every
 * side of both rulesets, needs no browser: tests/place_view.test.mjs. Here, in the page as a player has it: the flight ends in the framing and nothing
 * corrects it afterwards; the marks at the edge wait for a real hand and are gone at the next place; the rest of the map is dim until the player looks
 * around; a dim ball answers to a press; without the file, or with a late one, the map is the one there was.
 */
type W = any
const PHONE = { width: 390, height: 691, touch: true }, PC = { width: 1440, height: 900, touch: false }
const PLACE = "/Positions/Closed-Guard/Top"
/** across the picture: where the place stands, and the outermost of its moves on either side */
const span = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, k = a.W / a.cam.vw, x = (n: W) => (n.x - a.cam.cx) * k + a.W / 2, all = a.optionIdxs.map((i: W) => x(a.nodes[i])); return { at: x(a.nodes[a.focusIdx]), l: Math.min(...all), r: Math.max(...all) } })
/** more moves than any picture holds, and not dealt in the order they are sorted in */
const MANY = "/Positions/Closed-Guard/Bottom"
type Opts = { path?: string; file?: "never" | Promise<unknown>; odds?: Promise<unknown>; settle?: boolean }

async function open(page: Page, { path = PLACE, file, odds, settle = true }: Opts = {}) {
  await page.addInitScript(() => {
    const w = window as W; w.__NEURAL_RIG = { "start-pos": [0], role: [0], "ai-skill": [0.5], "max-moves": [0.5] }
    const S: W[] = (w.__cams = []); const look = () => { const a = w.__neural; if (a?.cam && a._fr) { const K = a._dims?.K, D = a._dims?.danger, n = a.nodes?.[a.focusIdx]; S.push([performance.now(), a.cam.cx, a.cam.cy, a.cam.vw, K ? K.reduce((s: number, v: number, i: number) => s + v * (D && !D.has(i) ? 0.3 : 1), 0) / K.length : 1, a._dims ? a._dims.line : 1, a.focusIdx, n ? Math.abs(n.x - a.cam.cx) < a.cam.vw / 2 ? 1 : 0 : -1]) } requestAnimationFrame(look) }; requestAnimationFrame(look)
  })
  await page.route("**/*", async (r) => {
    const u = r.request().url()
    if (/\/app\/place-view\.js/.test(u) && file) { if (file === "never") return r.abort(); await file }
    if (/\/app\/hand-odds\.js/.test(u) && odds) await odds   // (the win chances, which a hand is sorted by)
    if (/^(http:\/\/localhost|http:\/\/127\.|data:|blob:|about:)/.test(u)) return r.continue().catch(() => {})
    return /fonts\.(googleapis|gstatic)\.com/.test(u) ? r.fulfill({ status: 200, contentType: "text/css", body: "" }) : r.abort()
  })
  await page.goto(path, { waitUntil: "commit" }); if (settle) await rests(page)
}
/** the hand is dealt, the marks' own file is there, and the map sleeps */
const rests = async (page: Page) => { await expect(page.locator("[data-tech]").first(), "the hand comes").toBeVisible({ timeout: 60_000 }); await page.waitForFunction(() => !!(window as W).__neural._edge, null, { timeout: 30_000 }); await asleep(page) }
const asleep = (page: Page) => expect.poll(() => page.evaluate(() => { const w = window as W, a = w.__neural, d = a._fr.drawn; if (w.__d !== d || a._zz == null) { w.__d = d; w.__q = performance.now(); return 0 } return performance.now() - w.__q }), { message: "the map sleeps", timeout: 45_000 }).toBeGreaterThan(400)
/** what the frame on the screen shows: names written, marks at the edge, how strong the rest is, where the camera stands */
const seen = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, K = a._dims?.K, n = a.nodes[a.focusIdx], k = a.W / a.cam.vw, seat = a.nodes[a.currentPos], own = new Set([n.idx, n.pi, seat?.idx, seat?.pi, ...(a.optionIdxs || []), ...(a._optionCards || []).map((c: W) => c.opt.action === "escape" ? c.opt.res : c.opt.idx)])
  const far = a.nodes.filter((q: W) => a.rsAllowsIdx(q.idx) && !own.has(q.idx) && !a.adj[n.idx].includes(q.idx) && !a.adj[n.pi]?.includes(q.idx) && ![...own].some((o: W) => a.nodes[o]?.pi === q.idx))
  return { place: n.id, names: (a._lastOptLabels || []).length, marks: new Set((a._pins || new Map()).values()).size, rest: K ? Math.max(...far.map((q: W) => K[q.idx])) : 1, least: K ? Math.min(...[...own].filter((i: W) => i >= 0 && a._dims.out?.has(i)).map((i: W) => K[i])) : 1, seat: [(n.x - a.cam.cx) * k + a.W / 2, (a._LY(n) - a.cam.cy) * k + a.H / 2], cam: [a.cam.cx, a.cam.cy, a.cam.vw] as number[] } })
/** the cards on the table (the opponent's aside): how strong the balls they lead to are, and how many of those in the picture are named; what the framing counted */
const table = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.focusIdx], k = a.W / a.cam.vw, ks = [...new Set<number>(a._optionCards.filter((c: W) => !c.opt.threat).map((c: W) => c.opt.action === "escape" ? c.opt.res : c.opt.idx))].filter((i) => i !== n.idx && i !== n.pi)
  const inside = ks.filter((i) => { const q = a.nodes[i], x = (q.x - a.cam.cx) * k + a.W / 2, y = (a._LY(q) - a.cam.cy) * k + a.H / 2; return x > 0 && x < a.W && y > 0 && y < a._readerBand().bottom })
  return { ks, K: ks.map((i) => a._dims?.K[i] ?? 1), inside: inside.length, named: inside.filter((i) => a._lastOptLabels?.includes(i)).length, counted: a._placeView?.(n)?.n as number | undefined, vw: a.cam.vw as number } })
/** the frames since `from`: [time, camera x3, the map's mean strength (a catch's own light in it, as it was DRAWN: the app ends a catch between two frames), its lines', the place lit, whether that is in the picture] */
const frames = (page: Page, from = 0) => page.evaluate((from) => (window as W).__cams.slice(from) as number[][], from)
/** where the camera goes for the place, asked now */
const goes = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, n = a.nodes[a.focusIdx], t = a.rollCamTarget(a.pairMid(n), false, n.idx); return [t.cx, t.cy, t.vw] as number[] })
/** px of the screen between two cameras */
const apart = (p: number[], q: number[], w: number) => Math.hypot(p[0] - q[0], p[1] - q[1]) * w / q[2] + Math.abs(p[2] / q[2] - 1) * w / 2
/** a real drag over the bare map, from where nothing lies under the hand, nor a control within a finger's width: the browser hands a touch beside one to it (the star at the place's name) */
async function drag(page: Page, dx: number, dy: number, touch: boolean) {
  const p = await page.evaluate(([dx, dy]) => { const a = (window as W).__neural, k = a.W / a.cam.vw, all = a.nodes.map((n: W) => [(n.x - a.cam.cx) * k + a.W / 2, (a._LY(n) - a.cam.cy) * k + a.H / 2]); for (let y = 120; y < innerHeight - 40; y += 14) for (let x = 90; x < innerWidth - 20; x += 14) if (x + dx > 4 && x + dx < innerWidth - 4 && y + dy > 4 && [[0, 0], [28, 0], [-28, 0], [0, 28], [0, -28]].every(([u, v]) => a._onMap(document.elementFromPoint(x + u, y + v)) && !document.elementFromPoint(x + u, y + v)?.closest("[role=button],button,a")) && all.every(([u, v]: number[]) => Math.hypot(u - x, v - y) > 24)) return { x, y }; return null }, [dx, dy]); expect(p, "premise: a bare spot of the map").not.toBeNull()
  if (!touch) { await page.mouse.move(p!.x, p!.y); await page.mouse.down(); await page.mouse.move(p!.x + dx / 2, p!.y + dy / 2, { steps: 4 }); await page.mouse.move(p!.x + dx, p!.y + dy, { steps: 4 }); return page.mouse.up() }
  const c = await page.context().newCDPSession(page), t = (type: string, k: number) => c.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: p!.x + dx * k, y: p!.y + dy * k }] } as W)
  await t("touchStart", 0); for (let i = 1; i <= 8; i++) { await t("touchMove", i / 8); await page.waitForTimeout(16) } await page.waitForTimeout(120); await t("touchEnd", 1)
}
const broken: string[] = []
test.beforeEach(({ page }) => { broken.length = 0; page.on("pageerror", (e) => broken.push(e.stack || String(e))) })
test.afterEach(() => expect(broken, "no script of the page has failed").toEqual([]))

for (const s of [PHONE, PC]) test.describe(`${s.width}x${s.height}`, () => {
  test.use({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch, isMobile: s.touch })

  test("FLIGHT: from the waiting front page into the framing, and from there nothing moves the map", async ({ page }) => {
    await open(page, { path: "/", settle: false }); await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return !!document.querySelector("#ng-open[data-on]") && a?.alpha === 1 && !!a._placeView }), { message: "the front page waits, the file is there", timeout: 60_000 }).toBe(true)
    expect(await page.evaluate(() => { const c = (window as W).__neural._dims; return c ? [c.on, Math.min(...c.K)] : null }), "WHOLE MAP: the waiting map is dimmed nowhere").toEqual([false, 1])
    await pressStart(page); await rests(page); await page.waitForTimeout(1500); const end = await seen(page)
    expect(apart(end.cam, await goes(page), s.width), "it stands where the place is framed").toBeLessThan(1)
    // ONE FLIGHT: once it has come within 2 px of where it ends it never leaves again, and it was never on its way back out
    const way = (await page.evaluate(() => (window as W).__cams)).map(([, ...c]: number[]) => apart(c, end.cam, s.width)), first = way.findIndex((d: number) => d < 2); expect(first, "premise: the flight was seen").toBeGreaterThan(5)
    expect(Math.max(...way.slice(first)), "NO SECOND CORRECTION").toBeLessThan(2.5); expect(end.marks, "NO MARKS at the edge").toBe(0); expect(end.rest, "the rest is a hint").toBeLessThan(0.2)
  })

  test("HAND: the marks at the edge come when a hand moves the map, and are gone at the next place", async ({ page }) => {
    await open(page); const rest = await seen(page); expect(rest.marks, "NO MARKS at rest").toBe(0); expect(rest.least, "your moves are full").toBeGreaterThanOrEqual(1)
    // (so far that a move of the place is out of the picture, and the place itself stays in it; on a phone some are out from the start)
    const was = await span(page), by = [60, -60, -(was.l + 24), s.width - was.r + 24].find((d) => Math.abs(d) >= 40 && was.at + d > 30 && was.at + d < s.width - 30 && (was.l + d < -4 || was.r + d > s.width + 4))!; expect(by, "premise: there is such a drag").toBeDefined()
    await drag(page, by, 0, s.touch); await asleep(page); const now = await span(page); expect(Math.max(-now.l, now.r - s.width), "premise: a move of the place is out of the picture").toBeGreaterThan(0); const moved = await seen(page); expect(apart(moved.cam, rest.cam, s.width), "premise: the map followed the hand").toBeGreaterThan(30); expect(moved.marks, "MARKS after a hand").toBeGreaterThan(0); expect(moved.rest, "and the place still has its map").toBeLessThan(0.2)
    // (on a computer by the move played; on a phone, where the next place may have all its moves in the picture and so could have no mark, by a roll from a place that has not)
    if (s.touch) await page.evaluate(() => { const a = (window as W).__neural; a.stageRollAt(a.nodes.findIndex((n: W) => n.id === "Positions/Half-Guard"), "top") }); else await page.locator("[data-tech]:not([disabled])").first().click()
    await expect.poll(async () => (await seen(page)).place, { message: "premise: the player goes on", timeout: 60_000 }).not.toBe(rest.place); await expect(page.locator("[data-tech]").first()).toBeVisible({ timeout: 30_000 })
    if (s.touch) await expect.poll(async () => { const w = await span(page); return Math.max(-w.l, w.r - s.width) }, { message: "premise: some of its moves are out of the picture too" }).toBeGreaterThan(0)
    await asleep(page); expect((await seen(page)).marks, "GONE at the next place").toBe(0)
  })

  test("FRAMED ONCE: a hand that is sorted on the table changes its cards' places, and moves no map", async ({ page }) => {
    let come = () => {}; const odds = new Promise<void>((ok) => { come = ok }); await open(page, { path: MANY, odds }); const rest = await seen(page)
    // (each reckoning asks the map's own planner of names, pass "view": 4 ms and more here, in every frame it is asked for)
    await page.evaluate(() => { const w = window as W, a = w.__neural, plan = a._planNames; w.__asks = 0; a._planNames = function (pass: string, ...q: W[]) { if (pass === "view") w.__asks++; return plan.call(this, pass, ...q) } })
    const order = () => page.evaluate(() => (window as W).__neural._optionCards.filter((c: W) => !c.opt.threat).map((c: W) => c.opt.idx)), was = await order(); come()
    await page.locator("[data-choice-value-press][data-act=sort]").click({ timeout: 30_000 }); await expect(page.locator("[data-choice-value-status]").first()).toHaveText("Sorted by win chance", { timeout: 20_000 })
    expect((await order()).slice(0, 5), "premise: other cards come first now").not.toEqual(was.slice(0, 5)); await page.waitForTimeout(1200); await asleep(page)
    expect(apart((await seen(page)).cam, rest.cam, s.width), "FRAMED ONCE: the map stands").toBeLessThan(0.5)
    // (the press may hold the camera for some seconds: so also where it goes when it is next asked)
    expect(apart(await goes(page), rest.cam, s.width), "FRAMED ONCE: ...and would go nowhere else").toBeLessThan(0.5)
    expect(await page.evaluate(() => (window as W).__asks), "ONE RECKONING: none after the first").toBe(0)
  })

  test("WHOLE MAP: back on the waiting front page after a roll, nothing of the map is dim", async ({ page }) => {
    const up = () => page.evaluate(() => { const a = (window as W).__neural; return !!document.querySelector("#ng-open[data-on]") && a?.alpha === 1 && !!a._placeView }), least = () => page.evaluate(() => Math.min(...(window as W).__neural._dims.K))
    await open(page, { path: "/", settle: false }); await expect.poll(up, { timeout: 60_000 }).toBe(true); await pressStart(page); await rests(page); expect(await least(), "premise: dim at the place").toBeLessThan(0.2)
    await page.goBack(); await expect.poll(up, { message: "the front page waits again", timeout: 30_000 }).toBe(true); await expect.poll(least, { message: "WHOLE MAP after a place" }).toBe(1); await asleep(page); expect(await least(), "WHOLE MAP after a place").toBe(1)
  })

  test("LOOK AROUND: the whole map is there again once the place has left the picture, and dims again at the place", async ({ page }) => {
    await open(page); expect((await seen(page)).rest, "premise: dim").toBeLessThan(0.2)
    for (let i = 0; i < 12; i++) { const { seat } = await seen(page); if (seat[0] < -10) break; await drag(page, s.touch ? -230 : -700, 0, s.touch) } expect((await seen(page)).seat[0], "premise: the place is out of the picture").toBeLessThan(0)
    await expect.poll(() => page.evaluate(() => Math.min(...(window as W).__neural._dims.K)), { message: "FULL again" }).toBe(1); await asleep(page)
    for (let i = 0; i < 12; i++) { const { seat } = await seen(page); if (seat[0] > s.width * 0.3) break; await drag(page, s.touch ? 230 : 700, 0, s.touch) } expect((await seen(page)).seat[0], "premise: the place is in the picture again").toBeGreaterThan(0)
    await expect.poll(async () => (await seen(page)).rest, { message: "DIM at the place again" }).toBeLessThan(0.2)
  })

  if (!s.touch) test("FROM AFAR: zoomed out by hand the whole map is there, with the place still in the picture", async ({ page }) => {
    await open(page); const { seat, rest } = await seen(page); expect(rest, "premise: dim").toBeLessThan(0.2); await page.mouse.move(seat[0], seat[1])
    const wide = () => page.evaluate(() => { const a = (window as W).__neural; return a.cam.vw / a.graphW })
    for (let i = 0; i < 40 && await wide() < 0.8; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(60) } await asleep(page); expect(await wide(), "premise: zoomed out").toBeGreaterThan(0.65)
    const now = (await seen(page)).seat; expect(now[0] > 0 && now[0] < s.width && now[1] > 0 && now[1] < s.height, "premise: the place is in the picture").toBe(true)
    await expect.poll(() => page.evaluate(() => Math.min(...(window as W).__neural._dims.K)), { message: "FULL from afar" }).toBe(1)
  })

  test("PRESS: a dim ball is found by a press, and its page opens with it full", async ({ page }) => {
    await open(page); const p = await page.evaluate(() => { const a = (window as W).__neural, k = a.W / a.cam.vw, all = a.nodes.map((n: W) => ({ n, x: (n.x - a.cam.cx) * k + a.W / 2, y: (a._LY(n) - a.cam.cy) * k + a.H / 2 }))
      return all.filter((d: W) => a.rsAllowsIdx(d.n.idx) && d.n.idx !== a.focusIdx && a._dims.K[d.n.idx] < 0.2 && d.x > 70 && d.x < a.W - 20 && d.y > 110 && d.y < a._readerBand().bottom - 20 && a._onMap(document.elementFromPoint(d.x, d.y)))
        .map((d: W) => ({ x: d.x, y: d.y, i: d.n.idx, near: Math.min(...all.filter((q: W) => q !== d && q.n.idx !== d.n.pi).map((q: W) => Math.hypot(q.x - d.x, q.y - d.y))) })).sort((u: W, v: W) => v.near - u.near)[0] ?? null }); expect(p, "premise: a dim ball in the picture").not.toBeNull()
    if (s.touch) await page.touchscreen.tap(p.x, p.y); else { await page.mouse.move(p.x, p.y); await expect.poll(() => page.evaluate((i) => (window as W).__neural._dims.K[i], p.i), { message: "POINTED AT: full" }).toBe(1); await page.mouse.click(p.x, p.y) }
    await expect.poll(() => new URL(page.url()).pathname, { message: "its page" }).not.toBe(PLACE); await expect.poll(() => page.evaluate((i) => { const a = (window as W).__neural, n = a.nodes[i]; return Math.max(a._dims.K[i], n.pi >= 0 ? a._dims.K[n.pi] : 0) }, p.i), { message: "PRESSED: full", timeout: 20_000 }).toBeGreaterThanOrEqual(1)
  })

  // the reader's finding 1 and 4: on a move's own page its place's cards lie on the table, and the map took the places the move leads to for them
  for (const [what, path] of [["a move, from the other side", "/Transitions/Triangle-Setup/Defender"], ["a move of yours", "/Transitions/Knee-Slice-Pass"], ["a finish you are caught in", "/Submissions/Kimura/from-Guard/Defender"]] as const) test(`THE HAND: on the page of ${what} the balls of the cards are full, the rest is a hint, and the map is framed for the names it writes`, async ({ page, context }) => {
    await open(page, { path }); const t = await table(page), at = await seen(page); expect(at.place, "premise: the move is what the map stands on").toBe(path.slice(1)); expect(at.rest, "the rest is a hint").toBeLessThan(0.2)
    expect(t.ks.length, "premise: a hand").toBeGreaterThan(1); expect(t.K.filter((v) => v < 1), `${t.ks.length} cards: a dim ball among them`).toEqual([])
    if (t.counted != null) { expect(t.named, `${t.inside} of ${t.ks.length} in the picture`).toBe(t.counted) }
    const other = await context.newPage(); await open(other, { path, file: "never" }); const was = await table(other); if (t.counted == null) expect(apart((await seen(page)).cam, (await seen(other)).cam, s.width), "nothing to name: the app's own framing").toBeLessThan(1); else expect(t.named, `named without the file ${was.named}`).toBeGreaterThanOrEqual(was.named)
  })

  // the reader's finding 6: the place left is out of the picture long before the next one is reached, and the whole map lit up between any two places
  for (const [way, start, draws] of [["it works", "/Positions/Half-Guard/Top", { resolve: [0], outcome: Array(6).fill(0) }], ["it is countered", "/Positions/Side-Control/Top", { resolve: [0.999], outcome: Array(6).fill(0.95), "opp-finish": [0.999], "opp-pick": [0] }]] as const) test(`NO FLASH: the strengths, frame by frame, from the press of a move to the next place (${way})`, async ({ page }) => {
    await open(page, { path: start }); const rest = await seen(page); expect(rest.rest, "premise: dim").toBeLessThan(0.2)
    await page.evaluate((d) => { for (const [k, v] of Object.entries(d)) (window as W).__neural.rig(k, [...v]) }, draws as Record<string, number[]>); const from = (await frames(page)).length
    // (a move, not a finish: a finish has no such way)
    expect(await page.evaluate(() => { const a = (window as W).__neural, c = a._optionCards.find((c: W) => !c.opt.threat && a.nodes[c.opt.idx]?.ty === "transitions"); if (c) a._optPick(c.opt); return !!c }), "premise: a move to press").toBe(true)
    await expect.poll(() => page.evaluate(() => !!(window as W).__neural._shot), { message: "premise: the exchange has begun" }).toBe(true)
    await expect.poll(async () => await page.evaluate(() => { const s = (window as W).__neural._shot; return !s || s.home != null }) && await page.locator("[data-tech]").count() > 0, { message: "premise: it is over, and a hand is there", timeout: 60_000 }).toBe(true); await asleep(page)
    expect((await seen(page)).place, "premise: another place").not.toBe(rest.place); const f = await frames(page, from), full = Math.max(...f.map((q) => q[4])), lines = Math.max(...f.map((q) => q[5])); expect(f.length, "premise: the exchange was seen").toBeGreaterThan(60); expect(f.some((q) => q[7] === 0), "premise: the place left the picture on the way").toBe(true)
    expect(full, "NO FLASH: the mean strength of all balls, 1 is the whole map").toBeLessThan(0.45); expect(lines, "...and of the lines").toBeLessThan(0.5); expect((await seen(page)).rest, "dim at the next place").toBeLessThan(0.2)
  })

  // ...nor when it catches you: a catch dims the map in its own way, and between the two the map blinked dark at the one end and lit up at the other
  test("NO FLASH: caught, and out of it: the strengths, frame by frame, from the press to the catch and on to the next place", async ({ page }) => {
    const over = () => expect.poll(async () => await page.evaluate(() => { const a = (window as W).__neural, s = a._shot; return (!s || s.home != null) && !(a.pulse && !a.pulse.done) && !a._execution }) && await page.locator("[data-tech]").count() > 0, { message: "premise: it is over, and a hand is there", timeout: 60_000 }).toBe(true)
    const press = (kind: string) => page.evaluate((kind) => { const a = (window as W).__neural, c = a._optionCards.find((c: W) => !c.opt.threat && (kind === "escape" ? c.opt.action === kind : a.nodes[c.opt.idx]?.ty === kind)); if (c) a._optPick(c.opt); return !!c }, kind), rig = (d: Record<string, number[]>) => page.evaluate((d) => { for (const [k, v] of Object.entries(d)) (window as W).__neural.rig(k, v) }, d)
    const caught = () => page.evaluate(() => !!(window as W).__neural._dangerSet); let from = 0
    // (which miss leads to a finish is the graph's: tried in turn)
    for (const miss of [0.95, 0.55, 0.75, 0.35]) { if (from) await page.goto("about:blank"); await open(page, { path: "/Positions/Side-Control/Bottom" }); from = (await frames(page)).length; await rig({ resolve: [0.999], outcome: Array(6).fill(miss), "opp-finish": [0], "opp-sub-pick": [0] }); expect(await press("transitions"), "premise: a move to press").toBe(true); await page.waitForTimeout(1500); await over(); if (await caught()) break }
    expect(await caught(), "premise: caught").toBe(true); const mid = (await frames(page)).length; await rig({ escape: [0], resolve: [0] }); expect(await press("escape"), "premise: a way out").toBe(true)
    await expect.poll(caught, { message: "premise: out of it", timeout: 60_000 }).toBe(false); await page.waitForTimeout(1500); await over(); await asleep(page)
    const f = await frames(page, from), say = (q: number[][]) => [Math.min(...q.map((v) => v[4])), Math.max(...q.map((v) => v[4]))]; expect(f.length, "premise: it was seen").toBeGreaterThan(100); const [a, b] = [say(f.slice(0, mid - from)), say(f.slice(mid - from))]; expect(b[1], "premise: the catch's own light, weaker than full, stronger than a place's").toBeGreaterThan(0.25)
    expect(Math.min(a[0], b[0]), `the map blinks dark (${a}; ${b})`).toBeGreaterThan(0.12); expect(Math.max(a[1], b[1]), `NO FLASH (${a}; ${b})`).toBeLessThan(0.45); expect((await seen(page)).rest, "dim at the next place").toBeLessThan(0.2)
  })

  // the reader's finding 2: the drawer took the ball of the place itself, and as the place then counted as gone the whole map lit up
  if (!s.touch) for (const [width, height] of [[1440, 900], [1048, 700]]) test(`DRAWER at ${width}x${height}: opened beside a place that stands far left it covers neither the place nor its name, the rest stays dim, and shut again the map stands as before`, async ({ page }) => {
    await page.setViewportSize({ width, height }); await open(page); const was = await seen(page), l = (await expectPlaced(page, "shut")).ball.l; expect(l, "premise: it stands far left").toBeLessThan(width * 0.3); const from = (await frames(page)).length
    await page.getByRole("button", { name: "Open the sidebar", exact: true }).click(); await expect.poll(() => page.evaluate(() => (window as W).__neural.uiShift), { message: "premise: the drawer is open", timeout: 20_000 }).toBeGreaterThan(0.99); await asleep(page)
    const p = await expectPlaced(page, "the drawer open"); expect(p.room.l, "premise: the drawer lies beside the map").toBeGreaterThan(300); expect((await seen(page)).rest, "dim beside the drawer").toBeLessThan(0.2)
    await page.keyboard.press("Escape"); await expect.poll(() => page.evaluate(() => (window as W).__neural.uiShift), { message: "premise: shut", timeout: 20_000 }).toBeLessThan(0.01); await asleep(page); const now = await seen(page); expect(apart(now.cam, was.cam, width), "the map stands as before").toBeLessThan(0.5)
    expect(Math.max(...(await frames(page, from)).map((q) => q[4])), "no flash on the way").toBeLessThan(0.45)
  })

  test("FILE: without it the map is as it was, and one that comes late moves nothing and takes nothing away", async ({ page, context }) => {
    let come = () => {}; const late = new Promise<void>((ok) => { come = ok })
    await open(page, { file: late }); const was = await seen(page); expect(was.rest, "premise: nothing is dim").toBe(1); expect(was.marks, "the marks at the edge as before").toBeGreaterThan(0)
    come(); await page.waitForFunction(() => !!(window as W).__neural._placeView, null, { timeout: 30_000 }); await page.evaluate(() => (window as W).__neural.requestFrame("test")); await page.waitForTimeout(1200); const now = await seen(page); expect(apart(now.cam, was.cam, s.width), "LATE: the map stands").toBeLessThan(0.5)
    // (the reader's finding 3: the marks went, and with them the names they carry, and nothing came for them)
    expect([now.names, now.marks, now.rest], "LATE: names, marks and strengths as they were").toEqual([was.names, was.marks, 1]); await drag(page, 60, 0, s.touch); await expect.poll(async () => (await seen(page)).rest, { message: "...until a hand moves the map" }).toBeLessThan(0.2)
    const other = await context.newPage(); await open(other, { file: "never" }); const never = await seen(other); expect(apart(never.cam, was.cam, s.width), "NEVER: the app's own framing").toBeLessThan(1); expect(never.rest).toBe(1)
    const page3 = await context.newPage(); await open(page3); const full = await seen(page3); expect(full.names, `MORE NAMES with it: ${never.names} -> ${full.names}`).toBeGreaterThan(never.names)
  })
})
