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
