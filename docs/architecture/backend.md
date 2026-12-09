# Бэкенд: приложения, слои, заказ, деньги, задачи, реальное время

Читай, когда меняешь `backend/`. Вход, токены, роли и права: `backend/docs/auth.md`.
Деплой и окружение: `backend/docs/deploy.md`. Все пути ниже — от `backend/apps/`, если не сказано иное.

## 1. Приложения Django

| Приложение | Отвечает за | Главные модели | Ключевые модули | Импортирует |
|---|---|---|---|---|
| `accounts` | Пользователи, коды входа, push, SMS | `User`, `RefreshToken`, `Address`, `OtpCode`, `Notification` | `otp.py`, `push.py`, `sms.py`, `tasks.py`, `signals.py` | `api` (только `signals.py`, внутри функции) |
| `core` | Настройки платформы, зоны, роли офиса, карта, отчёты | `Configuration`, `Zone`, `ShopType`, `Cuisine`, `Banner`, `Tipping`, `Section`, `LegalPage` | `models.py`, `roles.py`, `maps.py`, `reports.py`, `dashboard.py`, `validators.py`, `utils.py`, команды `seed_demo`, `check_stuck_orders` | `accounts`, `catalog`, `delivery`, `orders`, `api` (`maps.py`) |
| `catalog` | Заведения, меню, купоны, отзывы | `Restaurant`, `Category`, `Food`, `Variation`, `Addon`, `Option`, `Coupon`, `Review` | `models.py`, `services.py` | `core`, `orders` (`services.py`: `zone_for`) |
| `orders` | Заказ, его состояния, события, выбор курьера, напоминания | `Order`, `OrderItem`, `OrderEvent`, `ChatMessage`, `Refund` | `models.py`, `services.py`, `events.py`, `dispatch.py`, `tasks.py` | `catalog`, `core`, `accounts`, `delivery`, `support`, `api` (`events.py`) |
| `delivery` | Курьеры, кошелёк, выплаты, наличные, чат с офисом | `Rider`, `WalletEntry`, `WithdrawRequest`, `CashHandIn`, `OfficeMessage` | `wallet.py`, `services.py`, `office_chat.py` | `core`, `orders`, `accounts`, `api` (`pubsub`) |
| `support` | Обращения клиента в поддержку | `SupportTicket`, `TicketMessage` | только модели и админка | никого |
| `api` | GraphQL: схема, резолверы, сериализаторы, вход, websocket | нет | `schema.graphql`, `schema.py`, `resolvers/`, `serializers.py`, `inputs.py`, `auth.py`, `ws.py`, `pubsub.py` | все приложения |

Зависимости проверены командой `grep -rn "from apps\." backend/apps` (без тестов и миграций).

**Цикл `orders` ↔ `delivery`.** `delivery/wallet.py` и `delivery/services.py` импортируют `orders` наверху
модуля. Обратные импорты спрятаны внутрь функций: `orders/services.py` (`_deliver` берёт `record_delivery`),
`orders/models.py` (`Refund.save` берёт `record_refund`), `orders/events.py` (`_push_zone_riders` берёт `Rider`).
Не выноси эти импорты наверх: модули перестанут загружаться. Тот же приём у `accounts/signals.py`
и `orders/events.py` для `accounts.push`. `orders/dispatch.py` импортирует `delivery.models` наверху:
это безопасно, пока `delivery/models.py` не импортирует `orders`.

Строки `restaurant` и `rider` в коде значат «заведение» и «курьер» (имена Enatega).

## 2. Слои: что куда класть

| Слой | Что в нём | Образец |
|---|---|---|
| Модель | Поля, ограничения БД, FSM-переходы, `clean` | `orders/models.py`: `Order` (`@transition`), `Refund._validate_against_order`; `delivery/models.py`: `Rider.clean` |
| Сервис | Бизнес-правила, транзакции, блокировки. Свой класс ошибки с текстом для пользователя | `orders/services.py` (`OrderError`), `catalog/services.py` (`CatalogError`) |
| События | Побочные эффекты заказа после коммита: запись `OrderEvent`, realtime, очередь на push | `orders/events.py`: `order_changed` |
| Задача Celery | Всё, что ходит в сеть или ждёт. Повтор безопасен | `orders/tasks.py`: `fan_out_order_event` |
| Резолвер | Тонкий: проверить роль, вызвать сервис, сериализовать | `api/resolvers/store.py`: `resolve_accept` |
| Сериализатор | Модель в словарь под контракт Enatega. Деньги в `float` только здесь | `api/serializers.py`: `order` |
| Админка | Вызывает те же сервисы, а не правит поля | `orders/admin.py`: `OrderAdmin.cancel_orders`, `save_model` |

