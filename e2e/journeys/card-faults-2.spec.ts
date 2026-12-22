import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * FIVE MORE FAULTS OF THE ROLL AND THE PRACTICE CARD, found by pressing today's app (v1.416.3)
 *
 * G0. A press a moment too early never ends the roll. For up to 800 ms after a landing the new hand is held hidden while the
 *     article is laid out (`data-reader-pending`, app.src.jsx `_readerHold`). Hidden, it takes no press: the press went to the
 *     map behind it, where one press closes the page and files the roll. While the hand is held a press on the map or on a place
 *     does nothing, judged at both ends of the press (`_mapWaits`). A drag pans, a pinch zooms, Esc closes, as ever.
 * G2. A second click on "Answer for Points" never loses the question. The button stands right of the open card at a computer's
 *     size, so the second click of a double click met the bare map, which closes the page. For as long as the answers are guarded
 *     after the take-up (`_landTapGuard`, 500 ms) a press on the map or on a place does nothing: the same `_mapWaits`.
 * G3 is in card-faults.spec.ts, beside the players it needs.
 * G4. The change that pops off a card's number is drawn over its own card. It hung left of the number, and the number stands at the
 *     card's left edge, so it lay over the card before, or was cut by the screen's edge. It rises from just above the number now.
 *
 * THE HOLD IS MADE LONG BY THE TEST, never by a wait: every article asked for after the first landing is kept back, and the clock
 * the hold counts with (`performance.now`) stands still from the moment the hand is held (`letGo` starts it again).
 */

type W = any
const SIZES = [
  { name: "1440x900, mouse", width: 1440, height: 900, touch: false },
  { name: "390x631, touch", width: 390, height: 631, touch: true },
] as const
type At = { x: number; y: number }

