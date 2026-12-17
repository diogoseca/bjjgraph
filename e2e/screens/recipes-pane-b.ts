/** EVERY SCREEN: recipes for the inventory slice "pane-b" (SCREENS1). Helpers and the rules for `via`: ./recipes.ts.
 *
 * The drawer's second half: lists and shared links, the study decks, Master the game (its card, list, cloze, shelf, details,
 * owed and More), the corridor (belts, checkpoint, capstone, rewards), the belt row, the flash browser and the game plan.
 * Every setup is copied from the journey that already reaches the state (named beside each recipe), with the same seeds,
 * fixtures and payload rules; a recipe adds only the presses a player makes and waits until the state is on screen.
 * Seeded saved progress (a record in the boot's blob, or the same model writes the journeys make) still counts as `presses`:
 * the state itself is reached by presses on top of it.
 * NOTE (v1.401.0, YOU & YOUR BELT; the independent reader's L7, no change in that PR): this tool still names the drawer before
 * the belt. inventory.json (JSON, so the note is here) keeps eight rows on it: badge-guest, badge-signed-in and badge-offline
 * (`.ngAcctChip [data-badge-today]`, the badge's "Today" line, gone), drawer-practice-row (`_renderTrain`, now the foot's goal
 * slab), and belt-row-wait, -none, -ok and -dip (the drawer's `.ng-dr-rank[data-belt-row]`, now Master the game's own row and
 * the avatar's belt); `beltRow` below and recipes-pane-a.ts's belt save-line recipe wait on the first `[data-belt-row]`, which is
 * Master the game's now. forward/every-screen/manifest.json and tests/artifacts/_beltrow_shoot.mjs carry the same names. A tool, not a
 * gate: the gallery's shots are not re-shot; rename these rows when the gallery is next taken. */
import { expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { journey } from "../dsl"
import { type Ctx, type Recipe, press, unreachable } from "./recipes"

type W = any
type J = ReturnType<typeof journey>
type BootOpts = Parameters<J["boot"]>[1]

const ROOT = resolve(__dirname, "../..")   // CommonJS here (no "type": "module"): never import.meta
const SERVED = resolve(ROOT, "source/public/static/neural")
const PUBLIC = resolve(ROOT, "source/public")
const MASTER_ROW = '[data-explore-stats] [data-b="due"]'

// ---- boots ------------------------------------------------------------------------------------------------------------
/** A guest booted exactly as the journeys boot (no extra pump), in `mode` when the journey states one. */
async function boot(c: Ctx, path = "/", opts: BootOpts = {}, mode?: "classic") {
  c.j = journey(c.page, mode ? { answerMode: mode } : {})
  await c.j.boot(path, opts)
  return c.j
}
/** graph, deck manifest and curriculum in (practice-card-first.spec.ts) */
const ready = (c: Ctx) => expect.poll(() => c.page.evaluate(() => {
  const a = (window as W).__neural
  return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && Object.keys(a.flashcards.decks).length && a.curriculum)
}), { timeout: 60_000, message: "graph, deck manifest and curriculum in" }).toBe(true)

// ---- presses ----------------------------------------------------------------------------------------------------------
/** A press after bringing the control into its own scroller's view, the way a player scrolls the drawer to it. */
async function tap(c: Ctx, sel: string, what = sel) {
  await c.page.locator(sel).filter({ visible: true }).first().scrollIntoViewIfNeeded({ timeout: 15_000 }).catch(() => {})
  await press(c, sel, what)
}
/** PUX1: while a card is open, Master the game's list (rows, Belt lessons, More, the details) waits behind ≡ in the foot. */
async function masterTap(c: Ctx, sel: string, what = sel) {
  if (await c.page.locator("[data-master-dock]").isVisible() && !(await c.page.locator(sel).first().isVisible())) await tap(c, "[data-master-list]", "≡, the list")
  await tap(c, sel, what)
}
/** Rewards minted while a fixture is built ride a card at the top; put away (history-replay.spec.ts's `dismissRewards`). */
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
/** The drawer opened by its icon (a shut drawer only), then any reward the open minted put away. */
async function openDrawer(c: Ctx) {
  if (!(await c.page.evaluate(() => !!(window as W).__neural.deckShown))) await tap(c, ".ng-logo", "the drawer icon")
  await c.j.advance(600)
  await dismissRewards(c)
}
/** The Systems payload in, so Explore does not redraw under a press (lists-menu.spec.ts's `settleSystems`). */
async function settleSystems(c: Ctx) {
  await c.page.evaluate(() => (window as W).__neural._ensureSystems())
  await expect.poll(() => c.page.evaluate(() => !!(window as W).__neural.systems), { timeout: 20_000 }).toBe(true)
  await c.page.waitForTimeout(80)
}
/** Master the game by its drawer row; the open plan settled (`planSettled`, PLAN2). */
async function openMaster(c: Ctx) {
  await openDrawer(c)
  await tap(c, MASTER_ROW, "the Master the game row")
  await expect(c.page.locator("[data-practice-page]")).toHaveCount(1)
  await c.j.planSettled()
}

// ---- lists (lists-menu.spec.ts, list-deck.spec.ts) ---------------------------------------------------------------------
const seedLists = (c: Ctx, spec: { name: string; n: number }[]) => c.page.evaluate((spec) => {
  const a = (window as W).__neural
  const pool = a.nodes.filter((x: W) => x.ty === "transitions" && typeof x.o === "number").sort((p: W, q: W) => p.o - q.o)
  let k = 0
  const out: { id: string; items: string[] }[] = []
  for (const s of spec) {
    const id = a.newList(s.name), items: string[] = []
    for (let i = 0; i < s.n; i++) { const n = pool[k++]; a.addToList(n.id, id); items.push(n.id) }
    out.push({ id, items })
  }
  a._listExpand().clear()
  return out
}, spec)
/** two lists, the drawer open on them (lists-menu.spec.ts's first journey) */
async function listsShown(c: Ctx) {
  await boot(c, "/")
  const [S] = await seedLists(c, [{ name: "Monday fundamentals", n: 3 }, { name: "Guard", n: 1 }])
  await openDrawer(c)
  await settleSystems(c)
  await c.page.locator(`[data-list-row="${S.id}"]`).scrollIntoViewIfNeeded()
  return S
}
async function listMenu(c: Ctx, id: string, item: string, what: string) {
  // SCREENS1: the menu opened and was gone by the next read ({"found":false,"items":[]}): something deferred after the
  // drawer opened (a reward put away, Systems landing) redraws the drawer, and every redraw closes an anchored menu
  // (closeListPicker, "an unmount"). A player meets a quiet drawer: let it settle, then open the menu and press at once;
  // if it was closed under us anyway, open it again (each retry is printed).
  const sel = `[data-list-menu-open="${id}"] [data-list-menu-item="${item}"]`
  for (let attempt = 1; attempt <= 3; attempt++) {
    await c.page.waitForTimeout(1200); await c.j.advance(300)
    await tap(c, `[data-list-menu="${id}"]`, "⋮")
    const box = await c.page.locator(sel).boundingBox({ timeout: 3_000 }).catch(() => null)
    if (box && box.width && box.height) {
      const x = box.x + box.width / 2, y = box.y + box.height / 2
      if (c.touch) await c.page.touchscreen.tap(x, y); else await c.page.mouse.click(x, y)
      await c.j.advance(400)
      return
    }
    console.log(`[screens] ${c.row.id} ${c.size}: the list menu closed before ${what} could be pressed (attempt ${attempt})`)
  }
  throw new Error(`the list menu closes before ${what} can be pressed, three times`)
}
/** list-deck.spec.ts's `seed`: a named list of techniques by title, with schedule rows [n cards, due in, answered ago] */
const seedListDeck = (c: Ctx, listName: string, names: string[], rows: Record<string, [number, number, number]>) =>
  c.page.evaluate(async ({ listName, names, rows }) => {
    const a = (window as W).__neural
    const id = a.newList(listName)
    const picks = names.map((t: string) => a.nodes.find((n: W) => n.t === t))
    if (picks.some((n: W) => !n)) return { id, missing: names.filter((_: string, i: number) => !picks[i]), keys: [] as string[] }
    for (const n of picks) a.addToList(n.id, id)
    a._listExpand().clear()
    const today = a._epochDay()
    for (const [t, [n, dueIn, lastAgo]] of Object.entries(rows) as [string, [number, number, number]][]) {
      const k = a.deckKeyFor(picks[names.indexOf(t)]).key
      await a.hydrateDeck(k)
      const cards = a._cardsOf(a.flashcards.decks[k]).filter((c: W) => c.q).slice(0, n)
      a.srs[k] = a.srs[k] || {}
      for (const c of cards) a.srs[k][a.cardKey(c)] = [today + dueIn, 7, today - lastAgo]
    }
    return { id, missing: [] as string[], keys: picks.map((n: W) => a.deckKeyFor(n).key) as string[] }
  }, { listName, names, rows })
