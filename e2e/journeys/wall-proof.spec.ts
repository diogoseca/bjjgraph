import { expect, test, type Page, type Route } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * WALL2, part 2 (v1.410.0): THE APP TELLS THE EDGE WHO IS READING. neural/src/meter.src.js says what is sent and why; the edge
 * (site/allowance-edge.mjs) judges, and its own units pin the claims' bound. Claims, all with both holds as named in each test:
 * 1. With the hold off nothing new is sent, read or written: no header on any page fetch, the device key never read nor written.
 *    Control in the same session: once the edge holds, the app learns so from its first answer (that fetch is sent as before) and
 *    from then on tells the edge the device's count and a landing's claim; the pages shown whole are recorded on the device.
 * 2. A spent connection: a landing's claim opens it whole (the held answer to the fetch sent before the app knew is asked again,
 *    once, with the claim); past the connection's free list a claim is judged as if none was made, and the edge's wall shows,
 *    reported with surface "page"; a chosen new page carries the device's count and no claim, and is held. Only the pages shown
 *    whole are recorded; a held one is not.
 * 3. A held navigation is asked again once with what a navigation cannot carry (the device's claim), and the reader shows that
 *    answer; with nothing to add (a new page, signed out), there is no second ask and the edge's wall stands. A held page is
 *    never kept but this one: the navigation's own record stays as it came until an ask that can change it.
 * 4. Signed in, the session's token goes with the fetch and the account's verdict is the page's (scope account, its numbers on
 *    the wall and in the event). The device's count goes only while signed out: signed in, never, token or not. A session
 *    that does not answer in time: the page is asked for without one.
 * 5. The app's own meter (the hold off) never walls an unlimited account: allowance_status() answers, asked ONCE per page load
 *    per account whatever its outcome, under one bound for the whole ask; a limit walls (control); an answer that fails, or
 *    none in time, falls open (whole) and is said once.
 * 6. An embedded video is never charged for: on a page the edge held, the film is mounted, shown, pressable, and the reader's
 *    Video row is there; the same page whole is the control.
 * 7. Signed in with a session slower than the bound, an account under its limit and an unlimited one are never walled: the page
 *    held without the token is asked again ONCE when the token comes, and shown whole; so is a held navigation on a spent
 *    connection. Their pages never use up the device's own allowance (its free list, not its opened one: claim 12).
 * 8. A signed-in reader's wall is reported only on a verdict its token was part of, or once the session answers that there is
 *    none. A session that NEVER answers: the held page stays and nothing is reported for that open.
 * 9. One verdict per open, its own page's: with the device at its limit and the connection under its own, a hub arrival and a
 *    role arrival read the same answer for both fetches (the second never carries the device's count), and a whole submission
 *    role page shows its hub's safety section. A hub not served whole fails the open, as a hub that fails to load does: the
 *    page is not shown, and Retry is offered.
 * 10. The proof goes only with a page the meter judges: a Principle carries no header, token included. The reader opens only an
 *    address that resolves to its own origin, with the holds off too: any other is an ordinary link.
 * 11. A page in the device's free list is claimed free when chosen; a mastered page in its opened list adds nothing to the count
 *    the edge is told.
 * 12. While the device believes it is signed in, its count is neither sent nor grown, whatever judged the page: a page shown
 *    whole goes to its free list, never its opened one. The first page before the app knows the edge holds, with no proof made
 *    for it or its hub (the session's word then decides); a late session on a
 *    page the connection serves whole, which is not asked again when the session answers (no second ask, no charge, the same
 *    page on screen, not rebuilt). Signed out, a page is stored and counted as before (claims 1 and 2).
 * 13. The same when the connection serves the page whole because the database turns the token away, or because the edge has no
 *    database settings.
 * 14. The account's question has ONE bound over the whole ask: a session and a database that each answer in about a second fall
 *    open at the bound, timed from the ask itself, never at their sum.
 * 15. What the device believed WHEN IT ASKED decides where the page is recorded, not what it believes when the answer comes:
 *    signed in between the ask and the record, the page was asked signed out, is counted once and lands in the opened list, and
 *    nothing goes with a token for it; signed out between them, the page goes to the free list and nothing grows.
 * HARNESS: the edge runs in this process on every article request (the real module over a fake store, tests/_fake_d1.mjs), so
 * what it sees is what the browser sent; `on.config` takes its database settings away, and a database answer may carry its own
 * status. Every call for the session and every ready mark are timed on the page's clock. The DSL aborts every remote request: the session is a stub of the façade's two calls
 * the reader makes, and the database is a route. The harness serves `{}` for content chunks, so claim 6 serves the real ones.
 * The day is the app's seam and the edge's clock, 15 Dec 2026. A session "late" answers after 2.5 s (NG_EDGE_MS is 1.5 s). Pages open through the app's own entry (`_readArticle`): with no
 * intent, as a landing opens; with intent, as a search hit opens. The boot page is a Principle, which starts no roll, so no
 * landing of the app's own makes a fetch of its own. Mutants: the foot.
 */

type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const KEY = "bjj_meter"
const DAY = Date.UTC(2026, 11, 15) / 864e5, MONTH = "2026-12", NOW = new Date("2026-12-15T12:00:00Z")
const IP = "203.0.113.7", OTHER = "198.51.100.9"
const ARTICLE = /^\/(Positions|Transitions|Submissions)\//
const QUIET = "/Principles/Base"
const L1 = "/Positions/Side-Control/Top", L2 = "/Positions/Closed-Guard/Bottom", L3 = "/Positions/Half-Guard/Bottom", L4 = "/Positions/Turtle/Top"
const C1 = "/Transitions/Hip-Bump-Sweep/Attacker", C2 = "/Transitions/Armbar-Defense/Attacker"
const NAV = "/Positions/Mount/Top", NEW = "/Positions/Back-Control/Top"
const siteOf = (p: string) => p.replace(/\/(Top|Bottom|Attacker|Defender)$/, "")
const SPENT = JSON.stringify({ m: MONTH, p: Array.from({ length: 30 }, (_, i) => "/Positions/Seed-" + i) })

const stored = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), KEY)
const seed = (page: Page, v: string) => page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [KEY, v])
const stat = (page: Page) => page.evaluate(() => ({ decided: 0, walled: 0, faults: 0, recorded: 0, proved: 0, asked: 0, unlimited: 0, ...((window as W).__neural?._meterStat || {}) }))
const walls = (page: Page) => page.evaluate(() => [...((window as W).posthog || [])]
  .filter((c: any) => c[0] === "capture" && c[1] === "neural_wall_shown").map((c: any) => c[2]))
