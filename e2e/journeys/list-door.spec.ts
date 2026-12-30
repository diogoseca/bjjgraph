import { expect, test, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { barTakes, journey, type PayloadRule } from "../dsl"
import { installNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/**
 * LISTS ARE KEPT IN A FREE ACCOUNT (v1.418.0, the owner's decision, 23 Dec 2026): `_listDoor`, `_listBack` in app.src.jsx.
 *
 * A guest whose device holds no list meets the door where the list menu opens: one line, "Create a free account", "Not now". What
 * this file proves in the built app, by touch at 390x631 and by mouse at 1280x800:
 *   1. the door stands at a technique's star and at the + beside Your lists; "Not now" shuts it and WRITES NOTHING (every key of
 *      the browser's storage byte for byte), makes no list, and the next press asks again;
 *   2. an account signed in to from the door, by email, without leaving the page: the menu opens again FOR THE SAME TECHNIQUE, and
 *      Create files it there; what the guest had practised is in the account's cloud with it;
 *   3. the same through Google, which leaves the page and comes back to the front door: the page is open again, and the menu;
 *   4. a device that already holds a list never meets it: the star and the + do what they did, unasked, and the list, its
 *      technique and the practice are all in the account after a sign-in;
 *   5. a class received over a link is shown, whole, to a guest; Save meets the door; "Not now" leaves the class where it is; and a
 *      log-in from that door keeps it by itself (v1.418.2), in the account, once; an account that holds it already gets no second copy;
 *   6. the menu given back after a sign-in STAYS when the decks land under it (the reader of #587, fault 1: the panel's rebuild shut
 *      it in 15 of 33 returns), and hangs from the map's star, which on half the seats carries the seat's own id (fault 2);
 *   7. with no star of the technique on screen it opens in the middle;
 *   8. the class of 5 through Google, beside the account's own two lists, and the link loaded again after;
 *   9. the same by a sign-up whose mail is answered on a page loaded since; Not now, a form closed and a pull that fails keep nothing;
 *  10. the form's own small controls take a press over 44 px (390x631, 320x568, 1280x800);
 *  11. the first search builds its list again when the alias file lands, and the door opened before that stays as the next cards land,
 *      moved to its star's new place, the star saying that its menu is open;
 *  12. a class refused while the mail of a sign-up is out is not kept by the confirmation;
 *  13. the door of 5 stays too when the drawer's list is built again under it (the concepts' index lands) and the next cards land;
 *  14. the class open in two tabs, kept from the first by a log-in: the second, still a guest's, keeps no second copy of it (v1.424.5);
 *  15. the class of 5 with a link in a technique's article followed first, so that the page is no longer its link: kept by the log-in all the same.
 *  16. Save on an account's own page before its lists have come, the class among them, kept on another device and added to since: the button
 *      says "Saving…", nothing is made meanwhile, and then it is found there, no second copy;
 *  17. one class kept in one tab, another refused in a second one: the first class's link, opened again, shows its list and offers nothing;
 *  18. a file of the drawer's that lands late (its concepts, aliases, systems) builds its list again: the button that had the focus has it again.
 * WHO MEETS IT (a build with no accounts, an account played offline, a sign-in being verified) and which tab the menu opens in are
 * rules, in tests/list_door.test.mjs.
 *
 * HARNESS: the synthetic SDK of e2e/fixtures/neural-auth-sdk.ts, which also gives this keyless build an account service
 * (`__SUPABASE_URL`): without one there is no door, so every other list journey here meets the menu as before. DEPLOYS ARE KEYED:
 * a @curated journey that makes a guest's first list by hand must sign in first (share-lists.spec.ts "the + beside Your lists").
 * Added to the SDK here: a log-in by email, and Google's round trip as signin-return.spec.ts has it. NOT HERE: Supabase, Google,
 * the mail of a sign-up itself (9 answers it with the session it would bring; which tab hears it is a rule in the units).
 *
 * MUTANTS: see the table at the end of this file.
 */

type W = any
const PUBLIC = resolve(__dirname, "../../source/public")
const A = "list-door-a", READY = '[data-reader][data-reader-ready="true"]'
const VIEWS = [{ name: "390x631 touch", viewport: { width: 390, height: 631 }, touch: true }, { name: "1280x800 mouse", viewport: { width: 1280, height: 800 }, touch: false }]
const DAY = 20402
/** a guest who has practised: one deck recalled, no list */
const PRACTISED = { v: 2, rec: { "Mount|Top": 3 }, prep: { "Mount|Top": 3 } }
const LINE = "Lists are kept in a free account.", MANIFEST = "flashcards/_index.json"

async function service(page: Page) {
  await installNeuralAuthSDK(page)
  await page.addInitScript(() => {
    const w = window as W, real = w.supabase
    w.posthog = w.posthog || []
    w.supabase = { createClient: (...args: W[]) => {
      const client = real.createClient(...args), auth = client.auth, read = auth.getSession
      const who = { email: "player@example.com", name: "Player" }
      // a network's order, on request (`__late`): the account's lists arrive after its own page has read the class's link
      const from = client.from
      client.from = (table: string) => { const q = from(table), ask = q.maybeSingle
        q.maybeSingle = async () => { while (sessionStorage.getItem("__holdLists")) await new Promise((r) => setTimeout(r, 25)); for (let i = 0; w.__late && i < 400; i++) { if (w.__neural?.user && w.__neural._idIndex && w.__neural._sharedIncoming) { w.__late = 0; w.__cameLate = 1 } else await new Promise((r) => setTimeout(r, 25)) } return ask() }
        return q }
      auth.signInWithPassword = async () => { w.__authOwnerFixture.emit("SIGNED_IN", "list-door-a", who); return { data: {}, error: null } }
      auth.signUp = async () => ({ data: { user: { id: "list-door-a" }, session: null }, error: null })   // the confirmation is in the mail
      auth.signInWithOAuth = async ({ options }: W) => {
        sessionStorage.setItem("__ng_keep", "1")   // the harness wipes storage on a load that does not carry this
        sessionStorage.setItem("__oauth", "1")
        location.assign(options.redirectTo + "?code=synthetic-code")
        return { data: {}, error: null }
      }
      if (sessionStorage.getItem("__oauth") && /[?&]code=/.test(location.search)) {
        let done: Promise<void> | null = null
        auth.getSession = async () => {
          await (done = done || (async () => {
            await new Promise((r) => setTimeout(r, 30))   // the exchange
            sessionStorage.removeItem("__oauth")
            history.replaceState(history.state, "", location.pathname)
            w.__authOwnerFixture.emit("SIGNED_IN", "list-door-a", who)
          })())
          return read()
        }
      }
      return client
    } }
  })
}
async function guest(page: Page, path = "/", blob: W = PRACTISED, payloads?: Record<string, PayloadRule>) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  const j = journey(page)
  await j.boot(path, { initialState: blob, beforeNavigate: service, payloads })
  await waitNeuralAuthOwner(page, null, { decksHeld: !!payloads })
  return j
}
/** a press where a player presses: the first match on the screen that answers at its own centre, once it has come to rest. The sign-in
 *  form rises 8 px in its first 0.28 s, from invisible: "Log in", 14 px tall, was measured as that began, and by the click it had risen
 *  off the point, so the press did nothing (2 of 40 fresh browsers, 23 Dec 2026). What moves for ever is taken as it is. */
async function press(page: Page, sel: string, what: string, touch: boolean) {
  await barTakes(page)
  let at: { x: number; y: number } | null = null
  await expect.poll(async () => (at = await page.evaluate((s) => {
    const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some((a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity) || moving(e.parentElement))
    for (const el of document.querySelectorAll(s)) {
      if (!el.getClientRects().length || moving(el)) continue
      el.scrollIntoView({ block: "nearest" })
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
      // (the map's star, on a touch screen: under the reading column's ground, which hands the press on to it, v1.436.11)
      if (top && (top === el || el.contains(top) || top.className === "ng-reader-ground" && (window as W).__neural._reader.starAt({ clientX: x, clientY: y }) === el)) return { x, y }
    }
    return null
  }, sel)), { message: `${what}: on the screen, at rest, and what a press at its centre reaches` }).not.toBeNull()
  if (touch) await page.touchscreen.tap(at!.x, at!.y); else await page.mouse.click(at!.x, at!.y)
}
const lists = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return a.listsArray().map((id: string) => ({ name: a.lists[id].name, items: [...a.lists[id].items] })) })
/** every key this browser holds, as it is. `settle` first writes what the app still has to write: the "before" alone, since a write
 *  stamps its own time; after it the raw bytes are read, with whether a write is still owed (here the app writes at once) */
