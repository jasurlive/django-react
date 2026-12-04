#!/usr/bin/env bash
# Run the Django backend (http://localhost:8000) and the Vite frontend
# (http://localhost:1212) together. Ctrl+C stops both.
#
# First run sets things up: creates back/.venv, installs Python and npm
# dependencies, copies .env.example -> .env, applies migrations and creates
# the login superuser from SUPERUSER_* in back/.env.
#
# Usage: ./run-app.sh            # backend + frontend
#        ./run-app.sh back       # backend only
#        ./run-app.sh front      # frontend only

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$ROOT/back"
FRONT="$ROOT/front"
MODE="${1:-all}"

case "$MODE" in
  all|back|front) ;;
  *) echo "Usage: $0 [all|back|front]" >&2; exit 1 ;;
esac

PYTHON="$(command -v python3 || command -v python || true)"

setup_back() {
  cd "$BACK"
  if [[ ! -x .venv/bin/python ]]; then
    [[ -n "$PYTHON" ]] || { echo "python3 not found" >&2; exit 1; }
    echo "==> Creating back/.venv"
    rm -rf .venv
    "$PYTHON" -m venv .venv
    .venv/bin/pip install --upgrade pip -q
  fi
  # (Re)install when requirements.txt changed since the last successful install.
  if [[ ! -f .venv/.installed || requirements.txt -nt .venv/.installed ]]; then
    echo "==> Installing backend dependencies"
    .venv/bin/pip install -r requirements.txt
    touch .venv/.installed
  fi
  if [[ ! -f .env && -f .env.example ]]; then
    echo "==> Creating back/.env from .env.example (set SECRET_KEY there)"
    cp .env.example .env
  fi
  echo "==> Applying migrations"
  .venv/bin/python manage.py migrate --noinput
  # login account from SUPERUSER_* in back/.env (only created once, never overwritten)
  .venv/bin/python manage.py ensure_superuser
}

setup_front() {
  cd "$FRONT"
  command -v npm >/dev/null || { echo "npm not found" >&2; exit 1; }
  # (Re)install when node_modules is missing or package files changed since.
  if [[ ! -f node_modules/.package-lock.json || package.json -nt node_modules/.package-lock.json \
        || package-lock.json -nt node_modules/.package-lock.json ]]; then
    echo "==> Installing frontend dependencies"
    npm install
  fi
  if [[ ! -f .env && -f .env.example ]]; then
    echo "==> Creating front/.env from .env.example"
    cp .env.example .env
  fi
}

PIDS=()
cleanup() {
  trap - INT TERM EXIT
  echo
  echo "==> Stopping..."
  for pid in "${PIDS[@]}"; do
    kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true
  done
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

# Run each server in its own process group so Ctrl+C / exit kills its children too.
set -m

if [[ "$MODE" == all || "$MODE" == back ]]; then
  setup_back
  echo "==> Backend:  http://localhost:8000"
  (cd "$BACK" && exec .venv/bin/python manage.py runserver) &
  PIDS+=($!)
fi

if [[ "$MODE" == all || "$MODE" == front ]]; then
  setup_front
  echo "==> Frontend: http://localhost:1212"
  (cd "$FRONT" && exec npm run dev) &
  PIDS+=($!)
fi

# Exit when any server stops; the trap then stops the other.
wait -n
