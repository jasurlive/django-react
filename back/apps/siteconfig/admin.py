from django.contrib import admin

from .models import Setting


@admin.register(Setting)
class SettingAdmin(admin.ModelAdmin):
    list_display = ["key", "value", "is_public", "description", "updated"]
    list_editable = ["value", "is_public"]  # flip flags straight from the list
    search_fields = ["key", "description"]
