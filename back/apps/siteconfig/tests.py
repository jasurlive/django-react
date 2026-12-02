# run: python manage.py test apps.siteconfig
from django.core.cache import cache
from rest_framework.test import APITestCase

from .models import Setting, get_setting, is_enabled


class SiteConfigTests(APITestCase):
    def setUp(self):
        cache.clear()

    def test_defaults_from_data_migration(self):
        res = self.client.get("/api/config/")
        self.assertIn("site_name", res.data)
        self.assertNotIn("max_orders_per_day", res.data)  # private: not sent to the browser
        self.assertEqual(get_setting("max_orders_per_day"), 100)

    def test_saving_clears_the_cache(self):
        self.assertFalse(is_enabled("maintenance_mode"))  # cache now holds False
        s =Setting.objects.get(key="maintenance_mode")
        s.value = True
        s.save()
        self.assertTrue(is_enabled("maintenance_mode"))

    def test_missing_key_default(self):
        self.assertEqual(get_setting("nope", 7), 7)
        self.assertFalse(is_enabled("nope"))
