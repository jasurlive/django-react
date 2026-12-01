from django.db import models


class Upload(models.Model):
    file = models.FileField(upload_to="uploads/%Y/%m/")  # saved under MEDIA_ROOT
    title = models.CharField(max_length=200, blank=True)
    content_type = models.CharField(max_length=100, blank=True)  # e.g. image/png, set on upload
    size = models.PositiveIntegerField(default=0)  # bytes
    created = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created"]

    def __str__(self):
        return self.title or self.file.name

    def delete(self, *args, **kwargs):
        self.file.delete(save=False)  # remove the file from disk too, not just the row
        super().delete(*args, **kwargs)