const settle = (page: Page) => page.evaluate(() => (window as W).__neural._flushSave())
const stored = (page: Page) => page.evaluate(() => {
  const a = (window as W).__neural
  const all = (s: Storage) => Object.fromEntries(Object.keys(s).sort().map((k) => [k, s.getItem(k)]))
  return { local: all(localStorage), session: all(sessionStorage), owed: a._saveT != null }
})
const cloud = (page: Page) => page.evaluate((id) => { const c = (window as W).__authOwnerFixture.cloudOf(id); return c && { rec: c.rec, lists: Object.values(c.lists || {}).map((l: W) => ({ name: l.name, items: [...l.items] })) } }, A)

async function explore(page: Page, touch: boolean) {
  if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, ".ng-logo", "the drawer icon", touch)
  await expect(page.locator(".ng-explorer-search input")).toBeVisible()
}
/** a technique's star, on its row of the drawer's search: returns the star's selector and the technique */
async function aStar(page: Page, touch: boolean) {
  const t = await page.evaluate(() => { const n = (window as W).__neural.nodes.find((x: W) => x.t === "Knee Slice Pass" && x.o != null); return { id: n.id as string, name: n.t as string } })
  await explore(page, touch)
  await page.locator(".ng-explorer-search input").fill(t.name)
  const sel = `[data-list-add="${t.id}"][data-list-surface="explore"]`
  await expect(page.locator(sel).first(), "premise: the technique's row carries its star").toBeVisible()
  return { ...t, sel }
}
/** THE DOOR, as a player meets it: a dialog named for its line, two buttons whole on the screen, each its own 44 px target */
async function doorUp(page: Page, what: string) {
  await expect(page.locator("[data-list-door]"), `${what}: the door is up`).toBeVisible()
  const d = await page.evaluate(() => {
    const el = document.querySelector("[data-list-door]") as HTMLElement, r = el.getBoundingClientRect()
    const own = (b: HTMLElement) => { const q = b.getBoundingClientRect(); let n = 0
      for (const x of [q.left + 4, q.left + q.width / 2, q.right - 4]) for (const y of [q.top + 4, q.top + q.height / 2, q.bottom - 4]) { const t = document.elementFromPoint(x, y); if (t && (t === b || b.contains(t))) n++ }
      return n }
    const bs = [...el.querySelectorAll("button")] as HTMLElement[]
    return { role: el.getAttribute("role"), name: el.getAttribute("aria-label"), line: el.querySelector("p")!.textContent, buttons: bs.map((b) => b.textContent), own: bs.map(own),
      tall: bs.every((b) => b.getBoundingClientRect().height >= 44), whole: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      row: Math.abs(bs[0].getBoundingClientRect().top - bs[1].getBoundingClientRect().top) < 1 && bs[1].getBoundingClientRect().left >= bs[0].getBoundingClientRect().right,
      menu: el.querySelectorAll("[data-list-pick], [data-list-pick-new], input").length, focus: document.activeElement === bs[0], lines: Math.round(el.querySelector("p")!.getBoundingClientRect().height / parseFloat(getComputedStyle(el.querySelector("p")!).lineHeight)) }
  })
  expect(d, `${what}: the door's words, its two buttons at nine points each, whole on the screen, with none of the menu`).toEqual({
    role: "dialog", name: LINE, line: LINE, buttons: ["Create a free account", "Not now"], own: [9, 9], tall: true, whole: true, row: true, menu: 0, focus: true, lines: 1 })
}
async function notNow(page: Page, touch: boolean) {
  await press(page, "[data-list-door] button:not(.ng-join)", "Not now", touch)
  await expect(page.locator("[data-list-picker]"), "Not now shuts the door").toHaveCount(0)
}
async function logInFromDoor(page: Page, touch: boolean, decksHeld = false) {
  await press(page, "[data-list-door] .ng-join", "Create a free account", touch)
  await expect(page.locator(".ng-modal"), "the sign-in there is").toContainText("Create your account")
  await press(page, ".ng-modal .sw", "Log in instead", touch)
  await expect(page.locator(".ng-modal")).toContainText("Welcome back")
  await press(page, '.ng-modal input[type="email"]', "the email field", touch); await page.keyboard.type("player@example.com")
  await press(page, '.ng-modal input[type="password"]', "the password field", touch); await page.keyboard.type("not-a-real-password")
  await page.keyboard.press("Tab")
  await page.evaluate(() => [...document.querySelectorAll(".ng-modal button")].find((b) => b.textContent === "Log in")!.setAttribute("data-spec-login", ""))
  await press(page, "[data-spec-login]", "Log in", touch)
  await waitNeuralAuthOwner(page, A, { decksHeld })
}
/** the door's button, then Google: the page is left, and loaded again signed in */
async function throughGoogle(page: Page, touch: boolean) {
  await press(page, "[data-list-door] .ng-join", "Create a free account", touch)
  await page.evaluate(() => { (window as W).__beforeGoogle = 1; [...document.querySelectorAll(".ng-modal button")].find((b) => /Continue with Google/.test(b.textContent || ""))!.setAttribute("data-spec-google", "") })
  await press(page, "[data-spec-google]", "Continue with Google", touch)
  await page.waitForFunction(() => !(window as W).__beforeGoogle && !!(window as W).__neural, undefined, { timeout: 60_000 })
  await waitNeuralAuthOwner(page, A)
}
const signIn = (page: Page) => page.evaluate(async (id) => { const w = window as W; await w.__bjjAuth.ensureClientInitialized(); w.__authOwnerFixture.emit("SIGNED_IN", id, { email: "player@example.com", name: "Player" }) }, A)
/** techniques by their place among all, in the order of their share numbers */
const techniques = (page: Page, at: number[]) => page.evaluate((at) => { const a = (window as W).__neural, ns = a.nodes.filter((n: W) => n.ty === "transitions" && typeof n.o === "number").sort((p: W, q: W) => p.o - q.o); return at.map((i) => ns[i].id as string) }, at)
const onOffer = (page: Page) => page.evaluate(() => { const a = (window as W).__neural; return { class: [...(a._sharedIncoming?.ids || [])].sort(), lit: a._focusIdxSet ? a._focusIdxSet.size : 0 } })
/** a guest on the link of a class of three techniques; with a `code`, on that very link */
async function classArrives(page: Page, code?: string, payloads?: Record<string, PayloadRule>) {
  let want: string[] = []
  if (!code) {
    await guest(page); want = await techniques(page, [10, 200, 600])
    code = await page.evaluate((ids) => { const a = (window as W).__neural, id = a.newList(); for (const n of ids) a.addToList(n, id); const c = a.listShareCode(id); a.deleteList(id); return c as string }, want)
    const shell = readFileSync(resolve(PUBLIC, "l.html"))
    await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))
  }
  await journey(page).boot(`/l/${code}`, { initialState: PRACTISED, payloads })
  await waitNeuralAuthOwner(page, null)
  return { want, blob: { code } }
}
async function saveAtTheDoor(page: Page, touch: boolean) {
  if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", touch)
  await press(page, "[data-shared-save]", "Save, on the class", touch); await doorUp(page, "Save on a received class")
}
/** frames until a hand is on the board, as every player has it: the panel is built again under an open menu only then */
async function handUp(page: Page) {
  const at = () => page.evaluate(() => (window as W).__neural.currentPos ?? -1)
  for (let i = 0; i < 60 && (await at()) < 0; i++) { await journey(page).advance(250); await page.waitForTimeout(30) }
  expect(await at(), "premise: a hand is on the board").toBeGreaterThanOrEqual(0)
}
/** the door is up: `payload` lands and the drawer's list is built again under it, then a deck's cards land. The same door must still be
 *  there, at the new copy of what it was asked from, which says that its menu is open */
