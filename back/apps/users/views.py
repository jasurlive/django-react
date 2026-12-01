from django.db.models import Q
from rest_framework import viewsets

from .models import Users
from .serializers import UsersSerializer


class UsersViewSet(viewsets.ModelViewSet):
    serializer_class = UsersSerializer

    def get_queryset(self):
        # /api/users/?q=ali -> matches username, first name or surname
        users = Users.objects.order_by("id")
        q = self.request.query_params.get("q", "").strip()
        if q:
            users = users.filter(Q(username__icontains=q) | Q(firstname__icontains=q) | Q(surname__icontains=q))
        return users
