---
title: "PostgreSQL и эволюция схемы"
type: data
owner: backend
last_verified: 2026-12-25
sources:
  - ../../migrations/0018-order-reminder-seconds.sql
  - ../../migrations/0017-repeating-order-reminders.sql
  - ../../migrations/0016-product-option-order.sql
  - ../../migrations/0015-order-reminders.sql
  - ../../schema.sql
  - ../../scripts/initialize-database.ts
  - ../../scripts/reset-test-database.ts
  - ../../scripts/seed.ts
  - ../../migrations/0003-right-shutter-menu.sql
  - ../../migrations/0004-development-right-shutter-menu.sql
  - ../../migrations/0005-reset-business-baseline.sql
  - ../../migrations/0007-product-images.sql
  - ../../migrations/0008-order-comments-and-option-lists.sql
  - ../../migrations/0009-development-product-images.sql
  - ../../migrations/0010-development-syrup-prices.sql
  - ../../migrations/0011-otp-delivery.sql
  - ../../migrations/0012-product-options-and-queue-date.sql
  - ../../migrations/0013-order-push-queue.sql
  - ../../migrations/0014-option-categories.sql
  - ../../scripts/seed-images.ts
  - ../../../docs/20-architecture/ADR/ADR-017-account-memberships-and-session-context.md
  - ../../../docs/20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md
knowledge_role: implementation
scope: backend
---

# PostgreSQL и эволюция схемы

[`schema.sql`](../../schema.sql) задаёт актуальную схему прикладных данных. Local/test инициализируют пустую базу через `npm run db:init` и заполняют `npm run seed`. В development/staging [раннер](../../scripts/migrate-database.ts) применяет [SQL-ревизии](../../migrations/0002-common-seed.sql) вместе с записью в `public.schema_migrations` в одной транзакции. Соединение держит транзакционную advisory lock. Имя и SHA-256 каждой предыдущей ревизии должны совпадать с образом. Версии начинаются с 0001 и идут без пропусков. Новую схему и преобразование данных публикуют совместно. SQL не управляет транзакциями и не выполняет внешних действий. Условия принятия существующей базы заданы в [ADR-020](../../../docs/20-architecture/ADR/ADR-020-persistent-deployment.md).

