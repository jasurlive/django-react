# CASE: permissions decide WHO may call a view, after authentication decided who they ARE
#   permission_classes = [IsLoggedIn]                any valid token
#   permission_classes = [IsManager]                 token of a user with is_manager=True
#   permission_classes = [IsManagerOrReadOnly]       everyone may GET, managers may change
from rest_framework.permissions import SAFE_METHODS, BasePermission

from apps.users.models import Users


def _user(request):
    user = getattr(request, "user", None)
    return user if isinstance(user, Users) else None


class IsLoggedIn(BasePermission):
    message = "Log in first."

    def has_permission(self, request, view):
        return _user(request) is not None


class IsManager(BasePermission):
    message = "Only managers can do this."

    def has_permission(self, request, view):
        user = _user(request)
        return user is not None and user.is_manager


class IsManagerOrReadOnly(IsManager):
    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or super().has_permission(request, view)
