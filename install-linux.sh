#!/usr/bin/env bash
# Install the app on a Linux server (Debian / Ubuntu) as real services:
#
#   <name>-backend   systemd service: Django on daphne, 127.0.0.1:BACKEND_PORT
#   <name>-frontend  nginx site on FRONTEND_PORT: https (self-signed certificate), and http:// on the
#                    same port is redirected to https://; the built React app, /api /admin /static go to the backend
#   <name>-bot       (not yet)
#
# Ports come from back/.env (BACKEND_PORT, FRONTEND_PORT), nothing else is opened.
# HTTPS=False in back/.env serves plain http on FRONTEND_PORT instead.
# (run-app.sh is for local testing only; this is the server install.)
#
# Needs back/.env written by you first: it stops and says what to put there if it is missing
# (.env.example is never copied). First run asks for the service name, a description and the
# domain, then does the rest: system packages, Node.js, back/.venv, back/.env for production,
# migrations, admin login, frontend build, systemd, nginx, firewall.
#
# Run it again to update: it pulls the latest code from git, then reinstalls
# packages, migrates, rebuilds the frontend and restarts, with the same answers
# (saved in .install.env) and no questions. Kept: back/.env, the database
# (back/db.sqlite3 or Postgres) and uploaded files (back/media), none of them are in git.
#
# Usage: sudo bash install-linux.sh                    # install or update
#        sudo RECONFIGURE=1 bash install-linux.sh      # ask the questions again
#        sudo NO_PULL=1 bash install-linux.sh          # update from the files as they are, no git pull
#        sudo NAME=myapp DESCRIPTION="My app" DOMAIN=app.example.com YES=1 bash install-linux.sh

set -euo pipefail

# Never stop silently: say which line failed, and bring the backend back if this run stopped it.
on_error() {
  echo >&2
  echo "install-linux.sh stopped: line $1 failed: $2" >&2
  if [[ -n "${BACKEND_STOPPED:-}" ]]; then
    echo "Starting $BACKEND_SERVICE again (the version that was running before)." >&2
    systemctl start "$BACKEND_SERVICE" || true
  fi
}
trap 'on_error $LINENO "$BASH_COMMAND"' ERR

[[ $EUID -eq 0 ]] || exec sudo bash "$0" "$@"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$ROOT/back"
FRONT="$ROOT/front"
VENV="$BACK/.venv"

# The services run as the user who owns the code (the one who ran sudo), never root.
RUN_USER="$(stat -c %U "$ROOT")"
RUN_GROUP="$(id -gn "$RUN_USER")"
[[ "$RUN_USER" != root ]] || { echo "The code is owned by root. Clone it as a normal user and run this with sudo." >&2; exit 1; }

as_user() { sudo -u "$RUN_USER" -H "$@"; }
step() { echo; echo "==> $*"; }

# KEY's value from an env file ("" if the file or key is missing).
env_value() {
  local v
  [[ -f "$1" ]] || return 0
  v="$(sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d '\r')"
  v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
  echo "$v"
}

# Set KEY=VALUE in an env file: replace the line if it is there, else append it.
set_env() {
  local file=$1 key=$2 value=$3
  if grep -q "^$key=" "$file"; then
    KEY="$key" VALUE="$value" perl -i -pe 's/^\Q$ENV{KEY}\E=.*/$ENV{KEY}=$ENV{VALUE}/' "$file"
  else
    echo "$key=$value" >> "$file"
  fi
}

# ---------------------------------------------------------------- update the code

if [[ -z "${PULLED:-}" && -z "${NO_PULL:-}" && -d "$ROOT/.git" ]]; then
  step "Updating the code (git pull)"
  if ! as_user git -C "$ROOT" pull --ff-only; then
    echo >&2
    echo "git pull failed. Files changed on this server (git status):" >&2
    as_user git -C "$ROOT" status --short >&2
    echo "Commit or undo those changes, or update without pulling: sudo NO_PULL=1 bash install-linux.sh" >&2
    exit 1
  fi
  # The pull may have changed this script: carry on with the new version.
  exec env PULLED=1 bash "$ROOT/install-linux.sh" "$@"
