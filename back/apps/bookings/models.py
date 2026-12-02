from datetime import datetime, time, timedelta

from django.db import models
from django.db.models import F, Q
from django.utils import timezone

from apps.core.models import TimeStampedModel


class Resource(models.Model):
    name = models.CharField(max_length=100)
    description = models.TextField(blank=True)
    opens = models.TimeField(default=time(9))  # local time (settings.TIME_ZONE)
    closes = models.TimeField(default=time(18))
    slot_minutes = models.PositiveIntegerField(default=60)  # size of the slots /availability/ offers

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def day_bounds(self, day):
        """Opening and closing moment of `day` as aware datetimes."""
        tz = timezone.get_current_timezone()
        return (
            timezone.make_aware(datetime.combine(day, self.opens), tz),
            timezone.make_aware(datetime.combine(day, self.closes), tz),
        )

    def free_slots(self, day):
        """[(start, end), ...] slots of `day` that don't touch any booking and haven't started yet."""
        opens, closes = self.day_bounds(day)
        taken = list(self.bookings.filter(start__lt=closes, end__gt=opens).values_list("start", "end"))
        step = timedelta(minutes=self.slot_minutes)
        now = timezone.now()
        slots, t = [], opens
        while t + step <= closes:
            if t >= now and not any(s < t + step and e > t for s, e in taken):
                slots.append((t, t + step))
            t += step
        return slots


class Booking(TimeStampedModel):
    resource = models.ForeignKey(Resource, on_delete=models.CASCADE, related_name="bookings")
    name = models.CharField(max_length=100)
    email = models.EmailField(blank=True)
    start = models.DateTimeField()
    end = models.DateTimeField()
    note = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["start"]
        indexes = [models.Index(fields=["resource", "start"])]  # overlap checks filter on these
        # last line of defence in the database itself: even a bug in Python can't save end <= start
        constraints = [models.CheckConstraint(condition=Q(end__gt=F("start")), name="booking_end_after_start")]

    def __str__(self):
        return f"{self.resource} {self.start:%Y-%m-%d %H:%M} ({self.name})"

    @staticmethod
    def overlapping(resource, start, end):
        # two ranges overlap when each starts before the other ends. touching (10-11 and 11-12) is fine
        return Booking.objects.filter(resource=resource, start__lt=end, end__gt=start)
