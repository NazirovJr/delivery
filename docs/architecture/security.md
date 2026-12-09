# Безопасность: вход, роли, приватные поля, лимиты, персональные данные

Читай, когда трогаешь вход, токены, роли и права, сериализаторы, подписки, загрузку файлов, лимиты,
настройки или данные пользователя. Общие принципы (P7, P10, P11) — в [`principles.md`](principles.md).
Токены и сессии описаны в [`backend/docs/auth.md`](../../backend/docs/auth.md) и здесь не повторяются.
Деплой, прокси и хранение данных — в [`backend/docs/deploy.md`](../../backend/docs/deploy.md).
Оплата в проекте только наличными: платёжных данных система не хранит. Команды `pytest` запускаются из `backend/`.

## 1. Вход

| Роль | Способ | Мутация | Где |
|---|---|---|---|
| Клиент | SMS-код на телефон. Паролей у клиента нет | `sendOtpToPhoneNumber`, `verifyOtp` | `api/resolvers/customer.py`, `accounts/otp.py` |
| Курьер | логин и пароль; у `Rider` должна быть запись и `is_active` | `riderLogin` | `api/resolvers/rider.py` |
| Заведение | логин и пароль; у пользователя есть заведение | `restaurantLogin` | `api/resolvers/store.py` |
| Офис | логин и пароль; нужен `is_staff` | `officeLogin` | `api/resolvers/office.py` |

Пути ниже — от `backend/apps/`. Каждый вход возвращает пару токенов (`auth.py: issue_session`).

**Клиент.** `verifyOtp` создаёт аккаунт или входит в существующий (`User.objects.create_customer`).
Мутации `login`, `createUser`, `sendOtpToEmail`, `forgotPassword`, `resetPassword` отвечают отказом.
Номер, который никто не подтверждал, при первом SMS-входе повышает `token_version`: старые токены
того, кто его зарегистрировал, перестают работать. Смена номера в `updateUser` требует свежего
подтверждения кодом (`recently_verified`).

**Код.** Хранится как HMAC-SHA256 от `phone:code` с `SECRET_KEY`, сверка через `hmac.compare_digest`
(`accounts/otp.py: _hash`, `verify_code`). Длина, срок и число попыток — настройки `OTP_*` в `config/settings.py`.
Номера из `OTP_TEST_NUMBERS` (фиксированный код) принимаются только при `DEBUG` или `DASTRAS_DEMO`, иначе старт падает.

**Лимиты.** Все счётчики лежат в кэше (Redis) и считаются по `ctx.ip`, то есть по `REMOTE_ADDR` (см. раздел 5).

| Что | Предел | Где |
|---|---|---|
| Отправка кода | `OTP_MAX_SENDS_PER_WINDOW` на номер и в 5 раз больше на адрес за `OTP_SEND_WINDOW` (по строкам `OtpCode`) | `accounts/otp.py: send_code` |
| Неверные попытки одного кода | `OTP_MAX_ATTEMPTS`, счётчик в строке кода | `accounts/otp.py: verify_code` |
| `verifyOtp` | `OTP_VERIFY_LIMITS`: на номер и на адрес за 15 минут | `resolvers/common.py: rate_limit` |
| `phoneExist`, `emailExist` | `EXIST_LIMIT_PER_IP` на адрес | `resolvers/common.py` |
| Пароль курьера, заведения, офиса | `LOGIN_FAIL_LIMITS`: на пару (логин, адрес) и на адрес за 15 минут; успешный вход сбрасывает счётчик пары | `resolvers/common.py: authenticate_throttled` |
| `refreshToken`, `revokeRefreshToken` | `THROTTLE_REFRESH_PER_15MIN` на адрес | `resolvers/customer.py` |
| `POST /graphql` | `THROTTLE_GRAPHQL_PER_MINUTE` на адрес, ответ 429 | `api/middleware.py: ThrottleMiddleware` |
| `POST /admin/login/` | `THROTTLE_ADMIN_LOGIN_PER_5MIN` на адрес | `api/middleware.py` |
| Загрузка файлов офиса | 30 за 10 минут на пользователя | `api/upload.py: RATE_LIMIT` |
| `/maps/*` | `RATE_LIMIT` в минуту на адрес | `core/maps.py: _rate_limited` |

