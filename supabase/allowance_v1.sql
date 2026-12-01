-- BJJGraph — v1.324.0: the monthly allowance of new pages, counted per ACCOUNT on the server
-- =====================================================================================
-- Apply in the Supabase SQL Editor (production), as the editor's default role `postgres`. NEW
-- objects only: no existing table, policy, function or row is changed. Nothing in the app calls
-- these functions while the allowance is switched off, so applying this file changes nothing a
-- player sees.
--
-- ONE TRANSACTION, IDEMPOTENT. A second run creates nothing twice and changes no setting the
-- owner has already chosen. The transaction ends in an ASSERTION and a PROBE that RAISE, and a
-- RAISE rolls the whole file back, so the project is left either complete or as it was.
--
-- WHAT IT HOLDS. public.page_allowance: one row per account per calendar month (UTC), holding
-- the places the account opened that month, each as a 32-bit key of its SITE path: the page
-- without its /Top, /Bottom, /Attacker or /Defender suffix, so a place's two sides and its hub
-- are one place, as the app counts them.
--
-- WHAT A PAGE IS (public.allowance_page_key). Exactly the shape of the site's article addresses,
-- decoded: /Positions, /Transitions or /Submissions, then one or two slugs of letters, digits,
-- apostrophes and hyphens, then optionally /Top, /Bottom, /Attacker or /Defender in that case,
-- at most 200 characters. Anything else is refused (22023): a trailing slash, an empty segment,
-- an encoded character, whitespace, a dot, a letter outside ASCII, a role in another case. The
-- key folds the slug's letter case, so case variants of one address are one place: a shape
-- cannot know a slug's canonical case, and no two places on the site differ only by case.
--
-- WHO WRITES. Row level security is ON with NO policy, and every table privilege (TRUNCATE
-- included) is revoked from the API roles, so no request reads or writes a row directly (the
-- digest tables' pattern, digest_v1.sql). The only writer is public.open_page(page), SECURITY
-- DEFINER, owned by `postgres`. It takes the account from the signed-in request (auth.uid()),
-- the month from the database's own clock read in UTC (public.allowance_month), and only a page
-- of the shape above. A caller can only ASK to open a page: it cannot set, lower or reset its
-- count. A session of an anonymous sign-in (claim is_anonymous) is refused like a signed-out one.
-- This is deliberately NOT the owner-writable pattern of user_training_data (schema.sql): under
-- those policies a reader could rewrite their own count (tests/allowance_sql.test.mjs keeps that
-- design as a control and shows it failing).
--
-- THE NUMBERS, in public.allowance_settings (one row; change them with an UPDATE in this editor,
-- no deploy):
--   account_limit    new places an account opens per month           (default 100, the owner's)
--   stored_ceiling   most places stored for one account in a month    (default 2000)
-- account_limit may not exceed stored_ceiling (a CHECK). An account with NO limit (below) stops
-- STORING at stored_ceiling and keeps opening every page, so no account's row grows without
-- bound; the ceiling is well above the number of places the site has.
--
-- NO LIMIT FOR ONE ACCOUNT: its user_training_data row has subscription_tier = 'premium'. That
-- column is kept by enforce_subscription_tier (schema.sql) unless the request is the service
-- role's, so a bare UPDATE in this editor silently changes NOTHING. Grant or withdraw it with
-- the function made for it, which only `postgres` (this editor) may run:
--   SELECT public.set_allowance_tier('<account uuid>', 'premium');   -- no limit
--   SELECT public.set_allowance_tier('<account uuid>', 'free');      -- back to account_limit
-- It answers the tier now stored and raises if it did not take. For an account with no
-- progress row yet it creates one with an EMPTY progress column, which the app reads exactly as
-- "no row"; on an existing row it changes the tier and nothing else. The places stay recorded,
-- so the count an account shows stays true if the grant ends.
--
-- MONTHS AND DELETION. An account's earlier months are deleted on its first open of a new month,
-- and public.allowance_cleanup() deletes every account's earlier months at once (for a monthly
-- schedule; only `postgres` and the service role may run it); deleting the account deletes its
-- rows (ON DELETE CASCADE).
--
-- THE ANSWER (jsonb): {"state": "open" | "counted" | "over", "used": n, "limit": n | null,
-- "renews": "YYYY-MM-DD"}. "open" = a new place, now counted; "counted" = opened already this
-- month, free; "over" = a new place past the limit, nothing written. A refusal is an error, never
-- an answer: not signed in (42501), not a counted page (22023).
--
-- Proved before it ships by tests/allowance_sql.test.mjs, which loads schema.sql and this file
-- into a throwaway PostgreSQL (PGlite) with Supabase's roles, default grants and auth.uid().
-- Two requests at the limit at once are held apart by open_page's FOR UPDATE; PGlite has one
-- connection, so that is proved by tests/artifacts/_allowance_race_probe.sh on a local
-- PostgreSQL 17, NOT pinned in CI (the unit test pins only that the line is there).
-- =====================================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.allowance_settings (
  id              boolean     PRIMARY KEY DEFAULT true CHECK (id),   -- exactly one row
  account_limit   integer     NOT NULL DEFAULT 100 CHECK (account_limit >= 0),
  stored_ceiling  integer     NOT NULL DEFAULT 2000 CHECK (stored_ceiling BETWEEN 1 AND 10000),
  CONSTRAINT allowance_limit_within_ceiling CHECK (account_limit <= stored_ceiling)
);
INSERT INTO public.allowance_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.page_allowance (
  user_id uuid      NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  month   date      NOT NULL,                      -- the first day of the month, UTC
  pages   integer[] NOT NULL DEFAULT '{}',         -- allowance_page_key of each place opened
  PRIMARY KEY (user_id, month)
);

ALTER TABLE public.allowance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_allowance ENABLE ROW LEVEL SECURITY;
-- No CREATE POLICY, on purpose. Supabase's default privileges give the API roles everything on a
-- new table (schema.sql, "Grants"), so take it back explicitly: a direct request is then REFUSED,
-- not silently filtered to nothing.
REVOKE ALL ON TABLE public.allowance_settings, public.page_allowance FROM PUBLIC, anon, authenticated;

-- The calendar month of an instant, in UTC: the ONLY place a month is computed. Taking the instant
-- as an argument and reading it in UTC means no session time zone can move a month's edge.
CREATE OR REPLACE FUNCTION public.allowance_month(at timestamptz)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT (date_trunc('month', at AT TIME ZONE 'utc'))::date
$$;

-- The key of a page, or NULL when it is not exactly the shape of an article address (header).
CREATE OR REPLACE FUNCTION public.allowance_page_key(page text)
RETURNS integer LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  site text;
BEGIN
  IF page IS NULL OR length(page) > 200 THEN
    RETURN NULL;
  END IF;
  IF page !~ '^/(Positions|Transitions|Submissions)(/[A-Za-z0-9''-]{1,120}){1,2}(/(Top|Bottom|Attacker|Defender))?$' THEN
    RETURN NULL;
  END IF;
  IF page ~* '/(top|bottom|attacker|defender)$' AND page !~ '/(Top|Bottom|Attacker|Defender)$' THEN
    RETURN NULL;   -- a role in another case: refused, never a second place
  END IF;
  site := regexp_replace(page, '/(Top|Bottom|Attacker|Defender)$', '');
  IF site !~ '^/(Positions|Transitions|Submissions)/' THEN
    RETURN NULL;   -- a role and no place
  END IF;
  RETURN hashtext(lower(site));
END
$$;

-- The account's limit this month: NULL = no limit. Internal: no API role may call it.
CREATE OR REPLACE FUNCTION public.allowance_limit(account uuid)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cfg public.allowance_settings;
BEGIN
  SELECT * INTO cfg FROM public.allowance_settings WHERE id;
  IF NOT FOUND THEN
    RETURN NULL;   -- no settings row: nothing is walled (fail open)
  END IF;
  IF EXISTS (SELECT 1 FROM public.user_training_data t
              WHERE t.user_id = account AND t.subscription_tier = 'premium') THEN
    RETURN NULL;
  END IF;
  RETURN cfg.account_limit;
END
$$;

-- An anonymous sign-in carries is_anonymous = true in its claims; it is not an account here.
CREATE OR REPLACE FUNCTION public.allowance_account()
RETURNS uuid LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
BEGIN
  IF coalesce((claims ->> 'is_anonymous')::boolean, false) THEN
    RETURN NULL;
  END IF;
  RETURN auth.uid();
END
$$;

CREATE OR REPLACE FUNCTION public.open_page(page text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account    uuid := public.allowance_account();
  this_month date := public.allowance_month(now());
  renews     text;
  site_key   integer;
  opened     integer[];
  lim        integer;
  ceiling    integer;
BEGIN
  IF account IS NULL THEN
    RAISE EXCEPTION 'open_page: sign in first' USING ERRCODE = '42501';
  END IF;
  site_key := public.allowance_page_key(page);
  IF site_key IS NULL THEN
    RAISE EXCEPTION 'open_page: not a counted page' USING ERRCODE = '22023';
  END IF;
  renews := to_char(this_month + interval '1 month', 'YYYY-MM-DD');
  lim := public.allowance_limit(account);
  ceiling := coalesce((SELECT s.stored_ceiling FROM public.allowance_settings s WHERE s.id), 2000);

  DELETE FROM public.page_allowance WHERE user_id = account AND month < this_month;
  INSERT INTO public.page_allowance (user_id, month) VALUES (account, this_month)
    ON CONFLICT (user_id, month) DO NOTHING;
  -- FOR UPDATE: two tabs opening two pages at once are counted one after the other.
  SELECT pages INTO opened FROM public.page_allowance
   WHERE user_id = account AND month = this_month FOR UPDATE;

  IF site_key = ANY (opened) THEN
    RETURN jsonb_build_object('state', 'counted', 'used', cardinality(opened), 'limit', lim, 'renews', renews);
  END IF;
  IF lim IS NOT NULL AND cardinality(opened) >= lim THEN
    RETURN jsonb_build_object('state', 'over', 'used', cardinality(opened), 'limit', lim, 'renews', renews);
  END IF;
  IF cardinality(opened) >= ceiling THEN
    -- no limit, and the row is full: the page opens, and nothing more is stored
    RETURN jsonb_build_object('state', 'open', 'used', cardinality(opened), 'limit', lim, 'renews', renews);
  END IF;
  UPDATE public.page_allowance SET pages = array_append(pages, site_key)
   WHERE user_id = account AND month = this_month;
  RETURN jsonb_build_object('state', 'open', 'used', cardinality(opened) + 1, 'limit', lim, 'renews', renews);
END
$$;

-- The same numbers, read only, for the quiet count ("12 of 100 this month"). Writes nothing.
CREATE OR REPLACE FUNCTION public.allowance_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account    uuid := public.allowance_account();
  this_month date := public.allowance_month(now());
  used       integer;
BEGIN
  IF account IS NULL THEN
    RAISE EXCEPTION 'allowance_status: sign in first' USING ERRCODE = '42501';
  END IF;
  SELECT cardinality(a.pages) INTO used FROM public.page_allowance a
   WHERE a.user_id = account AND a.month = this_month;
  RETURN jsonb_build_object('used', coalesce(used, 0), 'limit', public.allowance_limit(account),
                            'renews', to_char(this_month + interval '1 month', 'YYYY-MM-DD'));
END
$$;

-- The owner's grant (header): sets subscription_tier for one account as the service role would,
-- for this one statement, then puts the request's claims back as they were.
CREATE OR REPLACE FUNCTION public.set_allowance_tier(account uuid, tier text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  prior_claims text := current_setting('request.jwt.claims', true);
  prior_role   text := current_setting('request.jwt.claim.role', true);
  stored       text;
BEGIN
  IF tier IS NULL OR tier NOT IN ('free', 'premium') THEN
    RAISE EXCEPTION 'set_allowance_tier: the tier is free or premium' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = account) THEN
    RAISE EXCEPTION 'set_allowance_tier: no such account' USING ERRCODE = '23503';
  END IF;
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  PERFORM set_config('request.jwt.claim.role', 'service_role', true);
  INSERT INTO public.user_training_data (user_id, subscription_tier, neural) VALUES (account, tier, NULL)
    ON CONFLICT (user_id) DO UPDATE SET subscription_tier = EXCLUDED.subscription_tier;
  PERFORM set_config('request.jwt.claims', coalesce(prior_claims, ''), true);
  PERFORM set_config('request.jwt.claim.role', coalesce(prior_role, ''), true);
  SELECT t.subscription_tier INTO stored FROM public.user_training_data t WHERE t.user_id = account;
  IF stored IS DISTINCT FROM tier THEN
    RAISE EXCEPTION 'set_allowance_tier: the tier did not take (it is %)', stored;
  END IF;
  RETURN stored;
END
$$;

-- Every account's earlier months, deleted at once: for a monthly schedule. Answers how many rows went.
CREATE OR REPLACE FUNCTION public.allowance_cleanup()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  gone integer;
BEGIN
  DELETE FROM public.page_allowance WHERE month < public.allowance_month(now());
  GET DIAGNOSTICS gone = ROW_COUNT;
  RETURN gone;
END
$$;

-- hygiene_v1.253.1.sql took EXECUTE on SECURITY DEFINER functions away from the API roles. Two are
-- a DELIBERATE exception, for signed-in readers only; Supabase grants EXECUTE on a new function to
-- anon and authenticated by default, so everything is taken back first. CREATE OR REPLACE keeps
-- these grants.
REVOKE EXECUTE ON FUNCTION public.allowance_month(timestamptz), public.allowance_page_key(text),
  public.allowance_limit(uuid), public.allowance_account(), public.open_page(text),
  public.allowance_status(), public.set_allowance_tier(uuid, text), public.allowance_cleanup()
  FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_allowance_tier(uuid, text) FROM service_role;
GRANT EXECUTE ON FUNCTION public.open_page(text), public.allowance_status() TO authenticated;

DO $assert$
DECLARE
  tbl       regclass;
  fn        regprocedure;
  api       text;
  privs     text := 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
                    || CASE WHEN current_setting('server_version_num')::int >= 170000 THEN ', MAINTAIN' ELSE '' END;
  definers  regprocedure[] := ARRAY['public.allowance_limit(uuid)', 'public.open_page(text)',
                    'public.allowance_status()', 'public.set_allowance_tier(uuid,text)',
                    'public.allowance_cleanup()']::regprocedure[];
  helpers   regprocedure[] := ARRAY['public.allowance_month(timestamptz)', 'public.allowance_page_key(text)',
                    'public.allowance_account()']::regprocedure[];
BEGIN
  -- the tables: closed, of the shape the functions expect
  FOREACH tbl IN ARRAY ARRAY['public.allowance_settings'::regclass, 'public.page_allowance'::regclass] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = tbl) THEN
      RAISE EXCEPTION 'allowance: % has row level security off', tbl;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = tbl) THEN
      RAISE EXCEPTION 'allowance: % carries a policy; it must carry none', tbl;
    END IF;
    FOREACH api IN ARRAY ARRAY['anon', 'authenticated'] LOOP
      IF has_table_privilege(api, tbl, privs) THEN
        RAISE EXCEPTION 'allowance: % still holds a privilege on % (of %)', api, tbl, privs;
      END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_class c, aclexplode(c.relacl) a WHERE c.oid = tbl AND a.grantee = 0) THEN
      RAISE EXCEPTION 'allowance: PUBLIC holds a privilege on %', tbl;
    END IF;
  END LOOP;
  IF (SELECT string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' ORDER BY attnum)
        FROM pg_attribute WHERE attrelid = 'public.page_allowance'::regclass AND attnum > 0 AND NOT attisdropped)
     <> 'user_id:uuid,month:date,pages:integer[]' THEN
    RAISE EXCEPTION 'allowance: public.page_allowance exists with another shape';
  END IF;
  IF (SELECT string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' ORDER BY attnum)
        FROM pg_attribute WHERE attrelid = 'public.allowance_settings'::regclass AND attnum > 0 AND NOT attisdropped)
     <> 'id:boolean,account_limit:integer,stored_ceiling:integer' THEN
    RAISE EXCEPTION 'allowance: public.allowance_settings exists with another shape';
  END IF;
  IF (SELECT count(*) FROM public.allowance_settings) <> 1 THEN
    RAISE EXCEPTION 'allowance: allowance_settings must hold exactly one row';
  END IF;

  -- every function: its search_path pinned; the privileged ones SECURITY DEFINER, the helpers not
  FOREACH fn IN ARRAY definers || helpers LOOP
    IF NOT (SELECT coalesce(proconfig, '{}') @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = fn) THEN
      RAISE EXCEPTION 'allowance: % has no pinned empty search_path', fn;
    END IF;
    IF (SELECT prosecdef FROM pg_proc WHERE oid = fn) IS DISTINCT FROM (fn = ANY (definers)) THEN
      RAISE EXCEPTION 'allowance: % is % SECURITY DEFINER', fn,
        CASE WHEN fn = ANY (definers) THEN 'not' ELSE 'wrongly' END;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = fn AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'allowance: % is executable by PUBLIC or anon', fn;
    END IF;
    IF has_function_privilege('authenticated', fn, 'EXECUTE')
       <> (fn IN ('public.open_page(text)'::regprocedure, 'public.allowance_status()'::regprocedure)) THEN
      RAISE EXCEPTION 'allowance: authenticated has the wrong EXECUTE on %', fn;
    END IF;
  END LOOP;
  IF has_function_privilege('service_role', 'public.set_allowance_tier(uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('postgres', 'public.set_allowance_tier(uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.allowance_cleanup()', 'EXECUTE') THEN
    RAISE EXCEPTION 'allowance: set_allowance_tier must be postgres''s alone; allowance_cleanup the service role''s too';
  END IF;
  RAISE NOTICE 'allowance assertion passed: 2 tables closed and shaped, % functions pinned, grants as designed',
    cardinality(definers) + cardinality(helpers);
END
$assert$;

-- THE PROBE: what a browser can send, tried here as the API roles. Each attempt must be refused,
-- and refused for the right reason; the probe writes nothing that survives (it raises its own code
-- to roll itself back).
DO $probe$
BEGIN
  BEGIN
    SET LOCAL ROLE anon;
    BEGIN
      PERFORM public.open_page('/Positions/Mount');
      RAISE EXCEPTION 'allowance probe: anon could call open_page';
    EXCEPTION WHEN insufficient_privilege THEN
      IF SQLERRM NOT LIKE 'permission denied%' THEN
        RAISE EXCEPTION 'allowance probe: anon reached open_page (%), the grant must refuse it first', SQLERRM;
      END IF;
    END;
    RESET ROLE;
    SET LOCAL ROLE authenticated;
    BEGIN
      PERFORM 1 FROM public.page_allowance;
      RAISE EXCEPTION 'allowance probe: authenticated could read page_allowance';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      UPDATE public.allowance_settings SET account_limit = account_limit;
      RAISE EXCEPTION 'allowance probe: authenticated could change allowance_settings';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.set_allowance_tier(gen_random_uuid(), 'premium');
      RAISE EXCEPTION 'allowance probe: authenticated could call set_allowance_tier';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.open_page('/Positions/Mount');   -- no signed-in account in this session
      RAISE EXCEPTION 'allowance probe: open_page answered without a signed-in account';
    EXCEPTION WHEN insufficient_privilege THEN
      IF SQLERRM NOT LIKE '%sign in first%' THEN RAISE; END IF;
    END;
    RESET ROLE;
    RAISE EXCEPTION 'probe passed' USING ERRCODE = 'ALW00';
  EXCEPTION WHEN SQLSTATE 'ALW00' THEN
    RAISE NOTICE 'allowance probe passed: anon refused by the grant, the tables refused, the grant function refused, open_page needs an account';
  END;
END
$probe$;

COMMIT;
