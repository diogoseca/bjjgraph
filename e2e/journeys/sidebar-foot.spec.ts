import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { handTakes, journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/**
 * THE SIDEBAR'S FOOT (SIDE2, v1.409.0). The owner, 17 Dec 2026: "settings make no sense, it should go straight to settings, and
 * the terms, privacy, stars, and feedback should be a final line under the user card in side bar or something". The badge's menu
 * (v1.94.0 to v1.408.x; this file was account-menu.spec.ts and pinned it) is GONE. The cog opens Settings on General, the badge
 * opens Settings on Account (a new group, second), the card under the name says what you know, and the last line under it holds
 * Feedback, Terms, Privacy, Contact and GitHub's ★ N.
 *
 * THE CAPABILITY CHECKLIST IS THIS SPEC (the design report's §1): every row the menu held has a home, one claim a row, for a guest
 * and for an account, at 1440x900 by mouse and 390x631 by a real touch (claim 1; each row is a `test.step` named for it):
 *   Settings · Feedback · Terms · Privacy · Contact · GitHub's ★ N · Mastered N (the card) · Mastered's share X% (Account) · Mastered's list
 *   (Account's Show them) · Moves known N (the card) · Moves known "of M" (Account) · Create account and Log in (a guest: Account,
 *   and the card's own link, "Log in" before progress, "Save" after) · the address (an account: Account, inside the no-capture mark)
 *   · Sign out (an account: Account's own button; the real path is claim 5) · the storage error (the card's "Not saving on this
 *   device" in amber, Account's full sentence) · Offline (claim 2).
 * LOSSES: the address row's tooltip (`title`: the address, or the name), and its assertion; Account prints the whole address,
 * wrapped (claim 13), and an account with no address its name. A guest with nothing yet sees no "Mastered 0" or "Moves known 0"
 * unless they open Account (the card stays empty until a number is above 0), and the event `neural_account_menu_opened` ended;
 * `neural_settings_opened` carries the group (`tab`: "account" from the badge, "app" from the cog) and where (`from`, claim 12).
 *
 * v1.418.0: A GUEST'S FOOT IS ITS OWN (guest-foot.spec.ts): the button "Create account" with "Log in" beside it and the goal in the
 * place of the name. What a guest had on the card is said elsewhere, each still a claim here: Mastered N and Moves known N in
 * Settings, Account; the storage error under the goal; Save is the button. The claims about the card's own words (3, 4, 6, 11), and
 * the last line under the name (7) and the rest boxes under the practice card (8), are the signed-in foot's: they run signed in.
 *
 * WHAT THE PROTOTYPE DID NOT COVER (the orchestrator's ruling 5), each a claim here:
 *   2. OFFLINE (the account's session check fails on a reload, so this device's copy plays unverified): the card says Offline, and
 *      Account explains it and keeps Create account and Log in, as the menu did.
 *   3. A HAND THAT CANNOT BE DEALT: the card leaves the moves out and Account prints no moves row: never a false 0.
 *   4. A GI / NO-GI FLIP IN SETTINGS WITH THE SIDEBAR OPEN: the card and Account count the new ruleset's moves at once.
 *   5. A REAL SIGN-OUT through the auth facade, with a stand-in cloud that HOLDS the account's list and a sign-out HELD open:
 *      Settings is shut before the sign-out is asked (it is tied to the account that opened it), the badge says Guest after, the
 *      guest holds none of the account's lists, and the cloud still does.
 *   (the address inside the no-capture mark is claim 1's row; no-identity-in-analytics.spec.ts scans the whole page)
 * THE SIX NEW CLAIMS, each with its named mutant (tests/artifacts/neural_app_mutants.mjs; the table is in the archive, v1.409.0):
 *   a. the cog opens General and the badge opens Account: claim 1's rows "Settings" and "Mastered's share"        [foot-tabs]
 *   b. the card never triggers the full corpus count: claim 6                                                      [foot-total]
 *   c. no GitHub request before the person's first press: footer-feedback.spec.ts             [first-press, first-press-ask]
 *   d. sign out closes Settings before it signs out: claim 5, and tests/settings_presentation.test.mjs   [foot-signout-order]
 *   e. focus returns after a keyboard press and not after a mouse press: sidebar.spec.ts (the keyboard walk, and N3) [foot-focus]
 *   f. the map's avatar still sits on the foot's: belt-avatar.spec.ts claim 1                                          [foot-pb]
 * AND THE ORCHESTRATOR'S RULING ON THE LAST LINE'S AIR (save-lines.spec.ts went red: the line stood flush under the row and took
 * the guest's Save / Log in's bottom 7.5 px): 12 px above the line, the foot's padding 48 px (4 x its 12 px inset).
 *   g. both targets whole, sampled at their edges on the real foot, the link's ending before the line's: claim 7, at 1440x900,
 *      390x631 and 360x640, as Log in and as Save                                                                      [foot-air]
 *   h. at 390x631 the open sidebar holds everything at full size; only the list gives room: claim 9, guest and signed in
 * AND THE INDEPENDENT READER'S FINDINGS ON PR #554:
 *   i. the same account reported again (a tab's return, a token refresh) leaves Settings as it is: claim 10           [foot-who]
 *   j. a write that fails says so on the card at once, and the next that succeeds clears it: claim 11             [foot-err-now]
 * AND THE ORCHESTRATOR'S ROUND 1 ON PR #554:
 *   k. `neural_settings_opened` says where Settings was opened from (`from`: cog, account): claim 12
 *   l. a 60-character address wraps inside Account's row at 390 px: claim 13
 *   m. a sign-out refused, thrown, or overtaken by another owner, Settings open on Account while offline then back, and an
 *      account with no address: tests/settings_presentation.test.mjs (units; the e2e fixture's sign-out always succeeds)
 *   n. a failed sign-out opens Account again, its line read over a phone's open drawer, Sign out taking the retry: claim 14
 *   o. a late failure opens nothing over what the person did since (they played a move): claim 15; the line belongs to the
 *      opening the failure made, and a modal or another address since: tests/settings_presentation.test.mjs
 *   p. every opening says where it came from: cog and account (claim 12), signout_failed (claim 14), reader
 *      (hidden-sections.spec.ts D2)
 * Kept from the menu's spec: its claim 11 (the account row keeps its rest boxes under Master the game's card), now with the last
 * line's four (claim 8). Gone with the menu: its toggling, its place over the slab, its separator and row counts, its outside
 * tap, its Esc step (the ladder lost the menu's step and nothing else: Esc shuts Settings, then the drawer, claim 1's
 * "Settings" row), its reduced-motion entry, the slab pressed or Entered under it (claims 8 and 9: nothing opens over the foot
 * but a modal), and the cog's `aria-expanded` (claim 10: the cog opens Settings, a dialog, and is named for it).
 */

type W = any
const PLAYER = { id: "foot-player", email: "player@example.com", name: "Player Example" }
const DAY = 20402
const ORD = JSON.parse(readFileSync(resolve(__dirname, "../../node_ordinals.json"), "utf8")).ordinals as Record<string, number>
/** one move known (a Yes; moves-mastery.spec.ts's seed: Mount top's Knee on Belly, dealt there) and one deck mastered */
const SEAT = ORD["Positions/Mount"] + "/top", MOVE = ORD["Transitions/Mount-to-Knee-on-Belly"]
const SIZES = [["1440x900 by mouse", { width: 1440, height: 900 }, false], ["390x631 by touch", { width: 390, height: 631 }, true]] as const
const ACCT = '[data-settings-group="account"]'

/** a press where a player presses: the control scrolled into its own scroller's view, at its measured centre, which must be it */
async function press(page: Page, sel: string, what: string, touch: boolean) {
  const at = await page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => (e as HTMLElement).getClientRects().length) as HTMLElement | undefined
    if (!el) return null
    el.scrollIntoView({ block: "nearest" })
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
    return top && (top === el || el.contains(top)) ? { x, y } : null
  }, sel)
  expect(at, `${what}: on the screen, and what a press at its centre reaches`).not.toBeNull()
  if (touch) await page.touchscreen.tap(at!.x, at!.y); else await page.mouse.click(at!.x, at!.y)
}
/** the Settings group up (its `_settingsTab`), or null when Settings is not the open modal */
const settingsOn = (page: Page) => page.evaluate(() => { const a = (window as W).__neural, m = a.modalRef.current as HTMLElement; return m && m.style.display === "flex" ? a._settingsTab : null })
const shut = (page: Page) => page.evaluate(() => (window as W).__neural.closeModal())
const card = (page: Page) => page.evaluate(() => { const s = document.querySelector("[data-you-known]") as HTMLElement; return { text: s.textContent, shown: s.getClientRects().length > 0, err: s.hasAttribute("data-err"), color: getComputedStyle(s).color } })
const listNames = (page: Page) => page.evaluate(() => Object.values((window as W).__neural.lists || {}).map((r: W) => r.name))

