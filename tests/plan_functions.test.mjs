// functions/api/plan/{webhook,config,manage}.js (v1.408.0), driven end to end: the real Functions, the real
// supabase/plan_v1.sql in a throwaway PostgreSQL behind a fake PostgREST, and a fake provider API. The webhook's
// signature is computed HERE with node:crypto, never with the module's own helper, so a wrong HMAC in the module
// cannot agree with itself.
//
// What the fakes do NOT serve, named so no assertion is about the harness: the provider's real payloads (the shapes
// come from its documentation pages; the sandbox is where the first real one is seen), PostgREST's own error bodies
// (a failed call is a 500 here), timeouts (AbortSignal is accepted and ignored), and Cloudflare's asset server
// (`next()` is a sentinel, so "switched off" is proved as "the handler returned next()'s own answer untouched").
//
// NOT KILLED, named so nobody reads these tests as covering it: PORTAL_RECORDS, the most portal sessions one Settings
// answer opens. It is a ceiling on provider calls per request, not a rule a player meets; no test holds running plans
// under six customer records, so a mutant that removes the cap survives this file. (CHECK_CUSTOMERS, the same kind of
// ceiling for "check again", IS pinned: past it the answer says partial, and exactly that many listings leave.)
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";
import { createHmac } from "node:crypto";
import { boot, request, uid, iso, DAY, subEvent, adjEvent, read } from "./_plan_fixtures.mjs";
import { onRequest as webhook } from "../functions/api/plan/webhook.js";
import { onRequest as config } from "../functions/api/plan/config.js";
import { onRequest as manage } from "../functions/api/plan/manage.js";

const deps = depsPromised(import.meta.url, { ...SOURCE_DEPS, modules: ["@electric-sql/pglite"] });
const { test, assert } = deps;
const { PGlite } = await deps.setup(() => deps.require("@electric-sql/pglite"));

// Test-only values. The key prefixes are assembled at run time so no scanner reads a key-shaped literal here.
const SECRET = "webhook-secret-for-tests-only";
const BIND = "bind-secret-for-tests-only";
const SERVICE = "service-key-for-tests-only";
const SUPA = "https://project.supabase.test";
const apiKey = (env) => ["pdl", env === "live" ? "live" : "sdbx", "apikey", "testsonly"].join("_");
const settings = (env = "live", over = {}) => ({
  PLAN_ON: "on", PADDLE_ENV: env, PADDLE_CLIENT_TOKEN: "client-token-tests", PADDLE_PRICE_ID: "pri_tests",
  PLAN_PRICE_TEXT: "price-text-tests", PADDLE_API_KEY: apiKey(env), PADDLE_WEBHOOK_SECRET: SECRET,
  PLAN_BIND_SECRET: BIND, SUPABASE_URL: SUPA, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ...over,
});
/** The binding proof, computed HERE (the contract between manage's "begin" and the webhook): HMAC-SHA256, keyed by
 *  PLAN_BIND_SECRET, over a labelled string naming the environment and the account. */
const proofFor = (env, account, key = BIND) =>
  createHmac("sha256", key).update(`bjjgraph plan binding v1\n${env}\n${account}`).digest("hex");
const bound = (env, account) => ({ account, proof: proofFor(env, account) });
const API = { live: "https://api.paddle.com", sandbox: "https://sandbox-api.paddle.com" };
const NEVER_NEXT = () => { throw new Error("next() must not be called while the plan is on"); };

// ── the world: PostgreSQL behind a fake PostgREST + auth, and a fake provider ────────────────────────────────────
// One database for most worlds (a boot costs about a second). A test about cancels still OWED takes a fresh one: the
// retries are environment-wide, so another test's leftovers would be its business.
let sharedDb;
async function world({ env = "live", dbFails = false, cancelFails = false, fresh = false } = {}) {
  const db = fresh ? await boot(PGlite) : (sharedDb ??= await boot(PGlite));
  const A = crypto.randomUUID(), B = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, $2), ($3, $4)",
    [A, `a-${A.slice(0, 8)}@example.com`, B, `b-${B.slice(0, 8)}@example.com`]);
  const users = new Map([
    ["token-a-" + "x".repeat(24), { id: A, email: `a-${A.slice(0, 8)}@example.com`, is_anonymous: false }],
    ["token-b-" + "x".repeat(24), { id: B, email: `b-${B.slice(0, 8)}@example.com`, is_anonymous: false }],
    ["token-anon-" + "x".repeat(21), { id: crypto.randomUUID(), is_anonymous: true }],
  ]);
  const w = { db, A, B, env, users, tokenA: [...users.keys()][0], tokenB: [...users.keys()][1], tokenAnon: [...users.keys()][2],
    calls: [], rpc: [], provider: [], subs: new Map(), customers: [], dbFails, cancelFails, logs: [], later: [] };
  w.fetch = async (url, init = {}) => {
    const u = new URL(url), method = init.method || "GET", h = new Headers(init.headers);
    w.calls.push(method + " " + u.href);
    if (u.origin === SUPA) {
      if (u.pathname === "/auth/v1/user") {
        assert.equal(h.get("apikey"), SERVICE);
        const user = users.get((h.get("Authorization") || "").replace(/^Bearer /, ""));
        return user ? Response.json(user) : new Response('{"msg":"invalid"}', { status: 401 });
      }
      const m = /^\/rest\/v1\/rpc\/(\w+)$/.exec(u.pathname);
      assert.ok(m, "only RPCs: " + u.pathname);
      assert.equal(h.get("apikey"), SERVICE);
      assert.equal(h.get("Authorization"), "Bearer " + SERVICE);
      w.rpc.push(m[1]);
      if (w.dbFails) return new Response('{"message":"down"}', { status: 503 });
      const args = JSON.parse(init.body), names = Object.keys(args);
      const r = await request(db, "service_role", null,
        `SELECT public.${m[1]}(${names.map((k, i) => `${k} => $${i + 1}`).join(", ")}) AS v`, names.map((k) => args[k]));
      return r.ok ? Response.json(r.rows[0].v) : new Response(JSON.stringify({ code: r.code }), { status: 400 });
    }
    if (u.origin === API[w.env]) {
      assert.equal(h.get("Authorization"), "Bearer " + apiKey(w.env));
      assert.equal(h.get("Paddle-Version"), "1");
      const body = init.body ? JSON.parse(init.body) : null;
      w.provider.push({ method, path: u.pathname + u.search, body });
      let m;
      if (method === "POST" && (m = /^\/subscriptions\/(\w+)\/cancel$/.exec(u.pathname))) {
        assert.deepEqual(body, { effective_from: "immediately" });
        if (w.cancelFails === true || (w.cancelFails instanceof Set && w.cancelFails.has(m[1]))) {
          return new Response('{"error":{"type":"api_error"}}', { status: 500 });
        }
        const s = w.subs.get(m[1]);
        if (!s) return new Response('{"error":{"code":"not_found"}}', { status: 404 });
        Object.assign(s, { status: "canceled", current_billing_period: null, updated_at: iso(Date.now()) });
        return Response.json({ data: s });
      }
      if (method === "GET" && (m = /^\/subscriptions\/(\w+)$/.exec(u.pathname))) {
        const s = w.subs.get(m[1]);
        return s ? Response.json({ data: s }) : new Response('{"error":{"code":"not_found"}}', { status: 404 });
      }
      if (method === "PATCH" && (m = /^\/subscriptions\/(\w+)$/.exec(u.pathname))) {
        const s = w.subs.get(m[1]);
        assert.deepEqual(body, { scheduled_change: null });
        Object.assign(s, { scheduled_change: null, updated_at: iso(Date.now()) });
        return Response.json({ data: s });
      }
      if (method === "GET" && u.pathname === "/customers") {
        return Response.json({ data: w.customers.filter((c) => c.email === u.searchParams.get("email")) });
      }
      if (method === "GET" && u.pathname === "/subscriptions") {
        return Response.json({ data: [...w.subs.values()].filter((s) => s.customer_id === u.searchParams.get("customer_id")) });
      }
      if (method === "POST" && (m = /^\/customers\/(\w+)\/portal-sessions$/.exec(u.pathname))) {
        return Response.json({ data: { id: "cpls_tests", customer_id: m[1], urls: {
          general: { overview: `https://portal.example/${m[1]}/overview` },
          subscriptions: body.subscription_ids.map((id) => ({ id,
            cancel_subscription: `https://portal.example/${m[1]}/${id}/cancel`,
            update_subscription_payment_method: `https://portal.example/${m[1]}/${id}/card` })) } } }, { status: 201 });
      }
      return new Response('{"error":{"code":"unexpected"}}', { status: 400 });
    }
    throw new Error("an unexpected request left the Function: " + url);
  };
  return w;
}
/** Run fn with the world's fetch and a console that records every line, then let the work a handler left for after
 *  its answer (context.waitUntil) finish inside the same world. The log rules are checked after. */
