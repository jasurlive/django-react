# run: python manage.py test apps.dashboard
from rest_framework.test import APITestCase

from apps.notes.models import Note


class DashboardApiTests(APITestCase):
    def test_counts_are_zero_filled(self):
        Note.objects.create(title="a")
        Note.objects.create(title="b", status=Note.Status.DOING)
        Note.objects.create(title="c", status=Note.Status.DONE)
        res = self.client.get("/api/dashboard/")
        self.assertEqual(res.data["posts"], {"draft": 0, "published": 0})
        self.assertEqual(res.data["notes"], {"todo": 1, "doing": 1, "done": 1})
        self.assertEqual(res.data["open_notes_count"], 2)
