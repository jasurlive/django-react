from django.contrib import admin

from .models import Field, Page, Record, Upload


class FieldInline(admin.TabularInline):
    model = Field
    fk_name = "page"
    extra = 0
    fields = ["position", "key", "label", "type", "required", "reference_page", "show_in_list"]


@admin.register(Page)
class PageAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "parent", "position"]
    list_filter = ["parent"]
    search_fields = ["title", "slug"]
    readonly_fields = ["slug", "next_number"]
    inlines = [FieldInline]


@admin.register(Record)
class RecordAdmin(admin.ModelAdmin):
    list_display = ["number", "title", "page", "updated"]
    list_filter = ["page"]
    search_fields = ["title", "search_text"]
    readonly_fields = ["page", "number", "data", "title", "search_text"]  # writes go through the API (services.py)


@admin.register(Upload)
class UploadAdmin(admin.ModelAdmin):
    list_display = ["name", "field", "record", "size", "created"]
    list_filter = ["field__page"]
    search_fields = ["name"]
    readonly_fields = ["field", "record", "file", "name", "size", "content_type"]
