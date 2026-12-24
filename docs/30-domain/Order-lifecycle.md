---
title: "Жизненный цикл заказа"
type: domain
owner: root
last_verified: 2026-12-22
sources:
  - ../../backend/src/orders/domain/order-lifecycle.constants.ts
  - ../../backend/src/orders/adapters/postgres-order-lifecycle.repository.ts
knowledge_role: implementation
scope: system
---

# Жизненный цикл заказа

## Стадии и выдача

Заказ проходит стадии `CREATED` → `ACCEPTED` → `PREPARING` → `READY` → `ISSUED`.
Каждый успешный переход атомарно сохраняет новую стадию и событие с автором,
временем, исходной и целевой стадией. [Источник: lifecycle](../../backend/src/orders/domain/order-lifecycle.constants.ts), [PostgreSQL repository](../../backend/src/orders/adapters/postgres-order-lifecycle.repository.ts).

Выдача переводит заказ из `READY` в `ISSUED`; отдельная хранимая модель оплаты
не создаётся. Клиент видит оплату на кассе при получении. [OpenAPI](../../backend/openapi/openapi.json), [интерфейс front-office](../50-interfaces/Front-office-UI.md).

Создание требует customer и ключ идемпотентности; подробности запроса —
[Orders API](../50-interfaces/Orders-API.md).

## Целевой контракт полного back-office

[ADR-012](../20-architecture/ADR/ADR-012-back-office-source-contract.md)
расширяет прежнее исключение MVP для конкретного макета. Пять стадий
сохраняются. Сотрудник может отменить заказ на стадиях `CREATED`, `ACCEPTED`,
`PREPARING` и `READY`. Отмена сохраняет фактическую стадию и историю, а также
терминальные метаданные с точной причиной, автором и временем. Повторная
отмена, дальнейшие переходы отменённого заказа и отмена после выдачи недоступны.

## Отмена покупателем

Покупатель может отменить свой заказ на стадии `CREATED` до принятия
сотрудником. Проверка владения, стадии и отсутствия отмены проходит под
блокировкой заказа. При отмене сохраняются достигнутая стадия, состав и
события. Автор, время, причина «Заказ отменён клиентом» и запись аудита
сохраняются атомарно. Push об отклонении сотрудником не отправляется.
[Контракт команды](../50-interfaces/Orders-API.md#покупатель).

## Admission of new customer orders

Customer ordering restrictions apply to new checkout and direct repeat.
The order transaction resolves the idempotency key first, then locks the
customer account before accessing the catalog, allocating a pickup window or
inserting an order. The staff moderation command changes the same locked
account. If blocking wins, the new order is refused and leaves no record or
capacity use. If creation wins, it remains a normal existing order after the
block. Matching retries still return the original order. Customers can read
and cancel eligible existing orders while ordering is restricted.

## Действия сотрудника и вместимость

Команда `ready` из `ACCEPTED` атомарно сохраняет оба законных перехода с одним
автором и временем, из `PREPARING` — один. В этой же транзакции на каждую
подписку покупателя ставится одно уведомление о готовности. Обработчик
видит его после фиксации заказа. [Правила отправки](../20-architecture/ADR/ADR-021-order-push-queue.md).

Настройки рабочих часов и вместимости применяются только к новым заказам и
повторам. Распределение ближайшего десятиминутного окна текущего московского дня
сериализуется блокировкой singleton настроек в той же транзакции, что номер,
идемпотентность и снимки. Повтор ключа возвращает прежний заказ до выделения
нового места; при исчерпании дня возвращается `409 ORDER_CAPACITY_UNAVAILABLE`.
Отменённые и выданные заказы не занимают вместимость. Настройки не перемещают
существующие заказы и не меняют их снимки. Точная политика и разрешённые роли —
в ADR-012 и ADR-018.
