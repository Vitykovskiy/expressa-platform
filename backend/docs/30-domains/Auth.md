---
title: "Авторизация и сессии"
type: domain
owner: backend
last_verified: 2026-12-20
sources:
  - ../../src/auth/transport/auth.controller.ts
  - ../../src/auth/application/request-otp.use-case.ts
  - ../../src/auth/application/logout.use-case.ts
  - ../../src/auth/adapters/postgres-auth.repository.ts
  - ../../src/staff-users/staff-users.module.ts
  - ../../../docs/20-architecture/ADR/ADR-017-account-memberships-and-session-context.md
  - ../../../docs/20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md
knowledge_role: implementation
scope: backend
---

# Авторизация и сессии

## Аккаунты и контекст сессии

[ADR-017](../../../docs/20-architecture/ADR/ADR-017-account-memberships-and-session-context.md)
задаёт политики участия и фиксированный контекст сессии.
[ADR-019](../../../docs/20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md)
разделяет аккаунты customer и staff. При одинаковом телефоне у каждого
аккаунта собственные ID, имя и состояние доступа.
Один подробный владелец каждого контракта:

- [Identity-and-access](../../../docs/30-domain/Identity-and-access.md): account,
  имя, регистрация, авторизация, рабочий/global block, lock order,
  аудит, отзыв и контекст push.
- [Authentication API](../../../docs/50-interfaces/Authentication-API.md): auth v2,
  обязательный контекст OTP и участия в профиле, employees/customers v3,
  команды аккаунтов, ошибки и публикация.
- [PostgreSQL](../40-data/PostgreSQL-and-migrations.md): точные целевые таблицы/FK,
  одноразовая инициализация, bootstrap и существующая CLI.

Transport вызывает application/domain; SQL остаётся в persistence adapters.
Auth, registration, staff transactions, guards, notification hydration/transfer
и CLI используют контекст аккаунта и участия. Проверка прав читает рабочую
роль из участия сотрудника.

У customer-контекста v2 push inspect/association/delete остаются доступными
до завершения регистрации. Customer-список и заказы требуют завершённого
участия; registration требует только customer-контекст. Эти политики нельзя
заменить общей проверкой «у аккаунта есть роль/имя/customer».

Для [смены имени покупателя](../../../docs/50-interfaces/Authentication-API.md#смена-имени-покупателя)
нужна роль `Customer`. Запись блокирует тот же аккаунт, участие и сессию, что
и первая регистрация. После проверки принадлежности и срока сессии меняется
только имя покупателя. Отсутствующее участие при этой команде не создаётся.

## Наблюдаемая граница исходников

Схема хранит контекст аккаунта. OTP находит или создаёт аккаунт по телефону
и контексту. Регистрация добавляет customer-участие к аккаунту клиента.
Employees/customers-проекции отделены
от сохранённого account API users. Это описание исходников, не положительный
вердикт полного DoD или пользовательской приёмки.
[Auth repository](../../src/auth/adapters/postgres-auth.repository.ts),
[RolesGuard](../../src/auth/transport/roles.guard.ts),
[DTO](../../src/auth/transport/auth.dto.ts),
[staff controller](../../src/staff-users/transport/staff-users.controller.ts).

Текущие v2 OTP/refresh/logout/me остаются опубликованными.
`RequestOtpUseCase` проверяет известное локальное ограничение провайдера до
создания challenge. Репозиторий учитывает такой запрос только в лимите
проверенного источника. [Правила выдачи OTP](../../../docs/30-domain/Identity-and-access.md#otp-и-ограничения-выдачи).

[Запрос кода](../../src/auth/application/request-otp.use-case.ts) различает
продолжение входа и явную повторную отправку по [контракту OTP](../../../docs/50-interfaces/Authentication-API.md#otp-токены-и-cookie).
Под блокировкой номера [репозиторий](../../src/auth/adapters/postgres-auth.repository.ts)
проверяет срок, попытки и использование кода. Для действующего кода он берёт
самый поздний срок из паузы отправки и исчерпанных часовых квот. Если при
замене кода закончилась общая квота, откатывается резервирование отправки.
Прежний код остаётся действующим.

Вызов провайдера выполняется после фиксации выдачи. Подтверждение меняет
только открытую действующую запись с тем же ID. При явном отказе сервер
отменяет эту выдачу. При потере подтверждения код можно проверить.
[Хранение статуса](../40-data/PostgreSQL-and-migrations.md#подтверждение-отправки-кода).

Logout controller/use case/repository сохраняют
[ADR-009](../../../docs/20-architecture/ADR/ADR-009-explicit-logout-push-contract.md),
с контекстным уточнением активной ветки по ADR-017. Поведение публикации,
ручная проверка API и проверка состояния БД описаны в [Definition of Done](../../../docs/80-conventions/Code-Definition-of-Done-backend.md).
