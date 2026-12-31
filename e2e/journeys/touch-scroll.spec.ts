import { expect, test, type CDPSession, type Page } from "@playwright/test"
import { journey } from "../dsl"

/** A FINGER SCROLLS WHAT IT LIES ON (v1.436.11; issue 583). On an iPhone the article moved once and then stood still. Safari gives a
 * swipe to a scroller only if the scroller itself takes presses: with `pointer-events: none` on it, a swipe that begins on its own
 * text is nobody's, however much the text takes presses itself. Only one that began on a part drawn on a layer of its own (the moves,
 * a video) still scrolled, so the page went as far as the first swipes took those off the screen. Chromium scrolls either way, so no
 * swipe made here can show it: the first tests read the CAUSE from the page instead, on every surface that scrolls.
 * The column had let presses through so that the map between its cards could be pressed. On a touch screen that is now
 * `.ng-reader-ground`, a layer under the cards whose presses are the map's (`_onMap`): the last tests hold what a finger does there.
 * A mouse is as it was (`pointer: coarse` alone switches): the wheel goes to what lies under it.
 * MUTANTS: rows `touchscroll-*` of tests/artifacts/neural_app_mutants.mjs. */

type W = any
test.use({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true })

/** every element on the screen that a finger could scroll now, and whether it takes presses itself */
const scrollers = (page: Page) => page.evaluate(() => {
  const name = (e: Element) => e.getAttribute("class")?.split(" ")[0] || e.id || [...e.attributes].map((a) => a.name).find((n) => n.startsWith("data-")) || e.tagName
  return [...document.querySelectorAll<HTMLElement>("body *")].flatMap((e) => {
    const s = getComputedStyle(e), r = e.getBoundingClientRect()
    const down = /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 1, across = /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1
    if (!down && !across || s.visibility === "hidden" || r.width < 8 || r.height < 8 || r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) return []
    // only where a finger can meet something of it: a part that takes presses (a row put away as a whole takes none)
    const met = s.pointerEvents !== "none" || [...e.querySelectorAll("*")].some((k) => getComputedStyle(k).pointerEvents !== "none" && k.getClientRects().length)
    return met ? [{ name: name(e), takes: s.pointerEvents !== "none" }] : []
  })
})
const holds = async (page: Page, where: string, expected: string[]) => {
  const all = await scrollers(page)
  for (const n of expected) expect(all.map((s) => s.name), `${where}: ${n} is there and has something to scroll`).toContain(n)
  expect(all.filter((s) => !s.takes).map((s) => s.name), `${where}: no scroller lets the finger through itself`).toEqual([])
}
const ready = async (page: Page, path: string) => {
  const j = journey(page)
  await j.boot(path)
  await expect(page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible()
  await j.dismissReward()   // (the harness visitor's patch, else announced now and then: its card lies where the place's name stands, and with the name goes its star, 1 start of 40)
  await j.advance(2500); await j.readerLayoutSettled()
  return j
}

for (const [what, path] of [["a position", "/Positions/Ashi-Garami/Backside-50-50/Top"], ["a technique", "/Transitions/Knee-Slice-Pass"], ["a system", "/Systems/Danaher-Leg-Lock-System"], ["a principle", "/Principles/Frames"]] as const)
  test(`the article of ${what} takes the finger itself`, async ({ page }) => {
    await ready(page, path)
    await holds(page, what, ["ng-reader"])
  })

test("the question, the drawer, a list's menu and Settings take the finger themselves", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount")
  await holds(page, "the moves and the article", ["ng-reader", "ng-optionrow"])
  await j.openQuestion()
  await holds(page, "a question taken up", ["ng-reader"])
  await page.locator(".ng-logo").tap(); await j.advance(600)
  await holds(page, "the drawer", ["ng-learning-list"])
  await page.evaluate(() => { for (let i = 1; i <= 12; i++) (window as W).__neural.newList("Class " + i) })
  await j.openListMenu()
  await holds(page, "a list's menu", ["ng-listpicker-body"])
  await page.evaluate(() => (window as W).__neural.closeListPicker())
  await j.openSettings(); await j.settingsAtRest()
  await holds(page, "Settings", ["ng-stab-panel"])
})