Правила:

- Резолвер не меняет заказ сам. Он зовёт функцию из `orders/services.py` и оборачивается в `@guarded`.
- Админка тоже зовёт сервис: `OrderAdmin.save_model` не сохраняет форму, а вызывает `staff_assign`
  (форма может держать устаревший статус и деньги). Действия «принять», «отклонить», «отменить»
  вызывают `merchant_accept`, `merchant_reject`, `staff_cancel` с `restaurant=None`.
- Новый тип ошибки пользователя наследуй от `Exception` и добавь в кортеж `guarded`
  (`api/resolvers/common.py`). Сейчас там `CatalogError`, `OrderError`, `OtpError`, `UserError`
  и `ValidationError` Django. `ChatError` (`delivery/office_chat.py`) туда не входит:
  `resolvers/office.py` и `office_chat_admin.py` ловят его сами.
- `ATOMIC_REQUESTS` не включён. Транзакцию открывает сервис через `@transaction.atomic`.

### Где слоя сервисов нет

| Место | Факт | Правило для нового кода |
|---|---|---|
| `accounts` | Роль сервиса играет `otp.py` (`send_code`, проверка кода, `OtpError`). Выдача сессий и токенов живёт в `api/auth.py` | Новую логику с записью и несколькими шагами добавляй функцией в модуль приложения, не в резолвер |
| `support` | Только модели и админка. Обращения и сообщения создаёт `resolvers/customer.py` прямым ORM | Не наращивай ORM в резолвере: заведи `support/services.py` |
| `core` | Нет сервисов. `Configuration` и `Zone` правит админка. `maps.py`, `reports.py`, `dashboard.py` — отдельные модули | Читай настройки через `Configuration.get()` |
| `api/resolvers/customer.py` | Около 30 прямых обращений к ORM: адреса, профиль, отзыв (`update_or_create`), сообщение чата (`ChatMessage.objects.create` и `pubsub.publish` в `on_commit`), обращения в поддержку | Заказы клиента в этом файле идут через `orders/services.py`. Это образец. Прямой ORM не копируй |

Модули `store_menu.py` и `office.py` для меню и заведений уже ходят в `catalog/services.py`.

## 3. Жизненный цикл заказа

Состояния: `OrderStatus` в `orders/models.py`. Активные: `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED`
(список `ACTIVE_STATUSES`). Закрытые: `DELIVERED`, `CANCELLED`, `CANCELLEDBYREST` (`CLOSED_STATUSES`).
Значения — строки, которые сравнивают приложения. Поле `order_status` объявлено `FSMField(protected=True)`:
присвоение напрямую бросает исключение, меняй только через переходы.

