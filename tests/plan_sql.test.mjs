// supabase/plan_v1.sql (v1.408.0): a plan state on the account, set by a signed webhook (switched off).
//
// The file runs here as the owner runs it in the SQL Editor, inside a throwaway PostgreSQL (PGlite, a devDependency of
// source/), after Supabase's shape: the anon / authenticated / service_role roles, the DEFAULT privileges that open every
// new table and function to them (so the file's revokes are really exercised), auth.users and auth.uid(). The shape is
// the one tests/allowance_sql.test.mjs builds, read from that file (tests/_plan_fixtures.mjs) so the two cannot drift.
//
// One request = one transaction with the role and claims the API gateway would set. The webhook and Settings Functions
// call apply_plan_event / plan_manage_target / plan_pending_cancels as the SERVICE ROLE; a player calls plan_status as
// `authenticated`. apply_plan_event's account is an ARGUMENT, the one the Function proved; `apply` below stands in for
// that proof by passing the account the test's event names (or one given explicitly). The SQL itself never reads it.
// Every rule of the header has a test here, and tests/plan_functions.test.mjs drives the same file through the Functions.
//
// NOT PINNED HERE: two deliveries of different events for one subscription at the same instant. PGlite has one
// connection; apply_plan_event takes the subscription row FOR UPDATE and the ledger's primary key serialises a repeat,
// which a single-connection database cannot race. The provider's real payloads are not here either: the shapes are
// built from its documentation pages, and the sandbox is the first place a real one is seen.
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";
import { PLAN, SUPABASE_SHAPE, boot as bootWith, request, uid, iso, DAY, NOW, subEvent, adjEvent, read } from "./_plan_fixtures.mjs";

const deps = depsPromised(import.meta.url, { ...SOURCE_DEPS, modules: ["@electric-sql/pglite"] });
const { test, assert } = deps;
const { PGlite } = await deps.setup(() => deps.require("@electric-sql/pglite"));

let shared;
const boot = (sql) => bootWith(PGlite, sql);
async function project() {
  const db = (shared ??= await boot());
  await db.query("UPDATE public.plan_settings SET grace_days = DEFAULT, past_due_days = DEFAULT, refund_days = NULL");
  const A = crypto.randomUUID(), B = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, 'a@example.invalid'), ($2, 'b@example.invalid')", [A, B]);
  return { db, A, B };
}
const UUID = /^[0-9a-f-]{36}$/;
const named = (event) => (UUID.test(event?.data?.custom_data?.account ?? "") ? event.data.custom_data.account : null);
const apply = async (db, event, env = "live", account = named(event)) => {
  const r = await request(db, "service_role", null, "SELECT public.apply_plan_event($1, $2, $3) AS v", [env, account, event]);
  return r.ok ? r.rows[0].v : r;
};
const status = async (db, account, claims) => {
  const r = await request(db, "authenticated", account, "SELECT public.plan_status() AS v", [], claims);
  return r.ok ? r.rows[0].v : r;
};
const grant = async (db, account, ref) =>
  (await db.query("SELECT until FROM public.allowance_grants WHERE account = $1 AND reason = 'plan' AND ref = $2", [account, ref])).rows[0]?.until;
const ms = (d) => (d instanceof Date ? d.getTime() : Date.parse(d));
const row = async (db, sub) => (await db.query("SELECT * FROM public.plan_subscriptions WHERE subscription_id = $1", [sub])).rows[0];

// ── closure ────────────────────────────────────────────────────────────────────────────────────────────────────────

test("the file applies twice; no API role reaches a table, and only the designed roles reach each function", async (t) => {
  const db = await boot();
  t.after(() => db.close());   // every database a test boots for itself is closed when it ends
  await db.exec(PLAN);   // idempotent
  for (const tbl of ["plan_settings", "plan_events", "plan_subscriptions", "allowance_grants", "plan_testers"]) {
    for (const role of ["anon", "authenticated", "service_role"]) {
      const r = await request(db, role, crypto.randomUUID(), `SELECT 1 FROM public.${tbl}`);
      assert.equal(r.code, "42501", `${role} must not read ${tbl}`);
    }
  }
  const A = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, 'x@example.invalid')", [A]);
  assert.equal((await request(db, "anon", null, "SELECT public.plan_status()")).code, "42501");
  assert.equal((await request(db, "authenticated", A, "SELECT public.apply_plan_event('live', NULL, '{}')")).code, "42501");
  assert.equal((await request(db, "authenticated", A, "SELECT public.plan_pending_cancels('live', NULL, 3)")).code, "42501");
  assert.equal((await request(db, "authenticated", A, "SELECT public.plan_manage_target($1, 'live')", [A])).code, "42501");
  assert.equal((await request(db, "service_role", null, "SELECT public.plan_status()")).code, "42501");
  for (const role of ["authenticated", "service_role"]) {
    assert.equal((await request(db, role, A, "SELECT public.grant_early(now() + interval '1 day')")).code, "42501", `${role} must not grant`);
  }
  assert.ok((await request(db, "service_role", null, "SELECT public.plan_manage_target($1, 'live')", [A])).ok);
  assert.ok((await request(db, "service_role", null, "SELECT public.plan_pending_cancels('live', NULL, 3)")).ok);
  for (const role of ["anon", "authenticated", "service_role"]) {
    assert.equal((await request(db, role, A, "SELECT public.plan_cancels_pending_count()")).code, "42501", `${role} must not count`);
  }
  assert.equal((await db.query("SELECT public.plan_cancels_pending_count() AS n")).rows[0].n, 0, "postgres reads the number");
});

