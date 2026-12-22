// site/allowance-edge.mjs (v1.335.0): the monthly allowance of new pages, held at the edge.
//
// The middleware is driven exactly as Pages drives it: a Request, an env, `next()` standing for the rest of the chain, and
// `waitUntil` (v1.377.0), whose promises every request settles and checks (see hit()). That the production entry hands the
// platform's own `waitUntil` through is pinned once, through withAllowance with a context built as Pages builds one.
// The network store is a D1 stand-in over node:sqlite (tests/_fake_d1.mjs), recording every call; subrequests (the account
// database, crawler ranges, DNS) go through a recorded stub, never the network. So "off" can be proved to make ZERO store
// calls and ZERO subrequests, and every verdict is read from what the middleware RETURNED.
//
// What a held page may keep is checked against REAL built pages, one of each kind (tests/artifacts/allowance_pages, copied
// from the site's build), and against source/public itself whenever a build is present.
// That the allowance is WIRED into functions/_middleware.js is pinned by tests/redirect_fallback_bundle.test.mjs, which
// bundles the real entry. Not covered here: the Workers runtime itself and the platform's own request headers (checked on
// the preview before the switch). The runtime's cancelling of work nobody kept is MODELLED (the fakes' `end()`), not run.
// Not a gap but a limit, by design: a note (`meter_daily`) is best effort, bounded at 300 ms, so on a slow store a note can
// be lost after the response, `late-count-failed` included; nothing here reads `meter_daily` as a complete count, and the
// late failure's log line is asserted instead.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1 } from "./_fake_d1.mjs";
import { makeAllowance, withAllowance, meterNumbers, networkOf, inCidr, crawlerCheck, isPrefetch, siteOf, METER_DEFAULTS } from "../site/allowance-edge.mjs";
import { readdirSync, statSync } from "node:fs";
import { withRedirects } from "../site/agent-response.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LEAD = "The sweep starts from a seated guard: you pull the opponent's weight over your shin and lift as they post.";
const PAGE = (title) => `<!DOCTYPE html><html><head><title>${title} | BJJ Graph</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"${title}","description":"HELD-DESCRIPTION repeated from the body"}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Why?","acceptedAnswer":{"@type":"Answer","text":"HELD-FAQ-ANSWER"}}]}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"HowTo","name":"How","step":[{"@type":"HowToStep","text":"HELD-STEP"}]}</script>
<link rel="alternate" type="text/markdown" href="/markdown/x.md"/>
</head><body><h1 class="article-title">${title}</h1><article class="popover-hint"><p>Also known as: a short line</p>
<h2 id="how-it-works">How it works</h2><p>${LEAD}</p><h2 id="details">HELD-HEADING Details</h2><p>HELD-BODY with $& and $1 in it.</p></article>
<div class="toc desktop-only"><button>Table of Contents</button><div id="toc-content"><ul><li class="depth-0"><a href="#details">HELD-HEADING Details</a></li><li class="depth-1"><div>nested</div><a href="#x">HELD-TOC-LINE</a></li></ul></div></div>
</body></html>`;

function stubFetch(routes = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    for (const [prefix, answer] of Object.entries(routes)) if (String(url).startsWith(prefix)) return answer(url, init);
    throw new Error("no route for " + url);
  };
  fn.calls = calls;
  return fn;
}
const json = (v, status = 200) => () => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const ON = (over = {}) => ({ METER_HOLD: "on", METER_DB: fakeD1(), ...over });
// WALLEV1: the wall carries the verdict's count, which the app reports (the one tag, its attributes exactly)
const wallTag = (html) => /<section class="bjj-allowance-wall" data-allowance-wall=""[^>]*>/.exec(html)?.[0] ?? null;
const verdictOf = (res) => Object.fromEntries((res.headers.get("x-bjj-allowance") || "").split(";").filter(Boolean).map((kv) => kv.trim().split("=")));

// Every request runs as Pages runs it, with a `waitUntil`. A test that passes `kept` collects what the middleware hands the
// platform and settles it itself (to see the response go out before a late count lands); otherwise `hit` settles it before
// returning, and then checks ONE PROPERTY on every request this file makes: a response the store's count did not decide
// (anything but an open, counted or over network verdict, or a network count that timed out and went on late) leaves the
// store's count tables exactly as it found them, on time and late, and nothing the request kept rejects. `swept` counts the
// requests checked; the file's last test fails if it is too few.
const swept = { requests: 0, verdicts: new Set() };
const SWEPT_FLOOR = { requests: 55, verdicts: 15 };   // measured 60 and 17 (v1.377.0): a floor, not a count
const countedRows = (db) => db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'reads_*'").all()
  .reduce((n, { name }) => n + db.db.prepare(`SELECT COUNT(*) AS n FROM ${name}`).get().n, 0);
const decidedByTheCount = (v) => v.scope === "network" && (["open", "counted", "over"].includes(v.state) || v.reason === "store-timeout");
async function hit(mw, p, { env, headers = {}, page, status = 200, type = "text/html; charset=utf-8", method = "GET", link, kept } = {}) {
  const request = new Request("https://site.test" + p, { method, headers: { "CF-Connecting-IP": "203.0.113.7", ...headers } });
  const extra = link ? { link } : {};
  const served = new Response(method === "HEAD" ? null : (page ?? PAGE(p.split("/").filter(Boolean).pop())), { status, headers: { "content-type": type, "cache-control": "public, max-age=300, stale-while-revalidate=3600", "x-content-type-options": "nosniff", etag: '"abc"', ...extra } });
  let nexts = 0;
  const store = env?.METER_DB?.db ? env.METER_DB : null, before = store && countedRows(store), mine = kept || [];
  const res = await mw({ request, env, next: async () => { nexts++; return served; }, waitUntil: (p) => { mine.push(p); } });
  const verdict = verdictOf(res);
  if (!kept) {
    const settled = await Promise.allSettled(mine);
    assert.ok(settled.every((x) => x.status === "fulfilled"), `${p}: nothing the request kept rejects`);
    if (store && !decidedByTheCount(verdict)) {
      assert.equal(countedRows(store), before, `${p} (${JSON.stringify(verdict)}): not counted, on time or late`);
      swept.requests++; swept.verdicts.add(JSON.stringify([verdict.scope, verdict.state, verdict.reason]));
    }
  }
  return { res, served, nexts, verdict, body: res === served ? null : await res.text() };
}
const page = (i) => `/Transitions/Technique-${i}`;
// Node's AbortSignal.timeout runs on an UNREFERENCED timer: with nothing else pending, the process would end before an
// abort fires (the Workers runtime has no such quirk). Tests that wait on an abort hold the event loop open.
// Bounded: if the abort never comes (a broken build), the loop is let go after 4 s and the test fails instead of hanging.
const awake = async (fn) => { const keep = setInterval(() => {}, 50); const stop = setTimeout(() => clearInterval(keep), 4000); try { return await fn(); } finally { clearInterval(keep); clearTimeout(stop); } };
const notes = (db) => Object.fromEntries(db.db.prepare("SELECT what, n FROM meter_daily").all().map((r) => [r.what, r.n]));
// THE STORE'S 300 MS BOUND RUNS ON THE TEST'S CLOCK, NOT THE RUNNER'S (FLAKE1, v1.363.0). Every store count is raced against
// a real `setTimeout` (`within`, STORE_MS), and its HMACs wait on the thread pool (WebCrypto). A process that gets no CPU for
// 300 ms before a count's last HMAC loses the race when it wakes, although the store then answers in microseconds: the page
// is served whole with `state=unknown`, `reason=store-timeout` (and the count still lands: a bound, not an abort). On a
// loaded runner that happened once, in dev's push run 47416957348 ("90 new pages": 'unknown' !== 'open' at the loop's first
// assertion, the test 318 ms long where it takes ~100 here), and a 350 ms stall in a count's first store read reproduces it
// at will (20 of this file's tests red). So every test here freezes `setTimeout` (`t.mock.timers`): the race's timer never
// fires, and what each test asserts is the store's own answer. The fake store's latency is its own time and keeps the real
// timer (tests/_fake_d1.mjs). The three tests whose SUBJECT is a bound give themselves the real clock back
// (`t.mock.timers.reset()`): the account's 800 ms, the DNS lookups' 800 ms, and the store's 300 ms, which is pinned on
// both sides there (no sooner than 250 ms, so a bound cut to nothing cannot pass for one; within 1 s).
beforeEach((t) => t.mock.timers.enable({ apis: ["setTimeout"] }));

test("the numbers are named variables with defaults: a visitor's 30, a connection's 90 (factor 3), its free claims 300 (factor 10); anything but digits is the default", () => {
  assert.deepEqual(METER_DEFAULTS, { visitorLimit: 30, netFactor: 3, freeFactor: 10 });
  assert.deepEqual(meterNumbers({}), { visitorLimit: 30, netFactor: 3, networkLimit: 90, freeFactor: 10, freeLimit: 300 });
  assert.deepEqual(meterNumbers({ METER_VISITOR_LIMIT: " 20 ", METER_NET_FACTOR: "2", METER_FREE_FACTOR: " 4 " }), { visitorLimit: 20, netFactor: 2, networkLimit: 40, freeFactor: 4, freeLimit: 80 });
  assert.deepEqual(meterNumbers({ METER_FREE_FACTOR: "0" }).freeLimit, 0, "a factor of 0 admits no claim");
  for (const bad of ["", " ", "x", "-1", "1.5", "3e2"]) assert.deepEqual(meterNumbers({ METER_VISITOR_LIMIT: bad, METER_NET_FACTOR: bad, METER_FREE_FACTOR: bad }), { visitorLimit: 30, netFactor: 3, networkLimit: 90, freeFactor: 10, freeLimit: 300 }, JSON.stringify(bad));
});

test("OFF (no switch, or anything but \"on\"): the very same response, zero store calls, zero subrequests, no log", async () => {
  const logs = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(orig)) console[k] = (...a) => logs.push(a.join(" "));
  try {
    for (const env of [{}, { METER_HOLD: "off" }, { METER_HOLD: "ON" }, { METER_HOLD: "1" }]) {
      const db = fakeD1(), f = stubFetch();
      const mw = makeAllowance({ fetch: f });
      for (const [p, headers] of [[page(1), {}], ["/Positions/Mount/Top", { authorization: "Bearer t", "x-bjj-free": "answered" }],
        [page(2), { "user-agent": "Googlebot/2.1" }], [page(3), { "sec-purpose": "prefetch" }], ["/Principles/Alignment", {}], ["/", {}]]) {
        const r = await hit(mw, p, { env: { ...env, METER_DB: db, SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "k" }, headers });
        assert.equal(r.res, r.served, `${JSON.stringify(env)} ${p}: the response object itself`);
        assert.equal(r.nexts, 1);
      }
      assert.equal(db.calls.length, 0, "no store call");
      assert.equal(f.calls.length, 0, "no subrequest");
    }
  } finally { Object.assign(console, orig); }
  assert.deepEqual(logs, []);
});

test("the entry functions/_middleware.js uses: off, the site's own middleware gets the ORIGINAL context and its very response comes back", async () => {
  let seen = null, made = null;
  const inner = withRedirects(null);
  const spy = async (ctx) => { seen = ctx; made = await inner(ctx); return made; };
  const f = stubFetch();
  const onRequest = withAllowance(spy, { fetch: f });
  const context = { request: new Request("https://site.test/Transitions/Arm-Drag"), env: {},
    next: async () => new Response("<html><head></head><body><article>x</article></body></html>", { headers: { "content-type": "text/html" } }) };
  const res = await onRequest(context);
  assert.equal(seen, context, "the original context, its own next() included");
  assert.equal(res, made, "the response object the site's middleware made");
  assert.equal(f.calls.length, 0);
});