const heldInReader = (page: Page) => page.evaluate(() => !!document.querySelector("[data-reader] [data-allowance-wall]"))
const appWall = (page: Page) => page.evaluate(() => !!document.querySelector("[data-meter-wall]"))
const state = (verdict: string) => /state=(\w+)/.exec(verdict)?.[1] ?? null

test.beforeEach(async ({ page }) => {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  // the PostHog queue as the spy (wall-events.spec.ts says why), and every read of the device's key, counted from the first script
  await page.addInitScript((k) => {
    const queue: any = (window as any).posthog = []
    queue.capture = (...args: any[]) => queue.push(["capture", ...args])
    const get = Storage.prototype.getItem
    ;(window as W).__keyReads = 0
    Storage.prototype.getItem = function (key: string) { if (key === k) (window as W).__keyReads++; return get.call(this, key) }
  }, KEY)
  // every load the reader finishes (its ready mark leaving "false"), so a page opened again is waited for too: the reader's own
  // serial is renamed by the build (READER_ONLY_PROPS, neural/build/build.mjs) and cannot be read here
  await page.addInitScript(() => {
    const w = window as W; w.__readerDone = 0
    new MutationObserver((ms) => { for (const m of ms) if (m.oldValue === "false") { w.__readerDone++; w.__readerDoneAt = performance.now() } })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ["data-reader-ready"], attributeOldValue: true })
  })
})

type Seen = { path: string; nav: boolean; device: string | null; free: string | null; auth: string | null; verdict: string }
/** The edge on every article request: `on.hold` is the hold, `on.config` its database settings, `spent` spends the connection's
 *  allowance first (`visitor` pages, the network factor 1), `free` is METER_FREE_FACTOR, `account` answers the database's
 *  open_page for a token (a Response answers with its own status). Every request is kept in `seen` with what the browser sent.
 *  Installed after the harness's own routes (wall-events.spec.ts says why). */
async function edge(page: Page, { spent = true, visitor = "1", free = "10", account, elsewhere }: { spent?: boolean; visitor?: string; free?: string; account?: (token: string, path: string) => object; elsewhere?: string } = {}) {
  const { makeAllowance, countNetwork, networkOf } = await import(resolve(__dirname, "../../site/allowance-edge.mjs"))
  const { fakeD1 } = await import(resolve(__dirname, "../../tests/_fake_d1.mjs"))
  const db = fakeD1(), seen: Seen[] = [], on = { hold: true, config: true }
  if (spent) for (let i = 0; i < Number(visitor); i++) await countNetwork(db, NOW, networkOf(IP), "/Positions/Seed-" + i, Number(visitor))
  // `elsewhere`: this one path is judged as if from another connection, its allowance spent (so it is held)
  if (elsewhere) for (let i = 0; i < Number(visitor); i++) await countNetwork(db, NOW, networkOf(OTHER), "/Positions/Seed-" + i, Number(visitor))
  const database = async (url: string, init: any) => {
    if (!account || !String(url).endsWith("/rest/v1/rpc/open_page")) throw new Error("the journey's edge makes no other subrequest")
    const token = String(init.headers.authorization).replace(/^Bearer /, ""), v = account(token, JSON.parse(init.body).page)
    return v instanceof Response ? v : new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } })
  }
  const mw = makeAllowance({ fetch: database, now: () => NOW })
  await page.route((url) => ARTICLE.test(url.pathname), async (route: Route) => {
    const req = route.request(), url = new URL(req.url()), sent = req.headers(), nav = req.isNavigationRequest()
    const where = elsewhere && decodeURIComponent(url.pathname).replace(/\.html$/, "") === elsewhere ? OTHER : IP
    const headers: Record<string, string> = { "user-agent": "Mozilla/5.0 (journey)", "CF-Connecting-IP": where, "sec-fetch-mode": nav ? "navigate" : "cors" }
    for (const h of ["x-bjj-device", "x-bjj-free", "authorization"]) if (sent[h]) headers[h] = sent[h]
    const res: Response = await mw({
      request: new Request("https://bjjgraph.org" + url.pathname + url.search, { method: req.method(), headers }),
      env: on.hold ? { METER_HOLD: "on", METER_DB: db, METER_VISITOR_LIMIT: visitor, METER_NET_FACTOR: "1", METER_FREE_FACTOR: free, ...(on.config && { SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon" }) } : {},
      next: async () => {
        const r = await route.fetch(), h = r.headers()
        for (const k of ["content-encoding", "content-length", "transfer-encoding"]) delete h[k]
        return new Response(await r.body(), { status: r.status(), headers: h })
      },
      waitUntil: () => {},
    })
    seen.push({ path: decodeURIComponent(url.pathname).replace(/\.html$/, ""), nav, device: sent["x-bjj-device"] ?? null, free: sent["x-bjj-free"] ?? null, auth: sent["authorization"] ?? null, verdict: res.headers.get("x-bjj-allowance") || "" })
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) })
  })
  return { on, seen, of: (p: string) => seen.filter((s) => s.path === p) }
}
/** Open `path` through the app's own entry and wait for it rendered: `chosen` as a search hit opens it, else as a landing does. */
async function open(page: Page, j: ReturnType<typeof journey>, path: string, chosen = false) {
  const before = await page.evaluate(([p, c]) => { const w = window as W, n = w.__readerDone; w.__neural._readArticle(p, c, c, c ? "search" : undefined); return n }, [path, chosen] as const)
  await expect.poll(async () => { await j.advance(50); return page.evaluate((n) => { const w = window as W, r = w.__neural._reader; return r && w.__readerDone > n && r.root.dataset.readerReady === "true" ? r.path : null }, before) },
    { timeout: 30_000, message: `${path} renders` }).toBe(path)
  await j.readerLayoutSettled()
}
/** Master the Attacker half of a technique through the app's own seam for a stage change, as reading-meter.spec.ts does. */
const masterTechnique = (page: Page, path: string) => page.evaluate(async (path) => {
  const a = (window as W).__neural, node = a.nodes[a._nodeAndRoleForPath(path).idx], key = node.t + "|Attacker"
  await a.hydrateDeck(key)
  a.stage[key] = a.stage[key] || {}
  for (const c of a._cardsOf(a.flashcards.decks[key])) a.stage[key][a.cardKey(c)] = 3
  a._bumpStageVer(); a._saveProgress()
  return a._answered(node) as boolean
}, path)
/** A signed-in reader: the façade's two calls the reader makes, the rest of it as it was. `id` null never answers; `late` ms
 *  later it answers (`id` "" with no session at all). `boot`: installed before the app's first script, for a navigation. */
