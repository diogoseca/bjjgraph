/**
 * EVERY SCREEN: how to reach each inventory row (SCREENS1). One entry per row id in e2e/screens/inventory.json.
 *
 * A recipe drives the BUILT app to its row's state and returns (optionally the page to shoot, when that is not the
 * test's own page). It names HOW it got there in `via`, and the gallery shows that:
 *   presses   - a player's own presses (taps and clicks through the DSL);
 *   url       - an address a player can open (a share link, a page's own URL);
 *   internal  - an internal call into `__neural`, used ONLY for a screen with no press to reach it, so the owner sees
 *               what a player cannot (the inventory's "no route" rows);
 *   fault     - a failure injected into the network or a module (a payload refused, a script blocked), for the error
 *               and loading states no press produces;
 *   static    - the no-JS document, as a crawler or a visitor without JavaScript gets it;
 *   render    - a rendered artefact (an email) through the very code that sends it.
 * A state the harness cannot produce throws `unreachable(why)`, which the gallery lists as "not captured" with that
 * reason. Nothing is skipped silently.
 *
 * The players are the journeys' own: guests booted by the DSL, and for signed-in rows the auth fixture's account,
 * player@example.com ("Player"). No real account data reaches a picture.
 */
import type { Browser, Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { journey } from "../dsl"
import { beforeNeuralAuthNavigate, signInNeuralAuthSDK, waitNeuralAuthOwner } from "../fixtures/neural-auth-sdk"

type J = ReturnType<typeof journey>
export type Ctx = {
  page: Page; browser: Browser; size: "phone" | "desktop"; touch: boolean; width: number; height: number
  j: J; row: { id: string; marker?: string; url?: string; [k: string]: unknown }
}
export type Recipe = {
  via: "presses" | "url" | "internal" | "fault" | "static" | "render"
  run: (c: Ctx) => Promise<Page | void>
  /** overrides the inventory row's marker (a selector shown only in this state), when the reader's guess was wrong */
  marker?: string
  /** the state's own words, when no selector tells it apart */
  expectText?: string
}
export class Unreachable extends Error {}
export const unreachable = (why: string): never => { throw new Unreachable(why) }

const HERE = __dirname   // Playwright loads specs as CommonJS here (no "type": "module"), so no import.meta
const ROOT = resolve(HERE, "../..")
export const PLAYER = { id: "screens-player", email: "player@example.com", name: "Player" }

// ---- boots ---------------------------------------------------------------------------------------------------------
/** A guest on `path`, booted by the journeys' DSL (test mode, seeded, off-origin aborted). */
export async function guest(c: Ctx, path = "/", opts: Parameters<J["boot"]>[1] = {}) {
  c.j = journey(c.page)
  await c.j.boot(path, opts)
  await c.j.advance(1200)
  return c.j
}
/** A signed-in player (the auth fixture's account, player@example.com), on `path`. */
export async function signedIn(c: Ctx, path = "/") {
  c.j = journey(c.page)
  await c.j.boot(path, { beforeNavigate: beforeNeuralAuthNavigate })
  await waitNeuralAuthOwner(c.page, null)
  await signInNeuralAuthSDK(c.page, PLAYER.id, { email: PLAYER.email, name: PLAYER.name })
  await c.j.advance(1200)
  return c.j
}
/** The served site's origin: the capture config's own port (e2e/playwright.screens.config.ts). */
export const BASE = `http://localhost:${process.env.SCREENS_PORT || "8163"}`
/** The no-JS document at `url`, in a context of its own with JavaScript off and every off-origin request aborted. */
export async function noJs(c: Ctx, url: string) {
  const ctx = await c.browser.newContext({ javaScriptEnabled: false, viewport: { width: c.width, height: c.height }, hasTouch: c.touch })
  await ctx.route("**/*", (r) => (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.request().url()) ? r.continue() : r.abort()))
  const p = await ctx.newPage()
  await p.goto(BASE + url, { waitUntil: "load" })
  return p
}
/** A JS page at `url` WITHOUT the app's DSL (a Pages Function's own page, the share shell before the app). */
export async function plain(c: Ctx, url: string) {
  await c.page.route(/^(?!https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/, (r) => r.abort())
  await c.page.goto(url, { waitUntil: "load" })
}
/** The digest email's real HTML (workers/digest/render.js, the module the Worker sends with), for one of its fixtures. */
export async function email(c: Ctx, fixtureId: string) {
  const render = await import(resolve(ROOT, "workers/digest/render.js"))
  const fixtures = await import(resolve(ROOT, "workers/digest/fixtures.js"))
  const f = fixtures.byId(fixtureId) || unreachable(`no digest fixture "${fixtureId}"`)
  await c.page.route("**/*", (r) => r.abort())
  await c.page.setContent(render.renderHtml(f.digest ?? f.input ?? f), { waitUntil: "load" })
}

// ---- presses --------------------------------------------------------------------------------------------------------
/** Click (mouse) or tap (touch) the first visible match, by measured coordinates. */
export async function press(c: Ctx, selector: string, what = selector) {
  const el = c.page.locator(selector).filter({ visible: true }).first()
  await el.waitFor({ state: "visible", timeout: 15_000 }).catch(() => { throw new Error(`cannot see ${what} (${selector})`) })
  const b = await el.boundingBox()
  if (!b) throw new Error(`${what} has no box`)
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  if (c.touch) await c.page.touchscreen.tap(x, y)
  else await c.page.mouse.click(x, y)
  if (c.j) await c.j.advance(400)
}
/** Open the drawer (the pane) from the map, the way a player does. */
export async function openPane(c: Ctx) {
  await c.page.evaluate(() => (window as any).__neural.openPane?.())
  if (c.j) await c.j.advance(600)
}
export const readText = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8")

// ---- the rows --------------------------------------------------------------------------------------------------------
export const recipes: Record<string, Recipe> = {}

// ---- rendered through their own code ----------------------------------------------------------------------------------
/** A Pages Function's own response, rendered by calling its module the way Pages does, with a TEST secret and the
 *  network stubbed (`backend` answers every fetch the Function makes). No real secret and no real backend is touched. */
export async function fnRender(c: Ctx, file: string, req: { url: string; method?: string; form?: Record<string, string> },
  env: Record<string, unknown>, backend: (url: string, init?: RequestInit) => Response = () => new Response("{}", { status: 200 })) {
  const mod = await import(resolve(ROOT, file))
  const real = globalThis.fetch
  globalThis.fetch = (async (u: any, init?: any) => backend(String(u), init)) as typeof fetch
  try {
    const body = req.form ? new URLSearchParams(req.form) : undefined
    const res: Response = await mod.onRequest({ request: new Request(req.url, { method: req.method || "GET", body }), env, params: {} })
    const text = await res.text()
    const html = /^\s*</.test(text) ? text : `<!doctype html><meta charset="utf-8"><pre style="font:15px/1.5 ui-monospace,monospace;white-space:pre-wrap;padding:16px">${text.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]!)}</pre>`
    await c.page.route("**/*", (r) => r.abort())
    await c.page.setContent(html, { waitUntil: "load" })
  } finally { globalThis.fetch = real }
}
const UNSUB_ENV = { UNSUB_HMAC_SECRET: "screens-test-secret", SUPABASE_URL: "https://backend.invalid", SUPABASE_SERVICE_ROLE_KEY: "test" }
const UNSUB_USER = "00000000-0000-4000-8000-000000000000"
async function unsubUrl() {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(UNSUB_ENV.UNSUB_HMAC_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(UNSUB_USER)))
  const t = [...sig].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32)   // the Function's own token(): hex, 32 chars
  return `https://bjjgraph.org/unsubscribe?u=${UNSUB_USER}&t=${t}`
}
/** Plain text shown as a page (a text email part, a subject line). */
async function textPage(c: Ctx, text: string) {
  await c.page.route("**/*", (r) => r.abort())
  await c.page.setContent(`<!doctype html><meta charset="utf-8"><pre style="font:15px/1.5 ui-monospace,monospace;white-space:pre-wrap;padding:16px">${text.replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[ch]!)}</pre>`)
}
/** A page with JavaScript on but the app's bundle refused, which is when Quartz's own scripts (search, popovers,
 *  the 404 page's suggestion) are what a visitor sees. */
