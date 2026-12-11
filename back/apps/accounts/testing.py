from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase


class LoggedInTestCase(APITestCase):
    """APITestCase whose client is already logged in as an admin (the whole API needs a login; writes need a role)."""

    def _pre_setup(self):
        super()._pre_setup()  # makes the client and opens the test transaction
        self.user = get_user_model().objects.create_superuser("tester", password="test-pass-123")
        self.client.force_authenticate(self.user)
