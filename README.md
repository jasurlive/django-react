<p align="center">
  <img
    src="https://github.com/user-attachments/assets/0b0aba2d-e723-4a27-88c8-137e76af6977"
    alt="Django React Full-Stack Banner"
    width="70%"
  />
</p>

# django-react

Django REST backend + React/Vite frontend.

<img width="60%" alt="image" src="https://github.com/user-attachments/assets/e626e48c-04ab-4bb2-ada0-0588dc80a63b" />
<img width="30%" alt="image" src="https://github.com/user-attachments/assets/10a0311f-abca-4eb4-ab02-32677037fb40" />

```
back/            Django
  config/          settings, urls
  apps/pages/      page builder: pages, fields, records
  apps/<name>/     users, dashboard, visitors, core
front/           React + TypeScript + Vite
bot/             Telegram bot + visitor alerts
```

## Run locally

```bash
cp back/.env.example back/.env     # set SECRET_KEY, BACKEND_PORT, FRONTEND_PORT
cp front/.env.example front/.env
./run-app.sh                       # or: ./run-app.sh back | front
```

For local testing only. Ctrl+C stops everything.

## Install on a Linux server

```bash
git clone <repo> && cd django-react
cp back/.env.example back/.env     # production values
sudo bash install-linux.sh         # asks name, description, domain
```

- Backend: daphne on `127.0.0.1:BACKEND_PORT`
- Frontend: nginx on `FRONTEND_PORT`, https unless `HTTPS=False`
- Run again to update. `RECONFIGURE=1` to change the answers.

## Database

- `PGHOST` empty: SQLite (`back/db.sqlite3`)
- `PGHOST` set: PostgreSQL (`PG*` values in `back/.env`)

Move SQLite data to PostgreSQL:

```bash
back/sqlite2postgres.sh           # FORCE=1 to overwrite existing data
```

## Backend

```bash
cd back
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py ensure_superuser                    # login from SUPERUSER_* in .env
python manage.py seed                                # optional demo data
python manage.py runserver                           # http://localhost:BACKEND_PORT
```

**Login:** sign in at `/login` and `/admin/` with `SUPERUSER_*` from `back/.env`.
Change the password: `python manage.py changepassword admin`.

API: `/api/auth/login/`, `/api/auth/me/`, `/api/pages/`, `/api/uploads/<id>/`, `/api/fields/`, `/api/records/`, `/api/schema/`, `/api/users/`, `/api/dashboard/`, `/api/visits/`, `/api/health/`

## Pages

Build screens in the browser, no code:

1. **+ New page**
2. Add fields (text, number, date, dropdown, link, ...) and rules
3. Add records

Pages can have sub-pages. The backend checks all rules. See [back/README.md](back/README.md#the-page-builder).

## Frontend

```bash
cd front
npm install
cp .env.example .env
npm run dev                                          # http://localhost:FRONTEND_PORT
```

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

## Reset the database

```bash
rm db.sqlite3 && python manage.py makemigrations && python manage.py migrate
```

## License

MIT
