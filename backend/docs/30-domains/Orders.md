---
title: "Заказы"
type: domain
owner: backend
last_verified: 2026-12-22
sources:
  - ../../openapi/openapi.json
  - ../../src/orders/transport/orders-v3.controller.ts
  - ../../src/orders/transport/backoffice-orders-v3.controller.ts
  - ../../src/orders/transport/backoffice-orders.controller.ts
knowledge_role: implementation
scope: backend
---

# Заказы

Создание, чтение, повтор и отмена customer-заказа, а также чтение очереди / деталей staff-заказа работают в v3. Четыре перехода сотрудника `accept`, `start-preparing`, `mark-ready`, `issue` остаются текущими v2 API. Методы и схемы принадлежат [OpenAPI](../../openapi/openapi.json), граница версий — [ADR-008](../../../docs/20-architecture/ADR/ADR-008-v3-catalog-orders-cutover.md).

Владельцы HTTP-границы: [customer orders](../../src/orders/transport/orders-v3.controller.ts), [staff reads](../../src/orders/transport/backoffice-orders-v3.controller.ts), [staff transitions](../../src/orders/transport/backoffice-orders.controller.ts). Общие инварианты: [жизненный цикл](../../../docs/30-domain/Order-lifecycle.md), [снимки](../../../docs/30-domain/Order-snapshots.md), [идемпотентность](../../../docs/50-interfaces/Error-model-and-idempotency.md).

Покупатель отменяет свой непринятый заказ через `cancel`. В одной
транзакции backend блокирует принадлежащую покупателю строку, записывает
метаданные отмены и аудирует действие `customer_cancel` с автором и идентификатором
запроса. Используются существующие поля отмены заказа.
[Правила отмены](../../../docs/30-domain/Order-lifecycle.md#отмена-покупателем).

## Чтение списка и количество

[API заказов](../../../docs/50-interfaces/Orders-API.md) ограничивает новую
строку заказа диапазоном 1–99 единиц. Клиент запрашивает активные заказы
и последние состояния ранее активных заказов одним `GET /api/v3/orders/active`.
Запрос ограничен владельцем сессии. Составы загружаются для всего набора.
Очередь сотрудника принимает `date` и сравнивает время создания с границами
московского дня. Поиск по номеру в интерфейсе не передаёт `date`.

## Полный source-контракт

[ADR-012](../../../docs/20-architecture/ADR/ADR-012-back-office-source-contract.md)
задаёт добавочные v3 `ready` / `reject`, фильтр `view` и настоящие поля
`customer.name`, `pickupSlot`, `rejection`. Сотрудник может отменить заказ через `reject` до выдачи. Отмена сохраняет
достигнутую стадию и события и закрывает дальнейшие действия. Старые переходы
v2 сохранены. `stage` вместе с `view` недопустим; `new`, `confirmed`, `ready`
исключают отменённые,
`all` включает все терминальные записи.

Administrator получает и сохраняет часы и вместимость через
`/api/v3/backoffice/settings`. Массив `weeklyHours` содержит семь интервалов `HH:mm` от понедельника до воскресенья. Вместимость — положительное целое число, окно длится десять минут. Для каждого дня `opensAt < closesAt`, часы
относятся к `Europe/Moscow`.
Сохранение и аудит атомарны, с автором и requestId. Audit UUID singleton
настроек имеет постоянное значение `00000000-0000-4000-8000-000000000001`
в отдельном entity_type `service_operating_settings`; это идентичность аудита,
не новый ключ таблицы.

Creation без выбранного времени и repeat распределяют ближайшее свободное окно в текущем московском дне,
используя блокировку строки настроек и отдельное чтение занятых окон после
получения блокировки. Вне часов или при заполнении дня —
`409 ORDER_CAPACITY_UNAVAILABLE`; исходный идемпотентный replay доступен
без нового выделения места. Денежная ревалидация и снимки сохранены.

Новые API публикуются интеграционным владельцем в OpenAPI после сборки модулей.
Эта нота не подтверждает завершение интеграции, runtime или независимую приёмку.

## Выбор покупателем

Добавочный [customer pickup API](../50-api/Customer-pickup-slots.md) реализует [ADR-018](../../../docs/20-architecture/ADR/ADR-018-customer-pickup-selection.md). Явное время проверяется в той же транзакции и под той же блокировкой настроек, что автоматический выбор. GET читает согласованный snapshot без резервирования. Сохранённые окна и повтор исходного ключа не перераспределяются.
