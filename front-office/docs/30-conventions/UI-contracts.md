---
title: "Контракты повторно используемого UI"
type: ui-contract
owner: front-office
implementation_status: current
last_verified: 2026-08-11
sources:
  - ../../src/widgets/customer-shell/CustomerShell.vue
  - ../../src/shared/ui/customer/phone-input/UiPhoneInput.vue
knowledge_role: requirements
scope: front-office
---

# Контракты повторно используемого UI

Нота покрывает оболочку, примитивы и общие правила; поведение экранов находится
в feature-нотах. [Источник: shell](../../src/widgets/customer-shell/CustomerShell.vue).

| Контракт                | Поведение, данные и состояния                                                                                                                                                                                                                                                                                                                                          | Источник и проверка                                                                                                                                                                                                          |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell/navigation        | ниже 1024px показывает left-aligned button «Экспресса» без House с именем «Перейти в меню», а также постоянные Account, History и Cart. Back не входит в shell: category, product и order detail рендерят его в отдельной left-aligned contextual row под header и перед primary content, но не в title row. Отдельного Home-action нет. От 1024px сохраняется sidebar | [shell](../../src/widgets/customer-shell/CustomerShell.vue), [navigation](../../src/widgets/customer-shell/ShellNavigation.vue)                                                                                              |
| Button/icon button      | `disabled`/`loading` блокируют действие; icon button требует доступного имени. Profile icon имеет имя «Аккаунт», `aria-haspopup="dialog"` и возвращает фокус после закрытия диалога                                                                                                                                                                                    | [UiBtn](../../src/shared/ui/customer/btn/UiBtn.vue), [UiIconBtn](../../src/shared/ui/customer/icon-btn/UiIconBtn.vue)                                                                                                        |
| Phone/OTP поля          | оба принимают `modelValue`, `label`, `loading`, `disabled`, `readonly` и испускают только `update:modelValue`; loading отключает поле, phone задаёт tel/inputmode/auto-complete, OTP оставляет цифры и максимум шесть                                                                                                                                                  | [PhoneInput](../../src/shared/ui/customer/phone-input/UiPhoneInput.vue), [OtpInput](../../src/shared/ui/customer/otp-input/UiOtpInput.vue)                                                                                   |
| Dialog/progress/message | `UiDialog` принимает `modelValue`, необязательные `label` и `returnFocusTo`, сообщает `update:modelValue`; consumer повтора заказа передаёт actual trigger. Browser-проверка подтверждает контекстное имя и возврат фокуса после Escape/Отмены. Progress и field message показывают состояние вызывающего                                                              | [Dialog](../../src/shared/ui/customer/dialog/UiDialog.vue), [dialog spec](../../src/shared/ui/customer/dialog/UiDialog.spec.ts), [OrderPage](../../src/pages/OrderPage.vue), [order spec](../../src/pages/OrderPage.spec.ts) |

`AuthGatePrompt`, `UiPhoneInput`, `UiOtpInput` и `UiSurfaceCard` не
имеют runtime consumer и не описывают активный пользовательский
путь. Их props описывают layout, confirm, model
value, перенос текста и disabled/model state; AuthForm использует
`UiTextField`, не phone/OTP primitives. [Источники: shell](../../src/widgets/customer-shell/CustomerShell.vue),
[phone](../../src/shared/ui/customer/phone-input/UiPhoneInput.vue), [OTP](../../src/shared/ui/customer/otp-input/UiOtpInput.vue),
[surface](../../src/shared/ui/customer/surface-card/UiSurfaceCard.vue), [prompt](../../src/features/auth/AuthGatePrompt.vue), [form](../../src/features/auth/AuthForm.vue).

Минимальная ширина body — 320px. Shell остаётся full-page на всех ширинах;
reduced motion отключает анимации. Контентные
компоненты отвечают за own overflow/wrap. Канонические Customer tokens находятся
в [customer-tokens.css](../../src/styles/customer-tokens.css), импортируются
[main.css](../../src/styles/main.css), а статический адаптер Vuetify — в
[vuetify.ts](../../src/app/plugins/vuetify.ts). Используйте существующий
семантический token для изменяемых цвета, отступа, границы, radius и override;
исключения задаёт [Vue-code-style](../../../docs/40-quality/Vue-code-style.md).
Пользовательские сообщения и пропорциональный feedback задают
[preferences](../../../docs/40-quality/Product-quality-preferences.md).

`role`, `aria-*` и live region фиксируются там, где их задаёт компонент.
UiDialog задаёт доступное имя через `label`; `returnFocusTo` связывает текущий
runtime consumer с фактическим trigger. В Chrome browser-проверка подтверждает
Escape и «Отмена» для повтора заказа; она не заявляет screen-reader semantics.

