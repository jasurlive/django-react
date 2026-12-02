from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from django.views.generic import RedirectView

# every app mounts under /api/ -> add: path("api/", include("apps.<name>.urls"))
urlpatterns = [
    path("", RedirectView.as_view(url=settings.FRONTEND_URL)),
    path("admin/", admin.site.urls),
    path("api/", include("apps.core.urls")),
    path("api/", include("apps.users.urls")),
    path("api/", include("apps.blog.urls")),
    path("api/", include("apps.reports.urls")),
    path("api/", include("apps.feedback.urls")),
    path("api/", include("apps.dashboard.urls")),
    path("api/", include("apps.visitors.urls")),
    path("api/", include("apps.notes.urls")),
    path("api/", include("apps.gallery.urls")),
    path("api/", include("apps.resumes.urls")),
]

# optional template apps (config/settings.py TEMPLATE_APPS): removing one there removes its URLs too
urlpatterns += [path("api/", include(f"{app}.urls")) for app in settings.TEMPLATE_APPS]

# uploaded files at /media/... (dev only; static() does nothing when DEBUG=False)
urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