| Переход (метод `Order`) | Из | Функция в `orders/services.py` | Кто вызывает | Что происходит |
|---|---|---|---|---|
| `accept` | `PENDING` | `merchant_accept` | Заведение; офис и действие админки (с `restaurant=None`) | Ставит `accepted_at`, время готовности (1–240 минут, по умолчанию `delivery_time` заведения), `is_ringed=False`. Событие `update` |
| `reject` | `PENDING` | `merchant_reject` | Заведение, офис | Статус `CANCELLEDBYREST`, причина, `cancelled_at`. Событие `remove` |
| `cancel` | `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED` | `merchant_reject` на `ACCEPTED` (заведение) или на любом активном (офис) | Заведение, офис | Статус `CANCELLED`. Заведение не может отменить заказ, на котором уже курьер |
| `cancel` | то же | `customer_cancel` | Клиент, только свой заказ в `PENDING` | Причина `cancelled by customer` |
| `cancel` | то же | `staff_cancel` | Офис, действие админки | Любой активный заказ |
| `cancel` | то же | `deactivate_account` | Клиент удаляет аккаунт | Отменяет открытые заказы, кроме `PICKED`: заказ в пути блокирует удаление |
| `assign` | `ACCEPTED` | `rider_take` | Курьер (режим не `RECOMMEND`, своя зона, на линии, заказ не самовывоз) | `rider`, `assigned_at`, `is_rider_ringed=False`. Побеждает первый: остальные видят `ASSIGNED` |
| `assign` | `ACCEPTED` | `staff_assign` | Офис, автоназначение `dispatch.auto_assign` (актор `None`) | То же. Событие и push курьеру (`events.rider_assigned`) |
| (без перехода) | `ASSIGNED` | `staff_assign(reassign=True)` | Только офис явно | Меняет курьера без смены статуса. Прежнему курьеру `events.rider_unassigned` |
| `pick` | `ACCEPTED`, `ASSIGNED` | `rider_set_status("PICKED")` | Назначенный курьер | `picked_at`. Условие: самовывоз или есть курьер |
| `pick` | то же | `merchant_handed_to_customer` | Заведение, офис | Для заказа с доставкой нужен курьер, иначе `OrderError` |
| `deliver` | `PICKED`, `ACCEPTED` | `rider_set_status("DELIVERED")` | Назначенный курьер | `paid_amount=order_amount`, `payment_status=PAID`, запись в кошелёк. Событие `remove` |
| `deliver` | то же | `merchant_handed_to_customer` | Заведение, офис, заказ самовывоза | То же, прямо из `ACCEPTED` |

Особые случаи:

- **Самовывоз** (`is_picked_up`): курьера нет, `deliver` идёт из `ACCEPTED` через `merchant_handed_to_customer`.
  Доставка стоит 0, зона берётся у заведения.
- **Курьер из `ASSIGNED`** не может сразу поставить `DELIVERED`: переход разрешён из `PICKED` и `ACCEPTED`.
- **Возврат** (`Refund`) — не переход: заказ уже `DELIVERED`, см. раздел 4.
- **`_locked(order_id)`** берёт заказ под `select_for_update(of=("self",))` вместе с заведением, курьером и клиентом.
  Любая функция статуса начинается с него. Плохой id или нет заказа дают `OrderError`.
- **`_guard(callable_, *args)`** вызывает переход и превращает `TransitionNotAllowed` в `OrderError`
  с понятным текстом. Не зови `order.accept()` и другие переходы без него.
- Шаблон функции: `@transaction.atomic` → `_locked` → проверки доступа и правил → `_guard(order.<переход>)` →
  `order.save()` → `events.order_changed(order, origin, actor, note)`.
- Новый переход: метод с `@transition` в `Order`, новая функция в `services.py` по шаблону, тест рядом с
  `tests/test_order_flow.py`. Каждая строка `note` попадает в `OrderEvent` (до 255 символов).

`order_changed` пишет `OrderEvent` внутри транзакции, а в `transaction.on_commit(..., robust=True)` ставит
публикацию в Redis и задачу `fan_out_order_event`. Значения `origin`: `new` (создан), `update`, `remove`
(заказ ушёл из активных списков). Что делает `_fan_out`: push клиенту по тексту `CUSTOMER_MESSAGES`, для
`new` push заведению (или офису, если заведение ведёт офис) и план SMS-напоминания, для принятого
заказа без курьера — `_dispatch` по режиму `Configuration.dispatch_mode`: `SELF` (оповестить курьеров зоны),
`RECOMMEND` (оповестить офис), `AUTO` (`dispatch.auto_assign`, иначе курьеры зоны и офис).

## 4. Деньги

- Суммы — `Decimal`. Округление только `q()` из `orders/services.py` (до 0.01, `ROUND_HALF_UP`). В `wallet.py`
  округляет `quantize(TWO)` из `core/utils.py`. `float` есть лишь в `S.money` (`api/serializers.py`).
- Сервер считает всё сам (`price_lines`, `delivery_fee`, `place_order`). Итог: товары − скидка купона + доставка
  + налог заведения от (товары − скидка + доставка) + чаевые (до `MAX_TIP`). Суммы от приложения игнорируются.
  Процент комиссии записывается в `Order.commission_rate` при создании заказа.
