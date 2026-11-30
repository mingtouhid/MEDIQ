#!/usr/bin/env bash
# Non-destructive Phase 5 backup & restore parity drill (Blueprint §46).
# Mirrors `.github/workflows/db-backup.yml` using two isolated local Postgres 17
# clusters: dumps `public`, `private` and `auth.users` from a clean migrated source
# database, restores into a fresh target database, and executes the FULL 001..008
# RLS + isolation test suite on the restored database.
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"

PGBIN="$(ls -d /usr/lib/postgresql/*/bin /opt/homebrew/opt/postgresql@*/bin /usr/local/opt/postgresql@*/bin 2>/dev/null | sort -V | tail -1 || true)"
if [[ -z "$PGBIN" ]] && command -v pg_ctl >/dev/null 2>&1; then
  PGBIN="$(dirname "$(command -v pg_ctl)")"
fi
if [[ -z "$PGBIN" || ! -x "$PGBIN/pg_dump" || ! -x "$PGBIN/pg_restore" ]]; then
  echo "PostgreSQL 17 client/server binaries (pg_dump/pg_restore/initdb/pg_ctl) not found." >&2
  exit 1
fi
export PATH="$PGBIN:$PATH"

SRC_DATA="$(mktemp -d)"
DST_DATA="$(mktemp -d)"
DUMP_DIR="$(mktemp -d)"
RUN=(); if [[ "$(id -u)" == "0" ]]; then chown postgres "$SRC_DATA" "$DST_DATA"; RUN=(runuser -u postgres --); fi

cleanup() {
  ${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$SRC_DATA" -m immediate stop >/dev/null 2>&1 || true
  ${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$DST_DATA" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$SRC_DATA" "$DST_DATA" "$DUMP_DIR"
}
trap cleanup EXIT

echo "1. Bootstrapping clean source Postgres cluster..."
${RUN[@]+"${RUN[@]}"} "$PGBIN/initdb" -D "$SRC_DATA" -U postgres --auth=trust >/dev/null
${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$SRC_DATA" -o "-k $SRC_DATA -p 54331 -c listen_addresses=''" -l "$SRC_DATA/log" start >/dev/null
SRC_URL="postgresql://postgres@/postgres?host=$SRC_DATA&port=54331"

psql "$SRC_URL" -v ON_ERROR_STOP=1 -q -X -f "$HERE/stub/supabase_stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  psql "$SRC_URL" -v ON_ERROR_STOP=1 -q -X -f "$f"
done

echo "2. Taking custom-format pg_dump backups (matching .github/workflows/db-backup.yml)..."
"$PGBIN/pg_dump" "$SRC_URL" \
  --schema=public --schema=private --format=custom --file="$DUMP_DIR/mediq-schema-data.dump"
"$PGBIN/pg_dump" "$SRC_URL" \
  --data-only --schema=auth --table=auth.users --format=custom --file="$DUMP_DIR/auth-users.dump"

ls -lh "$DUMP_DIR"

echo "3. Bootstrapping fresh destination Postgres cluster & restoring..."
${RUN[@]+"${RUN[@]}"} "$PGBIN/initdb" -D "$DST_DATA" -U postgres --auth=trust >/dev/null
${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$DST_DATA" -o "-k $DST_DATA -p 54332 -c listen_addresses=''" -l "$DST_DATA/log" start >/dev/null
DST_URL="postgresql://postgres@/postgres?host=$DST_DATA&port=54332"

psql "$DST_URL" -v ON_ERROR_STOP=1 -q -X -f "$HERE/stub/supabase_stub.sql"
# Drop empty default public schema so `CREATE SCHEMA public` in custom dump restores cleanly.
psql "$DST_URL" -v ON_ERROR_STOP=1 -q -X -c "drop schema if exists public, private cascade;"
"$PGBIN/pg_restore" -d "$DST_URL" --exit-on-error --no-owner "$DUMP_DIR/mediq-schema-data.dump"
psql "$DST_URL" -v ON_ERROR_STOP=1 -q -X -c "grant usage on schema public to anon, authenticated, service_role;"
"$PGBIN/pg_restore" -d "$DST_URL" --exit-on-error --data-only --no-owner "$DUMP_DIR/auth-users.dump"

# Cross-schema auth.users trigger and cluster event trigger are excluded from schema-scoped pg_dump
# (--schema=public --schema=private) and must always be re-attached during logical recovery.
psql "$DST_URL" -v ON_ERROR_STOP=1 -q -X <<'SQL'
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

drop event trigger if exists mediq_enforce_rls;
create event trigger mediq_enforce_rls on ddl_command_end
  when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  execute function private.enforce_rls_on_new_tables();
SQL

echo "4. Executing full 001..008 RLS & security test suite on RESTORED database..."
for t in "$HERE"/[0-9]*.sql; do
  echo "  restored-test: $(basename "$t")"
  psql "$DST_URL" -v ON_ERROR_STOP=1 -q -X -o /dev/null -f "$t" 2>&1 | sed -E 's/^psql:[^ ]+ NOTICE:  /    /; s/^NOTICE:  /    /'
  [[ ${PIPESTATUS[0]} -eq 0 ]] || { echo "RESTORE PARITY CHECK FAILED on $(basename "$t")"; exit 1; }
done

echo "BACKUP & RESTORE VERIFICATION PASSED"
