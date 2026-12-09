# Рецепты типовых правок

Пошаговые порядки для частых изменений. Правила, на которых они держатся, описаны в других документах и здесь не
повторяются: [корневой `CLAUDE.md`](../../CLAUDE.md), [`backend/CLAUDE.md`](../../backend/CLAUDE.md),
[контракт GraphQL](../architecture/graphql-contract.md), [бэкенд](../architecture/backend.md),
[приложения](../architecture/apps.md). Ветки, коммит и готовность — [`workflow.md`](workflow.md), тесты — [`testing.md`](testing.md).
Команды бэкенда запускаются из `backend/`, команды приложений — из папки приложения.

## 1. Поле в типе GraphQL (вывод)

Порядок и что ловит CI — [graphql-contract.md, 5.1](../architecture/graphql-contract.md).

1. `backend/apps/api/schema.graphql` → поле в нужный `type`, nullable.
2. `backend/apps/api/serializers.py` → ключ в словаре сериализатора этого типа; приватное поле — через `_gated`.
3. Gql-документ приложения, которое читает поле → добавь поле в выборку.
4. Из `tools/codegen/`: `npm run generate`. Из `backend/`: `python tools/extract_enatega_ops.py ../apps contract`.
5. Тест в `backend/tests/`, который читает поле через `api(...)` (фикстура из `tests/conftest.py`).

Проверка: `python tools/validate_contract.py && pytest tests/test_contract_smoke.py tests/test_order_flow.py`.

Образец: поле `instructions` типа `Order` — `schema.graphql`, ключ `"instructions"` в функции `order` (`serializers.py`),
проверка в `test_full_order_flow` (`tests/test_order_flow.py`).
Не делай: не переименовывай и не меняй тип существующего поля; не правь `contract/*` и `lib/gql/graphql.ts` руками.

## 2. Мутация с сервисом и тестом

Порядок для операции и для формы ввода — [graphql-contract.md, 5.2 и 5.3](../architecture/graphql-contract.md).

1. `schema.graphql` → мутация в `type Mutation` (наша — в блок «Dastras additions» или `extend type`).
   Новый ввод — `scalar XxxInput`.
2. Правило — функция сервиса (для заказов `apps/orders/services.py`): `@transaction.atomic`, блокировка, проверка,
   ошибка `OrderError` с текстом через `_()`. Резолвер логики не содержит.
3. Резолвер в `apps/api/resolvers/<роль>.py`: `@mutation.field("имя")`, затем `@guarded`; первой строкой проверка
   доступа (`ctx(info).require_user()` и т. п.); результат — `S.<тип>(...)`.
4. Ввод-скаляр: парсер в `apps/api/inputs.py` и запись в `PARSERS`; форма в `scalars` файла
   `tools/codegen/codegen.ts` в точности как у парсера (CI это не проверяет). Резолвер читает очищенный словарь.
5. Gql-документ в приложении (папки — [`apps/CLAUDE.md`](../../apps/CLAUDE.md), «GraphQL-документы»);
   `npm run generate` в `tools/codegen/`, затем `python tools/extract_enatega_ops.py ../apps contract`.
6. Тесты: сервис напрямую, операция через `api(...)`, парсер — рядом с `tests/test_arch3_inputs.py`.

Проверка: `python tools/validate_contract.py && pytest tests/test_ord_merchant_rules.py tests/test_arch3_inputs.py tests/test_order_flow.py`.

Образец без ввода: `acceptOrder` — `resolve_accept` (`apps/api/resolvers/store.py`) → `merchant_accept`
(`orders/services.py`); тесты `test_full_order_flow` (`tests/test_order_flow.py`) и
`test_pickup_order_still_completes` (`tests/test_ord_merchant_rules.py`).
Образец с вводом: `reviewOrder` — `ReviewInput` в `schema.graphql`, `review_input` в `inputs.py`, `ReviewInput` в `scalars`
(`codegen.ts`), `resolve_review` (`resolvers/customer.py`), документ `reviewOrder` в
`apps/courier/lib/apollo/mutations/order.mutation.ts`, тест парсера — `test_parser_rejects` (`tests/test_arch3_inputs.py`).
Не делай: не доверяй суммам и ценам из ввода; не оставляй резолвер без `@guarded` и без `require_*`.

