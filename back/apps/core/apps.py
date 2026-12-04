# CORE: shared building blocks for every other app. KEEP THIS ONE, the others import from it.
#   models.py       TimeStampedModel (created/updated on every model, one line)
#   views.py        GET /api/health/ (is the server + database up?)
from django.apps import AppConfig


class CoreConfig(AppConfig):
    name = "apps.core"
