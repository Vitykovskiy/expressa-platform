---
title: "API заказов"
type: interface
owner: root
last_verified: 2026-09-20
sources:
  - ../../backend/openapi/openapi.json
  - ../../backend/src/orders/transport/orders-v3.controller.ts
  - ../../back-office/src/modules/orders/orders.constants.ts
  - ../20-architecture/ADR/ADR-008-v3-catalog-orders-cutover.md
knowledge_role: implementation
scope: system
---

# API заказов

## Покупатель

Текущие операции: `GET /api/v3/orders`, `GET /api/v3/orders/active-count`, `GET /api/v3/orders/{orderId}`, `POST /api/v3/orders`, `POST /api/v3/orders/{orderId}/repeat` и `POST /api/v3/orders/{orderId}/cancel`. Создание требует Bearer и `Idempotency-Key`. Точные тела, статусы и схемы принадлежат [OpenAPI](../../backend/openapi/openapi.json), реализация — [controller](../../backend/src/orders/transport/orders-v3.controller.ts).

`POST /api/v3/orders/{orderId}/cancel` требует customer Bearer и не требует
тела запроса. Ответ `200` содержит детали отменённого заказа. Некорректный UUID
даёт `400 VALIDATION_ERROR`. Чужой и отсутствующий заказ дают одинаковый
`404 ORDER_NOT_FOUND`. Если свой заказ уже отменён или принят, сервер
возвращает `409 ORDER_STAGE_CONFLICT`. После неизвестного исхода или конфликта
клиент перечитывает детали перед новой попыткой.

`GET /api/v3/orders/active-count` возвращает `{ count }` для текущего
покупателя. Считаются оформленные, принятые, готовящиеся и готовые к выдаче
заказы. Отклонённые и выданные исключаются. Ответ не кешируется и не
зависит от пагинации истории.

`GET /api/v3/orders` возвращает до 20 собственных заказов от новых к старым.
Первый запрос отправляется без `cursor`. Для следующего передайте предыдущий
`nextCursor` без преобразования. Когда `nextCursor` равен `null`, история
прочитана полностью. Некорректный `cursor` получает `400 VALIDATION_ERROR`.

Не переносите поля снимка в запрос создания: запрос, ответ и сохранённая позиция — разные схемы. Правила суммы и повторов — [ошибки / идемпотентность](Error-model-and-idempotency.md), данные истории — [снимки](../30-domain/Order-snapshots.md).

## Сотрудник

Очередь и детали читаются через `GET /api/v3/backoffice/orders` и `GET /api/v3/backoffice/orders/{orderId}`. Рабочий UI отправляет `accept` и `issue` по v2, а `ready` и `reject` по v3. Пути клиента определены в [константах заказов](../../back-office/src/modules/orders/orders.constants.ts). Опубликованные операции перечислены в [OpenAPI](../../backend/openapi/openapi.json). Владельцы правил доступа и переходов — [staff API](Back-office-API.md) и [жизненный цикл](../30-domain/Order-lifecycle.md).

Граница удалённых v2 операций — [ADR-008](../20-architecture/ADR/ADR-008-v3-catalog-orders-cutover.md). Использование `/repeat` конкретным UI проверяйте по [сценарию front-office](../../front-office/docs/30-features/Orders.md).
