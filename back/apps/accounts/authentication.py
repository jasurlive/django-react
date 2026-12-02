# CASE: a custom DRF authentication class. DRF calls authenticate() for every request of a view
# that lists it, and puts the result in request.user / request.auth.
#   return None                 -> "no credentials here", request.user stays anonymous
#   raise AuthenticationFailed  -> 401 right away (credentials sent but wrong)
#   return (user, token)        -> logged in
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from .tokens import read_token


class BearerTokenAuthentication(BaseAuthentication):
    keyword = "Bearer"

    def authenticate(self, request):
        parts = get_authorization_header(request).decode(errors="ignore").split()
        if not parts or parts[0] != self.keyword:
            return None
        if len(parts) != 2:
            raise AuthenticationFailed("Header must be: Authorization: Bearer <token>")

        user = read_token(parts[1])
        if user is None:
            raise AuthenticationFailed("Token is invalid or expired. Log in again.")
        # apps.users.Users is a plain model, not Django's auth User; DRF permissions check this flag
        user.is_authenticated = True
        return user, parts[1]

    def authenticate_header(self, request):
        return self.keyword  # makes DRF answer 401 (not 403) when credentials are missing
