from apps.accounts.testing import LoggedInTestCase

from .models import Users

NEW = {"username": "ann", "firstname": "Ann", "surname": "Lee", "age": 30, "password": "secret123"}


class UsersApiTests(LoggedInTestCase):
    def test_create_hashes_password(self):
        res = self.client.post("/api/users/", NEW, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertNotIn("password", res.data)
        self.assertTrue(Users.objects.get(username="ann").password.startswith("pbkdf2_"))

    def test_password_required_on_create(self):
        res = self.client.post("/api/users/", {**NEW, "password": ""}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_edit_keeps_password_when_blank(self):
        uid = self.client.post("/api/users/", NEW, format="json").data["id"]
        old = Users.objects.get(id=uid).password
        res = self.client.put(f"/api/users/{uid}/", {**NEW, "firstname": "Anna", "password": ""}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Users.objects.get(id=uid).password, old)

    def test_search(self):
        self.client.post("/api/users/", NEW, format="json")
        self.assertEqual(len(self.client.get("/api/users/?q=lee").data), 1)
        self.assertEqual(len(self.client.get("/api/users/?q=zzz").data), 0)

    def test_display_fields(self):
        res = self.client.post("/api/users/", NEW, format="json")
        self.assertEqual(res.data["full_name"], "Ann Lee")
        self.assertEqual(res.data["initials"], "AL")
