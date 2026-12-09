import uuid

from django.core.validators import RegexValidator
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver

from apps.core.models import TimeStampedModel

from . import fieldtypes

key_validator = RegexValidator(fieldtypes.KEY_RE.pattern, "Start with a letter; use lowercase letters, digits and _.")

# icon names the frontend can draw (front/src/lib/icons.tsx); served at /api/schema/
ICONS = [
    "folder", "file", "grid", "box", "users", "user", "cart", "truck", "clipboard", "briefcase",
    "dollar", "calendar", "tool", "package", "database", "layers", "home", "flag", "tag", "map",
    "phone", "book", "star", "heart", "check", "image", "mail", "globe", "settings", "zap",
]


class Page(TimeStampedModel):
    """A screen people fill in. Pages form a tree: any page can hold sub-pages (branches), without a depth
    limit. Each page has its own fields (Field) and rows (Record). Tree rules live in tree.py."""

    parent = models.ForeignKey("self", null=True, blank=True, on_delete=models.CASCADE, related_name="children")
    slug = models.SlugField(max_length=60, unique=True)  # made from the title once, never renamed: stable links
    title = models.CharField(max_length=80)
    description = models.CharField(max_length=300, blank=True)
    icon = models.CharField(max_length=20, default="folder", choices=[(i, i) for i in ICONS])
    # groups the top-level pages in the sidebar, on the home page and in the builder ("" = no category).
    # The categories' order is the order of their first page (tree.reorder_categories)
    category = models.CharField(max_length=40, blank=True)
    position = models.PositiveIntegerField(default=0)  # order among its siblings
    title_field = models.CharField(max_length=50, blank=True, help_text="Key of the field that names a record; empty = first text field")
    next_number = models.PositiveIntegerField(default=1, editable=False)

    class Meta:
        ordering = ["position", "id"]

    def __str__(self):
        return self.title


class Field(TimeStampedModel):
    class Width(models.TextChoices):
        FULL = "full", "Full width"
        HALF = "half", "Half"

    page = models.ForeignKey(Page, on_delete=models.CASCADE, related_name="fields")
    key = models.CharField(max_length=50, validators=[key_validator], help_text="Name in the data; fixed once records exist")
    label = models.CharField(max_length=80)
    type = models.CharField(max_length=20, choices=[(k, v["label"]) for k, v in fieldtypes.TYPES.items()])
    required = models.BooleanField(default=False)
    help_text = models.CharField(max_length=200, blank=True)
    placeholder = models.CharField(max_length=100, blank=True)
    default = models.JSONField(null=True, blank=True)
    options = models.JSONField(default=list, blank=True)  # [{"value": "eu", "label": "Europe"}] for select / multiselect
    validators = models.JSONField(default=dict, blank=True)  # {"min_length": 3, "unique": true}
    # RESTRICT: a linked page can't be deleted on its own, but can when this field goes in the same delete
    reference_page = models.ForeignKey(Page, null=True, blank=True, on_delete=models.RESTRICT, related_name="referenced_by")
    width = models.CharField(max_length=10, choices=Width.choices, default=Width.FULL)
    show_in_list = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [models.UniqueConstraint(fields=["page", "key"], name="unique_field_key_per_page")]

    def __str__(self):
        return f"{self.page.slug}.{self.key}"


def _upload_path(instance, filename):
    # random folder per file: names can repeat and the URL can't be guessed from the name
    return f"uploads/{instance.field.page_id}/{uuid.uuid4().hex}/{filename}"


class Upload(TimeStampedModel):
    """A file sent to a file field. Records hold [{"id", "name", "size", "type"}]; the bytes live here.
    An upload belongs to no record until a record is saved with it. Files go with their record or field,
    when a record drops them (services.py), and unclaimed ones after a day (services.sweep_uploads)."""

    field = models.ForeignKey(Field, on_delete=models.CASCADE, related_name="uploads")
    record = models.ForeignKey("Record", null=True, blank=True, on_delete=models.CASCADE, related_name="uploads")
    file = models.FileField(upload_to=_upload_path, max_length=255)
    name = models.CharField(max_length=200)  # the name it had on the person's device
    size = models.PositiveBigIntegerField()
    content_type = models.CharField(max_length=100, blank=True)

    def __str__(self):
        return self.name

    def as_value(self):
        return {"id": self.pk, "name": self.name, "size": self.size, "type": self.content_type}


class Record(TimeStampedModel):
    """One row of a page. Its values live in `data`, keyed by the page's field keys, already validated
    by services.py. `title` and `search_text` are derived copies for lists, links and ?q=."""

    page = models.ForeignKey(Page, on_delete=models.CASCADE, related_name="records")
    number = models.PositiveIntegerField()  # per page, always increasing
    data = models.JSONField(default=dict)
    title = models.CharField(max_length=255, blank=True)
    search_text = models.TextField(blank=True)

    class Meta:
        ordering = ["-number"]
        constraints = [models.UniqueConstraint(fields=["page", "number"], name="unique_record_number_per_page")]
        indexes = [models.Index(fields=["page", "-updated"])]

    def __str__(self):
        return f"#{self.number} {self.title}".strip()


@receiver(post_delete, sender=Upload)
def _remove_file(sender, instance, **kwargs):
    # the row is gone (record, field or page deleted, or the file dropped): remove the bytes too
    instance.file.delete(save=False)
