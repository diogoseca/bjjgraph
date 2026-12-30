import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"

/**
 * EVERY ANSWER COUNTS AS ONE (v1.436.13): `neural_answer_given {correct}`, once for each answer somebody gives to a question of the cards, right or
 * wrong, the first or a later one. `neural_card_answered` says less than its name: it goes out for a right answer that earns its first credit alone.
 * The app has one place where an answer becomes a grade, `_gradeKnowledge`; the reader's file listens there (`installReader`, reader.src.js), so the
 * first download carries nothing for it. WHERE A QUESTION IS ASKED, each with options and from memory, and each here:
 *   · a roll's question (the landing's card)          · the defence's question
 *   · the study deck in the drawer                    · the cards of a practice run: Master the game, a list, a system
 * NONE for a question whose clock runs out, for an answer looked at, nor for a question put away: nobody has answered.
 * NOT THIS EVENT: a hidden move's Yes or No (`neural_move_recalled`, the last test here) and the blanks of Master the game (`neural_cloze_done`,
 * tests/progress_owner.integration.test.mjs, `confirm`) have their own, which go out for right and wrong alike.
 * The library's stand-in is page-views.spec.ts's. Mutants: the rows `answer-*` of tests/artifacts/neural_app_mutants.mjs.
 */
type W = any
/** what was sent, in order: true and false are answers, "credit" is the old event, "Yes" and "No" a hidden move's */
const sent = (page: Page) => page.evaluate(() => ((window as W).__sent as any[]).map(([n, p]) => (n === "neural_answer_given" ? p.correct : n === "neural_move_recalled" ? (p.got ? "Yes" : "No") : "credit")))
const props = (page: Page) => page.evaluate(() => ((window as W).__sent as any[]).filter(([n]) => n === "neural_answer_given").map(([, p]) => p))

async function start(page: Page, { path = "/", before = async (_: Page) => {}, ...boot }: Record<string, any> = {}) {
  const j = journey(page)
  await j.boot(path, { ...boot, beforeNavigate: async (page: Page) => {
    await page.addInitScript(() => {
      const w = window as W; w.__sent = []
      w.posthog = { __loaded: true, config: {}, set_config() {}, init() {}, register() {}, push() {}, on() {}, capture(n: string, p: object) { if (/^neural_(answer_given|card_answered|move_recalled)$/.test(n)) w.__sent.push([n, p]) } }
    })
    await before(page)
  } })
  return j
}
const isIn = (page: Page) => page.waitForFunction(() => !!(window as W).__neural?._reader, undefined, { timeout: 45_000 })
/** a new roll from another place, with a question of its own (`land` alone waits for the first hand it finds: the old one), and its question on the screen */
const next = async (j: ReturnType<typeof journey>, place: string, wanted: string) => {
  await j.rig("role", [0]); await j.page.evaluate((t) => { const a = (window as W).__neural; a.rigStart(a.nodes.findIndex((n: W) => n.ty === "positions" && n.t === t)); a.startRoll() }, place)
  await j.land(place); expect(await j.page.evaluate(() => { const a = (window as W).__neural; return a.nodes[a.currentPos].t }), "premise: the next roll stands there").toBe(place)
  await j.openQuestion(); await j.scrollTo(wanted)
}
const key = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return a.deckKeyFor(a.nodes[a.currentPos]).key as string })

test("a roll's question with options: a clock that runs out is no answer, a wrong one is", async ({ page }) => {
  const j = await start(page); await j.answerMode("mc")
  await j.land("Mount Top"); await isIn(page); await j.openQuestion(); await j.engage()
  await j.advance(20_000); expect((await j.beats()).some((b) => b.beat === "land_q_expired"), "premise: the clock ran out on it").toBe(true)
  expect(await sent(page), "nobody answered").toEqual([])
  await next(j, "Side Control Top", "[data-land-mc-opt]")
  const q = (await j.landQuestion())!; await j.pressAnswer(`[data-land-mc-opt="${(q.correct + 1) % q.n}"]`, "a wrong answer")
  await expect.poll(() => sent(page), { message: "a wrong answer is an answer" }).toEqual([false])
  expect(await props(page), "and nothing of the question").toEqual([{ variant: "neural", app_version: expect.anything(), correct: false }])
})

test("a roll's question from memory: looking is no answer, Got it and Again are", async ({ page }) => {
  const j = await start(page); await j.answerMode("classic")
  await j.land("Mount Top"); await isIn(page); await j.openQuestion()
  await j.clickByMouse("[data-land-reveal]", "Show answer"); expect(await sent(page), "the answer looked at").toEqual([])
  await j.pressAnswer("[data-land-got]", "Got it"); await expect.poll(() => sent(page), { message: "known" }).toEqual(["credit", true])
  await next(j, "Side Control Top", "[data-land-reveal]"); await j.pressAnswer("[data-land-reveal]", "Show answer"); await j.pressAnswer("[data-land-again]", "Review again")
  await expect.poll(() => sent(page), { message: "not known" }).toEqual(["credit", true, false])
})