/** a point inside the column's box that is the map's, with 14 px of it all round: bare (no node in reach, no number of the edge), or on a `place` that a press there opens */
const ground = async (page: Page, place = false) => {
  const p = await page.evaluate((place) => {
    const a = (window as W).__neural, r = document.querySelector(".ng-reader")!.getBoundingClientRect(), ring = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]
    for (let y = r.top + 20; y < r.bottom - 20; y += 7) for (let x = 15; x < innerWidth - 15; x += 7) {
      if (!ring.every(([dx, dy]) => a._onMap(document.elementFromPoint(x + dx, y + dy)))) continue
      const [i, far] = a._pickAt(x, y), n = a.nodes[i]
      if (place ? n && far < 14 && a._pressSelects(i) && i !== a.currentPos && i !== a.nodes[a.currentPos].pi : ring.every(([dx, dy]) => a._pickAt(x + dx, y + dy)[0] < 0)) return { x, y, i }
    }
    return null
  }, place)
  expect(p, `premise: ${place ? "a place" : "bare map"} is seen inside the column's box`).not.toBeNull()
  return p!
}
/** what has the keyboard */
const keyboard = (page: Page) => page.evaluate(() => document.activeElement === document.body ? "nothing" : document.activeElement!.className)
const cam = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { cx: a.cam.cx, cy: a.cam.cy, vw: a.cam.vw, top: document.querySelector(".ng-reader")!.scrollTop, scale: a.W / a.cam.vw } })
const touch = (c: CDPSession, type: "touchStart" | "touchMove" | "touchEnd", ...at: [number, number][]) =>
  c.send("Input.dispatchTouchEvent", { type, touchPoints: at.map(([x, y], id) => ({ x, y, id, radiusX: 1, radiusY: 1 })) })

test("a finger on the map between the cards drags the map, not the article", async ({ page }) => {
  await ready(page, "/Positions/Mount")
  const p = await ground(page), c = await page.context().newCDPSession(page), was = await cam(page)
  await touch(c, "touchStart", [p.x, p.y])
  for (let i = 1; i <= 6; i++) await touch(c, "touchMove", [p.x + 4 * i, p.y - 10 * i])
  await touch(c, "touchEnd")
  const is = await cam(page)
  expect(is.top, "the article has not moved").toBe(was.top)
  expect((was.cx - is.cx) * was.scale, "the map went with the finger, across").toBeCloseTo(24, 0)
  expect((was.cy - is.cy) * was.scale, "the map went with the finger, up").toBeCloseTo(-60, 0)
})

test("in a roll a finger on the map between the cards is not reading: the roll goes on", async ({ page }) => {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100)
  const state = () => page.evaluate(() => { const a = (window as W).__neural; return { rolling: !a.paused, reading: !!a._reader.intent, asked: !!a._landQ } })
  expect(await state(), "premise: a roll in play, its question out, nobody reading").toEqual({ rolling: true, reading: false, asked: true })
  const p = await ground(page), c = await page.context().newCDPSession(page), was = await cam(page)
  await touch(c, "touchStart", [p.x, p.y])
  for (let i = 1; i <= 4; i++) await touch(c, "touchMove", [p.x + 10 * i, p.y])
  await touch(c, "touchEnd")
  expect(await state(), "nobody has begun to read").toEqual({ rolling: true, reading: false, asked: true })
  expect((was.cx - (await cam(page)).cx) * was.scale, "the map went with the finger").toBeCloseTo(40, 0)
})

test("two fingers on the map between the cards pull it larger", async ({ page }) => {
  await ready(page, "/Positions/Mount")
  const p = await ground(page), c = await page.context().newCDPSession(page), was = await cam(page)
  await touch(c, "touchStart", [p.x - 8, p.y], [p.x + 8, p.y])
  for (let i = 1; i <= 4; i++) await touch(c, "touchMove", [p.x - 8 - 4 * i, p.y], [p.x + 8 + 4 * i, p.y])
  await touch(c, "touchEnd")
  const is = await cam(page)
  expect(was.vw / is.vw, "three times as large, as the fingers went").toBeCloseTo(3, 1)
  expect(is.top, "the article has not moved").toBe(was.top)
})

