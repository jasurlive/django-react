# CASE: an app with no models of its own. it reads other apps and returns numbers
#   GET /api/dashboard/
from django.db.models import Count
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.blog.models import Post
from apps.gallery.models import Upload
from apps.notes.models import Note
from apps.resumes.models import Resume
from apps.users.models import Users


def count_by(model, field):
    # values().annotate() -> GROUP BY: {"draft": 2, "published": 5}
    rows = model.objects.values(field).annotate(count=Count("id")).order_by(field)
    return {row[field]: row["count"] for row in rows}


class DashboardView(APIView):  # APIView: you write get/post yourself, no serializer needed
    def get(self, request):
        return Response({
            "users": Users.objects.count(),
            "posts": count_by(Post, "status"),
            "notes": count_by(Note, "status"),
            "uploads": Upload.objects.count(),
            "resumes": Resume.objects.count(),
            "latest_posts": list(Post.objects.values("id", "title", "status")[:5]),
            "open_notes": list(Note.objects.exclude(status=Note.Status.DONE).values("id", "title", "status")[:5]),
        })