async function openDrawer(page: Page, touch: boolean) {
  if (!(await page.evaluate(() => !!(window as W).__neural.deckShown))) await press(page, ".ng-logo", "the drawer icon", touch)
  await expect(page.locator(".ngAcctChip"), "the foot is drawn").toBeVisible()
}
/** the badge: Settings, on Account, at rest */
async function account(page: Page, touch: boolean) {
  await openDrawer(page, touch)
  await press(page, ".ngAcctChip", "the badge", touch)
  await expect(page.locator(ACCT), "the badge opened Settings on Account").toBeVisible({ timeout: 30_000 })
  await journey(page).settingsAtRest()
}
async function guest(page: Page) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  await journey(page).boot("/")
  await page.waitForFunction(() => !!(window as W).__neural?._progressLoaded && !!(window as W).__neural?.nodes?.length)
}
async function signedIn(page: Page) {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  await journey(page).boot("/", { beforeNavigate: beforeNeuralAuthNavigate })
  await waitNeuralAuthOwner(page, null)
  await signInNeuralAuthSDK(page, PLAYER.id, { email: PLAYER.email, name: PLAYER.name })
}
/** what the card counts, written as a player's record holds it: Mount|Top's deck recalled three times (mastered) and one Yes */
const seedKnown = (page: Page) => page.evaluate(({ seat, move, day }) => {
  const a = (window as W).__neural
  a.rec = { ...(a.rec || {}), "Mount|Top": 3 }
  a.moves = { ...(a.moves || {}), [seat]: { [move]: [day - 1, 3, day - 4, 1] } }
  a._movesRev = (a._movesRev || 0) + 1
  a._paintBadge()
  return { mastered: a.masteredCount(), known: a._movesKnown() }
}, { seat: SEAT, move: String(MOVE), day: DAY })

