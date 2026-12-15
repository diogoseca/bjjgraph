import { test, expect, type Page } from "@playwright/test"
import { journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

/**
 * THE BADGE AND ITS MENU (owner U46 b, v1.242.0) — the account chip that sat bottom-right since
 * v1.94.0 is now the badge at the drawer's foot (see sidebar.spec.ts for the drawer itself). The
 * owner's contract, one line each:
 *
 *   1. The badge is inside the drawer; a mouse click opens `.ng-account-menu` above it, and a second
 *      click shuts it. The drawer already holds the game paused (pane law); the menu changes nothing.
 *   2. The menu is short. Signed out: Mastered (the detail, after opening) │ Settings · Feedback ·
 *      Create account · Log in, and one small line: Terms · Privacy · GitHub (U67 a).
 *   3. Signed in: the email (not a control) · Mastered │ Settings · Feedback ·
 *      Sign out; no import row (v1.262.0: guest practice joins at sign-in, guest-join.spec.ts). Sign out flips the badge.
 *   4. Rows open the real surfaces: the auth modal, Settings (U60 b; its Notifications tab is not drawn for an account whose
 *      training-day email is off while the email is not live, U139 a, notifications-tab.spec.ts), the merged Feedback form
 *      (U67 a), the legal boxes (LEGAL3: the page's own short version, read from /terms and /privacy; legal-pages.spec.ts owns them), the Mastered list.
 *   5. Esc closes the menu FIRST, then the drawer; an outside tap closes the menu too.
 *   6. On a 390x844 phone the badge and its menu sit in thumb reach and on screen; the main rows are
 *      44px targets, the small line's at least 24px.
 *   7. Under prefers-reduced-motion the menu appears static.
 *   8. THE GOAL SLAB PRESSED WITH THE MENU OPEN (the independent reader of v1.401.0, M1): the slab sits in the menu's own wrap
 *      (the drawer's foot), so a press on it did not count as outside, and Master the game opened with the menu still over its
 *      card. At 1440x900 by mouse and 390x631 by touch: the menu opened by the cog, the slab pressed, the menu shut, and Master
 *      the game open with no menu over its card. Mutant M1 (the slab's exception taken out of `_acctMenuAway`, rebuilt, this
 *      claim run, restored with cmp) → red at "the slab's press shut the menu".
 *   9. ENTER ON THE GOAL SLAB WITH THE MENU OPEN (v1.401.4, the reader's R1 on aefc28853): claim 8 by keys. At 1440x900 the menu
 *      opened by the cog (a mouse), then Shift+Tab back to the slab and Enter: no pointerdown, so `_acctMenuAway` never ran and
 *      the menu stayed over Master the game's card. `_goalPress` now shuts it. Red on dev v1.401.0's build at "the slab's Enter
 *      shut the menu"; mutant R1m (the line taken out of `_goalPress`) → red there.
 *  10. THE COG SAYS ITS MENU'S STATE, AND CLOSING HANDS FOCUS BACK TO WHAT OPENED IT (v1.401.4, the reader's R3): the cog had
 *      `aria-haspopup="menu"` and never `aria-expanded`, and closing the menu from a key sent focus to the badge whatever opened
 *      it. Both openers now say open or shut (one menu), and Esc from a menu the cog opened by Enter puts focus back on the cog
 *      (the badge's own way is unchanged). Red on dev v1.401.0's build at "the cog says its menu is shut"; mutant R3b (focus
 *      back to the badge always) → red at "focus back on the cog".
 *  11. THE ACCOUNT ROW UNDER MASTER THE GAME'S CARD KEEPS ITS REST BOXES (v1.401.4, R4, seen on the v1.401.0 preview at
 *      1440x900 as a guest): the practice page's 44 px floor for its buttons (challenge-ui.css) reached the foot, so "Log in"
 *      grew from 16 px to 44 (its top kept, its text 14 px lower, its box past the screen's bottom) and the cog from 34 to 44.
 *      At 1440x900 by mouse: the badge, the link (and its text) and the cog in the same boxes at rest and with the card open
 *      from the slab, the link inside the screen. Red on dev v1.401.0's build at "where they were at rest" (link 16 -> 44 px,
 *      its text 866.5 -> 880.5, its box to 909.5; cog 34 -> 44); mutant R4m (the row's rule taken out) → red there. A 390x631
 *      phone does not show the row under the card (read on dev's build: the link hidden there), so it has no such case.
 * Keyboard reach (Tab to the badge, Enter, the small links by key) is sidebar.spec.ts's claim 7.
 * U61 c / U67 a red-proof (SIDECX2): restoring About or the separate Request a technique row
 * each fails its named absence assertion in the signed-out claim (1 test ran per control).
 * Both killed; no new non-kills. Exact patches: tests/artifacts/sidebar_r3_mutants.json.
 */

const menuOpen = (page: Page) =>
  page.evaluate(() => {
    const m = document.querySelector(".ng-account-menu") as HTMLElement | null
    return !!m && m.style.display !== "none"
  })
const paneShown = (page: Page) => page.evaluate(() => !!(window as any).__neural.deckShown)

test("the badge sits in the drawer and opens its menu above itself", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await expect(page.locator(".ngAcctChip"), "no corner chip on the map").toBeHidden()
  await j.clickByMouse(".ng-logo", "the drawer icon")
  expect(await page.locator(".ngAcctChip").evaluate((el) => !!el.closest(".ng-drill")), "the badge is in the drawer").toBe(true)
  expect(await menuOpen(page), "menu starts shut").toBe(false)
  await j.clickByMouse(".ngAcctChip", "the badge")
  expect(await menuOpen(page), "badge click opened the menu").toBe(true)
  expect(await paneShown(page), "the drawer stays").toBe(true)
  await expect(page.locator(".ngAcctChip")).toHaveAttribute("aria-expanded", "true")
  const m = await j.boxOf(".ng-account-menu", "the account menu")
  const badge = await j.boxOf(".ngAcctChip", "the badge")
  expect(m.y + m.height, "menu sits above the badge").toBeLessThanOrEqual(badge.y + 1)
  // ABOVE THE WHOLE FOOT (v1.401.0, LAB PARITY against 3987): the goal slab sits over the badge, and the menu stands over the
  // slab, 10 px above it, its right edge on the you row's (the cog's), as the lab's does at 1440x900 and 390x631 (menu
  // 111..347 x 463..780 over a slab at 790); before, it covered the slab, anchored on the badge alone (67..303 x ..830)
  // (read once the menu's own entrance has settled: it rises a few px as it fades in)
  const foot = () => page.evaluate(() => {
    const r = (s: string) => document.querySelector(s)!.getBoundingClientRect()
    return { over: Math.round(r("[data-goal-slab]").top - r(".ng-account-menu").bottom), right: Math.round(r(".ng-account-menu").right - r("[data-you-row]").right) }
  })
  await expect.poll(foot, { message: "the menu stands 10 px over the goal slab, never on it, its right edge on the you row's, the cog's (the lab's)" }).toEqual({ over: 10, right: 0 })
  await j.clickByMouse(".ngAcctChip", "the badge again")
  expect(await menuOpen(page), "the badge toggles the menu shut").toBe(false)
  await expect(page.locator(".ngAcctChip")).toHaveAttribute("aria-expanded", "false")
})

