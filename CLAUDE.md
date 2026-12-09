# Dastras

Доставка еды и товаров в Пенджикенте (Таджикистан). В одном репозитории бэкенд на
Django и четыре мобильных приложения на Expo. Приложения клиента, курьера и заведения —
форк Enatega (MIT): бэкенд написан под их GraphQL-контракт и обязан его соблюдать.

## Карта

| Папка | Что внутри |
|---|---|
| `backend/` | Django 5.2, GraphQL (Ariadne), PostGIS, Redis, Celery; админка — бэк-офис |
| `backend/apps/` | `accounts`, `core`, `catalog`, `orders`, `delivery`, `support` — домен; `api` — GraphQL |
| `apps/customer/` | Клиент. JavaScript, React Navigation |
| `apps/courier/`, `apps/store/` | Курьер и заведение. TypeScript, expo-router |
| `apps/admin/` | «Dastras Офис» — мобильное приложение диспетчера, не веб-админка |
| `packages/core/` | `@dastras/core`: Apollo-клиент, сессия, форматы, push, офлайн, `logger` |
| `design/` | `tokens.json` и UI-кит `@dastras/kit` (`design/kit/`) |
| `tools/codegen/` | Генерация TypeScript-типов из схемы GraphQL |
| `scripts/` | Проверка ключей переводов |
| `docs/` | Документация, оглавление — `docs/README.md` |

В коде `restaurant` значит «заведение», `rider` — «курьер»: это имена Enatega.

## Главные правила

1. **Имена GraphQL заморожены.** `_id`, опечатки (`Bussiness`, `Availablity`), строки
   статусов (`CANCELLEDBYREST`), порядок координат `[lng, lat]` не меняются. Контракт
   меняется только добавлением. Иначе ломаются уже установленные приложения.
2. **Статус заказа меняется только функциями `backend/apps/orders/services.py`.**
   Они берут блокировку, проверяют переход, пишут событие и кошелёк. Присваивание
   `order_status` бросит ошибку (`protected=True`), а `.update()` всё это пропустит.
3. **Деньги — `Decimal`, округление через `q()`** (`orders/services.py`). `float`
   появляется только в сериализаторе (`S.money`). Суммы из приложения игнорируются:
   цены считает сервер.
4. **Push, SMS и публикация в Redis — после коммита**, через `orders/events.py` и
   Celery. В обработке запроса сетевых вызовов нет: сбой внешнего сервиса не должен
   ронять заказ.
5. **Сгенерированные файлы руками не правятся** (таблица ниже). CI сверяет их с
   источником.
6. **Изменение GraphQL — один PR:** `schema.graphql` → парсер в `api/inputs.py` →
   форма в `tools/codegen/codegen.ts` (`scalars`) → документ в приложении и типы →
   контракт. Шаги 2 и 3 нужны, если менялся ввод.
7. **Строка для пользователя сразу на трёх языках:** ru, tg, en в приложении; на
   бэкенде — исходник в `gettext`, перевод в `backend/tools/translations.py` (`docs/development/i18n.md`).
8. **Секреты только в окружении.** Новая переменная — это правка `config/settings.py`
   и `.env.example` в одном PR. Значений по умолчанию, опасных в проде, не бывает.
9. **Общая логика приложений — в `@dastras/core`, общий UI — в `@dastras/kit`.**
   Копия между приложениями запрещена. `console.*` запрещён, вместо него `logger` из core.
10. **Имена с `enatega` в ключах хранилища и нативных ресурсах не переименовываются**
    (`enatega-language`, `@enatega/rider/…`). Push-канал `new-order` и звук `beep3.mp3`
    совпадают в `packages/core/device/push.ts` и `backend/apps/accounts/push.py`.
11. **Доступ проверяет резолвер** методами `Ctx.require_user/rider/office/restaurant`
    (`api/auth.py`). Приватные поля в `api/serializers.py` отдаются через `_gated`.
12. **Миграции только добавляющие.** Откатить миграцию на сервере нельзя, только
    восстановить бэкап.