async function within(w, fn) {
  const realFetch = globalThis.fetch, realLog = console.log;
  globalThis.fetch = w.fetch;
  console.log = (...a) => w.logs.push(a.join(" "));
  try {
    const out = await fn();
    while (w.later.length) await Promise.allSettled(w.later.splice(0));
    return out;
  } finally { globalThis.fetch = realFetch; console.log = realLog; }
}
const ctx = (w, request, env) => ({ request, env, next: NEVER_NEXT, waitUntil: (p) => { w.later.push(p); } });
/** A provider delivery, signed here. */
function signed(raw, { secret = SECRET, ts = Math.floor(Date.now() / 1000), extraH1 = [] } = {}) {
  const h1 = createHmac("sha256", secret).update(`${ts}:${raw}`).digest("hex");
  return [`ts=${ts}`, ...extraH1.map((x) => `h1=${x}`), `h1=${h1}`].join(";");
}
function deliver(w, event, opts = {}) {
  const raw = opts.raw ?? JSON.stringify(event);
  const request = new Request("https://bjjgraph.org/api/plan/webhook", { method: "POST",
    headers: { "Content-Type": "application/json", "Paddle-Signature": opts.header ?? signed(opts.signRaw ?? raw, opts) }, body: raw });
  return within(w, () => webhook(ctx(w, request, settings(w.env, opts.env))));
}
function ask(w, token, body, env) {
  const request = new Request("https://bjjgraph.org/api/plan/manage", { method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body) });
  return within(w, () => manage(ctx(w, request, settings(w.env, env))));
}
/** A subscription the fake provider knows, and its event; its custom data carries the account's valid proof unless
 *  the test gives its own. */
function sub(w, account, over = {}) {
  const id = uid("sub"), customer = over.customer ?? uid("ctm");
  const ev = subEvent({ sub: id, customer, customData: account ? bound(w.env, account) : null, ...over });
  w.subs.set(id, ev.data);
  return { id, customer, ev };
}
const status = async (w, account) => {
  const r = await request(w.db, "authenticated", account, "SELECT public.plan_status() AS v");
  assert.ok(r.ok, r.message);
  return r.rows[0].v;
};
const owed = async (w, account) =>
  (await request(w.db, "service_role", null, "SELECT public.plan_pending_cancels($1, $2, 10) AS v", [w.env, account])).rows[0].v;
const ledger = async (w, eventId) =>
  (await w.db.query("SELECT outcome FROM public.plan_events WHERE event_id = $1", [eventId])).rows.map((r) => r.outcome);
const ms = (d) => (d instanceof Date ? d.getTime() : Date.parse(d));
/** The log rule: one line per request, never a body, an address, a name, a token or a key. */
function logIsClean(w, ...extra) {
  const forbidden = [SECRET, BIND, SERVICE, apiKey("live"), apiKey("sandbox"), w.tokenA, w.tokenB, w.A, w.B, "@", "custom_data",
    "{", ...extra];
  for (const line of w.logs) {
    assert.match(line, /^\[plan\/(webhook|config|manage)\] /, line);
    assert.doesNotMatch(line, /[0-9a-f]{64}/, `the log carries a proof or a hash: ${line}`);
    for (const f of forbidden) assert.ok(!line.includes(f), `the log carries ${JSON.stringify(f)}: ${line}`);
  }
}

// ── switched off ─────────────────────────────────────────────────────────────────────────────────────────────────

