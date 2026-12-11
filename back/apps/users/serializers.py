from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.accounts.roles import ROLES, role_of, set_role

User = get_user_model()


class UsersSerializer(serializers.ModelSerializer):
    """Django's own users: the accounts people log in with (apps/accounts)."""

    # optional on edit (blank = keep the old one), required on create (see validate)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)
    # display values built once on the server, so every client shows the same thing
    role = serializers.ChoiceField(choices=ROLES, default="member", write_only=True)  # read back in to_representation; admin / manager / member (apps/accounts/roles.py)
    full_name = serializers.SerializerMethodField()
    initials = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "email", "role", "is_active",
            "last_login", "date_joined", "password", "full_name", "initials",
        ]
        read_only_fields = ["last_login", "date_joined"]

    def to_representation(self, user):
        return {**super().to_representation(user), "role": role_of(user)}

    def get_full_name(self, user):
        return user.get_full_name() or user.username

    def get_initials(self, user):
        parts = [user.first_name, user.last_name] if user.first_name else [user.username]
        return "".join(p[0] for p in parts if p).upper()

    def validate(self, data):
        me = self.context["request"].user
        if self.instance is not None and self.instance.pk == me.pk:
            # don't lock yourself out
            if data.get("is_active") is False:
                raise serializers.ValidationError({"is_active": "You can't deactivate yourself."})
            if data.get("role", "admin") != "admin":
                raise serializers.ValidationError({"role": "You can't remove your own admin rights."})

        password = data.get("password")
        if password:
            candidate = self.instance or User(username=data.get("username", ""))
            try:
                validate_password(password, candidate)  # no rules when SIMPLE_PASSWORDS=True
            except DjangoValidationError as e:
                raise serializers.ValidationError({"password": list(e.messages)})
        elif self.instance is None:
            raise serializers.ValidationError({"password": "This field is required."})
        else:
            data.pop("password", None)  # edit without a new password
        return data

    def _save(self, user, data):
        password = data.pop("password", None)
        role = data.pop("role", None)
        for key, value in data.items():
            setattr(user, key, value)
        if password:
            user.set_password(password)  # also signs out the user's other sessions (tokens use the hash)
        if role:
            set_role(user, role)  # saves
        else:
            user.save()
        return user

    def create(self, validated_data):
        return self._save(User(), validated_data)

    def update(self, instance, validated_data):
        return self._save(instance, validated_data)
