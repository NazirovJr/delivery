import math

from ariadne import MutationType, QueryType
from django.utils.translation import gettext as _

from apps.api import compat
from apps.api import serializers as S
from apps.api.auth import issue_public_token
from apps.api.resolvers.common import UserError, guarded
from apps.catalog.models import Restaurant
from apps.core.models import Banner, Configuration, Cuisine, ShopType, Tipping, Zone
from apps.core.validators import is_id, parse_point
from apps.orders import services
from apps.orders.services import q

query = QueryType()
mutation = MutationType()

@query.field("configuration")
@query.field("publicConfiguration")
def resolve_configuration(*_):
    c = Configuration.get()
    return {
        "_id": str(c.pk),
        "currency": c.currency,
        "currencySymbol": c.currency_symbol,
        "deliveryRate": float(c.delivery_rate),
        "costType": c.cost_type,
        "freeDeliveryFrom": float(c.free_delivery_from) if c.free_delivery_from else None,
        "twilioEnabled": True,  # tells the app phone verification is available
        "skipMobileVerification": c.skip_mobile_verification,
        "skipEmailVerification": c.skip_email_verification,
        # our own /terms and /privacy pages unless the admin set other addresses
        "termsAndConditions": c.terms_and_conditions or _site_url("terms"),
        "privacyPolicy": c.privacy_policy or _site_url("privacy"),
        **compat.CONFIGURATION,
        "officePhone": c.office_phone or c.dispatcher_phone or None,
        "officeHours": c.office_hours or None,
        "transferEnabled": c.transfer_enabled,
        "transferQr": S.media(c.transfer_qr) or None,
        "transferAccount": c.transfer_account,
        "transferRecipient": c.transfer_recipient,
        "transferNote": c.transfer_note,
        "errandEnabled": services.errand_merchant(c) is not None,
        "errandMaxPurchase": float(c.errand_max_purchase),
        "voiceLandmarkEnabled": c.voice_landmark_enabled,
    }


@query.field("deliveryQuote")
@guarded
def resolve_delivery_quote(obj, info, restaurant, latitude, longitude, itemsTotal=None):
    place = Restaurant.objects.filter(pk=restaurant, is_active=True).first() if is_id(restaurant) else None
    if place is None:
        raise UserError(_("This merchant is not available"))
    dest = parse_point(latitude, longitude, exc=UserError)
    total = None if itemsTotal is None or not math.isfinite(itemsTotal) else q(itemsTotal)
    return _quote(services.delivery_quote(place, dest, total))


def _quote(r):
    return {
        "available": r["available"], "message": r["message"], "fee": S.money(r["fee"]), "baseFee": S.money(r["base_fee"]),
        "freeFrom": S.money(r["free_from"]), "areaTitle": r["area"].title if r["area"] else None,
        "runTimes": r["run_times"], "nextRuns": [S.iso(t) for t in r["next_runs"]],
    }


@query.field("errandQuote")
@guarded
def resolve_errand_quote(obj, info, kind, latitude, longitude, pickupLatitude=None, pickupLongitude=None):
    dest = parse_point(latitude, longitude, exc=UserError)
    pickup = None
    if pickupLatitude is not None or pickupLongitude is not None:
        pickup = parse_point(pickupLatitude, pickupLongitude, exc=UserError)
    return _quote(services.errand_quote(kind, dest, pickup))


@query.field("getVersions")
def resolve_versions(*_):
    c = Configuration.get()
    return {
        "customerAppVersion": {"android": c.customer_app_version_android, "ios": c.customer_app_version_ios},
        "riderAppVersion": c.rider_app_version,
        "restaurantAppVersion": c.restaurant_app_version,
    }


@query.field("tips")
def resolve_tips(*_):
    t = Tipping.get()
    return {"_id": str(t.pk), "tipVariations": t.tip_variations, "enabled": t.enabled}


@query.field("taxes")
def resolve_taxes(*_):
    # Tax is set per merchant (Restaurant.tax), as the apps compute it.
    return compat.TAXES


@query.field("zones")
def resolve_zones(*_):
    return [S.zone(z) for z in Zone.objects.filter(is_active=True)]


@query.field("banners")
def resolve_banners(*_):
    return [
        {
            "_id": str(b.pk), "title": b.title, "description": b.description, "action": b.action,
            "screen": b.screen, "file": S.media(b.file), "parameters": b.parameters, "buttonText": "",
        }
        for b in Banner.objects.filter(is_active=True)
    ]


def cuisine(c):
    return {
        "_id": str(c.pk), "name": c.name, "description": c.description, "image": S.media(c.image),
        "shopType": c.shop_type.slug if c.shop_type_id else None,
    }


@query.field("cuisines")
def resolve_cuisines(*_):
    return [cuisine(c) for c in Cuisine.objects.filter(is_active=True).select_related("shop_type")]


@query.field("fetchAllShopTypes")
def resolve_shop_types(*_):
    return {
        "data": [
            {"_id": str(s.pk), "name": s.name, "slug": s.slug, "image": S.media(s.image)}
            for s in ShopType.objects.filter(is_active=True)
        ]
    }


@query.field("getCountryByIso")
def resolve_country(*_, iso):
    return {"cities": compat.CITIES.get((iso or "").upper(), [])}


@mutation.field("metricsGeneral")
def resolve_metrics_general(*_):
    """Enatega's public access token. `experience` = token, `hehe` = expiry."""
    token, exp = issue_public_token()
    return {"experience": token, "hehe": exp.isoformat()}


def _site_url(path):
    from django.conf import settings

    base = settings.PUBLIC_BASE_URL.rstrip("/")
    return f"{base}/{path}" if base else None

