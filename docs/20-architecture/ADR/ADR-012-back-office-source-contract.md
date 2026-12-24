---
title: "ADR-012: полный back-office по макету Expressa Admin"
type: adr
area: architecture
status: accepted
owner: root
date: 2026-10-21
last_verified: 2026-10-21
sources:
  - ../../../AGENTS.md
  - ../../50-interfaces/Back-office-UI.md
  - ../../50-interfaces/Back-office-API.md
  - ../../../backend/schema.sql
  - ../../../backend/scripts/seed.ts
knowledge_role: decision
scope: system
---

# ADR-012: полный back-office по макету Expressa Admin

## Частичное замещение identity-контракта

[ADR-017](ADR-017-account-memberships-and-session-context.md) заменяет только
исключительную `users.role`, смешанную Users UI-проекцию, замену customer/staff
роли и all-context отзыв при рабочих изменениях. Старый текст раздела
«Пользователи» ниже сохраняет историю решения; текущие подробные identity/API
условия принадлежат ADR-017 и указанным им владельцам. Published users API
не удалён: его команды переводятся в независимые участия. Server authorization,
actor/requestId, аудит, атомарность, self/last-admin защита и остальные
контракты этого ADR сохраняются. Решение о новом target не доказывает внедрение.

## Контекст и полномочия

