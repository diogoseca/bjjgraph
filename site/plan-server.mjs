/**
 * THE PLAN'S SERVER SIDE (v1.408.0): three Pages Functions share this file.
 *   functions/api/plan/config.js   GET   whether the plan is offered here, and the public values the form needs
 *   functions/api/plan/webhook.js  POST  the provider's signed events -> public.apply_plan_event (supabase/plan_v1.sql)
 *   functions/api/plan/manage.js   POST  Settings: a portal link, "keep", or "check again", for the SIGNED-IN account
 * The provider is Paddle Billing; its pages were read on 17 Dec 2026 and are cited where a rule comes from them.
 *
 * SWITCHED OFF UNLESS the Pages variable PLAN_ON is exactly "on". Off, every handler returns `context.next()` ITSELF,
 * before it reads the method, the headers or the body, and makes no request: the path answers exactly as it did
 * before these Functions existed (the static 404, or 405 to a POST), which is what tests/plan_functions.test.mjs pins.
 *
 * SETTINGS are read from the deployment's environment by name (never a value in this repository). A missing or
 * malformed one fails CLOSED: config offers nothing, the webhook answers 500 (the provider retries and lists the
 * failure), manage answers 503. The log line names the SETTING, never its value.
 *
 * THE LOG never carries a request body, an address, a name, a token or a key: one line per request with the
 * outcome, the event's type and its id (the provider's own opaque identifier).
 *
 * THE WEBHOOK, in order (each rule is a test):
 *   1. the RAW body, at most 256 kB, read as bytes and never re-serialised before the check;
 *   2. `Paddle-Signature: ts=…;h1=…`: HMAC-SHA256 over `ts + ":" + body` with the destination's secret, hex, compared
 *      in constant time; ANY of several h1 values may match (the provider sends two while a secret rotates). A ts more
 *      than 5 minutes from now is refused. Wrong: 400 and nothing written
 *      (https://developer.paddle.com/webhooks/about/signature-verification);
 *   3. ONE database call, apply_plan_event. Stored, already seen, or a type we do not use: 200. The database failed:
 *      500, so the provider tries again (live: up to 60 times over about two days; sandbox: 3 times in two minutes;
 *      an answer is due within 5 seconds: https://developer.paddle.com/webhooks/about/respond-to-webhooks);
 *   4. when the answer names a subscription to cancel (a full refund or chargeback), it is cancelled through the API
 *      at once. A refund need not end the subscription by itself, and without this a refunded person could be charged
 *      again at the next renewal. A failed cancel answers 500: the retried delivery is "seen" by the ledger and still
 *      names the cancel, until the subscription is stored as canceled.
 */
import { safeEqual } from "../workers/digest/safe-equal.js";

export const MAX_BODY = 256 * 1024;
export const MAX_MANAGE_BODY = 4096;
export const SIGNATURE_TOLERANCE_S = 300;
// Pinned API version (https://developer.paddle.com/api-reference/about/versioning). The sandbox host is named on the
// provider's pages only inside a Postman link: confirm it with the first sandbox call.
const PADDLE_VERSION = "1";
const API_BASE = { live: "https://api.paddle.com", sandbox: "https://sandbox-api.paddle.com" };
const API_KEY_PREFIX = { live: "pdl_live_apikey_", sandbox: "pdl_sdbx_apikey_" };
// Time budget inside the provider's 5 seconds: the database, then at most two API calls.
const DB_TIMEOUT_MS = 2000;
const API_TIMEOUT_MS = 1200;

