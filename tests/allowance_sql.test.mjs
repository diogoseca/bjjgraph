// supabase/allowance_v1.sql (v1.311.0): the monthly allowance of new pages, counted per ACCOUNT on the server.
//
// The file is run here exactly as the owner runs it in the SQL Editor, inside a throwaway PostgreSQL (PGlite: PostgreSQL
// compiled to WebAssembly, in memory, a devDependency of source/ and imported by nothing that ships). Supabase's shape is
// reproduced first, because the file's safety rests on it: the anon / authenticated / service_role roles, Supabase's
// DEFAULT privileges (every new table and function open to the API roles until revoked, so the file's revokes are really
// exercised), auth.users, and auth.uid() / auth.role() read from the request's verified claims as the API gateway sets
// them. Then the repo's own supabase/schema.sql (the progress table and its tier trigger), then the file under test.
//
// One request = one transaction with the role and the claims set for it, as the gateway does per request. "Another
// browser" or "a private window" is simply another request for the same account: the count lives on the server.
//
// Not covered here: two requests racing at the limit (PGlite is one connection; open_page serialises them with FOR
// UPDATE), and the gap between PGlite's PostgreSQL major version and production's.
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

const SUPABASE_SHAPE = `
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz NOT NULL DEFAULT now());
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid $$;
  CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role' $$;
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
  if (!allowanceSql) await db.query("UPDATE public.allowance_settings SET account_limit = DEFAULT");
  const A = crypto.randomUUID(), B = crypto.randomUUID();
  await db.query("INSERT INTO auth.users (id, email, created_at) VALUES ($1, 'a@example.invalid', now() - interval '400 days'), ($2, 'b@example.invalid', now())", [A, B]);
  return { db, A, B };
}
// One API request: the role, and the claims of a verified token (none for a signed-out visitor).
async function request(db, role, account, sql, params = []) {
  try {
    return await db.transaction(async (tx) => {
      await tx.query("SELECT set_config('role', $1, true), set_config('request.jwt.claims', $2, true)",
        [role, account ? JSON.stringify({ sub: account, role }) : ""]);
      const r = await tx.query(sql, params);
      return { ok: true, rows: r.rows, affected: r.affectedRows };
    });
  } catch (e) {
    return { ok: false, code: e.code, message: e.message };
  }
}
const open = async (db, account, page, role = "authenticated") => {
  const r = await request(db, role, account, "SELECT public.open_page($1) AS v", [page]);
  return r.ok ? r.rows[0].v : r;
};
const setLimit = (db, n) => db.query("UPDATE public.allowance_settings SET account_limit = $1", [n]);
const page = (i) => `/Transitions/Technique-${i}`;
const nextMonthStart = () => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10); };

test("the account's number has a named default, the owner's 100", async () => {
  const { db } = await project();   // project() sets the number back to its declared DEFAULT
  const s = (await db.query("SELECT * FROM public.allowance_settings")).rows;
  assert.deepEqual(s, [{ id: true, account_limit: 100 }]);
});

test("an account's count follows it into any new session: past the limit a new page is over, an opened one stays free; old and new accounts alike", async () => {
  const { db, A, B } = await project();
  await setLimit(db, 3);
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

test("a place's two sides and its hub are one page", async () => {
  const { db, A, B } = await project();
  assert.equal((await open(db, A, "/Positions/Mount/Top")).state, "open");
  assert.equal((await open(db, A, "/Positions/Mount/Bottom")).state, "counted");
  assert.equal((await open(db, A, "/Positions/Mount")).state, "counted");
  assert.equal((await open(db, A, "/Transitions/Arm-Drag/defender")).state, "open");
  assert.equal((await open(db, A, "/Transitions/Arm-Drag/Attacker")).state, "counted");
  assert.equal((await open(db, A, "/Submissions/Americana")).used, 3);
});

test("only Positions, Transitions and Submissions pages are counted", async () => {
  const { db, A, B } = await project();
  for (const p of ["/Principles/Alignment", "/Systems/Anything", "/Learning/Anything", "/", "/privacy",
    "/Positions/", "/Transitions/x?y=1", "/Transitions/x#a", "Positions/Mount", null]) {
    const r = await open(db, A, p);
    assert.equal(r.code, "22023", `${p} must be refused as not a counted page`);
  }
  const st = await request(db, "authenticated", A, "SELECT public.allowance_status() AS v");
  assert.equal(st.rows[0].v.used, 0);
});

test("a signed-out request is refused, by the grant and by the function", async () => {
  const { db, A, B } = await project();
  const anon = await open(db, null, page(1), "anon");
  assert.equal(anon.code, "42501");
  assert.match(anon.message, /permission denied/);
  const noAccount = await open(db, null, page(1), "authenticated");
  assert.equal(noAccount.code, "42501");
  assert.match(noAccount.message, /sign in first/);
});

// The attempts a browser can make with the public key and its own valid session.
const forgeries = (A) => [
  ["write a row", `INSERT INTO public.page_allowance (user_id, month) VALUES ('${A}', date_trunc('month', now())::date - 40)`],
  ["empty its own count", `UPDATE public.page_allowance SET pages = '{}' WHERE user_id = '${A}'`],
  ["delete its own row", `DELETE FROM public.page_allowance WHERE user_id = '${A}'`],
  ["read the table", "SELECT * FROM public.page_allowance"],
  ["raise its own limit", "UPDATE public.allowance_settings SET account_limit = 100000"],
  ["read the settings", "SELECT * FROM public.allowance_settings"],
  ["call the internal limit", `SELECT public.allowance_limit('${A}')`],
];
test("no request can write, lower, reset or read a count or the numbers directly: each attempt is REFUSED", async () => {
  const { db, A, B } = await project();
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
  const ownerWritable = ALLOWANCE.replace(/^REVOKE ALL ON TABLE public\.allowance_settings, public\.page_allowance FROM PUBLIC, anon, authenticated;$/m,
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

test("the premium tier opens every page (a grant is one row), and a reader cannot give it to itself", async () => {
  const { db, A, B } = await project();
  await setLimit(db, 1);
  await request(db, "authenticated", A, "INSERT INTO public.user_training_data (user_id, subscription_tier) VALUES ($1, 'premium')", [A]);
  await request(db, "authenticated", A, "UPDATE public.user_training_data SET subscription_tier = 'premium' WHERE user_id = $1", [A]);
  assert.equal((await open(db, A, page(1))).state, "open");
  assert.equal((await open(db, A, page(2))).state, "over", "a self-set tier must not lift the limit");
  await request(db, "service_role", A, "UPDATE public.user_training_data SET subscription_tier = 'premium' WHERE user_id = $1", [A]);
  assert.deepEqual(await open(db, A, page(2)), { state: "open", used: 2, limit: null, renews: nextMonthStart() });
});


test("a new month starts from zero and the account's earlier months are deleted", async () => {
  const { db, A, B } = await project();
  await setLimit(db, 2);
  await open(db, A, page(1)); await open(db, A, page(2));
  assert.equal((await open(db, A, page(3))).state, "over");
  await db.query("UPDATE public.page_allowance SET month = (date_trunc('month', now() AT TIME ZONE 'utc') - interval '1 month')::date WHERE user_id = $1", [A]);
  assert.deepEqual(await open(db, A, page(3)), { state: "open", used: 1, limit: 2, renews: nextMonthStart() });
  const rows = (await db.query("SELECT month FROM public.page_allowance WHERE user_id = $1", [A])).rows;
  assert.equal(rows.length, 1);
});

test("deleting the account deletes its count", async () => {
  const { db, A, B } = await project();
  await open(db, A, page(1));
  await db.query("DELETE FROM auth.users WHERE id = $1", [A]);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM public.page_allowance WHERE user_id = $1", [A])).rows[0].n, 0);
});

test("the file runs twice without error and keeps the owner's numbers", async () => {
  const { db, A, B } = await project();
  await db.query("UPDATE public.allowance_settings SET account_limit = 7");
  await db.exec(ALLOWANCE);
  const s = (await db.query("SELECT account_limit, (SELECT count(*)::int FROM public.allowance_settings) AS n FROM public.allowance_settings")).rows[0];
  assert.deepEqual(s, { account_limit: 7, n: 1 });
  assert.equal((await open(db, A, page(1))).limit, 7, "the re-run left open_page working with the owner's number");
});

test("the file's own assertion rolls everything back when a table is left open to the API roles", async () => {
  const leaky = ALLOWANCE.replace(/^REVOKE ALL ON TABLE public\.allowance_settings, public\.page_allowance FROM PUBLIC, anon, authenticated;$/m, "");
  assert.notEqual(leaky, ALLOWANCE);
  const db = new PGlite();
  await db.exec(SUPABASE_SHAPE);
  await db.exec(SCHEMA);
  await assert.rejects(db.exec(leaky), /still readable or writable by anon or authenticated/);
  await db.exec("ROLLBACK");   // the failed run's transaction ends, as the SQL Editor ends it
  const left = (await db.query("SELECT count(*)::int AS n FROM pg_tables WHERE tablename IN ('page_allowance', 'allowance_settings')")).rows[0].n;
  assert.equal(left, 0, "nothing of a failed run survives");
});

test.always("PGlite is a devDependency of source/ at an exact version, and nothing that ships imports it", () => {
  const src = JSON.parse(read("source/package.json"));
  assert.match(src.devDependencies["@electric-sql/pglite"], /^\d+\.\d+\.\d+$/, "pinned to an exact version");
  assert.equal(src.dependencies?.["@electric-sql/pglite"], undefined);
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