test("a file without the table revokes is refused by its own assertion, and the project is left as it was", async (t) => {
  const broken = PLAN.replace(/^REVOKE ALL ON TABLE public\.plan_settings[^;]*;$/m, "");
  assert.notEqual(broken, PLAN);
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(SUPABASE_SHAPE);
  await assert.rejects(db.exec(broken), /still holds a privilege/);
  await db.exec("ROLLBACK");
  assert.equal((await db.query("SELECT to_regclass('public.plan_events') AS t")).rows[0].t, null, "rolled back whole");
});

test("an older writer that took the account from the event is dropped; any other overload of a function here is refused", async (t) => {
  const older = "CREATE FUNCTION public.apply_plan_event(p_env text, p_event jsonb) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;\n";
  const db = await boot(older + PLAN);
  t.after(() => db.close());
  assert.deepEqual((await db.query("SELECT p.oid::regprocedure::text AS f FROM pg_proc p WHERE p.proname = 'apply_plan_event'")).rows.map((r) => r.f),
    ["apply_plan_event(text,uuid,jsonb)"], "only the writer this file defines");
  const another = "CREATE FUNCTION public.plan_status(p_account uuid) RETURNS jsonb LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;\n";
  const refused = new PGlite();
  t.after(() => refused.close());
  await refused.exec(SUPABASE_SHAPE);
  await refused.exec(read("supabase/schema.sql"));
  await assert.rejects(refused.exec(another + PLAN), /another overload of plan_status\(uuid\) exists/);
});

// The ledger as the file's first head created it (its outcome list said "no_account" where the writer now says
// "unbound", and had no "bound"), with one row it stored.
const EARLIER_LEDGER = String.raw`CREATE TABLE IF NOT EXISTS public.plan_events (
  env              text        NOT NULL CHECK (env IN ('sandbox', 'live')),
  event_id         text        NOT NULL CHECK (event_id ~ '^[A-Za-z0-9_:.+-]{1,120}$'),
  type             text        NOT NULL CHECK (type ~ '^[a-z_]{1,40}\.[a-z_.]{1,60}$'),
  occurred_at      timestamptz NOT NULL,
  subscription_id  text        CHECK (subscription_id ~ '^[A-Za-z0-9_]{1,64}$'),
  outcome          text        NOT NULL CHECK (outcome IN ('pending', 'applied', 'stale', 'no_account',
                     'env_mismatch', 'refunded', 'recorded', 'ignored')),
  received_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (env, event_id)
);
INSERT INTO public.plan_events (env, event_id, type, occurred_at, subscription_id, outcome)
VALUES ('live', 'evt_earlier', 'subscription.created', now(), 'sub_earlier', 'no_account');
`;

test("the file applies over an earlier head of itself: the ledger's outcome list is stated again, and a stale event that binds is stored", async (t) => {
  const db = await boot(EARLIER_LEDGER + PLAN);
  t.after(() => db.close());
  assert.deepEqual((await db.query("SELECT outcome FROM public.plan_events WHERE event_id = 'evt_earlier'")).rows, [{ outcome: "unbound" }],
    "the earlier name, renamed");
  const A = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, 'a@example.invalid')", [A]);
  const sub = uid("sub");
  assert.equal((await apply(db, subEvent({ sub, at: NOW, end: NOW + 300 * DAY }), "live", null)).outcome, "unbound");
  assert.equal((await apply(db, subEvent({ sub, at: NOW - 1000, end: NOW + 300 * DAY }), "live", A)).outcome, "bound");
  assert.equal((await status(db, A)).state, "paid");
});

