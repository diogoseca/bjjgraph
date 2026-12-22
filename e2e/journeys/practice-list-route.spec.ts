import { expect, test, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { barTakes, journey, masterListSeam } from "../dsl"

/** THE CARD'S HEADER IS A PLAIN ROW, AND NOTHING ON THE OPEN CARD LEADS TO THE LIST (U280 d, the owner, 10 Dec 2026: "There is
 * no way to the list or to Compare practice choices until the daily goal is met - there shouldnt ever be, those are now forgone
 * screens right? it simplifies things i think"). Route 4 (v1.400.0, MEDAL-LAB's recommendation: the open place's row as the card's
 * disclosure, its ⌄, a "Guess the moves" card's ⌄ on its place line, the open deck's own row as a title, all through
 * `ngMasterUnfold`) is REMOVED. Its claims left with it, each run once against the removal first and red there, which is the
 * point (U280 d): "a disclosure, folded", "named for its press", the ⌄'s glyph, ink and place, "the list shows" at the title's
 * press, the focus on Start/Continue, "Compare practice choices, in 3 presses from the card", and the place line's ⌄. Pinned
 * now: the header takes no press (a press on it, mouse or touch, changes nothing: no list, the same card, nothing written); no
 * list control is on screen or reachable from the open card (by the pointer: none drawn; by the keyboard: no Tab stop from the ✕
 * to the end of the drawer is one); and the keyboard's walk from the ✕ goes to the card's own controls (its next stop is the
 * card's Show, the bar's middle `.mr`; measured). KEPT: the dimmed sidebar is `inert` while practising (it took no pointer but its 12 controls stayed
 * Tab stops; ngCardFlag); the one-press fold (#38/#71).
 * THE RE-CHECK OF PR #526 (14 Dec 2026). R2: the header is `inert` while it heads a card (master-list.src.js `ngMasterCard`) and
 * the rows' one handler ignores it then (app.src.jsx): an activation that still reaches it (`el.click()`, a screen reader's)
 * changes nothing, and Chrome's accessibility tree holds no button for it. Neither alone holds both (measured: an inert button
 * still takes `el.click()`, and the handler's guard alone leaves the button in the tree). RED BEFORE on 417f86355's build at
 * both ("moved" false to true; a button "Open Guard · Bottom", not ignored). R5: the keyboard test's "Enter and Space on the
 * card" line now has its presses (⏎ on the card's Show, then Space: no list, no list control, the card open); green before
 * too: a pin of what held, not a fix.
 * The BUILT page, the seeded player of practice-card-first.spec.ts (tests/_practice_order_fixture.mjs) for a card, and
 * practice-card-over.spec.ts's (six moves due at three places) for a "Guess the moves" card; pressed at measured points: the
 * mouse at 1440x900, touch taps at 390x631 (a short phone) and 390x844, the keyboard at 1440x900 and 390x844.
 * LAB PARITY (v1.400.0; the owner, twice on 10 Dec 2026: the lab page, an older build with the design patches on, "is what is
 * intended"; a parity probe compared it with this build at 1440x900 and 390x631). Each claim below carries the lab's value,
 * measured on the lab's own page as a client (its dock hidden, its channel blocked):
 *   G8  a "Guess the moves" card's place line on one line, its size stepping from 18 px down to 12 (#50) only when it must
 *       (route 4's ⌄ beside it left with U280 d, so the line has its whole width);
 *   G11 the multiple choice's question and answers 27 px in from the sheet (x 39 to 320 at 1440, 39 to 303 at 390): the deck's
 *       own 8 px, the rule the trim (e5a0c8b65) took for dead;
 *   G12 the header row 9 px in (x 21), its name 37 px in (x 49), 44 px tall;   G13 the kind tag 11 px under it;
 *   G15 the bar 25 px in from the card's sides, the foot's padding 12px 24px 16px;
 *   G16 a multiple choice's ‹ › 44x48, and once answered › the 64x44 outline pill (#60, #69);
 *   G17 the answered rows keep the plain fill (#58 over #54's tints), a ring only;
 *   G18 the pill named "Show article" / "Hide article", its chevron drawn and out of its name (#49);
 *   G20 the list gives the address and the title back to the session's origin, as the fold does (it was the last card's): the
 *       list now shows only at the app's own doors (the last ask graded, the goal met, a corridor door), through `_masterList`,
 *       which this journey calls (`masterListSeam`).
 * RED BEFORE (10 Dec, the HEAD build 15c27e270, every LAB PARITY claim run soft so each one reports): all red, at every size
 * it runs at; MUTANT (built, served bundle by sha256): the deck's padding taken away again → G11 red at all three sizes.
 * U280 d's pins RED BEFORE on the route 4 build (b49e0d25e): "a press on the header changes nothing" (the list showed), "no list
 * control is a Tab stop" (the header and the place line's ⌄ were), and "the next Tab stop after the ✕" (the header was).
 * G8'S PLAYER, AND THE PRICE'S RACE (14 Dec; CI run 49243864412, shard 3: "the cloze asks at Standing Position" received Leg Drag
 * Control). The drawer's own count starts pricing the value as the drawer opens, so it is in before the press on Master the game
 * or it lands after the card opened, by the clock. G8's moves were due at Leg Drag Control, bottom, and it read Standing Position
 * off the LATE side only: the late swap opened the place of the plan's first deck of cards, passing over its first place (those
 * due moves, no card there); priced before the press, as on CI, the page opened that first place, as the button does. Forced, the
 * price waited for before the press: red 3 of 3 on HEAD 86ab982d9's build, CI's picture. The late swap now opens the plan's first
 * place too (app.src.jsx `_practiceValueLanded`), and G8's moves are due at Standing Position, bottom, itself, its first place on
 * either side (both forced, 3 of 3 each, green): the claim is the same line at the same size. The same race's late side made the
 * 1440 "Guess the moves" card wait out planSettled's 90 s (1 run in 10): a day of moves alone (no deck of cards) never took the
 * priced plan; fixed in the same place, pinned by plan-start-standing.spec.ts.
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")
const TITLE = "[data-master-card] [data-master-row][data-on]"

/** a press at the control's measured centre, which must be the control under the point (as practice-card-first.spec.ts) */
async function press(page: Page, selector: string, what: string, touch: boolean) {
  await barTakes(page)
  await page.locator(selector).first().scrollIntoViewIfNeeded()
  const at = await page.evaluate((sel) => {
    const el = document.querySelector(sel) as HTMLElement | null
    if (!el) return { ok: false, why: "no element matches", x: 0, y: 0 }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { ok: false, why: "off screen", x, y }
    const top = document.elementFromPoint(x, y)
    let alpha = 1
    for (let n: HTMLElement | null = el; n; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity)
    if (alpha < 0.5) return { ok: false, why: "effective opacity " + alpha.toFixed(2), x, y }
    return { ok: !!top && (top === el || el.contains(top)), why: top ? "<" + top.tagName.toLowerCase() + " " + (top as HTMLElement).className + ">" : "nothing", x, y }
  }, selector)
  expect(at.ok, `${what}: the point under the press is the control (${at.why})`).toBe(true)
  if (touch) await page.touchscreen.tap(at.x, at.y)
  else await page.mouse.click(at.x, at.y)
}

/** the fixture player (owed cards at 8 positions) who knows the plan's moves, so the first ask is a card (`mode` "mc": a
 *  multiple-choice card, the setting's own writer, as answer-mode.spec.ts presses it) */
async function cards(page: Page, mode: "classic" | "mc" = "classic") {
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
  const fx = orderFixture(SERVED)
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = journey(page, { answerMode: mode })
  await j.boot("/", { initialState: { ...fx.blob, explored: [...fx.heavy, ...fx.light] } })
  await ready(page)
  for (let i = 0; i < 12 && (await page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  await j.advance(2000)
  await page.evaluate(() => (window as W).__neural.setPaused(true))
  await j.knowsPlanMoves()
  return j
}
/** practice-card-over.spec.ts's player: six moves due at three places, so the first ask is a "Guess the moves" card (or at
 *  the places given) */
async function moves(page: Page, PLACES = ["Side Control|Bottom", "Mount|Bottom", "Closed Guard|Bottom"]) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, 20774)
  const j = journey(page, { answerMode: "classic" })
  await j.boot("/", { initialState: { v: 2, explored: PLACES } })
  await ready(page)
  await page.evaluate((places: string[]) => {
    const a = (window as W).__neural, d = a._epochDay()
    a.moves = a.moves || {}
    for (const k of places) {
      const i = a.nodeForKey(k), role = k.endsWith("|Bottom") ? "bottom" : "top", o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), dl = a._dealtOrds(i, role) || []
      const row = (a.moves[o + "/" + role] = a.moves[o + "/" + role] || {})
      dl.slice(0, 6).forEach((m: string, n: number) => { row[m] = [d - 1 - n, 7, d - 8 - n, 1, 7, 7] })
    }
    a._movesRev = (a._movesRev || 0) + 1
    a._saveProgress(); a._flushSave()
    a.setPaused(true)
  }, PLACES)
  return j
}
const ready = (page: Page) => expect.poll(() => page.evaluate(() => {
  const a = (window as W).__neural
  return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
}), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)

