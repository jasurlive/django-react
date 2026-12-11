"""Project settings. Everything that differs between machines comes from the environment (.env in dev).

DEBUG=False turns on the production hardening below (HTTPS redirects, secure cookies, HSTS).
"""

import os
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def env_list(name, default=""):
    return [v.strip() for v in os.getenv(name, default).split(",") if v.strip()]


def env_bool(name, default=False):
    value = os.getenv(name)
    return default if value in (None, "") else value.strip().lower() in ("1", "true", "yes", "on")


def env_int(name, default):
    value = os.getenv(name)
    return default if value in (None, "") else int(value)


DEBUG = env_bool("DEBUG", False)
SECRET_KEY = os.getenv("SECRET_KEY", "")
if not SECRET_KEY:
    raise ImproperlyConfigured("SECRET_KEY is not set. Copy back/.env.example to back/.env and set it.")
if not DEBUG and (len(SECRET_KEY) < 50 or SECRET_KEY.startswith("replace-")):
    raise ImproperlyConfigured("Use a long random SECRET_KEY in production (python -c \"import secrets; print(secrets.token_urlsafe(50))\").")

APP_NAME = os.getenv("APP_NAME", "django-react")  # the frontend reads it too (front/vite.config.ts)
ALLOWED_HOSTS = env_list("ALLOWED_HOSTS", "127.0.0.1,localhost")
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
    "apps.core",  # shared base model, /api/health/ (keep it)
    "apps.accounts",  # login: the superuser from .env, bearer tokens (every endpoint needs a login)
    "apps.pages",  # the page builder: a tree of pages, their fields and records (all rules live here)
    "apps.users",  # CRUD with a ModelViewSet over Django's own users (the login accounts)
    "apps.dashboard",  # no models: numbers for the home page
    "apps.visitors",  # custom permission, polled by the Telegram bot
]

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
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["apps.accounts.authentication.BearerTokenAuthentication"],
    # read: any login; write: admin, or manager where a view allows it (apps/accounts/roles.py)
    # open endpoints (health, visits, login, the bot) say AllowAny / HasBotKey themselves
    "DEFAULT_PERMISSION_CLASSES": ["apps.accounts.roles.RolePermission"],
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

# PGHOST set -> PostgreSQL with the PG* values; PGHOST empty -> SQLite in back/db.sqlite3
if os.getenv("PGHOST"):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": os.getenv("PGDATABASE"),
            "USER": os.getenv("PGUSER"),
            "PASSWORD": os.getenv("PGPASSWORD"),
            "HOST": os.getenv("PGHOST"),
            "PORT": os.getenv("PGPORT") or "5432",
            # prefer: TLS when the server offers it (Neon and other clouds), plain on a local server.
            # require = refuse without TLS, disable = never
            "OPTIONS": {"sslmode": os.getenv("PGSSLMODE") or "prefer"},
            "CONN_MAX_AGE": 60,  # reuse connections for a minute instead of one per request
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

# SIMPLE_PASSWORDS=True: any non-empty password is accepted ("1", "1234", the username...). Handy for demos and
# local work; keep it False on a real server. False: at least 8 characters, not common, not only digits.
SIMPLE_PASSWORDS = env_bool("SIMPLE_PASSWORDS", False)
PASSWORD_MIN_LENGTH = 1 if SIMPLE_PASSWORDS else 8
STRICT_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]
AUTH_PASSWORD_VALIDATORS = [] if SIMPLE_PASSWORDS else STRICT_PASSWORD_VALIDATORS

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
# collectstatic puts the admin's css/js here; nginx serves it at /static/ (install-linux.sh sets it)
STATIC_ROOT = Path(os.getenv("STATIC_ROOT", BASE_DIR / "staticfiles"))

# ---------- security (production) ----------
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "same-origin"
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True

if not DEBUG:
    # behind nginx (install-linux.sh), which terminates TLS and sets X-Forwarded-Proto
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    # True (default): https only, i.e. redirect http, secure cookies, HSTS. install-linux.sh sets it
    # from HTTPS in back/.env; False when the site is served over plain http (else admin login breaks)
    SECURE_SSL_REDIRECT = env_bool("SECURE_SSL_REDIRECT", True)
    SESSION_COOKIE_SECURE = SECURE_SSL_REDIRECT
    CSRF_COOKIE_SECURE = SECURE_SSL_REDIRECT
    SECURE_HSTS_SECONDS = env_int("SECURE_HSTS_SECONDS", 60 * 60 * 24 * 30) if SECURE_SSL_REDIRECT else 0
    # these two commit every subdomain to HTTPS for months: the domain owner's call, so opt-in
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool("SECURE_HSTS_INCLUDE_SUBDOMAINS", False)
    SECURE_HSTS_PRELOAD = env_bool("SECURE_HSTS_PRELOAD", False)
    SILENCED_SYSTEM_CHECKS = ["security.W005", "security.W021"]
    # load balancer probes and the Telegram bot (bot/.env API_URL) talk to daphne over plain http
    SECURE_REDIRECT_EXEMPT = [r"^api/health/$", r"^api/visits/claim/$"]

# files people attach to records (file fields). Served by /api/uploads/<id>/, never straight from this folder
MEDIA_ROOT = Path(os.getenv("MEDIA_ROOT", BASE_DIR / "media"))
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024  # bigger uploads stream to a temp file instead of RAM

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# tests: plain http test client (python manage.py test apps)
import sys  # noqa: E402

if len(sys.argv) > 1 and sys.argv[1] == "test":
    SECURE_SSL_REDIRECT = False
