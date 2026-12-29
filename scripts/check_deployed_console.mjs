#!/usr/bin/env node
// check_deployed_console.mjs — open a DEPLOYED site in a real browser, with its real headers and
// its real third parties, and fail naming every URL that leaves the console dirty.
//
// WHY THIS EXISTS (CONSOLE0, 2026-10-05). The owner opened the dev preview in Brave and saw a 404
// for /Positions/static/icon.png and 33 report-only CSP violations. Every gate was green, because
// none of them can see a deployed page: the e2e harness aborts every non-localhost request
// (CLAUDE.md 6.4), the local build is keyless (no PostHog), and Cloudflare injects its analytics
// beacon at the EDGE, so it is in no built file. This runs after the deploy, against the deploy.
//
// WHAT IT DOES. First wait until the deployment URL answers like this site three times in a row
// (HTTP 200, a CSP header, /postscript.js; five seconds apart, bounded at 180 s, every attempt printed), because Cloudflare
// serves a fresh per-deploy URL a little after wrangler prints it. Then boot `/`, wait for the app to move
// the address bar itself, play one move, then
// check four things and print every offender:
//   1. CSP: no `securitypolicyviolation` event (report-only today, so these are exactly the lines
//      the owner saw), and the document must CARRY a CSP, or "no violations" means "no policy";
//   2. same-origin responses: no 4xx/5xx, and no same-origin request that failed outright;
//   3. resource URLs: none may be page-relative. Checked STRUCTURALLY, by resolving each against a
//      three-segment address, because the app picks its own landing here (it cannot be rigged on a
//      deploy) and a relative URL only breaks at depth three (see console-clean.spec.ts). The head
//      resources are also fetched at the address the app actually reached;
//   4. console errors in the page.
//
// WHEN THE DOCUMENT ITSELF IS THE PLATFORM'S 404, the whole journey runs again, a few times at most and within a time line
// (journeys(), below): there was no page of ours to judge. A pass still needs one full journey on our page.
//
// THREE NAMED EXCEPTIONS, each as narrow as its evidence; nothing else is discounted. The third, the platform's
// not-ready answer on a fresh deployment, is discounted only after its URL is re-asked and serves our page: see NOT-READY.
//
// 1. Cloudflare's, and it can only apply off production. Cloudflare Web Analytics posts to
// cloudflareinsights.com/cdn-cgi/rum, which answers CORS only for the analytics site's own host,
// bjjgraph.org. Measured 2026-10-05: on dev.bjjgraph.pages.dev that post fails with a CORS console
// error; on bjjgraph.org it succeeds. A `*.pages.dev` deploy URL therefore always logs it, whatever
// this repo does (the beacon is a dashboard setting). Off production those errors are discounted,
// COUNTED and printed; on production nothing is discounted.
//
// 2. YouTube's player, on EVERY origin (16 Nov 2026, the push-run of PR #422 on ed701b3b5: run 43870539526, attempt 1,
// deploy-preview). Its only offender was `Permissions policy violation: compute-pressure is not allowed in this document.
// @ https://www.youtube.com/s/player/fad7e4e9/player_embed.vflset/en_US/base.js`: YouTube's own player script, inside its
// cross-origin embed, asking for a browser feature that frame is not granted. The same build passed this script 3 of 3
// from the orchestrator's machine, the player loading each time, so the line comes with whichever player build YouTube
// serves, not with our code, and it will come back on dev and production deploys as YouTube rolls a player out. RULED:
// we do not grant the embed a feature to silence a log (no `compute-pressure` in any `allow` attribute, nor in the
// Permissions-Policy header). Discounted (`ytPlayerPolicy`, both conditions): the LOCATION is the player's own base.js
// (https://www.youtube.com/s/player/<build>/<variant>.vflset/<locale>/base.js) AND the text names a RULED feature,
// "Permissions policy violation: <feature> is not allowed" (`YT_PLAYER_DENIED_FEATURES`, one entry per ruling, never a
// pattern); counted and printed with this reason. NARROWED by the reader of #424 (STAR3-R1, ruled): the first version took
// ANY feature, and the reader removed picture-in-picture from OUR header and the player logged "Permissions policy violation:
// picture-in-picture is not allowed in this document." from its base.js, twice, and the gate passed. We write the embed's
// `allow` (autoplay, encrypted-media, picture-in-picture, fullscreen) and the Permissions-Policy header: a regression of ours
// that denies the player a feature must fail here. Nor the widget API (/s/player/<build>/www-widgetapi.vflset/...): it runs
// in OUR document, under our own header. Not discounted either: the same text from any other location (ours included), any
// other error from the player, a CSP violation, a failed request of ours.
//
// A blocker extension (the owner's Brave Shields: ERR_BLOCKED_BY_CLIENT for PostHog's recorder) is
// not present in CI's Chromium, so that line cannot appear here by construction. It is not a defect
// any page can fix: the browser logs a request it blocked itself.
//
// Read-only: GET requests and one OAuth-free roll. PostHog drops HeadlessChrome user agents, so
// this sends no analytics events.
//
// Usage: node scripts/check_deployed_console.mjs <origin>       e.g. https://bjjgraph.org
// It reads POSTHOG_API_HOST (both deploy jobs export it) ONLY to print that host as <posthog-proxy>:
// its logs are public, and the proxy's name stays out of this repo (see report()).
// Exit: 0 clean · 1 offenders (each printed), or the deployment URL never became ready · 2 could not run.
// No workflow change came with the re-ask: it runs inside this script, after the browser closes, at most REASK_MAX_URLS ×
// REASK_TIMEOUT_MS, and only when an answer carried the not-ready signature.
import { pathToFileURL } from "node:url"