test("the study deck: the same card answered again counts again", async ({ page }) => {
  const j = await start(page); await j.answerMode("mc"); await j.land("Mount Top"); await isIn(page)
  const deck = await key(page); await j.hydrate([deck]); await page.evaluate((k) => (window as W).__neural.openStudy(k), deck)
  const pick = async (off: number) => {
    await expect(page.locator(".ng-drill [data-mc-opt]")).toHaveCount(3, { timeout: 20_000 })
    await j.clickByMouse(`.ng-drill [data-mc-opt="${await page.evaluate((o) => { const m = (window as W).__neural._mc; return (m.correct + o) % m.n }, off)}"]`, off ? "a wrong answer" : "the right answer")
  }
  const card = (i: number) => page.evaluate((i) => { const a = (window as W).__neural; a.deckIdx = i; a.revealed = false; a.renderDrill() }, i)
  await card(0); await pick(0); await expect.poll(() => sent(page), { message: "right, and new: both events" }).toEqual(["credit", true])
  await card(0); await pick(0); await expect.poll(() => sent(page), { message: "right again: no second credit, but a second answer" }).toEqual(["credit", true, true])
  await card(1); await pick(1); await expect.poll(() => sent(page), { message: "wrong" }).toEqual(["credit", true, true, false])
  // ...and from memory, by its two buttons
  const foot = async (name: string) => { await page.locator(".ng-drill button", { hasText: name }).evaluate((b) => b.setAttribute("data-foot", b.textContent!)); await j.clickByMouse(`.ng-drill [data-foot="${name}"]`, name) }
  await j.answerMode("classic"); await card(2); await foot("Reveal answer"); await foot("Got it"); await expect.poll(() => sent(page), { message: "Got it" }).toEqual(["credit", true, true, false, "credit", true])
  await card(3); await foot("Reveal answer"); await foot("Review again")
  await expect.poll(() => sent(page), { message: "Review again" }).toEqual(["credit", true, true, false, "credit", true, false])
  // one question is graded once, whatever presses it twice: the grade itself refuses the second (by the app's own seam: no control on the page lets a second press through)
  await page.evaluate((k) => { const a = (window as W).__neural; for (const _ of [1, 2]) a._gradeKnowledge(k, a.deck[4], false, "recall", null, "the one attempt", "deck") }, deck)
  expect((await sent(page)).slice(7), "one question answered twice is one answer").toEqual([false])
})

test("a practice run's cards: options and from memory", async ({ page }) => {
  const j = await start(page); await j.answerMode("mc"); await j.land("Mount Top"); await isIn(page)
  const open = '[data-session-row][aria-expanded="true"] + div'
  const run = () => page.evaluate(() => {
    const a = (window as W).__neural, id = a.newList("Answers"), picks = a.nodes.filter((n: W) => { const k = a.deckKeyFor(n).key; return k && a.flashcards.decks[k]?.n >= 3 && a.rsAllowsIdx(n.idx) }).slice(0, 3)
    for (const n of picks) a.addToList(n.id, id); a.openListSession(id)
  })
  await run(); await expect(page.locator(open + " [data-practice-mc-opt]")).toHaveCount(3, { timeout: 20_000 })
  await j.clickByMouse(`${open} [data-practice-mc-opt="${await page.evaluate(() => { const m = (window as W).__neural._mc; return (m.correct + 1) % m.n })}"]`, "a wrong answer")
  await expect.poll(() => sent(page), { message: "wrong, by its options" }).toEqual([false])
  await j.answerMode("classic"); await page.evaluate(() => (window as W).__neural.renderSession())
  // the next card, looked at and graded by one of its two buttons
  const next = async (button: "again" | "got") => { for (const b of [".mn", "[data-mini-reveal]", `[data-mini-${button}]`]) await j.clickByMouse(`${open} ${b}`, b) }
  await next("again"); await expect.poll(() => sent(page), { message: "Again" }).toEqual([false, false])
  await next("got"); await expect.poll(() => sent(page), { message: "Got it" }).toEqual([false, false, "credit", true])
})

// The defence asks with options whatever the answer mode; from memory only where a card has too few wrong answers to offer (`_landQBlock`), made to happen here.
for (const few of [false, true]) test(`the defence's question, ${few ? "from memory" : "with options"}`, async ({ page }) => {
  const j = await start(page); await j.hydrateAll(); await j.land("Mount Top"); await isIn(page)
  await page.evaluate((few) => {
    const a = (window as W).__neural, sub = a.adj[a.currentPos].find((k: number) => a.nodes[k].ty === "submissions"), block = a._mcBlock
    if (few) a._mcBlock = function (c: W, k: W, d: W, surface: string) { return surface === "panic" ? null : block.call(this, c, k, d, surface) }
    a._rollActed = true; a.enterDefense(sub ?? a.nodes.findIndex((n: W) => n.ty === "submissions"), a._catchProvenance())   // (guidance-defense.spec.ts: a finish comes at the player who has played)
  }, few)
  await page.waitForTimeout(400); await j.landSettled(); await j.advance(17); await j.openQuestion()
  if (few) {
    await j.pressAnswer("[data-panic-reveal]", "Show answer"); await j.pressAnswer("[data-panic-got]", "Got it")
    await expect.poll(() => sent(page), { message: "known under pressure" }).toEqual(["credit", true])
  } else {
    await expect(page.locator("[data-panic-mc-opt]").first()).toBeVisible()
    await j.pressAnswer(`[data-panic-mc-opt="${await page.evaluate(() => { const m = (window as W).__neural._mc; return (m.correct + 1) % m.n })}"]`, "a wrong answer")
    await expect.poll(() => sent(page), { message: "a wrong answer under pressure is one" }).toEqual([false])
  }
})

