from django.db import models


class Resume(models.Model):
    name = models.CharField(max_length=100)
    headline = models.CharField(max_length=150, blank=True)  # e.g. "Frontend developer"
    email = models.CharField(max_length=150, blank=True)
    phone = models.CharField(max_length=50, blank=True)
    location = models.CharField(max_length=100, blank=True)
    website = models.CharField(max_length=200, blank=True)
    summary = models.TextField(blank=True)
    skills = models.JSONField(default=list, blank=True)  # ["Python", "React"]
    # lists of small dicts, shape checked in the serializer:
    # experience: [{"role", "company", "start", "end", "text"}]
    # education:  [{"school", "degree", "start", "end"}]
    experience = models.JSONField(default=list, blank=True)
    education = models.JSONField(default=list, blank=True)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated"]

    def __str__(self):
        return self.name
