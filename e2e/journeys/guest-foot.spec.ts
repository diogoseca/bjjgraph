import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { barTakes, journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/**
 * A GUEST'S FOOT OF THE SIDEBAR (v1.418.0, the owner's pick of three drawings, 23 Dec 2026): `_paintBadgeCta` in app.src.jsx, the
 * `[data-guest]` rules in helmet.html. The button "Create account" on top with "Log in" beside it, the day's goal in the place of
 * the word "Guest", then the last line. What this file proves in the built app, by touch at 390x631 and by mouse at
 * 1280x800:
 *   1. the order, top to bottom and left to right, every control its own at nine points and whole on the screen, no two of them
 *      sharing a pixel, the word Guest and what you know not drawn, the last line under the goal and out to the right edge, the avatar grey; and each of the five
 *      presses does what it says (the account form, the log-in form, Settings on Account, Settings on General, Master the game);
 *   2. what it says: "0 of 20 today" to a new guest and nothing more; "Kept in this browser only" once something is stored; "Not
 *      saving on this device", amber, the moment a write is refused, gone with the next that succeeds; and the belt's save line
 *      never stands in the foot, the number shown or not (the button is there in its place);
 *   3. Master the game open: the foot of v1.409.0 as it was, with no button (its boxes and words, measured on that build), and the
 *      guest's again when the card folds;
 *   4. signed in: every box, colour and font of the foot as v1.416.3 drew it, and no button; signed out, the guest's foot is back;
 *   5. (1280x800) with Master the game open, Log in and then Save: a whole 44 px target, which ends before the last line begins.
 * What the guest's foot no longer says ("N mastered · N moves") is in Settings, Account: sidebar-foot.spec.ts claim 1.
 * The account being verified wears the second foot for that moment: a rule, tests/list_door.test.mjs.
 *
 * MUTANTS: see the table at the end of this file.
 */

type W = any
const SERVED = resolve(__dirname, "../../source/public/static/neural")
const VIEWS = [{ name: "390x631 touch", viewport: { width: 390, height: 631 }, touch: true }, { name: "1280x800 mouse", viewport: { width: 1280, height: 800 }, touch: false }]
const DAY = 20402

async function press(page: Page, sel: string, what: string, touch: boolean) {
  await barTakes(page)
  const at = await page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.getClientRects().length)
    if (!el) return null
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return top && (top === el || el.contains(top)) ? { x, y } : null
  }, sel)
  expect(at, `${what}: on the screen, and what a press at its centre reaches`).not.toBeNull()
  if (touch) await page.touchscreen.tap(at!.x, at!.y); else await page.mouse.click(at!.x, at!.y)
}
async function boot(page: Page, opts: W = {}, day = DAY) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, day)
  const j = journey(page)
  await j.boot("/", opts)
  await page.waitForFunction(() => { const a = (window as W).__neural; return !!a?._progressLoaded && !!a?.nodes?.length && !!a?.flashcards?.decks })
  return j
}
async function openDrawer(page: Page, touch: boolean) {
  if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, ".ng-logo", "the drawer icon", touch)
  await expect(page.locator(".ngAcctChip")).toBeVisible()
  await page.waitForTimeout(350)   // the drawer's own entry
}
const settingsOn = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, m = a.modalRef.current as HTMLElement; return m && m.style.display === "flex" ? a._settingsTab : null })
const shut = (page: Page) => page.evaluate(() => (window as W).__neural.closeModal())
/** the foot's words: the goal's line, what stands under its thread, and whether each is drawn */
const words = (page: Page) => page.evaluate(() => {
  const q = (s: string) => document.querySelector(".ng-acctwrap " + s) as HTMLElement, on = (e: HTMLElement) => e.getClientRects().length > 0 && e.getBoundingClientRect().width > 0
  const kept = q("[data-goal-kept]")
  return { guest: q("").hasAttribute("data-guest"), join: on(q(".ng-join")) ? q(".ng-join").textContent : null, link: on(q(".ngSignupCta")) ? q(".ngSignupCta").textContent : null,
    goal: q("[data-goal-line]").innerText, kept: on(kept) ? kept.innerText : "", amber: on(kept) && getComputedStyle(kept).color === "rgb(233, 189, 112)", lines: document.querySelectorAll(".ng-acctwrap [data-save-line]").length }
})
/** the foot measured: every control's box and how many of nine points inside it are its own (4 px in: a corner rounded by 12 px is not
 *  the button), and every word drawn that is wider than its own box (its letters measured, since a hit area widens scrollWidth) */
