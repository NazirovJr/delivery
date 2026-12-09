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
| [architecture/decisions/](architecture/decisions/README.md) | ADR 1–12: принятые решения, их причина, цена и условие пересмотра |
| [architecture/security.md](architecture/security.md) | Вход, роли и права, приватные поля, лимиты, загрузка файлов, подписки, персональные данные; правила для нового кода |
| [office.md](office.md) | Распределение курьеров, заведения офиса, чат, GraphQL-операции офиса, приложение `apps/admin` |
| [backend/docs/auth.md](../backend/docs/auth.md) | Токены доступа и обновления, правила на сервере и в приложении |
| [backend/docs/sms-integration.md](../backend/docs/sms-integration.md) | SMS-провайдеры Таджикистана и как они подключены |

## Разработка

| Документ | О чём |
|---|---|
| [development/code-style.md](development/code-style.md) | Стиль кода: общее, Python, TypeScript, JavaScript клиента; образцы в репозитории |
| [development/testing.md](development/testing.md) | Тесты: запуск, фикстуры, префиксы файлов, что обязано иметь тест; тесты приложений |
| [development/recipes.md](development/recipes.md) | Десять типовых правок по шагам: поле и мутация GraphQL, модель, эффект смены статуса, Celery, push, переменная, перевод, экран, токен |
| [development/workflow.md](development/workflow.md) | Ветки, коммиты, PR, определение готовности, как ставить задачу агенту |
| [development/i18n.md](development/i18n.md) | Как выбирается язык, как добавить строку на бэкенде и в приложении, что проверяется |

## Правила по папкам

Подгружаются агенту автоматически вместе с корневым `CLAUDE.md`, когда он работает в папке.

| Документ | О чём |
|---|---|
| [backend/CLAUDE.md](../backend/CLAUDE.md) | Команды бэкенда, где что лежит, ловушки |
| [apps/CLAUDE.md](../apps/CLAUDE.md) | Команды приложений, где лежат GraphQL-документы и переводы, что не переименовывать |
| [apps/customer/CLAUDE.md](../apps/customer/CLAUDE.md) | Клиент на JavaScript: минимальные правки, точка входа, неиспользуемые экраны |
| [packages/core/CLAUDE.md](../packages/core/CLAUDE.md) | Что лежит в `@dastras/core`, как он подключён, чем проверять экспорт |
| [design/CLAUDE.md](../design/CLAUDE.md) | Токены и их генерация, правила компонентов кита |

## Инфраструктура и релизы

| Документ | О чём |
|---|---|
| [infrastructure/rules.md](infrastructure/rules.md) | Правила I1–I18: Actions, образ, compose, деплой, бэкапы, окружение, EAS; известный долг |
| [infrastructure/ci.md](infrastructure/ci.md) | Что проверяет каждый job CI и как повторить это локально; чего CI не делает |
| [infrastructure/environments.md](infrastructure/environments.md) | Пять окружений, переменные бэкенда и приложений, профили EAS; что совпадает и что различается |
| [infrastructure/runbook.md](infrastructure/runbook.md) | Что делать при сбое: симптом, проверка, действие, чего делать нельзя |
| [backend/docs/deploy.md](../backend/docs/deploy.md) | Сервер, запуск, бэкапы, мониторинг, staging, деплой по тегу, откат, восстановление |
| [release.md](release.md) | Выпуск мобильных приложений: версии, EAS, теги, разрешения Android |

## Продукт и эксплуатация

| Документ | О чём |
|---|---|
| [plan.md](plan.md) | План запуска пилота: что готово, блокеры, риски, вопросы владельцу |
| [backend/docs/feature-status.md](../backend/docs/feature-status.md) | Готовность функций по приложениям (срез от 5 декабря 2026) |
| [backend/docs/office-guide-ru.md](../backend/docs/office-guide-ru.md) | Инструкция сотруднику офиса по работе в админке |
| [test-week-ru.md](test-week-ru.md) | Сценарии тестовой недели на телефонах |
| [i18n-review.md](i18n-review.md) | Таджикские строки, ожидающие вычитки носителем |

## История

| Документ | О чём |
|---|---|
| [audit.md](audit.md) | Аудит кода от 7 декабря 2026 и план исправлений; все фазы закрыты. Архив: читать, чтобы понять причину решения |

## Machine checks

| What | Where |
|---|---|
| Links and backticked paths in the docs exist | `node scripts/check-doc-links.mjs`, runs in CI |
| Domain apps do not import `apps.api` | `lint-imports` from `backend/`, contract in `backend/.importlinter`, runs in CI |
| Review of changed code against these rules | reviewer agent and hook: [tools/claude/README.md](../tools/claude/README.md) |

Every new document is added to this index in the same PR.