- Формулы выплат (`delivery/wallet.py`): курьер получает `rider_earning` = доставка × доля курьера
  (`Configuration.rider_share_of_delivery_fee`) + чаевые; заведение — `store_earning` = товары − скидка + налог −
  `store_commission`. Остальное остаётся платформе. Оплата только наличными (`COD`).

Журнал `WalletEntry` (`delivery/models.py`) только дописывается: `save` для существующей строки бросает
`ValueError`. Кошельки — суммы по журналу (`rider_wallet`, `restaurant_wallet`). Знак суммы хранит направление.

| Запись | Функция | Когда пишется | Транзакция |
|---|---|---|---|
| `EARNING` курьеру и заведению, `CASH_COLLECTED` | `record_delivery` | При `DELIVERED` | Вместе со статусом заказа: `_deliver` в `orders/services.py` |
| `REFUND` (минус, только если платит заведение) | `record_refund` | Создание `Refund` | `Refund.save`: проверка под блокировкой заказа, сохранение и запись в одном `atomic` |
| `PAYOUT` (минус) | `record_payout` | Статус `WithdrawRequest` стал `TRANSFERRED` | `WithdrawRequest.save` в `atomic`; админка держит блокировку строк |
| `CASH_HANDIN` (минус) | `record_handin` | Создание `CashHandIn` | `CashHandIn.save` в `atomic` |

Общее: все `record_*` идут через `_entry`, а он через `get_or_create`. Повтор того же события строку не
добавляет. Страховка — частичные уникальные ограничения в `WalletEntry.Meta.constraints`.
Доля курьера фиксируется при доставке: смена настройки прошлое не пересчитывает. Заказ, отменённый до
`DELIVERED`, в журнал ничего не пишет.

- **Наличные у курьера:** `cash_held` = `CASH_COLLECTED` + `CASH_HANDIN`. Курьер приносит наличные в офис, диспетчер
  создаёт `CashHandIn`. `cash_held_by_rider()` даёт сразу всех курьеров одним запросом.
- **Баланс к выплате:** `current` = заработано + возвраты + выплаты − открытая заявка. `cash_lock` не даёт запросить выплату,
  если мешают наличные на руках, а не баланс.
- **Выплата:** `request_withdraw` (`delivery/services.py`) блокирует строку курьера или заведения
  `select_for_update`, проверяет открытую заявку, баланс и `cash_lock`, затем создаёт `WithdrawRequest`.
  Одна открытая заявка на владельца гарантирует уникальное ограничение. Выплату отмечает офис в админке
  (`mark_transferred`, `mark_cancelled`).
- **Возврат** (`Refund`): только после `DELIVERED`, сумма всех возвратов не больше `order_amount`.
  Создаёт офис в админке. Чьи это деньги: `charged_to` (`merchant` уменьшает кошелёк заведения, `platform` — расход платформы, в журнал не идёт).
- `CashHandIn` и `Refund` в админке после создания не редактируются: ошибку исправляют новой записью.

## 5. Конкуренция и идемпотентность

| Что | Где | Как |
|---|---|---|
| Смена статуса | `orders/services.py`: `_locked` | `select_for_update(of=("self",))` на заказе: два курьера или клиент и заведение выстраиваются в очередь |
| Номер заказа и создание | `place_order` | Блокирует строку заведения (`select_for_update`), номер берёт `next_order_id` из счётчика `order_seq` заведения |
| Повтор оформления | `place_order`, `Order.idempotency_key` | Клиент шлёт ключ на каждую попытку. Тот же `(user, key)` возвращает прежний заказ. Гонку закрывает уникальное ограничение `order_user_idempotency_key_uniq` и `IntegrityError` в savepoint |
| Автоназначение | `dispatch.auto_assign` | Транзакционная advisory-блокировка `pg_advisory_xact_lock` на зону: нагрузка читается и заказ назначается под ней |
| Выплата | `request_withdraw` | Блокировка владельца кошелька плюс уникальные ограничения `withdraw_one_open_per_*` |
| Возврат | `Refund._validate_against_order` | Блокировка заказа, пока возврат не сохранён |
| Напоминания | `orders/tasks.py` | Задача сначала «забирает» работу условным `.filter(...).update(...)` и только потом шлёт |