fi

# ---------------------------------------------------------------- questions

# Answers from an earlier run. Delete the file (or RECONFIGURE=1) to be asked again.
CONFIG="$ROOT/.install.env"

if [[ -f "$CONFIG" && -z "${RECONFIGURE:-}" ]]; then
  # values given on the command line win over the saved ones
  CLI_NAME="${NAME:-}" CLI_DESCRIPTION="${DESCRIPTION:-}" CLI_DOMAIN="${DOMAIN-unset}"
  # shellcheck source=/dev/null
  source "$CONFIG"
  NAME="${CLI_NAME:-$NAME}"
  DESCRIPTION="${CLI_DESCRIPTION:-$DESCRIPTION}"
  [[ "$CLI_DOMAIN" == unset ]] || DOMAIN="$CLI_DOMAIN"
  YES="${YES:-1}"   # an update needs no confirmation
  echo "Updating with the saved answers ($CONFIG). To change them: sudo RECONFIGURE=1 bash install-linux.sh"
else
  ask() {  # ask VAR "question" "default"
    local var=$1 question=$2 default=$3 answer
    if [[ -n "${!var+set}" ]]; then return; fi   # already given as an env variable
    read -rp "$question [${default:-none}]: " answer
    printf -v "$var" '%s' "${answer:-$default}"
  }
  # on RECONFIGURE, the saved answers are the defaults
  # shellcheck source=/dev/null
  [[ -f "$CONFIG" ]] && { source "$CONFIG"; DEF_NAME="$NAME" DEF_DESC="$DESCRIPTION" DEF_DOMAIN="$DOMAIN"; unset NAME DESCRIPTION DOMAIN; }
  ask NAME        "Service name" "${DEF_NAME:-$(basename "$ROOT" | tr '[:upper:]_' '[:lower:]-')}"
  ask DESCRIPTION "Description"  "${DEF_DESC:-Django React app}"
  ask DOMAIN      "Domain or server IP (empty = answer on any address, - = clear it)" "${DEF_DOMAIN:-}"
  [[ "$DOMAIN" != - ]] || DOMAIN=""
fi