const LATE = 2500
const session = ([id, late]: readonly [string | null, number]) => {
  // every ask is timed (`__sessionAt`, the page's clock), so a bound is measured from the ask itself, not from the harness's polls
  const w = window as any, stub = { isAuthenticated: () => true, getSession: () => ((w.__sessionAt ||= []).push(performance.now()), id == null ? new Promise(() => {})
    : new Promise((r) => setTimeout(r, late, id ? { user: { id }, accessToken: "tok-" + id } : null))) }
  // one object per façade the page installs: the app compares `_auth()` results by identity
  let made = { ...(w.__bjjAuth || {}), ...stub }
  Object.defineProperty(w, "__bjjAuth", { configurable: true, get: () => made, set: (v) => { made = { ...(v || {}), ...stub } } })
}
const signIn = (page: Page, id: string | null, late = 0) => page.evaluate(session, [id, late] as const)
/** Signed out from here: the façade says so, and has no session. */
const signOut = (page: Page) => page.evaluate(() => {
  const w = window as any, stub = { isAuthenticated: () => false, getSession: () => Promise.resolve(null) }
  let made = { ...(w.__bjjAuth || {}), ...stub }
  Object.defineProperty(w, "__bjjAuth", { configurable: true, get: () => made, set: (v) => { made = { ...(v || {}), ...stub } } })
})
/** Holds `path`'s next request after the app has sent it (its proof made) until `release()`; the edge then judges it as sent. */
async function holdNext(page: Page, path: string) {
  let release!: () => void, asked!: () => void
  const gate = new Promise<void>((r) => { release = r }), sent = new Promise<void>((r) => { asked = r })
  let once = false
  await page.route((url) => !once && decodeURIComponent(url.pathname).replace(/\.html$/, "") === path, async (route: Route) => {
    once = true; asked(); await gate; await route.fallback()
  })
  return { sent, release }
}
const signInAtBoot = (page: Page, id: string | null, late = 0) => page.addInitScript(session, [id, late] as const)

test("with the hold off nothing new is sent, read or written; once the edge holds, the app learns so from its first answer and tells it", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const e = await edge(page, { spent: false, visitor: "30" })
  e.on.hold = false
  await open(page, j, L1)
  await open(page, j, C1, true)
  const fetched = e.seen.filter((s) => !s.nav)
  expect(fetched.map((s) => s.path), "the reader fetched both pages and their hubs").toEqual(expect.arrayContaining([L1, siteOf(L1), C1, siteOf(C1)]))
  expect(fetched.filter((s) => s.device || s.free || s.auth), "no header the app adds, on any fetch").toEqual([])
  expect(fetched.filter((s) => s.verdict), "the edge said nothing (premise)").toEqual([])
  expect(await page.evaluate(() => (window as W).__keyReads), "the device's key is never read").toBe(0)
  expect(await stored(page), "nor written").toBeNull()
  expect(await stat(page), "nothing proved, asked, recorded or decided").toMatchObject({ proved: 0, asked: 0, recorded: 0, decided: 0 })

  // CONTROL, the same session: the hold on
  e.on.hold = true
  await open(page, j, L2)
  expect(e.of(L2).map((s) => [s.device, s.free, state(s.verdict)]), "the first fetch is sent as before: the app does not know yet").toEqual([[null, null, "open"]])
  await open(page, j, L3)
  expect(e.of(L3).map((s) => [s.device, s.free, s.auth, state(s.verdict)]), "from then on: the device's count and the landing's claim").toEqual([["used=0", "landing", null, "free"]])
  await open(page, j, C2, true)
  expect(e.of(C2).map((s) => [s.device, s.free, state(s.verdict)]), "a chosen new page: the device's count, no claim").toEqual([["used=0", null, "open"]])
  const MASTERED = "/Transitions/100-percent-Sweep"
  expect(await masterTechnique(page, MASTERED), "premise: its questions are answered").toBe(true)
  await open(page, j, MASTERED, true)
  expect(e.of(MASTERED).map((s) => [s.device, s.free, state(s.verdict)]), "a page whose questions are answered claims so, chosen or not").toEqual([["used=1", "answered", "free"]])
  expect(await stored(page), "the pages shown whole are recorded: the landings free, the chosen page opened").toEqual({ m: MONTH, p: [siteOf(C2)], f: [siteOf(L2), siteOf(L3)] })
  expect(await stat(page), "a mastered page is not recorded: it counts for nothing").toMatchObject({ recorded: 3, decided: 0 })
  expect(await heldInReader(page) || await appWall(page), "no wall anywhere").toBe(false)
})

test("a spent connection: a landing's claim opens it whole; past the free list a claim is judged as if none was made and the edge's wall shows; a chosen new page is held", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const e = await edge(page, { free: "3" })   // one page a connection, spent; its free list takes 1 × 3 pages
  await open(page, j, L1)
  expect(e.of(L1).map((s) => [s.free, state(s.verdict)]), "sent before the app knew, the fetch is held; asked again once with the landing's claim, it is free").toEqual([[null, "over"], ["landing", "free"]])
  expect(e.of(siteOf(L1)).map((s) => [s.free, state(s.verdict)]), "its hub, with the same claim").toEqual([["landing", "free"]])
  expect(await heldInReader(page), "the reader shows the free answer").toBe(false)
  expect((await stat(page)).asked, "one second ask").toBe(1)
  await open(page, j, L2)
  await open(page, j, L3)
  expect([L2, L3].map((p) => e.of(p).map((s) => [s.free, state(s.verdict)])), "two more landings fill the list").toEqual([[["landing", "free"]], [["landing", "free"]]])
  await open(page, j, L4)
  expect(e.of(L4).map((s) => [s.free, state(s.verdict)]), "the list is full: the claim is judged as if none was made, and the spent connection holds it").toEqual([["landing", "over"]])
  await expect(page.locator("[data-reader] [data-allowance-wall]").first(), "the edge's wall in the reader").toBeVisible()
  // a held page is never kept: opened again, the edge is asked again
  await open(page, j, L2)
  await open(page, j, L4)
  expect(e.of(L4).map((s) => [s.free, state(s.verdict)]), "asked again, and held again").toEqual([["landing", "over"], ["landing", "over"]])
  expect(e.of(L2).length, "a page shown whole is kept for the session: not asked again").toBe(1)
  await open(page, j, C1, true)
  expect(e.of(C1).map((s) => [s.device, s.free, state(s.verdict)]), "a chosen new page: the device's count, no claim; held").toEqual([["used=0", null, "over"]])
  await expect(page.locator("[data-reader] [data-allowance-wall]").first()).toBeVisible()
  expect((await walls(page)).map((w: any) => [w.surface, w.limit]), "each held open reported once, as the edge's").toEqual([["page", 1], ["page", 1], ["page", 1]])
  expect(await stored(page), "only the pages shown whole are recorded").toEqual({ m: MONTH, p: [], f: [siteOf(L1), siteOf(L2), siteOf(L3)] })
  expect(await stat(page)).toMatchObject({ asked: 1, recorded: 3, decided: 0, walled: 0 })
})

