# CASE: login / me / change password with function views
#   see apps.py in this folder for how to protect other endpoints with the token
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from apps.users.serializers import UsersSerializer

from .authentication import BearerTokenAuthentication
from .permissions import IsLoggedIn
from .serializers import ChangePasswordSerializer, LoginSerializer
from .tokens import TOKEN_MAX_AGE, make_token


class LoginThrottle(AnonRateThrottle):
    rate = "10/min"  # per IP: slows down password guessing


@api_view(["POST"])
@throttle_classes([LoginThrottle])
def login(request):
    serializer = LoginSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    user = serializer.validated_data["user"]
    return Response({"token": make_token(user), "expires_in": TOKEN_MAX_AGE, "user": UsersSerializer(user).data})


@api_view(["GET"])
@authentication_classes([BearerTokenAuthentication])
@permission_classes([IsLoggedIn])
def me(request):
    return Response(UsersSerializer(request.user).data)


@api_view(["POST"])
@authentication_classes([BearerTokenAuthentication])
@permission_classes([IsLoggedIn])
def change_password(request):
    serializer = ChangePasswordSerializer(data=request.data, context={"user": request.user})
    serializer.is_valid(raise_exception=True)
    user = serializer.save()
    # the old token is dead now (see tokens.py), hand out a new one so this device stays logged in
    return Response({"token": make_token(user)})
