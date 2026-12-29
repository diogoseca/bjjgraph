import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { handNumbersIn, handShown, journey } from "../dsl"

/**
 * THE OPPONENT'S THREATS DO NOT LOOK LIKE YOUR MOVES (v1.436.4). Where you had one move of your own ("Finish") the four cards of the opponent
 * beside it looked the same: the same ground, the same strong text, a blue lower edge like a second kind of yours. Held here, for a phone and
 * a computer, on the real card and from its own PIXELS (`look`), never from a style's name:
 *   BACK    a threat's card stands back: its texts are far weaker than your card's, its lower edge is red, and yours is as it was
 *   READ    and it can be read all the same: every text and number of it at 4.5 to 1 or better against its own ground
 *   CLEAR   under the pointer, a finger or the keyboard's focus that one card is as strong as yours, and only that one
 *   NOTHING a press on it plays nothing and costs nothing, wherever it lands
 *   ONE     one move of your own is headed "Your move" and nothing about sorting or Shown, nothing of it cut off; with moves put away the
 *           way to bring them back stays, and a second press on the same place does nothing more
 *   OUT     caught, the ways out are yours: they stand in front, and the finish you are in stands back
 * The rows that break each claim: `threat-*` and `one-move-*` in tests/artifacts/neural_app_mutants.mjs.
 */
type W = any
const ONE = "/Submissions/Kimura/from-Side-Control/Attacker", CAUGHT = "/Submissions/Triangle-Choke/from-Triangle-Control/Defender"
const OWN = '[data-choice-group="you"] .ng-choice-card', THREAT = '[data-choice-group="opponent"] .ng-choice-card'
const nth = (sel: string, i: number) => `${sel}:nth-child(${i + 1})`

/** The page of a place, its dossiers the site's own (the harness serves empty ones, and then no card has a film's button). */
async function at(page: Page, url: string, state?: Record<string, unknown>) {
  const j = journey(page)
  await j.boot(url, { ...(state ? { initialState: state } : {}), beforeNavigate: async (p) => {
    await p.route("**/static/neural/content/*.json", (r) => r.fulfill({ contentType: "application/json",
      body: readFileSync(resolve(__dirname, "../../source/public/static/neural/content", new URL(r.request().url()).pathname.split("/").pop()!), "utf8") }))
  } })
  await j.advance(4000)
  await handNumbersIn(page); await handShown(page, url); await j.landSettled()
  return j
}

/** A card as it is seen: each text's contrast with the ground under it, read off the card's own picture (three pixels to the CSS pixel, so a
 *  thin stroke has a middle), and the colour of its lower edge. */
async function look(page: Page, sel: string) {
  const at = await page.evaluate((sel) => {
    (window as W).__neural._trayStop?.()
    const c = document.querySelector(sel) as HTMLElement
    c.scrollIntoView({ inline: "center", block: "nearest" })
    const r = c.getBoundingClientRect(), texts: { t: string; x: number; y: number; w: number; h: number }[] = []
    const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT)
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const e = n.parentElement!, range = document.createRange(); range.selectNodeContents(n); const b = range.getBoundingClientRect()
      if (!n.textContent!.trim() || !b.width || getComputedStyle(e).visibility !== "visible") continue
      texts.push({ t: (e.closest("[data-choice-win],[data-threat-win]") ? "Win " : "") + n.textContent!.trim(), x: b.x - r.x, y: b.y - r.y, w: b.width, h: b.height })
    }
    return { box: { x: r.x, y: r.y, width: r.width, height: r.height }, texts, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }
  }, sel)
  expect(at.inside, `${sel}: the whole card is on the screen`).toBe(true)
  const png = (await page.screenshot({ clip: at.box, type: "png" })).toString("base64")
  return page.evaluate(async ([b64, texts, w]) => {
    const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode()
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height
    const ctx = cv.getContext("2d")!, k = img.width / (w as number); ctx.drawImage(img, 0, 0)
    const lum = (r: number, g: number, b: number) => [r, g, b].map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
    const read = (texts as W[]).map((q) => {
      const d = ctx.getImageData(Math.floor(q.x * k), Math.floor(q.y * k), Math.ceil(q.w * k), Math.ceil(q.h * k)).data, seen = new Map<number, number>()
      let best = 1
      for (let i = 0; i < d.length; i += 4) { const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; seen.set(c, (seen.get(c) || 0) + 1) }
      const ground = [...seen].sort((a, b) => b[1] - a[1])[0][0], G = lum(ground >> 16, (ground >> 8) & 255, ground & 255)
      for (const c of seen.keys()) { const L = lum(c >> 16, (c >> 8) & 255, c & 255); best = Math.max(best, (Math.max(L, G) + 0.05) / (Math.min(L, G) + 0.05)) }
      return { t: q.t as string, r: +best.toFixed(2) }
    })
    const e = ctx.getImageData(Math.round(cv.width / 2), cv.height - Math.round(2.2 * k), 1, 1).data
    return { texts: read, least: read.reduce((m, q) => (q.r < m.r ? q : m)), most: Math.max(...read.map((q) => q.r)), edge: [e[0], e[1], e[2]] }
  }, [png, at.texts, at.box.width] as const)
}
type Look = Awaited<ReturnType<typeof look>>
const red = ([r, g, b]: number[]) => r > g + 50 && r > b + 50

