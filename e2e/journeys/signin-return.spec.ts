import { expect, test, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { installNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/**
 * SIGNING IN KEEPS YOUR PLACE AND YOUR CHOICES (v1.414.0). A guest reading a page makes an account with Google, which returns every
 * player to the site's front door ("/"): the app opens the page they left from, once, and the new account starts with the choices
 * the guest had made. What this journey proves and no unit can: a REAL page load between the press and the return, the real façade
 * and progress host, boot's own call (`_openReturn` after `ingest`), and the reader's article on screen at the end.
 *   1. at 1440 by mouse, from a Principle (its index is not loaded at boot): the page, its address, one history entry fewer than a
 *      second page would need, the choice kept and shown in Settings, nothing said on the board, one sign-in counted;
 *   2. at 390x844 by touch, the same from a technique's role page;
 *   3. a player who gives up at Google and comes back to the front door is moved nowhere and is still a guest.
 * The rules (untrusted and unknown addresses, a tab already on a page, an older tab, a note past its time, two tabs, private mode)
 * are tests/signin_return.test.mjs; what may and may not come with the choices, and to which account, is
 * tests/guest_join_safety.test.mjs S1 to S17 (the account here is brand-new: the fixture's cloud has no row for it).
 *
 * HARNESS: the synthetic SDK of e2e/fixtures/neural-auth-sdk.ts, with the two halves of a Google round trip added here: the press
 * navigates to the façade's own `redirectTo` with a `?code=`, and on that load the client signs the player in before it answers who
 * they are, then takes the code off the address, as auth-js does. NOT HERE: Google, PKCE, Supabase. Test mode starts no roll by
 * itself, so the race with the opening's own hand-over is not in this file: that a reference page's index is waited for with
 * nothing held is the unit file's test 11, and the live app was measured with the index late (docs/Changelog-Archive.md, v1.414.0).
 * MUTANTS (21 Dec 2026, each in a rebuilt bundle): boot's own `_openReturn()` call removed → tests 1 and 2 (the page never opens when
 * the note is taken before the graph is in, which no unit can see: the unit harness calls boot's order itself); the note written
 * without the page → 1, 2, 3; the choices never offered → 1, 2 (the cloud never holds them). Round 2: the choices never offered
 * (`_joinGuestPractice(false)`) → 1, 2 again; the guest's own stamps carried → 1, 2 (the cloud's stamps are not 0). The rest: the
 * unit files' headers.
 */

const READY = '[data-reader][data-reader-ready="true"]'
const W = "signin-return-a"

async function roundTrip(page: Page) {
  await installNeuralAuthSDK(page)
  await page.addInitScript(() => {
    const w = window as any, real = w.supabase
    // a capture spy the site's own loader keeps (an array is its queue): PR shards are keyless, deploys keyed (CLAUDE.md 6.4)
    w.posthog = w.posthog || []
    w.supabase = { createClient: (...args: any[]) => {
      const client = real.createClient(...args), auth = client.auth, read = auth.getSession
      auth.signInWithOAuth = async ({ options }: any) => {
        sessionStorage.setItem("__ng_keep", "1")   // the harness wipes storage on a load that does not carry this
        sessionStorage.setItem("__oauth", (window as any).__giveUp ? "" : "signin-return-a")
        location.assign(options.redirectTo + ((window as any).__giveUp ? "" : "?code=synthetic-code"))
        return { data: {}, error: null }
      }
      const who = sessionStorage.getItem("__oauth")
      if (who && /[?&]code=/.test(location.search)) {
        let done: Promise<void> | null = null
        auth.getSession = async () => {
          await (done = done || (async () => {
            await new Promise(r => setTimeout(r, 30))   // the exchange
            sessionStorage.removeItem("__oauth")
            history.replaceState(history.state, "", location.pathname)
            w.__authOwnerFixture.emit("SIGNED_IN", who, { email: "player@example.com", name: "Player" })
          })())
          return read()
        }
      }
      return client
    } }
  })
  await page.route(/\/app\/game-values\.js(?:\?|$)/, route => route.abort("failed"))
}
async function press(page: Page, sel: string, what: string, touch: boolean) {
  const j = journey(page)
  if (!touch) return j.clickByMouse(sel, what)
  const at = await page.evaluate(s => {
    const el = document.querySelector(s), r = el && el.getBoundingClientRect()
    if (!el || !r) return null
    const x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return top && (top === el || el.contains(top)) ? { x, y } : null
  }, sel)
  expect(at, what + ": its centre is on screen and nothing covers it").not.toBeNull()
  await page.touchscreen.tap(at!.x, at!.y)
}
async function openAccount(page: Page, touch: boolean) {
  if (!(await page.locator(".ngAcctChip").isVisible())) await press(page, ".ng-logo", "the drawer icon", touch)
  await press(page, ".ngAcctChip", "the badge", touch)
  await expect(page.locator('[data-settings-group="account"]')).toBeVisible()
  await journey(page).settingsAtRest()
}
const guestReading = async (page: Page, path: string) => {
  const j = journey(page)
  j.allowNavigation(/^http:\/\/localhost:\d+\/(\?code=synthetic-code)?$/, "Google's round trip: the press leaves the page and the player is returned to the front door")
  await j.boot(path, { keepTutorial: true, beforeNavigate: roundTrip })
  await waitNeuralAuthOwner(page, null)
  await expect(page.locator(READY), "premise: the guest is reading the page").toHaveAttribute("data-reader-path", path)
  return j
}
const google = async (page: Page, touch: boolean) => {
  await openAccount(page, touch)
  await press(page, '[data-settings-group="account"] [data-account="create"]', "Create account", touch)
  await page.evaluate(() => [...document.querySelectorAll(".ng-modal button")].find(b => /Continue with Google/.test(b.textContent || ""))!.setAttribute("data-spec-google", ""))
  await press(page, "[data-spec-google]", "Continue with Google", touch)
}

async function story(page: Page, path: string, touch: boolean) {
  await guestReading(page, path)
  // one choice, through the app's own setter (which choice a row writes is settings-choices.spec.ts)
  await page.evaluate(() => { const a = (window as any).__neural; a.set("landQuestions", false); a.set("dailyGoal", 35); a._flushSave() })
  await page.evaluate(() => { (window as any).__beforeGoogle = 1 })
  await google(page, touch)
  await page.waitForFunction(() => !(window as any).__beforeGoogle && !!(window as any).__neural, undefined, { timeout: 60_000 })
  await waitNeuralAuthOwner(page, W)

  await expect(page.locator(READY), "the page the player left from is open again").toHaveAttribute("data-reader-path", path, { timeout: 30_000 })
  const at = await page.evaluate(() => ({ url: location.pathname + location.search + location.hash, title: document.title, note: localStorage.getItem("bjj-neural-signin-intent"), roll: (window as any).__neural.currentPos }))
  expect(at.url, "its own address, with nothing of the round trip left on it").toBe(path)
  expect(at.title, "and its own title").not.toMatch(/^BJJ Graph - /)
  expect(at.note, "the note is spent").toBeNull()
  await expect(page.locator(READY + " h1").first()).toBeVisible()

  // the new account holds the choices on the device and in its cloud, each stamped 0 (it loses every clash with the account's own)
  await expect.poll(() => page.evaluate(id => { const s = (window as any).__authOwnerFixture.cloudOf(id); return s && [s.settings.landQuestions, s.settings.dailyGoal, s.settingsAt.landQuestions, s.settingsAt.dailyGoal] }, W), { timeout: 15_000 }).toEqual([false, 35, 0, 0])
  expect(await page.evaluate(() => { const a = (window as any).__neural; return [a.get("landQuestions", true), a.get("dailyGoal", 20), a._arrivalSay || null] }), "read by the app, and nothing is said about practice").toEqual([false, 35, null])
  expect(await page.evaluate(() => { const g = JSON.parse(localStorage.getItem("bjj-neural-owner:guest:progress")!).blob; return [g.settings.landQuestions, g.settings.dailyGoal] }), "the guest's copy still holds its own").toEqual([false, 35])
}

test("a guest reading a Principle makes an account with Google at 1440: back on the page, once, with the choices made as a guest", async ({ page }) => {
  await story(page, "/Principles/Frames", false)
  // once: the front door opened again, signed in, stays the front door
  const j = journey(page)
  await j.boot("/", { preserveStorage: true, keepTutorial: true })
  await waitNeuralAuthOwner(page, W)
  await page.waitForTimeout(800)
  expect(await page.evaluate(() => [location.pathname, (window as any).__neural._reader?.path || null]), "never a second time").toEqual(["/", null])
})

test.describe("phone 390x844, by touch", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test("a guest reading a technique makes an account with Google at 390: back on the page, with the choices made as a guest", async ({ page }) => {
    await story(page, "/Transitions/Knee-Slice-Pass/Attacker", true)
  })
})

test("a player who gives up at Google and comes back to the front door is moved nowhere", async ({ page }) => {
  await guestReading(page, "/Principles/Frames")
  await page.evaluate(() => { (window as any).__giveUp = true })
  await google(page, false)
  await page.waitForFunction(() => location.pathname === "/" && !(window as any).__giveUp && !!(window as any).__neural?.nodes?.length, undefined, { timeout: 60_000 })
  await waitNeuralAuthOwner(page, null)
  await page.waitForTimeout(800)
  expect(await page.evaluate(() => [location.pathname, (window as any).__neural._reader?.path || null])).toEqual(["/", null])
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bjj-neural-signin-intent")!).page), "the note waits for a sign-in that completes").toBe("/Principles/Frames")
})
