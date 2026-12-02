from django.apps import AppConfig
from django.conf import settings


class GalleryConfig(AppConfig):
    name = "apps.gallery"

    # picked up by GET /api/meta/ (apps/core/views.py)
    def api_meta(self):
        return {"max_bytes": settings.UPLOAD_MAX_BYTES}