const UPA_ALL = 99   // every card of Upa Escape (list-deck.spec.ts counts them; `slice(0, n)` takes them all)
/** a list run's open card answered front and back: Reveal, then Got it (list-deck.spec.ts's `answer`) */
async function answerListCard(c: Ctx) {
  const open = '[data-session-row][aria-expanded="true"] + div'
  await expect(c.page.locator('[data-session-row][aria-expanded="true"]:not([data-session-done])')).toHaveCount(1, { timeout: 20_000 })
  await tap(c, open + " [data-mini-reveal]", "Reveal")
  await tap(c, open + " [data-mini-got]", "Got it")
}

// ---- shared links (share-lists.spec.ts, share-mobile.spec.ts) ------------------------------------------------------------
/** /l/<code> answered with the built share shell, as Cloudflare's rewrite does (the e2e server has none). After a boot:
 *  the DSL's routes come first, and this one, registered later, wins. */
const serveShell = (page: Page) => {
  const shell = readFileSync(resolve(PUBLIC, "l.html"))
  return page.route("**/l/*", (r) => r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: shell }))
}
/** the arrival's durable telling: open by itself at 1440 (`_offerShare` opens the pane); behind the amber cue on a phone */
async function arrivalBlock(c: Ctx, sel: string) {
  await c.j.advance(600)
  // SCREENS1, phone: the block was drawn, then redrawn under the scroll ("Element is not attached to the DOM"): the pane
  // repaints once more after the cue's press. Located again on every try; the cue pressed only while the block is not up.
  let tries = 0
  await expect(async () => {
    tries++
    const block = c.page.locator(sel).first()
    if (!(await block.isVisible()) && (await c.page.locator("[data-share-open]").filter({ visible: true }).count()))
      await press(c, "[data-share-open]", "the link's cue")
    await c.page.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 2_000 })
    await expect(c.page.locator(sel).first()).toBeVisible({ timeout: 1_000 })
  }, `the arrival's ${sel} is on screen`).toPass({ timeout: 30_000 })
  if (tries > 1) console.log(`[screens] ${c.row.id} ${c.size}: the arrival's block was redrawn under the press (${tries} tries)`)
}

// ---- Master the game (practice-card-first.spec.ts, master-list.spec.ts) --------------------------------------------------
/** practice-card-first.spec.ts's `setup`: the practice-order fixture's player (cards owed at eight places), the intro's first
 *  roll dealt, then still; the player knows the moves the plan would ask, so cards come first */
async function orderSetup(c: Ctx, o: { explored?: boolean; knows?: boolean } = {}) {
  const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
  const fx = orderFixture(SERVED)
  await c.page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  const j = await boot(c, "/", { initialState: o.explored === false ? fx.blob : { ...fx.blob, explored: [...fx.heavy, ...fx.light] } }, "classic")
  await ready(c)
  for (let i = 0; i < 12 && (await c.page.evaluate(() => (window as W).__neural.currentPos == null)); i++) await j.advance(1000)
  await j.advance(2000)
  await c.page.evaluate(() => (window as W).__neural.setPaused(true))
  if (o.knows !== false) await j.knowsPlanMoves()
  await dismissRewards(c)
  return fx
}
/** the page opened on its first card (PUX1), then its list behind ≡ */
async function masterListShown(c: Ctx) {
  await orderSetup(c)
  await openMaster(c)
  await c.j.masterList()
}
async function detailsOpen(c: Ctx) {
  await masterListShown(c)
  await masterTap(c, "[data-practice-details] > summary", "Session details & queue")
  await expect(c.page.locator("details[data-practice-details][open]")).toHaveCount(1)
}
/** practice-page.spec.ts's `seed`: a black-belt player, `due` cards owed from yesterday, `answered` answers already today */
const practiceSeed = (c: Ctx, due: number, answered: number) => c.page.evaluate(async ({ due, answered }) => {
  const a = (window as W).__neural
  a.setPaused(true)
  a.srs = {}; a.prep = {}; a.stage = {}; a.rec = {}; a.units = {}
  a.belts = { held: { id: "white", t: 1 }, gf: 1, won: {} }
  a._gameplanProvider = null; a._miniGraded = new Set(); a.settings.dailyGoal = 20
  const day = a._epochDay()
  const keys = a.curriculum.belts.find((b: W) => b.id === "black").units.flatMap((u: W) => u.lessons).filter((l: W) => a._lessonLive(l)).map((l: W) => l.deckKey)
  const picked = [...new Set(keys)].slice(0, due) as string[]
  await a.hydrateDecks(picked)
  for (const key of picked) { const card = a._cardsOf(a.flashcards.decks[key])[0]; a.srs[key] = { [a.cardKey(card)]: [day - 1, 3, day - 4] } }
  if (answered) a.srs["Previous practice|Top"] = Object.fromEntries(Array.from({ length: answered }, (_, i) => ["prior" + i, [day + 1, 1, day]]))
  a.setViewMode("explore")
}, { due, answered })

// ---- the corridor (corridor-reach.spec.ts's `mid`) ------------------------------------------------------------------------
const WHITE_LEGACY = ["coach1", "coach2", "coach3", "answer", "sheet", "commit", "sweep", "win1", "refund", "defend", "escape", "roll",
  "pane_open", "pane_close", "film", "recall", "roam", "path", "lesson", "belt"]