export const ANALYTICS_SITE_HOST = "bjjgraph.org"
const RUM = "https://cloudflareinsights.com/cdn-cgi/rum"
export const YT_PLAYER_ORIGIN = "https://www.youtube.com"
// The player's own script, the file the line fired from: /s/player/fad7e4e9/player_embed.vflset/en_US/base.js.
export const YT_PLAYER_BASE = /^\/s\/player\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.vflset\/[A-Za-z0-9_-]+\/base\.js$/
// RULED, ONE ENTRY PER RULING, each with its reason. Never a feature WE grant the embed (its `allow`) or set in our header.
export const YT_PLAYER_DENIED_FEATURES = [
  // compute-pressure (16 Nov 2026, run 43870539526): YouTube's player asks for it inside its cross-origin embed; we grant it
  // nowhere, and ruled we will not, to silence a log
  "compute-pressure",
]

/** Exception 2 (header): YouTube's own player script logging a ruled feature its embed is not granted. Pure. */
export function ytPlayerPolicy(c) {
  let at
  try {
    at = new URL(c.at)
  } catch {
    return false
  }
  if (at.origin !== YT_PLAYER_ORIGIN || !YT_PLAYER_BASE.test(at.pathname)) return false
  const text = String(c.text)
  return YT_PLAYER_DENIED_FEATURES.some((f) => text.startsWith(`Permissions policy violation: ${f} is not allowed`))
}
export const DEEP_PROBE_PATH = "/Positions/Side-Control/Bottom"