test("ON, signed out: 90 new pages for a connection, then the article is held back; a page opened already stays free", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 90; i++) {
    const r = await hit(mw, page(i), { env, headers: { "sec-fetch-mode": "navigate" } });
    assert.equal(r.verdict.state, "open"); assert.equal(Number(r.verdict.used), i);
  }
  const link = '<https://site.test/sitemap.xml>; rel="sitemap"; type="application/xml", <https://site.test/markdown/Transitions/Technique-91.md>; rel="alternate"; type="text/markdown"';
  const over = await hit(mw, page(91), { env, link });
  assert.deepEqual([over.verdict.state, over.verdict.scope, over.verdict.used, over.verdict.limit], ["over", "network", "90", "90"]);
  assert.equal(over.res.headers.get("cache-control"), "private, no-store");
  for (const held of ["HELD-BODY", "HELD-FAQ-ANSWER", "HELD-STEP", "HELD-DESCRIPTION", "HELD-HEADING", "HELD-TOC-LINE", "How it works", "/markdown/x.md"]) {
    assert.ok(!over.body.includes(held), `${held} is held back`);
  }
  assert.equal(over.res.headers.get("link"), '<https://site.test/sitemap.xml>; rel="sitemap"; type="application/xml"', "the alternate-format link goes");
  assert.ok(over.body.includes(LEAD), "the opening paragraph stays");
  assert.ok(over.body.includes('<h1 class="article-title">Technique-91</h1>'), "the title stays");
  assert.match(over.body, /<div id="toc-content"><\/div>/, "the table of contents is emptied, its frame kept");
  assert.equal(wallTag(over.body), '<section class="bjj-allowance-wall" data-allowance-wall="" data-allowance-used="90" data-allowance-limit="90">',
    "the wall carries the connection's count and limit (WALLEV1)");
  assert.equal(over.body.match(/data-allowance-wall/g).length, 1, "one wall");
  assert.match(over.body, /New pages open again on 1 /);
  // WALL2: the wall ends with the self-host line, a plain link in a new tab, and it is the wall's last child
  assert.match(over.body, /<p class="ng-wall-host"><a href="https:\/\/github\.com\/diogoseca\/bjjgraph" target="_blank" rel="noopener" data-wall-host="">Or host your own copy of this site<\/a><\/p><\/section>/,
    "the self-host line at the wall's foot (WALL2)");
  assert.equal(over.body.match(/data-wall-host/g).length, 1, "one self-host line");
  const again = await hit(mw, page(1), { env, link });
  assert.equal(again.verdict.state, "counted");
  assert.ok(again.body.includes("HELD-BODY with $& and $1 in it.") && again.body.includes("HELD-TOC-LINE"), "whole, its text untouched by the rewrite");
  assert.ok(!again.body.includes("data-wall-host"), "a whole page carries no self-host line");
  assert.equal(again.res.headers.get("link"), link, "a whole page keeps its links");
  assert.equal(again.res.headers.get("cache-control"), "private, max-age=300");
  for (const h of ["etag", "content-length"]) assert.equal(again.res.headers.get(h), null, `${h} described the old body`);
  assert.equal(again.res.headers.get("x-content-type-options"), "nosniff", "the chain's own headers are kept");
});

test("ON: every article carries the paywalled-content markup, the class it names is on the article exactly once", async () => {
  const r = await hit(makeAllowance({ fetch: stubFetch() }), page(1), { env: ON() });
  assert.match(r.body, /"isAccessibleForFree":false,"hasPart":\{"@type":"WebPageElement","isAccessibleForFree":false,"cssSelector":"\.bjj-metered"\}/);
  assert.equal(r.body.match(/class="bjj-metered popover-hint"/g)?.length, 1);
});

test("one place, one page: two sides and the hub, either pair, a trailing slash; a missing page, HEAD, a non-article and a Markdown answer are never counted", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  assert.equal((await hit(mw, "/Positions/Mount/Top", { env })).verdict.state, "open");
  for (const same of ["/Positions/Mount/Bottom", "/Positions/Mount", "/Positions/Mount/"]) assert.equal((await hit(mw, same, { env })).verdict.state, "counted", same);
  assert.equal((await hit(mw, "/Positions/K-Guard/bottom", { env })).verdict.state, "open");
  assert.equal((await hit(mw, "/Positions/K-Guard/Bottom", { env })).verdict.state, "counted", "a role in another case is the same place");
  assert.equal((await hit(mw, "/Transitions/Arm-Drag/Attacker", { env })).verdict.state, "open");
  for (const same of ["/Transitions/Arm-Drag/Defender", "/Transitions/Arm-Drag", "/Transitions/Arm-Drag/"]) assert.equal((await hit(mw, same, { env })).verdict.state, "counted", same);
  const before = env.METER_DB.calls.length;
  for (const [p, opts] of [[page(7), { status: 404 }], [page(8), { method: "HEAD" }], [page(9), { type: "text/markdown; charset=utf-8" }],
    ["/Principles/Alignment", {}], ["/Systems/Some-System", {}], ["/Positions", {}]]) {
    const r = await hit(mw, p, { env, ...opts });
    assert.equal(r.res, r.served, p + " passes untouched");
  }
  assert.equal(env.METER_DB.calls.length, before, "and the store is not touched");
  assert.equal((await hit(mw, page(10), { env })).verdict.used, "4", "only Mount, K-Guard, Arm-Drag and Technique-10 were counted");
});

// Quartz's own slug rule (source/quartz/util/path.ts, sluggify); content/'s generated pages ARE the published addresses.
const sluggify = (rel) => rel.split("/").map((seg) => seg.replace(/\s/g, "-").replace(/&/g, "-and-").replace(/%/g, "-percent").replace(/\?/g, "").replace(/#/g, "")).join("/");
test("every address the site publishes belongs to exactly one place, the role folded in any case, as the database folds it", () => {
  const addresses = [];
  const walk = (dir) => {
    for (const name of readdirSync(path.join(ROOT, dir))) {
      const rel = path.join(dir, name);
      if (statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
      else if (name.endsWith(".md")) addresses.push("/" + sluggify(rel.split(path.sep).slice(1).join("/").replace(/\.md$/, "")));
    }
  };
  for (const kind of ["Positions", "Transitions", "Submissions"]) walk(path.join("content", kind));
  assert.ok(addresses.length >= 4000, `built ${addresses.length} published addresses from content/ (a positive count: zero fails)`);
  const places = new Map();
  for (const a of addresses) {
    const place = a.replace(/\/(top|bottom|attacker|defender)$/i, "");
    places.set(place, (places.get(place) || new Set()).add(siteOf(a)));
  }
  assert.deepEqual([...places].filter(([, s]) => s.size !== 1).map(([p]) => p), [], "a place counted under more than one key");
  assert.ok(places.size >= 1000);
  assert.equal(siteOf("/Positions/K-Guard/bottom"), siteOf("/Positions/K-Guard/Bottom"));
});

test("a prefetch is never served and never counted: Sec-Purpose, Purpose, X-Purpose and X-Moz", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  for (const headers of [{ "sec-purpose": "prefetch" }, { "sec-purpose": "prefetch;prerender" }, { "sec-purpose": "prefetch;anonymous-client-ip" },
    { purpose: "prefetch" }, { "x-purpose": "preview" }, { "x-moz": "prefetch" }]) {
    const r = await hit(mw, page(1), { env, headers });
    assert.equal(r.res.status, 503, JSON.stringify(headers));
    assert.equal(r.res.headers.get("cache-control"), "no-store");
    assert.equal(r.body, "");
    assert.equal(r.res.headers.get("x-content-type-options"), "nosniff", "the chain's security headers are kept");
  }
  assert.equal(env.METER_DB.calls.length, 0, "nothing counted");
  assert.equal(isPrefetch(new Headers({ "sec-fetch-mode": "navigate" })), false);
  assert.equal((await hit(mw, page(1), { env })).verdict.used, "1", "the real load counts once");
});

test("the app's free claims open a page on its own fetch, never on a navigation", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 90; i++) await hit(mw, page(i), { env });
  for (const claim of ["answered", "landing", "opened"]) {
    const r = await hit(mw, page(100), { env, headers: { "x-bjj-free": claim, "sec-fetch-mode": "cors" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope], ["free", "device"]);
    assert.ok(r.body.includes("HELD-BODY"));
  }
  const nav = await hit(mw, page(100), { env, headers: { "x-bjj-free": "answered", "sec-fetch-mode": "navigate" } });
  assert.equal(nav.verdict.state, "over", "a navigation's claim is not read");
  const odd = await hit(mw, page(100), { env, headers: { "x-bjj-free": "because" } });
  assert.equal(odd.verdict.state, "over", "only the three claims exist");
});

// WALL2 (v1.410.0): a claim is admitted into the connection's free list, at most visitor limit × METER_FREE_FACTOR pages a month
const FREE = (db, month = new Date().toISOString().slice(0, 7)) => {
  const t = "free_" + month.replace("-", "");
  return db.db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = ?").get(t).n ? db.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n : 0;
};
const claimed = (mw, p, env, claim = "landing", ip = "203.0.113.7") => hit(mw, p, { env, headers: { "x-bjj-free": claim, "sec-fetch-mode": "cors", "CF-Connecting-IP": ip } });
test("a free claim is bounded per connection: its list takes visitor limit × METER_FREE_FACTOR pages, then a claim is judged as if none was made", async () => {
  const env = ON({ METER_VISITOR_LIMIT: "2", METER_NET_FACTOR: "1", METER_FREE_FACTOR: "3" }), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 6; i++) {
    const r = await claimed(mw, page(i), env, ["answered", "landing", "opened"][i % 3]);
    assert.deepEqual([r.verdict.state, r.verdict.scope], ["free", "device"], `claim ${i} of 6 is free`);
    assert.ok(r.body.includes("HELD-BODY"));
  }
  assert.equal(FREE(env.METER_DB), 6, "the list holds six pages");
  assert.equal(rowsOf(env.METER_DB), 0, "a free claim counts nothing");
  // the list is full: the next claims are read as if none was made, so the connection's own count decides
  const seventh = await claimed(mw, page(7), env), eighth = await claimed(mw, page(8), env), ninth = await claimed(mw, page(9), env);
  assert.deepEqual([seventh, eighth, ninth].map((r) => [r.verdict.state, r.verdict.scope]), [["open", "network"], ["open", "network"], ["over", "network"]]);
  assert.match(ninth.body, /data-allowance-wall/, "past both, the page is held");
  assert.equal(FREE(env.METER_DB), 6, "a full list takes nothing more");
  // a page already in the list is free again and spends nothing
  const again = await claimed(mw, page(3), env, "opened");
  assert.deepEqual([again.verdict.state, again.verdict.scope], ["free", "device"]);
  assert.equal(FREE(env.METER_DB), 6);
  // another connection has a list of its own
  const other = await claimed(mw, page(9), env, "landing", "198.51.100.23");
  assert.deepEqual([other.verdict.state, other.verdict.scope], ["free", "device"]);
  assert.equal(FREE(env.METER_DB), 7);
  // a navigation's claim is never read, and only the three claims exist
  assert.equal((await hit(mw, page(9), { env, headers: { "x-bjj-free": "landing", "sec-fetch-mode": "navigate" } })).verdict.state, "over");
  assert.equal((await hit(mw, page(9), { env, headers: { "x-bjj-free": "because" } })).verdict.state, "over");
  assert.equal(FREE(env.METER_DB), 7, "neither touched the list");
});
test("a factor of 0 admits no claim; a claim with no address or no store is judged as if none was made", async () => {
  const off = ON({ METER_FREE_FACTOR: "0" }), mw = makeAllowance({ fetch: stubFetch() });
  const r = await claimed(mw, page(1), off);
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.used], ["open", "network", "1"], "counted, as an unclaimed page");
  assert.equal(FREE(off.METER_DB), 0);
  const env = ON();
  const nowhere = await claimed(mw, page(1), env, "landing", "garbage");
  assert.deepEqual([nowhere.verdict.state, nowhere.verdict.scope, nowhere.verdict.reason], ["unknown", "network", "no-address"]);
  const nostore = await claimed(mw, page(1), { METER_HOLD: "on" });
  assert.deepEqual([nostore.verdict.state, nostore.verdict.scope, nostore.verdict.reason], ["unknown", "network", "store-missing"]);
  assert.equal(FREE(env.METER_DB), 0);
});
test("the free list's bound holds EXACTLY under concurrency: 20 new claims at once at one short of the bound admit one", async () => {
  const env = ON({ METER_DB: fakeD1({ latency: 3 }), METER_VISITOR_LIMIT: "2", METER_NET_FACTOR: "1", METER_FREE_FACTOR: "5" }), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 9; i++) assert.equal((await claimed(mw, page(i), env)).verdict.state, "free");
  const burst = await Promise.all(Array.from({ length: 20 }, (_, k) => claimed(mw, page(1000 + k), env)));
  assert.equal(burst.filter((r) => r.verdict.state === "free").length, 1, "one claim admitted");
  assert.equal(FREE(env.METER_DB), 10, "the list holds exactly its bound");
  assert.ok(burst.filter((r) => r.verdict.state !== "free").every((r) => r.verdict.scope === "network"), "the rest judged as unclaimed");
});
test("the device's own count, sent by the app, can only hold a page back", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  const r = await hit(mw, page(1), { env, headers: { "x-bjj-device": "used=30" } });
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.limit], ["over", "device", "30"]);
  assert.equal(wallTag(r.body), '<section class="bjj-allowance-wall" data-allowance-wall="" data-allowance-used="30" data-allowance-limit="30">', "the device's count on the wall");
  // nothing counted or listed (a fresh store still mints the month's salt, as any read of it does)
  assert.equal(env.METER_DB.calls.filter((c) => /^INSERT[\s\S]*\bINTO (reads|free|tally)_/.test(c)).length, 0, "nothing counted: the store is only read");
  // v1.410.3: a hold asks only whether the connection counted the place: the key read, never the count
  assert.ok(env.METER_DB.calls.some((c) => /^SELECT 1 AS x FROM reads_\d+ WHERE net = \?1 AND page = \?2$/.test(c)), "the connection was asked whether it counted the place");
  assert.ok(!env.METER_DB.calls.some((c) => /^SELECT COUNT\(\*\) AS n, COALESCE/.test(c)), "and its count was not read");
  assert.equal((await hit(mw, page(1), { env, headers: { "x-bjj-device": "used=29" } })).verdict.state, "open");
  assert.equal((await hit(mw, page(2), { env, headers: { "x-bjj-device": "used=30", "sec-fetch-mode": "navigate" } })).verdict.state, "open", "not read on a navigation");
  // no address or no store: the device's count still holds the page (it can only hold)
  const nowhere = await hit(mw, page(3), { env, headers: { "x-bjj-device": "used=30", "CF-Connecting-IP": "garbage" } });
  const nostore = await hit(mw, page(3), { env: { METER_HOLD: "on" }, headers: { "x-bjj-device": "used=30" } });
  assert.deepEqual([nowhere, nostore].map((x) => [x.verdict.state, x.verdict.scope]), [["over", "device"], ["over", "device"]]);
});

