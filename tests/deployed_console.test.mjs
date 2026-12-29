// scripts/check_deployed_console.mjs's verdict, pinned without a browser.
//
// The deployed check runs after both deploys against the real site. Its browser half cannot run in
// ci-validate, but its VERDICT (what is an offender, and the one exception) is a pure function, and
// that is where a quiet loosening would hide: a broadened exception, a skipped category, or a run
// that saw nothing and called it clean (CLAUDE.md §6.6). Each case below is one of those.
//
// MUTANTS (2026-10-05, each red by the test named): the RUM exception applied on production too ->
// "on production the RUM exception does not apply"; any CORS error discounted -> "...and nothing
// else is"; the never-navigated check removed -> "a run that never navigated..."; the missing-CSP
// check removed -> "no policy on the document..."; a third-party 404 counted -> "a same-origin 404
// fails...". No surviving mutant.
import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import { classify, ANALYTICS_SITE_HOST, proxyHost, redactor, report, readyVerdict, waitForReady, READY_MARKER, platformNotReady, notReadyUrls, reaskNotReady, describeAnswer, REASK_MAX_URLS, run, journeys, JOURNEY_MAX_RUNS, JOURNEY_TIMEOUT_MS } from "../scripts/check_deployed_console.mjs"

const CSP = "default-src 'self'; script-src 'self'; connect-src 'self'"
const clean = (origin, extra = {}) => ({
  origin,
  responses: [],
  hosts: [],
  csp: CSP,
  navigated: true,
  played: true,
  headChecked: 4,
  finalPath: "/Positions/Mount",
  ...extra,
})
const RUM = "https://cloudflareinsights.com/cdn-cgi/rum"
const rumErrors = (origin) => [
  { text: `Access to XMLHttpRequest at '${RUM}' from origin '${origin}' has been blocked by CORS policy: No 'Access-Control-Allow-Origin' header`, at: `${origin}/` },
  { text: "Failed to load resource: net::ERR_FAILED", at: RUM },
]

test("a clean run is clean", () => {
  assert.deepEqual(classify(clean("https://bjjgraph.org")).offenders, [])
})

test("each CSP violation is named by its blocked URL and directive", () => {
  const r = classify(clean("https://dev.bjjgraph.pages.dev", {
    violations: [{ dir: "script-src-elem", blocked: "https://proxy.example/static/array.js", src: "" }],
  }))
  assert.equal(r.offenders.length, 1)
  assert.match(r.offenders[0], /script-src-elem: https:\/\/proxy\.example\/static\/array\.js/)
})

test("no policy on the document is a failure, not a clean run", () => {
  assert.match(classify(clean("https://bjjgraph.org", { csp: "" })).offenders.join("\n"), /no CSP on the document/)
})

test("a same-origin 404 fails; a third-party 404 is not ours", () => {
  const r = classify(clean("https://bjjgraph.org", {
    responses: [
      { status: 404, url: "https://bjjgraph.org/Positions/static/icon.png" },
      { status: 404, url: "https://i.ytimg.com/vi/x/hqdefault.jpg" },
    ],
  }))
  assert.deepEqual(r.offenders, ["HTTP 404: https://bjjgraph.org/Positions/static/icon.png"])
})

test("a page-relative resource URL and a head fetch failure are named", () => {
  const r = classify(clean("https://bjjgraph.org", {
    relative: ['<link href="../static/icon.png"> resolves to /Positions/static/icon.png at /Positions/Side-Control/Bottom'],
    headFetch: ["404 /Positions/static/icon.png (from /Positions/Side-Control/Bottom)"],
  }))
  assert.equal(r.offenders.length, 2)
})

test("the Cloudflare RUM CORS errors are discounted off production, counted, and nothing else is", () => {
  const origin = "https://abc123.bjjgraph.pages.dev"
  const r = classify(clean(origin, { console: [...rumErrors(origin), { text: "TypeError: x is undefined", at: `${origin}/postscript.js` }] }))
  assert.equal(r.discounted.length, 2)
  assert.equal(r.offenders.length, 1)
  assert.match(r.offenders[0], /TypeError/)
  // the exception names the RUM endpoint: an unrelated CORS failure is NOT discounted
  const other = classify(clean(origin, { console: [{ text: "Access to fetch at 'https://api.example/x' has been blocked by CORS policy", at: `${origin}/` }] }))
  assert.equal(other.discounted.length, 0)
  assert.equal(other.offenders.length, 1)
})

test("on production the RUM exception does not apply", () => {
  const origin = `https://${ANALYTICS_SITE_HOST}`
  const r = classify(clean(origin, { console: rumErrors(origin) }))
  assert.equal(r.discounted.length, 0)
  assert.equal(r.offenders.length, 2)
})

test("a run that never navigated, never played, or checked too few head resources is not clean", () => {
  const r = classify(clean("https://bjjgraph.org", { navigated: false, played: false, headChecked: 1, finalPath: "/" }))
  assert.equal(r.offenders.length, 3)
})

// ── THE YOUTUBE PLAYER'S PERMISSIONS-POLICY LINE (v1.281.1, 2026-11-16, run 43870539526) ─────────────
// The exception is the conjunction of a LOCATION (the player's own base.js: /s/player/<build>/<variant>.vflset/<locale>/base.js
// on https://www.youtube.com) and a TEXT naming a RULED feature ("Permissions policy violation: compute-pressure is not allowed"),
// on every origin. Narrowed by the reader of #424 (STAR3-R1): a feature we grant (picture-in-picture, in our `allow` and header)
// and the widget API's location (it runs in OUR document) are offenders. MUTANTS (v1.281.1), each red by a case named below,
// a neutral control green; the table is in the PR: the reader's R1 location by substring, R2 text dropped, R3 the exception
// returning before the offender list is built, R4 a player line clearing earlier offenders, R5 path dropped, R6 host by
// endsWith("youtube.com"), R7 host only (http and any port), R8 text by includes, R9 not printed, R10 off production only;
// F1 any feature (the first version's text test), F2 any file under /s/player/ (its path test); and the reader's re-read
// (STAR3-R2): F3 any file ending in base.js under /s/player/, F4 the feature found anywhere after the prefix, F5 the feature
// name without " is not allowed", each red at its own case.
const YT_LINE = { text: "Permissions policy violation: compute-pressure is not allowed in this document.", at: "https://www.youtube.com/s/player/fad7e4e9/player_embed.vflset/en_US/base.js" }

