from django.apps import AppConfig


class NotesConfig(AppConfig):
    name = "apps.notes"

    # picked up by GET /api/meta/ (apps/core/views.py)
    def api_meta(self):
        from .models import Note  # imported here: models aren't ready when this module loads

        return {"statuses": [{"value": v, "label": l} for v, l in Note.Status.choices]}
