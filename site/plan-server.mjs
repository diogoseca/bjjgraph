/**
 * THE PLAN'S SERVER SIDE (v1.408.0): three Pages Functions share this file.
 *   functions/api/plan/config.js   GET   whether the plan is offered here, and the public values the form needs
 *   functions/api/plan/webhook.js  POST  the provider's signed events -> public.apply_plan_event (supabase/plan_v1.sql)
 *   functions/api/plan/manage.js   POST  Settings, for the SIGNED-IN account: the binding proof, a portal link, "keep",
 *                                        or "check again"
 * The provider is Paddle Billing; its pages were read on 17 Dec 2026 and are cited where a rule comes from them.
 *
 * SWITCHED OFF UNLESS the Pages variable PLAN_ON is "on". Off, every handler returns `context.next()` ITSELF, before
 * it reads the method, the headers or the body, and makes no request: the path answers exactly as it did before
 * these Functions existed (the static 404, or 405 to a POST), which is what tests/plan_functions.test.mjs pins.
 *
 * SETTINGS are read from the deployment's environment by name (never a value in this repository), each TRIMMED of
 * surrounding whitespace first: a pasted newline on a secret would otherwise make every signature a mismatch. A
 * missing, empty or malformed one fails CLOSED: config offers nothing, the webhook answers 500 (the provider retries
 * and lists the failure), manage answers 503. The log line names the SETTING, never its value.
 *
 * THE LOG never carries a request body, an address, a name, a token, a proof or a key: one line per request with
 * the outcome, the event's type and its id (the provider's own opaque identifier), or counts.
 *
 * WHOSE PLAN IT IS. A subscription's custom data is written by the buyer's browser, so it can name any account. The
 * server therefore binds a subscription only to an account it can PROVE: manage's "begin" answers the signed-in
 * caller's account id and a proof, HMAC-SHA256 over a labelled string naming this environment and that account,
 * keyed by PLAN_BIND_SECRET (its own key: one derived from the webhook secret would change exactly when a wrong
 * webhook secret is corrected, the lost-events case "check again" exists to repair). The checkout carries both in its
 * custom data; the webhook recomputes the proof, compares it in constant time, and hands the database the VERIFIED
 * account as an argument of its own. No valid proof: the event is recorded, the subscription is stored with no
 * account, nothing opens. The proof does not expire: only the account's own session can obtain it, and it is
 * checked once, when a subscription is first bound (an account is never moved afterwards).
 *
 * THE WEBHOOK, in order (each rule is a test):
 *   1. the RAW body, at most 256 kB, read as bytes and never re-serialised before the check;
 *   2. `Paddle-Signature: ts=…;h1=…`: HMAC-SHA256 over `ts + ":" + body` with the destination's secret, hex, compared
 *      in constant time; ANY of several h1 values may match (the provider sends two while a secret rotates). A ts more
 *      than 5 minutes from now is refused. Wrong: 400 and nothing written
 *      (https://developer.paddle.com/webhooks/about/signature-verification);
 *   3. ONE database call, apply_plan_event, with the account the event PROVES (above) or none. Stored, already seen,
 *      unbound, or a type we do not use: 200. The database failed: 500, so the provider tries again (live: up to 60
 *      times over about two days; sandbox: 3 times in two minutes; an answer is due within 5 seconds:
 *      https://developer.paddle.com/webhooks/about/respond-to-webhooks);
 *   4. when the answer names a subscription to cancel (a full refund or chargeback), it is cancelled through the API
 *      at once. A refund need not end the subscription by itself, and without this a refunded person could be charged
 *      again at the next renewal. A failed cancel answers 500, so the provider's redelivery retries it;
 *   5. AFTER the answer (context.waitUntil), a few cancels still owed in this environment are retried, oldest refund
 *      first, and every result is stored. Best effort: it never changes the answer. Every manage call does the same
 *      for the caller's own. So a cancel never depends on one event being redelivered before the next renewal.
 */
import { safeEqual } from "../workers/digest/safe-equal.js";

export const MAX_BODY = 256 * 1024;
export const MAX_MANAGE_BODY = 4096;
export const SIGNATURE_TOLERANCE_S = 300;
export const OWED_PER_DELIVERY = 3;
/** Customer records "check again" lists per call, and portal sessions one Settings answer opens: ceilings on provider
 *  calls per request. */