test("the YouTube player's Permissions-Policy line is discounted, on production too, and nothing is hidden by it", () => {
  for (const origin of ["https://abc123.bjjgraph.pages.dev", `https://${ANALYTICS_SITE_HOST}`]) {
    const r = classify(clean(origin, { console: [YT_LINE] }))
    assert.deepEqual(r.offenders, [], `${origin}: the player's line is not an offender`)
    assert.equal(r.playerPolicy.length, 1, `${origin}: ...and it is COUNTED`)
    assert.equal(r.discounted.length, 0, `${origin}: ...as the player's, not as Cloudflare's`)
  }
})

test("the YouTube exception: a feature WE grant, at the player's own base.js, is an offender (a header regression of ours)", () => {
  for (const origin of ["https://abc123.bjjgraph.pages.dev", `https://${ANALYTICS_SITE_HOST}`]) {
    const r = classify(clean(origin, { console: [{ text: "Permissions policy violation: picture-in-picture is not allowed in this document.", at: "https://www.youtube.com/s/player/fad7e4e9/player_embed.vflset/pt_PT/base.js" }] }))
    assert.equal(r.offenders.length, 1, `${origin}: picture-in-picture is ours to grant`)
    assert.equal(r.playerPolicy.length, 0)
  }
  // ...while the ruled feature from another build and locale of the same file is still the player's
  const other = classify(clean("https://bjjgraph.org", { console: [{ text: YT_LINE.text, at: "https://www.youtube.com/s/player/0b1c2d3e/player_embed.vflset/pt_PT/base.js" }] }))
  assert.deepEqual(other.offenders, [])
  assert.equal(other.playerPolicy.length, 1)
})

test("the YouTube exception: the ruled line from the widget API script (it runs in OUR document) is an offender", () => {
  const r = classify(clean("https://bjjgraph.org", { console: [{ text: YT_LINE.text, at: "https://www.youtube.com/s/player/fad7e4e9/www-widgetapi.vflset/www-widgetapi.js" }] }))
  assert.equal(r.offenders.length, 1)
  assert.equal(r.playerPolicy.length, 0)
})

const YT_PATH = "/s/player/fad7e4e9/player_embed.vflset/en_US/base.js"
const offendsNotDiscounted = (cases, why) => {
  for (const c of cases) {
    const r = classify(clean("https://abc123.bjjgraph.pages.dev", { console: [c] }))
    assert.equal(r.offenders.length, 1, `${why}: "${c.text.slice(0, 40)}" @ ${c.at}`)
    assert.equal(r.playerPolicy.length, 0)
  }
}

test("the YouTube exception (R6): a host that only ENDS in youtube.com is an offender", () => {
  offendsNotDiscounted([{ text: YT_LINE.text, at: `https://notyoutube.com${YT_PATH}` }, { text: YT_LINE.text, at: `https://www.notyoutube.com${YT_PATH}` }], "not YouTube's host")
})

test("the YouTube exception (R7): YouTube's host over http, or on another port, is an offender", () => {
  offendsNotDiscounted([{ text: YT_LINE.text, at: `http://www.youtube.com${YT_PATH}` }, { text: YT_LINE.text, at: `https://www.youtube.com:8443${YT_PATH}` }], "not YouTube's origin")
})

test("the YouTube exception (R8): the ruled text anywhere but at the START of the line is an offender", () => {
  offendsNotDiscounted([{ text: `Uncaught Error: ${YT_LINE.text}`, at: YT_LINE.at }], "not the player's own line")
})

test("the YouTube exception (F3): a base.js one folder deeper, or a file that only ends in base.js, is an offender", () => {
  offendsNotDiscounted([
    { text: YT_LINE.text, at: "https://www.youtube.com/s/player/fad7e4e9/player_embed.vflset/en_US/x/base.js" },
    { text: YT_LINE.text, at: "https://www.youtube.com/s/player/fad7e4e9/player_embed.vflset/en_US/xbase.js" },
  ], "not the player's own base.js")
})

test("the YouTube exception (F4): the ruled feature named after ANOTHER feature is an offender", () => {
  offendsNotDiscounted([{ text: "Permissions policy violation: picture-in-picture, compute-pressure is not allowed in this document.", at: YT_LINE.at }], "the line names another feature first")
})

test("the YouTube exception (F5): a feature whose name only BEGINS with the ruled one is an offender", () => {
  offendsNotDiscounted([{ text: "Permissions policy violation: compute-pressure-ext is not allowed in this document.", at: YT_LINE.at }], "not the ruled feature")
})

test("the YouTube exception: the same text from OUR origin is an offender", () => {
  const origin = `https://${ANALYTICS_SITE_HOST}`
  for (const at of [`${origin}/static/neural/app/neural.js`, `${origin}/`, ""]) {
    const r = classify(clean(origin, { console: [{ text: YT_LINE.text, at }] }))
    assert.equal(r.offenders.length, 1, `the text alone is not the exception (at "${at}")`)
    assert.equal(r.playerPolicy.length, 0)
  }
})

