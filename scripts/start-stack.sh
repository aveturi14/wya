#!/usr/bin/env bash
# `supabase start`, tried again when the machine is the problem: a port it can't bind, or an image registry
# that says "Rate exceeded" (#192). Any other failure stops at once. It only covers start-up, so a failed test is never retried.
#   bash scripts/start-stack.sh -x studio,imgproxy   # arguments go to `supabase start`
set -euo pipefail

RUNNER_PROBLEM='failed to set up container networking|address already in use|port is already allocated|toomanyrequests|rate exceeded'
tries=3
wait="${START_STACK_WAIT:-20}"  # seconds, longer each time; the test sets 0
log="$(mktemp "${TMPDIR:-/tmp}/start-stack.XXXXXX")"
trap 'rm -f "$log"' EXIT

for ((try = 1; ; try++)); do
  if supabase start "$@" 2>&1 | tee "$log"; then exit 0; fi
  if ! grep -qiE "$RUNNER_PROBLEM" "$log" || [ "$try" = "$tries" ]; then exit 1; fi
  echo "The machine couldn't start the stack (try $try of $tries). Trying again in $((wait * try))s."
  supabase stop --no-backup || true  # clear what half started
  sleep "$((wait * try))"
done