test("signed out: a short menu and one small line", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openAccountMenu()
  const menu = page.locator(".ng-account-menu")
  await expect(menu.locator("[data-menu-mastered]")).toContainText(/^Mastered \d+ · \d+%$/)
  await expect(menu.locator("[data-menu-sep]"), "ONE separator").toHaveCount(1)
  await expect(menu.locator("[data-menu-settings]")).toHaveText("Settings")
  await expect(menu.locator("[data-menu-feedback]")).toHaveText("Feedback")
  await expect(menu.locator("[data-menu-feedback]"), "U67 a: one Feedback row").toHaveCount(1)
  await expect(menu.locator("[data-menu-request]"), "U67 a: no separate technique row").toHaveCount(0)
  await expect(menu.getByRole("menuitem", { name: "About", exact: true }), "U61 c: About stays absent").toHaveCount(0)
  await expect(menu.locator("[data-menu-create]")).toHaveText("Create account")
  await expect(menu.locator("[data-menu-login]")).toHaveText("Log in")
  await expect(menu.locator("[data-menu-account]"), "U60 b: preferences live in Settings").toHaveCount(0)
  await expect(menu.locator("[data-menu-shortcuts]"), "Keyboard shortcuts are Settings' own tab").toHaveCount(0)
  const small = menu.locator(".ng-menu-small > *")
  await expect(small).toHaveText(["Terms", "Privacy", /GitHub|★/])
  await expect(menu.locator("button")).toHaveCount(7)
  await expect(menu.locator("[data-menu-email]")).toHaveCount(0)
  await expect(menu.locator("[data-menu-logout]")).toHaveCount(0)
  // a storage failure says so in the menu, and only then (inventory row 105)
  await expect(menu.locator('[role="status"]')).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.evaluate(() => { (window as any).__neural._progressStorageError = true })
  await j.openAccountMenu()
  await expect(menu.locator('[role="status"]')).toContainText("Progress could not be saved on this device")
})