test("switched off, each Function returns next()'s own answer and reads nothing but PLAN_ON", async () => {
  for (const [name, fn] of [["webhook", webhook], ["config", config], ["manage", manage]]) {
    for (const value of [undefined, "", "off", "ON", "o n", "true", "1"]) {
      const read = [];
      const env = new Proxy(value === undefined ? {} : { PLAN_ON: value, ...settings("live", { PLAN_ON: value }) },
        { get(t, k) { read.push(k); return t[k]; } });
      const request = new Proxy({}, { get(_, k) { throw new Error(`${name} read request.${String(k)} while off`); } });
      const sentinel = new Response("static answer", { status: 404 });
      let nexts = 0;
      const realFetch = globalThis.fetch, realLog = console.log;
      const lines = [];
      globalThis.fetch = () => { throw new Error(`${name} made a request while off`); };
      console.log = (...a) => lines.push(a.join(" "));
      let out;
      try { out = await fn({ request, env, next: () => { nexts++; return sentinel; } }); }
      finally { globalThis.fetch = realFetch; console.log = realLog; }
      assert.equal(out, sentinel, `${name} with PLAN_ON=${JSON.stringify(value)} must answer next()'s own response`);
      assert.equal(nexts, 1);
      assert.deepEqual(read, ["PLAN_ON"], `${name} read ${read.join(",")} while off`);
      assert.deepEqual(lines, [], `${name} logged while off`);
    }
  }
});

test("every answer of every Function carries the site's security block byte for byte, and no-store", async () => {
  const lines = read("source/quartz/static/_headers").split("\n");
  const star = {};
  for (let i = lines.indexOf("/*") + 1; i < lines.length && /^\s+\S/.test(lines[i]); i++) {
    const [, k, v] = /^\s+([^:]+):\s*(.*)$/.exec(lines[i]);
    star[k] = v;
  }
  assert.ok(Object.keys(star).length >= 6 && star["Content-Security-Policy-Report-Only"], "the /* block was read");
  const w = await world();
  const answers = [
    await within(w, () => config({ request: new Request("https://x/api/plan/config"), env: settings(), next: NEVER_NEXT })),
    await within(w, () => config({ request: new Request("https://x/api/plan/config"), env: settings("live", { PADDLE_PRICE_ID: "" }), next: NEVER_NEXT })),
    await deliver(w, subEvent({ sub: uid("sub") }), { secret: "wrong" }),
    await deliver(w, subEvent({ sub: uid("sub"), account: w.A })),
    await ask(w, null, { action: "card" }),
    await ask(w, w.tokenA, { action: "nonsense" }),
    await within(w, () => webhook({ request: new Request("https://x/api/plan/webhook"), env: settings(), next: NEVER_NEXT })),
  ];
  for (const r of answers) {
    for (const [k, v] of Object.entries(star)) assert.equal(r.headers.get(k), v, `${r.status}: ${k}`);
    assert.equal(r.headers.get("Cache-Control"), "no-store");
  }
});

// ── the webhook: the signature ───────────────────────────────────────────────────────────────────────────────────

test("a wrong signature answers 400 and writes nothing: wrong secret, one byte changed, no header, no ts, no h1", async () => {
  const w = await world();
  const ev = subEvent({ sub: uid("sub"), account: w.A });
  const raw = JSON.stringify(ev);
  const ts = Math.floor(Date.now() / 1000);
  for (const opts of [
    { secret: "another-secret" },
    { signRaw: raw.replace('"active"', '"activf"') },
    { header: "" },
    { header: signed(raw).replace(/ts=\d+;/, "") },
    { header: `ts=${ts}` },
    { header: `ts=${ts};h1=${"0".repeat(64)}` },
    { header: signed(raw) + `;ts=${ts}` },
  ]) {
    const r = await deliver(w, ev, { ...opts, raw });
    assert.equal(r.status, 400, JSON.stringify(opts).slice(0, 80));
  }
  assert.deepEqual(w.rpc, [], "nothing reached the database");
  assert.deepEqual(await ledger(w, ev.event_id), []);
  logIsClean(w);
});

test("the timestamp: more than 5 minutes either way is refused; inside it, accepted", async () => {
  const w = await world();
  const now = Math.floor(Date.now() / 1000);
  for (const ts of [now - 301, now + 301, now - 86400]) {
    assert.equal((await deliver(w, subEvent({ sub: uid("sub"), account: w.A }), { ts })).status, 400, String(ts - now));
  }
  assert.deepEqual(w.rpc, []);
  for (const ts of [now - 290, now + 290]) {
    assert.equal((await deliver(w, subEvent({ sub: uid("sub"), account: w.A }), { ts })).status, 200, String(ts - now));
  }
});

test("several h1 values (a secret being rotated): any one that matches is accepted", async () => {
  const w = await world();
  const ev = subEvent({ sub: uid("sub"), account: w.A });
  const r = await deliver(w, ev, { extraH1: ["a".repeat(64), createHmac("sha256", "old-secret").update("x").digest("hex")] });
  assert.equal(r.status, 200);
  const ev2 = subEvent({ sub: uid("sub"), account: w.A }), raw2 = JSON.stringify(ev2);
  const header = signed(raw2) + ";h1=" + "b".repeat(64);   // the good one first
  assert.equal((await deliver(w, ev2, { raw: raw2, header })).status, 200);
});

test("a body over 256 kB is refused before anything is read into the database", async () => {
  const w = await world();
  const ev = subEvent({ sub: uid("sub"), account: w.A });
  ev.data.padding = "x".repeat(256 * 1024);
  const r = await deliver(w, ev);
  assert.equal(r.status, 413);
  assert.deepEqual(w.rpc, []);
});

// ── the webhook: the rules (5.9) ─────────────────────────────────────────────────────────────────────────────────

test("more than once: the same delivery twice answers 200 both times and is applied once", async () => {
  const w = await world();
  const s = sub(w, w.A, { end: Date.now() + 200 * DAY });
  assert.equal((await deliver(w, s.ev)).status, 200);
  assert.equal((await deliver(w, s.ev)).status, 200);
  assert.deepEqual(await ledger(w, s.ev.event_id), ["applied"]);
  assert.ok(w.logs.some((l) => /^\[plan\/webhook\] seen subscription\.updated evt_/.test(l)), w.logs.join("\n"));
  assert.equal((await status(w, w.A)).state, "paid");
  logIsClean(w);
});

test("out of order: an older event after a newer one changes nothing", async () => {
  const w = await world();
  const id = uid("sub"), t = Date.now();
  await deliver(w, subEvent({ sub: id, customData: bound(w.env, w.A), at: t, status: "canceled" }));
  const older = subEvent({ sub: id, customData: bound(w.env, w.A), at: t - 60000, end: t + 300 * DAY });
  assert.equal((await deliver(w, older)).status, 200);
  assert.deepEqual(await ledger(w, older.event_id), ["stale"]);
  const s = await status(w, w.A);
  assert.equal(s.state, "ended");
  assert.equal(ms(s.until), t);
});