test("the YouTube exception: any other error from the player is an offender, and so is a lookalike host", () => {
  const origin = "https://abc123.bjjgraph.pages.dev"
  const others = [
    { text: "Uncaught TypeError: Cannot read properties of undefined (reading 'x')", at: YT_LINE.at },
    { text: "Failed to load resource: the server responded with a status of 403 ()", at: YT_LINE.at },
    { text: YT_LINE.text, at: "https://www.youtube.com/embed/abcdefghijk" },
    { text: YT_LINE.text, at: "https://www.youtube.com.evil.test/s/player/fad7e4e9/base.js" },
    { text: YT_LINE.text, at: "https://evil.test/www.youtube.com/s/player/fad7e4e9/base.js" },
  ]
  const r = classify(clean(origin, { console: others }))
  assert.equal(r.offenders.length, others.length, r.offenders.join("\n"))
  assert.equal(r.playerPolicy.length, 0)
  // and a CSP violation from the player is not a console line at all: still an offender
  const csp = classify(clean(origin, { violations: [{ dir: "frame-src", blocked: "https://www.youtube.com/embed/x", src: YT_LINE.at }], console: [YT_LINE] }))
  assert.equal(csp.offenders.length, 1)
  assert.match(csp.offenders[0], /^CSP frame-src/)
})

test("the YouTube exception is counted and printed with its reason, and says so when it matched nothing", () => {
  const log = clean("https://bjjgraph.org", { console: [YT_LINE, YT_LINE] })
  const res = report(log, {})
  assert.equal(res.code, 0)
  const out = res.out.join("\n")
  assert.match(out, /discounted 2 console error\(s\) from YouTube's own player script \(a third party's line, not ours\): a ruled Permissions-Policy feature \(compute-pressure\)/)
  assert.ok(out.includes(YT_LINE.at), "each discounted line is printed with its location")
  assert.match(report(clean("https://bjjgraph.org"), {}).out.join("\n"), /the YouTube player Permissions-Policy exception matched nothing/)
  // and an offender beside it still fails the run
  assert.equal(report(clean("https://bjjgraph.org", { console: [YT_LINE, { text: "TypeError: x", at: "https://bjjgraph.org/x.js" }] }), {}).code, 1)
})

// ── REDACTION (CONSOLE5, 2026-10-05) ───────────────────────────────────────────────────────────
// The first green deploy printed the PostHog proxy's hostname into a public Actions log. A FAKE host
// stands in for it here, never the real one. MUTANTS, each red by the test named: report() returns
// its lines unredacted -> "no line of the whole output..."; stderr left unredacted -> same test, the
// offender line; the redactor case-sensitive -> "the redactor replaces whole hosts..."; proxyHost
// returning the raw secret instead of its host -> "proxyHost reads every form...". No survivor.
const FAKE = "telemetry.example.org"
const PROXY_ENV = { POSTHOG_API_HOST: `https://${FAKE}/` }

test("proxyHost reads every form the secret may take, and nothing when unset", () => {
  assert.equal(proxyHost(PROXY_ENV), FAKE)
  assert.equal(proxyHost({ POSTHOG_API_HOST: "Telemetry.Example.org" }), FAKE)
  assert.equal(proxyHost({ POSTHOG_API_HOST: `${FAKE}:8443` }), FAKE)
  assert.equal(proxyHost({}), "")
  assert.equal(proxyHost({ POSTHOG_API_HOST: "  " }), "")
})

test("the redactor replaces whole hosts, any case, and nothing else", () => {
  const r = redactor(FAKE)
  assert.equal(r(`https://${FAKE}/static/array.js`), "https://<posthog-proxy>/static/array.js")
  assert.equal(r("TELEMETRY.example.org"), "<posthog-proxy>")
  assert.equal(r(`x${FAKE} ${FAKE}.evil.test`), `x${FAKE} <posthog-proxy>.evil.test`)
  assert.equal(r("fonts.gstatic.com bjjgraph.org"), "fonts.gstatic.com bjjgraph.org")
  assert.equal(redactor("")("anything at all"), "anything at all")
})

test("no line of the whole output carries the proxy host: hosts list, offenders, discounted errors", () => {
  const origin = "https://abc123.bjjgraph.pages.dev"
  const log = clean(origin, {
    responses: [{ status: 200, url: `https://${FAKE}/static/array.js` }],
    hosts: ["abc123.bjjgraph.pages.dev", FAKE, "fonts.gstatic.com"],
    violations: [{ dir: "connect-src", blocked: `https://${FAKE}/flags/?v=2`, src: `https://${FAKE}/static/array.js` }],
    console: [{ text: `TypeError at https://${FAKE.toUpperCase()}/x.js`, at: `https://${FAKE}/x.js` }],
  })
  const res = report(log, PROXY_ENV)
  const all = [...res.out, ...res.err].join("\n")
  assert.equal(res.code, 1, "the offenders still fail the check")
  assert.doesNotMatch(all, /telemetry\.example\.org/i, "the proxy host leaked into the output")
  assert.match(res.out.join("\n"), /<posthog-proxy>/, "the hosts line names the proxy only as <posthog-proxy>")
  assert.match(res.err.join("\n"), /<posthog-proxy>/, "the offender lines name the proxy only as <posthog-proxy>")
  // control: the same log without the secret DOES print the host, so the assertion above is not vacuous
  assert.match([...report(log, {}).out, ...report(log, {}).err].join("\n"), /telemetry\.example\.org/)
})

// ── READINESS (CONSOLE-FLAKE, 2026-10-07) ──────────────────────────────────────────────────────
// 4 of 5 dev deploys hit the fresh per-deploy URL before Cloudflare served it: one 404, no CSP. These
// cases drive waitForReady with a SIMULATED server and a fake clock, so no network and no real waiting.
// MUTANTS, each red by the test named: waitForReady returning ready on its first attempt whatever the
// answer ("no wait"), or READY_STREAK = 1 -> "flapping readiness waits for three consecutive good answers"; readyVerdict ignoring the CSP header ->
// "a 200 without a CSP header is not ready"; the timeout never firing -> the run times out INSIDE "never ready gives up, by name" (an endless
// wait is that claim failing; node:test then reports the file, not the case).
const CSP_H = { "content-security-policy-report-only": "default-src 'self'" }
const OUR_DOC = `<html><head><script src="${READY_MARKER}"></script></head></html>`
function fakeServer(answers) {
  let i = 0
  const calls = []
  const fetchImpl = async (url) => {
    calls.push(url)
    const a = answers[Math.min(i++, answers.length - 1)]
    if (a instanceof Error) throw a
    return { status: a.status, headers: new Map(Object.entries(a.headers ?? {})), text: async () => a.body ?? "" }
  }
  return { fetchImpl, calls }
}
function fakeClock() {
  let t = 0
  return { now: () => t, sleep: async (ms) => { t += ms } }
}

