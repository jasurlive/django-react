#!/usr/bin/env bash
# Remove what install-linux.sh set up, so the next install-linux.sh starts fresh.
#
# Where the names come from (the same places install-linux.sh writes them):
#   NAME            NAME=... on the command line, else .install.env (the installer's saved answers),
#                   else the systemd unit <name>-backend.service whose WorkingDirectory is this repo's back/,
#                   else it asks
#   FRONTEND_PORT   back/.env (for the firewall rule)
#
# Removed:  <name>-backend.service, the nginx site <name>-frontend, /etc/ssl/<name>,
#           the ufw rule for FRONTEND_PORT, .install.env (so the next install asks again),
#           and what the install built: back/.venv, back/staticfiles, front/node_modules, front/dist
# Kept:     back/.env, the database and back/media (uploaded files), unless PURGE=1
#           (PURGE=1 deletes back/.env, the SQLite file and the uploaded files; a PostgreSQL database is
#           never dropped, do that yourself: dropdb <name>)
# Not touched: system packages (nginx, Node.js, Python), they may serve other apps.
#
# Usage: sudo bash uninstall-linux.sh              # asks before removing
#        sudo YES=1 bash uninstall-linux.sh        # no question
#        sudo PURGE=1 bash uninstall-linux.sh      # also delete back/.env, database file, uploads
#        sudo NAME=myapp bash uninstall-linux.sh   # when .install.env is gone and the name can't be found

set -euo pipefail
trap 'echo >&2; echo "uninstall-linux.sh stopped: line $LINENO failed: $BASH_COMMAND" >&2' ERR

[[ $EUID -eq 0 ]] || exec sudo bash "$0" "$@"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$ROOT/back"
FRONT="$ROOT/front"
CONFIG="$ROOT/.install.env"
ENV_FILE="$BACK/.env"

step() { echo; echo "==> $*"; }

# KEY's value from an env file ("" if the file or key is missing). Same as install-linux.sh.
env_value() {
  local v
  [[ -f "$1" ]] || return 0
  v="$(sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d '\r')"
  v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
  echo "$v"
}

# ---------------------------------------------------------------- which install

if [[ -z "${NAME:-}" && -f "$CONFIG" ]]; then
  NAME="$(env_value "$CONFIG" NAME)"
  [[ -z "$NAME" ]] || echo "Name from $CONFIG: $NAME"
fi
if [[ -z "${NAME:-}" ]]; then
  # the installer writes WorkingDirectory=<repo>/back into the unit
  unit="$(grep -lx "WorkingDirectory=$BACK" /etc/systemd/system/*-backend.service 2>/dev/null | head -n 1 || true)"
  if [[ -n "$unit" ]]; then
    NAME="$(basename "$unit" -backend.service)"
    echo "Name from $unit: $NAME"
  fi
fi
if [[ -z "${NAME:-}" ]]; then
  read -rp "Service name used at install (the <name> in <name>-backend): " NAME
