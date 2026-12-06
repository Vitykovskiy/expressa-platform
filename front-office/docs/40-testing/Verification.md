---
title: "Проверка front-office"
type: verification
owner: front-office
last_verified: 2026-08-11
sources:
  - ../../package.json
  - ../../src/app/router.ts
  - ../../src/entities/customer/model/session.store.ts
  - ../../../AGENTS.md
knowledge_role: requirements
scope: front-office
---

# Проверка front-office

Команды и параметры принадлежат [package.json](../../package.json). `lint`,
`typecheck` и `build` проверяют код; `contract:check` сверяет
OpenAPI.

| Сценарий                                | Источники и границы проверки                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Меню, навигация, конфигурация и корзина | [Маршрутизатор](../../src/app/router.ts) и [корзина](../../src/entities/customer/model/cart.store.ts). Прежние ShellNavigation, MenuFlow и cart store specs отсутствуют. Навигацию и редактирование проверяют в браузере.                                                                                             |
| Phone/OTP и безопасный возврат          | Есть [spec формы](../../src/features/auth/AuthForm.spec.ts) и [spec безопасного возврата](../../src/shared/lib/auth-return.spec.ts). Прежний spec страницы кода отсутствует. Переходы после входа проверяют вручную.                                                                                                  |
| Оформление и ошибки API                 | Есть [spec API заказов](../../src/shared/api/orders.api.spec.ts) и [spec типов CartScreen](../../src/features/checkout/CartScreen.types.spec.ts). Последний проверяет обязательность новой суммы для повторного подтверждения на уровне типов. Прежний spec checkout store отсутствует. Оформление проверяют вручную. |

Карта сценариев и исходников — [COVERAGE](../COVERAGE.md).
Ссылки на specs подтверждают наличие исходников. Фактический прогон и ручную
приёмку фиксируют отдельно для проверяемой ревизии. Допустимость создания,
изменения и запуска тестов задаёт [корневой AGENTS.md](../../../AGENTS.md).

Visual snapshots с OS suffix — evidence, созданное на указанной платформе из
одной revision, а не ветка дизайна. Darwin image нельзя выдавать за Linux или
копировать в Linux baseline. Если текущий Linux прогон недоступен, Linux
visual verification записывается `unable_to_verify`; старый baseline не
принимается как актуальный.

Проверка mobile header подтверждает один left-aligned button «Экспресса» без
House с именем «Перейти в меню»: он возвращает в root с history, cart, auth,
category, product и order detail. Contextual `Назад` проверяется в отдельной
left-aligned row под header и перед primary content, а не в header или title
row; Account, History и Cart сохраняют позиции для guest и authenticated
sessions.

## Customer-контекст и регистрация

Реализация [auth API](../../src/shared/api/auth.api.ts) отправляет
`context=customer` при OTP verify, проверяет обязательные nullable memberships
и отображает DTO в профиль без scalar role. [Session store](../../src/entities/customer/model/session.store.ts)
и [маршрутизатор](../../src/app/router.ts) определяют enrollment по customer,
а [страница имени](../../src/pages/AuthNamePage.vue) принимает новое имя либо
подтверждает сохранённое без редактирования. Источник ожидаемого поведения —
[контракт входа](../30-features/Authentication-and-returnTo.md).

Ручная приёмка проверяет unnamed account, named employee без customer,
зарегистрированного клиента, staff-context, безопасный returnTo, 409 name conflict,
неопределённый результат и повтор, поздний ответ после выхода/замены сессии,
ошибку logout и сохранность корзины до успешного выхода. Push до регистрации
не доказывает enrollment; существующий invitation UI не расширяется.
Предпочтительный режим браузерных проверок — headless.

Прежняя запись о проверке регистрации фиксировала lint и contract:check.
Typecheck и build были заблокированы устаревшими fixtures. На том снимке
браузерная приёмка регистрации оставалась неподтверждённой. В текущем дереве
прежние specs session store и OrdersPage отсутствуют. Есть отдельный
[spec деталей заказа](../../src/pages/OrderPage.spec.ts). Статическая проверка и доступность формы телефона не
подтверждают вход и регистрацию в работающем приложении.