test("signed in with legacy progress: email, Settings, Sign out; sign out flips the badge", async ({ page }) => {
  const j = journey(page)
  await j.boot("/", { beforeNavigate: beforeNeuralAuthNavigate })
  await waitNeuralAuthOwner(page, null)
  // Both sources are valid: this must catch a restored legacy row, not just an empty browser.
  const legacy = {
    "bjj-neural-progress": '{ "v": 2, "prep": { "legacy": 7 } }\n',
    "bjj-neural-ladder": '{ "rank": 3 }',
    "bjj-neural-firstroll": "1",
    "bjj-neural-coached": "1",
  }
  await page.evaluate((entries) => {
    ;(window as any).__neural._flushSave()
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value)
  }, legacy)
  await signInNeuralAuthSDK(page, "account-menu-user", { email: "diogo@example.com", name: "Diogo" })
  await j.land("Mount Top")
  await expect(page.locator(".ngAcctChip")).toContainText("Diogo")
  await j.openAccountMenu("the signed-in badge")
  const menu = page.locator(".ng-account-menu")
  await expect(menu.locator("[data-menu-email]")).toContainText("diogo@example.com")
  expect(await menu.locator("[data-menu-email]").evaluate((el) => el.tagName), "the email row is not a button").not.toBe("BUTTON")
  await expect(menu.locator("[data-menu-account]"), "U60 b: only Settings remains").toHaveCount(0)
  await expect(menu.locator("[data-menu-settings]")).toHaveCount(1)
  await expect(menu.locator("[data-menu-logout]")).toHaveText("Sign out")
  await expect(menu.locator("[data-menu-create]"), "no create row when signed in").toHaveCount(0)
  await expect(menu.locator("[data-menu-login]"), "no login row when signed in").toHaveCount(0)
  await expect(menu.locator("[data-menu-sep]"), "still ONE separator").toHaveCount(1)
  // v1.262.0 (owner U138 a): the "Review guest progress" row is gone; guest practice joins at sign-in
  await expect(menu.locator("[data-menu-import-guest]"), "no import row").toHaveCount(0)
  await expect(menu.locator("button")).toHaveCount(6)
  // U60 b: Account preferences is folded into Settings. U139 a (v1.261.1): this account never turned the
  // training-day email on, so while the email is not live its Notifications tab is not drawn (the tab and
  // the switch, for an account that has it on, are notifications-tab.spec.ts's claims). Until v1.261.1
  // this pressed Notifications; the press that proves Settings' tabs answer the mouse is now Shortcuts.
  await j.clickByMouse("[data-menu-settings]", "Settings")
  await expect(page.locator("#ng-stab-shortcuts")).toBeVisible()
  await expect(page.locator("#ng-stab-notifications"), "U139 a: no Notifications tab while the email is off").toHaveCount(0)
  await j.clickByMouse("#ng-stab-shortcuts", "Shortcuts in Settings")
  await expect(page.locator("#ng-stab-shortcuts"), "Settings opened on Shortcuts").toHaveAttribute("aria-selected", "true")
  await expect(page.locator('[role="tabpanel"]')).toHaveAttribute("aria-labelledby", "ng-stab-shortcuts")
  expect(await page.evaluate(() => (window as any).__neural._settingsTab)).toBe("shortcuts")
  await page.evaluate(() => (window as any).__neural.closeModal())
  await j.openAccountMenu("the signed-in badge, again")

  await j.clickByMouse("[data-menu-logout]", "Sign out")
  await waitNeuralAuthOwner(page, null)
  expect(await menuOpen(page), "acting on a row closes the menu").toBe(false)
  await expect(page.locator(".ngAcctChip"), "back to Guest").toContainText("Guest")
  expect(await page.evaluate((keys) => Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)])), Object.keys(legacy)),
    "sign-in, menu use and sign-out preserve every legacy byte").toEqual(legacy)
})

