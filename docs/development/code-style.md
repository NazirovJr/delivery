# Стиль кода

Правила, которые линтер не ловит или ловит не полностью. Линтер Python: `ruff check .` из `backend/`
(конфиг — `backend/ruff.toml`); проверки приложений — в `apps/CLAUDE.md`.

## Общее

- **Комментарий отвечает на «зачем», а не «что».** Если смысл виден из имён, комментария нет.
  Образец: `client_ip` в `backend/apps/api/views.py` объясняет, почему нельзя читать `X-Forwarded-For`.
- **Комментарий короткий: одна строка.** Не растягивай на абзац то, что помещается в строку.
- **Комментарии, сообщения об ошибках и логи в коде — на английском.** Документы в `docs/` — на русском.
- **Не оставляй закомментированный код.** История живёт в git.
- **Расширяй существующую функцию, а не пиши рядом новую.** Новую выделяй, когда старая уже велика или
  в неё трудно добавить: так в коде не появляются копии логики.
- **Имена `restaurant` («заведение») и `rider` («курьер») заморожены** (корневой `CLAUDE.md`, правило 1).
  Новый код использует те же слова, синонимы не вводи.
- **Строка для пользователя сразу на трёх языках** (корневой `CLAUDE.md`, правило 7). Порядок для бэкенда —
  в разделе «Python».

## Python

### Форматирование и линтер

- **Длина строки — 120** (`line-length` в `ruff.toml`). Правило `E501` отключено, чтобы длинные строки не
  ломали тесты и таблицы данных; в обычном коде держись 120.
- **Набор правил** (`select` в `ruff.toml`): `E`, `F`, `W` (pycodestyle и pyflakes), `I` (порядок импортов),
  `B` (flake8-bugbear), `S` (flake8-bandit, безопасность), `DJ` (flake8-django).
- **Исключения:** в `tests/**` разрешены `assert` (`S101`) и тестовые пароли (`S105`, `S106`);
  `apps/core/management/commands/seed_demo.py` — демо-пароли (`S106`); `apps/*/migrations` не проверяются.
- **`ruff format` не настроен.** Не запускай его на файлах целиком: дифф станет нечитаемым. Правь только
  строки, которые меняешь.
- **`# noqa` — с кодом правила и пояснением.** Образец: импорт `haversine_km` в `backend/apps/orders/services.py`.
- **Порядок импортов задаёт правило `I`:** стандартная библиотека, сторонние, `apps.*`, относительные.
  Исключение — импорт внутри функции там, где иначе цикл `orders` ↔ `delivery`. Его не выноси наверх
  (`docs/architecture/backend.md`, раздел 1).

### Именование

- Функции, переменные, модули — `snake_case`; классы — `CamelCase`; константы — `UPPER_SNAKE`.
- Служебное внутри модуля начинай с `_`: `_locked`, `_guard`, `_entry`.
- Ошибка пользователя — класс `<Область>Error` от `Exception`: `OrderError`, `CatalogError`, `OtpError`.
  Новый класс добавь в кортеж `except` в `guarded` (`backend/apps/api/resolvers/common.py`), иначе клиент
  получит внутреннюю ошибку вместо понятного текста.
- Функции сервиса, меняющие заказ, называй по роли и действию: `merchant_accept`, `rider_take`, `staff_cancel`
  (`backend/apps/orders/services.py`).
- Тесты: файл `test_<область>_<тема>.py`, функция `test_<что_происходит>` предложением, например
  `test_double_accept_succeeds_once`. Префиксы файлов — в [`testing.md`](testing.md).

### Строки для пользователя

- **Исходник на английском, через `gettext`.** В сервисах и резолверах:
  `from django.utils.translation import gettext as _`, затем `raise OrderError(_("The cart is empty"))`.
  В моделях и админке, где строка вычисляется при импорте, — `gettext_lazy`.
- **Не собирай фразу `f`-строкой внутри `_()`.** Подстановки делай после вызова `_()`: иначе строка не найдётся
  в словаре.
- **Перевод живёт в словаре `T` в `backend/tools/translations.py`:** ключ — английская строка, значение —
  кортеж (русский, таджикский). Команда `python tools/translations.py` (из `backend/`) подставляет из него
  `msgstr` в уже существующие записи `backend/locale/*/LC_MESSAGES/django.po`; новый `msgid` она не добавляет,
  порядок — в [`i18n.md`](i18n.md). Переводы в `.po` руками не правь, скрипт перезапишет. Затем
  `python manage.py compilemessages --ignore=.venv`: файлы `.mo` в git не лежат.
- **Язык запроса — `tg` или `ru`** (`language_from` в `backend/apps/api/views.py`): сервер читает заголовок
  `X-App-Language`, затем `Accept-Language`; приложения шлют второй. Английского перевода на сервере нет.
- **Известный долг:** тексты push в `backend/apps/orders/events.py` зашиты по-русски. Не копируй этот приём.

### Деньги

- **Суммы — `Decimal`, не `float`.** Из числа или строки: `Decimal(str(v))`, а не `Decimal(0.1)`.
- **Округляй только `q()`** из `backend/apps/orders/services.py` (до 0.01, `ROUND_HALF_UP`). В
  `backend/apps/delivery/wallet.py` округляет `quantize(TWO)` с константой `TWO` из `backend/apps/core/utils.py`.
  Встроенный `round()` не используй: он округляет к чётному и разойдётся с кошельком на копейку.
- **`float` появляется только в `S.money`** (`backend/apps/api/serializers.py`): приложения ждут число.
- **Суммы из приложения игнорируй:** цену считает сервер (`price_lines`, `place_order` в `orders/services.py`).

