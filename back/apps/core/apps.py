# CORE: shared building blocks for every other app. KEEP THIS ONE, the others import from it.
#   models.py       TimeStampedModel (created/updated on every model, one line)
#   pagination.py   DefaultPagination ({count, next, previous, results})
#   mixins.py       CsvExportMixin (GET /api/<things>/export/ -> .csv download)
#   views.py        GET /api/health/ (is the server + database up?)
#                   GET /api/meta/   (choices and limits the frontend should not hard-code)
from django.apps import AppConfig


class CoreConfig(AppConfig):
    name = "apps.core"
