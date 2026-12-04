# ACCOUNTS: login for the whole app. Uses Django's own users (the superuser made from .env by
# `manage.py ensure_superuser`, run-app.sh does it on every start).
#   tokens.py           signed, expiring login tokens (no table): a password change ends every session
#   authentication.py   reads "Authorization: Bearer <token>" (or ?token= on file/CSV links)
# Every endpoint needs a login (settings.REST_FRAMEWORK); public ones say AllowAny themselves.
from django.apps import AppConfig


class AccountsConfig(AppConfig):
    name = "apps.accounts"