/** the drawer, then Master the game's row; returns once a card is open (its bar in the foot) and the plan has settled */
async function open(page: Page, j: ReturnType<typeof journey>, touch: boolean, cloze = false) {
  await press(page, ".ng-logo", "open the drawer", touch)
  await press(page, '[data-explore-stats] [data-b="due"]', "the Master the game row", touch)
  await expect(page.locator("[data-practice-page]")).toHaveCount(1)
  await expect(page.locator(cloze ? "[data-master-ask] [data-cloze]" : "[data-master-dock]"), "a card is open with no further press").toBeVisible({ timeout: 30_000 })
  await j.planSettled()
  await expect(page.locator(cloze ? "[data-master-ask] [data-cloze]" : "[data-master-dock]")).toBeVisible({ timeout: 30_000 })
  await page.evaluate(() => { (window as W).__routeS = (window as W).__neural._session })
}
/** the session and the day as the player left them: the same session, its decks, today's count, the cards' and moves' records */
const kept = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural, s = a._session
  return { same: s === (window as W).__routeS, keys: s ? s.keys.join(",") : "", done: a.practiceToday().done, srs: JSON.stringify(a.srs || {}), moves: JSON.stringify(a.moves || {}) }
})
/** the card's header (the open place's row) as it stands: whether it takes a press (what is under its centre), a Tab stop, a
 *  disclosure, a ⌄; and the bar under the card */