test("WALL2 round 1: a place the connection has counted this month is served whole before the device's count is read: one open, one verdict", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  // a navigation opens the hub; the app's own fetch of its role pages and the hub again carries the device's count at its limit
  const nav = await hit(mw, "/Positions/Mount", { env, headers: { "sec-fetch-mode": "navigate" } });
  assert.deepEqual([nav.verdict.state, nav.verdict.scope, nav.verdict.used], ["open", "network", "1"]);
  for (const p of ["/Positions/Mount/Top", "/Positions/Mount/Bottom", "/Positions/Mount"]) {
    const r = await hit(mw, p, { env, headers: { "x-bjj-device": "used=30", "sec-fetch-mode": "cors" } });
    // v1.410.3: a held request asks only whether the place is counted (one key read), so its verdict carries no count;
    // nothing reads one on a page served whole (the reader takes the header as "judged")
    assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.used], ["counted", "network", undefined], p + ": the connection's own verdict");
    assert.ok(r.body.includes("HELD-BODY"), p + " whole");
  }
  // a place the connection has not counted: the device's count holds it, and counts nothing
  const other = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { "x-bjj-device": "used=30" } });
  assert.deepEqual([other.verdict.state, other.verdict.scope], ["over", "device"]);
  assert.equal(rowsOf(env.METER_DB), 1, "only the navigation's page is counted");
});

test("WALL2 round 1: the device's count never judges a page the app claims is free; a claim the full list refuses is judged by the connection's count", async () => {
  const env = ON({ METER_NET_FACTOR: "1", METER_FREE_FACTOR: "1" }), mw = makeAllowance({ fetch: stubFetch() });
  const P = "/Positions/Mount/Top";
  assert.equal((await hit(mw, P, { env, headers: { "x-bjj-device": "used=3" } })).verdict.state, "open", "the device opens a page the connection counts");
  for (let i = 1; i <= 30; i++) assert.equal((await claimed(mw, page(i), env)).verdict.state, "free", `landing ${i} fills the list`);
  assert.equal(FREE(env.METER_DB), 30, "premise: the list is full");
  for (const claim of ["opened", "answered"]) {
    const r = await hit(mw, P, { env, headers: { "x-bjj-free": claim, "x-bjj-device": "used=30", "sec-fetch-mode": "cors" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope], ["counted", "network"], claim + " with the device at its limit: the connection's verdict, whole");
  }
  const nav = await hit(mw, P, { env, headers: { "sec-fetch-mode": "navigate" } });
  assert.deepEqual([nav.verdict.state, nav.verdict.scope], ["counted", "network"], "the same page by navigation");
  // a page the connection has not counted, its claim refused: counted by the connection (under its limit), never the device's
  const fresh = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { "x-bjj-free": "landing", "x-bjj-device": "used=30", "sec-fetch-mode": "cors" } });
  assert.deepEqual([fresh.verdict.state, fresh.verdict.scope], ["open", "network"]);
  assert.equal(FREE(env.METER_DB), 30, "a full list takes nothing more");
});

test("WALL2 round 1: a claim's cost never grows with its list: a listed page is one key read and no write; a new one adds one conditional insert; a refused one one key read more", async () => {
  const db = fakeD1(), env = ON({ METER_DB: db, METER_VISITOR_LIMIT: "30", METER_FREE_FACTOR: "1" }), mw = makeAllowance({ fetch: stubFetch() });
  const statements = async (p, claim = "landing") => {
    const before = db.calls.length, r = await claimed(mw, p, env, claim);
    return [r.verdict.state, db.calls.slice(before)];
  };
  await claimed(mw, page(1), env);   // the isolate warm (the month's salt known)
  for (let i = 2; i <= 29; i++) await claimed(mw, page(i), env);
  const [listed, one] = await statements(page(5), "opened");
  assert.equal(listed, "free");
  assert.equal(one.length, 1, "a listed page: one statement");
  assert.match(one[0], /^SELECT 1 AS x FROM free_\d+ WHERE net = \?1 AND page = \?2$/, "a primary-key read");
  const [added, two] = await statements(page(30));
  assert.equal(added, "free");
  assert.equal(two.length, 2, "a new page: the key read and one insert");
  assert.match(two[1], /^INSERT OR IGNORE INTO free_\d+ .* WHERE coalesce\(\(SELECT n FROM tally_\d+ WHERE net = \?1\), 0\) < \?3$/, "its bound reads the tally's one row");
  const [refused, three] = await statements(page(31));
  assert.equal(refused, "open", "the list is full: judged as if unclaimed");
  assert.equal(three.filter((c) => /free_|tally_/.test(c)).length, 3, "a refused claim: two key reads and the insert that took nothing");
  assert.ok(db.calls.every((c) => !/COUNT\(\*\)[^;]*FROM (free|tally)_/.test(c)), "no statement counts the list");
  assert.equal(db.db.prepare("SELECT n FROM " + db.db.prepare("SELECT name FROM sqlite_master WHERE name GLOB 'tally_*'").get().name).get().n, 30, "the tally is the list's length");
});

test("WALL2 round 1: a claim that meets a failing store is served whole, its reason noted, never held", async () => {
  const db = fakeD1(), env = ON({ METER_DB: db }), mw = makeAllowance({ fetch: stubFetch() });
  await hit(mw, page(1), { env });   // the store ready
  db.failing = /free_/;
  const r = await claimed(mw, page(2), env);
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.reason], ["unknown", "device", "store-error"]);
  assert.ok(r.body.includes("HELD-BODY"), "whole");
  assert.equal(notes(db)["store-error"], 1);
});

test("WALL2 round 1: a Film Study section this code cannot read to its end is never held with its film dropped: the page is served whole", async () => {
  const env = ON({ METER_VISITOR_LIMIT: "1", METER_NET_FACTOR: "1" }), mw = makeAllowance({ fetch: stubFetch() });
  await hit(mw, page(1), { env });
  const open = PAGE("x").replace("</article>", '<section id="film-study"><h2>Film Study</h2><iframe src="https://www.youtube-nocookie.com/embed/abc"></iframe></article>');
  const r = await hit(mw, page(2), { env, page: open });
  assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", "no-single-article"], "not held");
  assert.ok(r.body.includes("HELD-BODY") && r.body.includes("embed/abc"), "whole, the film with it");
});