const measure = (page: Page) => page.evaluate(() => {
  const D = (document.querySelector(".ng-drill") as HTMLElement).getBoundingClientRect(), F = document.querySelector(".ng-acctwrap") as HTMLElement
  const one = (what: string, s: string) => {
    const el = F.querySelector(s) as HTMLElement, r = el.getBoundingClientRect(); let own = 0
    for (const x of [r.left + 4, r.left + r.width / 2, r.right - 4]) for (const y of [r.top + 4, r.top + r.height / 2, r.bottom - 4]) { const t = document.elementFromPoint(x, y); if (t && (t === el || el.contains(t))) own++ }
    return { what, l: r.left - D.left, t: r.top, r: r.right - D.left, b: r.bottom, own }
  }
  const parts = [one("Create account", ".ng-join"), one("Log in", ".ngSignupCta"), one("the avatar", ".ngAcctChip"), one("the goal", ".ng-goal-go"), one("the cog", ".ng-you-cog"),
    ...["feedback", "terms", "privacy", "contact"].map((x) => one(x, `[data-last="${x}"]`)), one("GitHub", "[data-gh-chip]")]
  const cut = [...F.querySelectorAll(".ng-join, .ngSignupCta, .ng-goal-line, small, .ng-last>*")].filter((e) => e.getBoundingClientRect().width > 0).map((e) => {
    const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(), r = e.getBoundingClientRect()
    return { says: e.textContent, over: t.right > r.right + 1 || t.left < r.left - 1 } })
  if (cut.length < 7) throw Error("the words of the foot were not found: " + JSON.stringify(cut))
  const name = F.querySelector(".ng-badge-who") as HTMLElement
  return { parts, drawer: { w: D.width, bottom: D.bottom, screen: innerHeight }, foot: { t: F.getBoundingClientRect().top, h: F.offsetHeight, clipped: F.scrollHeight > F.clientHeight }, cut: cut.filter((c) => c.over).map((c) => c.says), name: Math.round(name.getBoundingClientRect().width) }
})