async function builtAgain(page: Page, payload: string, touch: boolean) {
  const from = () => page.evaluate(() => { const a = (window as W).__neural, b = a._pickAnchor.getBoundingClientRect(), m = a._pickEl.getBoundingClientRect()
    return { on: a._pickAnchor.isConnected, top: Math.round(b.top), gap: Math.round(Math.max(b.top - m.bottom, m.top - b.bottom)), says: a._pickAnchor.getAttribute("aria-expanded") } })
  await page.evaluate(() => { const w = window as W; w.__menu = w.__neural._pickEl; w.__from = w.__neural._pickAnchor })
  const before = await from(); expect(before, "premise: the door hangs from what was pressed").toMatchObject({ on: true, says: "true" })
  journey(page).releasePayload(payload)
  // a mouse on the list holds the list as it is (`_afterPress`): on its way to the door it leaves it, and the list is built again
  if (!touch) { const d = (await page.locator("[data-list-door]").boundingBox())!; await page.mouse.move(d.x + d.width / 2, d.y + 8, { steps: 4 }) }
  await expect.poll(() => page.evaluate(() => (window as W).__from.isConnected), { message: "premise: the list was built again, with a new copy" }).toBe(false)
  const cards = await page.evaluate(async () => { const a = (window as W).__neural, d = a.flashcards.decks, k = Object.keys(d).find((x) => d[x].n > 0 && !a._deckResident(x))!; let n = 0
    const b = a.buildDrillPanel; a.buildDrillPanel = function (...x: W[]) { n++; return b.apply(this, x) }; await a.hydrateDeck(k); await new Promise((r) => setTimeout(r, 400)); return { in: a._deckResident(k), rebuilt: n > 0 } })
  expect(cards, "premise: a deck's cards landed, and the panel was built again under the door").toEqual({ in: true, rebuilt: true })
  expect(await page.evaluate(() => { const w = window as W; return w.__menu.isConnected && w.__neural._pickEl === w.__menu }), "the same door is still there").toBe(true)
  const after = await from()
  expect(after, "what it hangs from now says that its menu is open").toMatchObject({ on: true, says: "true" })
  expect(after.gap, "the door stands beside it, as it stood before").toBe(before.gap)
  return after.top - before.top
}
/** one of the drawer's files lands: its list is built again, with a new copy of the button in `__btn` */
async function landsLate(page: Page, payload: string, v: typeof VIEWS[number]) {
  journey(page).releasePayload(payload)
  if (!v.touch) await page.mouse.move(v.viewport.width - 8, 300, { steps: 4 })   // a mouse on the list holds it as it is (`_afterPress`)
  await expect.poll(() => page.evaluate(() => (window as W).__btn.isConnected), { message: `premise: ${payload} built the drawer's list again` }).toBe(false)
}
/** exactly these lists, on the device and in the account's cloud, a while after too; the class no longer on offer, no menu open, no note left */
async function keptOnce(page: Page, want: string[][], what: string) {
  const sorted = (ls: W[]) => ls.map((l: W) => [...l.items].sort().join(" ")).sort(), all = sorted(want.map((items) => ({ items })))
  await expect.poll(async () => sorted(await lists(page)), { message: `${what}: kept`, timeout: 20_000 }).toEqual(all)
  await expect.poll(async () => sorted((await cloud(page))?.lists || []), { message: `${what}: in the account's cloud`, timeout: 20_000 }).toEqual(all)
  await page.waitForTimeout(1200)
  expect(sorted(await lists(page)), `${what}: once`).toEqual(all)
  expect((await onOffer(page)).class, `${what}: no longer on offer`).toEqual([])
  await expect(page.locator("[data-list-picker]"), `${what}: no menu opens`).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem("bjj-neural-signin-intent")), `${what}: the note is spent`).toBeNull()
}
/** the menu itself, for this technique, with no door in it */
async function menuFor(page: Page, id: string, what: string) {
  await expect(page.locator("[data-list-picker]"), what).toHaveCount(1, { timeout: 20_000 })
  await expect(page.locator("[data-list-picker]"), `${what}: for the same technique`).toHaveAttribute("data-list-picker", id)
  await expect(page.locator("[data-list-door]"), `${what}: the menu, not the door`).toHaveCount(0)
  await expect(page.locator("[data-list-pick-newname]"), `${what}: no list yet, so it opens on the new list's name`).toBeVisible()
  const whole = await page.locator("[data-list-picker]").evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight })
  expect(whole, `${what}: whole on the screen`).toBe(true)
}

