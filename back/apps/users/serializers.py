from django.contrib.auth.hashers import make_password
from rest_framework import serializers

from .models import Users


class UsersSerializer(serializers.ModelSerializer):
    # display values built once on the server, so every client shows the same thing
    full_name = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()

    class Meta:
        model = Users
        fields = "__all__"
        # optional on edit (blank = keep the old one), required on create (see validate)
        extra_kwargs = {"password": {"write_only": True, "required": False, "allow_blank": True}}

    def get_full_name(self, user):
        return f"{user.firstname} {user.surname}".strip() or user.username

    def get_initials(self, user):
        parts = [user.firstname, user.surname] if user.firstname else [user.username]
        return "".join(p[0] for p in parts if p).upper()

    def validate_password(self, value):
        return make_password(value) if value else None

    def validate(self, data):
        if not data.get("password"):
            if self.instance is None:
                raise serializers.ValidationError({"password": "This field is required."})
            data.pop("password", None)  # edit without a new password
        return data
