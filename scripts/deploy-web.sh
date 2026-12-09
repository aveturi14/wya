#!/usr/bin/env bash
# Deploys the web app. The environment's values (Supabase URL, publishable key, web URL) come from
# EAS, never from your laptop's .env, so a laptop can't ship staging data to the real site (#54).
#
#   bash scripts/deploy-web.sh staging      → the "staging" alias, with the preview environment
#   bash scripts/deploy-web.sh production   → the live site, with the production environment
#
# CI runs this too (.github/workflows/deploy.yml). Needs EXPO_TOKEN, or `eas login`.
set -euo pipefail
cd "$(dirname "$0")/.."

case "${1:-}" in
  staging)    env=preview;    target=(--alias staging) ;;
  production) env=production; target=(--prod) ;;
  *) echo "Usage: bash scripts/deploy-web.sh staging|production"; exit 1 ;;
esac

rm -rf dist
# Expo inlines the EXPO_PUBLIC_* values at export time, so export with the environment loaded
npx eas-cli env:exec --environment "$env" --non-interactive \
  "npx expo export --platform web && node scripts/inject-web-meta.mjs"
npx eas-cli deploy "${target[@]}" --environment "$env" --non-interactive