После первоначального требования фиксировать и пропускать противоречия
пользователь 2026-10-21 потребовал закончить весь back-office и развернуть его в development,
прямо разрешив необходимые изменения backend, frontend, документации и базы.
Проверка принудительной ошибки авторизации 503 исключена из условия завершения.
Этот ADR фиксирует ограниченное решение для конкретного
[макета Expressa Admin](https://www.figma.com/design/ZAOqxmGZksdKhQwEjaOrHG/Expressa-Admin-%E2%80%94-Design-System).
Это целевой контракт, а не заявление о готовности API или пользовательской приёмке.

Применяется последний конкретный запрос о полном результате. Прежние
расхождения сохраняются ниже; они разрешаются только в указанном объёме.
Исторические ТЗ и ADR не переписываются. Vue/Vuetify/Pinia, автономность
приложений, серверная авторизация, snapshots, целые рубли, аудит и атомарность
сохраняются. Тесты не создаются, не меняются и не запускаются. Файлы из истории
Git не восстанавливаются. Поставка — только development.

## Зафиксированные расхождения

| Исходное расхождение | Прежняя граница                                                    | Выбранное решение для полного макета                                                                                                             |
| -------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01-C01              | Три раздела; нет пользователей/настроек                            | Пять разделов администратора: Заказы, Доступность, Меню, Пользователи, Настройки; два у бариста. URL catalog сохранён для Меню.                  |
| A01-C02              | Нет отказа; ACCEPTED требует PREPARING перед READY                 | Терминальный отказ хранится отдельно от пяти стадий; одна серверная ready-команда атомарно пишет оба перехода при необходимости.                 |
| A01-C03              | У клиента заказа есть только телефон                               | Nullable users.name; явное «Без имени» для отсутствующего имени, без придуманных персон.                                                         |
| A01-C04              | Запрет S/M/L редактора; произвольные priceChoices                  | Исходный набор S/M/L заменён текстовыми полями по правилам раздела «Подписи размеров». Порядок, ID и доступность сохранённых опций сохраняются.  |
| A01-C05              | Обязательные скрытые поля категории; отдельная замена связей       | Серверные defaults только при создании; source Save атомарно сохраняет имя и явно выбранную связь. Неизменённые множественные связи сохраняются. |
| A01-C06              | Обязательные скрытые поля группы; предписанная боковая форма       | Source dialog и отдельные команды опций; явные серверные defaults создания, скрытые значения редактирования сохраняются.                         |
| A01-C07              | Управление сотрудниками только операционное                        | Реальные административные list/create/role/block API с аудитом, отзывом сеансов и защитой администратора.                                        |
| A01-C08              | Слоты и управление сотрудниками исключены из MVP; настроек API нет | Рабочие часы и вместимость десятиминутного окна, реальные настройки и атомарное автоматическое распределение новых заказов.                      |

Ниже — точный выбранный G3-контракт. Английские формулировки технических
условий сохраняют имена DTO и политику без дополнительных толкований.

## Общие границы

**roles:** All existing staff authorization remains server-owned. Orders/availability: barista|administrator. Catalog/users/settings: administrator only. Customer API remains customer-only. Do not make Administrator a push-barista subscriber by broadening roles.

**Уточнение от 2 декабря 2026 года.** Обе рабочие роли могут включать уведомления о новых заказах. Разрешение определяется действующей рабочей сессией и включённым доступом сотрудника. [Текущий контракт](../../50-interfaces/Push-notifications.md).

**errors:** Use current {code,message,details,requestId}, existing 400 validation,401 auth,403 role refusal,404 target absence,409 domain conflict,500 unexpected error conventions. New domain codes below must be represented in OpenAPI and mapped explicitly. Never infer successful mutation from failed/invalid body or blind refetch equality.

**response:** UUID identities; ISO8601 timestamps; monetary values integer rubles as existing contracts, never float rounding. Read failure is distinct from []; nullable values are genuine explicit state.

**concurrency:** One submitting owner per immutable target/draft; server atomic operations with audit actor/requestId. No implicit mutation retries. Unknown after send freezes original draft; explicit GET reveals current state but not authorship of an ambiguous command. Session epoch rejects old read responses and clears protected state on identity/role loss.

**navigation:** Source five admin labels, two barista labels. Existing ?section=catalog remains URL for visible Меню, additional users/settings accepted. Absent section means orders. Preserve number/stage/order and unrelated parameters; invalid duplicate/unknown section prevents protected effects.

## Пользователи

**storage:** users.name text NULL CHECK (name IS NULL OR btrim(name)<>''); users.blocked_at timestamptz NULL; blocked_by uuid NULL FK users. Keep phone/id/role and existing timestamps. Null name exists for OTP-created customers; preserve it rather than backfilling fake names.

### routes

- `GET /api/v3/backoffice/users`: query: search?:string (literal name/phone substring), role?:customer|barista|administrator, blocked?:boolean; invalid/duplicate query →400; response: 200 {users: StaffUserDto[]} sorted name NULLS LAST, phoneE164,id; result contains actual matching accounts including customers
- `POST /api/v3/backoffice/users`: body: {name:string,phoneE164:string,role:'customer'|'barista'|'administrator'}; response: 201 StaffUserDto; duplicate phone →409 USER_PHONE_CONFLICT; no silent upsert
- `PATCH /api/v3/backoffice/users/{userId}/role`: body: {role:'customer'|'barista'|'administrator'}; response: 200 StaffUserDto; same-role operation may return unchanged state, never duplicate audit
- `PATCH /api/v3/backoffice/users/{userId}/block`: body: {blocked:boolean}; response: 200 StaffUserDto; unblock restores eligibility, never old sessions

**dto:** StaffUserDto={id:uuid,name:string|null,phoneE164:string,role:'customer'|'barista'|'administrator',blocked:boolean,createdAt:ISO,updatedAt:ISO}. UI null-name renders explicit 'Без имени' in the name slot; phone stays its own field. This is a declared absence state, not a fabricated person.

**invariants:** All mutations use actor identity from verified session and audit. Self block and self demotion refused; last unblocked administrator cannot be removed, serialized by a stable transaction lock on administrator-set mutation. Block/role change revoke target sessions and detach only target push associations transactionally. Access-token guard rechecks DB role/block state; OTP verification and refresh reject blocked accounts. Do not alter other users' active capabilities.

**source:** Fresh Figma42:2685 source/screenshot: name/phone/role create with default visual Barista and explicit Add; A01 users list/dialog inventory40:1075...40:1506,42:2821/2929/3032. Roles-and-access current operation-only sentence is extended under U007; existing role trust boundary preserved.

## Меню

**Уточнение от 2026-12-22.** Ниже зафиксирован исходный контракт.
В текущем редакторе назначение только на категорию, автоматический выбор
первой строки и отдельное создание каждой опции заменены
[новым сценарием](../../40-features/Manage-menu.md#группы-опций-и-связи-категории).
Команды категории опций дополнены необязательным `tree`, команды товара —
`optionRules`. Старые маршруты остаются доступны. Сохранение дерева вместе
с опциями и сохранение товара вместе с правилами выполняются атомарно.
[Действующие поля](../../50-interfaces/Back-office-API.md) описаны в OpenAPI.

**reads:** Retain GET /api/v3/backoffice/catalog AdminCatalogV3Dto: categories,products,modifierGroups,modifierOptions,categoryModifierGroups. Do not create duplicate persistent menu hierarchy.

### routes

- `POST /api/v3/backoffice/menu/categories`: body: {name:string,optionGroupIds:uuid[]}; response: 201 {category:AdminV3CategoryDto,modifierGroupIds:uuid[]}
- `PATCH /api/v3/backoffice/menu/categories/{categoryId}`: body: {name:string,optionGroupIds?:uuid[]}; response: 200 same shape; omitted association preserves all current links, explicit ordered distinct array replaces all links; [] clears atomically
- `POST /api/v3/backoffice/menu/option-groups`: body: {name:string,singleSelection:boolean}; response: 201 ModifierGroupDto with real empty options
- `PATCH /api/v3/backoffice/menu/option-groups/{groupId}`: body: {name:string,singleSelection:boolean}; response: 200 ModifierGroupDto preserving options/activity and applying the simple selection policy
- `POST /api/v3/backoffice/menu/option-groups/{groupId}/options`: body: {name:string,priceDelta:integer>=0}; response: 201 ModifierOptionDto
- `PATCH /api/v3/backoffice/menu/options/{optionId}`: body: {name:string,priceDelta:integer>=0}; response: 200 ModifierOptionDto preserving order/default/availability
- `POST /api/v3/backoffice/menu/products`: body: SourceProductWrite; response: 201 V3ProductResponseDto
- `PATCH /api/v3/backoffice/menu/products/{productId}`: body: SourceProductWrite; response: 200 V3ProductResponseDto preserving hidden fields

**product_write:** SourceProductWrite={categoryId:uuid,name:string,price:integer>=0|null,priceChoices:Array<{id?:uuid,portionLabel:string,price:integer>=0}>}. Exactly one-price (price nonnull,choices[]) or choices (price null,nonempty choices) branch. Array order is intended order; unchanged existing ids/availability survive; new choices receive generated IDs and availability=true. Choice labels follow the [text rules](#подписи-размеров). Historical order snapshots keep the original label.

**Дополнение от 2026-12-05.** В `SourceProductWrite` добавлено необязательное
поле `description?: string`. При `POST` без поля описание пустое. При `PATCH`
без поля сохраняется текущее описание товара. Строка заменяет описание целиком,
пустая строка его очищает. Пробелы и переводы строк сохраняются. Нестроковое
значение, включая `null`, и строка с символом NUL отклоняются с
`400 VALIDATION_ERROR` для поля `description`. Описание входит в ту же
транзакцию и аудит, что и остальные изменения товара.

**creation_policy:** Category/product hidden create fields remain unchanged. Source group Save takes an explicit singleSelection flag and sets minSelect=0; true means single/max1, false means multiple/max current option count. New group is active and empty. Options are separate commands, available on create, appended by persisted order. The first current option is the sole stored default regardless of price; no administrator default control. Normalize defaults transactionally on all group/option mutations, including reorder/archive; availability never reorders. Preserve legacy required-group validation outside the explicit simple source Save policy.

**atomicity:** Source category Save covers name+all explicit optionGroupIds in one transaction/audit. Create requires array, update omission preserves links, [] clears. Validate distinct current IDs before writes. The category multiselect reads/saves all links and confirms named removals for the current draft version. Product removal of price choices retains version-bound confirmation. Category/group kind remains immutable on edit. No product-level modifier assignment remains active.

**archive:** Use existing DELETE category/group/option/product routes with actual target confirmation and full catalog refetch. Never delete historical order snapshots. Existing reorder endpoints retained; source absent reorder gestures do not license extra permanent controls.

**source:** Fresh41:112 actual new option-group dialog contains name, kind toggle, disabled selector; fresh41:285 actual S/M/L fields. Source list rows/categorical groups read via A01 evidence and V02 fresh full contexts. ADR008 priceChoices storage remains; old prohibition of source-preset editor and side-panel-only UI composition is superseded narrowly by G3 strict source target, not by restoring old data model.

**compatibility:** No existing endpoint removal, DTO required-field weakening or front-office import. Server source commands adapt once to existing domain validators/use cases. No fake groups/products or option-as-product persistence.

## Заказы и настройки

**storage:** Keep order_stage existing five values. Add orders.rejected_at nullable timestamptz,rejected_by nullable uuid FK users,rejection_reason nullable text, pickup_slot_start nullable timestamptz,pickup_slot_end nullable timestamptz with paired/null constraints and exactly ten minutes when present. New singleton service_operating_settings(id=1,weekly_hours jsonb,slot_capacity positive integer,updated_at,updated_by FK users). The seven daily intervals run from Monday through Sunday, each with opensAt < closesAt. Existing service_settings accepts_new_orders remains unchanged. Name source is users.name nullable; no name fabrication.

**reads:** Add customer.name:string|null, pickupSlot:{startsAt:ISO,endsAt:ISO}|null, rejection:{reason:string,at:ISO,actorId:uuid}|null to staff v3 order response. Add pickupSlot/rejection to customer v3 reads as optional additive fields for old consumers. Current id,number,createdAt,total,stage,snapshot/events retain their meanings. Existing populated orders without a slot explicitly render 'Время не задано'; no createdAt substitution.

**queue:** GET /api/v3/backoffice/orders retains stage/number. Add view?:all|new|confirmed|ready; stage and view together →400. all includes terminal issued/rejected; new=CREATED AND not rejected; confirmed=(ACCEPTED OR PREPARING) AND not rejected; ready=READY AND not rejected. Server-derived source presentation groups are explicit projection, not replacement domain stages. Sort createdAt,id ascending.

### actions

- `POST /api/v2/backoffice/orders/{orderId}/accept`: body: existing body; effect: CREATED→ACCEPTED, existing audit/push; source Подтвердить
- `POST /api/v3/backoffice/orders/{orderId}/ready`: body: {}; effect: From ACCEPTED atomically record ACCEPTED→PREPARING and PREPARING→READY; from PREPARING record latter only; other/rejected state →409 ORDER_STAGE_CONFLICT. One user action, one transaction, one final ready notification.
- `POST /api/v3/backoffice/orders/{orderId}/reject`: body: {reason:nonblank string}; effect: Any unrejected CREATED, ACCEPTED, PREPARING or READY order may be canceled. Preserve the actual stage, recorded transitions and monetary/item snapshots. Write terminal rejection metadata and audit in one transaction. Further stage commands on a canceled order, repeat cancellation and cancellation after issue return 409 ORDER_STAGE_CONFLICT. Return 200 with the full updated staff order and the exact submitted reason.
- `POST /api/v2/backoffice/orders/{orderId}/issue`: body: existing body; effect: Existing READY→ISSUED after source payment confirmation; no online-payment model.

### settings_routes

- `GET /api/v3/backoffice/settings`: response: 200 {weeklyHours:[{opensAt:'HH:mm',closesAt:'HH:mm'} × 7, Monday first],slotCapacity:integer,slotMinutes:10,timeZone:'Europe/Moscow',updatedAt:ISO|null}
- `PUT /api/v3/backoffice/settings`: body: {weeklyHours,slotCapacity:integer}; response: 200 same confirmed DTO; 400 invalid weekday count/time/capacity/open>=close

**allocation_policy:** New orders and repeats receive the earliest open ten-minute pickup window on the current Moscow business day. The first candidate starts at the later of opening and the next ten-minute boundary at or after the database clock. Windows end by closing time. Capacity counts unrejected CREATED/ACCEPTED/PREPARING/READY orders assigned to that window. The singleton settings row lock serializes allocation within the order transaction. A valid idempotency replay returns the original window. No same-day capacity returns `409 ORDER_CAPACITY_UNAVAILABLE`. Issued and rejected orders release capacity. Closing intake prevents new orders.

**defaults:** The seed initializes each weekday to 09:00–20:00 Moscow time and capacity 5. [ADR-018](ADR-018-customer-pickup-selection.md) defines the service day, customer selection and the automatic omission/repeat path. APIs store and serialize pickup instants in canonical UTC. Staff and customer interfaces render the intervals in Moscow time.

**settings_effect:** Changed working hours/capacity affects future allocation only, never reassigns stored orders or erases audit. Reducing capacity below already booked active count stops new allocation for that slot but preserves existing commitments. Domain audit records settings change.

**source:** Fresh40:1565 screenshot/context confirms actual hours and active orders per ten-minute slot. Original MVP section4 explicitly excluded slots/staff-management; latest U007 full named-design delivery authorizes these bounded source features. Record that difference, not historical compatibility. Fresh source metadata/card evidence A01 supplies customer-name/pickup slots and Reject/Confirmed/Ready actions.

**risks:** The coordinated timezone contract affects the backend and both clients. Development starts from the canonical seed. No real order may be seeded merely to manufacture verification.

## Поставка

**primary_sources:** .github/workflows/development-delivery.yml push main, deploy/deploy.sh guarded expressa-development reset, root AGENTS deployment authorization, docs/70-deployment/Release-and-version-compatibility.md

**route:** Approved exact source → existing non-test checks → ordinary task commit/push main → existing development image workflow and deploy/run-remote.sh → actual HTTPS admin/customer/API → independent R06 deployed observation.

**urls:** https://admin.dev.expressa.vitykovskiy.ru/, https://dev.expressa.vitykovskiy.ru/, https://api.dev.expressa.vitykovskiy.ru

## Последствия и границы проверки

Только конкретные требования этого ADR заменяют противоречащие композиционные
ограничения ADR-011 и прежние исключения MVP; технический DoD не ослабляется.
Существующие versioned endpoints не удаляются и не меняют обязательность полей.
Новые source-команды адаптируются к прежним domain/application invariants.
OpenAPI и клиентские снимки публикуются после реализации маршрутов; до этого
перечисленные новые endpoint — требования, не наблюдаемый факт реализации.

Часы, UTC и автоматическое выделение ближайшего окна — явная выбранная политика,
поскольку макет не определяет часовой пояс или клиентский выбор времени.
Поздний заказ может получить ORDER_CAPACITY_UNAVAILABLE; действующие заказы
никогда не перемещаются. Новые первичные требования о времени требуют точечного
пересмотра этой политики до поставки.

Данные local/development пересоздаются из текущих schema.sql и seed.
Настройки seed: 09:00–20:00 UTC, вместимость 5; существующий каталог и
bootstrap administrator сохраняются без дополнительных проверочных персон
или заказов. Повторный seed не перезаписывает сохранённые рабочие настройки.

Форматирование, lint, typecheck и build подтверждают только статическую часть.
Нужны независимое ревью backend, осмотр последнего UI и независимая проверка
реальной development-поставки; они не заменяют пользовательскую приёмку.

## Подписи размеров

Администратор вводит подпись ценового варианта, например «220 мл». После удаления пробелов по краям и сведения последовательностей пробельных символов к одному пробелу подпись содержит от 1 до 120 символов. В пределах товара подписи уникальны без учёта регистра. Сохранённые подписи S, M и L редактируются наравне с другими. Новые строки открываются с пустой подписью. У товара с фиксированной ценой подпись порции остаётся отдельным полем. Исторический снимок заказа хранит скопированную подпись.

## Одно заполненное значение размера

Уточнение по прямому требованию пользователя:
ценовая модель с `price=null`, `portionLabel=null` допускает одну или больше
реальных `priceChoices`. Одна опция остаётся опцией со своим ID и подписью
в меню, корзине и snapshot заказа; она не преобразуется в фиксированную цену.
Товар с фиксированной ценой по-прежнему имеет пустой список опций.

В каждой строке заполните подпись и цену. Допустимы целые цены от 0 до 2147483647. Явный 0 является ценой. Незавершённая или неверная строка блокирует
сохранение. При повторном открытии редактор показывает сохранённые строки в
их порядке.

Опцию исключает кнопка с корзиной в строке размера или переход на фиксированную
цену. До отправки требуется подтверждение конкретной версии черновика с перечислением удаляемых опций;
отмена оставляет черновик и сохранённые данные. Сервер архивирует исключённые
ID, сохраняет ID и доступность оставшихся. Добавление строки после сохранения
исключения создаёт новую опцию. Исторические snapshots заказов не меняются.
Для заказа товара с любым непустым списком требуется действующий доступный
`priceChoiceId`; отсутствие, чужой ID или недоступная опция отклоняются.
Это уточнение заменяет прежнее программное ограничение «не меньше двух»,
сохраняет существующую модель ценовых опций и идентификаторов.

## Группы, доступность и представление по U004

Поздние U007/U008 отменяют прежнее объединённое редактирование группы и опций
и собственные группы товара. Группа создаётся пустой; отдельные диалоги наполняют
её опциями. У группы только имя и флаг «Единственное значение», при создании
сохраняется переключатель вида категории/группы. Категория выбирает несколько
групп через мультиселект. Source-контракты раздела «Меню» выше обновлены.

Первый неархивный вариант по порядку — default, включая платный. Клиент выбирает
его только если он доступен; следующая доступная опция не подставляется.
Одиночный выбор заменяет предыдущий; multiple позволяет независимые значения.
Сервер сохраняет цены и исторические snapshots заказа. Группы применяются
только через category_modifier_groups в публичном меню и проверке заказа.
Продуктовые поля source/admin-v3 и их persistence-порт были удалены. Тогда API
доступности сохранял пустое поле совместимости, а схема — неиспользуемую таблицу
`product_modifier_groups`. Поле удалено из текущего
[API доступности](../../50-interfaces/Back-office-API.md). Таблица исключена из
[схемы для новых одноразовых баз](ADR-007-disposable-database-bootstrap.md).
Прежнее распределение seed по товарам не переносится объединением на категории.
Это явное изменение контракта по новым требованиям, а не восстановление файлов
из Git. Остальные действующие endpoints и согласованные функции сохраняются.

Общий выключатель товара является gate для его ценовых вариантов, но не
меняет их сохранённые флаги. Эффективная доступность варианта равна
`product.isAvailable && choice.isAvailable`. Вложенные строки показывают эту
доступность, а родительский переключатель — собственный флаг товара. Повторное
включение восстанавливает прежнее сочетание размеров. При ошибке или
неподтверждённом результате записи сохраняется последнее подтверждённое
состояние. Только сотрудник может повторить запись с тем же целевым значением.
После подтверждённой записи клиент перечитывает всю иерархию. Если это чтение
не удалось, «Повторить» запускает только чтение. Инварианты задаёт
[домен доступности](../../30-domain/Availability.md), ручной повтор и
восстановление чтения — [UI-контракт](../../50-interfaces/Back-office-UI.md#доступность).

Окно получения отображается как HH:mm–HH:mm по Москве без даты или обозначения
часового пояса. Настройки используют московские часы. Исторический контекст
и аудит дат сохраняются отдельно. Полный номер сотрудника и его фильтры не сокращаются.