// What supabase/allowance_v1.sql's open_page answers through the API gateway (SQLSTATE -> HTTP, the gateway's mapping):
// a verdict (200); "sign in first" / anonymous / no grant (42501 -> 401 signed out, 403 signed in); "not a counted page"
// (22023 -> 400); an account deleted under a still-valid token (23503 -> 409); and the gateway's own failures.
const RPC = "https://db.test/rest/v1/rpc/open_page";
const pgError = (code, message, status) => json({ code, details: null, hint: null, message }, status);
test("signed in: the database decides; 401/403 are a visitor; 'not a counted page' is served uncounted; anything else is judged as a plain visit and noted", async () => {
  const answers = {
    over: json({ state: "over", used: 100, limit: 100, renews: "2027-01-01" }),
    401: pgError("42501", "open_page: sign in first", 401), 403: pgError("42501", "permission denied for function open_page", 403),
    notPage: pgError("22023", "open_page: not a counted page", 400), bad400: pgError("PGRST102", "Empty or invalid json", 400),
    409: pgError("23503", "insert or update on table \"page_allowance\" violates foreign key constraint", 409),
    500: json({ message: "upstream" }, 500), garbage: () => new Response("{not json", { status: 200 }),
    counted: json({ state: "counted", used: 7, limit: 100 }),
  };
  let mode = "over";
  const f = stubFetch({ [RPC]: (url, init) => answers[mode](url, init) });
  const env = ON({ SUPABASE_URL: "https://db.test/", SUPABASE_ANON_KEY: "public-key" }), mw = makeAllowance({ fetch: f });
  const over = await hit(mw, "/Positions/Mount/Top", { env, headers: { authorization: "Bearer tok" } });
  assert.deepEqual([over.verdict.state, over.verdict.scope, over.verdict.limit], ["over", "account", "100"]);
  assert.equal(wallTag(over.body), '<section class="bjj-allowance-wall" data-allowance-wall="" data-allowance-used="100" data-allowance-limit="100">', "the account's count on the wall");
  assert.ok(!over.body.includes("HELD-BODY"));
  const sent = f.calls.at(-1);
  assert.equal(sent.init.headers.authorization, "Bearer tok");
  assert.equal(sent.init.headers.apikey, "public-key");
  assert.ok(sent.init.signal, "the call carries an abort signal");
  assert.deepEqual(JSON.parse(sent.init.body), { page: "/Positions/Mount/Top" });
  // WALL2 round 2: the account's hold asks whether the connection counted this place (it did not), and counts nothing
  assert.equal(countedRows(env.METER_DB), 0, "a signed-in open is not counted on the network");
  assert.equal(env.METER_DB.calls.filter((c) => /^INSERT[\s\S]*\bINTO (reads|free|tally)_/.test(c)).length, 0, "nothing inserted into a count or a list");
  for (const m of ["401", "403"]) {
    mode = m;
    const r = await hit(mw, page(Number(m)), { env, headers: { authorization: "Bearer tok" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope], ["open", "network"], m + ": a visitor, counted on the network");
  }
  mode = "counted";
  const had = await hit(mw, page(9), { env, headers: { authorization: "Bearer tok" } });
  assert.deepEqual([had.verdict.state, had.verdict.scope, had.verdict.used, had.verdict.limit], ["counted", "account", "7", "100"], "a page the account holds already: its numbers");
  assert.ok(had.body.includes("HELD-BODY"), "whole");
  mode = "notPage";
  const calls = env.METER_DB.calls.length;
  const np = await hit(mw, page(5), { env, headers: { authorization: "Bearer tok" } });
  assert.deepEqual([np.verdict.state, np.verdict.scope, np.verdict.reason], ["free", "account", "not-a-counted-page"]);
  assert.ok(np.body.includes("HELD-BODY"));
  assert.equal(env.METER_DB.calls.filter((c, i) => i >= calls && /reads_/.test(c)).length, 0, "counted nowhere");
  // WALLFIX: an answer that is not a verdict, 401, 403 or 22023 no longer serves the page whole on the token's word: the request
  // is judged as a plain visit (here a connection with room: counted on it), its reason noted
  for (const [i, [m, reason]] of [["bad400", "account-400"], ["409", "account-409"], ["500", "account-500"], ["garbage", "account-answer"]].entries()) {
    mode = m;
    const r = await hit(mw, page(60 + i), { env, headers: { authorization: "Bearer tok" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.reason], ["open", "network", undefined], m + ": a plain visit");
    assert.ok(r.body.includes("HELD-BODY"), m + ": whole, as a plain visit to a connection with room is");
  }
  assert.deepEqual(notes(env.METER_DB), { "not-a-counted-page": 1, "account-400": 1, "account-409": 1, "account-500": 1, "account-answer": 1 });
  const nav = await hit(mw, page(7), { env, headers: { authorization: "Bearer tok", "sec-fetch-mode": "navigate" } });
  assert.equal(nav.verdict.scope, "network", "a navigation's token is not read");
  const noConfig = await hit(mw, page(8), { env: { ...env, SUPABASE_ANON_KEY: undefined }, headers: { authorization: "Bearer tok" } });
  assert.equal(noConfig.verdict.scope, "network");
  assert.equal(notes(env.METER_DB)["account-config"], 1);
});

test("signed in: a database that does not answer in 800 ms: at the bound the request is judged as a plain visit, the timeout noted, the call ended", { timeout: 5000 }, async (t) => {
  t.mock.timers.reset();   // a bound is this test's subject: the real clock (FLAKE1, the hook above)
  // this stub answers only by honouring the abort: without the signal the request never ends
  const hang = stubFetch({ [RPC]: (url, init) => new Promise((_, no) => init.signal?.addEventListener("abort", () => no(init.signal.reason))) });
  const env = ON({ SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "k" });
  const t0 = Date.now(), kept = [];
  const r = await awake(() => hit(makeAllowance({ fetch: hang }), page(1), { env, kept, headers: { authorization: "Bearer tok" } }));
  const took = Date.now() - t0;
  assert.ok(took >= 700 && took < 2000, `served whole after ${took} ms`);
  const call = hang.calls.at(-1).init.signal;
  // WALLFIX: no late count: the account is not charged for a page the connection judged
  assert.ok(call?.aborted, "the call is ended at the bound");
  await Promise.all(kept);
  assert.deepEqual([r.verdict.state, r.verdict.scope], ["open", "network"], "judged as a plain visit: a connection with room counts it");
  assert.ok(r.body.includes("HELD-BODY"));
  assert.equal(notes(env.METER_DB)["account-timeout"], 1);
});

// WALL2 round 2: A HOLD NEVER HOLDS A PLACE THE CONNECTION HAS COUNTED, the account's as the device's. With a token the account is
// still the first judge and is charged as before; only a page the account would hold asks the store whether the connection has
// counted this place this period, the same read a page the connection judges costs, and inserts nothing. A store that fails or
// is slow then holds nobody: the page is served whole, its reason noted.
const SIGNED = { SUPABASE_URL: "https://db.test/", SUPABASE_ANON_KEY: "public-key" };
const accountSays = (v) => stubFetch({ [RPC]: () => json(v)() });
const OVER = { state: "over", used: 100, limit: 100, renews: "2027-01-01" }, ROOM = { state: "open", used: 3, limit: 100, renews: "2027-01-01" };
const reads = (db, from = 0) => db.calls.slice(from).filter((c) => /\b(reads|free|tally)_/.test(c));
test("WALL2 round 2: a signed-in reader is never held on a place the connection has counted this period, its claim refused and its account over", async () => {
  const env = ON({ METER_NET_FACTOR: "1", METER_FREE_FACTOR: "1", ...SIGNED }), f = accountSays(OVER), mw = makeAllowance({ fetch: f });
  const P = "/Positions/Mount/Top";
  const visit = await hit(mw, P, { env, headers: { "sec-fetch-mode": "navigate" } });
  assert.deepEqual([visit.verdict.state, visit.verdict.scope], ["open", "network"], "a plain visit: counted by the connection, whole");
  for (let i = 1; i <= 30; i++) assert.equal((await claimed(mw, page(i), env)).verdict.state, "free", `landing ${i} fills the list`);
  const from = env.METER_DB.calls.length, rows = rowsOf(env.METER_DB);
  const app = await hit(mw, P, { env, headers: { "x-bjj-free": "opened", authorization: "Bearer tok", "sec-fetch-mode": "cors" } });
  assert.deepEqual([app.verdict.state, app.verdict.scope], ["counted", "network"], "the app's own request for the same page: whole, as the visit was");
  assert.ok(app.body.includes("HELD-BODY") && !wallTag(app.body), "not held");
  assert.equal(f.calls.length, 1, "the account was asked first, as before");
  assert.equal(rowsOf(env.METER_DB), rows, "the connection counted nothing more");
  assert.deepEqual(reads(env.METER_DB, from).filter((c) => /^INSERT/.test(c) && /\breads_/.test(c)), [], "the account's hold inserts nothing into the count");
  // v1.410.3: the hold's one read is the key read (whether the place is counted), no longer the connection's count
  assert.equal(reads(env.METER_DB, from).filter((c) => /^SELECT 1 AS x FROM reads_\d+ WHERE net = \?1 AND page = \?2$/.test(c)).length, 1, "ONE key read: whether the connection counted this place");
  assert.equal(reads(env.METER_DB, from).filter((c) => /^SELECT COUNT\(\*\) AS n, COALESCE/.test(c)).length, 0, "never the connection's count");
  const again = await hit(mw, P, { env, headers: { "sec-fetch-mode": "navigate" } });
  assert.deepEqual([again.verdict.state, again.verdict.scope], ["counted", "network"], "and a plain visit straight after");
});
test("WALL2 round 2: with a token the account judges first: room on the account is charged to it, the connection spent or not, the place counted or not", async () => {
  const env = ON({ METER_NET_FACTOR: "1", METER_FREE_FACTOR: "1", ...SIGNED }), f = accountSays(ROOM), mw = makeAllowance({ fetch: f });
  for (let i = 1; i <= 30; i++) assert.equal((await hit(mw, page(i), { env, headers: { "sec-fetch-mode": "navigate" } })).verdict.state, "open", `visit ${i} spends the connection`);
  for (let i = 31; i <= 60; i++) assert.equal((await claimed(mw, page(i), env)).verdict.state, "free", `landing ${i} fills the list`);
  const fresh = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { "x-bjj-free": "landing", authorization: "Bearer tok", "sec-fetch-mode": "cors" } });
  assert.deepEqual([fresh.verdict.state, fresh.verdict.scope], ["open", "account"], "a new place, its claim refused, the connection spent: whole, charged to the account");
  assert.ok(fresh.body.includes("HELD-BODY"));
  const counted = await hit(mw, page(1), { env, headers: { authorization: "Bearer tok", "sec-fetch-mode": "cors" } });
  assert.deepEqual([counted.verdict.state, counted.verdict.scope], ["open", "account"], "a place the connection counted: still the account's, charged to it");
  assert.equal(f.calls.length, 2, "the account asked for both");
});
test("WALL2 round 2: account over, the connection under its limit, a place it has NOT counted: held by the account (as before; awaiting the owner's answer)", async () => {
  const env = ON(SIGNED), mw = makeAllowance({ fetch: accountSays(OVER) });
  const r = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { authorization: "Bearer tok", "sec-fetch-mode": "cors" } });
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.used, r.verdict.limit], ["over", "account", "100", "100"]);
  assert.equal(wallTag(r.body), '<section class="bjj-allowance-wall" data-allowance-wall="" data-allowance-used="100" data-allowance-limit="100">', "the account's wall");
  assert.equal(countedRows(env.METER_DB), 0, "the connection counts nothing for it");
  // no address or no store: the account's verdict stands, nothing asked of the store
  const nowhere = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { authorization: "Bearer tok", "CF-Connecting-IP": "garbage" } });
  const nostore = await hit(mw, "/Positions/Back-Control/Top", { env: { METER_HOLD: "on", ...SIGNED }, headers: { authorization: "Bearer tok" } });
  assert.deepEqual([nowhere, nostore].map((x) => [x.verdict.state, x.verdict.scope]), [["over", "account"], ["over", "account"]]);
});
test("WALL2 round 2: a hold (the device's or the account's) meets a store that fails: the page is served whole, never held, its reason noted", async () => {
  for (const [who, headers, extra] of [["the device", { "x-bjj-device": "used=30" }, {}], ["the account", { authorization: "Bearer tok" }, SIGNED]]) {
    const env = ON(extra), mw = makeAllowance({ fetch: accountSays(OVER) });
    env.METER_DB.failing = /^SELECT 1 AS x FROM reads_/;   // the hold's one statement (v1.410.3: the key read)
    const r = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { ...headers, "sec-fetch-mode": "cors" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.reason], ["unknown", "network", "store-error"], who);
    assert.ok(r.body.includes("HELD-BODY") && !wallTag(r.body), who + ": whole");
    assert.deepEqual(notes(env.METER_DB), { "store-error": 1 }, who + ": noted");
  }
});
test("WALL2 round 2: a hold (the device's or the account's) meets a store slower than its bound: the page is served whole at the bound, never held", { timeout: 10000 }, async (t) => {
  t.mock.timers.reset();   // the store's bound is this test's subject: the real clock (FLAKE1, the hook above)
  for (const [who, headers, extra] of [["the device", { "x-bjj-device": "used=30" }, {}], ["the account", { authorization: "Bearer tok" }, SIGNED]]) {
    const env = ON(extra), mw = makeAllowance({ fetch: accountSays(OVER) });
    env.METER_DB.latency = (sql) => (/^SELECT 1 AS x FROM reads_/.test(sql) ? 700 : 0);   // the hold's one statement (v1.410.3)
    const t0 = Date.now(), r = await hit(mw, "/Positions/Back-Control/Top", { env, headers: { ...headers, "sec-fetch-mode": "cors" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.reason], ["unknown", "network", "store-timeout"], who);
    assert.ok(r.body.includes("HELD-BODY") && !wallTag(r.body), who + ": whole");
    assert.ok(Date.now() - t0 >= 250, `${who}: the store is given its bound first`);
    assert.equal(countedRows(env.METER_DB), 0, who + ": nothing counted, on time or late");
  }
});

test("a crawler is verified by its engine's published ranges, never by its user-agent alone; unreachable ranges fail open, noted", async () => {
  const ranges = stubFetch({ "https://developers.google.com/": json({ prefixes: [{ ipv4Prefix: "66.249.64.0/27" }, { ipv6Prefix: "2001:4860:4801:10::/64" }] }) });
  const env = ON(), mw = makeAllowance({ fetch: ranges });
  for (let i = 1; i <= 90; i++) await hit(mw, page(i), { env });
  const ua = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
  const real = await hit(mw, page(200), { env, headers: { ...ua, "CF-Connecting-IP": "66.249.64.5" } });
  assert.deepEqual([real.verdict.state, real.verdict.scope], ["free", "crawler"]);
  assert.ok(real.body.includes("HELD-BODY") && real.body.includes("HELD-FAQ-ANSWER"), "the whole article and its structured data");
  assert.match(real.body, /"isAccessibleForFree":false/);
  assert.ok(ranges.calls.every((c) => c.init.signal), "every range fetch carries an abort signal");
  assert.ok(ranges.calls.every((c) => !/user-triggered/.test(c.url)), "only the search crawlers' lists");
  const v6 = await hit(mw, page(200), { env, headers: { ...ua, "CF-Connecting-IP": "2001:4860:4801:10::abcd" } });
  assert.equal(v6.verdict.scope, "crawler");
  const fake = await hit(mw, page(200), { env, headers: ua });
  assert.deepEqual([fake.verdict.state, fake.verdict.scope], ["over", "network"], "the claim alone gets a person's verdict");
  // ranges are remembered for an hour per isolate, so the unreachable case uses an engine not fetched in this file
  const nobody = makeAllowance({ fetch: stubFetch({ "https://www.bing.com/": json({}, 503) }) });
  const unreachable = await hit(nobody, page(200), { env, headers: { "user-agent": "Mozilla/5.0 (compatible; bingbot/2.0)" } });
  assert.deepEqual([unreachable.verdict.state, unreachable.verdict.reason], ["unknown", "ranges-unreachable"]);
  assert.ok(unreachable.body.includes("HELD-BODY"), "fail open");
  assert.equal(notes(env.METER_DB)["ranges-unreachable"], 1);
});

test("other engines are verified by reverse and forward DNS; a DNS check that fails, times out or floods is a PERSON", { timeout: 8000 }, async (t) => {
  t.mock.timers.reset();   // a bound is this test's subject: the real clock (FLAKE1, the hook above)
  const dns = (routes) => stubFetch(Object.fromEntries(Object.entries(routes).map(([k, v]) => ["https://cloudflare-dns.com/dns-query?name=" + k, v])));
  const ok = dns({ "7.113.0.203.in-addr.arpa&type=PTR": json({ Answer: [{ data: "crawl-203-0-113-7.applebot.apple.com." }] }),
    "crawl-203-0-113-7.applebot.apple.com&type=A": json({ Answer: [{ data: "203.0.113.7" }] }),
    "8.113.0.203.in-addr.arpa&type=PTR": json({ Answer: [{ data: "spoof.applebot.apple.com." }] }),
    "spoof.applebot.apple.com&type=A": json({ Answer: [{ data: "198.51.100.1" }] }) });
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.7", ok), "verified");
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.8", ok), "refused", "a forward lookup that does not come back refuses");
  assert.equal(await crawlerCheck("Mozilla/5.0 Safari", "203.0.113.7", ok), null);
  assert.ok(ok.calls.every((c) => c.init.signal), "every DNS lookup carries an abort signal");
  // failures: the resolver unreachable, a refused forward lookup, a PTR answer that floods, a resolver that never answers
  const throwing = stubFetch();
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.9", throwing), "refused");
  const badForward = dns({ "10.113.0.203.in-addr.arpa&type=PTR": json({ Answer: [{ data: "x.applebot.apple.com." }] }), "x.applebot.apple.com&type=A": json({}, 400) });
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.10", badForward), "refused");
  const flood = stubFetch({ "https://cloudflare-dns.com/dns-query?name=11.113.0.203.in-addr.arpa&type=PTR": json({ Answer: Array.from({ length: 60 }, (_, i) => ({ data: `h${i}.applebot.apple.com.` })) }),
    "https://cloudflare-dns.com/": json({ Answer: [] }) });
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.11", flood), "refused");
  assert.ok(flood.calls.length <= 4, `at most one reverse and three forward lookups (${flood.calls.length})`);
  const hang = stubFetch({ "https://cloudflare-dns.com/": (url, init) => new Promise((_, no) => init.signal?.addEventListener("abort", () => no(init.signal.reason))) });
  const t0 = Date.now();
  assert.equal(await awake(() => crawlerCheck("Applebot/0.1", "203.0.113.12", hang)), "refused");
  assert.ok(Date.now() - t0 < 2000, "a resolver that never answers is abandoned");
  // through the middleware: such a visitor gets a person's verdict, here the device's own count
  const r = await hit(makeAllowance({ fetch: throwing }), page(1), { env: ON(), headers: { "user-agent": "Applebot/0.1", "CF-Connecting-IP": "203.0.113.13", "x-bjj-device": "used=999" } });
  assert.deepEqual([r.verdict.state, r.verdict.scope], ["over", "device"]);
  assert.ok(!r.body.includes("HELD-BODY"));
});

test("the store failing, missing or slow: the page is served whole (fail open), the reason noted", async (t) => {
  t.mock.timers.reset();   // the store's bound is this test's subject: the real clock (FLAKE1, the hook above)
  const broken = { prepare: () => { throw new Error("D1 down"); }, batch: async () => { throw new Error("D1 down"); } };
  const mw = makeAllowance({ fetch: stubFetch() });
  for (const [env, reason] of [[ON({ METER_DB: broken }), "store-error"], [ON({ METER_DB: undefined }), "store-missing"]]) {
    const r = await hit(mw, page(1), { env });
    assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", reason]);
    assert.ok(r.body.includes("HELD-BODY"));
  }
  // only a timeout defers a count: a store that fails at once ends it, with no late attempt (no late note, no log line)
  const failing = fakeD1();
  failing.failing = /^INSERT OR IGNORE INTO reads_/;
  const logs = [], orig = console.warn;
  console.warn = (...a) => logs.push(a.join(" "));
  try {
    const r = await hit(mw, page(2), { env: ON({ METER_DB: failing }) });
    assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", "store-error"]);
  } finally { console.warn = orig; }
  assert.deepEqual(notes(failing), { "store-error": 1 });
  assert.deepEqual(logs, []);
  // a store that never answers: its late count is kept (`kept`), never settled here
  const slow = { prepare: () => ({ bind() { return this; }, first: () => new Promise(() => {}), run: () => new Promise(() => {}), all: () => new Promise(() => {}) }), batch: () => new Promise(() => {}) };
  const t0 = Date.now(), r = await hit(mw, page(1), { env: ON({ METER_DB: slow }), kept: [] });
  assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", "store-timeout"]);
  const took = Date.now() - t0;
  assert.ok(took >= 250, `the store is given its 300 ms before the page goes whole (${took} ms)`);
  assert.ok(took < 1000, `the store's budget, and the note's, are short (${took} ms)`);
});

// A SLOW STORE OR DATABASE STILL COUNTS THE PAGE (v1.377.0). The platform is played in full: `kept` is its `waitUntil`, and
// `finish` is the request ending once the response is out and all it kept has settled. From then on the fake store (and
// the fake account database) refuse every statement or call, as the runtime may cancel work nobody kept alive, so a late
// write that was not kept never lands here either. Each test fills its store on the frozen clock (FLAKE1, the hook above)
// and only then takes the real clock back.
const READS = () => "reads_" + new Date().toISOString().slice(0, 7).replace("-", "");
const rowsOf = (db) => db.db.prepare(`SELECT COUNT(*) AS n FROM ${READS()}`).get().n;
const insertsOf = (db) => db.calls.filter((c) => /^INSERT OR IGNORE INTO reads_/.test(c)).length;
const verdictReadsOf = (db) => db.calls.filter((c) => /^SELECT COUNT\(\*\) AS n, COALESCE/.test(c)).length;
async function finish(kept, ...stores) {
  const settled = await Promise.allSettled(kept);
  for (const s of stores) s.end();
  return settled;
}
const nextRequest = (db) => { db.ended = false; db.latency = 0; db.failing = null; };
const tablesOf = (db) => db.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'reads_*' ORDER BY name").all().map((t) => t.name);
const realSetTimeout = setTimeout, realClearTimeout = clearTimeout;   // taken at load, before the hook freezes the clock
// The account's database for the late tests: it holds pages per reader, answers after `latency` ms on the real clock,
// honours the call's abort, and after `end()` refuses to count (the platform cancelled the call). One call, one count, as
// open_page counts.
function fakeAccounts() {
  const me = { latency: 0, ended: false, calls: 0, failWith: 0, pages: new Map() };
  me.fetch = stubFetch({ [RPC]: async (url, init) => {
    me.calls++;
    if (me.latency) {
      await new Promise((ok, no) => {
        const t = realSetTimeout(ok, me.latency);
        init.signal?.addEventListener("abort", () => { realClearTimeout(t); no(init.signal.reason); });
      });
    }
    if (me.ended) throw new Error("the request has ended");
    if (me.failWith) return json({ message: "upstream" }, me.failWith)();
    const who = init.headers.authorization, site = siteOf(JSON.parse(init.body).page);
    const mine = me.pages.get(who) ?? new Set();
    me.pages.set(who, mine);
    const fresh = !mine.has(site);
    mine.add(site);
    return json({ state: fresh ? "open" : "counted", used: mine.size, limit: 100 })();
  } });
  me.end = () => { me.ended = true; };
  me.count = (who = "Bearer tok") => me.pages.get(who)?.size ?? 0;
  return me;
}
const captureWarn = () => { const logs = [], orig = console.warn; console.warn = (...a) => logs.push(a.join(" ")); return { logs, restore: () => { console.warn = orig; } }; };

test("a slow store still counts the page: served whole at once, and the count lands afterwards, kept alive by waitUntil", { timeout: 10000 }, async (t) => {
  const db = fakeD1(), env = ON({ METER_DB: db }), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 5; i++) assert.equal((await hit(mw, page(i), { env })).verdict.state, "open");
  assert.equal(rowsOf(db), 5, "the store holds this connection's 5 pages");
  t.mock.timers.reset();   // the store's bound is this test's subject: the real clock from here
  db.latency = 1000;       // every statement now takes a second: the count's insert alone outlasts the 300 ms bound
  const before = insertsOf(db), reads = verdictReadsOf(db), kept = [];
  const t0 = Date.now(), r = await hit(mw, page(6), { env, kept });
  const took = Date.now() - t0;
  assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", "store-timeout"]);
  assert.ok(r.body.includes("HELD-BODY"), "served whole");
  assert.ok(took >= 250 && took < 900, `served at the store's bound, not after the store (${took} ms)`);
  assert.equal(rowsOf(db), 5, "not counted yet when the page went out");
  const settled = await finish(kept, db);
  assert.ok(settled.every((s) => s.status === "fulfilled"), "nothing the request kept rejects");
  assert.equal(rowsOf(db), 6, "the count landed after the response");
  assert.equal(insertsOf(db) - before, 1, "one insert: the late count is the same count, not a second one");
  assert.equal(verdictReadsOf(db) - reads, 0, "a late count skips the verdict's read: nobody would use it");
  nextRequest(db);
  const again = await hit(mw, page(6), { env });
  assert.deepEqual([again.verdict.state, again.verdict.used], ["counted", "6"], "the page is this connection's from now on");
});

