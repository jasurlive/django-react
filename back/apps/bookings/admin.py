from django.contrib import admin

from .models import Booking, Resource


class BookingInline(admin.TabularInline):
    model = Booking
    extra = 0
    fields = ["start", "end", "name", "email"]


@admin.register(Resource)
class ResourceAdmin(admin.ModelAdmin):
    list_display = ["name", "opens", "closes", "slot_minutes"]
    inlines = [BookingInline]


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ["resource", "start", "end", "name"]
    list_filter = ["resource"]
    date_hierarchy = "start"  # year/month/day links above the list
    search_fields = ["name", "email"]