Счётчик, у которого нет общего хранилища, считает по процессу: без `REDIS_URL` кэш локальный (`config/settings.py: CACHES`).
Ответ на неверный пароль не говорит, чей именно логин или пароль неверен.

## 2. Токены

Время жизни, ротация, отзыв, `office`-claim и проверка в websocket — в [`backend/docs/auth.md`](../../backend/docs/auth.md).
Из кода, что нужно знать при правке: токен подписывает `JWT_SECRET` алгоритмом HS256 (`api/auth.py: issue_token`);
пользователя по токену ищет `user_from_authorization`, он же сверяет `tv` с `User.token_version`.
Всё, что должно закрыть чужие сессии, повышает `token_version`: смену пароля и блокировку повышает сигнал
`accounts/signals.py: revoke_tokens_on_credential_change`, подтверждение номера и удаление аккаунта — код резолвера и сервиса. Публичный токен (`typ: public`) пользователя не даёт.

## 3. Роли и права

Роль пользователя — `User.role`, права офиса — группы Django. Готовые группы заданы в `core/roles.py: ROLES`
(Диспетчер, Бухгалтер, Поддержка, Контент-менеджер) и создаются после каждой миграции (`ensure_roles`,
подключён в `core/apps.py: CoreConfig.ready`). Функция только добавляет права: то, что офис выдал вручную, остаётся.
Суперпользователь имеет все права. Права на деньги: `REPORT_PERMISSION` открывает отчёт, `MONEY_PERMS` (`api/auth.py`)
нужны персоналу для выплат заведения.

Проверка доступа в GraphQL — методы `Ctx` (`api/auth.py`):

| Метод | Что требует |
|---|---|
| `require_user` | токен пользователя, иначе `UNAUTHENTICATED` |
| `require_rider` | у пользователя есть `Rider`, иначе `FORBIDDEN` |
| `require_office(perm=None)` | `is_staff` и claim `office` в токене (его выдаёт только `officeLogin`), плюс право `perm`, если оно названо |
| `require_restaurant(id, perms)` | владелец: свои заведения (`user.restaurants`, `rid` из токена). Офис: обязан назвать заведение и иметь все `perms` |

В офисных резолверах права берутся из `resolvers/office.py: PERM` (`dispatch`, `couriers`, `merchants`, `settings`) через `_need`.
Что открыто кому в приложении офиса — в [`docs/office.md`](../office.md).

Админка Django (`/admin/`) работает по тем же группам. Правки модели с деньгами и пользователей проходят через
методы `has_*_permission` и `admin.action(permissions=[...])` (`accounts/admin.py`, `orders/admin.py`, `delivery/admin.py`).
Свои страницы админки проверяют право сами: `core/reports.py: money_report`, `core/courier_map.py`, `delivery/office_chat_admin.py: _check`.
Поддержка не может выдать себе доступ и править аккаунты персонала: `accounts/admin.py` (`superuser_only_fields`, `_guarded`).

## 4. Публичные и приватные поля

Сериализатор отдаёт приватное поле как ленивую функцию, которая считается только для допущенного зрителя
(`api/serializers.py: _gated`); для остальных — `null`, и значение даже не вычисляется. Зритель берётся из `info.context.user`.

| Данные | Кто видит | Проверка |
|---|---|---|
| Токен уведомлений, банковские реквизиты, кошелёк заведения | сотрудники заведения и персонал с `catalog.change_restaurant` | `_sees_restaurant` |
| Логин, почта, реквизиты, лицензия, транспорт, расписание, кошелёк курьера | сам курьер и персонал с `delivery.view_rider` | `_sees_rider` |
| Клиент в чужом заказе: `_id` и имя | все, кто видит заказ | `_order_customer` |
| Телефон клиента в заказе | сам клиент, персонал, курьер этого заказа, сотрудники заведения | `_order_customer: callers` |
| Остальное в профиле клиента (почта, адреса, избранное, токен уведомлений) | только сам клиент | `_USER_PRIVATE` |
| Заказы зоны до принятия заведением | не показываются курьеру | `resolvers/subscriptions.py: zone_resolve`, `_can_see_order` |

