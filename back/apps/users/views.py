from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers, viewsets

from .serializers import UsersSerializer


class UsersViewSet(viewsets.ModelViewSet):
    serializer_class = UsersSerializer  # everyone sees the list, only admins change it (the default RolePermission)

    def get_queryset(self):
        # /api/users/?q=ali -> matches username, first name, last name or email
        users = get_user_model().objects.prefetch_related("groups").order_by("id")
        q = self.request.query_params.get("q", "").strip()
        if q:
            users = users.filter(
                Q(username__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(email__icontains=q)
            )
        return users

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise serializers.ValidationError({"detail": "You can't delete yourself."})
        instance.delete()