test("a refund before its subscription: kept, cancelled through the API at once, and it wins when the subscription arrives", async () => {
  const w = await world();
  const t = Date.now();
  const s = sub(w, w.A, { at: t - 1000, end: t + 300 * DAY });
  const refund = adjEvent({ sub: s.id, at: t - 500 });
  assert.equal((await deliver(w, refund)).status, 200);
  assert.deepEqual(w.provider.map((p) => p.method + " " + p.path), [`POST /subscriptions/${s.id}/cancel`]);
  assert.equal(w.subs.get(s.id).status, "canceled");
  // the subscription's own (older) event arrives after: it names the account, and cannot reopen
  assert.equal((await deliver(w, s.ev)).status, 200);
  const st = await status(w, w.A);
  assert.equal(st.state, "refunded");
  assert.ok(ms(st.until) <= t - 500);
  logIsClean(w);
});

test("a refund whose cancel fails answers 500; the provider's retry is 'seen' and still cancels", async () => {
  const w = await world({ cancelFails: true });
  const t = Date.now();
  const s = sub(w, w.A, { at: t - 5000, end: t + 300 * DAY });
  await deliver(w, s.ev);
  const refund = adjEvent({ sub: s.id, at: t - 1000 });
  assert.equal((await deliver(w, refund)).status, 500, "a failed cancel must be retried by the provider");
  assert.equal((await status(w, w.A)).state, "refunded", "access closed even before the cancel succeeds");
  w.cancelFails = false;
  assert.equal((await deliver(w, refund)).status, 200);
  assert.equal(w.subs.get(s.id).status, "canceled");
  assert.equal(w.provider.filter((p) => p.path.endsWith("/cancel")).length, 2);
  // the canceled event arrives: nothing left to cancel on any later repeat
  w.provider.length = 0;
  await deliver(w, subEvent({ sub: s.id, customData: bound(w.env, w.A), at: t, status: "canceled" }));
  assert.equal((await deliver(w, refund)).status, 200);
  assert.deepEqual(w.provider, []);
});

test("a cancel the provider refuses because the subscription is already canceled counts as done", async () => {
  const w = await world();
  const t = Date.now();
  const s = sub(w, w.A, { at: t - 5000, end: t + 300 * DAY });
  await deliver(w, s.ev);
  w.subs.get(s.id).status = "canceled";
  const realFetch = w.fetch;
  w.fetch = (url, init) => (/\/cancel$/.test(new URL(url).pathname)
    ? new Response('{"error":{"code":"subscription_locked"}}', { status: 400 }) : realFetch(url, init));
  assert.equal((await deliver(w, adjEvent({ sub: s.id, at: t - 1000 }))).status, 200);
});

test("a partial refund changes nothing and calls no API", async () => {
  const w = await world();
  const t = Date.now();
  const s = sub(w, w.A, { at: t - 5000, end: t + 300 * DAY });
  await deliver(w, s.ev);
  const partial = adjEvent({ sub: s.id, kind: "partial" });
  assert.equal((await deliver(w, partial)).status, 200);
  assert.deepEqual(await ledger(w, partial.event_id), ["recorded"]);
  assert.deepEqual(w.provider, []);
  assert.equal((await status(w, w.A)).state, "paid");
});

test("past_due with a period end a year ahead: late, open until the first failure + 30 days", async () => {
  const w = await world();
  const first = Date.now() - 3 * DAY;
  const s = sub(w, w.A, { at: first, status: "past_due", start: first, end: first + 365 * DAY });
  await deliver(w, s.ev);
  const st = await status(w, w.A);
  assert.equal(st.state, "late");
  assert.equal(ms(st.until), first + 30 * DAY);
});

test("a sandbox plan on an ordinary account opens nothing; on a listed tester it does", async () => {
  const w = await world({ env: "sandbox" });
  await deliver(w, sub(w, w.A, { end: Date.now() + 300 * DAY }).ev);
  assert.equal((await status(w, w.A)).state, "free");
  await w.db.query("INSERT INTO public.plan_testers (account) VALUES ($1)", [w.B]);
  await deliver(w, sub(w, w.B, { end: Date.now() + 300 * DAY }).ev);
  assert.equal((await status(w, w.B)).state, "paid");
  const env = (await w.db.query("SELECT env FROM public.plan_events ORDER BY received_at DESC LIMIT 1")).rows[0].env;
  assert.equal(env, "sandbox", "the ledger records the deployment's environment");
});

test("a database error answers 500 (the provider retries), and calls no provider API", async () => {
  const w = await world({ dbFails: true });
  const t = Date.now();
  const s = sub(w, w.A, { at: t - 5000, end: t + 300 * DAY });
  assert.equal((await deliver(w, s.ev)).status, 500);
  assert.equal((await deliver(w, adjEvent({ sub: s.id }))).status, 500);
  assert.deepEqual(w.provider, []);
  const w2 = await world();
  const realFetch = w2.fetch;
  w2.fetch = (url, init) => (new URL(url).origin === SUPA ? Promise.reject(new TypeError("network")) : realFetch(url, init));
  assert.equal((await deliver(w2, sub(w2, w2.A).ev)).status, 500, "an unreachable database is a failure too");
  logIsClean(w);
  logIsClean(w2);
});

test("a malformed event the database refuses answers 500, not 200: nothing is silently dropped", async () => {
  const w = await world();
  const ev = subEvent({ sub: uid("sub"), account: w.A });
  delete ev.data.status;
  assert.equal((await deliver(w, ev)).status, 500);
  const notJson = "not json at all";
  assert.equal((await deliver(w, null, { raw: notJson })).status, 400);
});

test("a type the plan does not use is stored and answered 200", async () => {
  const w = await world();
  const ev = { event_id: uid("evt"), event_type: "transaction.completed", occurred_at: iso(Date.now()), data: { id: uid("txn") } };
  assert.equal((await deliver(w, ev)).status, 200);
  assert.deepEqual(await ledger(w, ev.event_id), ["ignored"]);
});

// ── settings ─────────────────────────────────────────────────────────────────────────────────────────────────────

