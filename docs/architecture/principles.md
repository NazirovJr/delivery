# Принципы архитектуры

Двенадцать правил, на которых держится код. Каждое: формулировка, что сломается без него,
образец в коде, способ проверки. Образец — путь и имя без номеров строк: открой его и повтори
подход. Карта системы — в [`overview.md`](overview.md), короткий список запретов — в
[`CLAUDE.md`](../../CLAUDE.md). Нарушения, уже живущие в коде, перечислены в исключениях:
брать их за образец нельзя.

## P1. Резолвер тонкий

**Резолвер разбирает ввод, проверяет доступ, вызывает сервис и сериализует результат. Бизнес-правил в нём нет.**

- Почему: правило в резолвере не сработает при вызове из админки, задачи или другого резолвера. Два места с одним правилом расходятся.
- Образец: `backend/apps/api/resolvers/customer.py: resolve_place_order`. Он проверяет ключ идемпотентности, лимит и телефон, а расчёт и запись отдаёт `orders/services.py: place_order`.
- Как проверить: на ревью спроси, можно ли вызвать то же действие без GraphQL. Если нет, логика не в сервисе.
- Исключения: проверка доступа и лимит запросов остаются в резолвере (`Ctx.require_*` в `api/auth.py`, `rate_limit` в `resolvers/common.py`).

## P2. Бизнес-правила живут в `services.py` своего приложения

**Правила и записи в базу — в сервисе приложения. Ожидаемая ошибка пользователя — исключение своего класса.**

- Почему: резолвер превращает в GraphQL-ошибку только известные классы. Чужое исключение станет «Internal server error» и уйдёт в Sentry.
- Образец: `backend/apps/orders/services.py` (`OrderError`) и `backend/apps/catalog/services.py` (`CatalogError`). Заворачивает их `guarded` из `api/resolvers/common.py` (ловит `CatalogError`, `OrderError`, `OtpError`, `UserError` и `ValidationError`).
- Как проверить: новый класс ошибки добавь в кортеж в `guarded`. `pytest backend/tests/test_arch_services.py`.
- Исключения: чат офиса бросает `ChatError` (`delivery/office_chat.py`), его ловят отдельно в `resolvers/office.py` и `office_chat_admin.py`. `delivery/services.py` использует `OrderError` из `orders`.

## P3. Изменение состояния — в транзакции и под блокировкой

**Функция, меняющая заказ, помечена `@transaction.atomic` и сначала берёт строку заказа через `_locked` (`select_for_update`).**

- Почему: два курьера нажали «взять» одновременно, оба прошли проверку, заказ назначен дважды.
- Образец: `backend/apps/orders/services.py: _locked`, используется в `merchant_accept`, `rider_take`, `staff_assign`, `rider_set_status`. Переход выполняет `_guard(order.accept, …)`: он превращает `TransitionNotAllowed` в `OrderError`. Поле `order_status` объявлено `FSMField(protected=True)`, прямое присваивание падает.
- Как проверить: `pytest backend/tests/test_ord_concurrency.py` (двойной accept, двойной rider_take, параллельные выводы).
- Исключения: `place_order` блокирует не заказ, а заведение (`select_for_update` на `Restaurant`), потому что заказа ещё нет.

## P4. Побочные эффекты — после коммита и без ущерба для запроса

**Push, SMS и публикация в Redis запускаются в `transaction.on_commit` и обёрнуты так, что сбой пишется в лог и не отменяет заказ.**

- Почему: сеть может упасть, а заказ уже сохранён. Исключение внутри транзакции откатило бы заказ, который клиент уже оплатил.
- Образец: `backend/apps/orders/events.py: order_changed` (регистрирует `_after_commit` с `robust=True`). Тяжёлая часть вынесена в Celery: `orders/tasks.py: fan_out_order_event`.
- Как проверить: `pytest backend/tests/test_ord_fanout.py` (мёртвый брокер, мёртвый Redis). Вопрос для ревью: есть ли в обработчике запроса вызов сети?
- Исключения: `/maps/*` ходит в Google прямо в запросе (`core/maps.py`), но это отдельный адрес, а не изменение заказа; у него таймаут `GOOGLE_MAPS_TIMEOUT`.

## P5. Повтор безопасен

**Любая операция, которую приложение или Celery может повторить, не создаёт дубль.**

- Почему: сеть в Пенджикенте нестабильна, клиент повторяет запрос; Celery повторяет задачу. Дубль — это второй заказ или двойное начисление.
- Образец: `place_order` ищет прежний заказ по `idempotency_key`, а уникальное ограничение `order_user_idempotency_key_uniq` в `orders/models.py` ловит гонку. В кошельке — `delivery/wallet.py: _entry` (`get_or_create` по виду записи и владельцу).
- Как проверить: `pytest backend/tests/test_ord_place_idempotency.py`, `pytest backend/tests/test_arch_jobs.py` (напоминания не уходят дважды).
- Исключения: нет.

## P6. Деньги — в журнал, в той же транзакции

**Начисление пишется в журнал `WalletEntry` в той же транзакции, что и переход состояния. Баланс — сумма журнала.**

- Почему: если запись о деньгах отстаёт от статуса, у курьера доставленный заказ не оплачен, или оплачен дважды.
- Образец: `orders/services.py: _deliver` вызывает `delivery/wallet.py: record_delivery` до `order.save()`. Остальные события — `record_refund`, `record_payout`, `record_handin`.
- Как проверить: `pytest backend/tests/test_perf_wallet.py`, `backend/tests/test_arch_services.py`. Вопрос для ревью: меняется ли баланс где-то, кроме `record_*`?
- Исключения: нет. Ставка курьера фиксируется в момент доставки, смена настройки прошлое не пересчитывает.