// ── 1. THE CHECKLIST ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
for (const who of ["guest", "signed in"] as const) {
  for (const [label, viewport, touch] of SIZES) {
    test.describe(`the checklist, ${who}, ${label}`, () => {
      test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
      test(`every row the badge's menu held has its home, one claim a row (${who}, ${label})`, async ({ page }) => {
        if (who === "guest") await guest(page); else await signedIn(page)
        await openDrawer(page, touch)
        expect(await page.locator(".ngAcctChip").evaluate((el) => !!el.closest(".ng-drill")), "the badge is in the drawer").toBe(true)
        await expect(page.locator(".ng-account-menu"), "no menu anywhere").toHaveCount(0)

        await test.step("the card says nothing while nothing is above 0", async () => {
          expect(await card(page), "a new player's card is empty").toMatchObject({ text: "", shown: false, err: false })
        })
        if (who === "guest") await test.step("Log in: the card's own link, before there is progress", async () => {
          await expect(page.locator(".ngSignupCta"), "the guest's link says Log in").toHaveAttribute("data-cta", "login")
          await press(page, ".ngSignupCta", "Log in on the card", touch)
          await expect(page.locator("body")).toContainText("Welcome back")
          await shut(page)
        })
        await test.step("Settings: the cog opens Settings on General, one press", async () => {
          await press(page, ".ng-you-cog", "the cog", touch)
          await expect.poll(() => settingsOn(page), { message: "the cog opened General" }).toBe("app")
          await expect(page.locator(".ng-you-cog"), "the cog is named for what it opens").toHaveAttribute("aria-label", "Settings")
          if (!touch) {
            await page.keyboard.press("Escape")
            await expect.poll(() => settingsOn(page), { message: "Esc shuts Settings first" }).toBe(null)
            expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "...and leaves the drawer").toBe(true)
          } else await shut(page)
        })
        for (const [item, what, opened] of [["feedback", "Feedback", "[data-feedback-title]"], ["terms", "Terms", '.ng-legal[data-legal="terms"] [data-legal-short]'], ["privacy", "Privacy", '.ng-legal[data-legal="privacy"] [data-legal-short]'], ["contact", "Contact", '.ng-legal[data-legal="contact"] [data-legal-short]']] as const) {
          await test.step(`${what}: the last line's ${what} opens it, one press`, async () => {
            await expect(page.locator(`.ng-last [data-last="${item}"]`)).toHaveText(what)
            await press(page, `[data-last="${item}"]`, what, touch)
            if (item === "feedback") await expect(page.locator(opened)).toHaveText("Feedback")
            else await expect(page.locator(opened), `the ${what} box read its page`).not.toBeEmpty({ timeout: 20_000 })
            await shut(page)
          })
        }
        await test.step("★ N: the last line's link to the repository, in a new tab; '★' while no count has landed, GitHub its tooltip", async () => {
          const gh = page.locator(".ng-last [data-gh-chip]")
          await expect(gh).toHaveAttribute("href", "https://github.com/diogoseca/bjjgraph")
          await expect(gh).toHaveAttribute("target", "_blank")
          await expect(gh, "the harness answers no request: the star, no count").toHaveText("★")
          await expect(gh, "where it goes, for a pointer").toHaveAttribute("title", "GitHub")
        })
        expect(await seedKnown(page), "premise: one deck mastered and one move known").toEqual({ mastered: 1, known: 1 })
        if (who === "signed in") await test.step("Mastered N and Moves known N: on the card, each once above 0", async () => {
          expect(await card(page)).toMatchObject({ text: "1 mastered · 1 move", shown: true, err: false })
        })
        else await test.step("Create account: the foot's button, with where the progress is kept once there is some; it opens the form", async () => {
          await expect(page.locator("[data-goal-kept]"), "a guest's foot says where it is kept, in the place of the card's figures (Account has those, below)").toHaveText("Kept in this browser only")
          expect(await page.locator(".ng-badge-who").evaluate((e) => Math.round(e.getBoundingClientRect().width)), "the card's words are not drawn for a guest").toBe(0)
          await press(page, ".ng-join", "Create account on the foot", touch)
          await expect(page.locator("body")).toContainText("Create your account")
          await shut(page)
        })
        await account(page, touch)
        await test.step("Mastered's share of the game: Settings, Account (the badge's group)", async () => {
          expect(await settingsOn(page), "the badge opened Account").toBe("account")
          await expect(page.locator(`${ACCT} [data-account-mastered] .ng-set-t`)).toHaveText(/^Mastered 1 · \d+%$/)
        })
        await test.step("Moves known, of M: Settings, Account, under Mastered", async () => {
          await expect(page.locator(`${ACCT} [data-account-moves] .ng-set-t`)).toHaveText(/^Moves known 1 of \d[\d,]*$/)
          await expect(page.locator(`${ACCT} [data-account-moves] .ng-set-h`)).toHaveText("Moves you answered right the last time, in gi.")
        })
        if (who === "guest") {
          await test.step("Create account and Log in: Account's own buttons", async () => {
            await expect(page.locator(`${ACCT} .ng-set-t`).first()).toHaveText("Guest")
            await press(page, `${ACCT} [data-account="create"]`, "Create account", touch)
            await expect(page.locator("body")).toContainText("Create your account")
            await shut(page); await account(page, touch)
            await press(page, `${ACCT} [data-account="login"]`, "Log in", touch)
            await expect(page.locator("body")).toContainText("Welcome back")
            await shut(page); await account(page, touch)
          })
        } else {
          await test.step("the address: Account prints it, inside the no-capture mark and nowhere outside it", async () => {
            await expect(page.locator(`${ACCT} .ng-set-t .ph-no-capture`)).toHaveText(PLAYER.email)
            const outside = await page.evaluate(({ sel, email }) => {
              const w = document.createTreeWalker(document.querySelector(sel)!, NodeFilter.SHOW_TEXT), hits: string[] = []
              for (let n = w.nextNode(); n; n = w.nextNode()) if ((n.textContent || "").includes(email) && !n.parentElement!.closest(".ph-no-capture")) hits.push(n.textContent!)
              return hits
            }, { sel: ACCT, email: PLAYER.email })
            expect(outside, "no text of Account outside the mark names the address").toEqual([])
          })
          await test.step("Sign out: Account's own button, and no Create account or Log in", async () => {
            await expect(page.locator(`${ACCT} [data-account="signout"]`)).toHaveText("Sign out")
            await expect(page.locator(`${ACCT} [data-account="create"], ${ACCT} [data-account="login"]`)).toHaveCount(0)
          })
        }
        await test.step("Mastered's list: Account's Show them opens it", async () => {
          await press(page, `${ACCT} [data-account="mastered"]`, "Show them", touch)
          await expect(page.locator(ACCT), "Settings gave way to the list").toHaveCount(0)
          await expect(page.locator(".ng-modal"), "the Mastered list, its one deck counted").toContainText("1 technique")
          await shut(page)
        })
        await test.step("the storage error: the card says Not saving on this device, in amber; Account says why", async () => {
          await page.evaluate(() => { const a = (window as W).__neural; a._progressStorageError = "storage-unwritable"; a._paintBadge() })
          if (who === "signed in") expect(await card(page)).toMatchObject({ text: "Not saving on this device", shown: true, err: true, color: "rgb(233, 189, 112)" })
          else {
            await expect(page.locator("[data-goal-kept]"), "a guest's, under the goal").toHaveText("Not saving on this device")
            await expect(page.locator("[data-goal-kept]")).toHaveCSS("color", "rgb(233, 189, 112)")
          }
          await account(page, touch)
          await expect(page.locator(`${ACCT} p[role="status"]`)).toHaveText("Progress could not be saved on this device. Keep this page open and free some browser storage.")
          await shut(page)
        })
      })
    })
  }
}

