from rest_framework.authentication import BaseAuthentication, get_authorization_header

from .tokens import read_token


class BearerTokenAuthentication(BaseAuthentication):
    """Authorization: Bearer <token>. Plain links (<img src>, file and CSV downloads) can't send headers,
    so GET requests may pass ?token= instead."""

    def authenticate(self, request):
        header = get_authorization_header(request).split()
        if len(header) == 2 and header[0].lower() == b"bearer":
            token = header[1].decode(errors="ignore")
        elif request.method == "GET" and request.query_params.get("token"):
            token = request.query_params["token"]
        else:
            return None
        user = read_token(token)
        return (user, token) if user else None  # a bad token = anonymous -> 401 on protected endpoints

    def authenticate_header(self, request):
        return "Bearer"  # makes DRF answer 401 (not 403) when the login is missing
