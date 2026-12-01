import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITestCase

MEDIA = tempfile.mkdtemp()


@override_settings(MEDIA_ROOT=MEDIA)
class UploadApiTests(APITestCase):
    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(MEDIA, ignore_errors=True)
        super().tearDownClass()

    def test_upload_list_delete(self):
        file = SimpleUploadedFile("dot.png", b"\x89PNG fake", content_type="image/png")
        res = self.client.post("/api/uploads/", {"file": file}, format="multipart")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["title"], "dot.png")
        self.assertTrue(res.data["is_image"])
        self.assertTrue(res.data["file"].startswith("http"))

        self.assertEqual(len(self.client.get("/api/uploads/").data), 1)
        self.assertEqual(self.client.delete(f"/api/uploads/{res.data['id']}/").status_code, 204)
