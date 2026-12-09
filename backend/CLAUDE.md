# backend/

Django 5.2, GraphQL (Ariadne), PostGIS, Redis, Celery. Корневой `CLAUDE.md` загружен вместе с этим файлом:
его правила здесь не повторяются. Устройство, слои, жизненный цикл заказа и деньги — `../docs/architecture/backend.md`.

## Команды (из `backend/`)

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                              # DATABASE_URL, REDIS_URL; пример — в .env.example
python manage.py migrate
python manage.py compilemessages --ignore=.venv   # нужен gettext; .mo в git не лежат
python manage.py seed_demo                        # демо-данные; `--full` — с меню и заказами
uvicorn config.asgi:application --reload --port 8000
```

Перед коммитом (то же, что job `backend` в `.github/workflows/ci.yml`):

```bash
ruff check .
lint-imports
python manage.py makemigrations --check --dry-run
python tools/extract_enatega_ops.py --check ../apps contract
python tools/validate_contract.py
pytest --cov=apps --cov-fail-under=87
```

- Контракт: после правки gql-документа в `apps/` — `python tools/extract_enatega_ops.py ../apps contract`
  (`graphql-core` есть в `requirements.txt`), затем `validate_contract.py`. Папку `contract/` руками не правь.
- Переводы: `python tools/translations.py`, затем `compilemessages`. Подробности — `../docs/development/code-style.md`.
- Тесты и их запуск: `../docs/development/testing.md`.

## Где что лежит

| Что | Где |
|---|---|
| Схема GraphQL | `apps/api/schema.graphql` |
| Резолверы | `apps/api/resolvers/` (`customer.py`, `rider.py`, `store.py`, `office.py`, `subscriptions.py`) |
| Парсеры ввода, сериализаторы | `apps/api/inputs.py`, `apps/api/serializers.py` |
| Правила и переходы заказа | `apps/orders/services.py`, `apps/orders/models.py` |
| Побочные эффекты заказа | `apps/orders/events.py`, `apps/orders/tasks.py` |
| Кошелёк курьера и заведения | `apps/delivery/wallet.py` |
| Настройки, расписание Celery | `config/settings.py` |
| Тесты | `tests/`, фикстуры — `tests/conftest.py` |

## Ловушки

- **Импорты внутри функций между `orders` и `delivery` не выноси наверх.** Иначе цикл, модули не загрузятся.
  Список мест — `../docs/architecture/backend.md`, раздел 1.
- **Ввод GraphQL — скаляры.** Input-типы объявлены как `scalar` и разбираются в `apps/api/inputs.py`: приложение
  может прислать лишний ключ или пропустить нужный. Новое поле ввода: парсер там же и тест рядом с
  `tests/test_arch3_inputs.py`.
- **Каждый резолвер, который может бросить ошибку пользователя, оборачивай в `@guarded`**
  (`apps/api/resolvers/common.py`). Иначе клиент получит `Internal server error` вместо понятного текста.
- **Списки с `limit` — только через `window()` и `paginate()`** из `apps/api/resolvers/common.py`: они ограничивают
  страницу `MAX_PAGE_SIZE` или переданным `maximum`. Свой `[:limit]` из клиента — дыра.
- **IP клиента — только `client_ip` (`apps/api/views.py`), то есть `REMOTE_ADDR`.** `X-Forwarded-For` не читай:
  его подставит любой клиент и обойдёт лимиты входа.
- **Новая модель с деньгами или правами — в auditlog:** `CoreConfig.ready` в `apps/core/apps.py`.
- **Переводы правятся в словаре `T` в `tools/translations.py`, не в `.po` руками:** следующий запуск скрипта
  перезапишет `msgstr`. Новый `msgid` скрипт не добавляет: порядок — `../docs/development/i18n.md`.
- **`ruff format` не настроен.** Не форматируй файлы целиком: дифф станет нечитаемым. Только `ruff check .`.
- **Новый импорт `apps.api` из доменного приложения не пройдёт CI (`lint-imports`); запись в белый список `.importlinter` не добавляй.**
- **Миграции в `apps/*/migrations` из `ruff` исключены**, а CI сверяет их через `makemigrations --check`.
- **Тестам нужен настоящий PostGIS.** SQLite и обычный PostgreSQL не подходят: геополя и `select_for_update`.
- **Без `REDIS_URL` Celery работает в eager-режиме** (задачи идут сразу, в процессе): так устроены тесты.
  Подробности — `../docs/architecture/backend.md`, раздел 6.

## Читай, когда трогаешь

| Что | Документ |
|---|---|
| Вход, токены, права | `docs/auth.md` (внутри `backend/`) |
| `Dockerfile`, compose, окружение, бэкапы | `docs/deploy.md` (внутри `backend/`) |
| Схема, контракт, парсер ввода | `../docs/architecture/graphql-contract.md` |
| Стиль кода и переводы | `../docs/development/code-style.md` |
