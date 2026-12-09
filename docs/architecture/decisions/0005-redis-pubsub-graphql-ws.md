# ADR-0005: Реальное время — Redis pub/sub и graphql-ws, в событии только id

Статус: Принято, с известным долгом

## Контекст

Приложения получают статусы заказов и координаты курьера подписками по websocket. В плане записано, что
Kafka и Keycloak не нужны: события идут через Redis pub/sub (`docs/plan.md`, раздел 3). Протокол
`subscriptions-transport-ws` заброшен, поэтому приложения и бэкенд переведены на `graphql-ws`
(`docs/audit.md`, A14). Сообщение со снимком заказа устарело бы, пока лежит в очереди, и могло бы раскрыть
чужие поля (`docs/architecture/principles.md`, P9).

## Решение

- Транспорт `graphql-transport-ws` на `/graphql`: `_Transport` и `_Both` в `backend/apps/api/ws.py`.
- Шина — Redis pub/sub: `publish` и `subscribe` в `backend/apps/api/pubsub.py`, каналы — функции `ch_*`.
- Сообщение несёт только id и `origin`: `_publish_realtime` в `backend/apps/orders/events.py` публикует
  `{"order", "origin"}` после коммита. Данные подписчик перечитывает из базы для своего зрителя:
  `order_resolve` и `_load_order` в `backend/apps/api/resolvers/subscriptions.py`.

## Последствия

- Подписчик не получает устаревший заказ, права зрителя применяются при каждом событии.
- Realtime best effort: ошибка публикации только логируется, приложения опрашивают сервер сами.
- Redis становится брокером и шиной одновременно, его настройки держат очередь (правило I7).
- Нельзя класть содержимое заказа в сообщение. Без `REDIS_URL` доставка работает только внутри процесса.
- Известный долг: `_Both` оставляет и устаревший протокол для сборок до миграции, развивать его не надо;
  `orders/events.py` импортирует `apps.api.pubsub`, что нарушает P8.

## Когда пересмотреть

Документы условий не задают.

## Связанное

- Принципы: P4, P8, P9 ([`principles.md`](../principles.md)); правила: I7.
- [`backend.md`](../backend.md), раздел 7; [`security.md`](../security.md), раздел 8.
- [`docs/audit.md`](../../audit.md), A14; [`docs/plan.md`](../../plan.md), раздел 3.
