#!/usr/bin/env bash
# scripts/start-stack.sh retries a start-up the runner broke, and nothing else (#192).
# Uses a stand-in `supabase` command, so it needs no Docker.
#   bash supabase/tests/start_stack_retry.sh
set -uo pipefail
cd "$(dirname "$0")/../.."

tmp="$(mktemp -d "${TMPDIR:-/tmp}/start-stack.XXXXXX")" || exit 1
trap 'rm -rf "$tmp"' EXIT

# The stand-in writes down each call. Start number N prints line N of $tmp/plan and fails, unless that line is "ok".
cat > "$tmp/supabase" <<'FAKE'
#!/usr/bin/env bash
echo "$*" >> "$FAKE_DIR/calls"
[ "$1" = start ] || exit 0
line="$(sed -n "$(grep -c '^start' "$FAKE_DIR/calls")p" "$FAKE_DIR/plan")"
[ "$line" = ok ] && exit 0
echo "$line" >&2
exit 1
FAKE
chmod +x "$tmp/supabase"

fail=0
check() { # name, wanted result (ok or fails), wanted calls, then what each start does
  local name="$1" want="$2" calls="$3" got=ok
  shift 3
  printf '%s\n' "$@" > "$tmp/plan"
  : > "$tmp/calls"
  FAKE_DIR="$tmp" START_STACK_WAIT=0 PATH="$tmp:$PATH" bash scripts/start-stack.sh -x studio >/dev/null 2>&1 || got=fails
  if [ "$got" = "$want" ] && [ "$(paste -sd, "$tmp/calls")" = "$calls" ]; then
    echo "ok: $name"
  else
    echo "FAIL: $name ($got, calls: $(paste -sd, "$tmp/calls"))"; fail=1
  fi
}

START="start -x studio"
STOP="stop --no-backup"
PORT="failed to start docker container: Error response from daemon: failed to set up container networking: driver failed programming external connectivity on endpoint supabase_db_wya: failed to bind host port for 0.0.0.0:54322: address already in use"
RATE="toomanyrequests: Rate exceeded"

check "a clean start runs once" ok "$START" ok
check "a port that can't be bound is retried" ok "$START,$STOP,$START" "$PORT" ok
check "a busy image registry is retried" ok "$START,$STOP,$START" "$RATE" ok
check "it gives up after three starts" fails "$START,$STOP,$START,$STOP,$START" "$PORT" "$RATE" "$PORT" ok
check "any other failure is not retried" fails "$START" "supabase_db_wya container is not ready: unhealthy" ok
check "a second, different failure stops the retries" fails "$START,$STOP,$START" "$PORT" "invalid config" ok

exit "$fail"
