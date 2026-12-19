#!/bin/sh
# Runs schema.sql (twice, it must be re-runnable) and the rule tests in a fresh database.
# Needs a PostgreSQL server you can reach with psql; set PGHOST/PGUSER etc. as usual.
set -e
cd "$(dirname "$0")/../.."
DB=rmh_test_$$
createdb "$DB"
trap 'dropdb "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/stubs.sql
PGOPTIONS='--client-min-messages=warning' psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/schema.sql
PGOPTIONS='--client-min-messages=warning' psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/schema.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f tests/db/rules.test.sql