test("a tap on the bare map between the cards closes the page, as anywhere on the map", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount")
  const p = await ground(page)
  await page.touchscreen.tap(p.x, p.y); await j.advance(600)
  await expect(page.locator("[data-reader-body] > .ng-section-card").first(), "the page is closed").toBeHidden()
})

test("a tap on a place between the cards opens that place, and the column does not take the keyboard", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount")
  const p = await ground(page, true)
  await page.touchscreen.tap(p.x, p.y); await j.advance(600)
  await expect.poll(() => page.evaluate((i) => { const a = (window as W).__neural, n = a.nodes[i]; return a._reader.path.split("/").includes(n.id.split("/")[1]) || [i, n.pi].includes(a.currentPos) }, p.i), { message: "the place is opened" }).toBe(true)
  expect(await keyboard(page), "the column has not taken the keyboard").toBe("nothing")
})

// (before its first layout the ground has no size, and what took the finger over the whole map would be the column itself)
for (const path of ["/", "/Positions/Mount"]) test(`the column takes the finger only once its ground is there, at ${path}`, async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as W; w.__bare = []; w.__looks = 0
    const look = () => {
      const r = document.querySelector(".ng-reader"), g = r?.querySelector(".ng-reader-ground")
      if (!r || getComputedStyle(r).pointerEvents === "none") return
      w.__looks++; if (!g || g.getBoundingClientRect().height < 80) w.__bare.push(Math.round(performance.now()))
    }
    new MutationObserver(look).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "data-takes-touch"] })
  })
  const j = journey(page); await j.boot(path); await j.advance(2500)
  // (at "/" nothing of the boot waits for the reader: its file comes by the network's clock, not by the pumped one, and a quick machine was here first)
  await expect.poll(async () => { await j.advance(50); return page.evaluate(() => !!(window as W).__neural._reader) }, { message: "the reader's file has come", timeout: 30_000 }).toBe(true)
  await j.readerLayoutSettled()
  expect(await page.evaluate(() => (window as W).__looks), "premise: the column takes the finger, and was looked at").toBeGreaterThan(3)
  expect(await page.evaluate(() => (window as W).__bare), "the column never took the finger with no ground under it").toEqual([])
})

/** what lies under the column's ground and would take a press there, were the ground not over it (the map itself left out), read every 6 px of the window */
const under = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, root = document.querySelector(".ng-reader")!, found = new Set<string>()
  let ground = 0
  for (let y = 3; y < innerHeight; y += 6) for (let x = 3; x < innerWidth; x += 6) {
    const all = document.elementsFromPoint(x, y), [top] = all
    if (top !== a._reader.ground && !top.matches("[data-star-for]")) continue
    ground++
    const next = all.find((e) => !root.contains(e))
    // a star has its place on the ground, over itself: nowhere the one without the other
    if ((next?.closest(".ng-seat-star")?.getAttribute("data-seat-star") ?? null) !== top.getAttribute("data-star-for")) { found.add("a star without its place, or a place without its star"); continue }
    if (next && next !== a.canvas) found.add((next.closest("button,a,[class]") || next).getAttribute("class")?.split(" ")[0] || next.tagName)
  }
  return { ground, found: [...found] }
})