test("a held navigation is asked again once with what it could not carry; with nothing to add, its verdict stands", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, JSON.stringify({ m: MONTH, p: [siteOf(NAV)], f: [] }))   // this device opened the place this month
  const e = await edge(page)
  await j.boot(NAV, { preserveStorage: true })
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(e.of(NAV).map((s) => [s.nav, s.free, state(s.verdict)]), "the navigation is held; asked again with the device's claim, it is free").toEqual([[true, null, "over"], [false, "opened", "free"]])
  expect(await heldInReader(page), "the reader shows that answer").toBe(false)
  expect((await stat(page)).asked).toBe(1)
  // CONTROL: a page this device never opened, signed out: nothing a navigation lacked, so no second ask, and the wall stands
  await j.boot(NEW, { preserveStorage: true })
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(e.of(NEW).map((s) => [s.nav, s.free, state(s.verdict)]), "the navigation alone").toEqual([[true, null, "over"]])
  await expect(page.locator("[data-reader] [data-allowance-wall]").first(), "the edge's wall stands").toBeVisible()
  // opened again on purpose, straight away: a held page is never "on screen whole", so it claims nothing and its answer stands
  await open(page, j, NEW, true)
  expect(e.of(NEW).length, "no second ask").toBe(1)
  await expect(page.locator("[data-reader] [data-allowance-wall]").first()).toBeVisible()
  expect((await stat(page)).asked).toBe(0)
})

test("one judge: a page the edge serves whole is not walled by the app's own meter; signed in, the token goes with the fetch and the account decides", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, SPENT)   // the device's own month is spent, and its meter is on for the visit
  const asked: string[] = []
  const e = await edge(page, { spent: false, visitor: "30", account: (token, p) => { asked.push(token + " " + p); return { state: "over", used: 100, limit: 100 } } })
  await j.boot(NAV + "?meter=on", { preserveStorage: true })   // a chosen new page, served whole by the edge (its connection is fresh)
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(await appWall(page) || await heldInReader(page), "the edge's verdict is the page's: no wall of the app's own").toBe(false)
  expect(await stat(page), "the meter recorded it and decided nothing").toMatchObject({ decided: 0, walled: 0, recorded: 1 })
  expect((await stored(page)).p, "recorded as opened").toContain(siteOf(NAV))
  await signIn(page, "u-1")
  await open(page, j, C1, true)
  expect(e.of(C1).map((s) => [s.auth, s.device]), "the token, and signed in never the device's count").toEqual([["Bearer tok-u-1", null]])
  expect(e.of(C1).map((s) => /scope=(\w+)/.exec(s.verdict)?.[1] + " " + state(s.verdict)), "the account's verdict").toEqual(["account over"])
  expect(asked, "the database was asked with the session's token").toContain("tok-u-1 " + C1)
  await expect(page.locator("[data-reader] [data-allowance-wall][data-allowance-limit='100']").first(), "the account's wall, its numbers on it").toBeVisible()
  expect((await walls(page)).map((w: any) => [w.surface, w.signed_in, w.used, w.limit]), "reported as the edge's, signed in").toEqual([["page", true, 100, 100]])
  // a session that never answers: the page is asked for without one, after the bound, and still without the device's count
  await signIn(page, null)
  await open(page, j, C2, true)
  expect(e.of(C2).map((s) => [s.auth, s.device, state(s.verdict)]), "no token, no device's count: the connection's verdict").toEqual([[null, null, "open"]])
  expect(await appWall(page) || await heldInReader(page), "whole, and never the app's own wall").toBe(false)
})

