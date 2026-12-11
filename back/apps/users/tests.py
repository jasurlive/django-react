from django.contrib.auth import get_user_model

from apps.accounts.testing import LoggedInTestCase

User = get_user_model()
NEW = {"username": "ann", "first_name": "Ann", "last_name": "Lee", "password": "Secret-pass-987"}


class UsersApiTests(LoggedInTestCase):
    def test_lists_login_accounts(self):
        names = [u["username"] for u in self.client.get("/api/users/").data]
        self.assertIn("tester", names)

    def test_create_makes_a_real_login(self):
        res = self.client.post("/api/users/", NEW, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertNotIn("password", res.data)
        self.client.force_authenticate(None)
        login = self.client.post("/api/auth/login/", {"username": "ann", "password": NEW["password"]}, format="json")
        self.assertEqual(login.status_code, 200)

    def test_password_required_on_create(self):
        res = self.client.post("/api/users/", {**NEW, "password": ""}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_edit_keeps_password_when_blank(self):
        uid = self.client.post("/api/users/", NEW, format="json").data["id"]
        old = User.objects.get(id=uid).password
        res = self.client.put(f"/api/users/{uid}/", {**NEW, "first_name": "Anna", "password": ""}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(User.objects.get(id=uid).password, old)
        self.assertEqual(User.objects.get(id=uid).first_name, "Anna")

    def test_roles(self):
        res = self.client.post("/api/users/", {**NEW, "role": "admin"}, format="json")
        self.assertEqual(res.data["role"], "admin")
        u = User.objects.get(id=res.data["id"])
        self.assertTrue(u.is_superuser and u.is_staff)
        res = self.client.patch(f"/api/users/{u.pk}/", {"role": "manager"}, format="json")
        self.assertEqual(res.data["role"], "manager")
        u.refresh_from_db()
        self.assertFalse(u.is_superuser or u.is_staff)
        self.assertEqual(self.client.patch(f"/api/users/{u.pk}/", {"role": "member"}, format="json").data["role"], "member")
        self.assertEqual(self.client.post("/api/users/", {**NEW, "username": "bob"}, format="json").data["role"], "member")

    def test_cannot_lock_yourself_out(self):
        me = f"/api/users/{self.user.pk}/"
        self.assertEqual(self.client.patch(me, {"is_active": False}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(me, {"role": "manager"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(me).status_code, 400)

    def test_non_admin_is_read_only(self):
        self.user.is_superuser = False
        self.user.save()
        self.assertEqual(self.client.get("/api/users/").status_code, 200)
        self.assertEqual(self.client.post("/api/users/", NEW, format="json").status_code, 403)

    def test_search(self):
        self.client.post("/api/users/", NEW, format="json")
        self.assertEqual(len(self.client.get("/api/users/?q=lee").data), 1)
        self.assertEqual(len(self.client.get("/api/users/?q=zzz").data), 0)

    def test_display_fields(self):
        res = self.client.post("/api/users/", NEW, format="json")
        self.assertEqual(res.data["full_name"], "Ann Lee")
        self.assertEqual(res.data["initials"], "AL")
