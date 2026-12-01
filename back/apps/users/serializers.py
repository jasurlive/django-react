from django.contrib.auth.hashers import make_password
from rest_framework import serializers

from .models import Users


class UsersSerializer(serializers.ModelSerializer):
    class Meta:
        model = Users
        fields = "__all__"
        # optional on edit (blank = keep the old one), required on create (see validate)
        extra_kwargs = {"password": {"write_only": True, "required": False, "allow_blank": True}}

    def validate_password(self, value):
        return make_password(value) if value else None

    def validate(self, data):
        if not data.get("password"):
            if self.instance is None:
                raise serializers.ValidationError({"password": "This field is required."})
            data.pop("password", None)  # edit without a new password
        return data
