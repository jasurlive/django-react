from rest_framework import serializers

from .models import Upload

MAX_SIZE = 10 * 1024 * 1024  # 10 MB


class UploadSerializer(serializers.ModelSerializer):
    is_image = serializers.SerializerMethodField()

    class Meta:
        model = Upload
        fields = ["id", "file", "title", "content_type", "size", "is_image", "created"]
        read_only_fields = ["content_type", "size"]

    def get_is_image(self, obj):
        return obj.content_type.startswith("image/")

    def validate_file(self, file):
        if file.size > MAX_SIZE:
            raise serializers.ValidationError("File is larger than 10 MB.")
        return file

    def create(self, data):
        file = data["file"]
        data["content_type"] = getattr(file, "content_type", "") or ""
        data["size"] = file.size
        if not data.get("title"):
            data["title"] = file.name
        return super().create(data)