export const CHECK_CUSTOMERS = 5;
export const PORTAL_RECORDS = 5;
// Pinned API version (https://developer.paddle.com/api-reference/about/versioning). The sandbox host is named on the
// provider's pages only inside a Postman link: confirm it with the first sandbox call.
const PADDLE_VERSION = "1";
const apiBase = (e) => (e === "live" ? "https://api.paddle.com" : e === "sandbox" ? "https://sandbox-api.paddle.com" : null);
const KEY_PREFIX = { live: "pdl_live_apikey_", sandbox: "pdl_sdbx_apikey_" };
// Time budget inside the provider's 5 seconds: the database, then at most two API calls. Owed cancels run after.
const DB_TIMEOUT_MS = 2000;
const API_TIMEOUT_MS = 1200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BIND_LABEL = "bjjgraph plan binding v1";

export const ACTIONS = new Set(["begin", "card", "receipts", "cancel", "keep", "check"]);
const ALL = ["PADDLE_ENV", "PADDLE_CLIENT_TOKEN", "PADDLE_PRICE_ID", "PLAN_PRICE_TEXT", "PADDLE_API_KEY",
  "PADDLE_WEBHOOK_SECRET", "PLAN_BIND_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
const NAMES = {
  config: ALL,
  webhook: ["PADDLE_ENV", "PADDLE_WEBHOOK_SECRET", "PLAN_BIND_SECRET", "PADDLE_API_KEY", "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY"],
  manage: ["PADDLE_ENV", "PLAN_BIND_SECRET", "PADDLE_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
};

const trimmed = (v) => (typeof v === "string" ? v.trim() : "");
export const planIsOn = (env) => trimmed(env?.PLAN_ON) === "on";

/** The settings, each trimmed, and the names of those `which` needs that are missing, empty or malformed. Config
 *  needs all of them: offering a plan the server cannot record is the failure this prevents. PADDLE_ENV is exactly
 *  "live" or "sandbox". An API key carrying the OTHER environment's prefix is malformed (a key with no prefix is not
 *  refused: I found no page saying every key has one). */
export function readSettings(env, which) {
  const s = {};
  for (const name of ALL) s[name] = trimmed(env?.[name]);
  s.SUPABASE_URL = s.SUPABASE_URL.replace(/\/$/, "");
  const missing = [];
  for (const name of NAMES[which]) {
    const v = s[name];
    if (!v) { missing.push(name); continue; }
    if (name === "PADDLE_ENV" && v !== "live" && v !== "sandbox") missing.push(name);
    if (name === "PADDLE_API_KEY" && ((s.PADDLE_ENV === "live" && v.startsWith(KEY_PREFIX.sandbox))
      || (s.PADDLE_ENV === "sandbox" && v.startsWith(KEY_PREFIX.live)))) missing.push(name);
    if (name === "SUPABASE_URL" && !/^https:\/\/[^/\s]+$/.test(v)) missing.push(name);
  }
  return { s, missing };
}

const log = (fn, line) => console.log(`[plan/${fn}] ${line}`);
const opaque = (v, re) => (typeof v === "string" && re.test(v) ? v : "(unreadable)");
const idOf = (v) => opaque(v, /^[A-Za-z0-9_:.+-]{1,120}$/);
const typeOf = (v) => opaque(v, /^[a-z_]{1,40}\.[a-z_.]{1,60}$/);

// Every answer a handler makes is "no-store": an offer, a plan state or a portal link must never outlive the request
// (switching PLAN_ON off must take the offer away at once). Off, the handlers make no answer of their own.
const text = (status, body, headers, extra = {}) => new Response(body, { status,
  headers: { ...headers, ...extra, "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" } });
const json = (status, value, headers, extra = {}) => new Response(JSON.stringify(value), { status,
  headers: { ...headers, ...extra, "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" } });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export async function hmacHex(secret, bytes) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes));
}

