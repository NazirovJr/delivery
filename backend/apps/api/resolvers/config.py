from ariadne import MutationType, QueryType

from apps.api import serializers as S
from apps.api.auth import issue_public_token
from apps.core.models import Banner, Configuration, Cuisine, ShopType, Tipping, Zone

query = QueryType()
mutation = MutationType()

# Cities offered by the customer app's city picker. Panjakent first; more
# Tajik cities are added here when we expand.
CITIES = {
    "TJ": [
        {"id": "panjakent", "name": "Панҷакент / Пенджикент", "latitude": 39.4952, "longitude": 67.6093},
    ]
}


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
        "twilioEnabled": True,  # tells the app phone verification is available
        "skipMobileVerification": c.skip_mobile_verification,
        "skipEmailVerification": c.skip_email_verification,
        # our own /terms and /privacy pages unless the admin set other addresses
        "termsAndConditions": c.terms_and_conditions or _site_url("terms"),
        "privacyPolicy": c.privacy_policy or _site_url("privacy"),
        "publishableKey": "",
        "appAmplitudeApiKey": "",
        "customerAppSentryUrl": "",
        "riderAppSentryUrl": "",
        "restaurantAppSentryUrl": "",
        "enableCustomerDemoMode": False,
        "customerDemoZoneId": None,
        "officePhone": c.office_phone or c.dispatcher_phone or None,
    }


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
    return {"_id": "1", "taxationCharges": 0, "enabled": False}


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
    return {"cities": CITIES.get((iso or "").upper(), [])}


@mutation.field("metricsGeneral")
def resolve_metrics_general(*_):
    """Enatega's public access token. `experience` = token, `hehe` = expiry."""
    token, exp = issue_public_token()
    return {"experience": token, "hehe": exp.isoformat()}


def _site_url(path):
    from django.conf import settings

    base = settings.PUBLIC_BASE_URL.rstrip("/")
    return f"{base}/{path}" if base else None

