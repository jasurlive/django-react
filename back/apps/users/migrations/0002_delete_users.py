# the Users page now manages Django's own users (django.contrib.auth); the separate demo table goes away

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("users", "0001_initial"),
    ]

    operations = [
        migrations.DeleteModel(name="Users"),
    ]
