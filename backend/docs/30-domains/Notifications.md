---
title: "Push-привязки"
type: domain
owner: backend
last_verified: 2026-10-21
sources:
  - ../../src/notifications/transport/push-subscriptions.controller.ts
  - ../../openapi/openapi.json
  - ../../src/auth/transport/roles.guard.ts
  - ../../src/notifications/application/manage-push-subscription.use-case.ts
  - ../../src/notifications/adapters/postgres-push-subscription.repository.ts
  - ../../src/notifications/application/send-order-push.use-case.ts
knowledge_role: implementation
scope: backend
---

# Push-привязки

Текущий v2 push API содержит public key, inspect и версионируемую association через `PUT` / `DELETE`. Прямые маршруты записи / удаления subscription отсутствуют. Владельцы: [controller](../../src/notifications/transport/push-subscriptions.controller.ts) и [OpenAPI](../../openapi/openapi.json).

## Доступ и владение

Все маршруты требуют действующей Bearer-сессии. Public key не ограничен ролью;
inspect и association `PUT` / `DELETE` используют политику `CustomerOrStaff`.
Она допускает клиентскую сессию до и после регистрации или рабочую сессию
баристы либо администратора с включённым доступом. Источник проверки —
[RolesGuard](../../src/auth/transport/roles.guard.ts), контекст берётся из доверенного `CurrentAuth`.

[ManagePushSubscriptionUseCase](../../src/notifications/application/manage-push-subscription.use-case.ts)
применяет общий алгоритм proof/version в обоих контекстах. При `enable` expectedVersion должен быть null: создаётся
свободный endpoint либо возвращается версия существующей точной собственной
привязки. Чужой endpoint или несовпадение proof дают `409`. При `transfer` нужны
ненулевая ожидаемая версия и точные endpoint/декодированные ключи; совпавшая
собственная привязка остаётся без изменения версии. Staff получает `409` при любом чужом владельце. В клиентском контексте
перенос возможен только для клиентской привязки. SQL записи проверяет
прежнего владельца, версию и контекст привязки. Решение выполняется внутри приведённого ниже
атомарного протокола повторной авторизации.

Inspect возвращает `none` / `current` / `other` и nullable version, без чужого ID
или роли. `DELETE` требует точные собственные endpoint/ключи/версию; отсутствие
привязки даёт `204`, несовпадение — `409`. Валидация HTTPS/ключей/UUID,
HTTP-статусы и error envelope сохраняются; точные схемы принадлежат OpenAPI.

## Получатели нового заказа

[findForStaff](../../src/notifications/adapters/postgres-push-subscription.repository.ts)
выбирает staff-подписки незаблокированных сотрудников с включённым рабочим доступом. Это соответствует
[матрице ролей](../../../docs/10-overview/Roles-and-access.md). Customer-получатели
остаются отдельным выбором по владельцу заказа.
[Создание заказа](../../src/orders/application/create-order.use-case.ts)
начинает best-effort асинхронную отправку после сохранения нового, неповторного
заказа. [Sender use case](../../src/notifications/application/send-order-push.use-case.ts)
сохраняет title/body/orderId и при `404` / `410` удаляет только выбранный
versioned snapshot. Рабочий доступ проверяется при выборе получателей; уже выбранная
отправка может завершиться после logout или смены роли. Гарантированная доставка,
exactly-once и немедленный отзыв отправки не заявлены.

[WebPushSender](../../src/notifications/adapters/web-push.sender.ts) сохраняет
подготовку зашифрованного сообщения и VAPID в SDK. На этапе отправки
[адаптер назначения](../../src/notifications/adapters/web-push-destination.ts)
допускает прямое HTTPS-соединение с публичным адресом. TLS проверяет сертификат
назначения. Перенаправления не выполняются. Попытка ограничена пятью секундами,
включая разрешение адреса, установление соединения и получение полного ответа. Истечение срока или ошибка транспорта
завершают попытку без удаления подписки. Только полный ответ внешней службы
с `404` или `410` запускает удаление выбранной версии. Это граница приложения,
внешние сетевые ограничения и реальная доставка отдельно не подтверждены.

Семантика привязки и удаления при logout принадлежит [ADR-009](../../../docs/20-architecture/ADR/ADR-009-explicit-logout-push-contract.md). Эта серверная граница не подтверждает доставку push в браузер; общий вход — [push-контракт](../../../docs/50-interfaces/Push-notifications.md).

## Отмена заказа сотрудником

Команда отмены из [ADR-012](../../../docs/20-architecture/ADR/ADR-012-back-office-source-contract.md)
после commit отправляет покупателю best-effort сообщение об отмене с сохранённой
причиной. `REJECTED` существует только как тип push-события, не как значение
`order_stage`. Остальные права и владение push остаются прежними.

## Атомарная авторизация association

Сервер берёт идентификаторы учётной записи и сессии из `CurrentAuth`.
В одной транзакции с записью привязки он проверяет актуальные сведения
об учётной записи, сессии и рабочем доступе в PostgreSQL. Порядок
блокировок: общий membership advisory lock из staff-users → относящиеся
пользователи по возрастанию UUID → текущая сессия → endpoint подписки.
Membership lock сохраняет совместимость с порядком actor/target в
административных командах; refresh блокирует user перед session, logout —
session перед subscription. Чтение владельца для выбора блокируемых
пользователей выполняется после membership lock и повторяется после блокировки
endpoint; изменение или удаление владельца не разрешает захват новой роли.

Перед решением проверяются текущая учётная запись, контекст сессии и её
принадлежность, отсутствие блокировки и рабочий доступ для staff, отсутствие отзыва и фактический
срок действия. Проверка собственного идемпотентного успеха находится в той же
транзакции. Перенос из другой учётной записи возможен только в customer-контексте
для customer-привязки под блокировкой её владельца. Proof, версия,
CAS и уникальность endpoint сохранены. Отсутствующий внутренний контекст
не превращается в разрешение: производственный путь отклоняет его.

Для staff, если блокировка/смена роли выигрывает первой, последующая association видит
отказ; если association выигрывает первой, следующая блокировка отзывает
сеансы и удаляет связь. Customer ordering restrictions preserve associations
and delivery for existing orders. Выбор staff-получателей исключает blocked
аккаунты и отключённых сотрудников. Это не отзывает уже выбранную или
отправленную push. Наблюдение конкурентного HTTP-поведения и независимая
security-приёмка принадлежат интеграционному этапу.