test("readyVerdict: only a 200 that carries a CSP and loads /postscript.js is this site", () => {
  assert.equal(readyVerdict(404, {}, "").ready, false)
  assert.equal(readyVerdict(200, {}, OUR_DOC).ready, false)
  assert.equal(readyVerdict(200, CSP_H, "<html>placeholder</html>").ready, false)
  assert.equal(readyVerdict(200, { "Content-Security-Policy-Report-Only": "x" }, OUR_DOC).ready, true, "header names are case-insensitive")
})

test("a 200 without a CSP header is not ready (the not-ready Cloudflare answer carried none)", () => {
  const v = readyVerdict(200, {}, OUR_DOC)
  assert.equal(v.ready, false)
  assert.match(v.why, /no CSP/)
})

test("flapping readiness waits for three consecutive good answers", async () => {
  const good = { status: 200, headers: CSP_H, body: OUR_DOC }
  const srv = fakeServer([{ status: 404 }, good, { status: 404 }, good, good, good])
  const clock = fakeClock(); const lines = []
  const r = await waitForReady("https://abc.bjjgraph.pages.dev/", { ...clock, fetchImpl: srv.fetchImpl, log: (l) => lines.push(l) })
  assert.equal(r.ready, true)
  assert.equal(r.attempts, 6, "one good answer must not launch the browser")
  assert.equal(srv.calls.length, 6)
  assert.equal(r.waitedMs, 25_000)
  assert.deepEqual(lines.map((line) => line.match(/(?:not ready|READY) \(\d\/3\)/)?.[0]), [
    "not ready (0/3)", "READY (1/3)", "not ready (0/3)", "READY (1/3)", "READY (2/3)", "READY (3/3)",
  ], "every attempt reports its streak, including the reset")
})

test("a refused connection resets an otherwise ready streak", async () => {
  const good = { status: 200, headers: CSP_H, body: OUR_DOC }
  const srv = fakeServer([good, good, new Error("ECONNRESET"), good])
  const r = await waitForReady("https://abc.bjjgraph.pages.dev/", { ...fakeClock(), fetchImpl: srv.fetchImpl, log: () => {} })
  assert.equal(r.ready, true)
  assert.equal(r.attempts, 6)
})

test("an immediately healthy URL needs exactly three attempts", async () => {
  const srv = fakeServer([{ status: 200, headers: CSP_H, body: OUR_DOC }])
  const r = await waitForReady("https://abc.bjjgraph.pages.dev/", { ...fakeClock(), fetchImpl: srv.fetchImpl, log: () => {} })
  assert.equal(r.ready, true)
  assert.equal(r.attempts, 3)
  assert.equal(srv.calls.length, 3)
  assert.equal(r.waitedMs, 10_000)
})

test("a streak that never reaches three inside the bound fails even after good answers", async () => {
  const good = { status: 200, headers: CSP_H, body: OUR_DOC }
  const srv = fakeServer([good, good, { status: 404 }, good, good])
  const r = await waitForReady("https://abc.bjjgraph.pages.dev/", { ...fakeClock(), fetchImpl: srv.fetchImpl, timeoutMs: 20_000, log: () => {} })
  assert.equal(r.ready, false)
  assert.equal(r.attempts, 5)
  assert.equal(r.waitedMs, 20_000)
})

test("a third good answer arriving after the deadline is not ready", async () => {
  const srv = fakeServer([{ status: 200, headers: CSP_H, body: OUR_DOC }])
  const clock = fakeClock()
  const r = await waitForReady("https://abc.bjjgraph.pages.dev/", { ...clock, timeoutMs: 10_000, log: () => {}, fetchImpl: async (url) => {
    if (srv.calls.length === 2) await clock.sleep(1)
    return srv.fetchImpl(url)
  } })
  assert.equal(r.ready, false)
  assert.equal(r.attempts, 3)
})

test("never ready gives up, by name, inside its bound, and never reports ready", async () => {
  const srv = fakeServer([{ status: 404 }])
  const lines = []
  const r = await waitForReady("https://abc.bjjgraph.pages.dev/", { ...fakeClock(), fetchImpl: srv.fetchImpl, timeoutMs: 30_000, intervalMs: 5_000, log: (l) => lines.push(l) })
  assert.equal(r.ready, false)
  assert.ok(r.attempts >= 2 && r.waitedMs <= 30_000, `attempts ${r.attempts}, waited ${r.waitedMs}`)
  assert.equal(r.last, "HTTP 404")
  assert.equal(lines.length, r.attempts, "every attempt is printed")
})

