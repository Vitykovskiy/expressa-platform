---
title: "API аутентификации"
type: interface
owner: root
last_verified: 2026-12-20
sources:
  - ../20-architecture/ADR/ADR-017-account-memberships-and-session-context.md
  - ../20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md
  - ../../backend/openapi/openapi.json
  - ../../backend/src/auth/transport/auth.controller.ts
  - ../../backend/src/auth/transport/me.controller.ts
  - ../../backend/src/staff-users/transport/staff-users.controller.ts
knowledge_role: requirements
scope: system
---

# API аутентификации

HTTP-контракт реализует модель доступа [ADR-017](../20-architecture/ADR/ADR-017-account-memberships-and-session-context.md)
и разделение аккаунтов [ADR-019](../20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md).
Текущий [OpenAPI](../../backend/openapi/openapi.json) и одинаковые клиентские snapshots
публикуют ресурсы сотрудников/клиентов и обязательные поля context/customer/employee профиля.
Это подтверждает публикацию контракта; полные статические проверки, runtime-проверка
и пользовательская приёмка оцениваются отдельно.
Доменные условия, атомарность, отзыв и lock order имеют одного владельца —
[Identity-and-access](../30-domain/Identity-and-access.md); здесь определены
transport и DTO. Наличие текста не означает runtime-приёмку.

## OTP, токены и cookie

| Метод                           | Тело / результат                                                               |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `POST /api/v2/auth/otp/request` | `{phone, intent?}` возвращает `202` с параметрами ввода кода                   |
| `POST /api/v2/auth/otp/verify`  | `{phone:string,code:string,context:'customer'\|'staff'}`; `200 AccessTokenDto` |
| `POST /api/v2/auth/refresh`     | refresh cookie; `200 AccessTokenDto`                                           |
| `POST /api/v2/auth/logout`      | обязательный body ниже; `204`                                                  |
| `PATCH /api/v2/me`              | Покупатель меняет своё имя, ответ `200 CurrentUserDto`                         |
| `GET /api/v2/me`                | Bearer; `200 CurrentUserDto`                                                   |

`AccessTokenDto={accessToken:string,tokenType:'Bearer',expiresInSeconds:number}`.
Телефон/код, общая OTP-защита, сроки и token shape сохраняются. Оба клиента
передают свой `context`. Отсутствующий или некорректный `context`, включая
`null`, даёт `400 VALIDATION_ERROR` до проверки OTP.
Verify создаёт новый аккаунт только в customer-контексте. В staff-контексте
верный OTP для отсутствующего, заблокированного или отключённого сотрудника
даёт `401 ACCESS_DENIED` без создания аккаунта, сеанса или refresh cookie.
Ограничение заказов customer-аккаунта сохраняет доступ к проверке OTP и входу.

При вводе телефона оба офиса передают `intent: "continue"`. Если код действует,
сервер возвращает его состояние без новой отправки. Иначе создаёт код.
Кнопка повторной отправки передаёт `intent: "resend"`. Если повтор пока запрещён
и код действует, сервер продолжает ввод имеющегося кода. При отсутствии
кода и исчерпанной квоте возвращает `429`. Для прежних клиентов без `intent`
сохраняются прежние выдача, ошибка при повторе и формат ответа.

Ответ содержит `expiresInSeconds` и `retryAfterSeconds` — оставшиеся секунды
до истечения кода и до разрешённого повтора. Для запросов с `intent`
он также содержит `reused` и `delivery`. Значение `sent` означает, что провайдер
принял сообщение, `test` обозначает тестовый код без реальной СМС,
`unconfirmed` позволяет ввести код, если сообщение пришло. При `reused: true`
и `delivery: "sent"` оба приложения показывают «Код уже отправлен».