### Образцы

| Что | Где |
|---|---|
| Функция статуса заказа: `@transaction.atomic` → `_locked` → проверки → `_guard` → `save` → событие | `backend/apps/orders/services.py`: `merchant_accept` |
| Ошибка пользователя с переводом | `backend/apps/orders/services.py`: `OrderError`, `_locked` |
| Идемпотентная запись журнала | `backend/apps/delivery/wallet.py`: `_entry`, `record_delivery` |
| Тонкий резолвер: роль, сервис, `@guarded` | `backend/apps/api/resolvers/store.py`: `resolve_accept` |
| Потолок страницы клиента | `backend/apps/api/resolvers/common.py`: `window`, `paginate` |
| Побочные эффекты после коммита | `backend/apps/orders/events.py`: `order_changed` |
| Короткий комментарий «зачем» | `backend/apps/api/views.py`: `client_ip` |

## TypeScript (courier, store, admin, core, kit)

- **`strict` включён** в `tsconfig.json` courier, store, admin. Проверка: `npx tsc --noEmit` в приложении.
  Core и кит собираются внутри приложений, отдельного `tsconfig` у них нет.
- **Без `any` в новом коде.** Для неизвестного значения бери `unknown` и сужай тип; ошибку описывай через
  `describeError` из `@dastras/core`. Почему: типы GraphQL и кита ловят ошибки только пока цепочка не разорвана `any`.
- **Типы операций берутся из `lib/gql/graphql.ts`** (сгенерирован, руками не правится) и связываются с документом
  через `TypedDocumentNode`. Образец: `OFFICE_ORDERS` в `apps/admin/lib/apollo/documents.ts`. Тип данных не пиши руками.
- **`Strict<T>` из `lib/gql/strict.ts`** оборачивает тип ответа там, где резолвер не отдаёт `null` в списках и
  объектах без `_id`: `TypedDocumentNode<Strict<G.OfficeOrdersQuery>, G.OfficeOrdersQueryVariables>`.
  Для извлечения элемента: `Strict<OfficeRidersQuery>["officeRiders"][number]` (`apps/admin/lib/hooks/useOffice.ts`).
- **Цвета, отступы, шрифты — из токенов.** В admin: `useDastras().c`, `space`, `radius`, `type` из
  `@/lib/ui/dastras` в `StyleSheet` или `style` (образец: `Screen` в `apps/admin/lib/ui/common.tsx`).
  В courier и store стили задаёт NativeWind (`className`, цвета из `tailwind.config.js`); цвет бери из
  существующих классов или токенов, не пиши новый hex. Новый цвет — токен в `design/tokens.json`.
- **Без новых inline-hex.** Литерал `#RRGGBB` в `style` или `className` не добавляй. Старые вхождения не копируй:
  например, `Colors` в `apps/courier/lib/utils/constants/colors.ts`.
- **Имена файлов и компонентов — как рядом.** Компонент — `PascalCase` функция с именованным экспортом
  (`Screen`, `ErrorState` в `apps/admin/lib/ui/common.tsx`). Хук — `useCamelCase` (`useOffice` в
  `apps/admin/lib/hooks/useOffice.ts`). Утилиты — `kebab-case.ts` (`apps/admin/lib/utils/call-number.ts`,
  `apps/courier/lib/services/location-queue.ts`). Контекст в courier и store — `<имя>.context.tsx`
  (`apps/courier/lib/context/global/location.context.tsx`). Экран — файл в `app/` по правилам expo-router
  (`apps/admin/app/(app)/(tabs)/orders.tsx`, динамический — `[id].tsx`).
- **Общее — в core и kit.** Деньги, даты и логирование — из `@dastras/core` (`formatMoney`, `fmtDateTime`, `logger`);
  общий UI — из `@dastras/kit` через `@/lib/ui/dastras`. `console.*` запрещён.
- **Строки в UI — через `t(...)`** и сразу в трёх языках; комментарии и сообщения в коде — на английском.
- **Форматирование:** `prettier` в courier и store (`npm run format`); в admin строй код по соседним файлам:
  двойные кавычки, точки с запятой.

## JavaScript (customer)

- **Стиль существующего файла.** Приложение на JavaScript, ни типов, ни тестов. Ориентир — `standard` без точек с
  запятой, одинарные кавычки, пробел после имени функции не ставится (`.eslintrc.json`,
  `apps/customer/.prettierrc.js`, `printWidth: 800`). В некоторых файлах стиль иной (например, `App.js` местами с `;`):
  придерживайся стиля файла, который правишь.
- **Без массового переформатирования.** `npm run format` и `npm run lint:fix` затрагивают весь проект: не запускай,
  дифф должен содержать только твою правку.
- **Новый код — в той же структуре:** экран `src/screens/<Имя>/<Имя>.js` со `styles.js` рядом, компонент в
  `src/components/<Имя>/`, хук и логика — в соседний файл, а не в экран. Образец: `src/screens/Checkout/`
  (структура, но не размер `Checkout.js`).
- **Цвета и общий UI** — из `src/utils/themeColors.js` и кита через `src/ui/dastras/index.js`; нового hex нет.
- **Операции GraphQL** — в `src/apollo/queries.js`, `mutations.js`, `subscriptions.js`; документ начинается со слова
  `query`, `mutation`, `subscription` или `fragment`, без `${...}` внутри.
- **Строки — через `t(...)`**, ключ camelCase, сразу ru, tg, en (`translations/`).
- **`console.*` запрещён**, пользуйся `logger` из `@dastras/core`. Проверка: `npm run lint:console`.
- **Проверка** — сборка бандла (`npx expo export --platform android --output-dir .export-check`): типов нет.
