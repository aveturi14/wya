#!/usr/bin/env bash
# One command to get wya running (or restarted) on this Mac:  npm run dev
#
#   1. checks .env
#   2. installs packages if package-lock.json changed (into node_modules.nosync,
#      so iCloud's "Optimise storage" can't evict them from Documents)
#   3. applies new database migrations to wya-dev (scripts/db-migrate.sh)
#   4. stops any old app server and starts the web app on http://localhost:8081
#
# Flags: --no-db  --no-start
set -uo pipefail
cd "$(dirname "$0")/.."
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
warn() { printf '  \033[33m! %s\033[0m\n' "$*"; }
ok() { printf '  \033[32m✓ %s\033[0m\n' "$*"; }
FLAGS=" $* "

say "1. Settings (.env)"
if [ ! -f .env ]; then cp .env.example .env; warn "Created .env from .env.example: fill in EXPO_PUBLIC_SUPABASE_ANON_KEY, then run this again."; exit 1; fi
env_get() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '"' | tr -d "'"; }
[ -n "$(env_get EXPO_PUBLIC_SUPABASE_URL)" ] && [ -n "$(env_get EXPO_PUBLIC_SUPABASE_ANON_KEY)" ] && ok "Supabase URL and anon key" || { warn "EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY missing in .env"; exit 1; }
for k in $(grep -oE '^EXPO_PUBLIC_[A-Z_]*(SECRET|SERVICE|OPENAI|PASSWORD)[A-Z_]*' .env || true); do warn "$k is bundled into the app: secrets must not start with EXPO_PUBLIC_"; done

# Expo needs Node 20.19.4+. With nvm, switch to 22 for this run (installing it if needed).
node_ok() { node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||(a===20&&b>=19)?0:1)' 2>/dev/null; }
if ! node_ok && [ -s "$HOME/.nvm/nvm.sh" ]; then
  export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"
  nvm use 22 >/dev/null 2>&1 || nvm install 22 >/dev/null
fi
node_ok && ok "Node $(node -v)" || warn "Node $(node -v) is older than Expo wants (20.19.4+): install Node 22 (nodejs.org) or nvm"

# Stop a running app server first: reinstalling packages under it would crash it halfway
if [[ "$FLAGS" != *" --no-start "* ]]; then
  # LISTEN only: without it lsof also lists clients, such as a browser tab on the app
  for pid in $(lsof -ti tcp:8081 -sTCP:LISTEN 2>/dev/null); do
    cmd="$(ps -o command= -p "$pid")"
    if printf '%s' "$cmd" | grep -qE 'expo (start|run:)'; then
      kill "$pid" 2>/dev/null; sleep 1; ok "Stopped the old app server (it restarts at the end)"
    else
      warn "Port 8081 is used by another program (PID $pid: $cmd). Stop it, then run this again."; exit 1
    fi
  done
fi

say "2. Packages"
stamp="node_modules.nosync/.lock-hash"
want="$(shasum package-lock.json | cut -d' ' -f1)"
if [ ! -d node_modules.nosync ] || [ "$(cat "$stamp" 2>/dev/null)" != "$want" ] || [ ! -L node_modules ]; then
  rm -rf node_modules node_modules.nosync
  npm ci --no-audit --no-fund || { warn "npm ci failed"; exit 1; }
  mv node_modules node_modules.nosync && ln -s node_modules.nosync node_modules && echo "$want" > "$stamp"
  grep -qx "node_modules.nosync" .git/info/exclude 2>/dev/null || echo "node_modules.nosync" >> .git/info/exclude
  ok "Installed (in node_modules.nosync)"
else
  # iCloud can still evict files elsewhere in Documents; a quick check catches it early
  if find node_modules.nosync -maxdepth 3 -flags +dataless 2>/dev/null | grep -q .; then
    warn "Some packages were moved to iCloud. Reinstalling."; rm -rf node_modules node_modules.nosync; exec bash "$0" "$@"
  fi
  ok "Up to date"
fi

if [[ "$FLAGS" != *" --no-db "* ]]; then
  say "3. Database (wya-dev)"
  if [ -n "$(env_get SUPABASE_DB_URL)" ]; then
    bash scripts/db-migrate.sh && ok "Migrations applied" || warn "Migrations failed: read the error above. The app will still start."
  else
    warn "SUPABASE_DB_URL isn't in .env, so new migrations can't be applied automatically."
    bash scripts/db-migrate.sh 2>/dev/null | sed 's/^/    /' || true
  fi
fi

if [[ "$FLAGS" != *" --no-start "* ]]; then
  say "4. App"
  ok "Starting http://localhost:8081  (Ctrl+C to stop)"
  exec npx expo start --web --port 8081
fi
