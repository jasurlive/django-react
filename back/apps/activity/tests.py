# run: python manage.py test apps.activity
from unittest import skipUnless

from django.apps import apps
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from rest_framework.test import APITestCase

from apps.users.models import Users

from .models import Activity


class ActivityTests(APITestCase):
    def test_create_update_delete_are_logged(self):
        nid = self.client.post("/api/notes/", {"title": "Buy milk"}, format="json").data["id"]
        self.client.patch(f"/api/notes/{nid}/", {"status": "done"}, format="json")
        self.client.delete(f"/api/notes/{nid}/")

        res = self.client.get("/api/activity/?model=notes.note")
        self.assertEqual([r["action"] for r in res.data["results"]], ["deleted", "updated", "created"])
        self.assertEqual(res.data["results"][0]["label"], "Buy milk")  # still readable after delete

    @skipUnless(apps.is_installed("apps.accounts"), "needs apps.accounts for the login token")
    def test_actor_from_token(self):
        cache.clear()
        Users.objects.create(username="ann", password=make_password("pass-123-xyz"), firstname="A", surname="L", age=1)
        token = self.client.post("/api/auth/login/", {"username": "ann", "password": "pass-123-xyz"}, format="json").data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.client.post("/api/notes/", {"title": "x"}, format="json")
        self.assertEqual(Activity.objects.filter(model="notes.note").first().actor, "ann")

    def test_api_is_read_only(self):
        self.assertEqual(self.client.post("/api/activity/", {}, format="json").status_code, 405)
