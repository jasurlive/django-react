# CASE: stateless tokens with django.core.signing (no database table, no extra package)
#   token = make_token(user)        -> "eyJ1aWQiOjF9:1tX...:abc..."  (data + timestamp + signature)
#   user  = read_token(token)       -> Users or None (bad signature, expired, password changed)
# anyone can base64-decode the data part, so never put secrets in it; the signature only stops
# people from CHANGING it. If you need "log out everywhere" or a token list, use a DB table instead.
from django.core import signing
from django.utils.crypto import salted_hmac

from apps.users.models import Users

SALT = "apps.accounts.token"  # different salt = tokens from other features can't be reused here
TOKEN_MAX_AGE = 60 * 60 * 24 * 7  # seconds; 7 days, then the user logs in again


def _password_stamp(user):
    # a short fingerprint of the password hash: changing the password changes it, so old tokens die
    return salted_hmac(SALT, user.password).hexdigest()[:12]


def make_token(user):
    return signing.dumps({"uid": user.pk, "pw": _password_stamp(user)}, salt=SALT, compress=True)


def read_token(token):
    try:
        data = signing.loads(token, salt=SALT, max_age=TOKEN_MAX_AGE)
    except signing.BadSignature:  # also covers SignatureExpired
        return None
    user = Users.objects.filter(pk=data.get("uid")).first()
    if user is None or data.get("pw") != _password_stamp(user):
        return None
    return user
