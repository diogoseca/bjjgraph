import { test, expect, type Page } from "@playwright/test"
import { createHash } from "node:crypto"
import { handNumbersIn, journey } from "../dsl"
import { pressStart } from "../front-page"

/**
 * THE HAND COMES SORTED, AND NO CARD EVER CHANGES ITS PLACE BY ITSELF.
 *
 * Until this change a solver worked the win chances out behind a hand that was already on the table: about two seconds later the
 * numbers landed and the hand sorted itself, under the player's finger. Now they are worked out before the hand is laid down
 * (neural/src/hand-odds.src.js, `_waitForOdds` in app.src.jsx).
 *
 * The first tests run the real page in REAL TIME: every frame from the first paint is logged in the page (`WATCH`), and the log is
 * read afterwards. The claims:
 *   STILL    the cards of a hand lie in one order on every frame that shows it, yours and the opponent's
 *   SORTED   ...and that order is by win chance, best first; the opponent's most dangerous first
 *   NUMBERS  every card shows its win chance on the first frame that shows the card
 *   LATE     the file comes after the hand: the hand lies as dealt with a dash, the numbers come onto the cards where they lie, and
 *            the player's own press sorts it
 *   WITHOUT  the file does not come: the same hand, and it stays so; the line says so and offers Retry
 *   ANSWER   an answer changes the numbers of the hand on the table, and moves no card
 *   GRAPH    the file is made for one graph file: on another there are no win chances, no Retry, and the game goes on
 *   ALONE    no solver, no worker and none of its tables are asked for by a roll
 * STILL holds on every machine; NUMBERS is asked of the plain runs only, where nothing is slowed or held back: a slowed machine may
 * run out of the landing's wait (`NG_ODDS_WAIT_MS`), and then LATE is the promise.
 *
 * WHAT THIS REPLACED. A hand that sorted itself needed two more things, and both are gone with it: for half a second after the sort it
 * took no press (v1.424.8, press-after-sort.spec.ts), and the cards slid to their new places (v1.425.2, sort-slide.spec.ts). STILL is
 * what holds now: a press plays the card it was aimed at because no card moves. Only the player's own press sorts a hand on the table.
 *
 * MUTANTS of the served bundle, each red at the claim named here (rows `hand-*` of tests/artifacts/neural_app_mutants.mjs): a hand laid down
 * as dealt (SORTED) · a hand that sorts itself when its numbers come (STILL, in LATE) or after an answer (ANSWER) · a landing that waits
 * for ever (the first hand) or not at all (LATE).
 */

type W = any
const SIZES = [{ name: "phone", width: 390, height: 631, touch: true }, { name: "computer", width: 1440, height: 900, touch: false }] as const
type Frame = { t: number; hand: string; own: string[]; wins: string[]; dealt: string[]; threats: string[]; risks: string[]; line: string; press: string }

/** Runs before any script of the page: what the hand on the table looks like, one entry for every frame on which that changed. */
const WATCH = () => {
  const w = window as W, L: Frame[] = (w.__hands = []), t0 = performance.now()
  let u = 0.58, was = ""   // (Headquarters, top: ten cards, not dealt in order. The start before it, 0.37, dealt only hands in order in v1.436.0)
  Math.random = () => (u = (u * 9301 + 0.49297) % 1)   // the same place and the same draws on every run
  const look = () => {
    const a = w.__neural, el = a?.optionsRef?.current as HTMLElement | undefined, cards = (g: string) => [...(el?.querySelectorAll(`[data-choice-group="${g}"] .ng-choice-card`) || [])] as HTMLElement[]
    const name = (c: HTMLElement) => (c.querySelector(".ngchoice-title")?.textContent || "").trim(), text = (c: HTMLElement, s: string) => (c.querySelector(s)?.textContent || "").trim()
    const own = cards("you"), threats = cards("opponent")
    if (own.length) {
      const wins = own.map((c) => text(c, "[data-choice-win]"))
      const f = { hand: a._choiceHandId, own: own.map(name), wins, dealt: [...(a._choiceDealt?.keys() || [])].map((o: W) => wins[a._optList.indexOf(o)] ?? ""), threats: threats.map(name), risks: threats.map((c) => text(c, "[data-threat-win]")),
        line: (el!.querySelector("[data-choice-value-status]")?.textContent || "").trim(), press: (el!.querySelector(".ng-value-press-word")?.textContent || "").trim() }
      const now = JSON.stringify(f)
      if (now !== was) { was = now; L.push({ t: Math.round(performance.now() - t0), ...f }) }
    }
    requestAnimationFrame(look)
  }
  requestAnimationFrame(look)
}

