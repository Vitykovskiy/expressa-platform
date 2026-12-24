---
title: "API меню"
type: interface
owner: root
last_verified: 2026-12-22
sources:
  - ../../backend/openapi/openapi.json
  - ../../backend/src/catalog/transport/public-menu-v3.controller.ts
  - ../20-architecture/ADR/ADR-008-v3-catalog-orders-cutover.md
knowledge_role: implementation
scope: system
---

# API меню

Публичное меню доступно через `GET /api/v3/public/menu` без Bearer token. Ответ и точные схемы принадлежат [OpenAPI](../../backend/openapi/openapi.json), HTTP-граница — [controller](../../backend/src/catalog/transport/public-menu-v3.controller.ts).

Поле товара `imageId` содержит UUID текущего фото или `null`.
`GET /api/v3/public/menu/images/{imageId}` без авторизации возвращает
`image/webp` для товаров публичного меню, включая временно недоступные.
После замены, удаления фото или исключения товара из меню запрос по
старому UUID возвращает 404.

У товара одна цена с nullable `portionLabel` либо упорядоченные `priceChoices` с id, ценой, подписью и доступностью. Категории и модификаторы входят в публичную проекцию. `portionLabel` — текст для отображения, а не величина для расчёта.

Удалённый v2 menu/product API не имеет alias. Граница замены и удалённые поля — [ADR-008](../20-architecture/ADR/ADR-008-v3-catalog-orders-cutover.md); общая модель — [каталог](../30-domain/Catalog-and-menu.md).

Клиент запрашивает `GET /api/v3/public/menu?optionLists=true`.
Поле группы `displayMode` принимает `buttons` (отдельные опции)
или `picker` (одна раскрываемая кнопка). Без `optionLists=true` API пропускает
необязательные группы `picker`, чтобы предыдущие версии клиента
не выбирали автоматически первую платную опцию.

Меню объединяет группы категории и отдельного товара без повторов. Так
группа сладости появляется у «Какао» без изменений у соседних товаров.
Опции упорядочены
по сохранённому порядку и ID; первая текущая опция имеет isDefault=true независимо
от цены. Доступность не меняет порядок/default. Первоначальный выбор клиента —
[конфигурация товара](../30-domain/Product-configuration.md).
