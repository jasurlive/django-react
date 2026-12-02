# run: python manage.py test apps.bookings
from datetime import datetime, time, timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from .models import Resource


class BookingApiTests(APITestCase):
    def setUp(self):
        self.room = Resource.objects.create(name="Room A", opens=time(9), closes=time(18))
        self.day = timezone.localdate() + timedelta(days=1)

    def at(self, hour):
        return timezone.make_aware(datetime.combine(self.day, time(hour))).isoformat()

    def book(self, start, end, resource=None):
        body = {"resource": (resource or self.room).id, "name": "Ann", "start": self.at(start), "end": self.at(end)}
        return self.client.post("/api/bookings/", body, format="json")

    def test_overlap_rejected_touching_allowed(self):
        self.assertEqual(self.book(10, 11).status_code, 201)
        self.assertEqual(self.book(10, 12).status_code, 400)  # overlaps 10-11
        self.assertEqual(self.book(11, 12).status_code, 201)  # starts when the other ends
        other = Resource.objects.create(name="Room B")
        self.assertEqual(self.book(10, 11, other).status_code, 201)  # another room is free

    def test_rules(self):
        self.assertEqual(self.book(12, 11).status_code, 400)  # end before start
        self.assertEqual(self.book(7, 9).status_code, 400)  # before opening

    def test_past_rejected(self):
        self.day = timezone.localdate() - timedelta(days=1)
        self.assertEqual(self.book(10, 11).status_code, 400)

    def test_edit_doesnt_clash_with_itself(self):
        bid = self.book(10, 11).data["id"]
        res = self.client.patch(f"/api/bookings/{bid}/", {"end": self.at(12)}, format="json")
        self.assertEqual(res.status_code, 200)

    def test_availability(self):
        self.book(10, 11)
        res = self.client.get(f"/api/resources/{self.room.id}/availability/?date={self.day}")
        starts = [timezone.localtime(s["start"]).hour for s in res.data["slots"]]
        self.assertEqual(len(starts), 8)  # 9..17 is 9 slots, minus the booked one
        self.assertNotIn(10, starts)
        self.assertEqual(self.client.get(f"/api/resources/{self.room.id}/availability/?date=nope").status_code, 400)