// ── NOT-READY ANSWERS DURING THE PASS (GATE1, 2026-12-01) ─────────────────────────────────────────
// Three of 100 dev deploys failed on ONE position page the app's reader fetched right after landing, a 404 that answered 200
// minutes later (runs 44510591591, 46684246854, 46765698243); readiness on `/` had flapped 404/200 on the same URL in others.
// The platform's own answer for a deployment the edge does not know: 404, no CSP, "Deployment Not Found". Ours: our CSP, and it
// loads /postscript.js. MUTANTS (GATE1), each red by the case named: eligibility ignoring the CSP -> "OUR 404 ... fails by name";
// ignoring the body -> "platformNotReady" and the header-lost case; discounting on any re-ask, or with none -> "a not-ready answer
// whose URL never serves"; the console line by text anywhere, unlimited, or any text at the URL -> "the console exception is that
// exact line"; the re-ask unbounded -> "the re-ask is bounded"; a re-ask that reports served whatever it saw -> "a REAL missing
// page"; another origin's answer re-asked -> "notReadyUrls"; the matched-nothing line dropped -> "says so when it matched nothing";
// an enforced CSP not read, or an unreadable body read as not ours -> "describeAnswer records…"; the body read unbounded ->
// "describeAnswer is bounded" (measured live: one real 404 body never settled until the browser closed).
// Not pinned here: main() calling the re-ask at all. Without it nothing is discounted and the gate fails as before (closed).
const NR_ORIGIN = "https://f06d1edb.bjjgraph.pages.dev"
const HUB = `${NR_ORIGIN}/Positions/Mount`
const TOP = `${NR_ORIGIN}/Positions/Mount/Top`
const PLATFORM_404 = { status: 404, url: HUB, csp: false, marker: false, title: "Deployment Not Found", ray: "a635d07ebbeb3b29-IAD" }
const OUR_404 = { status: 404, url: HUB, csp: true, marker: true, title: "Not Found" }
const LOAD_404 = { text: "Failed to load resource: the server responded with a status of 404 ()", at: HUB }
const servedAfter = (url) => ({ url, ready: true, attempts: 3, waitedMs: 10_000, last: "HTTP 200, CSP present, document loads /postscript.js" })
const neverServed = (url) => ({ url, ready: false, attempts: 12, waitedMs: 55_000, last: "HTTP 404" })
const GOOD = { status: 200, headers: CSP_H, body: OUR_DOC }
const OUR_404_ANSWER = { status: 404, headers: CSP_H, body: `<html><head><title>Not Found</title><script src="${READY_MARKER}"></script></head></html>` }

test("describeAnswer records the platform's page and ours apart, and an unreadable body as unknown", async () => {
  const platform = await describeAnswer({ status: 404, url: HUB }, { "content-type": "text/html", "cf-ray": "a635d07ebbeb3b29-IAD" },
    async () => '<!DOCTYPE html><html><head><title>Deployment Not Found</title></head><body>Nothing is here yet</body></html>')
  assert.deepEqual(platform, { status: 404, url: HUB, csp: false, ray: "a635d07ebbeb3b29-IAD", marker: false, title: "Deployment Not Found" })
  assert.equal(platformNotReady(platform), true)
  const ours = await describeAnswer({ status: 404, url: HUB }, { "Content-Security-Policy-Report-Only": "default-src 'self'" }, async () => OUR_404_ANSWER.body)
  assert.equal(ours.csp, true, "header names in any case")
  assert.equal(ours.marker, true)
  assert.equal(platformNotReady(ours), false)
  const enforced = await describeAnswer({ status: 404, url: HUB }, { "content-security-policy": "default-src 'self'" }, async () => "")
  assert.equal(platformNotReady(enforced), false, "an enforced CSP is ours too")
  const unread = await describeAnswer({ status: 404, url: HUB }, {}, async () => { throw new Error("No resource with given identifier found") })
  assert.equal(unread.marker, null)
  assert.equal(platformNotReady(unread), false)
})

test("describeAnswer is bounded: a body that never arrives is recorded as unread, and the answer stays an offender", async () => {
  // measured on the live preview: one real 404 body never settled until the browser closed
  const never = () => new Promise(() => {})
  let guard
  const r = await Promise.race([
    describeAnswer({ status: 404, url: HUB }, { "cf-ray": "x" }, never, { timeoutMs: 20 }),
    new Promise((res) => (guard = setTimeout(() => res("hung"), 2000))),
  ])
  clearTimeout(guard)
  assert.notEqual(r, "hung", "the body wait must end by itself")
  assert.equal(r.marker, null)
  assert.equal(platformNotReady(r), false)
  assert.deepEqual(classify(clean(NR_ORIGIN, { responses: [r], reasked: [servedAfter(HUB)] })).offenders, [`HTTP 404: ${HUB} (no CSP, body unread, cf-ray x)`])
})

test("platformNotReady: only a 404 with no CSP whose body was read and is not our document", () => {
  assert.equal(platformNotReady(PLATFORM_404), true)
  assert.equal(platformNotReady(OUR_404), false, "our 404 page")
  assert.equal(platformNotReady({ ...PLATFORM_404, csp: true }), false, "our CSP")
  assert.equal(platformNotReady({ ...PLATFORM_404, marker: true }), false, "our document with its header lost")
  assert.equal(platformNotReady({ ...PLATFORM_404, marker: null }), false, "a body that could not be read")
  assert.equal(platformNotReady({ ...PLATFORM_404, status: 500 }), false, "another status")
  assert.equal(platformNotReady({ status: 404, url: HUB }), false, "nothing recorded about the answer")
})

test("the platform's not-ready 404, re-asked and then served as our page, is discounted with its console line, counted and printed", () => {
  const log = clean(NR_ORIGIN, { responses: [PLATFORM_404], console: [LOAD_404], reasked: [servedAfter(HUB)] })
  const r = classify(log)
  assert.deepEqual(r.offenders, [])
  assert.equal(r.notReady.length, 2, "the answer and the browser's line for it")
  const res = report(log, {})
  assert.equal(res.code, 0)
  const out = res.out.join("\n")
  assert.match(out, /discounted 2 not-ready answer\(s\): the platform's own 404/)
  assert.ok(out.includes(`HTTP 404: ${HUB} (no CSP, not this site's document, title "Deployment Not Found", cf-ray a635d07ebbeb3b29-IAD); re-asked: our page 3 times in a row`), out)
})

test("OUR 404 (it carries our CSP, or loads our document) fails by name, even if the same URL serves a moment later", () => {
  // our page; our page with its header lost; our CSP over a body that is not our document (the middleware ran, so it is ours)
  for (const ours of [OUR_404, { ...OUR_404, csp: false }, { ...OUR_404, marker: false, title: "" }]) {
    const r = classify(clean(NR_ORIGIN, { responses: [ours], console: [LOAD_404], reasked: [servedAfter(HUB)] }))
    assert.equal(r.offenders.length, 2, r.offenders.join("\n"))
    assert.ok(r.offenders[0].startsWith(`HTTP 404: ${HUB} (`), r.offenders[0])
    assert.doesNotMatch(r.offenders[0], /re-asked/)
    assert.match(r.offenders[1], /^console error: Failed to load resource/)
    assert.equal(r.notReady.length, 0)
  }
})

test("a not-ready answer whose URL never serves our page, or was not re-asked, fails by name and says why", () => {
  const never = classify(clean(NR_ORIGIN, { responses: [PLATFORM_404], console: [LOAD_404], reasked: [neverServed(HUB)] }))
  assert.equal(never.offenders.length, 2)
  assert.equal(never.offenders[0], `HTTP 404: ${HUB} (no CSP, not this site's document, title "Deployment Not Found", cf-ray a635d07ebbeb3b29-IAD; re-asked 12 times over 55s and never answered as our page: HTTP 404)`)
  assert.equal(never.notReady.length, 0)
  const none = classify(clean(NR_ORIGIN, { responses: [PLATFORM_404], console: [LOAD_404] }))
  assert.equal(none.offenders.length, 2)
  assert.match(none.offenders[0], /; not re-asked\)$/)
})

