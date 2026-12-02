from django.contrib import admin

from .models import Activity


@admin.register(Activity)
class ActivityAdmin(admin.ModelAdmin):
    list_display = ["created", "action", "model", "label", "actor"]
    list_filter = ["action", "model"]
    search_fields = ["label", "actor", "object_id"]

    # read-only in the admin too: a log you can edit proves nothing
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
