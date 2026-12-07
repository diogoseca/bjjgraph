// supabase/allowance_v1.sql (v1.324.0): the monthly allowance of new pages, counted per ACCOUNT on the server.
//
// The file is run here exactly as the owner runs it in the SQL Editor, inside a throwaway PostgreSQL (PGlite: PostgreSQL
// compiled to WebAssembly, in memory, a devDependency of source/ and imported by nothing that ships). Supabase's shape is
// reproduced first, because the file's safety rests on it: the anon / authenticated / service_role roles, Supabase's
// DEFAULT privileges (every new table and function open to the API roles until revoked, so the file's revokes are really
// exercised), auth.users, and auth.uid() / auth.role() read from the request's verified claims as the API gateway sets
// them. Then the repo's own supabase/schema.sql (the progress table and its tier trigger), then the file under test.
//
// One request = one transaction with the role and the claims set for it, as the gateway does per request. "Another
// browser" or "a private window" is simply another request for the same account: the count lives on the server. "The
// SQL Editor" is a statement with no role switch and no claims (PGlite's session is a superuser; production's editor
// role `postgres` is not, which tests/artifacts/_allowance_race_probe.sh covers on PostgreSQL 17).
//
// NOT PINNED HERE: two requests racing at the limit. PGlite has one connection, so the race itself is proved by
// tests/artifacts/_allowance_race_probe.sh on a local PostgreSQL 17 (not in CI); this file pins only that open_page
// still takes its row with FOR UPDATE. Also not covered: PGlite's PostgreSQL major version against production's.
import { depsPromised, SOURCE_DEPS } from "./_deps_promised.mjs";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const deps = depsPromised(import.meta.url, { ...SOURCE_DEPS, modules: ["@electric-sql/pglite"] });
const { test, assert } = deps;
const { PGlite } = await deps.setup(() => deps.require("@electric-sql/pglite"));

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(ROOT, p), "utf8");
const SCHEMA = read("supabase/schema.sql");
const ALLOWANCE = read("supabase/allowance_v1.sql");
const REVOKE_TABLES = /^REVOKE ALL ON TABLE public\.allowance_settings, public\.page_allowance FROM PUBLIC, anon, authenticated;$/m;

const SUPABASE_SHAPE = `
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
    $$ SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') $$;
  GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
  GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO anon, authenticated, service_role;
  GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
`;

// A project is booted once and shared (a boot takes seconds); every test gets two NEW accounts and the numbers' defaults,
// so no test sees another's rows. A, an account created long ago; B, one created now. Tests that load a deliberately
// broken file boot their own.
async function boot(allowanceSql = ALLOWANCE) {
  const db = new PGlite();
  await db.exec(SUPABASE_SHAPE);
  await db.exec(SCHEMA);
  await db.exec(allowanceSql);
  return db;
}
let shared;
async function project(allowanceSql) {
  const db = allowanceSql ? await boot(allowanceSql) : (shared ??= await boot());
  if (!allowanceSql) await db.query("UPDATE public.allowance_settings SET account_limit = DEFAULT, stored_ceiling = DEFAULT");
  const A = crypto.randomUUID(), B = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email, created_at) VALUES ($1, 'a@example.invalid', now() - interval '400 days'), ($2, 'b@example.invalid', now())", [A, B]);
  return { db, A, B };
}
// One API request: the role, and the claims of a verified token (none for a signed-out visitor).
async function request(db, role, account, sql, params = [], extraClaims = {}) {
  try {
    return await db.transaction(async (tx) => {
      await tx.query("SELECT set_config('role', $1, true), set_config('request.jwt.claims', $2, true)",
        [role, account || Object.keys(extraClaims).length ? JSON.stringify({ sub: account, role, ...extraClaims }) : ""]);
      const r = await tx.query(sql, params);
      return { ok: true, rows: r.rows, affected: r.affectedRows };
    });
  } catch (e) {
    return { ok: false, code: e.code, message: e.message };
  }
}
// The SQL Editor: no role switch, no claims.
async function editor(db, sql, params = []) {
  try { const r = await db.query(sql, params); return { ok: true, rows: r.rows, affected: r.affectedRows }; }
  catch (e) { return { ok: false, code: e.code, message: e.message }; }
}
const open = async (db, account, page, role = "authenticated", extraClaims) => {
  const r = await request(db, role, account, "SELECT public.open_page($1) AS v", [page], extraClaims);
  return r.ok ? r.rows[0].v : r;
};
const setNumbers = (db, limit, ceiling = 2000) =>
  db.query("UPDATE public.allowance_settings SET stored_ceiling = $2, account_limit = $1", [limit, ceiling]);