/** Pure: everything the browser saw -> offenders, discounted exceptions, coverage. */
export function classify(log) {
  const origin = new URL(log.origin)
  const offenders = []
  const discounted = []
  const playerPolicy = []
  const sameOrigin = (u) => {
    try {
      return new URL(u).origin === origin.origin
    } catch {
      return false
    }
  }
  if (platformNotReady(log.document))
    offenders.push(`the journey ran ${log.runs ?? 1} time${log.runs > 1 ? "s" : ""} and each time the platform's own 404 came in place of the document: this site was not looked at`)
  if (!log.csp || !/script-src/.test(log.csp))
    offenders.push(`no CSP on the document: every violation check is vacuous (${log.csp ? "no script-src" : "header absent"})`)
  for (const v of log.violations ?? []) offenders.push(`CSP ${v.dir}: ${v.blocked}${v.src ? ` (loaded by ${v.src})` : ""}`)
  // A same-origin error answer is an offender unless it is the PLATFORM's not-ready answer AND its URL, re-asked after the
  // pass, then answered as our page READY_STREAK times in a row (NOT-READY, below). Our own 404 carries our CSP: never discounted.
  const reasked = new Map((log.reasked ?? []).map((q) => [q.url, q]))
  const served = new Map()
  const notReady = []
  for (const r of log.responses ?? []) {
    if (!(r.status >= 400 && sameOrigin(r.url))) continue
    const platform = platformNotReady(r)
    const q = platform ? reasked.get(r.url) : undefined
    if (q?.ready) {
      notReady.push(`HTTP ${r.status}: ${r.url} (${answerTraits(r)}); re-asked: our page ${READY_STREAK} times in a row after ${q.attempts} attempts over ${Math.round(q.waitedMs / 1000)}s`)
      served.set(r.url, (served.get(r.url) ?? 0) + 1)
    } else if (platform)
      offenders.push(`HTTP ${r.status}: ${r.url} (${answerTraits(r)}; ${q ? `re-asked ${q.attempts} times over ${Math.round(q.waitedMs / 1000)}s and never answered as our page: ${q.last}` : "not re-asked"})`)
    else offenders.push(`HTTP ${r.status}: ${r.url}${r.csp === undefined ? "" : ` (${answerTraits(r)})`}`)
  }
  for (const f of log.failed ?? []) if (sameOrigin(f.url)) offenders.push(`request failed (${f.err}): ${f.url}`)
  for (const m of log.relative ?? []) offenders.push(`page-relative resource URL: ${m}`)
  for (const m of log.headFetch ?? []) offenders.push(`head resource at the reached address: ${m}`)
  const offProduction = origin.hostname !== ANALYTICS_SITE_HOST
  for (const c of log.console ?? []) {
    const rum = c.at === RUM || (c.text.includes(RUM) && /CORS|Access-Control-Allow-Origin/.test(c.text))
    if (offProduction && rum) discounted.push(`${c.text.slice(0, 120)} @ ${c.at}`)
    else if (ytPlayerPolicy(c)) playerPolicy.push(`${c.text.slice(0, 160)} @ ${c.at}`)
    // the browser's own line for a discounted answer: that exact text, at that URL, once per discounted answer
    else if (FAILED_LOAD_404.test(c.text) && served.get(c.at) > 0) {
      served.set(c.at, served.get(c.at) - 1)
      notReady.push(`console: ${c.text.slice(0, 120)} @ ${c.at}`)
    } else offenders.push(`console error: ${c.text.slice(0, 300)}${c.at ? ` @ ${c.at}` : ""}`)
  }
  for (const e of log.pageErrors ?? []) offenders.push(`uncaught page error: ${e}`)
  if (!log.navigated) offenders.push(`the app never moved the address bar (still ${log.finalPath ?? "?"}): the client-side navigation was not exercised`)
  if (!log.played) offenders.push(`no move was played (${log.playError ?? "no hand dealt"}): the roll was not exercised`)
  if (!(log.headChecked >= 4)) offenders.push(`only ${log.headChecked ?? 0} same-origin head resources were checked; expected >= 4`)
  return { offenders, discounted, playerPolicy, notReady, offProduction }
}