Захват работы в задачах: `merchant_sms_fallback_task` обновляет `merchant_sms_sent_at` с условием `IS NULL`;
при сбое отправки ставит `NULL` обратно, чтобы повтор отправил. `unassigned_alert_task` делает
compare-and-swap по счётчику `unassigned_alerts` (отсчёт-задача и подметание не пройдут оба).

## 6. Фоновые задачи

| Задача | Файл | Когда | Что делает |
|---|---|---|---|
| `fan_out_order_event` | `orders/tasks.py` | Ставится `events.order_changed` на коммите | Push, SMS, уведомление, назначение курьера |
| `merchant_sms_fallback_task` | `orders/tasks.py` | `countdown` после нового заказа | SMS заведению, если заказ всё ещё `PENDING` |
| `unassigned_alert_task` | `orders/tasks.py` | `countdown` после принятия заказа без курьера | Напоминание курьерам зоны или офису, SMS диспетчеру. Повторяется до `UNASSIGNED_ALERT_MAX` |
| `sweep_reminders_task` | `orders/tasks.py` | Beat, каждые 60 с | Ставит просроченные напоминания (до `SWEEP_BATCH`=200 за проход) |
| `send_pushes_task` | `accounts/tasks.py` | `send_push` при `PUSH_BACKEND == "expo"` | HTTP-вызов Expo из воркера, не из запроса |
| `cleanup_task` | `accounts/tasks.py` | Beat, 03:30 каждый день | Удаляет старые коды, уведомления, токены, сессии (по частям) |
| `heartbeat_task` | `accounts/tasks.py` | Beat, каждые 300 с | Пинг `HEARTBEAT_PING_URL`: жив beat, Redis и воркер |

- **Повторы:** задачи заказов используют `RETRY` из `orders/tasks.py`: любое исключение кроме
  `ObjectDoesNotExist`, задержка с 10 до 300 с с джиттером, до 5 повторов. `cleanup_task` — 3 повтора с 60 с,
  `heartbeat_task` не повторяется: следующий тик и есть повтор. Глобально в `config/settings.py`:
  `CELERY_TASK_ACKS_LATE`, `CELERY_TASK_REJECT_ON_WORKER_LOST`, мягкий лимит 60 с, жёсткий 90 с.
  Значит задача может выполниться дважды: пиши её идемпотентной.
- **Расписание:** `CELERY_BEAT_SCHEDULE` в `config/settings.py` статическое, часовой пояс `CELERY_TIMEZONE`.
- **Зачем подметание раз в минуту:** `countdown`-задача живёт только в Redis и пропадает при его перезапуске
  или если её не успели поставить. `sweep_reminders_task` находит просроченные заказы по базе и ставит
  напоминания заново. Повторная отправка исключена захватом работы (раздел 5).
- **Без `REDIS_URL`:** `CELERY_TASK_ALWAYS_EAGER` по умолчанию включён, задачи идут сразу в процессе, брокер
  `memory://`. `schedule_merchant_sms_fallback` и `schedule_unassigned_alert` в этом режиме ничего не ставят:
  SMS не уйдёт мгновенно. В не-DEBUG режиме `settings.py` откажется стартовать, пока не задан `REDIS_URL`
  или `ALLOW_CELERY_EAGER=1`.
- **Команды:** `python manage.py seed_demo [--full]` создаёт демо-данные через те же сервисы; работает при
  `DEBUG` или `DASTRAS_DEMO=1`. `python manage.py check_stuck_orders` читает только базу, без Celery и Redis:
  выход 1 и список, если есть застрявшие заказы (пороги `--pending-minutes`, `--accepted-minutes`,
  `--transit-minutes`). Запускается из cron хоста, подробности в `backend/docs/deploy.md`.

## 7. Реальное время

| Модуль | Роль |
|---|---|
| `api/pubsub.py` | `publish()` (синхронно, из любого кода) и `subscribe()` (асинхронный генератор). Имена каналов — функции `ch_*` в конце файла |
| `api/ws.py` | Websocket-обработчик для `/graphql`: выбор протокола, аутентификация, повторная проверка токена |
| `api/resolvers/subscriptions.py` | Источники подписок: проверяют права, слушают канал, на каждое сообщение перезагружают данные |
| `api/dbasync.py` | Декоратор `db_async`: синхронный код с ORM выполняется в пуле потоков с чисткой соединений |