for (const v of VIEWS) test.describe(v.name, () => {
  test.use({ viewport: v.viewport, hasTouch: v.touch, isMobile: v.touch })

  test(`1. no list on the device: the star and the + meet the door; Not now writes nothing, and the next press asks again (${v.name})`, async ({ page }) => {
    const j = await guest(page)
    await j.land("Mount Top")
    const star = await aStar(page, v.touch)
    await page.evaluate(() => (window as W).__neural.setPaused(true))
    await settle(page)
    const before = await stored(page)
    expect(before.owed, "premise: nothing is waiting to be written").toBe(false)
    expect(Object.keys(before.local).length, "premise: this browser holds the guest's record").toBeGreaterThan(0)
    await press(page, star.sel, "the technique's star", v.touch)
    await doorUp(page, "the star")
    await notNow(page, v.touch)
    expect(await stored(page), "Not now: every key of the browser's storage as it was, byte for byte").toEqual(before)
    await press(page, star.sel, "the star again", v.touch)
    await doorUp(page, "the star, a second time")
    await page.keyboard.press("Escape")
    await expect(page.locator("[data-list-picker]"), "Esc shuts it too").toHaveCount(0)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "...and nothing behind it").toBe(true)

    await page.locator(".ng-explorer-search input").fill("")
    await press(page, "[data-lists-new]", "the + beside Your lists", v.touch)
    await doorUp(page, "the +")
    await notNow(page, v.touch)
    expect(await lists(page), "no list was made").toEqual([])
    await expect(page.locator("[data-lists-head]")).toContainText(/Your lists\s*\(0\)/)
    expect(await stored(page), "and the storage is still as it was").toEqual(before)
  })

  test(`2. logged in from the door by email: the menu opens again for the same technique, Create files it, and the guest's practice is in the account (${v.name})`, async ({ page }) => {
    const j = await guest(page)
    await j.land("Mount Top")
    const star = await aStar(page, v.touch)
    await press(page, star.sel, "the technique's star", v.touch)
    await doorUp(page, "the star")
    await logInFromDoor(page, v.touch)
    await menuFor(page, star.id, "signed in")
    await press(page, "[data-list-pick-create]", "Create", v.touch)
    await expect.poll(() => lists(page), { message: "the technique is in a new list" }).toEqual([{ name: expect.stringMatching(/^Class · /), items: [star.id] }])
    await expect.poll(() => cloud(page), { message: "the account's cloud holds the list and what the guest had practised", timeout: 20_000 })
      .toEqual({ rec: expect.objectContaining({ "Mount|Top": 3 }), lists: [{ name: expect.stringMatching(/^Class · /), items: [star.id] }] })
    // the menu is owed once: the same account reported again opens nothing
    await expect(page.locator("[data-list-picker]")).toHaveCount(0)
    await page.evaluate((id) => (window as W).__authOwnerFixture.emit("SIGNED_IN", id, { email: "player@example.com", name: "Player" }), A)
    await page.waitForTimeout(700)
    await expect(page.locator("[data-list-picker]"), "never a second time").toHaveCount(0)
  })

  test(`3. through Google from a technique's page: the page is open again, and the menu for the same technique (${v.name})`, async ({ page }) => {
    const path = "/Transitions/Knee-Slice-Pass/Attacker"
    const j = journey(page)
    j.allowNavigation(/^http:\/\/localhost:\d+\/(\?code=synthetic-code)?$/, "Google's round trip: the press leaves the page and the player is returned to the front door")
    await guest(page, path)
    await expect(page.locator(READY), "premise: the guest is reading the page").toHaveAttribute("data-reader-path", path)
    const star = await aStar(page, v.touch)
    await press(page, star.sel, "the technique's star", v.touch)
    await doorUp(page, "the star")
    await throughGoogle(page, v.touch)
    await expect(page.locator(READY), "the page the player left from is open again").toHaveAttribute("data-reader-path", path, { timeout: 30_000 })
    await menuFor(page, star.id, "back from Google")
    expect(await page.evaluate(() => localStorage.getItem("bjj-neural-signin-intent")), "the note is spent").toBeNull()
    await expect.poll(async () => (await cloud(page))?.rec, { message: "and the guest's practice is in the account's cloud", timeout: 20_000 }).toMatchObject({ "Mount|Top": 3 })
  })

  test(`4. a device that holds a list never meets the door; signed in, the account holds the list and the practice (${v.name})`, async ({ page }) => {
    const j = await guest(page, "/", { ...PRACTISED, lists: { gl1: { name: "Guest list", t: 1762000000000, items: ["Positions/Mount"] } } })
    await j.land("Mount Top")
    expect(await lists(page), "premise: the device holds one list").toEqual([{ name: "Guest list", items: ["Positions/Mount"] }])
    const star = await aStar(page, v.touch)
    await press(page, star.sel, "the technique's star", v.touch)
    await expect(page.locator("[data-list-pick]"), "today's menu, its one list").toHaveCount(1)
    await expect(page.locator("[data-list-door]"), "no door").toHaveCount(0)
    await press(page, "[data-list-pick]", "Guest list", v.touch)
    await expect.poll(() => lists(page), { message: "filed, unasked" }).toEqual([{ name: "Guest list", items: ["Positions/Mount", star.id] }])
    if (await page.locator("[data-list-picker]").count()) await page.evaluate(() => (window as W).__neural.closeListPicker())
    await page.locator(".ng-explorer-search input").fill("")
    await press(page, "[data-lists-new]", "the + beside Your lists", v.touch)
    await expect(page.locator("[data-list-door]"), "no door at the +").toHaveCount(0)
    await expect(page.locator("[data-list-rename]"), "a second list, made at once").toBeVisible()
    await page.keyboard.press("Enter")
    // one technique goes in: a list with nothing in it is dropped by every load and every merge (`ngListsNormalize`, "an empty list is
    // not a list", long before the door), so only a list that holds something is something saved
    await page.evaluate(() => { const a = (window as W).__neural; a.addToList("Positions/Closed-Guard", a.listsArray().find((id: string) => !a.lists[id].items.length)) })
    const had = await lists(page)
    expect(had.map((l: W) => l.items.length).sort(), "premise: two lists, each holding something").toEqual([1, 2])
    await page.evaluate(async (id) => { const w = window as W; await w.__bjjAuth.ensureClientInitialized(); w.__authOwnerFixture.emit("SIGNED_IN", id, { email: "player@example.com", name: "Player" }) }, A)
    await waitNeuralAuthOwner(page, A)
    const byName = (x: W[]) => [...x].sort((p, q) => p.name.localeCompare(q.name))
    await expect.poll(async () => byName(await lists(page)), { message: "the account shows both lists, their techniques in order" }).toEqual(byName(had))
    await expect.poll(async () => { const c = await cloud(page); return c && { rec: c.rec["Mount|Top"], lists: byName(c.lists) } }, { message: "and its cloud holds them, with the practice", timeout: 20_000 }).toEqual({ rec: 3, lists: byName(had) })
  })

  test(`5. a class received: shown whole to a guest, Save meets the door, Not now leaves the class; after a log-in Save keeps it in the account (${v.name})`, async ({ page }) => {
    const { want, blob: before } = await classArrives(page)
    const received = () => onOffer(page)
    expect((await received()).class, "the class arrived whole").toEqual([...want].sort())
    expect((await received()).lit, "and it is lit on the map").toBeGreaterThan(0)
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", v.touch)
    await expect(page.locator("[data-shared-item]"), "every technique of it named, to a guest").toHaveCount(want.length)
    const shown = await received()
    await press(page, "[data-shared-save]", "Save, on the class", v.touch)
    await doorUp(page, "Save on a received class")
    await notNow(page, v.touch)
    expect(await received(), "Not now: the class is still there, and still lit").toEqual(shown)
    await expect(page.locator("[data-shared-item]")).toHaveCount(want.length)
    expect(await lists(page), "nothing kept yet").toEqual([])
    await press(page, "[data-shared-save]", "Save again", v.touch)
    expect(await page.evaluate(() => (window as W).__neural._listDoor()), "premise: a guest, still").toBe(true)
    await logInFromDoor(page, v.touch)
    await keptOnce(page, [want], "logged in by email")

    // THE SAME LINK AGAIN, as a guest of a browser that knows nothing of it, whose account holds that class
    const row = await page.evaluate((id) => (window as W).__authOwnerFixture.cloudOf(id), A)
    expect(Object.keys(row.lists), "premise: the account holds the class").toHaveLength(1)
    await classArrives(page, before.code)
    await page.evaluate(([id, r]) => { const w = window as W; w.__authOwnerFixture.seedCloud(id, r); w.__late = 1 }, [A, row] as const)
    await saveAtTheDoor(page, v.touch); await logInFromDoor(page, v.touch)
    expect(await page.evaluate(() => (window as W).__cameLate), "premise: the class was on offer in the account when its lists arrived").toBe(1)
    await keptOnce(page, [want], "the account holds it already: no second copy")
  })

  test(`11. a door opened before the first search's alias file is in: the list is built again under it, a deck's cards land, and it stays (${v.name})`, async ({ page }) => {
    const ALIASES = "aliases.json"; await guest(page, "/", PRACTISED, { [ALIASES]: { never: true } }); await handUp(page)
    const star = await aStar(page, v.touch)
    await press(page, star.sel, "the technique's star", v.touch); await doorUp(page, "the star")
    const moved = await builtAgain(page, ALIASES, v.touch); console.log(`the star moved ${moved} px`)
    await doorUp(page, "still"); await notNow(page, v.touch)
  })

  test(`12. a class received, Save, a sign-up, then "Not for me" while the mail is out: the confirmation, at the front door, keeps nothing (${v.name})`, async ({ page }) => {
    journey(page).allowNavigation(/^http:\/\/localhost:\d+\/(l\/[\w-]+)?$/, "a reload of the class's link, and the mail's own link")
    const { want } = await classArrives(page), note = () => page.evaluate(() => JSON.parse(localStorage.getItem("bjj-neural-signin-intent") || "null"))
    await saveAtTheDoor(page, v.touch); await press(page, "[data-list-door] .ng-join", "Create a free account", v.touch)
    await press(page, '.ng-modal input[type="email"]', "the email field", v.touch); await page.keyboard.type("player@example.com")
    await press(page, '.ng-modal input[type="password"]', "the password field", v.touch); await page.keyboard.type("not-a-real-password")
    await page.evaluate(() => [...document.querySelectorAll(".ng-modal button")].find((b) => b.textContent === "Create account")!.setAttribute("data-spec-create", ""))
    await press(page, "[data-spec-create]", "Create account", v.touch)
    await expect.poll(async () => (await note())?.list?.length, { message: "premise: the note names the class" }).toBeGreaterThan(5)
    await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await waitNeuralAuthOwner(page, null)
    expect((await onOffer(page)).class, "premise: the class is on offer").toEqual([...want].sort())
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", v.touch)
    await press(page, "[data-shared-dismiss]", "Not for me", v.touch)
    expect((await onOffer(page)).class, "refused: off the page").toEqual([])
    expect(await note(), "premise: the sign-up itself is still waited for").toMatchObject({ method: "email", mode: "create" })
    // the mail's link opens the front door, which goes back to the page the sign-up was asked on
    await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.goto("/"); await waitNeuralAuthOwner(page, null)
    await signIn(page); await waitNeuralAuthOwner(page, A)
    await expect.poll(() => page.evaluate(() => location.pathname.startsWith("/l/") && !!(window as W).__neural._pulled), { message: "premise: back on the class's page, the account's lists in", timeout: 20_000 }).toBe(true)
    await page.waitForTimeout(1500)
    expect(await lists(page), "a class refused is not kept").toEqual([]); expect((await cloud(page))?.lists || [], "nor written to the account").toEqual([])
  })

  test(`13. a class received, Save pressed before the drawer's last list is in: the list is built again under the door, a deck's cards land, and it stays (${v.name})`, async ({ page }) => {
    // THE LAST BY ITS PLACE, NOT BY LUCK (v1.436.10): three files build the drawer's list again as they land, and only this one was held.
    // Where another came between Save and the read below, the premise "the door hangs from what was pressed" was red with the app as it
    // should be. All three are held, and the other two land before Save is pressed.
    const CONCEPTS = "concepts.json", BEFORE = ["aliases.json", "systems-index.json"], { blob } = await classArrives(page)
    await classArrives(page, blob.code, Object.fromEntries([CONCEPTS, ...BEFORE].map((f) => [f, { never: true }]))); await handUp(page)
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", v.touch)
    for (const file of BEFORE) { await page.locator("[data-shared-save]").evaluate((e) => { (window as W).__btn = e }); await landsLate(page, file, v) }
    await saveAtTheDoor(page, v.touch); await builtAgain(page, CONCEPTS, v.touch)
    await doorUp(page, "still"); await notNow(page, v.touch)
  })

  test(`15. a class received, a link in one of its techniques' articles followed, then Save and a log-in at the door: kept, though the page is no longer its link (${v.name})`, async ({ page }) => {
    const { want, blob } = await classArrives(page), path = () => new URL(page.url()).pathname, link = `/l/${blob.code}`
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", v.touch)
    await press(page, "[data-shared-item]", "a technique of the class", v.touch)
    // the technique's page opens on the class's own address (`_pushUrl`); a link in its article is what leaves it
    const marked = () => page.evaluate(() => {
      const a = (window as W).__neural
      if (a._reader?.root.dataset.readerReady !== "true") return null
      for (const l of a._reader.root.querySelectorAll("article a[href]") as NodeListOf<HTMLAnchorElement>) {
        const u = new URL(l.href, location.href)
        if (u.origin !== location.origin || l.dataset.readerAnchor || l.dataset.sectionLink || !l.getClientRects().length || !/^\/(Positions|Transitions|Submissions)\//.test(u.pathname) || !a._pageTitle(u.pathname)) continue
        l.setAttribute("data-spec-away", ""); return u.pathname
      }
      return null
    })
    let to: string | null = null
    await expect.poll(async () => (to = await marked()), { message: "premise: the technique's article is open, and links another page" }).not.toBeNull()
    expect(path(), "premise: and the address is still the class's link").toBe(link)
    await press(page, "[data-spec-away]", "a link in the article", v.touch)
    await expect.poll(path, { message: "premise: the article's link was followed, and the address is no longer the class's" }).toBe(to)
    await explore(page, v.touch); expect((await onOffer(page)).class, "premise: the class is still on offer").toEqual([...want].sort())
    await saveAtTheDoor(page, v.touch); await logInFromDoor(page, v.touch)
    expect(path(), "premise: signed in away from the link").not.toBe(link)
    await keptOnce(page, [want], "signed in on another page")
  })
  test(`8. a class received, Save, then Google: kept beside the account's two lists, once, whatever is loaded again (${v.name})`, async ({ page }) => {
    journey(page).allowNavigation(/^http:\/\/localhost:\d+\/(\?code=synthetic-code|l\/[\w-]+)?$/, "Google's round trip, and a reload of the class's link")
    const { want } = await classArrives(page), mine = await techniques(page, [20, 40, 60, 80])
    const two = [mine.slice(0, 2), mine.slice(2)]
    await page.evaluate(([id, a, b]) => (window as W).__authOwnerFixture.seedCloud(id, { v: 2, lists: { la: { name: "Monday", items: a, t: 1 }, lb: { name: "Friday", items: b, t: 2 } } }), [A, two[0], two[1]] as const)
    await saveAtTheDoor(page, v.touch); await throughGoogle(page, v.touch)
    await keptOnce(page, [...two, want], "back from Google")
    expect((await lists(page)).filter((l: W) => /^(Monday|Friday)$/.test(l.name)).map((l: W) => l.name).sort(), "the account's own two lists are as they were").toEqual(["Friday", "Monday"])
    await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await waitNeuralAuthOwner(page, A)
    await keptOnce(page, [...two, want], "the link loaded again")
  })

  test(`16. Save on an account's page before its lists have come, the class among them: taken, and then found there, no second copy (${v.name})`, async ({ page }) => {
    journey(page).allowNavigation(/\/l\/[\w-]+(\?ngb=1)?$/, "the class's link, loaded again in a browser that is signed in")
    const CONCEPTS = "concepts.json", { want } = await classArrives(page, undefined, { [CONCEPTS]: { never: true } }), more = await techniques(page, [20, 40]), held = [[...want, more[0]], more]   // (one technique added since: the list is known by its record alone)
    // this browser is signed in and has never read the account: its session is stored, and its lists are held back
    await page.evaluate(([id, a, b]) => { const w = window as W, share = w.__neural._sharedIncoming.shareId
      w.__authOwnerFixture.seedCloud(id, { v: 2, lists: { la: { name: "Monday", items: b, t: 1 }, lb: { name: "Class", items: a, t: 2 } }, settings: { shareSeen: { [share]: { s: "saved", t: 2, listId: "lb" } } }, settingsAt: { shareSeen: 2 } })
      localStorage.setItem("sb-auth-owner-fixture-auth-token", JSON.stringify({ user: { id, email: "player@example.com", user_metadata: { full_name: "Player" } }, access_token: "synthetic-token-only" }))
      sessionStorage.setItem("__holdLists", "1"); sessionStorage.setItem("__ng_keep", "1") }, [A, held[0], held[1]] as const)
    await page.reload(); await waitNeuralAuthOwner(page, A)
    expect([(await onOffer(page)).class, await page.evaluate(() => (window as W).__neural._pulled), await lists(page)], "premise: the account's page, the class on offer, its lists not here").toEqual([[...want].sort(), false, []])
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", v.touch)
    // two of the drawer's three files are in; the third is let land after the press (18)
    await expect.poll(() => page.evaluate(() => { const a = (window as W).__neural; return [!!a._aliasesReady, !!a.systems?.length, !!a.concepts?.length] }), { message: "premise: the drawer's aliases and systems are in, its concepts are not" }).toEqual([true, true, false])
    await page.evaluate(() => { (window as W).__btn = document.querySelector("[data-shared-save]") })
    const save = page.locator("[data-shared-save]")
    await expect(save, "premise").toHaveText("Save"); await press(page, "[data-shared-save]", "Save, before the lists", v.touch)
    await expect(save, "the press is seen to be taken").toHaveText("Saving…"); await expect(save, "and asks for no other").toBeDisabled()
    // v1.425.3: the pressed button is painted, not built again, so it keeps the focus, and its new word is announced
    await expect(save, "the focus stays on the button pressed").toBeFocused(); await expect(save, "its word is a live region's").toHaveAttribute("aria-live", "polite")
    expect(await page.evaluate(() => (window as W).__btn.isConnected), "the very button that was pressed").toBe(true)
    await landsLate(page, CONCEPTS, v)
    await expect(save, "the drawer built again: the new button has the focus").toBeFocused(); await expect(save, "and its state").toHaveText("Saving…")
    await page.waitForTimeout(800)
    expect([await lists(page), (await onOffer(page)).class], "nothing is made while the lists are out, and the class stays on offer").toEqual([[], [...want].sort()])
    await expect(page.locator("[data-shared-dismiss]"), "with its Not for me").toBeEnabled()
    await page.evaluate(() => sessionStorage.removeItem("__holdLists"))
    await keptOnce(page, held, "the lists are in: found there, no second copy")
    expect((await lists(page)).map((l: W) => l.name).sort(), "the account's lists are as they were").toEqual(["Class", "Monday"])
  })

  test(`18. a list of the drawer's lands late, held back until Save has the focus: Save has it again, in its new copy; and so for the other two files, with other buttons (${v.name})`, async ({ page }) => {
    const FILES = ["concepts.json", "aliases.json", "systems-index.json"], held = Object.fromEntries(FILES.map((f) => [f, { never: true }]))
    const { want } = await classArrives(page, undefined, held)   // a guest's; the pressed button of an account is in 16
    if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, "[data-share-open]", "the class's cue", v.touch)
    const buttons = ["[data-shared-save]", `[data-shared-item="${want[1]}"]`, '[data-explore-section="Positions"]'], ringed = (sel: string) => page.locator(sel).evaluate((e) => e.matches(":focus-visible"))
    for (const [i, file] of FILES.entries()) {
      const b = page.locator(buttons[i]); await b.focus(); await b.evaluate((e) => { (window as W).__btn = e }); const ring = await ringed(buttons[i])
      await landsLate(page, file, v)
      await expect(b, `${file} landed: the focus is on the new copy`).toBeFocused(); expect(await ringed(buttons[i]), "with its ring as it was").toBe(ring)
    }
  })

  test(`9. a class received, Save, then a sign-up by email: the page is loaded again while the mail is out, and the confirmation keeps it once; Not now, a form closed and a pull that fails keep nothing (${v.name})`, async ({ page }) => {
    journey(page).allowNavigation(/^http:\/\/localhost:\d+\/l\/[\w-]+$/, "a reload of the class's link")
    const { want } = await classArrives(page), note = () => page.evaluate(() => JSON.parse(localStorage.getItem("bjj-neural-signin-intent") || "null"))
    const reload = async (id: string | null) => { await page.evaluate(() => sessionStorage.setItem("__ng_keep", "1")); await page.reload(); await waitNeuralAuthOwner(page, id) }
    await saveAtTheDoor(page, v.touch); await notNow(page, v.touch); expect(await note(), "Not now: nothing is owed").toBeNull()
    await saveAtTheDoor(page, v.touch); await press(page, "[data-list-door] .ng-join", "Create a free account", v.touch)
    await press(page, ".ng-modal .x", "the form's close", v.touch); await expect(page.locator(".ng-modal")).toBeHidden(); expect(await note(), "a form closed: nothing is owed").toBeNull()

    await saveAtTheDoor(page, v.touch); await press(page, "[data-list-door] .ng-join", "Create a free account", v.touch)
    await press(page, '.ng-modal input[type="email"]', "the email field", v.touch); await page.keyboard.type("player@example.com")
    await press(page, '.ng-modal input[type="password"]', "the password field", v.touch); await page.keyboard.type("not-a-real-password")
    await page.evaluate(() => [...document.querySelectorAll(".ng-modal button")].find((b) => b.textContent === "Create account")!.setAttribute("data-spec-create", ""))
    await press(page, "[data-spec-create]", "Create account", v.touch)
    await expect.poll(async () => (await note())?.list?.length, { message: "the note names the class, by its code" }).toBeGreaterThan(5)
    await reload(null)
    expect(await lists(page), "the mail is out: nothing kept yet").toEqual([]); expect((await onOffer(page)).class, "and the class is on offer").toEqual([...want].sort())

    // the first pull fails: nothing is written, and the class stays on offer; then the page is loaded again with the server back
    const asked = await note()
    await page.evaluate(() => (window as W).__authOwnerFixture.failReads(true))
    await signIn(page)
    await expect.poll(() => page.evaluate(() => (window as W).__neural._cloudSyncError), { message: "premise: the pull failed", timeout: 20_000 }).toBe("pull-failed")
    await page.waitForTimeout(1500)
    expect(await lists(page), "the pull failed: nothing is kept").toEqual([]); expect((await onOffer(page)).class, "and the class is still on offer").toEqual([...want].sort())
    expect((await cloud(page))?.lists || [], "nothing written to the account").toEqual([])

    await page.evaluate(() => { const w = window as W; w.__authOwnerFixture.failReads(false); w.__authOwnerFixture.emit("SIGNED_OUT", null) }); await waitNeuralAuthOwner(page, null)
    await page.evaluate((n) => localStorage.setItem("bjj-neural-signin-intent", JSON.stringify(n)), asked)
    await signIn(page)
    await keptOnce(page, [want], "the confirmation, on a page loaded since")
    await reload(A); await keptOnce(page, [want], "loaded once more")
  })

  // The deck manifest is HELD until the menu is back, then let go: which of the two comes first is this test's to say, not the machine's.
  // A star on the map is there after the sign-in too; the drawer is shut by it, so a technique starred there has none, and its menu none.
  for (const from of ["the map", "the drawer"]) test(`6. the decks land after the menu is back: it stays, asked from ${from} (${v.name})`, async ({ page }) => {
    const site = "Positions/Closed-Guard", path = "/Positions/Closed-Guard/Bottom", seat = `[data-seat-star][data-list-add="${site}/Bottom"]`
    const j = await guest(page, path, PRACTISED, { [MANIFEST]: { never: true } })
    await expect(page.locator(READY), "premise: the guest is on the position's page").toHaveAttribute("data-reader-path", path)
    /** frames, which this harness draws only when asked, until `there` */
    const drawn = async (there: () => Promise<boolean>) => { for (let i = 0; i < 60 && !(await there()); i++) { await j.advance(250); await page.evaluate(() => document.body.getBoundingClientRect().top); await page.waitForTimeout(50) } }
    await drawn(async () => await page.locator(seat).count() > 0)
    const star = from === "the map" ? { id: site, sel: seat } : await aStar(page, v.touch)
    await press(page, star.sel, `the star, on ${from}`, v.touch)
    await doorUp(page, "the star")
    await logInFromDoor(page, v.touch, true)
    await drawn(async () => await page.locator("[data-list-picker]").count() > 0)
    await menuFor(page, star.id, "signed in")
    expect(await page.evaluate(() => (window as W).__neural._pickAnchor?.getAttribute("data-list-add") ?? null), "it hangs from the star on the map, under the seat's own id; with none, from nothing").toBe(from === "the map" ? `${site}/Bottom` : null)
    await page.evaluate(() => { const a = (window as W).__neural, w = window as W; w.__menu = a._pickEl; w.__rebuilt = 0
      const b = a.buildDrillPanel; a.buildDrillPanel = function (...x: W[]) { const r = b.apply(this, x); w.__rebuilt++; return r } })
    expect(await page.evaluate(() => !!(window as W).__neural.flashcards?.decks), "premise: the decks are not in yet").toBe(false)
    j.releasePayload(MANIFEST)
    await expect.poll(() => page.evaluate(() => (window as W).__rebuilt), { message: "premise: the decks landed, and the panel was built again under the menu" }).toBeGreaterThan(0)
    await page.waitForTimeout(400)
    expect(await page.evaluate(() => { const w = window as W; return w.__menu.isConnected && w.__neural._pickEl === w.__menu }), "the same menu is still there").toBe(true)
    await press(page, "[data-list-pick-create]", "Create", v.touch)
    await expect.poll(() => lists(page), { message: "and it files what was starred" }).toEqual([{ name: expect.stringMatching(/^Class · /), items: [star.id] }])
  })

  test(`7. back from Google at the front door, no star of the technique on screen: the menu opens in the middle (${v.name})`, async ({ page }) => {
    journey(page).allowNavigation(/^http:\/\/localhost:\d+\/(\?code=synthetic-code)?$/, "Google's round trip")
    await guest(page)
    const star = await aStar(page, v.touch)
    await press(page, star.sel, "the technique's star", v.touch)
    await doorUp(page, "the star")
    await throughGoogle(page, v.touch)
    await menuFor(page, star.id, "back from Google")
    const at = await page.evaluate((id) => { const a = (window as W).__neural, r = a._pickEl.getBoundingClientRect()
      return { stars: [...document.querySelectorAll("[data-list-add]")].filter((b) => a.siteIdOf(b.getAttribute("data-list-add")) === id && b.getClientRects().length).length, left: r.left, right: innerWidth - r.right } }, star.id)
    expect(at.stars, "premise: no star of it is on screen").toBe(0)
    expect(Math.abs(at.left - at.right), `as far from the left edge as from the right (${at.left}, ${at.right})`).toBeLessThanOrEqual(1)
  })
})