const hands = (page: Page) => page.evaluate(() => (window as W).__hands as Frame[])
const beats = (page: Page, name: string) => page.evaluate((n) => ((window as W).__neural.beats || []).filter((b: W) => b.beat === n).length as number, name)
/** The place a printed percentage has in the order: <1% stands above 0%, >99% below 100%. */
const rank = (s: string) => (s === "<1" ? 0.5 : s === ">99" ? 99.5 : Number(s))
const falls = (list: string[]) => list.every((s, i) => !i || rank(s) <= rank(list[i - 1])), rises = (list: string[]) => falls([...list].reverse())

type Hold = { file?: "late" | "never"; slow?: number }
/** The front page opened in real time, up to its first hand. `free()` lets a held file go. */
async function open(page: Page, hold: Hold = {}) {
  let free = () => {}
  await page.addInitScript(WATCH)
  await page.route((u) => u.hostname !== "localhost", (r) => (r.request().resourceType() === "stylesheet" ? r.fulfill({ contentType: "text/css", body: "" }) : r.abort()))
  if (hold.file === "late") { const gate = new Promise<void>((r) => (free = r)); await page.route("**/app/hand-odds.js*", async (r) => { await gate; await r.continue().catch(() => {}) }) }
  if (hold.file === "never") await page.route("**/app/hand-odds.js*", (r) => r.abort())
  if (hold.slow) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: hold.slow })
  await page.goto("/", { waitUntil: "commit" })
  await pressStart(page)
  await expect.poll(() => page.evaluate(() => ((window as W).__hands || []).length > 0 && !(window as W).__neural._camOpen), { message: "the first hand comes", timeout: 60_000, intervals: [100] }).toBe(true)
  return { free }
}
/** STILL over everything logged so far: the hands seen, each with its frames. */
function still(log: Frame[], what: string) {
  const byHand = new Map<string, Frame[]>()
  for (const f of log) byHand.set(f.hand, [...(byHand.get(f.hand) || []), f])
  for (const [hand, frames] of byHand) {
    expect(new Set(frames.map((f) => f.own.join(" | "))).size, `STILL, ${what}: your cards of ${hand} lie in one order on all ${frames.length} logged frames`).toBe(1)
    expect(new Set(frames.map((f) => f.threats.join(" | "))).size, `STILL, ${what}: the opponent's cards of ${hand} too`).toBe(1)
  }
  return byHand
}
/** SORTED and NUMBERS on the first frame of a hand. */
function sorted(f: Frame, what: string) {
  expect(f.wins.length, `premise, ${what}: a hand worth sorting`).toBeGreaterThan(1)
  expect(f.wins.filter((s) => !/^(\d+|<1|>99)$/.test(s)), `NUMBERS, ${what}: every card of yours shows its win chance on its first frame`).toEqual([])
  expect(f.risks.filter((s) => !/^(\d+|<1|>99)$/.test(s)), `NUMBERS, ${what}: and every card of the opponent's`).toEqual([])
  expect(falls(f.wins), `SORTED, ${what}: yours, best first: ${f.wins}`).toBe(true)
  expect(rises(f.risks), `SORTED, ${what}: the opponent's, most dangerous first: ${f.risks}`).toBe(true)
  expect(f.line, `${what}: the line says so`).toBe("Sorted by win chance")
}
/** The first card played with a real press, up to the next hand the player can play. The card lies still first: on a slowed machine the
 *  article above it can still be laying itself out. */
async function play(page: Page, touch: boolean) {
  const n = await page.evaluate(() => (window as W).__neural._choiceHandId as string)
  const at = await page.evaluate(async () => {
    const card = () => (window as W).__neural.optionsRef.current.querySelector('[data-choice-group="you"] [data-choice-execute]') as HTMLElement
    card().scrollIntoView({ block: "nearest", inline: "nearest" })
    let was = "", same = 0, x = 0, y = 0
    for (let i = 0; i < 600 && same < 10; i++) {
      await new Promise(requestAnimationFrame)
      const c = card(), b = c.getBoundingClientRect(), now = [b.left, b.top, b.width, b.height].map(Math.round).join()
      x = b.left + b.width / 2; y = b.top + Math.min(20, b.height / 2)
      same = now === was && c.contains(document.elementFromPoint(x, y)) ? same + 1 : 0; was = now
    }
    return { x, y, same }
  })
  expect(at.same, "premise: the first card lies still and takes the press").toBe(10)
  if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y)
  await expect.poll(() => page.evaluate((was) => { const a = (window as W).__neural; return !!a._execution || a._choiceHandId !== was }, n), { message: "the press plays the card", timeout: 20_000, intervals: [50] }).toBe(true)
  await expect.poll(() => page.evaluate((was) => { const a = (window as W).__neural; return a._choiceHandId !== was && !a._waitingSubmission && a._optList?.length > 0 && !a._execution }, n), { message: "the next hand comes", timeout: 90_000 }).toBe(true)
}