Публичные запросы каталога идут без входа и отдают только публичные поля заведения.

## 5. Лимиты запроса, прокси, CORS

- **Размер.** Тело запроса: Caddy режет по `max_size` (`backend/deploy/Caddyfile`), `/graphql` читает `request.body`
  под лимитом Django `DATA_UPLOAD_MAX_MEMORY_SIZE` (значение по умолчанию, в проекте не меняется).
- **Пакет.** В одном POST не больше `MAX_BATCH` операций, иначе 400 (`api/views.py: GraphQLView.post`).
- **Страницы.** `MAX_PAGE_SIZE` и `MAX_FEED_SIZE` в настройках; разбор `page/limit/offset` — `resolvers/common.py: window`, `paginate`.
- **Ввод.** Строки, списки и числа проверяет `api/inputs.py` (`text`, `items`, `pk`) до резолвера.
- **Подписки.** Не больше `GRAPHQL_WS_MAX_SUBSCRIPTIONS` на соединение, очередь `GRAPHQL_WS_QUEUE_SIZE` на подписку (`api/pubsub.py`).
- **Ошибки.** Ожидаемые ошибки отдаются с текстом, неожиданные скрываются за «Internal server error» и пишутся в лог (`views.py: error_formatter`).
- **IP клиента** — только `client_ip(request)` из `api/views.py`: это `REMOTE_ADDR`. Заголовок `X-Forwarded-For` не читается:
  Uvicorn подставляет его сам, но лишь от адресов из `FORWARDED_ALLOW_IPS` (`Dockerfile`: `--proxy-headers`,
  значение в `docker-compose*.yml`). Порт 8000 наружу не публикуется.
- **CORS.** Нативные приложения шлют запрос без `Origin`, список нужен только веб-сборкам: `CORS_ALLOWED_ORIGINS`.
  Разрешить всё можно только явно (`CORS_ALLOW_ALL_ORIGINS`, по умолчанию включено лишь при `DEBUG`).
- **Заголовки.** `X_FRAME_OPTIONS=DENY`, `nosniff`, `SECURE_REFERRER_POLICY`, куки только по HTTPS вне `DEBUG`.
  HSTS и редирект на HTTPS в Django по умолчанию выключены, HSTS добавляет Caddy.
- **CSRF.** `/graphql` освобождён от CSRF (`csrf_exempt`): аутентификация идёт заголовком `Authorization`, а не cookie.

## 6. Секреты

Секрет читает только `config/settings.py: _require_secret`: вне `DEBUG` значение короче 32 символов или с префиксом
`change-me` / `dev-insecure` роняет старт. `JWT_SECRET` вне `DEBUG` не может совпадать с `DJANGO_SECRET_KEY`.
Новая переменная — правка `config/settings.py` и `backend/.env.example` в одном PR. Sentry не получает персональных данных
(`config/observability.py: init_sentry`, `send_default_pii=False`).

## 7. Загрузка файлов

Загружает только офис: `POST /office/upload` (`api/upload.py: office_upload`). Нужны `is_staff`, claim `office`
и право `catalog.change_restaurant`. Порядок проверок, не меняй его:

1. тип определяется по первым байтам (`_image_type`: JPEG, PNG, WebP), а не по имени и `Content-Type`;
2. размер до `MAX_BYTES`, сторона до `MAX_SIDE`, площадь до `MAX_PIXELS`;
3. картинка декодируется и сохраняется заново (`_clean`): метаданные и EXIF снимаются, ориентация применяется;
4. имя файла — случайный `uuid4` в каталоге `UPLOAD_PREFIX`.

Привязать картинку к заведению или блюду можно только по адресу, который выдал этот эндпоинт
(`resolvers/office.py`: проверка `UPLOAD_PREFIX`, `..` и `default_storage.exists`, ошибка «Upload the image first»).

