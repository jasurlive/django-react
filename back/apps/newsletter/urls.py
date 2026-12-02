from django.urls import path

from . import views

urlpatterns = [
    path("newsletter/subscribe/", views.subscribe),
    # name=: lets emails.py build the link with reverse() instead of a hard-coded path
    path("newsletter/confirm/", views.confirm, name="newsletter-confirm"),
    path("newsletter/unsubscribe/", views.unsubscribe, name="newsletter-unsubscribe"),
]
