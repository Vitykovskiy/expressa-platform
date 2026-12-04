---
title: "PostgreSQL и одноразовая инициализация"
type: data
owner: backend
last_verified: 2026-10-27
sources:
  - ../../schema.sql
  - ../../scripts/initialize-database.ts
  - ../../scripts/reset-test-database.ts
  - ../../scripts/seed.ts
  - ../../../docs/20-architecture/ADR/ADR-017-account-memberships-and-session-context.md
  - ../../../docs/20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md
knowledge_role: implementation
scope: backend
---

# PostgreSQL и одноразовая инициализация

`schema.sql` — единственный декларативный источник актуальной PostgreSQL-схемы.
Поддерживаются только пустые одноразовые базы local, test и development:
сначала к ним применяется `npm run db:init`, затем `npm run seed`.
[Схема](../../schema.sql), [инициализатор](../../scripts/initialize-database.ts),
[seed](../../scripts/seed.ts).

Инициализатор отказывается работать, если в целевой базе уже есть прикладные
таблицы. Он не удаляет, не обновляет и не сохраняет строки. Сброс базы —
отдельная операция в явно настроенном disposable-контексте; для integration
проверок это [reset-test-database](../../scripts/reset-test-database.ts).

Истории миграций, таблицы `schema_migrations`, backfill, rollback и поддержка
поставки поверх заполненной базы отсутствуют намеренно. Если данным потребуется
переживать поставку, это требует нового архитектурного решения до включения
такой среды.

Схема хранит users, OTP/sessions, каталог, audit и заказы. Каталог и заказ
фиксируются в собственных транзакционных границах. [Catalog runner](../../src/catalog/adapters/postgres-catalog-command.runner.ts),
[Order unit of work](../../src/orders/adapters/postgres-order-unit-of-work.ts).

Seed детерминированно создаёт каноничное меню и предустановленных администраторов.
Staging и production не входят в поддерживаемую поставку.

В `product_price_choices.portion_label` хранится непустая текстовая подпись до
120 символов. Частичный уникальный индекс исключает совпадение нормализованных
подписей действующих опций одного товара. Детерминированный seed сохраняет
свои исходные ID, подписи и цены вариантов.

## Данные полного back-office

Хранение участий и контекста задано
[ADR-017](../../../docs/20-architecture/ADR/ADR-017-account-memberships-and-session-context.md).
[ADR-019](../../../docs/20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md)
закрепляет отдельные ID клиента и сотрудника.

`orders` сохраняет прежние пять `order_stage`. Отмена использует согласованные
`rejected_at`, `rejected_by`, `rejection_reason`, допустимые для любой стадии
до `ISSUED`. Причина непустая. `pickup_slot_start` и `pickup_slot_end` либо оба отсутствуют,
либо образуют десятиминутное окно. Новый `order_day` следует дню окна по Москве,
его значение по умолчанию — текущий московский день. Снимки позиций, суммы и история сохраняются.

Строка `service_operating_settings` с `id=1` хранит массив `weekly_hours` из семи
интервалов от понедельника до воскресенья. В каждом интервале открытие раньше
закрытия. В той же строке хранится общая положительная вместимость и пара nullable
`updated_at`/`updated_by`. Прежняя `service_settings.accepts_new_orders` не
заменяется. Seed задаёт 09:00–20:00 для каждого дня, вместимость 5, без автора изменения;
повторный seed сохраняет уже существующие настройки. Часы открытия и закрытия
относятся к Москве по [ADR-018](../../../docs/20-architecture/ADR/ADR-018-customer-pickup-selection.md).

Схема и seed создают хранение; серверные команды, аудит, распределение,
проверка блокировок и новые HTTP-проекции реализуются отдельными владельцами.

## Схема аккаунта и участий

Исполняемый декларативный источник — [schema.sql](../../schema.sql).
Правила участия и доступа определены в [Identity-and-access](../../../docs/30-domain/Identity-and-access.md).

