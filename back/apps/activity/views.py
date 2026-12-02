from rest_framework import viewsets

from apps.core.pagination import DefaultPagination

from .models import Activity
from .serializers import ActivitySerializer


class ActivityViewSet(viewsets.ReadOnlyModelViewSet):  # a log is written by signals, never by the API
    serializer_class = ActivitySerializer
    pagination_class = DefaultPagination

    def get_queryset(self):
        rows = Activity.objects.all()
        params = self.request.query_params
        if model := params.get("model"):
            rows = rows.filter(model=model.lower())
        if action := params.get("action"):
            rows = rows.filter(action=action)
        return rows
