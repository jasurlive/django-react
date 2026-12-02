# TEMPLATE APP (optional): an audit log. "who changed what, when", recorded automatically. Delete if unused.
#
# USE IT WHEN: you want a "recent activity" feed, a history for the admin, or proof of who
# deleted something. No other app has to change: Django SIGNALS tell us about every save/delete.
#
#   GET /api/activity/                     newest first, paginated {count, next, previous, results}
#   GET /api/activity/?model=notes.note    one model only
#   GET /api/activity/?action=deleted
#
# WHICH MODELS: ACTIVITY_MODELS in config/settings.py (default below). Names that don't exist are
# skipped, so deleting e.g. apps.blog later doesn't break this app.
#
# WHO: logged in user (apps.accounts token) is stored when the change came through the API;
# changes from the shell, admin or a command show as empty "actor".
#
# REMOVE: python manage.py migrate activity zero, then delete this folder and its TEMPLATE_APPS line.
from django.apps import AppConfig

DEFAULT_MODELS = ["blog.Post", "notes.Note", "gallery.Upload", "resumes.Resume", "users.Users"]


class ActivityConfig(AppConfig):
    name = "apps.activity"

    def ready(self):
        # ready() runs once at startup, after all models are loaded: the place to connect signals
        from . import signals

        signals.connect_all()