// ── 2. OFFLINE ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
for (const [label, viewport, touch] of SIZES) {
  test.describe(`offline, ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`offline: the card says Offline, and Account explains it and keeps Create account and Log in (${label})`, async ({ page }) => {
      await signedIn(page)
      // auth-owner.spec.ts "local-only D3": the account's session check fails on the next load, so this device's copy plays unverified
      await page.evaluate(() => {
        const w = window as W, a = w.__neural
        a.setPaused(true); a.clearTimers(); a._flushSave()
        w.__authOwnerFixture.failSessions(true)
        sessionStorage.setItem("__ng_keep", "1")
      })
      await page.reload({ waitUntil: "domcontentloaded" })
      await expect.poll(() => page.evaluate(() => {
        const a = (window as W).__neural
        return { mounted: !!a && !a.__ngDestroyed && !!a._progressLoaded && !!(a.nodes || []).length, owner: a?._progressOwner?.id || null, localOnly: !!a?._progressLocalOnly }
      }), { timeout: 60_000, message: "this device's copy of the account plays, unverified" }).toEqual({ mounted: true, owner: PLAYER.id, localOnly: true })
      await openDrawer(page, touch)
      await expect(page.locator(".ngAcctChip b"), "the card still says Offline").toHaveText("Offline")
      await account(page, touch)
      await expect(page.locator(`${ACCT} .ng-set-t`).first()).toHaveText("Offline")
      await expect(page.locator(`${ACCT} .ng-set-h`).first()).toHaveText("Your account can’t be reached. What you do is kept on this device until you’re back online.")
      await expect(page.locator(`${ACCT} [data-account]`).filter({ hasNotText: "Show them" })).toHaveText(["Create account", "Log in"])
      await expect(page.locator(`${ACCT} .ph-no-capture`), "no address is printed for an unverified account").toHaveCount(0)
    })
  })
}

// ── 3. A HAND THAT CANNOT BE DEALT ───────────────────────────────────────────────────────────────────────────────────────────────
test.describe("a hand that cannot be dealt, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a known seat whose hand fails to deal: the card leaves the moves out and Account prints no moves row, never a false 0", async ({ page }) => {
    await signedIn(page)
    await openDrawer(page, false)
    expect(await seedKnown(page), "premise").toEqual({ mastered: 1, known: 1 })
    expect((await card(page)).text, "premise: the card counts the move").toBe("1 mastered · 1 move")
    await page.evaluate(() => {
      const a = (window as W).__neural
      a.__realOptionsFor = a.optionsFor
      a.optionsFor = function () { throw new Error("the known seat's hand fails") }
      a._movesRev++; a._paintBadge()
    })
    expect(await card(page), "the moves left out, the mastered kept: no '0 moves'").toMatchObject({ text: "1 mastered", shown: true })
    await account(page, false)
    await expect(page.locator(`${ACCT} [data-account-mastered]`), "Mastered is still there").toHaveCount(1)
    await expect(page.locator(`${ACCT} [data-account-moves]`), "no moves row: never 'Moves known 0 of …'").toHaveCount(0)
    await page.evaluate(() => { const a = (window as W).__neural; a.optionsFor = a.__realOptionsFor })
  })
})

// ── 4. A GI / NO-GI FLIP WITH THE SIDEBAR OPEN ───────────────────────────────────────────────────────────────────────────────────
test.describe("a gi / no-gi flip with the sidebar open, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("the flip, made in Settings over the open drawer, repaints the card and Account for the new ruleset at once", async ({ page }) => {
    await signedIn(page)
    await openDrawer(page, false)
    // a move known in gi that no no-gi hand deals: a seat dealt in gi, and a technique of its hand that no-gi does not have
    const seeded = await page.evaluate((day) => {
      const a = (window as W).__neural
      if (a._giMode !== "gi") return null
      for (const n of a.nodes) {
        if (n.ty !== "positions" || !a.rsAllowsIdx(n.idx)) continue
        const o = a._ordById.get(a.siteIdOf(n.id)); if (o == null) continue
        for (const role of ["top", "bottom"]) {
          // the dealt hand's own option nodes (`_dealtOpts`, what `_dealtOrds` files by), and the corpus's verdict on each
          const only = (a._dealtOpts(n.idx, role) || []).find((d: W) => a.nodes[d.idx]?.cal?.avail?.nogi === false)
          if (only) {
            const ord = String(a._ordById.get(a.siteIdOf(a.nodes[only.idx].id)))
            a.moves = { [o + "/" + role]: { [ord]: [day - 1, 3, day - 4, 1] } }; a._movesRev = (a._movesRev || 0) + 1; a._paintBadge()
            return { seat: n.id + "/" + role, move: a.nodes[only.idx].id, known: a._movesKnown() }
          }
        }
      }
      return null
    }, DAY)
    expect(seeded, "premise: a gi-only move is known").toMatchObject({ known: 1 })
    expect((await card(page)).text, "premise: the card counts it in gi").toBe("1 move")
    await press(page, ".ng-you-cog", "the cog", false)
    await journey(page).settingsAtRest()
    await press(page, "[data-settings-gi] button:nth-child(2)", "No-gi", false)
    await expect.poll(() => page.evaluate(() => (window as W).__neural._giMode), { message: "premise: the ruleset is no-gi" }).toBe("nogi")
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: the drawer is open under Settings").toBe(true)
    expect(await card(page), "the card counts no-gi's moves at once: none known, so it says nothing").toMatchObject({ text: "", shown: false })
    await press(page, "#ng-stab-account", "Account in Settings", false)
    await expect(page.locator(`${ACCT} [data-account-moves] .ng-set-h`)).toHaveText("Moves you answered right the last time, in no-gi.")
    await expect(page.locator(`${ACCT} [data-account-moves] .ng-set-t`)).toHaveText(/^Moves known 0 of \d[\d,]*$/)
  })
})

// NOT HERE: account-menu.spec.ts also asserted that sign-in, the menu's use and sign-out preserve every legacy byte on the device;
// that has no e2e successor. tests/progress_owner.integration.test.mjs covers it at the data layer: do not take this test for it.
// ── 5. A REAL SIGN-OUT, THE STAND-IN CLOUD HOLDING THE ACCOUNT'S LIST ────────────────────────────────────────────────────────────
for (const [label, viewport, touch] of SIZES) {
  test.describe(`sign out, ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`Sign out shuts Settings before it signs out; the guest holds none of the account's lists, the cloud still does (${label})`, async ({ page }) => {
      await signedIn(page)
      await page.evaluate(() => {
        const a = (window as W).__neural, node = a.nodes.find((n: W) => n.o != null && n.ty === "positions")
        const id = a.newList("Account practice"); a.addToList(node.id, id); a._flushSave()
      })
      expect(await listNames(page), "premise: the account holds its list").toContain("Account practice")
      const cloudNames = () => page.evaluate((id) => Object.values(((window as W).__authOwnerFixture.cloudOf(id) || {}).lists || {}).map((r: W) => r.name), PLAYER.id)
      await expect.poll(cloudNames, { message: "premise: the stand-in cloud holds the account's list", timeout: 20_000 }).toContain("Account practice")
      // the facade's sign-out, HELD until released, recording what was up when it was asked
      await page.evaluate(() => {
        const w = window as W, A = w.__bjjAuth, real = A.signOut
        w.__so = { calls: [] as W[] }
        A.signOut = (...x: unknown[]) => {
          const m = w.__neural.modalRef.current as HTMLElement
          w.__so.calls.push({ modal: m.style.display, account: !!document.querySelector('[data-settings-group="account"]') && m.style.display === "flex" })
          return new Promise((res) => { w.__so.release = () => res(real.apply(A, x)) })
        }
      })
      await account(page, touch)
      await press(page, `${ACCT} [data-account="signout"]`, "Sign out", touch)
      await expect.poll(() => page.evaluate(() => (window as W).__so.calls.length), { message: "the sign-out was asked once" }).toBe(1)
      expect(await page.evaluate(() => (window as W).__so.calls[0]), "Settings was shut BEFORE the sign-out was asked").toEqual({ modal: "none", account: false })
      expect(await settingsOn(page), "and stays shut while the sign-out is held").toBe(null)
      await expect(page.locator(".ngAcctChip b"), "still the account while it is held").toHaveText(PLAYER.name)
      await page.evaluate(() => (window as W).__so.release())
      await waitNeuralAuthOwner(page, null)
      await expect(page.locator(".ngAcctChip"), "back to Guest").toContainText("Guest")
      expect(await listNames(page), "the guest holds none of the account's lists").not.toContain("Account practice")
      expect(await cloudNames(), "and the cloud still holds them").toContain("Account practice")
      expect(await settingsOn(page), "no Settings over the guest").toBe(null)
    })
  })
}

