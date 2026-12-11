# ROLES: one per user, checked by the server on every write
#   admin   = superuser: everything (pages, fields, the builder, users)
#   manager = in the "manager" group: adds, edits and deletes records (and their files)
#   member  = everyone else: sees everything, changes nothing (except their own password)
from django.contrib.auth.models import Group
from rest_framework.permissions import SAFE_METHODS, BasePermission

ROLES = ("admin", "manager", "member")
MANAGER_GROUP = "manager"


def role_of(user):
    if user.is_superuser:
        return "admin"
    if any(g.name == MANAGER_GROUP for g in user.groups.all()):  # .all(): uses prefetch_related("groups")
        return "manager"
    return "member"


def set_role(user, role):
    """Saves the user too (admins also get /admin/)."""
    user.is_superuser = user.is_staff = role == "admin"
    user.save()
    group, _ = Group.objects.get_or_create(name=MANAGER_GROUP)
    if role == "manager":
        user.groups.add(group)
    else:
        user.groups.remove(group)


class RolePermission(BasePermission):
    """The default for the whole API (settings.REST_FRAMEWORK): reading needs a login, writing needs admin.
    A viewset lets managers write some actions with `manager_actions = {"records", ...}`."""

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if request.method in SAFE_METHODS or user.is_superuser:
            return True
        return getattr(view, "action", None) in getattr(view, "manager_actions", ()) and role_of(user) == "manager"