test("a missing or malformed setting fails closed and names the SETTING in the log, never its value", async () => {
  const w = await world();
  for (const name of ["PADDLE_ENV", "PADDLE_CLIENT_TOKEN", "PADDLE_PRICE_ID", "PLAN_PRICE_TEXT", "PADDLE_API_KEY",
    "PADDLE_WEBHOOK_SECRET", "PLAN_BIND_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
    w.logs.length = 0;
    const env = settings("live", { [name]: undefined });
    const r = await within(w, () => config({ request: new Request("https://x/api/plan/config"), env, next: NEVER_NEXT }));
    assert.deepEqual(await r.json(), { on: false }, name);
    assert.match(w.logs.join("\n"), new RegExp(`\\[plan/config\\] no offer: missing or malformed setting .*${name}`));
    logIsClean(w, "client-token-tests", "pri_tests", "price-text-tests");
  }
  // the webhook and manage refuse before any request leaves
  w.calls.length = 0;
  assert.equal((await deliver(w, subEvent({ sub: uid("sub"), account: w.A }), { env: { PADDLE_WEBHOOK_SECRET: "" } })).status, 500);
  assert.equal((await deliver(w, subEvent({ sub: uid("sub"), account: w.A }), { env: { SUPABASE_URL: "http://plain.test" } })).status, 500);
  assert.equal((await ask(w, w.tokenA, { action: "card" }, { PADDLE_API_KEY: undefined })).status, 503);
  assert.deepEqual(w.calls, []);
  // an API key of the other environment is malformed
  w.logs.length = 0;
  assert.equal((await deliver(w, subEvent({ sub: uid("sub"), account: w.A }), { env: { PADDLE_API_KEY: apiKey("sandbox") } })).status, 500);
  assert.match(w.logs[0], /malformed setting PADDLE_API_KEY$/);
  logIsClean(w);
});

test("config, switched on and complete: the public values, no-store; GET and HEAD only", async () => {
  const w = await world();
  const r = await within(w, () => config({ request: new Request("https://x/api/plan/config"), env: settings("sandbox"), next: NEVER_NEXT }));
  assert.deepEqual(await r.json(), { on: true, env: "sandbox", token: "client-token-tests", price_id: "pri_tests", price_text: "price-text-tests" });
  const head = await within(w, () => config({ request: new Request("https://x/api/plan/config", { method: "HEAD" }), env: settings(), next: NEVER_NEXT }));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  const post = await within(w, () => config({ request: new Request("https://x/api/plan/config", { method: "POST" }), env: settings(), next: NEVER_NEXT }));
  assert.equal(post.status, 405);
  assert.deepEqual(w.calls, [], "config asks nobody");
  const body = JSON.stringify(await (await within(w, () => config({ request: new Request("https://x/"), env: settings(), next: NEVER_NEXT }))).json());
  for (const secret of [SECRET, SERVICE, apiKey("live"), SUPA]) assert.ok(!body.includes(secret), "config never answers a secret");
});

// ── manage ───────────────────────────────────────────────────────────────────────────────────────────────────────

test("manage asked for someone else's plan reaches only the caller's own: the body cannot name an account or a subscription", async () => {
  const w = await world();
  const a = sub(w, w.A, { end: Date.now() + 300 * DAY });
  await deliver(w, a.ev);
  w.provider.length = 0;
  for (const action of ["card", "receipts", "cancel", "keep"]) {
    const r = await ask(w, w.tokenB, { action, subscription_id: a.id, account: w.A, customer_id: a.customer });
    assert.equal(r.status, 404, action);
    assert.deepEqual(await r.json(), { error: "no_plan" });
  }
  assert.deepEqual(w.provider, [], "nothing of A's was asked of the provider");
  const own = await ask(w, w.tokenA, { action: "card", subscription_id: "sub_someoneelse" });
  assert.equal(own.status, 200);
  assert.deepEqual(await own.json(), { url: `https://portal.example/${a.customer}/${a.id}/card`, running: 1 });
  assert.deepEqual(w.provider.at(-1), { method: "POST", path: `/customers/${a.customer}/portal-sessions`, body: { subscription_ids: [a.id] } });
  logIsClean(w);
});

test("manage: card, receipts and cancel each answer a fresh portal link; no token, an anonymous one or a bad action is refused", async () => {
  const w = await world();
  const a = sub(w, w.A, { end: Date.now() + 300 * DAY });
  await deliver(w, a.ev);
  const urls = {};
  for (const action of ["card", "receipts", "cancel"]) {
    const r = await ask(w, w.tokenA, { action });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("Cache-Control"), "no-store");
    urls[action] = (await r.json()).url;
  }
  assert.deepEqual(urls, { card: `https://portal.example/${a.customer}/${a.id}/card`,
    receipts: `https://portal.example/${a.customer}/overview`, cancel: `https://portal.example/${a.customer}/${a.id}/cancel` });
  assert.equal(w.provider.filter((p) => p.path.endsWith("/portal-sessions")).length, 3, "one session per request");
  assert.equal((await ask(w, null, { action: "card" })).status, 401);
  assert.equal((await ask(w, "not-a-known-token-" + "y".repeat(20), { action: "card" })).status, 401);
  assert.equal((await ask(w, w.tokenAnon, { action: "card" })).status, 401);
  assert.equal((await ask(w, w.tokenA, { action: "delete" })).status, 400);
  assert.equal((await ask(w, w.tokenA, "not json")).status, 400);
});

test("manage keep removes the scheduled cancellation and the plan reads paid again", async () => {
  const w = await world();
  const t = Date.now(), end = t + 200 * DAY;
  const a = sub(w, w.A, { at: t - 5000, end, cancelAt: end });
  await deliver(w, a.ev);
  assert.equal((await status(w, w.A)).state, "cancelled");
  const r = await ask(w, w.tokenA, { action: "keep" });
  assert.equal(r.status, 200);
  assert.deepEqual(w.provider.at(-1), { method: "PATCH", path: `/subscriptions/${a.id}`, body: { scheduled_change: null } });
  assert.equal((await status(w, w.A)).state, "paid");
});

test("manage check, with no row yet: finds the caller's subscription by address and applies ONLY those naming the caller", async () => {
  const w = await world();
  const t = Date.now();
  const email = w.users.get(w.tokenA).email;
  const customer = uid("ctm");
  w.customers.push({ id: customer, email });
  const mine = sub(w, w.A, { at: t - 1000, end: t + 300 * DAY });
  const notMine = sub(w, w.B, { at: t - 1000, end: t + 300 * DAY });
  mine.ev.data.customer_id = customer;
  notMine.ev.data.customer_id = customer;   // same address at the provider, another account's plan
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, found: 1, running: 1, partial: false });
  assert.equal((await status(w, w.A)).state, "paid");
  assert.equal((await status(w, w.B)).state, "free");
  // and with a row: asked again by id, the same state applied twice is "seen"
  assert.equal((await ask(w, w.tokenA, { action: "check" })).status, 200);
  logIsClean(w);
});

