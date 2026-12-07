#!/usr/bin/env bash
# bash supabase/tests/db_migrate_guard.sh — needs initdb, pg_ctl and psql; uses a throwaway cluster (#42)
set -euo pipefail
cd "$(dirname "$0")/../.."
dir="$(mktemp -d)"; port=54399
initdb -D "$dir/data" -U postgres >/dev/null
pg_ctl -D "$dir/data" -o "-p $port -k $dir -c listen_addresses=127.0.0.1" -l "$dir/log" -w start >/dev/null
trap 'pg_ctl -D "$dir/data" -m immediate stop >/dev/null; rm -rf "$dir"' EXIT
export SUPABASE_DB_URL="postgresql://postgres@127.0.0.1:$port/postgres"
psql "$SUPABASE_DB_URL" -q -c "create role anon; create role authenticated"  # the script revokes from these
count() { psql "$SUPABASE_DB_URL" -At -c "select count(*) from private.wya_migrations"; }
[ -f .env ] || { echo "needs a .env file (any content)"; exit 1; }

if out="$(echo y | bash scripts/db-migrate.sh)"; then echo "FAIL: an empty database was accepted"; exit 1; fi
grep -q -- "--fresh" <<<"$out" && [ "$(count)" = 0 ] || { echo "FAIL: $out"; exit 1; }
echo "PASS: an empty database is refused and nothing is recorded"

# With the schema present the first run behaves as before (answering no changes nothing)
psql "$SUPABASE_DB_URL" -q -c "create table public.events (id int)"
out="$(echo n | bash scripts/db-migrate.sh || true)"
grep -q "Stopped. Nothing changed." <<<"$out" || { echo "FAIL: $out"; exit 1; }
echo "PASS: an existing database still asks before recording the baseline"
