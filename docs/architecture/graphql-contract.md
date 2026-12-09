# GraphQL-контракт

Бэкенд написан под API приложений Enatega, а установленные у людей сборки нельзя заставить
обновиться. Поэтому схема меняется только добавлением, а каждая правка проходит два
независимых конвейера проверки. Читай, когда трогаешь `backend/apps/api/` или gql-документы в
приложениях. Смежное: [`apps/README.md`](../../apps/README.md) (типы),
[`backend/README.md`](../../backend/README.md) (запуск, тесты),
[`backend/docs/auth.md`](../../backend/docs/auth.md) (вход, токены).

## 1. Из чего состоит контракт

| Что | Где | За что отвечает |
|---|---|---|
| Схема (SDL) | `backend/apps/api/schema.graphql` | Единственное описание API; `api/schema.py` загружает её, подключает резолверы и парсеры из `PARSERS` |
| Парсеры ввода | `backend/apps/api/inputs.py` | `PARSERS`: имя скаляра → функция; ошибки — `InputError` |
| Сериализаторы | `backend/apps/api/serializers.py` | Модель → словарь с ключами, которых ждёт схема (`S.order`, `S.restaurant`…) |
| Заглушки Enatega | `backend/apps/api/compat.py` | Значения, которых приложения ждут, а данных у нас нет (города, ключи конфигурации) |
| Транспорт | `api/views.py` (HTTP), `api/ws.py` (WebSocket), `api/auth.py` (`Ctx`) | Эндпоинт, формат ошибок, контекст запроса |
| Контракт приложений | `backend/contract/` | Операции, извлечённые из кода приложений (раздел 4а) |

Резолверы — `backend/apps/api/resolvers/`; все модули регистрируют поля на общих `query` и
`mutation` из `config.py`. Подписки — `subscriptions.py`.

| Модуль | Что обслуживает |
|---|---|
| `config.py` | Конфигурация, версии, зоны, баннеры, `metricsGeneral`; здесь объявлены `query` и `mutation` |
| `catalog.py` | Клиент: рестораны рядом, категории, отзывы |
| `customer.py` | Клиент: вход по OTP, профиль, адреса, заказ, чат, поддержка |
| `rider.py` | Курьер |
| `store.py`, `store_menu.py` | Заведение; `store_menu.py` — наши операции меню и персонала |
| `office.py` | «Dastras Офис» и чат курьера с офисом |
| `common.py` | `ctx`, `guarded`, `UserError`, лимиты попыток, `window`/`paginate` |

## 2. Что заморожено и почему

Контракт — это то, что отправляют приложения. CI сверяет схему с их исходниками в репозитории,
а не со сборками, уже стоящими у людей.

| Что | Пример из кода | Правило |
|---|---|---|
| Имена полей и аргументов | `acceptOrder(_id: ...)`; идентификаторы `_id` во всех типах | Не переименовывать |
| Опечатки | `toggleAvailablity`, `updateRiderBussinessDetails`, тип `BussinessDetails`, скаляр `BussinessDetailsInput` | Оставить. Правильное написание — новое поле рядом, не замена |
| Строки статусов | `OrderStatus` в `backend/apps/orders/models.py`: `PENDING`, `ACCEPTED`, `ASSIGNED`, `PICKED`, `DELIVERED`, `CANCELLED`, `CANCELLEDBYREST` | Приложения сравнивают их по строке. Новый статус — только после проверки всех трёх приложений |
| Порядок координат | `S.point` в `serializers.py`: `coordinates: [lng, lat]` (GeoJSON) | Всегда `[lng, lat]`. Аргументы `latitude`/`longitude` — отдельные именованные |
| Формы данных | Время работы — `[HH, MM]` строками (`timings` в `inputs.py`); деньги — `Float` в схеме, `Decimal` внутри (`S.money`) | Ключи, типы и формат значений не менять |
| Скаляры ввода | Список в начале `schema.graphql` | Раздел 3 |

**Добавляющие** изменения безопасны: новое поле в типе ответа (nullable); новая операция
`Query`, `Mutation` или `Subscription`; новый необязательный аргумент; новый необязательный ключ
в форме ввода, который принимает парсер.

**Ломающие** изменения запрещены: удалить или переименовать поле, аргумент, операцию, скаляр;
изменить тип; сделать аргумент обязательным (`String` → `String!`); сделать ненулевым поле
ответа, которое бывает пустым (ошибка обнулит родительский объект); ужесточить парсер
(обязательный ключ, меньший лимит, более узкий диапазон); изменить формат значения, смысл
строки статуса, порядок координат.