## 3. Модель и миграция

1. Класс в `apps/<приложение>/models.py`, подписи — через `gettext_lazy`. Модель с деньгами или правами — в цикл
   `auditlog.register` в `CoreConfig.ready` (`apps/core/apps.py`).
2. Из `backend/`: `python manage.py makemigrations <приложение> -n <имя>`. Миграция только добавляющая: новая таблица,
   новое поле с `null=True` или `default`, индекс. Удаление и переименование — не в этом PR.
3. Перенос данных — отдельная миграция `RunPython`, повторяемая и с обратной функцией.
4. Админка — `apps/<приложение>/admin.py`; действие проверяет право ([security.md](../architecture/security.md)).
5. Тест на новое ограничение или индекс.

Проверка: `python manage.py makemigrations --check --dry-run && pytest tests/test_perf_pagination.py`.

Образец: модель `WalletEntry` (`apps/delivery/models.py`) и миграция `apps/delivery/migrations/0004_wallet_entry.py`;
поля у существующей модели — `apps/orders/migrations/0008_order_reminder_state.py`; тест миграции —
`test_migration_adds_the_indexes` (`tests/test_perf_pagination.py`).
Не делай: не правь применённую миграцию; не добавляй `NOT NULL` без `default` в существующую таблицу.

## 4. Побочный эффект смены статуса заказа

Статус меняют только функции `apps/orders/services.py`; они вызывают `events.order_changed` ([backend.md](../architecture/backend.md)).

1. Эффект, нужный при каждой смене (push, SMS, публикация), — в `_fan_out` (`apps/orders/events.py`) с условием по
   `origin` или `order.order_status`. Это тело задачи `fan_out_order_event`: работает после коммита.
2. Эффект с задержкой — задача в `apps/orders/tasks.py` и функция `schedule_...` рядом, вызываемая из `_fan_out`;
   восстановление после потери Redis — в `sweep_reminders_task`.
3. Запись в БД вместе со сменой статуса (кошелёк, журнал) — в самой функции сервиса, в её транзакции.
4. Новый переход — метод в `Order` (`apps/orders/models.py`, `@transition`) и функция сервиса по образцу
   `merchant_accept`: `_locked`, `_guard`, `save`, `events.order_changed`.

Проверка: `pytest tests/test_ord_fanout.py tests/test_arch_jobs.py tests/test_ord_concurrency.py`.

Образец: SMS заведению, если оно не отреагировало, — ветка `origin == "new"` в `_fan_out`, `schedule_merchant_sms_fallback`
и `merchant_sms_fallback_task` (`orders/tasks.py`); тесты `test_sweep_recovers_a_lost_merchant_sms_once`
(`tests/test_arch_jobs.py`) и `test_new_order_pushes_use_the_loud_channel` (`tests/test_ord_fanout.py`).
Не делай: не зови `send_push`, SMS и `pubsub.publish` из сервиса или резолвера внутри транзакции; не присваивай
`order_status` и не меняй статус через `.update()`.

## 5. Задача Celery

1. Функция с `@shared_task` в `tasks.py` приложения (параметры повторов — `RETRY` в `apps/orders/tasks.py`, в
   `apps/accounts/tasks.py` они в самом декораторе). Модели импортируй внутри функции. Задача идемпотентна: повтор
   не шлёт второй раз (заявка на работу — `update` по условию, как в `merchant_sms_fallback_task`).
