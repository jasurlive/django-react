from rest_framework.routers import DefaultRouter

from .views import ResumeViewSet

router = DefaultRouter()
router.register("resumes", ResumeViewSet)
urlpatterns = router.urls
