from django.core import signing
from django.db import models

SALT = {"confirm": "newsletter.confirm", "unsubscribe": "newsletter.unsubscribe"}
CONFIRM_MAX_AGE = 60 * 60 * 48  # a confirmation link works for 2 days; unsubscribe links never expire


class Subscriber(models.Model):
    email = models.EmailField(unique=True)
    confirmed_at = models.DateTimeField(null=True, blank=True)  # None = still waiting for the click
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created"]

    def __str__(self):
        return self.email

    @property
    def is_confirmed(self):
        return self.confirmed_at is not None

    # different salts: a confirm token can't be used to unsubscribe and the other way round
    def make_token(self, purpose):
        return signing.dumps(self.email, salt=SALT[purpose])

    @classmethod
    def from_token(cls, token, purpose):
        max_age = CONFIRM_MAX_AGE if purpose == "confirm" else None
        try:
            email = signing.loads(token, salt=SALT[purpose], max_age=max_age)
        except signing.BadSignature:
            return None
        return cls.objects.filter(email=email).first()