test("the app's own meter never walls an unlimited account: asked once per page load per account; a limit walls; a failed answer falls open, said once", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, SPENT)
  await j.boot(QUIET + "?meter=on", { preserveStorage: true })
  const answers: Record<string, { status: number; body: unknown }> = {
    "tok-u-free": { status: 200, body: { used: 3, limit: null, renews: "2027-01-01" } },
    "tok-u-paid": { status: 200, body: { used: 3, limit: 100, renews: "2027-01-01" } },
    "tok-u-gone": { status: 404, body: { message: "Could not find the function public.allowance_status" } },
  }
  const calls: string[] = []
  await page.route("**/rest/v1/rpc/allowance_status", (r) => {
    const token = String(r.request().headers()["authorization"]).replace(/^Bearer /, ""), a = answers[token]
    calls.push(token)
    return r.fulfill({ status: a.status, contentType: "application/json", body: JSON.stringify(a.body) })
  })
  await page.evaluate(() => { const w = window as W; w.__SUPABASE_URL = "https://db.test"; w.__SUPABASE_ANON_KEY = "anon" })
  const warnings: string[] = []
  page.on("console", (m) => { if (m.type() === "warning" && /^\[meter\]/.test(m.text())) warnings.push(m.text()) })

  await signIn(page, "u-free")
  await open(page, j, C1, true)
  expect(await appWall(page), "an unlimited account: whole past the allowance").toBe(false)
  await open(page, j, L1, true)
  expect(await appWall(page), "and again").toBe(false)
  expect(calls, "asked once for the account").toEqual(["tok-u-free"])
  expect(await stat(page)).toMatchObject({ walled: 2, unlimited: 2, faults: 0 })
  // CONTROL: an account with a limit is walled, as any reader past the allowance
  await signIn(page, "u-paid")
  await open(page, j, L2, true)
  expect(await appWall(page), "an account with a limit: walled").toBe(true)
  expect(calls).toEqual(["tok-u-free", "tok-u-paid"])
  // no such function (production has none yet): whole, and said once
  await signIn(page, "u-gone")
  await open(page, j, L3, true)
  expect(await appWall(page), "a failed answer falls open").toBe(false)
  await open(page, j, L4, true)
  expect(await appWall(page)).toBe(false)
  expect(await stat(page)).toMatchObject({ unlimited: 4, faults: 2 })
  expect(calls, "a failed answer is asked for once in the page load, not on every wall").toEqual(["tok-u-free", "tok-u-paid", "tok-u-gone"])
  expect(warnings.length, "said once").toBe(1)
  expect(warnings[0]).toContain("(account)")
  // ONE bound over the whole ask: a session that never answers, and a database that never answers, each fall open in time
  await page.route("**/rest/v1/rpc/allowance_status", (r) => {
    if (/tok-u-mute/.test(String(r.request().headers()["authorization"]))) { calls.push("tok-u-mute"); return new Promise(() => {}) }
    return r.fallback()
  })
  for (const [who, path] of [[null, C2], ["u-mute", "/Positions/Mount/Top"]] as const) {
    await signIn(page, who)
    const t0 = Date.now()
    await open(page, j, path, true)
    expect(await appWall(page), `${who ?? "no session"}: whole`).toBe(false)
    expect(Date.now() - t0, `${who ?? "no session"}: within the one bound (and the harness's own time)`).toBeLessThan(6_000)
  }
  expect(await stat(page)).toMatchObject({ unlimited: 6, faults: 4 })
  expect(calls.filter((c) => c === "tok-u-mute"), "asked once").toHaveLength(1)
})

test("an embedded video is never charged for: on a page the edge held, the film plays and the reader's Video row is there", async ({ page }) => {
  const chunks = (p: Page) => p.route("**/static/neural/content/*.json", (r) => r.continue())
  const film = () => page.evaluate(() => {
    const f = (window as W).__neural._landFilmEl as HTMLElement | null, a = (window as W).__neural
    const row = a._readerTocEl?.querySelector("[data-toc-type=videos]")
    if (!f) return { mounted: false, row: !!row }
    const play = f.querySelector(".ngPlay") as HTMLElement | null
    let pressable = false
    if (play) { play.scrollIntoView({ block: "center" }); const q = play.getBoundingClientRect(), at = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); pressable = !!at && (play.contains(at) || !!at.closest("[data-land-film]")) }
    const r = f.getBoundingClientRect()
    return { mounted: f.isConnected, shown: !f.hidden && getComputedStyle(f).display !== "none" && r.width > 200 && r.height > 100, pressable, row: !!row,
      clips: [...f.querySelectorAll("img")].map((i) => /vi\/([^/]+)\//.exec((i as HTMLImageElement).src)?.[1]).filter(Boolean) }
  })
  const settle = async (j: ReturnType<typeof journey>) => {
    await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
    await j.readerLayoutSettled()
    await expect.poll(async () => { await j.advance(200); return (await film()).mounted }, { timeout: 15_000, message: "the film mounts" }).toBe(true)
  }
  const j = journey(page)
  let e: Awaited<ReturnType<typeof edge>> | null = null
  await j.boot(NEW, { beforeNavigate: async (p) => { await chunks(p); e = await edge(p) } })
  await settle(j)
  await expect(page.locator("[data-reader] [data-allowance-wall]").first(), "premise: the edge held the page").toBeVisible()
  const held = await film()
  // CONTROL: the same page served whole
  e!.on.hold = false
  await j.boot(NEW, { preserveStorage: true, beforeNavigate: chunks })
  await settle(j)
  expect(await heldInReader(page), "premise: whole").toBe(false)
  const whole = await film()
  expect(whole.clips.length, "premise: the page has its film").toBeGreaterThan(0)
  expect(held, "held, the film is there, shown and pressable, its clips the whole page's, and the reader's Video row is there").toEqual({ ...whole, mounted: true, shown: true, pressable: true, row: true })
})

const verdictOf = (s: Seen) => [s.auth, s.device, s.free, state(s.verdict)]
const shownWhole = (page: Page, j: ReturnType<typeof journey>, message: string) => expect.poll(async () => { await j.advance(100); return page.evaluate(() => {
  const r = (window as W).__neural._reader
  return !!r && r.root.dataset.readerReady === "true" && !document.querySelector("[data-reader] [data-allowance-wall]") && !!document.querySelector("[data-reader] .ng-section-card")
}) }, { timeout: 15_000, message }).toBe(true)

test("signed in with a late session, an account under its limit and an unlimited one are never walled: asked again once with the token, whole; the account's pages never use up the device's", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, SPENT)   // the device's own allowance spent: it must never be what holds a signed-in reader
  const e = await edge(page, { account: (token) => ({ state: "open", used: 3, limit: token === "tok-u-premium" ? null : 100 }) })   // the connection spent
  await open(page, j, L1)   // the app learns the edge holds (signed out, a landing's claim)
  for (const [who, path] of [["u-limited", C1], ["u-premium", C2]] as const) {
    await signIn(page, who, LATE)
    await open(page, j, path, true)
    expect(e.of(path).map(verdictOf), `${who}: no token in time, no device's count: the spent connection holds it`).toEqual([[null, null, null, "over"]])
    await shownWhole(page, j, `${who}: asked again with the late token, and shown whole`)
    expect(e.of(path).map(verdictOf), `${who}: ONE more ask, with the token`).toEqual([[null, null, null, "over"], ["Bearer tok-" + who, null, null, "open"]])
    expect(e.of(siteOf(path)).map(verdictOf), `${who}: its hub only once the page is whole, with the token`).toEqual([["Bearer tok-" + who, null, null, "open"]])
  }
  expect(await walls(page), "never reported: no verdict the token was part of held either page").toEqual([])
  const s = await stored(page)
  expect(s.p, "the device's opened list is untouched by the account's pages").toEqual(JSON.parse(SPENT).p)
  expect(s.f, "they go to its free list").toEqual(expect.arrayContaining([siteOf(C1), siteOf(C2)]))
})