const header = (page: Page) => page.evaluate((sel) => {
  const el = document.querySelector(sel) as HTMLElement | null, body = el && el.querySelector(".ng-mbody")
  const after = body ? getComputedStyle(body, "::after") : null, r = el ? el.getBoundingClientRect() : null
  const under = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null
  const bar = [...document.querySelectorAll("[data-master-bar] > button")].filter((b) => (b as HTMLElement).offsetParent !== null)
  return { seat: el ? el.getAttribute("data-master-row") : null, shown: !!el && !!el.offsetParent, x: r ? r.left + r.width / 2 : 0, y: r ? r.top + r.height / 2 : 0,
    press: !!el && !!under && (under === el || el.contains(under)), tab: el ? el.tabIndex : null, expanded: el && el.getAttribute("aria-expanded"), glyph: after ? after.content : "",
    bar: bar.map((b) => (b.classList.contains("mp") ? "‹" : b.classList.contains("mn") ? "›" : "action")), list: document.querySelectorAll("[data-master-list]").length }
}, TITLE)
/** what the open card itself shows: the list's controls on screen (none, U280 d), the card open */
const LIST_CONTROLS = "[data-master-start],[data-master-belts],[data-practice-details] > summary,[data-gameplan-refresh],[data-plan-more] button,[data-master-unfold],[data-master-group] ,.ng-mrow:not([data-on])"
const listOnScreen = (page: Page) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return (e as HTMLElement).offsetParent !== null && r.width > 0 && r.height > 0 && !(e as HTMLElement).matches("[data-on]") }).map((e) => e.getAttribute("data-master-row") ?? e.tagName.toLowerCase()), LIST_CONTROLS)
/** the keyboard's walk from the ✕: every Tab stop until the focus leaves the drawer (or 40 stops), each named */
const tabWalk = async (page: Page) => {
  await page.locator(".ng-explorer-close").focus()
  const stops: { what: string; list: boolean; card: boolean }[] = []
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab")
    const f = await page.evaluate((q) => {
      const e = document.activeElement as HTMLElement | null, d = document.querySelector(".ng-drill") as HTMLElement
      if (!e || !d.contains(e)) return null
      return { what: e.tagName.toLowerCase() + (e.getAttribute("data-master-row") != null ? "[data-master-row=" + e.getAttribute("data-master-row") + "]" : "") + (e.className && typeof e.className === "string" ? "." + e.className.split(" ").join(".") : "") + (e.hasAttribute("data-mini-deck") ? "[data-mini-deck]" : "") + (e.hasAttribute("data-cloze") ? "[data-cloze]" : ""),
        list: e.matches(q) || !!e.closest("[data-master-rows] > .ng-mrow"), card: !!e.closest("[data-master-ask],[data-master-dock]") }
    }, LIST_CONTROLS)
    if (!f) break
    stops.push(f)
  }
  return stops
}
/** the list as the press leaves it: shown, the place's row in it, and where the focus is */
const listed = (page: Page, seat: string) => page.evaluate((k) => {
  const a = (window as W).__neural, s = a._session, row = document.querySelector(`[data-master-row="${CSS.escape(k)}"]`) as HTMLElement | null
  const f = document.activeElement as HTMLElement | null
  return { list: !!(s && s.list), belts: !!(document.querySelector("[data-master-belts]") as HTMLElement | null)?.offsetParent, row: !!row && row.offsetParent !== null && row.getBoundingClientRect().height > 0,
    focus: f ? (f.matches("[data-master-start]") ? "start" : f.tagName.toLowerCase() + "." + f.className) : "none", card: document.querySelectorAll("[data-master-card]").length }
}, seat)

