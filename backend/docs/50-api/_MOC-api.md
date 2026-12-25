---
title: "HTTP-запрос через backend"
type: moc
area: backend
status: current
owner: backend
last_verified: 2026-12-25
sources:
  - ../../src/notifications/transport/order-reminders.controller.ts
  - ../../src/platform/observability/unified-exception.filter.ts
knowledge_role: navigation
scope: backend
---

# HTTP-запрос через backend

[Карта API](INDEX.md) ведёт к [OpenAPI](../../openapi/openapi.json): это полный перечень методов, путей, ролей и схем. Эта нота связывает транспортную границу с её предметными владельцами.

| Область                           | Предметный владелец                                 | HTTP-вход                                                                                                                                                                                                                                        |
| --------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OTP, сессия, текущий пользователь | [Auth](../30-domains/Auth.md)                       | [AuthController](../../src/auth/transport/auth.controller.ts), [MeController](../../src/auth/transport/me.controller.ts)                                                                                                                         |
| Публичное меню и каталог          | [Catalog](../30-domains/Catalog.md)                 | [Публичное меню](../../src/catalog/transport/public-menu-v3.controller.ts), [admin read](../../src/catalog/transport/admin-catalog-v3.controller.ts), [product commands](../../src/catalog/transport/catalog-products-v3.controller.ts)          |
| Категории и модификаторы          | [Catalog](../30-domains/Catalog.md)                 | [Категории](../../src/catalog/transport/catalog-categories.controller.ts), [модификаторы](../../src/catalog/transport/catalog-modifiers.controller.ts), [назначение групп](../../src/catalog/transport/catalog-category-modifiers.controller.ts) |
| Заказы покупателя и сотрудника    | [Orders](../30-domains/Orders.md)                   | [Customer](../../src/orders/transport/orders-v3.controller.ts), [staff reads](../../src/orders/transport/backoffice-orders-v3.controller.ts), [staff transitions](../../src/orders/transport/backoffice-orders.controller.ts)                    |
| Push-привязки                     | [Notifications](../30-domains/Notifications.md)     | [Controller](../../src/notifications/transport/push-subscriptions.controller.ts)                                                                                                                                                                 |
| Health                            | [Операции](../60-operations/Run-and-environment.md) | [Health controller](../../src/platform/health/health.controller.ts)                                                                                                                                                                              |

Source-операции полного back-office:

- [SourceMenuController](../../src/catalog/transport/source-menu.controller.ts)
  адаптирует короткие формы к атомарным сценариям каталога, сохраняя старые API.
- [StaffUsersController](../../src/staff-users/transport/staff-users.controller.ts)
  публикует список, создание, роль и блокировку; правила — в
  [Auth](../30-domains/Auth.md).
- [OperatingSettingsController](../../src/service-settings/transport/operating-settings.controller.ts)
  читает и сохраняет часы и вместимость; политика будущего распределения —
  в [Orders](../30-domains/Orders.md).
- [Staff v3](../../src/orders/transport/backoffice-orders-v3.controller.ts)
  принимает ready/reject и view-фильтры. Пять стадий, snapshots и прежние
  v2-команды сохранены.

`SessionGuard` проверяет защищённую сессию; отдельные guards определяют роли. [Session guard](../../src/auth/transport/session.guard.ts). Ошибки нормализует [filter](../../src/platform/observability/unified-exception.filter.ts) в [HTTP DTO](../../src/platform/observability/http-error.dto.ts). Межконтурное описание — [модель ошибок](../../../docs/50-interfaces/Error-model-and-idempotency.md).

Push association проверяет текущую сессию, рабочий доступ и блокировку
в одной транзакции с решением и записью. Политика `CustomerOrStaff`,
проверка proof/version, порядок блокировок и пределы доставки описаны
в [Notifications](../30-domains/Notifications.md#атомарная-авторизация-association).
Эта реализация и описание OpenAPI не являются доказательством всех конкурентных
порядков или нативной доставки в браузер.

Доступность и явный выбор customer-окна: [контракт](Customer-pickup-slots.md).

Для истории покупателя служит `GET /api/v3/orders/active`, для выбора
дня в очереди сотрудников — параметр `date` у `GET /api/v3/backoffice/orders`.
[Параметры и ответы](../../../docs/50-interfaces/Orders-API.md).

## Имя покупателя

[MeController](../../src/auth/transport/me.controller.ts) различает первую регистрацию
и [смену имени через PATCH /api/v2/me](../../../docs/50-interfaces/Authentication-API.md#смена-имени-покупателя).
Обе команды возвращают профиль текущей сессии.

## Версия сервера

`GET /api/v2/public/version` возвращает `200`, JSON `{"version":"<версия>"}`
и `Cache-Control: no-store`. Источник значения — манифест backend в
собранном приложении. Запрос не требует сессии и не обращается к БД.
Версия HTTP-контракта указана отдельно в `info.version` OpenAPI.
[Контроллер](../../src/platform/http/public-version.controller.ts).

## Напоминания о заказах

`GET /api/v3/backoffice/order-reminders` возвращает список требующих внимания заказов
для действующей сессии сотрудника. [Контроллер](../../src/notifications/transport/order-reminders.controller.ts)
не меняет заказ или подписку. Управлять интервалами в `/api/v3/backoffice/settings`
может администратор. Для настройки достаточно передать в `orderReminders` два целых числа,
`repeatSeconds` и `pickupSeconds`. См. [поля ответа и ограничения](../../../docs/50-interfaces/Back-office-API.md#напоминания-о-заказах)
и [правила доставки](../30-domains/Notifications.md#напоминания-сотрудникам).