async function appFails(c: Ctx, url: string) {
  await c.page.route(/^(?!https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/, (r) => r.abort())
  await c.page.route("**/static/neural/app/**", (r) => r.abort())
  await c.page.goto(BASE + url, { waitUntil: "load" })
  await c.page.waitForTimeout(800)
}
const staticRow = (url: string): Recipe => ({ via: "static", run: (c) => noJs(c, url) })
const urlRow = (url: string): Recipe => ({ via: "url", run: (c) => plain(c, BASE + url) })
const digest = (id: string): Recipe => ({ via: "render", run: (c) => email(c, id) })

Object.assign(recipes, {
  // the no-JS documents, one of each kind
  "home-static": staticRow("/"),
  "cat-positions-flat": staticRow("/Positions"),
  "cat-transitions-flat": staticRow("/Transitions"),
  "cat-submissions-flat": staticRow("/Submissions"),
  "cat-systems-flat": staticRow("/Systems"),
  "cat-learning-flat": staticRow("/Learning"),
  "cat-principles-flat": staticRow("/Principles"),
  "cat-folder-copy": staticRow("/Positions/"),
  "position-hub": staticRow("/Positions/Mount"),
  "position-variation": staticRow("/Positions/Mount/High-Mount"),
  "position-role-top": staticRow("/Positions/Mount/Top"),
  "position-role-bottom": staticRow("/Positions/Mount/Bottom"),
  "position-role-legacy-lowercase": staticRow("/Positions/X-Guard/bottom"),
  "node-folder-copy": staticRow("/Positions/Mount/"),
  "transition-hub": staticRow("/Transitions/Switch-to-Triangle"),
  "transition-attacker": staticRow("/Transitions/Switch-to-Triangle/Attacker"),
  "transition-defender": staticRow("/Transitions/Switch-to-Triangle/Defender"),
  "submission-family-hub": staticRow("/Submissions/Armbar"),
  "submission-variant": staticRow("/Submissions/Armbar/from-Mount"),
  "submission-attacker": staticRow("/Submissions/Armbar/from-Mount/Attacker"),
  "submission-defender": staticRow("/Submissions/Armbar/from-Mount/Defender"),
  "submission-hubless-folder": staticRow("/Submissions/Ankle-Lock/"),
  "system-guide-course": staticRow("/Systems/Danaher-Armbar-System"),
  "system-guide-plain": staticRow("/Systems/Competition-Strategy"),
  "system-guide-preview-player": staticRow("/Systems/Danaher-Leg-Lock-System"),
  "learning-page": staticRow("/Learning/Funneling"),
  "principle-page": staticRow("/Principles/Wedges"),
  "game-over-static": staticRow("/Game-Over"),
  "tree-page": staticRow("/Tree.html"),
  "tags-index": staticRow("/tags/"),
  "tag-page": staticRow("/tags/guard"),
  "not-found-static": staticRow("/does-not-exist"),
  "terms-static": staticRow("/terms"),
  "privacy-static": staticRow("/privacy"),
  // JavaScript on, the app's bundle refused: Quartz's own scripts
  "not-found-did-you-mean": { via: "url", run: (c) => appFails(c, "/Positions/Mont") },
  "static-search-panel": { via: "url", run: async (c) => { await appFails(c, "/Positions"); await c.page.keyboard.press("Control+k"); await c.page.waitForTimeout(500) } },
  "static-link-popover": { via: "url", run: async (c) => {
    if (c.touch) unreachable("a link preview opens on hover, which a touch screen has not got")
    await appFails(c, "/Positions/Mount")
    await c.page.locator("article a.internal").first().hover(); await c.page.waitForTimeout(900)
  } },
  // the legal boxes over the app
  "terms-box": { via: "url", run: (c) => guest(c, "/terms").then(() => {}) },
  "privacy-box": { via: "url", run: (c) => guest(c, "/privacy").then(() => {}) },
  "legal-box-extended": { via: "url", run: async (c) => { await guest(c, "/privacy"); await press(c, "[data-legal-more]", "Extended version") } },
  // the Pages Functions, rendered through their own code
  "unsub-confirm": { via: "render", run: async (c) => fnRender(c, "functions/unsubscribe.js", { url: await unsubUrl() }, UNSUB_ENV) },
  "unsub-done": { via: "render", run: async (c) => fnRender(c, "functions/unsubscribe.js", { url: await unsubUrl(), method: "POST", form: { confirm: "1" } }, UNSUB_ENV,
    (u, init) => (init?.method === "POST" ? new Response("", { status: 201 }) : new Response("[]", { status: 200 }))) },
  "unsub-final": { via: "render", run: async (c) => fnRender(c, "functions/unsubscribe.js", { url: await unsubUrl(), method: "POST", form: { confirm: "1" } }, UNSUB_ENV,
    (u, init) => (init?.method === "POST" ? new Response("", { status: 409 })
      // a stop already on file, and a mail sent after it (something lifted it): this stop is final
      : /digest_suppress/.test(u) ? new Response(JSON.stringify([{ at: "2026-06-01T00:00:00.000Z" }]), { status: 200 })
      : /digest_sent/.test(u) ? new Response(JSON.stringify([{ day: "2026-06-02" }]), { status: 200 })
      : new Response(JSON.stringify([{ neural: { settings: {} } }]), { status: 200 }))) },
  "unsub-invalid": { via: "render", run: (c) => fnRender(c, "functions/unsubscribe.js", { url: "https://bjjgraph.org/unsubscribe" }, UNSUB_ENV) },
  "unsub-error": { via: "render", run: async (c) => fnRender(c, "functions/unsubscribe.js", { url: await unsubUrl(), method: "POST", form: { confirm: "1" } }, UNSUB_ENV,
    () => new Response("down", { status: 503 })) },
  "ping-json": { via: "render", run: (c) => fnRender(c, "functions/ping.js", { url: "https://bjjgraph.org/ping" }, {}) },
  // the digest email, through the module the Worker sends with
  "digest-first-day": digest("first-day"),
  "digest-typical": digest("typical"),
  "digest-long-streak-losing-ground": digest("long-streak-losing-ground"),
  "digest-weak-spot-no-video": digest("weak-spot-no-video"),
  "digest-forty-techniques": digest("forty-techniques"),
  "digest-black-belt": digest("black-belt"),
  "digest-no-belt-line": digest("no-belt-line"),
  "digest-hostile-text": digest("hostile-text"),
  "digest-hostile-numbers": digest("hostile-numbers"),
  "digest-plaintext": { via: "render", run: async (c) => {
    const render = await import(resolve(ROOT, "workers/digest/render.js")), fx = await import(resolve(ROOT, "workers/digest/fixtures.js"))
    await textPage(c, render.renderText(fx.byId("typical").digest))
  } },
  "digest-inbox-line": { via: "render", run: async (c) => {
    const render = await import(resolve(ROOT, "workers/digest/render.js")), fx = await import(resolve(ROOT, "workers/digest/fixtures.js"))
    const d = fx.byId("typical").digest
    await textPage(c, `From: BJJGraph\nSubject: ${render.renderSubject(d)}\nPreview: ${render.renderPreheader(d)}`)
  } },
  // what machines read, as a person opening the address sees it
  "llms-txt": urlRow("/llms.txt"),
  "api-md": urlRow("/api.md"),
  "auth-md": urlRow("/auth.md"),
  "openapi-json": urlRow("/openapi.json"),
  "markdown-mirror": urlRow("/markdown/Positions/Mount.md"),
  "site-index-json": urlRow("/site-index.json"),
  "sitemap-xml": urlRow("/sitemap.xml"),
  "robots-txt": urlRow("/robots.txt"),
  "rss-index-xml": urlRow("/index.xml"),
  "api-catalog": urlRow("/.well-known/api-catalog"),
  "assetlinks-json": urlRow("/.well-known/assetlinks.json"),
  "dev-hub": urlRow("/dev/"),
} satisfies Record<string, Recipe>)

// ---- edge code run with its switch on, and what a chat app reads ------------------------------------------------------
const PUBLIC = resolve(ROOT, "source/public")
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", json: "application/json", md: "text/markdown; charset=utf-8", txt: "text/plain; charset=utf-8", xml: "application/xml" }
/** The built file a Pages asset fetch would answer with, read from source/public (a 404 when there is none). */
function asset(pathname: string): Response {
  for (const rel of [pathname, `${pathname}.html`, `${pathname.replace(/\/$/, "")}/index.html`]) {
    try {
      const body = readFileSync(resolve(PUBLIC, `.${decodeURIComponent(rel)}`))
      return new Response(body, { status: 200, headers: { "content-type": TYPES[rel.split(".").pop() || ""] || "application/octet-stream" } })
    } catch {}
  }
  return new Response("not found", { status: 404 })
}
/** `html` served at BASE + `path` to a JavaScript-off visitor (the page a crawler or a no-JS reader gets). */
async function servedNoJs(c: Ctx, path: string, html: string) {
  const ctx = await c.browser.newContext({ javaScriptEnabled: false, viewport: { width: c.width, height: c.height }, hasTouch: c.touch })
  await ctx.route("**/*", (r) => {
    const u = r.request().url()
    if (u === BASE + path) return r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html })
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u) ? r.continue() : r.abort()
  })
  const p = await ctx.newPage()
  await p.goto(BASE + path, { waitUntil: "load" })
  return p
}
/** A link-preview card, DRAWN BY THE GALLERY from the page's own og: tags: every chat app draws its own card, so this is
 *  the words and the picture a chat app is handed, not any one app's look. */
