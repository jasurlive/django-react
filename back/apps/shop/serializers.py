from rest_framework import serializers

from .models import Order, OrderItem, Product


class ProductSerializer(serializers.ModelSerializer):
    in_stock = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "sku", "price", "stock", "in_stock", "is_active", "created", "updated"]

    def get_in_stock(self, product):
        return product.is_active and product.stock > 0


# ---- reading an order -------------------------------------------------------------------------

class OrderItemSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    line_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = OrderItem
        fields = ["product", "product_name", "quantity", "unit_price", "line_total"]


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    # what the UI may offer next, e.g. ["paid", "cancelled"]: buttons come from the server's rules
    next_statuses = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ["id", "customer_name", "email", "status", "next_statuses", "total", "items", "created", "updated"]

    def get_next_statuses(self, order):
        return [s for s in Order.Status.values if order.can_become(s)]


# ---- creating an order: only ids and quantities come in, never prices ---------------------------

class OrderLineInput(serializers.Serializer):
    product = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=100)


class OrderCreateSerializer(serializers.Serializer):
    customer_name = serializers.CharField(max_length=100)
    email = serializers.EmailField()
    items = OrderLineInput(many=True, allow_empty=False, max_length=50)
