# CASE: thin views. they parse input, call services.py, and shape the output. no business rules here
from django.db.models import Prefetch, Q
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.mixins import CsvExportMixin
from apps.core.pagination import DefaultPagination

from . import services
from .models import Order, OrderItem, Product
from .serializers import OrderCreateSerializer, OrderSerializer, ProductSerializer


class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer

    def get_queryset(self):
        products = Product.objects.all()
        q = self.request.query_params.get("q", "").strip()
        if q:
            products = products.filter(Q(name__icontains=q) | Q(sku__iexact=q))
        if self.request.query_params.get("active") == "true":
            products = products.filter(is_active=True)
        return products


class OrderViewSet(
    CsvExportMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):  # no PUT/DELETE: orders change only through pay/ship/cancel, so history stays honest
    serializer_class = OrderSerializer
    pagination_class = DefaultPagination
    csv_fields = ["id", "created", "customer_name", "email", "status", "total"]

    def get_queryset(self):
        orders = Order.objects.prefetch_related(Prefetch("items", queryset=OrderItem.objects.select_related("product")))
        if s := self.request.query_params.get("status"):
            orders = orders.filter(status=s)
        return orders

    def create(self, request):
        data = OrderCreateSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        order = services.place_order(**data.validated_data)
        return Response(OrderSerializer(self.get_queryset().get(pk=order.pk)).data, status=status.HTTP_201_CREATED)

    def _move(self, new_status):
        order = services.change_status(self.get_object(), new_status)
        return Response(OrderSerializer(self.get_queryset().get(pk=order.pk)).data)

    @action(detail=True, methods=["post"])
    def pay(self, request, pk=None):
        # in a real shop this is called by the payment provider's webhook after it checks the payment
        return self._move(Order.Status.PAID)

    @action(detail=True, methods=["post"])
    def ship(self, request, pk=None):
        return self._move(Order.Status.SHIPPED)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        return self._move(Order.Status.CANCELLED)
