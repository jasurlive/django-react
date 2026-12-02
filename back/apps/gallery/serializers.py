from django.conf import settings
from rest_framework import serializers

from .models import Upload

# one place for the limit: config/settings.py UPLOAD_MAX_BYTES. the frontend reads it from /api/meta/
MAX_SIZE = settings.UPLOAD_MAX_BYTES


class UploadSerializer(serializers.ModelSerializer):
    # computed here so the frontend just shows them
    is_image = serializers.SerializerMethodField()
    extension = serializers.SerializerMethodField()  # "PDF", "PNG", "" for none

    class Meta:
        model = Upload
        fields = ["id", "file", "title", "content_type", "size", "is_image", "extension", "created"]
        read_only_fields = ["content_type", "size"]

    def get_is_image(self, obj):
        return obj.content_type.startswith("image/")

    def get_extension(self, obj):
        name = obj.file.name.rsplit("/", 1)[-1]
        return name.rsplit(".", 1)[-1].upper() if "." in name else ""

    def validate_file(self, file):
        if file.size > MAX_SIZE:
            raise serializers.ValidationError(f"{file.name} is larger than {MAX_SIZE // (1024 * 1024)} MB.")
        return file

    def create(self, data):
        file = data["file"]
        data["content_type"] = getattr(file, "content_type", "") or ""
        data["size"] = file.size
        if not data.get("title"):
            data["title"] = file.name
        return super().create(data)
