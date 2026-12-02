# run: python manage.py test apps.core
from rest_framework.test import APITestCase


class CoreApiTests(APITestCase):
    def test_health(self):
        res = self.client.get("/api/health/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["database"], "ok")

    def test_meta_collects_app_parts(self):
        res = self.client.get("/api/meta/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual([s["value"] for s in res.data["notes"]["statuses"]], ["todo", "doing", "done"])
        self.assertIn("max_bytes", res.data["gallery"])

    def test_csv_export(self):
        self.client.post("/api/notes/", {"title": "Buy milk"}, format="json")
        res = self.client.get("/api/notes/export/")
        self.assertEqual(res["Content-Type"], "text/csv; charset=utf-8")
        text = res.content.decode("utf-8-sig")
        self.assertTrue(text.startswith("id,title,status"))
        self.assertIn("Buy milk", text)