/** LAB PARITY (the owner, twice on 10 Dec 2026: the lab page "is what is intended"): the open card measured from its
 *  sheet's edges, in CSS px, against what the lab draws at 1440x900 and 390x631 (measured on the lab's own page, as a client,
 *  10 Dec): the header row (its left, its name's left, its height), the kind tag's gap under it, the question and each answer
 *  (left and right), the bar (left and right) and the foot's padding, ‹ and › (width, height), › once answered, every
 *  answer row's fill and result */
const geom = (page: Page) => page.evaluate(() => {
  const vis = (e: Element | null | undefined) => !!e && (e as HTMLElement).offsetParent !== null && e.getBoundingClientRect().height > 0
  const first = (q: string) => [...document.querySelectorAll(q)].find(vis) as HTMLElement | undefined
  const sheet = first(".ng-drill > .ng-pane-drillhead + div")!.getBoundingClientRect(), r1 = (v: number) => Math.round(v * 10) / 10
  const X = (e: Element | null | undefined) => { if (!e) return null; const r = e.getBoundingClientRect(); return [r1(r.left - sheet.left), r1(sheet.right - r.right)] }
  const WH = (e: Element | null | undefined) => { if (!e) return null; const r = e.getBoundingClientRect(); return [r1(r.width), r1(r.height)] }
  const header = first(".ng-drill [data-master-card] .ng-mrow[data-on]"), kind = first(".ng-drill [data-mini-deck] .mx-kind"), dock = first(".ng-drill > .ng-pane-drillhead + div + div")
  const opts = [...document.querySelectorAll(".ng-drill [data-practice-mc-opt]")].filter(vis), next = first(".ng-drill [data-master-bar] > .mn")
  return {
    header: header ? [X(header)![0], X(header.querySelector(".ng-mname"))![0], r1(header.getBoundingClientRect().height)] : null,
    kindGap: header && kind ? r1(kind.getBoundingClientRect().top - header.getBoundingClientRect().bottom) : null,
    question: X(first(".ng-drill [data-mini-q]")), answers: opts.map((o) => X(o)),
    bar: X(first(".ng-drill [data-master-bar]")), footPad: dock ? getComputedStyle(dock).padding : null,
    prev: WH(first(".ng-drill [data-master-bar] > .mp")), next: WH(next), nextRing: next ? getComputedStyle(next).borderTopColor : null,
    fills: opts.map((o) => getComputedStyle(o).backgroundColor), results: opts.map((o) => o.getAttribute("data-mc-result")),
  }
})

