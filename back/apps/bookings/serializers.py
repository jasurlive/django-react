from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .models import Booking, Resource

MAX_LENGTH = timedelta(hours=24)


class ResourceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Resource
        fields = ["id", "name", "description", "opens", "closes", "slot_minutes"]

    def validate(self, data):
        opens = data.get("opens", getattr(self.instance, "opens", None))
        closes = data.get("closes", getattr(self.instance, "closes", None))
        if opens and closes and closes <= opens:
            raise serializers.ValidationError({"closes": "Must be after opening time."})
        return data


class BookingSerializer(serializers.ModelSerializer):
    resource_name = serializers.CharField(source="resource.name", read_only=True)

    class Meta:
        model = Booking
        fields = ["id", "resource", "resource_name", "name", "email", "start", "end", "note", "created"]

    def validate(self, data):
        # PATCH sends only some fields: fill the rest from the saved booking
        get = lambda key: data.get(key, getattr(self.instance, key, None))  # noqa: E731
        resource, start, end = get("resource"), get("start"), get("end")

        if end <= start:
            raise serializers.ValidationError({"end": "Must be after start."})
        if end - start > MAX_LENGTH:
            raise serializers.ValidationError({"end": "A booking can't be longer than 24 hours."})
        if start < timezone.now():
            raise serializers.ValidationError({"start": "That time has already passed."})

        opens, closes = resource.day_bounds(timezone.localtime(start).date())
        if start < opens or end > closes:
            raise serializers.ValidationError(
                f"{resource.name} is open {resource.opens:%H:%M}-{resource.closes:%H:%M}."
            )

        # lock the resource row: a second request for the same resource waits here until
        # the first one has saved, then sees its booking (needs the transaction in views.py)
        Resource.objects.select_for_update().filter(pk=resource.pk).first()
        clash = Booking.overlapping(resource, start, end)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)  # editing: don't clash with yourself
        if clash.exists():
            raise serializers.ValidationError("This time is already booked.")
        return data