for (const v of VIEWS) test.describe(v.name, () => {
  test.use({ viewport: v.viewport, hasTouch: v.touch, isMobile: v.touch })

  test(`1. the button with Log in beside it, the goal in the name's place, the links; each press does what it says (${v.name})`, async ({ page }) => {
    await boot(page)
    await openDrawer(page, v.touch)
    expect(await words(page), "a new guest's foot").toEqual({ guest: true, join: "Create account", link: "Log in", goal: "0 of 20 today", kept: "", amber: false, lines: 0 })
    const m = await measure(page), at = Object.fromEntries(m.parts.map((p) => [p.what, p]))
    for (const p of m.parts) {
      expect(p.own, `${p.what}: all nine points of its box are its own ${JSON.stringify(p)}`).toBe(9)
      expect([p.l >= 0, p.r <= m.drawer.w, p.b <= m.drawer.screen], `${p.what}: whole inside the drawer`).toEqual([true, true, true])
    }
    expect(m.cut, "no word is cut").toEqual([])
    expect(m.foot.clipped, "the foot has its full height").toBe(false)
    expect(m.name, "the word Guest is not drawn (it stays the avatar's name)").toBe(0)
    await expect(page.locator(".ngAcctChip"), "the avatar's button is still named").toHaveAccessibleName(/Guest/)
    const join = at["Create account"], log = at["Log in"], av = at["the avatar"], goal = at["the goal"], cog = at["the cog"]
    expect(join.b - join.t, "the button is a 44 px target").toBe(44)
    expect(log.l - join.r, "Log in beside it, on its right").toBeGreaterThanOrEqual(8)
    expect((log.t + log.b) / 2, "and at its middle").toBeCloseTo((join.t + join.b) / 2, 0)
    expect(av.t, "the avatar's row under the button").toBeGreaterThan(join.b)
    expect([goal.l > av.r, goal.r < cog.l, goal.t, goal.b], "the goal between the avatar and the cog, on their row").toEqual([true, true, av.t, av.b])
    expect(goal.r - goal.l, "wide enough to press and to read").toBeGreaterThan(150)
    expect(at.feedback.t, "the links under the row").toBeGreaterThanOrEqual(av.b)
    expect(at.feedback.l, "from the goal's own left edge").toBe(goal.l)
    expect(Math.round(at.GitHub.r), "to the button row's right edge").toBe(Math.round(cog.r))
    expect(await page.locator(".ngAcctChip .ng-badge-av").evaluate((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.backgroundImage, c.color] }), "a guest's avatar is quiet").toEqual(["rgb(38, 45, 68)", "none", "rgb(199, 205, 224)"])
    // the word's 44 px target ends where the button's begins
    const reach = await page.evaluate(() => { const c = document.querySelector(".ngSignupCta") as HTMLElement, r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
      return [[x, y - 21], [x, y + 21], [x - 21, y], [x + 21, y]].map(([a, b]) => { const t = document.elementFromPoint(a, b); return !!t && (t === c || c.contains(t)) }) })
    expect(reach, "Log in is a 44 px target").toEqual([true, true, true, true])

    await press(page, ".ng-join", "Create account", v.touch)
    await expect(page.locator(".ng-modal"), "the account form").toContainText("Create your account"); await shut(page)
    await press(page, ".ngSignupCta", "Log in", v.touch)
    await expect(page.locator(".ng-modal"), "the log-in form").toContainText("Welcome back"); await shut(page)
    await press(page, ".ngAcctChip", "the avatar", v.touch)
    await expect.poll(() => settingsOn(page), { message: "the avatar opens Settings on Account" }).toBe("account"); await shut(page)
    await press(page, ".ng-you-cog", "the cog", v.touch)
    await expect.poll(() => settingsOn(page), { message: "the cog opens Settings on General" }).toBe("app"); await shut(page)
    await press(page, ".ng-goal-go", "the goal", v.touch)
    await expect(page.locator(".ng-drill[data-practice-page]"), "the goal opens Master the game").toHaveCount(1)
  })

  test(`2. where the cards are kept, once there are any; a refused write says so at once; and no save line in the foot (${v.name})`, async ({ page }) => {
    // the rating fixture's record, its answers all of today: the first day the number shows, which is the day the belt's line is owed
    const { ratingFixture } = await import("../../tests/_rating_fixture.mjs")
    const fx = ratingFixture(SERVED), blob = JSON.parse(JSON.stringify(fx.blob))
    delete blob.lists; delete blob.days; delete blob.rollDays
    for (const cards of Object.values(blob.srs || {}) as W[]) for (const c of Object.values(cards) as W[]) if (Array.isArray(c)) c[2] = fx.day
    for (const seat of Object.values(blob.moves || {}) as W[]) for (const r of Object.values(seat) as W[]) if (Array.isArray(r)) r[2] = fx.day
    await boot(page, { initialState: blob }, fx.day)
    await openDrawer(page, v.touch)
    await expect(page.locator(".ngAcctChip .ng-you-av"), "premise: the number shows, on the day the belt's line is owed").toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
    await page.waitForTimeout(400)
    const w = await words(page)
    expect(w, "kept here, the link still Log in, and no save line").toMatchObject({ guest: true, join: "Create account", link: "Log in", kept: "Kept in this browser only", amber: false, lines: 0 })
    // read after the claim: a line that did stand there would have spent its day, and this would speak first
    expect(await page.evaluate(() => { const a = (window as W).__neural; return [a._saveLineOk(), a._saveLineFree("belt"), a._saveLater()] }), "premise: nothing else held the line back").toEqual([true, true, false])
    expect(w.goal, "today's answers of the goal").toMatch(/^\d+ of 20 today$/)
    const m = await measure(page)
    expect(m.cut, "no word is cut").toEqual([])
    for (const p of m.parts) expect(p.own, `${p.what}: all nine points of its box are its own ${JSON.stringify(p)}`).toBe(9)
    const read = await page.evaluate(() => {
      const a = (window as W).__neural, put = Storage.prototype.setItem, k = document.querySelector("[data-goal-kept]") as HTMLElement
      Storage.prototype.setItem = function () { throw new DOMException("full", "QuotaExceededError") }
      try { a._flushSave() } finally { Storage.prototype.setItem = put }
      const refused = { text: k.innerText, amber: getComputedStyle(k).color }
      a._flushSave()
      return { refused, after: k.innerText }
    })
    expect(read, "a refused write, said at once in amber; the next that is stored clears it").toEqual({ refused: { text: "Not saving on this device", amber: "rgb(233, 189, 112)" }, after: "Kept in this browser only" })
  })

  test(`3. Master the game open: the foot as it was, without the button; folded, the guest's again (${v.name})`, async ({ page }) => {
    await boot(page)
    await openDrawer(page, v.touch)
    const rest = await measure(page)
    await press(page, ".ng-goal-go", "the goal", v.touch)
    await expect(page.locator(".ng-drill[data-practice-page]"), "premise: Master the game is open").toHaveCount(1)
    await expect(page.locator("[data-goal-line]"), "premise: the slab knows it").toHaveText(/^0 of 20 a day/)
    const w = await words(page)
    expect([w.guest, w.join, w.kept, w.lines], "no button, and the slab its full self").toEqual([false, null, "", 0])
    const slab = await page.evaluate(() => { const D = (document.querySelector(".ng-drill") as HTMLElement).getBoundingClientRect(), r = document.querySelector(".ng-goal-go")!.getBoundingClientRect(), g = getComputedStyle(document.querySelector(".ng-goal")!)
      return { l: r.left - D.left, right: D.right - r.right, h: r.height, pos: g.position } })
    expect([slab.l, slab.h, slab.pos], "the slab across the foot from its left edge, 44 px, as before").toEqual([12, 44, "static"])
    expect(slab.right >= 12 && slab.right <= 13, `to its right edge, the drawer's border aside (${slab.right})`).toBe(true)
    await press(page, ".ng-goal-go", "the slab, which folds the card", v.touch)
    await expect(page.locator(".ng-drill[data-practice-page]")).toHaveCount(0)
    await expect(page.locator(".ng-acctwrap[data-guest] .ng-join"), "the guest's foot again").toBeVisible()
    await page.waitForTimeout(400)
    expect((await measure(page)).parts, "to the pixel").toEqual(rest.parts)
  })

  // THE LAST LINE'S AIR (sidebar-foot.spec.ts 7 read this on the resting foot until the link moved up beside the button): under Master
  // the game the link still stands on the badge's row with the last line below it, and the 12 px between them keep its 44 px target whole.
  // By mouse alone: on a phone the practice card covers this row, as it did before
  if (!v.touch) test(`5. Master the game open: Log in, then Save, a whole 44 px target over the last line (${v.name})`, async ({ page }) => {
    await boot(page)
    await openDrawer(page, v.touch)
    await press(page, ".ng-goal-go", "the goal", v.touch)
    await expect(page.locator(".ng-drill[data-practice-page]"), "premise: Master the game is open").toHaveCount(1)
    for (const says of ["Log in", "Save"]) {
      // one card's answer stored: what turns the link into Save (`_paintBadgeCta`)
      if (says === "Save") await page.evaluate((day) => { const a = (window as W).__neural; a.srs = { ...(a.srs || {}), "Mount|Top": { "a card": [1, 2.5, day, 1] } }; a._paintBadge() }, DAY - 1)
      await expect(page.locator(".ngSignupCta"), "premise: the link's words").toHaveText(says)
      await page.waitForTimeout(400)
      const link = await page.evaluate(() => {
        const el = document.querySelector(".ngSignupCta") as HTMLElement, c = el.getBoundingClientRect(), x0 = c.left + c.width / 2, y0 = c.top + c.height / 2
        const hw = Math.max(c.width + 8, 44) / 2; let own = 0   // the target: `.ngSignupCta::after`; its points 1 px in
        for (const x of [x0 - hw + 1, x0, x0 + hw - 1]) for (const y of [y0 - 21, y0, y0 + 21]) { const t = document.elementFromPoint(x, y); if (t && (t === el || el.contains(t))) own++ }
        return { own, air: document.querySelector(".ng-last")!.getBoundingClientRect().top - (y0 + 22) }
      })
      expect(link.own, `${says}: all nine points of its 44 px target are its own ${JSON.stringify(link)}`).toBe(9)
      expect(link.air, `${says}: its target ends before the last line begins`).toBeGreaterThanOrEqual(0)
    }
  })

  test(`4. signed in: the foot v1.416.3 drew, to its boxes, colours and fonts, and no button; signed out, the guest's is back (${v.name})`, async ({ page }) => {
    await boot(page, { beforeNavigate: beforeNeuralAuthNavigate })
    await waitNeuralAuthOwner(page, null)
    await openDrawer(page, v.touch)
    await expect(page.locator(".ng-acctwrap[data-guest] .ng-join"), "premise: a guest, with the button").toBeVisible()
    await signInNeuralAuthSDK(page, "guest-foot-a", { email: "player@example.com", name: "Player" })
    await openDrawer(page, v.touch)
    await expect(page.locator(".ngAcctChip b")).toHaveText("Player")
    expect(await page.evaluate(FOOT), "every part of the signed-in foot").toEqual(SIGNED_IN[v.touch ? "phone" : "pc"])
    await page.evaluate(() => (window as W).__bjjAuth.signOut())
    await waitNeuralAuthOwner(page, null)
    await openDrawer(page, v.touch)
    expect((await words(page)).guest, "signed out: the guest's foot").toBe(true)
    await expect(page.locator(".ng-acctwrap .ng-join")).toBeVisible()
  })
})

