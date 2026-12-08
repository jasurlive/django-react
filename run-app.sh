#!/usr/bin/env bash
# LOCAL TESTING ONLY: run the Django dev server and the Vite dev server together.
# For a real server use install-linux.sh (daphne + nginx as services).
#
#   backend   http://localhost:BACKEND_PORT   (manage.py runserver, DEBUG on)
#   frontend  http://localhost:FRONTEND_PORT  (vite dev server, talks to the backend above)
#
# Ports come from back/.env (BACKEND_PORT, FRONTEND_PORT; default 8000 and 1212).
#
# Ctrl+C, closing the terminal, or one server crashing stops everything, the whole process
# tree (runserver's reloader, vite's workers), and waits until both ports are free again.
# If an earlier run was killed hard (kill -9, a crash), its leftovers are stopped on the next start.
#
# Needs back/.env (and front/.env for the frontend) written by you: it stops and says so if
# one is missing, it never copies .env.example. First run then sets things up: creates
# back/.venv, installs Python and npm dependencies, applies migrations and creates the
# login superuser from SUPERUSER_* in back/.env.
#
# Usage: ./run-app.sh            # backend + frontend
#        ./run-app.sh back       # backend only
#        ./run-app.sh front      # frontend only (uses VITE_API_URL from front/.env)

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$ROOT/back"
FRONT="$ROOT/front"
MODE="${1:-all}"
PIDFILE="$ROOT/.run-app.pids"   # what this run started, so a later run can clean up after a hard kill

case "$MODE" in
  all|back|front) ;;
  *) echo "Usage: $0 [all|back|front]" >&2; exit 1 ;;
esac

# Git Bash / MSYS / Cygwin on Windows: python and node are Windows programs, signals don't reach
# their children, so whole trees are stopped with taskkill instead.
WINDOWS=""
[[ "$OSTYPE" == msys* || "$OSTYPE" == cygwin* ]] && WINDOWS=1

# ---------------------------------------------------------------- .env and ports

env_value() {  # KEY's value from an env file ("" if the file or key is missing)
  local v
  [[ -f "$1" ]] || return 0
  v="$(sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d '\r')"
  v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
  echo "$v"
}

# The .env files are yours to write, never copied from .env.example by this script.
need_env() {  # need_env FILE EXAMPLE
  [[ -f "$1" ]] && return 0
  echo "Missing ${1#"$ROOT"/}: create it first, then run this again." >&2
  echo "  cp ${2#"$ROOT"/} ${1#"$ROOT"/}    # then fill in your values" >&2
  exit 1
}
need_env "$BACK/.env" "$BACK/.env.example"
[[ "$MODE" == back ]] || need_env "$FRONT/.env" "$FRONT/.env.example"
[[ -n "$(env_value "$BACK/.env" SECRET_KEY)" ]] || { echo "SECRET_KEY is empty in back/.env: set it (any long random string)." >&2; exit 1; }

port_from_env() {
  local v; v="$(env_value "$BACK/.env" "$1")"; v="${v:-$2}"
  [[ "$v" =~ ^[0-9]+$ && "$v" -ge 1 && "$v" -le 65535 ]] || { echo "$1 in back/.env must be a port number, got: $v" >&2; exit 1; }
  echo "$v"
}
BACKEND_PORT="$(port_from_env BACKEND_PORT 8000)"
FRONTEND_PORT="$(port_from_env FRONTEND_PORT 1212)"
[[ "$BACKEND_PORT" != "$FRONTEND_PORT" ]] || { echo "BACKEND_PORT and FRONTEND_PORT in back/.env must differ (both $BACKEND_PORT)" >&2; exit 1; }

# "localhost": vite may listen on ::1 only, bash tries every address localhost has
port_busy() { (exec 3<>"/dev/tcp/localhost/$1") 2>/dev/null; }

port_holder() {  # best effort: who listens on a port
  if [[ -n "$WINDOWS" ]]; then
    local pid
    pid="$(netstat -ano 2>/dev/null | tr -d '\r' | awk -v p=":$1" '$2 ~ p"$" && $4 == "LISTENING" {print $5; exit}')"
    [[ -n "$pid" ]] && echo "$(tasklist //FI "PID eq $pid" //NH 2>/dev/null | awk 'NF {print $1; exit}') (Windows PID $pid)"
  elif command -v ss >/dev/null; then
    ss -Hltnp "sport = :$1" 2>/dev/null | grep -o 'users:(([^)]*' | head -n 1 | sed 's/users:((//'
  elif command -v lsof >/dev/null; then
    lsof -nP -iTCP:"$1" -sTCP:LISTEN 2>/dev/null | awk 'NR == 2 {print $1 " (PID " $2 ")"}'
  fi
  return 0
}