## 8. Подписки (websocket)

Каждый `source` в `api/resolvers/subscriptions.py` проверяет, кто слушает, до подписки на канал. Сообщение несёт id,
данные читает `resolve` для зрителя (P9), поэтому приватные поля снова проходят через `_gated`.

| Подписка | Кто может |
|---|---|
| `subscriptionOrder`, `subscriptionOrderTracking`, `subscriptionNewMessage` | офис; клиент заказа; курьер заказа; курьер своей зоны, пока заказ принят заведением и свободен; сотрудник заведения (`_can_see_order`) |
| `orderStatusChanged` | только пользователь с тем же `userId` |
| `subscriptionRiderLocation` | офис; сам курьер; клиент, чей заказ курьер везёт сейчас (`_can_track_rider`). Право перепроверяется на каждом событии |
| `subscribePlaceOrder` | сотрудник заведения; офис |
| `subscriptionAssignRider` | курьер с тем же `riderId` |
| `subscriptionZoneOrders` | активный курьер этой зоны |
| `subscriptionOfficeOrders` | офис с `orders.change_order` |
| `subscriptionOfficeChat` | офис с `delivery.view_rider`; курьер для своего `riderId` |
| `subscriptionOfficeInbox` | офис с `delivery.view_rider` |

Токен соединения проверяется при подключении и перед каждым событием (`api/ws.py: _Checked`, `auth.py: claims_still_valid`).

## 9. Персональные данные

Персональные данные: телефон, имя, почта, адреса и ориентир доставки, точка доставки, текст чата и отзывов, push-токен,
координаты курьера, лицензия и транспорт курьера, банковские реквизиты курьера и заведения. SMS-коды и журнал push
чистятся ежедневной задачей (`accounts/tasks.py: cleanup_task`); сроки и таблица хранения — в `backend/docs/deploy.md`,
раздел «Background jobs and data retention».

**Удаление аккаунта** — мутация `Deactivate(isActive: false)` и `orders/services.py: deactivate_account`, одна транзакция.
Клиент: открытые заказы отменяются, заказ в пути блокирует удаление; адреса, избранное, обращения, уведомления, коды,
сообщения чата и текст отзывов стираются, точка доставки округляется до ~1 км; пользователь становится `deleted-<id>`,
телефон освобождается, пароль неиспользуемый, `token_version` повышен. Заказы, кошелёк и записи курьера остаются для учёта.
Курьер, заведение и персонал не стираются: аккаунт блокируется, push-токен очищается, сессии закрываются.

**История изменений.** `django-auditlog` пишет, кто и что поменял в `Configuration`, `Zone`, `Restaurant`, `Food`, `Variation`,
`Coupon`, `Order`, `Rider`, `CashHandIn`, `WithdrawRequest`, `Refund` и `User` (без `password` и `last_login`, с группами и правами)
— регистрация в `core/apps.py: CoreConfig.ready`. Новая модель с деньгами или правами регистрируется там же.

## 10. Правила для нового кода

1. **Резолвер начинается с `require_*`.** Почему: GraphQL отдаёт любое запрошенное поле, без проверки закрыт только клиент.
   Образец: `api/resolvers/office.py: _need`, `resolvers/store.py: _mine`. Проверка: `pytest tests/test_sec_staff_scope.py tests/test_sec_sessions.py`.
   Без входа открыты только запросы каталога и конфигурации.
2. **Права офиса — через `require_office(perm)`, а не через `is_staff`.** Почему: токен курьера или заведения у сотрудника
   не должен открывать офисные операции. Образец: `PERM` в `resolvers/office.py`. Проверка: `pytest tests/test_sec_sessions.py -k office`.
3. **Приватное поле — только через `_gated`.** Почему: значение, которое посчитано, может утечь через соседнее поле или кэш.
   Образец: `serializers.py: restaurant`, `rider`. Проверка: `pytest tests/test_sec_private_fields.py`.