fi
[[ "$NAME" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "Service name: lowercase letters, digits and - only, got: '$NAME'" >&2; exit 1; }

BACKEND_SERVICE="$NAME-backend"
FRONTEND_SITE="$NAME-frontend"
UNIT="/etc/systemd/system/$BACKEND_SERVICE.service"
NGINX_CONF="/etc/nginx/sites-available/$FRONTEND_SITE"
NGINX_LINK="/etc/nginx/sites-enabled/$FRONTEND_SITE"
CERT_DIR="/etc/ssl/$NAME"
FRONTEND_PORT="$(env_value "$ENV_FILE" FRONTEND_PORT)"

# the data files PURGE=1 deletes (same defaults as back/config/settings.py)
data_path() {  # data_path KEY DEFAULT: the path from back/.env, relative ones taken from back/
  local v; v="$(env_value "$ENV_FILE" "$1")"; v="${v:-$2}"
  [[ "$v" == /* ]] && echo "$v" || echo "$BACK/$v"
}
SQLITE_FILE="$BACK/db.sqlite3"
FILES_DIR="$(data_path MEDIA_ROOT media)"
PGHOST_SET="$(env_value "$ENV_FILE" PGHOST)"
PGDATABASE="$(env_value "$ENV_FILE" PGDATABASE)"

if [[ ! -f "$UNIT" && ! -e "$NGINX_CONF" && ! -e "$NGINX_LINK" && ! -d "$CERT_DIR" ]]; then
  echo "Nothing installed under the name '$NAME' (no $UNIT, no nginx site $FRONTEND_SITE)."
  echo "Wrong name? Run: sudo NAME=<name> bash uninstall-linux.sh"
  echo "Continuing removes only the local build files${PURGE:+ and data}."
fi

echo
echo "  remove    $BACKEND_SERVICE.service, nginx site $FRONTEND_SITE, $CERT_DIR"
[[ -z "$FRONTEND_PORT" ]] || echo "            ufw rule for port $FRONTEND_PORT (if it is there)"
echo "            $CONFIG, back/.venv, back/staticfiles, front/node_modules, front/dist"
if [[ -n "${PURGE:-}" ]]; then
  echo "  DELETE    back/.env, $SQLITE_FILE, $FILES_DIR   (PURGE=1, cannot be undone)"
else
  echo "  keep      back/.env, the database, $FILES_DIR   (PURGE=1 to delete them too)"
fi
if [[ -z "${YES:-}" ]]; then
  read -rp "Go on? [y/N] " ok
  [[ "${ok:-n}" =~ ^[Yy] ]] || exit 0
fi

# ---------------------------------------------------------------- services

step "Backend: $BACKEND_SERVICE.service"
if [[ -f "$UNIT" ]] || systemctl list-unit-files -q "$BACKEND_SERVICE.service" 2>/dev/null | grep -q .; then
  systemctl disable --now "$BACKEND_SERVICE" 2>/dev/null || true
  rm -f "$UNIT"
  systemctl daemon-reload
  systemctl reset-failed "$BACKEND_SERVICE" 2>/dev/null || true
  echo "    stopped and removed"
else
  echo "    not installed"
fi

step "Frontend: nginx site $FRONTEND_SITE"
if [[ -e "$NGINX_CONF" || -L "$NGINX_LINK" || -e "$NGINX_LINK" ]]; then
  rm -f "$NGINX_LINK" "$NGINX_CONF"
  if command -v nginx >/dev/null; then
    if nginx -t 2>/dev/null; then
      systemctl reload nginx 2>/dev/null || true
      echo "    removed, nginx reloaded (nginx itself stays installed)"
    else
      echo "    removed, but nginx -t now fails because of another site: check with sudo nginx -t" >&2
    fi
  fi
else
  echo "    not installed"
fi

step "HTTPS certificate $CERT_DIR"
if [[ -d "$CERT_DIR" ]]; then rm -rf "$CERT_DIR"; echo "    removed"; else echo "    none"; fi

if [[ -n "$FRONTEND_PORT" ]] && command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  step "Firewall: port $FRONTEND_PORT"
  # another nginx site still listening there keeps the rule
  other="$(grep -lE "^\s*listen\s+([^;]*:)?$FRONTEND_PORT\b" /etc/nginx/sites-enabled/* 2>/dev/null | head -n 1 || true)"
  if [[ -n "$other" ]]; then
    echo "    kept: $other still uses port $FRONTEND_PORT"
  elif ufw status | grep -qE "^$FRONTEND_PORT/tcp\b"; then
    ufw delete allow "$FRONTEND_PORT/tcp" >/dev/null
    echo "    rule removed"
  else
    echo "    no rule"
  fi
fi

# ---------------------------------------------------------------- local files

step "Saved answers and build files"
rm -f "$CONFIG"
rm -rf "$BACK/.venv" "$BACK/staticfiles" "$FRONT/node_modules" "$FRONT/dist"
echo "    removed .install.env (the next install asks again), the venv, node_modules and builds"

if [[ -n "${PURGE:-}" ]]; then
  step "Data (PURGE=1)"
  rm -f "$SQLITE_FILE" "$SQLITE_FILE-journal" "$SQLITE_FILE-wal" "$SQLITE_FILE-shm"
  rm -rf "$FILES_DIR"
  rm -f "$ENV_FILE"
  echo "    deleted back/.env, $SQLITE_FILE, $FILES_DIR"
  if [[ -n "$PGHOST_SET" ]]; then
    echo "    PostgreSQL database ${PGDATABASE:-?} on $PGHOST_SET was NOT dropped. To start empty:"
    echo "      dropdb -h $PGHOST_SET ${PGDATABASE:-<database>} && createdb -h $PGHOST_SET ${PGDATABASE:-<database>}"
  fi
fi

echo
echo "Done. '$NAME' is uninstalled."
if [[ -n "${PURGE:-}" ]]; then
  echo "  Fresh install: cp back/.env.example back/.env && nano back/.env && sudo bash install-linux.sh"
else
  echo "  Fresh install: sudo bash install-linux.sh   (asks name, description and domain again; keeps back/.env and data)"
fi