test("a file whose ledger outcome list differs from what the writer stores is refused by its own assertion", async (t) => {
  const anchor = "'recorded', 'ignored'));";
  assert.equal(PLAN.split(anchor).length, 2, "the list's end, once");
  for (const list of [PLAN.replace(anchor, "'recorded'));"), PLAN.replace(anchor, "'recorded', 'ignored', 'no_account'));")]) {
    const db = new PGlite();
    t.after(() => db.close());
    await db.exec(SUPABASE_SHAPE);
    await db.exec(read("supabase/schema.sql"));
    await assert.rejects(db.exec(list), /does not list exactly the outcomes apply_plan_event stores/);
  }
});

// ── the rules ──────────────────────────────────────────────────────────────────────────────────────────────────────

test("active: open until the period's end plus the grace days; paid, renewing at the period's end", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), end = NOW + 300 * DAY;
  assert.deepEqual(await apply(db, subEvent({ sub, account: A, end })), { outcome: "applied", cancel: null });
  assert.equal(ms(await grant(db, A, sub)), end + 3 * DAY);
  const s = await status(db, A);
  assert.equal(s.state, "paid");
  assert.equal(ms(s.until), end + 3 * DAY);
  assert.equal(ms(s.renews), end);
  assert.equal(s.refund_until, null, "no refund date until the owner sets refund_days");
});

test("trialing is open like active", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), end = NOW + 14 * DAY;
  await apply(db, subEvent({ sub, account: A, status: "trialing", end }));
  assert.equal((await status(db, A)).state, "paid");
  assert.equal(ms(await grant(db, A, sub)), end + 3 * DAY);
});

test("the same event twice: the second is 'seen' and changes nothing", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), ev = subEvent({ sub, account: A, end: NOW + 100 * DAY });
  await apply(db, ev);
  const before = await row(db, sub);
  const changed = structuredClone(ev);
  changed.data.current_billing_period.ends_at = iso(NOW + 900 * DAY);   // a repeat may not carry a new truth in
  assert.deepEqual(await apply(db, changed), { outcome: "seen", cancel: null });
  assert.deepEqual(await row(db, sub), before);
  assert.equal(ms(await grant(db, A, sub)), NOW + 103 * DAY);
  assert.equal(Number((await db.query("SELECT count(*) AS c FROM public.plan_events WHERE event_id = $1", [ev.event_id])).rows[0].c), 1);
});

test("an older event after a newer one is 'stale' and changes nothing", async () => {
  const { db, A } = await project();
  const sub = uid("sub");
  await apply(db, subEvent({ sub, account: A, at: NOW, status: "canceled" }));
  assert.equal((await apply(db, subEvent({ sub, account: A, at: NOW - 60000, status: "active", end: NOW + 300 * DAY }))).outcome, "stale");
  assert.equal((await row(db, sub)).status, "canceled");
  assert.equal(ms(await grant(db, A, sub)), NOW, "closed at the cancel's time");
  assert.equal((await status(db, A)).state, "ended");
  // the ledger still records the stale one
  assert.equal(Number((await db.query("SELECT count(*) AS c FROM public.plan_events WHERE subscription_id = $1 AND outcome = 'stale'", [sub])).rows[0].c), 1);
});

test("a stale event that proves an account binds a subscription stored with none; the grant follows the row, not that event", async () => {
  const { db, A, B } = await project();
  const sub = uid("sub");
  assert.equal((await apply(db, subEvent({ sub, at: NOW, end: NOW + 300 * DAY }), "live", null)).outcome, "unbound");
  assert.equal((await status(db, A)).state, "free");
  // older and proving nothing: only stale, and the row stays unbound
  const unproved = subEvent({ sub, at: NOW - 500, end: NOW + 300 * DAY });
  assert.deepEqual(await apply(db, unproved, "live", null), { outcome: "stale", cancel: null });
  assert.deepEqual((await db.query("SELECT outcome FROM public.plan_events WHERE event_id = $1", [unproved.event_id])).rows, [{ outcome: "stale" }]);
  assert.equal((await row(db, sub)).account, null);
  // older, proving A, and saying other things: only the account is taken from it
  const older = subEvent({ sub, at: NOW - 1000, status: "past_due", end: NOW + 10 * DAY, customer: "ctm_other" });
  assert.deepEqual(await apply(db, older, "live", A), { outcome: "bound", cancel: null });
  const r = await row(db, sub);
  assert.deepEqual([r.account, r.status, ms(r.ends_at), r.customer_id, r.past_due_since, ms(r.applied_at)],
    [A, "active", NOW + 300 * DAY, "ctm_01", null, NOW], "the row is the newer event's, bound");
  assert.equal(ms(await grant(db, A, sub)), NOW + 303 * DAY, "the grant from the row: the period's end + grace");
  assert.equal((await status(db, A)).state, "paid");
  assert.deepEqual((await db.query("SELECT outcome FROM public.plan_events WHERE event_id = $1", [older.event_id])).rows, [{ outcome: "bound" }]);
  // bound once: an older event proving another account moves nothing
  assert.equal((await apply(db, subEvent({ sub, at: NOW - 2000, end: NOW + 300 * DAY }), "live", B)).outcome, "stale");
  assert.equal((await row(db, sub)).account, A);
  assert.equal((await status(db, B)).state, "free");
});

