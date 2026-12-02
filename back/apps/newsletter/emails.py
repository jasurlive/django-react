# every email this app sends, in one place. plain text keeps it simple and spam-filter friendly;
# for HTML use EmailMultiAlternatives and attach_alternative(html, "text/html")
from django.conf import settings
from django.core.mail import send_mail
from django.urls import reverse


def _link(request, name, token):
    # absolute URL (https://your-site/api/newsletter/confirm/?token=...) built from the incoming request
    return request.build_absolute_uri(f"{reverse(name)}?token={token}")


def send_confirmation(request, subscriber):
    link = _link(request, "newsletter-confirm", subscriber.make_token("confirm"))
    send_mail(
        subject="Please confirm your subscription",
        message=f"Hi!\n\nClick to confirm your subscription:\n{link}\n\nDidn't ask for this? Just ignore this email.",
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[subscriber.email],
    )


def unsubscribe_footer(base_url, subscriber):
    return f"\n\n--\nUnsubscribe: {base_url}{reverse('newsletter-unsubscribe')}?token={subscriber.make_token('unsubscribe')}"