const curriculum = () => JSON.parse(readFileSync(resolve(SERVED, "curriculum.json"), "utf8"))
/** White done and won, Blue's units done (its test startable), Purple worn with unit 1's lessons done (its checkpoint
 *  ready), two patches and two coins, Purple's section open */
function mid() {
  const BELT = Object.fromEntries(curriculum().belts.map((b: W) => [b.id, b]))
  const b: W = { v: 2, prep: {}, rec: {}, stage: {}, srs: {}, units: {}, belts: { won: {} }, tut: { done: {} }, challenges: {}, badges: {},
    coins: {}, days: {}, settings: {}, settingsAt: {}, updatedAt: 100 }
  const done = (id: string, won: boolean) => {
    for (const u of BELT[id].units) { b.units[id + "/" + u.id] = { checkpoint: true, t: 1 }; for (const l of u.lessons) { b.prep[l.deckKey] = 3; b.rec[l.deckKey] = 3 } }
    if (won) b.belts.won[id] = { moves: 12, dominance: 5, byPoints: false }
  }
  done("white", true); done("blue", false)
  const [u1, u2] = BELT.purple.units
  for (const l of u1.lessons) { b.prep[l.deckKey] = 3; b.rec[l.deckKey] = 3 }
  for (const l of u2.lessons.slice(0, 3)) b.prep[l.deckKey] = 3
  for (const k of WHITE_LEGACY) b.tut.done[k] = 1
  b.badges = { "white-foundations": { t: 1 }, "clean-checkpoint": { t: 2 } }
  b.coins = { houdini: { t: 3 }, godlike: { t: 4 } }
  b.settings = { challengeOpenSections: { purple: true } }; b.settingsAt = { challengeOpenSections: 50 }
  return { blob: b, purpleU1: "purple/" + BELT.purple.units[0].id }
}
/** the mid player on Master the game's list, Belt lessons unfolded (the corridor's one door, `openCorridor`) */
async function corridor(c: Ctx) {
  const m = mid()
  await boot(c, "/", { keepTutorial: true, initialState: m.blob })
  await expect.poll(() => c.page.evaluate(() => !!(window as W).__neural.curriculum)).toBe(true)
  await openDrawer(c)
  await c.j.knowsPlanMoves()
  await c.j.openCorridor({ allBelts: false })
  await dismissRewards(c)
  return m
}

// ---- the belt row (belt-row.spec.ts's `bootSeeded`) ------------------------------------------------------------------------
async function ratingBoot(c: Ctx, dip = false) {
  const { ratingFixture } = await import("../../tests/_rating_fixture.mjs")
  const fx = ratingFixture(SERVED)
  await c.page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
  await boot(c, "/", { initialState: dip ? { ...fx.blob, belts: { won: {}, lvl: { n: 7, t: 1 } } } : fx.blob })
  await beltsIn(c)
}
const beltsIn = (c: Ctx) => expect.poll(() => c.page.evaluate(() => {
  const a = (window as W).__neural
  return !!(a && a.nodes && a.nodes.length && a.flashcards && a.flashcards.decks && a.curriculum && a.belts && a.belts.lvl)
}), { timeout: 60_000, message: "graph, deck manifest, curriculum and the belt sync in" }).toBe(true)
async function beltRow(c: Ctx, state: string) {
  await openDrawer(c)
  await expect(c.page.locator("[data-belt-row]").first()).toHaveAttribute("data-belt-state", state, { timeout: 30_000 })
}

// ---- study decks (sidebar-foot.spec.ts, practice-map-press.spec.ts) --------------------------------------------------------
/** A deck recall-proven in the record (`rec` 3: what Mastered lists), chosen from the manifest: `short`, the fewest cards
 *  (at least 3); `cold`, one whose cards have not been fetched yet. Returns its key. */
const seedMastered = (c: Ctx, o: { short?: boolean; cold?: boolean } = {}) => c.page.evaluate(({ short, cold }) => {
  const a = (window as W).__neural, D = a.flashcards.decks
  const keys = Object.keys(D).filter((k) => a._deckCardCount(D[k]) >= 3 && (!cold || !a._deckResident(k)))
  if (short) keys.sort((p, q) => a._deckCardCount(D[p]) - a._deckCardCount(D[q]) || (p < q ? -1 : 1))
  const k = short || cold ? keys[0] : keys.includes("Mount|Bottom") ? "Mount|Bottom" : keys[0]
  a.rec = { [k]: 3 }; a.prep = { ...(a.prep || {}), [k]: 3 }
  return k as string
}, o)
/** the badge's Account › Mastered's Show them: the flash browser (the badge's menu › Mastered until v1.409.0, SIDE2) */
async function mastered(c: Ctx) {
  await openDrawer(c)
  await tap(c, ".ngAcctChip", "the badge")
  await expect(c.page.locator('[data-settings-group="account"]'), "Settings is up on Account").toBeVisible({ timeout: 30_000 })
  await c.j.settingsAtRest()
  await tap(c, '[data-settings-group="account"] [data-account="mastered"]', "Mastered: Show them")
  await expect(c.page.locator(".ng-modal")).toBeVisible()
}
const MASTERED_ROW = '.ng-modal div[style*="cursor: pointer"]'
/** a Mastered row pressed: its deck opens full-screen in the pane (`openStudy`) */
async function studyDeck(c: Ctx, o: { short?: boolean; cold?: boolean } = {}) {
  await boot(c, "/", {}, "classic")
  await ready(c)
  const key = await seedMastered(c, o)
  await mastered(c)
  return key
}
/** "Next ›" until the deck's end card: the press that walks a study deck without grading it */
async function walkDeck(c: Ctx, done: string) {
  for (let i = 0; i < 40 && !(await c.page.locator(done).first().isVisible()); i++) {
    await press(c, '.ng-drill button:has-text("Next ›")', "Next ›")
  }
}

