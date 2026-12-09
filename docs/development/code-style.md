# Стиль кода

Правила, которые линтер не ловит или ловит не полностью. Линтер Python: `ruff check .` из `backend/`
(конфиг — `backend/ruff.toml`).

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
  кортеж (русский, таджикский). Файлы `backend/locale/*/LC_MESSAGES/django.po` заполняются из него командой
  `python tools/translations.py` (из `backend/`); руками `.po` не правь, скрипт перезапишет. Затем
  `python manage.py compilemessages --ignore=.venv`: файлы `.mo` в git не лежат.
- **Язык запроса выбирает заголовок `X-App-Language`** (`language_from` в `backend/apps/api/views.py`).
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