/** THE FORM'S TWO SMALL CONTROLS (v1.418.2): "Log in" / "Create account" under it, 14 px of words, and the × at its top. A thumb's 44 px of
 *  room each, 8 px past the words at least, all of it theirs; every other control keeps its own; and nothing drawn has moved. */
/** RED BEFORE (v1.424.1's build): two lists, after the second tab is loaded again. Each tab writes 0.4 s after a change, as it does for a
 *  player and not at once, as it does in test mode: written at once, a second copy could not be told from the first (`playersWrites`).
 *  The rules, with both tabs signed in and with a service that does not answer: tests/list_door.test.mjs 8 and 8b. */
test.describe("two tabs, 390x631 touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  /** `_saveProgress` itself, told for its own length that this is no test: on the class, so an instance mounted later has it too */
  const playersWrites = (page: Page) => page.evaluate(() => {
    const P = Object.getPrototypeOf((window as W).__neural), save = P._saveProgress
    P._saveProgress = function (this: W) { this.isTest = () => false; try { return save.call(this) } finally { delete this.isTest } }
  })
  test("14. a class open in two tabs, kept from the first by a log-in: Save in the second, still a guest's, keeps no second copy", async ({ page, context }) => {
    const { blob, want } = await classArrives(page), shell = readFileSync(resolve(PUBLIC, "l.html"))
    const two = await context.newPage()
    await two.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
    const serve = async (p: Page) => { await service(p); await p.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell })) }
    await journey(two).boot(`/l/${blob.code}`, { initialState: PRACTISED, beforeNavigate: serve })
    await waitNeuralAuthOwner(two, null)
    await playersWrites(page); await playersWrites(two)
    await page.bringToFront(); await saveAtTheDoor(page, true); await logInFromDoor(page, true)
    await keptOnce(page, [want], "the first tab")
    await two.bringToFront()
    expect([(await onOffer(two)).class, await two.evaluate(() => (window as W).__neural._progressOwner.kind)], "premise: the second tab heard of no sign-in, and offers the class").toEqual([[...want].sort(), "guest"])
    if (!(await two.evaluate(() => !!(window as W).__neural.deckShown))) await press(two, "[data-share-open]", "the class's cue", true)
    await press(two, "[data-shared-save]", "Save, in the second tab", true)
    await expect.poll(async () => (await onOffer(two)).class, { message: "the class is off the second tab's offer", timeout: 20_000 }).toEqual([])
    await two.waitForTimeout(1200)
    const copies = async (p: Page) => (await lists(p)).map((l: W) => [...l.items].sort().join(" "))
    const then = [await two.evaluate(() => (window as W).__neural._progressOwner.kind), await copies(two)]   // (asked for last, so that the app before is red at its second copy)
    // (a load without `__ng_keep` starts from an empty browser; one with the fixture's hash would write the guest's copy anew, and the list in it)
    journey(two).allowNavigation(/\/l\/[\w-]+(\?ngb=1)?$/, "the class's link, loaded again in the second tab")
    await two.evaluate(() => { sessionStorage.setItem("__ng_keep", "1"); (window as W).__old = 1; location.replace(location.pathname + location.search) })
    await two.waitForFunction(() => !(window as W).__old && !!(window as W).__neural, undefined, { timeout: 60_000 })
    await waitNeuralAuthOwner(two, A); await two.waitForTimeout(1200)
    expect(await copies(two), "loaded again, once a guest's copy has joined the account: still one").toEqual([[...want].sort().join(" ")])
    expect(then, "and before that: the second tab had gone over to the account, with one list of it").toEqual(["account", [[...want].sort().join(" ")]])
  })

  test("17. one class kept in one tab, another refused in a second: the first one's link opened again shows its list, and offers no second copy", async ({ page, context }) => {
    // a guest who holds a list keeps a class without the door (a list with something in it: the app keeps no empty one)
    const { blob, want } = await classArrives(page), other = await techniques(page, [20, 40, 60]), monday = await techniques(page, [80]), shell = readFileSync(resolve(PUBLIC, "l.html"))
    const second = await page.evaluate((ids) => { const a = (window as W).__neural, id = a.newList(); for (const n of ids) a.addToList(n, id); const c = a.listShareCode(id); a.deleteList(id); return c as string }, other)
    const HOLDS = { ...PRACTISED, lists: { la: { name: "Monday", items: monday, t: 1 } } }
    await journey(page).boot(`/l/${blob.code}`, { initialState: HOLDS }); await waitNeuralAuthOwner(page, null)
    const two = await context.newPage()
    await two.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
    const serve = async (p: Page) => { await service(p); await p.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell })) }
    await journey(two).boot(`/l/${second}`, { initialState: HOLDS, beforeNavigate: serve }); await waitNeuralAuthOwner(two, null)
    await playersWrites(page); await playersWrites(two)
    expect([(await onOffer(page)).class, (await onOffer(two)).class], "premise: each tab offers its own class").toEqual([[...want].sort(), [...other].sort()])
    expect([(await lists(page)).length, (await lists(two)).length], "premise: a guest who holds one list, in both tabs").toEqual([1, 1])
    const cue = async (p: Page) => { if (!(await p.evaluate(() => !!(window as W).__neural.deckShown))) await press(p, "[data-share-open]", "the class's cue", true) }
    await page.bringToFront(); await cue(page); await press(page, "[data-shared-save]", "Save, in the first tab", true)
    await expect.poll(async () => (await lists(page)).length, { message: "the class is kept there" }).toBe(2)
    // a technique of the player's own added to it: from here on its record alone says which class it is
    const kept = [...want, other[0]].sort()
    await page.evaluate(([n, first]) => { const a = (window as W).__neural; a.addToList(n, a.listsArray().find((id: string) => a.lists[id].items.includes(first))); a._flushSave() }, [other[0], want[0]] as const)
    await two.bringToFront(); await cue(two); await press(two, "[data-shared-dismiss]", "Not for me, in the second tab", true)
    await expect.poll(async () => (await onOffer(two)).class, { message: "the second class is refused" }).toEqual([])
    await two.waitForTimeout(600)
    journey(two).allowNavigation(/\/l\/[\w-]+(\?ngb=1)?$/, "the first class's link, opened in the second tab")
    await two.evaluate((code) => { sessionStorage.setItem("__ng_keep", "1"); (window as W).__old = 1; location.replace("/l/" + code + location.search) }, blob.code)
    await two.waitForFunction(() => !(window as W).__old && !!(window as W).__neural, undefined, { timeout: 60_000 }); await waitNeuralAuthOwner(two, null)
    const held = (await lists(two)).map((l: W) => [...l.items].sort().join(" ")).sort()
    expect(held, "premise: this browser holds the class, kept in the other tab").toEqual([kept.join(" "), monday.join(" ")].sort())
    expect((await onOffer(two)).class, "kept already: not offered again").toEqual([])
    await cue(two); await expect(two.locator("[data-shared-save]"), "and there is no Save to make a second copy").toHaveCount(0)
    expect(await two.evaluate(() => { const a = (window as W).__neural; return a.lists[a._listFocusId]?.items.length }), "it shows the list it was kept in").toBe(kept.length)
  })
})