// ── 6. THE CARD NEVER ASKS FOR THE CORPUS TOTAL ──────────────────────────────────────────────────────────────────────────────────
test.describe("the card's count, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("the card counts what you know without the corpus total: M is counted only when Account asks for it", async ({ page }) => {
    await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
    // the record is the guest's, and the account receives it at the sign-in (v1.418.0: the card's words are the signed-in foot's)
    await journey(page).boot("/", { beforeNavigate: beforeNeuralAuthNavigate, initialState: { v: 2, rec: { "Mount|Top": 3 }, moves: { [SEAT]: { [MOVE]: [DAY - 1, 3, DAY - 4, 1] } } } })
    await waitNeuralAuthOwner(page, null)
    await signInNeuralAuthSDK(page, PLAYER.id, { email: PLAYER.email, name: PLAYER.name })
    await openDrawer(page, false)
    await expect.poll(async () => (await card(page)).text, { message: "the card says what the record holds" }).toBe("1 mastered · 1 move")
    // shut and opened again: the card repaints on every open, and still never asks for M
    await page.evaluate(() => (window as W).__neural.setDeckOpen(false)); await openDrawer(page, false)
    expect(await page.evaluate(() => (window as W).__neural._movesTotals ?? null), "no corpus walk: `_movesTotals` was never counted").toBe(null)
    await account(page, false)
    await expect(page.locator(`${ACCT} [data-account-moves] .ng-set-t`)).toHaveText(/^Moves known 1 of \d[\d,]*$/)
    expect(await page.evaluate(() => Object.keys((window as W).__neural._movesTotals || {})), "Account's line counts M, once, for its ruleset").toEqual(["gi"])
  })
})

// ── 7. THE LAST LINE'S TARGETS ───────────────────────────────────────────────────────────────────────────────────────────────────
for (const [label, viewport] of [["1440x900", { width: 1440, height: 900 }], ["390x631", { width: 390, height: 631 }], ["360x640", { width: 360, height: 640 }]] as const) {
  test.describe(`the last line's targets, ${label}`, () => {
    test.use({ viewport })
    for (const who of ["guest", "signed in"] as const) test(`every word of the last line is its own target at nine points, ${who === "guest" ? "under the goal's column" : "under the name's column"}, inside the drawer (${who}, ${label})`, async ({ page }) => {
      if (who === "guest") await guest(page); else await signedIn(page)
      await openDrawer(page, false)
      // BOTH TARGETS AT THEIR EDGES, ON THE REAL FOOT (the orchestrator's ruling, SIDE2): the line's words, and over them the guest's
      // link (`[data-badge-save]`), a whole 44 px target that ends before the line's begins (the 12 px of air above the line; until
      // the ruling the line stood flush and took the link's bottom 7.5 px, and save-lines.spec.ts went red). Read with nothing kept and
      // again with something kept (signed in: the card's figures beside it). v1.418.0: a guest's link is "Log in" both times and
      // stands beside "Create account", its target ending before that button; the line starts under the goal,
      // which stands where the name did. Signed in there is no link, and the line starts under the name, as it did for everyone.
      for (const stake of [false, true]) {
        // ...and the second time with a star count of the longest kind drawn ("★ 1.2k"), the line at its fullest
        if (stake) { await seedKnown(page); await page.evaluate(() => { const a = (window as W).__neural; a._ghStars = 1234; a._refreshGhChip() }) }
        await expect(page.locator("[data-gh-label]"), "premise: the star's count").toHaveText(stake ? "★ 1.2k" : "★")
        const read = await page.evaluate(() => {
          const own = (el: Element, pts: [number, number][]) => pts.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)) }).length
          const line = document.querySelector(".ng-last") as HTMLElement, name = (document.querySelector(document.querySelector("[data-guest]") ? "[data-goal-line]" : ".ngAcctChip b") as HTMLElement).getBoundingClientRect()
          const L = line.getBoundingClientRect(), D = (document.querySelector(".ng-drill") as HTMLElement).getBoundingClientRect()
          const items = [...line.children].map((el) => {
            // the target is the word and 6 px either side, 3 under 380 px, down to the foot's edge (`.ng-last>:after`, inset 0 -6px
            // -12px); a point 1 px in
            const side = innerWidth < 380 ? 3 : 6, r = el.getBoundingClientRect(), x0 = r.left - side + 1, x1 = r.right + side - 1, y0 = r.top + 1, y1 = r.bottom + 12 - 1
            const pts: [number, number][] = []
            for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) pts.push([x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy])
            return { what: el.getAttribute("data-last") || "github", own: own(el, pts), h: Math.round(r.height + 12), l: r.left - side, r: r.right + side }
          })
          // the link's target: its box's middle, max(its width + 8, 44) wide, 44 tall (`.ngSignupCta::after`); a point 1 px in
          const cta = document.querySelector("[data-badge-save]") as HTMLElement, c = cta.getBoundingClientRect()
          const cx = c.left + c.width / 2, cy = c.top + c.height / 2, hw = Math.max(c.width + 8, 44) / 2
          const pts: [number, number][] = []
          for (const x of [cx - hw + 1, cx, cx + hw - 1]) for (const y of [cy - 21, cy, cy + 21]) pts.push([x, y])
          return {
            items, left: Math.round(L.left - name.left), inside: L.left >= D.left && L.right <= D.right + 0.5 && L.bottom + 12 <= Math.min(D.bottom, innerHeight) + 0.5,
            join: (document.querySelector(".ng-join") as HTMLElement).getBoundingClientRect().right, ctaLeft: cx - hw,
            cta: { kind: cta.getAttribute("data-cta"), text: (cta.textContent || "").trim(), shown: c.width > 0, own: own(cta, pts), air: Math.round((L.top - (cy + 22)) * 10) / 10 },
          }
        })
        const when = stake ? "with something kept" : "with nothing kept"
        expect(read.items.map((i) => i.what), "Feedback, Terms, Privacy, Contact, GitHub").toEqual(["feedback", "terms", "privacy", "contact", "github"])
        for (const i of read.items) expect(i.own, `${when}: ${i.what}: all nine points of its target are its own`).toBe(9)
        for (const i of read.items) expect(i.h, `${i.what}: a 36 px target (24 of line, 12 under it)`).toBe(36)
        expect(read.left, who === "guest" ? "the line starts under the goal" : "the line starts under the name").toBe(0)
        expect(read.inside, "whole inside the drawer and the screen").toBe(true)
        for (const [i, x] of read.items.slice(1).entries()) expect(x.l - read.items[i].r, `${when}: ${read.items[i].what} and ${x.what}: their targets do not meet`).toBeGreaterThanOrEqual(0)
        if (who === "signed in") { expect(read.cta.shown, "signed in: no link").toBe(false); continue }
        expect([read.cta.kind, read.cta.shown], `premise (${when}): the guest's link is Log in`).toEqual(["login", true])
        expect(read.ctaLeft, `${when}: its target begins after the button ends`).toBeGreaterThanOrEqual(read.join)
        expect(read.cta.own, `${when}: the guest's ${read.cta.text}: all nine points of its 44 px target are its own`).toBe(9)
        expect(read.cta.air, `${when}: and its target ends before the line's begins`).toBeGreaterThanOrEqual(0)
      }
    })
  })
}

