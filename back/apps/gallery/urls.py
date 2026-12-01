from rest_framework.routers import DefaultRouter

from .views import UploadViewSet

router = DefaultRouter()
router.register("uploads", UploadViewSet)
urlpatterns = router.urls