2. Вызов из кода — `.delay(...)` или `.apply_async(..., countdown=...)`, после коммита (`transaction.on_commit`).
   В аргументы — `pk`, не объекты ORM.
3. Периодическая: запись в `CELERY_BEAT_SCHEDULE` (`config/settings.py`):
   `{"task": "apps.<app>.tasks.<имя>", "schedule": секунды или crontab(...)}`. Модули находятся сами
   (`autodiscover_tasks` в `config/celery.py`).
4. Тест: вызови функцию напрямую (без `REDIS_URL` Celery работает inline). Новую периодическую задачу добавь в
   ожидаемое множество в `test_tasks_retry_and_celery_is_acks_late_with_limits`: тест сверяет весь `CELERY_BEAT_SCHEDULE`.

Проверка: `pytest tests/test_arch_jobs.py tests/test_ops_monitor.py`.

Образец: периодическая — `cleanup_task` (`apps/accounts/tasks.py`, запись `cleanup-old-rows`, тест
`test_cleanup_drops_old_codes_and_notifications`); разовая с повторами — `merchant_sms_fallback_task`.
Не делай: не пиши задачу без повтора при сбое внешнего сервиса; не вызывай сетевой код в обработке запроса.

## 6. Push

1. Бэкенд: `send_push`, `send_pushes` или `notify_user` из `apps/accounts/push.py`. Вызывай из `_fan_out` или из
   `transaction.on_commit`: сеть только после коммита (правило 4 корневого `CLAUDE.md`).
2. В `data` — `type` и идентификатор (`orderId`); громкий звук нового заказа — пятый элемент кортежа, `NEW_ORDER`.
3. Заголовок — `_()` под `override("ru")`, как в `_push_restaurant_new_order`; русский текст без `gettext` — известный
   долг, новых не добавляй.
4. Приложение: обработчик по `data.type` в контексте приложения или в `packages/core/device/`; канал и звук общие
   (`NEW_ORDER_CHANNEL`, `NEW_ORDER_SOUND` в `packages/core/device/push.ts`).
5. Тест: `push.console_outbox` (`PUSH_BACKEND=console`) содержит сообщение с нужным `type`.

Проверка: `pytest tests/test_ord_fanout.py tests/test_ord_dispatch.py`.

Образец: `_push_restaurant_new_order` (`orders/events.py`) и `test_new_order_pushes_use_the_loud_channel`
(`tests/test_ord_fanout.py`).
Не делай: не меняй канал `new-order` или звук `beep3.mp3` только с одной стороны; не вызывай `send_push` в запросе вне `on_commit`.

## 7. Переменная окружения

Правило — I12 в [`rules.md`](../infrastructure/rules.md); таблицы — [`environments.md`](../infrastructure/environments.md).

1. `backend/config/settings.py` → `env(...)`, `env.int(...)` или `env.bool(...)` с безопасным для прода значением по
   умолчанию; секрет — через `_require_secret`, без значения по умолчанию.
2. `backend/.env.example` → строка с пояснением (compose читает `.env` целиком: `env_file` в `docker-compose.yml`).
3. `docs/infrastructure/environments.md` → строка в нужной таблице: имя, где читается, обязательна ли, значение по
   умолчанию, чем различается по окружениям.
4. Если от значения зависит безопасность — тест по образцу `tests/test_sec_settings.py`.

Проверка: `pytest tests/test_sec_settings.py`.

Образец: `HEARTBEAT_PING_URL` — `settings.py`, `.env.example`, строка в `environments.md`.
Не делай: не читай `os.environ` вне `settings.py`; не задавай по умолчанию значение, опасное в проде.

## 8. Строка перевода

Порядок целиком — [`i18n.md`](i18n.md): бэкенд — раздел 2, приложения — раздел 4.

- Бэкенд: `_("English source")`, запись в словарь `T` в `backend/tools/translations.py`, затем из `backend/`
  `python tools/translations.py` и `python manage.py compilemessages --ignore=.venv`. Скрипт заполняет только
  уже существующие записи `.po`: как в него попадает новый `msgid` — `i18n.md`, раздел 2, шаг 3.