# ---------------------------------------------------------------- stopping process trees

# Stop the whole tree under a process we started. On Linux/macOS each server runs in its own
# process group (set -m below), so killing the group gets the reloader and workers too.
kill_tree() {  # kill_tree PID [WINPID]
  local pid=$1 winpid=${2:-}
  if [[ -n "$WINDOWS" ]]; then
    [[ -n "$winpid" ]] || winpid="$(cat "/proc/$pid/winpid" 2>/dev/null || true)"
    [[ -n "$winpid" ]] && taskkill //F //T //PID "$winpid" >/dev/null 2>&1
    kill "$pid" 2>/dev/null
  else
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
  fi
  return 0
}

kill_tree_hard() {
  [[ -n "$WINDOWS" ]] && return 0   # taskkill //F already was
  kill -KILL -- "-$1" 2>/dev/null || kill -KILL "$1" 2>/dev/null || true
}

# Leftovers of an earlier run that was killed hard. Only processes that still look like ours
# (python running runserver, node running vite) are touched, in case the PID was reused.
cleanup_stale() {
  [[ -f "$PIDFILE" ]] || return 0
  local pid winpid what
  while read -r pid winpid; do
    [[ -n "$pid" ]] || continue
    if [[ -n "$WINDOWS" ]]; then
      [[ -n "$winpid" && "$winpid" != - ]] || continue
      what="$(tasklist //FI "PID eq $winpid" //NH 2>/dev/null | awk 'NF {print tolower($1); exit}')"
      [[ "$what" == python*.exe || "$what" == node.exe ]] || continue
      echo "==> Stopping a leftover from an earlier run: $what (Windows PID $winpid)"
      taskkill //F //T //PID "$winpid" >/dev/null 2>&1 || true
    else
      what="$(ps -o args= -p "$pid" 2>/dev/null || true)"
      [[ "$what" == *runserver* || "$what" == *vite* ]] || continue
      echo "==> Stopping a leftover from an earlier run: $what (PID $pid)"
      kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
      sleep 1
      kill -KILL -- "-$pid" 2>/dev/null || true
    fi
  done < "$PIDFILE"
  rm -f "$PIDFILE"
}

wait_ports_free() {  # up to ~5 s
  local i p busy
  for i in 1 2 3 4 5 6 7 8 9 10; do
    busy=""
    for p in "$@"; do port_busy "$p" && busy=1; done
    [[ -z "$busy" ]] && return 0
    sleep 0.5
  done
  return 1
}

# ---------------------------------------------------------------- setup

PYTHON="$(command -v python3 || command -v python || command -v py || true)"
if [[ -n "$WINDOWS" ]]; then VENV_PY="$BACK/.venv/Scripts/python.exe"; else VENV_PY="$BACK/.venv/bin/python"; fi

setup_back() {
  cd "$BACK"
  if [[ ! -x "$VENV_PY" ]]; then
    [[ -n "$PYTHON" ]] || { echo "python3 not found" >&2; exit 1; }
    echo "==> Creating back/.venv"
    rm -rf .venv
    "$PYTHON" -m venv .venv
    "$VENV_PY" -m pip install --upgrade pip -q
  fi
  # (Re)install when requirements.txt changed since the last successful install.
  if [[ ! -f .venv/.installed || requirements.txt -nt .venv/.installed ]]; then
    echo "==> Installing backend dependencies"
    "$VENV_PY" -m pip install -r requirements.txt
    touch .venv/.installed
  fi
  echo "==> Applying migrations"
  "$VENV_PY" manage.py migrate --noinput
  # login account from SUPERUSER_* in back/.env (only created once, never overwritten)
  "$VENV_PY" manage.py ensure_superuser
}

setup_front() {
  cd "$FRONT"
  command -v node >/dev/null || { echo "node not found" >&2; exit 1; }
  # (Re)install when node_modules is missing or package files changed since.
  if [[ ! -f node_modules/.package-lock.json || package.json -nt node_modules/.package-lock.json \
        || package-lock.json -nt node_modules/.package-lock.json ]]; then
    echo "==> Installing frontend dependencies"
    npm install
  fi
}

