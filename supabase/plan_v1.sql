-- BJJGraph — v1.408.0: a plan state on the account, set by a signed webhook (switched off)
-- =====================================================================================
-- Apply in the Supabase SQL Editor (production), as the editor's default role `postgres`. NEW
-- objects only: no existing table, policy, function or row is changed, and nothing reads these
-- tables while the plan is switched off (the Pages variable PLAN_ON is not "on"), so applying this
-- file changes nothing a player sees. It does not depend on allowance_v1.sql; the later step that
-- lets the allowance read a grant (public.plan_open_until) is a separate change to that file.
--
-- ONE TRANSACTION, IDEMPOTENT. A second run creates nothing twice and changes no setting already
-- chosen. The transaction ends in an ASSERTION and a PROBE that RAISE, and a RAISE rolls the whole
-- file back, so the project is left either complete or as it was.
--
-- WHAT IT HOLDS (no name, no address, no card: the provider keeps those).
--   plan_events         the ledger: one row per provider event, keyed (env, event_id). An event is
--                       applied at most once; a repeat answers "seen".
--   plan_subscriptions  one row per provider subscription: whose it is, its status and dates.
--   allowance_grants    what opens pages: (account, until, reason 'plan' | 'early', ref, env). A plan
--                       grant's ref is its subscription; the early grant's ref is 'early'.
--   plan_testers        the accounts a SANDBOX plan counts for (below).
--   plan_settings       one row: the days below (change them with an UPDATE in this editor). A grant's
--                       end is computed when an event is applied, so a changed day count reaches each
--                       subscription at ITS next event; the grants already written keep their dates.
--
-- THE ONE WRITER. public.apply_plan_event(env, account, event), SECURITY DEFINER, executable by the service
-- role ONLY (the webhook Function and the Settings Function call it; a browser never can). It writes
-- the ledger, the subscription and the grant in ONE transaction. The rules, in its body:
--   · more than once: the ledger's key; a repeat changes nothing and answers "seen".
--   · out of order: a subscription event that occurred BEFORE the last one applied changes nothing
--     ("stale"). Ordering is by the event's occurred_at, as the provider recommends. One thing is
--     not a matter of order: custom data never changes, so a stale event that proves an account binds
--     a subscription stored with none ("bound"), and its grant is written from the ROW, never from
--     the stale event's data.
--   · active / trialing: open until the billing period's end + grace_days.
--   · past_due: open until the FIRST failure + past_due_days. Never the period's end: at a renewal it
--     may already be a year ahead. The first failure is the occurred_at of the event that first
--     reported past_due (kept while the subscription stays past_due).
--   · a scheduled cancellation: access unchanged; plan_status says "cancelled".
--   · canceled, paused, or a status this file does not know: closed at the event's time.
--   · an APPROVED, FULL refund, chargeback or chargeback warning (adjustment.*): closed at the
--     refund's time, and it wins over every subscription event after it. A PARTIAL one changes
--     nothing. Adjustments carry no account, so the subscription is found by its id; a refund that
--     arrives before its subscription is kept on a row of its own and applies when the subscription
--     does. The answer then names the subscription to CANCEL through the provider's API (a refund
--     need not end the subscription by itself, and the webhook Function does it); it keeps naming
--     it on every repeat until a "canceled" status is stored, so a failed cancel is retried.
--   · WHOSE PLAN IT IS is never read from the event. The event's custom data is written by the buyer's
--     browser, so the Function passes the account as its own argument, and only after checking the
--     proof that custom data carries: a keyed hash of the environment and the account, which only
--     that account's own signed-in session can obtain. Without a valid proof the event is recorded,
--     the subscription is stored with no account and nothing opens ("unbound"). An account is bound
--     once, by whichever event first proves it: no event can move a plan to another one. An account
--     that does not exist binds nothing.
--   · the environment: a row made by one environment is never changed by the other.
-- The dates end a plan by themselves: a lost "cancelled" event cannot leave anyone open for ever.
--
-- CANCELS STILL OWED. A refunded subscription is owed a cancel until a "canceled" status is stored.
-- public.plan_pending_cancels(env, account, n) names up to n of them in the order of their refunds
-- (service role only): every Settings call retries the caller's own, oldest first, and every webhook
-- delivery retries a few of its environment's after its own work. The environment's list starts at a
-- place that moves one step with each event the ledger records, and wraps, so cancels the provider
-- refuses for good cannot keep the few places for ever: with nothing else writing the ledger, each
-- owed cancel is tried within (owed - few + 1) deliveries. No state is kept for it.
-- The weekly check reads only their number: SELECT public.plan_cancels_pending_count();
--
-- A SANDBOX PLAN COUNTS ONLY FOR A TESTER. The preview and the live site share this database, and
-- anyone can pay on the preview with the provider's test card. A grant of env 'sandbox' therefore
-- opens pages only for an account listed in plan_testers. The rule is in ONE function,
-- public.plan_grant_counts, read by plan_status and plan_open_until; the ledger still records the
-- truth, so listing or removing a tester takes effect at once. Add one in this editor:
--   INSERT INTO public.plan_testers (account) VALUES ('<account uuid>');
--
-- WHAT A PLAYER MAY ASK. public.plan_status(), signed in only (an anonymous sign-in is refused),
-- about ITS OWN account: {"state": free | paid | late | cancelled | refunded | ended | early,
-- "until", "renews", "refund_until", "running"}. paid = open; late = open while a payment is retried;
-- cancelled = open until its end, not renewing; refunded / ended = was open, is not; early = open by
-- the early grant. "until" is when access ends; "renews" the next charge (paid only);
-- "refund_until" the end of the refund days counted from the current period's start, shown only
-- while it runs and only once refund_days is set (it starts unset: no date is shown). "running" is how
-- many of the account's subscriptions the provider is still running (active, trialing or past_due, not
-- refunded): more than one is a double purchase, and the app says so rather than acting on one.
--
-- THE OWNER'S LINE: SELECT public.grant_early('<the end, a timestamp>'); — an 'early' grant until
-- that instant for every account with an address that exists when it runs. Only `postgres` may run
-- it; running it again sets the new date. It answers the number of accounts it wrote.
--
-- set_allowance_tier (allowance_v1.sql) stays the owner's manual override; nothing here touches it.
--
-- DELETING AN ACCOUNT. Its subscriptions, grants and tester row go with it (ON DELETE CASCADE); the
-- ledger holds no account and stays. Cancel its running subscription in the provider's dashboard
-- FIRST, or the deleted account keeps paying:
--   SELECT subscription_id, env, status FROM public.plan_subscriptions
--    WHERE account = '<account uuid>' AND status IS DISTINCT FROM 'canceled';
--
-- Proved before it ships by tests/plan_sql.test.mjs (this file in a throwaway PostgreSQL with
-- Supabase's roles and default grants) and tests/plan_functions.test.mjs (the three Functions
-- driving this file through a fake Supabase and a fake provider, with a signature computed there).
-- =====================================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.plan_settings (
  id             boolean PRIMARY KEY DEFAULT true CHECK (id),            -- exactly one row
  grace_days     integer NOT NULL DEFAULT 3 CHECK (grace_days BETWEEN 0 AND 30),
  past_due_days  integer NOT NULL DEFAULT 30 CHECK (past_due_days BETWEEN 0 AND 90),
  refund_days    integer CHECK (refund_days BETWEEN 1 AND 365)          -- NULL: no refund date shown
);
INSERT INTO public.plan_settings (id) VALUES (true) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.plan_events (
  env              text        NOT NULL CHECK (env IN ('sandbox', 'live')),
  event_id         text        NOT NULL CHECK (event_id ~ '^[A-Za-z0-9_:.+-]{1,120}$'),
  type             text        NOT NULL CHECK (type ~ '^[a-z_]{1,40}\.[a-z_.]{1,60}$'),
  occurred_at      timestamptz NOT NULL,
  subscription_id  text        CHECK (subscription_id ~ '^[A-Za-z0-9_]{1,64}$'),
  outcome          text        NOT NULL,                                  -- its list: below
  received_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (env, event_id)
);

