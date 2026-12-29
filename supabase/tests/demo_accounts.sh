#!/usr/bin/env bash
# scripts/demo-accounts.mjs (#150), on the local stack only: it refuses production without the flag,
# and running it twice leaves one of everything.
set -uo pipefail
cd "$(dirname "$0")/../.."

out="$(WYA_SUPABASE_URL=https://example.invalid node scripts/demo-accounts.mjs 2>&1)"
[[ $? -ne 0 && "$out" == Refusing:* ]] || { echo "FAIL: ran against an unknown host without --production: $out"; exit 1; }

case "${SUPABASE_DB_URL:-}" in *@127.0.0.1:*|*@localhost:*) ;; *) echo "Local stack only; skipped."; exit 0 ;; esac
export WYA_DEMO_PASSWORD="$(openssl rand -hex 12)"
for run in 1 2; do
  node scripts/demo-accounts.mjs || { echo "FAIL: run $run"; exit 1; }
done
got="$(psql "$SUPABASE_DB_URL" -X -At -v ON_ERROR_STOP=1 <<'SQL'
with demo as (select id from public.profiles where is_demo)
select concat_ws(',',
  (select count(*) from demo),
  (select count(*) from public.events where host_id in (select id from demo)),
  (select count(*) from public.receipts where payer_id in (select id from demo) and status = 'claiming'),
  (select count(*) from public.collections where organiser_id in (select id from demo) and status = 'open'),
  (select count(*) from public.obligations where guest_id in (select id from demo) and status = 'paid' and confirmed_at is null),
  (select count(*) from private.email_outbox where user_id in (select id from demo)));
SQL
)"
[ "$got" = "4,2,1,2,1,0" ] || { echo "FAIL: accounts,events,bills,collections,to confirm,emails = $got, wanted 4,2,1,2,1,0"; exit 1; }
echo "Demo accounts script: OK"
