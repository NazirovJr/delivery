# Аудит кода Dastras — архитектура и best practices

> Архив: все фазы закрыты, документ читают ради причины старого решения.

Дата: 07.12.2026. Срез: ветка `feat/office` (PR #21), включает всё из `main` + #19, #20.
Аудит статический (чтение кода), ключевые находки перепроверены вручную — помечены ✔.

Уровни: **🔴 критично** — дыра или потеря денег/данных, чинить до прода;
**🟠 высокий** — баг под нагрузкой или конкуренцией, ломает бизнес-логику;
**🟡 средний** — архитектурный долг, производительность; **⚪ низкий** — гигиена.

---

## 1. Backend (Django + GraphQL)

### 🔴 Безопасность

| # | Проблема | Где | Почему плохо | Исправление |
|---|---|---|---|---|
| B1 ✔ | Счётчик неверных попыток OTP откатывается: `attempts += 1` и `raise OtpError` внутри одного `transaction.atomic()` — исключение откатывает инкремент. Лимит `OTP_MAX_ATTEMPTS` никогда не срабатывает, на `verifyOtp` нет троттлинга | `apps/accounts/otp.py` `verify_code` | Перебор 6-значного кода ограничен только 5-минутным TTL — реальный угон аккаунта по номеру | Инкремент через `update(attempts=F("attempts")+1)` вне отката (или вернуть статус, а `raise` — после `atomic`); троттлинг per-IP и per-phone через `cache`, как у логина; тест «6 неверных → 6-й верный код отклонён» |
| B2 ✔ | Публичные запросы отдают приватные поля: `Restaurant.notificationToken`, банковские реквизиты `bussinessDetails`, кошельки; у курьера — email, номер счёта, документы, график | `serializers.restaurant()`, `serializers.rider()`; анонимные `nearByRestaurants`, `restaurant`, `topRatedVendors`; `rider(id)`, `order{rider}` | Утечка ПДн и push-токенов (можно слать push магазину от его имени через Expo). Плюс `restaurant_wallet` считается на каждый публичный запрос — DoS-рычаг | Разделить сериализаторы на «публичный» и «владелец/офис»; приватные поля → `None`, если вызывающий не владелец и не staff. Тест, что анонимный запрос не видит этих полей |
| B3 ✔ | `require_restaurant`: любой `is_staff` получает **все** рестораны, без проверки прав, а без id — `.first()` | `apps/api/auth.py` | Staff только на просмотр может сменить банковский счёт мерчанта, создать логины, вывести деньги, принять заказ | Для staff требовать конкретный permission (`catalog.change_restaurant`) и явный id; никакого `.first()`. Точки входа store и office разнести |
| B4 | Небезопасные дефолты: `SECRET_KEY="dev-insecure-change-me"`, `JWT_SECRET` = `SECRET_KEY`, `CORS_ALLOW_ALL_ORIGINS=True`, `CELERY_TASK_ALWAYS_EAGER = not REDIS_URL`, нет `SECURE_*`/HSTS ✔ | `config/settings.py:14,115,132` | Забыли переменную на проде → JWT подписан публичным ключом, любой подделает staff-токен; без Redis таймерные алерты молча не работают | При `not DEBUG` — `ImproperlyConfigured` на дефолтный секрет, отдельный обязательный `JWT_SECRET`, CORS списком, запрет `ALWAYS_EAGER`; `SECURE_PROXY_SSL_HEADER`, HSTS, nosniff |
| B5 | `seed_demo` ставит известные пароли (`admin-change-me` и др.), сбрасывает их при повторном запуске, защиты от прода нет ✔ | `apps/core/management/commands/seed_demo.py` | Один запуск на проде = публичный суперюзер | Отказ при `not DEBUG` без явного `--i-know-this-is-demo`; не трогать существующих пользователей |
| B6 ✔ | Токены 30 дней для всех ролей, включая staff; claim `office` выдаётся, но нигде не проверяется; websocket проверяет токен только при connect; `phoneExist`/`emailExist` без троттлинга | `auth.py`, `ws.py`, `customer.py` | Отозванный/уволенный сотрудник продолжает получать подписки; перебор существующих аккаунтов | Короткий access + refresh для staff; ключ «revoked-before» в Redis и проверка в подписках; троттлинг existence-проверок |
| B7 | Upload: нет декодирования Pillow (полиглоты проходят), нет удаления EXIF и rate limit; `_image()` принимает **любой** файл из media, включая `riders/` с фото документов | `apps/api/upload.py`, `office.py:_image` | Фото прав курьера можно сделать картинкой магазина — и оно станет публичным | `Image.open().verify()`, ограничить префиксом `office/`, лимиты размера в Django и Caddy |

### 🟠 Корректность денег и заказов

| # | Проблема | Где | Исправление |
|---|---|---|---|
| B8 ✔ | Вывод средств check-then-act: «нет ли открытой заявки» → «хватает ли баланса» → `create`, без блокировки и констрейнтов. Два параллельных запроса → две выплаты полного баланса | `rider.py` `resolve_create_withdraw`, `delivery/models.py WithdrawRequest` | `atomic` + `select_for_update` владельца; `UniqueConstraint(... condition=Q(status=REQUESTED))`, `CheckConstraint` rider XOR restaurant и `amount > 0` |
| B9 ✔ | Магазин может перевести **доставочный** заказ в PICKED без курьера (`merchant_handed_to_customer` → `pick`); такой заказ дальше закрыть может только отмена офисом. Магазин также может отменить заказ, уже едущий у курьера | `orders/services.py:285`, `merchant_reject`, `models.py:101` | Для не-самовывоза запрещать `pick` без `rider_id` (condition на transition); отмену магазином — только PENDING/ACCEPTED |
| B10 | Сайд-эффекты `on_commit` (`_fan_out`: Celery, push, SMS, auto_assign) без try/except: упал брокер — `placeOrder` вернёт ошибку, хотя заказ создан; клиент повторит → дубль | `orders/events.py:30` | `on_commit(..., robust=True)` минимум; правильно — одна Celery-задача fan-out, ставится на commit |
| B11 | Нет идемпотентности `placeOrder` (двойной тап/ретрай = два заказа) | `customer.py` `placeOrder` | Ключ идемпотентности от клиента (или хэш корзины+юзера на 60 с) + уникальный индекс; троттлинг |
| B12 | Auto-dispatch гонка: два заказа в одну секунду уходят одному «наименее загруженному» курьеру сверх `max_rider_load`; `staff_assign` не проверяет зону/`is_active`/`available` (проверка только в резолвере офиса); `rider_take` игнорирует `available` и лимит | `orders/dispatch.py`, `services.py staff_assign/rider_take` | Проверка нагрузки и назначение в одной транзакции с `select_for_update` строки Rider; правила допуска — в `staff_assign`/`rider_take`, а не в резолверах |
| B13 | Возвраты: проверяется сумма одного возврата, не накопленная — несколько возвратов > суммы заказа; запись можно удалить в админке | `orders/models.py Refund.clean` | Проверка суммы под блокировкой заказа, `CheckConstraint(amount>0)`, запрет удаления |
| B14 | Админка сохраняет заказ целиком (`super().save_model`): оператор открыл заказ, курьер доставил, оператор сохранил причину — статус откатился | `orders/admin.py save_model` | `save(update_fields=[...])` только редактируемых полей; статус read-only, изменения только через сервисы |
| B15 | Деньги: цены в снапшотах заказа как `float`, `Decimal(str(float))`, `payment_status` — свободная строка, `tipping` без верхней границы, `is_open` не понимает работу после полуночи | `services.py`, `orders/models.py` | Decimal-строки в JSON, `TextChoices`, лимит чаевых, ночные окна в `is_open` |

### 🟡 Архитектура

| # | Проблема | Исправление |
|---|---|---|
| B16 | **Бизнес-логика в резолверах.** CRUD меню/мерчантов (~250 строк в `office.py`), адреса/избранное/тикеты в `customer.py`, вывод/локация в `rider.py`. Меню дублируется между `office.py` и `store_menu.py`; модули импортируют чужие `_private` хелперы (`from .store_menu import _menu, _price`, `from .rider import _group_by_day`). Расчёт заработка размазан на 3 места (`wallet.py`, `rider.py`/`store.py`, `reports.py`) | Слой сервисов: `catalog/services.py` (меню, мерчант), `delivery/services.py` (вывод, локация, кошелёк), один модуль earnings. Резолвер = распарсить → вызвать сервис → сериализовать |
| B17 | **Кошелёк вычисляется на лету в Python с float**, без журнала: все доставленные заказы грузятся в память на каждый запрос; дашборд админки — O(курьеры × история); earnings-графики пагинируются после загрузки всего | Агрегация в SQL (`Sum`); правильнее — append-only `WalletEntry`, пишется в той же транзакции, что доставка/возврат/выплата. Decimal внутри, float только на границе GraphQL |
| B18 | Индексы: у `Order` только `(order_status, zone)`. Нет `(rider, order_status)`, `(restaurant, order_status, -created_at)`, `(user, -created_at)`, `delivered_at`. Неограниченные списки: `officeRiders`, `officeMerchants`, `limit` без потолка в `riderOrders`/`restaurantOrders`, `page<=0` → 500 | Композитные индексы; жёсткий cap в `common.page` и использовать его везде |
| B19 | N+1 в сериализаторах (`officeRun` → `staff.all()`, `review_stats()`, `c.foods.filter()` на каждую категорию, ленивые `rider/items/user` в списках заказов) | Последовательный `prefetch_related` или dataloaders |
| B20 | Сетевые вызовы синхронно в запросе: push по одному HTTP на курьера, N+1 `has_perm` в `_push_office`, Redis без `socket_timeout`, Expo-клиент без таймаута | Push только из Celery, батчи по 100 (Expo API), таймауты на Redis и HTTP |
| B21 | Websocket: новое Redis-соединение на каждую подписку, `sync_to_async(thread_sensitive=True)` сериализует все чтения БД в один поток, нет лимита подписок | Одно соединение + fan-out в процессе, `thread_sensitive=False`, лимит подписок на соединение |
| B22 | Валидация ввода: input-типы зарегистрированы как скаляры — схема ничего не проверяет; `input["id"]` → KeyError → 500; координаты принимают `nan/inf` (проверка только в `office._coords`); `@guarded` применён непоследовательно | Типизированные input или модуль валидаторов; одна функция проверки координат |
| B23 | Модель данных: JSON-поля без схемы (часы работы, реквизиты, документы); банковские реквизиты в той же строке, что публичные данные; `Rider.user` CASCADE + `Order.rider` SET_NULL — удаление юзера рушит кошельки и отчёты; `FSMField(protected=False)`; `next_order_id` через `count()+1`; нет валидаторов процентов и лимитов купона | `PROTECT` на `Order.rider`, валидаторы, `clean()` со схемой JSON, счётчик номеров на ресторане, `protected=True` |
| B24 | Celery: нет retry/`acks_late`/`time_limit`; `unassigned_alert` срабатывает один раз; нет beat → `OtpCode`/`Notification` растут бесконечно; задачи с countdown теряются при рестарте Redis | Политики retry, beat для очистки и повторных алертов; упростить обёртки `_Scheduler` до функций |
| B25 | `deactivate` игнорирует email, не анонимизирует данные, не отменяет активные заказы; телефон остаётся занят навсегда | Анонимизация/освобождение телефона, правило для открытых заказов, описанная политика хранения |

### ⚪ Гигиена

- B26. Большие модули: `office.py` 574 строки, `customer.py` 540, `serializers.py` 542. Дубли `_haversine_km` и `TWO = Decimal("0.01")` в 3 файлах. Enatega-заглушки (`CITIES`, пустые stripe/amplitude, `orderId: 0`) разбросаны → собрать в `compat.py`. Пагинация в двух конвенциях (offset/limit vs page/limit).
- B27. Тесты: 73 теста, офис покрыт хорошо, но **нет тестов на конкуренцию** (двойной accept/assign/withdraw, нумерация), на OTP-попытки, кошелёк/возвраты/отчёты, `dispatch` ordering, `is_open`, утечку приватных полей. Нет порога coverage; ruff только `E,F,W,I` → добавить `B`, `S`, `DJ`.
- B28. Логи без формата и request-id, нет Sentry (хотя в конфиге для приложений Sentry-поля есть), `/health` не проверяет БД и Redis.

---

## 2. Инфраструктура, CI, деплой

| # | Ур. | Проблема | Исправление |
|---|---|---|---|
| I1 | 🔴 | CI не линтит, не типизирует и не тестирует приложения — только backend и синхронизацию кита | `tsc --noEmit` + eslint по матрице apps; привести скрипты (`jest --watchAll`, `prettier --write` в lint) к CI-виду |
| I2 | 🔴 | Бэкапы только локально, `set -eu` без `pipefail` (упавший `pg_dump` даёт «успешный» пустой gzip), media не бэкапится, нет мониторинга ✔ | `set -euo pipefail`, выгрузка off-site, бэкап media, проверка восстановления, алерт при провале |
| I3 | 🔴 | Нет rate limit на GraphQL, `/admin` открыт без троттлинга и 2FA, `FORWARDED_ALLOW_IPS="*"` ✔ | Лимиты в Caddy/Django, admin за IP-allowlist или 2FA, доверять proxy-заголовкам только от Caddy |
| I4 | 🟡 | `migrate` выполняется в команде web-контейнера при каждом старте, 2 воркера ✔ | Отдельный one-shot сервис/шаг деплоя `migrate` |
| I5 | 🟡 | Деплой через `git pull` на сервере, нет staging и registry | Сборка образа в CI → registry → деплой по тегу; staging-окружение |
| I6 | 🟡 | Экстрактор контракта (`operations.graphql`) не гоняется в CI — проверяется только закоммиченный файл | В CI извлекать заново и сравнивать (`--check`), в перспективе — codegen типов для TS-приложений |
| I7 | 🟡 | Actions не закреплены по SHA, нет `permissions:`, нет Dependabot | Pin по SHA, `permissions: contents: read`, dependabot для pip/npm/actions |
| I8 ✅ | 🟡 | Версии приложений — унаследованные от Enatega, нет EAS `autoIncrement` и процесса релиза; разные Expo SDK (53/54) | Свои версии, `autoIncrement`, единый SDK 54 |
| I9 | 🟡 | Дизайн-кит копируется в 4 приложения (`sync.mjs`) вместо общего пакета | npm workspaces / локальный пакет `@dastras/kit` — тогда `sync --check` не нужен |
| I10 ✅ | ⚪ | Нет `.gitattributes` при смешанных CRLF/LF; дубли документации (`backend/docs/docs`, устаревший `plan.md`, `apps/README`); нет LICENSE и OFL для шрифтов; тяжёлые бинарники в репо (`grocery-new.png` 10 МБ, `login.gif` 8.8 МБ, `splash-old.png`) | `.gitattributes` с `eol`, чистка доков, лицензии, удалить/сжать ассеты |

---

## 3. Мобильные приложения

### 🔴/🟠 Высокий

| # | Ур. | Проблема | Где | Исправление |
|---|---|---|---|---|
| A1 ✔ | 🔴 | **Продовый сервер Enatega зашит фолбэком** `enatega-multivendor-api-production-9b09.up.railway.app` в single-vendor режиме. Ошибка флага/режима → токены, телефоны и геопозиции наших пользователей уходят на чужой сервер | `customer/environment.config.js:29`, `courier/environment.ts:25,32`, `store/environment.ts:32`; `customer/App.js` прогревает этот клиент при `VENDOR_MODE=TOGGLE` | Удалить весь single-vendor стек (A8) и хост отовсюду |
| A2 ✔ | 🟠 | Релизная сборка без `EXPO_PUBLIC_API_URL` молча ходит на `http://localhost:8000`; ни один `eas.json` переменную не задаёт | `*/environment.ts`, `customer/environment.config.js` | Падать при `!__DEV__` без URL; URL в `env` профилей staging/production; требовать `https/wss` вне dev |
| A3 ✔ | 🟠 | Typecheck сломан/отсутствует: в courier и store `"module": "commonjs"` поверх `moduleResolution: bundler` (TS5095); customer без `allowJs/checkJs`. Тесты (courier 3, store 5) не запускаются в CI, а скрипт `jest --watchAll` в CI зависнет | `courier/tsconfig.json:8`, `store/tsconfig.json:7`, `package.json`, `ci.yml` | Убрать override `module`, починить ошибки; в CI-матрицу `tsc --noEmit`, `eslint`, `jest --ci` |
| A4 ✔ | 🟠 | Нет офлайна и ретраев в courier/store/admin: нет timeout/RetryLink, локация курьера «выстрелил и забыл» (`catch → console.log`); падение подписки в админке не видно — списки молча устаревают | `courier/lib/context/global/location.context.tsx`, `background-location.ts`, `admin/lib/hooks/useOrderEvents` | Общий Apollo-фабрика (A7) с timeout и retry только для query; ограниченная очередь для координат; баннер «нет соединения» |
| A5 | 🟠 | Админка (инструмент диспетчера) без ErrorBoundary, без Sentry, без тестов и линта — ошибка рендера = белый экран | `apps/admin` | `export function ErrorBoundary` в `app/_layout.tsx`, Sentry по DSN из env, jest для чистых функций (`fmt*`, `itemTotal`, `isExpiredJwt`) |
| A6 ✔ | 🟠 | Сессия — один JWT на 30 дней без refresh; на 30-й день курьера выкидывает посреди доставки | клиенты + `settings.JWT_ACCESS_TTL_DAYS` | Вместе с B6: refresh-токен в SecureStore и single-flight обновление в error link |

### 🟡 Архитектура и качество

| # | Проблема | Исправление |
|---|---|---|
| A7 ✔ | **Apollo-клиент скопирован 4 раза** с разным поведением (`isExpiredJwt`, `handleInvalidSession`, ws-link; timeout/retry только у customer; `jwt-decode` vs `atob`) | Пакет `@dastras/apollo`: auth-link, проверка срока, error/ws-link, timeout/retry, dispose; приложение передаёт ключ токена и маршрут логина |
| A8 | **Мёртвый код Enatega**: `customer/src/singlevendor/` — 295 файлов, 3 МБ, попадает в бандл; Stripe/PayPal экраны и зависимости; git-зависимость `activity-controller` с github enatega (supply chain); режимы `rider-mode`/`store-mode`; мёртвые экраны `About`, `CurrentLocation`, `MapSection`, `Reviews`; кэш-политики customer в courier | Удалить; приложение заметно похудеет |
| A9 ✔ | **Язык курьера не доходит до сервера**: экран выбора пишет `enatega-language`, а Apollo-link, фоновая локация и public token читают `lang` (его никто не пишет) → сервер всегда получает `ru`/`en`, push и серверные тексты игнорируют выбор таджикского | Один ключ и один хелпер (или `i18next.language` в link, как в customer) |
| A10 ✔ | Следы бренда и демо-данные: уведомление foreground-сервиса «Enatega delivery tracking» (весь день на экране курьера, не переведено), user-agent `Enatega-Rider-App`, предзаполненные `enategaRider@gmail.com / Enatega@123`, ключи хранилища `@enatega/...`, id Microsoft Clarity, Amplitude-ключ из конфига | `i18next.t` + Dastras, удалить креды и трекеры, переименовать ключи с миграцией |
| A11 | Кит копируется в 4 приложения (4× diff на каждое изменение); `tokens.ts` «сгенерирован из tokens.json», но генератора нет; в компонентах кита зашиты русские строки по умолчанию («Добавить», «Корзина», «Назад», «Поиск»…) — tg/en видят русский | Кит как workspace-пакет (вместе с I9); подписи — обязательные пропсы; генерация `tokens.ts` в CI |
| A12 ✔ | Нет GraphQL codegen: customer — JS с `queries.js` на 1362 строки; в админке типы ответов написаны руками «на глаз» по `docs/office.md` | graphql-codegen (TypedDocumentNode) по схеме Django, общий пакет; customer переводить на TS постепенно | Сделано (APP-9): типы генерирует `tools/codegen` (graphql-codegen, preset typescript + typescript-operations) в `apps/{admin,courier,store}/lib/gql/graphql.ts`; пересборка — `cd tools/codegen && npm ci && npm run generate`, CI падает при расхождении. customer остался на JS. |
| A13 | Разные Expo SDK (53 vs 54), RN, reanimated 3 vs 4, react-navigation v6/v7, flash-list v1/v2, три версии Apollo; неиспользуемые зависимости (`sentry-expo` вместе с `@sentry/react-native`, `stream@0.0.3`, polyfill-пакеты в store, ripple/swiper в customer) | Все на SDK 54, `expo-doctor` + `depcheck`, одна версия Apollo |
| A14 ✔ | `subscriptions-transport-ws` (протокол заброшен) во всех приложениях; backoff без потолка | Переход на `graphql-ws` — вместе с бэкендом (Ariadne поддерживает `GraphQLTransportWSHandler`) |
| A15 | Админка: права проверяются только видимостью вкладок; экраны `merchant/[id]`, `menu`, `food`, `chat` открываются по deep link без `can()`; после истечения сессии `AuthProvider` остаётся в `status: "in"` | Обёртка `RequireCapability` на групповой layout; error link вызывает колбэк `onSessionExpired` |
| A16 ✔ | Админка грузит всё без пагинации, на каждое событие заказа перезапрашивает все 3 очереди; меню — `ScrollView + map` | `limit/offset` в `officeOrders`, обновление кэша событием, `SectionList/FlashList` |
| A17 ✔ | i18n: courier/customer — по 33 языка машинного перевода Enatega; ключи-фразы (`t("No phone number")`) vs нормальные namespaced (`common.noPhone`) в админке; tg машинный и с фолбэком на ru | Оставить ru/tg/en; CI-скрипт сравнения наборов ключей; ревью tg носителем |
| A18 ✔ | Даты и деньги — 4 разных механизма; время в часовом поясе устройства, а не Asia/Dushanbe | Один модуль `format` в общем пакете, бизнес-таймзона |
| A19 ✔ | Дубли между приложениями: `call-number`, регистрация push, чат (3 реализации на gifted-chat), upload | В общий пакет вместе с Apollo |
| A20 ✔ (кроме `Checkout.js` в customer: не разбит, риск без тестов; `welldone.tsx` удалён как мёртвый код) | Огромные контексты и экраны: 8 вложенных провайдеров в courier; `order-details` 878 строк, `welldone.tsx` 2333 строки (инлайн SVG), `Checkout.js` 935; логика троттлинга локации продублирована в foreground и background | Разделить контексты (значения / действия), мемоизация, общий `location-throttle`, SVG в ассеты |
| A21 ✔ | `console.*`: 281 в customer, 50 в courier; логируются целые объекты ошибок с переменными запроса | `logger` (no-op в релизе → Sentry), ESLint `no-console` |

### ⚪ Низкий

- A22. `atob` для base64url-JWT в admin/store: один нестандартный символ в claims → «просрочен» → выкидывает на каждом запросе. Использовать `jwt-decode`.
- A23. Доступность вне кита слабая (мало `accessibilityLabel/Role`), проверить 44pt у маленьких `IconButton`.
- A24. Старая система тем в customer рядом с китом — легаси-экраны могут быть не готовы к тёмной теме; в админке нет ручного переключателя.
- A25 (версии и `blockedPermissions` ✅, остальное — APP-12). `versionCode: 86` от Enatega в store; нет `blockedPermissions` в courier/store/admin; три разных конфига линта, `lint` в courier делает `prettier --write`; в админке инлайн-стили при настроенном NativeWind.
- A26 ✅. CI ставит зависимости с `--ignore-scripts` → `patch-package` не применяется, CI-бандл не равен реальной сборке.

---

## 4. Что сделано хорошо

- Машина состояний заказа (django-fsm), все переходы под `select_for_update`; `place_order` пересчитывает цены на сервере и игнорирует суммы клиента.
- Троттлинг логина per login+IP, `client_ip` не доверяет подделываемым заголовкам; версионирование токенов (`token_version`) отзывает их при смене пароля/деактивации.
- Подписки авторизуются по каналу; публикации — после commit и только с id, подписчик перечитывает свежие данные.
- `error_formatter` скрывает внутренние ошибки от клиента, но логирует; лимит batch.
- Деньги в моделях — `DecimalField`, UTC + `USE_TZ`, событие аудита на каждую смену статуса.
- Контракт GraphQL зафиксирован и проверяется в CI; дизайн-кит синхронизируется с проверкой.
- Docker: non-root, healthchecks, обязательные секреты БД; секреты не в репозитории.
- Приложения: токены в SecureStore во всех четырёх, при выходе чистится кэш Apollo и push-токен; ws `connectionParams` перечитывает токен при переподключении; Apollo в customer — эталон (таймауты, retry только для query).
- Админка компактная и типизированная, контракт описан в `docs/office.md`, события дебаунсятся, сетевая ошибка отличается от невалидного токена; единые `tj.dastras.*` id и схемы.

---

## 5. План исправлений

Каждый пункт — отдельный тикет для `ticket-worker` (один тикет — один вызов), не больше 3–4 параллельно.
Тикеты в одной фазе независимы, если не указано иначе.

### Фаза 0 — безопасность (до любого прод-трафика) — ✅ сделано (ветка `fix/phase0`)

| Тикет | Состав | Готово, когда |
|---|---|---|
| SEC-1 | B1: OTP-попытки + троттлинг `verifyOtp`, `phoneExist`, `emailExist` | Тест: 6 неверных → верный код отклонён; 429-подобная ошибка при переборе |
| SEC-2 | B2: публичный/приватный сериализатор Restaurant и Rider | Тест: анонимный `restaurant`/`rider` не видит токен, реквизиты, кошелёк, ПДн |
| SEC-3 | B3: staff в `require_restaurant` только с permission и явным id | Тест: staff без `change_restaurant` получает FORBIDDEN |
| SEC-4 | B4 + B5: fail-fast настроек на проде, защита `seed_demo` | `manage.py check --deploy` чистый; `seed_demo` при `DEBUG=False` отказывает |
| SEC-5 | B7: upload — Pillow verify, префикс `office/`, лимиты | Тест: путь `riders/...` отклоняется |
| SEC-6 | I3: rate limit GraphQL/admin в Caddy, `FORWARDED_ALLOW_IPS` на IP прокси | Проверено на демо-стеке |

### Фаза 1 — корректность денег и заказов — ✅ сделано (ветка `fix/phase1`)

| Тикет | Состав | Зависимости |
|---|---|---|
| ORD-1 | B8: вывод средств — блокировка + 3 констрейнта + миграция | — |
| ORD-2 | B9: `pick` без курьера, отмена магазином только до ASSIGNED | — |
| ORD-3 | B12: auto-assign под блокировкой; правила допуска в `staff_assign`/`rider_take` | — |
| ORD-4 | B10 + B20: fan-out одной Celery-задачей на commit; push батчами, таймауты | после ORD-3 (тот же `events.py`/`dispatch.py`) |
| ORD-5 | B11: идемпотентность `placeOrder` (+ поле в мутации клиента) | — |
| ORD-6 | B13 + B14: возвраты накопительно, `save_model` только редактируемые поля | — |
| ORD-7 | B27 (часть): тесты конкуренции — двойной accept/assign/withdraw | после ORD-1, ORD-3 |

### Фаза 2 — данные и производительность — ✅ сделано (ветка `fix/phase2`)

| Тикет | Состав |
|---|---|
| PERF-1 | B17: журнал `WalletEntry` + миграция данных из истории; кошелёк/earnings/отчёт читают журнал (один модуль earnings) |
| PERF-2 | B18: индексы + общий cap пагинации |
| PERF-3 | B19: prefetch/dataloaders в сериализаторах, тест на число запросов (`django_assert_max_num_queries`) |
| PERF-4 | B21: общий Redis для подписок, `thread_sensitive=False`, лимиты |
| PERF-5 | B15 + B23: Decimal в снапшотах, `TextChoices`, `PROTECT`, валидаторы, счётчик номеров заказа |

### Фаза 3 — архитектура (без изменения контракта) — ✅ сделано (ветка `fix/phase3`)

| Тикет | Состав |
|---|---|
| ARCH-1 ✅ | B16: `catalog/services.py` — меню и мерчант; `office.py` и `store_menu.py` используют его, дубли удалены |
| ARCH-2 ✅ | B16: `delivery/services.py` — вывод, локация, кошелёк; `rider.py`/`store.py` тонкие |
| ARCH-3 ✅ | B22: типизированный ввод/валидаторы, единая проверка координат, `@guarded` везде |
| ARCH-4 ✅ | B24 + B25: Celery retry/beat/очистка, повторный алерт; деактивация с анонимизацией |
| ARCH-5 ✅ | B26 + B28: `compat.py` для Enatega-заглушек, дедуп хелперов, JSON-логи + request-id + Sentry, глубокий `/health` |

### Фаза 0b — приложения, срочное — ✅ сделано (ветка `fix/phase0`)

| Тикет | Состав | Готово, когда |
|---|---|---|
| APP-1 | A1 + A2: удалить хост Enatega, обязательный `EXPO_PUBLIC_API_URL` в релизе, URL в `eas.json` | `grep railway.app` пусто; релизная сборка без URL падает при старте |
| APP-2 | A9 + A10: один ключ языка в courier, уведомление и user-agent Dastras, удалить демо-креды и Clarity/Amplitude | Выбор tg → сервер получает `accept-language: tg` |
| APP-3 | A3: tsconfig courier/store, `jest` без `--watchAll`; CI: `tsc`, `eslint`, `jest --ci` (заодно закрывает I1) | CI зелёный с новыми шагами |
| APP-4 | A5 + A15 + A22: ErrorBoundary + Sentry в админке, `RequireCapability`, `onSessionExpired`, `jwt-decode` | Ошибка рендера показывает экран с «Повторить» |

### Фаза 2b — приложения, архитектура (после APP-3) — ✅ сделано: APP-5…APP-7 (ветка `fix/apps-ops`), APP-8…APP-12 (ветка `fix/phase4`)

| Тикет | Состав | Зависимости |
|---|---|---|
| APP-5 ✅ | A8: удалить single-vendor, Stripe/PayPal, мёртвые экраны и зависимости | после APP-1 |
| APP-6 ✅ | A13: все приложения на SDK 54, чистка зависимостей | после APP-5 |
| APP-7 ✅ | Локальный пакет `@dastras/kit` (`file:`, без workspaces — свои lock-файлы и `npm ci` остаются), генерация `tokens.ts` (A11, I9) | после APP-6 |
| APP-8 ✅ | В пакет `@dastras/core` (создан в APP-12, пока только `logger`): Apollo-фабрика с timeout/retry/refresh (A4, A6, A7), `format` (A18), `call-number`/push/upload (A19) | после APP-7; refresh — после B6 на бэкенде |
| APP-9 ✅ | A12: graphql-codegen по схеме, типы в админке и courier/store | после APP-7 |
| APP-10 ✅ | A16 + A20: пагинация и обновление кэша в админке, разбиение контекстов courier, общий `location-throttle` (A20 — без `Checkout.js`) | после APP-8 |
| APP-11 ✅ | A14: `graphql-ws` на бэкенде и в клиентах | после APP-8 |
| APP-12 ✅ | A17 + A21: ru/tg/en, проверка ключей в CI, `logger` + `no-console` | — |

### Фаза 4 — CI и эксплуатация, параллельно с фазами 1–3 — ✅ сделано (OPS-5 — ветка `fix/phase4`)

| Тикет | Состав |
|---|---|
| OPS-1 ✅ | I6: проверка свежести контракта в CI (typecheck/lint приложений — в APP-3) |
| OPS-2 ✅ | I2: бэкапы off-site, `pipefail`, media, тест восстановления |
| OPS-3 ✅ | I4 + I5: отдельный шаг миграций, образ в registry, staging |
| OPS-4 ✅ | I7 + B27 (ruff `B,S,DJ`, coverage): pin actions, permissions, Dependabot |
| OPS-5 ✅ | I8 + I9 + I10: версии/EAS, единый SDK, кит как пакет, `.gitattributes`, чистка доков и ассетов |

### Рекомендуемый порядок

1. **Неделя 1:** SEC-1…SEC-6, APP-1…APP-4 — закрыть дыры и утечки, включить проверки приложений в CI.
2. **Неделя 2:** ORD-1…ORD-7 + OPS-2 (бэкапы) — деньги и заказы корректны под конкуренцией.
3. **Недели 3–4:** PERF-1…PERF-5, APP-5…APP-7, OPS-1/OPS-3/OPS-4.
4. **Дальше:** ARCH-1…ARCH-5, APP-8…APP-12, OPS-5 — по мере развития функций, каждый тикет без изменения GraphQL-контракта (кроме ORD-5 и APP-11, которые меняют его согласованно с приложениями).