/** ONE journey in a browser of its own -> everything it saw. `launch` is injectable, so a test needs no browser. */
export async function run(originArg, { launch } = {}) {
  launch ??= async () => (await import("playwright")).chromium.launch({ headless: true })
  const origin = new URL(originArg).origin
  const log = { origin, violations: [], responses: [], failed: [], console: [], pageErrors: [] }
  const browser = await launch()
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    await ctx.addInitScript(() => {
      window.__cspSeen = []
      document.addEventListener(
        "securitypolicyviolation",
        (e) => window.__cspSeen.push({ dir: e.effectiveDirective, blocked: e.blockedURI, src: e.sourceFile }),
        true,
      )
    })
    const page = await ctx.newPage()
    // A same-origin error answer also records what it WAS (NOT-READY, below): our CSP or none, our document or not, its
    // title and its cf-ray. An unreadable body records marker null, which is never the platform's signature (fails closed).
    const bodies = []
    page.on("response", (r) => {
      const rec = { status: r.status(), url: r.url() }
      log.responses.push(rec)
      let own = false
      try {
        own = new URL(rec.url).origin === origin
      } catch {}
      if (rec.status >= 400 && own) bodies.push(describeAnswer(rec, r.headers(), () => r.text()))
    })
    page.on("requestfailed", (r) => log.failed.push({ url: r.url(), err: r.failure()?.errorText ?? "?" }))
    page.on("console", (m) => {
      if (m.type() === "error") log.console.push({ text: m.text(), at: m.location().url || "" })
    })
    page.on("pageerror", (e) => log.pageErrors.push(String(e).slice(0, 300)))
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const drain = async () => {
      try {
        log.violations.push(...(await page.evaluate(() => window.__cspSeen.splice(0))))
      } catch {}
    }

    const doc = await page.goto(origin + "/", { waitUntil: "load", timeout: 60000 })
    log.csp = doc?.headers()["content-security-policy-report-only"] ?? doc?.headers()["content-security-policy"] ?? ""
    // THE DOCUMENT IS THE PLATFORM'S 404 (journeys(), below): nothing of ours is on this page, so the journey ends here, not after
    // 75 s of waiting on it. The body is read from the page the browser shows: the network's copy may never settle (BODY_TIMEOUT_MS).
    if (doc && doc.status() >= 400) log.document = await describeAnswer({ status: doc.status(), url: doc.url() }, doc.headers(), () => page.content())
    if (platformNotReady(log.document)) {
      log.finalPath = new URL(page.url()).pathname
      log.playError = "the document was the platform's own 404"
      await Promise.allSettled(bodies)
      log.hosts = hostsOf(log)
      return log
    }
    const loadUrl = page.url()
    for (let i = 0; i < 45 && new URL(page.url()).pathname === "/"; i++) await sleep(1000)
    log.navigated = new URL(page.url()).pathname !== "/"
    log.finalPath = new URL(page.url()).pathname
    await drain()
    try {
      const card = page.locator("[data-tech]").first()
      await card.waitFor({ state: "visible", timeout: 30000 })
      await card.click()
      log.played = true
      await sleep(10000)
    } catch (e) {
      log.playError = String(e).split("\n")[0].slice(0, 160)
    }
    await drain()
    const dom = await page.evaluate(
      async ({ loadUrl, deep }) => {
        const SKIP = /^([a-z][a-z0-9+.-]*:|\/\/|\/|#)/i
        const relative = []
        const sel = "link[href],script[src],img[src],source[src],iframe[src],video[src],audio[src],embed[src],object[data],use[href]"
        for (const el of document.querySelectorAll(sel)) {
          const attr = el.hasAttribute("src") ? "src" : el.hasAttribute("data") ? "data" : "href"
          const raw = el.getAttribute(attr) || ""
          if (!raw || SKIP.test(raw)) continue
          if (new URL(raw, loadUrl).href !== new URL(raw, new URL(deep, loadUrl)).href)
            relative.push(`<${el.tagName.toLowerCase()} ${attr}="${raw}"> resolves to ${new URL(raw, new URL(deep, loadUrl)).pathname} at ${deep}`)
        }
        const heads = []
        for (const el of document.querySelectorAll('link[rel~="icon"][href],link[rel="stylesheet"][href],link[rel="manifest"][href],link[rel~="preload"][href],script[src]')) {
          const url = new URL(el.getAttribute(el.tagName === "SCRIPT" ? "src" : "href"), location.href)
          if (url.origin === location.origin) heads.push(url.href)
        }
        return { relative, heads, at: location.pathname }
      },
      { loadUrl, deep: DEEP_PROBE_PATH },
    )
    log.relative = dom.relative
    // Fetched OUTSIDE the page (page.request emits no page events), so a broken head resource is
    // reported once, here, and not again as a page response and a console error of our own making.
    log.headFetch = []
    log.headChecked = dom.heads.length
    for (const href of dom.heads) {
      const res = await page.request.get(href, { headers: { "cache-control": "no-cache" } })
      if (res.status() !== 200) log.headFetch.push(`${res.status()} ${new URL(href).pathname} (from ${dom.at})`)
    }
    await drain()
    await Promise.allSettled(bodies)
    log.hosts = hostsOf(log)
  } finally {
    await browser.close()
  }
  return log
}
const hostsOf = (log) => [...new Set(log.responses.map((r) => new URL(r.url).host))].sort()

