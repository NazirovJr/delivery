from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.api.views import GraphQLView, health
from apps.core import maps
from apps.core.courier_map import courier_map, courier_map_data
from apps.core.reports import money_report
from apps.core.views import legal_page

urlpatterns = [
    path("graphql", GraphQLView.as_view(), name="graphql"),
    path("health", health),
    path("terms", legal_page, {"slug": "terms"}, name="terms"),
    path("privacy", legal_page, {"slug": "privacy"}, name="privacy"),
    path("maps/reverse-geocode", maps.reverse_geocode),
    path("maps/autocomplete", maps.autocomplete),
    path("maps/place-details", maps.place_details),
    path("i18n/", include("django.conf.urls.i18n")),
    path("admin/reports/money/", money_report, name="money_report"),
    path("admin/couriers/map/", courier_map, name="courier_map"),
    path("admin/couriers/map.json", courier_map_data, name="courier_map_data"),
    path("admin/", admin.site.urls),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