for (const [w, h] of [[390, 631], [320, 568], [1280, 800]]) test(`10. the sign-in form's small controls take a press over 44 px, and nothing else loses its own (${w}x${h})`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await guest(page)
  let read = 0
  for (const mode of ["create", "login"]) for (const error of [false, true]) {
    const what = `${mode}${error ? ", its error line shown" : ""}`
    await page.evaluate((m) => { const a = (window as W).__neural; a.openAuth(m); a.modalCardRef.current.getAnimations().forEach((x: Animation) => x.finish()) }, mode)
    if (error) await page.evaluate(() => { const a = (window as W).__neural; a._auth = () => null; a.renderAuth(); [...a.modalCardRef.current.querySelectorAll("button")][0].click() })
    const r = await page.evaluate(() => {
      const card = (window as W).__neural.modalCardRef.current as HTMLElement, q = (x: string) => [...card.querySelectorAll(x)] as HTMLElement[]
      const words = (el: Node) => { const g = document.createRange(); g.selectNodeContents(el); const b = g.getBoundingClientRect(); return [b.left, b.top, b.width, b.height] }
      const drawn = () => { const out: number[][] = [], t = document.createTreeWalker(card, NodeFilter.SHOW_TEXT); while (t.nextNode()) out.push(words(t.currentNode)); for (const el of q("*")) if (!el.matches(".sw, .x")) { const b = el.getBoundingClientRect(); out.push([b.left, b.top, b.width, b.height]) } return JSON.stringify([card.getBoundingClientRect().height, out]) }
      const own = (el: HTMLElement, inset: number) => { const b = el.getBoundingClientRect(); let n = 0
        for (const x of [b.left + inset, b.left + b.width / 2, b.right - inset]) for (const y of [b.top + inset, b.top + b.height / 2, b.bottom - inset]) { const t = document.elementFromPoint(x, y); if (t === el || el.contains(t)) n++ }
        return n }
      const small = q(".sw, .x").map((el) => { const b = el.getBoundingClientRect(), t = words(el); return { name: el.textContent, tall: Math.min(44, Math.round(b.height * 10) / 10), past: Math.min(8, Math.round(10 * Math.min(t[0] - b.left, b.right - t[0] - t[2])) / 10), own: own(el, 0.5) } })
      // every field and button beside them: 200 points each, over its whole box (a rounded corner is nobody's, so it is asked again without the room)
      const grid = () => q("input, button").map((el) => { const b = el.getBoundingClientRect(); let n = 0
        for (let i = 0; i < 20; i++) for (let k = 0; k < 10; k++) { const t = document.elementFromPoint(b.left + (i + 0.5) * b.width / 20, b.top + (k + 0.5) * b.height / 10); if (t === el || el.contains(t)) n++ }
        return { name: el.textContent || el.getAttribute("type"), own: n } }), rest = grid()
      const said = q("div").some((d) => !d.children.length && getComputedStyle(d).color === "rgb(255, 154, 143)" && d.getClientRects().length > 0), now = drawn()
      for (const el of q(".sw, .x")) { el.style.padding = "0"; el.style.margin = "0" }
      return { small, rest, bare: grid(), said, still: drawn() === now }
    })
    expect(r.said, `${what}: premise`).toBe(error)
    expect(r.small, `${what}: 44 px tall, 8 px past the words, all nine points its own`).toEqual([{ name: "×", tall: 44, past: 8, own: 9 }, { name: mode === "create" ? "Log in" : "Create account", tall: 44, past: 8, own: 9 }])
    expect(r.bare.map((b) => [b.name, b.own >= 190]), `${what}: premise: the form's fields and buttons, each its own box`).toEqual(["email", "password", mode === "create" ? "Create account" : "Log in", "Continue with Google"].map((name) => [name, true]))
    expect(r.rest, `${what}: every other control keeps its own points, all it has without that room`).toEqual(r.bare)
    expect(r.still, `${what}: nothing drawn moves for it`).toBe(true)
    read++
  }
  expect(read, "both forms, with the error line and without").toBe(4)
})

