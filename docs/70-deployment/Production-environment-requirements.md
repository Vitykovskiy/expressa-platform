---
title: "Требования к рабочей среде Expressa"
description: Проект технических требований к продакшн-среде, комплекту выпуска, стартовым данным и доступам.
type: scope
owner: root
last_verified: 2026-12-09
sources:
  - ../../AGENTS.md
  - Production-readiness-questions.md
  - Release-and-version-compatibility.md
  - Environments.md
  - ../20-architecture/ADR/ADR-020-persistent-deployment.md
  - ../10-overview/Roles-and-access.md
  - ../../backend/docs/40-data/PostgreSQL-and-migrations.md
  - ../../deploy/run-remote.sh
  - ../../deploy/deploy.sh
  - ../../deploy/production.env.example
knowledge_role: planning
scope: system
---

# Требования к рабочей среде Expressa

**Целевое состояние.** У рабочей среды своя база и доступы, определены комплект выпуска, актуальное меню, настройки и рабочие аккаунты. С первого дня нужен весь согласованный функционал, эксплуатация рассчитана на одного оператора с помощью агента. Ниже проект требований к согласованию по [первому пункту списка вопросов](Production-readiness-questions.md#1-подготовка-рабочей-среды).

**Production delivery.** The dedicated VPS is designated for production.
The deployment configuration uses the `production` branch and a separate
GitHub Environment. First release requires the VPS and data prerequisites
below and a distinct release decision. See [CI and delivery](CI-CD.md) and
[release rules](Release-and-version-compatibility.md).

Keep application secrets and the two production administrator records in
`/srv/expressa/production/runtime.env` with mode `0600`. Store the database
binding and backup settings in `/srv/expressa/production/state/database.env`
with mode `0600`, and create the deployment lock under the same state
directory. Use the [runtime example](../../deploy/production.env.example),
the [binding example](../../deploy/database.env.example) with production
resource names, and the [operations runbook](Operations-runbook.md).
Verify the production ingress and keep public traffic and order intake closed
until the domain, TLS, security prerequisites and first release are approved.
The shared `provision` path inserts the catalog and hours included in the
migrations. For an empty application use the schema-only path below.

## Admin host and SMS

Configure the private HTTPS route for `admin.eksapressa.ru`. The browser origin
is `https://admin.eksapressa.ru`; include this exact value in `CORS_ORIGINS`.
Forward the admin office and its relative `/api` requests through the same
HTTPS origin. Use an isolated route to verify that hostname and browser origin
before opening public traffic. DNS and certificate readiness need separate
verification on the assigned VPS.

Production uses SMSPilot with `AUTH_SMS_PROVIDER=smspilot` and a current
production `SMS_PILOT_API_KEY` from protected storage. Supply an approved staff
phone before creating an administrative account. Inspect provider selection
and the unauthenticated login screen without sending a code. Verify delivery
separately with an authorized recipient after the account and key are ready.

## Schema-only initialization

Use the authenticated hosting console to obtain the initial SSH login and
read the host public-key fingerprint with
`ssh-keygen -E sha256 -lf /etc/ssh/ssh_host_ed25519_key.pub`. Pin the matching
host key for SSH and use the dedicated deployment account. If console access
is unavailable, leave the VPS untouched until trusted access is recovered.

Prepare a dedicated, empty PostgreSQL 16 database on its bound external volume
and private data network. Use the production Compose project labels. The
application network must be empty and ingress aliases closed. Stop application
clients and ensure no pending release or incumbent application exists.
From the reviewed checkout on the VPS, use a locally available backend image
by digest. The protected `state/database.env` has the PostgreSQL and network
bindings from the [binding example](../../deploy/database.env.example) and an
explicit `DATABASE_URL` for that database. Create `state/.deploy.lock`. This
operation reads the database configuration and can run before
`runtime.env`, SMS and staff settings are supplied.

```bash
DELIVERY_BACKEND_IMAGE='<backend image reference with sha256 digest>' \
  bash deploy/deploy.sh --environment production provision-schema all
```

The operation commits the schema, a disabled order-intake flag and the two
executed ledger entries together. The catalog, schedule, staff accounts,
customers and orders stay empty. It exits after the database commit with the
API and both offices stopped. In a read-only SQL session on the bound database,
check the ledger and the closed state.

```sql
SELECT version, name, checksum FROM public.schema_migrations ORDER BY version;
SELECT value FROM public.service_settings WHERE key = 'accepts_new_orders';
SELECT (SELECT count(*) FROM public.categories) AS categories,
       (SELECT count(*) FROM public.products) AS products,
       (SELECT count(*) FROM public.service_operating_settings) AS schedules,
       (SELECT count(*) FROM public.employees) AS staff,
       (SELECT count(*) FROM public.customers) AS customers,
       (SELECT count(*) FROM public.orders) AS orders;
```

Expect `0001-bootstrap.sql` and `0002-close-order-intake.sql` with the SHA-256
of the respective image files, a false flag and zero counts. A retry against
the versioned database is refused. After an interrupted connection, check this
ledger and the flag before deciding whether initialization committed.

Start the fleet on internal networks through the [protected first-launch job](CI-CD.md#private-first-launch).
Publication requires a separate approved cutover. The ordinary `deploy` path
expects incumbent application routes. The ordinary `provision` path requires
an unversioned database and populates business data.

## Таблица требований

| ID      | Требование                                                                                                                                              | Критерий готовности                                                                                                                                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PROD-01 | Выделить продакшн как отдельную цель поставки с собственными ресурсами, настройками и доступами.                                                        | Продакшн выбирается явно. Операции development и staging с их доступами не могут изменить рабочие сервисы, базу или публичные маршруты.                                                                                                         |
| PROD-02 | Использовать отдельную постоянную PostgreSQL с выделенной ролью приложения и сетевым доступом только для необходимых сервисов и операций сопровождения. | Приложение подключается к назначенной рабочей базе. Данные и журнал миграций сохраняются при пересоздании приложения и перезапуске базы. PostgreSQL недоступна напрямую из публичной сети.                                                      |
| PROD-03 | Перед изменениями сверять среду, сервер, идентификатор и имя базы с утверждённой привязкой, а digest образов — с записью выпуска.                       | При несовпадении любого параметра операция останавливается до миграций, записи данных или изменения публичных маршрутов. Причину можно определить по журналу без раскрытия секретов.                                                            |
| PROD-04 | Подготовить рабочие адреса клиентского приложения, рабочего приложения и API с действующим HTTPS.                                                       | Каждый адрес ведёт в продакшн. Оба приложения обращаются к рабочему API, вход и сессия действуют через предусмотренные адреса.                                                                                                                  |
| PROD-05 | Выделить продакшн-секреты и защищённый доступ для поставки и сопровождения.                                                                             | Доступы к базе и СМС, секреты сессий и кодов входа, а также приватные ключи push хранятся отдельно от других сред. Значения отсутствуют в Git, публичных сборках и журналах. У оператора есть способ получить рабочий доступ для сопровождения. |
| PROD-06 | Настроить реальную доставку кодов входа и push-уведомлений для обоих приложений.                                                                        | Покупатель и сотрудник получают код через выбранного рабочего провайдера. Фиксированные коды и разрешения тестовых стендов в продакшне недоступны. Уведомления приходят на устройства с действующей подпиской и выданным разрешением.           |
| PROD-07 | Собрать из одного коммита неизменяемый комплект из образов API и обоих приложений.                                                                      | В записи выпуска есть commit, три digest и ожидаемый набор миграций. Образы обоих приложений настроены на продакшн.                                                                                                                             |
| PROD-08 | Подготовить исходное состояние базы по выбранному варианту первого запуска.                                                                             | Зафиксировано, разворачивается пустая база или переносятся согласованные рабочие данные. Схема и журнал миграций соответствуют комплекту. Повторная подготовка сохраняет уже созданные рабочие данные.                                          |
| PROD-09 | Загрузить актуальное меню и настройки кофейни из подтверждённого источника.                                                                             | В рабочей среде сверены позиции, цены, доступность, часы работы, вместимость и состояние приёма новых заказов. Демонстрационные заказы и учётные записи других стендов отсутствуют.                                                             |
| PROD-10 | Подготовить начальный администраторский доступ и реальные рабочие аккаунты с требуемыми ролями.                                                         | Оператор может войти в рабочий интерфейс с нужными правами. Бариста видят и обрабатывают заказы в пределах своей роли.                                                                                                                          |
| PROD-11 | Зафиксировать готовность среды до открытия заказов.                                                                                                     | Сверены маршруты, сертификаты, готовность API и его подключение к целевой базе, три digest, состояние миграций, стартовые данные и доступ сотрудников. Предусмотрен технический способ провести эту сверку до открытия приёма заказов.          |

## Открытые решения

- Какие рабочие адреса использовать и какие ресурсы выделить приложению и базе на выделенном VPS.
- Какая ревизия станет первым выпуском и когда разрешить его запуск.
- Начать с пустой базы или перенести подтверждённые рабочие данные. Откуда брать меню, настройки кофейни и список начальных сотрудников.
- Какой рабочий аккаунт СМС-провайдера использовать и где хранить секреты продакшна и ключи push.