test("a slow store still admits the claim: served whole at the bound, the claim lands afterwards, one insert, kept alive by waitUntil", { timeout: 10000 }, async (t) => {
  const db = fakeD1(), env = ON({ METER_DB: db }), mw = makeAllowance({ fetch: stubFetch() });
  assert.equal((await claimed(mw, page(1), env)).verdict.state, "free");
  t.mock.timers.reset();   // the store's bound is this test's subject: the real clock from here
  db.latency = 1000;
  const inserts = () => db.calls.filter((c) => /^INSERT OR IGNORE INTO free_/.test(c)).length, before = inserts(), kept = [];
  const t0 = Date.now(), r = await hit(mw, page(2), { env, kept, headers: { "x-bjj-free": "landing", "sec-fetch-mode": "cors" } }), took = Date.now() - t0;
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.reason], ["unknown", "device", "store-timeout"]);
  assert.ok(r.body.includes("HELD-BODY"), "served whole");
  assert.ok(took >= 250 && took < 900, `served at the store's bound, not after the store (${took} ms)`);
  assert.equal(FREE(db), 1, "not admitted yet when the page went out");
  const settled = await finish(kept, db);
  assert.ok(settled.every((x) => x.status === "fulfilled"), "nothing the request kept rejects");
  assert.equal(FREE(db), 2, "the claim landed after the response");
  assert.equal(inserts() - before, 1, "one insert: the late claim is the same claim, not a second one");
  assert.equal(db.calls.filter((c) => /^SELECT 1 AS x FROM free_/.test(c)).length, 2, "one key read each, and an admitted claim reads nothing after its insert");
  assert.equal(rowsOf(db), 0, "and it counted nothing");
  // the same once more, settled by hit() itself, so the no-count property checks a late claim on time and late
  nextRequest(db); db.latency = 400;
  const late = await hit(mw, page(3), { env, headers: { "x-bjj-free": "landing", "sec-fetch-mode": "cors" } });
  assert.deepEqual([late.verdict.state, late.verdict.scope, late.verdict.reason], ["unknown", "device", "store-timeout"]);
});

test("the production entry hands the platform's waitUntil through: a slow store's late count is kept and lands", { timeout: 10000 }, async (t) => {
  const db = fakeD1(), env = ON({ METER_DB: db });
  const site = async () => new Response(PAGE("Technique"), { headers: { "content-type": "text/html; charset=utf-8" } });
  const onRequest = withAllowance(site, { fetch: stubFetch() });
  // a context built as the Pages runtime builds one: a plain object, its waitUntil bound to the worker's own context
  const kept = [], worker = { kept, waitUntil(p) { this.kept.push(p); } };
  const pagesContext = (p) => ({ request: new Request("https://site.test" + p, { headers: { "CF-Connecting-IP": "203.0.113.7" } }), env,
    params: {}, data: {}, functionPath: p, next: site, waitUntil: worker.waitUntil.bind(worker), passThroughOnException: () => {} });
  assert.equal(verdictOf(await onRequest(pagesContext(page(1)))).state, "open", "on time, on the frozen clock");
  await Promise.all(kept);
  t.mock.timers.reset();   // the real clock from here
  db.latency = 1000;
  const res = await onRequest(pagesContext(page(2)));
  assert.deepEqual([verdictOf(res).state, verdictOf(res).reason], ["unknown", "store-timeout"]);
  assert.equal(rowsOf(db), 1, "not counted yet when the page went out");
  await finish(kept, db);
  assert.equal(rowsOf(db), 2, "the count reached the platform through the entry, and landed");
});

test("one count per page whichever way the store answers: on time nothing is written after the verdict; late, never past the limit", { timeout: 10000 }, async (t) => {
  const db = fakeD1(), env = ON({ METER_DB: db }), mw = makeAllowance({ fetch: stubFetch() });
  // on time, on the frozen clock: the verdict is the store's, and nothing more is written once it is out
  let kept = [], before = insertsOf(db);
  const fast = await hit(mw, page(1), { env, kept });
  assert.deepEqual([fast.verdict.state, fast.verdict.used], ["open", "1"]);
  await finish(kept, db);
  assert.deepEqual([insertsOf(db) - before, rowsOf(db), db.refused], [1, 1, 0], "one insert, one row, nothing left pending");
  nextRequest(db);
  for (let i = 2; i <= 90; i++) await hit(mw, page(i), { env });
  assert.equal(rowsOf(db), 90, "the connection's 90");
  // the store is full and slow: the page is served whole (fail open, as before), and the late count admits nothing
  t.mock.timers.reset();   // the real clock from here
  db.latency = 1000;
  kept = []; before = insertsOf(db);
  const late = await hit(mw, page(91), { env, kept });
  assert.deepEqual([late.verdict.state, late.verdict.reason], ["unknown", "store-timeout"]);
  await finish(kept, db);
  assert.deepEqual([insertsOf(db) - before, rowsOf(db)], [1, 90], "the late count is the same conditional insert: never past the limit");
  nextRequest(db);
  assert.equal((await hit(mw, page(91), { env })).verdict.state, "over", "and it is not this connection's page afterwards");
});