const page = (i) => `/Transitions/Technique-${i}`;
const nextMonthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10); };
const tierOf = async (db, A) => (await db.query("SELECT subscription_tier AS t FROM public.user_training_data WHERE user_id = $1", [A])).rows[0]?.t;
const src = async (db, fn) => (await db.query("SELECT prosrc FROM pg_proc WHERE oid = $1::regprocedure", [fn])).rows[0].prosrc;

test("the numbers have named defaults: an account's 100 (the owner's) and a stored ceiling of 2000", async () => {
  const { db } = await project();   // project() sets each number back to its declared DEFAULT
  const s = (await db.query("SELECT * FROM public.allowance_settings")).rows;
  assert.deepEqual(s, [{ id: true, account_limit: 100, stored_ceiling: 2000 }]);
  const over = await editor(db, "UPDATE public.allowance_settings SET account_limit = 2001");
  assert.equal(over.code, "23514", "an account's number may not pass the stored ceiling");
});

test("an account's count follows it into any new session: past the limit a new page is over, an opened one stays free; old and new accounts alike", async () => {
  const { db, A, B } = await project();
  await setNumbers(db, 3);
  for (let i = 1; i <= 3; i++) assert.deepEqual(await open(db, A, page(i)), { state: "open", used: i, limit: 3, renews: nextMonthStart() });
  // a later request for the same account (a private window, another browser, another device, once signed in)
  assert.deepEqual(await open(db, A, page(4)), { state: "over", used: 3, limit: 3, renews: nextMonthStart() });
  assert.deepEqual(await open(db, A, page(1)), { state: "counted", used: 3, limit: 3, renews: nextMonthStart() });
  const st = await request(db, "authenticated", A, "SELECT public.allowance_status() AS v");
  assert.deepEqual(st.rows[0].v, { used: 3, limit: 3, renews: nextMonthStart() });
  // another account is counted on its own, by the same rule: B was created now, A long ago
  for (let i = 1; i <= 3; i++) assert.equal((await open(db, B, page(10 + i))).state, "open");
  assert.equal((await open(db, B, page(14))).state, "over");
});

test("a place's two sides, its hub, and any letter case of its slug or its role are one place", async () => {
  const { db, A } = await project();
  assert.equal((await open(db, A, "/Positions/Mount/Top")).state, "open");
  for (const same of ["/Positions/Mount/Bottom", "/Positions/Mount", "/Positions/mount", "/Positions/MOUNT/Top", "/Positions/Mount/bottom", "/Positions/Mount/TOP"]) {
    assert.equal((await open(db, A, same)).state, "counted", same);
  }
  assert.equal((await open(db, A, "/Positions/Ashi-Garami/Honey-Hole/Top")).state, "open", "a family member is its own place");
  assert.equal((await open(db, A, "/Positions/Ashi-Garami/Honey-Hole")).state, "counted");
  assert.equal((await open(db, A, "/Transitions/Fireman's-Carry/Attacker")).state, "open", "an apostrophe, decoded");
  assert.equal((await open(db, A, "/Transitions/Fireman's-Carry/Defender")).state, "counted");
  assert.equal((await open(db, A, "/Submissions/Americana")).used, 4);
});

test("only an address of exactly an article's shape is a page: everything else is refused and stores nothing", async () => {
  const { db, A } = await project();
  const long = "/Transitions/" + "a".repeat(120) + "/" + "b".repeat(67);   // 201 characters, otherwise of the shape
  assert.equal(long.length, 201);
  const refused = [
    "/Principles/Alignment", "/Systems/Anything", "/Learning/Anything", "/", "/privacy", "/Positions", "/Positions/",
    "/positions/Mount", "/Positions/Mount/", "/Positions/Mount/Top/", "/Positions/Mount//Top", "/Positions/Top",
    "/Positions/bottom", "/Positions/Mount%2FTop", "/Positions/%4Dount", "/Positions/Mount ",
    " /Positions/Mount", "/Positions/Mount\n", "/Positions/Mount.html", "/Positions/../Principles/Alignment",
    "/Positions/é", "/Positions/é", "/Positions/Mоunt", "/Transitions/x?y=1", "/Transitions/x#a",
    "Positions/Mount", "/privacy/Positions/Mount", "x/Positions/Mount", "/Positions/Mount/Top/x", "/Positions/a/b/c",
    "/Positions/a b/Transitions/Arm-Drag",   // a valid TAIL behind junk: only the regex's start anchor refuses it
    "/Transitions/" + "a".repeat(121), long, "/Transitions/" + "x".repeat(1 << 20), null,
  ];
  for (const p of refused) {
    const r = await open(db, A, p);
    assert.equal(r.code, "22023", `${JSON.stringify(p)?.slice(0, 60)} must be refused as not a counted page`);
  }
  const just = "/Transitions/" + "a".repeat(120) + "/" + "b".repeat(66);   // 200 characters: the longest accepted
  assert.equal((await open(db, A, just)).state, "open");
  const st = await request(db, "authenticated", A, "SELECT public.allowance_status() AS v");
  assert.equal(st.rows[0].v.used, 1, "nothing refused was stored");
});