test("rows open the real surfaces", async ({ page }) => {
  const j = journey(page)
  // the star count is asked for once per page, however often the menu renders (SIDE-R2 M5); the harness
  // aborts the request, the miss every first visit, 403 or offline player meets
  let gh = 0
  page.on("request", (r) => { if (r.url().startsWith("https://api.github.com/")) gh++ })
  await j.boot("/")
  await j.land("Mount Top")
  const via = async (sel: string, what: string) => { await j.openAccountMenu(); await j.clickByMouse(sel, what); expect(await menuOpen(page), "menu closed before " + what).toBe(false) }
  const close = () => page.evaluate(() => (window as any).__neural.closeModal())

  await via("[data-menu-create]", "Create account"); await expect(page.locator("body")).toContainText("Create your account"); await close()
  await via("[data-menu-login]", "Log in"); await expect(page.locator("body")).toContainText("Welcome back"); await close()
  await via("[data-menu-settings]", "Settings")
  expect(await page.evaluate(() => (window as any).__neural._settingsTab), "plain Settings opens its first group, General (SETH2 A)").toBe("app"); await close()
  await via("[data-menu-feedback]", "Feedback"); await expect(page.locator("[data-feedback-title]")).toHaveText("Feedback"); await close()
  // LEGAL3 (v1.264.0): these showed the typed boxes' "Terms of Use" / "Privacy Policy"; the box now shows its page's own short version
  await via("[data-menu-terms]", "Terms"); await expect(page.locator('.ng-legal[data-legal="terms"] [data-legal-short]')).not.toBeEmpty(); await close()
  await via("[data-menu-privacy]", "Privacy"); await expect(page.locator('.ng-legal[data-legal="privacy"] [data-legal-short]')).not.toBeEmpty(); await close()
  await via("[data-menu-mastered]", "Mastered"); await expect(page.locator(".ng-modal")).toContainText("Mastered"); await close()
  await j.openAccountMenu()
  await expect(page.locator("[data-gh-chip]")).toHaveAttribute("href", "https://github.com/diogoseca/bjjgraph")
  expect(gh, "repeated menu renders, one star request").toBe(1)
})

test("Esc closes the menu first, then the drawer; an outside tap closes the menu", async ({ page }) => {
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openAccountMenu()
  expect(await menuOpen(page)).toBe(true)
  await page.keyboard.press("Escape")
  expect(await menuOpen(page), "first Esc closed the menu").toBe(false)
  expect(await paneShown(page), "…and left the drawer alone").toBe(true)
  await page.keyboard.press("Escape")
  expect(await paneShown(page), "second Esc closed the drawer").toBe(false)

  await j.openAccountMenu()
  expect(await menuOpen(page)).toBe(true)
  await j.clickByMouse("[data-drawer-explore]", "a drawer row (it stops propagation)")
  expect(await menuOpen(page), "tapping the drawer closed the menu").toBe(false)
  expect(await paneShown(page), "and the drawer carried on").toBe(true)
  await j.openAccountMenu()
  await page.mouse.click(1000, 300) // the map, outside the drawer
  expect(await menuOpen(page), "an outside tap closed the menu").toBe(false)
})