test("the console exception is that exact line, at that URL, once per discounted answer", () => {
  // the lines that must NOT be discounted come first, while the answer's allowance is still unspent
  const r = classify(clean(NR_ORIGIN, {
    responses: [PLATFORM_404],
    reasked: [servedAfter(HUB)],
    console: [
      { text: LOAD_404.text, at: TOP }, // the same text at another URL
      { text: "TypeError: x is undefined", at: HUB }, // another text at the URL
      { text: "Failed to load resource: the server responded with a status of 500 ()", at: HUB },
      LOAD_404,
      LOAD_404, // a second line for one answer
    ],
  }))
  assert.deepEqual(r.notReady.slice(1), [`console: ${LOAD_404.text} @ ${HUB}`])
  assert.deepEqual(r.offenders, [
    `console error: ${LOAD_404.text} @ ${TOP}`,
    `console error: TypeError: x is undefined @ ${HUB}`,
    `console error: Failed to load resource: the server responded with a status of 500 () @ ${HUB}`,
    `console error: ${LOAD_404.text} @ ${HUB}`,
  ])
  // and one line per answer: two answers at one URL allow two lines
  const two = classify(clean(NR_ORIGIN, { responses: [PLATFORM_404, PLATFORM_404], reasked: [servedAfter(HUB)], console: [LOAD_404, LOAD_404] }))
  assert.deepEqual(two.offenders, [])
  assert.equal(two.notReady.length, 4)
})

test("the not-ready exception says so when it matched nothing", () => {
  assert.match(report(clean(NR_ORIGIN), {}).out.join("\n"), /the not-ready exception matched nothing/)
})

test("notReadyUrls: the distinct same-origin URLs with the signature, first seen first", () => {
  const log = clean(NR_ORIGIN, {
    responses: [
      { status: 200, url: `${NR_ORIGIN}/` },
      PLATFORM_404,
      { ...PLATFORM_404, url: TOP },
      PLATFORM_404,
      { ...OUR_404, url: `${NR_ORIGIN}/Positions/Gone` },
      { ...PLATFORM_404, url: "https://other.example/Positions/Mount" },
    ],
  })
  assert.deepEqual(notReadyUrls(log), [HUB, TOP])
})

test("a REAL missing page fails by name: seen as our 404 it is never re-asked; seen as not-ready, its re-ask finds our 404", async () => {
  const gone = `${NR_ORIGIN}/Positions/Gone`
  // the browser saw our 404: nothing to re-ask
  const ours = clean(NR_ORIGIN, { responses: [{ ...OUR_404, url: gone }], console: [{ ...LOAD_404, at: gone }] })
  const quiet = fakeServer([OUR_404_ANSWER])
  ours.reasked = await reaskNotReady(ours, { ...fakeClock(), fetchImpl: quiet.fetchImpl, log: () => {} })
  assert.equal(quiet.calls.length, 0)
  assert.equal(report(ours, {}).code, 1)
  assert.ok(report(ours, {}).err.join("\n").includes(`HTTP 404: ${gone} (our CSP, loads ${READY_MARKER}, title "Not Found")\n`), report(ours, {}).err.join("\n"))
  // the browser met the platform's answer, but once the deployment is ready the page is our 404, every time
  const flap = clean(NR_ORIGIN, { responses: [{ ...PLATFORM_404, url: gone }], console: [{ ...LOAD_404, at: gone }] })
  const srv = fakeServer([OUR_404_ANSWER])
  flap.reasked = await reaskNotReady(flap, { ...fakeClock(), fetchImpl: srv.fetchImpl, log: () => {} })
  assert.equal(flap.reasked.length, 1)
  assert.equal(flap.reasked[0].ready, false)
  assert.ok(srv.calls.length >= 3 && srv.calls.every((u) => u === gone), srv.calls.join(" "))
  const res = report(flap, {})
  assert.equal(res.code, 1)
  assert.match(res.err.join("\n"), /HTTP 404: https:\/\/f06d1edb\.bjjgraph\.pages\.dev\/Positions\/Gone \(no CSP.*never answered as our page: HTTP 404\)/)
})

test("the re-ask follows the readiness rule: a flap resets it, and our page three times in a row serves the URL", async () => {
  const log = clean(NR_ORIGIN, { responses: [PLATFORM_404], console: [LOAD_404] })
  const srv = fakeServer([{ status: 404 }, GOOD, { status: 404 }, GOOD, GOOD, GOOD])
  const lines = []
  log.reasked = await reaskNotReady(log, { ...fakeClock(), fetchImpl: srv.fetchImpl, log: (l) => lines.push(l) })
  assert.equal(log.reasked[0].ready, true)
  assert.equal(log.reasked[0].attempts, 6)
  assert.match(lines[0], /^\[deployed-console\] re-ask \/Positions\/Mount: attempt 1 at 0s: not ready \(0\/3\)/)
  assert.equal(report(log, {}).code, 0)
})