async function previewCard(c: Ctx, og: { title: string; description: string; image: string; url: string }) {
  const e = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!)
  const img = og.image.replace(/^https:\/\/bjjgraph\.org/, BASE)
  await c.page.route(/^(?!https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/, (r) => r.abort())
  await c.page.goto(BASE + "/robots.txt")   // any page of the origin, so the card's picture loads from the build
  await c.page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;background:#0e1116;font:15px/1.4 system-ui,sans-serif;color:#e6e6e6">
    <p style="margin:16px;color:#8b949e;font-size:12px">What a chat app is handed (og: tags). Each app draws its own card.</p>
    <div data-preview-card style="margin:16px;max-width:520px;border-left:4px solid #3b82f6;background:#161b22;border-radius:8px;overflow:hidden">
      <div style="padding:12px 14px"><div style="color:#8b949e;font-size:12px">${e(new URL(og.url).host)}</div>
      <div style="font-weight:700;margin:4px 0">${e(og.title)}</div><div style="color:#c9d1d9">${e(og.description)}</div></div>
      <img src="${e(img)}" style="display:block;width:100%" alt=""></div></body>`, { waitUntil: "load" })
  return c.page
}
const ogOf = (html: string) => {
  const m = (k: string) => html.match(new RegExp(`<meta (?:property|name)="${k}" content="([^"]*)"`))?.[1]?.replace(/&amp;/g, "&").replace(/&quot;/g, '"') || ""
  return { title: m("og:title"), description: m("og:description"), image: m("og:image"), url: m("og:url") || "https://bjjgraph.org/" }
}
/** A real class code: four techniques' ordinals from the emitted manifest, encoded by the app's own codec. */
async function classCode() {
  const codec = await import(resolve(ROOT, "neural/src/lists-codec.src.js"))
  const names = JSON.parse(readFileSync(resolve(PUBLIC, "l-manifest.json"), "utf8")).names as Record<string, string>
  const picks = Object.keys(names).map(Number).filter((o) => / to | from /i.test(names[o])).slice(0, 4)
  if (picks.length < 4) unreachable("the share manifest names fewer than four techniques")
  return { code: codec.ngListEncodeOrdinals(picks) as string, names: picks.map((o) => names[String(o)]) }
}

