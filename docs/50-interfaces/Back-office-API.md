---
title: "API back-office"
type: interface
owner: root
last_verified: 2026-12-25
sources:
  - ../../backend/src/notifications/transport/order-reminders.controller.ts
  - ../20-architecture/ADR/ADR-012-back-office-source-contract.md
  - ../../backend/openapi/openapi.json
  - ../../backend/src/catalog/domain/product-admin.policy.ts
  - ../../backend/src/catalog/transport/admin-catalog-v3.controller.ts
  - ../../backend/src/catalog/transport/backoffice-availability-v3.controller.ts
  - ../../backend/src/catalog/transport/catalog-products-v3.controller.ts
  - ../../backend/src/orders/transport/backoffice-orders-v3.controller.ts
  - ../../backend/src/orders/transport/backoffice-orders.controller.ts
  - ../../backend/src/platform/observability/unified-exception.filter.ts
knowledge_role: implementation
scope: system
---

# API back-office

Источник HTTP-инвентаря — [OpenAPI](../../backend/openapi/openapi.json). Таблица перечисляет каждый back-office путь один раз. v2 ниже — сохранённый текущий API, не alias удалённого API.

| Метод и путь                                                                | Назначение                        | Runtime                                    |
| --------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------ |
| `GET /api/v3/backoffice/catalog`                                            | читать каталог                    | `admin-catalog-v3.controller.ts`           |
| `GET /api/v3/backoffice/catalog/images/{imageId}`                           | получить фото товара              | `admin-catalog-v3.controller.ts`           |
| `POST /api/v3/backoffice/catalog/products`                                  | создать товар                     | `catalog-products-v3.controller.ts`        |
| `PATCH /api/v3/backoffice/catalog/products/{productId}`                     | изменить товар                    | `catalog-products-v3.controller.ts`        |
| `DELETE /api/v3/backoffice/catalog/products/{productId}`                    | архивировать товар                | `catalog-products-v3.controller.ts`        |
| `POST /api/v3/backoffice/catalog/products/reorder`                          | изменить порядок товаров          | `catalog-products-v3.controller.ts`        |
| `PATCH /api/v3/backoffice/availability/price-choice/{id}`                   | изменить доступность price choice | `backoffice-availability-v3.controller.ts` |
| `GET /api/v3/backoffice/order-reminders`                                    | читать заказы, требующие внимания | `order-reminders.controller.ts`            |
| `GET /api/v3/backoffice/orders`                                             | читать очередь заказов            | `backoffice-orders-v3.controller.ts`       |
| `GET /api/v3/backoffice/orders/{orderId}`                                   | читать заказ                      | `backoffice-orders-v3.controller.ts`       |
| `POST /api/v2/backoffice/catalog/categories`                                | создать категорию                 | `catalog-categories.controller.ts`         |
| `PATCH /api/v2/backoffice/catalog/categories/{categoryId}`                  | изменить категорию                | `catalog-categories.controller.ts`         |
| `DELETE /api/v2/backoffice/catalog/categories/{categoryId}`                 | архивировать категорию            | `catalog-categories.controller.ts`         |
| `POST /api/v2/backoffice/catalog/categories/reorder`                        | изменить порядок категорий        | `catalog-categories.controller.ts`         |
| `PUT /api/v2/backoffice/catalog/categories/{categoryId}/modifier-groups`    | заменить назначения групп         | `catalog-category-modifiers.controller.ts` |
| `DELETE /api/v2/backoffice/catalog/modifier-groups/{groupId}`               | архивировать группу               | `catalog-modifiers.controller.ts`          |
| `DELETE /api/v2/backoffice/catalog/modifier-groups/options/{optionId}`      | архивировать option               | `catalog-modifiers.controller.ts`          |
| `POST /api/v2/backoffice/catalog/modifier-groups/{groupId}/options/reorder` | изменить порядок options          | `catalog-modifiers.controller.ts`          |
| `GET /api/v2/backoffice/availability`                                       | читать доступность                | `backoffice-availability.controller.ts`    |
| `PATCH /api/v2/backoffice/availability/{type}/{id}`                         | изменить доступность              | `backoffice-availability.controller.ts`    |
| `PATCH /api/v2/backoffice/service/intake`                                   | изменить приём заказов            | `backoffice-availability.controller.ts`    |
| `POST /api/v2/backoffice/orders/{orderId}/accept`                           | принять заказ                     | `backoffice-orders.controller.ts`          |
| `POST /api/v2/backoffice/orders/{orderId}/start-preparing`                  | начать готовить                   | `backoffice-orders.controller.ts`          |
| `POST /api/v2/backoffice/orders/{orderId}/mark-ready`                       | отметить готовым                  | `backoffice-orders.controller.ts`          |
| `POST /api/v2/backoffice/orders/{orderId}/issue`                            | выдать заказ                      | `backoffice-orders.controller.ts`          |