test("a refund before its subscription is kept, and applies when the subscription arrives; the cancel is named", async () => {
  const { db, A } = await project();
  const sub = uid("sub");
  assert.deepEqual(await apply(db, adjEvent({ sub, at: NOW - 1000 })), { outcome: "refunded", cancel: sub });
  const stub = await row(db, sub);
  assert.equal(stub.account, null);
  assert.equal(ms(stub.refunded_at), NOW - 1000);
  // the subscription's own event arrives later, and is newer: it may set the account, never reopen
  assert.deepEqual(await apply(db, subEvent({ sub, account: A, at: NOW, end: NOW + 300 * DAY })), { outcome: "applied", cancel: sub });
  assert.equal(ms(await grant(db, A, sub)), NOW - 1000, "closed at the refund's time");
  assert.equal((await status(db, A)).state, "refunded");
});

test("a refund wins over every later subscription event, and the cancel keeps being named until 'canceled' is stored", async () => {
  const { db, A } = await project();
  const sub = uid("sub");
  await apply(db, subEvent({ sub, account: A, at: NOW - 5000, end: NOW + 300 * DAY }));
  const refund = adjEvent({ sub, at: NOW - 4000, type: "adjustment.updated" });
  assert.deepEqual(await apply(db, refund), { outcome: "refunded", cancel: sub });
  assert.deepEqual(await apply(db, refund), { outcome: "seen", cancel: sub }, "a retried delivery asks for the cancel again");
  await apply(db, subEvent({ sub, account: A, at: NOW - 3000, end: NOW + 300 * DAY }));
  assert.equal((await status(db, A)).state, "refunded");
  assert.ok(ms(await grant(db, A, sub)) <= NOW - 4000);
  assert.deepEqual(await apply(db, subEvent({ sub, account: A, at: NOW - 2000, status: "canceled" })), { outcome: "applied", cancel: null });
  assert.deepEqual(await apply(db, refund), { outcome: "seen", cancel: null }, "canceled: nothing left to cancel");
});

test("a partial refund, a pending or rejected one, a credit and a refund with no subscription change nothing", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), end = NOW + 300 * DAY;
  await apply(db, subEvent({ sub, account: A, at: NOW - 9000, end }));
  for (const adj of [
    adjEvent({ sub, kind: "partial" }), adjEvent({ sub, kind: null }), adjEvent({ sub, status: "pending_approval" }),
    adjEvent({ sub, status: "rejected" }), adjEvent({ sub, action: "credit" }), adjEvent({ sub: null }),
  ]) {
    assert.deepEqual(await apply(db, adj), { outcome: "recorded", cancel: null }, JSON.stringify(adj.data));
  }
  assert.equal((await row(db, sub)).refunded_at, null);
  assert.equal(ms(await grant(db, A, sub)), end + 3 * DAY);
  assert.equal((await status(db, A)).state, "paid");
});

test("an approved full chargeback, or chargeback warning, closes like a refund", async () => {
  const { db, A } = await project();
  for (const action of ["chargeback", "chargeback_warning"]) {
    const sub = uid("sub");
    await apply(db, subEvent({ sub, account: A, at: NOW - 9000, end: NOW + 300 * DAY }));
    assert.equal((await apply(db, adjEvent({ sub, action, at: NOW - 8000 }))).outcome, "refunded");
    assert.equal(ms(await grant(db, A, sub)), NOW - 8000);
  }
});

test("past_due with a period end a year ahead: open until the FIRST failure + 30 days, never the period's end", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), first = NOW - 2 * DAY;
  await apply(db, subEvent({ sub, account: A, at: first, status: "past_due", start: first, end: first + 365 * DAY }));
  assert.equal(ms(await grant(db, A, sub)), first + 30 * DAY);
  const s = await status(db, A);
  assert.equal(s.state, "late");
  assert.equal(ms(s.until), first + 30 * DAY);
  assert.equal(s.renews, null);
  // a later past_due event (a retry failed again) keeps the first failure
  await apply(db, subEvent({ sub, account: A, at: NOW, status: "past_due", start: first, end: first + 365 * DAY }));
  assert.equal(ms((await row(db, sub)).past_due_since), first);
  assert.equal(ms(await grant(db, A, sub)), first + 30 * DAY);
  // paid again: the period's rule comes back, and the failure is forgotten
  await apply(db, subEvent({ sub, account: A, at: NOW + 1000, status: "active", start: first, end: first + 365 * DAY }));
  assert.equal((await row(db, sub)).past_due_since, null);
  assert.equal(ms(await grant(db, A, sub)), first + 368 * DAY);
});

