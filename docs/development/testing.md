# Тесты

Бэкенд проверяет `pytest` (папка `backend/tests/`), приложения — `jest` и сборка бандла. Читай, когда
добавляешь код, который меняет статус заказа, деньги, права или запросы к базе.

## Бэкенд: как запускать

Из `backend/`. Нужен PostgreSQL с PostGIS: в `DATABASE_URL` лежит строка вида
`postgis://dastras:dastras@localhost:5432/dastras` (в CI — образ `postgis/postgis:16-3.4`). SQLite не подходит:
тесты используют геополя и `select_for_update`. Установка окружения и `.env` — в `backend/README.md`.

```bash
pytest                                               # всё
pytest tests/test_ord_concurrency.py                 # один файл
pytest -k double_accept                              # по имени
pytest --cov=apps --cov-report=term-missing:skip-covered --cov-fail-under=87   # как в CI
```

- **Порог покрытия — 87 %** (`--cov-fail-under=87` в job `backend` файла `.github/workflows/ci.yml`).
  Падает ниже порога — CI красный. Новый код приходит с тестами, иначе порог не удержать.
- **Конфиг** — `backend/pytest.ini`: `DJANGO_SETTINGS_MODULE = config.settings`, файлы `test_*.py`.
- **Перед тестами CI гоняет** `ruff check .`, `makemigrations --check --dry-run`, `compilemessages`,
  проверку контракта. Полный список — `backend/CLAUDE.md`.

## Бэкенд: устройство тестов

**Фабрик нет.** Данные создаёт `tests/conftest.py` через фикстуры, остальное тест создаёт сам через ORM или
сервис. Не добавляй `factory_boy` и подобное: возьми фикстуру или напиши локальную функцию в файле теста.

| Фикстура | Что даёт |
|---|---|
| `_settings` (autouse) | Без Redis, SMS и push на консоль, Celery в eager-режиме, тестовый `JWT_SECRET`, чистый кэш |
| `api` | Клиент `Api`: `api(query, variables, token=None, expect_errors=False, ip=None)` |
| `zone`, `config` | Зона Панджикента (`PANJAKENT` — `(lng, lat)`), настройки платформы с фиксированной доставкой |
| `store_user`, `restaurant`, `menu` | Владелец, заведение с меню в одной позиции с добавкой, словарь `food`/`variation`/`addon`/`option` |
| `rider`, `customer` | Курьер на линии в зоне, клиент с подтверждённым телефоном |
| `token_for(user, **extra)` | Функция (не фикстура): токен доступа; для сотрудников добавляет claim офиса |

- **Клиент `Api`** ходит в `/graphql` через тестовый `Client` Django. Без `expect_errors=True` падает, если
  в ответе есть `errors`, и возвращает `data`; с ним возвращает весь ответ. Параметр `ip` подставляет
  `REMOTE_ADDR`: так тестируют лимиты входа.
- **Помощники для заказов** лежат в `tests/test_office.py`: `place`, `accepted`, `make_rider`, `set_mode`;
  тесты других файлов импортируют их (`from .test_office import place, accepted`). Нужен новый — добавь туда же
  или в локальный файл, а не копируй.
- **Сервис или GraphQL.** Правило и переходы проверяй вызовом сервиса (`services.merchant_accept(...)`):
  быстро и точно. Права и форму ответа — через `api` с токеном нужной роли.
- **Реальные потоки** требуют `pytestmark = pytest.mark.django_db(transaction=True)`: без него блокировки
  не видны соединениям других потоков.
- **Названия тестов — предложения**: `test_double_accept_succeeds_once`. По имени понятно, что сломалось.

## Префиксы файлов

| Префикс | Что проверяет | Примеры |
|---|---|---|
| `test_ord_` | Жизненный цикл заказа: правила заведения, назначение курьера, события, выплаты, возвраты, гонки | `test_ord_concurrency.py`, `test_ord_merchant_rules.py` |
| `test_sec_` | Безопасность: приватные поля, сессии, права сотрудников, код входа, загрузки | `test_sec_private_fields.py`, `test_sec_staff_scope.py` |
| `test_perf_` | Производительность и целостность данных: число запросов, пагинация, кошелёк, подписки, модели | `test_perf_queries.py`, `test_perf_wallet.py` |
| `test_arch…` | Сервисный слой, фоновые задачи, разбор ввода, наблюдаемость (`test_arch_jobs.py`, `test_arch3_inputs.py`) | `test_arch_services.py` |
| `test_` без префикса | Сквозные сценарии и отдельные модули: `test_order_flow.py`, `test_office.py`, `test_admin.py`, `test_contract_smoke.py` | |