// Quartz's own slug rule (source/quartz/util/path.ts, sluggify): per segment, whitespace -> "-", "&" -> "-and-",
// "%" -> "-percent", "?" and "#" dropped. content/'s generated pages ARE the published addresses.
const sluggify = (rel) => rel.split("/").map((seg) => seg.replace(/\s/g, "-").replace(/&/g, "-and-").replace(/%/g, "-percent").replace(/\?/g, "").replace(/#/g, "")).join("/");
function publishedAddresses() {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(path.join(ROOT, dir))) {
      const rel = path.join(dir, name);
      if (statSync(path.join(ROOT, rel)).isDirectory()) walk(rel);
      else if (name.endsWith(".md")) out.push("/" + sluggify(rel.split(path.sep).slice(1).join("/").replace(/\.md$/, "")));
    }
  };
  for (const kind of ["Positions", "Transitions", "Submissions"]) walk(path.join("content", kind));
  return out;
}
test("every address the site publishes gets exactly one key, and one place's addresses share it", async () => {
  const { db } = await project();
  const addresses = publishedAddresses();
  assert.ok(addresses.length >= 4000, `built ${addresses.length} published addresses from content/ (a positive count: zero fails)`);
  const keys = (await db.query("SELECT p, public.allowance_page_key(p) AS k FROM unnest($1::text[]) AS p", [addresses])).rows;
  assert.equal(keys.length, addresses.length);
  assert.deepEqual(keys.filter((r) => r.k === null).map((r) => r.p), [], "addresses with no key");
  const byPlace = new Map();
  for (const { p, k } of keys) {
    const place = p.replace(/\/(top|bottom|attacker|defender)$/i, "").toLowerCase();
    byPlace.set(place, (byPlace.get(place) || new Set()).add(k));
  }
  assert.deepEqual([...byPlace].filter(([, ks]) => ks.size !== 1).map(([place]) => place), [], "a place with more than one key");
  assert.ok(byPlace.size >= 1000, `${byPlace.size} places`);
});

test("a signed-out request is refused, by the grant and by the function; an anonymous sign-in is not an account", async () => {
  const { db, A } = await project();
  const anon = await open(db, null, page(1), "anon");
  assert.equal(anon.code, "42501");
  assert.match(anon.message, /permission denied/);
  const noAccount = await open(db, null, page(1), "authenticated");
  assert.equal(noAccount.code, "42501");
  assert.match(noAccount.message, /sign in first/);
  const anonymous = await open(db, A, page(1), "authenticated", { is_anonymous: true });
  assert.equal(anonymous.code, "42501");
  assert.match(anonymous.message, /sign in first/);
  assert.equal((await open(db, A, page(1), "authenticated", { is_anonymous: false })).state, "open");
});