test("phone 390x844: the badge and its menu in thumb reach, on screen, with real targets", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.clickByMouse(".ng-logo", "the drawer icon")
  const badge = await j.boxOf(".ngAcctChip", "the badge")
  expect(badge.height, "44px badge target").toBeGreaterThanOrEqual(43)
  expect(badge.y, "bottom of the drawer — thumb reach").toBeGreaterThan(844 * 0.8)
  await j.clickByMouse(".ngAcctChip", "the phone badge")
  expect(await menuOpen(page)).toBe(true)
  const m = (await page.locator(".ng-account-menu").boundingBox())!
  expect(m.x, "menu fully on-screen").toBeGreaterThanOrEqual(0)
  expect(m.x + m.width).toBeLessThanOrEqual(390)
  expect(m.y).toBeGreaterThanOrEqual(0)
  for (const r of await page.locator(".ng-account-menu > button").all()) expect((await r.boundingBox())!.height, "44px row").toBeGreaterThanOrEqual(43)
  for (const r of await page.locator(".ng-account-menu .ng-menu-small > *").all()) expect((await r.boundingBox())!.height, "small links still a 24px target").toBeGreaterThanOrEqual(24)
  await j.clickByMouse("[data-menu-login]", "the Log in row")
  await expect(page.locator("body")).toContainText("Welcome back")
})

test("reduced motion: the menu appears static", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" })
  const j = journey(page)
  await j.boot("/")
  await j.land("Mount Top")
  await j.openAccountMenu()
  expect(await menuOpen(page)).toBe(true)
  expect(await page.locator(".ng-account-menu").evaluate((el) => getComputedStyle(el).animationName), "no entry animation under reduced motion").toBe("none")
})

/** 8. the goal slab pressed while the menu is open: the menu shuts, and Master the game's card opens with no menu over it (M1) */
for (const [label, viewport, touch] of [["1440x900 by mouse", { width: 1440, height: 900 }, false], ["390x631 by touch", { width: 390, height: 631 }, true]] as const) {
  test.describe(`the slab with the menu open, ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`the goal slab pressed with the menu open shuts the menu and opens Master the game with no menu over it (${label})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded)
      /** a press where a player presses, at the control's measured centre, which must be the control */
      const press = async (sel: string, what: string) => {
        const at = await page.evaluate((s) => {
          const el = document.querySelector(s) as HTMLElement | null
          if (!el) return null
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
          return top && (top === el || el.contains(top)) ? { x, y } : null
        }, sel)
        expect(at, `${what}: its centre is on screen and nothing covers it`).not.toBeNull()
        if (touch) await page.touchscreen.tap(at!.x, at!.y); else await page.mouse.click(at!.x, at!.y)
      }
      await press(".ng-logo", "the drawer icon")
      await expect.poll(() => paneShown(page), { message: "premise: the drawer is open" }).toBe(true)
      await press(".ng-you-cog", "the cog")
      await expect.poll(() => menuOpen(page), { message: "premise: the cog opened the menu" }).toBe(true)
      await press('[data-goal-slab] [data-b="due"]', "the goal slab, under the open menu")
      await expect(page.locator(".ng-drill[data-practice-page]"), "the slab's press opened Master the game").toHaveCount(1)
      expect(await page.evaluate(() => ({ open: !!(window as any).__neural._acctMenuOpen, shown: (() => { const m = document.querySelector(".ng-account-menu") as HTMLElement | null; return !!m && m.style.display !== "none" })() })),
        "the slab's press shut the menu").toEqual({ open: false, shown: false })
      // nothing of the menu over the card: the card's sheet takes the press at its centre and at its four inner corners
      const over = await page.evaluate(() => {
        const sheet = (window as any).__neural.drillListRef.current as HTMLElement, r = sheet.getBoundingClientRect(), m = document.querySelector(".ng-account-menu") as HTMLElement
        const pts: [number, number][] = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 8, r.top + 8], [r.right - 8, r.top + 8], [r.left + 8, r.bottom - 8], [r.right - 8, r.bottom - 8]]
        return { card: r.width > 0 && r.height > 0, menuHits: pts.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && m.contains(t) }).length }
      })
      expect(over, "Master the game's card is on screen, and no point of it is the menu's").toEqual({ card: true, menuHits: 0 })
      await expect(page.locator(".ngAcctChip"), "the badge says its menu is shut").toHaveAttribute("aria-expanded", "false")
    })
  })
}