Object.assign(recipes, {
  "share-shell-static": { via: "static", run: async (c) => noJs(c, `/l/${(await classCode()).code}`) },
  "share-unfurl-named": { via: "render", marker: "[data-preview-card]", run: async (c) => {
    const lists = await import(resolve(ROOT, "neural/src/lists.src.js")), { code, names } = await classCode()
    return previewCard(c, { ...ogOf(readFileSync(resolve(PUBLIC, "l.html"), "utf8")), title: lists.ngShareOgTitle(names, names.length),
      description: lists.ngShareOgDescription(names, names.length), url: `https://bjjgraph.org/l/${code}` })
  } },
  "share-unfurl-generic": { via: "render", marker: "[data-preview-card]", run: (c) => previewCard(c, ogOf(readFileSync(resolve(PUBLIC, "l.html"), "utf8"))) },
  "page-link-preview": { via: "render", marker: "[data-preview-card]", run: (c) => previewCard(c, ogOf(readFileSync(resolve(PUBLIC, "Positions/Mount.html"), "utf8"))) },
  // the allowance wall: the middleware's own code with METER_HOLD on, for a visitor whose device has used its pages
  "allowance-wall": { via: "internal", marker: "[data-allowance-wall]", run: async (c) => {
    const { makeAllowance } = await import(resolve(ROOT, "site/allowance-edge.mjs"))
    const path = "/Positions/Mount"
    const res: Response = await makeAllowance({ fetch: async () => new Response("{}", { status: 200 }), now: () => new Date("2026-12-10T12:00:00Z") })({
      request: new Request(`https://bjjgraph.org${path}`, { headers: { "x-bjj-device": "used=999", "sec-fetch-mode": "cors", "user-agent": "Mozilla/5.0 (screens)", "CF-Connecting-IP": "203.0.113.7" } }),
      env: { METER_HOLD: "on" }, next: async () => asset(path), waitUntil: () => {},
    })
    if (!/state=over/.test(res.headers.get("X-Bjj-Allowance") || "")) unreachable(`the middleware did not hold the page: ${res.headers.get("X-Bjj-Allowance")}`)
    return servedNoJs(c, path, await res.text())
  } },
  // content negotiation: the edge answers Accept: text/markdown with the mirror's bytes
  "markdown-negotiation": { via: "render", run: async (c) => {
    const { onRequest } = await import(resolve(ROOT, "site/agent-response.mjs"))
    const res: Response = await onRequest({ request: new Request("https://bjjgraph.org/Positions/Mount", { headers: { accept: "text/markdown" } }),
      env: { ASSETS: { fetch: async (r: Request) => asset(new URL(r.url).pathname) } }, next: async () => asset("/Positions/Mount") })
    await textPage(c, `GET /Positions/Mount\nAccept: text/markdown\n\n${res.status} ${res.headers.get("content-type")}\n\n${(await res.text()).slice(0, 4000)}`)
  } },
  "supabase-signup-confirm": { via: "render", run: () => unreachable("the sign-up email is Supabase Auth's template, kept in its dashboard, not in this repo (supabase/config.toml sets none), so there is nothing here to render") },
  "supabase-password-reset": { via: "render", run: () => unreachable("Supabase Auth's dashboard template, not in this repo; and nothing in the app calls resetPassword, so no player is ever sent it") },
  "pwa-install": { via: "url", run: () => unreachable("drawn by the browser from manifest.webmanifest; headless Chromium has no install prompt, and the app has no install button of its own") },
  "pwa-standalone-launch": { via: "url", run: () => unreachable("drawn by the phone's launcher from manifest.webmanifest (splash and standalone window); a headless browser has no home screen") },
} satisfies Record<string, Recipe>)