/** BACK and READ. A card of yours reads 13 to 1 at its title; a threat keeps less than half of it. */
function back(L: Look, what: string) {
  expect(L.texts.length, `${what}: premise: its texts were read`).toBeGreaterThanOrEqual(4)
  expect(L.most, `BACK: ${what}: its strongest text stands back`).toBeLessThan(6.5)
  expect(L.least.r, `READ: ${what}: its weakest text, "${L.least.t}"`).toBeGreaterThanOrEqual(4.5)
  expect(red(L.edge), `BACK: ${what}: its lower edge is red (${L.edge})`).toBe(true)
}
function front(L: Look, what: string) {
  expect(L.most, `${what}: at its full strength`).toBeGreaterThan(12)
}
function yours(L: Look, what: string) {
  front(L, `BACK: ${what}, yours,`)
  expect(L.edge, `BACK: ${what}: your lower edge is as it was`).toEqual([179, 198, 234])
}

/** all that a press could cost: the place, the roll, the hand, the question and its clock's penalty, what the player knows */
const costs = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  return { at: a.currentPos, role: a.playerRole, moves: a.moveCount, hand: a._choiceHandId, order: a._optionCards.map((c: W) => c.opt.idx).join(), playing: !!(a._execution || a.activeMove),
    asked: !!a._landPending, answered: !!a._landQ?.answered, penalty: a._qMod || 0, known: JSON.stringify([a.moves, a.srs, a.stage]), hidden: a._hideMoves(), page: location.pathname,
    beats: a.beats.filter((b: W) => /commit|declin|expir|answered|ignored/.test(b.beat)).length, film: !!a._filmTheater }
})
const line = (page: Page) => page.evaluate(() => {
  const t = document.querySelector('[data-choice-group="you"] > div') as HTMLElement
  const seen = [...t.childNodes].filter((n) => n.nodeType === 3 || getComputedStyle(n as Element).display !== "none") as (HTMLElement | Text)[]
  return { says: seen.map((n) => n.nodeType === 3 ? n.textContent : (n as HTMLElement).innerText).join(" ").replace(/\s+/g, " ").trim(),
    cut: [t, ...t.querySelectorAll<HTMLElement>("*")].some((e) => e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1) }
})

