# CASE: remember the current request for code that has no `request` argument (like signals).
# A ContextVar is per-request even with threads or async, unlike a plain global variable.
#
# Turned on in config/settings.py MIDDLEWARE: "apps.activity.middleware.ActivityActorMiddleware".
# Without it everything still works, the actor is just empty.
from contextvars import ContextVar

_request = ContextVar("activity_request", default=None)


def current_actor():
    request = _request.get()
    if request is None:
        return ""
    # DRF sets request.user on its own Request object, which isn't this one; read the token directly
    try:
        from apps.accounts.authentication import BearerTokenAuthentication
    except ImportError:  # apps.accounts was removed
        return ""
    try:
        result = BearerTokenAuthentication().authenticate(request)
    except Exception:  # invalid token: the view itself will answer 401
        return ""
    return result[0].username if result else ""


class ActivityActorMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = _request.set(request)
        try:
            return self.get_response(request)
        finally:
            _request.reset(token)
