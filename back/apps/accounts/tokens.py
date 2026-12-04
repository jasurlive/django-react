import hashlib

from django.contrib.auth import get_user_model
from django.core import signing

TOKEN_MAX_AGE = 60 * 60 * 24 * 14  # 14 days, then log in again
SALT = "accounts.login"


def _stamp(user):
    # changes when the password changes, so old tokens stop working
    return hashlib.sha256(user.password.encode()).hexdigest()[:16]


def make_token(user):
    return signing.dumps({"u": user.pk, "p": _stamp(user)}, salt=SALT, compress=True)


def read_token(token):
    """The active user the token belongs to, or None (bad, expired, or the password changed)."""
    try:
        data = signing.loads(token, salt=SALT, max_age=TOKEN_MAX_AGE)
    except signing.BadSignature:
        return None
    user = get_user_model().objects.filter(pk=data.get("u"), is_active=True).first()
    return user if user and data.get("p") == _stamp(user) else None
