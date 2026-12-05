"""Tajik and Russian variants of text customers see (django-modeltranslation)."""
from modeltranslation.translator import TranslationOptions, register

from .models import Addon, Category, Food, Option, Restaurant, SubCategory, Variation


@register(Restaurant)
class RestaurantTR(TranslationOptions):
    fields = ("name", "address")


@register(Category)
class CategoryTR(TranslationOptions):
    fields = ("title",)


@register(SubCategory)
class SubCategoryTR(TranslationOptions):
    fields = ("title",)


@register(Food)
class FoodTR(TranslationOptions):
    fields = ("title", "description")


@register(Variation)
class VariationTR(TranslationOptions):
    fields = ("title",)


@register(Addon)
class AddonTR(TranslationOptions):
    fields = ("title", "description")


@register(Option)
class OptionTR(TranslationOptions):
    fields = ("title", "description")