// The attempts a browser can make with the public key and its own valid session.
const forgeries = (A) => [
  ["write a row", `INSERT INTO public.page_allowance (user_id, month) VALUES ('${A}', date_trunc('month', now())::date - 40)`],
  ["empty its own count", `UPDATE public.page_allowance SET pages = '{}' WHERE user_id = '${A}'`],
  ["delete its own row", `DELETE FROM public.page_allowance WHERE user_id = '${A}'`],
  ["truncate the table", "TRUNCATE public.page_allowance"],
  ["read the table", "SELECT * FROM public.page_allowance"],
  ["raise its own limit", "UPDATE public.allowance_settings SET account_limit = 1000"],
  ["read the settings", "SELECT * FROM public.allowance_settings"],
  ["call the internal limit", `SELECT public.allowance_limit('${A}')`],
  ["give itself no limit", `SELECT public.set_allowance_tier('${A}', 'premium')`],
  ["run the clean-up", "SELECT public.allowance_cleanup()"],
];
test("no request can write, lower, reset or read a count or the numbers directly: each attempt is REFUSED", async () => {
  const { db, A } = await project();
  await open(db, A, page(1));
  for (const [what, sql] of forgeries(A)) {
    const r = await request(db, "authenticated", A, sql);
    assert.equal(r.ok, false, `${what} must be refused`);
    assert.equal(r.code, "42501", `${what}: ${r.message}`);
  }
  const st = await request(db, "authenticated", A, "SELECT public.allowance_status() AS v");
  assert.equal(st.rows[0].v.used, 1);
});

test("control: the same attempts DO get through against the owner-writable design, so the check above can fail", async () => {
  // the progress table's own pattern (schema.sql), put on page_allowance: the design this file must not use
  const ownerWritable = ALLOWANCE.replace(REVOKE_TABLES,
    `CREATE POLICY own_read ON public.page_allowance FOR SELECT TO public USING ((select auth.uid()) = user_id);
     CREATE POLICY own_write ON public.page_allowance FOR UPDATE TO public USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);`)
    .replace(/DO \$assert\$[\s\S]*?\$assert\$;/, "").replace(/DO \$probe\$[\s\S]*?\$probe\$;/, "");
  assert.notEqual(ownerWritable, ALLOWANCE);
  const { db, A } = await project(ownerWritable);
  await open(db, A, page(1));
  const r = await request(db, "authenticated", A, forgeries(A)[1][1]);
  assert.equal(r.ok, true);
  assert.equal(r.affected, 1, "under owner-writable policies a reader empties its own count");
});

test("the owner's grant, run as the SQL Editor runs it: no limit, then back; a bare UPDATE there silently changes nothing", async () => {
  const { db, A, B } = await project();
  await setNumbers(db, 1);
  await open(db, A, page(1));
  assert.equal((await open(db, A, page(2))).state, "over");
  // why the function exists: the editor's bare UPDATE and INSERT are kept at 'free' by enforce_subscription_tier
  await editor(db, "INSERT INTO public.user_training_data (user_id, subscription_tier) VALUES ($1, 'premium')", [B]);
  assert.equal(await tierOf(db, B), "free");
  const bare = await editor(db, "UPDATE public.user_training_data SET subscription_tier = 'premium' WHERE user_id = $1", [B]);
  assert.equal(bare.affected, 1, "the editor reports one row updated");
  assert.equal(await tierOf(db, B), "free", "and the tier did not change");
  // the header's exact statement, on an account with no progress row: a row with an EMPTY progress column
  const granted = await editor(db, `SELECT public.set_allowance_tier('${A}', 'premium')`);
  assert.deepEqual(granted.rows, [{ set_allowance_tier: "premium" }]);
  const row = (await db.query("SELECT subscription_tier, neural FROM public.user_training_data WHERE user_id = $1", [A])).rows[0];
  assert.deepEqual(row, { subscription_tier: "premium", neural: null }, "the app reads a NULL progress column as no row");
  assert.deepEqual(await open(db, A, page(2)), { state: "open", used: 2, limit: null, renews: nextMonthStart() });
  // on a row that holds progress, only the tier changes; withdrawing puts the limit back
  await db.query("UPDATE public.user_training_data SET neural = '{\"kept\": true}' WHERE user_id = $1", [A]);
  assert.deepEqual((await editor(db, `SELECT public.set_allowance_tier('${A}', 'free')`)).rows, [{ set_allowance_tier: "free" }]);
  assert.deepEqual((await db.query("SELECT neural FROM public.user_training_data WHERE user_id = $1", [A])).rows[0].neural, { kept: true });
  assert.equal((await open(db, A, page(3))).state, "over");
  // the request's own claims are put back after the grant
  const claims = await db.transaction(async (tx) => {
    await tx.query(`SELECT set_config('request.jwt.claims', '{"role":"x"}', true)`);
    await tx.query(`SELECT public.set_allowance_tier('${A}', 'free')`);
    return (await tx.query("SELECT current_setting('request.jwt.claims', true) AS c")).rows[0].c;
  });
  assert.equal(claims, '{"role":"x"}');
  // refusals: an unknown tier, an unknown account, and every API role including the service role
  assert.equal((await editor(db, `SELECT public.set_allowance_tier('${A}', 'early')`)).code, "22023");
  assert.equal((await editor(db, `SELECT public.set_allowance_tier('${crypto.randomUUID()}', 'premium')`)).code, "23503");
  for (const role of ["anon", "authenticated", "service_role"]) {
    const r = await request(db, role, A, `SELECT public.set_allowance_tier('${A}', 'premium')`);
    assert.equal(r.code, "42501", role + " may not grant");
  }
  // a reader cannot give the tier to itself either
  await request(db, "authenticated", B, "UPDATE public.user_training_data SET subscription_tier = 'premium' WHERE user_id = $1", [B]);
  assert.equal(await tierOf(db, B), "free");
});

