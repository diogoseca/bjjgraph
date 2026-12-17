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
 *    answer; with nothing to add (a new page, signed out), there is no second ask and the edge's wall stands.
 * 4. Signed in, the session's token goes with the fetch and the account's verdict is the page's (scope account, its numbers on
 *    the wall and in the event). A session that does not answer in time: the page is asked for without one.
 * 5. The app's own meter (the hold off) never walls an unlimited account: allowance_status() answers, asked once per page load per
 *    account; a limit walls (control); an answer that fails falls open (whole) and is said once.
 * 6. An embedded video is never charged for: on a page the edge held, the film is mounted, shown, pressable, and the reader's
 *    Video row is there; the same page whole is the control.
 * HARNESS: the edge runs in this process on every article request (the real module over a fake store, tests/_fake_d1.mjs), so
 * what it sees is what the browser sent. The DSL aborts every remote request: the session is a stub of the façade's two calls
 * the reader makes, and the database is a route. The harness serves `{}` for content chunks, so claim 6 serves the real ones.
 * The day is the app's seam and the edge's clock, 15 Dec 2026. Pages open through the app's own entry (`_readArticle`): with no
 * intent, as a landing opens; with intent, as a search hit opens. The boot page is a Principle, which starts no roll, so no
 * landing of the app's own makes a fetch of its own. Mutants: the foot.
 */

type W = any
const READY = '[data-reader][data-reader-ready="true"]'
const KEY = "bjj_meter"
const DAY = Date.UTC(2026, 11, 15) / 864e5, MONTH = "2026-12", NOW = new Date("2026-12-15T12:00:00Z")
const IP = "203.0.113.7"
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
    new MutationObserver((ms) => { for (const m of ms) if (m.oldValue === "false") w.__readerDone++ })
      .observe(document, { subtree: true, attributes: true, attributeFilter: ["data-reader-ready"], attributeOldValue: true })
  })
})

type Seen = { path: string; nav: boolean; device: string | null; free: string | null; auth: string | null; verdict: string }
/** The edge on every article request: `on` is the hold, `spent` spends the connection's allowance first (`visitor` pages, the
 *  network factor 1), `free` is METER_FREE_FACTOR, `account` answers the database's open_page for a token. Every request is
 *  kept in `seen` with what the browser sent. Installed after the harness's own routes (wall-events.spec.ts says why). */
async function edge(page: Page, { spent = true, visitor = "1", free = "10", account }: { spent?: boolean; visitor?: string; free?: string; account?: (token: string, path: string) => object } = {}) {
  const { makeAllowance, countNetwork, networkOf } = await import(resolve(__dirname, "../../site/allowance-edge.mjs"))
  const { fakeD1 } = await import(resolve(__dirname, "../../tests/_fake_d1.mjs"))
  const db = fakeD1(), seen: Seen[] = [], on = { hold: true }
  if (spent) for (let i = 0; i < Number(visitor); i++) await countNetwork(db, NOW, networkOf(IP), "/Positions/Seed-" + i, Number(visitor))
  const database = async (url: string, init: any) => {
    if (!account || !String(url).endsWith("/rest/v1/rpc/open_page")) throw new Error("the journey's edge makes no other subrequest")
    const token = String(init.headers.authorization).replace(/^Bearer /, "")
    return new Response(JSON.stringify(account(token, JSON.parse(init.body).page)), { status: 200, headers: { "content-type": "application/json" } })
  }
  const mw = makeAllowance({ fetch: database, now: () => NOW })
  await page.route((url) => ARTICLE.test(url.pathname), async (route: Route) => {
    const req = route.request(), url = new URL(req.url()), sent = req.headers(), nav = req.isNavigationRequest()
    const headers: Record<string, string> = { "user-agent": "Mozilla/5.0 (journey)", "CF-Connecting-IP": IP, "sec-fetch-mode": nav ? "navigate" : "cors" }
    for (const h of ["x-bjj-device", "x-bjj-free", "authorization"]) if (sent[h]) headers[h] = sent[h]
    const res: Response = await mw({
      request: new Request("https://bjjgraph.org" + url.pathname + url.search, { method: req.method(), headers }),
      env: on.hold ? { METER_HOLD: "on", METER_DB: db, METER_VISITOR_LIMIT: visitor, METER_NET_FACTOR: "1", METER_FREE_FACTOR: free, SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "anon" } : {},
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
/** A signed-in reader: the façade's two calls the reader makes, the rest of it as it was. `session` null never answers. */
const signIn = (page: Page, id: string | null) => page.evaluate((id) => {
  const w = window as W
  w.__bjjAuth = { ...(w.__bjjAuth || {}), isAuthenticated: () => true,
    getSession: () => (id ? Promise.resolve({ user: { id }, accessToken: "tok-" + id }) : new Promise(() => {})) }
}, id)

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
  expect(e.of(C1).map((s) => [s.auth, s.device]), "the token and the device's count").toEqual([["Bearer tok-u-1", "used=31"]])
  expect(e.of(C1).map((s) => /scope=(\w+)/.exec(s.verdict)?.[1] + " " + state(s.verdict)), "the account's verdict").toEqual(["account over"])
  expect(asked, "the database was asked with the session's token").toContain("tok-u-1 " + C1)
  await expect(page.locator("[data-reader] [data-allowance-wall][data-allowance-limit='100']").first(), "the account's wall, its numbers on it").toBeVisible()
  expect((await walls(page)).map((w: any) => [w.surface, w.signed_in, w.used, w.limit]), "reported as the edge's, signed in").toEqual([["page", true, 100, 100]])
  // a session that never answers: the page is asked for without one, after the bound
  await signIn(page, null)
  await open(page, j, C2, true)
  expect(e.of(C2).map((s) => [s.auth, s.device, state(s.verdict)]), "no token: the device's count, which holds it").toEqual([[null, "used=31", "over"]])
  expect(await appWall(page), "still never the app's own wall").toBe(false)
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
  expect(warnings.length, "said once").toBe(1)
  expect(warnings[0]).toContain("(account)")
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

/*
 * MUTANTS (v1.410.0; 26 of 26 red, each one edit to one file, the file restored from git, the app's rebuilt and served; a clean
 * control, and the neighbouring reader specs, green first). Journeys by their claim's number above. The edge: a claim never
 * bounded (2; the bound, factor-0 and concurrency units); one free list for every connection (the bound unit); a navigation's
 * claim read (the navigation unit); the free lists never dropped (the rollover unit); the film dropped (6; the real-pages units);
 * the head's video list dropped (the real-pages unit); METER_FREE_FACTOR ignored (2; the numbers, bound, factor-0 and concurrency
 * units). The app: no proof sent (1, 2, 3, 4); proof sent with the hold off (1, 2); a held navigation never asked again (3);
 * asked again on the device's count alone (3); a held page kept (2); no second ask once the app has learned (2); the edge's
 * verdict not the page's (1, 2, 4); a held page recorded (2, 3, 4); a whole page not recorded (1, 2, 4); a chosen page claimed
 * as a landing (1, 2, 3, 4, 6); no token (4); the session's wait unbounded (4); an unlimited account never asked (5); asked on
 * every open (5); a failed answer walling (5); a held page taken as on screen whole (3); no device count (1, 2, 4); the answered
 * claim never made (1); the opened claim never made (3).
 * NOT COVERED: a real database (the session, open_page and allowance_status() are stand-ins here). Browsers other than Chromium.
 */
