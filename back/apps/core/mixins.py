# CASE: reusable behaviour for ViewSets. a mixin adds endpoints/methods to any class that lists it
#
#   class NoteViewSet(CsvExportMixin, viewsets.ModelViewSet):
#       csv_fields = ["id", "title", "status", "created"]   # columns, in order
#
#   GET /api/notes/export/            -> notes.csv with every row
#   GET /api/notes/export/?status=done -> same filters as the list (it reuses get_queryset)
#
# the browser downloads it because of Content-Disposition: attachment, so a plain <a href> is enough
import csv

from django.http import HttpResponse
from rest_framework.decorators import action


class CsvExportMixin:
    csv_fields: list[str] = []  # model field names; "author__username" follows relations
    csv_filename = None  # default: <basename>.csv

    @action(detail=False, methods=["get"])
    def export(self, request):
        # prefetch_related(None): drop prefetches from get_queryset, plain rows don't need them
        rows = self.filter_queryset(self.get_queryset()).prefetch_related(None).values_list(*self.csv_fields)
        response = HttpResponse(content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="{self.csv_filename or self.basename}.csv"'
        response.write("﻿")  # BOM: Excel opens UTF-8 (é, ñ, ў) correctly
        writer = csv.writer(response)
        writer.writerow(self.csv_fields)
        writer.writerows(rows)
        return response