test("an account with no limit stops STORING at the ceiling and still opens every page", async () => {
  const { db, A } = await project();
  await setNumbers(db, 3, 5);
  await editor(db, `SELECT public.set_allowance_tier('${A}', 'premium')`);
  for (let i = 1; i <= 8; i++) {
    const v = await open(db, A, page(i));
    assert.deepEqual([v.state, v.used, v.limit], ["open", Math.min(i, 5), null]);
  }
  const n = (await db.query("SELECT cardinality(pages) AS n FROM public.page_allowance WHERE user_id = $1", [A])).rows[0].n;
  assert.equal(n, 5, "the row holds no more than stored_ceiling places");
});

test("the month comes only from the database's clock read in UTC: no session time zone moves it", async () => {
  const { db } = await project();
  const at = ["2026-11-30T23:30:00Z", "2026-12-01T00:30:00+14:00", "2026-12-31T23:59:59Z", "2027-01-01T00:00:00Z"];
  const want = ["2026-11-01", "2026-11-01", "2026-12-01", "2027-01-01"];
  for (const tz of ["UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Europe/Lisbon"]) {
    const got = await db.transaction(async (tx) => {
      await tx.query(`SET LOCAL TimeZone = '${tz}'`);
      const out = [];
      for (const t of at) out.push((await tx.query("SELECT to_char(public.allowance_month($1::timestamptz), 'YYYY-MM-DD') AS m", [t])).rows[0].m);
      return out;
    });
    assert.deepEqual(got, want, tz);
  }
  for (const fn of ["public.open_page(text)", "public.allowance_status()", "public.allowance_cleanup()"]) {
    const body = await src(db, fn);
    assert.match(body, /public\.allowance_month\(now\(\)\)/, fn + " takes its month from the helper");
    assert.doesNotMatch(body, /date_trunc/, fn + " computes no month of its own");
  }
});

test("open_page takes its row FOR UPDATE (the race itself: tests/artifacts/_allowance_race_probe.sh, PostgreSQL 17, not in CI)", async () => {
  const { db } = await project();
  assert.match(await src(db, "public.open_page(text)"), /SELECT pages INTO opened FROM public\.page_allowance\s+WHERE user_id = account AND month = this_month FOR UPDATE;/);
});

test("a new month starts from zero, the account's earlier months are deleted, and the clean-up deletes everyone's", async () => {
  const { db, A, B } = await project();
  await setNumbers(db, 2);
  await open(db, A, page(1)); await open(db, A, page(2));
  assert.equal((await open(db, A, page(3))).state, "over");
  const lastMonth = "(public.allowance_month(now()) - interval '1 month')::date";
  await db.query(`UPDATE public.page_allowance SET month = ${lastMonth} WHERE user_id = $1`, [A]);
  assert.deepEqual(await open(db, A, page(3)), { state: "open", used: 1, limit: 2, renews: nextMonthStart() });
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.page_allowance WHERE user_id = $1", [A])).rows[0].n, 1);
  // B never comes back: only the clean-up removes its old month
  await open(db, B, page(1));
  await db.query(`UPDATE public.page_allowance SET month = ${lastMonth} WHERE user_id = $1`, [B]);
  const ran = await request(db, "service_role", null, "SELECT public.allowance_cleanup() AS n");
  assert.ok(ran.ok && ran.rows[0].n >= 1, "the service role may run it");
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.page_allowance WHERE user_id = $1", [B])).rows[0].n, 0);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.page_allowance WHERE user_id = $1", [A])).rows[0].n, 1, "this month's rows stay");
});

test("deleting the account deletes its count", async () => {
  const { db, A } = await project();
  await open(db, A, page(1));
  await db.query("DELETE FROM auth.users WHERE id = $1", [A]);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.page_allowance WHERE user_id = $1", [A])).rows[0].n, 0);
});

