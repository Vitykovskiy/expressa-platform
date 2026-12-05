---
title: "E04 — Телефонная авторизация и доступ"
type: index
owner: root
knowledge_role: navigation
scope: system
---

# E04 — Телефонная авторизация и доступ

[К backlog](../INDEX.md).

Статус: complete.

E04 реализует основу аутентификации, сессии и доступа. Бизнес-обработчики
меню, заказа и доступности остаются в эпиках [E06](../E06/backend/BL-0083.md),
[E07: customer-сессия для `POST /orders`](../E07/front-office/BL-0106.md) и
[E07: серверная проверка заказа](../E07/backend/BL-0099.md),
[E08](../E08/backend/BL-0115.md), [E10](../E10/backend/BL-0132.md) и
[E11](../E11/backend/BL-0138.md).

## [backend](backend/INDEX.md)

| Карточка                         | Статус   | Доказательство                                                                                        |
| -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------- |
| [BL-0060.md](backend/BL-0060.md) | complete | [Миграция auth-схемы](../../../../backend/schema.sql)                                                 |
| [BL-0061.md](backend/BL-0061.md) | complete | [Политика OTP и тесты](../../../../backend/src/auth/domain/otp-policy.spec.ts)                        |
| [BL-0062.md](backend/BL-0062.md) | complete | [OpenAPI auth-маршрутов](../../../../backend/openapi/openapi.json)                                    |
| [BL-0063.md](backend/BL-0063.md) | complete | [SMS.RU-адаптер](../../../../backend/src/auth/adapters/sms-ru-sms.sender.ts)                          |
| [BL-0064.md](backend/BL-0064.md) | complete | [Проверка текущей сессии](../../../../backend/src/auth/application/get-current-user.use-case.spec.ts) |
| [BL-0065.md](backend/BL-0065.md) | complete | [Refresh-сессия и тесты](../../../../backend/src/auth/application/refresh-session.use-case.spec.ts)   |
| [BL-0066.md](backend/BL-0066.md) | complete | [Guard ролей](../../../../backend/src/auth/transport/roles.guard.ts)                                  |

## [front-office](front-office/INDEX.md)

| Карточка                              | Статус   | Доказательство                                                                            |
| ------------------------------------- | -------- | ----------------------------------------------------------------------------------------- |
| [BL-0067.md](front-office/BL-0067.md) | complete | [Клиент auth API](../../../../front-office/src/shared/api/auth.api.ts)                    |
| [BL-0068.md](front-office/BL-0068.md) | complete | [Состояние сессии](../../../../front-office/src/entities/customer/model/session.store.ts) |
| [BL-0069.md](front-office/BL-0069.md) | complete | [Состояние сессии](../../../../front-office/src/entities/customer/model/session.store.ts) |
| [BL-0070.md](front-office/BL-0070.md) | complete | [Guard маршрутов customer](../../../../front-office/src/app/router.ts)                    |

## [back-office](back-office/INDEX.md)

| Карточка                             | Статус                | Доказательство                                                      |
| ------------------------------------ | --------------------- | ------------------------------------------------------------------- |
| [BL-0071.md](back-office/BL-0071.md) | требования версии 2.0 | [Контракт нового клиента](../../../50-interfaces/Back-office-UI.md) |
| [BL-0072.md](back-office/BL-0072.md) | требования версии 2.0 | [Контракт нового клиента](../../../50-interfaces/Back-office-UI.md) |
| [BL-0073.md](back-office/BL-0073.md) | требования версии 2.0 | [Контракт нового клиента](../../../50-interfaces/Back-office-UI.md) |

Прежние specs guard ролей, session store и router отсутствуют в текущем
дереве. Ссылки выше ведут к действующим реализациям.

## quality

| Карточка                         | Статус   | Доказательство                                                                        |
| -------------------------------- | -------- | ------------------------------------------------------------------------------------- |
| [BL-0074.md](quality/BL-0074.md) | complete | [Ручная приёмка пользовательских потоков](../../../95-testing/Mandatory-scenarios.md) |

Прежние отметки завершения эпика не подтверждают готовность нового back-office.
Его критерии определены [ADR-011](../../../20-architecture/ADR/ADR-011-back-office-clean-slate.md).
