from django.contrib.auth import authenticate
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .tokens import TOKEN_MAX_AGE, make_token


class LoginThrottle(AnonRateThrottle):
    rate = "10/min"  # per IP: slows down password guessing


def _user(user):
    return {"id": user.pk, "username": user.get_username(), "is_superuser": user.is_superuser}


@api_view(["POST"])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login(request):
    username = str(request.data.get("username", "")).strip()
    password = str(request.data.get("password", ""))
    user = authenticate(request, username=username, password=password) if username and password else None
    if user is None or not user.is_active:
        raise serializers.ValidationError({"detail": "Wrong username or password."})
    return Response({"token": make_token(user), "expires_in": TOKEN_MAX_AGE, "user": _user(user)})


@api_view(["GET"])
def me(request):
    return Response(_user(request.user))