for (const v of [{ w: 1440, h: 900, touch: false }, { w: 390, h: 631, touch: true }, { w: 390, h: 844, touch: true }]) {
  test.describe(`${v.w}x${v.h}, ${v.touch ? "touch" : "mouse"}`, () => {
    test.use(v.touch ? { viewport: { width: v.w, height: v.h }, hasTouch: true, isMobile: true } : { viewport: { width: v.w, height: v.h } })

    test(`the card's header is a plain row: a press on it changes nothing, no list control on the card (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page)
      const origin = await page.evaluate(() => ({ path: location.pathname, title: document.title }))
      await open(page, j, v.touch)
      const h = await header(page)
      expect([h.seat !== null, h.shown], "premise: the open place's row heads the card").toEqual([true, true])
      expect(h.bar, "the bar stays exactly ‹ Show › (#43)").toEqual(["‹", "action", "›"])
      expect(h.list, "no list button (#43)").toBe(0)
      // U280 d: no disclosure, no ⌄, no press, no Tab stop
      expect([h.expanded, h.glyph === "none" || h.glyph === "" || h.glyph === "normal", h.press, h.tab], "U280 d: the header is a plain row: no disclosure, no ⌄, no press, no Tab stop").toEqual([null, true, false, -1])
      expect(await listOnScreen(page), "U280 d: no control of the list is on screen while the card is open").toEqual([])
      const g = await geom(page)
      expect(g.header, "LAB PARITY (G12): the header row where the lab draws it, 9 px in from the sheet's edge (x 21), its name 37 px in (x 49), 44 px tall").toEqual([9, 37, 44])
      expect([g.bar, g.footPad], "LAB PARITY (G15): the bar 25 px in from the card's sides, the foot's padding the lab's 12px 24px 16px").toEqual([[25, 25], "12px 24px 16px"])
      // a press on the header's centre: what is under it takes it, and nothing changes
      const before = await kept(page)
      if (v.touch) await page.touchscreen.tap(h.x, h.y); else await page.mouse.click(h.x, h.y)
      await j.advance(300)
      expect(await page.evaluate(() => { const s = (window as W).__neural._session; return { list: !!s.list, card: document.querySelectorAll("[data-master-card]").length } }), "U280 d: a press on the header shows no list; the card stays").toEqual({ list: false, card: 1 })
      expect(await kept(page), "the session, its decks, the day's count and every record kept").toEqual(before)
      // G20: the list (at one of the app's own doors, `_masterList`) gives the address and the title back
      await masterListSeam(page)
      await expect.poll(async () => (await listed(page, h.seat!)).list, { message: "premise: the list shows at the app's seam" }).toBe(true)
      expect(await page.evaluate(() => ({ path: location.pathname, title: document.title })), "LAB PARITY (G20): the list gives the address and the title back, as the fold does (the session's origin, the page the map shows)").toEqual(origin)
    })

    test(`the fold is one press; the dimmed sidebar is inert behind the card (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page)
      await open(page, j, v.touch)
      // a point of the dimmed part between the drawer's head and the card's sheet
      const gap = await page.evaluate(() => ({ head: (document.querySelector(".ng-drawer-head") as HTMLElement).getBoundingClientRect().bottom, card: (document.querySelector(".ng-pane-drillhead + div") as HTMLElement).getBoundingClientRect().top }))
      expect(gap.card - gap.head, "premise: the dimmed part shows between the head and the card").toBeGreaterThan(20)
      const y = Math.round((gap.head + gap.card) / 2)
      expect(await page.evaluate((yy) => (document.elementFromPoint(60, yy) as HTMLElement).className, y), "the dimmed (inert) part under the pointer is the drawer itself").toContain("ng-drill")
      if (v.touch) await page.touchscreen.tap(60, y); else await page.mouse.click(60, y)
      await expect(page.locator("[data-practice-page]"), "one press folds the card").toHaveCount(0)
    })

    test(`LAB PARITY: a multiple-choice card as the lab draws it, before and after its answer (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page, "mc")
      await open(page, j, v.touch)
      await expect(page.locator(".ng-drill [data-mini-deck] .mx-kind"), "premise: a multiple-choice card is open").toHaveText("Multiple choice")
      // the card's own arrival (its deck slides up 0.26 s, `animation` inline) done, as the lab was measured
      await page.waitForFunction(() => { const d = document.querySelector(".ng-drill [data-master-ask] [data-mini-deck]"); return !!d && d.getAnimations().every((x) => x.playState !== "running") })
      const g = await geom(page)
      expect(g.answers.length, "premise: its answers are drawn").toBeGreaterThan(1)
      expect([g.question, ...g.answers], "LAB PARITY (G11): the question and every answer 27 px in from the sheet's sides (x 39 to 320 at 1440, 39 to 303 at 390), on the cloze's own").toEqual(Array(1 + g.answers.length).fill([27, 27]))
      expect(g.kindGap, "LAB PARITY (G13): the kind tag 11 px under the header").toBe(11)
      expect([g.prev, g.next], "LAB PARITY (G16): ‹ and › 44x48 before the answer").toEqual([[44, 48], [44, 48]])
      const plain = g.fills[0]
      await press(page, ".ng-drill [data-practice-mc-opt]", "the first answer", v.touch)
      await expect.poll(async () => (await geom(page)).results.filter(Boolean).length, { message: "answered" }).toBeGreaterThan(0)
      const a = await geom(page)
      expect([a.prev, a.next, a.nextRing], "LAB PARITY (G16): once answered ‹ stays 44x48 and › is the 64x44 outline pill (#60, #69)").toEqual([[44, 48], [64, 44], "rgba(241, 243, 249, 0.7)"])
      expect(a.fills.filter((_, i) => a.results[i]), "LAB PARITY (G17): the right row and the picked one keep the plain fill, a ring only").toEqual(a.results.filter(Boolean).map(() => plain))
      if (v.touch) return
      // the desktop's "Show article" pill (#49): its words are its name, its chevron drawn and hidden from it
      const pill = page.locator("[data-card-article]")
      const chevron = () => pill.evaluate((p) => { const i = p.querySelector(":scope > [aria-hidden=true]"), cs = i && getComputedStyle(i); return cs ? [cs.borderTopStyle, cs.borderRightStyle, cs.borderBottomStyle, cs.transform !== "none"] : null })
      await expect(pill, "LAB PARITY (G18): named \"Show article\", no glyph in its name").toHaveAccessibleName("Show article")
      expect(await chevron(), "LAB PARITY (G18): its chevron drawn (two sides of a turned box), out of the accessibility tree").toEqual(["none", "solid", "solid", true])
      await press(page, "[data-card-article]", "Show article", false)
      await expect(pill, "LAB PARITY (G18): then \"Hide article\"").toHaveAccessibleName("Hide article")
    })
  })
}

for (const v of [{ w: 1440, h: 900 }, { w: 390, h: 844 }]) {
  test.describe(`keyboard ${v.w}x${v.h}`, () => {
    test.use({ viewport: { width: v.w, height: v.h } })

    test(`keyboard: from the ✕ the next stop is the card's Show; no Tab stop leads to the list; the sidebar behind is out of the Tab order (${v.w}x${v.h})`, async ({ page }) => {
      const j = await cards(page)
      await open(page, j, false)
      const inert = await page.evaluate(() => [".ng-explorer-tools", ".ng-learning-list"].map((s) => (document.querySelector(s) as HTMLElement).inert))
      expect(inert, "the dimmed sidebar is inert while practising").toEqual([true, true])
      const walk = await tabWalk(page)
      test.info().annotations.push({ type: "tab-walk", description: walk.map((x) => x.what).join(" → ") })
      expect(walk.length, "premise: the walk has stops in the drawer").toBeGreaterThan(0)
      expect([walk[0].card, walk[0].what], "U280 d: the next Tab stop after the ✕ is the card's own control, its Show (the bar's middle, `.mr`), not its header").toEqual([true, "button.mr"])
      expect(walk.filter((x) => x.list).map((x) => x.what), "U280 d: no Tab stop from the ✕ to the end of the drawer is a control of the list").toEqual([])
      // Enter and Space on the card do what they do on a card, never the list (the re-check's R5: the line had no press after it;
      // green on 417f86355's build too, a pin of what held): ⏎ on the card's Show shows its answer, then Space; after each the
      // list is not shown, none of its controls is on screen, and the card is still open
      const before = await page.evaluate(() => !!(window as W).__neural._session.list)
      expect(before, "premise: no list").toBe(false)
      const onCard = () => page.evaluate(() => ({ list: !!(window as W).__neural._session.list, card: document.querySelectorAll("[data-master-card]").length,
        dock: !!(document.querySelector("[data-master-dock]") as HTMLElement | null)?.offsetParent }))
      await page.locator("[data-master-dock] .mr").focus()
      await barTakes(page); await page.keyboard.press("Enter")
      await expect(page.locator("[data-master-dock] [data-mini-got]"), "R5: ⏎ on the card's Show shows its answer, as on a card").toBeVisible()
      expect(await onCard(), "R5: after ⏎ on the card, no list: the card is still open").toEqual({ list: false, card: 1, dock: true })
      expect(await listOnScreen(page), "R5: after ⏎ on the card, no control of the list is on screen").toEqual([])
      await barTakes(page); await page.keyboard.press("Space")
      await page.waitForTimeout(300)
      expect(await onCard(), "R5: after Space on the card, no list: the card is still open").toEqual({ list: false, card: 1, dock: true })
      expect(await listOnScreen(page), "R5: after Space on the card, no control of the list is on screen").toEqual([])
      // the fold (the head's own press, by the keyboard) gives the sidebar back: no longer inert
      await page.locator(".ng-drawer-brand").focus()
      await barTakes(page); await page.keyboard.press("Enter")
      await expect(page.locator("[data-practice-page]"), "the head folds the card").toHaveCount(0)
      expect(await page.evaluate(() => (document.querySelector(".ng-learning-list") as HTMLElement).inert), "the sidebar is live again once the card folds").toBe(false)
    })
  })
}

