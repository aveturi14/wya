#!/usr/bin/env bash
# Publishes the app's Edge Functions to one environment, then checks each one answers (#217).
# A function missing from production broke Delete account at v1.0.3 (#216) and nothing noticed.
#
#   bash scripts/deploy-functions.sh staging      → wya-dev
#   bash scripts/deploy-functions.sh production   → wya-production
#   bash scripts/deploy-functions.sh production --check-only
#
# CI runs this (.github/workflows/deploy.yml). Deploying needs SUPABASE_ACCESS_TOKEN (or `npx supabase login`);
# without it the deploy is skipped with a warning, but the check still runs and fails on a missing function.
# scan-receipt is left out on purpose: it's the legacy OpenAI scan, dev only (scripts/dev.sh), never production (#54).
# send-code's verify_jwt = false lives in supabase/config.toml, which the deploy reads.
set -euo pipefail
cd "$(dirname "$0")/.."

FUNCTIONS=(delete-account send-code)

case "${1:-}" in
  staging)    ref=gvfcjxldokhodgnmmqar ;;
  production) ref=eokxtknzdymxzqfwmbuh ;;
  *) echo "Usage: bash scripts/deploy-functions.sh staging|production [--check-only]"; exit 1 ;;
esac

if [ "${2:-}" != "--check-only" ]; then
  if [ -n "${SUPABASE_ACCESS_TOKEN:-}" ] || npx --yes supabase@2 projects list >/dev/null 2>&1; then
    for fn in "${FUNCTIONS[@]}"; do
      npx --yes supabase@2 functions deploy "$fn" --project-ref "$ref" --use-api
    done
  else
    echo "::warning::SUPABASE_ACCESS_TOKEN is not set, so no Edge Functions were deployed. Checking what's there."
  fi
fi

# An empty, unsigned POST: a deployed function answers 400 or 401; a missing one gets 404.
missing=()
for fn in "${FUNCTIONS[@]}"; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -X POST --max-time 20 "https://$ref.supabase.co/functions/v1/$fn" || echo 000)
  echo "$fn: HTTP $code"
  if [ "$code" = 404 ] || [ "$code" = 000 ]; then missing+=("$fn"); fi
done
if [ ${#missing[@]} -gt 0 ]; then
  echo "::error::Not answering on $1: ${missing[*]}. Deploy with: npx supabase functions deploy <name> --project-ref $ref"
  exit 1
fi
