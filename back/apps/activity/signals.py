# CASE: signals. Django calls these functions after ANY save()/delete() of the connected models,
# wherever it happens: API, admin, shell, management commands.
#
# Note: queryset.update() and bulk_create() do NOT send signals (they skip save()). If you need
# those logged, call record() yourself next to them.
from django.apps import apps
from django.conf import settings
from django.db.models.signals import post_delete, post_save

from .middleware import current_actor
from .models import Activity


def record(instance, action):
    Activity.objects.create(
        action=action,
        model=instance._meta.label_lower,
        object_id=str(instance.pk),
        label=str(instance)[:200],
        actor=current_actor(),
    )


def on_save(sender, instance, created, raw=False, **kwargs):
    if raw:  # loaddata (fixtures) saves rows "raw": don't log demo data
        return
    record(instance, Activity.Action.CREATED if created else Activity.Action.UPDATED)


def on_delete(sender, instance, **kwargs):
    record(instance, Activity.Action.DELETED)


def connect_all():
    from .apps import DEFAULT_MODELS

    for name in getattr(settings, "ACTIVITY_MODELS", DEFAULT_MODELS):
        try:
            model = apps.get_model(name)
        except LookupError:  # app removed or typo: skip instead of crashing on startup
            continue
        # dispatch_uid: connect once even if ready() runs twice (it can, in tests and autoreload)
        post_save.connect(on_save, sender=model, dispatch_uid=f"activity-save-{name}")
        post_delete.connect(on_delete, sender=model, dispatch_uid=f"activity-delete-{name}")
