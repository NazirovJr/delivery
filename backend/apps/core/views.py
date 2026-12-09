from django.conf import settings
from django.db.models import Prefetch
from django.http import Http404
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils import translation
from django.utils.dates import WEEKDAYS_ABBR
from django.utils.translation import gettext as _
from django.views.decorators.cache import cache_page

from .models import Configuration, LegalPage


def _language(request):
    lang = request.GET.get("lang") or translation.get_language_from_request(request)
    return lang if lang in ("tg", "ru") else "ru"


@cache_page(60 * 5)
def legal_page(request, slug):
    lang = _language(request)
    with translation.override(lang):
        page = LegalPage.objects.filter(slug=slug).first()
        if page is None:
            raise Http404
        return render(request, "core/legal_page.html",
                      {"page": page, "lang": lang, "updated_label": _("Last updated")})


def _hours(restaurant):
    """Opening hours as [(days, 'HH:MM–HH:MM, ...')], neighbouring days with the same hours merged."""
    from apps.catalog.models import DAYS

    by_day = {e.get("day"): e.get("times", []) for e in restaurant.opening_times or []}
    rows = []
    for i, day in enumerate(DAYS):
        try:
            text = ", ".join(f"{t['startTime'][0]}:{t['startTime'][1]}–{t['endTime'][0]}:{t['endTime'][1]}"
                             for t in by_day.get(day, []))
        except (KeyError, IndexError, TypeError):
            text = ""
        if rows and rows[-1][2] == text:
            rows[-1][1] = i
        else:
            rows.append([i, i, text])
    return [(str(WEEKDAYS_ABBR[a]) if a == b else f"{WEEKDAYS_ABBR[a]}–{WEEKDAYS_ABBR[b]}", text or "—")
            for a, b, text in rows]


def _absolute(request, f):
    if not f:
        return ""
    return f.url if f.url.startswith("http") else request.build_absolute_uri(f.url)


@cache_page(60)
def menu_page(request, ref):
    """Public menu of a merchant to share in WhatsApp / Instagram. `ref` is the slug or the numeric id."""
    from apps.catalog.models import Category, Food, Restaurant
    from apps.orders.services import is_open

    lang = request.GET.get("lang")
    lang = lang if lang in ("tg", "ru", "en") else "ru"
    restaurant = Restaurant.objects.filter(slug=ref, is_active=True).first()
    if restaurant is None and ref.isdigit():
        slug = Restaurant.objects.filter(pk=ref, is_active=True).values_list("slug", flat=True).first()
        if slug:
            query = f"?lang={lang}" if request.GET.get("lang") else ""
            return redirect(reverse("menu_page", args=[slug]) + query, permanent=True)
    if restaurant is None:
        raise Http404
    foods = Food.objects.filter(is_active=True).prefetch_related("variations")
    categories = [c for c in Category.objects.filter(restaurant=restaurant)
                  .prefetch_related(Prefetch("foods", foods, to_attr="active_foods")) if c.active_foods]
    for c in categories:
        for food in c.active_foods:
            variations = list(food.variations.all())
            food.from_price = min((v.price for v in variations), default=None)
            food.several = len(variations) > 1
            food.sold_out = food.is_out_of_stock or (bool(variations) and all(v.is_out_of_stock for v in variations))
    config = Configuration.get()
    with translation.override(lang):
        return render(request, "core/menu_page.html", {
            "lang": lang,
            "r": restaurant,
            "categories": categories,
            "hours": _hours(restaurant),
            "is_open": is_open(restaurant),
            "currency": config.currency_symbol,
            "phone": (config.office_phone or config.support_phone).replace(" ", ""),
            "app_link": f"dastras://restaurant/{restaurant.pk}",
            "download_url": settings.CUSTOMER_APP_URL,
            "cover": restaurant.image or restaurant.logo,
            "og_image": _absolute(request, restaurant.image or restaurant.logo),
            "page_url": request.build_absolute_uri(reverse("menu_page", args=[restaurant.slug])),
        })
