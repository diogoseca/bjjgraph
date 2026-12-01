// site/allowance-edge.mjs (v1.312.0): the monthly allowance of new pages, held at the edge.
//
// The middleware is driven exactly as Pages drives it: a Request, an env, and `next()` standing for the rest of the chain
// (here a fixed article page). The network store is a D1 stand-in over node:sqlite (D1 is SQLite), recording every call;
// subrequests (the account database, crawler ranges, DNS) go through a recorded stub, never the network. So "off" can be
// proved to make ZERO store calls and ZERO subrequests, and every verdict is read from what the middleware RETURNED.
//
// Not covered here: the Workers runtime itself (the local proof runs it under workerd, see the PR), the platform's own
// request headers (checked on the preview), and two isolates racing at a network's limit (off by one at most).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { makeAllowance, withAllowance, meterNumbers, networkOf, inCidr, crawlerCheck, METER_DEFAULTS } from "../site/allowance-edge.mjs";
import { withRedirects } from "../site/agent-response.mjs";

const LEAD = "The sweep starts from a seated guard: you pull the opponent's weight over your shin and lift as they post.";
const PAGE = (title) => `<!DOCTYPE html><html><head><title>${title} | BJJ Graph</title>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebPage","name":"${title}"}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":"Why?","acceptedAnswer":{"@type":"Answer","text":"HELD-FAQ-ANSWER"}}]}</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"HowTo","name":"How","step":[{"@type":"HowToStep","text":"HELD-STEP"}]}</script>
</head><body><h1 class="article-title">${title}</h1><article class="popover-hint"><p>Also known as: a short line</p>
<h2 id="how-it-works">How it works</h2><p>${LEAD}</p><h2 id="details">Details</h2><p>HELD-BODY with $& and $1 in it.</p></article></body></html>`;

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  const calls = [];
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => { calls.push(sql); return db.prepare(sql).get(...args) ?? null; },
    run: async () => { calls.push(sql); db.prepare(sql).run(...args); return { success: true }; },
    all: async () => { calls.push(sql); return { results: db.prepare(sql).all(...args) }; },
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run(); return []; }, calls, db };
}
function stubFetch(routes = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    for (const [prefix, answer] of Object.entries(routes)) if (String(url).startsWith(prefix)) return typeof answer === "function" ? answer(url, init) : answer();
    throw new Error("no route for " + url);
  };
  fn.calls = calls;
  return fn;
}
const json = (v, status = 200) => () => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
const ON = (over = {}) => ({ METER_HOLD: "on", METER_DB: fakeD1(), ...over });

async function hit(mw, path, { env, headers = {}, page, status = 200, type = "text/html; charset=utf-8" } = {}) {
  const request = new Request("https://site.test" + path, { headers: { "CF-Connecting-IP": "203.0.113.7", ...headers } });
  const served = new Response(page ?? PAGE(path.split("/").pop()), { status, headers: { "content-type": type, "cache-control": "public, max-age=300, stale-while-revalidate=3600", "x-content-type-options": "nosniff", etag: '"abc"' } });
  let nexts = 0;
  const res = await mw({ request, env, next: async () => { nexts++; return served; } });
  const verdict = Object.fromEntries((res.headers.get("x-bjj-allowance") || "").split(";").filter(Boolean).map((kv) => kv.trim().split("=")));
  return { res, served, nexts, verdict, body: res === served ? null : await res.text() };
}
const page = (i) => `/Transitions/Technique-${i}`;

test("the owner's numbers are the defaults: a visitor's 30, a connection's 90 (factor 3)", () => {
  assert.deepEqual(METER_DEFAULTS, { visitorLimit: 30, netFactor: 3 });
  assert.deepEqual(meterNumbers({}), { visitorLimit: 30, netFactor: 3, networkLimit: 90 });
  assert.deepEqual(meterNumbers({ METER_VISITOR_LIMIT: "20", METER_NET_FACTOR: "2" }), { visitorLimit: 20, netFactor: 2, networkLimit: 40 });
  assert.deepEqual(meterNumbers({ METER_VISITOR_LIMIT: "x", METER_NET_FACTOR: "-1" }), { visitorLimit: 30, netFactor: 3, networkLimit: 90 });
});

