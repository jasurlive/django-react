# run: python manage.py test apps.dashboard
from apps.pages.tests import Api


class DashboardTests(Api):
    def test_branch_totals(self):
        a = self.page("A")
        b = self.page("B", a)
        self.field(b, "Name")
        self.record(b, {"name": "x"})
        data = self.client.get("/api/dashboard/").data
        self.assertEqual(data["pages"], 2)
        self.assertEqual(data["records"], 1)
        self.assertEqual(data["roots"], [{"slug": a, "title": "A", "icon": "folder", "category": "", "pages": 1, "records": 1}])
        self.assertEqual(data["recent"][0]["page"]["slug"], b)