/** where focus is, named: the cog, the badge, an item of the menu, or the element's tag */
const focusOn = (page: Page) => page.evaluate(() => {
  const e = document.activeElement as HTMLElement | null
  return !e ? "none" : e.matches(".ng-you-cog") ? "cog" : e.matches(".ngAcctChip") ? "badge" : e.getAttribute("role") === "menuitem" ? "menuitem" : e.matches('[data-goal-slab] [data-b="due"]') ? "slab" : e.tagName.toLowerCase()
})
/** a key pressed until focus is on `want` (at most `n` presses) */
const keyTo = async (page: Page, key: string, want: string, n = 6) => {
  for (let k = 0; k < n; k++) { if ((await focusOn(page)) === want) return true; await page.keyboard.press(key) }
  return (await focusOn(page)) === want
}

/** 9. Enter on the goal slab with the menu open: the menu shuts, and Master the game's card opens with no menu over it (R1) */
test.describe("the slab by Enter with the menu open, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("Enter on the goal slab with the menu open shuts the menu and opens Master the game with no menu over it", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await expect.poll(() => paneShown(page), { message: "premise: the drawer is open" }).toBe(true)
    await j.clickByMouse(".ng-you-cog", "the cog")
    await expect.poll(() => menuOpen(page), { message: "premise: the cog opened the menu" }).toBe(true)
    // from the cog the player's keys go back to the slab (Shift+Tab: the guest's link, the badge, the slab); no press anywhere
    expect(await keyTo(page, "Shift+Tab", "slab"), "premise: Shift+Tab reaches the goal slab").toBe(true)
    expect(await menuOpen(page), "premise: the menu is still open, the slab focused").toBe(true)
    await page.keyboard.press("Enter")
    await expect(page.locator(".ng-drill[data-practice-page]"), "the slab's Enter opened Master the game").toHaveCount(1)
    expect(await page.evaluate(() => ({ open: !!(window as any).__neural._acctMenuOpen, shown: (() => { const m = document.querySelector(".ng-account-menu") as HTMLElement | null; return !!m && m.style.display !== "none" })() })),
      "the slab's Enter shut the menu").toEqual({ open: false, shown: false })
    const over = await page.evaluate(() => {
      const sheet = (window as any).__neural.drillListRef.current as HTMLElement, r = sheet.getBoundingClientRect(), m = document.querySelector(".ng-account-menu") as HTMLElement
      const pts: [number, number][] = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 8, r.top + 8], [r.right - 8, r.top + 8], [r.left + 8, r.bottom - 8], [r.right - 8, r.bottom - 8]]
      return { card: r.width > 0 && r.height > 0, menuHits: pts.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && m.contains(t) }).length }
    })
    expect(over, "Master the game's card is on screen, and no point of it is the menu's").toEqual({ card: true, menuHits: 0 })
    await expect(page.locator(".ng-you-cog"), "the cog says its menu is shut").toHaveAttribute("aria-expanded", "false")
  })
})

/** 10. the cog says whether its menu is open, and closing the menu hands focus back to the control that opened it (R3) */
test.describe("the cog's menu state and focus, 1440x900", () => {
  test.use({ viewport: { width: 1440, height: 900 } })
  test("the cog says its menu's state, and Esc hands focus back to the control that opened the menu", async ({ page }) => {
    const j = journey(page)
    await j.boot("/")
    await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded)
    await j.clickByMouse(".ng-logo", "the drawer icon")
    await expect.poll(() => paneShown(page), { message: "premise: the drawer is open" }).toBe(true)
    const cog = page.locator(".ng-you-cog"), chip = page.locator(".ngAcctChip")
    await expect(cog, "the cog says its menu is shut").toHaveAttribute("aria-expanded", "false")
    // by mouse: the cog opens it and says so, and so does the badge (one menu); a second press shuts it
    await j.clickByMouse(".ng-you-cog", "the cog")
    expect(await menuOpen(page), "premise: the cog opened the menu").toBe(true)
    await expect(cog, "the cog says its menu is open").toHaveAttribute("aria-expanded", "true")
    await expect(chip, "…and so does the badge: one menu").toHaveAttribute("aria-expanded", "true")
    await j.clickByMouse(".ng-you-cog", "the cog again")
    expect(await menuOpen(page), "premise: the cog shut the menu").toBe(false)
    await expect(cog, "the cog says its menu is shut again").toHaveAttribute("aria-expanded", "false")
    // by keys: Tab from the badge to the cog, Enter opens the menu on its first item, Esc shuts it and focus is back on the cog
    await chip.focus()
    expect(await keyTo(page, "Tab", "cog"), "premise: Tab reaches the cog").toBe(true)
    await page.keyboard.press("Enter")
    expect(await menuOpen(page), "Enter on the cog opened the menu").toBe(true)
    expect(await focusOn(page), "on its first item").toBe("menuitem")
    await expect(cog, "the cog says its menu is open (keys)").toHaveAttribute("aria-expanded", "true")
    await page.keyboard.press("Escape")
    expect(await menuOpen(page), "Esc shut it").toBe(false)
    expect(await focusOn(page), "focus back on the cog, which opened it").toBe("cog")
    await expect(cog, "the cog says its menu is shut (keys)").toHaveAttribute("aria-expanded", "false")
    // ...and the badge's own way is as it was: Enter on the badge, Esc, focus back on the badge
    await chip.focus()
    await page.keyboard.press("Enter")
    expect(await menuOpen(page), "Enter on the badge opened the menu").toBe(true)
    expect(await focusOn(page), "on its first item (the badge's way)").toBe("menuitem")
    await page.keyboard.press("Escape")
    expect(await focusOn(page), "focus back on the badge, which opened it").toBe("badge")
  })
})