test("a late count that fails is logged with its reason only and noted; the reader already has the page and nothing throws", { timeout: 10000 }, async (t) => {
  const db = fakeD1(), env = ON({ METER_DB: db }), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 3; i++) await hit(mw, page(i), { env });
  t.mock.timers.reset();   // the real clock from here
  db.latency = (sql) => (/^INSERT OR IGNORE INTO reads_/.test(sql) ? 600 : 0);   // only the count's write is slow, and it fails
  db.failing = /^INSERT OR IGNORE INTO reads_/;
  const warn = captureWarn(), kept = [];
  let r, settled;
  try {
    r = await hit(mw, page(4), { env, kept, headers: { "CF-Connecting-IP": "198.51.100.44" } });
    settled = await finish(kept, db);
  } finally { warn.restore(); }
  assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", "store-timeout"]);
  assert.ok(r.body.includes("HELD-BODY"), "served whole");
  assert.ok(settled.every((s) => s.status === "fulfilled"), "the failure is never thrown, not even to the platform");
  assert.deepEqual(warn.logs, ["[allowance] a late count did not land: D1_ERROR: the store failed"]);
  for (const needle of ["198.51.100", "Technique-4"]) assert.ok(!warn.logs.join("\n").includes(needle), `${needle} is not in the log line`);
  assert.equal(notes(db)["late-count-failed"], 1);
  assert.equal(rowsOf(db), 3, "nothing was counted");
});

test("a count kept past the month's end mints nothing and creates nothing once the next month's first request has rolled over", { timeout: 10000 }, async (t) => {
  const iso1 = await import("../site/allowance-edge.mjs?isolate=late-dec"), iso2 = await import("../site/allowance-edge.mjs?isolate=late-jan");
  const db = fakeD1(), env = ON({ METER_DB: db });
  const dec = new Date(Date.UTC(2026, 11, 31, 23, 59, 59, 900)), jan = new Date(Date.UTC(2027, 0, 1, 0, 0, 0, 100));
  t.mock.timers.reset();   // the real clock: the December count must outlast its bound
  // a cold isolate's December request: its third statement, the first after its newest-month check, waits 800 ms
  let n = 0;
  db.latency = () => (++n === 3 ? 800 : 0);
  const warn = captureWarn(), kept = [];
  let december, january;
  try {
    december = await hit(iso1.makeAllowance({ fetch: stubFetch(), now: () => dec }), page(1), { env, kept });
    // meanwhile January's first request, on another isolate, rolls the store over
    january = await hit(iso2.makeAllowance({ fetch: stubFetch(), now: () => jan }), page(2), { env });
    await finish(kept, db);
  } finally { warn.restore(); }
  assert.deepEqual([december.verdict.state, december.verdict.reason], ["unknown", "store-timeout"], "December's page went out whole");
  assert.deepEqual([january.verdict.state, january.verdict.used], ["open", "1"]);
  assert.deepEqual(tablesOf(db), ["reads_202701"], "no December table is created again");
  assert.deepEqual(db.db.prepare("SELECT month FROM salts").all().map((r) => r.month), ["2027-01"], "no December salt is minted again");
  assert.deepEqual(warn.logs, ["[allowance] a late count did not land: store-late-month"]);
  assert.equal(notes(db)["late-count-failed"], 1);
});

test("WALLFIX: a slow database charges the signed-in reader nothing: at its bound the page is judged as a plain visit, counted on the connection once, the call ended", { timeout: 10000 }, async (t) => {
  const acc = fakeAccounts(), env = ON({ SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "k" }), mw = makeAllowance({ fetch: acc.fetch });
  const signedIn = { authorization: "Bearer tok" };
  for (let i = 1; i <= 5; i++) assert.equal((await hit(mw, page(i), { env, headers: signedIn })).verdict.state, "open");
  assert.equal(acc.count(), 5, "the database holds this reader's 5 pages");
  t.mock.timers.reset();   // the database's bound is this test's subject: the real clock from here
  acc.latency = 1500;
  const calls = acc.calls, kept = [];
  const t0 = Date.now(), r = await hit(mw, page(6), { env, kept, headers: signedIn });
  const took = Date.now() - t0;
  assert.deepEqual([r.verdict.state, r.verdict.scope], ["open", "network"], "judged as a plain visit: counted on the connection");
  assert.ok(r.body.includes("HELD-BODY"), "served whole");
  assert.ok(took >= 700 && took < 1400, `judged at the database's bound, not after it (${took} ms)`);
  const settled = await finish(kept, acc, env.METER_DB);
  assert.ok(settled.every((s) => s.status === "fulfilled"), "nothing the request kept rejects");
  await new Promise((ok) => realSetTimeout(ok, 1000));   // past the database's own answer: nothing lands late
  assert.equal(acc.count(), 5, "nothing charged to the account, on time or late");
  assert.equal(acc.calls - calls, 1, "one call");
  assert.equal(rowsOf(env.METER_DB), 1, "counted on the connection, once");
  acc.ended = false; acc.latency = 0;
  const again = await hit(mw, page(6), { env, headers: signedIn });
  assert.deepEqual([again.verdict.state, again.verdict.scope, again.verdict.used], ["open", "account", "6"], "the database back: the account judges first again, and charges it now");
});

test("signed in, one call whichever way the database answers: on time nothing more is asked; late, the call is ended at the bound, nothing logged late, nothing thrown", { timeout: 10000 }, async (t) => {
  const acc = fakeAccounts(), env = ON({ SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "k" }), mw = makeAllowance({ fetch: acc.fetch });
  const signedIn = { authorization: "Bearer tok", "CF-Connecting-IP": "198.51.100.45" };
  let kept = [];
  const fast = await hit(mw, page(1), { env, kept, headers: signedIn });
  assert.deepEqual([fast.verdict.state, fast.verdict.scope], ["open", "account"]);
  await finish(kept);
  assert.deepEqual([acc.calls, acc.count()], [1, 1], "on time: one call, nothing asked after the verdict");
  t.mock.timers.reset();   // the real clock from here
  acc.latency = 1200; acc.failWith = 500;
  const warn = captureWarn();
  kept = [];
  let r, settled;
  try {
    r = await hit(mw, page(2), { env, kept, headers: signedIn });
    settled = await finish(kept, acc);
  } finally { warn.restore(); }
  assert.deepEqual([r.verdict.state, r.verdict.scope], ["open", "network"], "judged as a plain visit at the bound");
  assert.ok(r.body.includes("HELD-BODY"), "served whole");
  assert.ok(settled.every((s) => s.status === "fulfilled"), "nothing is thrown, not even to the platform");
  assert.deepEqual(warn.logs, [], "the call ended at the bound: nothing late to log");
  assert.equal(notes(env.METER_DB)["account-timeout"], 1);
  assert.equal(notes(env.METER_DB)["late-count-failed"], undefined);
  assert.deepEqual([acc.calls, acc.count()], [2, 1], "one call, and nothing counted on the account");
});

// WALLFIX: A TOKEN NEVER BUYS MORE THAN A PLAIN VISIT. An account that cannot be judged (an unexpected status, any error, no
// answer within its bound) leaves the request to the device's count and the connection's, exactly as a plain visit: the same
// numbers, the same scope, its reason noted, the call ended at the bound. Five ways it cannot be judged; `charged` counts what
// the database would have charged (a verdict it gives, on time or late).
// A NON-KILL, RECORDED (v1.410.3): these fakes, and fakeAccounts above, charge only after their latency AND a check for the
// abort, so "nothing charged to the account" is true of them by construction. A database that committed the call just before
// the bound has charged the account, and the request is then counted on the connection too (the LIMIT in the edge's header):
// no unit here can see that.
const BROKEN = ["400", "431", "500", "network", "timeout"];
const BROKEN_NOTE = { 400: "account-400", 431: "account-431", 500: "account-500", network: "account-unreachable", timeout: "account-timeout" };
function brokenAccount(way) {
  const me = { charged: 0, calls: 0 };
  me.fetch = stubFetch({ [RPC]: async (url, init) => {
    me.calls++;
    if (way === "timeout") {
      // answers after the bound unless the call is ended: then it is never charged
      await new Promise((ok, no) => {
        const t = realSetTimeout(ok, 1200);
        init.signal?.addEventListener("abort", () => { realClearTimeout(t); no(init.signal.reason); });
      });
      me.charged++;
      return json({ state: "open", used: 1, limit: 100 })();
    }
    if (way === "network") throw new TypeError("fetch failed");
    if (way === "400") return pgError("PGRST102", "Empty or invalid json", 400)();
    if (way === "431") return new Response("", { status: 431 });
    return json({ message: "upstream" }, 500)();
  } });
  return me;
}
const SIGNED_CONFIG = { SUPABASE_URL: "https://db.test/", SUPABASE_ANON_KEY: "public-key" };
const SPENT1 = { METER_VISITOR_LIMIT: "1", METER_NET_FACTOR: "1" };   // a connection of one page: the second is held
const plainOf = (r) => [r.verdict.state, r.verdict.scope, r.verdict.used, r.verdict.limit, wallTag(r.body), !!r.body?.includes("HELD-BODY")];

test("WALLFIX: a spent connection, signed out, a junk bearer of ordinary length and one of 6,000 characters, an account that cannot be judged five ways: held exactly as the plain fetch is, its reason noted", { timeout: 30000 }, async (t) => {
  t.mock.timers.reset();   // the account's bound is part of this test: the real clock
  for (const way of BROKEN) {
    const acc = brokenAccount(way), env = ON({ ...SIGNED_CONFIG, ...SPENT1 }), mw = makeAllowance({ fetch: acc.fetch });
    assert.equal((await hit(mw, page(1), { env })).verdict.state, "open", "premise: the connection's one page");
    const plain = plainOf(await hit(mw, page(2), { env }));
    assert.deepEqual(plain.slice(0, 2).concat(plain.slice(5)), ["over", "network", false], "premise: a plain fetch is held by the connection");
    for (const bearer of ["junk", "j".repeat(6000)]) {
      const r = await awake(() => hit(mw, page(2), { env, headers: { authorization: "Bearer " + bearer } }));
      assert.deepEqual(plainOf(r), plain, `${way}, a bearer of ${bearer.length}: exactly the plain fetch's verdict, numbers and wall`);
    }
    assert.equal(notes(env.METER_DB)[BROKEN_NOTE[way]], 2, `${way}: its reason noted, once a request`);
    // the device's count decides as for a plain fetch: a spent device on a connection with room
    const roomy = ON(SIGNED_CONFIG), mw2 = makeAllowance({ fetch: acc.fetch }), spentDevice = { "x-bjj-device": "used=30" };
    const plainDevice = plainOf(await hit(mw2, page(3), { env: roomy, headers: spentDevice }));
    assert.deepEqual(plainDevice.slice(0, 2), ["over", "device"], "premise: a plain fetch with a spent device's count is held by it");
    const r = await awake(() => hit(mw2, page(3), { env: roomy, headers: { ...spentDevice, authorization: "Bearer junk" } }));
    assert.deepEqual(plainOf(r), plainDevice, `${way}: a junk bearer with the device's count: held by the device, as the plain fetch is`);
    assert.equal(acc.charged, 0, `${way}: nothing charged to the account`);
  }
});

test("WALLFIX: a connection with room, a valid token, an account that cannot be judged five ways: served whole, counted on the connection once, nothing charged to the account, nothing counted twice on a retry of the same place", { timeout: 30000 }, async (t) => {
  t.mock.timers.reset();
  for (const way of BROKEN) {
    const acc = brokenAccount(way), env = ON(SIGNED_CONFIG), mw = makeAllowance({ fetch: acc.fetch }), signedIn = { authorization: "Bearer tok" };
    const r = await awake(() => hit(mw, page(1), { env, headers: signedIn }));
    assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.used], ["open", "network", "1"], `${way}: judged as a plain visit, counted on the connection`);
    assert.ok(r.body.includes("HELD-BODY"), `${way}: served whole`);
    const again = await awake(() => hit(mw, page(1), { env, headers: signedIn }));
    assert.deepEqual([again.verdict.state, again.verdict.scope, again.verdict.used], ["counted", "network", "1"], `${way}: the same place again, counted once`);
    assert.equal(rowsOf(env.METER_DB), 1, `${way}: one row on the connection`);
    assert.equal(acc.charged, 0, `${way}: nothing charged to the account, on time or late`);
    assert.equal(acc.calls, 2, `${way}: one call a request`);
  }
});

