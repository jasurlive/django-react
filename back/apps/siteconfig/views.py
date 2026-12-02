from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import public_settings


# GET /api/config/ -> only rows with is_public=True; private ones stay on the server
@api_view(["GET"])
def config(request):
    return Response(public_settings())
