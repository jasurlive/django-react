from django.core.cache import cache
from django.db import models

CACHE_KEY = "siteconfig:all"
CACHE_SECONDS = 300  # also the longest time another server process may show an old value


class Setting(models.Model):
    key = models.SlugField(max_length=50, unique=True)  # letters, numbers, - and _
    value = models.JSONField(default=None, null=True, blank=True)
    description = models.CharField(max_length=200, blank=True)  # shown in the admin: what does it do?
    is_public = models.BooleanField(default=False)  # True = returned by GET /api/config/ to anyone
    updated = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]

    def __str__(self):
        return self.key

    # the cache holds all rows at once: one query fills it, then every read is free
    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        cache.delete(CACHE_KEY)

    def delete(self, *args, **kwargs):
        super().delete(*args, **kwargs)
        cache.delete(CACHE_KEY)


def _all():
    rows = cache.get(CACHE_KEY)
    if rows is None:
        rows = {s.key: (s.value, s.is_public) for s in Setting.objects.all()}
        cache.set(CACHE_KEY, rows, CACHE_SECONDS)
    return rows


def get_setting(key, default=None):
    value, _ = _all().get(key, (default, False))
    return value


def is_enabled(flag):
    return get_setting(flag, False) is True


def public_settings():
    return {key: value for key, (value, public) in _all().items() if public}