// ── 8. THE ACCOUNT ROW UNDER MASTER THE GAME'S CARD KEEPS ITS REST BOXES (account-menu.spec.ts claim 11, R4) ──────────────────────
for (const [label, viewport, touch] of [["1440x900 by mouse", { width: 1440, height: 900 }, false]] as const) {
  test.describe(`the account row under the card, ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`the account row keeps its rest boxes with Master the game's card open from the slab (${label})`, async ({ page }) => {
      // SIGNED IN SINCE v1.418.0: a guest's row changes when the card opens, by design (guest-foot.spec.ts claim 3 has it coming back to
      // the pixel). So the link's own boxes left this claim with the guest: its text is measured nowhere else under the card
      await signedIn(page)
      /** the row's boxes to a tenth of a pixel: the badge, the name and its text (a range over it), the cog, the last line's five */
      const row = () => page.evaluate(() => {
        const b = (r: DOMRect) => [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10)
        const name = document.querySelector(".ngAcctChip b") as HTMLElement, rg = document.createRange(); rg.selectNodeContents(name)
        return { badge: b(document.querySelector(".ngAcctChip")!.getBoundingClientRect()), name: b(name.getBoundingClientRect()), text: b(rg.getBoundingClientRect()),
          cog: b(document.querySelector(".ng-you-cog")!.getBoundingClientRect()), last: [...document.querySelectorAll(".ng-last>*")].map((e) => b(e.getBoundingClientRect())) }
      })
      await press(page, ".ng-logo", "the drawer icon", touch)
      await expect.poll(() => page.evaluate(() => !!(window as W).__neural.deckShown), { message: "premise: the drawer is open" }).toBe(true)
      await expect(page.locator(".ngAcctChip b"), "premise: the account's name in the row").toHaveText(PLAYER.name)
      const rest = await row()
      expect([rest.cog[3], ...rest.last.map((l) => l[3])], "premise: at rest the cog is 34 px tall, the last line's words 24").toEqual([34, 24, 24, 24, 24, 24])
      await press(page, '[data-goal-slab] [data-b="due"]', "the goal slab", touch)
      await expect(page.locator(".ng-drill[data-practice-page]"), "premise: the slab opened Master the game").toHaveCount(1)
      const open = await row()
      test.info().annotations.push({ type: "measured", description: JSON.stringify({ rest, open }) })
      expect(open, "the badge, the name, its text, the cog and the last line where they were at rest").toEqual(rest)
      expect(Math.max(...open.last.map((l) => l[1] + l[3])), "the last line inside the screen").toBeLessThanOrEqual(viewport.height)
    })
  })
}

// ── 9. AT 390x631 THE OPEN SIDEBAR HOLDS EVERYTHING AT FULL SIZE (the orchestrator's ruling on the 12 px above the last line) ──────
// The foot is 48 px of bottom padding since that ruling (4 x the foot's 12 px inset; 36 in the design, 12 on dev). What pays for it is
// the one part of the drawer that scrolls, the list; nothing else gives way. Claimed, at a real short phone (390x631) by touch, as a
// guest with something kept (its own foot since v1.418.0, 4 px taller) and signed in: the head, the search and the foot are each
// their full height (nothing clipped: client height >= scroll height), every control in them is whole on the screen and its own at
// its middle (elementFromPoint), and the list still shows the Explore group whole, its heading and all six kinds, unscrolled.
for (const who of ["guest", "signed in"] as const) {
  test.describe(`the open sidebar at 390x631 by touch, ${who}`, () => {
    test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
    test(`at 390x631 the open sidebar holds everything at full size; only the list gives room (${who})`, async ({ page }) => {
      if (who === "guest") await guest(page)
      else await signedIn(page)
      await seedKnown(page)
      await openDrawer(page, true)
      await page.waitForTimeout(400) // the drawer's own entry
      const read = await page.evaluate(() => {
        const D = (document.querySelector(".ng-drill") as HTMLElement).getBoundingClientRect(), list = document.querySelector(".ng-learning-list") as HTMLElement, Lr = list.getBoundingClientRect()
        const parts = [".ng-drawer-head", ".ng-explorer-tools", ".ng-acctwrap"].map((s) => { const el = document.querySelector(s) as HTMLElement; return { s, h: el.offsetHeight, clipped: el.scrollHeight > el.clientHeight + 0.5 } })
        const controls = [...document.querySelectorAll(":is(.ng-drawer-head, .ng-explorer-tools, .ng-acctwrap) :is(button, a[href], input)")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" }).map((e) => {
          const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return { what: (e.getAttribute("aria-label") || e.getAttribute("data-last") || e.textContent || e.tagName).trim().slice(0, 24), whole: r.left >= D.left - 0.5 && r.right <= D.right + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, own: !!t && (t === e || e.contains(t)) }
        })
        const kinds = ["Explore", "Positions", "Transitions", "Submissions", "Systems", "Principles", "Learning"].map((n) => {
          const w = document.createTreeWalker(list, NodeFilter.SHOW_TEXT); let t: Node | null
          while ((t = w.nextNode())) if ((t.textContent || "").trim() === n) { const r = (t.parentElement as HTMLElement).getBoundingClientRect(); return { n, whole: r.top >= Lr.top - 0.5 && r.bottom <= Lr.bottom + 0.5 } }
          return { n, whole: false }
        })
        return { drawer: [Math.round(D.top), Math.round(D.bottom)], parts, controls, kinds, list: Math.round(Lr.height), scrolled: list.scrollTop }
      })
      console.log(`SIDE2FIT 390x631 | ${who} | list ${read.list} px | ${read.parts.map((p) => `${p.s} ${p.h}`).join(", ")} | ${read.controls.length} controls`)
      expect(read.drawer, "premise: the drawer stands the screen's full height").toEqual([0, 631])
      for (const p of read.parts) expect(p.clipped, `${p.s}: its full height, nothing clipped`).toBe(false)
      expect(read.controls.length, "premise: the head's, the search's and the foot's controls are found").toBeGreaterThanOrEqual(9)
      for (const c of read.controls) expect(c, `${c.what}: whole on the screen and its own at its middle`).toMatchObject({ whole: true, own: true })
      expect(read.scrolled, "premise: the list as it opens, unscrolled").toBe(0)
      for (const k of read.kinds) expect(k.whole, `the list still shows "${k.n}" whole`).toBe(true)
    })
  })
}

