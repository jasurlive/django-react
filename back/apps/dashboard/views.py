# CASE: an app with no models of its own. it reads other apps and returns numbers
#   GET /api/dashboard/
# the response is "ready to draw": every status is present (0 when empty) and totals the
# home page needs are computed here, so React does no math on it
from django.db.models import Count
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.blog.models import Post
from apps.gallery.models import Upload
from apps.notes.models import Note
from apps.resumes.models import Resume
from apps.users.models import Users


def count_by(model, field, choices):
    # values().annotate() -> GROUP BY: {"draft": 2, "published": 5}
    rows = model.objects.values(field).annotate(count=Count("id")).order_by(field)
    found = {row[field]: row["count"] for row in rows}
    return {value: found.get(value, 0) for value in choices.values}  # zero-fill missing statuses


class DashboardView(APIView):  # APIView: you write get/post yourself, no serializer needed
    def get(self, request):
        posts = count_by(Post, "status", Post.Status)
        notes = count_by(Note, "status", Note.Status)
        return Response({
            "users": Users.objects.count(),
            "posts": posts,
            "notes": notes,
            "open_notes_count": notes[Note.Status.TODO] + notes[Note.Status.DOING],
            "uploads": Upload.objects.count(),
            "resumes": Resume.objects.count(),
            "latest_posts": list(Post.objects.values("id", "title", "status")[:5]),
            "open_notes": list(Note.objects.exclude(status=Note.Status.DONE).values("id", "title", "status")[:5]),
        })
