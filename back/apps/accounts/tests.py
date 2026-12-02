# run: python manage.py test apps.accounts
from django.contrib.auth.hashers import make_password
from django.core.cache import cache
from rest_framework.test import APITestCase

from apps.users.models import Users


class AuthApiTests(APITestCase):
    def setUp(self):
        cache.clear()  # login is throttled per IP
        Users.objects.create(username="ann", password=make_password("old-pass-123"), firstname="Ann", surname="Lee", age=30)

    def login(self, password="old-pass-123"):
        return self.client.post("/api/auth/login/", {"username": "ann", "password": password}, format="json")

    def test_login_and_me(self):
        res = self.login()
        self.assertEqual(res.status_code, 200)
        self.assertNotIn("password", res.data["user"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['token']}")
        self.assertEqual(self.client.get("/api/auth/me/").data["username"], "ann")

    def test_wrong_password(self):
        self.assertEqual(self.login("nope").status_code, 400)

    def test_me_needs_token(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
        self.client.credentials(HTTP_AUTHORIZATION="Bearer forged")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)

    def test_change_password_kills_old_token(self):
        old = self.login().data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {old}")
        res = self.client.post("/api/auth/change-password/", {"old_password": "old-pass-123", "new_password": "a-much-better-one-9"}, format="json")
        self.assertEqual(res.status_code, 200)

        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)  # old token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['token']}")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)  # new token
