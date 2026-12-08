#!/usr/bin/env bash
# Copy all data from SQLite (back/db.sqlite3) into PostgreSQL.
#
# The PostgreSQL credentials come from back/.env, the real one (PGHOST, PGPORT, PGDATABASE,
# PGUSER, PGPASSWORD, PGSSLMODE); never from .env.example. Create back/.env first.
#
#   1. create the empty database on the PostgreSQL server
#   2. put its PG* values in back/.env
#   3. back/sqlite2postgres.sh     (or ./sqlite2postgres.sh from back/)
#
# What it does: checks it can connect, creates the tables (migrate), refuses if PostgreSQL
# already holds data (FORCE=1 empties it first), copies every row (users, logins, pages,
# fields, records, uploads' metadata, visits, ...), then compares the row counts table by table.
# back/db.sqlite3 keeps its rows (it is only brought up to the current migrations): it stays as a backup.
# Uploaded files stay where they are (back/media), only their rows move.
#
# From then on the app uses PostgreSQL, because PGHOST is set in back/.env.
# On a server installed with install-linux.sh: restart the backend afterwards
# (sudo systemctl restart <name>-backend).
#
# Usage: back/sqlite2postgres.sh            # copy into an empty PostgreSQL database
#        FORCE=1 back/sqlite2postgres.sh    # delete what PostgreSQL holds first, then copy

set -euo pipefail

BACK="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$BACK/.env"
SQLITE="$BACK/db.sqlite3"
DUMP=".sqlite2postgres.json"   # in back/, removed at the end (it holds password hashes)

env_value() {  # KEY's value from back/.env ("" if missing)
  local v
  v="$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | tr -d '\r')"
  v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
  echo "$v"
}

# ---------------------------------------------------------------- checks

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing back/.env: create it first, with your PostgreSQL credentials, then run this again:" >&2
  echo "  cp back/.env.example back/.env    # then set SECRET_KEY and PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD, PGSSLMODE" >&2
  exit 1
fi
missing=()
for k in PGHOST PGDATABASE PGUSER PGPASSWORD; do [[ -n "$(env_value "$k")" ]] || missing+=("$k"); done
if (( ${#missing[@]} )); then
  echo "Set these in back/.env first (your PostgreSQL server): ${missing[*]}" >&2
  echo "PGHOST empty means the app uses SQLite, so there is nothing to copy into." >&2
  exit 1
fi
[[ -f "$SQLITE" ]] || { echo "No SQLite database to copy: $SQLITE does not exist." >&2; exit 1; }

if [[ -x "$BACK/.venv/bin/python" ]]; then PY="$BACK/.venv/bin/python"
elif [[ -x "$BACK/.venv/Scripts/python.exe" ]]; then PY="$BACK/.venv/Scripts/python.exe"
else echo "No back/.venv yet: run ./run-app.sh back from the project root (local) or install-linux.sh (server) once first." >&2; exit 1
fi

cd "$BACK"
export PYTHONUTF8=1   # Windows: read and write the dump as UTF-8
trap 'rm -f "$DUMP"' EXIT

# the same manage.py, pointed at SQLite: an empty PGHOST in the environment wins over back/.env
on_sqlite()   { PGHOST="" "$PY" manage.py "$@"; }
on_postgres() { "$PY" manage.py "$@"; }

# rows per table; tables Django fills itself (content types, permissions) and sessions are left out
COUNT_ROWS='
from django.apps import apps
skip = {"contenttypes.contenttype", "auth.permission", "sessions.session"}
for m in sorted(apps.get_models(), key=lambda m: m._meta.label_lower):
    if m._meta.label_lower not in skip:
        print(m._meta.label_lower, m._default_manager.count())
'

DB_DESC="$(env_value PGUSER)@$(env_value PGHOST):$(env_value PGPORT | sed 's/^$/5432/')/$(env_value PGDATABASE)"
echo "==> From  SQLite      back/db.sqlite3"
echo "    To    PostgreSQL  $DB_DESC (sslmode $(env_value PGSSLMODE | sed 's/^$/prefer/'))"

echo "==> Connecting to PostgreSQL"
on_postgres shell -v 0 -c 'from django.db import connection; connection.ensure_connection(); print("    connected, server version", connection.pg_version)' \
  || { echo "Can't connect with the PG* values in back/.env (see the error above)." >&2; exit 1; }

echo "==> SQLite: bringing its tables up to date (migrate), so both sides have the same columns"
on_sqlite migrate --noinput -v 0

echo "==> PostgreSQL: creating the tables (migrate)"
on_postgres migrate --noinput -v 0

TARGET_ROWS="$(on_postgres shell -v 0 -c "$COUNT_ROWS" | awk '{s += $2} END {print s + 0}')"
if (( TARGET_ROWS > 0 )); then
  if [[ -z "${FORCE:-}" ]]; then
    echo "PostgreSQL already holds $TARGET_ROWS rows. Nothing was copied." >&2
    echo "To replace them with the SQLite data: FORCE=1 back/sqlite2postgres.sh" >&2
    exit 1
  fi
  echo "==> FORCE=1: deleting the $TARGET_ROWS rows PostgreSQL holds"
  on_postgres flush --noinput
fi

echo "==> Reading SQLite"
on_sqlite dumpdata --natural-foreign --natural-primary \
  -e contenttypes -e auth.permission -e sessions -o "$DUMP" -v 0

echo "==> Writing PostgreSQL"
on_postgres loaddata "$DUMP" -v 1   # also moves the id counters past the copied ids

echo "==> Comparing row counts"
diff_out="$(diff <(on_sqlite shell -v 0 -c "$COUNT_ROWS") <(on_postgres shell -v 0 -c "$COUNT_ROWS") || true)"
if [[ -n "$diff_out" ]]; then
  echo "Row counts differ (< SQLite, > PostgreSQL):" >&2
  echo "$diff_out" >&2
  exit 1
fi
on_postgres shell -v 0 -c "$COUNT_ROWS" | awk '{printf "    %-28s %s\n", $1, $2}'

echo
echo "Done: the data is in PostgreSQL, and the app uses it now (PGHOST is set in back/.env)."
echo "back/db.sqlite3 was not changed, keep it as a backup."
echo "On the server: sudo systemctl restart <name>-backend   (local: restart ./run-app.sh)"