test("past_due that began long ago is already closed", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), first = NOW - 31 * DAY;
  await apply(db, subEvent({ sub, account: A, at: first, status: "past_due", end: NOW + 330 * DAY }));
  assert.equal((await status(db, A)).state, "ended");
});

test("a scheduled cancellation changes no access; plan_status says cancelled", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), end = NOW + 200 * DAY;
  await apply(db, subEvent({ sub, account: A, at: NOW - 10, end }));
  await apply(db, subEvent({ sub, account: A, at: NOW, end, cancelAt: end }));
  assert.equal(ms(await grant(db, A, sub)), end + 3 * DAY);
  const s = await status(db, A);
  assert.equal(s.state, "cancelled");
  assert.equal(s.renews, null);
  // and "keep" (the change removed) is paid again
  await apply(db, subEvent({ sub, account: A, at: NOW + 10, end }));
  assert.equal((await status(db, A)).state, "paid");
});

test("canceled, paused, or a status this file does not know: closed at the event's time", async () => {
  const { db, A } = await project();
  for (const st of ["canceled", "paused", "some_new_status"]) {
    const sub = uid("sub");
    await apply(db, subEvent({ sub, account: A, at: NOW - 9000, end: NOW + 300 * DAY }));
    assert.equal((await apply(db, subEvent({ sub, account: A, at: NOW - 5000, status: st }))).outcome, "applied");
    assert.equal(ms(await grant(db, A, sub)), NOW - 5000, st);
    // a later event in the same closed state does not move the closing time
    await apply(db, subEvent({ sub, account: A, at: NOW - 1000, status: st }));
    assert.equal(ms(await grant(db, A, sub)), NOW - 5000, st + " (again)");
  }
});

test("a sandbox plan counts only for an account listed in plan_testers", async () => {
  const { db, A, B } = await project();
  const subA = uid("sub"), subB = uid("sub");
  await apply(db, subEvent({ sub: subA, account: A, end: NOW + 300 * DAY }), "sandbox");
  await apply(db, subEvent({ sub: subB, account: B, end: NOW + 300 * DAY }), "sandbox");
  assert.equal((await status(db, A)).state, "free", "an ordinary account gets nothing from the test card");
  assert.equal((await db.query("SELECT public.plan_open_until($1) AS u", [A])).rows[0].u, null);
  await db.query("INSERT INTO public.plan_testers (account) VALUES ($1)", [B]);
  assert.equal((await status(db, B)).state, "paid");
  assert.equal(ms((await db.query("SELECT public.plan_open_until($1) AS u", [B])).rows[0].u), NOW + 303 * DAY);
  await db.query("DELETE FROM public.plan_testers WHERE account = $1", [B]);
  assert.equal((await status(db, B)).state, "free", "removing the tester takes effect at once");
});

test("a row made by one environment is never changed by the other", async () => {
  const { db, A } = await project();
  const sub = uid("sub");
  await apply(db, subEvent({ sub, account: A, end: NOW + 300 * DAY }), "sandbox");
  assert.equal((await apply(db, subEvent({ sub, account: A, at: NOW + 5, status: "canceled" }), "live")).outcome, "env_mismatch");
  assert.equal((await apply(db, adjEvent({ sub, at: NOW + 6 }), "live")).outcome, "env_mismatch");
  const r = await row(db, sub);
  assert.equal(r.status, "active");
  assert.equal(r.refunded_at, null);
});

test("the account is bound by the first event that proves one; a later one cannot move the plan", async () => {
  const { db, A, B } = await project();
  const sub = uid("sub");
  await apply(db, subEvent({ sub, account: A, at: NOW - 10, end: NOW + 300 * DAY }));
  await apply(db, subEvent({ sub, account: B, at: NOW, end: NOW + 300 * DAY }));
  assert.equal((await row(db, sub)).account, A);
  assert.equal((await status(db, B)).state, "free");
  assert.equal((await status(db, A)).state, "paid");
});

