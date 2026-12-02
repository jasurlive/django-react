# CASE: an abstract base model. it has no table of its own, its fields are copied into every child
#   class Order(TimeStampedModel):
#       ...            # gets `created` and `updated` for free
from django.db import models


class TimeStampedModel(models.Model):
    created = models.DateTimeField(auto_now_add=True)  # set once on create
    updated = models.DateTimeField(auto_now=True)  # set on every save()

    class Meta:
        abstract = True  # no table, no migration for this class