/** The PostHog proxy's host, from the same POSTHOG_API_HOST the build's PostHog snippet uses, in any
 *  form the secret takes ("https://h/", "h"); "" when unset. */
export function proxyHost(env = process.env) {
  const raw = String(env.POSTHOG_API_HOST ?? "").trim()
  if (!raw) return ""
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase()
  } catch {
    return ""
  }
}

/** Replaces every whole occurrence of `host` with <posthog-proxy>, case-insensitively. */
export function redactor(host) {
  if (!host) return (text) => String(text)
  const re = new RegExp(`(?<![A-Za-z0-9.-])${host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9-])`, "gi")
  return (text) => String(text).replace(re, "<posthog-proxy>")
}

/** EVERY line this check prints, already redacted, plus its exit code. Pure, so a test can hold
 *  the whole output to the rule.
 *
 *  REDACTED (CONSOLE5, 2026-10-05): the first green run printed the hosts it saw, and the PostHog
 *  proxy's hostname went into a public Actions log. The repo keeps that name out on purpose (the
 *  CSP allows `*.bjjgraph.org` instead), and GitHub masks a secret only where its EXACT value
 *  appears, never the bare host inside it. So every line, offenders included, goes through one
 *  redactor here, and `main` prints nothing it did not get from this function. */
export function report(log, env = process.env) {
  const r = redactor(proxyHost(env))
  const { offenders, discounted, playerPolicy, notReady, offProduction } = classify(log)
  const out = [
    `[deployed-console] ${log.origin}: ${log.responses.length} responses from ${log.hosts.length} hosts ` +
      `(${log.hosts.join(" ")}); navigated to ${log.finalPath}; move played: ${!!log.played}; ` +
      `${log.headChecked} head resources fetched; CSP ${log.csp ? `present (${log.csp.split(";").length} directives)` : "ABSENT"}`,
  ]
  const err = []
  if (log.runs > 1 && !platformNotReady(log.document))
    out.push(`[deployed-console] the journey ran ${log.runs} times: the platform's own 404 came in place of the document ${log.runs - 1} time${log.runs > 2 ? "s" : ""}, and this verdict is the last journey's`)
  if (discounted.length)
    out.push(`[deployed-console] discounted ${discounted.length} console error(s): Cloudflare Web Analytics answers CORS only on ${ANALYTICS_SITE_HOST}, and this is ${new URL(log.origin).hostname}:\n  ${discounted.join("\n  ")}`)
  else if (offProduction) out.push("[deployed-console] the off-production RUM exception matched nothing")
  if (playerPolicy.length)
    out.push(`[deployed-console] discounted ${playerPolicy.length} console error(s) from YouTube's own player script (a third party's line, not ours): a ruled Permissions-Policy feature (${YT_PLAYER_DENIED_FEATURES.join(", ")}) its cross-origin embed is not granted, and we grant none to silence a log:\n  ${playerPolicy.join("\n  ")}`)
  else out.push("[deployed-console] the YouTube player Permissions-Policy exception matched nothing")
  if (notReady.length)
    out.push(`[deployed-console] discounted ${notReady.length} not-ready answer(s): the platform's own 404 on a fresh deployment (no CSP, not this site's document), each URL re-asked after the pass until it answered as our page ${READY_STREAK} times in a row:\n  ${notReady.join("\n  ")}`)
  else out.push("[deployed-console] the not-ready exception matched nothing")
  if (offenders.length) err.push(`[deployed-console] FAIL — ${offenders.length} offender(s):\n  ${offenders.join("\n  ")}`)
  else out.push("[deployed-console] OK — clean console, no CSP violation, no broken same-origin URL")
  return { out: out.map(r), err: err.map(r), code: offenders.length ? 1 : 0 }
}