## 3. Ввод — скаляры

Формы ввода Enatega (`AddressInput`, `OrderInput`…) объявлены в SDL как `scalar`, а не `input`
(комментарий в начале `schema.graphql`): приложения собирают эти объекты в разных местах, и
лишний или отсутствующий ключ не должен ронять весь запрос. Структуру схема не проверяет, это
делает Python.

1. `scalar Имя` в `schema.graphql`.
2. Функция-парсер в `inputs.py` и запись `"Имя": функция` в `PARSERS`.
3. `schema.py` для каждой записи `PARSERS` создаёт `ScalarType` и вешает парсер и на переменные
   (`set_value_parser`), и на литералы в тексте запроса (`set_literal_parser`).
4. Парсер работает до резолвера, возвращает словарь только с известными ключами (лишние
   отбрасываются) и при проблеме поднимает `InputError`: это `GraphQLError` с
   `extensions.code = BAD_USER_INPUT` и читаемым сообщением. Резолвер получает очищенный словарь.

Скаляр (кроме `JSON`) без записи в `PARSERS` пропускает любое значение без проверки. Перечисления
(`UserTypeEnum`, `OrderTypeEnum`, `PaymentMethodEnum`) тоже скаляры, их разбирает `enum_text`.

Образцы парсеров: `review_input`, `order_lines`, `address_input` (общие кирпичики — `obj`, `items`,
`pk`, `text`, `integer`, `_pick`, `_need`). Операции офиса объявляют обычные `input`
(`OfficeMerchantInput`): запись в `PARSERS` им не нужна, структуру проверяет схема.

Новая форма в стиле Enatega: пункты 1–2, запись в `scalars` в `tools/codegen/codegen.ts`
(раздел 4б), тест рядом с `backend/tests/test_arch3_inputs.py`.

## 4. Два независимых конвейера проверки

Первый проверяет, что схема принимает документы приложений (Python), второй даёт приложениям
типы (TypeScript). Меняя API, пройди оба.

### 4а. Контракт (Python)

Источник — gql-шаблоны в приложениях. Из `backend/`:
```bash
python tools/extract_enatega_ops.py ../apps contract           # пересоздать backend/contract/
python tools/extract_enatega_ops.py --check ../apps contract   # сверить; код выхода 1 при расхождении
python tools/validate_contract.py                              # документы против schema.graphql
```

Нужен пакет `graphql-core` (в CI — из `requirements-dev.txt`). `--check` и `validate_contract.py`
запущены при написании документа и прошли: `contract is up to date (205 templates, 1 unparsed,
195 operations, 154 root fields)`, `182 operations valid, 0 invalid, 5 skipped (not in v1)`.

Экстрактор (`backend/tools/extract_enatega_ops.py`) обходит `apps/customer/src`, `apps/courier`,
`apps/store`, `apps/admin` (файлы `.js`, `.jsx`, `.ts`, `.tsx`, кроме `node_modules`, `__tests__`,
`singlevendor`), берёт текст между обратными кавычками без выражений `${...}` и оставляет
шаблоны, начинающиеся с `query`, `mutation`, `subscription` или `fragment`; остальные молча
пропускает. Не разобранные `graphql-core` документы считаются («unparsed»), но `--check` из-за них
не падает. Результат: `operations.graphql` (операции и фрагменты без повторов) и `fields.json`
(по корневому полю: типы аргументов, слитое дерево выбора, приложения, файлы).

Правила для автора операции:

- Документ в обратных кавычках начинается со слова `query`, `mutation`, `subscription` или
  `fragment`; комментарий или `{` в начале — документ не найден.
- Не собирай документ из кусков через `${...}`: они вырезаются. Фрагмент объяви отдельным
  шаблоном `fragment ...`; его имя уникально во всех приложениях (при повторе остаётся последний).
- Документ лежит в сканируемой папке; операция вне её в контракт не попадает.
- Известный пробел: `REFRESH_TOKEN` и `REVOKE_REFRESH_TOKEN` в `packages/core/apollo/operations.ts`
  в контракте нет, хотя комментарий в файле говорит обратное: `packages/` экстрактор не обходит.

`NOT_IN_V1` в `backend/tools/validate_contract.py` — корневые поля, которые мы сознательно не
реализуем: `createActivity`, `registerLiveActivitySession`, `removeLiveActivitySession`,
`uploadImageToS3`, `appleAuthNonce`, `subscriptionPaymentSuccess`. Такие операции (и безымянный
`getVersions` без `android`) валидатор пропускает. Не добавляй поле в список, чтобы позеленел CI.
Похожий `SKIP_ROOTS` лежит в `test_contract_smoke.py` (без `subscriptionPaymentSuccess`).

