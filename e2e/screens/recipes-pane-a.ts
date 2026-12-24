/** EVERY SCREEN: recipes for the inventory slice "pane-a" (SCREENS1). Helpers and the rules for `via`: ./recipes.ts.
 *
 * The drawer, Settings, the badge and Settings' Account (its menu until v1.409.0, SIDE2), sign-in, Feedback and the legal box
 * from the foot's last line, Last rolls and the lists' menus. Every setup
 * is copied from the journey that already reaches the state (named beside each recipe), with the same seeds, rigs and payload
 * rules; a recipe adds the presses a player makes (a mouse click at 1440, a touch tap at 390, at the measured centre, after
 * the control is scrolled into its own scroller's view the way a thumb or a wheel brings it) and a proof that the state is on
 * screen when it returns. A loading state is HELD (a payload rule that never answers), so it is still showing at the shot.
 */
import { expect, type Page } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"
import { type Ctx, type Recipe, PLAYER, guest, press } from "./recipes"

type W = any
type J = ReturnType<typeof journey>
type BootOpts = Parameters<J["boot"]>[1]
const ROOT = resolve(__dirname, "../..")

// ---- boots ----------------------------------------------------------------------------------------------------------
/** A guest booted on `path` with NO extra pump: for the states that exist only before the front door's first roll. */
async function boot(c: Ctx, path = "/", opts: BootOpts = {}) {
  c.j = journey(c.page)
  await c.j.boot(path, opts)
  return c.j
}
/** The auth fixture's player (player@example.com), signed in through the real facade; `cloud` is the account's stored blob
 *  (notifications-tab.spec.ts seeds the account's cloud the same way, before the sign-in). */
async function account(c: Ctx, cloud?: Record<string, unknown>, before?: (p: Page) => Promise<void>) {
  c.j = journey(c.page)
  await c.j.boot("/", { beforeNavigate: async (p) => { await beforeNeuralAuthNavigate(p); if (before) await before(p) } })
  await waitNeuralAuthOwner(c.page, null)
  if (cloud) await c.page.evaluate(([id, blob]) => (window as W).__authOwnerFixture.seedCloud(id, blob), [PLAYER.id, cloud] as [string, unknown])
  await signInNeuralAuthSDK(c.page, PLAYER.id, { email: PLAYER.email, name: PLAYER.name })
  await c.j.advance(1200)
  return c.j
}

// ---- presses --------------------------------------------------------------------------------------------------------
/** A press after bringing the control into its own scroller's view (a drawer list, a chip row), as a thumb or a wheel does. */
async function tap(c: Ctx, sel: string, what = sel) {
  await c.page.locator(sel).filter({ visible: true }).first().scrollIntoViewIfNeeded({ timeout: 15_000 }).catch(() => {})
  await press(c, sel, what)
}
/** Bring an element into view without pressing it (the drawer scrolled to a block below the fold). */
async function scrollTo(c: Ctx, sel: string) {
  // The drawer re-renders its list when a late fetch settles (the systems index failing, a chunk landing),
  // so a block found a moment ago can be detached by the time it is scrolled: find it again, a few times.
  for (let i = 0; ; i++) {
    try {
      await c.page.locator(sel).filter({ visible: true }).first().scrollIntoViewIfNeeded({ timeout: 15_000 })
      return
    } catch (e) {
      if (i >= 4 || !/not attached/i.test(String(e))) throw e
      await c.page.waitForTimeout(250)
    }
  }
}
/** The drawer, opened by its icon (sidebar.spec.ts `openDrawer`). */
async function openDrawer(c: Ctx) {
  if (!(await c.page.evaluate(() => !!(window as W).__neural.deckShown))) await press(c, ".ng-logo", "the drawer icon")
  await expect(c.page.locator(".ng-drawer-head"), "the drawer is open").toBeVisible()
}
/** Settings' Account: the drawer, then the badge at its foot (dsl.ts `openAccount`, by touch on a phone). Until v1.409.0
 *  (SIDE2) the badge opened its own menu, and these recipes pressed its rows. */
