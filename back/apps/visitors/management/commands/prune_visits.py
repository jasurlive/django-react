# CASE: a maintenance command to run on a schedule (cron, Render cron job, GitHub Action...)
#   python manage.py prune_visits              deletes visits older than 30 days that the bot already sent
#   python manage.py prune_visits --days 7 --dry-run
# keeps the table small; unsent visits are never deleted so the bot can still pick them up
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.visitors.models import Visit


class Command(BaseCommand):
    help = "Delete old visits that were already sent to Telegram"

    def add_arguments(self, parser):
        parser.add_argument("--days", type=int, default=30)
        parser.add_argument("--dry-run", action="store_true", help="only print how many would go")

    def handle(self, *args, days, dry_run, **options):
        old = Visit.objects.filter(notified=True, created__lt=timezone.now() - timedelta(days=days))
        if dry_run:
            self.stdout.write(f"{old.count()} visits would be deleted.")
            return
        deleted, _ = old.delete()
        self.stdout.write(self.style.SUCCESS(f"Deleted {deleted} visits older than {days} days."))
