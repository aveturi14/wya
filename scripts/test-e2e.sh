#!/usr/bin/env bash
# Web end-to-end tests (#195): fresh local Supabase, migrations, seed, a web build pointed at it, then Playwright.
# Never touches wya-dev. Needs Docker, psql, the Supabase CLI and `npx playwright install chromium`.
#   bash scripts/test-e2e.sh               # everything
#   bash scripts/test-e2e.sh --reuse       # keep a stack already started by an earlier run
#   bash scripts/test-e2e.sh -- -g invite  # extra arguments after -- go to Playwright
set -euo pipefail
cd "$(dirname "$0")/.."

reuse=0; [ "${1:-}" = "--reuse" ] && { reuse=1; shift; }
[ "${1:-}" = "--" ] && shift
[ -f .env ] || cp .env.example .env  # db-migrate.sh expects the file

if [ "$reuse" = 0 ]; then
  supabase stop --no-backup
  supabase start -x studio,imgproxy,mailpit,logflare,vector,postgres-meta,supavisor
  trap 'supabase stop --no-backup' EXIT
fi
eval "$(supabase status -o env)"
export SUPABASE_DB_URL="$DB_URL" WYA_TEST_PASSWORD="${WYA_TEST_PASSWORD:-local-$RANDOM$RANDOM}"
if [ "$reuse" = 0 ]; then
  bash scripts/db-migrate.sh --fresh
  bash scripts/db-seed.sh
fi

# Inlined at build time; the process environment wins over .env
EXPO_PUBLIC_SUPABASE_URL="$API_URL" EXPO_PUBLIC_SUPABASE_ANON_KEY="$ANON_KEY" EXPO_PUBLIC_WEB_URL=http://localhost:8082 \
  npx expo export -p web --clear >/dev/null
npx playwright test "$@"
