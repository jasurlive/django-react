# run: python manage.py test apps.accounts
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import override_settings
from rest_framework.test import APITestCase


class LoginTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_superuser("boss", "", "pass-12345")

    def login(self, password="pass-12345"):
        return self.client.post("/api/auth/login/", {"username": "boss", "password": password}, format="json")

    def test_api_needs_login(self):
        self.assertEqual(self.client.get("/api/pages/").status_code, 401)
        self.assertEqual(self.client.get("/api/health/").status_code, 200)  # stays public

    def test_login_and_use_token(self):
        self.assertEqual(self.login("nope").status_code, 400)
        token = self.login().data["token"]
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get("/api/auth/me/").data["username"], "boss")
        self.assertEqual(self.client.get("/api/pages/").status_code, 200)

    def test_query_token_only_for_get(self):
        token = self.login().data["token"]
        self.assertEqual(self.client.get(f"/api/pages/?token={token}").status_code, 200)
        self.assertEqual(self.client.post(f"/api/pages/?token={token}", {"title": "x"}, format="json").status_code, 401)

    def test_password_change_ends_tokens(self):
        token = self.login().data["token"]
        self.user.set_password("another-pass-1")
        self.user.save()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)


class EnsureSuperuserTests(APITestCase):
    def test_created_once_from_env(self):
        env = {"SUPERUSER_USERNAME": "root", "SUPERUSER_PASSWORD": "pw-123456", "SUPERUSER_EMAIL": "r@example.com"}
        with self.settings(), override_env(env):
            call_command("ensure_superuser", stdout=open("/dev/null", "w"))
            call_command("ensure_superuser", stdout=open("/dev/null", "w"))
        users = get_user_model().objects.filter(username="root")
        self.assertEqual(users.count(), 1)
        self.assertTrue(users[0].is_superuser and users[0].check_password("pw-123456"))


class PasswordRulesTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("pat", password="first-pass-2026")
        self.client.force_authenticate(self.user)

    def change(self, old, new):
        return self.client.post("/api/auth/change-password/", {"old_password": old, "new_password": new}, format="json")

    @override_settings(SIMPLE_PASSWORDS=False, PASSWORD_MIN_LENGTH=8)
    def test_strict_rules(self):
        from django.conf import settings
        with self.settings(AUTH_PASSWORD_VALIDATORS=settings.STRICT_PASSWORD_VALIDATORS):
            self.assertEqual(self.change("nope", "Good-pass-2027").status_code, 400)
            self.assertIn("new_password", self.change("first-pass-2026", "1").data)
            res = self.change("first-pass-2026", "Good-pass-2027")
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.data["token"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("Good-pass-2027"))

    @override_settings(AUTH_PASSWORD_VALIDATORS=[], SIMPLE_PASSWORDS=True, PASSWORD_MIN_LENGTH=1)  # SIMPLE_PASSWORDS=True
    def test_simple_passwords_accept_anything(self):
        self.assertEqual(self.change("first-pass-2026", "1").status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("1"))
        self.assertTrue(self.client.get("/api/auth/me/").data["password_rules"]["simple_passwords"])

class override_env:
    def __init__(self, values):
        self.values, self.saved = values, {}

    def __enter__(self):
        import os
        for k, v in self.values.items():
            self.saved[k] = os.environ.get(k)
            os.environ[k] = v

    def __exit__(self, *exc):
        import os
        for k, v in self.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