# ---------------------------------------------------------------- run

cleanup_stale

PORTS=()
[[ "$MODE" == front ]] || PORTS+=("$BACKEND_PORT")
[[ "$MODE" == back ]]  || PORTS+=("$FRONTEND_PORT")
for p in "${PORTS[@]}"; do
  if port_busy "$p"; then
    holder="$(port_holder "$p")"
    echo "Port $p is already in use${holder:+ by $holder}." >&2
    echo "Stop that program, or set another BACKEND_PORT / FRONTEND_PORT in back/.env." >&2
    exit 1
  fi
done

PIDS=()
STOPPING=""
cleanup() {
  [[ -z "$STOPPING" ]] || return 0
  STOPPING=1
  trap - INT TERM HUP EXIT
  set +e   # stopping must never give up half way (a taskkill or kill that fails is fine)
  echo
  echo "==> Stopping..."
  local pid
  for pid in ${PIDS[@]+"${PIDS[@]}"}; do kill_tree "$pid"; done
  if ! wait_ports_free "${PORTS[@]}"; then
    for pid in ${PIDS[@]+"${PIDS[@]}"}; do kill_tree_hard "$pid"; done
    wait_ports_free "${PORTS[@]}" || echo "Some port is still busy: $(for p in "${PORTS[@]}"; do port_busy "$p" && echo -n "$p "; done)" >&2
  fi
  wait 2>/dev/null || true
  rm -f "$PIDFILE"
  echo "==> Stopped, ports ${PORTS[*]} are free."
}
# INT = Ctrl+C, HUP = the terminal was closed, TERM = kill, EXIT = anything else (an error, a server quit)
trap 'cleanup; exit 130' INT TERM HUP
trap cleanup EXIT

# Each server in its own process group, so stopping it stops its children too.
set -m

remember() {  # PID [WINPID] -> the pidfile, for cleanup_stale after a hard kill
  local winpid=-
  [[ -n "$WINDOWS" ]] && winpid="$(cat "/proc/$1/winpid" 2>/dev/null || echo -)"
  echo "$1 $winpid" >> "$PIDFILE"
}

if [[ "$MODE" == all || "$MODE" == back ]]; then
  setup_back
  echo "==> Backend:  http://localhost:$BACKEND_PORT"
  # Local settings for this run only, back/.env is not changed: debug on, and the dev frontend's
  # address allowed whatever FRONTEND_PORT is.
  (
    cd "$BACK"
    export DEBUG=True
    export ALLOWED_HOSTS="127.0.0.1,localhost"
    export CORS_ALLOWED_ORIGINS="http://localhost:$FRONTEND_PORT,http://127.0.0.1:$FRONTEND_PORT"
    export CSRF_TRUSTED_ORIGINS="$CORS_ALLOWED_ORIGINS"
    export FRONTEND_URL="http://localhost:$FRONTEND_PORT/"
    exec "$VENV_PY" manage.py runserver "127.0.0.1:$BACKEND_PORT"
  ) &
  PIDS+=($!); sleep 0.5; remember "$!"
fi

if [[ "$MODE" == all || "$MODE" == front ]]; then
  setup_front
  echo "==> Frontend: http://localhost:$FRONTEND_PORT"
  (
    cd "$FRONT"
    # with the backend started here, point the frontend at it (beats front/.env for this run)
    [[ "$MODE" == all ]] && export VITE_API_URL="http://localhost:$BACKEND_PORT/api"
    # vite itself, not through npm: one process less between us and the port.
    # --strictPort: fail if the port is taken instead of quietly picking another one.
    if [[ -f node_modules/vite/bin/vite.js ]]; then
      exec node node_modules/vite/bin/vite.js --port "$FRONTEND_PORT" --strictPort
    fi
    exec npm run dev -- --port "$FRONTEND_PORT" --strictPort
  ) &
  PIDS+=($!); sleep 0.5; remember "$!"
fi

# Run until any server stops (or Ctrl+C / terminal closed); the trap then stops the rest.
while :; do
  for pid in "${PIDS[@]}"; do
    kill -0 "$pid" 2>/dev/null || { echo "==> A server stopped (PID $pid)."; exit 1; }
  done
  sleep 1 & wait $! || true   # "wait" returns at once on Ctrl+C, a plain sleep would not
done
