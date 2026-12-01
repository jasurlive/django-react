# CASE: CRUD + a binary download
#   GET/POST /api/resumes/, GET/PUT/PATCH/DELETE /api/resumes/<id>/
#   GET /api/resumes/<id>/pdf/?lang=es  -> application/pdf attachment
from django.http import HttpResponse
from django.utils.text import slugify
from rest_framework import viewsets
from rest_framework.decorators import action

from .models import Resume
from .pdf import build_pdf
from .serializers import ResumeSerializer

# section titles printed in the PDF; add a language here when you add one in front/src/locales
LABELS = {
    "en": {"summary": "Profile", "experience": "Experience", "education": "Education", "skills": "Skills"},
    "es": {"summary": "Perfil", "experience": "Experiencia", "education": "Formación", "skills": "Habilidades"},
}


class ResumeViewSet(viewsets.ModelViewSet):
    queryset = Resume.objects.all()
    serializer_class = ResumeSerializer

    @action(detail=True, methods=["get"])
    def pdf(self, request, pk=None):
        resume = self.get_object()
        labels = LABELS.get(request.query_params.get("lang", "en"), LABELS["en"])
        response = HttpResponse(build_pdf(resume, labels), content_type="application/pdf")
        filename = f"{slugify(resume.name) or 'resume'}-cv.pdf"
        response["Content-Disposition"] = f'attachment; filename="{filename}"'
        return response
