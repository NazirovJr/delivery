# ADR-0006: Клиент входит по SMS-коду; сессия — короткий JWT и сменяемый refresh-токен

Статус: Принято

## Контекст

Причина выбора SMS-кода для клиентов в документах не записана; из плана известно, что провайдер —
OsonSMS, запасной BudgetSMS (`docs/plan.md`, раздел 4). Курьер, заведение и офис входят логином и паролем:
так их приложения устроены в Enatega (`backend/README.md`, «Decisions made in this build»).
Токен нужен в формате JWT: приложения читают claim `exp` (комментарий в `backend/config/settings.py`).
Первоначально токен жил 30 дней у всех ролей без refresh, и на 30-й день курьера выбрасывало посреди
доставки (`docs/audit.md`, B6, A6).

## Решение

- Клиент: `sendOtpToPhoneNumber` и `verifyOtp`, код хранится как HMAC (`send_code`, `verify_code` в
  `backend/apps/accounts/otp.py`); паролей у клиента нет.
- Каждый вход возвращает пару токенов: `issue_session`, `issue_token`, `rotate_refresh` в
  `backend/apps/api/auth.py`. Access живёт 15 минут для персонала и 1 день для остальных, refresh — 30 дней
  со сменой при каждом использовании; настройки `JWT_*` в `backend/config/settings.py`.
- Refresh хранится как SHA-256 (`accounts.RefreshToken`); повторное предъявление использованного токена
  отзывает всю семью. Привязка к `User.token_version`. Подробности — в [`auth.md`](../../../backend/docs/auth.md).

## Последствия

- Курьер, открывающий приложение хотя бы раз в 30 дней, не выходит из сессии.
- Приложения обязаны обновлять токен одним запросом за раз (single flight); это сделано в `@dastras/core`.
- Утечка копии refresh-токена ведёт к отзыву сессии и у владельца.
- Контракт расширен добавлением: новые поля входов и мутации `refreshToken`, `revokeRefreshToken`.

## Когда пересмотреть

Документы условий не задают.

## Связанное

- Правила: P10, P11 ([`principles.md`](../principles.md)); [`security.md`](../security.md), разделы 1–2.
- [`backend/docs/auth.md`](../../../backend/docs/auth.md); `docs/audit.md`, B6, A6.
