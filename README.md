<p align="center">
  <img
    src="https://github.com/user-attachments/assets/0b0aba2d-e723-4a27-88c8-137e76af6977"
    alt="Django React Full-Stack Banner"
    width="70%"
  />
</p>

# django-react

Django REST backend + React/Vite frontend.

<img width="60%" alt="image" src="https://github.com/user-attachments/assets/a78f76ec-cb15-40dc-9295-dd167702c06f" />
<img width="30%" alt="image" src="https://github.com/user-attachments/assets/6d9a4a65-7e2a-45ea-a7f3-6f8048cfd3c9" />

```
back/     Django + DRF
  config/          settings, urls
  apps/accounts    login (superuser from .env), tokens, change password
  apps/pages       page builder: pages, fields, records
  apps/users       demo CRUD (ModelViewSet)
  apps/dashboard   home page numbers
  apps/visitors    visits, read by the Telegram bot
  apps/core        health
front/    React + TypeScript + Vite
bot/      Telegram bot + visitor alerts
run-app.sh                local testing
install-linux.sh          Linux server: install and update
uninstall-linux.sh        Linux server: remove the install
back/sqlite2postgres.sh   move SQLite data to PostgreSQL
```

## Features

- **Page builder:** pages and sub-pages at any depth, built in the browser. Fields, validators and records, all checked on the server.
- **Shell:** collapsible sidebar (`` ` `` or Space), floating bottom bar with a rotating slot on phones, 8 themes (`Ctrl+J`), English and Spanish.
- **Home:** totals, one tile per top-level page, recently changed records.
- **Records:** search, sorting, paging, CSV export, file fields.
- **Login:** signed tokens that expire and stop working after a password change. Change it in Settings.
- **Passwords:** `SIMPLE_PASSWORDS=True` accepts any password (local work, demos); `False` = at least 8 characters, not common, not only digits.
- **Telegram bot:** visit alerts for the admin.
- **Production:** daphne + nginx, SQLite or PostgreSQL, CSP, HTTPS, HSTS, login throttling.

## Run locally

Needs Python 3.12+ and Node 20.19+.

```bash
cp back/.env.example back/.env     # set SECRET_KEY, APP_NAME, BACKEND_PORT, FRONTEND_PORT
cp front/.env.example front/.env
./run-app.sh                       # or: ./run-app.sh back | front
```

For local testing only. First run installs everything and creates the login from `SUPERUSER_*` in `back/.env`. Ctrl+C stops everything.

By hand:

```bash
cd back
python -m venv .venv && .venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py ensure_superuser                      # login from SUPERUSER_* in .env
python manage.py seed                                  # optional demo data
python manage.py runserver                             # http://localhost:BACKEND_PORT

cd ../front
npm install
npm run dev                                            # http://localhost:FRONTEND_PORT
```

The dev server proxies `/api`, `/admin` and `/static` to `BACKEND_PORT`, so the browser sees one origin (as in production).
Sign in at `/login` and `/admin/` with `SUPERUSER_USERNAME` / `SUPERUSER_PASSWORD`.

Tests:

```bash
cd back && python manage.py test apps
cd front && npm run lint && npm run build
```

## Install on a Linux server

```bash
git clone <repo> && cd django-react
cp back/.env.example back/.env     # production values
sudo bash install-linux.sh         # asks name, description, domain
```

- Backend: daphne on `127.0.0.1:BACKEND_PORT`
- Frontend: nginx on `FRONTEND_PORT`, https unless `HTTPS=False`
- Run again to update. `RECONFIGURE=1` to change the answers.
- Keeps `back/.env`, the database and `back/media`.

Remove it (e.g. for a fresh install): `sudo bash uninstall-linux.sh`.
The name comes from `.install.env`, else from the `<name>-backend` systemd unit that points at this repo, else it asks (`NAME=` to give it).
Keeps `back/.env`, the database and `back/media`; `PURGE=1` deletes them too (a PostgreSQL database is never dropped).

**Backups:** the database plus `back/media`.
SQLite: `sqlite3 db.sqlite3 ".backup backup.sqlite3"`. PostgreSQL: `pg_dump`.

## Database

- `PGHOST` empty: SQLite (`back/db.sqlite3`)
- `PGHOST` set: PostgreSQL (`PG*` values in `back/.env`)

Move SQLite data to PostgreSQL:

```bash
back/sqlite2postgres.sh           # FORCE=1 to overwrite existing data
```

On the server, then run `sudo systemctl restart <name>-backend`.

## API

All endpoints need `Authorization: Bearer <token>`, except login, health and visits.

```
POST   /api/auth/login/                       {"username", "password"} -> {"token", "expires_in", "user"}
GET    /api/auth/me/                          user + password_rules
POST   /api/auth/change-password/             {"old_password", "new_password"} -> new token

GET    /api/schema/                           field types, validators, icons
GET    /api/pages/          POST              GET/PATCH/DELETE /api/pages/<slug>/
GET    /api/pages/<slug>/records/             ?q= &sort= &page=
GET    /api/uploads/<id>/
GET    /api/users/          POST              GET/PUT/PATCH/DELETE /api/users/<id>/
GET    /api/dashboard/      GET /api/health/
POST   /api/visits/                           (open)   POST /api/visits/claim/ (X-Bot-Key)
```

## Pages

Build screens in the browser, no code:

1. **+ New page**
2. Add fields (text, number, date, dropdown, link, ...) and rules
3. Add records

Pages can have sub-pages. The backend checks all rules. See [back/README.md](back/README.md#the-page-builder).

## Telegram bot

```bash
cd bot
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                                 # set BOT_TOKEN, ADMIN_ID, BOT_API_KEY
python bot.py
python visitor.py                                    # optional: visit alerts
```

See [bot/README.md](bot/README.md#visitor-alerts-visitorpy).

## Add a Django app

```bash
cd back
mkdir apps/billing && python manage.py startapp billing apps/billing
```

1. `apps/billing/apps.py`: `name = "apps.billing"`
2. `config/settings.py`: add `"apps.billing"` to `INSTALLED_APPS`
3. `config/urls.py`: add `path("api/", include("apps.billing.urls"))`

## Security

- Django password hashing. `SIMPLE_PASSWORDS=False` adds the length / common / digits-only rules.
- Login throttled per IP (10/min). Tokens are signed, expire after 14 days and stop working after a password change.
- `DEBUG=False`: a long `SECRET_KEY` is required; HTTPS redirect, secure cookies and HSTS follow `HTTPS` in `back/.env`.
- nginx sends a strict CSP, `nosniff` and `same-origin` referrer.

## License

MIT