## P7. Контракт GraphQL — граница, клиенту не доверяем

**Имена и формы GraphQL заморожены и меняются только добавлением. Сервер сам считает цены и проверяет все значения от клиента.**

- Почему: установленные приложения нельзя обновить принудительно. Переименование ломает их, а доверие суммам клиента позволяет заказать за ноль.
- Образец: `backend/tests/test_contract_smoke.py` прогоняет все операции приложений против схемы. `place_order` берёт цены из каталога (`price_lines`), игнорируя клиентские суммы. Ввод разбирается в `api/inputs.py`.
- Как проверить: из `backend/` — `python tools/extract_enatega_ops.py --check ../apps contract`, `python tools/validate_contract.py`, `pytest`.
- Исключения: нет.

## P8. Доменные приложения не импортируют `apps.api`

**`accounts`, `core`, `catalog`, `orders`, `delivery`, `support` не импортируют `apps.api`. Зависимость идёт в одну сторону: `api` знает домен, домен не знает `api`.**

- Почему: иначе домен нельзя использовать и тестировать без GraphQL, а циклы импорта ломают запуск.
- Образец: `backend/apps/catalog/services.py` и `backend/apps/support/` не импортируют `apps.api`.
- Как проверить: из `backend/` — `grep -rn "apps.api" apps/accounts apps/core apps/catalog apps/orders apps/delivery apps/support --include=*.py`. Результат должен совпасть с исключениями ниже.
- Исключения (известный долг, новых не добавлять; не копируй эти файлы как образец):

| Файл | Что импортирует |
|---|---|
| `backend/apps/orders/events.py` | `apps.api.pubsub` |
| `backend/apps/delivery/services.py` | `apps.api.pubsub` |
| `backend/apps/delivery/office_chat.py` | `apps.api.pubsub` |
| `backend/apps/core/maps.py` | `apps.api.views.client_ip` |
| `backend/apps/accounts/signals.py` | `apps.api.auth.drop_session_state` (внутри функции) |

## P9. В событии только id, данные читает подписчик

**Сообщение pub/sub несёт id и `origin`. Данные подписчик читает из базы сам, для своего зрителя.**

- Почему: сообщение со снимком заказа устареет, пока лежит в очереди, и может раскрыть чужие поля. Перечитывание даёт свежие данные и применяет права зрителя.
- Образец: `orders/events.py: _publish_realtime` публикует `{"order", "origin"}` в каналы `ch_*` из `api/pubsub.py`. Читает `api/resolvers/subscriptions.py: order_resolve` через `_load_order`, права проверяет `_can_see_order`.
- Как проверить: `pytest backend/tests/test_perf_subscriptions.py`, `backend/tests/test_ws_transport.py`.
- Исключения: нет. Чат и координаты курьера (`ch_chat`, `ch_rider_location`) устроены так же.

## P10. Конфигурация из окружения, небезопасное значение роняет старт

**Секреты и адреса приходят из переменных окружения. Слабое значение вне `DEBUG` не даёт приложению запуститься.**

- Почему: секрет по умолчанию в проде — это подписанный чужими руками токен.
- Образец: `backend/config/settings.py: _require_secret` (минимум 32 символа, префиксы `change-me`, `dev-insecure` отвергаются). Так же отвергаются `JWT_SECRET`, равный `DJANGO_SECRET_KEY`, и встроенный в процесс Celery без явного разрешения.
- Как проверить: `pytest backend/tests/test_sec_settings.py`. Новая переменная — правка `settings.py` и `.env.example` в одном PR.
- Исключения: `DEBUG` разрешает значения для разработки; `demo.sh` включает демо-режим явно.

## P11. Доступ проверяет резолвер, приватное отдаётся через `_gated`

**Роль проверяется в начале резолвера методами `Ctx.require_*`. Приватное поле сериализатора считается только для тех, кому разрешено.**

- Почему: GraphQL отдаёт любое запрошенное поле. Без проверки клиент прочтёт телефон курьера или ключи заведения.
- Образец: `backend/apps/api/auth.py` (`require_user`, `require_rider`, `require_office`, `require_restaurant`) и `backend/apps/api/serializers.py: _gated`.
- Как проверить: `pytest backend/tests/test_sec_private_fields.py`, `backend/tests/test_sec_staff_scope.py`.
- Исключения: публичные запросы каталога (меню, список заведений) идут без входа и отдают только публичные поля.

## P12. Общий код приложений — в пакете, сгенерированное сверяется в CI

**Логика, общая для приложений, живёт в `@dastras/core`, общий UI — в `@dastras/kit`. Сгенерированные файлы не правятся руками, CI сверяет их с источником.**

- Почему: копия между четырьмя приложениями расходится за месяц. Правка сгенерированного файла теряется при следующей генерации.
- Образец: `packages/core/apollo/client.ts` (один клиент на все приложения), `design/kit/tokens.ts` (из `design/tokens.json`). CI проверяет контракт (`extract_enatega_ops.py --check`), типы (`tools/codegen`), токены (`node design/gen-tokens.mjs --check`), переводы (`node scripts/check-i18n.mjs`) — задачи `backend`, `apps`, `i18n` в `.github/workflows/ci.yml`.
- Как проверить: команды из `CLAUDE.md`, раздел «Проверки перед коммитом». Вопрос для ревью: нет ли функции, скопированной из другого приложения?
- Исключения: цвета в `tailwind.config.js` приложений и `apps/customer/src/utils/themeColors.js` скопированы руками (известный долг, новый цвет бери из кита).