// READINESS (CONSOLE-FLAKE, 2026-10-07). wrangler prints the per-deployment URL the moment the upload
// finishes, but Cloudflare serves it a little later: 4 of 5 dev deploys (runs 37556087454, 37562249240,
// 37569156104, 37572736399) read `HTTP 404: https://<hash>.bjjgraph.pages.dev/` with no CSP, and so failed
// all six of their offenders on a URL that answered 200 minutes later. The check was right to fail (it
// never passed on an empty run); it was asked too early. So the browser does not start until the URL
// answers like THIS site: HTTP 200, a CSP header (the not-ready 404 carries none), and the root-absolute
// /postscript.js every page loads. Bounded; every attempt printed; never ready FAILS BY NAME, never passes.
// One good answer still flapped in runs 37771464874 and 37869163633: READY then a browser root 404.
// The ~75.5 s until the failure log includes 45 s waiting for navigation and 30 s for a card.
// Require three consecutive READY verdicts, five seconds apart; any not-ready answer resets the streak.
export const READY_TIMEOUT_MS = 180_000
export const READY_MARKER = "/postscript.js"
const READY_STREAK = 3

/** One response -> is this our deployed document? Pure, so a test can hold it to the rule. */
export function readyVerdict(status, headers, body) {
  const h = Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))
  if (status !== 200) return { ready: false, why: `HTTP ${status}` }
  if (!h["content-security-policy-report-only"] && !h["content-security-policy"])
    return { ready: false, why: "HTTP 200 but no CSP header (not this site's document yet)" }
  if (!String(body ?? "").includes(READY_MARKER))
    return { ready: false, why: `HTTP 200 but the body does not load ${READY_MARKER}` }
  return { ready: true, why: "HTTP 200, CSP present, document loads " + READY_MARKER }
}

/** Polls `url` for a READY streak within `timeoutMs`. Injectable fetch, sleep and clock. */
export async function waitForReady(url, {
  fetchImpl = fetch,
  sleep = (ms) => new Promise((res) => setTimeout(res, ms)),
  now = () => Date.now(),
  timeoutMs = READY_TIMEOUT_MS,
  intervalMs = 5_000,
  log = (line) => console.log(line),
  label = "readiness",
} = {}) {
  const start = now()
  let attempts = 0
  let streak = 0
  let last = "no attempt made"
  for (;;) {
    attempts++
    let verdict
    try {
      const res = await fetchImpl(url, { redirect: "follow", headers: { "cache-control": "no-cache" } })
      const headers = {}
      res.headers.forEach((v, k) => (headers[k] = v))
      verdict = readyVerdict(res.status, headers, await res.text())
    } catch (e) {
      verdict = { ready: false, why: `request failed: ${e?.message ?? e}` }
    }
    last = verdict.why
    streak = verdict.ready ? streak + 1 : 0
    const waitedMs = now() - start
    const elapsed = Math.round(waitedMs / 1000)
    log(`[deployed-console] ${label} attempt ${attempts} at ${elapsed}s: ${verdict.ready ? "READY" : "not ready"} (${streak}/${READY_STREAK}): ${verdict.why}`)
    if (streak >= READY_STREAK && waitedMs <= timeoutMs) return { ready: true, attempts, waitedMs, last }
    if (waitedMs + intervalMs > timeoutMs) return { ready: false, attempts, waitedMs, last }
    await sleep(intervalMs)
  }
}

