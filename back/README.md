# Backend (Django + DRF)

```
backend/
├── manage.py
├── config/          settings.py, urls.py  (project level, no business code)
└── apps/            one folder per app: models, serializers, views, urls, admin
    ├── core/        shared: TimeStampedModel, /api/health/
    ├── pages/       the page builder: page tree, fields, records (see below)
    ├── users/       CRUD with a ModelViewSet, `seed` command
    ├── dashboard/   no models: totals for the home page
    └── visitors/    site visits, custom permission, polled by the Telegram bot, `prune_visits`
```

## The backend owns the rules

The frontend draws what the API returns and sends what the user did. Everything that decides
something lives here, because anything computed in the browser can be changed in devtools and has
to be repeated in every other client (mobile app, bot, script).

## Run

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                 # set SECRET_KEY
python manage.py migrate
python manage.py runserver                           # http://localhost:BACKEND_PORT
python manage.py test apps                           # run the tests
```

## The page builder

`apps/pages` replaces one-model-per-screen apps: a screen is data. People create pages in the browser,
nest them as deep as they like, define each page's fields and fill it with records.

| File | Owns |
| --- | --- |
| `models.py` | `Page` (with `parent`: the tree), `Field` (key, type, options, validators, link target), `Record` (values in a JSON `data` column) |
| `fieldtypes.py` | the field types and validators: how a value is cleaned (trim, lower-case email domain, exact decimals as strings, UTC date-times) and checked. Served at `/api/schema/`, the field editor is drawn from it |
| `tree.py` | menu order (depth-first), breadcrumbs, branches, moves that can't create loops |
| `services.py` | every record write: validation with per-field errors, numbering under a row lock, `unique`, links that must exist, titles and search text, link titles kept in step, protected deletes, CSV |
| `views.py` | the endpoints (full list at the top of the file) |

```
GET    /api/pages/                         every page in menu order: depth, parent, sizes
POST   /api/pages/                         {"title": "Orders", "parent": "shop"}      -> slug made by the server
GET    /api/pages/orders/                  fields, breadcrumbs, sub-pages, where it may move
POST   /api/pages/orders/move/             {"parent": "sales", "index": 0}           -> 400 if it would go inside itself
POST   /api/pages/orders/fields/           {"label": "Total", "type": "decimal", "validators": {"min_value": 0}}
GET    /api/pages/orders/records/?q=ann&sort=-total&page=2
POST   /api/pages/orders/records/          {"data": {"customer": 3, "total": "1,250.50"}}
                                           -> 400 {"data": {"total": ["Use at most 2 decimal places."]}}
GET    /api/pages/orders/records/export/   CSV (same ?q= and ?sort=)
PUT    /api/records/7/                     {"data": {...}}
DELETE /api/pages/shop/                    the page and its whole branch; 409 while pages outside it link in
```

Rules worth knowing:

- A field's key and type are fixed once its page has records; deleting a field removes its values.
- A record linked from another record can't be deleted (409 names who links to it).
- The record's name is the page's `title_field`, or its first short field.
- Writes lock the page row, so numbers never repeat and two saves can't both pass a `unique` check.

### Add a validator

```python
# apps/pages/fieldtypes.py
VALIDATORS["no_weekends"] = {"label": "No weekends", "kind": "bool"}
TYPES["date"]["validators"].append("no_weekends")

# in run_validators(), date branch:
if v.get("no_weekends") and day.weekday() >= 5:
    raise FieldError("Pick a weekday.")
```

It shows up in the field editor at once (add `fval.no_weekends` to the frontend locales to translate its label).

### Which view style should I use?

- **`ModelViewSet` + router** (`users`, `pages`): CRUD for a model, plus `@action` for extra endpoints. Start here.
- **`@api_view` function** (`core`, `pages.schema`, `visitors`): one-off endpoints that aren't CRUD.
- **`APIView`** (`dashboard`): custom responses that don't map to one model.

## Create a new app (example: `notes`)

### 1. Generate it inside `apps/`

```bash
mkdir apps/notes
python manage.py startapp notes apps/notes
```

### 2. Fix the app name

`apps/notes/apps.py`

```python
from django.apps import AppConfig


