#!/usr/bin/env bash
# scripts/db-seed.sh must refuse anything that isn't wya-dev or a local database, even when the
# password or query string mentions localhost or the dev project ref (#54).
#   bash supabase/tests/db_seed_guard.sh
set -uo pipefail
cd "$(dirname "$0")/../.."

REF=gvfcjxldokhodgnmmqar
PROD=eokxtknzdymxzqfwmbuh
fail=0
run() { SUPABASE_DB_URL="$1" WYA_TEST_PASSWORD=x PATH="/nonexistent:/usr/bin:/bin" bash scripts/db-seed.sh 2>&1; }

for url in \
  "postgresql://postgres.$PROD:pw@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres" \
  "postgresql://postgres.$PROD:localhost@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres" \
  "postgresql://postgres.$PROD:pw@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres?application_name=localhost" \
  "postgresql://postgres.$PROD:pw@db.$PROD.supabase.co:5432/postgres?options=$REF" \
  "postgresql://postgres.$PROD:127.0.0.1@db.$PROD.supabase.co:5432/postgres"; do
  out="$(run "$url")"
  case "$out" in Refusing*) ;; *) echo "FAIL: not refused: ${url//:pw@/:***@}"; fail=1 ;; esac
done

# wya-dev and local are allowed through (they then fail at psql, which is hidden from PATH here)
for url in \
  "postgresql://postgres.$REF:pw@aws-0-us-east-1.pooler.supabase.com:5432/postgres" \
  "postgresql://postgres:pw@db.$REF.supabase.co:5432/postgres" \
  "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
  "postgresql://postgres:postgres@localhost:54322/postgres"; do
  out="$(run "$url")"
  case "$out" in Refusing*) echo "FAIL: wrongly refused: ${url//:pw@/:***@}"; fail=1 ;; esac
done

[ "$fail" = 0 ] && echo "db-seed guard: ok"
exit "$fail"
