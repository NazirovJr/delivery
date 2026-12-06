"""Russian and Tajik text for messages the apps show, and Russian admin labels.

Fill .po files:  python tools/translations.py && python manage.py compilemessages
Tajik strings were written by Claude and need a native speaker's review.
"""
import polib

# English source -> (Russian, Tajik). Tajik None = not translated yet.
T = {
    # admin sections
    "Users and sign-in": ("Пользователи и вход", "Корбарон ва воридшавӣ"),
    "Merchants and menus": ("Заведения и меню", "Муассисаҳо ва меню"),
    "Orders": ("Заказы", "Фармоишҳо"),
    "Couriers and payouts": ("Курьеры и выплаты", "Хаткашонҳо ва пардохтҳо"),
    "Support": ("Поддержка", "Дастгирӣ"),
    "API": ("API", "API"),
    "Settings and zones": ("Настройки и зоны", "Танзимот ва минтақаҳо"),
    # support tickets
    "support ticket": ("обращение в поддержку", "муроҷиат ба дастгирӣ"),
    "support tickets": ("обращения в поддержку", "муроҷиатҳо ба дастгирӣ"),
    "Open": ("Открыто", "Кушода"),
    "Closed": ("Закрыто", "Пӯшида"),
    "Customer": ("Клиент", "Мизоҷ"),
    # live courier map and report charts
    "Live courier map": ("Курьеры на карте", "Хаткашонҳо дар харита"),
    "Courier free": ("Курьер свободен", "Хаткашон озод"),
    "Courier with an order": ("Курьер с заказом", "Хаткашон бо фармоиш"),
    "No signal for 10+ min": ("Нет сигнала 10+ мин", "10+ дақ сигнал нест"),
    "Delivery address, no courier yet": ("Адрес доставки, курьера ещё нет", "Суроғаи расонидан, хаткашон ҳоло нест"),
    "Updated": ("Обновлено", "Навсозӣ шуд"),
    "Couriers on the map": ("Курьеры на карте", "Хаткашонҳо дар харита"),
    "Map data © OpenStreetMap contributors. Couriers send their position from the app while on shift.": ("Карта © участники OpenStreetMap. Курьеры передают местоположение из приложения, пока на смене.", "Харита © иштирокчиёни OpenStreetMap. Хаткашонҳо ҷойгиршавиро ҳангоми навбат аз барнома мефиристанд."),
    "free": ("свободен", "озод"),
    "with an order": ("с заказом", "бо фармоиш"),
    "min ago": ("мин назад", "дақ пеш"),
    "No courier is on shift right now.": ("Сейчас нет курьеров на смене.", "Ҳоло хаткашон дар навбат нест."),
    "no courier yet": ("курьера ещё нет", "хаткашон ҳоло нест"),
    "Delivered orders per day": ("Доставлено заказов по дням", "Фармоишҳои расонидашуда аз рӯи рӯз"),
    "Cash collected per day (TJS)": ("Собрано наличных по дням (TJS)", "Пули нақди ҷамъшуда аз рӯи рӯз (TJS)"),
    "Show the numbers by day": ("Показать цифры по дням", "Рақамҳоро аз рӯи рӯз нишон додан"),
    "Day": ("День", "Рӯз"),
    # sign-in protection
    "Too many failed sign-in attempts. Try again in 15 minutes.": (
        "Слишком много неудачных попыток входа. Попробуйте через 15 минут.",
        "Кӯшишҳои нодурусти воридшавӣ аз ҳад зиёд шуданд. Пас аз 15 дақиқа бори дигар кӯшиш кунед."),
    "Confirm the new number with an SMS code": (
        "Подтвердите новый номер кодом из SMS", "Рақами навро бо рамзи SMS тасдиқ кунед"),
    # merchant app: menu and staff
    "Enter a price": ("Введите цену", "Нархро ворид кунед"),
    "Enter a price above 0": ("Введите цену больше 0", "Нархи аз 0 зиёдро ворид кунед"),
    "Enter %(what)s": ("Введите %(what)s", "%(what)s-ро ворид кунед"),
    "a name": ("название", "ном"),
    "a login": ("логин", "логин"),
    "Item not found": ("Блюдо не найдено", "Таом ёфт нашуд"),
    "Category not found": ("Категория не найдена", "Категория ёфт нашуд"),
    "Portion": ("Порция", "Порсия"),
    "This login is taken. Choose another one.": ("Этот логин занят. Выберите другой.", "Ин логин банд аст. Дигарашро интихоб кунед."),
    "Staff member not found": ("Сотрудник не найден", "Корманд ёфт нашуд"),
    "You cannot remove your own login": ("Нельзя удалить свой собственный логин", "Логини худро нест кардан мумкин нест"),
    # refunds and office roles
    "refund": ("возврат", "баргардонидан"),
    "refunds": ("возвраты", "баргардониданҳо"),
    "amount, TJS": ("сумма, TJS", "маблағ, TJS"),
    "reason": ("причина", "сабаб"),
    "who pays": ("за чей счёт", "аз ҳисоби кӣ"),
    "recorded by": ("записал", "сабт кард"),
    "date": ("дата", "сана"),
    "Platform": ("Платформа", "Платформа"),
    "Only a delivered order can be refunded. Cancel an order that is not delivered.": ("Вернуть деньги можно только по доставленному заказу. Недоставленный заказ отмените.", "Пулро танҳо барои фармоиши расонидашуда баргардонидан мумкин аст. Фармоиши расониданашударо бекор кунед."),
    "The refund must be more than 0 and not more than the order total.": ("Сумма возврата должна быть больше 0 и не больше суммы заказа.", "Маблағи баргардонидан бояд аз 0 зиёд ва аз маблағи фармоиш на зиёд бошад."),
    "Refunds (TJS)": ("Возвраты (TJS)", "Баргардониданҳо (TJS)"),
    "Refunded to customers (TJS)": ("Возвращено клиентам (TJS)", "Ба мизоҷон баргардонида шуд (TJS)"),
    "Refunds charged to a merchant are taken off what the merchant is owed.": ("Возвраты за счёт заведения вычитаются из суммы к выплате заведению.", "Баргардониданҳо аз ҳисоби муассиса аз маблағи пардохт ба муассиса тарҳ мешаванд."),
    # money report
    "Money report": ("Денежный отчёт", "Ҳисоботи пулӣ"),
    "Money report: merchants and couriers": ("Денежный отчёт: заведения и курьеры", "Ҳисоботи пулӣ: муассисаҳо ва хаткашонҳо"),
    "Items sold (TJS)": ("Продано товаров (TJS)", "Моли фурӯхташуда (TJS)"),
    "Tax (TJS)": ("Налог (TJS)", "Андоз (TJS)"),
    "Commission (TJS)": ("Комиссия (TJS)", "Комиссия (TJS)"),
    "Owed to merchant (TJS)": ("К выплате заведению (TJS)", "Ба муассиса пардохт (TJS)"),
    "Deliveries": ("Доставок", "Расониданҳо"),
    "Delivery fees (TJS)": ("Плата за доставку (TJS)", "Нархи расонидан (TJS)"),
    "Tips (TJS)": ("Чаевые (TJS)", "Чойпулӣ (TJS)"),
    "Earned by courier (TJS)": ("Заработал курьер (TJS)", "Даромади хаткашон (TJS)"),
    "Cash collected (TJS)": ("Собрано наличных (TJS)", "Пули нақди ҷамъшуда (TJS)"),
    "Delivered orders": ("Доставленных заказов", "Фармоишҳои расонидашуда"),
    "Owed to merchants (TJS)": ("К выплате заведениям (TJS)", "Ба муассисаҳо пардохт (TJS)"),
    "Earned by couriers (TJS)": ("Заработали курьеры (TJS)", "Даромади хаткашонҳо (TJS)"),
    "Platform keeps (TJS)": ("Остаётся платформе (TJS)", "Ба платформа мемонад (TJS)"),
    "From": ("С", "Аз"),
    "To": ("По", "То"),
    "Show": ("Показать", "Нишон додан"),
    "Merchants": ("Заведения", "Муассисаҳо"),
    "Couriers": ("Курьеры", "Хаткашонҳо"),
    "Download for Excel (CSV)": ("Скачать для Excel (CSV)", "Боргирӣ барои Excel (CSV)"),
    "No delivered orders in this period.": ("За этот период доставленных заказов нет.", "Дар ин давра фармоиши расонидашуда нест."),
    "Only delivered orders count, by the day they were delivered. Merchant share = items minus discount, plus tax, minus commission. Courier share = delivery fee times the courier share in Settings, plus tips.": ("Учитываются только доставленные заказы, по дню доставки. Доля заведения = товары минус скидка, плюс налог, минус комиссия. Доля курьера = плата за доставку, умноженная на долю курьера из Настроек, плюс чаевые.", "Танҳо фармоишҳои расонидашуда, аз рӯи рӯзи расонидан ҳисоб мешаванд. Ҳиссаи муассиса = мол бе тахфиф, ҷамъи андоз, тарҳи комиссия. Ҳиссаи хаткашон = нархи расонидан зарби ҳиссаи хаткашон аз Танзимот, ҷамъи чойпулӣ."),
    # office dashboard and dispatch alerts
    "%(m)s min": ("%(m)s мин", "%(m)s дақ"),
    "Waiting": ("Ожидание", "Интизорӣ"),
    "Not accepted by the merchant": ("Заведение не приняло", "Муассиса қабул накардааст"),
    "On shift": ("На смене", "Дар навбат"),
    "Off shift": ("Не на смене", "Дар навбат нест"),
    "Orders today": ("Заказов сегодня", "Фармоишҳои имрӯз"),
    "%(n)s in progress now": ("%(n)s сейчас в работе", "%(n)s ҳоло дар иҷро"),
    "Delivered today": ("Доставлено сегодня", "Имрӯз расонида шуд"),
    "%(n)s cancelled": ("%(n)s отменено", "%(n)s бекор шуд"),
    "Sales today (TJS)": ("Продажи сегодня (TJS)", "Фурӯши имрӯз (TJS)"),
    "delivery fees %(f)s": ("доставка %(f)s", "расонидан %(f)s"),
    "Couriers on shift": ("Курьеров на смене", "Хаткашонҳо дар навбат"),
    "of %(n)s active": ("из %(n)s активных", "аз %(n)s фаъол"),
    "Order": ("Заказ", "Фармоиш"),
    "Merchant": ("Заведение", "Муассиса"),
    "Problem": ("Проблема", "Мушкил"),
    "For": ("Сколько", "Чанд вақт"),
    "Courier": ("Курьер", "Хаткашон"),
    "Status": ("Статус", "Ҳолат"),
    "Cash to hand in (TJS)": ("Наличные к сдаче (TJS)", "Пули нақд барои супоридан (TJS)"),
    "Needs attention": ("Требует внимания", "Диққат лозим"),
    "Nothing waiting. Every order has a courier or is being handled.": ("Всё в порядке: у каждого заказа есть курьер или он в работе.", "Ҳама чиз дар тартиб: ҳар фармоиш хаткашон дорад ё дар иҷро аст."),
    "Cash held by couriers": ("Наличные у курьеров", "Пули нақд дар дасти хаткашонҳо"),
    "No courier is holding cash.": ("Ни у одного курьера нет наличных.", "Ягон хаткашон пули нақд надорад."),
    "Alert the office if no courier takes an accepted order after (minutes)": ("Сообщить в офис, если курьер не взял принятый заказ за (минут)", "Ба идора хабар додан, агар хаткашон фармоиши қабулшударо дар давоми (дақиқа) нагирад"),
    "0 turns the alert off. Couriers in the zone are reminded at the same time.": ("0 — отключить. Курьерам зоны одновременно приходит напоминание.", "0 — хомӯш кардан. Ҳамзамон ба хаткашонҳои минтақа ёдрас фиристода мешавад."),
    "Office phone for alerts (SMS)": ("Телефон офиса для оповещений (SMS)", "Телефони идора барои огоҳиҳо (SMS)"),
    "For example +992 92 000 0000. Empty: no SMS, the order still shows as late in the admin.": ("Например +992 92 000 0000. Пусто — без SMS, заказ всё равно будет виден в админке как задержанный.", "Масалан +992 92 000 0000. Холӣ — бе SMS, фармоиш дар админ ҳамчун дермонда намоён мешавад."),
    # legal pages
    "Terms of use": ("Условия использования", "Шартҳои истифода"),
    "Privacy policy": ("Политика конфиденциальности", "Сиёсати махфият"),
    "legal page": ("юридическая страница", "саҳифаи ҳуқуқӣ"),
    "legal pages": ("юридические страницы", "саҳифаҳои ҳуқуқӣ"),
    "Plain text. A blank line starts a new paragraph.": ("Обычный текст. Пустая строка начинает новый абзац.", "Матни оддӣ. Сатри холӣ сарсатри навро оғоз мекунад."),
    "Last updated": ("Обновлено", "Навсозӣ шуд"),
    # sign-in
    "Invalid phone number": ("Неверный номер телефона", "Рақами телефон нодуруст аст"),
    "Too many codes requested. Try again in a few minutes.": ("Слишком много запросов кода. Попробуйте через несколько минут.", "Рамз бисёр дархост шуд. Пас аз чанд дақиқа бори дигар кӯшиш кунед."),
    "The code has expired. Request a new one.": ("Срок действия кода истёк. Запросите новый.", "Мӯҳлати рамз гузашт. Рамзи навро дархост кунед."),
    "Too many wrong attempts. Request a new code.": ("Слишком много неверных попыток. Запросите новый код.", "Кӯшишҳои нодуруст аз ҳад зиёд. Рамзи навро дархост кунед."),
    "Wrong code": ("Неверный код", "Рамз нодуруст аст"),
    "Email codes are not used. Sign in with your phone number.": ("Коды по email не используются. Войдите по номеру телефона.", "Рамз тавассути email истифода намешавад. Бо рақами телефон ворид шавед."),
    "This phone number belongs to another account": ("Этот номер привязан к другому аккаунту", "Ин рақам ба ҳисоби дигар тааллуқ дорад"),
    "This account is blocked. Contact support.": ("Аккаунт заблокирован. Обратитесь в поддержку.", "Ҳисоб баста шудааст. Ба хадамоти дастгирӣ муроҷиат кунед."),
    "Sign in with your phone number": ("Войдите по номеру телефона", "Бо рақами телефон ворид шавед"),
    "Wrong login or password": ("Неверный логин или пароль", "Логин ё рамз нодуруст аст"),
    "This phone number is already registered. Sign in instead.": ("Этот номер уже зарегистрирован. Войдите.", "Ин рақам аллакай сабт шудааст. Ворид шавед."),
    "Email sign-in is not available. Sign in with your phone number.": ("Вход по email недоступен. Войдите по номеру телефона.", "Воридшавӣ бо email дастрас нест. Бо рақами телефон ворид шавед."),
    "The current password is wrong": ("Текущий пароль неверный", "Рамзи ҷорӣ нодуруст аст"),
    "Use at least 8 characters": ("Минимум 8 символов", "Ҳадди ақал 8 аломат"),
    "Wrong username or password": ("Неверное имя пользователя или пароль", "Номи корбар ё рамз нодуруст аст"),
    "Your account is not active. Contact the office.": ("Ваш аккаунт не активен. Обратитесь в офис.", "Ҳисоби шумо фаъол нест. Ба идора муроҷиат кунед."),
    "Rider not found": ("Курьер не найден", "Хаткашон ёфт нашуд"),
    # addresses
    "Choose the address on the map": ("Выберите адрес на карте", "Суроғаро дар харита интихоб кунед"),
    "Choose a delivery address on the map": ("Выберите адрес доставки на карте", "Суроғаи расониданро дар харита интихоб кунед"),
    "You can keep up to 20 addresses": ("Можно сохранить не больше 20 адресов", "То 20 суроға нигоҳ доштан мумкин аст"),
    "Address not found": ("Адрес не найден", "Суроға ёфт нашуд"),
    "We do not deliver to this address yet": ("Мы пока не доставляем по этому адресу", "Мо ҳоло ба ин суроға намерасонем"),
    # ordering
    "This coupon is not valid": ("Купон недействителен", "Купон эътибор надорад"),
    "Coupon applied": ("Купон применён", "Купон татбиқ шуд"),
    "Confirm your phone number before ordering": ("Подтвердите номер телефона перед заказом", "Пеш аз фармоиш рақами телефонро тасдиқ кунед"),
    "Order not found": ("Заказ не найден", "Фармоиш ёфт нашуд"),
    "You can rate an order after it is delivered": ("Оценить заказ можно после доставки", "Фармоишро пас аз расонидан баҳо додан мумкин аст"),
    "Rating must be from 1 to 5": ("Оценка должна быть от 1 до 5", "Баҳо бояд аз 1 то 5 бошад"),
    "Empty message": ("Пустое сообщение", "Паёми холӣ"),
    "Support request": ("Обращение в поддержку", "Муроҷиат ба дастгирӣ"),
    "Ticket not found": ("Обращение не найдено", "Муроҷиат ёфт нашуд"),
    "The cart is empty": ("Корзина пуста", "Сабад холӣ аст"),
    "Invalid cart item": ("Неверная позиция в корзине", "Мавқеи нодуруст дар сабад"),
    "Invalid quantity": ("Неверное количество", "Миқдори нодуруст"),
    "An item in your cart is no longer available": ("Одного из блюд в корзине больше нет", "Яке аз маҳсулоти сабад дигар дастрас нест"),
    "%(item)s is out of stock": ("%(item)s закончилось", "%(item)s тамом шуд"),
    "%(item)s: this option is not available": ("%(item)s: этот вариант недоступен", "%(item)s: ин вариант дастрас нест"),
    "Invalid add-on for %(item)s": ("Неверная добавка для %(item)s", "Иловаи нодуруст барои %(item)s"),
    "Invalid add-on option for %(item)s": ("Неверный вариант добавки для %(item)s", "Варианти иловаи нодуруст барои %(item)s"),
    "Choose between %(min)s and %(max)s options for %(addon)s": ("Выберите от %(min)s до %(max)s: %(addon)s", "Аз %(min)s то %(max)s интихоб кунед: %(addon)s"),
    "Choose at least %(min)s options for %(addon)s": ("Выберите хотя бы %(min)s: %(addon)s", "Ақаллан %(min)s интихоб кунед: %(addon)s"),
    "This merchant is not available": ("Это заведение недоступно", "Ин муассиса дастрас нест"),
    "The merchant is closed now": ("Заведение сейчас закрыто", "Муассиса ҳоло баста аст"),
    "Only cash on delivery is available": ("Доступна только оплата наличными при получении", "Танҳо пардохти нақд ҳангоми гирифтан дастрас аст"),
    "The minimum order is %(amount)s": ("Минимальный заказ %(amount)s сомони", "Фармоиши ҳадди ақал %(amount)s сомонӣ"),
    "The merchant has already accepted this order. Contact support to cancel.": ("Заведение уже приняло заказ. Для отмены обратитесь в поддержку.", "Муассиса фармоишро аллакай қабул кард. Барои бекор кардан ба дастгирӣ муроҷиат кунед."),
    "This order can no longer be changed this way": ("Этот заказ уже нельзя так изменить", "Ин фармоишро дигар чунин тағйир додан мумкин нест"),
    "Your account is not active": ("Ваш аккаунт не активен", "Ҳисоби шумо фаъол нест"),
    "Another courier already took this order": ("Этот заказ уже взял другой курьер", "Ин фармоишро хаткашони дигар гирифт"),
    "This is a pickup order": ("Это заказ на самовывоз", "Ин фармоиш барои худ гирифтан аст"),
    "This order is outside your zone": ("Заказ вне вашей зоны", "Фармоиш берун аз минтақаи шумост"),
    "This order is not assigned to you": ("Этот заказ назначен не вам", "Ин фармоиш ба шумо таъин нашудааст"),
    "Unknown status": ("Неизвестный статус", "Ҳолати номаълум"),
    # money
    "Enter an amount": ("Введите сумму", "Маблағро ворид кунед"),
    "You already have a payout request in progress": ("У вас уже есть заявка на выплату", "Шумо аллакай дархости пардохт доред"),
    "The amount is more than your balance": ("Сумма больше вашего баланса", "Маблағ аз тавозуни шумо зиёд аст"),
    "Unknown day": ("Неизвестный день", "Рӯзи номаълум"),
    "Invalid time": ("Неверное время", "Вақти нодуруст"),
    "New order": ("Новый заказ", "Фармоиши нав"),
}

