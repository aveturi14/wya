#!/usr/bin/env bash
# Redraws the README pictures (light and dark) from shots.html. Needs `npx playwright install chromium`.
set -euo pipefail
cd "$(dirname "$0")"
for theme in light dark; do
  for shot in hero:880 plan:1000 settle:1000; do
    npx playwright screenshot --viewport-size="1660,${shot#*:}" --wait-for-timeout=500 \
      "file://$PWD/shots.html?shot=${shot%:*}&theme=$theme" "${shot%:*}-$theme.png"
  done
done