test("whose plan it is comes only from the argument: custom data naming an account binds nothing", async () => {
  const { db, A } = await project();
  const sub = uid("sub");
  const ev = subEvent({ sub, account: A, at: NOW - 10, end: NOW + 300 * DAY });
  assert.deepEqual(await apply(db, ev, "live", null), { outcome: "unbound", cancel: null });
  assert.equal((await row(db, sub)).account, null);
  assert.equal((await status(db, A)).state, "free", "the event's own custom data opened nothing");
  // the first event that arrives with a proved account binds it
  assert.equal((await apply(db, subEvent({ sub, account: A, at: NOW, end: NOW + 300 * DAY }), "live", A)).outcome, "applied");
  assert.equal((await status(db, A)).state, "paid");
});

test("no proved account, or one that does not exist: stored as 'unbound', nothing opens", async () => {
  const { db } = await project();
  for (const account of [null, crypto.randomUUID()]) {
    const sub = uid("sub");
    assert.equal((await apply(db, subEvent({ sub, end: NOW + 300 * DAY }), "live", account)).outcome, "unbound", String(account));
    assert.equal(Number((await db.query("SELECT count(*) AS c FROM public.allowance_grants WHERE ref = $1", [sub])).rows[0].c), 0);
  }
});

test("one event id seen from sandbox and from live is two events: the ledger's key is the pair", async () => {
  const { db, A } = await project();
  await db.query("INSERT INTO public.plan_testers (account) VALUES ($1)", [A]);
  const id = uid("evt");
  const fromSandbox = subEvent({ id, sub: uid("sub"), account: A, end: NOW + 100 * DAY });
  const fromLive = subEvent({ id, sub: uid("sub"), account: A, end: NOW + 200 * DAY });
  assert.equal((await apply(db, fromSandbox, "sandbox")).outcome, "applied");
  assert.equal((await apply(db, fromLive, "live")).outcome, "applied", "not 'seen': the other environment's event");
  assert.deepEqual((await db.query("SELECT env FROM public.plan_events WHERE event_id = $1 ORDER BY env", [id])).rows.map((r) => r.env),
    ["live", "sandbox"]);
  assert.equal((await apply(db, fromLive, "live")).outcome, "seen");
});

test("running: plan_status counts the account's subscriptions the provider still runs, refunded or uncounted ones aside", async () => {
  const { db, A, B } = await project();
  const one = uid("sub"), two = uid("sub");
  await apply(db, subEvent({ sub: one, account: A, end: NOW + 300 * DAY }));
  assert.equal((await status(db, A)).running, 1);
  await apply(db, subEvent({ sub: two, account: A, status: "past_due", end: NOW + 300 * DAY }));
  assert.equal((await status(db, A)).running, 2, "a double purchase is visible");
  await apply(db, adjEvent({ sub: two }));
  assert.equal((await status(db, A)).running, 1, "a refunded one no longer counts");
  await apply(db, subEvent({ sub: uid("sub"), account: B, end: NOW + 300 * DAY }), "sandbox");
  assert.equal((await status(db, B)).running, 0, "a sandbox plan of an ordinary account");
  assert.equal((await status(db, B)).state, "free");
});

test("a type this file does not use is recorded as 'ignored'; a malformed event is refused (22023), nothing written", async () => {
  const { db } = await project();
  const ev = { event_id: uid("evt"), event_type: "transaction.completed", occurred_at: iso(NOW), data: { id: uid("txn") } };
  assert.deepEqual(await apply(db, ev), { outcome: "ignored", cancel: null });
  for (const bad of [
    { event_type: "subscription.updated", occurred_at: iso(NOW), data: {} },
    { event_id: uid("evt"), event_type: "subscription.updated", occurred_at: iso(NOW), data: { status: "active" } },
    { event_id: uid("evt"), event_type: "subscription.updated", occurred_at: iso(NOW), data: { id: uid("sub") } },
    { event_id: uid("evt"), event_type: "subscription.updated", data: { id: uid("sub"), status: "active" } },
    { event_id: "evt with spaces", event_type: "subscription.updated", occurred_at: iso(NOW), data: { id: uid("sub"), status: "active" } },
  ]) {
    const r = await apply(db, bad);
    assert.equal(r.ok, false, JSON.stringify(bad));
  }
  assert.equal((await apply(db, ev, "staging")).ok, false, "env is sandbox or live");
});

test("plan_status refuses a signed-out request and an anonymous sign-in; it reads only its own account", async () => {
  const { db, A, B } = await project();
  await apply(db, subEvent({ sub: uid("sub"), account: A, end: NOW + 300 * DAY }));
  assert.equal((await status(db, null)).code, "42501");
  assert.equal((await status(db, A, { is_anonymous: true })).code, "42501");
  assert.equal((await status(db, B)).state, "free");
});