/** the foot as drawn: each part's box from the drawer's corner and the paint that shows; of a word of the last line the paint alone,
 *  since its box is its letters' own, which differ with the machine's font (one function, so the numbers below can be
 *  read again off any build: they are v1.416.3's own, measured on dev e2c090ceb before this change) */
const FOOT = `(() => {
  const D = document.querySelector(".ng-drill").getBoundingClientRect(), F = document.querySelector(".ng-acctwrap"), n = (x) => Math.round(x * 10) / 10
  const out = {}
  for (const s of ["", ".ng-goal", ".ng-goal-go", ".ng-goal-line", ".ng-goal-thr", ".ng-goal-play svg", ".ng-you", ".ngAcctChip", ".ng-badge-av", ".ng-badge-who", ".ng-badge-who b", ".ngSignupCta", ".ng-you-cog", ".ng-last", ".ng-last [data-last=feedback]", ".ng-last [data-gh-chip]"]) {
    const e = s ? F.querySelector(s) : F, r = e.getBoundingClientRect(), c = getComputedStyle(e)
    out[s || "foot"] = e.getClientRects().length ? [...(s.includes("[") ? [] : [n(r.left - D.left), n(D.bottom - r.top), n(r.width), n(r.height)]), c.color, c.fontSize + " " + c.fontWeight, c.backgroundColor, c.backgroundImage, c.boxShadow, c.position].join(" | ") : "not drawn"
  }
  out.goal = F.querySelector("[data-goal-line]").innerText
  out.join = F.querySelector(".ng-join") ? F.querySelector(".ng-join").getClientRects().length : 0
  return out
})()`
const SIGNED_IN: W = {
  phone: {
    "foot": "0 | 155 | 342.2 | 155 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | linear-gradient(rgba(15, 17, 30, 0.2), rgba(15, 17, 30, 0.6)) | none | static",
    ".ng-goal": "12 | 146 | 318.2 | 44 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-goal-go": "12 | 146 | 318.2 | 44 | rgb(168, 168, 168) | 13.3333px 400 | rgba(255, 255, 255, 0.035) | none | none | relative",
    ".ng-goal-line": "25 | 139 | 255.2 | 16 | rgb(154, 162, 189) | 13px 500 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-goal-thr": "25 | 117 | 255.2 | 3 | rgb(168, 168, 168) | 13.3333px 400 | rgba(255, 255, 255, 0.07) | none | none | relative",
    ".ng-goal-play svg": "297.7 | 135 | 20 | 20 | rgb(203, 212, 230) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-you": "12 | 96 | 318.2 | 48 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | none | none | relative",
    ".ngAcctChip": "12 | 96 | 274.2 | 48 | rgb(168, 168, 168) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-badge-av": "17 | 96 | 38 | 38 | rgb(255, 255, 255) | 15px 700 | rgba(0, 0, 0, 0) | linear-gradient(135deg, rgb(31, 138, 91), rgb(42, 111, 219)) | rgba(0, 0, 0, 0.32) 0px 0px 0px 1px, rgba(0, 0, 0, 0.3) 0px 0px 3px 1px | absolute",
    ".ng-badge-who": "70 | 81 | 216.2 | 18 | rgb(168, 168, 168) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-badge-who b": "70 | 81 | 216.2 | 18 | rgb(240, 242, 250) | 14px 700 | rgba(0, 0, 0, 0) | none | none | static",
    ".ngSignupCta": "not drawn",
    ".ng-you-cog": "296.2 | 89 | 34 | 34 | rgb(199, 205, 224) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | relative",
    ".ng-last": "70 | 36 | 260 | 24 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | none | none | absolute",
    ".ng-last [data-last=feedback]": "rgb(126, 138, 163) | 12px 500 | rgba(0, 0, 0, 0) | none | none | relative",
    ".ng-last [data-gh-chip]": "rgb(126, 138, 163) | 12px 500 | rgba(0, 0, 0, 0) | none | none | relative",
    "goal": "0 of 20 · reach today's goal",
    "join": 0,
  },
  pc: {
    "foot": "0 | 155 | 359 | 155 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | linear-gradient(rgba(15, 17, 30, 0.2), rgba(15, 17, 30, 0.6)) | none | static",
    ".ng-goal": "12 | 146 | 335 | 44 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-goal-go": "12 | 146 | 335 | 44 | rgb(168, 168, 168) | 13.3333px 400 | rgba(255, 255, 255, 0.035) | none | none | relative",
    ".ng-goal-line": "25 | 139 | 272 | 16 | rgb(154, 162, 189) | 13px 500 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-goal-thr": "25 | 117 | 272 | 3 | rgb(168, 168, 168) | 13.3333px 400 | rgba(255, 255, 255, 0.07) | none | none | relative",
    ".ng-goal-play svg": "314.5 | 135 | 20 | 20 | rgb(203, 212, 230) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-you": "12 | 96 | 335 | 48 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | none | none | relative",
    ".ngAcctChip": "12 | 96 | 291 | 48 | rgb(168, 168, 168) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-badge-av": "17 | 96 | 38 | 38 | rgb(255, 255, 255) | 15px 700 | rgba(0, 0, 0, 0) | linear-gradient(135deg, rgb(31, 138, 91), rgb(42, 111, 219)) | rgba(0, 0, 0, 0.32) 0px 0px 0px 1px, rgba(0, 0, 0, 0.3) 0px 0px 3px 1px | absolute",
    ".ng-badge-who": "70 | 81 | 233 | 18 | rgb(168, 168, 168) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | static",
    ".ng-badge-who b": "70 | 81 | 233 | 18 | rgb(240, 242, 250) | 14px 700 | rgba(0, 0, 0, 0) | none | none | static",
    ".ngSignupCta": "not drawn",
    ".ng-you-cog": "313 | 89 | 34 | 34 | rgb(199, 205, 224) | 13.3333px 400 | rgba(0, 0, 0, 0) | none | none | relative",
    ".ng-last": "70 | 36 | 260 | 24 | rgb(168, 168, 168) | 16px 400 | rgba(0, 0, 0, 0) | none | none | absolute",
    ".ng-last [data-last=feedback]": "rgb(126, 138, 163) | 12px 500 | rgba(0, 0, 0, 0) | none | none | relative",
    ".ng-last [data-gh-chip]": "rgb(126, 138, 163) | 12px 500 | rgba(0, 0, 0, 0) | none | none | relative",
    "goal": "0 of 20 · reach today's goal",
    "join": 0,
  },
}