// ---- the recipes ---------------------------------------------------------------------------------------------------------
export const recipes: Record<string, Recipe> = {
  // ── lists ──
  // lists-section-fold.spec.ts: a fresh visitor's "Your lists" is folded; its header unfolds it
  "lists-empty": { via: "presses", run: async (c) => {
    await boot(c, "/")
    await openDrawer(c)
    await settleSystems(c)
    const head = '[data-explore-section="Your lists"]'
    if ((await c.page.locator(head).getAttribute("aria-expanded")) !== "true") await tap(c, head, "Your lists")
    await c.page.locator("[data-lists-empty]").scrollIntoViewIfNeeded()
  } },
  "lists-populated": { via: "presses", run: async (c) => { await listsShown(c) } },
  "list-expanded": { via: "presses", run: async (c) => {
    const S = await listsShown(c)
    await tap(c, `[data-list-open="${S.id}"]`, "the list's name")
    await c.page.locator(`[data-list-items="${S.id}"]`).scrollIntoViewIfNeeded()
  } },
  "list-rename": { via: "presses", run: async (c) => {
    const S = await listsShown(c)
    await listMenu(c, S.id, "rename", "Rename")
    await expect(c.page.locator(`[data-list-rename="${S.id}"]`)).toBeFocused()
  } },
  "list-undo": { via: "presses", run: async (c) => {
    const S = await listsShown(c)
    await listMenu(c, S.id, "delete", "Delete")
    await c.page.locator(`[data-list-undo="${S.id}"]`).scrollIntoViewIfNeeded()
  } },
  // the fallback shows only when the clipboard write is refused: refused here (and no share sheet), as a browser without the
  // permission refuses it
  "share-fallback": { via: "fault", run: async (c) => {
    const S = await listsShown(c)
    await c.page.evaluate(() => {
      Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
      Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new DOMException("Write permission denied.", "NotAllowedError")) }, configurable: true })
    })
    await listMenu(c, S.id, "share", "Share link")
    await expect(c.page.locator(`[data-list-row="${S.id}"] [data-list-url]`)).toBeVisible()
  } },
  // share-lists.spec.ts: a valid code whose techniques are all newer than this build
  "shared-stale": { via: "url", run: async (c) => {
    await boot(c, "/")
    const code = await c.page.evaluate(() => (window as W).NGLists.ngListEncodeOrdinals([9_000_001, 9_000_002]) as string)
    await serveShell(c.page)
    await c.j.boot(`/l/${code}`)
    await arrivalBlock(c, "[data-shared-stale]")
  } },
  // share-mobile.spec.ts: a real five-technique code cut in half in transit
  "shared-broken": { via: "url", run: async (c) => {
    await boot(c, "/")
    const code = await c.page.evaluate(() => {
      const a = (window as W).__neural
      const usable = a.nodes.filter((x: W) => typeof x.o === "number" && (x.ty === "transitions" || x.ty === "submissions")).sort((p: W, q: W) => p.o - q.o)
      const step = Math.max(1, Math.floor(usable.length / 5)), picks: W[] = []
      for (let i = 0; picks.length < 5 && i * step < usable.length; i++) picks.push(usable[i * step])
      return (window as W).NGLists.ngListEncodeOrdinals(picks.map((n: W) => n.o)) as string
    })
    await serveShell(c.page)
    await c.j.boot(`/l/${code.slice(0, Math.floor(code.length / 2))}`)
    await arrivalBlock(c, "[data-shared-broken]")
  } },

  // ── study decks ──
  "study-deck-card": { via: "presses", run: async (c) => {
    await studyDeck(c)
    await tap(c, MASTERED_ROW, "a Mastered row")
    await c.j.decksSettled()
    await expect(c.page.locator(".ng-drill [data-reveal]")).toBeVisible({ timeout: 20_000 })
  } },
  // the deck's cards asked for and never answered: `renderDrill`'s no-cards state while the deck downloads (GALLERY2: it said
  // "being authored" here until v1.401.1)
  "study-deck-placeholder": { via: "fault", expectText: "Loading", run: async (c) => {
    await studyDeck(c, { cold: true })
    await c.page.route(/\/flashcards\/(?!_index)[^/?]+\.json(\?.*)?$/, () => { /* held: never answered */ })
    await tap(c, MASTERED_ROW, "a Mastered row")
    await expect(c.page.locator('.ng-drill [data-drill-deck-state="loading"]')).toContainText("Loading", { timeout: 15_000 })
  } },
  "study-deck-done": { via: "presses", expectText: "cards reviewed", run: async (c) => {
    await studyDeck(c, { short: true })
    await tap(c, MASTERED_ROW, "a Mastered row")
    await c.j.decksSettled()
    await expect(c.page.locator(".ng-drill [data-reveal]")).toBeVisible({ timeout: 20_000 })
    await walkDeck(c, '.ng-drill :text("cards reviewed")')
  } },

  // ── a list's session (list-deck.spec.ts) ──
  "list-session-cards": { via: "presses", run: async (c) => {
    await boot(c, "/", {}, "classic")
    await ready(c)
    const L = await seedListDeck(c, "Tuesday class: mount", ["Americana from Mount", "Armbar from Mount", "Cross Collar Choke from Mount", "Upa Escape"],
      { "Armbar from Mount": [2, -1, 8], "Upa Escape": [1, -3, 6], "Americana from Mount": [2, 12, 18] })
    if (L.missing.length) unreachable(`the list's techniques are not on the wire: ${L.missing.join(", ")}`)
    await openDrawer(c); await settleSystems(c)
    await listMenu(c, L.id, "practice", "Practice this list")
    await expect(c.page.locator("[data-session-row]").first()).toBeVisible({ timeout: 20_000 })
  } },
  "list-session-empty": { via: "presses", run: async (c) => {
    await boot(c, "/", {}, "classic")
    await ready(c)
    const L = await seedListDeck(c, "Escapes, all learned", ["Upa Escape"], { "Upa Escape": [UPA_ALL, 9, 5] })
    if (L.missing.length) unreachable(`Upa Escape is not on the wire`)
    await openDrawer(c); await settleSystems(c)
    await tap(c, `[data-list-open="${L.id}"]`, "open the list")
    await tap(c, `[data-list-practice="${L.id}"]`, "Practice this list")
    await expect(c.page.locator("[data-session-empty]")).toContainText("Nothing in this list is due", { timeout: 20_000 })
  } },
  // every card of Upa Escape learned, one of them due since yesterday: the run asks that one, and nothing is new after it
  "list-session-done": { via: "presses", marker: "[data-session-complete]", run: async (c) => {
    await boot(c, "/", {}, "classic")
    await ready(c)
    const L = await seedListDeck(c, "Escapes, one due", ["Upa Escape"], { "Upa Escape": [UPA_ALL, 9, 5] })
    if (L.missing.length) unreachable(`Upa Escape is not on the wire`)
    await c.page.evaluate((k) => {
      const a = (window as W).__neural, day = a._epochDay(), q = Object.keys(a.srs[k])[0]
      a.srs[k][q] = [day - 1, 7, day - 8]
    }, L.keys[0])
    await openDrawer(c); await settleSystems(c)
    await listMenu(c, L.id, "practice", "Practice this list")
    for (let i = 0; i < 3 && !(await c.page.locator("[data-session-complete]").isVisible()); i++) {
      await answerListCard(c)
      await c.j.advance(1200); await c.page.waitForTimeout(400)
    }
    await expect(c.page.locator("[data-session-complete]")).toBeVisible({ timeout: 15_000 })
  } },

  // ── Master the game ──
  // MARKER: the inventory's `.ng-drill[data-practice-page][data-master-card="ask"]` asks ONE element for both attributes, and no
  // element carries both: `data-practice-page` is on the pane (`_layoutPane`, drillRef) and `data-master-card` on the list
  // inside it (`ngMasterCard`, master-list.src.js: `s.top.parentNode`, drillListRef). So: the list, inside the page.
  "practice-card-ask": { via: "presses", marker: '[data-practice-page] [data-master-card="ask"]', run: async (c) => {
    await orderSetup(c)
    await openMaster(c)
    await c.j.startMaster(c.touch)
  } },
  "practice-list": { via: "presses", run: async (c) => { await masterListShown(c) } },
  // master-cloze.spec.ts: six moves known at five places, a week ago; the page opens on a place's cloze
  "practice-cloze": { via: "presses", run: async (c) => {
    const PLACES = ["Mount|Bottom", "Side Control|Bottom", "Closed Guard|Bottom", "Half Guard|Bottom", "Back Control|Top"]
    await c.page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, 20774)
    await boot(c, "/", { initialState: { v: 2, explored: PLACES } }, "classic")
    await ready(c)
    await c.page.evaluate((places: string[]) => {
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
    await openMaster(c)
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000 }).toBe("worth")
    if (!(await c.page.locator("[data-master-ask] [data-cloze]").first().isVisible())) {
      await c.j.masterList()
      await tap(c, '[data-master-row="Mount|Bottom"]', "Mount, bottom")
    }
    await expect(c.page.locator("[data-cloze]").first()).toBeVisible({ timeout: 20_000 })
  } },
  // corridor-reach.spec.ts's corridor, then a lesson's row: its cards open as the page's card, the shelf kept under it
  // (the marker split in two for the reason practice-card-ask gives)
  "practice-card-shelf": { via: "presses", marker: '[data-practice-page] [data-master-card="shelf"]', run: async (c) => {
    await corridor(c)
    const key = await c.page.locator("[data-master-shelf] [data-lesson]").filter({ visible: true }).first().getAttribute("data-lesson")
    await tap(c, `[data-master-shelf] [data-lesson="${key}"]`, "a lesson")
    try {
      await expect(c.page.locator('[data-practice-page] [data-master-card="shelf"]'), "the lesson's card, the shelf kept").toHaveCount(1, { timeout: 20_000 })
    } catch {
      const st = await c.page.evaluate((key) => {
        const a = (window as W).__neural, s = a._session || {}, el = document.querySelector("[data-practice-page] [data-master-card]")
        const r = s.plan && s.plan.due.concat(s.plan.fresh).find((x: W) => x.key === key)
        return { key, card: el && el.getAttribute("data-master-card"), list: !!s.list, cz: s.czOpen ?? null, has: (s.keys || []).includes(key), src: r ? r.source : null, idx: s.idx, at: (s.keys || [])[s.idx || 0] }
      }, key)
      throw new Error("no shelf card: " + JSON.stringify(st))
    }
  } },
  // NO PRESS FOUND THAT PUTS IT ON SCREEN. The empty line ("Loading cards…" / "Nothing to practise here right now.",
  // `_renderPractice`) is written into the session section, inside `[data-master-ask]`, and `_masterMode` hides that whole
  // block while the page is its list (`s.list`). `s.list` turns false only when a card or a cloze opens (`_sessionRow`'s opener,
  // `ngClozeShow`); with no keys nothing opens, and an open cloze hides the section anyway
  // (`[data-master-ask][data-cz]>:not([data-cloze])`). The premise is measured below before the call: the line drawn, its block
  // hidden, the page on its list. The draw that shows it is `renderSession` with `s.list` false (a card opened from the cold
  // queue, then a plan landing with no keys): that draw, called, with the planner held (a fault) so the line is "Loading cards…".
  "practice-empty": { via: "internal", run: async (c) => {
    await boot(c, "/", { payloads: { "app/gameplan.js": { never: true } } })
    await ready(c)
    // with nothing owed and no planner, `openPlanSession` seeds ONE key, the worn belt's first lesson not done (round 1 measured
    // keys 1): every live lesson of the worn belt recorded done (`prep` at its goal), so there is none, and the page has no keys
    const worn = await c.page.evaluate(() => {
      const a = (window as W).__neural
      for (let i = 0; i < 5; i++) {
        const id = a.wornBelt().id, belt = a.curriculum.belts.find((b: W) => b.id === id)
        a.prep = a.prep || {}
        for (const l of belt.units.flatMap((u: W) => u.lessons)) if (a._lessonLive(l)) a.prep[l.deckKey] = Math.max(a.prep[l.deckKey] || 0, a._deckGoal(l.deckKey))
        if (a.wornBelt().id === id) return id
      }
      return null
    })
    console.log(`[screens] ${c.row.id} ${c.size}: every lesson of ${worn} done`)
    await openMaster(c)
    const pre = await c.page.evaluate(() => {
      const a = (window as W).__neural, s = a._session, e = document.querySelector("[data-session-empty]") as HTMLElement | null
      const ask = e && (e.closest("[data-master-ask]") as HTMLElement | null)
      return { drawn: !!e, text: e ? e.textContent : null, askHidden: ask ? ask.hidden : null, list: !!(s && s.list), keys: s ? s.keys.length : -1, shown: !!(e && e.getClientRects().length) }
    })
    console.log(`[screens] ${c.row.id} ${c.size}: before the call ${JSON.stringify(pre)}`)
    expect(pre, "premise: drawn, under its hidden block, the page on its list, no keys").toMatchObject({ drawn: true, askHidden: true, list: true, keys: 0, shown: false })
    await c.page.evaluate(() => { const a = (window as W).__neural; a._session.list = false; a.renderSession() })
    await c.j.advance(300)
  } },
  // a brand-new guest, the drawer opened before any roll has landed anywhere (the pane stops the clock)
  "practice-new-player-note": { via: "presses", expectText: "Play a roll and every position you reach joins this list", run: async (c) => {
    await boot(c, "/")
    await ready(c)
    await openMaster(c)
    await c.j.masterList()
  } },
  // practice-page.spec.ts P1-C: 19 answered today and one owed card; the held card(s) answered through the foot's buttons
  "practice-done-complete": { via: "presses", marker: "[data-session-complete]", run: async (c) => {
    await boot(c, "/", {}, "classic")
    await c.page.waitForFunction(() => !!(window as W).__neural.curriculum)
    await c.page.evaluate(() => (window as W).__neural._ensureGameplanRuntime())
    await practiceSeed(c, 1, 19)
    await c.j.knowsPlanMoves()
    await openMaster(c)
    await c.j.startMaster(c.touch)
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 30_000 }).toBe("worth")
    const held = await c.page.evaluate(() => (window as W).__neural._session.plan.total as number)
    for (let i = 0; i < held; i++) {
      await expect(c.page.locator("[data-master-bar] [data-mini-reveal]:visible")).toHaveCount(1, { timeout: 10_000 })
      await tap(c, "[data-master-bar] [data-mini-reveal]", "Reveal")
      await tap(c, "[data-master-bar] [data-mini-got]", "Got it")
      await c.page.waitForTimeout(700)
    }
    await expect(c.page.locator("[data-session-complete]")).toHaveCount(1, { timeout: 15_000 })
    await c.page.locator("[data-session-complete]").scrollIntoViewIfNeeded()
  } },
  // NO PRESS REACHES IT: `_sessionDoneCard` says "Reviews still need attention" only when a session ends invalid, and the
  // live callers (Practice, a list's run) only draw it once valid; the one caller that can end invalid is renderDrill's last
  // key of a unit session (`_inSession`), which only `openLessonStudy`'s non-practice branch starts (lesson-study-unit-session).
  // So: that branch called on White unit 1's LAST lesson, and its deck walked to the end with Next ›, the other lessons undone.
  "practice-done-incomplete": { via: "internal", marker: "[data-session-incomplete]", run: async (c) => {
    await boot(c, "/", {}, "classic")
    await ready(c)
    await openDrawer(c)
    await c.page.evaluate(() => {
      const a = (window as W).__neural, belt = a.curriculum.belts[0], unit = belt.units[0]
      const live = unit.lessons.filter((l: W) => a._lessonLive(l))
      a.openLessonStudy(live[live.length - 1], unit, belt)
    })
    await c.j.advance(600); await c.j.decksSettled()
    await c.page.waitForFunction(() => (((window as W).__neural || {}).deck || []).length > 0, null, { timeout: 20_000 })
    await walkDeck(c, "[data-session-incomplete]")
  } },
  "practice-details": { via: "presses", run: async (c) => { await detailsOpen(c) } },
  // practice-order.spec.ts: "Everything owed, oldest first", one level down in the details
  "practice-owed": { via: "presses", expectText: "Due reviews ·", run: async (c) => {
    await detailsOpen(c)
    await tap(c, "[data-practice-owed]", "Everything owed, oldest first")
    await expect.poll(() => c.page.evaluate(() => !!(window as W).__neural._session?.owed), { timeout: 20_000 }).toBe(true)
  } },
  // plan-start-standing.spec.ts: a day of reviews, More new cards pressed before its price is in. The price is a few slices of
  // main-thread work after the button is first seen; the journey slows the CPU 20x (CDP) so the press lands first. Same here.
  // MORE NEW CARDS PRESSED BEFORE ITS PRICE IS IN. The price is ~2 s of main-thread slices at 20x CPU, started when More is first
  // SEEN (the list's IntersectionObserver, `planSummary(0, 1)`) or pressed, and the state lasts only until it lands. Three cuts
  // lost it: (1) slowed after `planSettled`, the price was in by the press at 1440; (2) slowed before the open as the journey
  // does (plan-start-standing.spec.ts), it was on screen when the recipe returned and gone by the shot, at both sizes (the
  // pictures showed the ten new decks: the price lands inside the runner's ~1.3 s settle even at 100x); (3) the clock paused
  // AFTER the press: at 1440 the price still landed. So: 20x for the open, and the page's clock PAUSED as soon as the plan is
  // in (Playwright's clock: every slice and the `ready` after it is a timer that now never comes; the DOM still paints), the
  // CPU given back, then ≡ and More pressed at their measured centres. The press is the player's; the pause only holds the
  // moment for the picture, and the check 1.5 s later is what says it held.
  "practice-more-new": { via: "fault", run: async (c) => {
    const { orderFixture } = await import("../../tests/_practice_order_fixture.mjs")
    const fx = orderFixture(SERVED)
    await c.page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, fx.day)
    await boot(c, "/", { initialState: fx.blob })
    await ready(c)
    await tap(c, ".ng-logo", "the drawer icon")
    const cdp = await c.page.context().newCDPSession(c.page)
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 20 })
    await tap(c, MASTER_ROW, "the Master the game row")
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._session?.plan?.order || null), { timeout: 60_000, message: "the plan lands" }).toBe("worth")
    // (pauseAt must name a time ahead of the PAGE's clock, which runs on while each call crosses a slowed page: a fixed +50 ms
    // from the test's clock was already past at 1440, "Cannot fast-forward to the past"; the page's own, with margin)
    await c.page.clock.install()
    for (let i = 1; ; i++) {
      const now = await c.page.evaluate(() => Date.now())
      try { await c.page.clock.pauseAt(now + 500 * i); break } catch (e) { if (i >= 6) throw e }
    }
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 })
    const before = await c.page.evaluate(() => { const s = (window as W).__neural._session; return { keys: s.keys.length, pending: !!s.morePending, list: !!s.list } })
    const at = async (sel: string, what: string) => {
      const el = c.page.locator(sel).filter({ visible: true }).first()
      await el.waitFor({ state: "visible", timeout: 20_000 }).catch(() => { throw new Error(`cannot see ${what}`) })
      await el.scrollIntoViewIfNeeded()
      const b = (await el.boundingBox())!, x = b.x + b.width / 2, y = b.y + b.height / 2
      if (c.touch) await c.page.touchscreen.tap(x, y); else await c.page.mouse.click(x, y)
    }
    if (await c.page.locator("[data-master-dock]").isVisible() && !(await c.page.locator("[data-plan-more]").first().isVisible())) await at("[data-master-list]", "≡, the list")
    await at("[data-plan-more]", "More new cards")
    const after = await c.page.evaluate(() => { const s = (window as W).__neural._session; return { keys: s.keys.length, pending: !!s.morePending } })
    console.log(`[screens] ${c.row.id} ${c.size}: before the press ${JSON.stringify(before)}, after ${JSON.stringify(after)}; More says "${await c.page.locator("[data-plan-more]").first().textContent()}"`)
    await expect(c.page.locator('[data-plan-more][aria-busy="true"]'), "the press landed before the price: More says it is working").toBeVisible({ timeout: 5_000 })
    await c.page.waitForTimeout(1500)
    await expect(c.page.locator('[data-plan-more][aria-busy="true"]'), "still pending 1.5 s later, the clock held").toBeVisible({ timeout: 1_000 })
  } },
  // last-rolls-places.spec.ts: a roll from Mount, top that moved once; Last rolls › its row › Practise here
  "practice-master-at": { via: "presses", run: async (c) => {
    const j = await boot(c, "/")
    await j.land("Mount Top")
    await c.page.evaluate(() => {
      const a = (window as W).__neural, day = a._epochDay(), i = a.nodeForKey("Mount|Top"), o = a._ordById.get(a.siteIdOf(a.nodes[i].id)), d = a._dealtOrds(i, "top") || []
      a.moves = a.moves || {}
      for (const m of d.slice(0, 2)) (a.moves[o + "/top"] = a.moves[o + "/top"] || {})[m] = [day + 30, 30, day - 1, 1]
      a._movesRev = (a._movesRev || 0) + 1
    })
    const t = await c.page.evaluate(() => {
      const a = (window as W).__neural
      for (const i of a.optionIdxs || []) if (a.nodes[i].ty === "transitions") return a.nodes[i].t as string
      return ""
    })
    if (!t) unreachable("Mount, top dealt no transition to move with")
    await j.rig("resolve", [0.01]); await j.rig("outcome", [0.01])
    await j.pick(t)
    await j.nextHand()
    await dismissRewards(c)
    await openDrawer(c)
    await tap(c, '[data-view="history"]', "Last rolls")
    await tap(c, '[data-hist="Mount|Top"]', "the row of Mount, top")
    await tap(c, "[data-hist-go]", "Practise here")
    await expect(c.page.locator("[data-practice-page]")).toHaveCount(1, { timeout: 20_000 })
    await c.j.planSettled()
  } },

  // ── a System's related cards (systems-surface.spec.ts: the guide's Study tools, then "Review related technique cards") ──
  "system-session": { via: "presses", run: async (c) => {
    await boot(c, "/Systems/Danaher-Armbar-System")
    await ready(c)
    await tap(c, "[data-reader-study]", "Study tools")
    await expect(c.page.locator("[data-system-drill]")).toHaveCount(1, { timeout: 30_000 })
    // SCREENS1 round 2: the first run pressed the button and found no session at all (`_session` empty, no bucket); the second
    // found the button redrawn under the scroll. The guide is drawn from the index first and again when the System's own
    // record lands (`openSystem`), so the press waits for that record, as the button a player reads is the second one
    await expect.poll(() => c.page.evaluate((id) => { const r = ((window as W).__neural._systemsById || {})[id]; return !!r && !r.detailHash }, "Systems/Danaher-Armbar-System"),
      { timeout: 30_000, message: "the System's own record is in" }).toBe(true)
    await c.j.advance(300); await c.page.waitForTimeout(300)
    await expect(async () => { await c.page.locator("[data-system-drill]").scrollIntoViewIfNeeded({ timeout: 2_000 }) }, "the button stays put").toPass({ timeout: 20_000 })
    await c.page.waitForTimeout(300)
    // a log only, each call going through unchanged: what is under the press point, every `openSession` call, every `_session` write
    await c.page.evaluate(() => {
      const w = window as W, a = w.__neural, log: W[] = (w.__sysLog = [])
      const f = a.openSession.bind(a)
      a.openSession = (...x: W[]) => { const id = String(x[0]).slice(7), r = (a._systemsById || {})[id]; log.push(["open", x[0], !!r, r ? !r.detailHash : null, a._systemId, a._viewMode, !!a._exQ]); return f(...x) }
      let v = a._session
      Object.defineProperty(a, "_session", { configurable: true, get: () => v, set: (x: W) => { log.push(["_session", x ? (x.bucket || "-") + ":" + (x.keys || []).length : null, String(new Error().stack).split("\n")[2]?.trim().slice(0, 90)]); v = x } })
      const b = document.querySelector("[data-system-drill]") as HTMLElement, r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) as HTMLElement | null
      log.push(["hit", top === b || !!(top && b.contains(top)), top ? top.tagName + "." + String(top.className).slice(0, 30) + [...top.attributes].map((t) => " " + t.name).join("").slice(0, 60) : null])
    })
    await tap(c, "[data-system-drill]", "Review related technique cards")
    console.log(`[screens] ${c.row.id} ${c.size}: after the press ${JSON.stringify(await c.page.evaluate(() => (window as W).__sysLog))}`)
    try {
      await expect(c.page.locator(".ng-drill[data-pane-study] [data-session]").first(), "the System's session in the pane").toBeVisible({ timeout: 20_000 })
    } catch {
      const st = await c.page.evaluate(() => {
        const a = (window as W).__neural, s = a._session || {}, d = document.querySelector(".ng-drill") as HTMLElement | null
        const rows = [...document.querySelectorAll("[data-session-row]")] as HTMLElement[]
        return { b: s.bucket || null, k: (s.keys || []).length, rows: rows.length, vis: rows.filter((r) => r.getClientRects().length).length, shown: !!a.deckShown,
          vm: a._viewMode, study: a._paneStudyActive && a._paneStudyActive(), ps: d ? d.hasAttribute("data-pane-study") : null,
          sess: document.querySelectorAll("[data-session]").length, empty: (document.querySelector("[data-session-empty]") || {} as W).textContent || null, retry: a._systemRetryBucket ? a._systemRetryBucket.id : null }
      })
      console.log(`[screens] ${c.row.id} ${c.size}: ${JSON.stringify(st)}`)
      throw new Error("no System session on screen: " + JSON.stringify(st))
    }
  } },

  // ── the corridor (corridor-reach.spec.ts) ──
  "corridor-belts": { via: "presses", run: async (c) => { await corridor(c) } },
  "corridor-belt-folded": { via: "presses", marker: '.ng-belt-section[data-belt="purple"][data-collapsed="true"]', run: async (c) => {
    await corridor(c)
    await tap(c, '[data-belt-toggle="purple"]', "fold Purple")
  } },
  "corridor-earlier-belts": { via: "presses", marker: '[data-earlier-belts][aria-expanded="true"]', run: async (c) => {
    await corridor(c)
    await tap(c, "[data-practice-page] [data-earlier-belts]", "Show earlier belts")
  } },
  "corridor-lesson-inline-deck": { via: "presses", run: () => unreachable(
    "retired in v1.287.0: a lesson's ▸ ([data-lesson-deck-toggle], challenge-ui.src.js:479) now calls _practiceLesson, the same as the " +
    "lesson's row (line 448), so no [data-mini-deck] is ever drawn in the corridor; what the ▸ shows is practice-card-shelf") },
  "corridor-principles": { via: "presses", run: () => unreachable(
    "curriculum.json ships `principles` on 0 of its 5 belts, so renderBeltPrinciples (challenge-ui.src.js:215) returns null and draws nothing") },
  "checkpoint-deck": { via: "presses", run: async (c) => {
    const m = await corridor(c)
    await tap(c, `[data-practice-page] [data-checkpoint="${m.purpleU1}"]`, "Purple unit 1's checkpoint")
    await expect.poll(() => c.page.evaluate(() => !!(window as W).__neural._checkpoint), { timeout: 15_000 }).toBe(true)
    await expect(c.page.locator(".ng-drill [data-mc-opt]").first()).toBeVisible({ timeout: 20_000 }).catch(() => {})
  } },
  // THE CENTRE'S "CONTENT CAPSTONE" IS NEVER PAINTED (measured, SCREENS1 round 2): `startBeltTest` writes it (`showCenter`, opacity
  // 1) and the roll it starts erases it in the SAME task (`rollFromPosition` → `hideCenter`, opacity 0), so no frame ever shows it
  // (each write below carries the frame it ran in: all four writes, the landing's included, ran in one frame). What the press
  // puts on screen is the map with the drawer shut and the ANNOUNCER's "Content capstone · N moves left" (the landing's
  // `setEvent`, drawn in capitals at the top): so the screen does read CONTENT CAPSTONE, from the announcer, not the centre.
  "capstone-start": { via: "presses", expectText: "Content capstone", run: async (c) => {
    await corridor(c)
    await tap(c, '[data-practice-page] .ng-track-card[data-track="blue"]', "Blue's head")
    // every write to the map's centre and the announcer from here on, in order, with the animation frame it ran in (a log only)
    await c.page.evaluate(() => {
      const w = window as W, a = w.__neural, log: W[] = (w.__capLog = [])
      w.__frame = 0; const tick = () => { w.__frame++; requestAnimationFrame(tick) }; requestAnimationFrame(tick)
      for (const m of ["showCenter", "hideCenter", "setEvent"]) { const f = a[m].bind(a); a[m] = (...x: W[]) => { log.push([m, x[0] ?? null, w.__frame]); return f(...x) } }
    })
    await tap(c, '[data-practice-page] [data-capstone="blue"] button', "Start capstone")
    await expect.poll(() => c.page.evaluate(() => (window as W).__neural._beltTest?.beltId ?? null), { message: "Blue's test starts" }).toBe("blue")
    const read = () => c.page.evaluate(() => {
      const a = (window as W).__neural, box = a.evCenterRef.current, ev = a.evRef.current
      return { centre: [a.evcKickerRef.current?.textContent, box ? getComputedStyle(box).opacity : null], ev: [a.evKickerRef.current?.textContent, a.evTextRef.current?.textContent, ev ? getComputedStyle(ev).opacity : null],
        drawer: !!a.deckShown, log: ((window as W).__capLog as W[]).slice(0, 12) }
    })
    const first = await read()
    console.log(`[screens] ${c.row.id} ${c.size}: after the press ${JSON.stringify(first)}`)
    const L = first.log as W[], sh = L.findIndex((e) => e[0] === "showCenter" && e[1] === "CONTENT CAPSTONE"), hi = L.findIndex((e, i) => i > sh && e[0] === "hideCenter")
    expect(sh >= 0 && hi > sh && L[hi][2] === L[sh][2], "premise: the centre's headline was written and erased in one frame").toBe(true)
    await expect.poll(async () => { const r = await read(); return r.ev[0] === "Content capstone" && Number(r.ev[2]) > 0.9 && !r.drawer },
      { timeout: 10_000, message: "the drawer shut, the announcer says Content capstone" }).toBe(true)
  } },
  "rewards-shelf": { via: "presses", marker: "details[data-rewards-shelf][open]", run: async (c) => {
    await corridor(c)
    await tap(c, "[data-practice-page] [data-rewards-shelf] > summary", "the rewards shelf")
    await expect.poll(() => c.page.locator("[data-practice-page] [data-rewards-shelf]").evaluate((d: HTMLDetailsElement) => d.open)).toBe(true)
    await c.page.locator("[data-practice-page] [data-rewards-shelf]").scrollIntoViewIfNeeded()
  } },
  // NO PRESS REACHES IT: openLessonStudy's only caller (challengeAction, challenge-ui.src.js:293) sits in the corridor, which is
  // drawn only inside Master the game, so `_session.practice` is always set and it takes the _practiceLesson branch
  "lesson-study-unit-session": { via: "internal", run: async (c) => {
    await boot(c, "/", {}, "classic")
    await ready(c)
    await openDrawer(c)
    await c.page.evaluate(() => {
      const a = (window as W).__neural, belt = a.curriculum.belts[0], unit = belt.units[0]
      a.openLessonStudy(unit.lessons.filter((l: W) => a._lessonLive(l))[0], unit, belt)
    })
    await c.j.advance(600); await c.j.decksSettled()
    await c.page.waitForFunction(() => (((window as W).__neural || {}).deck || []).length > 0, null, { timeout: 20_000 })
    await expect(c.page.locator(".ng-drill [data-reveal]")).toBeVisible({ timeout: 20_000 })
  } },

  // ── the drawer's Master the game row and its belt row (belt-row.spec.ts) ──
  "drawer-practice-row": { via: "presses", run: async (c) => {
    await boot(c, "/")
    await ready(c)
    await openDrawer(c)
    await c.page.locator(MASTER_ROW).scrollIntoViewIfNeeded()
  } },
  // both live files held after the boot, as the journey holds them: the row waits for its check
  "belt-row-wait": { via: "fault", run: async (c) => {
    await ratingBoot(c)
    await c.page.route(/\/flashcards\/live-\d+\.json(\?.*)?$/, () => { /* held: never answered */ })
    await beltRow(c, "wait")
  } },
  "belt-row-none": { via: "presses", run: async (c) => {
    await boot(c, "/")
    await expect.poll(() => c.page.evaluate(() => !!((window as W).__neural.belts && (window as W).__neural.belts.lvl)), { timeout: 60_000 }).toBe(true)
    await beltRow(c, "none")
  } },
  "belt-row-ok": { via: "presses", run: async (c) => { await ratingBoot(c); await beltRow(c, "ok") } },
  "belt-row-dip": { via: "presses", run: async (c) => { await ratingBoot(c, true); await beltRow(c, "ok") } },

  // ── the flash browser ──
  "flash-browser-mastered": { via: "presses", marker: ".ng-modal", expectText: "Mastered", run: async (c) => {
    await boot(c, "/", { initialState: { v: 2, prep: { "Mount|Bottom": 3, "Upa Escape|Attacker": 3, "Trap and Roll from Mount|Attacker": 3 },
      rec: { "Mount|Bottom": 3, "Upa Escape|Attacker": 3, "Trap and Roll from Mount|Attacker": 3 }, stage: {}, units: {}, belts: { won: {} }, days: {}, settings: {} } })
    await ready(c)
    await mastered(c)
  } },
  // NO PRESS REACHES IT: the "due" bucket's only door was openDueSession (app.src.jsx), which had 0 callers and left in v1.401.0
  // as dead code; for a guest with nothing due it called openFlashBrowser("due", "Due Today"), which is called here
  "flash-browser-due": { via: "internal", marker: ".ng-modal", expectText: "Nothing due right now", run: async (c) => {
    await boot(c, "/")
    await ready(c)
    if (await c.page.evaluate(() => (window as W).__neural.dueCount())) unreachable("the fresh guest owes cards, so the due bucket's door would open a session, not the browser")
    await c.page.evaluate(() => (window as W).__neural.openFlashBrowser("due", "Due Today"))
    await c.j.advance(300)
  } },
  // NO PRESS REACHES IT: no caller passes the "explored" bucket to openFlashBrowser (0 of its 2 callers); the label is the
  // recipe's own, since none exists in the code
  "flash-browser-explored": { via: "internal", marker: ".ng-modal", expectText: "Explored", run: async (c) => {
    await boot(c, "/")
    await ready(c)
    await c.page.evaluate(() => (window as W).__neural.openFlashBrowser("explored", "Explored"))
    await c.j.advance(300)
  } },

  // ── the game plan (practice-page.spec.ts P1-F, gameplan-learning-loop.spec.ts, gameplan-study-live.spec.ts) ──
  "gameplan-loading": { via: "fault", run: async (c) => {
    await boot(c, "/", { payloads: { "app/gameplan.js": { never: true } } })
    await openMaster(c)
    await masterTap(c, "[data-practice-details] > summary", "Session details & queue")
    await c.page.locator("[data-gameplan-loading]").scrollIntoViewIfNeeded()
  } },
  "gameplan-summary": { via: "presses", run: async (c) => {
    await detailsOpen(c)
    // "Why these decks?" is the summary's OWN details (a child); the study panel inside it has a second one ("Study comparison
    // coverage"), which is why the first cut's descendant count read 2
    await expect(c.page.locator("[data-gameplan-summary] > details"), "the plan is in: Why these decks?").toHaveCount(1, { timeout: 20_000 })
    await c.page.locator("[data-gameplan-summary]").scrollIntoViewIfNeeded()
  } },
  "gameplan-study-panel": { via: "presses", run: async (c) => {
    await detailsOpen(c)
    await tap(c, "[data-gameplan-refresh], [data-gameplan-load]", "Refresh plan")
    await expect(c.page.locator("[data-game-study-controls]")).toHaveCount(1, { timeout: 30_000 })
    await c.page.locator("[data-gameplan-study]").scrollIntoViewIfNeeded()
  } },
  "gameplan-compare-controls": { via: "presses", run: async (c) => {
    await detailsOpen(c)
    await tap(c, "[data-gameplan-refresh], [data-gameplan-load]", "Refresh plan")
    await expect(c.page.locator("[data-game-study-controls]")).toHaveCount(1, { timeout: 30_000 })
    await c.page.locator("section[data-game-study-controls]").scrollIntoViewIfNeeded()
  } },
}