for (const size of [{ name: "phone", width: 390, height: 691, touch: true }, { name: "computer", width: 1166, height: 790, touch: false }]) test.describe(size.name, () => {
  test.use({ viewport: { width: size.width, height: size.height }, hasTouch: size.touch, isMobile: size.touch, deviceScaleFactor: 3 })
  const press = (page: Page, x: number, y: number) => size.touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
  const away = async (page: Page) => { if (!size.touch) await page.mouse.move(4, 4) }
  const middle = (page: Page, sel: string) => page.evaluate((s) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, sel)

  test("one move of yours and the opponent's beside it: theirs stand back and can be read, a press on one plays and costs nothing", async ({ page }) => {
    const j = await at(page, ONE), n = await page.locator(THREAT).count()
    expect([await page.locator(OWN).count(), n >= 3], "premise: one move of yours, three or more of theirs").toEqual([1, true])
    expect(await line(page), "ONE: the line above your one move").toEqual({ says: "Your move", cut: false })
    yours(await look(page, OWN), "Finish")
    for (let i = 0; i < n; i++) back(await look(page, nth(THREAT, i)), `threat ${i + 1}`)

    const one = nth(THREAT, 1), other = nth(THREAT, 0)
    await look(page, one); await j.handTakesPress()
    const before = await costs(page)
    // its name, its picture (the film's button stands in the corner) and its two numbers
    for (const part of [".ngchoice-title", "[data-choice-media]", ".ngodds", "[data-threat-win]"]) {
      const p = await middle(page, `${one} ${part}`)
      expect(await page.evaluate(([s, x, y]) => !!document.elementFromPoint(x as number, y as number)?.closest(s as string), [one, p.x, p.y] as const), `premise: ${part} of the threat is under the press`).toBe(true)
      await press(page, p.x, p.y)
      expect(await costs(page), `NOTHING: a press on a threat's ${part}`).toEqual(before)
    }
    front(await look(page, one), "CLEAR: the threat under the pointer")
    if (!size.touch) {
      back(await look(page, other), "its neighbour, no pointer on it")
      await away(page); back(await look(page, one), "the threat the pointer has left")
      // the keyboard: a threat's only stop is its film's button
      const k = await page.evaluate((s) => [...document.querySelectorAll(s)].findIndex((c) => c.querySelector("[data-choice-watch]")), THREAT)
      expect(k, "premise: a threat with a film").toBeGreaterThanOrEqual(0)
      await page.locator(`${nth(THREAT, k)} [data-choice-watch]`).focus()
      front(await look(page, nth(THREAT, k)), "CLEAR: the threat with the keyboard's focus")
    }
  })

  test("moves put away: the one move's line keeps the way to bring it back, and a second press there does nothing more", async ({ page }) => {
    const j = await at(page, ONE, { v: 2, settings: { hideMoves: true }, settingsAt: { hideMoves: 1 } })
    expect(await line(page), "ONE: with moves put away").toEqual({ says: "Your move · Hidden", cut: false })
    back(await look(page, nth(THREAT, 0)), "a threat face down")
    expect(await page.evaluate((s) => getComputedStyle(document.querySelector(s + " .ng-choice-back .ng-choice-shape")!).color, THREAT), "BACK: the shape on a card's back is as faint as it was").toBe("rgba(179, 198, 234, 0.3)")
    await look(page, OWN); await j.handTakesPress()
    const p = await middle(page, "[data-hide-switch]")
    await press(page, p.x, p.y)
    expect(await line(page), "ONE: brought back").toEqual({ says: "Your move", cut: false })
    const after = await costs(page)
    expect(after.hidden, "the moves are shown").toBe(false)
    await press(page, p.x, p.y)
    expect(await costs(page), "ONE: a second press on the same place").toEqual(after)
    await away(page); back(await look(page, nth(THREAT, 0)), "a threat face up again")
  })

  test("caught, with less motion: the ways out are yours and stand in front, the finish you are in stands back", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await at(page, CAUGHT)
    const n = await page.locator(OWN).count(), kinds = await page.locator(THREAT).evaluateAll((cs) => cs.map((c) => c.getAttribute("data-choice-action")))
    expect([n >= 2, kinds.includes("finish")], "premise: two ways out or more, and the finish among theirs").toEqual([true, true])
    expect((await line(page)).says, "ONE: more than one is headed as ever").toMatch(/^Your moves · Shown/)
    for (let i = 0; i < n; i++) yours(await look(page, nth(OWN, i)), `OUT: way out ${i + 1}`)
    for (let i = 0; i < kinds.length; i++) back(await look(page, nth(THREAT, i)), `OUT: ${kinds[i] === "finish" ? "the finish" : "their attack " + (i + 1)}`)
  })
})
