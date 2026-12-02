# TEMPLATE APP (optional): settings and feature flags you change in /admin/, without a redeploy.
# Delete it if your config lives only in .env.
#
# USE IT WHEN: non-developers should change things at runtime: site name, a banner text,
# "maintenance mode", "signups open", prices of delivery, a limit, a beta feature on/off.
#
#   GET /api/config/        -> {"site_name": "My site", "maintenance_mode": false, ...}  (is_public rows only)
#
# IN PYTHON (any app):
#   from apps.siteconfig.models import get_setting, is_enabled
#   get_setting("max_upload_mb", 10)          value or the default
#   if is_enabled("signup_open"): ...          boolean feature flag
#
# Values are JSON: "text", 10, true, ["a", "b"], {"k": "v"}. They're cached (CACHE_SECONDS in models.py);
# saving a row in the admin clears the cache at once. The first rows come from a data migration
# (migrations/0002_default_settings.py): an example of filling a table with RunPython.
#
# .env vs this app: secrets and things that differ per server (DB password, API keys) stay in .env.
# Things an admin may flip while the site runs belong here.
#
# REMOVE: python manage.py migrate siteconfig zero, then delete this folder and its TEMPLATE_APPS line.
from django.apps import AppConfig


class SiteconfigConfig(AppConfig):
    name = "apps.siteconfig"
    verbose_name = "Site settings"