/*
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs, in the built app; each red at its own claim, against a green run of the same test):
 *   guest-foot-join           the button opens the log-in form                                   1  "the account form"
 *   guest-foot-link-under     Log in back over the button                                        1  "Log in beside it, on its right"
 *   guest-foot-goal-under     the goal begins under the avatar                                   1  "all nine points of its box"
 *   guest-foot-links          the last line keeps the signed-in foot's width                     1  "to the button row's right edge"
 *   guest-foot-avatar         the quiet grey laid under the blue instead of in its place         1  "a guest's avatar is quiet"
 *   guest-foot-kept           nothing says where the cards are kept                              2  "kept here, the link still Log in, …"
 *   guest-foot-belt-line      the belt's line asked for with no belt row on screen, in the foot  2  "… and no save line"
 *   guest-foot-refused        a refused write repaints the card's words alone                    2  "a refused write, said at once in amber"
 *   guest-foot-practice       the guest's foot stays under Master the game                       3  "no button, and the slab its full self"
 *   guest-foot-signed-button  the button is drawn for everyone                                   4  "every part of the signed-in foot"
 *   guest-foot-signed-moved   a guest's type size on everyone's goal                             4  "every part of the signed-in foot"
 *   foot-air                  the last line flush under the badge's row                          5  "all nine points of its 44 px target"
 * SURVIVED ONCE, and why: the avatar's rule with a looser selector (it still wins, being the later rule: the same picture), and the
 * belt line's place without its ask (never reached with no belt row). foot-air ran signed in, where nothing stands over the line.
 */