| Таблица              | Поля и ограничения                                                                                                                                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`              | UUID `id`, нормализованный `phone_e164`, обязательный `account_context auth_context`, `UNIQUE (phone_e164, account_context)`. Имя, блокировка и метки создания и обновления принадлежат одному аккаунту. `UNIQUE (id, account_context)` обеспечивает составные внешние ключи.                              |
| `customers`          | `user_id` как первичный ключ, `registered_at`, вычисляемый `account_context='customer'`. Составной FK допускает регистрацию только на customer-аккаунте.                                                                                                                                                   |
| `employees`          | `user_id` как первичный ключ, вычисляемый `account_context='staff'`, роль `barista\|administrator`, метки создания и обновления, парные `access_disabled_at` и `access_disabled_by`. Составной FK допускает участие только на staff-аккаунте. Рабочий доступ определяется по `access_disabled_at IS NULL`. |
| `sessions`           | Сохранённые параметры сессии, ротации и отзыва, обязательный `context auth_context`. FK `(user_id, context)` фиксирует соответствие аккаунту.                                                                                                                                                              |
| `push_subscriptions` | Уникальный endpoint, proof keys, `association_version`, контекст из проверенной сессии. FK `(user_id, context)` фиксирует соответствие аккаунту.                                                                                                                                                           |

Регистрация клиента заполняет непустое имя и вставляет строку в `customers`
в одной прикладной транзакции. Запись `customers` подтверждает завершение
регистрации. Рабочие команды сохраняют employee и историю после отключения доступа.

## Ссылки и история

`orders.customer_id` ссылается на `customers(user_id)`. Владение заказами
и ключи идемпотентности используют ID customer-аккаунта. Его имя и телефон
читаются из `users`. Значения order ID/customer ID,
снимки, события и keys не переназначаются рабочими операциями.

`users.blocked_by`, `employees.access_disabled_by`, `audit_events.actor_id`,
`service_settings.updated_by`, `service_operating_settings.updated_by`,
`orders.rejected_by`, `order_events.actor_id` ссылаются на `users.id`.
Actor остаётся аккаунтом сотрудника после окончания его работы.

Полный runtime SQL-переход охватывает OTP/refresh/me/registration, staff
administrator-count/phone conflict/mutations, order gates, push recipient/
transfer/hydration и seed/CLI. Lock order, rechecks и совместный rollback
определены [доменным контрактом](../../../docs/30-domain/Identity-and-access.md#транзакции-и-блокировки).
Это fresh-schema изменение; миграция заполненной базы, backfill, новая rollback
инфраструктура и production/staging rollout не входят в работу.

## Bootstrap и существующая CLI

Seed создаёт staff-аккаунт и employee с ролью `administrator` для каждого
[настроенного номера](../../../docs/70-deployment/Environments.md#предустановленные-администраторы).
Имя из пары применяется при создании аккаунта. При резервном
`BOOTSTRAP_ADMIN_PHONE` имя нового аккаунта остаётся `null`.

Из `backend` существующая команда
`npm run staff -- upsert --phone +7XXXXXXXXXX --role barista|administrator|customer`
выбирает контекст upsert по роли:

- `barista|administrator` использует staff-аккаунт. Добавляет employee или
  меняет рабочую роль с сохранением имени, блокировки и состояния доступа.
- `customer` использует customer-аккаунт. При сохранённом имени обеспечивает
  customer-участие, при отсутствии имени регистрация завершается в приложении.

CLI использует те же membership-инварианты, блокировки, last-admin защиту
и отзыв по контексту; no-op не дублирует аудит. `actor_id` остаётся account
ID изменяемого аккаунта, `request_id=operations:<uuid>` отличает операционный
вызов от HTTP actor. Второй административный механизм/новая helper-команда
не создаётся. HTTP role=customer mapping определён в
[account API](../../../docs/50-interfaces/Authentication-API.md#опубликованные-account-routes-users).