test("an answer given before the reader's file is there is told once it is, and once", async ({ page }) => {
  const j = await start(page, { path: "/Positions/Mount/Top", unready: true, payloads: { "app/reader.js": { never: true } } })   // (early-presses.spec.ts: a late reader)
  await expect.poll(() => page.evaluate(() => !!(window as W).__neural?.flashcards?.decks), { message: "premise: the cards are here", timeout: 30_000 }).toBe(true); await j.answerMode("mc")
  const deck = await page.evaluate(() => { const a = (window as W).__neural; return a.deckKeyFor(a.nodes.find((n: W) => n.t === "Mount Top")).key }); await j.hydrate([deck])
  await page.evaluate((k) => (window as W).__neural.openStudy(k), deck); await expect(page.locator(".ng-drill [data-mc-opt]")).toHaveCount(3, { timeout: 20_000 })
  await j.clickByMouse(`.ng-drill [data-mc-opt="${await page.evaluate(() => { const m = (window as W).__neural._mc; return (m.correct + 1) % m.n })}"]`, "a wrong answer")
  expect(await page.evaluate(() => !!(window as W).__neural._reader), "premise: the reader is not here yet").toBe(false); expect(await sent(page)).toEqual([])
  await j.releasePayload("app/reader.js"); await isIn(page); await expect.poll(() => sent(page), { message: "told late, not lost" }).toEqual([false])
  await page.waitForTimeout(500); expect(await sent(page), "and once").toEqual([false])
})

test("the introduction's marks are on it as on every other event", async ({ page }) => {
  const j = await start(page, { keepTutorial: true, before: (page: Page) => page.addInitScript(() => { const w = window as W; w.__NG_INTRO__ = true; w.__NEURAL_RIG = { onboarding: [0.1] } }) })   // `today`, who sees no story
  await page.evaluate(() => { const w = window as W; w.__pump = setInterval(() => w.__neural?.nodes?.length && w.__neural.advance(50), 50) })   // (introduction.spec.ts, `pump`: the draw waits for the opening)
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("bjj_onboarding") || "null")?.g), { message: "premise: drawn", timeout: 60_000 }).toBe("today")
  await page.evaluate(() => clearInterval((window as W).__pump)); await j.answerMode("mc"); await j.land("Mount Top"); await isIn(page); await j.openQuestion()
  const q = (await j.landQuestion())!; await j.pressAnswer(`[data-land-mc-opt="${(q.correct + 1) % q.n}"]`, "a wrong answer")
  await expect.poll(() => props(page), { message: "the marks" }).toEqual([{ variant: "neural", app_version: expect.anything(), onboarding: "today", onboarding_how: "auto", correct: false }])
})

test("a hidden move's Yes and No have their own event, and are no answer to a card", async ({ page }) => {
  const DAY = 20000; await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = await start(page, { initialState: { v: 2, settings: { hideMoves: true }, settingsAt: { hideMoves: 1 } } }); await j.land("Mount Top"); await isIn(page); await j.readerLayoutSettled()
  // a new move offers Yes alone; No is there for one known already whose day has come: the third card
  await page.evaluate((day) => {
    const a = (window as W).__neural; a._optionCards.filter((c: W) => !c.opt.threat).forEach((c: W, i: number) => { c.card.setAttribute("data-hm", String(i)); if (i !== 2) return; const [k, m] = a._moveKey(c.opt); (a.moves[k] ||= {})[m] = [day - 1, 3, day - 4, 1]; a._paintCard(c.card) })
  }, DAY)
  for (const [i, word] of [[1, "yes"], [2, "no"]] as const) {
    const at = await page.evaluate((i) => { const r = document.querySelector(`[data-hm="${i}"]`)!.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 24] }, i); await page.mouse.move(at[0], at[1], { steps: 3 })
    await expect(page.locator(`[data-hm="${i}"][data-asking]`), "premise: it asks").toHaveCount(1, { timeout: 10_000 }); await page.waitForTimeout(600)   // (its buttons take a press only after half a second: hidden-moves.spec.ts, ARM)
    await j.clickByMouse(`[data-hm="${i}"] [data-grade="${word}"]`, word)
  }
  await expect.poll(() => sent(page), { message: "both are told" }).toEqual(["Yes", "No"])
})
