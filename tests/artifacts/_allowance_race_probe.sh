#!/bin/bash
# LOCAL PROOF, NOT PINNED IN CI: supabase/allowance_v1.sql on a real PostgreSQL 17, the parts PGlite cannot show.
#
# tests/allowance_sql.test.mjs runs the file in PGlite, which has ONE connection and runs as a superuser. This probe
# runs it in a throwaway PostgreSQL 17 (the postgres:17-alpine image, no network, removed at the end) shaped like the
# hosted project: a superuser sets the stage, then a NON-superuser `postgres` (CREATEROLE, BYPASSRLS, member of the API
# roles) owns the app's objects and runs the file, as the SQL Editor does. It proves:
#   1. two-connection races at the limit: 20 sessions released together at 99 of 100 give exactly one "open";
#      20 sessions on one page give one "open" and 19 "counted";
#   2. that FOR UPDATE is what holds it: with a pause added after the row is read, the shipped line still gives one
#      "open", and the same pause WITHOUT FOR UPDATE gives several (the probe fails if it does not: a race test that
#      cannot fail proves nothing);
#   3. the owner's grant as the editor runs it (no claims): set_allowance_tier takes, and the account opens past the
#      limit; the clean-up deletes an earlier month; the file runs twice.
# It is not in CI because the unit workflow has no PostgreSQL service and this adds one. Run by hand:
#   bash tests/artifacts/_allowance_race_probe.sh        (needs docker and the postgres:17-alpine image)
# Exit 0 = every expectation held; 1 = one did not (named on the line); 2 = the database could not be started.
set -u
REPO=$(cd "$(dirname "$0")/../.." && pwd)
NAME="allowance-race-$$"
fail=0
stop() { docker rm -f "$NAME" >/dev/null 2>&1; }
docker run -d --rm --name "$NAME" --network none -e POSTGRES_USER=supabase_admin -e POSTGRES_DB=postgres \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine >/dev/null || exit 2
for _ in $(seq 1 90); do
  [ "$(docker logs "$NAME" 2>&1 | grep -c 'ready to accept connections')" -ge 2 ] && break
  sleep 1
done
SU="docker exec -i $NAME psql -X -q -v ON_ERROR_STOP=1 -U supabase_admin -d postgres"
PG="docker exec -i $NAME psql -X -q -tA -v ON_ERROR_STOP=1 -U postgres -d postgres"
check() { # $1 label, $2 got, $3 want
  if [ "$2" = "$3" ]; then echo "ok   $1: $2"; else echo "FAIL $1: got '$2', want '$3'"; fail=1; fi
}

$SU >/dev/null <<'SQL' || { echo "the stage could not be set"; stop; exit 2; }
CREATE ROLE postgres LOGIN CREATEROLE BYPASSRLS;
CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
GRANT anon, authenticated, service_role TO postgres;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'))::text $$;
GRANT USAGE ON SCHEMA auth TO postgres, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.role() TO postgres, anon, authenticated, service_role;
GRANT SELECT, INSERT, REFERENCES ON auth.users TO postgres;
GRANT ALL ON SCHEMA public TO postgres;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
SQL
$SU >/dev/null < "$REPO/supabase/schema.sql" || { echo "schema.sql did not load"; stop; exit 2; }
$SU >/dev/null <<'SQL'
ALTER TABLE public.user_training_data OWNER TO postgres;
ALTER FUNCTION public.update_updated_at() OWNER TO postgres;
ALTER FUNCTION public.enforce_subscription_tier() OWNER TO postgres;
GRANT ALL ON public.user_training_data TO anon, authenticated, service_role;
SQL
apply() { $PG < "$1" 2>&1 | grep -v '^$'; return "${PIPESTATUS[0]}"; }
out=$(apply "$REPO/supabase/allowance_v1.sql"); echo "$out" | sed 's/^/     file: /'
check "the file applies as a non-superuser postgres" "$(echo "$out" | grep -c 'passed')" "2"
out=$(apply "$REPO/supabase/allowance_v1.sql"); check "and runs a second time" "$(echo "$out" | grep -c 'passed')" "2"