// ── 10. THE SAME ACCOUNT REPORTED AGAIN DRAWS NOTHING (the reader of PR #554) ───────────────────────────────────────────────────────
// Settings' Account names who you are, so `updateAccountUI` draws Settings again when that changes. auth-js reports the SAME account
// again on a tab's return and on every token refresh (`_applyUser`), and a redraw each time took a number half typed in Settings (the
// daily goal commits on `change`) and its focus. Claimed through the real path: the account reported again, Settings on Practice with
// a goal typed and not committed, the field still the same element, still holding it, still focused. Mutant: foot-who.
test.describe("the same account reported again, 1440x900 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("the same account reported again leaves Settings as it is: a goal half typed stays, and its focus", async ({ page }) => {
    await signedIn(page)
    await page.evaluate(() => (window as W).__neural.openSettings("flashcards"))
    await journey(page).settingsAtRest()
    const goal = page.locator('input[aria-label="Daily goal"]')
    await goal.click()
    await goal.fill("37")
    const after = await page.evaluate(() => {
      const a = (window as W).__neural, el = document.querySelector('input[aria-label="Daily goal"]') as HTMLInputElement & { __typed?: number }
      el.__typed = 1
      let drawn = 0; const ui = a.updateAccountUI; a.updateAccountUI = function () { drawn++; return ui.apply(this, arguments) }
      try { a._applyUser({ id: a._authUserId, email: a.user.email, user_metadata: { name: a.user.name } }) }   // what auth-js's repeat leads to
      finally { a.updateAccountUI = ui }
      const now = document.querySelector('input[aria-label="Daily goal"]') as HTMLInputElement & { __typed?: number }
      return { premise: [!!a._authUserId && !!a.user, drawn], same: now === el && now.__typed === 1, value: now.value, focused: document.activeElement === now }
    })
    expect(after.premise, "premise: an account is signed in, and the repeat reached the account's paint once").toEqual([true, 1])
    expect([after.same, after.value, after.focused], "the account reported again: the field is the same, holding 37, focused").toEqual([true, "37", true])
  })
})

// ── 11. A WRITE THAT FAILS SAYS SO ON THE CARD AT ONCE (the reader of PR #554) ──────────────────────────────────────────────────────
// The card's "Not saving on this device" waited for the next badge paint. Claimed on the real path: the device refuses the write
// (`setItem` throws, as a full or blocked storage does), a save is made, and the card says so with nothing else painted; the next
// write that succeeds clears it. Mutant: foot-err-now.
test.describe("a write that fails, 1440x900 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a write that fails says so on the card at once, and the next that succeeds clears it", async ({ page }) => {
    await signedIn(page)   // a guest's says it under the goal: guest-foot.spec.ts claim 2
    await openDrawer(page, false)
    const read = await page.evaluate(() => {
      const a = (window as W).__neural, t = document.querySelector("[data-you-known]") as HTMLElement, put = Storage.prototype.setItem
      const before = t.textContent
      Storage.prototype.setItem = function () { throw new DOMException("full", "QuotaExceededError") }
      try { a._flushSave() } finally { Storage.prototype.setItem = put }
      const failed = { text: t.textContent, err: t.hasAttribute("data-err"), why: a._progressStorageError }
      a._flushSave()
      return { before, failed, cleared: { text: t.textContent, err: t.hasAttribute("data-err") } }
    })
    expect(read.before, "premise: a new account's card says nothing").toBe("")
    expect(read.failed, "the write refused: the card says so at once").toEqual({ text: "Not saving on this device", err: true, why: "storage-unwritable" })
    expect(read.cleared, "the next write stored: the card says nothing again").toEqual({ text: "", err: false })
  })
})

// ── 12. WHERE SETTINGS WAS OPENED FROM (the orchestrator's round 1 on PR #554) ─────────────────────────────────────────────
// `neural_settings_opened` counts the badge's presses too since the menu went (`tab: account`); `from` keeps the old reading
// apart: `cog` from the cog, `account` from the badge (its avatar and name); `signout_failed` (claim 14) and `reader`
// (hidden-sections.spec.ts D2) are the other two openings. docs/SEO.md records it beside the ended event.
test.describe("where Settings was opened from, 1440x900 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("neural_settings_opened says where it was opened from: the cog (from cog, on General) and the badge (from account, on Account)", async ({ page }) => {
    await guest(page)
    await page.evaluate(() => { const w = window as W; w.__phEvents = []; w.posthog = { capture: (e: string, p: W) => w.__phEvents.push({ e, p }) } })
    await openDrawer(page, false)
    await press(page, ".ng-you-cog", "the cog", false)
    await expect.poll(() => settingsOn(page), { message: "the cog opened Settings" }).toBe("app")
    await shut(page)
    await press(page, ".ngAcctChip", "the badge", false)
    await expect.poll(() => settingsOn(page), { message: "the badge opened Settings" }).toBe("account")
    const sent = await page.evaluate(() => (window as W).__phEvents.filter((x: W) => x.e === "neural_settings_opened").map((x: W) => ({ tab: x.p.tab, from: x.p.from })))
    expect(sent, "one event an opening, each saying where it came from").toEqual([{ tab: "app", from: "cog" }, { tab: "account", from: "account" }])
  })
})

// ── 13. A LONG ADDRESS IN ACCOUNT, 390 px (the orchestrator's round 1 on PR #554) ──────────────────────────────────────────
// A 60-character address (example.com) in Account's identity row: it wraps inside its row, and nothing runs past the card.
const LONG = "player.with.a.very.long.name.for.testing.wrap.ok@example.com"
test.describe("a long address, 390x631 by touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  test("a 60-character address wraps inside Account's row at 390 px: no line runs past the card, and the card does not scroll sideways", async ({ page }) => {
    expect(LONG.length, "premise: the address is 60 characters").toBe(60)
    await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
    await journey(page).boot("/", { beforeNavigate: beforeNeuralAuthNavigate })
    await waitNeuralAuthOwner(page, null)
    await signInNeuralAuthSDK(page, PLAYER.id, { email: LONG, name: PLAYER.name })
    await account(page, true)
    const m = await page.evaluate((sel) => {
      const t = document.querySelector(sel + " .ng-set-t") as HTMLElement, mark = t.querySelector(".ph-no-capture") as HTMLElement
      const c = (window as W).__neural.modalCardRef.current as HTMLElement, cr = c.getBoundingClientRect()
      const rights = [...mark.getClientRects()].map((r) => r.right)
      return { text: mark.textContent, lines: mark.getClientRects().length, over: t.scrollWidth - t.clientWidth, right: Math.max(t.getBoundingClientRect().right, ...rights),
        rowRight: (t.parentElement as HTMLElement).getBoundingClientRect().right, card: cr.right, cardOver: c.scrollWidth - c.clientWidth }
    }, ACCT)
    expect(m.text, "premise: the long address is the one printed").toBe(LONG)
    expect(m.over, `the address wraps in its row ${JSON.stringify(m)}`).toBeLessThanOrEqual(0)
    expect(m.right, `no line of it runs past its row ${JSON.stringify(m)}`).toBeLessThanOrEqual(m.rowRight + 0.5)
    expect(m.cardOver, `the card does not scroll sideways ${JSON.stringify(m)}`).toBeLessThanOrEqual(0)
  })
})