test("WALLFIX: a spent connection, a valid token, an account that cannot be judged: held as a plain visit is (during an outage a signed-in reader is treated as a visitor)", { timeout: 30000 }, async (t) => {
  t.mock.timers.reset();
  for (const way of BROKEN) {
    const acc = brokenAccount(way), env = ON({ ...SIGNED_CONFIG, ...SPENT1 }), mw = makeAllowance({ fetch: acc.fetch });
    await hit(mw, page(1), { env });
    const plain = plainOf(await hit(mw, page(2), { env }));
    const r = await awake(() => hit(mw, page(2), { env, headers: { authorization: "Bearer tok" } }));
    assert.deepEqual(plainOf(r), plain, `${way}: held as the plain fetch is`);
    assert.equal(acc.charged, 0, `${way}: nothing charged`);
  }
});

// The sum leaves out two things: the crawler check, which runs first for a user-agent that claims a crawler (1,500 ms a range
// file, 800 ms a DNS look-up, at most four look-ups; memoised per isolate), and the origin's own time (v1.410.3).
test("WALLFIX: the worst wait: a refused claim, an account that does not answer, then the connection's count: inside the sum of the three bounds (300 + 800 + 300 ms), never more", { timeout: 15000 }, async (t) => {
  const acc = brokenAccount("timeout"), db = fakeD1(), env = ON({ ...SIGNED_CONFIG, METER_DB: db, METER_VISITOR_LIMIT: "1", METER_FREE_FACTOR: "1" });
  const mw = makeAllowance({ fetch: acc.fetch }), ask = { "x-bjj-free": "landing", "sec-fetch-mode": "cors", authorization: "Bearer tok" };
  assert.equal((await claimed(mw, page(1), env)).verdict.state, "free", "premise: the free list's one page");
  t.mock.timers.reset();
  db.latency = 70;   // every statement 70 ms: the claim is refused inside its bound, and the count lands inside its own
  const t0 = Date.now(), r = await awake(() => hit(mw, page(2), { env, headers: ask }));
  const took = Date.now() - t0;
  assert.deepEqual([r.verdict.state, r.verdict.scope], ["open", "network"], "the claim refused, the account not judged: the connection counts it");
  assert.ok(took < 300 + 800 + 300 + 150, `inside the sum of the bounds (${took} ms)`);
});

test("WALLFIX: a token and a device count together (the app never sends both): the account's hold answers, not the device's", async () => {
  const env = ON({ ...SIGNED_CONFIG }), mw = makeAllowance({ fetch: accountSays({ state: "over", used: 100, limit: 100 }) });
  const r = await hit(mw, page(1), { env, headers: { authorization: "Bearer tok", "x-bjj-device": "used=30" } });
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.used, r.verdict.limit], ["over", "account", "100", "100"]);
});

// v1.410.3: A VERDICT IS ONLY WHAT `open_page` WRITES (supabase/allowance_v1.sql): one of its three states, `used` a whole number,
// `limit` a whole number or null (no limit), and an "over" always with a limit. Any other answer of 200 cannot be judged: the
// request is judged as a plain visit, noted `account-answer`. Each verdict below is compared with the plain fetch of the same
// page on a spent connection (held by it), and asked with room (counted on the connection, whole).
const NOT_A_STATE = [{}, { state: "free", used: 1, limit: 100 }, { state: "OPEN", used: 1, limit: 100 }, { state: "", used: 1, limit: 100 }];
const ILL_TYPED = [
  { state: "open", used: "3", limit: 100 }, { state: "open", limit: 100 }, { state: "open", used: -1, limit: 100 }, { state: "open", used: 1.5, limit: 100 },
  { state: "over", used: 100, limit: {} }, { state: "over", used: 100, limit: "100" }, { state: "counted", used: 7 }, { state: "over", used: 100, limit: null },
];
// a store the request never touched has no notes table: nothing noted
const notedOf = (db) => db.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'meter_daily'").get() ? notes(db)["account-answer"] ?? 0 : 0;
async function judgedAsAPlainVisit(says) {
  const spent = ON({ ...SIGNED_CONFIG, ...SPENT1 }), mw = makeAllowance({ fetch: accountSays(says) }), tok = { authorization: "Bearer tok" };
  await hit(mw, page(1), { env: spent });
  const plain = plainOf(await hit(mw, page(2), { env: spent }));
  const held = plainOf(await hit(mw, page(2), { env: spent, headers: tok }));
  const room = ON(SIGNED_CONFIG), r = await hit(makeAllowance({ fetch: accountSays(says) }), page(1), { env: room, headers: tok });
  return { plain, held, room: [r.verdict.state, r.verdict.scope, r.verdict.used, !!r.body?.includes("HELD-BODY"), countedRows(room.METER_DB)],
    noted: notedOf(spent.METER_DB) + notedOf(room.METER_DB) };
}

test("v1.410.3: an answer of 200 whose state is not one of open_page's three is not a verdict: judged as a plain visit, noted", async () => {
  for (const says of NOT_A_STATE) {
    const j = await judgedAsAPlainVisit(says), what = JSON.stringify(says);
    assert.deepEqual(j.held, j.plain, `${what}: held as the plain fetch is`);
    assert.deepEqual(j.room, ["open", "network", "1", true, 1], `${what}: with room, counted on the connection, whole`);
    assert.equal(j.noted, 2, `${what}: noted`);
  }
});

test("v1.410.3: a verdict of the wrong shape (used not a whole number, limit neither a whole number nor null, an over with no limit) cannot be judged: judged as a plain visit, noted; open_page's own shapes stand", async () => {
  for (const says of ILL_TYPED) {
    const j = await judgedAsAPlainVisit(says), what = JSON.stringify(says);
    assert.deepEqual(j.held, j.plain, `${what}: held as the plain fetch is`);
    assert.deepEqual(j.room, ["open", "network", "1", true, 1], `${what}: with room, counted on the connection, whole`);
    assert.equal(j.noted, 2, `${what}: noted`);
  }
  // the control: what open_page writes is a verdict, an unlimited account's (limit null) and a first page's included
  for (const [says, want] of [[{ state: "open", used: 3, limit: null, renews: "2027-01-01" }, ["open", "account", "3", "none"]],
    [{ state: "open", used: 1, limit: 100, renews: "2027-01-01" }, ["open", "account", "1", "100"]],
    [{ state: "over", used: 100, limit: 100, renews: "2027-01-01" }, ["over", "account", "100", "100"]]]) {
    const r = await hit(makeAllowance({ fetch: accountSays(says) }), page(1), { env: ON(SIGNED_CONFIG), headers: { authorization: "Bearer tok" } });
    assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.used, r.verdict.limit], want, JSON.stringify(says) + " stands");
  }
});

test("v1.410.3: a hold asks the connection one thing, whether it counted this place: one key read, never its count; a counted place is served whole and its verdict carries no count", async () => {
  const env = ON(), db = env.METER_DB, mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 5; i++) await hit(mw, page(i), { env });   // the connection counts five places
  const asked = (from) => db.calls.slice(from).filter((c) => /\breads_\d+\b/.test(c));
  const KEY_READ = /^SELECT 1 AS x FROM reads_\d+ WHERE net = \?1 AND page = \?2$/;
  let from = db.calls.length;
  const counted = await hit(mw, page(3), { env, headers: { "x-bjj-device": "used=30" } });
  assert.deepEqual([counted.verdict.state, counted.verdict.scope, counted.verdict.used], ["counted", "network", undefined], "whole, and no count (nothing reads one)");
  assert.ok(counted.body.includes("HELD-BODY"));
  assert.equal(asked(from).length, 1, "one statement"); assert.match(asked(from)[0], KEY_READ);
  from = db.calls.length;
  const other = await hit(mw, page(9), { env, headers: { "x-bjj-device": "used=30" } });
  assert.deepEqual([other.verdict.state, other.verdict.scope], ["over", "device"], "a place it has not counted: held by the device");
  assert.equal(asked(from).length, 1, "one statement"); assert.match(asked(from)[0], KEY_READ);
  assert.equal(rowsOf(db), 5, "nothing counted");
});

test("the address is never stored and never logged; the network is the IPv4 address or the IPv6 /64", async () => {
  assert.equal(networkOf("203.0.113.7"), "203.0.113.7");
  assert.equal(networkOf("2001:db8:aa:bb:1:2:3:4"), "2001:db8:aa:bb::/64");
  assert.equal(networkOf("2001:db8:aa:bb::9"), networkOf("2001:db8:aa:bb:ffff::1"), "one /64, one network");
  assert.notEqual(networkOf("2001:db8:aa:bb::9"), networkOf("2001:db8:aa:bc::9"));
  assert.equal(networkOf("not an address"), null);
  assert.ok(inCidr("66.249.64.31", "66.249.64.0/27") && !inCidr("66.249.64.32", "66.249.64.0/27"));
  const logs = [], orig = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(orig)) console[k] = (...a) => logs.push(a.join(" "));
  const env = ON();
  try {
    const mw = makeAllowance({ fetch: stubFetch() });
    for (const ip of ["198.51.100.23", "2001:db8:77:88::5"]) for (let i = 1; i <= 3; i++) await hit(mw, page(i), { env, headers: { "CF-Connecting-IP": ip } });
    await hit(mw, page(1), { env, headers: { "CF-Connecting-IP": "garbage" } });   // noted as no-address, nothing else
  } finally { Object.assign(console, orig); }
  const store = JSON.stringify(env.METER_DB.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()
    .flatMap(({ name }) => env.METER_DB.db.prepare(`SELECT * FROM ${name}`).all()));
  for (const needle of ["198.51.100.23", "198.51.100", "2001:db8:77:88", "garbage", "Technique-1"]) {
    assert.ok(!store.includes(needle), `${needle} is not in the store`);
    assert.ok(!logs.join("\n").includes(needle), `${needle} is not in a log line`);
  }
  assert.equal(notes(env.METER_DB)["no-address"], 1);
});

test("the limit holds EXACTLY under concurrency: 20 new pages at once at 89 of 90 admit one; 20 of one page admit it once", async () => {
  const env = ON({ METER_DB: fakeD1({ latency: 3 }) }), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 89; i++) await hit(mw, page(i), { env });
  const burst = await Promise.all(Array.from({ length: 20 }, (_, k) => hit(mw, page(1000 + k), { env })));
  assert.deepEqual([burst.filter((r) => r.verdict.state === "open").length, burst.filter((r) => r.verdict.state === "over").length], [1, 19]);
  assert.equal(env.METER_DB.db.prepare("SELECT COUNT(*) AS n FROM reads_" + new Date().toISOString().slice(0, 7).replace("-", "")).get().n, 90);
  const fresh = ON({ METER_DB: fakeD1({ latency: 3 }) });
  const same = await Promise.all(Array.from({ length: 20 }, () => hit(mw, page(1), { env: fresh })));
  assert.deepEqual([same.filter((r) => r.verdict.state === "open").length, same.filter((r) => r.verdict.state === "counted").length], [1, 19]);
});

test("a new month drops only EARLIER months: a late request dated the old month fails open and deletes nothing; one network, one code", async () => {
  const iso1 = await import("../site/allowance-edge.mjs?isolate=1"), iso2 = await import("../site/allowance-edge.mjs?isolate=2"), iso3 = await import("../site/allowance-edge.mjs?isolate=3");
  const env = ON();
  const dec = new Date(Date.UTC(2026, 11, 31, 23, 59, 59, 990)), jan = new Date(Date.UTC(2027, 0, 1, 0, 0, 0, 10));
  const via = (mod, now) => mod.makeAllowance({ fetch: stubFetch(), now: () => now });
  for (let i = 1; i <= 3; i++) await hit(via(iso1, dec), page(i), { env });
  const before = env.METER_DB.db.prepare("SELECT net FROM reads_202612 LIMIT 1").get().net;
  const first = await hit(via(iso1, jan), page(1), { env });
  assert.deepEqual([first.verdict.state, first.verdict.used, first.verdict.renews], ["open", "1", "2027-02-01"]);
  // a cold isolate finishes a request whose clock was read in December
  const lateOne = await hit(via(iso2, dec), page(60), { env });
  assert.deepEqual([lateOne.verdict.state, lateOne.verdict.reason], ["unknown", "store-late-month"]);
  assert.equal(notes(env.METER_DB)["late-count-failed"], undefined, "a refusal at once is not deferred");
  const tables = env.METER_DB.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'reads_*' ORDER BY name").all().map((t) => t.name);
  assert.deepEqual(tables, ["reads_202701"], "December's table went at the rollover, January's stays");
  assert.deepEqual(env.METER_DB.db.prepare("SELECT month FROM salts").all().map((r) => r.month), ["2027-01"]);
  assert.equal((await hit(via(iso1, jan), page(2), { env })).verdict.used, "2", "the warm isolate goes on");
  assert.equal((await hit(via(iso3, jan), page(3), { env })).verdict.used, "3", "a cold one counts on the same code");
  assert.equal(env.METER_DB.db.prepare("SELECT COUNT(DISTINCT net) AS n FROM reads_202701").get().n, 1, "one network, one code");
  assert.notEqual(env.METER_DB.db.prepare("SELECT net FROM reads_202701 LIMIT 1").get().net, before, "and not last month's");
});

