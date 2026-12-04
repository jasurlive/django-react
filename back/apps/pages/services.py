"""Everything that writes records goes through here, so the rules are the same for the browser, scripts and tests.

Writes lock the page row first (select_for_update): record numbers never repeat and two people can't both
pass a `unique` check with the same value at the same moment.
"""

import csv
from datetime import timedelta

from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import APIException

from . import fieldtypes
from .models import Field, Page, Record, Upload
from .tree import Tree

UNTITLED = ("boolean", "textarea", "multiselect", "file")  # never used as a record's name


class Conflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "This can't be done right now."
    default_code = "conflict"


def fields_of(page):
    return list(page.fields.select_related("reference_page"))


def title_key(page, fields):
    """The field that names a record: the page's choice, else the first field (in form order) that makes a short name."""
    if page.title_field in {f.key for f in fields}:
        return page.title_field
    return next((f.key for f in fields if f.type not in UNTITLED), None)


# ---------------------------------------------------------------- display values


def reference_titles(fields, rows):
    """{record id: title} for every record that the reference fields of `rows` point at (one query)."""
    ids = {row.get(f.key) for f in fields if f.type == "reference" for row in rows}
    ids.discard(None)
    if not ids:
        return {}
    return {pk: title or f"#{number}" for pk, title, number in Record.objects.filter(pk__in=ids).values_list("pk", "title", "number")}


def display_value(field, value, ref_titles):
    """The text a person reads for a stored value (lists, CSV, record titles, links)."""
    if field.type == "boolean":
        return "✓" if value else ""
    if fieldtypes.is_empty(value):
        return ""
    if field.type in ("select", "multiselect"):
        labels = {o["value"]: o["label"] for o in field.options}
        return ", ".join(labels.get(v, v) for v in (value if isinstance(value, list) else [value]))
    if field.type == "reference":
        return ref_titles.get(value, f"#{value}")
    if field.type == "file":
        return ", ".join(str(f.get("name", "")) for f in value if isinstance(f, dict))
    return str(value)


def display(fields, data, ref_titles):
    return {f.key: display_value(f, data.get(f.key), ref_titles) for f in fields}


def _derived(page, fields, data, number):
    """(title, search_text) stored on the record."""
    refs = reference_titles(fields, [data])
    shown = display(fields, data, refs)
    key = title_key(page, fields)
    title = shown.get(key, "") if key else ""
    words = [f"#{number}", *(v for f in fields if f.type != "boolean" and (v := shown[f.key]))]
    return title[:255], " ".join(words).lower()[:20_000]


def refresh_records(page, records=None):
    """Recompute title + search text of the page's records (all by default), after its fields changed."""
    fields = fields_of(page)
    with transaction.atomic():
        for record in (records if records is not None else Record.objects.filter(page=page)).select_for_update():
            title, search = _derived(page, fields, record.data, record.number)
            if (title, search) != (record.title, record.search_text):
                Record.objects.filter(pk=record.pk).update(title=title, search_text=search)


def serialize(record, fields, ref_titles):
    return {
        "id": record.pk, "number": record.number, "title": record.title or f"#{record.number}",
        "data": {f.key: record.data.get(f.key) for f in fields},
        "display": display(fields, record.data, ref_titles),
        "created": record.created, "updated": record.updated,
    }


# ---------------------------------------------------------------- validation


def clean_data(page, fields, raw, instance=None):
    """Clean and check every field. Returns the data to store or raises 400 {"data": {key: [message]}}.
    Keys the page doesn't define are dropped; on edit a missing key keeps its stored value."""
    if not isinstance(raw, dict):
        raise serializers.ValidationError({"data": ["Must be an object of field values."]})
    data, errors = {}, {}
    for field in fields:
        if field.key in raw:
            value = raw[field.key]
        elif instance is not None:
            value = instance.data.get(field.key)
        else:
            value = field.default
        try:
            value = fieldtypes.clean_value(field.type, value, field.options)
            if fieldtypes.is_empty(value):
                if field.required:
                    raise fieldtypes.FieldError("This field is required.")
            else:
                fieldtypes.run_validators(field.type, value, field.validators)
                if field.type == "reference" and not Record.objects.filter(pk=value, page_id=field.reference_page_id).exists():
                    raise fieldtypes.FieldError("That record doesn't exist any more.")
                if field.type == "file":
                    value = _files(field, value, instance)
                if field.validators.get("unique") and _taken(page, field, value, instance):
                    raise fieldtypes.FieldError("Another record already uses this value.")
        except fieldtypes.FieldError as exc:
            errors[field.key] = [str(exc)]
            continue
        data[field.key] = value
    if errors:
        raise serializers.ValidationError({"data": errors})
    return data


def _files(field, ids, instance):
    """Uploads of this field, not claimed by another record, as stored values (in the order sent)."""
    found = {u.pk: u for u in Upload.objects.filter(pk__in=ids, field=field) if u.record_id in (None, getattr(instance, "pk", None))}
    if len(found) != len(ids):
        raise fieldtypes.FieldError("A file is missing; upload it again.")
    return [found[pk].as_value() for pk in ids]