- Приложения: ключ сразу в `ru`, `tg`, `en` того же приложения, затем `t(...)` на экране;
  `node scripts/check-i18n.mjs` из корня. Новый таджикский текст — в `docs/i18n-review.md`.

Образец: бэкенд — `"Order not found"` в `T` и `_("Order not found")` в `orders/services.py`; приложение — ключи
`riders.*` в `apps/admin/languages/{ru,tg,en}.ts`, вызовы в `apps/admin/app/(app)/(tabs)/couriers.tsx`.
Не делай: не правь `django.po` руками; не добавляй ключ только в `ru`.

## 9. Экран в courier, store или admin

Маршруты — папка `app/` (expo-router); алиас `@/*` ведёт в корень приложения.

1. Файл маршрута: courier — `app/(tabs)/…` или папка маршрута; store — `app/(protected)/…`; admin — `app/(app)/…`
   (вкладка — `app/(app)/(tabs)/<имя>.tsx`). Экспорт по умолчанию — компонент; доступ по роли — `withCapability(...)`.
2. Вкладка admin: запись в `TABS` файла `app/(app)/(tabs)/_layout.tsx` и ключ `nav.<имя>` в трёх файлах переводов.
3. Данные: gql-документ в папке приложения ([`apps/CLAUDE.md`](../../apps/CLAUDE.md), «GraphQL-документы»): admin —
   `lib/apollo/documents.ts`; courier и store — `lib/apollo/queries/` или `mutations/`. Затем `npm run generate` в
   `tools/codegen/` и `python tools/extract_enatega_ops.py ../apps contract` в `backend/`. Типы — из `lib/gql/graphql.ts`.
4. Хук запроса — в `lib/hooks/` (admin: `useOffice.ts`); экран только отображает.
5. Вёрстка — из `lib/ui/dastras` (`AppBar`, `Card`, `DText`, `space`, `useDastras`), цвета — токены, без hex.
6. Строки — рецепт 8. Журнал — `logger`, не `console.*`.

Проверка:

```bash
npx tsc --noEmit && npm run lint:console && npm test -- --ci
EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check
node scripts/check-i18n.mjs   # из корня
```

Образец: вкладка «Курьеры» admin — `apps/admin/app/(app)/(tabs)/couriers.tsx`, документ `OFFICE_RIDERS`
(`lib/apollo/documents.ts`), хук `useRiders` (`lib/hooks/useOffice.ts`), запись `couriers` в `TABS`.
Не делай: не копируй компонент между приложениями (общее — в `@dastras/kit` и `@dastras/core`); не собирай
gql-документ через `${...}`: экстрактор его пропустит.

## 10. Токен дизайна

Правила кита и перенос в приложения — [`design/CLAUDE.md`](../../design/CLAUDE.md).

1. `design/tokens.json` → новый элемент в `color.tokens` (значения `light` и `dark`, `usage`) или в соседнюю группу
   (`spacing`, `radius`, `opacity`).
2. Из корня: `node design/gen-tokens.mjs`; закоммить `design/kit/tokens.ts`.
3. Новый цвет вручную скопируй в `tailwind.config.js` приложений с NativeWind и в `apps/customer/src/utils/themeColors.js`.
4. В коде — `useDastras().c.<имяВCamelCase>`.

Проверка: `node design/gen-tokens.mjs --check`, затем `npx tsc --noEmit` в courier, store, admin.

Образец: токен `surface-sunken` в `design/tokens.json` и ключ `surfaceSunken` в `design/kit/tokens.ts`.
Не делай: не правь `design/kit/tokens.ts` руками; не вноси отличия платформы в `tokens.json` (они — в `rnOverrides` в `design/gen-tokens.mjs`).
