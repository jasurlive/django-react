# CASE: file uploads. multipart form, not JSON
#   POST /api/uploads/  form-data: file=<file>, title=<optional>
#   GET /api/uploads/   list (file is an absolute URL)
#   DELETE /api/uploads/<id>/  removes the row and the file
from rest_framework import mixins, viewsets
from rest_framework.parsers import FormParser, MultiPartParser

from .models import Upload
from .serializers import UploadSerializer


class UploadViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):  # no update: upload a new file instead
    queryset = Upload.objects.all()
    serializer_class = UploadSerializer
    parser_classes = [MultiPartParser, FormParser]