# race: $1 limit, $2 pages already opened, $3 sessions, $4 same page (1) or not (0) -> "open over counted stored"
race() {
  local u; u=$(cat /proc/sys/kernel/random/uuid)
  $PG -c "INSERT INTO auth.users (id) VALUES ('$u')" >/dev/null
  $PG -c "UPDATE public.allowance_settings SET account_limit = $1" >/dev/null
  docker exec -i "$NAME" sh -s "$u" "$2" "$3" "$4" <<'SH'
u=$1; pre=$2; n=$3; same=$4
P="psql -X -q -tA -U postgres -d postgres"
req() {
  $P <<SQL
BEGIN;
SELECT pg_advisory_xact_lock_shared(4810);
SELECT set_config('role','authenticated',true), set_config('request.jwt.claims','{"sub":"$u","role":"authenticated"}',true) \gset
SELECT public.open_page('$1')::jsonb ->> 'state';
COMMIT;
SQL
}
i=1; while [ $i -le "$pre" ]; do req "/Transitions/Pre-$i" >/dev/null 2>&1; i=$((i+1)); done
( $P -c "SELECT pg_advisory_lock(4810), pg_sleep(2), pg_advisory_unlock(4810)" >/dev/null ) &
sleep 0.5
i=1; while [ $i -le "$n" ]; do
  if [ "$same" = 1 ]; then pg="/Transitions/Same"; else pg="/Transitions/Race-$i"; fi
  ( req "$pg" > "/tmp/race_$i.out" 2>&1 ) &
  i=$((i+1))
done
wait
o=$(cat /tmp/race_*.out | grep -c '^open$'); v=$(cat /tmp/race_*.out | grep -c '^over$'); c=$(cat /tmp/race_*.out | grep -c '^counted$')
s=$($P -c "SELECT cardinality(pages) FROM public.page_allowance WHERE user_id = '$u'")
rm -f /tmp/race_*.out
echo "$o $v $c $s"
SH
}
check "20 sessions at 99 of 100, the shipped file (open over counted stored)" "$(race 100 99 20 0)" "1 19 0 100"
check "20 sessions on one page (open over counted stored)" "$(race 100 0 20 1)" "1 0 19 1"

# the power check: the same race with a pause after the row is read, with and without FOR UPDATE
LINE='   WHERE user_id = account AND month = this_month FOR UPDATE;'
grep -qF "$LINE" "$REPO/supabase/allowance_v1.sql" || { echo "FAIL the FOR UPDATE line is not where this probe expects it"; fail=1; }
TMP=$(mktemp -d)
sed "s|^$LINE\$|$LINE\n  PERFORM pg_sleep(0.3);|" "$REPO/supabase/allowance_v1.sql" > "$TMP/control.sql"
sed "s|^$LINE\$|   WHERE user_id = account AND month = this_month;\n  PERFORM pg_sleep(0.3);|" "$REPO/supabase/allowance_v1.sql" > "$TMP/mutant.sql"
apply "$TMP/control.sql" >/dev/null
check "control: a pause after the read, FOR UPDATE kept (open over counted stored)" "$(race 100 99 20 0)" "1 19 0 100"
apply "$TMP/mutant.sql" >/dev/null
got=$(race 100 99 20 0); opens=${got%% *}
if [ "$opens" -gt 1 ]; then echo "ok   power: the same pause WITHOUT FOR UPDATE lets $opens sessions open (open over counted stored: $got)"
else echo "FAIL power: without FOR UPDATE the race still gave $opens open; this probe cannot see the fault"; fail=1; fi
apply "$REPO/supabase/allowance_v1.sql" >/dev/null
check "the shipped file restored, the race again" "$(race 100 99 20 0)" "1 19 0 100"
rm -rf "$TMP"

# the owner's grant as the editor runs it: no claims, the non-superuser postgres
u=$(cat /proc/sys/kernel/random/uuid)
$PG -c "INSERT INTO auth.users (id) VALUES ('$u')" >/dev/null
$PG -c "UPDATE public.allowance_settings SET account_limit = 1" >/dev/null
check "the editor's grant, the header's statement" "$($PG -c "SELECT public.set_allowance_tier('$u', 'premium')")" "premium"
state() { # psql's -c cannot hold a backslash command, so the request goes on stdin
  $PG <<SQL | grep -E '^(open|over|counted)$'
BEGIN;
SELECT set_config('role','authenticated',true), set_config('request.jwt.claims','{"sub":"$u","role":"authenticated"}',true) \gset
SELECT public.open_page('$1')::jsonb ->> 'state';
COMMIT;
SQL
}
state "/Transitions/Grant-1" >/dev/null
check "a granted account opens past a limit of 1" "$(state /Transitions/Grant-2)" "open"
$PG -c "SELECT public.set_allowance_tier('$u', 'free')" >/dev/null
check "withdrawn, it is held at the limit again" "$(state /Transitions/Grant-3)" "over"
$PG -c "UPDATE public.allowance_settings SET account_limit = DEFAULT" >/dev/null

# the clean-up, run as the editor
$PG -c "UPDATE public.page_allowance SET month = (month - interval '1 month')::date" >/dev/null
check "the clean-up deletes the earlier months it finds" "$($PG -c "SELECT public.allowance_cleanup() > 0")" "t"
check "and leaves none" "$($PG -c "SELECT count(*) FROM public.page_allowance WHERE month < public.allowance_month(now())")" "0"

stop
[ "$fail" = 0 ] && echo "allowance race probe: every expectation held" || echo "allowance race probe: FAILED"
exit "$fail"