test("nothing lies under the column's ground but the map and its stars", async ({ page }) => {
  const j = journey(page), only = async (where: string) => {
    await j.readerLayoutSettled()
    const u = await under(page)
    expect(u.ground, `${where}: the ground is met somewhere`).toBeGreaterThan(20)
    expect(u.found.filter((n) => n !== "ng-seat-star"), `${where}: a control a finger can no longer reach`).toEqual([])
    return u.found.length
  }
  let stars = 0
  for (const path of ["/Positions/Mount", "/Transitions/Knee-Slice-Pass", "/Submissions/Triangle-Choke", "/Principles/Frames"]) { await ready(page, path); stars += await only(path) }
  expect(stars, "premise: a star was seen under it").toBeGreaterThan(0)
  await j.boot("/"); await j.land("Mount Top"); await j.advance(100); await only("a roll's landing")
  await j.openQuestion(); await j.advance(600); await only("its question taken up")
  await ready(page, "/Positions/Half-Guard/Bottom"); await j.hydrateAll()
  await page.evaluate(() => { const a = (window as W).__neural; a.aiSkill = 0.13; a.maxMoves = 11; for (const [tag, v] of Object.entries({ resolve: [0.999], outcome: [0], "opp-finish": [0], "opp-sub-pick": [0.75], "opp-pick": [0], escape: [0] })) a.rig(tag, v) })
  await j.pick("Half Guard to Back Take"); await j.advanceUntil("caught", 40_000); await expect(page.locator("[data-tech]").first()).toBeVisible(); await only("caught")
})

test("a tap on the star between the cards is the star's: its menu opens, and the map hears nothing", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount")
  await expect.poll(async () => { const a = await cam(page); await j.advance(500); const b = await cam(page); return a.cx === b.cx && a.vw === b.vw }, { message: "premise: the camera is at rest" }).toBe(true)
  const at = await page.evaluate(() => {
    const a = (window as W).__neural, r = document.querySelector(".ng-reader")!.getBoundingClientRect()
    return [...document.querySelectorAll(".ng-seat-star")].map((e) => e.getBoundingClientRect()).map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))
      .find((p) => p.y > r.top && p.y < r.bottom && document.elementFromPoint(p.x, p.y)?.matches("[data-star-for]")) || null
  })
  expect(at, "premise: a star stands between the cards").not.toBeNull()
  const was = await cam(page), here = await page.evaluate(() => (window as W).__neural.currentPos)
  // a finger has a width, and beside a small control the browser moves its touch by it; Playwright's own tap has none
  const c = await page.context().newCDPSession(page)
  for (const wide of [12, 0]) {
    if (wide) {
      await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at!.x, y: at!.y, id: 1, radiusX: wide, radiusY: wide, force: 1 }] })
      await touch(c, "touchEnd")
    } else await page.touchscreen.tap(at!.x, at!.y)
    await j.advance(600)
    await expect(page.locator("[data-list-picker]"), `${wide} px wide: the star's menu is open`).toHaveCount(1)
    expect(await cam(page), `${wide} px wide: the map has not heard the tap`).toEqual(was)
    await page.evaluate(() => (window as W).__neural.closeListPicker())
  }
  expect(await page.evaluate(() => [(window as W).__neural.currentPos, !!document.querySelector('[data-reader][data-reader-ready="true"]')]), "the page is still open where it was").toEqual([here, true])
})

// (Safari on an iPhone clicks a control at once. On any other element it waits 32 ms after the lift and watches the page: does anything appear meanwhile,
// it takes the tap for a pointer passing over and sends no click at all. In its simulator 3 taps of 11 on a bare element there opened nothing, 0 of 20 on
// the star's own button; no other browser shows it, so the cause is read here. And it must not become what a `<button>` is besides: a place for the keys)
test("the star's place is a control to Safari, and nothing to the keyboard", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount")
  const place = () => page.evaluate(() => { const e = document.querySelector("[data-star-for]")!, b = e.getBoundingClientRect(); return { role: e.getAttribute("role"), tab: (e as HTMLElement).tabIndex, hidden: !!e.closest('[aria-hidden="true"]'), x: b.x + b.width / 2, y: b.y + b.height / 2 } })
  const p = await place()
  expect(p.role, "Safari sends its click at once").toBe("button")
  expect([p.tab, p.hidden], "no stop for the Tab key, and nothing a screen reader finds twice").toEqual([-1, true])
  await page.touchscreen.tap(p.x, p.y); await j.advance(300)
  await expect(page.locator("[data-list-picker]"), "its menu is open").toHaveCount(1)
  expect(await page.evaluate(() => !!document.activeElement?.closest(".ng-reader")), "the press has not left the keyboard in the column").toBe(false)
})