test("manage: a database error answers 500, a provider error 502", async () => {
  const w = await world();
  const a = sub(w, w.A, { end: Date.now() + 300 * DAY });
  await deliver(w, a.ev);
  w.dbFails = true;
  assert.equal((await ask(w, w.tokenA, { action: "card" })).status, 500);
  w.dbFails = false;
  const realFetch = w.fetch;
  w.fetch = (url, init) => (new URL(url).origin === API.live ? new Response("{}", { status: 503 }) : realFetch(url, init));
  assert.equal((await ask(w, w.tokenA, { action: "card" })).status, 502);
  logIsClean(w);
});

// ── whose plan it is: the binding proof ─────────────────────────────────────────────────────────────────────────

test("begin answers the signed-in caller's own account and its proof, whatever the body names; never to anyone else", async () => {
  const w = await world();
  const r = await ask(w, w.tokenA, { action: "begin", account: w.B });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await r.json(), { account: w.A, proof: proofFor("live", w.A) });
  assert.equal((await ask(w, null, { action: "begin" })).status, 401);
  assert.equal((await ask(w, w.tokenAnon, { action: "begin" })).status, 401);
  assert.equal((await ask(w, "not-a-known-token-" + "y".repeat(20), { action: "begin" })).status, 401);
  const sandbox = await ask(w, w.tokenA, { action: "begin" }, { PADDLE_ENV: "sandbox", PADDLE_API_KEY: apiKey("sandbox") });
  assert.equal((await sandbox.json()).proof, proofFor("sandbox", w.A), "the proof names its environment");
  logIsClean(w);
});

test("a payer who names another account binds nothing: no proof, a forged one, the payer's own, another environment's", async () => {
  const w = await world();
  const t = Date.now();
  const mine = sub(w, w.A, { at: t - 9000, end: t + 300 * DAY });
  await deliver(w, mine.ev);
  const target = async () => (await request(w.db, "service_role", null, "SELECT public.plan_manage_target($1, 'live') AS v", [w.A])).rows[0].v;
  const before = { target: await target(), status: await status(w, w.A) };
  // proofs a payer can really hold: its own (from begin, as B) and one minted on the other deployment (as A)
  const payersOwn = (await (await ask(w, w.tokenB, { action: "begin" })).json()).proof;
  const otherEnv = (await (await ask(w, w.tokenA, { action: "begin" }, { PADDLE_ENV: "sandbox", PADDLE_API_KEY: apiKey("sandbox") })).json()).proof;
  for (const customData of [
    { account: w.A },
    { account: w.A, proof: proofFor("live", w.A, "a-guessed-key") },
    { account: w.A, proof: payersOwn },
    { account: w.A, proof: otherEnv },
    { account: w.A, proof: "0".repeat(64) },
    { proof: proofFor("live", w.A) },
  ]) {
    const payer = sub(w, null, { at: t, end: t + 400 * DAY, customData });
    w.logs.length = 0;
    assert.equal((await deliver(w, payer.ev)).status, 200);
    assert.ok(w.logs.some((l) => /^\[plan\/webhook\] unbound subscription\.updated evt_/.test(l)), w.logs.join("\n"));
    assert.equal((await w.db.query("SELECT account FROM public.plan_subscriptions WHERE subscription_id = $1", [payer.id])).rows[0].account,
      null, JSON.stringify(Object.keys(customData)));
    assert.deepEqual(await ledger(w, payer.ev.event_id), ["unbound"]);
  }
  assert.deepEqual(await target(), before.target, "the named account's Settings still act on its own plan");
  assert.deepEqual(await status(w, w.A), before.status);
  const portal = await ask(w, w.tokenA, { action: "card" });
  assert.deepEqual(await portal.json(), { url: `https://portal.example/${mine.customer}/${mine.id}/card`, running: 1 });
  logIsClean(w);
});

test("two running plans on one account: Settings says so and never acts on one silently", async () => {
  const w = await world();
  const t = Date.now(), customer = uid("ctm");
  const one = sub(w, w.A, { at: t - 9000, end: t + 300 * DAY, customer });
  const two = sub(w, w.A, { at: t - 8000, end: t + 30 * DAY, customer });
  await deliver(w, one.ev);
  await deliver(w, two.ev);
  assert.equal((await status(w, w.A)).running, 2);
  for (const action of ["card", "cancel"]) {
    const r = await ask(w, w.tokenA, { action });
    assert.deepEqual(await r.json(), { url: `https://portal.example/${customer}/overview`, running: 2 }, action);
  }
  const portal = w.provider.filter((p) => p.path.endsWith("/portal-sessions")).at(-1);
  assert.deepEqual(portal.body.subscription_ids, [one.id, two.id].sort(), "the portal shows both");
  const keep = await ask(w, w.tokenA, { action: "keep" });
  assert.equal(keep.status, 409);
  assert.deepEqual(await keep.json(), { error: "several", running: 2 });
  assert.ok(!w.provider.some((p) => p.method === "PATCH"), "nothing changed at the provider");
});

test("two running plans under two customer records: card, receipts and cancel reach both, one portal session per record", async () => {
  const w = await world();
  const t = Date.now(), c1 = uid("ctm"), c2 = uid("ctm");
  const one = sub(w, w.A, { at: t - 9000, end: t + 300 * DAY, customer: c1 });
  const two = sub(w, w.A, { at: t - 8000, end: t + 300 * DAY, customer: c2 });   // bought again, another address typed
  const b = sub(w, w.B, { at: t - 7000, end: t + 300 * DAY });
  for (const x of [one, two, b]) await deliver(w, x.ev);
  assert.equal((await status(w, w.A)).running, 2);
  for (const action of ["card", "receipts", "cancel"]) {
    const from = w.provider.length;
    const r = await ask(w, w.tokenA, { action });
    assert.equal(r.status, 200, action);
    const got = await r.json();
    assert.deepEqual({ ...got, urls: [...(got.urls || [])].sort() },
      { urls: [c1, c2].map((c) => `https://portal.example/${c}/overview`).sort(), running: 2 }, action);
    const sessions = w.provider.slice(from).filter((p) => p.path.endsWith("/portal-sessions"))
      .map((p) => p.path + " " + p.body.subscription_ids.join(",")).sort();
    assert.deepEqual(sessions, [`/customers/${c1}/portal-sessions ${one.id}`, `/customers/${c2}/portal-sessions ${two.id}`].sort(), action);
  }
  assert.ok(!w.provider.some((p) => p.path.includes(b.customer)), "never another account's plan");
  assert.equal((await ask(w, w.tokenA, { action: "keep" })).status, 409);
  logIsClean(w);
});

