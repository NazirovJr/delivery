"""Demo data for local testing: a Panjakent zone, one merchant with a menu,
one courier, one merchant login and an admin. Safe to run twice.

    python manage.py seed_demo           # the minimum, used by tests and the smoke test
    python manage.py seed_demo --full    # + 5 sample merchants, couriers, customers,
                                         #   a coupon, home sections and two weeks of orders
"""
import random
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import Group
from django.contrib.gis.geos import Point, Polygon
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.catalog.models import Addon, Category, Coupon, Food, Option, Restaurant, Review, Variation
from apps.core import demo_data as D
from apps.core.models import Configuration, Cuisine, Section, ShopType, Tipping, Zone
from apps.core.roles import ensure_roles
from apps.delivery.models import CashHandIn, Rider
from apps.orders import services
from apps.orders.models import Order, OrderStatus

CENTER = (67.6093, 39.4952)  # Panjakent, lng/lat
# Rough box around the town; redraw the real zone in the admin map.
BOX = ((67.565, 39.470), (67.655, 39.470), (67.655, 39.520), (67.565, 39.520), (67.565, 39.470))


def _init_password(user, password):
    """Set the demo password only on a freshly created account, so a re-run never resets a changed one."""
    if not user.password:
        user.set_password(password)
        user.save()