for (const s of SIZES) {
  test.describe(s.name, () => {
    test.use({ viewport: { width: s.width, height: s.height }, hasTouch: s.touch, isMobile: s.touch })

    // the deploy gate runs the phone's: what a deploy can break here is the file, and the graph file it was made for
    test(`${s.touch ? "@curated " : ""}every hand of a roll comes sorted, with its numbers, and lies still (${s.name})`, async ({ page }) => {
      const asked: string[] = []; page.on("request", (q) => asked.push(new URL(q.url()).pathname))
      await open(page)
      for (let i = 0; i < 3; i++) { await page.waitForTimeout(1500); if (i < 2) await play(page, s.touch) }
      const seen = still(await hands(page), "a roll"), late = await beats(page, "hand_odds_late")
      expect(seen.size, "premise: three hands were watched").toBeGreaterThan(2)
      // a crowded machine may run out of the landing's wait: such a hand is announced, and has a dash on every card (LATE). None other has
      const dashes = [...seen].filter(([, frames]) => frames[0].wins.every((w) => w === "—"))
      expect(dashes.length, "a hand without numbers is one whose landing ran out of its wait").toBe(late)
      const full = [...seen].filter(([, frames]) => frames[0].wins.length > 1 && !dashes.some(([, f]) => f === frames))
      expect(full.length, "premise: two hands and more came with their numbers").toBeGreaterThan(1)
      for (const [hand, frames] of full) sorted(frames[0], hand)
      // (hands that are dealt in order prove nothing: an app that sorts none of them passed here on v1.436.0's graph, at the start before this)
      expect(full.some(([, [f]]) => f.dealt.length === f.wins.length && !falls(f.dealt)), `premise: a hand at least was dealt in another order: ${full.map(([, [f]]) => f.dealt).join(" | ")}`).toBe(true)
      expect(asked.filter((p) => p.endsWith("/app/hand-odds.js")).length, "the file is asked for once").toBe(1)
      expect(asked.filter((p) => /\/game-(values|model|worker|study)|\/choice-values|\/neural\/mdp\//.test(p)), "ALONE").toEqual([])
    })

    test(`on a machine four times slower the cards lie still too (${s.name})`, async ({ page }) => {
      await open(page, { slow: 4 })
      await page.waitForTimeout(6000); await play(page, s.touch); await page.waitForTimeout(6000)
      expect(still(await hands(page), "a slow machine").size, "premise: two hands were watched").toBeGreaterThan(1)
    })

    test(`the file comes after the hand: the numbers come onto the cards where they lie (${s.name})`, async ({ page }) => {
      const { free } = await open(page, { file: "late" })
      const before = await hands(page), first = before[0]
      expect(await beats(page, "hand_odds_late"), "LATE: the landing waited for the file, up to its bound, once").toBe(1)
      expect(first.wins.every((t) => t === "—") && first.risks.every((t) => t === "—"), `LATE: a dash on every card: ${first.wins} ${first.risks}`).toBe(true)
      expect([first.line, first.press], "LATE: it is on its way, and Retry asks again").toEqual(["Calculating win chances…", "Retry"])
      expect(await page.evaluate(() => { const a = (window as W).__neural; return [...a._choiceDealt.keys()].every((o: W, i: number) => a._optList[i] === o) }), "LATE: the hand lies in its dealt order").toBe(true)
      free()
      await page.waitForFunction(() => !/—/.test([...document.querySelectorAll('[data-choice-group="you"] [data-choice-win]')].map((e) => e.textContent).join()), undefined, { timeout: 60_000 })
      await page.waitForTimeout(1500)
      const seen = still(await hands(page), "a late file"), last = seen.get(first.hand)!.at(-1)!
      expect(falls(last.wins), `premise: as dealt this hand is not in order: ${last.wins}`).toBe(false)
      expect([last.line, last.press], "LATE: the line offers what the hand does not do by itself").toEqual(["", "Sort by win chance"])
      await page.locator("[data-choice-value-press]").click()
      await expect.poll(async () => falls((await hands(page)).at(-1)!.wins), { message: "the player's own press sorts it (read at the page's next frame)" }).toBe(true)
      const after = (await hands(page)).at(-1)!
      expect([...after.own].sort()).toEqual([...last.own].sort())
    })

    test(`the file does not come: the hand lies as dealt and stays so, and Retry fetches the numbers (${s.name})`, async ({ page }) => {
      await open(page, { file: "never" })
      await page.waitForTimeout(2500)
      const log = await hands(page), first = log[0], last = log.at(-1)!
      still(log, "no file")
      expect(last.wins.every((t) => t === "—") && last.risks.every((t) => t === "—"), "WITHOUT: a dash on every card").toBe(true)
      expect([last.line, last.press]).toEqual(["Win chance unavailable\u00a0·\u00a0Retry".split("\u00a0")[0], "Retry"])
      expect(await beats(page, "hand_odds_missing"), "it is said once").toBe(1)
      await play(page, s.touch); await page.waitForTimeout(800)
      expect(still(await hands(page), "no file, the next hand").size, "WITHOUT: the game goes on").toBeGreaterThan(1)
      await page.unroute("**/app/hand-odds.js*")
      await page.locator("[data-choice-value-press]").click()
      await page.waitForFunction(() => /\d/.test(document.querySelector('[data-choice-group="you"] [data-choice-win]')?.textContent || ""), undefined, { timeout: 60_000 })
      const seen = still(await hands(page), "after Retry"), now = [...seen.values()].at(-1)!.at(-1)!
      expect(now.own, "Retry moves no card either").toEqual([...seen.values()].at(-1)![0].own)
      expect(first.hand).not.toBe(now.hand)
    })
  })
}

test("an answer changes the numbers of the hand on the table and moves no card; another graph file takes them away", async ({ page, request }) => {
  const j = journey(page)
  await j.boot("/"); await j.land("Mount Top"); await handNumbersIn(page)
  const read = () => page.evaluate(() => {
    const a = (window as W).__neural, el = a.optionsRef.current as HTMLElement, own = [...el.querySelectorAll('[data-choice-group="you"] [data-tech]')] as HTMLElement[]
    return { names: own.map((c) => c.dataset.tech), dealt: own.map((c) => a._optionCards.findIndex((o: W) => o.card.contains(c))), wins: own.map((c) => (c.querySelector("[data-choice-win]")?.textContent || "").trim()),
      line: el.querySelector("[data-choice-value-status]")?.textContent || "", press: el.querySelector(".ng-value-press-word")?.textContent || "" }
  })
  const before = await read()
  expect(before.line, "premise: the hand came sorted").toBe("Sorted by win chance")
  expect(before.wins.length > 2 && falls(before.wins), `premise: ${before.wins}`).toBe(true)
  // the deck of the hand's THIRD card is learned: it is worth more than the two above it now, so a hand that sorts itself would move it.
  // (The last card's was learned here first: in 10 of 24 rolls it climbed past no other card, and the mutant that sorts passed.)
  await page.evaluate(() => { const a = (window as W).__neural, own = a._optList, k = a.deckKeyFor(own[2].node).key; a.prep = { ...(a.prep || {}), [k]: 12 }; a._bumpStageVer(); a._publishKnowledge("answer") })
  await expect.poll(async () => (await read()).wins.join(), { message: "ANSWER: the numbers follow the record", timeout: 30_000 }).not.toBe(before.wins.join())
  await handNumbersIn(page)
  const after = await read()
  expect([after.names, after.dealt], "ANSWER: no card moves").toEqual([before.names, before.dealt])
  expect(rank(after.wins[2]), "the card learned is worth more").toBeGreaterThan(rank(before.wins[2]))
  expect(falls(after.wins), `premise: sorted by these numbers the cards would lie in another order: ${after.wins}`).toBe(false)
  expect([after.line, after.press], "the line offers the sort, to the player's own press").toEqual(["", "Sort by win chance"])
  // GRAPH: the hash the app took of its graph file is the served file's (the lean one, which is the one it asks for)
  const served = createHash("sha256").update(await (await request.get("/static/neural/app/graph-data.json")).body()).digest("hex")
  expect(await page.evaluate(() => (window as W).__neural._gameValueGraph)).toMatchObject({ status: "verified", hash: served })
  await page.evaluate(() => { const a = (window as W).__neural; a._gameValueGraph = Object.freeze({ status: "verified", hash: "0".repeat(64) }); a._gameValueChanged("another-graph") })
  await expect.poll(async () => (await read()).line, { message: "GRAPH: on another graph file there are none" }).toBe("Win chance unavailable")
  const none = await read()
  expect([none.wins.every((w) => w === "—"), none.press, none.names], "...a dash each, no Retry (it cannot help), every card in its place").toEqual([true, "", before.names])
  await page.keyboard.press("1"); await expect(page.locator("[data-executing-tech]"), "and the move can be played").toHaveCount(1)
})