## Перед правкой прочитай

| Что трогаешь | Документ |
|---|---|
| Что угодно в первый раз | `docs/architecture/overview.md`, `docs/architecture/principles.md` |
| Схему GraphQL, резолверы, контракт | `docs/architecture/graphql-contract.md` |
| Модели, сервисы, заказы, деньги, Celery, подписки | `docs/architecture/backend.md` |
| Код приложений, `packages/core`, сессию, push | `docs/architecture/apps.md` |
| Операции офиса, `apps/admin`, распределение курьеров | `docs/office.md` |
| Вход, токены, роли, приватные поля, лимиты | `docs/architecture/security.md`, `backend/docs/auth.md` |
| Любой код: стиль, тесты, типовые правки по шагам, ветки и PR | `docs/development/code-style.md`, `testing.md`, `recipes.md`, `workflow.md` (там же) |
| `Dockerfile`, `docker-compose*.yml`, `backend/deploy/`, `.github/` | `docs/infrastructure/rules.md`, `docs/infrastructure/ci.md`, `backend/docs/deploy.md` |
| Переменные окружения, сбой на сервере | `docs/infrastructure/environments.md`, `docs/infrastructure/runbook.md` |
| `eas.json`, `app.config.js`, версии и релизы приложений | `docs/release.md` |
| Экраны, цвета, компоненты | `design/README.md` |
| Причину старого решения или исправления | `docs/architecture/decisions/`, `docs/audit.md`, `docs/plan.md` |

## Сгенерированные файлы

| Файл | Источник | Команда |
|---|---|---|
| `backend/contract/*` | gql-документы в `apps/` и `packages/core` | из `backend/`: `python tools/extract_enatega_ops.py ../apps contract` |
| `apps/{admin,courier,store}/lib/gql/graphql.ts` | `backend/apps/api/schema.graphql` | из `tools/codegen/`: `npm ci && npm run generate` |
| `design/kit/tokens.ts` | `design/tokens.json` | из корня: `node design/gen-tokens.mjs` |
| `msgstr` в `backend/locale/*/LC_MESSAGES/django.po` | `backend/tools/translations.py` | из `backend/`: `python tools/translations.py` |

## Проверки перед коммитом

Те же, что в `.github/workflows/ci.yml`. Запускай для той части, которую менял.

```bash
# backend/ (Python 3.12; тестам нужен PostgreSQL с PostGIS в DATABASE_URL)
ruff check . && lint-imports
python manage.py makemigrations --check --dry-run
python tools/extract_enatega_ops.py --check ../apps contract
python tools/validate_contract.py
pytest --cov=apps --cov-fail-under=87

# apps/<app>/ (Node 22)
npx tsc --noEmit            # кроме customer: там JavaScript
npm run lint:console
npm test -- --ci            # кроме customer: тестов нет
EXPO_PUBLIC_API_URL=https://api.example.invalid npx expo export --platform android --output-dir .export-check

# корень
node design/gen-tokens.mjs --check
node scripts/check-i18n.mjs && node scripts/check-doc-links.mjs
```

## Договорённости

- Ветки: `feat/…`, `fix/…`, `chore/…`, `docs/…`. Коммит: «Область: что изменилось и зачем», одно
  предложение на английском: `Orders: auto-assign no longer takes over an order a courier already holds`.
- Документ правится в том же PR, что и код, который его меняет.
- Комментарии и сообщения в коде — на английском; документы в `docs/` — на русском.

## Известный долг: не бери за образец

- Доменные приложения не должны импортировать `apps.api`. Сейчас это делают
  `orders/events.py`, `delivery/services.py`, `delivery/office_chat.py`, `core/maps.py`,
  `accounts/signals.py` (белый список в `backend/.importlinter`). Новых не добавлять: `lint-imports` упадёт.
- Тексты push в `orders/events.py` (кроме нового заказа заведению) зашиты по-русски мимо `gettext`.
- Цвета в `tailwind.config.js` приложений и в `customer/src/utils/themeColors.js`
  скопированы руками. Новый цвет бери из кита.
