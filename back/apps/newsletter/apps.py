# TEMPLATE APP (optional): email newsletter with double opt-in. Delete it if you don't send email.
#
# USE IT WHEN: you collect emails (newsletter, waitlist, "notify me when it launches") and must
# prove each address really asked for it (double opt-in: a link in an email confirms it).
#
#   POST /api/newsletter/subscribe/    {"email": "a@b.uz"}  -> 202, sends a confirmation email
#   GET  /api/newsletter/confirm/?token=...                -> the link in that email
#   GET  /api/newsletter/unsubscribe/?token=...            -> the link at the bottom of every issue
#   python manage.py send_newsletter --subject "News" --body-file issue.txt   (confirmed subscribers)
#
# The answer to /subscribe/ is the same whether the email was new, pending or already confirmed,
# so the endpoint can't be used to find out who is subscribed.
#
# EMAIL SETUP (config/settings.py reads .env): in development emails are printed in the
# runserver terminal (console backend). For real sending set in .env:
#   EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
#   EMAIL_HOST=smtp.gmail.com  EMAIL_PORT=587  EMAIL_USE_TLS=True
#   EMAIL_HOST_USER=...  EMAIL_HOST_PASSWORD=...  DEFAULT_FROM_EMAIL=...
# Tokens are signed (django.core.signing), there is no token table.
#
# REMOVE: python manage.py migrate newsletter zero, then delete this folder and its TEMPLATE_APPS line.
from django.apps import AppConfig


class NewsletterConfig(AppConfig):
    name = "apps.newsletter"