def _claim_uploads(record, fields):
    """Tie the record's files to it and delete the files it no longer holds."""
    ids = [f["id"] for field in fields if field.type == "file" for f in (record.data.get(field.key) or [])]
    Upload.objects.filter(pk__in=ids).update(record=record)
    for upload in Upload.objects.filter(record=record).exclude(pk__in=ids):
        upload.delete()  # one by one so the file on disk goes too


def sweep_uploads():
    """Delete files that were uploaded but never saved with a record (form closed) a day later."""
    for upload in Upload.objects.filter(record__isnull=True, created__lt=timezone.now() - timedelta(days=1)):
        upload.delete()


def _taken(page, field, value, instance):
    lookup = f"data__{field.key}__iexact" if isinstance(value, str) else f"data__{field.key}"
    others = Record.objects.filter(page=page, **{lookup: value})
    return (others.exclude(pk=instance.pk) if instance else others).exists()


# ---------------------------------------------------------------- writes


def _lock(page):
    return Page.objects.select_for_update().get(pk=page.pk)


def create_record(page, raw):
    with transaction.atomic():
        page = _lock(page)
        fields = fields_of(page)
        if not fields:
            raise Conflict("Add fields to this page first.")
        data = clean_data(page, fields, raw)
        number = page.next_number
        Page.objects.filter(pk=page.pk).update(next_number=number + 1)
        title, search = _derived(page, fields, data, number)
        record = Record.objects.create(page=page, number=number, data=data, title=title, search_text=search)
        _claim_uploads(record, fields)
        return record


def update_record(record, raw):
    with transaction.atomic():
        page = _lock(record.page)
        record = Record.objects.select_for_update().get(pk=record.pk)
        fields = fields_of(page)
        record.data = clean_data(page, fields, raw, instance=record)
        record.title, record.search_text = _derived(page, fields, record.data, record.number)
        record.save()
        _claim_uploads(record, fields)
        _refresh_linkers(record)
        return record


def _linking_fields(page_ids):
    return Field.objects.filter(type="reference", reference_page_id__in=page_ids).select_related("page")


def _refresh_linkers(record):
    """Records that link to `record` show its title: keep their titles and search text in step."""
    for field in _linking_fields([record.page_id]):
        refresh_records(field.page, Record.objects.filter(page=field.page, **{f"data__{field.key}": record.pk}))


def linked_from(record):
    """'Page #n' for records whose link fields point at `record` (a few, for the error message)."""
    found = []
    for field in _linking_fields([record.page_id]):
        for other in Record.objects.filter(page=field.page, **{f"data__{field.key}": record.pk})[:3]:
            found.append(f"{field.page.title} #{other.number}")
    return found


def delete_record(record):
    with transaction.atomic():
        _lock(record.page)
        if users := linked_from(record):
            raise Conflict(f"Other records link to this one: {', '.join(users[:5])}. Change them first.")
        record.delete()


# ---------------------------------------------------------------- page and field changes


def delete_page(page):
    """Delete a page with its whole branch (sub-pages, fields, records). Refused while pages outside the
    branch link to it, so no record is left pointing at nothing."""
    with transaction.atomic():
        branch = Tree().branch(page.pk)
        outside = _linking_fields(branch).exclude(page_id__in=branch)
        if outside.exists():
            names = sorted({f"{f.page.title} → {f.label}" for f in outside[:5]})
            raise Conflict(f"Fields on other pages link here: {', '.join(names)}. Remove those links first.")
        page.delete()


def delete_field(field):
    """Delete a field and its values from every record of the page."""
    with transaction.atomic():
        page = _lock(field.page)
        key = field.key
        field.delete()
        for record in Record.objects.select_for_update().filter(page=page, data__has_key=key):
            record.data.pop(key, None)
            Record.objects.filter(pk=record.pk).update(data=record.data)
        if page.title_field == key:
            Page.objects.filter(pk=page.pk).update(title_field="")
            page.title_field = ""
        refresh_records(page)


def reorder_fields(page, order):
    ids = list(page.fields.values_list("pk", flat=True))
    if not isinstance(order, list) or sorted(order) != sorted(ids):
        raise serializers.ValidationError({"order": ["Send every field id of this page once."]})
    with transaction.atomic():
        for position, pk in enumerate(order):
            Field.objects.filter(pk=pk, page=page).update(position=position)


# ---------------------------------------------------------------- export


def export_csv(page, records):
    fields = fields_of(page)
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{page.slug}.csv"'
    response.write("﻿")  # BOM: Excel opens UTF-8 (é, ñ, ў) correctly
    writer = csv.writer(response)
    writer.writerow(["#", *(f.label for f in fields)])
    records = list(records)
    refs = reference_titles(fields, [r.data for r in records])
    for record in records:
        shown = display(fields, record.data, refs)
        writer.writerow([record.number, *(_csv_safe(f, shown[f.key]) for f in fields)])
    return response


def _csv_safe(field, text):
    # text starting with = + - @ would run as a formula in Excel: prefix it with ' (numbers stay numbers)
    return "'" + text if field.type not in fieldtypes.NUMERIC and text[:1] in ("=", "+", "-", "@") else text