// ── "check again" ────────────────────────────────────────────────────────────────────────────────────────────────

test("check again finds a new plan under a customer the account used before, though the provider has it at another address", async () => {
  const w = await world();
  const t = Date.now(), customer = uid("ctm");
  const old = sub(w, w.A, { at: t - 400 * DAY, status: "canceled", customer });
  await deliver(w, old.ev);
  assert.equal((await status(w, w.A)).state, "ended");
  sub(w, w.A, { at: t - 1000, end: t + 300 * DAY, customer });   // bought again; its events never arrived
  w.customers.push({ id: customer, email: "another-address@example.org" });
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, found: 2, running: 1, partial: false });
  assert.equal((await status(w, w.A)).state, "paid");
  logIsClean(w);
});

test("check again finds a new plan under a new customer at the account's address while an older one is stored", async () => {
  const w = await world();
  const t = Date.now();
  const old = sub(w, w.A, { at: t - 400 * DAY, status: "canceled" });
  await deliver(w, old.ev);
  const customer = uid("ctm");
  w.customers.push({ id: customer, email: w.users.get(w.tokenA).email });
  sub(w, w.A, { at: t - 1000, end: t + 300 * DAY, customer });
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.deepEqual(await r.json(), { ok: true, found: 2, running: 1, partial: false });
  assert.equal((await status(w, w.A)).state, "paid");
});

test("check again applies only subscriptions proving the caller: an unproved one under the caller's address opens nothing", async () => {
  const w = await world();
  const customer = uid("ctm");
  w.customers.push({ id: customer, email: w.users.get(w.tokenA).email });
  const unproved = sub(w, null, { end: Date.now() + 300 * DAY, customer, customData: { account: w.A } });
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.deepEqual(await r.json(), { ok: true, found: 0, running: 0, partial: false });
  assert.equal((await status(w, w.A)).state, "free");
  assert.equal((await w.db.query("SELECT count(*) AS c FROM public.plan_subscriptions WHERE subscription_id = $1", [unproved.id])).rows[0].c, 0);
});

test("check again binds a plan its first delivery could not prove, though the provider's copy is older than that delivery", async () => {
  const w = await world();
  const t = Date.now(), customer = uid("ctm");
  w.customers.push({ id: customer, email: w.users.get(w.tokenA).email });
  const a = sub(w, w.A, { at: t - 1000, end: t + 300 * DAY, customer });   // the provider's copy, updated a second before...
  const delivery = { ...a.ev, occurred_at: iso(t) };                         // ...the event that reported it
  // the binding key was set wrong when it arrived: recorded, and nothing opens
  assert.equal((await deliver(w, delivery, { env: { PLAN_BIND_SECRET: "a-key-set-wrong-at-the-time" } })).status, 200);
  assert.deepEqual(await ledger(w, delivery.event_id), ["unbound"]);
  assert.equal((await status(w, w.A)).state, "free");
  // the key corrected, Settings checks again: the provider's copy is stale against the stored event, and still binds
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.deepEqual(await r.json(), { ok: true, found: 1, running: 1, partial: false });
  assert.equal((await status(w, w.A)).state, "paid");
  assert.deepEqual(await ledger(w, `check_${a.id}_${a.ev.data.updated_at}`), ["bound"]);
  logIsClean(w);
});

test("check again counts as found only what the database now files under the caller", async () => {
  const w = await world();
  const customer = uid("ctm");
  w.customers.push({ id: customer, email: w.users.get(w.tokenA).email });
  const a = sub(w, w.A, { end: Date.now() + 300 * DAY, customer });
  // the database already holds this id for the other environment, so this one cannot file it
  const held = await request(w.db, "service_role", null, "SELECT public.apply_plan_event('sandbox', NULL, $1) AS v", [a.ev]);
  assert.equal(held.rows[0].v.outcome, "unbound");
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.deepEqual(await r.json(), { ok: true, found: 0, running: 0, partial: false }, "proved, but not filed: not found");
  assert.equal((await status(w, w.A)).state, "free");
});

test("check again: a failed search by address hides nothing the stored customers find; a 502 only when nothing could be listed", async () => {
  const w = await world();
  const t = Date.now(), customer = uid("ctm");
  await deliver(w, sub(w, w.A, { at: t - 400 * DAY, status: "canceled", customer }).ev);
  sub(w, w.A, { at: t - 1000, end: t + 300 * DAY, customer });   // bought again; its events never arrived
  // nothing to list and nothing failed (B: no stored customer, none at its address): an answer, never a 502
  const none = await ask(w, w.tokenB, { action: "check" });
  assert.equal(none.status, 200);
  assert.deepEqual(await none.json(), { ok: true, found: 0, running: 0, partial: false });
  const realFetch = w.fetch;
  const failing = (hit) => (url, init) => (hit(new URL(url)) ? new Response("{}", { status: 503 }) : realFetch(url, init));
  w.fetch = failing((u) => u.pathname === "/customers");
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, found: 2, running: 1, partial: true });
  assert.equal((await status(w, w.A)).state, "paid");
  // nothing could be listed: B has no stored customer and its address search fails; or every call fails
  assert.equal((await ask(w, w.tokenB, { action: "check" })).status, 502);
  w.fetch = failing((u) => u.origin === API.live);
  assert.equal((await ask(w, w.tokenA, { action: "check" })).status, 502);
  logIsClean(w);
});

test("check again lists at most five customer records per call, and past them says the answer is partial", async () => {
  const w = await world();
  const email = w.users.get(w.tokenA).email;
  for (let i = 0; i < 6; i++) w.customers.push({ id: uid("ctm"), email });
  const r = await ask(w, w.tokenA, { action: "check" });
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, found: 0, running: 0, partial: true });
  assert.equal(w.provider.filter((p) => p.path.startsWith("/subscriptions?customer_id=")).length, 5, "five listings, no more");
  assert.ok(w.logs.some((l) => l.endsWith(", 1 customers not asked")), w.logs.join("\n"));
  logIsClean(w);
});