test("refund days: unset shows none; set, shown only while they run from the current period's start", async () => {
  const { db, A, B } = await project();
  await apply(db, subEvent({ sub: uid("sub"), account: A, start: NOW - 2 * DAY, end: NOW + 300 * DAY }));
  await apply(db, subEvent({ sub: uid("sub"), account: B, start: NOW - 40 * DAY, end: NOW + 300 * DAY }));
  assert.equal((await status(db, A)).refund_until, null);
  await db.query("UPDATE public.plan_settings SET refund_days = 14");
  assert.equal(ms((await status(db, A)).refund_until), NOW + 12 * DAY);
  assert.equal((await status(db, B)).refund_until, null, "past the window");
});

test("grant_early: the owner's line opens every account with an address until the date; again sets a new date", async () => {
  const { db, A } = await project();
  const anon = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, NULL)", [anon]);
  const until = new Date(NOW + 365 * DAY).toISOString();
  const wrote = Number((await db.query("SELECT public.grant_early($1) AS n", [until])).rows[0].n);
  assert.equal(wrote, Number((await db.query("SELECT count(*) AS c FROM auth.users WHERE email IS NOT NULL")).rows[0].c));
  const s = await status(db, A);
  assert.equal(s.state, "early");
  assert.equal(ms(s.until), ms(until));
  assert.equal((await status(db, anon)).state, "free", "no address, no grant");
  const later = new Date(NOW + 730 * DAY).toISOString();
  await db.query("SELECT public.grant_early($1)", [later]);
  assert.equal(ms((await status(db, A)).until), ms(later));
  await assert.rejects(db.query("SELECT public.grant_early(now() - interval '1 day')"), /in the future/);
  // a running plan shows as the plan; the early grant still stands behind it
  await apply(db, subEvent({ sub: uid("sub"), account: A, end: NOW + 100 * DAY }));
  assert.equal((await status(db, A)).state, "paid");
});

test("plan_manage_target: the account's own subscription in this environment, a running one first", async () => {
  const { db, A, B } = await project();
  const old = uid("sub"), cur = uid("sub"), other = uid("sub");
  await apply(db, subEvent({ sub: old, account: A, at: NOW - 50 * DAY, status: "canceled", customer: "ctm_old" }));
  await apply(db, subEvent({ sub: cur, account: A, at: NOW - 60 * DAY, end: NOW + 300 * DAY, customer: "ctm_cur" }));
  await apply(db, subEvent({ sub: other, account: B, end: NOW + 300 * DAY, customer: "ctm_b" }));
  const t = async (acct, env = "live") => (await request(db, "service_role", null, "SELECT public.plan_manage_target($1, $2) AS v", [acct, env])).rows[0].v;
  assert.deepEqual(await t(A), { subscription_id: cur, customer_id: "ctm_cur", status: "active", cancel_at: null,
    running: 1, running_groups: [{ customer_id: "ctm_cur", subscription_ids: [cur] }], customer_ids: ["ctm_cur", "ctm_old"],
    subscription_ids: [old, cur].sort() });
  assert.equal(await t(A, "sandbox"), null);
  assert.equal((await t(B)).subscription_id, other);
  // a refunded subscription the provider still shows active is not the one Settings acts on
  await apply(db, adjEvent({ sub: cur }));
  const after = await t(A);
  assert.equal(after.running, 0);
  assert.deepEqual(after.running_groups, []);
  const third = uid("sub");
  await apply(db, subEvent({ sub: third, account: A, at: NOW - 70 * DAY, end: NOW + 300 * DAY, customer: "ctm_cur" }));
  assert.equal((await t(A)).subscription_id, third, "a running one first, over a refunded one");
  // a second purchase under another customer record: both records are listed, each with its own running ones
  const fourth = uid("sub");
  await apply(db, subEvent({ sub: fourth, account: A, at: NOW - 80 * DAY, end: NOW + 300 * DAY, customer: "ctm_new" }));
  const both = await t(A);
  assert.equal(both.running, 2);
  assert.deepEqual(both.running_groups, [{ customer_id: "ctm_cur", subscription_ids: [third] },
    { customer_id: "ctm_new", subscription_ids: [fourth] }]);
  assert.ok(!JSON.stringify(both).includes(other), "never another account's plan");
});

async function freshProject(t) {
  const db = await boot();
  t.after(() => db.close());
  const A = crypto.randomUUID(), B = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, 'a@example.invalid'), ($2, 'b@example.invalid')", [A, B]);
  return { db, A, B };
}
const owedOf = (db) => async (account, limit, env = "live") =>
  (await request(db, "service_role", null, "SELECT public.plan_pending_cancels($1, $2, $3) AS v", [env, account, limit])).rows[0].v;