[[ "$NAME" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "Service name: lowercase letters, digits and - only, got: $NAME" >&2; exit 1; }

BACKEND_SERVICE="$NAME-backend"
FRONTEND_SITE="$NAME-frontend"
DIST="$FRONT/dist"            # nginx serves the build straight from here
STATIC="$BACK/staticfiles"    # and Django's collected static files from here
NGINX_CONF="/etc/nginx/sites-available/$FRONTEND_SITE"
UNIT="/etc/systemd/system/$BACKEND_SERVICE.service"

echo
echo "  backend   $BACKEND_SERVICE.service (systemd, daphne)"
echo "  frontend  $FRONTEND_SITE (nginx, $DIST)"
echo "  domain    ${DOMAIN:-any address}"
echo "  runs as   $RUN_USER"
if [[ -z "${YES:-}" ]]; then
  read -rp "Go on? [Y/n] " ok
  [[ "${ok:-y}" =~ ^[Yy] ]] || exit 0
fi

# back/.env is yours to write (secret key, passwords, database): never copied from .env.example.
# Checked before anything is installed. Below, only the server lines are set in it
# (DEBUG, hosts, static files, proxy); your own values are left as they are.
ENV_FILE="$BACK/.env"
new_key() { python3 -c 'import secrets; print(secrets.token_urlsafe(50))' 2>/dev/null || echo '<a long random string>'; }
if [[ ! -f "$ENV_FILE" ]]; then
  echo >&2
  echo "Missing back/.env: create it with your production values first, then run this again:" >&2
  echo "  cp back/.env.example back/.env && nano back/.env" >&2
  echo "  SECRET_KEY          a new random one, e.g. $(new_key)" >&2
  echo "  SUPERUSER_PASSWORD  your admin login" >&2
  echo "  SIMPLE_PASSWORDS    False on a real server (True accepts any password)" >&2
  echo "  PG*                 your PostgreSQL (PGHOST empty = SQLite in back/db.sqlite3)" >&2
  echo "  BACKEND_PORT, FRONTEND_PORT, HTTPS" >&2
  exit 1
fi
SECRET="$(env_value "$ENV_FILE" SECRET_KEY)"
if [[ -z "$SECRET" || "$SECRET" == replace-* || ${#SECRET} -lt 50 ]]; then
  # (Django refuses to start with DEBUG=False otherwise)
  echo "SECRET_KEY in back/.env is empty, too short or still the example's placeholder. Set a new random one, e.g.:" >&2
  echo "  SECRET_KEY=$(new_key)" >&2
  exit 1
fi

# remember the answers: the next run updates with them, no questions
printf '# install-linux.sh answers. Delete this file (or run with RECONFIGURE=1) to be asked again.\nNAME=%q\nDESCRIPTION=%q\nDOMAIN=%q\n' \
  "$NAME" "$DESCRIPTION" "$DOMAIN" > "$CONFIG"
chown "$RUN_USER:$RUN_GROUP" "$CONFIG"

# ---------------------------------------------------------------- system packages

step "Installing system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q python3 python3-venv python3-pip nginx curl ca-certificates perl openssl

python3 -c 'import sys; sys.exit(sys.version_info < (3, 12))' \
  || { echo "Python 3.12+ is needed (Django 6.1), this is $(python3 --version). Use Ubuntu 24.04+ / Debian 13+." >&2; exit 1; }

node_ok() { command -v node >/dev/null && node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>20||(a==20&&b>=19)?0:1)'; }
if ! node_ok; then
  step "Installing Node.js 22 (NodeSource)"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y -q nodejs
fi
node_ok || { echo "Node.js 20.19+ is needed, found: $(node --version 2>/dev/null || echo none)" >&2; exit 1; }

# ---------------------------------------------------------------- backend

step "Backend: virtualenv and packages"
[[ -x "$VENV/bin/python" ]] || as_user python3 -m venv "$VENV"
as_user "$VENV/bin/python" -m pip install --upgrade pip -q
as_user "$VENV/bin/python" -m pip install -r "$BACK/requirements.txt" -q

step "Backend: back/.env for production"
sed -i 's/\r$//' "$ENV_FILE"
set_env "$ENV_FILE" DEBUG False
set_env "$ENV_FILE" FRONTEND_URL /
set_env "$ENV_FILE" STATIC_ROOT "$STATIC"
# The ports: exactly what back/.env says.
port_from_env() {
  local v; v="$(env_value "$ENV_FILE" "$1")"
  [[ "$v" =~ ^[0-9]+$ && "$v" -ge 1 && "$v" -le 65535 ]] || { echo "$1 in back/.env must be a port number, got: '$v'" >&2; exit 1; }
  echo "$v"
}
BACKEND_PORT="$(port_from_env BACKEND_PORT)"
FRONTEND_PORT="$(port_from_env FRONTEND_PORT)"
[[ "$BACKEND_PORT" != "$FRONTEND_PORT" ]] || { echo "BACKEND_PORT and FRONTEND_PORT in back/.env must differ (both $BACKEND_PORT)" >&2; exit 1; }
# HTTPS on FRONTEND_PORT: added as True if the line is missing; False = plain http
grep -q '^HTTPS=' "$ENV_FILE" || { printf '\n# install-linux.sh: https on FRONTEND_PORT (self-signed certificate), http:// there redirects to it. False = plain http\nHTTPS=True\n' >> "$ENV_FILE"; echo "    added HTTPS=True to back/.env"; }
case "$(env_value "$ENV_FILE" HTTPS | tr '[:upper:]' '[:lower:]')" in
  true|1|yes|on)   USE_HTTPS=1; SCHEME=https; DEFAULT_PORT=443 ;;
  false|0|no|off)  USE_HTTPS="";  SCHEME=http;  DEFAULT_PORT=80 ;;
  *) echo "HTTPS in back/.env must be True or False, got: $(env_value "$ENV_FILE" HTTPS)" >&2; exit 1 ;;
esac
PORT_SUFFIX=""; [[ "$FRONTEND_PORT" == "$DEFAULT_PORT" ]] || PORT_SUFFIX=":$FRONTEND_PORT"
# Django's https-only parts (redirect, secure cookies, HSTS) follow it: on plain http they would lock you out
if [[ -n "$USE_HTTPS" ]]; then set_env "$ENV_FILE" SECURE_SSL_REDIRECT True; else set_env "$ENV_FILE" SECURE_SSL_REDIRECT False; fi

if [[ -n "$DOMAIN" ]]; then
  set_env "$ENV_FILE" ALLOWED_HOSTS "$DOMAIN,127.0.0.1,localhost"
  set_env "$ENV_FILE" CSRF_TRUSTED_ORIGINS "$SCHEME://$DOMAIN$PORT_SUFFIX"
  set_env "$ENV_FILE" CORS_ALLOWED_ORIGINS "$SCHEME://$DOMAIN$PORT_SUFFIX"
else
  set_env "$ENV_FILE" ALLOWED_HOSTS '*'   # nginx answers on any address, so Django must too
fi
chown "$RUN_USER:$RUN_GROUP" "$ENV_FILE"
chmod 600 "$ENV_FILE"   # holds the secret key and passwords

# A port held by another program would make the service fail in a loop: stop here instead.
# (Our own backend is stopped first and restarted below; nginx may hold FRONTEND_PORT, it is reloaded.)
port_user() {  # the program listening on a port, "" if free
  ss -Hltnp "sport = :$1" 2>/dev/null | grep -o 'users:(("[^"]*"' | head -n 1 | cut -d'"' -f2 || true   # free port: grep finds nothing, that's fine
}
if systemctl is-active -q "$BACKEND_SERVICE"; then BACKEND_STOPPED=1; fi
systemctl stop "$BACKEND_SERVICE" 2>/dev/null || true
holder="$(port_user "$BACKEND_PORT")"
[[ -z "$holder" ]] || { echo "BACKEND_PORT $BACKEND_PORT is already used by $holder (a run-app.sh still running?). Stop it or pick another port in back/.env." >&2; exit 1; }
holder="$(port_user "$FRONTEND_PORT")"
[[ -z "$holder" || "$holder" == nginx ]] || { echo "FRONTEND_PORT $FRONTEND_PORT is already used by $holder. Stop it or pick another port in back/.env." >&2; exit 1; }

# nginx (www-data) reads front/dist and back/staticfiles inside the repo: let it pass
# through the parent folders (e.g. a 750 home dir). o+x only lets it walk through, not list.
d="$ROOT"
while [[ "$d" != / ]]; do chmod o+x "$d"; d="$(dirname "$d")"; done

step "Backend: database, admin login, static files"
cd "$BACK"
as_user "$VENV/bin/python" manage.py migrate --noinput
as_user "$VENV/bin/python" manage.py ensure_superuser
as_user "$VENV/bin/python" manage.py collectstatic --noinput -v 0

step "Backend: $BACKEND_SERVICE.service"
cat > "$UNIT" <<EOF
[Unit]
Description=$DESCRIPTION (backend)
After=network-online.target
Wants=network-online.target

[Service]
User=$RUN_USER
Group=$RUN_GROUP
WorkingDirectory=$BACK
ExecStart=$VENV/bin/daphne --proxy-headers -b 127.0.0.1 -p $BACKEND_PORT config.asgi:application
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "$BACKEND_SERVICE" >/dev/null
systemctl restart "$BACKEND_SERVICE"

# ---------------------------------------------------------------- frontend

step "Frontend: packages and build"
cd "$FRONT"
# front/.env is optional here (never copied from the example): the build gets VITE_API_URL
# below, the other VITE_* keep their defaults unless you wrote a front/.env
as_user npm ci --no-audit --no-fund
# same address as the page: nginx sends /api to the backend (one origin, no CORS)
# nginx serves front/dist as is: after a change, "npm run build" in front/ is live at once
as_user env VITE_API_URL=/api npm run build

# The addresses this server answers on (for the certificate and the summary).
SERVER_IPS="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9]+(\.[0-9]+){3}$' || true)"

if [[ -n "$USE_HTTPS" ]]; then
  step "HTTPS: self-signed certificate"
  CERT_DIR="/etc/ssl/$NAME"
  # every name the browser may use: the domain, each server IP, localhost
  SAN="DNS:localhost,IP:127.0.0.1"
  if [[ -n "$DOMAIN" ]]; then
    if [[ "$DOMAIN" =~ ^[0-9.]+$ ]]; then SAN="IP:$DOMAIN,$SAN"; else SAN="DNS:$DOMAIN,$SAN"; fi
  fi
  for ip in $SERVER_IPS; do [[ ",$SAN," == *",IP:$ip,"* ]] || SAN="$SAN,IP:$ip"; done
  # made once; made again only when the server's names or addresses change
  if [[ ! -f "$CERT_DIR/cert.pem" || "$(cat "$CERT_DIR/names" 2>/dev/null)" != "$SAN" ]]; then
    mkdir -p "$CERT_DIR"
    openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -sha256 \
      -keyout "$CERT_DIR/key.pem" -out "$CERT_DIR/cert.pem" \
      -subj "/CN=${DOMAIN:-$NAME}" -addext "subjectAltName=$SAN" 2>/dev/null
    chmod 600 "$CERT_DIR/key.pem"
    echo "$SAN" > "$CERT_DIR/names"
    echo "    new certificate for $SAN (valid 10 years)"
  else
    echo "    keeping $CERT_DIR/cert.pem ($SAN)"
  fi
fi

step "Frontend: nginx site $FRONTEND_SITE"
SERVER_NAME="${DOMAIN:-_}"
# "listen PORT [ssl] [default_server];". Other sites are never touched: if one already is
# the default on that port, ours can't be too (nginx refuses two) and that site answers bare-IP requests.
listen_line() {
  local port=$1 extra=${2:-} other
  if [[ -z "$DOMAIN" ]]; then
    other="$(grep -lE "^\s*listen\s+([^;]*:)?$port\b[^;]*default_server" /etc/nginx/sites-enabled/* 2>/dev/null \
             | grep -v "/$FRONTEND_SITE\$" | head -n 1 || true)"
    if [[ -z "$other" ]]; then echo "listen $port$extra default_server;"; return; fi
    echo "    $other is already the default site on port $port and stays so: on a bare IP it answers there, not this app." >&2
  fi
  echo "listen $port$extra;"
}

# the same app on http and https
LOCATIONS="    client_max_body_size 25m;   # file uploads
    server_tokens off;
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;

    root $DIST;
    index index.html;

    location /api/   { proxy_pass http://127.0.0.1:$BACKEND_PORT; include /etc/nginx/proxy_params; }
    location /admin/ { proxy_pass http://127.0.0.1:$BACKEND_PORT; include /etc/nginx/proxy_params; }
    location /static/ { alias $STATIC/; expires 7d; }

    # built files have a hash in their name, so they can be cached for good
    location /assets/ { expires 1y; add_header Cache-Control \"public, immutable\"; }

    # React routes (/login, /p/..., ...) all load index.html. The CSP keeps injected scripts
    # from running (login tokens live in localStorage)
    location / {
        try_files \$uri \$uri/ /index.html;
        add_header Cache-Control \"no-cache\";
        add_header Content-Security-Policy \"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'\" always;
        add_header X-Content-Type-Options nosniff always;
        add_header Referrer-Policy same-origin always;
    }"

{
  echo "# $DESCRIPTION (frontend). Written by install-linux.sh; running it again overwrites this file."
  echo "server {"
  if [[ -n "$USE_HTTPS" ]]; then
    echo "    $(listen_line "$FRONTEND_PORT" " ssl")"
    echo "    server_name $SERVER_NAME;"
    echo
    echo "    ssl_certificate     $CERT_DIR/cert.pem;"
    echo "    ssl_certificate_key $CERT_DIR/key.pem;"
    echo "    ssl_protocols       TLSv1.2 TLSv1.3;"
    echo "    # http:// on this same port: nginx answers 497, turned into a redirect to https:// (same address and port)"
    echo "    error_page 497 =301 https://\$host:\$server_port\$request_uri;"
  else
    echo "    $(listen_line "$FRONTEND_PORT")"
    echo "    server_name $SERVER_NAME;"
  fi
  echo
  echo "$LOCATIONS"
  echo "}"
} > "$NGINX_CONF"
ln -sf "$NGINX_CONF" "/etc/nginx/sites-enabled/$FRONTEND_SITE"
nginx -t
systemctl enable nginx >/dev/null
systemctl reload nginx || systemctl restart nginx

# ---------------------------------------------------------------- bot (later)
# <name>-bot.service goes here, same pattern as the backend unit.

# ---------------------------------------------------------------- firewall

if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  step "Firewall: allowing port $FRONTEND_PORT"
  ufw allow "$FRONTEND_PORT/tcp" >/dev/null
fi

# ---------------------------------------------------------------- check

step "Checking"
ok=1
for _ in 1 2 3 4 5 6 7 8 9 10; do
  curl -fsS -o /dev/null "http://127.0.0.1:$BACKEND_PORT/api/health/" && { ok=0; break; }
  sleep 1
done
if [[ $ok == 0 ]]; then
  echo "    backend answers on 127.0.0.1:$BACKEND_PORT"
else
  echo "    backend does not answer yet, see: journalctl -u $BACKEND_SERVICE -n 50" >&2
fi
# the whole path a browser takes: nginx -> built app, nginx -> /api -> daphne
HOST_HEADER="${DOMAIN:-localhost}"
if curl -kfsS -o /dev/null -H "Host: $HOST_HEADER" "$SCHEME://127.0.0.1:$FRONTEND_PORT/" \
   && curl -kfsS -o /dev/null -H "Host: $HOST_HEADER" "$SCHEME://127.0.0.1:$FRONTEND_PORT/api/health/"; then
  echo "    nginx serves the app and the API over $SCHEME on port $FRONTEND_PORT"
else
  echo "    nginx does not serve the app yet, see: sudo nginx -t; sudo tail -n 50 /var/log/nginx/error.log" >&2
fi
if [[ -n "$USE_HTTPS" ]]; then
  # http:// on the same port must come back as a redirect to https://
  if curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' -H "Host: $HOST_HEADER" "http://127.0.0.1:$FRONTEND_PORT/" \
     | grep -q "^301 https://"; then
    echo "    http:// on port $FRONTEND_PORT redirects to https://"
  else
    echo "    http:// on port $FRONTEND_PORT does not redirect to https:// yet" >&2
  fi
fi

# the addresses to open in a browser: the domain, else each server IP
urls() {  # urls SCHEME SUFFIX
  local host
  for host in ${DOMAIN:-$SERVER_IPS}; do printf '%s://%s%s/ ' "$1" "$host" "$2"; done
}

echo
echo "Done."
echo "  App:      $(urls "$SCHEME" "$PORT_SUFFIX")"
if [[ -n "$USE_HTTPS" ]]; then
  echo "            http:// on the same address redirects there"
  echo "            self-signed certificate: the browser warns once per device, choose Advanced > Proceed"
fi
echo "            (not opening from another computer? allow TCP port $FRONTEND_PORT in your network's firewall)"
echo "  Logs:     journalctl -u $BACKEND_SERVICE -f"
echo "  Restart:  sudo systemctl restart $BACKEND_SERVICE"
echo "  Update:   sudo bash install-linux.sh   (pulls from git, keeps your data)"
echo "  Frontend: cd $FRONT && VITE_API_URL=/api npm run build   (nginx serves dist/ directly, no restart)"
ADMIN_PW="$(env_value "$ENV_FILE" SUPERUSER_PASSWORD)"
if [[ "$ADMIN_PW" =~ ^(1|1234|admin|admin12345)$ || ${#ADMIN_PW} -lt 8 ]]; then
  echo
  echo "  The admin password is still the example's or too short. Change it in the app (Settings), or:"
  echo "    cd $BACK && .venv/bin/python manage.py changepassword $(env_value "$ENV_FILE" SUPERUSER_USERNAME)"
fi
