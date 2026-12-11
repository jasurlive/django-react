"""The page builder API. Everything that decides something happens here or in services.py / tree.py;
the frontend only draws the answers.

  GET    /api/schema/                         field types, validators, icons (the field editor is drawn from it)
  GET    /api/pages/                          every page in menu order: depth, parent, sizes
  POST   /api/pages/                          {title, parent?, icon?, description?, category?} (parent = a slug: sub-page)
  GET    /api/pages/<slug>/                   page + breadcrumbs, sub-pages, fields, where it may move
  PATCH  /api/pages/<slug>/                   {title?, description?, icon?, category?, title_field?}
  DELETE /api/pages/<slug>/                   the page and its whole branch
  POST   /api/pages/<slug>/move/              {parent: slug|null, index?}
  POST   /api/pages/categories/rename/        {old, new} (category of the top-level pages, "" = none)
  POST   /api/pages/categories/reorder/       {order: [category names]}
  POST   /api/pages/<slug>/fields/            add a field
  POST   /api/pages/<slug>/fields/reorder/    {order: [field ids]}
  GET    /api/pages/<slug>/records/           ?q= &sort=<key>|-<key>|number|title|updated &page= &page_size=
  POST   /api/pages/<slug>/records/           {data: {key: value}}
  GET    /api/pages/<slug>/records/export/    CSV with what the list shows (same ?q= and ?sort=)
  GET|PATCH|DELETE /api/fields/<id>/
  GET|PUT|DELETE   /api/records/<id>/        PUT {data: {...}}
  POST   /api/fields/<id>/upload/             multipart {file}: checked against the field's formats and size
  GET    /api/uploads/<id>/                   the file (images, video, audio, PDF open inline; the rest downloads)
"""

import math
import mimetypes
import os

from django.db.models import FloatField
from django.db.models.fields.json import KT
from django.db.models.functions import Cast, Lower
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from . import fieldtypes, services, tree
from .models import ICONS, Field, Page, Record, Upload
from .serializers import FieldSerializer, PageSerializer

MAX_PAGE_SIZE = 100


@api_view(["GET"])
def schema(request):
    return Response({**fieldtypes.describe(), "icons": ICONS})


def _int(value, default, low, high):
    try:
        return max(low, min(int(value), high))
    except (TypeError, ValueError):
        return default