const now = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, row = a.optionsRef.current as HTMLElement, cards = [...row.querySelectorAll("[data-tech]")] as HTMLElement[]
  return { held: row.hasAttribute("data-reader-pending"), cards: cards.length, shown: cards.filter((c) => getComputedStyle(c).visibility === "visible" && c.getClientRects().length > 0).length,
    roam: !!a._roam, address: location.pathname, stands: a.nodes[a.currentPos]?.id ?? null, states: (a.rollLog || []).length as number, played: !!a._played }
})
/** the press's two halves, by a real mouse or a real finger */
async function hand(page: Page, touch: boolean) {
  const cdp = touch ? await page.context().newCDPSession(page) : null
  return {
    down: async (at: At) => { if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] }); else { await page.mouse.move(at.x, at.y); await page.mouse.down() } },
    move: async (at: At) => { if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [at] }); else await page.mouse.move(at.x, at.y) },
    up: async () => { if (cdp) await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); else await page.mouse.up() },
    pinch: async (a: At, b: At, to: [At, At]) => {
      const s = cdp || await page.context().newCDPSession(page), P = (p: At, id: number) => ({ ...p, id })
      await s.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [P(a, 1), P(b, 2)] })
      await s.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [P(to[0], 1), P(to[1], 2)] })
      await s.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
    },
  }
}
/** the centre of the first card's box, and whether a press there reaches the map (the hand hidden) or the card */
const firstCard = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, c = a.optionsRef.current.querySelector("[data-tech]") as HTMLElement, t = c.querySelector(".ng-choice-title-button") || c, r = t.getBoundingClientRect()
  const at = { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }, e = document.elementFromPoint(at.x, at.y)
  return { ...at, map: e === a.canvas, card: !!e && c.contains(e), tech: c.getAttribute("data-tech") }
})
/** a point of the bare map, 14 px clear of every node and of every control */
const bare = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, was = a._hover, ring = [[0, 0], [14, 0], [-14, 0], [0, 14], [0, -14]]
  try {
    for (let y = 46; y < innerHeight - 30; y += 13) for (let x = innerWidth - 24; x >= 20; x -= 13)
      if (ring.every(([dx, dy]) => { a._hover = null; a._updateHover({ type: "pointerup", clientX: x + dx, clientY: y + dy }); return document.elementFromPoint(x + dx, y + dy) === a.canvas && (!a._hover || a._hover.idx < 0) })) return { x, y }
    return null
  } finally { a._hover = was }
})
/** a point of the map where a press picks a place */
const placeOn = (page: Page, other = false) => page.evaluate((other) => {
  const a = (window as W).__neural, r = a.canvas.getBoundingClientRect(), k = a.W / a.cam.vw, ly = a._LY || ((n: W) => n.y), was = a._hover
  try {
    for (const n of a.nodes) {
      const x = r.left + (n.x - a.cam.cx) * k + a.W / 2, y = r.top + (ly(n) - a.cam.cy) * k + a.H / 2
      if (x < 14 || y < 46 || x > innerWidth - 14 || y > innerHeight - 14 || document.elementFromPoint(x, y) !== a.canvas) continue
      a._hover = null; a._updateHover({ type: "pointerup", clientX: x, clientY: y })
      const i = a._hover ? a._hover.idx : -1
      if (i >= 0 && !(other && (i === a.currentPos || i === a.nodes[a.currentPos]?.pi))) return { x, y }   // `other`: not the place stood on, nor its other half
    }
    return null
  } finally { a._hover = was }
}, other)
/** from here on every article is kept back, and the hold's clock stops when a hand is held; the returned call lets both go */
async function holdNext(page: Page) {
  let free!: () => void
  const gate = new Promise<void>((r) => { free = r })
  await page.route((u) => /^\/(Positions|Transitions|Submissions)\/.+\/(Top|Bottom|Attacker|Defender)$/.test(u.pathname), async (route) => {
    if (route.request().resourceType() === "fetch") await gate
    await route.continue().catch(() => {})
  })
  await page.evaluate(() => {
    const w = window as W, row = w.__neural.optionsRef.current as HTMLElement, real = performance.now.bind(performance)
    let at: number | null = null, skip = 0
    performance.now = () => (at == null ? real() - skip : at)
    const mo = new MutationObserver(() => { if (at == null && row.hasAttribute("data-reader-pending")) at = real() - skip })
    mo.observe(row, { attributes: true, attributeFilter: ["data-reader-pending"] })
    w.__letGo = () => { mo.disconnect(); if (at != null) { skip = real() - at; at = null } }
  })
  return async () => { free(); await page.evaluate(() => (window as W).__letGo()) }
}
/** pumped until the hand is held (true) or shown (false), with cards in it. The steps toward a held hand are long (a loaded machine
 *  spent 20 s of its own on 3 s of the game's at 50 ms each): none can step over the hold, whose clock stands once it begins */
async function until(page: Page, j: W, held: boolean, what: string) {
  await expect.poll(async () => { await j.advance(held ? 300 : 16); const s = await now(page); return s.cards > 0 && s.held === held && (held || s.shown > 0) }, { message: what, timeout: 45_000, intervals: [20] }).toBe(true)
}
/** a roll under way at Mount, a transition onto a position played, and the next hand dealt and held; `during` runs while the move is in flight */
async function heldAfterMove(page: Page, during?: () => Promise<void>) {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown"); await j.readerLayoutSettled()
  const letGo = await holdNext(page), was = await now(page)
  await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
  const move = await page.evaluate(() => { const a = (window as W).__neural
    const lands = (o: W) => { try { return a._tableLanding(a._actOf(o), a.playerRole, o.idx, a.currentPos) } catch { return -1 } }
    return (a._optList || []).filter((o: W) => a.nodes[o.idx].ty === "transitions" && lands(o) !== a.currentPos && a.nodes[lands(o)]?.ty === "positions").map((o: W) => a.nodes[o.idx].t as string).sort()[0] })
  expect(move, "premise: a transition onto another position is dealt").toBeTruthy()
  await j.pick(move)
  if (during) await during()
  await until(page, j, true, "premise: the next hand is dealt, and held")
  const s = await now(page)
  expect([s.stands !== was.stands, s.roam, s.played, s.shown], "premise: a new place, the roll under way, no card on the screen").toEqual([true, false, true, 0])
  return { j, letGo, s }
}
/** the roll goes on: the same place and address, and the hand arrives */
async function goesOn(page: Page, j: W, was: Awaited<ReturnType<typeof now>>, letGo: () => Promise<void>, what: string) {
  await j.advance(300)
  const s = await now(page)
  expect([s.roam, s.address, s.stands, s.states, s.cards], `${what}: the roll is still on, at its place and address`).toEqual([false, was.address, was.stands, was.states, was.cards])
  await letGo(); await until(page, j, false, `${what}: the hand arrives`)
  expect([(await now(page)).roam, (await now(page)).address], `${what}: and the roll with it`).toEqual([false, was.address])
}

