# CASE: project-wide endpoints that belong to no feature
#   GET /api/health/  -> {"status": "ok", "database": "ok"}  for uptime monitors, Docker/Render health checks
from django.db import connection
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    try:
        connection.ensure_connection()
        db = "ok"
    except Exception:  # any DB error means "down"; details stay in the server log
        db = "error"
    return Response({"status": "ok" if db == "ok" else "degraded", "database": db}, status=200 if db == "ok" else 503)
