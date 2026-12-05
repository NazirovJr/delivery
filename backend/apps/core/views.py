from django.http import Http404
from django.shortcuts import render
from django.utils import translation
from django.utils.translation import gettext as _
from django.views.decorators.cache import cache_page

from .models import LegalPage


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