class Command(BaseCommand):
    help = "Create demo data for local testing"

    def add_arguments(self, parser):
        parser.add_argument("--full", action="store_true",
                            help="Also add sample merchants, couriers, customers and two weeks of orders")

    def handle(self, *args, **opts):
        if not (settings.DEBUG or settings.DEMO_MODE):
            raise CommandError("seed_demo creates accounts with well-known passwords: set DASTRAS_DEMO=1 to run it")
        cfg = Configuration.get()
        Tipping.get()
        zone, _ = Zone.objects.get_or_create(
            title_ru="Пенджикент",
            defaults={"title": "Пенджикент", "title_tg": "Панҷакент", "area": Polygon(BOX, srid=4326)},
        )
        food_type, _ = ShopType.objects.get_or_create(slug="restaurant", defaults={"name": "Рестораны", "name_tg": "Тарабхонаҳо"})
        ShopType.objects.get_or_create(slug="grocery", defaults={"name": "Продукты", "name_tg": "Хӯрокворӣ"})
        ShopType.objects.get_or_create(slug="pharmacy", defaults={"name": "Аптеки", "name_tg": "Дорухонаҳо"})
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
        _init_password(store, "demo-store-123")
        r.staff.add(store)

        ru, _ = User.objects.get_or_create(username="demo-rider", defaults={"role": User.Role.RIDER, "name": "Демо курьер",
                                                                            "phone": "+992900000020"})
        _init_password(ru, "demo-rider-123")
        Rider.objects.get_or_create(user=ru, defaults={"zone": zone})

        if not User.objects.filter(username="admin").exists():
            User.objects.create_superuser("admin", password="admin-change-me", role=User.Role.STAFF, name="Admin")
        self.office_side(zone)
        if opts["full"]:
            self.full(zone, r)

        full = opts["full"]
        self.stdout.write(self.style.SUCCESS("\n".join([
            f"Ready. Zone #{zone.pk}, merchant #{r.pk}, currency {cfg.currency}.",
            "Store app: demo-store / demo-store-123"
            + (" (other merchants: their slug, e.g. pizza-zarafshon, same password)" if full else ""),
            "Rider app: demo-rider / demo-rider-123" + (" (also demo-rider-2, demo-rider-3)" if full else ""),
            "Admin: /admin/ admin / admin-change-me (change it); the same login works in the office app",
            "Dispatcher (role Диспетчер): dispatcher / dispatcher-change-me",
            "Office-run merchant (no store account): Аптека «Здоровье», orders go to the office queue",
            "Customer app: any +992 number; with SMS_BACKEND=console the code is printed in this server's log.",
        ])))

    def office_side(self, zone):
        """A dispatcher login and a merchant without a store account (its orders go to the office)."""
        ensure_roles()
        dispatcher, created = User.objects.get_or_create(
            username="dispatcher", defaults={"role": User.Role.STAFF, "name": "Диспетчер", "is_staff": True})
        if created:
            dispatcher.set_password("dispatcher-change-me")
            dispatcher.save()
        dispatcher.groups.add(Group.objects.get(name="Диспетчер"))

        slug, name, name_tg, addr, addr_tg, point, phone, cats = D.OFFICE_RUN
        m, created = Restaurant.objects.get_or_create(slug=slug, defaults=dict(
            name=name, name_tg=name_tg, address=addr, address_tg=addr_tg, location=Point(*point, srid=4326),
            zone=zone, shop_type=ShopType.objects.get(slug="pharmacy"), is_active=True, delivery_time=25,
            minimum_order=10, phone=phone, opening_times=_hours("00-24"), created_by=User.objects.get(username="admin"),
        ))
        self.errands_merchant(zone)
        if not created:
            return
        for n, (c_ru, c_tg, items) in enumerate(cats):
            cat = Category.objects.create(restaurant=m, title=c_ru, title_tg=c_tg, sort_order=n)
            for i, (f_ru, f_tg, d_ru, d_tg, variations, _addon, popular) in enumerate(items):
                f = Food.objects.create(category=cat, title=f_ru, title_tg=f_tg, description=d_ru,
                                        description_tg=d_tg, is_popular=popular, sort_order=i)
                for v_ru, v_tg, price in variations:
                    Variation.objects.create(food=f, title=v_ru, title_tg=v_tg, price=price)

    def errands_merchant(self, zone):
        """The service merchant without a store account that carries buy-and-deliver and parcel orders."""
        m, _created = Restaurant.objects.get_or_create(slug="dastras-errands", defaults=dict(
            name="Dastras: поручения", name_tg="Dastras: супоришҳо", address="Офис", address_tg="Офис",
            location=zone.area.centroid, zone=zone, is_active=True, delivery_time=30, minimum_order=0,
            phone="+992900000001", opening_times=_hours("00-24"), created_by=User.objects.get(username="admin"),
        ))
        cfg = Configuration.get()
        if cfg.errand_restaurant_id is None:
            cfg.errand_restaurant = m
            cfg.errand_fee = 5
            cfg.save(update_fields=["errand_restaurant", "errand_fee"])

    # --- --full -------------------------------------------------------------

    @transaction.atomic
    def full(self, zone, first):
        types = {t.slug: t for t in ShopType.objects.all()}
        cuisines = {}
        for key, (ru, tg) in D.CUISINES.items():
            cuisines[key], _ = Cuisine.objects.get_or_create(name=ru, defaults={"name_tg": tg, "shop_type": types["restaurant"]})

        merchants, new = [first], []
        for (slug, name, name_tg, addr, addr_tg, point, shop_type, cuisine, hours, minutes, minimum, cats) in D.MERCHANTS:
            m, created = Restaurant.objects.get_or_create(slug=slug, defaults=dict(
                name=name, name_tg=name_tg, address=addr, address_tg=addr_tg, location=Point(*point, srid=4326),
                zone=zone, shop_type=types[shop_type], is_active=True, delivery_time=minutes, minimum_order=minimum,
                phone="+9929000001%02d" % (len(merchants)), opening_times=_hours("00-24"),
            ))
            merchants.append(m)
            login, _ = User.objects.get_or_create(username=slug, defaults={"role": User.Role.STORE, "name": name})
            _init_password(login, "demo-store-123")
            m.staff.add(login)
            if not created:
                continue
            new.append((m, hours))
            if cuisine:
                m.cuisines.add(cuisines[cuisine])
            addons = {}
            for key, (title, title_tg, options) in D.ADDONS.items():
                a = Addon.objects.create(restaurant=m, title=title, title_tg=title_tg, quantity_minimum=0, quantity_maximum=len(options))
                for o_ru, o_tg, price in options:
                    a.options.add(Option.objects.create(restaurant=m, title=o_ru, title_tg=o_tg, price=price))
                addons[key] = a
            for n, (c_ru, c_tg, items) in enumerate(cats):
                cat = Category.objects.create(restaurant=m, title=c_ru, title_tg=c_tg, sort_order=n)
                for i, (f_ru, f_tg, d_ru, d_tg, variations, addon, popular) in enumerate(items):
                    f = Food.objects.create(category=cat, title=f_ru, title_tg=f_tg, description=d_ru,
                                            description_tg=d_tg, is_popular=popular, sort_order=i)
                    for v_ru, v_tg, price in variations:
                        v = Variation.objects.create(food=f, title=v_ru, title_tg=v_tg, price=price)
                        if addon:
                            v.addons.add(addons[addon])

        riders = list(Rider.objects.filter(user__username="demo-rider"))
        for username, name, phone in D.RIDERS:
            u, _ = User.objects.get_or_create(username=username, defaults={"role": User.Role.RIDER, "name": name, "phone": phone})
            _init_password(u, "demo-rider-123")
            riders.append(Rider.objects.get_or_create(user=u, defaults={"zone": zone, "available": True})[0])

        customers = []
        for phone, name, address in D.CUSTOMERS:
            u, _ = User.objects.get_or_create(username=phone, defaults={
                "role": User.Role.CUSTOMER, "phone": phone, "name": name, "phone_is_verified": True})
            customers.append((u, address))

        Coupon.objects.get_or_create(title="DASTRAS10", defaults={"discount": 10, "enabled": True})
        popular, _ = Section.objects.get_or_create(name="Популярное", defaults={"name_tg": "Маъмул"})
        popular.restaurants.add(*merchants[:4])
        offers, _ = Section.objects.get_or_create(name="Скидка 10% по коду DASTRAS10", kind=Section.Kind.OFFER,
                                                  defaults={"name_tg": "10% тахфиф бо рамзи DASTRAS10", "tag": "DASTRAS10"})
        offers.restaurants.add(*merchants[1:3])

        if new:  # history only on the first --full run
            self.history([m for m, _h in new] + [first], riders, customers)
        for m, hours in new:  # real opening hours after the history is in
            m.opening_times = _hours(hours)
            m.save(update_fields=["opening_times"])

    def history(self, merchants, riders, customers, days=14, seed=5):
        """Two weeks of orders: mostly delivered, some cancelled, some reviewed, part of the cash handed in."""
        rnd = random.Random(seed)  # noqa: S311 - deterministic demo data, not security
        now = timezone.now()
        for _ in range(days * 4):
            m = rnd.choice(merchants)
            user, address = rnd.choice(customers)
            foods = list(Food.objects.filter(category__restaurant=m).prefetch_related("variations"))
            lines = [{"food": f.pk, "variation": f.variations.all()[0].pk, "quantity": rnd.randint(1, 3)}
                     for f in rnd.sample(foods, k=min(len(foods), rnd.randint(1, 3)))]
            lat, lng = 39.49 + rnd.random() * 0.02, 67.595 + rnd.random() * 0.03
            try:
                o = services.place_order(user, restaurant_id=m.pk, payment_method="COD", is_picked_up=False,
                                         order_input=lines, tipping=rnd.choice([0, 0, 0, 5]),
                                         address={"latitude": lat, "longitude": lng, "deliveryAddress": address})
            except services.OrderError:
                continue  # e.g. under the merchant's minimum order
            at = now - timedelta(days=rnd.randint(0, days - 1), hours=rnd.randint(1, 10), minutes=rnd.randint(0, 59))
            if rnd.random() < 0.1:
                services.staff_cancel(o.pk, None, "демо: отменён клиентом")
                Order.objects.filter(pk=o.pk).update(created_at=at, order_date=at, cancelled_at=at + timedelta(minutes=3))
                continue
            rider = rnd.choice(riders)
            services.merchant_accept(o.pk, m, None, 15)
            services.staff_assign(o.pk, rider, None)
            services.rider_set_status(o.pk, rider, rider.user, "PICKED")
            services.rider_set_status(o.pk, rider, rider.user, "DELIVERED")
            Order.objects.filter(pk=o.pk).update(
                created_at=at, order_date=at, accepted_at=at + timedelta(minutes=2), assigned_at=at + timedelta(minutes=5),
                picked_at=at + timedelta(minutes=20), delivered_at=at + timedelta(minutes=35),
                completion_time=at + timedelta(minutes=35))
            if rnd.random() < 0.4:
                rating, text = rnd.choice(D.REVIEWS)
                Review.objects.create(order=o, restaurant=m, rating=rating, description=text)
        for rider in riders:  # couriers handed in most of their cash; the rest shows on the dashboard
            collected = sum(o.order_amount for o in Order.objects.filter(rider=rider, order_status=OrderStatus.DELIVERED))
            if collected:
                CashHandIn.objects.create(rider=rider, amount=int(float(collected) * rnd.uniform(0.7, 0.9)), note="демо",
                                          received_by=User.objects.get(username="admin"))


def _hours(spec):
    start, end = spec.split("-")
    end_time = ["23", "59"] if end == "24" else [end, "00"]
    return [{"day": d, "times": [{"startTime": [start, "00"], "endTime": end_time}]}
            for d in ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]]
