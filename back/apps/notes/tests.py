# run: python manage.py test apps.notes
from rest_framework.test import APITestCase


class NoteApiTests(APITestCase):
    def test_create_move_delete(self):
        res = self.client.post("/api/notes/", {"title": "Buy milk"}, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["status"], "todo")
        url = f"/api/notes/{res.data['id']}/"

        res = self.client.patch(url, {"status": "done"}, format="json")
        self.assertEqual(res.data["status"], "done")

        self.assertEqual(self.client.patch(url, {"status": "nope"}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 204)

    def test_blank_title_rejected(self):
        self.assertEqual(self.client.post("/api/notes/", {"title": "   "}, format="json").status_code, 400)

    def test_board_groups_in_column_order(self):
        self.client.post("/api/notes/", {"title": "a"}, format="json")
        self.client.post("/api/notes/", {"title": "b", "status": "done"}, format="json")
        res = self.client.get("/api/notes/board/")
        self.assertEqual([c["status"] for c in res.data["columns"]], ["todo", "doing", "done"])
        self.assertEqual([c["count"] for c in res.data["columns"]], [1, 0, 1])
        self.assertEqual(res.data["total"], 2)

    def test_move_by_direction_and_edges(self):
        nid = self.client.post("/api/notes/", {"title": "a"}, format="json").data["id"]
        url = f"/api/notes/{nid}/move/"
        self.assertEqual(self.client.post(url, {"direction": "left"}, format="json").status_code, 400)  # already first
        self.assertEqual(self.client.post(url, {"direction": "right"}, format="json").data["status"], "doing")
        self.assertEqual(self.client.post(url, {"status": "done"}, format="json").data["status"], "done")
        self.assertEqual(self.client.post(url, {"direction": "right"}, format="json").status_code, 400)  # already last
        self.assertEqual(self.client.post(url, {}, format="json").status_code, 400)
