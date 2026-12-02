import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_list(name):
    return [v.strip() for v in os.getenv(name, "").split(",") if v.strip()]


SECRET_KEY = os.environ["SECRET_KEY"]
DEBUG = os.getenv("DEBUG", "False").lower() == "true"
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS")
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS")
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS")
FRONTEND_URL = os.getenv("FRONTEND_URL", "/admin/")
BOT_API_KEY = os.getenv("BOT_API_KEY", "")  # shared with bot/.env, lets the bot read visits

# add new apps here as "apps.<name>"
INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "corsheaders",
    "apps.core",  # shared base model, pagination, CSV export, /api/health/ and /api/meta/ (keep it)
    "apps.users",  # CRUD with a ModelViewSet
    "apps.blog",  # relations, nested data, custom actions, tests
    "apps.reports",  # generic views, search, ordering, pagination
    "apps.feedback",  # function views, validation, rate limiting
    "apps.dashboard",  # no models: aggregates numbers from the others
    "apps.visitors",  # custom permission, polled by the Telegram bot
    "apps.notes",  # simple CRUD board (todo / doing / done)
    "apps.gallery",  # file uploads (multipart), files in MEDIA_ROOT
    "apps.resumes",  # JSON fields + a PDF download (reportlab)
]

# TEMPLATE APPS: ready-to-use backend features the frontend doesn't use (yet). Each one works,
# has tests and explains itself at the top of its apps.py. Keep what you need, delete the rest:
#   1. python manage.py migrate <name> zero      (drops its tables; skip if you never migrated)
#   2. delete its line below and its folder apps/<name>/
# their URLs are mounted automatically from this list (config/urls.py), nothing else to edit
TEMPLATE_APPS = [
    "apps.accounts",  # login with a signed token, IsLoggedIn / IsManager permissions
    "apps.shop",  # products + orders: server-side totals, stock locking, status flow
    "apps.bookings",  # time-slot reservations without double booking, free-slot finder
    "apps.activity",  # audit log of saves/deletes via signals, GET /api/activity/
    "apps.siteconfig",  # settings + feature flags editable in /admin/, GET /api/config/
    "apps.newsletter",  # double opt-in email subscriptions + send_newsletter command
]
INSTALLED_APPS += TEMPLATE_APPS

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",  # must come before CommonMiddleware
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
if "apps.activity" in TEMPLATE_APPS:
    MIDDLEWARE.append("apps.activity.middleware.ActivityActorMiddleware")  # who made a change (apps.activity)

# apps.activity logs these models; uncomment to change the default list in apps/activity/apps.py
# ACTIVITY_MODELS = ["blog.Post", "notes.Note", "shop.Order"]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.AllowAny"],
}

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

if os.getenv("PGHOST"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("PGDATABASE"),
            "USER": os.getenv("PGUSER"),
            "PASSWORD": os.getenv("PGPASSWORD"),
            "HOST": os.getenv("PGHOST"),
            "OPTIONS": {"sslmode": "require"},
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"

# uploaded files (apps/gallery). served by Django only when DEBUG=True, use a web server or object storage in production
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"
UPLOAD_MAX_BYTES = 10 * 1024 * 1024  # per file; used by apps/gallery and shown by the frontend via /api/meta/
DATA_UPLOAD_MAX_MEMORY_SIZE = UPLOAD_MAX_BYTES + 1024 * 1024  # a bit above, room for the other form fields
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# email (apps.newsletter, password resets, alerts...). by default printed in the runserver terminal;
# set EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend and the EMAIL_* values in .env to really send
# (`or` instead of a getenv default: an empty "EMAIL_HOST=" line in .env also falls back)
EMAIL_BACKEND = os.getenv("EMAIL_BACKEND") or "django.core.mail.backends.console.EmailBackend"
EMAIL_HOST = os.getenv("EMAIL_HOST") or "localhost"
EMAIL_PORT = int(os.getenv("EMAIL_PORT") or 587)
EMAIL_USE_TLS = (os.getenv("EMAIL_USE_TLS") or "True").lower() == "true"
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "")
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL") or "webmaster@localhost"
