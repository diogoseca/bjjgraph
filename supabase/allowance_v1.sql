-- BJJGraph — v1.311.0: the monthly allowance of new pages, counted per ACCOUNT on the server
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
-- the pages the account opened that month, each as a 32-bit hash of its SITE path: the page
-- without its /Top, /Bottom, /Attacker or /Defender suffix, so a place's two sides and its hub
-- are one page, as the app counts them (neural/src/meter.src.js, ngMeterSite). A row with every
-- page of the site in it is a few kilobytes.
--
-- WHO WRITES. Row level security is ON with NO policy, and every table privilege is revoked from
-- the API roles, so no request reads or writes a row directly (the digest tables' pattern,
-- digest_v1.sql). The only writer is public.open_page(page), SECURITY DEFINER, owned by
-- `postgres`. It takes the account from the signed-in request (auth.uid()), the month from the
-- server's clock, and accepts only a Positions, Transitions or Submissions page. A caller can
-- only ASK to open a page: it cannot set, lower or reset its count, and asking about a page it
-- did not open spends only its own allowance. This is deliberately NOT the owner-writable
-- pattern of user_training_data (schema.sql): under those policies a reader could rewrite their
-- own count (tests/allowance_sql.test.mjs keeps that design as a mutant and watches it fail).
--
-- THE NUMBER is the owner's, in public.allowance_settings (one row; change it with an UPDATE in
-- this editor, no deploy):
--   account_limit    new pages an account opens per month                (default 100)
-- Every account follows the same rule, whenever it was created. An account opens every page,
-- with no limit, while its user_training_data row has subscription_tier = 'premium', a column
-- only the service role can set (enforce_subscription_tier, schema.sql); so a grant to one
-- account, for whatever reason the owner gives it, is that one row. Its pages are still
-- recorded, so the count it shows stays true if the grant ends.
--
-- MONTHS AND DELETION. An account's earlier months are deleted on its first open of a new month;
-- deleting the account deletes its rows (ON DELETE CASCADE). Rows of an account that never comes
-- back stay until it does or until the account is deleted.
--
-- THE ANSWER (jsonb): {"state": "open" | "counted" | "over", "used": n, "limit": n | null,
-- "renews": "YYYY-MM-DD"}. "open" = a new page, now counted; "counted" = opened already this
-- month, free; "over" = a new page past the limit, nothing written. A refusal is an error, never
-- an answer: not signed in (42501), not a counted page (22023).
--
-- Proved before it ships by tests/allowance_sql.test.mjs, which loads schema.sql and this file
-- into a throwaway PostgreSQL (PGlite) with Supabase's roles, default grants and auth.uid().
-- =====================================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.allowance_settings (
  id              boolean     PRIMARY KEY DEFAULT true CHECK (id),   -- exactly one row
  account_limit   integer     NOT NULL DEFAULT 100 CHECK (account_limit >= 0)
);
INSERT INTO public.allowance_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.page_allowance (
  user_id uuid      NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  month   date      NOT NULL,                      -- the first day of the month, UTC
  pages   integer[] NOT NULL DEFAULT '{}',         -- hashtext(site path) of each page opened
  PRIMARY KEY (user_id, month)
);

ALTER TABLE public.allowance_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.page_allowance ENABLE ROW LEVEL SECURITY;
-- No CREATE POLICY, on purpose. Supabase's default privileges give the API roles everything on a
-- new table (schema.sql, "Grants"), so take it back explicitly: a direct request is then REFUSED,
-- not silently filtered to nothing.
REVOKE ALL ON TABLE public.allowance_settings, public.page_allowance FROM PUBLIC, anon, authenticated;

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

