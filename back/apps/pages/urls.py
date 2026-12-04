from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

router = SimpleRouter()
router.register("pages", views.PageViewSet, basename="pages")
router.register("fields", views.FieldViewSet, basename="fields")
router.register("records", views.RecordViewSet, basename="records")

urlpatterns = [
    path("schema/", views.schema),
    path("uploads/<int:pk>/", views.upload_file, name="upload-file"),
    *router.urls,
]
