# CASE: project-wide endpoints that belong to no feature
#   GET /api/health/  -> {"status": "ok", "database": "ok"}  for uptime monitors, Docker/Render health checks
#   GET /api/meta/    -> {"notes": {...}, "gallery": {...}, ...}
#
# /api/meta/ is how the backend stays the single source of truth: instead of copying
# ["todo", "doing", "done"] or "10 MB" into the React code, the frontend asks for them.
# Each app adds its own part by defining api_meta() on its AppConfig (see apps/notes/apps.py),
# so deleting an app also removes its part here, nothing to edit in core.
from django.apps import apps
from django.db import connection
from rest_framework.decorators import api_view
from rest_framework.response import Response


@api_view(["GET"])
def health(request):
    try:
        connection.ensure_connection()
        db = "ok"
    except Exception:  # any DB error means "down"; details stay in the server log
        db = "error"
    return Response({"status": "ok" if db == "ok" else "degraded", "database": db}, status=200 if db == "ok" else 503)


@api_view(["GET"])
def meta(request):
    data = {}
    for config in apps.get_app_configs():
        if hasattr(config, "api_meta"):
            data[config.label] = config.api_meta()
    return Response(data)
