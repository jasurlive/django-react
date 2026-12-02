from rest_framework import serializers

from .models import Note


class NoteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Note
        fields = ["id", "title", "body", "status", "created", "updated"]

    def validate_title(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Title can't be empty.")
        return value


# input for POST /api/notes/<id>/move/ : either an exact column or a step
class MoveSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Note.Status.choices, required=False)
    direction = serializers.ChoiceField(choices=["left", "right"], required=False)

    def validate(self, data):
        if ("status" in data) == ("direction" in data):
            raise serializers.ValidationError('Send either "status" or "direction".')
        return data