test("OFF (no switch, or anything but \"on\"): the very same response, zero store calls, zero subrequests, no log", async () => {
  const logs = [];
  const orig = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(orig)) console[k] = (...a) => logs.push(a.join(" "));
  try {
    for (const env of [{}, { METER_HOLD: "off" }, { METER_HOLD: "ON" }, { METER_HOLD: "1" }]) {
      const db = fakeD1(), f = stubFetch();
      const mw = makeAllowance({ fetch: f });
      for (const [path, headers] of [[page(1), {}], ["/Positions/Mount/Top", { authorization: "Bearer t", "x-bjj-free": "answered" }],
        [page(2), { "user-agent": "Googlebot/2.1" }], ["/Principles/Alignment", {}], ["/", {}]]) {
        const r = await hit(mw, path, { env: { ...env, METER_DB: db, SUPABASE_URL: "https://db.test", SUPABASE_ANON_KEY: "k" }, headers });
        assert.equal(r.res, r.served, `${JSON.stringify(env)} ${path}: the response object itself`);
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
  const over = await hit(mw, page(91), { env });
  assert.deepEqual([over.verdict.state, over.verdict.scope, over.verdict.used, over.verdict.limit], ["over", "network", "90", "90"]);
  assert.equal(over.res.headers.get("cache-control"), "private, no-store");
  for (const held of ["HELD-BODY", "HELD-FAQ-ANSWER", "HELD-STEP", "How it works"]) assert.ok(!over.body.includes(held), `${held} is held back`);
  assert.ok(over.body.includes(LEAD), "the opening paragraph stays");
  assert.ok(over.body.includes('<h1 class="article-title">Technique-91</h1>'), "the title stays");
  assert.match(over.body, /data-allowance-wall/);
  assert.match(over.body, /New pages open again on 1 /);
  const again = await hit(mw, page(1), { env });
  assert.equal(again.verdict.state, "counted");
  assert.ok(again.body.includes("HELD-BODY with $& and $1 in it."), "whole, and its text untouched by the rewrite");
  assert.equal(again.res.headers.get("cache-control"), "private, max-age=300");
  for (const h of ["etag", "content-length"]) assert.equal(again.res.headers.get(h), null, `${h} described the old body`);
  assert.equal(again.res.headers.get("x-content-type-options"), "nosniff", "the chain's own headers are kept");
});

test("ON: every article carries the paywalled-content markup, the class it names is on the article exactly once", async () => {
  const r = await hit(makeAllowance({ fetch: stubFetch() }), page(1), { env: ON() });
  assert.match(r.body, /"isAccessibleForFree":false,"hasPart":\{"@type":"WebPageElement","isAccessibleForFree":false,"cssSelector":"\.bjj-metered"\}/);
  assert.equal(r.body.match(/class="bjj-metered popover-hint"/g)?.length, 1);
});

test("a place's two sides and its hub are one page; a missing page and a request that is not for an article are never counted", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  assert.equal((await hit(mw, "/Positions/Mount/Top", { env })).verdict.state, "open");
  assert.equal((await hit(mw, "/Positions/Mount/Bottom", { env })).verdict.state, "counted");
  assert.equal((await hit(mw, "/Positions/Mount", { env })).verdict.state, "counted");
  const missing = await hit(mw, page(7), { env, status: 404 });
  assert.equal(missing.res, missing.served);
  for (const [path, headers] of [["/Principles/Alignment", {}], ["/Systems/Some-System", {}], ["/Positions", {}], [page(8), { accept: "text/markdown" }]]) {
    const r = await hit(mw, path, { env, headers });
    assert.equal(r.res, r.served, path + " passes untouched");
  }
  assert.equal((await hit(mw, page(9), { env })).verdict.used, "2", "only Mount and Technique-9 were counted");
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

test("the device's own count, sent by the app, can only hold a page back", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  const r = await hit(mw, page(1), { env, headers: { "x-bjj-device": "used=30" } });
  assert.deepEqual([r.verdict.state, r.verdict.scope, r.verdict.limit], ["over", "device", "30"]);
  assert.equal(env.METER_DB.calls.length, 0, "decided without the store");
  assert.equal((await hit(mw, page(1), { env, headers: { "x-bjj-device": "used=29" } })).verdict.state, "open");
  assert.equal((await hit(mw, page(2), { env, headers: { "x-bjj-device": "used=30", "sec-fetch-mode": "navigate" } })).verdict.state, "open", "not read on a navigation");
});

test("signed in: the database decides; a bad sign-in is a signed-out visitor; a silent database fails open", async () => {
  const rpc = "https://db.test/rest/v1/rpc/open_page";
  const answers = { over: json({ state: "over", used: 100, limit: 100, renews: "2027-01-01" }), bad: json({ message: "JWT expired" }, 401), down: json({}, 500) };
  let mode = "over";
  const f = stubFetch({ [rpc]: (url, init) => answers[mode](url, init) });
  const env = ON({ SUPABASE_URL: "https://db.test/", SUPABASE_ANON_KEY: "public-key" }), mw = makeAllowance({ fetch: f });
  const over = await hit(mw, "/Positions/Mount/Top", { env, headers: { authorization: "Bearer tok" } });
  assert.deepEqual([over.verdict.state, over.verdict.scope, over.verdict.limit], ["over", "account", "100"]);
  assert.ok(!over.body.includes("HELD-BODY"));
  const sent = f.calls.at(-1);
  assert.equal(sent.init.headers.authorization, "Bearer tok");
  assert.equal(sent.init.headers.apikey, "public-key");
  assert.deepEqual(JSON.parse(sent.init.body), { page: "/Positions/Mount/Top" });
  assert.equal(env.METER_DB.calls.length, 0, "a signed-in open is not counted on the network");
  mode = "bad";
  assert.equal((await hit(mw, page(1), { env, headers: { authorization: "Bearer tok" } })).verdict.scope, "network");
  mode = "down";
  const down = await hit(mw, page(2), { env, headers: { authorization: "Bearer tok" } });
  assert.deepEqual([down.verdict.state, down.verdict.scope], ["unknown", "account"]);
  assert.ok(down.body.includes("HELD-BODY"), "fail open");
  const nav = await hit(mw, page(3), { env, headers: { authorization: "Bearer tok", "sec-fetch-mode": "navigate" } });
  assert.equal(nav.verdict.scope, "network");
});

test("a crawler is verified by its engine's published ranges, never by its user-agent alone", async () => {
  const ranges = stubFetch({ "https://developers.google.com/": json({ prefixes: [{ ipv4Prefix: "66.249.64.0/27" }, { ipv6Prefix: "2001:4860:4801:10::/64" }] }) });
  const env = ON(), mw = makeAllowance({ fetch: ranges });
  for (let i = 1; i <= 90; i++) await hit(mw, page(i), { env });
  const ua = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
  const real = await hit(mw, page(200), { env, headers: { ...ua, "CF-Connecting-IP": "66.249.64.5" } });
  assert.deepEqual([real.verdict.state, real.verdict.scope], ["free", "crawler"]);
  assert.ok(real.body.includes("HELD-BODY") && real.body.includes("HELD-FAQ-ANSWER"), "the whole article and its structured data");
  assert.match(real.body, /"isAccessibleForFree":false/);
  const v6 = await hit(mw, page(200), { env, headers: { ...ua, "CF-Connecting-IP": "2001:4860:4801:10::abcd" } });
  assert.equal(v6.verdict.scope, "crawler");
  const fake = await hit(mw, page(200), { env, headers: ua });
  assert.deepEqual([fake.verdict.state, fake.verdict.scope], ["over", "network"], "the claim alone gets a person's verdict");
  // ranges are remembered for an hour per isolate, so the unreachable case uses an engine not fetched in this file
  const nobody = makeAllowance({ fetch: stubFetch({ "https://www.bing.com/": json({}, 503) }) });
  const unreachable = await hit(nobody, page(200), { env, headers: { "user-agent": "Mozilla/5.0 (compatible; bingbot/2.0)" } });
  assert.equal(unreachable.verdict.state, "unknown", "ranges that cannot be fetched: whole (fail open)");
  assert.ok(unreachable.body.includes("HELD-BODY"));
});

test("other engines are verified by reverse and forward DNS", async () => {
  const dns = stubFetch({ "https://cloudflare-dns.com/dns-query?name=7.113.0.203.in-addr.arpa&type=PTR": json({ Answer: [{ data: "crawl-203-0-113-7.applebot.apple.com." }] }),
    "https://cloudflare-dns.com/dns-query?name=crawl-203-0-113-7.applebot.apple.com&type=A": json({ Answer: [{ data: "203.0.113.7" }] }),
    "https://cloudflare-dns.com/dns-query?name=8.113.0.203.in-addr.arpa&type=PTR": json({ Answer: [{ data: "spoof.applebot.apple.com." }] }),
    "https://cloudflare-dns.com/dns-query?name=spoof.applebot.apple.com&type=A": json({ Answer: [{ data: "198.51.100.1" }] }) });
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.7", dns), "verified");
  assert.equal(await crawlerCheck("Applebot/0.1", "203.0.113.8", dns), "refused", "a forward lookup that does not come back refuses");
  assert.equal(await crawlerCheck("Mozilla/5.0 Safari", "203.0.113.7", dns), null);
});

test("the store failing, missing or slow: the page is served whole (fail open)", async () => {
  const broken = { prepare: () => { throw new Error("D1 down"); }, batch: async () => { throw new Error("D1 down"); } };
  const mw = makeAllowance({ fetch: stubFetch() });
  for (const env of [ON({ METER_DB: broken }), ON({ METER_DB: undefined })]) {
    const r = await hit(mw, page(1), { env });
    assert.equal(r.verdict.state, "unknown");
    assert.ok(r.body.includes("HELD-BODY"));
  }
  const slow = { prepare: () => ({ bind() { return this; }, first: () => new Promise(() => {}), run: () => new Promise(() => {}), all: () => new Promise(() => {}) }), batch: () => new Promise(() => {}) };
  const t0 = Date.now(), r = await hit(mw, page(1), { env: ON({ METER_DB: slow }) });
  assert.equal(r.verdict.state, "unknown");
  assert.ok(Date.now() - t0 < 2000, "the store's budget is short");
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
  } finally { Object.assign(console, orig); }
  const rows = JSON.stringify(env.METER_DB.db.prepare("SELECT * FROM sqlite_master").all()) +
    JSON.stringify(env.METER_DB.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().flatMap(({ name }) => env.METER_DB.db.prepare(`SELECT * FROM ${name}`).all()));
  for (const needle of ["198.51.100.23", "198.51.100", "2001:db8:77:88", "Technique-1"]) {
    assert.ok(!rows.includes(needle), `${needle} is not in the store`);
    assert.ok(!logs.join("\n").includes(needle), `${needle} is not in a log line`);
  }
  assert.ok(env.METER_DB.db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name GLOB 'reads_*'").get().n === 1);
});

test("a new month drops the last month's table and salt: the same network starts at zero under a new code", async () => {
  const env = ON();
  let now = new Date(Date.UTC(2026, 11, 31, 23, 0));
  const mw = makeAllowance({ fetch: stubFetch(), now: () => now });
  for (let i = 1; i <= 3; i++) await hit(mw, page(i), { env });
  const before = env.METER_DB.db.prepare("SELECT net FROM reads_202612 LIMIT 1").get().net;
  now = new Date(Date.UTC(2027, 0, 1, 0, 5));
  const r = await hit(mw, page(1), { env });
  assert.deepEqual([r.verdict.state, r.verdict.used, r.verdict.renews], ["open", "1", "2027-02-01"]);
  const tables = env.METER_DB.db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all().map((t) => t.name);
  assert.deepEqual(tables, ["reads_202701", "salts"]);
  assert.equal(env.METER_DB.db.prepare("SELECT count(*) AS n FROM salts").get().n, 1);
  assert.notEqual(env.METER_DB.db.prepare("SELECT net FROM reads_202701").get().net, before);
});

test("a page whose article is not found exactly once is served whole", async () => {
  const env = ON(), mw = makeAllowance({ fetch: stubFetch() });
  for (let i = 1; i <= 90; i++) await hit(mw, page(i), { env });
  const twice = PAGE("x").replace("</body>", "<article>another</article></body>");
  const r = await hit(mw, page(300), { env, page: twice });
  assert.equal(r.verdict.state, "unknown");
  assert.ok(r.body.includes("HELD-BODY"));
  assert.equal(r.res.headers.get("cache-control"), "private, max-age=300");
});