// NOT-READY ANSWERS DURING THE PASS (GATE1, 2026-12-01). Readiness on `/` does not prove the browser's later requests: a fresh
// deployment becomes ready request by request, not path by path. The SAME URL `/` answered 404, 200, 404, 200, 404, 404, 200,
// 200, 200 over 41 s (run 46669612873) and 200, 404, 200 (run 46734517285), and one run was READY three times from its first
// answer, then 404'd a page the browser asked for later (46684246854). In 100 dev deploys (13 Nov to 1 Dec), three failed this way,
// each on ONE position page the app's reader fetched right after landing (neural/src/reader.src.js `page`: the role page, then
// its hub) plus the browser's own console line for it; each URL answered 200 minutes later, and all three re-runs were green
// (44510591591, 46684246854, 46765698243; the last one's readiness went 200, 200, 404, 200 on `/` again). Proving more paths up front would only sample more answers, and the landing is the app's own draw.
// THE SIGNATURE, measured read-only: a deployment the edge does not know answers 404 with NO CSP header and the platform's own
// page ("Deployment Not Found", which does not load /postscript.js); OUR 404 carries our CSP (the _headers file and the
// middleware both set it) and loads /postscript.js. So: an answer with that signature is re-asked after the pass, by the same
// rule as readiness (READY_STREAK answers in a row that are our document, bounded), and is discounted, COUNTED and printed only
// if that URL then serves our page. Still an offender: our own 404 (it carries our CSP), any other status, an answer whose body
// could not be read, a URL that never serves our page within REASK_TIMEOUT_MS, a URL past the first REASK_MAX_URLS, and every
// console line but the browser's own "Failed to load resource ... 404" at a discounted URL, once per discounted answer.
// EVERY same-origin error answer prints these traits (CSP, document, title, cf-ray), ours included: the three failures above
// recorded only a status, so which answer the browser met there is not known; the next one will say.
export const REASK_TIMEOUT_MS = 60_000
export const REASK_MAX_URLS = 3
const FAILED_LOAD_404 = /^Failed to load resource: the server responded with a status of 404 \([^)]*\)$/

// A body read is BOUNDED: measured on the live preview (GATE1), one of four real 404 bodies Playwright was asked for never settled
// until the browser closed, and an unbounded wait for it would hang the deploy job until its timeout.
export const BODY_TIMEOUT_MS = 5_000

/** Records on `rec` what an answer WAS: our CSP or none (`csp`), our document or not (`marker`; null when the body could not
 *  be read within `timeoutMs`, which is never the signature), its title and cf-ray. `headers` as Playwright gives them. */
export async function describeAnswer(rec, headers, text, { timeoutMs = BODY_TIMEOUT_MS } = {}) {
  const h = Object.fromEntries(Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]))
  rec.csp = !!(h["content-security-policy-report-only"] || h["content-security-policy"])
  rec.ray = h["cf-ray"] ?? ""
  let timer
  try {
    const late = new Promise((_, reject) => (timer = setTimeout(() => reject(new Error("body not read in time")), timeoutMs)))
    const body = String(await Promise.race([Promise.resolve().then(text), late]))
    rec.marker = body.includes(READY_MARKER)
    rec.title = (body.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "").trim().slice(0, 80)
  } catch {
    rec.marker = null
  } finally {
    clearTimeout(timer)
  }
  return rec
}

/** One recorded same-origin error answer -> is it the platform's not-ready answer (404, no CSP, not our document)? Pure. */
export function platformNotReady(r) {
  return r?.status === 404 && r.csp === false && r.marker === false
}
function answerTraits(r) {
  return `${r.csp ? "our CSP" : "no CSP"}, ${r.marker ? `loads ${READY_MARKER}` : r.marker === false ? "not this site's document" : "body unread"}` +
    `${r.title ? `, title "${r.title}"` : ""}${r.ray ? `, cf-ray ${r.ray}` : ""}`
}

/** The distinct same-origin URLs whose answers carry the not-ready signature, first seen first. Pure. */
export function notReadyUrls(log) {
  const origin = new URL(log.origin).origin
  const urls = []
  for (const r of log.responses ?? []) {
    let own = false
    try {
      own = new URL(r.url).origin === origin
    } catch {}
    if (own && platformNotReady(r) && !urls.includes(r.url)) urls.push(r.url)
  }
  return urls
}

