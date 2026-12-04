# run: python manage.py test apps.core
from apps.accounts.testing import LoggedInTestCase


class CoreApiTests(LoggedInTestCase):
    def test_health(self):
        res = self.client.get("/api/health/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["database"], "ok")
