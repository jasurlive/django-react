from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from .emails import send_confirmation
from .models import Subscriber


class SubscribeThrottle(AnonRateThrottle):
    rate = "5/hour"  # per IP: nobody can use your server to spam an inbox with confirmations


class SubscribeSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return value.strip().lower()


@api_view(["POST"])
@throttle_classes([SubscribeThrottle])
def subscribe(request):
    data = SubscribeSerializer(data=request.data)
    data.is_valid(raise_exception=True)
    subscriber, _ = Subscriber.objects.get_or_create(email=data.validated_data["email"])
    if not subscriber.is_confirmed:
        send_confirmation(request, subscriber)
    # same answer in every case (see apps.py)
    return Response({"message": "Check your inbox to confirm."}, status=status.HTTP_202_ACCEPTED)


@api_view(["GET"])  # GET because it's a link clicked in an email
def confirm(request):
    subscriber = Subscriber.from_token(request.query_params.get("token", ""), "confirm")
    if subscriber is None:
        return Response({"detail": "This link is invalid or has expired. Subscribe again."}, status=400)
    if not subscriber.is_confirmed:
        subscriber.confirmed_at = timezone.now()
        subscriber.save(update_fields=["confirmed_at"])
    # tip: redirect to a nice page instead -> return redirect(f"{settings.FRONTEND_URL}?subscribed=1")
    return Response({"message": "You're subscribed. Thanks!"})


@api_view(["GET"])
def unsubscribe(request):
    subscriber = Subscriber.from_token(request.query_params.get("token", ""), "unsubscribe")
    if subscriber is None:
        return Response({"detail": "This link is invalid."}, status=400)
    subscriber.delete()  # forget the address completely (GDPR friendly)
    return Response({"message": "You're unsubscribed."})