test("signed in with a late session: a held navigation on a spent connection is asked again once with the token and shown whole", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, SPENT)
  const e = await edge(page, { account: () => ({ state: "open", used: 3, limit: 100 }) })
  await signInAtBoot(page, "u-limited", LATE)
  await j.boot(NEW, { preserveStorage: true })
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await shownWhole(page, j, "the held navigation, asked again with the late token, is shown whole")
  expect(e.of(NEW).map((s) => [s.nav, ...verdictOf(s)]), "the navigation held, then ONE ask with the token").toEqual([[true, null, null, null, "over"], [false, "Bearer tok-u-limited", null, null, "open"]])
  expect(await walls(page), "never reported").toEqual([])
})

test("a signed-in reader's wall is reported only on a verdict its token was part of, or once the session answers that there is none", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const e = await edge(page, { account: () => ({ state: "over", used: 100, limit: 100 }) })
  await open(page, j, L1)
  // a session that never answers: held, and nothing reported for that open
  await signIn(page, null)
  await open(page, j, C1, true)
  expect(e.of(C1).map(verdictOf)).toEqual([[null, null, null, "over"]])
  expect(await heldInReader(page), "premise: held").toBe(true)
  await page.waitForTimeout(LATE + 1_000)   // real time: the session's stub runs on the page's own timers, not the app's pump
  expect(await walls(page), "a session that never answers: nothing reported").toEqual([])
  // a late session that answers there is none: reported then, once, signed in as the event's own field says
  await signIn(page, "", LATE)
  await open(page, j, C2, true)
  await expect.poll(async () => { await j.advance(100); return (await walls(page)).length }, { timeout: 10_000, message: "reported once the session answers" }).toBe(1)
  expect(e.of(C2).length, "no second ask: there is no token to add").toBe(1)
  // a token that came in time and was part of a held verdict: reported at once
  await signIn(page, "u-over")
  await open(page, j, L4, true)
  expect(e.of(L4).map(verdictOf)).toEqual([["Bearer tok-u-over", null, null, "over"]])
  expect((await walls(page)).map((w: any) => [w.surface, w.used, w.limit]), "the connection's verdict once the session said none, then the account's").toEqual([["page", 1, 1], ["page", 100, 100]])
})

test("one open, one verdict: a hub arrival and a role arrival read one answer for both fetches; a whole submission role page shows its hub's safety; a hub not served whole fails the open", async ({ page }) => {
  const HUB = "/Positions/Mount", ROLE = "/Submissions/Buggy-Choke/Attacker"
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, SPENT)   // the device at its limit
  let e = await edge(page, { spent: false, visitor: "30" })   // the connection under its own
  await j.boot(HUB, { preserveStorage: true })
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(e.of(HUB).map((s) => [s.nav, ...verdictOf(s)]), "the navigation counts the place").toEqual([[true, null, null, null, "open"]])
  expect(e.of(HUB + "/Top").map(verdictOf), "its guide, the same place: never the device's count, and the connection's verdict").toEqual([[null, null, null, "counted"]])
  expect(await heldInReader(page), "whole").toBe(false)
  await j.boot(ROLE, { preserveStorage: true })
  await expect(page.locator(READY)).toBeVisible({ timeout: 20_000 })
  await j.readerLayoutSettled()
  expect(e.of(ROLE).map((s) => [s.nav, ...verdictOf(s)])).toEqual([[true, null, null, null, "open"]])
  expect(e.of(siteOf(ROLE)).map(verdictOf), "its hub: the connection's verdict").toEqual([[null, null, null, "counted"]])
  expect(await heldInReader(page), "whole").toBe(false)
  expect(await page.evaluate(() => document.querySelectorAll("[data-reader] .ng-section-card[data-section-type=safety]").length), "the hub's safety section on the role page").toBeGreaterThan(0)
  // a hub that comes back held (judged from another, spent connection): the role page is never shown without its safety
  const R2 = "/Submissions/Wrist-Lock/Attacker"
  e = await edge(page, { spent: false, visitor: "30", elsewhere: siteOf(R2) })
  await j.boot(R2, { preserveStorage: true })
  await expect(page.locator("[data-reader] [role=alert]"), "the open fails as a failed hub does").toBeVisible({ timeout: 20_000 })
  expect(e.of(R2).map((s) => state(s.verdict)), "premise: the page itself whole").toEqual(["open"])
  expect(e.of(siteOf(R2)).map((s) => state(s.verdict)), "premise: its hub came back held").toEqual(["over"])
  await expect(page.locator("[data-reader] [data-reader-retry]"), "Retry is offered").toHaveCount(1)
  expect(await page.evaluate(() => (window as W).__neural._reader.root.dataset.readerReady), "the role page is never shown").toBe("false")
})