test("plan_pending_cancels: refunded and not stored canceled, bounded, by environment; an account's own oldest refund first", async (t) => {
  const { db, A, B } = await freshProject(t);
  const subs = [uid("sub"), uid("sub"), uid("sub"), uid("sub")];
  for (const [i, sub] of subs.entries()) {
    await apply(db, subEvent({ sub, account: i < 3 ? A : B, at: NOW - 9000, end: NOW + 300 * DAY }));
  }
  await apply(db, adjEvent({ sub: subs[2], at: NOW - 300 }));
  await apply(db, adjEvent({ sub: subs[0], at: NOW - 200 }));
  await apply(db, adjEvent({ sub: subs[3], at: NOW - 100 }));
  const owed = owedOf(db);
  assert.deepEqual((await owed(null, 10)).sort(), [subs[2], subs[0], subs[3]].sort());
  assert.deepEqual(await owed(A, 10), [subs[2], subs[0]]);
  assert.deepEqual(await owed(B, 10), [subs[3]]);
  assert.deepEqual(await owed(A, 1), [subs[2]], "the oldest refund first");
  assert.deepEqual(await owed(null, 1).then((ids) => ids.length), 1);
  assert.deepEqual(await owed(A, 0), [subs[2]], "at least one");
  assert.equal((await owed(null, 50)).length, 3, "all three, at most ten");
  assert.deepEqual(await owed(A, 10, "sandbox"), []);
  const count = Number((await db.query("SELECT public.plan_cancels_pending_count() AS n")).rows[0].n);
  await apply(db, subEvent({ sub: subs[2], account: A, at: NOW, status: "canceled" }));
  assert.deepEqual(await owed(A, 10), [subs[0]], "canceled: no longer owed");
  assert.equal(Number((await db.query("SELECT public.plan_cancels_pending_count() AS n")).rows[0].n), count - 1);
});

test("the environment's owed cancels start one place further with each event the ledger records, and wrap", async (t) => {
  const { db, A, B } = await freshProject(t);
  const subs = [uid("sub"), uid("sub"), uid("sub"), uid("sub")];
  for (const sub of subs) await apply(db, subEvent({ sub, account: A, at: NOW - 9000, end: NOW + 300 * DAY }));
  for (const [i, sub] of subs.entries()) await apply(db, adjEvent({ sub, at: NOW - 500 + i * 100 }));   // oldest first: subs
  const owed = owedOf(db);
  const starts = [];
  for (let i = 0; i < 5; i++) {
    const list = await owed(null, 3);
    const at = subs.indexOf(list[0]);
    assert.deepEqual(list, [0, 1, 2].map((j) => subs[(at + j) % 4]), "three, in refund order, wrapping");
    starts.push(at);
    const ev = subEvent({ sub: uid("sub"), account: B, end: NOW + 300 * DAY });
    await apply(db, ev);
    assert.equal((await apply(db, ev)).outcome, "seen");
    assert.deepEqual(await owed(null, 3), [0, 1, 2].map((j) => subs[(at + 1 + j) % 4]), "a new event moves it one; a repeat does not");
  }
  assert.deepEqual(starts.slice(1), starts.slice(0, -1).map((x) => (x + 1) % 4));
  assert.equal(new Set(starts).size, 4, "every one of them leads in turn");
  assert.deepEqual(await owed(A, 10), subs, "an account's own list does not move");
});

test("deleting the account deletes its subscriptions, grants and tester row; the ledger stays", async () => {
  const { db, A } = await project();
  const sub = uid("sub"), ev = subEvent({ sub, account: A, end: NOW + 300 * DAY });
  await apply(db, ev);
  await db.query("INSERT INTO public.plan_testers (account) VALUES ($1)", [A]);
  await db.query("DELETE FROM auth.users WHERE id = $1", [A]);
  assert.equal(await row(db, sub), undefined);
  assert.equal(Number((await db.query("SELECT count(*) AS c FROM public.allowance_grants WHERE account = $1", [A])).rows[0].c), 0);
  assert.equal(Number((await db.query("SELECT count(*) AS c FROM public.plan_testers WHERE account = $1", [A])).rows[0].c), 0);
  assert.equal(Number((await db.query("SELECT count(*) AS c FROM public.plan_events WHERE event_id = $1", [ev.event_id])).rows[0].c), 1);
  // a later event for that subscription finds no account and opens nothing
  assert.equal((await apply(db, subEvent({ sub, account: A, at: NOW + 5, end: NOW + 300 * DAY }))).outcome, "unbound");
});