// ── cancels still owed ───────────────────────────────────────────────────────────────────────────────────────────

async function owedWorld(tc) {
  const w = await world({ fresh: true, cancelFails: true });
  tc.after(() => w.db.close());   // a fresh database each: closed when its test ends, so they never pile up
  const t = Date.now();
  const s = sub(w, w.A, { at: t - 9000, end: t + 300 * DAY });
  await deliver(w, s.ev);
  assert.equal((await deliver(w, adjEvent({ sub: s.id, at: t - 5000 }))).status, 500, "the refund's own cancel failed");
  assert.deepEqual(await owed(w, w.A), [s.id]);
  return { w, s };
}

test("a cancel still owed is ended by the next unrelated delivery, after its answer, and stored", async (tc) => {
  const { w, s } = await owedWorld(tc);
  w.cancelFails = false;   // the provider recovers, and never redelivers the refund
  const other = sub(w, w.B, { end: Date.now() + 300 * DAY });
  assert.equal((await deliver(w, other.ev)).status, 200);
  assert.equal(w.subs.get(s.id).status, "canceled");
  assert.deepEqual(await owed(w, w.A), [], "stored as canceled: no longer owed");
  assert.equal((await w.db.query("SELECT public.plan_cancels_pending_count() AS n")).rows[0].n, 0);
  assert.ok(w.logs.includes("[plan/webhook] owed cancels: 1 tried, 1 done"), w.logs.join("\n"));
  assert.equal((await status(w, w.A)).state, "refunded");
  logIsClean(w);
});

test("a cancel still owed is ended by the account's own Settings call, and by no other account's", async (tc) => {
  const { w, s } = await owedWorld(tc);
  w.cancelFails = false;
  const from = w.provider.length;
  for (const action of ["begin", "check", "card"]) await ask(w, w.tokenB, { action });
  assert.deepEqual(await owed(w, w.A), [s.id], "another account's Settings calls leave it owed");
  assert.equal(w.subs.get(s.id).status, "active");
  assert.deepEqual(w.provider.slice(from).filter((p) => p.path.endsWith("/cancel")), [], "and ask the provider to cancel nothing");
  assert.equal((await ask(w, w.tokenA, { action: "receipts" })).status, 200);
  assert.equal(w.subs.get(s.id).status, "canceled");
  assert.deepEqual(await owed(w, w.A), []);
  assert.ok(w.logs.includes("[plan/manage] owed cancels: 1 tried, 1 done"), w.logs.join("\n"));
});

test("a cancel still owed that fails again never changes the answer of the delivery that retried it", async (tc) => {
  const { w, s } = await owedWorld(tc);
  assert.equal((await deliver(w, sub(w, w.B, { end: Date.now() + 300 * DAY }).ev)).status, 200);
  assert.equal((await ask(w, w.tokenB, { action: "begin" })).status, 200);
  assert.deepEqual(await owed(w, w.A), [s.id], "still owed, still counted");
  assert.equal((await w.db.query("SELECT public.plan_cancels_pending_count() AS n")).rows[0].n, 1);
  assert.ok(w.logs.includes("[plan/webhook] owed cancels: 1 tried, 0 done"), w.logs.join("\n"));
});

test("cancels the provider refuses for good cannot starve one it would accept: each delivery starts one place further", async (tc) => {
  const w = await world({ fresh: true, cancelFails: true });
  tc.after(() => w.db.close());
  const t = Date.now();
  const ids = [];
  for (let i = 0; i < 4; i++) {
    const s = sub(w, w.A, { at: t - 90000 + i, end: t + 300 * DAY });
    await deliver(w, s.ev);
    assert.equal((await deliver(w, adjEvent({ sub: s.id, at: t - 50000 + i * 1000 }))).status, 500);
    ids.push(s.id);
  }
  assert.equal((await w.db.query("SELECT public.plan_cancels_pending_count() AS n")).rows[0].n, 4);
  w.cancelFails = new Set(ids.slice(0, 3));   // the three oldest refused for good; the newest would go through
  let deliveries = 0;
  while (w.subs.get(ids[3]).status !== "canceled" && deliveries < 8) {
    assert.equal((await deliver(w, sub(w, w.B, { end: Date.now() + 300 * DAY }).ev)).status, 200);
    deliveries++;
  }
  assert.equal(w.subs.get(ids[3]).status, "canceled", "never reached in " + deliveries + " deliveries");
  assert.ok(deliveries <= 2, `ended after ${deliveries} unrelated deliveries; the bound is owed - 3 + 1 = 2`);
  assert.deepEqual(await owed(w, w.A), ids.slice(0, 3), "the refused three stay owed, and counted");
  logIsClean(w);
});

// ── settings ─────────────────────────────────────────────────────────────────────────────────────────────────────

test("settings are trimmed: a pasted newline still verifies; whitespace alone is missing; PADDLE_ENV is exactly one of two", async () => {
  const w = await world();
  const a = sub(w, w.A, { end: Date.now() + 300 * DAY });
  const pasted = { PADDLE_WEBHOOK_SECRET: SECRET + "\n", PLAN_BIND_SECRET: " " + BIND + "\r\n", PADDLE_ENV: " live\n", PLAN_ON: "on\n" };
  assert.equal((await deliver(w, a.ev, { env: pasted })).status, 200);
  assert.equal((await status(w, w.A)).state, "paid", "the proof verified under the trimmed key");
  for (const bad of ["constructor", "toString", "__proto__", "Live", "production"]) {
    w.logs.length = 0;
    assert.equal((await deliver(w, sub(w, w.A).ev, { env: { PADDLE_ENV: bad } })).status, 500, bad);
    assert.match(w.logs[0] ?? "", /missing or malformed setting PADDLE_ENV/, bad);
  }
  const blank = await within(w, () => config(ctx(w, new Request("https://x/api/plan/config"), settings("live", { PLAN_BIND_SECRET: " \n\t" }))));
  assert.deepEqual(await blank.json(), { on: false });
  const on = await within(w, () => config(ctx(w, new Request("https://x/api/plan/config"), settings("live", { PLAN_ON: " on\n" }))));
  assert.equal((await on.json()).on, true, "a pasted newline on the switch still means on");
  logIsClean(w, "client-token-tests", "pri_tests", "price-text-tests");
});