Видимый label поля можно не показывать, когда задача экрана однозначно называет
вводимое значение, но программное имя остаётся. Placeholder тогда показывает
только формат и не заменяет имя или ошибку. В частности, phone field имеет имя
«Номер телефона», OTP — «Шестизначный код из сообщения»; точный текст экранов
владеет [authentication feature](../30-features/Authentication-and-returnTo.md).

Disclosure использует единственную native button-область: `aria-expanded`,
`aria-controls`, состояние chevron и полное меняющееся доступное имя должны
соответствовать друг другу. Видимая дублирующая подпись действия не нужна;
конкретную карточку описывает [orders feature](../30-features/Orders.md).

В desktop sidebar кнопка пользователя имеет один нейтральный стиль и иконку
профиля: «Войти» до входа, «Профиль» после входа. Номер телефона и копирайт
в sidebar не выводятся; данные аккаунта остаются в диалоге.

## Загрузка, действия и уведомления

Для загрузки данных используем [UiSkeleton](../../src/shared/ui/customer/skeleton/UiSkeleton.vue),
по форме близкий к содержимому. При запуске до показа приложения виден
круговой индикатор. Во время запроса [UiBtn](../../src/shared/ui/customer/btn/UiBtn.vue)
сохраняет исходную подпись и размеры, блокирует повторную отправку и
показывает шиммер. При reduced motion эффект статический.

[UiNotification](../../src/shared/ui/customer/notification/UiNotification.vue)
использует единые отступы, шрифт, оформление и иконки Lucide для вариантов
`warning`, `error` и `success`. Экран передаёт сообщение в
[контекст уведомлений](../../src/shared/ui/customer/notification/useCustomerNotifications.ts).
Пользовательский текст клиента или API передаётся обычной строкой.
Для технического сбоя берётся стандартная фраза сценария.

Временное уведомление появляется поверх экрана на четыре секунды. Закрытие
и таймер снимают только уведомление. Приглашение включить уведомления
содержит действия, остаётся видимым до выбора и использует ту же плашку.
На мобильном уведомление находится над нижней зоной действий, оставляя
видимыми навигацию и кнопку «Назад». Нажатия перехватывают только кнопки
самого уведомления. При активном диалоге входа или аккаунта нотификация
остаётся в его дереве доступности и доступна с клавиатуры.

## Диалоги аккаунта и входа

Гость открывает модальное окно входа, вошедший покупатель — настройки.
Аккаунт переиспользует `UiDialog`, `UiIconBtn`, `UiBtn` и
[UiToggle](../../src/shared/ui/customer/toggle/UiToggle.vue).
Основной вариант — «Фирменный синий»: тёмно-синяя карточка,
белые текст и иконки, мягкая светлая подложка строки уведомлений и контурная
кнопка выхода. Используются Customer tokens для поверхности аккаунта,
текста, границ, focus, spacing, radius и typography. Компактная карточка
имеет max-width 28rem, внутренний scroll и разделённый footer logout.
Текст и controls сохраняют contrast; orange-on-blue пара не используется.

Строка настроек содержит название «Уведомления о заказах», статус «Включены»
или «Выключены» и переключатель с областью нажатия 44 × 44 px. Статус относится
к текущему покупателю в текущем браузере. `UiToggle` получает подтверждённое
значение, сохраняет его при ожидании и блокирует повторное действие.
Подтверждённое отключение на сервере или устройстве считается успехом.

При сбое проверки, переключения или выхода появляется общее всплывающее
уведомление `error`. Открытый аккаунт показывает и результат проверки,
начатой на экране заказа. Ошибка сохраняет прежнее положение переключателя.
При заблокированном разрешении уведомление подсказывает, где его включить.

App — единственный владелец accountOpen. Account composition только эмитит
close. Оболочка разрешает текущий видимый account trigger в момент возврата
фокуса, включая смену mobile/desktop при открытом окне. `returnFocusTo` принимает
HTMLElement, component target или resolver текущего HTMLElement; resolver
вызывается при закрытии и после leave. Это focus target, а не Vuetify activator; реальный
slot activator других consumers сохраняет прежнюю семантику. X, Escape и
backdrop закрывают один раз, после leave фокус возвращается точно в
desktop/mobile trigger. Быстрые повторные клики создают не более одного dialog.
Шаги входа из профиля занимают одну запись браузерной истории. Закрытие
диалога и Back возвращают на исходный экран.
При prefers-reduced-motion: reduce нет пространственного выезда к trigger.
Видимая close-control и все targets не меньше 44px.

На 479/480 и 1023/1024 px нет horizontal overflow, обрезанного close или layout
jump; mobile actions могут занимать полную ширину, desktop dialog центрирован.