Некорректный input — `400 VALIDATION_ERROR`; неверный/устаревший OTP —
`401 AUTH_CODE_INVALID` / `401 AUTH_CODE_EXPIRED`; cooldown/security throttle —
`429 AUTH_RATE_LIMITED`; недоступность delivery/session — `503 SERVICE_UNAVAILABLE`.
Ошибки имеют форму `{code,message,details,requestId}`; `429` содержит целочисленный
`Retry-After` в секундах с фактическим остатком соответствующего ограничения.
Для `otp/request` контролируемый сбой выдачи даёт нейтральный `503 SERVICE_UNAVAILABLE`.
Ответ `503` не содержит срока повторной отправки или причины отказа.
Подтверждение полученного кода доступно во время ограничения выдачи.

В development и staging с SMSPILOT `otp/request` принимает валидный российский
номер без предварительной регистрации. Для всех номеров действуют общие
правила ответов и лимиты OTP. Для запроса без `intent` ответ `202`
подтверждает принятие отправки SMSPILOT.
Доставку подтверждает получение кода.

Verify/refresh выдают host-only `expressa_refresh` с `HttpOnly`, `SameSite=Strict`,
path `/api/v2/auth` и `Secure` вне local. Refresh ротирует cookie, сохраняя
исходный session context; logout очищает её только по правилам ниже.
Refresh/logout защищены OriginGuard, `/me` и бизнес-методы — SessionGuard.
[Источник cookie](../../backend/src/auth/transport/auth-cookie.ts).
[Ограничение общего host](../30-domain/Identity-and-access.md#контекст-и-политики)
не снимается добавлением context.

### Сроки и восстановление сеанса

У клиента и сотрудника access token действует 15 минут с момента выдачи.
Серверный сеанс действует 30 суток с момента подтверждения кода. До конца
этого срока `POST /api/v2/auth/refresh` обновляет access token и cookie без SMS.
Обновление сохраняет исходный срок сеанса. [Сроки в коде](../../backend/src/auth/application/verify-otp.use-case.constants.ts).

`POST /api/v2/auth/refresh` возвращает `401`, если cookie отсутствует или
недействительна, либо сеанс истёк, отозван или удалён. Отказ означает, что
для продолжения потребуется новый вход. Сетевой сбой или `5xx` оставляет
результат проверки неизвестным. `401` защищённого запроса может означать
истечение только access token, поэтому сначала клиент проверяет возможность
восстановления по cookie. [Обработчик refresh](../../backend/src/auth/transport/auth.controller.ts).

## Профиль и участия

`GET /api/v2/me`, `PATCH /api/v2/me` и `POST /api/v2/me/registration` возвращают обязательные поля:

| Поле CurrentUserDto | Форма                                                           |
| ------------------- | --------------------------------------------------------------- |
| `id`, `phoneE164`   | UUID аккаунта в выбранном контексте, нормализованный телефон    |
| `name`              | `string\|null`                                                  |
| `context`           | `'customer'\|'staff'`                                           |
| `customer`          | `null\|{registeredAt:ISO}`                                      |
| `employee`          | `null\|{role:'barista'\|'administrator',accessEnabled:boolean}` |

В customer-контексте `employee=null`, в staff-контексте `customer=null`.
При одинаковом телефоне UUID и имена двух аккаунтов независимы.
Клиенты проверяют обязательные `context`, `customer` и `employee`. Рабочая
роль находится в `employee.role`, доступ — в `employee.accessEnabled`.
Глобальная блокировка staff-аккаунта исключает действующую staff-сессию.
Customer ordering restrictions leave sign-in, profile and refresh available.

## Первое имя клиента

`POST /api/v2/me/registration` требует действующий customer-context Bearer.
Staff-контекст даёт `403 ACCESS_DENIED`.
Тело ровно `{name:string}`: trim, непустая строка; неизвестные поля,
нестроковое/пустое имя — `400 VALIDATION_ERROR`. Одна буква, Unicode, внутренние
пробелы, апострофы и дефисы разрешены без произвольного минимума/алфавита.

Под account/session locks повторно проверяются subject, ownership, context,
срок и отзыв сессии. Уже существующий customer возвращает сохранённый
профиль без перезаписи имени. При первом enrollment заполняется только null-имя
и атомарно вставляется customer. Отличающееся имя в том же аккаунте даёт
`409 USER_NAME_CONFLICT`. Повтор и конкурентные команды сходятся к первому
завершению. Имя сотрудника с тем же телефоном не участвует в регистрации.
Недействительная сессия — `401`, storage failure — `503 SERVICE_UNAVAILABLE`.
Успех — `200 CurrentUserDto` с сохранённым именем клиента.

## Смена имени покупателя

`PATCH /api/v2/me` принимает только `{name: string}`. Пробелы по краям
удаляются. Пустое имя, символ NUL и лишние поля дают `400 VALIDATION_ERROR`.
Сервер берёт идентификатор аккаунта из действующей сессии. Нужен Bearer
зарегистрированного покупателя. Истёкшая сессия даёт `401`, сотрудник
или незавершённая регистрация — `403`, сбой хранилища — `503`.
Ответ `200 CurrentUserDto` содержит сохранённое имя. Телефон, дата регистрации
и рабочий аккаунт с тем же номером не меняются. Повтор первой регистрации
оставляет последнее сохранённое имя.

## Административные проекции и команды

Все маршруты этого раздела требуют Administrator; команды дополнительно
проверяют актуального actor/session внутри транзакции по доменному контракту.
`userId` — account UUID. Телефон создания — `+7XXXXXXXXXX`, имя — непустая
строка. Staff-роль строго `barista|administrator`, без customer/null.
Неизвестные поля body, неверные типы/ID/значения и отсутствие обязательных полей
дают `400 VALIDATION_ERROR`.

| Метод                                                | Вход                                                           | Успех                           |
| ---------------------------------------------------- | -------------------------------------------------------------- | ------------------------------- |
| `GET /api/v3/backoffice/employees`                   | `search?:string,role?:barista\|administrator,blocked?:boolean` | `200 {employees:EmployeeDto[]}` |
| `POST /api/v3/backoffice/employees`                  | `{name,phoneE164,role}`                                        | `201 EmployeeDto`               |
| `PATCH /api/v3/backoffice/employees/{userId}/role`   | `{role:barista\|administrator}`                                | `200 EmployeeDto`               |
| `PATCH /api/v3/backoffice/employees/{userId}/access` | `{enabled:boolean}`                                            | `200 EmployeeDto`               |
| `GET /api/v3/backoffice/customers`                   | `search?:string`                                               | `200 {customers:CustomerDto[]}` |
| `GET /api/v3/backoffice/customers/{userId}`          | Registered customer account UUID                               | `200 CustomerDetailsDto`        |

Query принимает каждое разрешённое поле не более одного раза, строкой;
`blocked` — только `true|false`. Неверный, повторённый или неизвестный параметр
даёт 400. Search — буквальная подстрока имени/телефона, `%`/`_` не wildcard.
Оба списка сортируются по name NULLS LAST, phoneE164, id. `blocked` employees
фильтрует эффективный запрет работы: disabled employee ИЛИ global account block.

`EmployeeDto={id:uuid,name:string|null,phoneE164:string,
role:'barista'|'administrator',accessEnabled:boolean,accountBlocked:boolean,
createdAt:ISO,updatedAt:ISO}`. Timestamps принадлежат employee-участию;
`accessEnabled` — только рабочему состоянию, эффективный доступ равен
`accessEnabled && !accountBlocked`. `CustomerDto={id:uuid,name:string,
phoneE164:string,registeredAt:ISO,blocked:boolean}` contains registered customers
with a nonblank name and the current account block status.
При совпадении телефона клиент и сотрудник имеют разные ID.

`CustomerDetailsDto` extends `CustomerDto` with `blockReason: string | null`
and `history`. A history entry contains `action: "blocked" | "unblocked"`,
`occurredAt` (UTC ISO date-time), `actorName: string | null`,
`actorPhoneE164`, `reason: string | null` and `currentBlock: boolean`. Only the
event matching the account's current block has `currentBlock: true`. Entries use the stored event
timestamp newest-first with a stable ID tie-breaker. Actor identity comes from
the current actor account. The current reason exists only when correlated to
the current block. Missing legacy proof gives null. Unknown, unregistered or
staff UUIDs return `404 USER_NOT_FOUND`. The administrator read excludes raw
audit, unrelated actions and request IDs.

`blockReason` и `history` возвращаются только в этой административной
проекции. Клиентские API не должны включать эти данные ни в успешные
ответы, ни в ошибки. См. [доменное правило доступа](../30-domain/Identity-and-access.md#рабочий-доступ-и-глобальная-блокировка).

Enrollment использует staff-аккаунт с указанным телефоном или создаёт новый.
Отличающееся имя staff-аккаунта даёт `409 USER_NAME_CONFLICT`.
Существующий employee, в том числе отключённый, даёт `409 USER_PHONE_CONFLICT`.
Блокировка staff-аккаунта —
`409 USER_ACCESS_CONFLICT`; восстановление рабочего доступа при нём также
отклоняется. Role-команда сохраняет имя и рабочий доступ. Access-команда
меняет рабочий доступ.
[Отзыв, no-op и self/last-admin](../30-domain/Identity-and-access.md#рабочий-доступ-и-глобальная-блокировка)
обязательны для всех соответствующих команд.

Отсутствующее employee-участие — `404 USER_NOT_FOUND`; недействительная сессия —
401, недостаточные права — 403, бизнес-конфликты — 409 с
`USER_PHONE_CONFLICT|USER_NAME_CONFLICT|USER_ACCESS_CONFLICT`; неожиданный storage
сбой административной команды — безопасный 500 в общей форме ошибки.
Неопределённый transport result не считается успехом мутации.

## Опубликованные account routes users

Существующие `/api/v3/backoffice/users` управляют аккаунтами обоих контекстов.
Для вкладок «Сотрудники» и «Клиенты» используются отдельные проекции выше.
`StaffUserDto` содержит `id,name:string|null,phoneE164,blocked,createdAt,updatedAt`
и обязательные `customer`/`employee` в формах CurrentUserDto выше.
`blocked` и метки времени относятся к аккаунту.

| Сохранённый маршрут                             | Целевая семантика                                                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v3/backoffice/users`                  | `search?,role?:customer\|barista\|administrator,blocked?`, поиск по подстроке и сортировка, `200 {users:StaffUserDto[]}`. Фильтр `role` сопоставляет рабочую роль включённого сотрудника или значение `customer` для остальных аккаунтов. `blocked` фильтрует глобальную блокировку. |
| `POST /api/v3/backoffice/users`                 | обязательные `{name,phoneE164,role:customer\|barista\|administrator}`; `201 StaffUserDto`. Повтор телефона в том же контексте даёт `409 USER_PHONE_CONFLICT`. `customer` создаёт customer-аккаунт и завершает регистрацию, staff-роль создаёт staff-аккаунт и employee.              |
| `PATCH /api/v3/backoffice/users/{userId}/block` | `{blocked:boolean,reason?:string}` returns `200 StaffUserDto` for a global account block or unblock.                                                                                                                                                                                 |

Ошибки validation/auth/forbidden/not-found/conflict/storage и self/last-admin
защита сохраняются как выше. No-op определяется итогом участия и доступа.
The Customers tab uses this command with the account UUID from `CustomerDto`.
A transition to blocked for a customer requires a reason that remains nonblank
after trimming. Missing or blank input returns `400 VALIDATION_ERROR` on
`reason`. Staff and unblock requests may omit `reason`. The write and normal
customer endpoints exclude audit reason and history.
Рабочую роль меняет `PATCH /api/v3/backoffice/employees/{userId}/role`.
Рабочий доступ меняет `PATCH /api/v3/backoffice/employees/{userId}/access`.
Staff block revokes sessions and removes push associations by account UUID.
Customer block restricts [new order admission](Orders-API.md#покупатель).

## Push v2 и публикация

Существующие push inspect/association/delete сохраняют paths/body/success DTO
и error envelope v2. Действующий customer-context session
допустим при `customer=null`; отсутствие регистрации само по себе не даёт 403.
Staff-контекст требует включённого рабочего доступа баристы или администратора. Session/proof/CAS/ownership ошибки,
включая cross-context `PUSH_ASSOCIATION_CONFLICT`, не ослабляются.
[Полный контекстный контракт](../30-domain/Identity-and-access.md#push-и-logout)
не позволяет выводить регистрацию из push-success; нового invitation UI нет.

Изменение auth v2 добавочное; новые административные ресурсы v3 соседствуют
с existing users v3. Каталог/заказы v2/v3 и существующие endpoint не удаляются.
Публикующий владелец обновляет DTO/decorators/backend OpenAPI, точные prefix
exclusions для `api/v3/backoffice/employees`,
`api/v3/backoffice/employees/:userId/role`,
`api/v3/backoffice/employees/:userId/access`, `api/v3/backoffice/customers`
в [HTTP-конфигурации](../../backend/src/platform/http/http-configuration.constants.ts),
проверяет фактические пути и копирует публикацию в оба client snapshot через
существующий `openapi:sync`. Тексты OpenAPI различают push-authentication и
customer-регистрацию. [Правила публикации](../20-architecture/Cross-repository-contracts.md)
сохраняют front `contract:check`; отсутствующий BO checker не создаётся.
До этой публикации целевой документ не является заявлением о её выполнении.

## Current customer logout

Logout требует JSON body с обязательным полем `pushSubscription:
PushSubscription | null`. Body или поле без значения отклоняются как
`400 VALIDATION_ERROR`; других форм payload нет.

Объект содержит только endpoint — непустой absolute HTTPS URL — и keys с
непустыми string p256dh/auth. expirationTime не принимается. Неизвестные поля
на уровнях request, pushSubscription и keys дают 400 VALIDATION_ERROR.

Для переданного объекта backend в одной PostgreSQL transaction проверяет и
блокирует refresh-сессию, получает её user_id, удаляет только совпавшую
user_id + context + endpoint + p256dh + auth строку и отзывает сессию. Совпадение не
обязательно: отсутствие строки и другой owner дают тот же 204 без раскрытия.
null отзывает только сессию. Ошибка DTO возвращает существующий
400 VALIDATION_ERROR; ошибка storage — 503 SERVICE_UNAVAILABLE, transaction
откатывается и refresh-cookie не очищается. Успешный 204 очищает cookie.
Object является capability-proof. При active refresh-session transaction
удаляет только association этого user и context и отзывает session. При
missing/malformed/expired/mismatched refresh credential transaction удаляет
только точную endpoint + p256dh + auth association независимо от owner, не
отзывает неизвестную session и возвращает 204 с очисткой cookie. Ответ не
раскрывает наличие/owner строки. Exact replay также возвращает 204. Storage
failure возвращает 503 и не очищает cookie.

Таким образом, structurally valid object-body не имеет credential-401 ветки:
без session-proof он использует capability-only privacy fallback. Его 204
гарантирует caller session logout — cookie очищена — и отсутствие точной
backend association. Server-session revocation дополнительно гарантирована
только для active-session или exact-replay ветки; invalid proof не позволяет
утверждать отзыв неизвестной server session. Local PushSubscription и browser
permission не меняются.

`null` означает текущий session-only logout.

Customer front-office обязан передать объект после надёжного чтения локальной
подписки либо null после подтверждённого отсутствия/unsupported Push API.
Если чтение невозможно, он не вызывает logout и не заявляет успех.
[Решение](../20-architecture/ADR/ADR-009-explicit-logout-push-contract.md).
