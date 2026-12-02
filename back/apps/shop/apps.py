# TEMPLATE APP (optional): products + orders with real business rules. Delete it if you don't sell anything.
#
# USE IT WHEN: something has a price, a stock and an order flow (shop, cafe menu, tickets, rentals...).
#
#   GET/POST         /api/products/                  ?q=text  ?active=true
#   GET/PUT/DELETE   /api/products/<id>/
#   POST             /api/orders/                    {"customer_name": "Ann", "email": "a@b.uz",
#                                                      "items": [{"product": 1, "quantity": 2}]}
#   GET              /api/orders/  /api/orders/<id>/  ?status=paid
#   POST             /api/orders/<id>/pay/  /ship/  /cancel/
#   GET              /api/orders/export/             orders.csv
#
# WHY THE BACKEND DOES IT ALL: the browser only sends product ids and quantities. Prices, totals,
# stock checks and which status may follow which are decided here (services.py), because anything
# the browser computes can be changed by the user in devtools.
#
# What to read: services.py (transaction.atomic, select_for_update, F() expressions),
# models.py (DecimalField for money, PROTECT, price snapshot), tests.py.
#
# REMOVE: python manage.py migrate shop zero   (drops its tables; skip if you never migrated)
#         then delete this folder and its line in TEMPLATE_APPS (config/settings.py).
from django.apps import AppConfig


class ShopConfig(AppConfig):
    name = "apps.shop"

    def api_meta(self):  # GET /api/meta/ -> "shop": {...}
        from .models import Order

        return {"order_statuses": [{"value": v, "label": l} for v, l in Order.Status.choices]}