class NotesConfig(AppConfig):
    name = "apps.notes"
```

### 3. Register it

`config/settings.py`

```python
INSTALLED_APPS = [
    ...
    ...
    "apps.notes",
]
```

### 4. Model

`apps/notes/models.py`

```python
from django.db import models


class Note(models.Model):
    title = models.CharField(max_length=100)
    body = models.TextField(blank=True)
    created = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.title
```

### 5. Serializer

`apps/notes/serializers.py`

```python
from rest_framework import serializers

from .models import Note


class NoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Note
        fields = "__all__"
```

### 6. View

`apps/notes/views.py`

```python
from rest_framework import viewsets

from .models import Note
from .serializers import NoteSerializer


class NoteViewSet(viewsets.ModelViewSet):
    queryset = Note.objects.all()
    serializer_class = NoteSerializer
```

### 7. URLs

`apps/notes/urls.py` (new file)

```python
from rest_framework.routers import DefaultRouter

from .views import NoteViewSet

router = DefaultRouter()
router.register("notes", NoteViewSet)

urlpatterns = router.urls
```

`config/urls.py`

```python
urlpatterns = [
    ...
    path("api/", include("apps.users.urls")),
    path("api/", include("apps.notes.urls")),
]
```

### 8. Admin (optional)

`apps/notes/admin.py`

```python
from django.contrib import admin

from .models import Note

admin.site.register(Note)
```

### 9. Migrate

```bash
python manage.py makemigrations notes
python manage.py migrate
```

Done: `GET/POST /api/notes/`, `GET/PUT/PATCH/DELETE /api/notes/<id>/`.

## Rules to keep it simple

- One app = one concern (`users`, `pages`). Don't create an app per model: `pages` holds Page, Field and Record together.
- Need a new screen? Build it as a page in the browser first; write an app only for logic pages can't express.
- Apps never live at the backend root, always `apps/<name>`.
- `config/` only holds project wiring. No models or views there.
- Every app mounts under `/api/` in `config/urls.py`.
- Never `fields = "__all__"` for models with secrets. Use `write_only` (see `apps/users/serializers.py`).

## Common errors

**`no such table: ...`** -> you forgot to migrate:

```bash
python manage.py makemigrations && python manage.py migrate
```

**`ModuleNotFoundError: No module named 'notes'`** -> `apps.py` still says `name = "notes"`. Change it to `"apps.notes"`.

**Model changed and migration is stuck** (dev only, this deletes data):

```bash
rm db.sqlite3
rm apps/<name>/migrations/0*.py
python manage.py makemigrations && python manage.py migrate
```

**Frontend gets a CORS error** -> add its URL to `CORS_ALLOWED_ORIGINS` in `.env`, restart the server.

## Maintenance commands

```bash
python manage.py seed                          # admin user from ADMIN_USERNAME / ADMIN_PASSWORD
python manage.py prune_visits --days 30        # delete old visits already sent to Telegram
```

Run them by hand or on a schedule (cron, a Render cron job, a GitHub Action).

## Database

SQLite by default. Set `PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` in `.env` to use Postgres (e.g. Neon).

## Reference links

- startapp: https://docs.djangoproject.com/en/stable/ref/django-admin/#startapp
- Models: https://docs.djangoproject.com/en/stable/topics/db/models/
- Migrations: https://docs.djangoproject.com/en/stable/topics/migrations/
- DRF serializers: https://www.django-rest-framework.org/api-guide/serializers/
- DRF viewsets and routers: https://www.django-rest-framework.org/api-guide/viewsets/
- django-cors-headers: https://github.com/adamchainz/django-cors-headers