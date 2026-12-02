# CASE: a service layer. business rules that touch several models live in plain functions here,
# not in views (HTTP details) and not in serializers (input shape). Views call them; so can
# management commands, the admin, Celery tasks or tests, all getting the same rules.
from django.db import transaction
from django.db.models import F
from rest_framework.exceptions import ValidationError

from .models import Order, OrderItem, Product


@transaction.atomic  # all or nothing: if any line fails, no stock changes and no order is saved
def place_order(*, customer_name, email, items):
    """items: [{"product": <id>, "quantity": <int>}]. Returns the saved Order."""
    # merge duplicate lines: [{1, 2}, {1, 3}] -> {1: 5}
    wanted = {}
    for line in items:
        wanted[line["product"]] = wanted.get(line["product"], 0) + line["quantity"]

    # select_for_update locks these rows until the transaction ends, so two people
    # buying the last item at the same moment can't both succeed (Postgres; SQLite locks the whole DB)
    products = Product.objects.select_for_update().in_bulk(list(wanted))

    errors = {}
    for pid, qty in wanted.items():
        product = products.get(pid)
        if product is None or not product.is_active:
            errors[str(pid)] = "Product is not for sale."
        elif product.stock < qty:
            errors[str(pid)] = f"Only {product.stock} of {product.name} left."
    if errors:
        raise ValidationError({"items": errors})

    order = Order.objects.create(customer_name=customer_name, email=email)
    lines = [OrderItem(order=order, product=products[pid], quantity=qty, unit_price=products[pid].price) for pid, qty in wanted.items()]
    OrderItem.objects.bulk_create(lines)
    for pid, qty in wanted.items():
        # F(): "stock = stock - qty" runs inside the database, no read-modify-write race
        Product.objects.filter(pk=pid).update(stock=F("stock") - qty)

    order.total = sum((line.line_total for line in lines), start=0)
    order.save(update_fields=["total"])
    return order


@transaction.atomic
def change_status(order, status):
    order = Order.objects.select_for_update().get(pk=order.pk)  # fresh copy, locked
    if not order.can_become(status):
        raise ValidationError({"status": f"An order that is {order.status} can't become {status}."})

    if status == Order.Status.CANCELLED:
        # put the items back on the shelf
        for item in order.items.all():
            Product.objects.filter(pk=item.product_id).update(stock=F("stock") + item.quantity)

    order.status = status
    order.save(update_fields=["status", "updated"])
    return order
