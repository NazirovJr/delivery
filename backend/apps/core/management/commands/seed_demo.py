"""Demo data for local testing: a Panjakent zone, one merchant with a menu,
one courier, one merchant login and an admin. Safe to run twice.

    python manage.py seed_demo
"""
from django.contrib.gis.geos import Point, Polygon
from django.core.management.base import BaseCommand

from apps.accounts.models import User
from apps.catalog.models import Addon, Category, Food, Option, Restaurant, Variation
from apps.core.models import Configuration, Cuisine, ShopType, Tipping, Zone
from apps.delivery.models import Rider

CENTER = (67.6093, 39.4952)  # Panjakent, lng/lat
# Rough box around the town; redraw the real zone in the admin map.
BOX = ((67.565, 39.470), (67.655, 39.470), (67.655, 39.520), (67.565, 39.520), (67.565, 39.470))


class Command(BaseCommand):
    help = "Create demo data for local testing"

    def handle(self, *args, **opts):
        cfg = Configuration.get()
        Tipping.get()
        zone, _ = Zone.objects.get_or_create(
            title_ru="Пенджикент",
            defaults={"title": "Пенджикент", "title_tg": "Панҷакент", "area": Polygon(BOX, srid=4326)},
        )
        food_type, _ = ShopType.objects.get_or_create(slug="restaurant", defaults={"name": "Рестораны", "name_tg": "Тарабхонаҳо"})
        ShopType.objects.get_or_create(slug="grocery", defaults={"name": "Продукты", "name_tg": "Хӯрокворӣ"})
        national, _ = Cuisine.objects.get_or_create(name="Национальная", defaults={"name_tg": "Миллӣ", "shop_type": food_type})

        r, created = Restaurant.objects.get_or_create(
            slug="demo-oshkhona",
            defaults=dict(
                name="Демо Ошхона", name_tg="Ошхонаи намунавӣ", address="ул. Рудаки, 1", location=Point(*CENTER, srid=4326),
                zone=zone, shop_type=food_type, is_active=True, minimum_order=20, delivery_time=30,
                phone="+992900000010",
                # demo merchant is open around the clock so tests work at any hour
                opening_times=[{"day": d, "times": [{"startTime": ["00", "00"], "endTime": ["23", "59"]}]}
                               for d in ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]],
            ),
        )
        if created:
            r.cuisines.add(national)
            cat = Category.objects.create(restaurant=r, title="Основные блюда", title_tg="Таомҳои асосӣ")
            salad = Addon.objects.create(restaurant=r, title="Салат", title_tg="Салат", quantity_minimum=0, quantity_maximum=2)
            for title, price in [("Ачичук", 5), ("Нон", 3)]:
                salad.options.add(Option.objects.create(restaurant=r, title=title, price=price))
            for title, title_tg, price in [("Плов", "Палав", 25), ("Шашлык", "Кабоб", 30), ("Курутоб", "Қурутоб", 28)]:
                f = Food.objects.create(category=cat, title=title, title_tg=title_tg)
                v = Variation.objects.create(food=f, title="Порция", title_tg="Порсия", price=price)
                v.addons.add(salad)

        store, _ = User.objects.get_or_create(username="demo-store", defaults={"role": User.Role.STORE, "name": "Демо ошхона"})
        store.set_password("demo-store-123")
        store.save()
        r.staff.add(store)

        ru, _ = User.objects.get_or_create(username="demo-rider", defaults={"role": User.Role.RIDER, "name": "Демо курьер",
                                                                            "phone": "+992900000020"})
        ru.set_password("demo-rider-123")
        ru.save()
        Rider.objects.get_or_create(user=ru, defaults={"zone": zone})

        if not User.objects.filter(username="admin").exists():
            User.objects.create_superuser("admin", password="admin-change-me", role=User.Role.STAFF, name="Admin")

        self.stdout.write(self.style.SUCCESS(
            f"Ready. Zone #{zone.pk}, merchant #{r.pk}, currency {cfg.currency}.\n"
            "Store app: demo-store / demo-store-123\n"
            "Rider app: demo-rider / demo-rider-123\n"
            "Admin: /admin/ admin / admin-change-me (change it)\n"
            "Customer app: any +992 number; with SMS_BACKEND=console the code is printed in this server's log."
        ))
