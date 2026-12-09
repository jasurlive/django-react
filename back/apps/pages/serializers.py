import re

from django.utils.text import slugify
from rest_framework import serializers

from . import fieldtypes, services, tree
from .models import Field, Page


class FieldSerializer(serializers.ModelSerializer):
    key = serializers.CharField(max_length=50, required=False, allow_blank=True)  # blank = made from the label
    reference_page = serializers.SlugRelatedField(slug_field="slug", queryset=Page.objects.all(), required=False, allow_null=True)
    reference_page_title = serializers.CharField(source="reference_page.title", read_only=True, default=None)
    upload = serializers.SerializerMethodField()  # file fields: what the file picker accepts

    class Meta:
        model = Field
        fields = [
            "id", "key", "label", "type", "required", "help_text", "placeholder", "default", "options", "validators",
            "reference_page", "reference_page_title", "width", "show_in_list", "position", "upload",
        ]
        read_only_fields = ["position"]

    def get_upload(self, field):
        if field.type != "file":
            return None
        v = field.validators
        exts = fieldtypes.allowed_extensions(v)
        return {
            "accept": sorted(exts) if exts else None,  # None = any format
            "max_mb": v.get("max_size_mb", fieldtypes.FILE_DEFAULT_MB),
            "max_files": v.get("max_files", fieldtypes.FILE_MAX_COUNT),
        }

    def _page(self):
        return self.instance.page if self.instance else self.context["page"]

    def _get(self, data, name, fallback=None):
        return data[name] if name in data else getattr(self.instance, name, fallback) if self.instance else fallback

    def validate(self, data):
        page = self._page()
        field_type = self._get(data, "type")
        has_records = page.records.exists()

        key = (self._get(data, "key") or "").strip()
        if not key:
            key = self._free_key(page, data.get("label") or getattr(self.instance, "label", "") or "field")
        if not fieldtypes.KEY_RE.match(key):
            raise serializers.ValidationError({"key": ["Start with a letter; use lowercase letters, digits and _."]})
        if page.fields.filter(key=key).exclude(pk=getattr(self.instance, "pk", None)).exists():
            raise serializers.ValidationError({"key": ["Another field on this page uses this key."]})
        data["key"] = key

        # the key names the data in every record and the type decides how it was stored: both fixed once data exists
        if self.instance and has_records:
            if key != self.instance.key:
                raise serializers.ValidationError({"key": ["This page has records; the key can't change any more."]})
            if field_type != self.instance.type:
                raise serializers.ValidationError({"type": ["This page has records; the type can't change any more. Add a new field instead."]})

        try:
            data["validators"], data["options"] = fieldtypes.check_definition(field_type, self._get(data, "validators", {}), self._get(data, "options", []))
        except fieldtypes.FieldError as exc:
            detail = exc.args[0]
            raise serializers.ValidationError({k: [v] for k, v in detail.items()} if isinstance(detail, dict) else {"type": [detail]}) from exc

        if fieldtypes.TYPES[field_type].get("reference"):
            if self._get(data, "reference_page") is None:
                raise serializers.ValidationError({"reference_page": ["Pick the page this field links to."]})
        else:
            data["reference_page"] = None

        default = self._get(data, "default")
        if field_type in ("reference", "file") or fieldtypes.is_empty(default) or default is False:
            data["default"] = None
        else:
            try:
                data["default"] = fieldtypes.run_validators(field_type, fieldtypes.clean_value(field_type, default, data["options"]), data["validators"])
            except fieldtypes.FieldError as exc:
                raise serializers.ValidationError({"default": [str(exc)]}) from exc
        return data

    @staticmethod
    def _free_key(page, label):
        base = re.sub(r"[^a-z0-9]+", "_", slugify(label)).strip("_")[:40] or "field"
        if not base[0].isalpha():
            base = f"f_{base}"
        key, n = base, 2
        while page.fields.filter(key=key).exists():
            key, n = f"{base}_{n}", n + 1
        return key

    def create(self, validated_data):
        page = self.context["page"]
        validated_data["position"] = page.fields.count()
        return Field.objects.create(page=page, **validated_data)

    def update(self, instance, validated_data):
        field = super().update(instance, validated_data)
        services.refresh_records(field.page)  # labels of options may have changed: titles and search follow
        return field


class PageSerializer(serializers.ModelSerializer):
    """Create: {title, parent?, icon?, description?}. Edit: the same plus title_field. Moving between
    branches goes through POST /pages/<slug>/move/ so it can be checked against the whole tree."""

    parent = serializers.SlugRelatedField(slug_field="slug", queryset=Page.objects.all(), required=False, allow_null=True)

    class Meta:
        model = Page
        fields = ["id", "slug", "title", "description", "icon", "category", "parent", "title_field"]
        read_only_fields = ["slug"]

    def validate_title(self, value):
        value = " ".join(value.split())
        if not value:
            raise serializers.ValidationError("Give the page a name.")
        return value

    def validate_category(self, value):
        return tree.clean_category(value)

    def validate(self, data):
        if self.instance:
            data.pop("parent", None)
            key = data.get("title_field")
            if key and not self.instance.fields.filter(key=key).exists():
                raise serializers.ValidationError({"title_field": ["Pick a field of this page."]})
        return data

    def create(self, validated_data):
        parent = validated_data.get("parent")
        validated_data["slug"] = tree.unique_slug(validated_data["title"])
        validated_data["position"] = tree.append_position(parent.pk if parent else None)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        old_title_field = instance.title_field
        page = super().update(instance, validated_data)
        if page.title_field != old_title_field:
            services.refresh_records(page)
        return page
