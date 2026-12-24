---
title: "Состояние приложения и API"
type: architecture
owner: front-office
last_verified: 2026-12-24
sources:
  - ../../src/app/plugins.ts
  - ../../src/entities/customer/model/cart.store.ts
  - ../../src/entities/customer/model/cart-selection.ts
  - ../../contracts/openapi.json
  - ../../src/shared/api/public-menu.api.ts
  - ../../src/shared/api/orders.api.ts
  - ../../src/entities/customer/model/session.store.ts
knowledge_role: implementation
scope: front-office
---

# Состояние приложения и API

Клиент использует v3 публичное меню и customer-заказы. Auth и push остаются в v2 для путей, присутствующих в [OpenAPI-снимке](../../contracts/openapi.json). Граница реализации: [public-menu API](../../src/shared/api/public-menu.api.ts), [orders API](../../src/shared/api/orders.api.ts), [session store](../../src/entities/customer/model/session.store.ts).

[При запуске](../../src/app/plugins.ts) приложение создаёт один HTTP-клиент. Компоненты получают его через `apiClientKey`, а хранилища Pinia используют `$api.auth`, `$api.menu`, `$api.orders` и `$api.push`. За получение и обновление токена для защищённых запросов отвечает хранилище сессии.

[Корзина](../../src/entities/customer/model/cart.store.ts) сохраняет под ключом `expressa.customer.cart.v3` идентификаторы товара, выбранного размера и опций, а также количество. При восстановлении [выбор сопоставляется с меню](../../src/entities/customer/model/cart-selection.ts). В памяти строка хранит цену единицы с опциями и количество. Сумма вычисляется при показе и оформлении. Старый формат полной строки читается при восстановлении и переводится в текущий формат.

Различайте наличие endpoint в снимке и вызов из клиента: фактические операции и локальный повтор заказа описаны в [контуре](../00-meta/Scope.md) и [заказах](../30-features/Orders.md).