`backend/contract/v1-compact.txt` экстрактор не создаёт, CI его не читает, ссылок на него нет:
источником истины он не служит.

### 4б. Типы (TypeScript)

Источник — `schema.graphql` и документы приложений; конфиг — `tools/codegen/codegen.ts`.
```bash
cd tools/codegen && npm ci && npm run generate   # пересоздать типы
cd tools/codegen && npm run check                # сверить без записи (в CI вместо него generate + git diff)
```

Не проверено локально, выполняется в CI. Результат — `apps/{admin,courier,store}/lib/gql/graphql.ts`
(руками не правится). У `apps/customer` типов нет: он на JavaScript и в `codegen.ts` не упомянут.

Сканируются (`DOCUMENTS` в `codegen.ts`): `admin` и `store` — `lib/apollo/**/*.ts`; `courier` —
`lib/apollo/**/*.ts` и `lib/api/graphql/**/*.ts`. Операция вне этих папок типов не получит. Типы
строятся только по операциям (`onlyOperationTypes`), поэтому правка схемы без правки документа
`graphql.ts` не меняет. Операции остаются текстом `gql` в приложении (на нём стоит конвейер 4а) и
привязываются к типам через `TypedDocumentNode`.

Раздел `scalars` в `codegen.ts` — формы ввода, написанные руками: схема объявляет их скалярами,
и генератор не знает их структуры. Запись должна повторять то, что читает парсер в `inputs.py`;
CI их друг с другом не сверяет. Скаляр без записи получит тип по умолчанию.

`apps/{admin,courier,store}/lib/gql/strict.ts` написан руками и не генерируется: тип `Strict<T>`
убирает nullable у списков и `_id`, потому что офисные резолверы не отдают `null` в списках.

Особенность courier: он отправляет `uploadImageToS3`, которого нет в схеме (он в `NOT_IN_V1`),
поэтому для него в `codegen.ts` отключено правило `FieldsOnCorrectTypeRule`. Для admin и store
проверка документов остаётся полной.

## 5. Порядок изменения в одном PR

Схема, парсер, документ, типы и контракт меняются одним PR; сгенерированное коммить.

### 5.1. Добавить поле в ответ

1. `backend/apps/api/schema.graphql`: поле в нужный тип, nullable.
2. `backend/apps/api/serializers.py`: ключ в словаре сериализатора этого типа; приватное — через `_gated`.
3. Если приложение читает поле: добавь его в gql-документ приложения.
4. Из `tools/codegen/`: `npm run generate`. Из `backend/`: `python tools/extract_enatega_ops.py ../apps contract`, затем `python tools/validate_contract.py`.
5. Тест на сериализатор или операцию в `backend/tests/`.

Ловит CI: backend job — `extract_enatega_ops.py --check` (документ изменён, контракт не
пересоздан), `validate_contract.py` (поля нет в схеме), `pytest`; matrix `apps` — шаг «GraphQL
types are up to date (tools/codegen)» и `tsc --noEmit`.

### 5.2. Добавить операцию (query или mutation)

1. `schema.graphql`: операция в `type Query` или `type Mutation` (наша — в блок «Dastras additions» или `extend type`).
2. Резолвер в модуле из раздела 1: `@query.field("имя")` или `@mutation.field("имя")`, имя как в схеме.
3. Если ввод — скаляр: раздел 3 (пункты 1–2) и `scalars` в `codegen.ts`.
4. Документ в приложении, в папке, которую видят экстрактор и (для admin, courier, store) `codegen.ts`.
5. Как в 5.1: `npm run generate`, контракт, `validate_contract.py`.
6. Тест (раздел 8). Операцию без документа в приложении контракт не покрывает: тест нужен свой.

Ловит CI: то же, что в 5.1, плюс `test_contract_smoke.py` выполнит операцию и упадёт на
`Internal server error` или «Cannot query field».

### 5.3. Изменить или добавить форму ввода

1. `schema.graphql`: новый `scalar` (стиль Enatega) или `input` (наша форма).
2. `inputs.py`: парсер и запись в `PARSERS`; новый ключ — только необязательный.
3. `tools/codegen/codegen.ts`, `scalars`: форма в точности как у парсера.
4. Резолвер читает очищенный словарь, а не сырой ввод.
5. Документ в приложении, затем как в 5.1: `npm run generate`, контракт, `validate_contract.py`.
6. Тест парсера в `backend/tests/test_arch3_inputs.py` и на операцию.