/** R2 (the re-check of PR #526): the card's header took no pointer, touch or Tab (U280 d), but it was still a <button> a screen
 *  reader could reach and activate, and the rows' one handler (app.src.jsx `_masterSkeleton`'s `rowsEl.onclick`) ran `_masterGo`
 *  for it: the player's move set (`s.moved`), and on a place whose cloze is done its first unanswered card opened. Its activation
 *  is `el.click()` (what a screen reader's does); its announcement is Chrome's own accessibility tree (CDP), since Playwright
 *  1.61's `ariaSnapshot` does not model `inert` (measured: it lists an inert button) and `page.accessibility` is gone */
const note = (what: string, v: unknown) => { test.info().annotations.push({ type: "measured", description: what + " " + JSON.stringify(v) }); console.log("MEASURED " + what + " " + JSON.stringify(v)) }
const axHeader = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page)
  try {
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 })
    const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: TITLE })
    const { node } = await cdp.send("DOM.describeNode", { nodeId })
    const { nodes } = await cdp.send("Accessibility.getFullAXTree")
    const place = await page.evaluate((sel) => (document.querySelector(sel)!.querySelector(".ng-mname")?.textContent || "").trim(), TITLE)
    return { header: nodes.filter((n: any) => n.backendDOMNodeId === node.backendNodeId)
      .map((n: any) => ({ role: n.role && n.role.value, name: n.name && n.name.value, ignored: !!n.ignored, why: (n.ignoredReasons || []).map((r: any) => r.name) })),
      // where else the place's name is announced (not the header): measured, for what a screen reader still hears of the place
      elsewhere: nodes.filter((n: any) => n.backendDOMNodeId !== node.backendNodeId && !n.ignored && n.name && typeof n.name.value === "string" && place && n.name.value.includes(place))
        .map((n: any) => (n.role && n.role.value) + ": " + n.name.value) }
  } finally { await cdp.detach() }
}
test.describe("R2, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("R2: the card's header is no button to assistive tech: its activation changes nothing, and the accessibility tree has no button for it", async ({ page }) => {
    const j = await cards(page)
    await open(page, j, false)
    const h = await header(page)
    expect([h.seat !== null, h.shown], "premise: the open place's row heads the card").toEqual([true, true])
    const at = () => page.evaluate(() => { const a = (window as W).__neural, s = a._session; return { list: !!s.list, face: a._practiceFace(s), cz: s.czOpen ?? null, moved: !!s.moved } })
    const before = { at: await at(), kept: await kept(page) }
    expect(before.at.moved, "premise: the player has not moved yet").toBe(false)
    await page.evaluate((sel) => (document.querySelector(sel) as HTMLElement).click(), TITLE)
    await j.advance(300)
    const after = { at: await at(), kept: await kept(page) }
    note("R2 the header's el.click():", { before: before.at, after: after.at })
    expect.soft(after, "R2: the header's activation changes nothing: the same card, `s.moved` unchanged, nothing written").toEqual(before)
    const ax = await axHeader(page)
    note("R2 the header in Chrome's accessibility tree:", ax)
    expect.soft(ax.header.filter((n: any) => !n.ignored && n.role === "button"), "R2: no button for the header in the accessibility tree").toEqual([])
  })
})