// (the camera flies while a finger lies on the map, and the star with it: only the star that was pressed is clicked, or one tap opens the place and the star's menu)
test("a star that comes under a finger which pressed a place is not pressed too", async ({ page }) => {
  await ready(page, "/Positions/Mount"); const p = await ground(page, true), c = await page.context().newCDPSession(page)
  await page.evaluate(() => { (window as W).__stars = 0; addEventListener("click", (e) => { if ((e.target as Element).closest?.("[data-seat-star]")) (window as W).__stars++ }, true) })
  await touch(c, "touchStart", [p.x, p.y])
  expect(await page.evaluate((p) => {
    const star = document.querySelector(".ng-seat-star") as HTMLElement, b = star.getBoundingClientRect()
    star.style.transform = `translate(${p.x - b.width / 2}px,${p.y - b.height / 2}px)`; (window as W).__neural._reader.stars()
    return document.elementFromPoint(p.x, p.y)!.matches("[data-star-for]")
  }, p), "premise: the star lies under the finger now").toBe(true)
  await touch(c, "touchEnd")
  await expect.poll(() => page.evaluate(() => location.pathname), "the place is opened").not.toBe("/Positions/Mount")
  expect(await page.evaluate(() => (window as W).__stars), "the star has not been clicked").toBe(0)
})

// (a roll that starts, or a drawer that opens, takes the stars off the page, also from under a finger: a menu would hang on nothing)
test("a star taken off the page while the finger lies on it is not pressed", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount"), c = await page.context().newCDPSession(page)
  const p = await page.evaluate(() => {
    const a = (window as W).__neural, r = document.querySelector(".ng-reader")!.getBoundingClientRect()
    return [...document.querySelectorAll(".ng-seat-star")].map((e) => e.getBoundingClientRect()).map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }))
      .find((p) => p.y > r.top && p.y < r.bottom && document.elementFromPoint(p.x, p.y)?.matches("[data-star-for]")) || null
  })
  expect(p, "premise: a star stands between the cards").not.toBeNull()
  await touch(c, "touchStart", [p!.x, p!.y])
  expect(await page.evaluate(() => { (window as W).__neural._syncSeatStars([]); return document.querySelectorAll(".ng-seat-star").length }), "premise: the star is gone").toBe(0)
  await page.evaluate(() => { (window as W).__menus = 0; new MutationObserver(() => { (window as W).__menus += document.querySelectorAll("[data-list-picker]").length }).observe(document, { childList: true, subtree: true }); (window as W).__clicks = 0; addEventListener("click", () => { (window as W).__clicks++ }, true) })
  await touch(c, "touchEnd")
  await expect.poll(() => page.evaluate(() => (window as W).__clicks), "premise: the lift is a click").toBeGreaterThan(0)
  await j.advance(400)
  expect(await page.evaluate(() => (window as W).__menus), "no menu came for a star that is gone").toBe(0)
})

test("the wheel over the map between the cards is the map's (a tablet with a trackpad)", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount"), p = await ground(page), was = await cam(page)
  await page.mouse.move(p.x, p.y); await page.mouse.wheel(0, 240); await j.advance(300)
  await expect.poll(async () => (await cam(page)).vw / was.vw, "the map is pulled smaller").toBeGreaterThan(1.2)
  expect((await cam(page)).top, "the article has not moved").toBe(was.top)
})

// (the map draws only when something changes: a column that takes the finger, or moves, after its last frame cannot wait for another)
test("the star has its place as soon as the column takes the finger, and where the column goes", async ({ page }) => {
  await ready(page, "/Positions/Mount")
  const off = () => page.evaluate(() => {
    const s = document.querySelector(".ng-seat-star")!.getBoundingClientRect(), p = document.querySelector("[data-star-for]")?.getBoundingClientRect()
    return p ? [p.left - s.left, p.top - s.top, p.width - s.width, p.height - s.height].map((v) => Math.abs(Math.round(v))) : "no place"
  })
  expect(await off(), "premise: at rest it lies over its star").toEqual([0, 0, 0, 0])
  await page.evaluate(() => { const r = (window as W).__neural._reader; r.root.removeAttribute("data-takes-touch"); r.stars(); r.layoutNow() })
  expect(await off(), "the column has just taken the finger").toEqual([0, 0, 0, 0])
  // the column begins under the logo
  const [was, now] = await page.evaluate(() => { const r = (window as W).__neural._reader, a = (window as W).__neural, top = () => Math.round(r.root.getBoundingClientRect().top), was = top(), logo = a.wrapRef.current.querySelector(".ng-logo") as HTMLElement; logo.style.translate = "0 20px"; r.layoutNow(); return [was, top()] })
  expect(now - was, "premise: the column went down").toBeGreaterThan(5)
  expect(await off(), "the column has gone down, the star has not").toEqual([0, 0, 0, 0])
})

