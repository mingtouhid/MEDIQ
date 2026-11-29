#!/usr/bin/env bash
# Runs the migrations + RLS suite against a throwaway local Postgres 16.
# Usage: bash supabase/tests/run-local.sh      (or DATABASE_URL=... to use an existing server)
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"

if [[ -z "${DATABASE_URL:-}" ]]; then
  PGBIN="$(ls -d /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin /usr/local/opt/postgresql@*/bin 2>/dev/null | sort -V | tail -1 || true)"
  if [[ -z "$PGBIN" ]] && command -v pg_ctl >/dev/null 2>&1; then
    PGBIN="$(dirname "$(command -v pg_ctl)")"
  fi
  if [[ -z "$PGBIN" || ! -x "$PGBIN/initdb" ]]; then
    echo "PostgreSQL binaries (initdb/pg_ctl/psql) not found. Install postgresql@17 or set DATABASE_URL." >&2
    exit 1
  fi
  export PATH="$PGBIN:$PATH"
  DATA="$(mktemp -d)"
  # initdb refuses to run as root; use the postgres OS user when we are root (e.g. in containers).
  RUN=(); if [[ "$(id -u)" == "0" ]]; then chown postgres "$DATA"; RUN=(runuser -u postgres --); fi
  trap '${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"' EXIT
  ${RUN[@]+"${RUN[@]}"} "$PGBIN/initdb" -D "$DATA" -U postgres --auth=trust >/dev/null
  ${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$DATA" -o "-k $DATA -p 54329 -c listen_addresses=''" -l "$DATA/log" start >/dev/null
  DATABASE_URL="postgresql://postgres@/postgres?host=$DATA&port=54329"
fi

PSQL=(psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f "$HERE/stub/supabase_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate: $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done
for t in "$HERE"/[0-9]*.sql; do
  echo "test: $(basename "$t")"
  # Discard result rows; keep NOTICE lines ("ok - ...") and errors ("FAIL: ...").
  "${PSQL[@]}" -o /dev/null -f "$t" 2>&1 | sed -E 's/^psql:[^ ]+ NOTICE:  /  /; s/^NOTICE:  /  /'
  [[ ${PIPESTATUS[0]} -eq 0 ]] || { echo "RLS suite FAILED"; exit 1; }
done