/** 11. the account row under Master the game's card keeps its rest boxes (R4) */
for (const [label, viewport, touch] of [["1440x900 by mouse", { width: 1440, height: 900 }, false]] as const) {
  test.describe(`the account row under the card, ${label}`, () => {
    test.use(touch ? { viewport, hasTouch: true, isMobile: true } : { viewport })
    test(`the account row keeps its rest boxes with Master the game's card open from the slab (${label})`, async ({ page }) => {
      const j = journey(page)
      await j.boot("/")
      await page.waitForFunction(() => !!(window as any).__neural?._progressLoaded)
      const press = async (sel: string, what: string) => {
        const at = await page.evaluate((s) => {
          const el = document.querySelector(s) as HTMLElement | null
          if (!el) return null
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, top = document.elementFromPoint(x, y)
          return top && (top === el || el.contains(top)) ? { x, y } : null
        }, sel)
        expect(at, `${what}: its centre is on screen and nothing covers it`).not.toBeNull()
        if (touch) await page.touchscreen.tap(at!.x, at!.y); else await page.mouse.click(at!.x, at!.y)
      }
      /** the row's boxes to a tenth of a pixel: the badge, the guest's link and its text (a range over it), the cog */
      const row = () => page.evaluate(() => {
        const b = (r: DOMRect) => [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10)
        const cta = document.querySelector(".ngSignupCta") as HTMLElement, rg = document.createRange(); rg.selectNodeContents(cta)
        return { badge: b(document.querySelector(".ngAcctChip")!.getBoundingClientRect()), link: b(cta.getBoundingClientRect()), text: b(rg.getBoundingClientRect()),
          cog: b(document.querySelector(".ng-you-cog")!.getBoundingClientRect()) }
      })
      await press(".ng-logo", "the drawer icon")
      await expect.poll(() => paneShown(page), { message: "premise: the drawer is open" }).toBe(true)
      await expect(page.locator(".ngSignupCta"), "premise: a guest's link in the account row").toBeVisible()
      const rest = await row()
      expect([rest.link[3], rest.cog[3]], "premise: at rest the link is 16 px tall and the cog 34").toEqual([16, 34])
      await press('[data-goal-slab] [data-b="due"]', "the goal slab")
      await expect(page.locator(".ng-drill[data-practice-page]"), "premise: the slab opened Master the game").toHaveCount(1)
      await expect(page.locator(".ngSignupCta"), "premise: the link is still there").toBeVisible()
      const card = await row()
      test.info().annotations.push({ type: "measured", description: JSON.stringify({ rest, card }) })
      expect(card, "the badge, the link, its text and the cog where they were at rest").toEqual(rest)
      expect(card.link[1] + card.link[3], "the link's box inside the screen").toBeLessThanOrEqual(viewport.height)
    })
  })
}
