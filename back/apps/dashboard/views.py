# CASE: an app with no models of its own. it reads the other apps and returns numbers
#   GET /api/dashboard/
# the response is "ready to draw": branch totals are added up here, so React does no math on it
from django.contrib.auth import get_user_model
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.pages.models import Record
from apps.pages.tree import Tree, record_counts


class DashboardView(APIView):  # APIView: you write get/post yourself, no serializer needed
    def get(self, request):
        tree = Tree()
        counts = record_counts()
        roots = [
            {
                "slug": tree.rows[pid]["slug"], "title": tree.rows[pid]["title"], "icon": tree.rows[pid]["icon"],
                "category": tree.rows[pid]["category"], "pages": len(branch) - 1, "records": sum(counts.get(p, 0) for p in branch),
            }
            for pid in tree.children(None)
            for branch in [tree.branch(pid)]
        ]
        recent = Record.objects.select_related("page").order_by("-updated")[:8]
        return Response({
            "pages": len(tree.rows),
            "records": sum(counts.values()),
            "users": get_user_model().objects.count(),
            "roots": roots,
            "recent": [
                {"id": r.pk, "title": r.title or f"#{r.number}", "page": {"slug": r.page.slug, "title": r.page.title}, "updated": r.updated}
                for r in recent
            ],
        })
