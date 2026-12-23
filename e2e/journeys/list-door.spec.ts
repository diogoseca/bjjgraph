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
 *   5. a class received over a link is shown, whole, to a guest; Save meets the door; "Not now" leaves the class where it is; and
 *      after a log-in from that door the class is still there and Save keeps it, in the account;
 *   6. the menu given back after a sign-in STAYS when the decks land under it (the reader of #587, fault 1: the panel's rebuild shut
 *      it in 15 of 33 returns), and hangs from the map's star, which on half the seats carries the seat's own id (fault 2);
 *   7. with no star of the technique on screen it opens in the middle;
 *  10. the form's own small controls take a press over 44 px (390x631, 320x568, 1280x800).
 * WHO MEETS IT (a build with no accounts, an account played offline, a sign-in being verified) and which tab the menu opens in are
 * rules, in tests/list_door.test.mjs.
 *
 * HARNESS: the synthetic SDK of e2e/fixtures/neural-auth-sdk.ts, which also gives this keyless build an account service
 * (`__SUPABASE_URL`): without one there is no door, so every other list journey here meets the menu as before. DEPLOYS ARE KEYED:
 * a @curated journey that makes a guest's first list by hand must sign in first (share-lists.spec.ts "the + beside Your lists").
 * Added to the SDK here: a log-in by email, and Google's round trip as signin-return.spec.ts has it. NOT HERE: Supabase, Google,
 * the confirmation email of a sign-up (its tab is a rule in the units).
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
      auth.signInWithPassword = async () => { w.__authOwnerFixture.emit("SIGNED_IN", "list-door-a", who); return { data: {}, error: null } }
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
  await page.route(/\/app\/game-values\.js(?:\?|$)/, (r) => r.abort("failed"))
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
      if (top && (top === el || el.contains(top))) return { x, y }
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
    const j = await guest(page)
    const want = await page.evaluate(() => { const a = (window as W).__neural, ns = a.nodes.filter((n: W) => n.ty === "transitions" && typeof n.o === "number").sort((p: W, q: W) => p.o - q.o); return [ns[10], ns[200], ns[600]].map((n: W) => n.id as string) })
    const code = await page.evaluate((ids) => { const a = (window as W).__neural, id = a.newList(); for (const n of ids) a.addToList(n, id); const c = a.listShareCode(id); a.deleteList(id); return c as string }, want)
    const shell = readFileSync(resolve(PUBLIC, "l.html"))
    await page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))
    await j.boot(`/l/${code}`, { initialState: PRACTISED })
    await waitNeuralAuthOwner(page, null)
    const received = () => page.evaluate(() => { const a = (window as W).__neural; return { class: [...(a._sharedIncoming?.ids || [])].sort(), lit: a._focusIdxSet ? a._focusIdxSet.size : 0 } })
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
    await logInFromDoor(page, v.touch)
    expect((await received()).class, "signed in: the class is still there").toEqual([...want].sort())
    expect(await lists(page), "and not kept by the sign-in: Save is asked again").toEqual([])
    if (!(await page.locator("[data-shared-save]").isVisible())) await press(page, "[data-share-open]", "the class's cue", v.touch)
    await press(page, "[data-shared-save]", "Save, signed in", v.touch)
    await expect.poll(async () => (await lists(page)).map((l: W) => [...l.items].sort()), { message: "kept" }).toEqual([[...want].sort()])
    await expect.poll(async () => (await cloud(page))?.lists.map((l: W) => [...l.items].sort()), { message: "in the account's cloud", timeout: 20_000 }).toEqual([[...want].sort()])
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
      const small = q(".sw, .x").map((el) => { const b = el.getBoundingClientRect(), t = words(el); return { name: el.textContent, tall: b.height >= 44, past: Math.floor(Math.min(t[0] - b.left, b.right - t[0] - t[2]) + 0.01) >= 8, own: own(el, 0.5) } })
      const rest = q("input, button").map((el) => ({ name: el.textContent || el.getAttribute("type"), own: own(el, 2) }))
      const said = q("div").some((d) => !d.children.length && getComputedStyle(d).color === "rgb(255, 154, 143)" && d.getClientRects().length > 0), now = drawn()
      for (const el of q(".sw, .x")) { el.style.padding = "0"; el.style.margin = "0" }
      return { small, rest, said, still: drawn() === now }
    })
    expect(r.said, `${what}: premise`).toBe(error)
    expect(r.small, `${what}: 44 px tall, 8 px past the words, all nine points its own`).toEqual([{ name: "×", tall: true, past: true, own: 9 }, { name: mode === "create" ? "Log in" : "Create account", tall: true, past: true, own: 9 }])
    expect(r.rest, `${what}: every other control keeps its own nine points`).toEqual(["email", "password", mode === "create" ? "Create account" : "Log in", "Continue with Google"].map((name) => ({ name, own: 9 })))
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
 *   form-link-area      the link is its words again, 14 px tall                              10 "44 px tall, 8 px past the words …"
 *   form-link-area-moves   its room is not given back                                        10 "nothing drawn moves for it"
 *   form-link-area-greedy  its room lies over the button above                               10 "every other control keeps its own …"
 * Who is a guest, which tab reopens the menu and what it waits for are rules, their mutants in tests/list_door.test.mjs.
 */
