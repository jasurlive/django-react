import os

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Create the superuser from SUPERUSER_USERNAME / SUPERUSER_PASSWORD / SUPERUSER_EMAIL if it doesn't exist yet"

    def handle(self, *args, **options):
        username = os.getenv("SUPERUSER_USERNAME", "").strip()
        password = os.getenv("SUPERUSER_PASSWORD", "")
        email = os.getenv("SUPERUSER_EMAIL", "").strip()
        if not username or not password:
            self.stdout.write("SUPERUSER_USERNAME / SUPERUSER_PASSWORD not set in .env: no superuser created.")
            return

        User = get_user_model()
        if User.objects.filter(username=username).exists():
            # never overwrite: a password changed later (admin, changepassword) must survive restarts
            self.stdout.write(f"Superuser '{username}' already exists.")
            return
        User.objects.create_superuser(username=username, email=email, password=password)
        self.stdout.write(self.style.SUCCESS(f"Superuser '{username}' created."))
        if not settings.DEBUG and (password in ("1", "1234", "admin", "admin12345", "change-me") or len(password) < 8):
            self.stdout.write(self.style.WARNING("The superuser password is the example's or short: change it before going live."))
