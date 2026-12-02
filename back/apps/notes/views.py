# CASE: the backend owns the board. React only draws what it gets and says what the user did
#   GET    /api/notes/                    flat list (CRUD as usual)
#   GET    /api/notes/board/              columns in order, each with its count and cards
#   POST   /api/notes/<id>/move/          {"status": "done"}  or  {"direction": "left" | "right"}
#   GET    /api/notes/export/             notes.csv (CsvExportMixin from apps.core)
#   PATCH  /api/notes/<id>/               edit title/body/status
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.core.mixins import CsvExportMixin

from .models import Note
from .serializers import MoveSerializer, NoteSerializer


class NoteViewSet(CsvExportMixin, viewsets.ModelViewSet):
    queryset = Note.objects.all()
    serializer_class = NoteSerializer
    csv_fields = ["id", "title", "status", "body", "created", "updated"]

    @action(detail=False, methods=["get"])
    def board(self, request):
        notes = NoteSerializer(self.get_queryset(), many=True).data
        columns = [
            {"status": value, "label": label, "notes": [n for n in notes if n["status"] == value]}
            for value, label in Note.Status.choices
        ]
        for col in columns:
            col["count"] = len(col["notes"])
        return Response({"columns": columns, "total": len(notes)})

    @action(detail=True, methods=["post"])
    def move(self, request, pk=None):
        note = self.get_object()
        move = MoveSerializer(data=request.data)
        move.is_valid(raise_exception=True)

        new_status = move.validated_data.get("status") or note.neighbour_status(move.validated_data["direction"])
        if new_status is None:
            raise serializers.ValidationError({"direction": "The note is already in the edge column."})
        if new_status != note.status:
            note.status = new_status
            note.save(update_fields=["status", "updated"])
        return Response(NoteSerializer(note).data)