/** Re-asks the first REASK_MAX_URLS of them by the readiness rule; the rest are not re-asked, so they stay offenders. */
export async function reaskNotReady(log, { timeoutMs = REASK_TIMEOUT_MS, ...opts } = {}) {
  const out = []
  for (const url of notReadyUrls(log).slice(0, REASK_MAX_URLS))
    out.push({ url, ...(await waitForReady(url, { ...opts, timeoutMs, label: `re-ask ${new URL(url).pathname}:` })) })
  return out
}

// THE PLATFORM'S 404 IN PLACE OF THE DOCUMENT (29 Dec 2026). Twice in an hour (runs 52462614860, the preview, and 52468243563,
// production) `/` was READY three times in a row and the browser's own first request for it then got "Deployment Not Found". The
// journey waited 75 s on that empty page and failed with four offenders; the re-ask after it found our page at once. The red was
// right (nothing had been looked at) and said nothing about the site. So on that answer to the DOCUMENT, by the signature above and
// on nothing else, the WHOLE journey runs again in a new browser, each time after the readiness rule has held once more, at most
// JOURNEY_MAX_RUNS times; none starts later than JOURNEY_TIMEOUT_MS after the first one missed. The longest flap measured lasted
// 41 s (run 46669612873); four waits of 10 s at least and their journeys reach past it.
// The gate is as strict as it was: a pass is one full journey on our page (its CSP, the navigation, the move, the head resources).
// Never run again: a journey on our page, whatever it found; our own 404; an answer whose body was not read; any other status. When
// our page never comes it fails as before, and says how often it ran.
export const JOURNEY_MAX_RUNS = 5
export const JOURNEY_TIMEOUT_MS = 180_000

/** Runs the journey, and again while its document is the platform's not-ready answer -> the last journey's log, with `runs`. */
export async function journeys(origin, {
  runImpl = run,
  maxRuns = JOURNEY_MAX_RUNS,
  timeoutMs = JOURNEY_TIMEOUT_MS,
  now = () => Date.now(),
  log = (line) => console.log(line),
  ...opts
} = {}) {
  let first
  for (let runs = 1; ; runs++) {
    const seen = await runImpl(origin)
    seen.runs = runs
    if (!platformNotReady(seen.document)) return seen
    first ??= now()
    const left = timeoutMs - (now() - first)
    log(`[deployed-console] journey ${runs} of at most ${maxRuns}: the document was the platform's own 404 (${answerTraits(seen.document)}); this site was not looked at`)
    if (runs >= maxRuns || left <= 0) return seen
    const ready = await waitForReady(origin + "/", { ...opts, now, log, timeoutMs: left, label: `before journey ${runs + 1}:` })
    if (!ready.ready) return seen
  }
}

async function main() {
  const r = redactor(proxyHost())
  const originArg = process.argv[2]
  if (!originArg) {
    console.error("usage: node scripts/check_deployed_console.mjs <origin>")
    process.exit(2)
  }
  const origin = new URL(originArg).origin
  const ready = await waitForReady(origin + "/", { log: (line) => console.log(r(line)) })
  if (!ready.ready) {
    console.error(r(`[deployed-console] FAIL — deployment URL never became ready: ${origin}/ after ${ready.attempts} attempts over ${Math.round(ready.waitedMs / 1000)}s (last: ${ready.last})`))
    process.exit(1)
  }
  let log
  try {
    log = await journeys(origin, { log: (line) => console.log(r(line)) })
  } catch (e) {
    console.error(r(`[deployed-console] could not run against ${originArg}: ${e?.message ?? e}`))
    process.exit(2)
  }
  log.reasked = await reaskNotReady(log, { log: (line) => console.log(r(line)) })
  const { out, err, code } = report(log)
  for (const line of out) console.log(line)
  for (const line of err) console.error(line)
  process.exit(code)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main()
