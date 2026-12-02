from datetime import date

from django.db import transaction
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Booking, Resource
from .serializers import BookingSerializer, ResourceSerializer


def parse_day(value):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise serializers.ValidationError({"date": "Use YYYY-MM-DD."})


class ResourceViewSet(viewsets.ModelViewSet):
    queryset = Resource.objects.all()
    serializer_class = ResourceSerializer

    # GET /api/resources/<id>/availability/?date=2026-12-05
    @action(detail=True, methods=["get"])
    def availability(self, request, pk=None):
        resource = self.get_object()
        day = parse_day(request.query_params.get("date"))
        slots = [{"start": s, "end": e} for s, e in resource.free_slots(day)]
        return Response({"resource": resource.id, "date": day, "slots": slots})


class BookingViewSet(viewsets.ModelViewSet):
    serializer_class = BookingSerializer

    def get_queryset(self):
        bookings = Booking.objects.select_related("resource")
        if rid := self.request.query_params.get("resource"):
            bookings = bookings.filter(resource_id=rid)
        if day := self.request.query_params.get("date"):
            bookings = bookings.filter(start__date=parse_day(day))
        return bookings

    # validation (with its row lock) and save must happen in ONE transaction, otherwise the lock
    # is released before the booking is written and the overlap check means nothing
    def create(self, request, *args, **kwargs):
        with transaction.atomic():
            return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        with transaction.atomic():
            return super().update(request, *args, **kwargs)
