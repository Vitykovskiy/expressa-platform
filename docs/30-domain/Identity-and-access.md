---
title: "Идентификация и доступ"
type: domain
owner: root
last_verified: 2026-12-20
sources:
  - ../20-architecture/ADR/ADR-017-account-memberships-and-session-context.md
  - ../20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md
  - ../../backend/src/auth/domain/otp-policy.constants.ts
  - ../../backend/src/auth/transport/auth.controller.ts
  - ../../backend/schema.sql
knowledge_role: requirements
scope: system
---

# Идентификация и доступ

Модель полномочий из [ADR-017](../20-architecture/ADR/ADR-017-account-memberships-and-session-context.md)
использует раздельные аккаунты клиента и сотрудника по [ADR-019](../20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md).
Транспорт принадлежит
[Authentication API](../50-interfaces/Authentication-API.md), поля хранения —
[данным backend](../../backend/docs/40-data/PostgreSQL-and-migrations.md).

## Аккаунт и участия

Пара «нормализованный телефон E.164, контекст аккаунта» определяет аккаунт со
стабильным `users.id`. При одинаковом телефоне клиент и сотрудник имеют разные
ID. Аккаунт `customer` может получить одно customer-участие, аккаунт `staff` —
одно employee-участие. Зарегистрированный клиент попадает в «Клиенты» и может
оформлять, читать и повторять свои заказы. У сотрудника всегда есть роль
`barista|administrator`, в том числе при отключённом рабочем доступе.

Каждый аккаунт хранит собственное имя. `null` допустим для OTP, CLI и bootstrap.
При первой регистрации клиент вводит имя независимо от имени сотрудника с тем
же телефоном. Отличающееся предварительно сохранённое имя в том же аккаунте
даёт `USER_NAME_CONFLICT`. Повтор регистрации возвращает сохранённый профиль.
Конкурентные регистрации сходятся к первому завершению. Добавление employee
заполняет отсутствующее имя staff-аккаунта и явно отклоняет конфликт с его
существующим именем. Заказы, снимки, события и ключи идемпотентности сохраняют
ID исходного customer-аккаунта.

## OTP и ограничения выдачи

