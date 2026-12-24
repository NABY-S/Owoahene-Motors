#!/usr/bin/env bash
# Runs migrations and SQL tests in a throwaway local database (never a real project).
# Needs PostgreSQL 15+ and PG* variables for a superuser.
set -euo pipefail
cd "$(dirname "$0")/.."
db=owoahene_test
dropdb --if-exists "$db" && createdb "$db"
for f in local/auth_stub.sql migrations/*.sql tests/*.sql; do
  psql -X -q -v ON_ERROR_STOP=1 -d "$db" -f "$f" >/dev/null
done
dropdb "$db"
echo "Database tests passed"
