# TEMPLATE APP (optional): reserve a room / table / doctor / car for a time range. Delete it if unused.
#
# USE IT WHEN: people pick a time slot and two of them must never get the same one
# (meeting rooms, appointments, classes, equipment rental, restaurant tables).
#
#   GET/POST        /api/resources/                         things that can be booked, with opening hours
#   GET             /api/resources/<id>/availability/?date=2026-12-05
#                       -> free slots of that day, computed here so every client shows the same answer
#   GET/POST        /api/bookings/                          ?resource=1  ?date=2026-12-05
#   GET/PATCH/DELETE /api/bookings/<id>/
#   POST body:      {"resource": 1, "name": "Ann", "start": "2026-12-05T10:00:00Z", "end": "2026-12-05T11:00:00Z"}
#
# RULES CHECKED ON THE SERVER (serializers.py): end after start, not in the past, inside opening
# hours, not longer than a day, and no overlap with another booking of the same resource. The overlap
# check runs inside a transaction with the resource row locked, so two clicks at the same time can't
# both win (views.py).
#
# Times are stored in UTC (USE_TZ = True). Opening hours are read in TIME_ZONE from settings.py,
# set it to your local zone, e.g. "Asia/Tashkent".
#
# REMOVE: python manage.py migrate bookings zero, then delete this folder and its TEMPLATE_APPS line.
from django.apps import AppConfig


class BookingsConfig(AppConfig):
    name = "apps.bookings"
