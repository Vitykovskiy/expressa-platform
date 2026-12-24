---
title: "Слои и модули"
type: architecture
area: backend
status: current
owner: backend
last_verified: 2026-12-24
sources:
  - ../../src/platform/database/postgres-transaction.ts
  - ../../src/auth/application/get-current-user.use-case.ts
  - ../../src/catalog/adapters/postgres-public-menu.repository.ts
  - ../../src/orders/application/send-order-notification.ts
  - ../../src/app.module.ts
  - ../../src/auth/auth.module.ts
  - ../../src/catalog/catalog.module.ts
  - ../../src/orders/orders.module.ts
knowledge_role: implementation
scope: backend
---

# Слои и модули

Backend принимает HTTP и сохраняет предметные правила вне NestJS. `platform`
собирает конфигурацию, PostgreSQL, health и наблюдаемость; `auth`, `catalog` и
`orders` регистрируются как предметные модули. [Состав приложения](../../src/app.module.ts).

## Поток запроса

Контроллер валидирует транспортные данные, вызывает один use case и переводит
результат в HTTP. Use case координирует доменную проверку и порт; адаптер
реализует порт через PostgreSQL или SMS. NestJS DI связывает их в модуле, поэтому
domain/application не знают HTTP, декораторы или драйвер базы.
[Auth module](../../src/auth/auth.module.ts), [Catalog module](../../src/catalog/catalog.module.ts),
[Orders module](../../src/orders/orders.module.ts).

| Вход                             | Сценарий и порт                                                                              | Адаптер/выход                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `AuthController`, `MeController` | OTP, verify, refresh, logout, current user; `AuthRepository`, crypto, clock, sender          | PostgreSQL, Node crypto, фиксированный OTP, SMS.RU или SMSPILOT, HTTP token/cookie. [auth](../../src/auth/auth.module.ts) |
| catalog controllers              | чтение меню и управление категориями, товарами, модификаторами; репозитории и command runner | PostgreSQL, аудит в той же транзакции. [catalog](../../src/catalog/catalog.module.ts)                                     |
| `OrdersV3Controller`             | создание, чтение и повтор заказа; `OrderUnitOfWork`                                          | PostgreSQL-транзакция, снимок заказа. [orders](../../src/orders/orders.module.ts)                                         |
| health controller                | liveness/readiness                                                                           | процесс и PostgreSQL. [health](../../src/platform/health/health.controller.ts)                                            |

## Общие операции

[runPostgresTransaction](../../src/platform/database/postgres-transaction.ts)
управляет соединением, началом транзакции, фиксацией и откатом. Блокировки
и преобразование ошибок в предметные остаются в адаптерах. При неизвестном
результате `COMMIT` соединение закрывается без попытки отката.

Для `GET /api/v2/me` после `SessionGuard` [чтение профиля](../../src/auth/application/get-current-user.use-case.ts)
за один запрос получает имя и права пользователя и повторно проверяет активность сессии.
[Публичное меню](../../src/catalog/adapters/postgres-public-menu.repository.ts)
читает группы из `menu_product_groups` сразу с привязкой к товарам.

После фиксации заказа [сигнал обработчику push](../../src/orders/application/send-order-notification.ts)
передаёт только идентификатор заказа. Обработчик читает задания из очереди,
записанной в транзакции заказа.

Границы проверяют unit-спеки use case и адаптеров; HTTP-цепочку покрывают
интеграционные проверки. Набор проверок определяется
[командами проекта](../../package.json).