/*
 * MUTANTS (tests/artifacts/neural_app_mutants.mjs, in the built app; each red at its own claim, against a green run of the same test):
 *   list-door-star      the star opens the list menu for everyone                            1  "the star: the door is up"
 *   list-door-row       the box keeps the menu's width, and Not now drops under the button   1  "the star: the door …"
 *   list-door-plus      the + makes a list for everyone                                      1  "the +: the door is up"
 *   list-door-not-now   Not now is remembered in the settings                                1  "every key of the browser's storage …"
 *   list-door-forgets   the form opened from the door carries no technique                   2  "signed in: …"
 *   list-door-google    the menu reopens on the page it was left from alone                  3  "back from Google"
 *   list-door-holder    a device that holds a list is asked too                              4  "today's menu, its one list"
 *   list-door-received  Save on a received class keeps it unasked                            5  "Save on a received class: the door is up"
 *   list-door-decks     the panel's rebuild shuts any menu                                   6  from the map: "the same menu is still there"
 *   list-door-decks-mid ...and one with no star                                              6  from the drawer: the same
 *   list-door-seat-id   the star is looked for by its own id, not its site's                 6  from the map: "it hangs from the star …"
 *   list-door-middle    the middle has no width, so the menu stands at the edge              7  "as far from the left edge as from the right"
 *   class-kept-note-*   the note carries no class: v1.418.1's app                            5  "logged in by email: kept" · 8  "back from Google: kept"
 *   class-kept-second-copy  kept without asking whether the account holds it                 5  "no second copy"
 *   class-kept-no-pull  kept before the account's lists are in                               9  "the pull failed: nothing is kept"
 *   list-door-rebuilt   a star built again is no longer the menu's star: v1.418.1's app      11 "the same door is still there"
 *   list-door-rebuilt-says · -moves   the new star says its menu is shut · the menu stays where it was   11 "… says that its menu is open" · "the door stands beside it …"
 *   class-kept-refused  Dismiss leaves the class in the sign-in's note                       12 "a class refused is not kept"
 *   list-door-save-rebuilt  a class's Save built again is not looked for                     13 "the same door is still there"
 *   class-kept-by-a-guest-tab  Save in a guest's tab does not ask whether the browser holds a session   14 "loaded again …: still one"
 *   class-kept-on-its-page-alone  the note's class kept only where its page is on screen    15 "signed in on another page"
 *   class-kept-before-the-lists  Save on an account's page does not wait for its lists       16 "the press is seen to be taken"
 *   class-kept-unseen   it waits, and the button does not say so                             16 the same
 *   class-answer-forgotten  a refusal written without reading what the other tab stored     17 "kept already: not offered again"
 *   form-link-area      the link is its words again, 14 px tall                              10 "44 px tall, 8 px past the words …"
 *   form-link-area-moves   its room is not given back                                        10 "nothing drawn moves for it"
 *   form-link-area-greedy  its room lies over the button above                               10 "every other control keeps its own …"
 * Who is a guest, which tab reopens the menu and what it waits for are rules, their mutants in tests/list_door.test.mjs.
 */
