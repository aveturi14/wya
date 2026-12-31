#!/usr/bin/env bash
# Database tests on a throwaway local Supabase: fresh stack, every migration, the seed, then
# rls_check.py and the Phase 8 checks. Never touches wya-dev. Needs Docker, psql and the Supabase CLI.
set -euo pipefail
cd "$(dirname "$0")/.."

# These two need no database, so check them first
bash supabase/tests/db_seed_guard.sh
bash supabase/tests/start_stack_retry.sh

[ -f .env ] || cp .env.example .env  # db-migrate.sh and the tests expect the file to exist

supabase stop --no-backup  # wipes the local test database, so every run starts empty
bash scripts/start-stack.sh -x studio,imgproxy,mailpit,logflare,vector,postgres-meta,supavisor
trap 'supabase stop --no-backup' EXIT

status_env="$(supabase status -o env)"
eval "$status_env"
export SUPABASE_DB_URL="$DB_URL" WYA_SUPABASE_URL="$API_URL" WYA_SUPABASE_ANON_KEY="$ANON_KEY"
export WYA_TEST_PASSWORD="${WYA_TEST_PASSWORD:-local-$RANDOM$RANDOM}"
export WYA_SUPABASE_SERVICE_KEY="$SERVICE_ROLE_KEY"  # local stack only: code_only_account.py mints sign-in codes with it

bash scripts/db-migrate.sh --fresh
# Before the seed, which turns wallet test mode on
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f supabase/tests/wallet_off.sql
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f supabase/tests/code_limits.sql
bash scripts/db-seed.sh
psql "$DB_URL" -X -q -v ON_ERROR_STOP=1 -f supabase/tests/fair_use_limits.sql

if [ "$(psql "$DB_URL" -X -At -c 'select test_mode from private.wallet_config')" != "t" ]; then
  echo "Wallet test mode is off, so the wallet and collection tests can't run. Check the end of supabase/seed.sql."
  exit 1
fi

# One at a time (they share accounts), and run both even if the first fails
failed=0
python3 -I supabase/tests/lock_event_concurrency.py || failed=1
python3 -I supabase/tests/rls_check.py || failed=1
python3 -I supabase/tests/phase8/run.py || failed=1
python3 -I supabase/tests/waive_payment_concurrency.py || failed=1
python3 -I supabase/tests/access_matrix.py || failed=1
python3 -I supabase/tests/code_only_account.py || failed=1
python3 -I supabase/tests/email_queue.py || failed=1
python3 -I supabase/tests/email_timer.py || failed=1
python3 -I supabase/tests/event_delete_money.py || failed=1
python3 -I supabase/tests/delete_account.py || failed=1
bash supabase/tests/demo_accounts.sh || failed=1  # last: it leaves demo data behind
exit "$failed"