# Back-office labels: Russian only (staff use the admin in Russian).
ADMIN_RU = {
    "Person": "Человек", "Notifications": "Уведомления", "Back-office access": "Доступ к админке",
    "Customer": "Клиент", "Courier": "Курьер", "Merchant staff": "Сотрудник заведения", "Platform staff": "Сотрудник платформы",
    "role": "роль", "name": "имя", "phone": "телефон", "phone verified": "телефон подтверждён",
    "email verified": "email подтверждён", "push token": "push-токен", "order notifications": "уведомления о заказах",
    "offer notifications": "уведомления об акциях", "favourites": "избранное", "user": "пользователь",
    "users": "пользователи", "label": "метка", "address": "адрес", "landmark / details": "ориентир / детали",
    "pin": "точка на карте", "addresses": "адреса", "SMS code": "SMS-код", "SMS codes": "SMS-коды",
    "notification": "уведомление", "notifications": "уведомления", "Where": "Где", "Ordering": "Заказы",
    "Access and payouts": "Доступ и выплаты", "Approve (show in the app)": "Одобрить (показать в приложении)",
    "merchant": "заведение", "merchants": "заведения", "order number prefix": "префикс номера заказа",
    "cover image": "обложка", "logo": "логотип", "location": "место", "zone": "зона", "shop type": "тип заведения",
    "cuisines": "кухни", "typical delivery time, min": "обычное время доставки, мин", "minimum order, TJS": "минимальный заказ, сомони",
    "tax, %": "налог, %", "platform commission, %": "комиссия платформы, %", "Empty = platform default.": "Пусто = по умолчанию платформы.",
    "opening hours": "часы работы", "taking orders now": "принимает заказы сейчас", "approved and visible": "одобрено и видно",
    "bank details": "банковские реквизиты", "staff accounts": "аккаунты сотрудников", "title": "название",
    "menu category": "категория меню", "menu categories": "категории меню", "subcategory": "подкатегория",
    "subcategories": "подкатегории", "description": "описание", "price": "цена", "add-on option": "вариант добавки",
    "add-on options": "варианты добавок", "add-on group": "группа добавок", "add-on groups": "группы добавок",
    "image": "фото", "on the menu": "в меню", "out of stock": "закончилось", "popular": "популярное",
    "menu item": "блюдо", "menu items": "блюда", "price before discount": "цена до скидки",
    "price option": "вариант цены", "price options": "варианты цены", "code": "код", "discount, %": "скидка, %",
    "Empty = valid at every merchant.": "Пусто = действует во всех заведениях.", "coupon": "купон", "coupons": "купоны",
    "review": "отзыв", "reviews": "отзывы", "Flat fee": "Фиксированная", "Per kilometre": "За километр",
    "delivery fee type": "тип стоимости доставки", "delivery fee / rate per km": "стоимость доставки / за км",
    "courier share of delivery fee, %": "доля курьера от доставки, %", "default merchant commission, %": "комиссия по умолчанию, %",
    "SMS the merchant if a new order is not accepted after (minutes)": "SMS заведению, если заказ не принят через (минут)",
    "platform settings": "настройки платформы", "Platform settings": "Настройки платформы", "area": "территория",
    "active": "активна", "delivery zone": "зона доставки", "delivery zones": "зоны доставки", "shop types": "типы заведений",
    "cuisine": "кухня", "banner": "баннер", "banners": "баннеры", "tip options": "чаевые", "Offer": "Акция",
    "Section": "Раздел", "home section": "раздел главной", "home sections": "разделы главной",
    "earned, TJS": "заработано, сомони", "cash on hand, TJS": "наличные на руках, сомони", "last location": "последняя геопозиция",
    "Mark as paid out": "Отметить как выплачено", "%(n)s payouts marked as paid": "%(n)s выплат отмечено", "Cancel": "Отменить",
    "Bicycle": "Велосипед", "Motorbike": "Мотоцикл", "Car": "Автомобиль", "On foot": "Пешком", "vehicle": "транспорт",
    "online": "на линии", "approved": "одобрен", "courier": "курьер", "couriers": "курьеры", "Requested": "Запрошено",
    "Paid out": "Выплачено", "Cancelled": "Отменён", "payout request": "заявка на выплату", "payout requests": "заявки на выплату",
    "cash hand-in": "сдача наличных", "cash hand-ins": "сдача наличных", "state": "состояние", "In progress": "В работе",
    "Waiting for a courier": "Ждёт курьера", "Delivery": "Доставка", "Money (TJS)": "Деньги (сомони)", "Times": "Время",
    "Cancel selected orders": "Отменить выбранные заказы", "%(n)s orders cancelled": "%(n)s заказов отменено",
    "Placed, waiting for merchant": "Создан, ждёт заведение", "Accepted by merchant": "Принят заведением",
    "Courier assigned": "Курьер назначен", "Picked up": "Забран", "Delivered": "Доставлен",
    "Rejected by merchant": "Отклонён заведением", "Cash on delivery": "Наличными при получении",
    "order number": "номер заказа", "total to collect": "к оплате", "customer collects": "самовывоз",
    "cancel reason": "причина отмены", "order": "заказ", "orders": "заказы",
}


def fill(lang):
    path = f"locale/{lang}/LC_MESSAGES/django.po"
    po = polib.pofile(path)
    for e in po:
        if e.msgid in T:
            ru, tg = T[e.msgid]
            value = ru if lang == "ru" else tg
        elif lang == "ru" and e.msgid in ADMIN_RU:
            value = ADMIN_RU[e.msgid]
        else:
            continue
        if value:
            e.msgstr = value
            if "fuzzy" in e.flags:
                e.flags.remove("fuzzy")
    po.save(path)
    print(lang, f"{po.percent_translated()}% translated")


if __name__ == "__main__":
    fill("ru")
    fill("tg")
