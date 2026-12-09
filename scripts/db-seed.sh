#!/usr/bin/env bash
# Loads supabase/seed.sql (fake @wya.test accounts) into wya-dev or a local database, and refuses
# anything else, so the seed can never reach production (#54).
#
#   WYA_TEST_PASSWORD=... SUPABASE_DB_URL=... bash scripts/db-seed.sh
set -euo pipefail
cd "$(dirname "$0")/.."

DB_URL="${SUPABASE_DB_URL:-$(grep -E '^SUPABASE_DB_URL=' .env 2>/dev/null | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'")}"
PASSWORD="${WYA_TEST_PASSWORD:-}"
[ -n "$DB_URL" ] || { echo "Set SUPABASE_DB_URL (wya-dev or a local database)."; exit 1; }
[ -n "$PASSWORD" ] || { echo "Set WYA_TEST_PASSWORD (the shared @wya.test password)."; exit 1; }
# Look at the real host and user only: the password and query string can say anything
REF=gvfcjxldokhodgnmmqar
rest="${DB_URL#*://}"
authority="${rest%%[/?]*}"
host="${authority##*@}"; host="${host%%:*}"
user=""; case "$authority" in *@*) user="${authority%@*}"; user="${user%%:*}" ;; esac
case "$host" in
  localhost|127.0.0.1|"db.$REF.supabase.co") ;;
  *) [ "$user" = "postgres.$REF" ] || { echo "Refusing: the seed only goes into wya-dev or a local database."; exit 1; } ;;
esac

psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -v test_password="$PASSWORD" -f supabase/seed.sql
