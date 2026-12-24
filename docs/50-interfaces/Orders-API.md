---
title: "API заказов"
type: interface
owner: root
last_verified: 2026-12-22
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

Текущие операции: `GET /api/v3/orders`, `GET /api/v3/orders/active`, `GET /api/v3/orders/active-count`, `GET /api/v3/orders/{orderId}`, `POST /api/v3/orders`, `POST /api/v3/orders/{orderId}/repeat` и `POST /api/v3/orders/{orderId}/cancel`. Создание требует Bearer и `Idempotency-Key`. Точные тела, статусы и схемы принадлежат [OpenAPI](../../backend/openapi/openapi.json), реализация — [controller](../../backend/src/orders/transport/orders-v3.controller.ts).

В каждой позиции `POST /api/v3/orders` клиент передаёт `productId`, `quantity` от 1 до 99, массив `modifierOptionIds` и для товара с порциями `priceChoiceId`. Клиентский предел в одной позиции — 30. Общая ожидаемая сумма `expectedTotal` позволяет обнаружить изменение цены. За отсутствующую или недоступную порцию сервер возвращает `400 MENU_ITEM_UNAVAILABLE` с её идентификатором.

`POST /api/v3/orders` принимает необязательное поле `comment` для всего заказа.
Допустима строка до 300 символов без нулевого символа. Сервер убирает
пробелы по краям и считает пустую строку отсутствием комментария. Непустой
текст входит в проверку идемпотентности. В ответах v3 с данными заказа
покупатель и сотрудник получают сохранённый текст либо `null`.

Checkout and direct repeat return `403 CUSTOMER_ORDER_BLOCKED` with
`details: null` when the account cannot place a new order. No moderation reason
is exposed. A matching idempotent retry still returns the original order and
a mismatch remains `409 IDEMPOTENCY_KEY_REUSED`. The restriction leaves
customer session, order reads and eligible cancellation available.

`POST /api/v3/orders/{orderId}/cancel` требует customer Bearer и не требует
тела запроса. Ответ `200` содержит детали отменённого заказа. Некорректный UUID
даёт `400 VALIDATION_ERROR`. Чужой и отсутствующий заказ дают одинаковый
`404 ORDER_NOT_FOUND`. Если свой заказ уже отменён или принят, сервер
возвращает `409 ORDER_STAGE_CONFLICT`. После неизвестного исхода или конфликта
клиент перечитывает детали перед новой попыткой.

`GET /api/v3/orders/active` возвращает массив собственных активных заказов. Необязательный `tracked` содержит UUID ранее активных заказов через запятую. Сервер включает их в тот же массив после выдачи или отмены. Чужих заказов в ответе нет. Неверный UUID даёт `400 VALIDATION_ERROR`. Клиент обновляет карточки по ID, исключает завершённые заказы из следующего опроса и вычисляет счётчик из ответа. Курсор истории сохраняется.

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

`GET /api/v3/backoffice/orders` принимает необязательный `date` в формате `YYYY-MM-DD`. В выборку попадают заказы от начала этой московской даты до начала следующей. Заказ ровно в полночь относится к новому дню. Без `date` доступны все даты. Несуществующая дата возвращает `400 VALIDATION_ERROR`.

Очередь и детали читаются через `GET /api/v3/backoffice/orders` и `GET /api/v3/backoffice/orders/{orderId}`. Рабочий UI отправляет `accept` и `issue` по v2, а `ready` и `reject` по v3. Пути клиента определены в [константах заказов](../../back-office/src/modules/orders/orders.constants.ts). Опубликованные операции перечислены в [OpenAPI](../../backend/openapi/openapi.json). Владельцы правил доступа и переходов — [staff API](Back-office-API.md) и [жизненный цикл](../30-domain/Order-lifecycle.md).

### Administrator customer order history

`GET /api/v3/backoffice/orders/by-customer/{customerId}` requires Administrator
Bearer and a customer account UUID. It returns `200 {orders, nextCursor}` with
up to 20 orders, newest first by `createdAt` and ID. The optional `cursor` is
the preceding page's opaque `nextCursor`. A valid account UUID with no orders
returns an empty page. An invalid UUID, invalid or repeated cursor, or unknown
query field returns `400 VALIDATION_ERROR`.

Each order contains `id, number, createdAt, stage, total, rejected, items`.
Items contain the purchased `productName, quantity, lineTotal` from the stored
order. Totals are in whole rubles. A rejected order keeps its stored stage.
The administrator [customer profile](Authentication-API.md#административные-проекции-и-команды)
supplies the account identity.

Граница удалённых v2 операций — [ADR-008](../20-architecture/ADR/ADR-008-v3-catalog-orders-cutover.md). Использование `/repeat` конкретным UI проверяйте по [сценарию front-office](../../front-office/docs/30-features/Orders.md).