class PageViewSet(viewsets.ModelViewSet):
    manager_actions = {"records"}  # adding records; the page structure stays admin-only
    queryset = Page.objects.all()
    serializer_class = PageSerializer
    lookup_field = "slug"
    http_method_names = ["get", "post", "patch", "delete"]

    def list(self, request):
        return Response(tree.flat())

    def retrieve(self, request, slug=None):
        return Response(self._detail(self.get_object()))

    def create(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(self._detail(serializer.save()), status=status.HTTP_201_CREATED)

    def partial_update(self, request, slug=None):
        serializer = self.get_serializer(self.get_object(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(self._detail(serializer.save()))

    def destroy(self, request, slug=None):
        services.delete_page(self.get_object())
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _detail(self, page):
        t = tree.Tree()
        counts = tree.record_counts()
        fields = services.fields_of(page)
        siblings = t.children(page.parent_id)
        branch = t.branch(page.pk)
        return {
            **PageSerializer(page).data,
            "title_key": services.title_key(page, fields),
            "breadcrumbs": [{"slug": t.rows[pid]["slug"], "title": t.rows[pid]["title"]} for pid in t.ancestors(page.pk)],
            "children": [
                {
                    "slug": t.rows[pid]["slug"], "title": t.rows[pid]["title"], "icon": t.rows[pid]["icon"],
                    "children_count": len(t.children(pid)), "record_count": counts.get(pid, 0),
                }
                for pid in t.children(page.pk)
            ],
            "fields": FieldSerializer(fields, many=True).data,
            "record_count": counts.get(page.pk, 0),
            "branch": {"pages": len(branch) - 1, "records": sum(counts.get(pid, 0) for pid in branch)},
            "parent_options": tree.parent_options(page, t),
            "index": siblings.index(page.pk),
            "siblings": len(siblings),
        }

    @action(detail=False, methods=["post"], url_path="categories/rename")
    def rename_category(self, request):
        """{old, new}: every page in `old` goes to `new` ("" = no category)."""
        changed = tree.rename_category(request.data.get("old", ""), request.data.get("new", ""))
        return Response({"changed": changed, "pages": tree.flat()})

    @action(detail=False, methods=["post"], url_path="categories/reorder")
    def reorder_categories(self, request):
        """{order: [names]}: the top-level pages regrouped in that category order."""
        tree.reorder_categories(request.data.get("order"))
        return Response(tree.flat())

    @action(detail=True, methods=["post"])
    def move(self, request, slug=None):
        page = self.get_object()
        parent_slug = request.data.get("parent", page.parent.slug if page.parent else None)
        parent = get_object_or_404(Page, slug=parent_slug) if parent_slug else None
        index = request.data.get("index")
        tree.move(page, parent, None if index is None else _int(index, 0, 0, 10**6))
        return Response(self._detail(page))

    @action(detail=True, methods=["post"], url_path="fields")
    def add_field(self, request, slug=None):
        page = self.get_object()
        serializer = FieldSerializer(data=request.data, context={"page": page})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="fields/reorder")
    def reorder_fields(self, request, slug=None):
        page = self.get_object()
        services.reorder_fields(page, request.data.get("order"))
        return Response(FieldSerializer(services.fields_of(page), many=True).data)

    # ------------------------------------------------------------ records of this page

    def _records(self, page, fields):
        records = Record.objects.filter(page=page)
        q = self.request.query_params.get("q", "").strip().lower()
        for word in q.split()[:10]:
            records = records.filter(search_text__contains=word)
        return records.order_by(*self._ordering(fields))

    def _ordering(self, fields):
        sort = self.request.query_params.get("sort", "-number")
        desc = sort.startswith("-")
        name = sort.lstrip("-")
        by_key = {f.key: f for f in fields}
        if name in ("number", "updated", "created"):
            return [f"-{name}" if desc else name]
        if name == "title":
            expr = Lower("title")
        elif name in by_key:
            field = by_key[name]
            value = KT(f"data__{name}")
            expr = Cast(value, FloatField()) if field.type in fieldtypes.NUMERIC else Lower(value)
        else:
            return ["-number"]
        return [expr.desc(nulls_last=True) if desc else expr.asc(nulls_last=True), "-number"]

    @action(detail=True, methods=["get", "post"])
    def records(self, request, slug=None):
        page = self.get_object()
        if request.method == "POST":
            record = services.create_record(page, request.data.get("data"))
            fields = services.fields_of(page)
            return Response(services.serialize(record, fields, services.reference_titles(fields, [record.data])), status=status.HTTP_201_CREATED)

        fields = services.fields_of(page)
        records = self._records(page, fields)
        count = records.count()
        size = _int(request.query_params.get("page_size"), 25, 1, MAX_PAGE_SIZE)
        pages = max(1, math.ceil(count / size))
        number = _int(request.query_params.get("page"), 1, 1, pages)
        rows = list(records[(number - 1) * size:number * size])
        refs = services.reference_titles(fields, [r.data for r in rows])
        return Response({
            "count": count, "page": number, "pages": pages,
            "columns": [{"key": f.key, "label": f.label, "type": f.type} for f in fields if f.show_in_list],
            "results": [services.serialize(r, fields, refs) for r in rows],
        })

    @action(detail=True, methods=["get"], url_path="records/export")
    def export(self, request, slug=None):
        page = self.get_object()
        return services.export_csv(page, self._records(page, services.fields_of(page)))


class FieldViewSet(mixins.RetrieveModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    queryset = Field.objects.select_related("page", "reference_page")
    serializer_class = FieldSerializer
    http_method_names = ["get", "post", "patch", "delete"]  # post: only the upload action (no create route here)
    manager_actions = {"upload"}  # files for record values

    def perform_destroy(self, instance):
        services.delete_field(instance)

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser])
    def upload(self, request, pk=None):
        field = self.get_object()
        if field.type != "file":
            return Response({"file": ["This field doesn't take files."]}, status=status.HTTP_400_BAD_REQUEST)
        sent = request.FILES.get("file")
        if sent is None:
            return Response({"file": ["Choose a file."]}, status=status.HTTP_400_BAD_REQUEST)
        name = os.path.basename(sent.name or "file").strip()[-200:] or "file"
        try:
            fieldtypes.check_upload(field.validators, name, sent.size)
        except fieldtypes.FieldError as exc:
            return Response({"file": [str(exc)]}, status=status.HTTP_400_BAD_REQUEST)
        services.sweep_uploads()
        content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
        upload = Upload.objects.create(field=field, file=sent, name=name, size=sent.size, content_type=content_type)
        return Response(upload.as_value(), status=status.HTTP_201_CREATED)


# shown in the browser; anything else (html, svg, scripts, office files) is sent as a download
INLINE_TYPES = ("image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/bmp", "application/pdf")


@api_view(["GET"])
def upload_file(request, pk):
    upload = get_object_or_404(Upload, pk=pk)
    inline = upload.content_type in INLINE_TYPES or upload.content_type.split("/")[0] in ("video", "audio")
    response = FileResponse(
        upload.file.open("rb"), as_attachment=not inline, filename=upload.name,
        content_type=upload.content_type if inline else "application/octet-stream",
    )
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Security-Policy"] = "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'"
    response["Cache-Control"] = "private, max-age=86400"
    return response


class RecordViewSet(viewsets.ViewSet):
    manager_actions = {"update", "destroy"}
    def _get(self, pk):
        return get_object_or_404(Record.objects.select_related("page"), pk=pk)

    def _out(self, record):
        fields = services.fields_of(record.page)
        data = services.serialize(record, fields, services.reference_titles(fields, [record.data]))
        return {**data, "page": {"slug": record.page.slug, "title": record.page.title}}

    def retrieve(self, request, pk=None):
        return Response(self._out(self._get(pk)))

    def update(self, request, pk=None):
        return Response(self._out(services.update_record(self._get(pk), request.data.get("data"))))

    def destroy(self, request, pk=None):
        services.delete_record(self._get(pk))
        return Response(status=status.HTTP_204_NO_CONTENT)