test("the file runs twice without error and keeps the owner's numbers", async () => {
  const { db, A } = await project();
  await setNumbers(db, 7, 900);
  await db.exec(ALLOWANCE);
  const s = (await db.query("SELECT account_limit, stored_ceiling, (SELECT count(*)::int FROM public.allowance_settings) AS n FROM public.allowance_settings")).rows[0];
  assert.deepEqual(s, { account_limit: 7, stored_ceiling: 900, n: 1 });
  assert.equal((await open(db, A, page(1))).limit, 7, "the re-run left open_page working with the owner's number");
});

// Each variant breaks one thing the file promises; its own assertion or probe must refuse it and leave nothing behind.
const BROKEN = [
  ["a table left open to the API roles", (s) => s.replace(REVOKE_TABLES, ""), /still holds a privilege/],
  ["TRUNCATE and the rest left to the API roles", (s) => s.replace(REVOKE_TABLES,
    "REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public.allowance_settings, public.page_allowance FROM PUBLIC, anon, authenticated;"), /still holds a privilege/],
  ["a privileged function without its pinned search_path", (s) => s.replace(   // a function replacement: "$$" in a string one is "$"
    "CREATE OR REPLACE FUNCTION public.open_page(page text)\nRETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$",
    () => "CREATE OR REPLACE FUNCTION public.open_page(page text)\nRETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER AS $$"), /has no pinned empty search_path/],
  ["the grant function left to the service role", (s) => s.replace("REVOKE EXECUTE ON FUNCTION public.set_allowance_tier(uuid, text) FROM service_role;\n", ""), /must be postgres's alone/],
  ["anon able to call open_page (the assertion removed: the probe alone)", (s) => s
    .replace("GRANT EXECUTE ON FUNCTION public.open_page(text), public.allowance_status() TO authenticated;",
      "GRANT EXECUTE ON FUNCTION public.open_page(text), public.allowance_status() TO authenticated, anon;")
    .replace(/DO \$assert\$[\s\S]*?\$assert\$;/, ""), /anon reached open_page/],
];
let clean;   // one database for every broken run: each must leave it exactly as it found it, which is what is asserted
for (const [what, breakIt, message] of BROKEN) {
  test(`the file's own checks roll everything back: ${what}`, async () => {
    const broken = breakIt(ALLOWANCE);
    assert.notEqual(broken, ALLOWANCE, "the variant applies");
    const db = clean ??= await (async () => { const d = new PGlite(); await d.exec(SUPABASE_SHAPE); await d.exec(SCHEMA); return d; })();
    await assert.rejects(db.exec(broken), message);
    await db.exec("ROLLBACK");   // the failed run's transaction ends, as the SQL Editor ends it
    const left = (await db.query("SELECT count(*)::int AS n FROM pg_tables WHERE tablename IN ('page_allowance', 'allowance_settings')")).rows[0].n;
    assert.equal(left, 0, "nothing of a failed run survives");
  });
}

test.always("PGlite is a devDependency of source/ at an exact version, and nothing that ships imports it", () => {
  const srcPkg = JSON.parse(read("source/package.json"));
  assert.match(srcPkg.devDependencies["@electric-sql/pglite"], /^\d+\.\d+\.\d+$/, "pinned to an exact version");
  assert.equal(srcPkg.dependencies?.["@electric-sql/pglite"], undefined);
  assert.equal(JSON.parse(read("package.json")).dependencies?.["@electric-sql/pglite"], undefined);
  let scanned = 0;
  const hits = [];
  const walk = (dir) => {
    for (const name of readdirSync(path.join(ROOT, dir))) {
      const rel = path.join(dir, name);
      if (name === "node_modules" || name.startsWith(".")) continue;
      if (statSync(path.join(ROOT, rel)).isDirectory()) { walk(rel); continue; }
      if (!/\.(m?js|jsx|tsx?|html)$/.test(name)) continue;
      scanned++;
      if (/pglite/i.test(readFileSync(path.join(ROOT, rel), "utf8"))) hits.push(rel);
    }
  };
  for (const dir of ["neural/src", "neural/build", "source/quartz", "functions", "site", "workers", "pwa", "forward"]) walk(dir);
  assert.ok(scanned > 100, `scanned ${scanned} shipped source files`);
  assert.deepEqual(hits, []);
});
