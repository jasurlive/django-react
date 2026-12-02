# CASE: work that shouldn't run inside a web request (it can take minutes) goes in a command
#   python manage.py send_newsletter --subject "December news" --body-file issue.txt
#   python manage.py send_newsletter --subject "Test" --body-file issue.txt --dry-run
# --base-url is your public backend address, used for the unsubscribe link in every email.
# for thousands of subscribers move this into a task queue (Celery, RQ) and send in batches
from pathlib import Path

from django.conf import settings
from django.core.mail import get_connection, send_mail
from django.core.management.base import BaseCommand, CommandError

from apps.newsletter.emails import unsubscribe_footer
from apps.newsletter.models import Subscriber


class Command(BaseCommand):
    help = "Email an issue to every confirmed subscriber"

    def add_arguments(self, parser):
        parser.add_argument("--subject", required=True)
        parser.add_argument("--body-file", required=True, type=Path)
        parser.add_argument("--base-url", default="http://localhost:8000")
        parser.add_argument("--dry-run", action="store_true")

    def handle(self, *args, subject, body_file, base_url, dry_run, **options):
        if not body_file.exists():
            raise CommandError(f"{body_file} not found.")
        body = body_file.read_text(encoding="utf-8")
        people = Subscriber.objects.exclude(confirmed_at=None)

        if dry_run:
            self.stdout.write(f"Would send '{subject}' to {people.count()} subscribers.")
            return

        sent = 0
        with get_connection() as connection:  # one SMTP connection for all, not one per email
            for person in people.iterator():
                # one email per person: each has their own unsubscribe link, and nobody sees the others
                sent += send_mail(
                    subject,
                    body + unsubscribe_footer(base_url.rstrip("/"), person),
                    settings.DEFAULT_FROM_EMAIL,
                    [person.email],
                    connection=connection,
                )
        self.stdout.write(self.style.SUCCESS(f"Sent to {sent} subscribers."))