- **Два протокола** выбирает `_Both.handle` по субпротоколу: `graphql-transport-ws` (текущий) и legacy
  `subscriptions-transport-ws` (устаревший, нужен сборкам приложений до миграции). Не развивай legacy-ветку.
- **В сообщении только id и `origin`** (например `{"order": 5, "origin": "update"}`). Данные резолвер
  читает заново из базы, поэтому подписчик не получит устаревший заказ. Не клади содержимое заказа в сообщение.
- **Публикуй после коммита:** `transaction.on_commit(lambda: pubsub.publish(...))`, иначе подписчик увидит откатанное.
  Ошибка публикации только логируется: realtime best effort, приложения опрашивают сервер сами.
- **Лимиты:** `GRAPHQL_WS_MAX_SUBSCRIPTIONS` (20) подписок на соединение, иначе ошибка `TOO_MANY_SUBSCRIPTIONS`.
  Очередь подписчика ограничена `GRAPHQL_WS_QUEUE_SIZE` (100): медленный получатель теряет самые старые сообщения.
- **Redis:** один `_Hub` на процесс держит одно соединение и читает сообщения, раздавая их по очередям подписчиков,
  с переподключением и пингом.
- **Без `REDIS_URL`:** запасной брокер в памяти процесса (`_local_queues`) доставляет только подписчикам того же процесса.
  Для тестов и локального запуска. С несколькими воркерами не работает, `config/asgi.py` предупреждает в логе.
- **Новая подписка:** функция `ch_*` в `pubsub.py`, `publish` в `orders/events.py` или сервисе,
  источник и резолвер в `subscriptions.py`, проверка прав до `pubsub.subscribe`, поле в `schema.graphql`
  (см. правило про контракт в корневом `CLAUDE.md`).

## 8. Прочее, что обязан знать

- **Синглтоны:** `Configuration.get()` и `Tipping.get()` (`core/models.py`) делают `get_or_create(pk=1)`. Всегда
  читай настройки так, не через `objects.first()`. Значения не кэшируются: в одном проходе бери один раз и передавай дальше.
- **Координаты:** `Point(x=lng, y=lat)`. Клиент шлёт `latitude`, `longitude`: разбирай их через `parse_point`
  (`core/validators.py`, возвращает `Point(lng, lat, srid=4326)`). Расстояние: `haversine_km` из `core/utils.py`.
  Поля с точками — `geography=True`.
- **Время:** `TIME_ZONE = "Asia/Dushanbe"`, `USE_TZ = True`. Текущее время — `timezone.now()` (aware), не `datetime.now()`.
  Для «сегодня», дня недели и окон работы заведения переводи в местное: `timezone.localtime` (`is_open` в `orders/services.py`).
- **Auditlog:** модели с деньгами и правами регистрируются в `core/apps.py` (`CoreConfig.ready`): `Configuration`, `Zone`,
  `Restaurant`, `Food`, `Variation`, `Coupon`, `Order`, `Rider`, `CashHandIn`, `WithdrawRequest`, `Refund` и `User`
  (без `password` и `last_login`). Новую такую модель добавь в этот список. `WalletEntry` не зарегистрирован: журнал сам неизменяем.
- **Пагинация:** `window()` и `paginate()` в `api/resolvers/common.py`. Потолок `settings.MAX_PAGE_SIZE` (100);
  ленты заказов курьера и заведения передают `maximum=settings.MAX_FEED_SIZE` (200), списки офиса — свои потолки (`ORDER_LIMIT`, `settings.OFFICE_LIST_CAP`). Не делай `limit` из клиента без этих функций.
- **`@guarded`:** `api/resolvers/common.py`. Каждый резолвер, который может бросить ошибку пользователя, оборачивай
  в него. Он превращает исключения из списка раздела 2 в `GraphQLError` с кодом `BAD_USER_INPUT`.
- **Переводы:** тексты ошибок в сервисах — `gettext` с английским исходником. Тексты push в `orders/events.py`
  пока зашиты по-русски (известный долг, см. корневой `CLAUDE.md`).
- **Ввод GraphQL** разбирают парсеры `api/inputs.py`; подробности и схема — в корневом `CLAUDE.md` (правило 6).
