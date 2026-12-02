# TEMPLATE APP (optional): login with a token, on top of apps.users.Users. Delete it if you don't need it.
#
# USE IT WHEN: pages or endpoints should only work for logged-in people (or only for managers).
#
#   POST /api/auth/login/            {"username": "admin", "password": "admin"} -> {"token": "...", "user": {...}}
#   GET  /api/auth/me/               header Authorization: Bearer <token>       -> the logged-in user
#   POST /api/auth/change-password/  {"old_password": "...", "new_password": "..."} (logged in)
#
# The frontend is already prepared: front/src/lib/api.ts sends `Authorization: Bearer <token>`
# whenever localStorage has "token". After login do: localStorage.setItem("token", res.token)
#
# PROTECT AN ENDPOINT (example: only managers may delete users), in apps/users/views.py:
#   from apps.accounts.authentication import BearerTokenAuthentication
#   from apps.accounts.permissions import IsManager
#   class UsersViewSet(...):
#       authentication_classes = [BearerTokenAuthentication]
#       permission_classes = [IsManager]
#
# PROTECT EVERYTHING, in config/settings.py (then open single views again with AllowAny):
#   REST_FRAMEWORK = {
#       "DEFAULT_AUTHENTICATION_CLASSES": ["apps.accounts.authentication.BearerTokenAuthentication"],
#       "DEFAULT_PERMISSION_CLASSES": ["apps.accounts.permissions.IsLoggedIn"],
#   }
#
# Tokens are signed with SECRET_KEY (django.core.signing), so no table and no migration. They expire
# after TOKEN_MAX_AGE (tokens.py) and stop working when the user changes their password.
#
# REMOVE: delete this folder and its line in TEMPLATE_APPS (config/settings.py).
from django.apps import AppConfig


class AccountsConfig(AppConfig):
    name = "apps.accounts"