CREATE OR REPLACE FUNCTION public.open_page(page text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account    uuid := auth.uid();
  this_month date := (date_trunc('month', now() AT TIME ZONE 'utc'))::date;
  renews     text;
  site_key   integer;
  opened     integer[];
  lim        integer;
BEGIN
  IF account IS NULL THEN
    RAISE EXCEPTION 'open_page: sign in first' USING ERRCODE = '42501';
  END IF;
  -- (a regular expression bound stops at 255 in PostgreSQL, so the length is checked on its own)
  IF page IS NULL OR length(page) > 300 OR page !~ '^/(Positions|Transitions|Submissions)/[^?#]+$' THEN
    RAISE EXCEPTION 'open_page: not a counted page' USING ERRCODE = '22023';
  END IF;
  site_key := hashtext(regexp_replace(page, '/(Top|Bottom|Attacker|Defender)$', '', 'i'));
  renews := to_char(this_month + interval '1 month', 'YYYY-MM-DD');
  lim := public.allowance_limit(account);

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
  UPDATE public.page_allowance SET pages = array_append(pages, site_key)
   WHERE user_id = account AND month = this_month;
  RETURN jsonb_build_object('state', 'open', 'used', cardinality(opened) + 1, 'limit', lim, 'renews', renews);
END
$$;

-- The same numbers, read only, for the quiet count ("12 of 100 this month"). Writes nothing.
CREATE OR REPLACE FUNCTION public.allowance_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  account    uuid := auth.uid();
  this_month date := (date_trunc('month', now() AT TIME ZONE 'utc'))::date;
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

-- hygiene_v1.253.1.sql took EXECUTE on SECURITY DEFINER functions away from the API roles. These
-- two are a DELIBERATE exception, for signed-in readers only; Supabase grants EXECUTE on a new
-- function to anon by default, so it is taken back first. CREATE OR REPLACE keeps these grants.
REVOKE EXECUTE ON FUNCTION public.allowance_limit(uuid), public.open_page(text), public.allowance_status()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_page(text), public.allowance_status() TO authenticated;

DO $assert$
DECLARE
  tbl regclass;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['public.allowance_settings'::regclass, 'public.page_allowance'::regclass] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = tbl) THEN
      RAISE EXCEPTION 'allowance: % has row level security off', tbl;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = tbl) THEN
      RAISE EXCEPTION 'allowance: % carries a policy; it must carry none', tbl;
    END IF;
    IF has_table_privilege('anon', tbl, 'SELECT, INSERT, UPDATE, DELETE')
       OR has_table_privilege('authenticated', tbl, 'SELECT, INSERT, UPDATE, DELETE') THEN
      RAISE EXCEPTION 'allowance: % is still readable or writable by anon or authenticated', tbl;
    END IF;
  END LOOP;
  IF (SELECT count(*) FROM public.allowance_settings) <> 1 THEN
    RAISE EXCEPTION 'allowance: allowance_settings must hold exactly one row';
  END IF;
  IF has_function_privilege('anon', 'public.open_page(text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.allowance_status()', 'EXECUTE')
     OR has_function_privilege('anon', 'public.allowance_limit(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.allowance_limit(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'allowance: a function is executable by a role that must not call it';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.open_page(text)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.allowance_status()', 'EXECUTE') THEN
    RAISE EXCEPTION 'allowance: signed-in readers cannot call open_page or allowance_status';
  END IF;
  RAISE NOTICE 'allowance assertion passed: 2 tables closed, 1 settings row, grants as designed';
END
$assert$;

-- THE PROBE: what a browser can send, tried here as the API roles. Each attempt must be refused;
-- the probe writes nothing that survives (it raises its own code to roll itself back).
DO $probe$
BEGIN
  BEGIN
    SET LOCAL ROLE anon;
    BEGIN
      PERFORM public.open_page('/Positions/Mount');
      RAISE EXCEPTION 'allowance probe: anon could call open_page';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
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
      PERFORM public.open_page('/Positions/Mount');   -- no signed-in account in this session
      RAISE EXCEPTION 'allowance probe: open_page answered without a signed-in account';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RESET ROLE;
    RAISE EXCEPTION 'probe passed' USING ERRCODE = 'ALW00';
  EXCEPTION WHEN SQLSTATE 'ALW00' THEN
    RAISE NOTICE 'allowance probe passed: anon refused, the tables refused, open_page needs an account';
  END;
END
$probe$;

COMMIT;
