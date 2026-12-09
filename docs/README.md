# Документация Dastras

Оглавление всех документов репозитория. Правила для агентов начинаются с
[`CLAUDE.md`](../CLAUDE.md) в корне.

## Обзор

| Документ | О чём |
|---|---|
| [README.md](../README.md) | Что это за проект и карта репозитория |
| [backend/README.md](../backend/README.md) | Бэкенд: состав, запуск, демо одной командой, тесты |
| [apps/README.md](../apps/README.md) | Приложения: запуск на телефоне, отличия от Enatega, подготовка к сборке |
| [design/README.md](../design/README.md) | Дизайн: токены, кит, правила оформления |
| [design/screens.md](../design/screens.md) | Шаблоны экранов |

## Архитектура и контракт

| Документ | О чём |
|---|---|
| [architecture/overview.md](architecture/overview.md) | Карта системы: компоненты, потоки данных, что где лежит. Читать первым |
| [architecture/principles.md](architecture/principles.md) | Двенадцать принципов P1–P12: формулировка, причина, образец в коде, способ проверки |
| [architecture/backend.md](architecture/backend.md) | Бэкенд: приложения Django, слои, жизненный цикл заказа, деньги, задачи Celery, подписки |
| [architecture/graphql-contract.md](architecture/graphql-contract.md) | Контракт GraphQL: что заморожено, два конвейера проверки, порядок изменения API |
| [architecture/apps.md](architecture/apps.md) | Четыре приложения, `@dastras/core` и `@dastras/kit`, сессия, push, конфигурация |
| [office.md](office.md) | Распределение курьеров, заведения офиса, чат, GraphQL-операции офиса, приложение `apps/admin` |
| [backend/docs/auth.md](../backend/docs/auth.md) | Токены доступа и обновления, правила на сервере и в приложении |
| [backend/docs/sms-integration.md](../backend/docs/sms-integration.md) | SMS-провайдеры Таджикистана и как они подключены |

## Инфраструктура и релизы

| Документ | О чём |
|---|---|
| [backend/docs/deploy.md](../backend/docs/deploy.md) | Сервер, запуск, бэкапы, мониторинг, staging, деплой по тегу, откат, восстановление |
| [release.md](release.md) | Выпуск мобильных приложений: версии, EAS, теги, разрешения Android |

## Продукт и эксплуатация

| Документ | О чём |
|---|---|
| [plan.md](plan.md) | План запуска пилота: что готово, блокеры, риски, вопросы владельцу |
| [city-features.md](city-features.md) | Функции под небольшой город: что добавлено, что настроить, решения владельцу, ограничения |
| [backend/docs/feature-status.md](../backend/docs/feature-status.md) | Готовность функций по приложениям (срез от 5 декабря 2026) |
| [backend/docs/office-guide-ru.md](../backend/docs/office-guide-ru.md) | Инструкция сотруднику офиса по работе в админке |
| [test-week-ru.md](test-week-ru.md) | Сценарии тестовой недели на телефонах |
| [i18n-review.md](i18n-review.md) | Таджикские строки, ожидающие вычитки носителем |

## История

| Документ | О чём |
|---|---|
| [audit.md](audit.md) | Аудит кода от 7 декабря 2026 и план исправлений; все фазы закрыты. Архив: читать, чтобы понять причину решения |

## Ещё не написано

`architecture/security.md`, правила разработки (`development/`), правила
инфраструктуры (`infrastructure/`), вложенные `CLAUDE.md` и ADR запланированы в
[agent-docs-plan.md](agent-docs-plan.md), разделы 4 и 8. Каждый новый документ
добавляется в это оглавление тем же PR.
