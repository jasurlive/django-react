from rest_framework.test import APITestCase

DATA = {
    "name": "Ana López",
    "headline": "Developer",
    "email": "ana@example.com",
    "summary": "Builds <things> & ships.",
    "skills": ["Python", " ", "React"],
    "experience": [{"role": "Dev", "company": "Acme", "start": "2022", "end": "Now", "text": "Did stuff"}, {}],
    "education": [{"school": "Uni", "degree": "BSc", "start": "2018", "end": "2022"}],
}


class ResumeApiTests(APITestCase):
    def test_create_cleans_lists(self):
        res = self.client.post("/api/resumes/", DATA, format="json")
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data["skills"], ["Python", "React"])
        self.assertEqual(len(res.data["experience"]), 1)  # empty row dropped

    def test_skills_as_text(self):
        res = self.client.post("/api/resumes/", {**DATA, "skills": "Python, react, , React, SQL"}, format="json")
        self.assertEqual(res.data["skills"], ["Python", "react", "SQL"])  # split, trimmed, deduped

    def test_rejects_bad_shape(self):
        res = self.client.post("/api/resumes/", {**DATA, "experience": "nope"}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_pdf(self):
        rid = self.client.post("/api/resumes/", DATA, format="json").data["id"]
        res = self.client.get(f"/api/resumes/{rid}/pdf/?lang=es")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res["Content-Type"], "application/pdf")
        self.assertIn("ana-lopez-cv.pdf", res["Content-Disposition"])
        self.assertTrue(res.content.startswith(b"%PDF"))