async function openAccount(c: Ctx) {
  await openDrawer(c)
  await tap(c, ".ngAcctChip", "the badge")
  await expect(c.page.locator('[data-settings-group="account"]'), "Settings is up on Account").toBeVisible({ timeout: 30_000 })
  await c.j.settingsAtRest()
}
/** the foot's cog: Settings, without waiting for its module (the loading recipes hold it) */
async function pressCog(c: Ctx) {
  await openDrawer(c)
  await tap(c, ".ng-you-cog", "the cog")
}
/** a word on the foot's last line: Feedback, Terms, Privacy or Contact (dsl.ts `pressLast`) */
async function pressLast(c: Ctx, item: "feedback" | "terms" | "privacy" | "contact") {
  await openDrawer(c)
  await tap(c, `[data-last="${item}"]`, item)
}
/** Settings the way a player opens it: the cog at the sidebar's foot (notifications-tab.spec.ts `openSettingsFromMenu`). */
async function openSettings(c: Ctx) {
  await pressCog(c)
  await expect(c.page.locator('[role="tablist"][data-settings-tabs]'), "Settings drew its group list").toBeVisible({ timeout: 30_000 })
  await c.j.settingsAtRest()
}
/** A group of Settings by its chip (a phone) or its rail row (a wide screen): the press glides the panel to the group
 *  (settings-tabs.spec.ts). General is first, where a plain opening already lands. */
async function settingsGroup(c: Ctx, id: string) {
  await openSettings(c)
  if (id !== "app") {
    await tap(c, `[data-settings-tab="${id}"]`, `the ${id} group`)
    await c.j.settingsAtRest()
  }
  try {
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._settingsTab), { message: `the ${id} group is the one in view`, timeout: 5_000 }).toBe(id)
  } catch (e) {
    // SCREENS1: a press on the rail must leave its own group lit (settings-ui.src.js `jump`, the press HOLDS its light). Say
    // which group took the light instead, then do what a player does when the panel did not arrive: scroll to the group.
    const lit = await c.page.evaluate(() => (window as W).__neural._settingsTab)
    console.log(`[screens] FINDING ${c.row.id} ${c.size}: pressed the ${id} group, ${lit} is lit`)
    await c.page.locator(`[data-settings-group="${id}"]`).evaluate((el: HTMLElement) => el.scrollIntoView({ block: "start" }))
    await c.j.settingsAtRest()
  }
}
/** Last rolls, from the drawer's home list (sidebar.spec.ts: `button[data-view="history"]`). */
async function openLastRolls(c: Ctx) {
  await openDrawer(c)
  await tap(c, 'button[data-view="history"]', "Last rolls")
  await expect(c.page.locator(".ng-drawer-brand"), "the Last rolls view").toHaveText("‹ Last rolls")
}
/** Systems landed (lists-menu.spec.ts `settleSystems`): their arrival redraws the drawer, so presses wait for it. */
async function systemsIn(c: Ctx) {
  await expect.poll(() => c.page.evaluate(() => ((window as W).__neural.systems || []).length), { timeout: 30_000, message: "Systems landed" }).toBeGreaterThan(0)
  await c.page.waitForTimeout(80)
}
/** Rewards minted while building a fixture ride a toast at the top; put away as history-replay.spec.ts `dismissRewards` does. */
async function dismissRewards(c: Ctx) {
  for (let i = 0; i < 8; i++) {
    const left = await c.page.evaluate(() => {
      const b = document.querySelector("[data-reward-close]") as HTMLElement | null
      if (b) b.click()
      return document.querySelectorAll("[data-reward-close]").length
    })
    if (!left) return
    await c.page.waitForTimeout(60)
  }
}
/** One archived roll (history-replay.spec.ts `archivedRoll`): land, real exchanges (rigged to land) until the roll moved, then
 *  the journey's filing step, the seam a player's ▶ Roll from presses (`rollFromPosition`), which files the played roll under
 *  Previous rolls and stages a held board. Returns the filed roll's timestamp. */
async function archivedRoll(c: Ctx) {
  const j = await boot(c, "/")
  await j.land("Mount Top")
  let moved = 1
  for (let n = 0; n < 5 && moved < 2; n++) {
    await j.rig("resolve", [0.01])
    await j.rig("outcome", [0.01])
    const titles = await j.optionTitles()
    if (!titles.length) throw new Error("no hand was dealt")
    await j.pick(titles[Math.min(n, titles.length - 1)])
    await j.nextHand()
    moved = await c.page.evaluate(() => ((window as W).__neural.rollLog || []).length)
  }
  if (moved < 2) throw new Error("the roll never moved, so it has no edge to file")
  await c.page.evaluate(() => { const a = (window as W).__neural; a.rollFromPosition(a.currentPos, true) })
  await j.advance(1500)
  await dismissRewards(c)
  const ts = await c.page.evaluate(() => ((window as W).__neural._pastRolls || [])[0]?.ts ?? null)
  if (ts == null) throw new Error("no roll was filed")
  return ts as number
}
/** Lists seeded through the app's own model, as every lists journey does (lists-move.spec.ts `seed`): real techniques, in
 *  share-ordinal order. `fold` folds every list to its one header line (lists-menu.spec.ts). */
