import { expect, test, type Page, type Route } from "@playwright/test"
import { resolve } from "node:path"
import { journey } from "../dsl"

/**
 * WHAT THE APP TAKES FROM AN ACCOUNT, AND WHAT IT TELLS THE EDGE: NOTHING (v1.418.0; WALL2 part 2, v1.410.0, until then). The app
 * once told the edge's hold (site/allowance-edge.mjs) who was reading: the device's count, a free claim, the session's token. That
 * half left the app in v1.418.0, and with it this file's claims 1 to 4, 7 to 9, 11 to 13 and 15, which were about it alone
 * (docs/Changelog-Archive.md, v1.418.0, names each). What stayed, with the numbers they had, and the one that replaces the rest:
 * 0. The app tells the edge nothing and learns nothing from it: with the hold off, and in the same session with it on (the edge
 *    answering every fetch with its verdict), signed out and signed in, no page fetch carries a header the app adds and the
 *    device's key is neither read nor written. A page the edge serves held shows the edge's wall, asked for once.
 * 5. The app's own meter (the hold off) never walls an unlimited account: allowance_status() answers, asked ONCE per page load
 *    per account whatever its outcome, under one bound for the whole ask; a limit walls (control); an answer that fails, or
 *    none in time, falls open (whole) and is said once.
 * 6. An embedded video is never charged for: on a page the edge held, the film is mounted, shown, pressable, and the reader's
 *    Video row is there; the same page whole is the control.
 * 10. The reader opens only an address that resolves to its own origin: any other is an ordinary link.
 * 14. The account's question has ONE bound over the whole ask: a session and a database that each answer in about a second fall
 *    open at the bound, timed from the ask itself, never at their sum.
 * HARNESS: the edge runs in this process on every article request (the real module over a fake store, tests/_fake_d1.mjs), so
 * what it sees is what the browser sent. Every call for the session and every ready mark are timed on the page's clock. The DSL
 * aborts every remote request: the session is a stub of the façade's two calls the reader makes, and the database is a route. The
 * harness serves `{}` for content chunks, so claim 6 serves the real ones. The day is the app's seam and the edge's clock, 15 Dec
 * 2026. Pages open through the app's own entry (`_readArticle`): with no intent, as a landing opens; with intent, as a search hit
 * opens. The boot page is a Principle, which starts no roll, so no landing of the app's own makes a fetch of its own.
 * Mutants: the foot.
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
const NEW = "/Positions/Back-Control/Top"
const siteOf = (p: string) => p.replace(/\/(Top|Bottom|Attacker|Defender)$/, "")
const SPENT = JSON.stringify({ m: MONTH, p: Array.from({ length: 30 }, (_, i) => "/Positions/Seed-" + i) })

const stored = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), KEY)
const seed = (page: Page, v: string) => page.evaluate(([k, v]) => localStorage.setItem(k!, v!), [KEY, v])
const stat = (page: Page) => page.evaluate(() => ({ decided: 0, walled: 0, faults: 0, unlimited: 0, ...((window as W).__neural?._meterStat || {}) }))
const heldInReader = (page: Page) => page.evaluate(() => !!document.querySelector("[data-reader] [data-allowance-wall]"))
const appWall = (page: Page) => page.evaluate(() => !!document.querySelector("[data-meter-wall]"))
const state = (verdict: string) => /state=(\w+)/.exec(verdict)?.[1] ?? null

test.beforeEach(async ({ page }) => {
  await page.addInitScript((d) => { (window as W).__NG_EPOCH_DAY__ = d }, DAY)
  // every read of the device's key, counted from the first script
  await page.addInitScript((k) => {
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

type Seen = { path: string; nav: boolean; headers: string[]; verdict: string }
/** The edge on every article request: `on.hold` is the hold; `visitor` pages is the connection's allowance (the network factor 1),
 *  spent first when `spent`. Every request is kept in `seen` with the headers the browser sent that a browser does not send by
 *  itself. Installed after the harness's own routes (wall-events.spec.ts says why). */