test("the proof goes only with a page the meter judges; the reader opens only its own origin's addresses, with the holds off too", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const e = await edge(page, { spent: false, visitor: "30" })
  const sent: { path: string; headers: Record<string, string> }[] = []
  page.on("request", (r) => { const u = new URL(r.url()); if (/^\/(Principles|Learning|Systems)\//.test(u.pathname)) sent.push({ path: u.pathname, headers: r.headers() }) })
  await open(page, j, L1)
  await open(page, j, L2)
  expect(e.of(L2)[0].free, "premise: the app knows the edge holds and proves").toBe("landing")
  await signIn(page, "u-1")
  await open(page, j, "/Principles/Alignment", true)
  await open(page, j, "/Learning/BJJ-Guard-Types-Explained", true)
  expect(sent.length, "premise: the reader fetched both").toBeGreaterThan(1)
  expect(sent.filter((x) => x.headers["x-bjj-device"] || x.headers["x-bjj-free"] || x.headers["authorization"]), "no proof on a page the meter never judges").toEqual([])
  // another origin, by a link whose path the browser keeps as `//host/...`, and by the reader's own entry: never fetched
  e.on.hold = false
  const away: string[] = []
  page.on("request", (r) => { if (new URL(r.url()).hostname === "elsewhere.example") away.push(r.url()) })
  await page.evaluate(() => (window as W).__neural._readArticle(location.origin + "//elsewhere.example/Positions/Mount", true, true, "search"))
  await j.advance(1_000)
  expect(await page.evaluate(() => (window as W).__neural._reader.path), "the reader's entry refuses it").not.toContain("elsewhere")
  await page.evaluate(() => {
    const a = document.createElement("a"); a.href = location.origin + "//elsewhere.example/Positions/Mount"; a.textContent = "away"; a.id = "away"
    document.querySelector("[data-reader] article")!.append(a)
  })
  j.allowNavigation(/^http:\/\/localhost:\d+\/\/elsewhere\.example\//, "an address off the site's origin is an ordinary link: the browser follows it")
  const nav = page.waitForURL((u) => u.pathname === "//elsewhere.example/Positions/Mount", { timeout: 10_000 })
  await page.evaluate(() => document.getElementById("away")!.click())
  await nav   // an ordinary link: the browser follows it, on this origin
  expect(away, "nothing was ever asked of the other origin").toEqual([])
})

test("a page in the device's free list is claimed free when chosen; a mastered page in its opened list adds nothing to the count the edge is told", async ({ page }) => {
  const MASTERED = "/Transitions/100-percent-Sweep"
  const j = journey(page)
  await j.boot(QUIET)
  expect(await masterTechnique(page, MASTERED), "premise: its questions are answered").toBe(true)
  const thirty = [...JSON.parse(SPENT).p.slice(0, 29), MASTERED]
  await seed(page, JSON.stringify({ m: MONTH, p: thirty, f: [siteOf(L4)] }))
  const e = await edge(page, { visitor: "30" })   // the connection spent: only a claim or a count under its limit opens a page
  await open(page, j, L1)
  await open(page, j, L4, true)
  expect(e.of(L4).map(verdictOf), "chosen, and in the free list: claimed free").toEqual([[null, "used=29", "landing", "free"]])
  expect(await heldInReader(page)).toBe(false)
  const e2 = await edge(page, { spent: false, visitor: "30" })
  await open(page, j, C1, true)
  expect(e2.of(C1).map(verdictOf), "30 opened, one mastered: the edge is told 29, under its limit").toEqual([[null, "used=29", null, "open"]])
  expect(await heldInReader(page)).toBe(false)
})

// WALL2 round 2 (claims 12 to 14)
const charges = () => { const asked: string[] = []; return { asked, account: (token: string, p: string) => { asked.push(token + " " + p); return { state: "open", used: 3, limit: 100 } } } }
test("signed in, the device's count is neither sent nor grown, whatever judged the page: a first page before the app knows; a late session on a page served whole (no second ask, no charge, the page stays)", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  // C1's hub is in the reader's cache before the edge holds (its other half opened, signed in, the app's own meter off: nothing
  // stored), so C1, the first page the edge judges, makes no proof at all, its hub included: the session's word decides
  await signIn(page, "u-1")
  await open(page, j, C1.replace(/Attacker$/, "Defender"), true)
  expect(await stored(page), "premise: nothing stored before the edge holds").toBe(null)
  const db = charges(), e = await edge(page, { spent: false, visitor: "30", account: db.account })
  await open(page, j, C1, true)   // the app does not know yet that the edge holds: sent as before, with nothing added
  expect(e.of(C1).map(verdictOf), "the first fetch: nothing added, the connection's verdict").toEqual([[null, null, null, "open"]])
  expect(e.of(siteOf(C1)), "premise: its hub came from the cache, so no proof was made").toEqual([])
  await signIn(page, "u-late", LATE)
  await open(page, j, C2, true)
  expect(e.of(C2).map(verdictOf), "no token in time and no device's count: the connection serves it whole").toEqual([[null, null, null, "open"]])
  const card = await page.evaluateHandle(() => document.querySelector("[data-reader] .ng-section-card"))
  expect(await card.evaluate((c) => !!c), "premise: the page is on screen").toBe(true)
  await page.waitForTimeout(LATE + 500)   // the session answers, with a token
  await j.advance(300)
  expect(e.of(C2).map(verdictOf), "a page served whole is not asked again").toEqual([[null, null, null, "open"]])
  expect(db.asked.filter((a) => a.includes(siteOf(C2))), "nothing of this page or its hub charged to the account, before or after the session answers").toEqual([])
  expect(await card.evaluate((c) => !!c?.isConnected), "the page stays: the same page, not rebuilt under the reader").toBe(true)
  expect(await heldInReader(page) || await appWall(page), "no wall").toBe(false)
  expect(await walls(page), "nothing reported").toEqual([])
  const s = await stored(page)
  expect(s.p, "the device's opened list: nothing").toEqual([])
  expect(s.f, "both pages in its free list").toEqual(expect.arrayContaining([siteOf(C1), siteOf(C2)]))
})

test("signed in, a page the connection serves whole because the database turns the token away, or because the edge has no database settings, never grows the device's count", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const gone = () => new Response(JSON.stringify({ code: "42501", message: "open_page: sign in first" }), { status: 401, headers: { "content-type": "application/json" } })
  const e = await edge(page, { spent: false, visitor: "30", account: (token) => (token === "tok-u-gone" ? gone() : { state: "open", used: 3, limit: 100 }) })
  await open(page, j, L1)   // the app learns the edge holds (signed out, a landing)
  await signIn(page, "u-gone")
  await open(page, j, C1, true)
  expect(e.of(C1).map((s) => [...verdictOf(s), /scope=(\w+)/.exec(s.verdict)?.[1]]), "the token turned away: the connection's verdict, whole").toEqual([["Bearer tok-u-gone", null, null, "open", "network"]])
  e.on.config = false
  await signIn(page, "u-1")
  await open(page, j, C2, true)
  expect(e.of(C2).map((s) => [...verdictOf(s), /scope=(\w+)/.exec(s.verdict)?.[1]]), "no database settings at the edge: the connection's verdict, whole").toEqual([["Bearer tok-u-1", null, null, "open", "network"]])
  const s = await stored(page)
  expect(s.p, "the device's opened list: nothing").toEqual([])
  expect(s.f, "both pages in its free list, with the landing").toEqual(expect.arrayContaining([siteOf(L1), siteOf(C1), siteOf(C2)]))
})

test("the account's question has ONE bound over the whole ask: a session and a database that each answer in about a second fall open at the bound, never at their sum", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await seed(page, SPENT)
  await j.boot(QUIET + "?meter=on", { preserveStorage: true })
  // BOUND is NG_EDGE_MS. MARGIN: measured, the ask ends 23 to 35 ms after its bound (five runs, v1.410.0; an ask with nothing to
  // wait for takes 8 to 13 ms); stacked bounds would end at 2 × STEP. Timed from the ask, not the open: an open polled from
  // here carries the harness's own polls and layout waits (2,226 ms where the ask took about 1,530).
  const STEP = 1000, BOUND = 1500, MARGIN = 250
  let dbMs = 0
  await page.route("**/rest/v1/rpc/allowance_status", async (r) => {
    await new Promise((ok) => setTimeout(ok, dbMs))
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ used: 3, limit: 100, renews: "2027-01-01" }) })
  })
  await page.evaluate(() => { const w = window as W; w.__SUPABASE_URL = "https://db.test"; w.__SUPABASE_ANON_KEY = "anon" })
  // the ask's own time: from the reader's last call for the session to the page it then shows (the page's clock)
  const timed = async (path: string) => { await open(page, j, path, true); return page.evaluate(() => { const w = window as W, at = w.__readerDoneAt; return Math.round(at - Math.max(...w.__sessionAt.filter((t: number) => t < at))) }) }
  // CONTROL: both answer at once, and the account's limit walls; the time of an ask with nothing to wait for
  await signIn(page, "u-prompt")
  await timed(L1)
  const base = await timed(L2)
  expect(await appWall(page), "control: an account with a limit is walled").toBe(true)
  const faults = (await stat(page)).faults
  // each answers in about a second: the whole ask ends at the one bound and falls open, said as a fault
  dbMs = STEP
  await signIn(page, "u-slow", STEP)
  const took = await timed(L3)
  expect(await appWall(page), "no answer within the one bound: whole").toBe(false)
  expect((await stat(page)).faults, "the fall said").toBe(faults + 1)
  expect(took, `inside one bound and the margin (${took} ms; ${base} ms with nothing to wait for)`).toBeLessThan(BOUND + MARGIN)
})

