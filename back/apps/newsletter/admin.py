from django.contrib import admin

from .models import Subscriber


@admin.register(Subscriber)
class SubscriberAdmin(admin.ModelAdmin):
    list_display = ["email", "confirmed_at", "created"]
    list_filter = [("confirmed_at", admin.EmptyFieldListFilter)]  # "empty" = not confirmed yet
    search_fields = ["email"]
    readonly_fields = ["confirmed_at", "created"]  # only the email link may confirm