test("the re-ask is bounded: only the first REASK_MAX_URLS URLs are re-asked, and the rest stay offenders", async () => {
  const urls = Array.from({ length: REASK_MAX_URLS + 1 }, (_, i) => `${NR_ORIGIN}/Positions/P${i}/Top`)
  const log = clean(NR_ORIGIN, { responses: urls.map((url) => ({ ...PLATFORM_404, url })) })
  const srv = fakeServer([GOOD])
  log.reasked = await reaskNotReady(log, { ...fakeClock(), fetchImpl: srv.fetchImpl, log: () => {} })
  assert.equal(log.reasked.length, REASK_MAX_URLS)
  const r = classify(log)
  assert.equal(r.notReady.length, REASK_MAX_URLS)
  assert.deepEqual(r.offenders.map((o) => o.split(" (")[0]), [`HTTP 404: ${urls[REASK_MAX_URLS]}`])
  assert.match(r.offenders[0], /; not re-asked\)$/)
})

// ── THE PLATFORM'S 404 IN PLACE OF THE DOCUMENT (29 Dec 2026) ─────────────────────────────────────
// Twice in an hour (runs 52462614860 and 52468243563) three READY answers in a row were followed by the platform's own 404 to the
// browser's first request: 75 s on an empty page, four offenders, and the site never looked at. The whole journey runs again now,
// on that answer to the DOCUMENT alone. MUTANTS, each red by the case named: never run again, or run again without waiting ->
// "404 then ours"; run again on any fault, on OUR 404, or on an unread body -> "our own page with a fault"; no bound on the runs,
// or the count left out -> "404 every time"; the time line ignored -> "no journey starts after the time line"; the document's
// 404 no offender of its own -> "a journey whose document was the platform's 404 can never pass"; run() that goes on to wait on
// the empty page, or reads the body from the network alone -> "run() stops at the platform's 404"; a check after it skipped on
// its red, or its red read by nothing -> "both deploys".
const DOC_404 = { ...PLATFORM_404, url: `${NR_ORIGIN}/` }
const missed = () => ({ origin: NR_ORIGIN, document: DOC_404, responses: [DOC_404], hosts: [new URL(NR_ORIGIN).host], console: [{ ...LOAD_404, at: DOC_404.url }], csp: "", navigated: false, played: false, finalPath: "/", headChecked: 0 })
/** journeys() over scripted runs and answers, on one fake clock; `each` = how long a journey takes. */
async function drive(runs, { answers = [GOOD], each = 3_000, ...opts } = {}) {
  const clock = fakeClock(), srv = fakeServer(answers), lines = [], starts = []
  const runImpl = async () => {
    starts.push(clock.now())
    await clock.sleep(each)
    return runs[Math.min(starts.length, runs.length) - 1]()
  }
  const log = await journeys(NR_ORIGIN, { runImpl, ...clock, fetchImpl: srv.fetchImpl, log: (l) => lines.push(l), ...opts })
  return { log, lines, starts, asked: srv.calls, res: report(log, {}) }
}

test("404 then ours: the whole journey runs again once the site answers three times in a row, and its pass says how often", async () => {
  const r = await drive([missed, missed, () => clean(NR_ORIGIN)], { answers: [GOOD, { status: 404 }, GOOD, GOOD, GOOD, GOOD] })
  assert.equal(r.res.code, 0, r.res.err.join("\n"))
  assert.equal(r.starts.length, 3)
  assert.equal(r.log.runs, 3)
  // 3 s of journey, then READY, 404, READY x 3 (20 s); then again READY x 3 (10 s)
  assert.deepEqual(r.starts, [0, 23_000, 36_000], "each new journey waits for three good answers in a row")
  assert.ok(r.asked.every((u) => u === `${NR_ORIGIN}/`), r.asked.join(" "))
  assert.match(r.lines[0], /^\[deployed-console\] journey 1 of at most \d+: the document was the platform's own 404 \(no CSP, not this site's document, title "Deployment Not Found", cf-ray a635d07ebbeb3b29-IAD\)/)
  assert.match(r.res.out.join("\n"), /the journey ran 3 times: the platform's own 404 came in place of the document 2 times, and this verdict is the last journey's/)
  assert.match(r.res.out.at(-1), /OK/)
})

test("404 every time: it fails with today's offenders, bounded, and says how often the journey ran", async () => {
  const r = await drive([missed])
  assert.equal(r.res.code, 1)
  assert.equal(r.starts.length, JOURNEY_MAX_RUNS)
  assert.ok(JOURNEY_MAX_RUNS > 1 && JOURNEY_MAX_RUNS <= 5, "a few times at most")
  const err = r.res.err.join("\n")
  assert.match(err, new RegExp(`the journey ran ${JOURNEY_MAX_RUNS} times and each time the platform's own 404 came in place of the document: this site was not looked at`))
  for (const why of [/no CSP on the document/, /the app never moved the address bar \(still \/\)/, /no move was played/, /only 0 same-origin head resources/]) assert.match(err, why)
  // the site answers again after the last journey: its 404 is discounted, the unseen site is not
  const after = await drive([missed])
  after.log.reasked = [servedAfter(DOC_404.url)]
  assert.equal(report(after.log, {}).code, 1)
})