test("a new month drops every EARLIER month's free list with its counts, never the current one", async () => {
  const env = ON();
  const nov = new Date(Date.UTC(2026, 10, 20)), dec = new Date(Date.UTC(2026, 11, 2));
  const via = (now) => makeAllowance({ fetch: stubFetch(), now: () => now });
  assert.equal((await claimed(via(nov), page(1), env)).verdict.state, "free");
  assert.equal(FREE(env.METER_DB, "2026-11"), 1);
  assert.equal((await claimed(via(dec), page(1), env)).verdict.state, "free", "a new month, a new list");
  const tables = env.METER_DB.db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'trigger') AND (name GLOB 'free_*' OR name GLOB 'reads_*' OR name GLOB 'tally_*') ORDER BY name").all().map((x) => x.name);
  assert.deepEqual(tables, ["free_202612", "free_202612_n", "reads_202612", "tally_202612"], "November's list, its tally and its trigger went with November's counts");
  assert.equal(env.METER_DB.db.prepare("SELECT n FROM tally_202612").get().n, 1, "December's tally starts again");
});

test("a rollover never drops the current month or a later one, even when the store holds a later table but no later salt", async () => {
  // a January request created its table, then could not mint January's salt (the store failed in between)
  const env = ON();
  env.METER_DB.db.exec("CREATE TABLE reads_202701 (net TEXT NOT NULL, page TEXT NOT NULL, PRIMARY KEY (net, page)) WITHOUT ROWID; INSERT INTO reads_202701 VALUES ('n', 'p')");
  const dec = new Date(Date.UTC(2026, 11, 31, 23, 59, 59));
  const r = await hit(makeAllowance({ fetch: stubFetch(), now: () => dec }), page(1), { env });
  assert.equal(r.verdict.state, "open", "December's request is counted in December");
  const tables = env.METER_DB.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name GLOB 'reads_*' ORDER BY name").all().map((x) => x.name);
  assert.deepEqual(tables, ["reads_202612", "reads_202701"], "January's table is still there");
  assert.equal(env.METER_DB.db.prepare("SELECT COUNT(*) AS n FROM reads_202701").get().n, 1);
});

test("a page whose article is not found exactly once is served whole, the reason noted", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 90; i++) await hit(mw, page(i), { env });
  const twice = PAGE("x").replace("</body>", "<article>another</article></body>");
  const r = await hit(mw, page(300), { env, page: twice });
  assert.deepEqual([r.verdict.state, r.verdict.reason], ["unknown", "no-single-article"]);
  assert.ok(r.body.includes("HELD-BODY"));
  assert.equal(r.res.headers.get("cache-control"), "private, max-age=300");
  assert.equal(notes(env.METER_DB)["no-single-article"], 1);
});

// ── a held REAL page keeps no sentence of the article, no heading but the title, none of its structured data ──────────
const decode = (s) => s.replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[e.toLowerCase()];
}).replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\"/g, '"').replace(/\s+/g, " ");
const texts = (html) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").split(/<[^>]+>/).map((t) => decode(t).trim()).filter(Boolean);
const strings = (v, out = []) => { if (typeof v === "string") out.push(decode(v).trim()); else if (v && typeof v === "object") for (const x of Object.values(v)) strings(x, out); return out; };
// WALL2 (v1.410.0): an embedded video is never charged for.
function filmOf(art) {
  const at = art.search(/<section\b[^>]*\bid="film-study"[^>]*>/);
  if (at < 0) return "";
  const tags = /<(\/?)section\b[^>]*>/g;
  tags.lastIndex = at;
  for (let depth = 0, m; (m = tags.exec(art));) if (m[1] ? --depth === 0 : (++depth, false)) return art.slice(at, tags.lastIndex);
  throw new Error("a Film Study section with no end");
}
const isVideoList = (j) => j?.["@type"] === "ItemList" && Array.isArray(j.itemListElement) && j.itemListElement.length > 0 && j.itemListElement.every((x) => x?.["@type"] === "VideoObject");
const videoLists = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].filter((m) => isVideoList(JSON.parse(m[1]))).map((m) => m[0]);
const iframes = (html) => html.match(/<iframe\b[^>]*>/g) || [];
const filmsKept = { pages: 0, frames: 0 };
function forbidden(html) {
  const whole = /<article\b[^>]*>([\s\S]*?)<\/article>/.exec(html)[1], film = filmOf(whole), art = film ? whole.replace(film, "") : whole;
  const title = decode(/<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1].replace(/<[^>]+>/g, "") || "").trim();
  const lead = [...art.matchAll(/<p\b[^>]*>[\s\S]*?<\/p>/g)].map((m) => m[0]).find((p) => p.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().length >= 80) || "";
  const kept = decode(lead.replace(/<[^>]+>/g, " ")) + " " + title;
  // a link to another place shows that place's name, which the site-wide list the app boots from (__rollPositions, the same
  // on every page) carries anyway: a name, not a sentence of this article
  const places = new Set([...(/window\.__rollPositions=(\[[\s\S]*?\]);?\s*<\/script>/.exec(html)?.[1] || "").matchAll(/"n":"((?:[^"\\]|\\.)*)"/g)].map((m) => decode(m[1]).trim()));
  const names = [...places].join("\n");   // a place's name, with or without its side ("… Control" in "… Control Bottom")
  const sentences = texts(art).filter((t) => t.length >= 25 && !kept.includes(t) && !names.includes(t));
  const headings = [...art.matchAll(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => decode(m[2].replace(/<[^>]+>/g, " ")).trim()).filter((h) => h.length >= 4 && h !== title);
  // the page's own short search description (meta, og, twitter) stays: the plan keeps it, and structured data repeats it
  const described = [...html.matchAll(/<meta (?:name|property)="(?:description|og:description|twitter:description)" content="([^"]*)"/g)].map((m) => decode(m[1]).trim()).join("\n");
  const data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
    .filter((j) => !["Organization", "BreadcrumbList"].includes(j["@type"]) && !isVideoList(j)).flatMap((j) => strings(j))
    .filter((t) => t.length >= 25 && !kept.includes(t) && !t.startsWith("http") && !described.includes(t));
  const cards = JSON.parse(/<script\b[^>]*\bid="page-graph-data"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] || "{}").flashcards || [];
  data.push(...cards.flatMap((c) => [c.question, c.answer]).filter((t) => typeof t === "string" && t.length >= 25).map((t) => decode(t).trim()));
  return { sentences, headings, data, lead, film };
}
async function holdReal(html, p) {
  const env = ON({ METER_VISITOR_LIMIT: "1", METER_NET_FACTOR: "1" }), mw = makeAllowance({ fetch: stubFetch() });
  await hit(mw, "/Positions/Closed-Guard/Top", { env, page: html });   // spends the connection's one page
  return hit(mw, p, { env, page: html });
}
const manifest = JSON.parse(readFileSync(path.join(ROOT, "tests/artifacts/allowance_pages/manifest.json"), "utf8")).pages;
const realPages = Object.entries(manifest).map(([name, { path: p, descriptionQuotesArticle }]) => [name, p, () => gunzipSync(readFileSync(path.join(ROOT, `tests/artifacts/allowance_pages/${name}.html.gz`))).toString("utf8"), !!descriptionQuotesArticle]);
const built = path.join(ROOT, "source/public");
if (existsSync(path.join(built, "Positions/Mount/Top.html"))) {
  for (const [name, p] of Object.entries(manifest).map(([n, v]) => [n, v.path])) realPages.push([name + " (this build)", p, () => readFileSync(path.join(built, p + ".html"), "utf8"), false]);
}
// The head's existing search description (meta, og, twitter) is kept as today, by design: search results already show it.
// On some pages it quotes a sentence or two of the article; one sample is such a page, so the exception is exercised.
const DESCRIPTION_TAGS = /<meta (?:name|property)="(?:description|og:description|twitter:description)" content="[^"]*"\s*\/?>/g;
for (const [name, p, load, quotes] of realPages) {
  test(`a held real page withholds its body, headings, contents list and structured data; its search description is kept as today: ${name} ${p}`, async () => {
    const html = load();
    const f = forbidden(html);
    assert.ok(f.sentences.length >= 20 && f.headings.length >= 2, `the page has an article to hold (${f.sentences.length} sentences, ${f.headings.length} headings)`);
    const r = await holdReal(html, p);
    assert.equal(r.verdict.state, "over");
    const description = html.match(DESCRIPTION_TAGS) || [];
    assert.deepEqual(r.body.match(DESCRIPTION_TAGS) || [], description, "the search description is kept exactly as today");
    const quoted = f.sentences.filter((t) => decode(description.join(" ")).includes(t));
    if (quotes) assert.ok(quoted.length > 0, "this sample's search description quotes its article, the case the exception is for");
    const everywhere = decode(r.body.replace(DESCRIPTION_TAGS, "")) + "\n" + [...r.res.headers].map(([k, v]) => k + ": " + v).join("\n");
    const left = (list) => list.filter((t) => everywhere.includes(t));
    assert.deepEqual(left(f.sentences), [], "article sentences left outside the kept search description");
    assert.deepEqual(left(f.headings), [], "article headings left (the table of contents included)");
    assert.deepEqual(left(f.data), [], "structured data left");
    assert.ok(f.lead && r.body.includes(f.lead), "the opening paragraph stays, as it was");
    // WALL2: an embedded video is never charged for.
    if (f.film) {
      const at = r.body.indexOf(f.film);
      assert.ok(at > r.body.indexOf(f.lead) && at < r.body.indexOf("data-allowance-wall"), "the film whole, between the opening paragraph and the wall");
      filmsKept.pages++;
    }
    assert.deepEqual(iframes(r.body), iframes(html), "every embedded video the whole page has, and nothing more");
    assert.equal(iframes(html).length > 0, !!f.film, "the sample's embeds are its film's");
    filmsKept.frames += iframes(r.body).length;
    assert.deepEqual(videoLists(r.body), videoLists(html), "the head's list of the page's videos, as it was");
    assert.equal((r.body.match(/"@type":"VideoObject"/g) || []).length, (html.match(/"@type":"VideoObject"/g) || []).length, "no video entry lost or added");
    assert.match(r.body, /data-allowance-wall/);
    // WALLEV1: a held page still loads what the page loads (the app, and postscript.js, which installs the analytics when the
    // build has a key), so the app boots on it and reports the wall it shows; and its wall carries the count (limit 1 here)
    const scripts = (h) => [...h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map((m) => m[0])
      .filter((tag) => !/^<script type="application\/ld\+json">/.test(tag) && !/\bid="page-graph-data"/.test(tag));
    assert.ok(scripts(html).some((tag) => /\bsrc="[^"]*\bpostscript\.js"/.test(tag)), "the page loads postscript.js (the sample is a real page)");
    assert.ok(scripts(html).length >= 4, `the page has its scripts (${scripts(html).length})`);
    assert.deepEqual(scripts(r.body), scripts(html), "a held page keeps every script but the structured data and the graph slice, byte for byte");
    assert.equal(wallTag(r.body), '<section class="bjj-allowance-wall" data-allowance-wall="" data-allowance-used="1" data-allowance-limit="1">');
    assert.equal(r.res.headers.get("cache-control"), "private, no-store");
    // control: the same page served whole keeps all of it
    const whole = await hit(makeAllowance({ fetch: stubFetch() }), p, { env: ON(), page: html });
    const all = decode(whole.body);
    assert.equal(whole.verdict.state, "open");
    assert.deepEqual(f.headings.filter((t) => !all.includes(t)), [], "a whole page keeps its headings");
  });
}

test("the film rule ran on real pages: held pages that kept a Film Study section and its embeds", () => {
  // the seven committed samples carry six films and 12 embeds (twice that with a local build beside them, v1.410.0): a floor,
  // so a loop that stopped holding films, or samples that lost theirs, fails
  assert.ok(filmsKept.pages >= 6 && filmsKept.frames >= 12, `${filmsKept.pages} films and ${filmsKept.frames} embeds kept`);
});

test("the no-count property ran on this file's requests: every one the store's count did not decide was checked, on time and late", () => {
  // hit() checks it on each request; a file that stopped sending them, or a property that stopped running, fails here
  assert.ok(swept.requests >= SWEPT_FLOOR.requests && swept.verdicts.size >= SWEPT_FLOOR.verdicts,
    `${swept.requests} requests of ${swept.verdicts.size} kinds checked: ${[...swept.verdicts].sort().join(" ")}`);
});