Ловит CI: `pytest`, шаг «GraphQL types are up to date», `tsc --noEmit`. Соответствие `scalars`
парсеру CI не проверяет: сверяй вручную.

## 6. Как устроен резолвер

- Резолвер начинается с проверки доступа: `ctx(info).require_user()`, `require_rider()`,
  `require_office(perm=None)`, `require_restaurant(...)` (методы `Ctx` в `api/auth.py`;
  `ctx` — из `resolvers/common.py`). Приватные поля сериализатора отдаются через `_gated`.
- `@guarded` (`common.py`) ставится под `@query.field`/`@mutation.field`. Он превращает
  `CatalogError`, `OrderError`, `OtpError`, `UserError` и `ValidationError` Django в `GraphQLError`
  с кодом `BAD_USER_INPUT`. Сообщение пользователю — `UserError(_("…"))`, строка через `gettext`.
- Коды `extensions.code`: `UNAUTHENTICATED` (нет или недействителен токен), `FORBIDDEN` (нет
  роли или права), `BAD_USER_INPUT` (ошибка ввода или бизнес-правила).
- `error_formatter` в `api/views.py`: `GraphQLError` отдаёт сообщение как есть; любое другое
  исключение логируется, клиенту уходит `Internal server error` (при `DEBUG` — исходный текст).
  Запрос, не прошедший разбор или валидацию, получает HTTP 400; пакет запросов — не больше `MAX_BATCH = 10`.
- Пагинация (`common.py`): `window(page, limit, offset, default, maximum)` даёт `(offset, limit)`,
  `paginate` режет queryset; неверные числа заменяются значениями по умолчанию, а не дают ошибку.
  Потолки: `settings.MAX_PAGE_SIZE` (100), ленты заказов курьера и заведения —
  `settings.MAX_FEED_SIZE` (200), офисные заказы — `ORDER_LIMIT` (300) в `office.py`.

## 7. Подписки

- Объявлены в `type Subscription` и `extend type Subscription` в `schema.graphql`; реализация —
  `resolvers/subscriptions.py` (объект `subscription`, его подключает `schema.py`).
- На каждую подписку две функции. `@subscription.source` проверяет, кто слушает, и отдаёт сообщения
  канала из `api/pubsub.py`. `@subscription.field` перечитывает состояние из базы и сериализует
  только запрошенные поля (`_selected`, `_materialize`).
- Сообщение pub/sub несёт идентификаторы и `origin` (`new`, `update`, `remove`), не содержимое заказа.
- Транспорт — `api/ws.py`: `graphql-transport-ws` и устаревший `subscriptions-transport-ws`;
  токен — в payload `connection_init`.
- Документ подписки идёт в контракт и в `validate_contract.py`; smoke-тест подписки не запускает.
  Детали реального времени и публикации событий — не здесь.

## 8. Тесты контракта

| Файл | Что делает |
|---|---|
| `backend/tests/contract.py` | Читает `contract/operations.graphql`. `operation(root_field, app=None, name=None)` отдаёт документ приложения с фрагментами и без `@client`-полей; `all_operations()` — все |
| `backend/tests/test_contract_smoke.py` | `test_every_app_operation_runs`: выполняет каждый query и mutation приложений с правдоподобными переменными под токеном своего приложения |

Smoke-тест гарантирует: ни один документ приложения не падает с `Internal server error` и не
отвергается схемой (`Cannot query field`, `Unknown`), выполнено больше 100 операций. Бизнес-ошибки
(«Order not found») допустимы; правильность результата тест не проверяет.

Добавив операцию:

1. Сначала пересоздай `contract/`: тест читает закоммиченный `operations.graphql`, а не исходники приложений.
2. Если имя переменной не подходит под фиктивные значения, добавь ключ в `ids` фикстуры `world`.
3. Напиши тест поведения: `from .contract import operation as op`, вызов через фикстуру `api`
   (образец — `test_order_flow.py`). Для подписок — `test_ws_transport.py`, `test_perf_subscriptions.py`.

Полный `pytest` требует PostgreSQL с PostGIS в `DATABASE_URL`: не проверено локально, выполняется в CI.

## 9. Операции офиса
Операции «Dastras Офис» (`officeLogin`, `officeOrders`…), чат курьера с офисом и `storeMenu`,
`storeStaff` — наши, у Enatega их нет; лежат в блоках «Dastras additions» и `extend type` в
`schema.graphql`, правила те же. Описание — в [`docs/office.md`](../office.md).