test.describe("on a wide touch screen, with the index beside the column", () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false })
  // (a tablet with a trackpad: the pair under the pointer carries a star too, and it must not go when the pointer comes to it)
  test("a mouse goes from a pair to its star, and the star stays and opens its menu", async ({ page }) => {
    const j = await ready(page, "/Positions/Mount"); await j.advance(4000); await j.readerLayoutSettled()
    const orbs = await page.evaluate(() => {
      const a = (window as W).__neural, box = a.canvas.getBoundingClientRect(), s = a.W / a.cam.vw, seat = a.nodes[a.focusIdx], out: { idx: number; x: number; y: number }[] = []
      for (const n of a.nodes) {
        if (n.pi < 0 || n.idx === seat.idx || n.idx === seat.pi || n.rep === false || !a.rsAllows(n)) continue
        const x = box.left + a.W / 2 + (n.x - a.cam.cx) * s, y = box.top + a.H / 2 + (a._LY(n) - a.cam.cy) * s
        if (x > 60 && y > 100 && x < innerWidth - 300 && y < innerHeight - 60 && a._onMap(document.elementFromPoint(x, y)) && a._pickAt(x, y)[0] === n.idx) out.push({ idx: n.idx, x, y })
      }
      return out.slice(0, 8)
    })
    let at: { x: number; y: number } | null = null, idx = -1
    for (const o of orbs) {
      await page.mouse.move(o.x, o.y)
      for (let t = 0; t < 400 && !at; t += 50) { await j.advance(50); at = await page.evaluate((i) => { const b = document.querySelector(`[data-star-for="${i}"]`)?.getBoundingClientRect(); return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null }, o.idx) }
      if (at) { idx = o.idx; break }
    }
    expect(at, `premise: one of ${orbs.length} pairs shows its star, over the column's ground`).not.toBeNull()
    await page.mouse.move(at!.x, at!.y); await j.advance(300)
    await expect(page.locator(`.ng-seat-star[data-seat-star="${idx}"]`), "its star is still there under the mouse").toHaveCount(1)
    await page.mouse.down(); await page.mouse.up(); await j.advance(100)
    await expect(page.locator("[data-list-picker]"), "its menu is open").toHaveCount(1)
  })
  // (a press on an entry takes the index away with the page, and for 0.6 s the map where it stood takes no press, `_mapWaits`: so no star there may)
  test("the second tap of two on an entry does not reach a star that stands where the index stood", async ({ page }) => {
    const j = await ready(page, "/Positions/Mount"), c = await page.context().newCDPSession(page)
    const p = await page.locator('[data-toc-type="card"] a').evaluate((e) => { const b = e.getBoundingClientRect(); return { x: b.left + 30, y: b.top + b.height / 2 } })
    // each tap with the time it says it came: a slow machine cannot stretch the time between two
    const tap = async (at: number) => {
      await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [p], timestamp: at / 1000 })
      await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: at / 1000 + 0.03 }); await j.readerLayoutSettled()   // (no frame of the map between two taps: the next one takes the star away)
    }
    const starHere = () => page.evaluate((p) => {
      const star = document.querySelector(".ng-seat-star") as HTMLElement, b = star.getBoundingClientRect(), r = (window as W).__neural._reader
      star.style.transform = `translate(${p.x - b.width / 2}px,${p.y - b.height / 2}px)`; r.stars()
      return document.elementFromPoint(p.x, p.y)!.getAttribute("data-star-for") === star.getAttribute("data-seat-star")
    }, p)
    const menus = () => page.locator("[data-list-picker]").count(), t0 = Date.now()
    await tap(t0)
    expect(await starHere(), "premise: the index has gone, and a star stands under the finger").toBe(true)
    await tap(t0 + 300)
    expect([await menus(), await page.evaluate(() => location.pathname)], "300 ms after the first the second did nothing").toEqual([0, "/Positions/Mount"])
    expect(await starHere(), "premise: the star stands there still").toBe(true)
    await tap(t0 + 900)
    expect(await menus(), "900 ms after it the star takes its tap, as ever").toBe(1)
  })
})