-- The ledger's outcomes are stated again on every run, inside this transaction: IF NOT EXISTS keeps an earlier
-- head's table, and with it an older list that would refuse what the writer stores now. The assertion below compares
-- this list with the outcomes the writer can store. An earlier head called "unbound" "no_account".
ALTER TABLE public.plan_events DROP CONSTRAINT IF EXISTS plan_events_outcome_check;
UPDATE public.plan_events SET outcome = 'unbound' WHERE outcome = 'no_account';
ALTER TABLE public.plan_events ADD CONSTRAINT plan_events_outcome_check CHECK (outcome IN ('pending', 'applied',
  'stale', 'bound', 'unbound', 'env_mismatch', 'refunded', 'recorded', 'ignored'));

CREATE TABLE IF NOT EXISTS public.plan_subscriptions (
  subscription_id  text        PRIMARY KEY CHECK (subscription_id ~ '^[A-Za-z0-9_]{1,64}$'),
  env              text        NOT NULL CHECK (env IN ('sandbox', 'live')),
  account          uuid        REFERENCES auth.users (id) ON DELETE CASCADE,  -- NULL until known
  customer_id      text        CHECK (customer_id ~ '^[A-Za-z0-9_]{1,64}$'),
  status           text        CHECK (status ~ '^[a-z_]{1,30}$'),             -- NULL: refund seen first
  period_start     timestamptz,
  ends_at          timestamptz,
  cancel_at        timestamptz,
  past_due_since   timestamptz,
  closed_at        timestamptz,
  refunded_at      timestamptz,
  applied_at       timestamptz                                                -- last event applied
);
CREATE INDEX IF NOT EXISTS plan_subscriptions_account ON public.plan_subscriptions (account);