/** the "Guess the moves" card's place line (LAB PARITY, G8; the lab's #50, cloze-blurred: "always on one line: its size steps
 *  down from the question's until it fits (never under 12px)"): it fits (no ellipsis), at a size from 18 down to 12, its height
 *  its text's own (1.35 × its size); no ⌄ beside it and nothing in it to press (U280 d) */
const FITS = { fits: true, size: true, line: true, press: 0 }
const placeLine = (page: Page) => page.evaluate(() => {
  const w = document.querySelector("[data-cloze] .mx-where") as HTMLElement, t = w.firstElementChild as HTMLElement
  const px = parseFloat(getComputedStyle(w).fontSize)
  return { fit: { fits: t.scrollWidth <= t.clientWidth + 1, size: px >= 12 && px <= 18, line: Math.abs(w.getBoundingClientRect().height - px * 1.35) < 1, press: w.querySelectorAll("button,[data-master-unfold],[tabindex]").length },
    px, text: w.textContent, width: t.clientWidth }
})

test.describe("a Guess the moves card", () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test("its place line names the place and leads nowhere: no ⌄, no list from the card (U280 d)", async ({ page }) => {
    const j = await moves(page)
    await open(page, j, false, true)
    const at = await page.evaluate(() => ({ where: (document.querySelector("[data-cloze] .mx-where") as HTMLElement).textContent, header: !!(document.querySelector("[data-master-row][data-on]") as HTMLElement | null)?.offsetParent,
      unfold: document.querySelectorAll("[data-master-unfold]").length }))
    expect(at.header, "premise: the header is hidden on a Guess the moves card (#78)").toBe(false)
    expect(at.where, "the place line's words").toMatch(/^from .+\?$/)
    expect(at.unfold, "U280 d: no ⌄ on the place line").toBe(0)
    expect((await placeLine(page)).fit, "LAB PARITY (G8): the place line on one line at 18 px down to 12 (#50); nothing in it to press (U280 d)").toEqual(FITS)
    expect(await listOnScreen(page), "U280 d: no control of the list is on screen while the cloze is open").toEqual([])
    const walk = await tabWalk(page)
    expect(walk.filter((x) => x.list).map((x) => x.what), "U280 d: no Tab stop leads to the list").toEqual([])
  })
})

