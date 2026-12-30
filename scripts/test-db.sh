#!/usr/bin/env bash
# Kör migrationen och pgTAP-testerna mot en lokal supabase/postgres i Docker.
# Användning: scripts/test-db.sh [--seed] [testfil ...]
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE="${TEST_DB_IMAGE:-supabase/postgres:17.12.0.013}"
NAME="winebar-testdb"
PORT="${TEST_DB_PORT:-54329}"
export PGPASSWORD=postgres
PSQL=(psql -h localhost -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)

SEED=0
if [[ "${1:-}" == "--seed" ]]; then SEED=1; shift; fi

if ! docker ps --format '{{.Names}}' | grep -qx "$NAME"; then
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  docker run -d --name "$NAME" -e POSTGRES_PASSWORD=postgres -p "$PORT:5432" "$IMAGE" >/dev/null
  for _ in $(seq 1 60); do
    "${PSQL[@]}" -d postgres -c 'select 1' >/dev/null 2>&1 && break
    sleep 1
  done
  sleep 3
fi

"${PSQL[@]}" -d postgres -c "drop database if exists test with (force)" -c "create database test template template0"
"${PSQL[@]}" -d test -f supabase/tests/_supabase_shim.sql
"${PSQL[@]}" -d test -c "create extension if not exists pgtap with schema extensions" >/dev/null
for f in supabase/migrations/*.sql; do "${PSQL[@]}" -d test -f "$f"; done
if [[ $SEED == 1 ]]; then "${PSQL[@]}" -d test -f supabase/seed.sql; fi

files=("$@")
if [[ ${#files[@]} -eq 0 ]]; then files=(supabase/tests/*.test.sql); fi

fail=0; total=0
for f in "${files[@]}"; do
  out=$("${PSQL[@]}" -d test -X -A -t -f "$f" 2>&1) || { echo "$out"; echo "FEL: $f avbröts"; fail=1; continue; }
  n_ok=$(grep -c '^ok ' <<<"$out" || true)
  n_bad=$(grep -c '^not ok' <<<"$out" || true)
  total=$((total + n_ok + n_bad))
  if [[ $n_bad -gt 0 ]] || grep -q '# Looks like' <<<"$out"; then
    echo "$out" | grep -E '^not ok|^#' ; echo "FAIL $f ($n_bad av $((n_ok+n_bad)))"; fail=1
  else
    echo "ok   $f ($n_ok tester)"
  fi
done
echo "Totalt $total tester, status: $([[ $fail == 0 ]] && echo GRÖNT || echo RÖTT)"
exit $fail