CREATE TABLE IF NOT EXISTS public.allowance_grants (
  account  uuid        NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  until    timestamptz NOT NULL,
  reason   text        NOT NULL CHECK (reason IN ('plan', 'early')),
  ref      text        NOT NULL CHECK (ref ~ '^[A-Za-z0-9_]{1,64}$'),
  env      text        NOT NULL CHECK (env IN ('sandbox', 'live')),
  PRIMARY KEY (account, reason, ref)
);

CREATE TABLE IF NOT EXISTS public.plan_testers (
  account  uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE
);

ALTER TABLE public.plan_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.allowance_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_testers ENABLE ROW LEVEL SECURITY;
-- No CREATE POLICY, on purpose, and no table privilege for ANY API role, the service role included:
-- Supabase's default privileges give them everything on a new table (schema.sql, "Grants"), so it
-- is taken back here. Every read and write goes through the functions below.
REVOKE ALL ON TABLE public.plan_settings, public.plan_events, public.plan_subscriptions,
  public.allowance_grants, public.plan_testers FROM PUBLIC, anon, authenticated, service_role;

-- Does a grant of this environment count for this account? THE ONE PLACE the tester rule lives.
CREATE OR REPLACE FUNCTION public.plan_grant_counts(g_env text, g_account uuid)
RETURNS boolean LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT g_env = 'live' OR EXISTS (SELECT 1 FROM public.plan_testers t WHERE t.account = g_account)
$$;

-- Until when the account's counting grants open pages (NULL: none). For the allowance's later step.
CREATE OR REPLACE FUNCTION public.plan_open_until(p_account uuid)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT max(g.until) FROM public.allowance_grants g
   WHERE g.account = p_account AND public.plan_grant_counts(g.env, g.account)
$$;

-- The end of a subscription's access, from its row alone (header: the rules).
CREATE OR REPLACE FUNCTION public.plan_until(s public.plan_subscriptions, cfg public.plan_settings)
RETURNS timestamptz LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT CASE
    WHEN s.refunded_at IS NOT NULL THEN s.refunded_at
    WHEN s.status IN ('active', 'trialing') AND s.ends_at IS NOT NULL
      THEN s.ends_at + make_interval(days => cfg.grace_days)
    WHEN s.status = 'past_due' AND s.past_due_since IS NOT NULL
      THEN s.past_due_since + make_interval(days => cfg.past_due_days)
    ELSE coalesce(s.closed_at, s.applied_at)
  END
$$;

-- The subscription to cancel through the API, or NULL: refunded and not yet stored as canceled.
CREATE OR REPLACE FUNCTION public.plan_cancel_pending(p_subscription text, p_env text)
RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT s.subscription_id FROM public.plan_subscriptions s
   WHERE s.subscription_id = p_subscription AND s.env = p_env
     AND s.refunded_at IS NOT NULL AND s.status IS DISTINCT FROM 'canceled'
$$;