// ── 14. A SIGN-OUT THAT FAILS, 390x631 (the orchestrator's ruling on PR #554) ─────────────────────────────────────────────
// The announcer's "Sign-out failed" stood under a phone's open drawer, which takes the screen: unread. A failed or refused
// sign-out now opens Account again, its status line saying so above Sign out, where the person reads it; Sign out takes the
// retry, and a second failure says it again. The lifters and the counts are tests/settings_presentation.test.mjs's.
test.describe("a sign-out that fails, 390x631 by touch", () => {
  test.use({ viewport: { width: 390, height: 631 }, hasTouch: true, isMobile: true })
  test("a refused sign-out opens Account again with its line, which the person can read over the open drawer; Sign out takes the retry, and a second failure says it again", async ({ page }) => {
    await signedIn(page)
    await page.evaluate(() => { const a = (window as W).__neural; a.__asked = 0; a._auth = () => ({ signOut: async () => { a.__asked++; return { error: { message: "refused" } } } }) })
    await page.evaluate(() => { const w = window as W; w.__phEvents = []; w.posthog = { capture: (e: string, p: W) => w.__phEvents.push({ e, p }) } })
    await account(page, true)
    expect(await page.evaluate(() => !!(window as W).__neural.deckShown), "premise: the drawer is open under Settings").toBe(true)
    const line = () => page.evaluate((sel) => {
      const g = document.querySelector(sel), p = g && g.querySelector("[data-signout-err]") as HTMLElement | null
      if (!p || !p.getClientRects().length) return null
      const r = p.getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { text: p.textContent, role: p.getAttribute("role"), reached: !!e && p.contains(e) }
    }, ACCT)
    for (const n of [1, 2]) {
      await press(page, `${ACCT} [data-account="signout"]`, n === 1 ? "Sign out" : "Sign out, the retry", true)
      await expect.poll(line, { message: `failure ${n}: the person can read it, over the open drawer`, timeout: 15_000 })
        .toEqual({ text: "Sign-out failed. Please try again.", role: "status", reached: true })
      await journey(page).settingsAtRest()
    }
    expect(await page.evaluate(() => (window as W).__neural.__asked), "two presses, two sign-outs asked").toBe(2)
    await expect(page.locator(".ngAcctChip b"), "still signed in here").toHaveText(PLAYER.name)
    const sent = await page.evaluate(() => (window as W).__phEvents.filter((x: W) => x.e === "neural_settings_opened").map((x: W) => ({ tab: x.p.tab, from: x.p.from })))
    expect(sent, "each failure's opening says so: from signout_failed, after the badge's own").toEqual([
      { tab: "account", from: "account" }, { tab: "account", from: "signout_failed" }, { tab: "account", from: "signout_failed" }])
  })
})

// ── 15. A LATE FAILURE, AFTER THE PERSON PLAYED ON, 1440x900 (the orchestrator's round 2 on PR #554) ─────────────────────────
// The sign-out request has no time limit, so its failure can land after the person went back to the map and played. Account
// opens again only on the page as the press left it (`_pageStamp`); here the person played a move with its key since, so the
// announcer alone says it, no modal comes up over the roll, and the roll's keys still play. The move is let resolve before the
// failure lands: a live move owns the announcer's one slot (`setEvent`), which is that slot's own rule, older than this PR.
// The stamp's other counts (a modal, an address) are tests/settings_presentation.test.mjs's. Mutant signout-stamp: red here.
test.describe("a late sign-out failure, 1440x900 by mouse", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("a sign-out failure that lands after the person played a move opens nothing over the roll: the announcer says it, and the roll's keys still play", async ({ page }) => {
    test.setTimeout(150_000)
    await signedIn(page)
    const j = journey(page)
    await j.land("Mount Top")
    await page.evaluate(() => { const a = (window as W).__neural; a.__release = null; a._auth = () => ({ signOut: () => new Promise((r) => { a.__release = r }) }) })
    await account(page, false)
    await press(page, `${ACCT} [data-account="signout"]`, "Sign out", false)
    await expect.poll(() => settingsOn(page), { message: "premise: the press shut Settings, its sign-out out" }).toBe(null)
    const moves = () => page.evaluate(() => (window as W).__neural.moveCount as number)
    // pane-law.spec.ts's road "its digit": the hand slides clear of the open drawer on the game's clock, then its first card is
    // pressable and "1" plays it
    const handUp = () => page.evaluate(() => {
      const a = (window as W).__neural, oc = (a._optionCards || []).find((c: W) => !c.opt.threat), card = oc && (oc.card as HTMLElement)
      if (!card) return false
      const b = (card.querySelector(".ng-choice-title-button") as HTMLElement) || card, r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return !!top && (top === b || b.contains(top) || card.contains(top))
    })
    const playOne = async (what: string) => {
      await j.advance(1500)
      expect(await handUp(), `${what}: premise, a hand dealt and its first card pressable beside the drawer`).toBe(true)
      await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
      const m0 = await moves()
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
      await handTakes(page)   // not in the half second after the sort (press-after-sort.spec.ts)
      await page.keyboard.press("1")
      await j.advance(300)
      expect(await page.evaluate((m) => { const a = (window as W).__neural; return a.moveCount > m || !!a._execution || !!a.pulse }, m0), what).toBe(true)
    }
    await playOne("premise: the person played a move with its key, the sign-out still out")
    await j.nextHand()
    await page.evaluate(() => (window as W).__neural.__release({ error: { message: "refused" } }))
    await page.waitForTimeout(500)
    expect.soft(await settingsOn(page), "no modal over the roll").toBe(null)
    expect.soft(await page.evaluate(() => (window as W).__neural.evKickerRef.current?.textContent), "the announcer says it").toBe("Sign-out failed")
    await playOne("the roll's keys still play")
    await expect(page.locator(".ngAcctChip b"), "still signed in here").toHaveText(PLAYER.name)
  })
})

