from rest_framework import serializers

from .models import Resume

EXPERIENCE_KEYS = ["role", "company", "start", "end", "text"]
EDUCATION_KEYS = ["school", "degree", "start", "end"]


def clean_items(value, keys, label):
    """Keep only known keys as strings, drop empty rows. Rejects anything that isn't a list of objects."""
    if not isinstance(value, list):
        raise serializers.ValidationError(f"{label} must be a list.")
    if len(value) > 30:
        raise serializers.ValidationError(f"Too many {label} items (max 30).")
    rows = []
    for item in value:
        if not isinstance(item, dict):
            raise serializers.ValidationError(f"Each {label} item must be an object.")
        row = {k: str(item.get(k) or "").strip()[:500] for k in keys}
        if any(row.values()):
            rows.append(row)
    return rows


class SkillsField(serializers.JSONField):
    """Accepts ["Python", "React"] or the raw text "Python, React" straight from an input box."""

    def to_internal_value(self, data):
        if isinstance(data, str):
            data = data.split(",")
        return super().to_internal_value(data)


class ResumeSerializer(serializers.ModelSerializer):
    skills = SkillsField(required=False)

    class Meta:
        model = Resume
        fields = [
            "id", "name", "headline", "email", "phone", "location", "website",
            "summary", "skills", "experience", "education", "created", "updated",
        ]

    def validate_skills(self, value):
        if not isinstance(value, list):
            raise serializers.ValidationError("Skills must be a list.")
        # trim, drop blanks and case-insensitive duplicates, keep order
        seen, out = set(), []
        for s in (str(s).strip()[:50] for s in value):
            if s and s.lower() not in seen:
                seen.add(s.lower())
                out.append(s)
        return out[:50]

    def validate_experience(self, value):
        return clean_items(value, EXPERIENCE_KEYS, "experience")

    def validate_education(self, value):
        return clean_items(value, EDUCATION_KEYS, "education")
