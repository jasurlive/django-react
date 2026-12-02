# run: python manage.py test apps.newsletter
# in tests Django swaps the email backend for an in-memory one: sent emails land in mail.outbox
import io
import re
import tempfile
from pathlib import Path

from django.core import mail
from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APITestCase

from .models import Subscriber


class NewsletterTests(APITestCase):
    def setUp(self):
        cache.clear()

    def subscribe(self, email="Ann@Example.com"):
        return self.client.post("/api/newsletter/subscribe/", {"email": email}, format="json")

    def link_in(self, message):
        return re.search(r"http://testserver(\S+)", message.body).group(1)

    def test_double_opt_in(self):
        self.assertEqual(self.subscribe().status_code, 202)
        self.assertEqual(len(mail.outbox), 1)
        self.assertFalse(Subscriber.objects.get(email="ann@example.com").is_confirmed)

        self.assertEqual(self.client.get(self.link_in(mail.outbox[0])).status_code, 200)
        self.assertTrue(Subscriber.objects.get(email="ann@example.com").is_confirmed)

        self.subscribe()  # already confirmed: same answer, no new email
        self.assertEqual(len(mail.outbox), 1)

    def test_bad_token(self):
        self.assertEqual(self.client.get("/api/newsletter/confirm/?token=forged").status_code, 400)

    def test_confirm_token_cant_unsubscribe(self):
        self.subscribe()
        token = Subscriber.objects.get().make_token("confirm")
        self.assertEqual(self.client.get(f"/api/newsletter/unsubscribe/?token={token}").status_code, 400)

    def test_send_and_unsubscribe(self):
        self.subscribe()
        self.client.get(self.link_in(mail.outbox[0]))
        self.subscribe("pending@example.com")  # not confirmed: gets nothing
        mail.outbox.clear()

        with tempfile.TemporaryDirectory() as tmp:
            issue = Path(tmp) / "issue.txt"
            issue.write_text("Hello readers", encoding="utf-8")
            call_command("send_newsletter", subject="News", body_file=issue, base_url="http://testserver", stdout=io.StringIO())
        self.assertEqual([m.to for m in mail.outbox], [["ann@example.com"]])

        self.client.get(self.link_in(mail.outbox[0]))  # the unsubscribe link in the footer
        self.assertFalse(Subscriber.objects.filter(email="ann@example.com").exists())