/** The signature check, on the RAW bytes. Answers {ok} or {ok: false, reason}; the reason is for the log only. */
export async function verifySignature(header, body, secret, nowMs) {
  if (typeof header !== "string" || header.length > 1024) return { ok: false, reason: "no header" };
  let ts = null;
  const h1 = [];
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim(), v = part.slice(i + 1).trim();
    if (k === "ts") { if (ts !== null) return { ok: false, reason: "two timestamps" }; ts = v; }
    else if (k === "h1" && /^[0-9a-f]{64}$/i.test(v)) h1.push(v.toLowerCase());
  }
  if (ts === null || !/^\d{1,12}$/.test(ts)) return { ok: false, reason: "no timestamp" };
  if (!h1.length) return { ok: false, reason: "no h1" };
  if (Math.abs(nowMs / 1000 - Number(ts)) > SIGNATURE_TOLERANCE_S) return { ok: false, reason: "timestamp" };
  const prefix = new TextEncoder().encode(ts + ":");
  const signed = new Uint8Array(prefix.length + body.length);
  signed.set(prefix, 0);
  signed.set(body, prefix.length);
  const expected = await hmacHex(secret, signed);
  let match = false;
  for (const candidate of h1) match = safeEqual(expected, candidate) || match;   // every candidate is compared
  return match ? { ok: true } : { ok: false, reason: "mismatch" };
}