`GET /api/v2/backoffice/orders` и `GET /api/v2/backoffice/orders/{orderId}` удалены. Чтение очереди и детали существует только под v3.
Очередь отсортирована по убыванию времени создания, при совпадении времени — по возрастанию ID.

Чтение доступности и изменение приёма заказов всегда возвращают `updatedByName`.
Сервер возвращает `null`, если имя не задано или совпадает с телефоном
либо идентификатором автора. `updatedBy` хранит ID автора, `updatedAt` — время.

## Напоминания о заказах

`GET /api/v3/backoffice/order-reminders` доступен сотруднику без подписки на push.
Ответ с `Cache-Control: no-store` содержит массив записей с `orderId`, `number`,
`reason` (`confirmation` или `pickup`), `reminderNumber` и `waitMinutes` в полных минутах с оформления.
До первого события номер напоминания равен нулю. Для совместимости `critical` всегда равен
`false`, а прежнее значение `preparation` остаётся в схеме ответа.

В `GET/PUT /api/v3/backoffice/settings` администратор управляет [двумя интервалами](Push-notifications.md#напоминания-сотрудникам)
в объекте `orderReminders`. Оба поля принимают целое число секунд от 30 до 3600.

- `repeatSeconds` задаёт интервал до первого и каждого следующего повтора до подтверждения. По умолчанию 90 секунд.
- `pickupSeconds` задаёт время от однократного напоминания до начала выбранного слота. По умолчанию 120 секунд.

С версии [OpenAPI](../../backend/openapi/openapi.json) 2.12.0 PUT принимает объект из двух полей.
При пропуске `orderReminders` текущие настройки сохраняются. Сервер также принимает прежний полный
объект и возвращает совместимый ответ. Для старых записей без `repeatSeconds` интервал равен
`secondSeconds - firstSeconds`. В записях без `pickupSeconds` сервер переводит `pickupMinutes` в секунды.
Прежние клиенты видят `pickupMinutes` с округлением вверх. Если такой клиент не изменил число минут,
при сохранении остаётся точное значение в секундах. Прежние критические сроки, режимы и лимит повторов не применяются.

## Ценовые опции

`PATCH /api/v3/backoffice/availability/price-choice/{id}` требует UUID и
булево поле `isAvailable`. Ошибка UUID, декодирования параметра, разбора JSON
или проверки тела возвращает `400 VALIDATION_ERROR`. Если ценовая опция
отсутствует, сервер возвращает `404 AVAILABILITY_ITEM_NOT_FOUND`. При успехе
сервер возвращает `200` с полями `type: "price_choice"`, `id` и `isAvailable`.

В `PATCH /api/v3/backoffice/catalog/products/{productId}` элемент
`priceChoices` без `id` создаёт ценовую опцию. Каждый указанный ID должен
соответствовать уникальной неархивной опции этого товара. Временно недоступные
опции можно обновлять по ID. Регистр букв UUID при сравнении не учитывается.
Если ID повторяется, принадлежит другому товару или отсутствует среди его
неархивных опций, сервер возвращает `400 VALIDATION_ERROR` с полем
`priceChoices.<index>.id`. При ошибке разбора JSON сервер возвращает
`400 BAD_REQUEST`.

## Source API полного back-office

[ADR-012](../20-architecture/ADR/ADR-012-back-office-source-contract.md)
задаёт целевые source-политики. Ниже перечислены опубликованные в текущем
OpenAPI дополнительные операции. AppModule подключает StaffUsersModule и
ServiceSettingsModule; SourceMenuController и source-ready/reject принадлежат
существующим CatalogModule и OrdersModule. У всех новых административных
команд действуют SessionGuard/RolesGuard: users/settings/menu — Administrator,
заказы — Staff. Генерация OpenAPI не заменяет проверку фактической авторизации.

| Метод и путь                                                   | HTTP-вход                      |
| -------------------------------------------------------------- | ------------------------------ |
| `POST /api/v3/backoffice/menu/categories`                      | `SourceMenuController`         |
| `PATCH /api/v3/backoffice/menu/categories/{categoryId}`        | `SourceMenuController`         |
| `POST /api/v3/backoffice/menu/option-groups`                   | `SourceMenuController`         |
| `PATCH /api/v3/backoffice/menu/option-groups/{groupId}`        | `SourceMenuController`         |
| `POST /api/v3/backoffice/menu/option-groups/{groupId}/options` | `SourceMenuController`         |
| `PATCH /api/v3/backoffice/menu/options/{optionId}`             | `SourceMenuController`         |
| `POST /api/v3/backoffice/menu/products`                        | `SourceMenuController`         |
| `PATCH /api/v3/backoffice/menu/products/{productId}`           | `SourceMenuController`         |
| `POST /api/v3/backoffice/orders/{orderId}/ready`               | `BackofficeOrdersV3Controller` |
| `POST /api/v3/backoffice/orders/{orderId}/reject`              | `BackofficeOrdersV3Controller` |
| `GET /api/v3/backoffice/users`                                 | `StaffUsersController`         |
| `POST /api/v3/backoffice/users`                                | `StaffUsersController`         |
| `PATCH /api/v3/backoffice/users/{userId}/block`                | `StaffUsersController`         |
| `GET /api/v3/backoffice/settings`                              | `OperatingSettingsController`  |
| `PUT /api/v3/backoffice/settings`                              | `OperatingSettingsController`  |

Клиентские снимки генерируются существующей командой backend `openapi:sync`.
Ответы заказов v3 всегда содержат `pickupSlot` и `rejection`. Если окно получения
или отмена отсутствуют, соответствующее поле равно `null`. Staff-проекция
возвращает имя клиента. View-фильтр принимает `new|confirmed|ready|all`.
В модели заказов пять стадий. Публичное наличие маршрутов и схем не подтверждает
UI-приёмку, проверку конкурентных операций или development-поставку.

История заказа в back-office и ответы команд v2/v3 содержат события с `actorId`,
`actorName`, `occurredAt`, `from` и `to`. Если имя сотрудника не задано,
`actorName` равен `null`. Телефон клиента передаётся в данных клиента.

Source-сохранение категории принимает упорядоченный `optionGroupIds:uuid[]`
(при создании обязателен, при изменении отсутствие сохраняет связи, [] очищает).
Категория опций принимает `name`, `singleSelection`, необязательные `displayMode`
и `tree`. Дерево передаётся целиком. В нём `required` задаёт минимум, `sections`
описывает вложенность и общие цены, `options` содержит конечные варианты.
У существующей опции сохраняется ID. Пустая доплата передаётся как `null`.

В команде товара `optionRules` содержит только отличия. Для каждого `groupId`
доступны `include`, `exclude` и `inherit`. Поля `required` и `singleSelection`
могут быть `null`. В `options` передаются ID, `hidden` и `priceDelta`.
Необязательный `sortOrder` задаёт позицию группы внутри товара. Это уникальное
для товара целое число от 0 до 2147483647. Для `exclude` позиция запрещена.
Группы с позицией идут по её возрастанию. Затем следуют остальные группы
в порядке категории и дополнительных назначений. Каталог возвращает позиции
в `products[].optionRules[]`. Покупатель получает уже упорядоченный массив.
Пропуск `optionRules` сохраняет правила, пустой массив возвращает наследование.
[Схемы команд](../../backend/openapi/openapi.json) и
[условия совместимости](../20-architecture/ADR/ADR-012-back-office-source-contract.md#меню).

## Фото товара

В каталоге и ответе команды товара `imageId` содержит UUID или `null`.
Администратор читает фото неархивного товара через
`GET /api/v3/backoffice/catalog/images/{imageId}` в формате `image/webp`.

Для загрузки или замены фото `POST /api/v3/backoffice/menu/products` и
`PATCH /api/v3/backoffice/menu/products/{productId}` принимают
`multipart/form-data`. Поле `product` содержит JSON товара строкой, поле
`image` — один статичный JPEG, PNG или WebP до 8 МиБ и 40 Мп.
Некорректное изображение даёт 400, превышение лимита файла — 413.
Вариант `application/json` по-прежнему создаёт товар без фото и сохраняет
текущее фото при изменении. Только JSON PATCH с `removeImage: true` удаляет фото.
Замена и удаление выполняются вместе с сохранением товара.
