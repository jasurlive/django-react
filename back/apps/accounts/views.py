from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .roles import role_of
from .tokens import TOKEN_MAX_AGE, make_token


class LoginThrottle(AnonRateThrottle):
    rate = "10/min"  # per IP: slows down password guessing


def _user(user):
    return {"id": user.pk, "username": user.get_username(), "is_superuser": user.is_superuser, "role": role_of(user)}


def password_rules():
    """What the password inputs tell people (SIMPLE_PASSWORDS in back/.env)."""
    return {"simple_passwords": settings.SIMPLE_PASSWORDS, "password_min_length": settings.PASSWORD_MIN_LENGTH}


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
    return Response({**_user(request.user), "password_rules": password_rules()})


@api_view(["POST"])
@permission_classes([IsAuthenticated])  # every role may change their own password
@throttle_classes([LoginThrottle])
def change_password(request):
    """{"old_password", "new_password"} -> a new token (the old ones stop working, other devices are signed out)."""
    user = request.user
    old = str(request.data.get("old_password", ""))
    new = str(request.data.get("new_password", ""))
    if not user.check_password(old):
        raise serializers.ValidationError({"old_password": ["Wrong password."]})
    if not new:
        raise serializers.ValidationError({"new_password": ["Enter a new password."]})
    try:
        validate_password(new, user)  # no rules when SIMPLE_PASSWORDS=True
    except DjangoValidationError as e:
        raise serializers.ValidationError({"new_password": list(e.messages)})
    user.set_password(new)
    user.save(update_fields=["password"])
    return Response({"token": make_token(user), "expires_in": TOKEN_MAX_AGE, "user": _user(user)})
