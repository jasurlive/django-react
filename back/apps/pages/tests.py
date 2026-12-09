# run: python manage.py test apps.pages
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from apps.accounts.testing import LoggedInTestCase

from .models import Page, Record, Upload


class Api(LoggedInTestCase):
    def page(self, title, parent=None, **extra):
        res = self.client.post("/api/pages/", {"title": title, "parent": parent, **extra}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        return res.data["slug"]

    def field(self, slug, label, type="text", **extra):
        res = self.client.post(f"/api/pages/{slug}/fields/", {"label": label, "type": type, **extra}, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        return res.data

    def record(self, slug, data, status=201):
        res = self.client.post(f"/api/pages/{slug}/records/", {"data": data}, format="json")
        self.assertEqual(res.status_code, status, res.data)
        return res.data


class TreeTests(Api):
    def test_branches_nest_without_limit(self):
        parent = None
        for depth in range(12):
            parent = self.page(f"Level {depth}", parent)
        rows = self.client.get("/api/pages/").data
        self.assertEqual([r["depth"] for r in rows], list(range(12)))
        detail = self.client.get(f"/api/pages/{parent}/").data
        self.assertEqual(len(detail["breadcrumbs"]), 11)
        self.assertEqual(detail["breadcrumbs"][0]["title"], "Level 0")

    def test_menu_order_is_depth_first(self):
        a = self.page("A")
        self.page("B")
        self.page("A1", a)
        self.assertEqual([r["title"] for r in self.client.get("/api/pages/").data], ["A", "A1", "B"])

    def test_unique_slugs(self):
        self.assertEqual(self.page("Orders"), "orders")
        self.assertEqual(self.page("Orders"), "orders-2")

    def test_move_refuses_cycles(self):
        a = self.page("A")
        b = self.page("B", a)
        c = self.page("C", b)
        res = self.client.post(f"/api/pages/{a}/move/", {"parent": c}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.post(f"/api/pages/{c}/move/", {"parent": None}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertIsNone(Page.objects.get(slug=c).parent)
        options = {o["slug"] for o in self.client.get(f"/api/pages/{a}/").data["parent_options"]}
        self.assertNotIn(b, options)  # its own sub-page
        self.assertIn(c, options)

    def test_reorder_siblings(self):
        a, b, c = self.page("A"), self.page("B"), self.page("C")
        self.client.post(f"/api/pages/{c}/move/", {"index": 0}, format="json")
        self.assertEqual([r["slug"] for r in self.client.get("/api/pages/").data], [c, a, b])

    def test_builder_moves(self):
        # the calls front/src/pages/Builder.tsx makes: indent, outdent, drop before another page
        a, b, c = self.page("A"), self.page("B"), self.page("C")
        tree = lambda: [(r["slug"], r["parent"]) for r in self.client.get("/api/pages/").data]  # noqa: E731
        move = lambda slug, body: self.client.post(f"/api/pages/{slug}/move/", body, format="json")  # noqa: E731

        self.assertEqual(move(b, {"parent": a}).status_code, 200)  # indent: last inside the page above
        self.assertEqual(tree(), [(a, None), (b, a), (c, None)])
        move(b, {"parent": None, "index": 1})  # outdent: right after its old parent
        self.assertEqual(tree(), [(a, None), (b, None), (c, None)])
        move(c, {"parent": None, "index": 0})  # drop C before A (index among siblings without C)
        self.assertEqual(tree(), [(c, None), (a, None), (b, None)])
        move(a, {"parent": None, "index": 2})  # drag A down to the end of the top level
        self.assertEqual(tree(), [(c, None), (b, None), (a, None)])

    def test_categories(self):
        a = self.page("A", category="  Sales ")
        b = self.page("B", category="Stock")
        c = self.page("C", category="Sales")
        rows = lambda: [(r["slug"], r["category"]) for r in self.client.get("/api/pages/").data]  # noqa: E731
        self.assertEqual(rows(), [(a, "Sales"), (b, "Stock"), (c, "Sales")])  # cleaned

        # reorder: Stock first; inside a category the pages keep their order
        res = self.client.post("/api/pages/categories/reorder/", {"order": ["Stock"]}, format="json")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(rows(), [(b, "Stock"), (a, "Sales"), (c, "Sales")])

        # rename (onto an existing name merges), then edit one page's category
        self.client.post("/api/pages/categories/rename/", {"old": "Sales", "new": "Selling"}, format="json")
        self.assertEqual(rows(), [(b, "Stock"), (a, "Selling"), (c, "Selling")])
        self.client.patch(f"/api/pages/{c}/", {"category": ""}, format="json")
        self.assertEqual(rows()[2], (c, ""))
        self.assertEqual(self.client.post("/api/pages/categories/reorder/", {"order": "x"}, format="json").status_code, 400)

    def test_delete_removes_branch(self):
        a = self.page("A")
        b = self.page("B", a)
        self.field(b, "Name")
        self.record(b, {"name": "x"})
        self.assertEqual(self.client.get(f"/api/pages/{a}/").data["branch"], {"pages": 1, "records": 1})
        self.assertEqual(self.client.delete(f"/api/pages/{a}/").status_code, 204)
        self.assertFalse(Page.objects.exists())
        self.assertFalse(Record.objects.exists())

    def test_delete_refused_while_linked_from_outside(self):
        customers = self.page("Customers")
        orders = self.page("Orders")
        self.field(orders, "Customer", "reference", reference_page=customers)
        res = self.client.delete(f"/api/pages/{customers}/")
        self.assertEqual(res.status_code, 409)
        self.assertIn("Orders", res.data["detail"])

    def test_delete_allowed_when_link_is_inside_branch(self):
        shop = self.page("Shop")
        customers = self.page("Customers", shop)
        orders = self.page("Orders", shop)
        self.field(orders, "Customer", "reference", reference_page=customers)
        self.assertEqual(self.client.delete(f"/api/pages/{shop}/").status_code, 204)


class FieldTests(Api):
    def test_key_from_label(self):
        slug = self.page("P")
        self.assertEqual(self.field(slug, "Full name")["key"], "full_name")
        self.assertEqual(self.field(slug, "Full name")["key"], "full_name_2")
        self.assertEqual(self.field(slug, "2nd line")["key"], "f_2nd_line")

    def test_broken_definitions_refused(self):
        slug = self.page("P")
        bad = [
            {"label": "a", "type": "text", "validators": {"pattern": "("}},
            {"label": "b", "type": "integer", "validators": {"min_value": 5, "max_value": 1}},
            {"label": "c", "type": "select", "options": []},
            {"label": "d", "type": "reference"},
            {"label": "e", "type": "text", "validators": {"min_value": 1}},
            {"label": "f", "type": "integer", "default": "x"},
        ]
        for body in bad:
            res = self.client.post(f"/api/pages/{slug}/fields/", body, format="json")
            self.assertEqual(res.status_code, 400, body)

    def test_type_frozen_once_records_exist(self):
        slug = self.page("P")
        field = self.field(slug, "Name")
        self.record(slug, {"name": "x"})
        res = self.client.patch(f"/api/fields/{field['id']}/", {"type": "integer"}, format="json")
        self.assertEqual(res.status_code, 400)
        res = self.client.patch(f"/api/fields/{field['id']}/", {"label": "Full name"}, format="json")
        self.assertEqual(res.status_code, 200)

    def test_delete_field_drops_values(self):
        slug = self.page("P")
        self.field(slug, "Name")
        field = self.field(slug, "Note")
        rec = self.record(slug, {"name": "x", "note": "hello"})
        self.client.delete(f"/api/fields/{field['id']}/")
        self.assertNotIn("note", Record.objects.get(pk=rec["id"]).data)

    def test_reorder(self):
        slug = self.page("P")
        a, b = self.field(slug, "A"), self.field(slug, "B")
        res = self.client.post(f"/api/pages/{slug}/fields/reorder/", {"order": [b["id"], a["id"]]}, format="json")
        self.assertEqual([f["key"] for f in res.data], ["b", "a"])
        res = self.client.post(f"/api/pages/{slug}/fields/reorder/", {"order": [b["id"]]}, format="json")
        self.assertEqual(res.status_code, 400)


class RecordTests(Api):
    def setUp(self):
        self.slug = self.page("Products")
        self.field(self.slug, "Name", required=True, validators={"unique": True, "min_length": 2})
        self.field(self.slug, "Price", "decimal", validators={"min_value": 0, "decimal_places": 2})
        self.field(self.slug, "Size", "select", options=[{"value": "s", "label": "Small"}, "Large"])
        self.field(self.slug, "Email", "email")

    def test_values_are_cleaned(self):
        rec = self.record(self.slug, {"name": "  Tea   cup ", "price": "1,250.50", "size": "s", "email": "A@EXAMPLE.COM"})
        self.assertEqual(rec["data"], {"name": "Tea cup", "price": "1250.5", "size": "s", "email": "A@example.com"})
        self.assertEqual(rec["display"]["size"], "Small")
        self.assertEqual(rec["title"], "Tea cup")
        self.assertEqual(rec["number"], 1)

    def test_errors_per_field(self):
        self.record(self.slug, {"name": "Tea"})
        res = self.client.post(f"/api/pages/{self.slug}/records/", {"data": {"name": "tea", "price": "-1.234", "size": "xl", "email": "no"}}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(set(res.data["data"]), {"name", "price", "size", "email"})
        self.assertIn("already", res.data["data"]["name"][0])

    def test_unique_ignores_itself_on_edit(self):
        rec = self.record(self.slug, {"name": "Tea"})
        res = self.client.put(f"/api/records/{rec['id']}/", {"data": {"name": "Tea", "price": "2"}}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data["data"]["price"], "2")

    def test_search_sort_paginate(self):
        for name, price in [("Apple", "10"), ("Banana", "9"), ("Cherry", "100")]:
            self.record(self.slug, {"name": name, "price": price})
        data = self.client.get(f"/api/pages/{self.slug}/records/?sort=price").data
        self.assertEqual([r["title"] for r in data["results"]], ["Banana", "Apple", "Cherry"])  # numeric, not "10" < "9"
        data = self.client.get(f"/api/pages/{self.slug}/records/?q=an").data
        self.assertEqual([r["title"] for r in data["results"]], ["Banana"])
        data = self.client.get(f"/api/pages/{self.slug}/records/?page_size=2&page=2").data
        self.assertEqual((data["count"], data["pages"], len(data["results"])), (3, 2, 1))
        self.assertEqual([c["key"] for c in data["columns"]], ["name", "price", "size", "email"])

    def test_links_between_pages(self):
        orders = self.page("Orders", self.slug)
        self.field(orders, "Product", "reference", reference_page=self.slug, required=True)
        tea = self.record(self.slug, {"name": "Tea"})
        order = self.record(orders, {"product": tea["id"]})
        self.assertEqual(order["display"]["product"], "Tea")
        self.record(orders, {"product": 999}, status=400)
        # renaming the product renames what the order shows
        self.client.put(f"/api/records/{tea['id']}/", {"data": {"name": "Green tea"}}, format="json")
        self.assertEqual(Record.objects.get(pk=order["id"]).title, "Green tea")
        # a linked record can't be deleted
        self.assertEqual(self.client.delete(f"/api/records/{tea['id']}/").status_code, 409)
        self.client.delete(f"/api/records/{order['id']}/")
        self.assertEqual(self.client.delete(f"/api/records/{tea['id']}/").status_code, 204)

    def test_needs_fields(self):
        empty = self.page("Empty")
        self.record(empty, {}, status=409)

    def test_csv_export(self):
        self.record(self.slug, {"name": "=cmd", "price": "-5", "size": "Large"})
        res = self.client.get(f"/api/pages/{self.slug}/records/export/")
        self.assertEqual(res["Content-Type"], "text/csv; charset=utf-8")
        text = res.content.decode("utf-8-sig")
        self.assertTrue(text.startswith("#,Name,Price,Size,Email"))
        self.assertIn("1,'=cmd,-5,Large,", text)

    def test_schema(self):
        data = self.client.get("/api/schema/").data
        self.assertIn("reference", [t["value"] for t in data["types"]])
        self.assertIn("folder", data["icons"])



class FileFieldTests(Api):
    """File fields: format groups + custom extensions, size limit, uploads tied to records and cleaned up."""

    def setUp(self):
        self._media = tempfile.TemporaryDirectory()
        self.override = override_settings(MEDIA_ROOT=self._media.name)
        self.override.enable()

    def tearDown(self):
        self.override.disable()
        self._media.cleanup()

    def upload(self, field_id, name, content=b"data", status=201):
        res = self.client.post(f"/api/fields/{field_id}/upload/", {"file": SimpleUploadedFile(name, content)}, format="multipart")
        self.assertEqual(res.status_code, status, res.data)
        return res.data

    def test_formats_presets_and_custom(self):
        slug = self.page("Photos")
        f = self.field(slug, "Media", "file", validators={"file_kinds": ["image"], "file_extensions": ".DWG, stl"})
        self.assertEqual(f["validators"], {"file_kinds": ["image"], "file_extensions": ["dwg", "stl"]})
        self.upload(f["id"], "a.JPG")
        self.upload(f["id"], "plan.dwg")
        self.upload(f["id"], "x.exe", status=400)
        res = self.client.post(f"/api/pages/{slug}/fields/", {"label": "Bad", "type": "file", "validators": {"file_extensions": "no way!"}}, format="json")
        self.assertEqual(res.status_code, 400)

    def test_any_format_when_none_picked_and_size_limit(self):
        slug = self.page("Docs")
        f = self.field(slug, "File", "file", validators={"max_size_mb": 1})
        self.upload(f["id"], "whatever.xyz")
        self.upload(f["id"], "big.bin", b"x" * (1024 * 1024 + 1), status=400)

    def test_record_holds_files_and_drops_them(self):
        slug = self.page("Gallery")
        f = self.field(slug, "Photos", "file", validators={"max_files": 2})
        a, b, c = (self.upload(f["id"], n) for n in ("a.png", "b.png", "c.png"))
        self.record(slug, {"photos": [a["id"], b["id"], c["id"]]}, status=400)  # over max_files
        rec = self.record(slug, {"photos": [a, b["id"]]})
        self.assertEqual([x["name"] for x in rec["data"]["photos"]], ["a.png", "b.png"])
        self.assertEqual(rec["display"]["photos"], "a.png, b.png")
        self.assertEqual(self.client.get(f"/api/uploads/{a['id']}/").status_code, 200)
        # another record can't take a file that belongs to this one
        self.record(slug, {"photos": [a["id"]]}, status=400)
        # dropping a file deletes it
        res = self.client.put(f"/api/records/{rec['id']}/", {"data": {"photos": [b]}}, format="json")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertFalse(Upload.objects.filter(pk=a["id"]).exists())
        self.client.delete(f"/api/records/{rec['id']}/")
        self.assertFalse(Upload.objects.filter(pk=b["id"]).exists())

    def test_unsafe_types_download(self):
        slug = self.page("Files")
        f = self.field(slug, "File", "file")
        up = self.upload(f["id"], "x.html", b"<script>alert(1)</script>")
        res = self.client.get(f"/api/uploads/{up['id']}/")
        self.assertIn("attachment", res["Content-Disposition"])
        self.assertEqual(res["Content-Type"], "application/octet-stream")
