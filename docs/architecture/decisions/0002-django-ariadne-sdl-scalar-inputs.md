# ADR-0002: Бэкенд на Django и Ariadne, схема в SDL-файле, формы ввода объявлены скалярами

Статус: Принято

## Контекст

Бэкенд должен точно воспроизводить GraphQL-API Enatega ([ADR-0001](0001-enatega-apps-own-backend.md)).
Django выбран потому, что даёт админку, GeoDjango и миграции из коробки, и бэк-офис не нужно писать
(`docs/plan.md`, раздел 2). Причина выбора Ariadne в документах не записана; в аудите отмечено лишь, что
Ariadne поддерживает обработчик `GraphQLTransportWSHandler` (`docs/audit.md`, A14).
Скаляры вместо `input` объяснены в начале `schema.graphql`: приложения собирают эти объекты в разных
местах, и лишний или отсутствующий ключ не должен ронять весь запрос.

## Решение

- Схема — SDL-файл `backend/apps/api/schema.graphql`; `backend/apps/api/schema.py` загружает его через
  `load_schema_from_path` и собирает `make_executable_schema`.
- Формы ввода Enatega (`AddressInput`, `OrderInput` и другие) объявлены как `scalar`. Для каждой есть
  парсер в `backend/apps/api/inputs.py`, запись в словаре `PARSERS`; `schema.py` вешает парсер и на
  переменные, и на литералы. Парсер до резолвера возвращает словарь только с известными ключами или
  поднимает `InputError`. Подробности — в [`graphql-contract.md`](../graphql-contract.md), раздел 3.
- Операции офиса (свои, не из Enatega) объявлены обычными `input`.

## Последствия

- Лишний ключ от приложения отбрасывается, а не ломает запрос; ошибки ввода — `BAD_USER_INPUT`.
- Схема не проверяет структуру скалярного ввода: скаляр без записи в `PARSERS` пропускает любое
  значение. Новая форма ввода — это схема, парсер, запись в `tools/codegen/codegen.ts` и тест (правило 6).
- Ужесточать парсер (обязательный ключ, меньший лимит) нельзя: это ломающее изменение.

## Когда пересмотреть

Документы условий не задают.

## Связанное

- Принципы: P1, P7 ([`principles.md`](../principles.md)).
- [`graphql-contract.md`](../graphql-contract.md); `backend/tests/test_arch3_inputs.py`.
- [`CLAUDE.md`](../../../CLAUDE.md), правила 1, 6; [`docs/audit.md`](../../audit.md), B22.