4. **Действие админки проверяет право.** Почему: админка открыта всему персоналу, а группы различаются. Образец: `delivery/admin.py`
   (`admin.action(permissions=["change"])`), `core/reports.py: money_report`. Проверка: `pytest tests/test_sec_user_admin.py`.
5. **Новая мутация входа или подтверждения ограничивается по адресу и по цели.** Почему: код из шести цифр подбирается за часы.
   Образец: `resolve_verify_otp` (`rate_limit` по адресу и номеру), `authenticate_throttled`. Проверка: `pytest tests/test_sec_otp.py tests/test_security.py -k guess`.
6. **Адрес клиента берётся только из `client_ip`.** Почему: заголовок `X-Forwarded-For` подделывает любой клиент и обходит лимиты.
   Образец: `api/views.py: client_ip`. Проверка: `pytest tests/test_security.py -k forwarded`.
7. **Всё, что закрывает сессии, повышает `token_version`.** Почему: иначе выданные токены живут до конца срока. Образец:
   `accounts/signals.py: revoke_tokens_on_credential_change`, `deactivate_account`. Проверка: `pytest tests/test_sec_sessions.py -k version`.
8. **Файл принимается только после проверки по содержимому и перекодирования.** Почему: имя и тип файла выбирает клиент.
   Образец: `api/upload.py: office_upload`. Проверка: `pytest tests/test_sec_upload.py`. Другого эндпоинта загрузки не добавляй без тех же шагов.
9. **Подписка проверяет зрителя до подписки и отдаёт данные через сериализатор для зрителя.** Почему: канал открыт всем, кто знает id.
   Образец: `subscriptions.py: order_source`, `rider_location_source` (перепроверка на каждом событии). Проверка:
   `pytest tests/test_security.py -k "track or stream"`.
10. **Новая переменная окружения с секретом — через `_require_secret` и в `.env.example`.** Почему: значение по умолчанию в проде
    равно открытому ключу. Образец: `JWT_SECRET`. Проверка: `pytest tests/test_sec_settings.py`.
11. **Новое персональное поле учитывается в `deactivate_account` и в разделе 9.** Почему: «удалённый» аккаунт сохранит данные.
    Образец: сброс полей в `deactivate_account`. Проверка: `pytest tests/test_arch_jobs.py -k deactivate`.
12. **Новая модель с деньгами или правами регистрируется в `auditlog`.** Почему: без записи нельзя выяснить, кто изменил сумму.
    Образец: `core/apps.py: CoreConfig.ready`. Проверка: на ревью.
13. **В логи не пишутся телефон, токен и содержимое заказа.** Почему: логи читает больше людей, чем базу.
    Образец: `views.py: error_formatter` (текст неожиданной ошибки клиенту не уходит). Проверка: на ревью.

## 11. Известные пробелы

Описывают текущее поведение; не берись за образец.

- Сериализаторы (`_sees_restaurant`, `_sees_rider`, `_order_customer: callers`) проверяют `is_staff` и право, а не claim `office`,
  в отличие от `Ctx.require_office`. Токен сотрудника, полученный через вход курьера или заведения, видит приватные поля через них.
- Права на подписку на заказ проверяются один раз при подписке; только `subscriptionRiderLocation` проверяет их на каждом событии.
  Курьер, снятый с заказа, продолжает получать события этого заказа (данные идут через `_gated`).
- Нет ограничения глубины и сложности GraphQL-запроса; интроспекция не отключена. Защищают лимит запросов в минуту, `MAX_BATCH` и размер тела.
- Лимит `POST /graphql` относится только к пути `/graphql`; подключения websocket по адресу не ограничены.
- Фото лицензии и транспорта курьера (`updateRiderLicenseDetails`, `updateRiderVehicleDetails`) — свободная строка с проверкой длины,
  без привязки к `/office/upload`.
- Запись истории изменений берёт автора из сессии Django (`AuditlogMiddleware`). Запросы GraphQL от офиса идут по JWT, и код не вызывает
  `set_actor` — автор правки через приложение офиса в журнале может быть не указан.
- Счётчики лимитов без `REDIS_URL` локальны для процесса (`CACHES`): с несколькими воркерами пределы умножаются.
