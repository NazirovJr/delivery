from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from apps.api.upload import office_upload
from apps.api.views import GraphQLView, health, livez
from apps.api.voice import voice_listen, voice_upload
from apps.core import maps
from apps.core.courier_map import courier_map, courier_map_data
from apps.core.reports import money_report
from apps.core.views import legal_page, menu_page
from apps.delivery.office_chat_admin import chats as office_chats

urlpatterns = [
    path("graphql", GraphQLView.as_view(), name="graphql"),
    path("health", health),
    path("livez", livez),
    path("terms", legal_page, {"slug": "terms"}, name="terms"),
    path("privacy", legal_page, {"slug": "privacy"}, name="privacy"),
    path("m/<str:ref>/", menu_page, name="menu_page"),
    path("maps/reverse-geocode", maps.reverse_geocode),
    path("maps/autocomplete", maps.autocomplete),
    path("maps/place-details", maps.place_details),
    path("i18n/", include("django.conf.urls.i18n")),
    path("admin/reports/money/", money_report, name="money_report"),
    path("admin/couriers/map/", courier_map, name="courier_map"),
    path("admin/couriers/map.json", courier_map_data, name="courier_map_data"),
    path("admin/couriers/chats/", office_chats, name="office_chats"),
    path("admin/couriers/chats/<int:rider_id>/", office_chats, name="office_chats"),
    path("office/upload", office_upload, name="office_upload"),
    path("voice/upload", voice_upload, name="voice_upload"),
    path("voice/<str:token>", voice_listen, name="voice_listen"),
    path("admin/", admin.site.urls),
] + static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