OTP нормализует российский телефон в E.164, принимает шесть цифр, действует
пять минут и допускает пять попыток. На номер один открытый challenge во всей
системе, без отдельных SMS-каналов приложений. До истечения cooldown повторная
выдача ограничена, в том числе после перезагрузки страницы или из другого
клиента. Формат ответа и условия раскрытия остатка cooldown определяет
[API аутентификации](../50-interfaces/Authentication-API.md#otp-токены-и-cookie).
Параллельная выдача сериализуется. Продолжение входа по номеру открывает
тот же действующий код в любом офисе и любой вкладке. Срок и счётчик попыток
сохраняются. Через 60 секунд можно явно запросить новый код. Истечение
таймера само по себе ничего не отправляет. Продолжение входа не расходует
квоту отправки и доступно даже при её исчерпании.

После успешной проверки или разрешённой повторной отправки прежний код
теряет силу. После успеха или пяти неверных попыток новый код можно запросить
сразу, если осталась часовая квота.
Отдельный security throttle учитывает номер, проверенный адрес источника и
общий SMS-бюджет в часовом окне. Отказ по UX cooldown бюджет не расходует;
исчерпание возвращает остаток окна. Локальный отказ до обращения к провайдеру
не создаёт challenge, не закрывает предыдущий и учитывается только в лимите
источника. Если после обращения к провайдеру неизвестно, принята ли отправка,
выдача учитывается в лимитах, а полученный код можно подтвердить до истечения
challenge. Staff-аккаунт с блокировкой получает обычный отказ проверки OTP без
раскрытия наличия или статуса аккаунта. Ограничение заказов клиента сохраняет
доступ к входу.

## Контекст и политики

Контекст сессии `customer|staff` совпадает с контекстом аккаунта и фиксируется при
создании. Оба приложения передают обязательный `context` при проверке OTP.
Проверка OTP может создать аккаунт только в контексте `customer`. В контексте
`staff` верный код даёт `401 ACCESS_DENIED`, если аккаунт отсутствует, заблокирован
или у него нет включённого employee-участия. Сессия и refresh cookie при отказе
не выдаются. Формат запроса и ошибок определяет
[Authentication API](../50-interfaces/Authentication-API.md).

Access JWT сохраняет `aud/iss/sub/sid/iat/exp`, где `sub=users.id`,
`sid=sessions.id`; доверенной роли или выбираемых клиентом capabilities нет.
SessionGuard проверяет соответствие subject/session, срок, отзыв, глобальную
блокировку staff-аккаунта и читает актуальные участия/рабочий доступ из БД. Контекст не
перевычисляется. Обязательные политики после этой проверки:

| Политика               | Условие                                                                                                     |
| ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Customer               | customer-контекст и завершённое customer-участие                                                            |
| Staff                  | staff-контекст и включённое employee-участие                                                                |
| Administrator          | Staff с ролью administrator                                                                                 |
| CustomerOrStaff        | аутентифицированный customer-контекст, в том числе до регистрации, либо Staff с включённым рабочим доступом |
| Регистрация            | customer-контекст; предварительное customer-участие не требуется                                            |
| `/me`, refresh, logout | действующая сессия; особые правила logout описаны отдельно                                                  |

Клиенты используют контекст и участия. Staff-токен не получает
customer-заказы/регистрацию, customer-токен
не получает staff API даже у одного человека. Потеря administrator очищает
admin-owned клиентское состояние, даже если staff-сеанс ещё действителен.

Access token хранится в памяти, refresh — host-only HttpOnly Strict cookie.
Независимые восстанавливаемые customer/staff-сессии поддерживаются только на
разных same-origin app hosts с собственными `/api/v2` и `/api/v3` proxy.
Разные порты одного host не изолируют cookie; общий API host/один host не
обещает независимых сессий. Refresh ротирует credential, сохраняет контекст и
не оживляет отозванную сессию. [Сроки и условия восстановления](../50-interfaces/Authentication-API.md#сроки-и-восстановление-сеанса).

## Рабочий доступ и глобальная блокировка

Enrollment находит либо создаёт staff-аккаунт по телефону и присоединяет
employee в одной административной транзакции. Существующий employee, включая
отключённого, даёт конфликт телефона. Для восстановления доступа применяется
отдельная access-команда. Блокировка staff-аккаунта запрещает enrollment и
восстановление рабочего доступа до явной разблокировки. Ошибки определены
HTTP-контрактом.

Смена staff-роли сохраняет рабочий доступ. Окончание работы оформляется как
`enabled=false`. Employee, его роль и аудит сохраняются.
Повторное включение не восстанавливает сессии или подписки. Реальная смена роли
и оба перехода рабочего доступа атомарно отзывают все STAFF-сессии и удаляют
только STAFF push-привязки цели. Enrollment также отзывает все существующие
STAFF-сессии и удаляет STAFF push-привязки этого аккаунта в той же транзакции.

The published users block command revokes sessions and removes push
associations when it blocks a staff account. Unblocking permits a fresh staff
sign-in. The employee work-access command remains separate.

For a customer account, the same command restricts only admission of new
orders. Customers keep sign-in, registration, session refresh, existing order
access and notifications. Previously revoked sessions and deleted associations
stay revoked or deleted. A new customer block requires a trimmed nonblank
reason under the target lock. Each real block or unblock writes one audit event
with actor and time. A separate employee account on the same phone is unaffected.

Причина ограничения заказов и история блокировок — внутренние данные.
Они доступны только администратору в карточке клиента в back-office.
Клиентские ответы API, сообщения интерфейса и уведомления не должны содержать
причину или историю блокировок. При отказе в новом заказе клиенту доступно
общее сообщение об ограничении.

Повтор команды с уже сохранённым значением роли сотрудника, рабочего доступа
или блокировки аккаунта не создаёт запись аудита и не повторяет отзыв.

Каждая HTTP-команда проверяет активного administrator и действующую actor-сессию
повторно внутри транзакции. Запрещены self-disable, self-global-block,
self-demotion и лишение последнего глобально незаблокированного включённого
administrator. Подсчёт использует рабочую роль, рабочий доступ и блокировку
аккаунта. Actor и subject — стабильные account IDs; requestId проверен сервером.
Нет client-supplied actor, удаления участия или отдельного HR lifecycle.

## Транзакции и блокировки

Изменения состава администраторов сериализуются существующей advisory lock
`expressa:staff-users:membership`. Для staff/global-access/push порядок таков:
сначала membership advisory lock, затем участвующие users по ID, строки участий,
сессии, push-привязки. OTP, регистрация и refresh берут account перед
membership/session и никогда не берут advisory lock после account lock.
Под блокировками повторно проверяются account, полномочия и session ownership,
context/activity. Бизнес-запись, аудит и отзыв фиксируются либо откатываются
вместе. SMS/push-внешние эффекты не выполняются внутри незавершённой транзакции.

## Push и logout

Контекст привязки выводится из проверенной сессии, не принимается как grant
из запроса. В существующей push-транзакции заново проверяются account/session
и текущее employee-участие. Customer-контекст для v2 inspect/association/delete
требует действующую сессию. Регистрация и доступ к новым заказам на push не влияют.
Успех push не регистрирует клиента, не добавляет его в «Клиенты» и не разрешает
заказы. В staff-контексте достаточно включённого рабочего доступа баристы или администратора.
В customer-контексте сотрудник может получать уведомления о своих покупках.

`findForUser` выбирает customer-привязки владельца заказа. `findForStaff` — только staff-привязки сотрудников с включённым доступом
незаблокированных аккаунтов. Контекст входит в hydration/snapshot. Цель
уведомления не выводится из другого участия владельца.

Endpoint глобально уникален: одна привязка/контекст одновременно. Enable
идемпотентен только при совпадении аккаунта, контекста и proof. Customer transfer
возможен только из customer-привязки действующему customer-context actor,
с точным proof и expectedVersion, независимо от регистрации. Staff не переносит
чужую привязку. Cross-context transfer даёт
`PUSH_ASSOCIATION_CONFLICT`; смена возможна через явные delete/enable с нужным
контекстом. Inspect current/other сравнивает account И context. Сохраняются
privacy, CAS, proof и защита от удаления по устаревшему snapshot.

Активный logout удаляет только точное совпадение user+context+endpoint+keys
и отзывает эту сессию. Missing/invalid refresh credential сохраняет
[ADR-009](../20-architecture/ADR/ADR-009-explicit-logout-push-contract.md)
capability-only exact-proof deletion без отзыва неизвестных сессий. Cookie,
storage-failure, browser permission и локальная подписка сохраняют прежнюю
семантику [HTTP logout](../50-interfaces/Authentication-API.md#current-customer-logout).