// WALLFIX (claim 15): which belief records the page
test("what the device believed when it asked decides where the page is recorded: signed in between the ask and the record, the page lands in the opened list, counted once, nothing sent with a token", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const db = charges(), e = await edge(page, { spent: false, visitor: "30", account: db.account })
  await open(page, j, C1, true)   // the app learns that the edge holds
  const held = await holdNext(page, C2)
  const opening = open(page, j, C2, true)
  await held.sent
  await signIn(page, "u-mid")   // the answer is not back yet: the device believes it is signed in from here
  held.release()
  await opening
  expect(e.of(C2).map(verdictOf), "asked once, signed out: the device's count went with it, no token").toEqual([[null, "used=1", null, "open"]])
  expect(e.seen.filter((s) => s.path.startsWith(siteOf(C2)) && s.auth), "nothing for this page went with a token").toEqual([])
  expect(db.asked, "nothing charged to the account").toEqual([])
  const s = await stored(page)
  expect(s.p, "the page asked signed out is in the opened list").toEqual(expect.arrayContaining([siteOf(C2)]))
  expect(s.f, "not in the free list").not.toContain(siteOf(C2))
})

test("what the device believed when it asked decides where the page is recorded: signed out between the ask and the record, the page goes to the free list and nothing grows", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const db = charges(), e = await edge(page, { spent: false, visitor: "30", account: db.account })
  await signIn(page, "u-1")
  await open(page, j, C1, true)   // the app learns that the edge holds
  const before = await stored(page)
  const held = await holdNext(page, C2)
  const opening = open(page, j, C2, true)
  await held.sent
  await signOut(page)   // signed out before the answer comes
  held.release()
  await opening
  expect(e.of(C2).map(verdictOf), "asked once, signed in: the token went with it, no device's count").toEqual([["Bearer tok-u-1", null, null, "open"]])
  const s = await stored(page)
  expect(s.f, "the page asked signed in is in the free list").toEqual(expect.arrayContaining([siteOf(C2)]))
  expect(s.p, "the opened list has not grown").toEqual(before?.p ?? [])
})

/*
 * MUTANTS (v1.410.0 with round 1; 47 of 47 red, each one edit to one file, the file restored from git and compared, the app's
 * rebuilt and served, origin/dev v1.408.0 merged; a clean control of this file, and the neighbouring reader specs, 141 tests,
 * green first). The app's by the journeys above, by their claim's number; the edge's by the units in allowance_edge.test.mjs.
 * The app: no proof sent (1, 2, 3, 4, 7, 8, 10, 11); proof sent with the hold off (1, 2); a held navigation never asked again
 * (3, 7); asked again on the device's count alone (3, 7); a held page kept (2); no second ask once the app has learned (2, 7,
 * 8); the edge's verdict not the page's (1, 2, 4); a held page recorded (2, 3, 7); a whole page not recorded (1, 2, 4, 7); a
 * chosen page claimed as a landing (1-4, 6-9, 11); no token (4, 8); the session's wait unbounded (4, 7, 8); an unlimited
 * account never asked (5); a failed answer walling (5); a held page taken as on screen whole (3); no device count (1, 2, 11);
 * the answered claim never made (1); the opened claim never made (3); the device's count sent signed in (4, 7, 8); a late
 * session's token dropped (7, 8); a held page reported before the session answers (7, 8); an account's page in the device's
 * opened list (7); the device's count on the hub or guide (9); a held page fetching its hub or guide (2, 3, 4, 6, 7, 8); a hub
 * not served whole shown (9); the proof on every page (10); another origin opened by the reader's entry (10), by a link (10);
 * the account's question asked again after a failed answer (5); its ask unbounded (5); a page in the free list not claimed
 * (11); a mastered page counted (11). The edge: a claim never bounded (the bound, factor-0, concurrency and claim-probe units);
 * one free list for every connection (the bound and cost units); a navigation's claim read (the navigation unit); the free
 * lists never dropped, the tallies never dropped (the rollover unit); the film dropped, the head's video list dropped (the
 * real-pages units); METER_FREE_FACTOR ignored (the numbers, bound, factor-0 and concurrency units); the device's count read
 * before the connection's (the device and one-verdict units); the device's count judging a refused claim (the claim-probe
 * unit); the bound counting the list, a listed page not read first, a check before the insert (the cost unit; the slow-store
 * and concurrency units for the last two); a claim's store error held (the store-error and slow-store units); an unreadable
 * film held (the film unit).
 * Round 2's (60 of 60) and v1.410.1's are tabled in docs/Changelog-Archive.md under their versions. v1.410.1's app mutant,
 * the session's word now taken over the proof's `signed`, is red at 15 (both journeys).
 * NOT COVERED: a real database (the session, open_page and allowance_status() are stand-ins here; a late session is one that
 * answers after LATE). The edge's own journeys under the edge's mutants (the units are their tests). Browsers other than Chromium.
 */