Новый файл бери по теме: заказ — `test_ord_`, защита — `test_sec_`, запросы и деньги в журнале — `test_perf_`.
Не создавай новый префикс.

## Что обязано иметь тест

| Что меняешь | Что проверить | Образец |
|---|---|---|
| Переход статуса заказа | Допустимый переход проходит; недопустимый даёт `OrderError`, а статус не меняется | `tests/test_ord_merchant_rules.py`: `test_delivery_without_courier_cannot_be_picked_up`; прямое присваивание — `tests/test_perf_models.py`: `test_order_status_cannot_be_assigned_directly` |
| Деньги | Точные `Decimal`, запись в журнал один раз, прошлое не пересчитывается | `tests/test_perf_wallet.py`: `test_share_is_frozen_at_delivery`, `test_delivery_writes_entries_once` |
| Права | Чужая роль и аноним получают отказ или `None` в закрытых полях; владелец и офис читают | `tests/test_sec_private_fields.py`: `test_customer_and_foreign_store_cannot_read_restaurant_secrets` |
| Конкуренция | Два потока одновременно: выигрывает один, у второго `OrderError`, в базе одна запись | `tests/test_ord_concurrency.py`: `race`, `test_double_accept_succeeds_once` |
| Число запросов | Запросов не больше, чем при малых данных, сколько бы строк ни было | `tests/test_perf_queries.py`: `assert_flat`, `test_menu_query_count_is_flat` |

- **Переход статуса:** проверяй и состояние заказа после отказа, и событие `OrderEvent`: ошибка не должна
  оставить половину изменений.
- **Деньги:** сравнивай с `Decimal("…")`, не с `float`. Журнал `WalletEntry` дописывается, поэтому проверяй число
  строк после повтора события.
- **Права:** проверяй каждую роль отдельно. Закрытые поля отдаются `None` (резолвер через `_gated`), а не ошибкой.
- **Конкуренция:** используй `race(...)` из `tests/test_ord_concurrency.py` и `wins`, `errors` оттуда же.
  Файл помечен `django_db(transaction=True)`.
- **Число запросов:** `assert_flat(grow, measure, ceiling)` растит данные и требует, чтобы счёт не изменился.
  Новый список без такого теста легко превращается в N+1.
- **Ввод GraphQL:** новый парсер в `apps/api/inputs.py` — тест рядом с `tests/test_arch3_inputs.py`:
  кривой ввод даёт читаемую ошибку, а не падение.
- **Фоновая задача:** повтор безопасен. Образец — `tests/test_arch_jobs.py`:
  `test_sweep_recovers_a_lost_merchant_sms_once`.

## Контракт

`tests/contract.py` и `tests/test_contract_smoke.py` прогоняют каждую операцию приложений. Порядок добавления
операции и тестов — в [`graphql-contract.md`](../architecture/graphql-contract.md), раздел 8. Здесь не дублируется.

## Приложения

| Приложение | Что есть |
|---|---|
| `apps/courier`, `apps/store` | `jest` (пресет `jest-expo`), файлы `*.test.ts(x)` рядом с кодом в `lib/` и `i18next.test.ts` |
| `apps/admin` | `jest`, файлы `__tests__/*.test.ts` |
| `apps/customer` | Тестов нет. Проверка — сборка бандла (`npx expo export`) |

Команды (из папки приложения):

```bash
npm test -- --ci                                         # courier, store, admin
npx expo export --platform android --output-dir .export-check   # все четыре приложения
npm run lint:console                                     # запрет console.*
```

- **Что покрывать `jest`:** чистые функции и логику без экрана: форматы, сессия, кэш, троттлинг геолокации.
  Образцы: `apps/courier/lib/utils/session.test.ts`, `apps/admin/__tests__/order-cache.test.ts`.
- **Экран и навигацию** `jest` не проверяет: их ловит `tsc --noEmit` и сборка бандла. Логику экрана выноси в
  функцию в `lib/`, чтобы её можно было тестировать.
- **Сборка бандла** ждёт `EXPO_PUBLIC_API_URL` с `https://` (в CI — `https://api.example.invalid`).
- **`apps/customer`:** правки минимальные, проверка — `npx expo export`. Типов и тестов там нет.
- **Общий код** `@dastras/core` и `@dastras/kit` проверяется через тесты приложений, которые его используют
  (`apps/admin/__tests__/core-apollo.test.ts`, `core-format.test.ts`, `core-ws.test.ts`).