export const ACTIONS = new Set(["card", "receipts", "cancel", "keep", "check"]);
const NAMES = {
  config: ["PADDLE_ENV", "PADDLE_CLIENT_TOKEN", "PADDLE_PRICE_ID", "PLAN_PRICE_TEXT", "PADDLE_API_KEY",
    "PADDLE_WEBHOOK_SECRET", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
  webhook: ["PADDLE_ENV", "PADDLE_WEBHOOK_SECRET", "PADDLE_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
  manage: ["PADDLE_ENV", "PADDLE_API_KEY", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"],
};

export const planIsOn = (env) => !!env && env.PLAN_ON === "on";

/** The settings a handler needs that are missing or malformed, BY NAME. Config needs all of them: offering a plan the
 *  server cannot record is the failure this prevents. An API key carrying the OTHER environment's prefix counts as
 *  malformed (the provider's keys name their environment; a key without a prefix is not refused, since older keys
 *  may carry none). */
export function missingSettings(env, which) {
  const out = [];
  for (const name of NAMES[which]) {
    const v = env?.[name];
    if (typeof v !== "string" || !v.trim()) { out.push(name); continue; }
    if (name === "PADDLE_ENV" && !(v in API_BASE)) out.push(name);
    if (name === "PADDLE_API_KEY" && Object.entries(API_KEY_PREFIX).some(([e, p]) => e !== env.PADDLE_ENV && v.startsWith(p))) out.push(name);
    if (name === "SUPABASE_URL" && !/^https:\/\/[^/\s]+$/.test(v.replace(/\/$/, ""))) out.push(name);
  }
  return out;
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

/** One database function through PostgREST, as the service role. {ok, status, value}; never throws. */
async function rpc(env, fn, args, fetcher) {
  try {
    const r = await fetcher(env.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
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
async function paddle(env, method, path, body, fetcher) {
  try {
    const r = await fetcher(API_BASE[env.PADDLE_ENV] + path, {
      method,
      headers: {
        Authorization: "Bearer " + env.PADDLE_API_KEY,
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

/** Cancel now (https://developer.paddle.com/api-reference/subscriptions/cancel-subscription). A subscription that is
 *  already canceled counts as done: the provider's error for that case is not documented, so it is asked. */
async function cancelNow(env, subscription, fetcher) {
  const path = "/subscriptions/" + encodeURIComponent(subscription);
  const r = await paddle(env, "POST", path + "/cancel", { effective_from: "immediately" }, fetcher);
  if (r.ok) return { ok: true };
  const now = await paddle(env, "GET", path, null, fetcher);
  if (now.ok && now.data?.status === "canceled") return { ok: true };
  return { ok: false, status: r.status };
}

export async function handleWebhook(context, { headers, fetch: fetcher = globalThis.fetch, now = Date.now } = {}) {
  const { request, env } = context;
  if (!planIsOn(env)) return context.next();
  if (request.method !== "POST") return text(405, "Method not allowed.", headers, { Allow: "POST" });
  const missing = missingSettings(env, "webhook");
  if (missing.length) {
    log("webhook", "refused: missing or malformed setting " + missing.join(", "));
    return text(500, "Not configured.", headers);
  }
  const body = await readBody(request, MAX_BODY);
  if (!body) { log("webhook", "refused: body over 256 kB"); return text(413, "Too large.", headers); }
  const sig = await verifySignature(request.headers.get("Paddle-Signature"), body, env.PADDLE_WEBHOOK_SECRET, now());
  if (!sig.ok) { log("webhook", "refused: signature (" + sig.reason + ")"); return text(400, "Bad signature.", headers); }
  let event;
  try { event = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)); } catch { event = null; }
  if (!event || typeof event !== "object" || typeof event.event_id !== "string" || typeof event.event_type !== "string") {
    log("webhook", "refused: not an event");
    return text(400, "Not an event.", headers);
  }
  const what = typeOf(event.event_type) + " " + idOf(event.event_id);
  const r = await rpc(env, "apply_plan_event", { p_env: env.PADDLE_ENV, p_event: event }, fetcher);
  if (!r.ok || !r.value || typeof r.value.outcome !== "string") {
    log("webhook", "database failed (" + (r.ok ? "no answer" : r.status) + ") " + what);
    return text(500, "Not stored.", headers);
  }
  if (typeof r.value.cancel === "string" && r.value.cancel) {
    const c = await cancelNow(env, r.value.cancel, fetcher);
    if (!c.ok) {
      log("webhook", r.value.outcome + ", cancel failed (" + c.status + ") " + what);
      return text(500, "Cancel pending.", headers);
    }
    log("webhook", r.value.outcome + ", cancelled through the API " + what);
    return text(200, "ok", headers);
  }
  log("webhook", r.value.outcome + " " + what);
  return text(200, "ok", headers);
}

export async function handleConfig(context, { headers } = {}) {
  const { request, env } = context;
  if (!planIsOn(env)) return context.next();
  if (request.method !== "GET" && request.method !== "HEAD") return text(405, "Method not allowed.", headers, { Allow: "GET, HEAD" });
  const missing = missingSettings(env, "config");
  const value = missing.length
    ? { on: false }
    : { on: true, env: env.PADDLE_ENV, token: env.PADDLE_CLIENT_TOKEN, price_id: env.PADDLE_PRICE_ID, price_text: env.PLAN_PRICE_TEXT };
  if (missing.length) log("config", "no offer: missing or malformed setting " + missing.join(", "));
  const res = json(200, value, headers);
  return request.method === "HEAD" ? new Response(null, { status: 200, headers: res.headers }) : res;
}

/** A subscription the provider returned, applied as an event: the "check again" repair, and "keep"'s result. Its id
 *  is derived from the subscription and its updated_at, so the same state applied twice is "seen". */
function asEvent(kind, sub) {
  return { event_id: kind + "_" + sub.id + "_" + sub.updated_at, event_type: "subscription.updated",
    occurred_at: sub.updated_at, data: sub };
}
const isSub = (s) => s && typeof s === "object" && typeof s.id === "string" && /^sub_[a-z\d]{1,60}$/.test(s.id)
  && typeof s.updated_at === "string" && typeof s.status === "string";

export async function handleManage(context, { headers, fetch: fetcher = globalThis.fetch } = {}) {
  const { request, env } = context;
  if (!planIsOn(env)) return context.next();
  if (request.method !== "POST") return text(405, "Method not allowed.", headers, { Allow: "POST" });
  const missing = missingSettings(env, "manage");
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
  // subscription this request can reach is the one the database files under the token's own account.
  let user = null;
  try {
    const u = await fetcher(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + bearer[1] },
      signal: AbortSignal.timeout(DB_TIMEOUT_MS),
    });
    if (u.ok) user = await u.json();
    else await u.body?.cancel();
  } catch { user = null; }
  const account = user?.id;
  if (typeof account !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(account)
      || user.is_anonymous === true) {
    return json(401, { error: "sign_in" }, headers);
  }
  const t = await rpc(env, "plan_manage_target", { p_account: account, p_env: env.PADDLE_ENV }, fetcher);
  if (!t.ok) { log("manage", action + ": database failed (" + t.status + ")"); return json(500, { error: "database" }, headers); }
  const target = t.value && typeof t.value === "object" && typeof t.value.subscription_id === "string" ? t.value : null;

  if (action === "check") {
    // the account's own row if there is one; else the provider's customers under the account's address, keeping ONLY
    // subscriptions whose custom data names THIS account (an address is not proof of whose a plan is)
    let subs = [];
    if (target) {
      const g = await paddle(env, "GET", "/subscriptions/" + encodeURIComponent(target.subscription_id), null, fetcher);
      if (!g.ok) { log("manage", "check: provider failed (" + g.status + ")"); return json(502, { error: "provider" }, headers); }
      subs = [g.data];
    } else if (typeof user.email === "string" && user.email) {
      const c = await paddle(env, "GET", "/customers?email=" + encodeURIComponent(user.email), null, fetcher);
      if (!c.ok) { log("manage", "check: provider failed (" + c.status + ")"); return json(502, { error: "provider" }, headers); }
      for (const customer of (Array.isArray(c.data) ? c.data : []).slice(0, 5)) {
        if (typeof customer?.id !== "string" || !/^ctm_[a-z\d]{1,60}$/.test(customer.id)) continue;
        const l = await paddle(env, "GET", "/subscriptions?customer_id=" + encodeURIComponent(customer.id), null, fetcher);
        if (!l.ok) { log("manage", "check: provider failed (" + l.status + ")"); return json(502, { error: "provider" }, headers); }
        subs.push(...(Array.isArray(l.data) ? l.data : []).filter((s) => s?.custom_data?.account === account));
      }
    }
    let applied = 0;
    for (const sub of subs.filter(isSub)) {
      const r = await rpc(env, "apply_plan_event", { p_env: env.PADDLE_ENV, p_event: asEvent("check", sub) }, fetcher);
      if (!r.ok) { log("manage", "check: database failed (" + r.status + ")"); return json(500, { error: "database" }, headers); }
      if (r.value?.outcome === "applied") applied++;
    }
    log("manage", "check: " + subs.length + " found, " + applied + " applied");
    return json(200, { ok: true, found: subs.length }, headers);
  }

  if (!target) return json(404, { error: "no_plan" }, headers);

  if (action === "keep") {
    const p = await paddle(env, "PATCH", "/subscriptions/" + encodeURIComponent(target.subscription_id), { scheduled_change: null }, fetcher);
    if (!p.ok) { log("manage", "keep: provider failed (" + p.status + ")"); return json(502, { error: "provider" }, headers); }
    if (isSub(p.data)) {
      const r = await rpc(env, "apply_plan_event", { p_env: env.PADDLE_ENV, p_event: asEvent("keep", p.data) }, fetcher);
      if (!r.ok) { log("manage", "keep: database failed (" + r.status + ")"); return json(500, { error: "database" }, headers); }
    }
    log("manage", "keep: done");
    return json(200, { ok: true }, headers);
  }

  // card, receipts, cancel: a fresh portal session every time; its links are temporary and never cached
  // (https://developer.paddle.com/build/customers/integrate-customer-portal)
  const s = await paddle(env, "POST", "/customers/" + encodeURIComponent(target.customer_id) + "/portal-sessions",
    { subscription_ids: [target.subscription_id] }, fetcher);
  if (!s.ok) { log("manage", action + ": provider failed (" + s.status + ")"); return json(502, { error: "provider" }, headers); }
  const forSub = (Array.isArray(s.data?.urls?.subscriptions) ? s.data.urls.subscriptions : [])
    .find((x) => x?.id === target.subscription_id);
  const url = action === "receipts" ? s.data?.urls?.general?.overview
    : action === "card" ? forSub?.update_subscription_payment_method
    : forSub?.cancel_subscription;
  let ok = false;
  try { ok = typeof url === "string" && new URL(url).protocol === "https:"; } catch { ok = false; }
  if (!ok) { log("manage", action + ": provider gave no link"); return json(502, { error: "provider" }, headers); }
  log("manage", action + ": link made");
  return json(200, { url }, headers);
}