-- p_account: the account the CALLING FUNCTION proved (header: whose plan it is), or NULL. Nothing in
-- p_event is ever read as an account. An earlier form took the account from the event: it must not
-- stay callable beside this one (the assertion below refuses any other overload of a function here).
DROP FUNCTION IF EXISTS public.apply_plan_event(text, jsonb);
CREATE OR REPLACE FUNCTION public.apply_plan_event(p_env text, p_account uuid, p_event jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  cfg       public.plan_settings;
  ev_id     text := p_event ->> 'event_id';
  ev_type   text := p_event ->> 'event_type';
  d         jsonb := p_event -> 'data';
  ev_at     timestamptz;
  sub_id    text;
  sub       public.plan_subscriptions;
  acct      uuid;
  new_status text;
  result    text;
  n         integer;
BEGIN
  IF p_env IS NULL OR p_env NOT IN ('sandbox', 'live') THEN
    RAISE EXCEPTION 'apply_plan_event: env is sandbox or live' USING ERRCODE = '22023';
  END IF;
  IF ev_id IS NULL OR ev_type IS NULL OR jsonb_typeof(d) IS DISTINCT FROM 'object'
     OR (p_event ->> 'occurred_at') IS NULL THEN
    RAISE EXCEPTION 'apply_plan_event: not an event' USING ERRCODE = '22023';
  END IF;
  ev_at := (p_event ->> 'occurred_at')::timestamptz;
  SELECT * INTO cfg FROM public.plan_settings WHERE id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'apply_plan_event: plan_settings has no row';
  END IF;
  sub_id := CASE WHEN ev_type LIKE 'subscription.%' THEN d ->> 'id'
                 WHEN ev_type LIKE 'adjustment.%' THEN d ->> 'subscription_id' END;
  IF ev_type LIKE 'subscription.%' AND sub_id IS NULL THEN
    RAISE EXCEPTION 'apply_plan_event: a subscription event without an id' USING ERRCODE = '22023';
  END IF;

  -- the ledger first: a repeat stops here, and still names a cancel that has not happened yet
  INSERT INTO public.plan_events (env, event_id, type, occurred_at, subscription_id, outcome)
  VALUES (p_env, ev_id, ev_type, ev_at, sub_id, 'pending')
  ON CONFLICT (env, event_id) DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN
    RETURN jsonb_build_object('outcome', 'seen', 'cancel', public.plan_cancel_pending(sub_id, p_env));
  END IF;

  IF ev_type LIKE 'subscription.%' THEN
    new_status := d ->> 'status';
    IF new_status IS NULL OR new_status !~ '^[a-z_]{1,30}$' THEN
      RAISE EXCEPTION 'apply_plan_event: a subscription event without a status' USING ERRCODE = '22023';
    END IF;
    SELECT u.id INTO acct FROM auth.users u WHERE u.id = p_account;   -- NULL: none proved, or none exists
    INSERT INTO public.plan_subscriptions (subscription_id, env) VALUES (sub_id, p_env)
    ON CONFLICT (subscription_id) DO NOTHING;
    SELECT * INTO sub FROM public.plan_subscriptions WHERE subscription_id = sub_id FOR UPDATE;
    IF sub.env <> p_env THEN
      result := 'env_mismatch';
    ELSIF sub.applied_at IS NOT NULL AND ev_at < sub.applied_at THEN
      -- custom data never changes: an older event proves an account as well as a newer one. Bind a row
      -- that has none; nothing else of this event is read, and the grant below follows the row.
      IF sub.account IS NULL AND acct IS NOT NULL THEN
        UPDATE public.plan_subscriptions s SET account = acct WHERE s.subscription_id = sub_id
        RETURNING * INTO sub;
        result := 'bound';
      ELSE
        result := 'stale';
      END IF;
    ELSE
      UPDATE public.plan_subscriptions s SET
        account        = coalesce(sub.account, acct),
        customer_id    = coalesce(CASE WHEN d ->> 'customer_id' ~ '^[A-Za-z0-9_]{1,64}$'
                                       THEN d ->> 'customer_id' END, sub.customer_id),
        status         = new_status,
        period_start   = (d #>> '{current_billing_period,starts_at}')::timestamptz,
        ends_at        = (d #>> '{current_billing_period,ends_at}')::timestamptz,
        cancel_at      = CASE WHEN d #>> '{scheduled_change,action}' = 'cancel'
                              THEN (d #>> '{scheduled_change,effective_at}')::timestamptz END,
        past_due_since = CASE WHEN new_status <> 'past_due' THEN NULL
                              WHEN sub.status = 'past_due' AND sub.past_due_since IS NOT NULL
                                THEN sub.past_due_since
                              ELSE ev_at END,
        closed_at      = CASE WHEN new_status IN ('active', 'trialing', 'past_due') THEN NULL
                              ELSE coalesce(sub.closed_at, ev_at) END,
        applied_at     = ev_at
      WHERE s.subscription_id = sub_id
      RETURNING * INTO sub;
      result := CASE WHEN sub.account IS NULL THEN 'unbound' ELSE 'applied' END;
    END IF;

  ELSIF ev_type LIKE 'adjustment.%' THEN
    IF d ->> 'action' IN ('refund', 'chargeback', 'chargeback_warning')
       AND d ->> 'status' = 'approved' AND d ->> 'type' = 'full' AND sub_id IS NOT NULL THEN
      IF sub_id !~ '^[A-Za-z0-9_]{1,64}$' THEN
        RAISE EXCEPTION 'apply_plan_event: not a subscription id' USING ERRCODE = '22023';
      END IF;
      INSERT INTO public.plan_subscriptions (subscription_id, env) VALUES (sub_id, p_env)
      ON CONFLICT (subscription_id) DO NOTHING;
      SELECT * INTO sub FROM public.plan_subscriptions WHERE subscription_id = sub_id FOR UPDATE;
      IF sub.env <> p_env THEN
        result := 'env_mismatch';
      ELSE
        UPDATE public.plan_subscriptions s SET refunded_at = coalesce(sub.refunded_at, ev_at)
         WHERE s.subscription_id = sub_id
        RETURNING * INTO sub;
        result := 'refunded';
      END IF;
    ELSE
      result := 'recorded';   -- partial, pending, rejected, a credit, or no subscription
    END IF;
  ELSE
    result := 'ignored';      -- a type this file does not use
  END IF;

  -- the grant follows the row, whatever the event was
  IF result IN ('applied', 'bound', 'refunded') AND sub.account IS NOT NULL THEN
    INSERT INTO public.allowance_grants (account, until, reason, ref, env)
    VALUES (sub.account, public.plan_until(sub, cfg), 'plan', sub.subscription_id, sub.env)
    ON CONFLICT (account, reason, ref) DO UPDATE SET until = excluded.until, env = excluded.env;
  END IF;

  UPDATE public.plan_events SET outcome = result WHERE env = p_env AND event_id = ev_id;
  RETURN jsonb_build_object('outcome', result, 'cancel', public.plan_cancel_pending(sub_id, p_env));
END
$$;

-- Is the provider still running this subscription (it may charge again)? THE ONE PLACE "running" lives.
CREATE OR REPLACE FUNCTION public.plan_is_running(p_status text, p_refunded_at timestamptz)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(p_status IN ('active', 'trialing', 'past_due') AND p_refunded_at IS NULL, false)
$$;

-- The Settings Function's lookup, service role only, for the account the Function verified from the
-- session token: its subscription in this environment (a running one first), how many are running
-- and, per customer record, which (a second purchase typed with another address makes a second
-- customer: both must be reachable), every customer the account has used (so "check again" can look
-- for a plan the database has not heard of yet), and every subscription filed under the account.
-- Only subscriptions bound to this account appear. NULL: no subscription.
CREATE OR REPLACE FUNCTION public.plan_manage_target(p_account uuid, p_env text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH mine AS (
    SELECT s.* FROM public.plan_subscriptions s
     WHERE s.account = p_account AND s.env = p_env AND s.customer_id IS NOT NULL
  ), top AS (
    SELECT m.* FROM mine m
     ORDER BY public.plan_is_running(m.status, m.refunded_at) DESC, m.applied_at DESC NULLS LAST, m.subscription_id
     LIMIT 1
  )
  SELECT jsonb_build_object('subscription_id', t.subscription_id, 'customer_id', t.customer_id,
    'status', t.status, 'cancel_at', t.cancel_at,
    'running', (SELECT count(*) FROM mine m WHERE public.plan_is_running(m.status, m.refunded_at)),
    'running_groups', (SELECT coalesce(jsonb_agg(jsonb_build_object('customer_id', g.customer_id,
                         'subscription_ids', g.ids) ORDER BY g.customer_id), '[]')
                         FROM (SELECT m.customer_id, jsonb_agg(m.subscription_id ORDER BY m.subscription_id) AS ids
                                 FROM mine m WHERE public.plan_is_running(m.status, m.refunded_at)
                                GROUP BY m.customer_id) g),
    'customer_ids', (SELECT jsonb_agg(DISTINCT m.customer_id) FROM mine m),
    'subscription_ids', (SELECT jsonb_agg(m.subscription_id ORDER BY m.subscription_id) FROM mine m))
    FROM top t
$$;

-- Cancels still owed in this environment (header), at most p_limit (1 to 10), in the order of their
-- refunds. The account's own when p_account is given, oldest first. The whole environment's otherwise,
-- starting at the place the ledger's size in this environment names and wrapping: each new event moves
-- the start one step, so no few of them can hold every place. Service role only.
CREATE OR REPLACE FUNCTION public.plan_pending_cancels(p_env text, p_account uuid, p_limit integer)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  WITH owed AS (
    SELECT s.subscription_id, row_number() OVER (ORDER BY s.refunded_at, s.subscription_id) - 1 AS pos
      FROM public.plan_subscriptions s
     WHERE s.env = p_env AND s.refunded_at IS NOT NULL AND s.status IS DISTINCT FROM 'canceled'
       AND (p_account IS NULL OR s.account = p_account)
  ), turn AS (
    SELECT CASE WHEN p_account IS NULL
                THEN (SELECT count(*) FROM public.plan_events e WHERE e.env = p_env) ELSE 0 END AS k,
           greatest((SELECT count(*) FROM owed), 1) AS n
  )
  SELECT coalesce(jsonb_agg(q.subscription_id ORDER BY q.r), '[]')
    FROM (SELECT o.subscription_id, (o.pos - t.k % t.n + t.n) % t.n AS r
            FROM owed o CROSS JOIN turn t
           ORDER BY 2
           LIMIT greatest(1, least(coalesce(p_limit, 1), 10))) q
$$;

-- For the weekly check, in this editor: only the NUMBER of cancels still owed, both environments.
CREATE OR REPLACE FUNCTION public.plan_cancels_pending_count()
RETURNS integer LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT count(*)::integer FROM public.plan_subscriptions s
   WHERE s.refunded_at IS NOT NULL AND s.status IS DISTINCT FROM 'canceled'
$$;

CREATE OR REPLACE FUNCTION public.plan_status()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  claims   jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  me       uuid;
  cfg      public.plan_settings;
  best     record;
  early    timestamptz;
  st       text;
  refund   timestamptz;
  running  integer;
BEGIN
  IF NOT coalesce((claims ->> 'is_anonymous')::boolean, false) THEN
    me := auth.uid();
  END IF;
  IF me IS NULL THEN
    RAISE EXCEPTION 'plan_status: sign in first' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO cfg FROM public.plan_settings WHERE id;
  -- the subscription that decides: of this account's COUNTING plan grants, the one running longest
  SELECT s.*, g.until AS g_until INTO best
    FROM public.plan_subscriptions s
    JOIN public.allowance_grants g ON g.account = s.account AND g.reason = 'plan' AND g.ref = s.subscription_id
   WHERE s.account = me AND public.plan_grant_counts(g.env, g.account)
   ORDER BY g.until DESC, s.applied_at DESC NULLS LAST
   LIMIT 1;
  SELECT max(g.until) INTO early FROM public.allowance_grants g
   WHERE g.account = me AND g.reason = 'early' AND public.plan_grant_counts(g.env, g.account);
  SELECT count(*) INTO running FROM public.plan_subscriptions s
   WHERE s.account = me AND public.plan_is_running(s.status, s.refunded_at) AND public.plan_grant_counts(s.env, s.account);

  IF best.subscription_id IS NOT NULL AND best.g_until > now() THEN
    st := CASE WHEN best.status = 'past_due' THEN 'late'
               WHEN best.cancel_at IS NOT NULL THEN 'cancelled'
               ELSE 'paid' END;
    IF st IN ('paid', 'cancelled') AND cfg.refund_days IS NOT NULL AND best.period_start IS NOT NULL
       AND best.period_start + make_interval(days => cfg.refund_days) > now() THEN
      refund := best.period_start + make_interval(days => cfg.refund_days);
    END IF;
    RETURN jsonb_build_object('state', st, 'until', best.g_until,
      'renews', CASE WHEN st = 'paid' THEN best.ends_at END, 'refund_until', refund, 'running', running);
  ELSIF early > now() THEN
    RETURN jsonb_build_object('state', 'early', 'until', early, 'renews', NULL, 'refund_until', NULL,
      'running', running);
  ELSIF best.subscription_id IS NOT NULL THEN
    RETURN jsonb_build_object('state', CASE WHEN best.refunded_at IS NOT NULL THEN 'refunded' ELSE 'ended' END,
      'until', best.g_until, 'renews', NULL, 'refund_until', NULL, 'running', running);
  END IF;
  RETURN jsonb_build_object('state', 'free', 'until', NULL, 'renews', NULL, 'refund_until', NULL,
    'running', running);
END
$$;

CREATE OR REPLACE FUNCTION public.grant_early(p_until timestamptz)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  n integer;
BEGIN
  IF p_until IS NULL OR p_until <= now() THEN
    RAISE EXCEPTION 'grant_early: the end must be in the future' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.allowance_grants (account, until, reason, ref, env)
  SELECT u.id, p_until, 'early', 'early', 'live' FROM auth.users u WHERE u.email IS NOT NULL
  ON CONFLICT (account, reason, ref) DO UPDATE SET until = excluded.until;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END
$$;

-- Supabase grants EXECUTE on a new function to every API role by default: take it all back, then
-- give exactly three to the service role and one to signed-in readers. CREATE OR REPLACE keeps grants.
REVOKE EXECUTE ON FUNCTION public.plan_grant_counts(text, uuid), public.plan_open_until(uuid),
  public.plan_until(public.plan_subscriptions, public.plan_settings), public.plan_cancel_pending(text, text),
  public.plan_is_running(text, timestamptz), public.plan_cancels_pending_count(),
  public.apply_plan_event(text, uuid, jsonb), public.plan_manage_target(uuid, text),
  public.plan_pending_cancels(text, uuid, integer), public.plan_status(), public.grant_early(timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apply_plan_event(text, uuid, jsonb), public.plan_manage_target(uuid, text),
  public.plan_pending_cancels(text, uuid, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.plan_status() TO authenticated;

DO $assert$
DECLARE
  tbl       regclass;
  fn        regprocedure;
  api       text;
  privs     text := 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
                    || CASE WHEN current_setting('server_version_num')::int >= 170000 THEN ', MAINTAIN' ELSE '' END;
  service   regprocedure[] := ARRAY['public.apply_plan_event(text,uuid,jsonb)', 'public.plan_manage_target(uuid,text)',
                    'public.plan_pending_cancels(text,uuid,integer)']::regprocedure[];
  definers  regprocedure[] := service || ARRAY['public.plan_status()', 'public.grant_early(timestamptz)']::regprocedure[];
  helpers   regprocedure[] := ARRAY['public.plan_grant_counts(text,uuid)', 'public.plan_open_until(uuid)',
                    'public.plan_until(public.plan_subscriptions,public.plan_settings)',
                    'public.plan_cancel_pending(text,text)', 'public.plan_is_running(text,timestamptz)',
                    'public.plan_cancels_pending_count()']::regprocedure[];
BEGIN
  FOREACH tbl IN ARRAY ARRAY['public.plan_settings'::regclass, 'public.plan_events'::regclass,
      'public.plan_subscriptions'::regclass, 'public.allowance_grants'::regclass, 'public.plan_testers'::regclass] LOOP
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = tbl) THEN
      RAISE EXCEPTION 'plan: % has row level security off', tbl;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_policy WHERE polrelid = tbl) THEN
      RAISE EXCEPTION 'plan: % carries a policy; it must carry none', tbl;
    END IF;
    FOREACH api IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF has_table_privilege(api, tbl, privs) THEN
        RAISE EXCEPTION 'plan: % still holds a privilege on % (of %)', api, tbl, privs;
      END IF;
    END LOOP;
    IF EXISTS (SELECT 1 FROM pg_class c, aclexplode(c.relacl) a WHERE c.oid = tbl AND a.grantee = 0) THEN
      RAISE EXCEPTION 'plan: PUBLIC holds a privilege on %', tbl;
    END IF;
  END LOOP;
  IF (SELECT string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' ORDER BY attnum)
        FROM pg_attribute WHERE attrelid = 'public.allowance_grants'::regclass AND attnum > 0 AND NOT attisdropped)
     <> 'account:uuid,until:timestamp with time zone,reason:text,ref:text,env:text' THEN
    RAISE EXCEPTION 'plan: public.allowance_grants exists with another shape';
  END IF;
  IF (SELECT string_agg(attname || ':' || format_type(atttypid, atttypmod), ',' ORDER BY attnum)
        FROM pg_attribute WHERE attrelid = 'public.plan_subscriptions'::regclass AND attnum > 0 AND NOT attisdropped)
     <> 'subscription_id:text,env:text,account:uuid,customer_id:text,status:text,period_start:timestamp with time zone,'
        'ends_at:timestamp with time zone,cancel_at:timestamp with time zone,past_due_since:timestamp with time zone,'
        'closed_at:timestamp with time zone,refunded_at:timestamp with time zone,applied_at:timestamp with time zone' THEN
    RAISE EXCEPTION 'plan: public.plan_subscriptions exists with another shape';
  END IF;
  -- the ledger's key is the PAIR: one id seen from both environments is two events
  IF (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
        WHERE c.conrelid = 'public.plan_events'::regclass AND c.contype = 'p') IS DISTINCT FROM 'PRIMARY KEY (env, event_id)' THEN
    RAISE EXCEPTION 'plan: public.plan_events must be keyed (env, event_id)';
  END IF;
  IF (SELECT count(*) FROM public.plan_settings) <> 1 THEN
    RAISE EXCEPTION 'plan: plan_settings must hold exactly one row';
  END IF;
  -- the ledger's outcome list is exactly what the writer can store: 'pending' (its first write of every event) and
  -- each value it assigns to its result, read from its own source
  IF (SELECT array_agg(DISTINCT q.m[1] ORDER BY q.m[1])
        FROM pg_constraint c, regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g') AS q(m)
       WHERE c.conrelid = 'public.plan_events'::regclass AND c.conname = 'plan_events_outcome_check')
     IS DISTINCT FROM
     (SELECT array_agg(DISTINCT w ORDER BY w) FROM (
        SELECT 'pending' AS w
        UNION
        SELECT q.m[1]
          FROM pg_proc p,
               regexp_matches(p.prosrc, 'result\s*:=([^;]*);', 'g') AS a(m),
               regexp_matches(a.m[1], '''([a-z_]+)''', 'g') AS q(m)
         WHERE p.oid = 'public.apply_plan_event(text,uuid,jsonb)'::regprocedure) x) THEN
    RAISE EXCEPTION 'plan: plan_events_outcome_check does not list exactly the outcomes apply_plan_event stores';
  END IF;
  -- one definition per name: another argument list of a function here (an older writer above all)
  -- would stay callable, with its own grants, beside the one this file defines
  IF EXISTS (SELECT 1 FROM pg_proc p
              WHERE p.pronamespace = 'public'::regnamespace
                AND p.proname IN (SELECT q.proname FROM pg_proc q WHERE q.oid = ANY ((definers || helpers)::oid[]))
                AND NOT p.oid = ANY ((definers || helpers)::oid[])) THEN
    RAISE EXCEPTION 'plan: another overload of % exists beside this file''s',
      (SELECT string_agg(p.oid::regprocedure::text, ', ') FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace
          AND p.proname IN (SELECT q.proname FROM pg_proc q WHERE q.oid = ANY ((definers || helpers)::oid[]))
          AND NOT p.oid = ANY ((definers || helpers)::oid[]));
  END IF;

  FOREACH fn IN ARRAY definers || helpers LOOP
    IF NOT (SELECT coalesce(proconfig, '{}') @> ARRAY['search_path=""'] FROM pg_proc WHERE oid = fn) THEN
      RAISE EXCEPTION 'plan: % has no pinned empty search_path', fn;
    END IF;
    IF (SELECT prosecdef FROM pg_proc WHERE oid = fn) IS DISTINCT FROM (fn = ANY (definers)) THEN
      RAISE EXCEPTION 'plan: % is % SECURITY DEFINER', fn,
        CASE WHEN fn = ANY (definers) THEN 'not' ELSE 'wrongly' END;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = fn AND a.grantee = 0 AND a.privilege_type = 'EXECUTE')
       OR has_function_privilege('anon', fn, 'EXECUTE') THEN
      RAISE EXCEPTION 'plan: % is executable by PUBLIC or anon', fn;
    END IF;
    IF has_function_privilege('authenticated', fn, 'EXECUTE') <> (fn = 'public.plan_status()'::regprocedure) THEN
      RAISE EXCEPTION 'plan: authenticated has the wrong EXECUTE on %', fn;
    END IF;
    IF has_function_privilege('service_role', fn, 'EXECUTE') <> (fn = ANY (service)) THEN
      RAISE EXCEPTION 'plan: service_role has the wrong EXECUTE on %', fn;
    END IF;
  END LOOP;
  RAISE NOTICE 'plan assertion passed: 5 tables closed, % functions pinned, grants as designed',
    cardinality(definers) + cardinality(helpers);
END
$assert$;

-- THE PROBE: what a browser can send, tried here as the API roles. Each attempt must be refused for
-- the right reason; the probe raises its own code at the end to roll itself back.
DO $probe$
BEGIN
  BEGIN
    SET LOCAL ROLE anon;
    BEGIN
      PERFORM public.plan_status();
      RAISE EXCEPTION 'plan probe: anon could call plan_status';
    EXCEPTION WHEN insufficient_privilege THEN
      IF SQLERRM NOT LIKE 'permission denied%' THEN
        RAISE EXCEPTION 'plan probe: anon reached plan_status (%), the grant must refuse it first', SQLERRM;
      END IF;
    END;
    RESET ROLE;
    SET LOCAL ROLE authenticated;
    BEGIN
      PERFORM public.apply_plan_event('live', NULL, '{}'::jsonb);
      RAISE EXCEPTION 'plan probe: authenticated could call apply_plan_event';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM 1 FROM public.allowance_grants;
      RAISE EXCEPTION 'plan probe: authenticated could read allowance_grants';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      INSERT INTO public.plan_testers (account) VALUES (gen_random_uuid());
      RAISE EXCEPTION 'plan probe: authenticated could list a tester';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.grant_early(now() + interval '1 day');
      RAISE EXCEPTION 'plan probe: authenticated could call grant_early';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.plan_status();   -- no signed-in account in this session
      RAISE EXCEPTION 'plan probe: plan_status answered without a signed-in account';
    EXCEPTION WHEN insufficient_privilege THEN
      IF SQLERRM NOT LIKE '%sign in first%' THEN RAISE; END IF;
    END;
    RESET ROLE;
    SET LOCAL ROLE service_role;
    BEGIN
      PERFORM 1 FROM public.plan_subscriptions;
      RAISE EXCEPTION 'plan probe: the service role could read plan_subscriptions directly';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.grant_early(now() + interval '1 day');
      RAISE EXCEPTION 'plan probe: the service role could call grant_early';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    BEGIN
      PERFORM public.plan_cancels_pending_count();
      RAISE EXCEPTION 'plan probe: the service role could read the pending count';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    RESET ROLE;
    RAISE EXCEPTION 'probe passed' USING ERRCODE = 'PLN00';
  EXCEPTION WHEN SQLSTATE 'PLN00' THEN
    RAISE NOTICE 'plan probe passed: anon refused, the tables refused to every API role, grant_early is postgres''s alone, plan_status needs an account';
  END;
END
$probe$;

COMMIT;
