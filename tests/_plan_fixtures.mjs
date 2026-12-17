// Shared by tests/plan_sql.test.mjs and tests/plan_functions.test.mjs (not a test file: node --test collects only
// *.test.mjs). supabase/plan_v1.sql in a throwaway PostgreSQL (PGlite) after Supabase's shape, which is READ from
// tests/allowance_sql.test.mjs so the two files cannot drift apart; and provider events built from its pages.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
export const PLAN = read("supabase/plan_v1.sql");
const allowanceTest = read("tests/allowance_sql.test.mjs");
export const SUPABASE_SHAPE = allowanceTest.slice(allowanceTest.indexOf("const SUPABASE_SHAPE = `") + 24,
  allowanceTest.indexOf("`;", allowanceTest.indexOf("const SUPABASE_SHAPE")));
if (!/CREATE ROLE service_role/.test(SUPABASE_SHAPE)) throw new Error("the Supabase shape was not found in tests/allowance_sql.test.mjs");

export async function boot(PGlite, sql = PLAN) {
  const db = new PGlite();
  await db.exec(SUPABASE_SHAPE);
  await db.exec(read("supabase/schema.sql"));
  await db.exec(sql);
  return db;
}
/** One API request: one transaction with the role and the JWT claims the gateway would set. */
export async function request(db, role, account, sql, params = [], extraClaims = {}) {
  try {
    return await db.transaction(async (tx) => {
      await tx.query("SELECT set_config('role', $1, true), set_config('request.jwt.claims', $2, true)",
        [role, account || role === "service_role" ? JSON.stringify({ sub: account, role, ...extraClaims }) : ""]);
      const r = await tx.query(sql, params);
      return { ok: true, rows: r.rows };
    });
  } catch (e) {
    return { ok: false, code: e.code, message: e.message };
  }
}
let n = 0;
export const uid = (p) => `${p}_${(++n).toString(36).padStart(26, "0")}`;
export const iso = (ms) => new Date(ms).toISOString();
export const DAY = 86400000;
export const NOW = Date.now();

/** A subscription event as the provider's pages describe it (subscription-created / -updated / -canceled). */
export function subEvent({ id = uid("evt"), type = "subscription.updated", at = NOW, sub, status = "active",
  account, customer = "ctm_01", start = at, end = at + 365 * DAY, cancelAt, customData } = {}) {
  return {
    event_id: id, event_type: type, occurred_at: iso(at), notification_id: uid("ntf"),
    data: {
      id: sub, status, customer_id: customer,
      current_billing_period: status === "canceled" || status === "paused" ? null : { starts_at: iso(start), ends_at: iso(end) },
      scheduled_change: cancelAt ? { action: "cancel", effective_at: iso(cancelAt), resume_at: null } : null,
      custom_data: customData !== undefined ? customData : (account ? { account } : null),
      updated_at: iso(at),
    },
  };
}
/** An adjustment event (adjustment-created / -updated): no custom data, the subscription by id only. */
export function adjEvent({ id = uid("evt"), type = "adjustment.created", at = NOW, sub, action = "refund",
  status = "approved", kind = "full" } = {}) {
  return {
    event_id: id, event_type: type, occurred_at: iso(at), notification_id: uid("ntf"),
    data: { id: uid("adj"), action, status, type: kind, subscription_id: sub, transaction_id: uid("txn"), customer_id: "ctm_01" },
  };
}