/** The body as bytes, or null when it is larger than `max` (a declared length is believed only to refuse early). */
export async function readBody(request, max) {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

/** The binding proof for an account in an environment (header: whose plan it is). */
export const bindProof = (secret, env, account) =>
  hmacHex(secret, new TextEncoder().encode(BIND_LABEL + "\n" + env + "\n" + account));

/** The account a subscription's custom data PROVES in this environment, or null. */
async function provenAccount(s, customData) {
  const account = customData?.account, proof = customData?.proof;
  if (typeof account !== "string" || !UUID.test(account) || typeof proof !== "string" || !/^[0-9a-f]{64}$/.test(proof)) return null;
  return safeEqual(await bindProof(s.PLAN_BIND_SECRET, s.PADDLE_ENV, account), proof) ? account : null;
}

/** One database function through PostgREST, as the service role. {ok, status, value}; never throws. */
async function rpc(s, fn, args, fetcher) {
  try {
    const r = await fetcher(s.SUPABASE_URL + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: {
        apikey: s.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + s.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    if (!r.ok) { await r.body?.cancel(); return { ok: false, status: r.status }; }
    return { ok: true, status: r.status, value: await r.json() };
  } catch (e) {
    return { ok: false, status: e?.name === "TimeoutError" ? "timeout" : "network" };
  }
}

/** One provider API call. {ok, status, data}; never throws. */
async function paddle(s, method, path, body, fetcher) {
  try {
    const r = await fetcher(apiBase(s.PADDLE_ENV) + path, {
      method,
      headers: {
        Authorization: "Bearer " + s.PADDLE_API_KEY,
        "Paddle-Version": PADDLE_VERSION,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    const parsed = await r.json().catch(() => null);
    return { ok: r.ok, status: r.status, data: parsed?.data };
  } catch (e) {
    return { ok: false, status: e?.name === "TimeoutError" ? "timeout" : "network" };
  }
}

/** A subscription the provider returned, as an event of its own: its id comes from the subscription and its
 *  updated_at, so the same state applied twice is "seen". */
function asEvent(kind, sub) {
  return { event_id: kind + "_" + sub.id + "_" + sub.updated_at, event_type: "subscription.updated",
    occurred_at: sub.updated_at, data: sub };
}
const isSub = (x) => x && typeof x === "object" && typeof x.id === "string" && /^sub_[a-z\d]{1,60}$/.test(x.id)
  && typeof x.updated_at === "string" && typeof x.status === "string";
const isCustomer = (id) => typeof id === "string" && /^ctm_[a-z\d]{1,60}$/.test(id);

/** Store what the provider now says about a subscription, bound to the account its custom data PROVES, if any. */
async function applyEntity(s, kind, sub, fetcher) {
  if (!isSub(sub)) return { ok: false, status: "not a subscription" };
  return rpc(s, "apply_plan_event",
    { p_env: s.PADDLE_ENV, p_account: await provenAccount(s, sub.custom_data), p_event: asEvent(kind, sub) }, fetcher);
}

/** Cancel now (https://developer.paddle.com/api-reference/subscriptions/cancel-subscription). A subscription that is
 *  already canceled counts as done: the provider's error for that case is not documented, so it is asked. Answers the
 *  subscription as the provider now has it, to be stored. */
async function cancelNow(s, subscription, fetcher) {
  const path = "/subscriptions/" + encodeURIComponent(subscription);
  const r = await paddle(s, "POST", path + "/cancel", { effective_from: "immediately" }, fetcher);
  if (r.ok) return { ok: true, sub: r.data };
  const now = await paddle(s, "GET", path, null, fetcher);
  if (now.ok && now.data?.status === "canceled") return { ok: true, sub: now.data };
  return { ok: false, status: r.status };
}

/** Retry cancels still owed (the database names them, oldest refund first): this environment's few, or the given
 *  account's own. Each success is stored, so it stops being owed. Never throws; one log line of counts. */
async function retryOwed(fn, s, fetcher, account = null, skip = null) {
  try {
    const r = await rpc(s, "plan_pending_cancels",
      { p_env: s.PADDLE_ENV, p_account: account, p_limit: account ? 10 : OWED_PER_DELIVERY }, fetcher);
    if (!r.ok || !Array.isArray(r.value)) { log(fn, "owed cancels: database failed (" + (r.ok ? "no answer" : r.status) + ")"); return; }
    const ids = r.value.filter((id) => typeof id === "string" && id !== skip);
    if (!ids.length) return;
    let done = 0;
    for (const id of ids) {
      const c = await cancelNow(s, id, fetcher);
      if (!c.ok) continue;
      done++;
      await applyEntity(s, "cancel", c.sub, fetcher);
    }
    log(fn, "owed cancels: " + ids.length + " tried, " + done + " done");
  } catch {
    log(fn, "owed cancels: failed");
  }
}

/** Answer now, and let the work after the answer finish (Pages keeps the request alive for it). */
async function respond(context, res, tasks) {
  const all = Promise.allSettled(tasks);
  if (typeof context.waitUntil === "function") context.waitUntil(all);
  else await all;
  return res;
}

export async function handleWebhook(context, { headers, fetch: fetcher = globalThis.fetch, now = Date.now } = {}) {
  const { request, env } = context;
  if (!planIsOn(env)) return context.next();
  if (request.method !== "POST") return text(405, "Method not allowed.", headers, { Allow: "POST" });
  const { s, missing } = readSettings(env, "webhook");
  if (missing.length) {
    log("webhook", "refused: missing or malformed setting " + missing.join(", "));
    return text(500, "Not configured.", headers);
  }
  const body = await readBody(request, MAX_BODY);
  if (!body) { log("webhook", "refused: body over 256 kB"); return text(413, "Too large.", headers); }
  const sig = await verifySignature(request.headers.get("Paddle-Signature"), body, s.PADDLE_WEBHOOK_SECRET, now());
  if (!sig.ok) { log("webhook", "refused: signature (" + sig.reason + ")"); return text(400, "Bad signature.", headers); }
  let event;
  try { event = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)); } catch { event = null; }
  if (!event || typeof event !== "object" || typeof event.event_id !== "string" || typeof event.event_type !== "string") {
    log("webhook", "refused: not an event");
    return text(400, "Not an event.", headers);
  }
  const what = typeOf(event.event_type) + " " + idOf(event.event_id);
  const account = event.event_type.startsWith("subscription.") ? await provenAccount(s, event.data?.custom_data) : null;
  const r = await rpc(s, "apply_plan_event", { p_env: s.PADDLE_ENV, p_account: account, p_event: event }, fetcher);
  if (!r.ok || !r.value || typeof r.value.outcome !== "string") {
    log("webhook", "database failed (" + (r.ok ? "no answer" : r.status) + ") " + what);
    return text(500, "Not stored.", headers);
  }
  const cancel = typeof r.value.cancel === "string" && r.value.cancel ? r.value.cancel : null;
  const tasks = [];
  let res;
  if (cancel) {
    const c = await cancelNow(s, cancel, fetcher);
    if (c.ok) {
      log("webhook", r.value.outcome + ", cancelled through the API " + what);
      tasks.push(applyEntity(s, "cancel", c.sub, fetcher));
      res = text(200, "ok", headers);
    } else {
      log("webhook", r.value.outcome + ", cancel failed (" + c.status + ") " + what);
      res = text(500, "Cancel pending.", headers);
    }
  } else {
    log("webhook", r.value.outcome + " " + what);
    res = text(200, "ok", headers);
  }
  tasks.push(retryOwed("webhook", s, fetcher, null, cancel));
  return respond(context, res, tasks);
}

export async function handleConfig(context, { headers } = {}) {
  const { request, env } = context;
  if (!planIsOn(env)) return context.next();
  if (request.method !== "GET" && request.method !== "HEAD") return text(405, "Method not allowed.", headers, { Allow: "GET, HEAD" });
  const { s, missing } = readSettings(env, "config");
  const value = missing.length
    ? { on: false }
    : { on: true, env: s.PADDLE_ENV, token: s.PADDLE_CLIENT_TOKEN, price_id: s.PADDLE_PRICE_ID, price_text: s.PLAN_PRICE_TEXT };
  if (missing.length) log("config", "no offer: missing or malformed setting " + missing.join(", "));
  const res = json(200, value, headers);
  return request.method === "HEAD" ? new Response(null, { status: 200, headers: res.headers }) : res;
}

export async function handleManage(context, { headers, fetch: fetcher = globalThis.fetch } = {}) {
  const { request, env } = context;
  if (!planIsOn(env)) return context.next();
  if (request.method !== "POST") return text(405, "Method not allowed.", headers, { Allow: "POST" });
  const { s, missing } = readSettings(env, "manage");
  if (missing.length) {
    log("manage", "refused: missing or malformed setting " + missing.join(", "));
    return json(503, { error: "unavailable" }, headers);
  }
  const bearer = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(request.headers.get("Authorization") || "");
  if (!bearer) return json(401, { error: "sign_in" }, headers);
  const raw = await readBody(request, MAX_MANAGE_BODY);
  let action = null;
  try { action = raw && JSON.parse(new TextDecoder().decode(raw))?.action; } catch { action = null; }
  if (typeof action !== "string" || !ACTIONS.has(action)) return json(400, { error: "action" }, headers);

  // WHO: the session token, verified by Supabase. Nothing in the body names an account or a subscription: the only
  // subscriptions this request can reach are the ones the database files under the token's own account.
  let user = null;
  try {
    const u = await fetcher(s.SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: s.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + bearer[1] },
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    if (u.ok) user = await u.json();
    else await u.body?.cancel();
  } catch { user = null; }
  const account = user?.id;
  if (typeof account !== "string" || !UUID.test(account) || user.is_anonymous === true) {
    return json(401, { error: "sign_in" }, headers);
  }
  // every answer to a verified account retries the cancels that account is still owed, after the answer
  const done = (res) => respond(context, res, [retryOwed("manage", s, fetcher, account)]);

  if (action === "begin") {
    log("manage", "begin: proof made");
    return done(json(200, { account, proof: await bindProof(s.PLAN_BIND_SECRET, s.PADDLE_ENV, account) }, headers));
  }

  const t = await rpc(s, "plan_manage_target", { p_account: account, p_env: s.PADDLE_ENV }, fetcher);
  if (!t.ok) { log("manage", action + ": database failed (" + t.status + ")"); return done(json(500, { error: "database" }, headers)); }
  const target = t.value && typeof t.value === "object" && typeof t.value.subscription_id === "string" ? t.value : null;
  const running = Number(target?.running) || 0;

  if (action === "check") {
    // every customer the account has used AND every customer under the session's address: a plan the database has
    // not heard of may sit under either. Only subscriptions whose custom data PROVES this account are applied.
    // A provider call that fails hides only what it would have listed: the rest is used, the answer says it is
    // partial, and it is a 502 only when no listing could be made at all. At most CHECK_CUSTOMERS customers are
    // listed per call (a ceiling on provider calls); past it the answer is partial too.
    const customers = new Set((Array.isArray(target?.customer_ids) ? target.customer_ids : []).filter(isCustomer));
    let failed = 0, listed = 0;
    if (typeof user.email === "string" && user.email) {
      const c = await paddle(s, "GET", "/customers?email=" + encodeURIComponent(user.email), null, fetcher);
      if (c.ok) { for (const customer of Array.isArray(c.data) ? c.data : []) if (isCustomer(customer?.id)) customers.add(customer.id); }
      else failed++;
    }
    const subs = new Map();
    const skipped = Math.max(0, customers.size - CHECK_CUSTOMERS);
    for (const customer of [...customers].slice(0, CHECK_CUSTOMERS)) {
      const l = await paddle(s, "GET", "/subscriptions?customer_id=" + encodeURIComponent(customer), null, fetcher);
      if (!l.ok) { failed++; continue; }
      listed++;
      for (const sub of Array.isArray(l.data) ? l.data : []) if (isSub(sub)) subs.set(sub.id, sub);
    }
    if (failed && !listed) {
      log("manage", "check: provider failed (" + failed + " calls)");
      return done(json(502, { error: "provider" }, headers));
    }
    const proved = [];
    for (const sub of subs.values()) {
      if ((await provenAccount(s, sub.custom_data)) !== account) continue;
      proved.push(sub.id);
      const r = await rpc(s, "apply_plan_event", { p_env: s.PADDLE_ENV, p_account: account, p_event: asEvent("check", sub) }, fetcher);
      if (!r.ok) { log("manage", "check: database failed (" + r.status + ")"); return done(json(500, { error: "database" }, headers)); }
    }
    // the answer says what is now TRUE: "found" counts the proved subscriptions the database now files under the
    // caller, not the ones it was asked to apply
    const after = proved.length ? await rpc(s, "plan_manage_target", { p_account: account, p_env: s.PADDLE_ENV }, fetcher) : t;
    if (!after.ok) { log("manage", "check: database failed (" + after.status + ")"); return done(json(500, { error: "database" }, headers)); }
    const filed = new Set(Array.isArray(after.value?.subscription_ids) ? after.value.subscription_ids : []);
    const found = proved.filter((id) => filed.has(id)).length;
    log("manage", "check: " + subs.size + " listed, " + proved.length + " proved, " + found + " filed"
      + (failed ? ", " + failed + " provider calls failed" : "") + (skipped ? ", " + skipped + " customers not asked" : ""));
    return done(json(200, { ok: true, found, running: Number(after.value?.running) || 0, partial: failed > 0 || skipped > 0 }, headers));
  }

  if (!target) return done(json(404, { error: "no_plan" }, headers));

  if (action === "keep") {
    // with more than one running, which to keep is the player's choice, not ours: say so instead
    if (running > 1) { log("manage", "keep: refused, " + running + " running"); return done(json(409, { error: "several", running }, headers)); }
    const p = await paddle(s, "PATCH", "/subscriptions/" + encodeURIComponent(target.subscription_id), { scheduled_change: null }, fetcher);
    if (!p.ok) { log("manage", "keep: provider failed (" + p.status + ")"); return done(json(502, { error: "provider" }, headers)); }
    if (isSub(p.data)) {
      const r = await applyEntity(s, "keep", p.data, fetcher);
      if (!r.ok) { log("manage", "keep: database failed (" + r.status + ")"); return done(json(500, { error: "database" }, headers)); }
    }
    log("manage", "keep: done");
    return done(json(200, { ok: true, running }, headers));
  }

  // card, receipts, cancel: a fresh portal session every time; its links are temporary and never cached
  // (https://developer.paddle.com/build/customers/integrate-customer-portal). With more than one running, the
  // portal's overview (it lists each one) rather than one subscription's page, and the answer says how many. The
  // running ones may sit under several customer records (a second purchase typed with another address): one
  // session per record, so every one is reachable, as {urls: [...]}; a single record keeps {url}. Every group comes
  // from the database's own list for this account, so no plan bound elsewhere can appear.
  const groups = running > 1
    ? (Array.isArray(target.running_groups) ? target.running_groups : [])
      .filter((g) => isCustomer(g?.customer_id) && Array.isArray(g.subscription_ids) && g.subscription_ids.length)
      .slice(0, PORTAL_RECORDS)
    : [];
  if (!groups.length) groups.push({ customer_id: target.customer_id, subscription_ids: [target.subscription_id] });
  const urls = [];
  for (const g of groups) {
    const s2 = await paddle(s, "POST", "/customers/" + encodeURIComponent(g.customer_id) + "/portal-sessions",
      { subscription_ids: g.subscription_ids }, fetcher);
    if (!s2.ok) { log("manage", action + ": provider failed (" + s2.status + ")"); return done(json(502, { error: "provider" }, headers)); }
    const forSub = (Array.isArray(s2.data?.urls?.subscriptions) ? s2.data.urls.subscriptions : [])
      .find((x) => x?.id === target.subscription_id);
    const url = action === "receipts" || running > 1 ? s2.data?.urls?.general?.overview
      : action === "card" ? forSub?.update_subscription_payment_method
      : forSub?.cancel_subscription;
    let ok = false;
    try { ok = typeof url === "string" && new URL(url).protocol === "https:"; } catch { ok = false; }
    if (!ok) { log("manage", action + ": provider gave no link"); return done(json(502, { error: "provider" }, headers)); }
    urls.push(url);
  }
  log("manage", action + ": " + (urls.length > 1 ? urls.length + " links made" : "link made"));
  return done(json(200, urls.length > 1 ? { urls, running } : { url: urls[0], running }, headers));
}