test("our own page with a fault fails after ONE journey, and so does every document but the platform's 404", async () => {
  const faults = {
    "a CSP violation": { violations: [{ dir: "script-src", blocked: "https://evil.example/x.js" }] },
    "no move played": { played: false },
    "never navigated": { navigated: false, finalPath: "/" },
    "OUR 404 as the document": { document: { ...OUR_404, url: `${NR_ORIGIN}/` }, responses: [{ ...OUR_404, url: `${NR_ORIGIN}/` }] },
    "a 404 whose body was not read": { document: { ...DOC_404, marker: null }, responses: [{ ...DOC_404, marker: null }] },
    "a 500 with no CSP": { csp: "", document: { ...DOC_404, status: 500 }, responses: [{ ...DOC_404, status: 500 }] },
    "the platform's 404 to a LATER request": { responses: [PLATFORM_404] },
  }
  for (const [name, extra] of Object.entries(faults)) {
    const r = await drive([() => clean(NR_ORIGIN, extra), () => clean(NR_ORIGIN)])
    assert.equal(r.starts.length, 1, `${name}: never run again`)
    assert.equal(r.asked.length, 0, `${name}: nothing waited for`)
    assert.equal(r.res.code, 1, `${name}: fails`)
    assert.doesNotMatch(r.res.out.concat(r.res.err).join("\n"), /the journey ran/, name)
  }
  assert.equal((await drive([() => clean(NR_ORIGIN)])).res.code, 0, "the control passes in one journey")
})

test("no journey starts after the time line, however many are left", async () => {
  const slow = await drive([missed], { each: 1_000, answers: [{ status: 404 }], timeoutMs: 40_000 })
  assert.equal(slow.starts.length, 1, "the site never answered three times in a row: no second journey")
  assert.ok(slow.asked.length >= 3, "it was asked")
  assert.match(slow.res.err.join("\n"), /the journey ran 1 time and each time/)
  const long = await drive([missed], { each: 60_000, maxRuns: 99 })
  assert.ok(long.starts.length > 1 && long.starts.at(-1) <= 60_000 + JOURNEY_TIMEOUT_MS, `last start ${long.starts.at(-1)}`)
  assert.equal(long.res.code, 1)
})

test("a journey whose document was the platform's 404 can never pass, whatever else its log says", () => {
  const r = classify(clean(NR_ORIGIN, { document: DOC_404, runs: 1, responses: [DOC_404], reasked: [servedAfter(DOC_404.url)] }))
  assert.equal(r.offenders.length, 1, r.offenders.join("\n"))
  assert.match(r.offenders[0], /the platform's own 404 came in place of the document/)
})

test("run() stops at the platform's 404 instead of waiting on the empty page, and reads the page the browser shows", { timeout: 20_000 }, async () => {
  const at = `${NR_ORIGIN}/`
  let closed = 0
  const answer = { status: () => 404, url: () => at, headers: () => ({ "cf-ray": "x-PDX" }), text: () => new Promise(() => {}) }   // the body the network never hands over (GATE1)
  const page = {
    on: (name, f) => { if (name === "response") page.seen = f },
    goto: async () => { page.seen(answer); return answer },
    url: () => at,
    content: async () => "<html><head><title>Deployment Not Found</title></head><body></body></html>",
    evaluate: async () => { throw new Error("nothing to evaluate on the platform's page") },
    locator: () => { throw new Error("the journey went on on the platform's page") },
  }
  const browser = { newContext: async () => ({ addInitScript: async () => {}, newPage: async () => page }), close: async () => { closed++ } }
  const t0 = Date.now()
  const log = await run(NR_ORIGIN, { launch: async () => browser })
  assert.ok(Date.now() - t0 < 10_000, "no 45 s wait for a navigation, no 30 s wait for a card")
  assert.equal(platformNotReady(log.document), true, JSON.stringify(log.document))
  assert.equal(log.document.title, "Deployment Not Found")
  assert.equal(closed, 1, "its browser is closed")
  assert.equal(report(log, {}).code, 1)
})

test("both deploys: nothing after the console check is skipped when it is red, and its red still turns the run red", () => {
  const read = (name) => {
    const r = spawnSync("python3", ["-B", "-c", "import json,sys,yaml\nprint(json.dumps(yaml.safe_load(open(sys.argv[1])),default=str))", fileURLToPath(new URL(`../.github/workflows/${name}`, import.meta.url))], { encoding: "utf8" })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout)
  }
  const problems = (wf) => {
    const out = [], [jobName, job] = Object.entries(wf.jobs).find(([, j]) => (j.steps ?? []).some((s) => /check_deployed_console\.mjs/.test(s.run ?? ""))) ?? []
    if (!job) return ["the check is not run"]
    const steps = job.steps, at = steps.findIndex((s) => /check_deployed_console\.mjs/.test(s.run ?? "")), check = steps[at]
    if (!check.id || check["continue-on-error"] !== true) out.push("a red check skips the steps after it")
    const red = (s, ref) => (s.run ?? "").includes(`"\${{ ${ref} }}" != "success"`) && /\bexit 1\b/.test(s.run) && !("if" in s) && !s["continue-on-error"]
    const here = steps.slice(at + 1).filter((s) => red(s, `steps.${check.id}.outcome`))
    const output = Object.entries(job.outputs ?? {}).find(([, v]) => v === `\${{ steps.${check.id}.outcome }}`)?.[0]
    const there = Object.values(wf.jobs).filter((j) => [j.needs].flat().includes(jobName) && !("if" in j)).flatMap((j) => j.steps).filter((s) => output && red(s, `needs.${jobName}.outputs.${output}`))
    if (here.length + there.length !== 1) out.push(`exactly one step must turn its red into the run's; found ${here.length + there.length}`)
    if (here.length && steps.at(-1) !== here[0]) out.push("the verdict is not the last step: it skips the ones after it")
    return out
  }
  for (const name of ["deploy.yaml", "deploy-dev.yaml"]) {
    const wf = read(name)
    assert.deepEqual(problems(wf), [], name)
    const mutant = (edit) => { const w = structuredClone(wf); for (const j of Object.values(w.jobs)) for (const s of j.steps ?? []) edit(s, j); return problems(w) }
    assert.notDeepEqual(mutant((s) => { if (/check_deployed_console/.test(s.run ?? "")) delete s["continue-on-error"] }), [], `${name}: a check that skips what follows`)
    assert.notDeepEqual(mutant((s) => { if (/outcome|outputs\.console/.test(s.run ?? "")) s.run = "true" }), [], `${name}: a red nobody reads`)
  }
})
