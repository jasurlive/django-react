# CASE: a data migration. it fills a table instead of changing its shape, and runs once per database
# like any migration. made with:  python manage.py makemigrations siteconfig --empty -n default_settings
from django.db import migrations

DEFAULTS = [
    # key, value, public, description
    ("site_name", "My site", True, "Shown in the page title and emails"),
    ("announcement", "", True, "Banner text at the top of the site; empty = no banner"),
    ("maintenance_mode", False, True, "true = the frontend shows a 'back soon' page"),
    ("signup_open", True, True, "Feature flag: can new people register?"),
    ("max_orders_per_day", 100, False, "Private example: read in Python with get_setting()"),
]


def add_defaults(apps, schema_editor):
    # apps.get_model, never a direct import: migrations use the model as it was AT THIS POINT
    Setting = apps.get_model("siteconfig", "Setting")
    for key, value, public, description in DEFAULTS:
        Setting.objects.get_or_create(key=key, defaults={"value": value, "is_public": public, "description": description})


def remove_defaults(apps, schema_editor):  # runs on `migrate siteconfig 0001`, so it can be undone
    apps.get_model("siteconfig", "Setting").objects.filter(key__in=[d[0] for d in DEFAULTS]).delete()


class Migration(migrations.Migration):
    dependencies = [("siteconfig", "0001_initial")]
    operations = [migrations.RunPython(add_defaults, remove_defaults)]