const seedLists = (c: Ctx, spec: { name: string; n: number }[], fold = false) =>
  c.page.evaluate(({ spec, fold }) => {
    const a = (window as W).__neural
    const pool = a.nodes.filter((x: W) => x.ty === "transitions" && typeof x.o === "number").sort((p: W, q: W) => p.o - q.o)
    let k = 0
    const out: { id: string; items: string[] }[] = []
    for (const s of spec) {
      const id = a.newList(s.name), items: string[] = []
      for (let i = 0; i < s.n; i++) { const n = pool[k++]; a.addToList(n.id, id); items.push(n.id) }
      out.push({ id, items })
    }
    if (fold) a._listExpand().clear()
    return out
  }, { spec, fold })
const LISTS = [{ name: "Monday fundamentals", n: 3 }, { name: "Guard", n: 1 }]
const dotsOf = (node: string, list: string) => `[data-list-item-menu="${node}"][data-list-of="${list}"]`

/** The Settings group recipe: open by presses, press the group. */
const group = (id: string): Recipe => ({ via: "presses", run: async (c) => { await guest(c); await settingsGroup(c, id) } })

export const recipes: Record<string, Recipe> = {
  // ---- the drawer ----------------------------------------------------------------------------------------------------
  // sidebar.spec.ts: the drawer icon opens the one list
  "drawer-home": { via: "presses", run: async (c) => { await guest(c); await openDrawer(c) } },
  // early-presses.spec.ts `bootHeld`: the graph held (never), the logo pressed before the data. No pump after (the app has no
  // nodes to advance), so the runner's settle is wall time only: `c.j` stays unset.
  "drawer-early-press": {
    via: "fault",
    run: async (c) => {
      const j = journey(c.page)
      await j.boot("/", { unready: true, payloads: { "graph-data.json": { never: true } } })
      await expect(c.page.locator(".ng-logo"), "premise: the logo is on screen").toBeVisible({ timeout: 20_000 })
      expect(await c.page.evaluate(() => Array.isArray((window as W).__neural?.nodes)), "premise: the map's data has not landed").toBe(false)
      await press(c, ".ng-logo", "the drawer icon, before the data")
      await c.page.waitForTimeout(300)
    },
  },
  // explore-sections / sidebar.spec.ts: a category header pressed under Explore
  "drawer-category-open": {
    via: "presses",
    run: async (c) => { await guest(c); await openDrawer(c); await tap(c, '[data-explore-section="Positions"]', "Positions") },
  },
  // sidebar.spec.ts (SIDE-R3 N1): concepts.json held, the two concept categories hold their place as "Loading…" placeholders
  "drawer-concepts-loading": {
    via: "fault",
    run: async (c) => {
      await guest(c, "/", { payloads: { "concepts.json": { never: true } } })
      await openDrawer(c)
      await scrollTo(c, "[data-concepts-status]")
    },
  },
  // sidebar.spec.ts "a principle lights its places": Principles expanded, its rows
  "drawer-concepts-open": {
    via: "presses",
    run: async (c) => {
      await guest(c)
      await openDrawer(c)
      await expect(c.page.locator('[data-explore-section="Principles"]'), "concepts landed").toBeVisible({ timeout: 30_000 })
      await systemsIn(c)
      await tap(c, '[data-explore-section="Principles"]', "Principles")
      await scrollTo(c, "[data-concept-row]")
    },
  },
  // the Systems index held (never): the Systems row says it is loading (`_renderSystemsStatus`)
  "drawer-systems-pending": {
    via: "fault",
    run: async (c) => {
      await guest(c, "/", { payloads: { "systems-index.json": { never: true } } })
      await openDrawer(c)
      await scrollTo(c, '[data-systems-status="pending"]')
    },
  },
  // the Systems index answers 503: "Systems could not be loaded. Retry systems"
  "drawer-systems-error": {
    via: "fault",
    run: async (c) => {
      await guest(c, "/", { beforeNavigate: async (p) => { await p.route("**/systems-index.json", (r) => r.fulfill({ status: 503, body: "" })) } })
      await openDrawer(c)
      await scrollTo(c, '[data-systems-status="error"]')
    },
  },
  // systems-surface.spec.ts `openExplore`: Systems expanded, then a topic
  "drawer-systems-open": {
    via: "presses",
    marker: '[data-system-category][aria-expanded="true"]',
    run: async (c) => {
      await guest(c)
      await openDrawer(c)
      await systemsIn(c)
      const hdr = '[data-explore-section="Systems"]'
      await expect(c.page.locator(hdr)).toBeVisible({ timeout: 30_000 })
      if ((await c.page.locator(hdr).getAttribute("aria-expanded")) !== "true") await tap(c, hdr, "Systems")
      await tap(c, "[data-system-category]", "the first topic")
    },
  },
  // sidebar.spec.ts: right after boot no roll has started, so the home list's Last rolls block is empty
  "last-rolls-home-empty": {
    via: "presses",
    run: async (c) => { await boot(c, "/"); await openDrawer(c); await scrollTo(c, ".ng-dr-none") },
  },
  // history-replay.spec.ts `archivedRoll`: one roll filed and one staged, so the block shows This roll and a past roll
  "last-rolls-home-rows": {
    via: "presses",
    run: async (c) => { await archivedRoll(c); await openDrawer(c); await scrollTo(c, "[data-roll-home]") },
  },
  // search-rank.spec.ts `openSearch`: the search icon, keys, the aliases and Systems in
  "search-results": {
    via: "presses",
    run: async (c) => {
      await guest(c)
      await press(c, ".ng-search", "the search icon")
      await expect(c.page.locator(".ng-explorer-search input"), "the icon hands the keys to the search box").toBeFocused()
      await c.page.keyboard.type("armbar")
      await expect.poll(() => c.page.evaluate(() => { const a = (window as W).__neural; return !!a._aliasesReady && (a.systems || []).length > 0 }),
        { timeout: 30_000, message: "aliases and Systems landed" }).toBe(true)
      await expect(c.page.locator(".ng-learning-list"), "the query drew its results").toContainText(/\d+ results?/)
    },
  },
  // explore-search-escape.spec.ts: a query nothing matches (aliases in, or the list stays blank)
  "search-empty": {
    via: "presses",
    marker: ".ng-learning-list",
    expectText: "No techniques match",
    run: async (c) => {
      await guest(c)
      await press(c, ".ng-search", "the search icon")
      await expect(c.page.locator(".ng-explorer-search input")).toBeFocused()
      await expect.poll(() => c.page.evaluate(() => !!(window as W).__neural._aliasesReady), { timeout: 30_000, message: "aliases landed" }).toBe(true)
      await c.page.keyboard.type("zzqxv")
      await expect(c.page.locator(".ng-learning-list")).toContainText("No techniques match")
    },
  },
  // sidebar.spec.ts "@curated Practice and Last rolls open their views": Last rolls before any roll
  "history-empty": { via: "presses", run: async (c) => { await boot(c, "/"); await openLastRolls(c) } },
  // history-replay.spec.ts: a filed roll under Previous rolls, and This roll's state rows
  "history-populated": {
    via: "presses",
    marker: "[data-past-roll]",
    run: async (c) => { await archivedRoll(c); await openLastRolls(c); await scrollTo(c, "[data-hist]") },
  },
  // pane-history.spec.ts `openCurrentRow`: a state row pressed shows its two actions
  "history-row-actions": {
    via: "presses",
    run: async (c) => {
      const j = await boot(c, "/")
      await j.land("Mount Top")
      await openLastRolls(c)
      await tap(c, "[data-hist-current]", "the current state's row")
    },
  },
  // systems-surface.spec.ts / reader.src.js: a System's page, its Study tools open the in-drawer detail, whose record
  // (content/system-records/<hash>.json) is held: "Loading system…"
  "system-detail-loading": {
    via: "fault",
    marker: '[data-system-record-status="pending"]',
    run: async (c) => {
      await guest(c, "/Systems/Danaher-Armbar-System", { payloads: { "**/content/system-records/*.json": { never: true } } })
      await expect(c.page.locator('[data-reader-ready="true"]'), "the System's page is up").toBeVisible({ timeout: 30_000 })
      await c.j.readerLayoutSettled()
      await tap(c, "[data-reader-study]", "Study tools")
    },
  },
  // learning-reader.spec.ts "Learning explains a failed load": a Learning page's Study tools, the article's chunk failing
  // (503 every time, past the app's retries): "This article could not be loaded." with Retry article
  "concept-detail-loading-error": {
    via: "fault",
    marker: "[data-concept-loading] [data-concept-retry]",
    run: async (c) => {
      await guest(c, "/Learning/Funneling")
      await expect(c.page.locator('[data-reader-ready="true"]'), "the Learning page is up").toBeVisible({ timeout: 30_000 })
      await c.j.readerLayoutSettled()
      await c.page.route("**/static/neural/content/*.json", (r) => r.fulfill({ status: 503, body: "unavailable" }))
      await c.page.evaluate(() => {   // a chunk the page already asked for answered from the cache: forget it, as a cold visit would
        const a = (window as W).__neural, C = ((window as W).NG_CONTENT && (window as W).NG_CONTENT.decks) || {}
        const k = (a.concepts || []).find((x: W) => x.id === "Learning/Funneling")?.key
        if (k) { delete C[k]; delete (a._contentWaits || {})[k]; delete (a._docRetried || {})[k] }
      })
      await tap(c, "[data-reader-study]", "Study tools")
      await expect(c.page.locator("[data-concept-retry]"), "the article could not be loaded").toBeVisible({ timeout: 30_000 })
    },
  },

  // ---- Settings ------------------------------------------------------------------------------------------------------
  // settings-lazy.spec.ts: the module held (never) on its first opening
  "settings-loading": {
    via: "fault",
    run: async (c) => {
      await guest(c, "/", { payloads: { "**/app/settings-ui.js*": { never: true } } })
      await pressCog(c)
    },
  },
  // settings-lazy.spec.ts: the module's fetch answers 503
  "settings-error": {
    via: "fault",
    run: async (c) => {
      await guest(c, "/", { beforeNavigate: async (p) => {
        await p.route(/\/static\/neural\/app\/settings-ui\.js(?:\?|$)/, (r) => r.fulfill({ status: 503, contentType: "text/javascript", body: "" }))
      } })
      await pressCog(c)
    },
  },
  "settings-general": group("app"),
  "settings-practice": group("flashcards"),
  "settings-rolling": group("rolling"),
  "settings-articles": group("reading"),
  "settings-your-odds": group("modifiers"),
  "settings-keyboard": group("shortcuts"),
  // notifications-tab.spec.ts `bootSignedIn(…, true)`: an account whose stored emailDigest is on (set before v1.261.1) still
  // sees the Email group, so it can turn it off
  "settings-email-signed-in": {
    via: "presses",
    run: async (c) => {
      await account(c, { v: 2, settings: { emailDigest: true }, settingsAt: { emailDigest: 1000 }, updatedAt: 1000 })
      await settingsGroup(c, "notifications")
      await expect(c.page.locator("[data-digest-setting]")).toBeVisible()
    },
  },
  // NO PRESS REACHES IT: `openSettings` filters "notifications" out unless NG_DIGEST_LIVE (false) or a signed-in account with
  // emailDigest on, and a guest never qualifies, so the guest's line in settings-ui.src.js is dead while the flag is false.
  // Shown through the real Settings code: opened by presses as a guest, then the one opening's group list given the Email group
  // (`_settingsTabs`, the list NG_DIGEST_LIVE = true would give) and drawn again.
  "settings-email-guest-line": {
    via: "internal",
    run: async (c) => {
      await guest(c)
      await openSettings(c)
      await c.page.evaluate(() => {
        const a = (window as W).__neural, t = a._settingsTabs as [string, string][]
        if (!t.some((x) => x[0] === "notifications")) {
          const i = t.findIndex((x) => x[0] === "shortcuts")
          a._settingsTabs = [...t.slice(0, i), ["notifications", "Email"], ...t.slice(i)]
        }
        a._settingsTab = "notifications"
        return a.renderSettings()
      })
      await c.j.settingsAtRest()
      await tap(c, '[data-settings-tab="notifications"]', "the Email group")
      await c.j.settingsAtRest()
      await scrollTo(c, "[data-notif-signedout]")
    },
  },
  // hidden-sections.spec.ts: a part of a position's article closed by its ✕, then the Settings press in its message, which
  // opens Settings at that part's own switch
  "settings-aimed": {
    via: "presses",
    run: async (c) => {
      const j = await boot(c, "/Positions/Mount/Top", { beforeNavigate: async (p) => { await p.route("**/static/neural/content/*.json", (r) => r.continue()) } })
      await j.advance(5000)
      await expect(c.page.locator('[data-reader][data-reader-ready="true"]')).toBeVisible({ timeout: 20_000 })
      await j.readerLayoutSettled()
      const body = ".ng-section-card[data-section-type=principles]"
      await c.page.evaluate((sel) => {   // hidden-sections.spec.ts `reveal`: the section under the stage, scrolled to
        const root = document.querySelector("[data-reader]") as HTMLElement, el = document.querySelector(sel) as HTMLElement
        root.scrollTop += el.getBoundingClientRect().top - root.getBoundingClientRect().top - 120
      }, body)
      await j.readerLayoutSettled(); await j.advance(40); await j.readerLayoutSettled()
      await press(c, "[data-section-toggle=principles]", "Essential principles' close")
      await j.readerLayoutSettled()
      await press(c, '[data-hidesec-notice="principles"] [data-hidesec-settings]', "the message's Settings")
      await expect(c.page.locator("[data-settings-aimed]"), "Settings opens at the part's switch").toBeVisible({ timeout: 10_000 })
      await j.settingsAtRest()
    },
  },

  // ---- the badge, sign-in --------------------------------------------------------------------------------------------
  // sidebar.spec.ts "a guest's badge offers to save"
  "badge-guest": { via: "presses", expectText: "Create account", run: async (c) => { await guest(c); await openDrawer(c); await scrollTo(c, ".ngAcctChip") } },
  "badge-signed-in": { via: "presses", expectText: "Player", run: async (c) => { await account(c); await openDrawer(c); await scrollTo(c, ".ngAcctChip") } },
  // auth-owner.spec.ts "local-only D3": the account's session check fails on the next load, so this device's copy plays
  // unverified and the badge says Offline
  "badge-offline": {
    via: "fault",
    expectText: "Offline",
    run: async (c) => {
      await account(c)
      await c.page.evaluate(() => {
        const w = window as W, a = w.__neural
        a.setPaused(true); a.clearTimers(); a._flushSave()
        w.__authOwnerFixture.failSessions(true)
        sessionStorage.setItem("__ng_keep", "1")   // this device's storage is the scenario: kept across the reload
      })
      await c.page.reload({ waitUntil: "domcontentloaded" })
      await expect.poll(() => c.page.evaluate(() => {
        const a = (window as W).__neural
        return { mounted: !!a && !a.__ngDestroyed && !!a._progressLoaded && !!(a.nodes || []).length, owner: a?._progressOwner?.id || null, localOnly: !!a?._progressLocalOnly }
      }), { timeout: 60_000, message: "this device's copy of the account plays, unverified" }).toEqual({ mounted: true, owner: PLAYER.id, localOnly: true })
      await c.j.advance(1200)
      await openDrawer(c)
      await scrollTo(c, ".ngAcctChip")
      await expect(c.page.locator(".ngAcctChip")).toContainText("Offline")
    },
  },
  // save-lines.spec.ts "belt": a guest's first day (the rating fixture's record, its answers all today), the belt line under the
  // belt row once his number lands
  "save-lines": {
    via: "presses",
    run: async (c) => {
      const { ratingFixture } = await import(resolve(ROOT, "tests/_rating_fixture.mjs"))
      const fx = ratingFixture(resolve(ROOT, "source/public/static/neural"))
      const blob = JSON.parse(JSON.stringify(fx.blob))
      delete blob.lists; delete blob.days; delete blob.rollDays
      for (const cards of Object.values(blob.srs || {}) as W[]) for (const k of Object.values(cards) as W[]) if (Array.isArray(k)) k[2] = fx.day
      for (const seat of Object.values(blob.moves || {}) as W[]) for (const r of Object.values(seat) as W[]) if (Array.isArray(r)) r[2] = fx.day
      await c.page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
      const j = await boot(c, "/", { initialState: blob })
      await expect.poll(() => c.page.evaluate(() => {
        const a = (window as W).__neural
        return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && a.curriculum && a.belts && a._progressLoaded)
      }), { timeout: 60_000, message: "graph, decks, curriculum and progress in" }).toBe(true)
      await j.advance(600)
      await openDrawer(c)
      await tap(c, '[data-goal-slab] [data-b="due"]', "the goal: Master the game, whose belt row carries the line (v1.418.0)")
      await expect(c.page.locator("[data-belt-row]").first()).toHaveAttribute("data-belt-state", "ok", { timeout: 30_000 })
      await expect(c.page.locator('[data-save-line="belt"]'), "his first day's belt line").toBeVisible()
      await scrollTo(c, '[data-save-line="belt"]')
    },
  },
  // sidebar-foot.spec.ts / sidebar.spec.ts: the badge's Account, Create account
  "auth-create": {
    via: "presses",
    expectText: "Create your account",
    run: async (c) => { await guest(c); await openAccount(c); await tap(c, '[data-settings-group="account"] [data-account="create"]', "Create account") },
  },
  "auth-login": {
    via: "presses",
    expectText: "Welcome back",
    run: async (c) => { await guest(c); await openAccount(c); await tap(c, '[data-settings-group="account"] [data-account="login"]', "Log in") },
  },
  // The create form submitted with an address. The auth fixture stands in for the backend (no real network: the harness
  // aborts every off-origin request); its synthetic SDK has no sign-up, so one is added to its client here answering as a
  // backend that requires email confirmation does (no user, no session). The centre box then says "Check your inbox". On a
  // phone the 88vw drawer covers the map's centre, so the player's next tap, on the map strip it leaves, closes it.
  "auth-check-inbox": {
    via: "presses",
    marker: "text=Check your inbox",
    expectText: "Confirm your email to finish creating the account",
    run: async (c) => {
      c.j = journey(c.page)
      await c.j.boot("/", { beforeNavigate: async (p) => {
        await beforeNeuralAuthNavigate(p)
        await p.addInitScript(() => {
          const sdk = (window as W).supabase
          if (!sdk) return
          const make = sdk.createClient
          sdk.createClient = (...args: unknown[]) => {
            const client = make(...args)
            if (!client.auth.signUp) client.auth.signUp = async () => ({ data: { user: null, session: null }, error: null })
            return client
          }
        })
      } })
      await waitNeuralAuthOwner(c.page, null)
      await c.j.advance(1200)
      await openAccount(c)
      await tap(c, '[data-settings-group="account"] [data-account="create"]', "Create account")
      await tap(c, '.ng-modal input[type="email"]', "the email field")
      await c.page.keyboard.type(PLAYER.email)
      await tap(c, '.ng-modal input[type="password"]', "the password field")
      await c.page.keyboard.type("screens-only-pass")
      await tap(c, '.ng-modal button:text-is("Create account")', "Create account")
      await expect.poll(() => c.page.evaluate(() => (window as W).__neural.modalRef.current.style.display), { message: "the form closed" }).toBe("none")
      if (c.touch && (await c.page.evaluate(() => !!(window as W).__neural.deckShown))) {
        const strip = await c.page.evaluate(() => { const r = document.querySelector(".ng-drill")!.getBoundingClientRect(); return [Math.round((r.right + innerWidth) / 2), Math.round(innerHeight * 0.6)] as [number, number] })
        await c.page.touchscreen.tap(strip[0], strip[1])
        await c.j.advance(100)
      }
      await expect.poll(() => c.page.evaluate(() => {
        const a = (window as W).__neural, box = a.evCenterRef.current, k = a.evcKickerRef.current
        return { shown: box ? getComputedStyle(box).opacity === "1" || box.style.opacity === "1" : false, kicker: k ? k.textContent : null }
      }), { message: "the centre box says Check your inbox" }).toEqual({ shown: true, kicker: "Check your inbox" })
    },
  },

  // ---- Settings' Account, which the badge opens (the badge's menu until v1.409.0, SIDE2) ------------------------------
  "settings-account-guest": { via: "presses", run: async (c) => { await guest(c); await openAccount(c) } },
  "settings-account-signed-in": { via: "presses", run: async (c) => { await account(c); await openAccount(c) } },
  // A full or blocked browser storage: every write of this player's progress throws QuotaExceededError (injected), and the
  // next save the app makes (a press on a category header stores Explore's folds) fails, so the card at the foot says
  // "Not saving on this device" and Account says why (sidebar-foot.spec.ts sets the flag itself; here the store's own
  // failure path sets it).
  "settings-account-storage-error": {
    via: "fault",
    run: async (c) => {
      await guest(c)
      await c.page.evaluate(() => {
        const real = Storage.prototype.setItem
        Storage.prototype.setItem = function (k: string, v: string) {
          if (/^bjj-neural-owner:.*:progress$/.test(k)) throw new DOMException("The quota has been exceeded.", "QuotaExceededError")
          return real.call(this, k, v)
        }
      })
      await openDrawer(c)
      await tap(c, '[data-explore-section="Positions"]', "Positions (its fold is stored)")
      await expect.poll(() => c.page.evaluate(() => (window as W).__neural._progressStorageError || null), { message: "the save failed" }).toBe("storage-unwritable")
      await tap(c, '[data-explore-section="Positions"]', "Positions again, folded")
      await expect(c.page.locator("[data-goal-kept][data-err]"), "a guest's foot says so").toHaveText("Not saving on this device")
      await tap(c, ".ngAcctChip", "the badge")
      await expect(c.page.locator('[data-settings-group="account"] p[role="status"]')).toContainText("Progress could not be saved on this device")
    },
  },
  // sidebar-foot.spec.ts / film-suggest.spec.ts: the foot's last line, Feedback, the ordinary form
  "feedback-modal": {
    via: "presses",
    marker: '[data-feedback-text][placeholder^="What"]',
    run: async (c) => { await guest(c); await pressLast(c, "feedback") },
  },
  // film-suggest.spec.ts: a position whose real dossier has no clip (Mounted Crucifix, top: none authored in the built content; on in gi and no-gi) shows
  // the no-video card, and its "Suggest a video" opens Feedback about that move, asking for the link
  "feedback-video": {
    via: "presses",
    marker: '[data-feedback-text][placeholder^="Paste the video"]',
    run: async (c) => {
      const j = await boot(c, "/", { beforeNavigate: async (p) => { await p.route("**/static/neural/content/*.json", (r) => r.continue()) } })
      await j.land("Mounted Crucifix Top")
      const suggest = "[data-land-film] .ng-film-none [data-film-suggest]"
      await expect(c.page.locator(suggest), "the no-video card asks for one").toBeVisible({ timeout: 20_000 })
      await j.readerLayoutSettled()
      await tap(c, suggest, "Suggest a video")
    },
  },
  // the foot's Terms, then Extended version (legal-pages.spec.ts presses the same button on the arrival box)
  "legal-extended": {
    via: "presses",
    marker: ".ng-legal[data-open] [data-legal-ext]",
    run: async (c) => {
      await guest(c)
      await pressLast(c, "terms")
      await expect(c.page.locator('.ng-legal[data-legal="terms"] [data-legal-short]'), "the box read its page").not.toBeEmpty({ timeout: 20_000 })
      await tap(c, "[data-legal-more]", "Extended version")
    },
  },
  // the box's own fetch of /terms refused: "This page could not be loaded."
  "legal-loading-error": {
    via: "fault",
    expectText: "This page could not be loaded.",
    run: async (c) => {
      await guest(c)
      await c.page.route((u) => u.pathname === "/terms", (r) => r.abort())
      await pressLast(c, "terms")
    },
  },
  // history-replay.spec.ts: a past roll's ▶ in Last rolls asks before setting the board there
  "play-confirm-set-board": {
    via: "presses",
    expectText: "Set the board here",
    run: async (c) => {
      const ts = await archivedRoll(c)
      await openLastRolls(c)
      await tap(c, `[data-roll-from="${ts}"]`, "the past roll's ▶")
      await expect(c.page.locator(".ng-cf-yes")).toBeVisible()
    },
  },
  // lists-menu.spec.ts: a list's ⋮
  "list-menu": {
    via: "presses",
    run: async (c) => {
      await guest(c)
      const [S] = await seedLists(c, LISTS, true)
      await openDrawer(c)
      await systemsIn(c)
      await tap(c, `[data-list-menu="${S.id}"]`, "the list's ⋮")
    },
  },
  // lists-item-menu.spec.ts: an item's ⋮ in an open list
  "item-menu": {
    via: "presses",
    run: async (c) => {
      await guest(c)
      const [S] = await seedLists(c, LISTS)
      await openDrawer(c)
      await systemsIn(c)
      await tap(c, dotsOf(S.items[1], S.id), "the middle item's ⋮")
    },
  },
  // lists-picker.spec.ts: a + on an Explore row asks which list, and its New list row names one in place
  "list-picker-add": {
    via: "presses",
    marker: ".ng-listpicker[data-list-picker]:not([data-list-picker-move]):not([data-list-picker-add])",
    run: async (c) => {
      await guest(c)
      await seedLists(c, [{ name: "Monday fundamentals", n: 0 }, { name: "Guard", n: 0 }])
      await openDrawer(c)
      await systemsIn(c)
      await tap(c, '[data-explore-section="Positions"]', "Positions")
      await tap(c, '[data-list-add][data-list-surface="explore"]', "a row's +")
      await expect(c.page.locator(".ng-listpicker[data-list-picker]"), "the + asks which list").toBeVisible()
      await tap(c, "[data-list-pick-new]", "New list")
      await expect(c.page.locator("[data-list-pick-newname]"), "the name field opens in place").toBeVisible()
    },
  },
  // list-door.spec.ts: a guest whose device holds no list, on a build with accounts (the fixture's)
  "list-door": {
    via: "presses",
    run: async (c) => {
      await boot(c, "/", { beforeNavigate: beforeNeuralAuthNavigate })
      await waitNeuralAuthOwner(c.page, null)
      await openDrawer(c)
      await systemsIn(c)
      await tap(c, '[data-explore-section="Positions"]', "Positions")
      await tap(c, '[data-list-add][data-list-surface="explore"]', "a row's star")
      await expect(c.page.locator("[data-list-door]"), "the door").toBeVisible()
    },
  },
  // lists-move.spec.ts `openMove`: ⋮, then Move to…
  "list-picker-move": {
    via: "presses",
    run: async (c) => {
      await guest(c)
      const [S] = await seedLists(c, LISTS)
      await openDrawer(c)
      await systemsIn(c)
      const x = S.items[1]
      await tap(c, dotsOf(x, S.id), "the item's ⋮")
      await tap(c, `[data-list-item-menu-open="${x}"] [data-list-menu-item="move"]`, "Move to…")
    },
  },
}