test.describe("a Guess the moves card at 390x631, its place a long one", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })

  test("LAB PARITY (G8): \"from Standing Position Bottom?\" on one line, the line's whole width its own (U280 d)", async ({ page }) => {
    // moves due at Standing Position, bottom, itself (six of its dealt moves, no card answered): the day's first place on either
    // side of the price's race, so its cloze is the first ask whether the value is priced before the press (the page opens on the
    // priced plan's first place, as the button does) or lands after the card opened (the late swap opens the same place since
    // v1.400.0's landing fix); both sides forced, 3 of 3 each (14 Dec). Its line is 261 px at 18 px (measured 10 Dec, and 14 Dec)
    const j = await moves(page, ["Standing Position|Bottom"])
    await open(page, j, true, true)
    const seat = await page.evaluate(() => (window as W).__neural._session.czOpen as string)
    expect(seat, "premise: the cloze asks at Standing Position, bottom").toBe("Standing Position|Bottom")
    const p = await placeLine(page)
    test.info().annotations.push({ type: "place-line", description: `${p.px} px in ${p.width} px` })
    expect(p.text, "premise: its words").toBe("from Standing Position Bottom?")
    expect(p.fit, "LAB PARITY (G8): the long place line on one line at 18 px down to 12, nothing in it to press (U280 d)").toEqual(FITS)
  })
})