Production schema-only initialization records the actual name and SHA-256
of [the order-intake revision](../../schema-only/0002-close-order-intake.sql)
at ordinal two. Production deployment and inspection recognize that entry
and validate later ordinals against their canonical SQL files. The initializer
verifies the two reviewed canonical inputs and executes only the two schema-only
revisions. See the [schema-only procedure](../../../docs/70-deployment/Production-environment-requirements.md#schema-only-initialization).

Production reference replay records the same alternate revision. Its
preservation check expects the revision to close order intake and preserves
the other existing rows and fields.

Для применённого префикса поставка собирает эталонную схему из неизменяемых ревизий. Сверка охватывает [определение журнала](../../migration-ledger.sql). Внутри транзакции каждой новой ревизии [правила сохранения](../../migration-preservation.sql) фиксируют прежний набор столбцов и строки. Добавление поля допускается, переименование сохраняет связь представления с колонкой. Для согласованного изменения представления данных ревизия явно задаёт эквивалентность через `pg_temp.after_<таблица>` или преобразует только затронутые значения `pg_temp.before_<таблица>`. Для изменения типа или удаления столбца сначала снимите зависимость временного представления, затем восстановите прежнюю проекцию через новые значения. Проверка с `EXCEPT ALL` до фиксации сохраняет в том числе кратность записей. В общей ревизии 0002 разрешённый эффект ограничен полем `archived_at` точно распознанного исходного меню.

Схема хранит users, OTP/sessions, каталог, audit и заказы. Каталог и заказ
фиксируются в собственных транзакционных границах. [Catalog runner](../../src/catalog/adapters/postgres-catalog-command.runner.ts),
[Order unit of work](../../src/orders/adapters/postgres-order-unit-of-work.ts).

## Загрузка меню

- Local/test получают меню правой створки через `npm run seed` после инициализации пустой базы.
- В staging [ревизия 0003](../../migrations/0003-right-shutter-menu.sql) архивирует прежний опубликованный каталог и устанавливает меню правой створки. История заказов и отдельные черновики сохраняются.
- В production ревизия 0003 загружает меню при пустом каталоге, выключенном приёме заказов и наличии `0002-close-order-intake.sql` в журнале. Ревизия применяется в составе согласованного выпуска.
- В development [ревизия 0004](../../migrations/0004-development-right-shutter-menu.sql) архивирует прежнее опубликованное меню и загружает тот же каталог, что и в staging. История заказов и отдельные черновики сохраняются. В staging и production ревизия 0004 фиксируется в журнале без изменения каталога.

В новом меню шесть платных дополнений. Администратор назначает их категориям, чтобы они появились при заказе. Повторная поставка пропускает применённые ревизии и сохраняет последующие ручные правки.

[Ревизия 0005](../../migrations/0005-reset-business-baseline.sql) выполняет согласованный одноразовый сброс во всех трёх средах после резервного копирования и проверки восстановления штатной поставкой. Она загружает меню правой створки, восстанавливает двух заданных администраторов и очищает прежний каталог, клиентские учётные записи, заказы, историю и сессии. Значения настроек среды сохраняются. При отсутствии расписания устанавливается исходное. Повторная поставка пропускает ревизию по журналу.

[Ревизия 0006](../../migrations/0006-category-option-groups.sql) назначает опции категориям существующего меню. Она добавляет бесплатную группу «Сахар» с выбором «С сахаром» по умолчанию и сохраняет историю заказов.

В `product_price_choices.portion_label` хранится непустая текстовая подпись до
120 символов. Частичный уникальный индекс исключает совпадение нормализованных
подписей действующих опций одного товара. Детерминированный seed сохраняет
свои исходные ID, подписи и цены вариантов.

## Фото товаров

[Ревизия 0007](../../migrations/0007-product-images.sql) добавляет таблицу
`product_images` с одной строкой на товар, уникальным UUID фото и данными
WebP. Существующие товары остаются без фото. Для новой базы та же таблица
входит в [schema.sql](../../schema.sql).

[Ревизия 0009](../../migrations/0009-development-product-images.sql) загружает
на development демонстрационные фото капучино, американо и фильтр-кофе.
[Локальный seed](../../scripts/seed.ts) использует тот же SQL и те же
файлы WebP для [капучино](../../seed-data/coffee/cappuccino.webp),
[американо](../../seed-data/coffee/americano.webp) и [фильтр-кофе](../../seed-data/coffee/filter.webp).
Сверяются ID и имя товара, существующие
фото сохраняются. Контрольные суммы файлов входят в ревизию. Замену
seed-фотографий выпускают отдельной ревизией с новыми файлами.
На staging и production ревизия регистрируется без вставки изображений.

## Комментарий и группы опций

[Ревизия 0008](../../migrations/0008-order-comments-and-option-lists.sql)
добавляет `orders.customer_comment` длиной до 300 символов. У существующих
заказов значение остаётся `NULL`. Комментарий сохраняется вместе с заказом
и возвращается по [контракту заказов](../../../docs/50-interfaces/Orders-API.md).

Эта же ревизия добавляет `modifier_groups.display_mode` со значением
`buttons` по умолчанию. В меню появляются три варианта температуры.
Если сохранена исходная добавка «Сироп» за 30 ₽, её заменяют 19 отдельными
вкусами в группе «Сиропы» с множественным выбором и режимом `picker`.
Прежняя опция архивируется. Снимки заказов и созданные вручную группы
остаются без изменений.

[Ревизия 0010](../../migrations/0010-development-syrup-prices.sql) на development
задаёт разные доплаты двум исходным опциям сиропа для проверки расчёта.
Изменение ограничено ID, названием, группой и исходной ценой 30 ₽.
В локальном [seed](../../scripts/seed-catalog.constants.ts) каждый вкус
задаётся отдельно со своим ID, названием и ценой.

## Подтверждение отправки кода

[Ревизия 0011](../../migrations/0011-otp-delivery.sql) добавляет
`otp_challenges.delivery`. Значение `sent` подтверждает приём сообщения провайдером.
Доставка на телефон отсюда неизвестна. Значение `test` соответствует тестовому
режиму. До подтверждения, при потере ответа и у прежних записей остаётся
`NULL`. Ревизия не меняет хеши кодов, сроки, попытки и сессии.
[Правила выдачи](../30-domains/Auth.md).

## Опции отдельных товаров и очередь уведомлений

[Ревизия 0012](../../migrations/0012-product-options-and-queue-date.sql)
добавляет связи групп с товарами, представление общих и отдельных групп
и индекс по времени создания и ID заказа. В исходном меню у «Какао»
появляется собственная группа сладости. Замена старой опции молока
происходит только для распознанной исходной группы. Прежняя опция уходит
в архив, состав уже оформленных заказов сохраняется.

[Ревизия 0013](../../migrations/0013-order-push-queue.sql) добавляет очередь
`order_push_queue`, индекс по времени следующей попытки и триггер
`order_push_on_change`. Прежние заказы сами по себе отправок не создают.
При удалении подписки база удаляет и её задания. Правила обработки —
[ADR-021](../../../docs/20-architecture/ADR/ADR-021-order-push-queue.md).

## Категории опций

[Ревизия 0014](../../migrations/0014-option-categories.sql) добавляет структуру
`modifier_groups.sections`, ссылки `modifier_options.section_id` и признак
`inherits_price`. Значение NULL у структуры сохраняет прежнюю обработку
плоских групп, пустой массив обозначает явно заданный набор без подгрупп.
`product_modifier_rules` хранит исключения и флаги, `product_option_rules` —
скрытые варианты и цены товара. Представления `menu_product_groups`
и `menu_product_options` применяют их к назначениям категории и товара.
Идентификаторы существующих вариантов и снимки отправленных заказов сохраняются.
Для распознанного исходного меню сверка учитывает новое название и способ
показа группы молока, сдвиг четырёх вариантов на одну позицию и архивирование
температуры «Обычная». Ожидаемые значения меняются только для ID, которые
вернули соответствующие команды `UPDATE`. Остальные поля сверяются без изменений.

## Данные полного back-office

Хранение участий и контекста задано
[ADR-017](../../../docs/20-architecture/ADR/ADR-017-account-memberships-and-session-context.md).
[ADR-019](../../../docs/20-architecture/ADR/ADR-019-separate-customer-and-staff-accounts.md)
закрепляет отдельные ID клиента и сотрудника.

`orders` сохраняет прежние пять `order_stage`. Отмена использует согласованные
`rejected_at`, `rejected_by`, `rejection_reason`, допустимые для любой стадии
до `ISSUED`. Причина непустая. `pickup_slot_start` и `pickup_slot_end` либо оба отсутствуют,
либо образуют десятиминутное окно. Новый `order_day` следует дню окна по Москве,
его значение по умолчанию — текущий московский день. Снимки позиций, суммы и история сохраняются.

Строка `service_operating_settings` с `id=1` хранит массив `weekly_hours` из семи
интервалов от понедельника до воскресенья. В каждом интервале открытие раньше
закрытия. В той же строке хранится общая положительная вместимость и пара nullable
`updated_at`/`updated_by`. Прежняя `service_settings.accepts_new_orders` не
заменяется. Seed задаёт 09:00–20:00 для каждого дня, вместимость 5, без автора изменения;
повторный seed сохраняет уже существующие настройки. Часы открытия и закрытия
относятся к Москве по [ADR-018](../../../docs/20-architecture/ADR/ADR-018-customer-pickup-selection.md).

Схема и seed создают хранение; серверные команды, аудит, распределение,
проверка блокировок и новые HTTP-проекции реализуются отдельными владельцами.

## Схема аккаунта и участий

Исполняемый декларативный источник — [schema.sql](../../schema.sql).
Правила участия и доступа определены в [Identity-and-access](../../../docs/30-domain/Identity-and-access.md).

| Таблица              | Поля и ограничения                                                                                                                                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`              | UUID `id`, нормализованный `phone_e164`, обязательный `account_context auth_context`, `UNIQUE (phone_e164, account_context)`. Имя, блокировка и метки создания и обновления принадлежат одному аккаунту. `UNIQUE (id, account_context)` обеспечивает составные внешние ключи.                              |
| `customers`          | `user_id` как первичный ключ, `registered_at`, вычисляемый `account_context='customer'`. Составной FK допускает регистрацию только на customer-аккаунте.                                                                                                                                                   |
| `employees`          | `user_id` как первичный ключ, вычисляемый `account_context='staff'`, роль `barista\|administrator`, метки создания и обновления, парные `access_disabled_at` и `access_disabled_by`. Составной FK допускает участие только на staff-аккаунте. Рабочий доступ определяется по `access_disabled_at IS NULL`. |
| `sessions`           | Сохранённые параметры сессии, ротации и отзыва, обязательный `context auth_context`. FK `(user_id, context)` фиксирует соответствие аккаунту.                                                                                                                                                              |
| `push_subscriptions` | Уникальный endpoint, proof keys, `association_version`, контекст из проверенной сессии. FK `(user_id, context)` фиксирует соответствие аккаунту.                                                                                                                                                           |

Регистрация клиента заполняет непустое имя и вставляет строку в `customers`
в одной прикладной транзакции. Запись `customers` подтверждает завершение
регистрации. Рабочие команды сохраняют employee и историю после отключения доступа.

## Ссылки и история

`orders.customer_id` ссылается на `customers(user_id)`. Владение заказами
и ключи идемпотентности используют ID customer-аккаунта. Его имя и телефон
читаются из `users`. Значения order ID/customer ID,
снимки, события и keys не переназначаются рабочими операциями.

`users.blocked_by`, `employees.access_disabled_by`, `audit_events.actor_id`,
`service_settings.updated_by`, `service_operating_settings.updated_by`,
`orders.rejected_by`, `order_events.actor_id` ссылаются на `users.id`.
Actor остаётся аккаунтом сотрудника после окончания его работы.

Полный runtime SQL-переход охватывает OTP/refresh/me/registration, staff
administrator-count/phone conflict/mutations, order gates, push recipient/
transfer/hydration и seed/CLI. Lock order, rechecks и совместный rollback
определены [доменным контрактом](../../../docs/30-domain/Identity-and-access.md#транзакции-и-блокировки).
Это fresh-schema изменение; миграция заполненной базы, backfill, новая rollback
инфраструктура и production/staging rollout не входят в работу.

## Bootstrap и существующая CLI

Seed создаёт staff-аккаунт и employee с ролью `administrator` для каждого
[настроенного номера](../../../docs/70-deployment/Environments.md#предустановленные-администраторы).
Имя из пары применяется при создании аккаунта. При резервном
`BOOTSTRAP_ADMIN_PHONE` имя нового аккаунта остаётся `null`.

Из `backend` существующая команда
`npm run staff -- upsert --phone +7XXXXXXXXXX --role barista|administrator|customer`
выбирает контекст upsert по роли:

- `barista|administrator` использует staff-аккаунт. Добавляет employee или
  меняет рабочую роль с сохранением имени, блокировки и состояния доступа.
- `customer` использует customer-аккаунт. При сохранённом имени обеспечивает
  customer-участие, при отсутствии имени регистрация завершается в приложении.

CLI использует те же membership-инварианты, блокировки, last-admin защиту
и отзыв по контексту; no-op не дублирует аудит. `actor_id` остаётся account
ID изменяемого аккаунта, `request_id=operations:<uuid>` отличает операционный
вызов от HTTP actor. Второй административный механизм/новая helper-команда
не создаётся. HTTP role=customer mapping определён в
[account API](../../../docs/50-interfaces/Authentication-API.md#опубликованные-account-routes-users).

## Напоминания о заказах

[Ревизия 0015](../../migrations/0015-order-reminders.sql) добавляет
`service_operating_settings.order_reminders` с начальными интервалами кофейни
и журнал `order_reminder_events` с ключом `(order_id, kind)`. В `order_push_queue`
появляются `reminder_kind` и `expires_at`. Стадия PREPARING разрешена для напоминаний.
Существующие задания обычной доставки сохраняют оба поля пустыми.
На активные заказы распространяется частичный индекс. Новая база получает те же
значения через `schema.sql`. Изменение интервалов проходит через общий аудит настроек.

[Ревизия 0017](../../migrations/0017-repeating-order-reminders.sql) добавляет
`reminder_number` в журнал и очередь. Ссылка из очереди учитывает все три поля
`(order_id, reminder_kind, reminder_number)`. Прежним записям соответствует номер 0.
Для новых событий положительный номер уникален в пределах заказа независимо от
повода. При следующем событии учитываются все прежние записи.

[Ревизия 0018](../../migrations/0018-order-reminder-seconds.sql) задаёт в `order_reminders`
новые значения по умолчанию для `repeatSeconds` и `pickupSeconds` — 90 и 120 секунд.
В существующей записи обновляется только прежняя пара 60 секунд и 5 минут без `pickupSeconds`.
Для других пар сохраняется длительность. Сервер переводит старое поле `pickupMinutes` в секунды
при чтении и поддерживает его для прежних версий админки.

## Порядок опций товара

[Ревизия 0016](../../migrations/0016-product-option-order.sql) добавляет
`product_modifier_rules.sort_order`. Позиция уникальна в пределах товара,
неотрицательна и допустима только для включённой группы. У прежних строк
позиция остаётся пустой. Представление `menu_product_groups` возвращает её
в `product_sort_order`. Перестановка сама по себе сохраняет прежнюю обработку
плоских вариантов, значения по умолчанию и цены.