for (const size of SIZES) test.describe(`G0, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch })

  test("a press on the first card's place while the hand is held: the roll goes on, and after the hold the same press plays the card", async ({ page }) => {
    const { j, letGo, s } = await heldAfterMove(page), h = await hand(page, size.touch), at = await firstCard(page)
    expect(at.map, "premise: the press reaches the map behind the hidden card").toBe(true)
    await h.down(at); await h.up()
    await goesOn(page, j, s, letGo, "a press while held")
    await j.readerLayoutSettled()
    const card = await firstCard(page)
    expect(card.card, "premise: the card is under the press now").toBe(true)
    const beats = await page.evaluate(() => (window as W).__neural.beats.length)
    await h.down(card); await h.up(); await j.advance(300)
    expect(await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats), "control: after the hold the same press plays the card").toBe(1)
  })

  test("a press begun while the hand is held and ended after it does nothing either; the next press on the bare map closes the page, as ever", async ({ page }) => {
    const { j, letGo, s } = await heldAfterMove(page), h = await hand(page, size.touch), at = await firstCard(page)
    expect(at.map, "premise: the press reaches the map behind the hidden card").toBe(true)
    await h.down(at)
    await letGo(); await until(page, j, false, "premise: the hand arrives under the press")
    const beats = await page.evaluate(() => (window as W).__neural.beats.length)
    await h.up(); await j.advance(300)
    const e = await now(page)
    expect([e.roam, e.address, e.stands], "the roll is still on, at its place and address").toEqual([false, s.address, s.stands])
    // a finger's lift makes the browser click whatever is under it NOW: the card nobody could see when it went down
    expect([e.cards, await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats)], "and no card was played by it").toEqual([s.cards, 0])
    const b = await bare(page); expect(b, "premise: a bare point of the map").not.toBeNull()
    await h.down(b!); await h.up(); await j.advance(300)
    const c = await now(page)
    expect([c.roam, c.address, c.cards], "control: a press on the bare map after the hold closes the page").toEqual([true, "/", 0])
  })

  test("a press begun before the hand is dealt and ended while it is held does nothing", async ({ page }) => {
    const h = await hand(page, size.touch)
    let at: At | null = null
    const { j, letGo, s } = await heldAfterMove(page, async () => { at = await bare(page); expect(at, "premise: a bare point of the map").not.toBeNull(); await h.down(at!) })
    await h.up()
    await goesOn(page, j, s, letGo, "a press that ends while held")
  })

  test("while the hand is held a drag still pans and a pinch still zooms, and neither ends the roll", async ({ page }) => {
    const { j, letGo, s } = await heldAfterMove(page), h = await hand(page, size.touch), at = await firstCard(page)
    const cam = () => page.evaluate(() => { const c = (window as W).__neural.cam; return { cx: c.cx, vw: c.vw } })
    const c0 = await cam()
    await h.down(at); await h.move({ x: at.x - 40, y: at.y }); await h.move({ x: at.x - 80, y: at.y }); await h.up()
    const c1 = await cam()
    expect(c1.cx, "the drag moved the map").toBeGreaterThan(c0.cx + c0.vw * 0.03)
    if (size.touch) {
      const y = at.y
      await h.pinch({ x: 150, y }, { x: 230, y }, [{ x: 90, y }, { x: 290, y }])
      expect((await cam()).vw, "the pinch zoomed the map").toBeLessThan(c1.vw * 0.8)
    }
    await goesOn(page, j, s, letGo, "a drag while held")
    // the click refused after a held press is a pointer's: a key's plays the card
    const beats = await page.evaluate(() => { const a = (window as W).__neural; a.optionsRef.current.querySelector("button.ng-choice-execute").focus({ preventScroll: true }); return document.activeElement?.matches("button.ng-choice-execute") ? a.beats.length as number : -1 })
    expect(beats, "premise: a card has the keyboard").toBeGreaterThan(-1)
    await page.keyboard.press("Enter"); await j.advance(300)
    expect(await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats), "Enter on a card then plays it").toBe(1)
  })

  test("browsing: a place pressed while another place's hand is held opens nothing; after the hold it opens", async ({ page }) => {
    const j = journey(page), h = await hand(page, size.touch)
    await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the first hand is shown")
    await page.keyboard.press("Escape"); await j.advance(3000)
    const letGo = await holdNext(page), first = await placeOn(page)
    expect(first, "premise: a place on the map").not.toBeNull()
    await h.down(first!); await h.up()
    await until(page, j, true, "premise: the place is staged, its hand held")
    const s = await now(page), other = await placeOn(page, true)
    expect([s.roam, s.played], "premise: a place being read, no move played").toEqual([false, false])
    expect(other, "premise: another place on the map").not.toBeNull()
    await h.down(other!); await h.up(); await j.advance(300)
    const e = await now(page)
    expect([e.address, e.stands], "the place pressed while the hand was held did not open").toEqual([s.address, s.stands])
    await letGo(); await until(page, j, false, "the hand arrives"); await j.advance(1500)
    const again = await placeOn(page, true); expect(again, "premise: another place, after the hold").not.toBeNull()
    await h.down(again!); await h.up(); await j.advance(300)
    expect((await now(page)).address, "control: after the hold a press on another place opens it").not.toBe(s.address)
  })

  // at a computer's size: on a phone a Principle's page leaves no place on the map to press
  if (!size.touch) test("a Principle opened while the hand is held: its layout never lifts the hold's mark, and the map takes a press all the same", async ({ page }) => {
    const { j, letGo } = await heldAfterMove(page), h = await hand(page, size.touch)
    const ref = await page.evaluate(() => { const a = (window as W).__neural; a._readArticle("/Principles/Alignment", true, true); return a.optionsRef.current.hasAttribute("data-reader-pending") })
    expect(ref, "premise: the hold's mark was on the hand").toBe(true)
    await letGo()
    await expect.poll(async () => { await j.advance(50); return page.evaluate(() => { const a = (window as W).__neural; return [a._reader?.path, a._reader?.root.dataset.readerReady, a._roam] }) }, { message: "premise: the Principle is open, no roll", timeout: 15_000 }).toEqual(["/Principles/Alignment", "true", true])
    await page.evaluate(() => (window as W).__neural._reader.layoutNow())   // the layout the hold's own timer asks for
    const left = await page.evaluate(() => { const r = (window as W).__neural.optionsRef.current; return [r.hasAttribute("data-reader-pending"), r.querySelectorAll("[data-tech]").length] })
    expect(left, "premise: the mark is still on the row, with no card in it").toEqual([true, 0])
    // the whole map, at rest: the page's own framing leaves no place in the part of the map it does not cover
    await page.evaluate(() => (window as W).__neural._pullBack()); await j.advance(4000)
    const node = await placeOn(page); expect(node, "premise: a place on the map").not.toBeNull()
    await h.down(node!); await h.up(); await j.advance(300)
    expect((await now(page)).address, "a press on a place opens it").toMatch(/^\/(Positions|Transitions|Submissions)\//)
  })

  test("Esc while the hand is held still closes the page, and the map then takes a press at once", async ({ page }) => {
    const { j } = await heldAfterMove(page), h = await hand(page, size.touch)
    await page.keyboard.press("Escape"); await j.advance(1500)
    const s = await now(page)
    expect([s.roam, s.address, s.cards], "Esc closes the page").toEqual([true, "/", 0])
    // the article is still kept back and the hold's clock still stands: nothing but the hand's own going can free the map
    const node = await placeOn(page)
    expect(node, "premise: a place on the map").not.toBeNull()
    await h.down(node!); await h.up(); await j.advance(300)
    const t = await now(page)
    expect([t.roam, t.address !== "/"], "a press on a place opens it").toEqual([false, true])
  })
})

test.describe("G2, 1440x900, mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  const question = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, el = a._landEl
    return { open: !!el && el.isConnected && !el.hasAttribute("data-land-ask") && getComputedStyle(el).visibility === "visible" && el.getClientRects().length > 0, hidden: a._landHidden(true), roam: !!a._roam, address: location.pathname, stands: a.nodes[a.currentPos]?.id ?? null } })
  /** a fresh guest's landing, its question asking; the page's clock stands still from here, moved by `to(ms)` */
  async function asking(page: Page) {
    const j = journey(page)
    await j.boot("/"); await j.land("Mount Top"); await until(page, j, false, "premise: the hand is shown"); await j.readerLayoutSettled()
    const go = await page.evaluate(() => { const b = document.querySelector("[data-land-ask-go]") as HTMLElement, r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, hit: b.contains(document.elementFromPoint(x, y)) } })
    expect(go.hit, "premise: Answer for Points is under the press").toBe(true)
    await page.evaluate(() => { const t = performance.now(); let d = 0; performance.now = () => t + d; (window as W).__to = (ms: number) => { d = ms } })
    return { j, go, to: (ms: number) => page.evaluate((ms) => (window as W).__to(ms), ms) }
  }
  const onMap = (page: Page, at: At) => page.evaluate((at) => document.elementFromPoint(at.x, at.y) === (window as W).__neural.canvas, at)

  test("a double click on Answer for Points, 120 ms apart: the question is open, and nothing of the map opened", async ({ page }) => {
    const { j, go, to } = await asking(page), was = await question(page)
    await page.mouse.click(go.x, go.y)
    expect(await question(page), "premise: the first click opened the question").toMatchObject({ open: true })
    await expect.poll(() => onMap(page, go), { message: "premise: the map is under the second click" }).toBe(true)   // (the clock stands: the guard cannot run out here)
    await to(120)
    await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 }); await j.advance(300)
    expect(await question(page), "the question is still open, the page and the address as they were").toEqual({ open: true, hidden: false, roam: false, address: was.address, stands: was.stands })
    await to(501); const b = await bare(page); expect(b, "premise: a bare point of the map").not.toBeNull()
    await page.mouse.click(b!.x, b!.y); await j.advance(300)
    expect(await question(page), "control: a click on the bare map after the guard closes the page, as today").toMatchObject({ open: false, roam: true, address: "/" })
  })

  test("only the map waits: a move pressed in the hand 120 ms after the take-up plays, as ever", async ({ page }) => {
    const { j, go, to } = await asking(page)
    await page.mouse.click(go.x, go.y); await to(120)
    const card = await firstCard(page), beats = await page.evaluate(() => (window as W).__neural.beats.length)
    expect(card.card, "premise: the card is under the press").toBe(true)
    await page.mouse.click(card.x, card.y); await j.advance(300)
    expect(await page.evaluate((n) => (window as W).__neural.beats.slice(n).filter((b: W) => b.beat === "commit").length, beats), "the move is played").toBe(1)
  })

  test("a press begun inside the guard and ended after it does nothing either", async ({ page }) => {
    const { j, go, to } = await asking(page), was = await question(page)
    await page.mouse.click(go.x, go.y)
    await expect.poll(() => onMap(page, go), { message: "premise: the map is under the second press" }).toBe(true)
    await to(450); await page.mouse.down(); await to(550); await page.mouse.up(); await j.advance(300)
    expect(await question(page), "the question is still open, the page and the address as they were").toEqual({ open: true, hidden: false, roam: false, address: was.address, stands: was.stands })
  })
})

for (const size of SIZES) test.describe(`G4, ${size.name}`, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch })

  /** every pop frozen as it mounts and seeked through its flight; `rests`: also where it stands with no animation at all */
  const watch = (page: Page) => page.evaluate(() => {
    const w = window as W, box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom } }
    w.__box = box; w.__pops = []
    new MutationObserver((rs) => { for (const r of rs) for (const n of Array.from(r.addedNodes)) {
      if (!(n instanceof HTMLElement) || !n.matches(".ng-hitpop")) continue
      const an = n.getAnimations(); an.forEach((x) => x.pause())
      const at = Array.from({ length: 23 }, (_, i) => { an.forEach((x) => { x.currentTime = Math.min(1099, i * 50) }); return box(n) })
      n.style.animation = "none"; at.push(box(n)); w.__pops.push({ text: n.textContent, moving: an.length, at }); n.remove()
    } }).observe(document.documentElement, { childList: true, subtree: true })
  })
  type B = { l: number; t: number; r: number; b: number }
  const within = (a: B, b: B) => a.l >= b.l - 0.5 && a.t >= b.t - 0.5 && a.r <= b.r + 0.5 && a.b <= b.b + 0.5
  const meet = (a: B, b: B) => a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5

  for (const n of [3, 6]) test(`a hand of ${n}: every card's pop stays inside its own card, on the screen, and off that card's number`, async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    const seat = await page.evaluate((n) => { const a = (window as W).__neural
      return a.nodes.filter((x: W, i: number) => x.ty === "positions" && / Top$/.test(x.t) && a.nodeForKey(x.t.replace(/ Top$/, "") + "|Top") === i && (a._dealtOrds(i, "top") || []).length === n).map((x: W) => x.t).sort()[0] }, n)
    expect(seat, `premise: a place that deals ${n}`).toBeTruthy()
    await j.land(seat); await until(page, j, false, "premise: the hand is shown"); await j.readerLayoutSettled()
    await watch(page)
    const cards = await page.evaluate(() => (window as W).__neural._optionCards.filter((o: W) => !o.opt.threat).length)
    expect(cards, "premise: the hand's own cards").toBe(n)
    for (let i = 0; i < n; i++) {
      await page.evaluate((i) => { const a = (window as W).__neural; a._trayStop?.(); a._optionCards.filter((o: W) => !o.opt.threat)[i].card.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" }) }, i)
      // the app's own hit, on this card, with the widest change and word it can print, and the usual one, up and down
      const got = await page.evaluate((i) => {
        const w = window as W, a = w.__neural, oc = a._optionCards.filter((o: W) => !o.opt.threat)[i], num = oc.card.querySelector(".ngodds"), was = num.textContent
        const card = w.__box(oc.card), number = w.__box(num); w.__pops.length = 0
        for (const [tone, from, to, word] of [["bad", "98", "10", "Submit"], ["good", "45", "49", oc.card.querySelector("[data-immediate-label]").textContent.replace(/\s*%$/, "")]]) {
          a._outcomeHit = { tone, t: performance.now(), hit: new Set() }
          a._cardHit(oc, num, from, to, word)
        }
        return new Promise<W>((done) => setTimeout(() => { num.textContent = was; done({ card, number, pops: w.__pops.slice(), text: oc.card.getAttribute("data-tech") }) }, 0))
      }, i)
      expect(got.pops.map((p: W) => p.moving), `premise: ${got.text}: two pops, each in motion`).toEqual([2, 2])
      expect(got.pops[0].text, "premise: the widest one").toBe("\u221288%submit")
      const screen = { l: 0, t: 0, r: size.width, b: size.height }
      for (const p of got.pops) {
        expect(p.at.filter((b: B) => !within(b, got.card)), `${got.text}: "${p.text}" stays inside its own card ${JSON.stringify(got.card)}`).toEqual([])
        expect(p.at.filter((b: B) => !within(b, screen)), `${got.text}: "${p.text}" is fully on the screen`).toEqual([])
        expect(p.at.filter((b: B) => meet(b, got.number)), `${got.text}: "${p.text}" does not cover the number ${JSON.stringify(got.number)}`).toEqual([])
      }
    }
  })
})
