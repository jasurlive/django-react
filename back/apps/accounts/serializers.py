from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from apps.users.models import Users


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, data):
        user = Users.objects.filter(username=data["username"]).first()
        # same message for "no such user" and "wrong password": don't tell attackers which usernames exist
        if user is None or not check_password(data["password"], user.password):
            raise serializers.ValidationError("Wrong username or password.")
        data["user"] = user
        return data


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)

    def validate_old_password(self, value):
        if not check_password(value, self.context["user"].password):
            raise serializers.ValidationError("Current password is wrong.")
        return value

    def validate_new_password(self, value):
        validate_password(value)  # AUTH_PASSWORD_VALIDATORS from settings: length, too common, numbers only
        return value

    def save(self):
        user = self.context["user"]
        user.password = make_password(self.validated_data["new_password"])
        user.save(update_fields=["password"])
        return user
