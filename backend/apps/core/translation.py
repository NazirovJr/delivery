from modeltranslation.translator import TranslationOptions, register

from .models import Banner, Cuisine, LegalPage, Section, ShopType, Zone


@register(Zone)
class ZoneTR(TranslationOptions):
    fields = ("title", "description")


@register(ShopType)
class ShopTypeTR(TranslationOptions):
    fields = ("name",)


@register(Cuisine)
class CuisineTR(TranslationOptions):
    fields = ("name", "description")


@register(Banner)
class BannerTR(TranslationOptions):
    fields = ("title", "description")


@register(Section)
class SectionTR(TranslationOptions):
    fields = ("name",)


@register(LegalPage)
class LegalPageTR(TranslationOptions):
    fields = ("title", "body")