/** A FINGER IS WIDE, AND A FEW PIXELS BESIDE A SMALL CONTROL THE BROWSER GIVES IT TO THE CONTROL. It does so only while what was really hit is no
 * press target of its own: over the canvas it always did, and the column's ground must be as the canvas is. (Where it was not, a finger beside the
 * star or Search pressed the bare map: the page closed, and a roll under way was over.) Every side of every control that does not lie in the column
 * and has bare map beside it, the finger 6 px off, 14 px wide each way: whose the browser says it is, with the column there and with it out of the
 * way (as before v1.436.11: `pointer-events: none`, so the canvas is met). The second is what the first is held to, not "always the control": between
 * two controls the nearer one has it, and to the right of the moves' ✕ the map has it either way. */
const beside = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, root = document.querySelector(".ng-reader")!, w = window as W
  const map = (x: number, y: number) => x > 1 && y > 1 && x < innerWidth - 1 && y < innerHeight - 1 && a._onMap(document.elementFromPoint(x, y))   // (bare, or a ball: a place stands among its moves since v1.439.0)
  const nameOf = (e: Element) => e.matches(".ng-seat-star") ? "the star" : e.matches(".ng-search") ? "Search" : (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 30)
  const ours = [...document.querySelectorAll<HTMLElement>("button,a,input,[role=button]")].filter((e) => !root.contains(e)), out: { at: string; name: string; x: number; y: number }[] = []
  addEventListener("pointerdown", (e) => {   // (whose it is, and nobody hears it: the page stays as it is for the next)
    const t = e.target as Element, star = t.getAttribute("data-star-for"), own = star ? document.querySelector(`.ng-seat-star[data-seat-star="${star}"]`) : t.closest("button,a,input,[role=button]")
    w.__whose = a._onMap(t) ? "the map" : own ? nameOf(own) : t.tagName; e.stopImmediatePropagation()
  }, true)
  for (const k of ["pointerup", "click", "touchstart", "touchend"]) addEventListener(k, (e) => { e.stopImmediatePropagation(); if (k === "click") e.preventDefault() }, true)
  for (const e of ours) {
    const b = e.getBoundingClientRect(), cx = (b.left + b.right) / 2, cy = (b.top + b.bottom) / 2, name = nameOf(e)
    if (b.width < 4 || b.height < 4 || !document.elementsFromPoint(cx, cy).includes(e)) continue
    for (const [side, x, y] of [["left of", b.left - 6, cy], ["right of", b.right + 6, cy], ["above", cx, b.top - 6], ["below", cx, b.bottom + 6]] as const) if (map(x, y)) out.push({ at: side + " " + name, name, x, y })
  }
  return out
})
for (const [w, h, has] of [[390, 631, ["the star"]], [390, 691, ["the star", "Search"]], [844, 390, ["the star", "Search"]], [768, 1024, ["the star", "Search"]]] as const) test.describe(`a finger a few pixels beside a control over the map, ${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h } })
  test("is whose it was with no column there: the control's", async ({ page }) => {
    await ready(page, "/Positions/Mount")
    const all = await beside(page), c = await page.context().newCDPSession(page)
    const whose = async () => {
      const said: string[] = []
      for (const s of all) {
        await page.evaluate(() => { (window as W).__whose = null })
        await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s.x, y: s.y, id: 1, radiusX: 14, radiusY: 14, force: 1 }] })
        await touch(c, "touchEnd")
        said.push(`${s.at}: ${await page.evaluate(() => (window as W).__whose)}`)
      }
      return said
    }
    const now = await whose()
    expect(await page.evaluate(() => document.querySelector(".ng-reader")!.toggleAttribute("data-takes-touch")), "premise: the column took the finger, and now is out of the way").toBe(false)
    const before = await whose()
    for (const n of has) expect(before.filter((s) => s.endsWith(": " + n)).length, `premise: with no column there a finger beside ${n} is its own`).toBeGreaterThan(0)
    expect(now, `whose the ${all.length} fingers are`).toEqual(before)
  })
})

for (const [what, sel, w, h] of [["the star", ".ng-seat-star", 390, 691], ["Search", ".ng-search", 768, 1024]] as const) test.describe(`with a roll under way, ${w}x${h}`, () => {
  test.use({ viewport: { width: w, height: h } })
  for (const side of ["right of", "below"] as const) test(`a finger 6 px ${side} ${what} opens it, and the roll goes on`, async ({ page }) => {
    const j = journey(page), c = await page.context().newCDPSession(page)
    await j.boot("/"); await j.land("Mount Top"); await j.readerLayoutSettled(); await j.advance(100)
    const state = () => page.evaluate(() => { const a = (window as W).__neural; return { played: !!a._played, roam: !!a._roam, path: location.pathname, hand: a._optList?.length > 0 } })
    const was = await state(); expect([was.played, was.hand], "premise: a roll is under way, its moves dealt").toEqual([true, true])
    await expect(page.locator(sel), `premise: ${what} is there`).toHaveCount(1)
    const p = await page.evaluate(([sel, below]) => {
      const a = (window as W).__neural, b = document.querySelector(sel as string)!.getBoundingClientRect(), x = below ? (b.left + b.right) / 2 : b.right + 6, y = below ? b.bottom + 6 : (b.top + b.bottom) / 2
      return { x, y, map: a._onMap(document.elementFromPoint(x, y)) }
    }, [sel, side === "below"] as const)
    expect(p.map, "premise: the finger's own point is the map's").toBe(true)
    await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y, id: 1, radiusX: 14, radiusY: 14, force: 1 }] })
    await touch(c, "touchEnd"); await j.advance(600)
    expect(await state(), "the roll goes on where it was").toEqual(was)
    if (what === "Search") await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), "Search is open").toBe(true)
    else await expect(page.locator("[data-list-picker]"), "the star's menu is open").toHaveCount(1)
  })
})

test.describe("on a tablet", () => {
  test.use({ viewport: { width: 768, height: 1024 } })
  test("far down the article the margins beside it are still the map", async ({ page }) => {
    const j = await ready(page, "/Positions/Mount")
    await page.evaluate(() => { document.querySelector(".ng-reader")!.scrollTop = 1500 }); await j.scrollSettled(".ng-reader")
    const p = await ground(page), c = await page.context().newCDPSession(page), was = await cam(page)
    expect(was.top, "premise: the column's first window is far above").toBeGreaterThan(1200)
    await touch(c, "touchStart", [p.x, p.y])
    for (let i = 1; i <= 6; i++) await touch(c, "touchMove", [p.x, p.y + 10 * i])
    await touch(c, "touchEnd")
    const is = await cam(page)
    expect([is.top, Math.round((was.cy - is.cy) * was.scale)], "the article stays, the map went with the finger").toEqual([was.top, 60])
  })
})

test("a finger on the text scrolls the article from there, again and again", async ({ page }) => {
  const j = await ready(page, "/Positions/Mount")
  await j.toArticle({ touch: true })
  const c = await page.context().newCDPSession(page), top = () => page.evaluate(() => document.querySelector(".ng-reader")!.scrollTop)
  for (let n = 1; n <= 3; n++) {
    const was = await top()
    await touch(c, "touchStart", [160, 520])
    for (let i = 1; i <= 8; i++) await touch(c, "touchMove", [160, 520 - 30 * i])
    await touch(c, "touchEnd")
    await expect.poll(async () => (await top()) - was, { message: `swipe ${n} moved the article` }).toBeGreaterThan(150)
    await j.scrollSettled(".ng-reader")
  }
})
