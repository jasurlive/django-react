from django.db import models


class Activity(models.Model):
    class Action(models.TextChoices):
        CREATED = "created", "Created"
        UPDATED = "updated", "Updated"
        DELETED = "deleted", "Deleted"

    action = models.CharField(max_length=10, choices=Action.choices)
    model = models.CharField(max_length=100)  # "notes.note" (app_label.model_name)
    object_id = models.CharField(max_length=64)  # text, so it also fits UUID primary keys
    label = models.CharField(max_length=200)  # str(obj) at that moment; still readable after a delete
    actor = models.CharField(max_length=150, blank=True)  # username, if known
    created = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created", "-id"]
        verbose_name_plural = "activity"

    def __str__(self):
        return f"{self.model} #{self.object_id} {self.action}"