async function edge(page: Page, { spent = true, visitor = "1" }: { spent?: boolean; visitor?: string } = {}) {
  const { makeAllowance, countNetwork, networkOf } = await import(resolve(__dirname, "../../site/allowance-edge.mjs"))
  const { fakeD1 } = await import(resolve(__dirname, "../../tests/_fake_d1.mjs"))
  const db = fakeD1(), seen: Seen[] = [], on = { hold: true }
  if (spent) for (let i = 0; i < Number(visitor); i++) await countNetwork(db, NOW, networkOf(IP), "/Positions/Seed-" + i, Number(visitor))
  const mw = makeAllowance({ fetch: async () => { throw new Error("the journey's edge makes no subrequest") }, now: () => NOW })
  await page.route((url) => ARTICLE.test(url.pathname), async (route: Route) => {
    const req = route.request(), url = new URL(req.url()), sent = req.headers(), nav = req.isNavigationRequest()
    const res: Response = await mw({
      request: new Request("https://bjjgraph.org" + url.pathname + url.search, { method: req.method(), headers: { "user-agent": "Mozilla/5.0 (journey)", "CF-Connecting-IP": IP, "sec-fetch-mode": nav ? "navigate" : "cors" } }),
      env: on.hold ? { METER_HOLD: "on", METER_DB: db, METER_VISITOR_LIMIT: visitor, METER_NET_FACTOR: "1" } : {},
      next: async () => {
        const r = await route.fetch(), h = r.headers()
        for (const k of ["content-encoding", "content-length", "transfer-encoding"]) delete h[k]
        return new Response(await r.body(), { status: r.status(), headers: h })
      },
      waitUntil: () => {},
    })
    seen.push({ path: decodeURIComponent(url.pathname).replace(/\.html$/, ""), nav, headers: Object.keys(sent).filter((h) => /^x-|^authorization$/.test(h)), verdict: res.headers.get("x-bjj-allowance") || "" })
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
/** A signed-in reader: the façade's two calls the reader makes, the rest of it as it was. `id` null never answers; `late` ms
 *  later it answers (`id` "" with no session at all). */
const session = ([id, late]: readonly [string | null, number]) => {
  // every ask is timed (`__sessionAt`, the page's clock), so a bound is measured from the ask itself, not from the harness's polls
  const w = window as any, stub = { isAuthenticated: () => true, getSession: () => ((w.__sessionAt ||= []).push(performance.now()), id == null ? new Promise(() => {})
    : new Promise((r) => setTimeout(r, late, id ? { user: { id }, accessToken: "tok-" + id } : null))) }
  // one object per façade the page installs: the app compares `_auth()` results by identity
  let made = { ...(w.__bjjAuth || {}), ...stub }
  Object.defineProperty(w, "__bjjAuth", { configurable: true, get: () => made, set: (v) => { made = { ...(v || {}), ...stub } } })
}
const signIn = (page: Page, id: string | null, late = 0) => page.evaluate(session, [id, late] as const)

test("the app tells the edge nothing: no header on any page fetch, the device's key never touched, the hold off and on, signed out and in", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  const e = await edge(page, { spent: false, visitor: "4" })
  e.on.hold = false
  await open(page, j, L1)
  await open(page, j, C1, true)
  const fetched = () => e.seen.filter((s) => !s.nav)
  expect(fetched().map((s) => s.path), "the reader fetched both pages and their hubs").toEqual(expect.arrayContaining([L1, siteOf(L1), C1, siteOf(C1)]))
  expect(fetched().filter((s) => s.verdict), "the edge said nothing (premise)").toEqual([])
  // the same session, the hold on: every fetch is answered with a verdict, and nothing changes in what the app sends
  e.on.hold = true
  await open(page, j, L2)
  await open(page, j, L3)
  await signIn(page, "u-1")
  await open(page, j, C2, true)
  expect([L2, L3, C2].map((p) => e.of(p).map((s) => state(s.verdict))), "premise: the edge judged each page, and each was asked for once").toEqual([["open"], ["open"], ["open"]])
  // the connection's four places are three of these and L4's; the next chosen page is held, and shown as the edge served it
  await open(page, j, L4)
  await open(page, j, NEW, true)
  expect(e.of(NEW).map((s) => state(s.verdict)), "held, and asked for once").toEqual(["over"])
  expect(await heldInReader(page), "the edge's wall is on screen").toBe(true)
  expect(fetched().filter((s) => s.headers.length), "no header the app adds, on any fetch").toEqual([])
  expect(await page.evaluate(() => (window as W).__keyReads), "the device's key is never read").toBe(0)
  expect(await stored(page), "nor written").toBeNull()
  expect(await page.evaluate(() => (window as W).__sessionAt?.length ?? 0), "the session is never asked for").toBe(0)
  expect(await stat(page), "the meter decided nothing").toMatchObject({ decided: 0, faults: 0 })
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

test("the reader opens only its own origin's addresses: any other is an ordinary link", async ({ page }) => {
  const j = journey(page)
  await j.boot(QUIET)
  await open(page, j, L1)   // premise: the entry opens a page of this site
  // another origin, by a link whose path the browser keeps as `//host/...`, and by the reader's own entry: never fetched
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

/*
 * MUTANTS (v1.418.0; the table is in docs/Changelog-Archive.md under that version). The mutants of the claims kept, 5, 6, 10 and
 * 14, are v1.410.0's (the same place, their versions).
 * NOT COVERED: a real database (the session and allowance_status() are stand-ins here). The edge's own journeys under the edge's
 * mutants (tests/allowance_edge.test.mjs holds its units). Browsers other than Chromium.
 */
