from django.db import models


class Note(models.Model):
    # the order here IS the board's column order (todo -> doing -> done). the frontend reads it
    # from /api/notes/board/ or /api/meta/, so add a column here and the UI follows
    class Status(models.TextChoices):
        TODO = "todo", "To do"
        DOING = "doing", "Doing"
        DONE = "done", "Done"

    title = models.CharField(max_length=200)
    body = models.TextField(blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.TODO)
    created = models.DateTimeField(auto_now_add=True)
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated"]  # last touched first in each column

    def __str__(self):
        return self.title

    # "fat model": rules about a Note live on the Note, not in views or in React
    def neighbour_status(self, direction):
        """Status one column to the left/right, or None at the edge of the board."""
        order = list(self.Status.values)
        i = order.index(self.status) + (1 if direction == "right" else -1)
        return order[i] if 0 <= i < len(order) else None
