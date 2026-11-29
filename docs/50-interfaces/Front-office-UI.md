---
title: "Интерфейс front-office"
type: interface
owner: root
implementation_status: current
last_verified: 2026-10-08
sources:
  - ../../front-office/src/app/router.ts
  - ../../front-office/src/entities/customer/model/menu.store.ts
  - ../../front-office/src/features/checkout/checkout.store.ts
  - ../../front-office/src/pages/CartPage.vue
knowledge_role: requirements
scope: system
---

# Интерфейс front-office

## Реализация по исходникам

[Маршрутизатор](../../front-office/src/app/router.ts) регистрирует меню, корзину, OTP, историю и детали заказа. История и детали защищены customer guard. Безопасный внутренний `returnTo` определяет `getSafeAuthReturnTo` в [auth-return.ts](../../front-office/src/shared/lib/auth-return.ts).

| Область                            | Основной источник                                                                                                                                           |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Маршруты и потребляемый API        | [Контур front-office](../../front-office/docs/00-meta/Scope.md)                                                                                             |
| Меню и конфигурация                | [Локальная feature-нота](../../front-office/docs/30-features/Menu-and-configuration.md)                                                                     |
| Корзина, checkout и ошибки         | [Локальная feature-нота](../../front-office/docs/30-features/Cart-and-checkout.md), [межконтурный сценарий](../40-features/Authenticate-and-place-order.md) |
| История, детали и локальный повтор | [Локальная feature-нота](../../front-office/docs/30-features/Orders.md)                                                                                     |
| Переиспользуемый UI и владельцы    | [UI-контракты](../../front-office/docs/30-conventions/UI-contracts.md)                                                                                      |

[Актуальные макеты Front-Office](https://www.figma.com/design/aBzSjNwfqzczsmQzs7uAeW?node-id=284-2919).

## Требования к навигации customer

Ниже 1024px header всегда содержит один left-aligned touch-control с видимой
надписью «Экспресса» (и декоративной чашкой там, где она помещается), без
House. Его доступное имя — «Перейти в меню»: с корня
меню действие безопасно повторяет reset, с категории или товара возвращает в
корень MenuFlow, а с остальных маршрутов открывает `/`. Отдельного Home-action
нет. Back не принадлежит header: на category, product и details он находится
в отдельной left-aligned contextual row сразу под header и перед primary content
соответствующего экрана; он не входит в строку заголовка. Бренд всегда
начинается от левого content edge header. Справа в
постоянных позициях находятся «Аккаунт», «История заказов» и «Корзина».
Гость и вошедший customer видят те же действия в тех же местах: отличаются
только защищённый результат History и содержимое Account-диалога.

От 1024px сохраняется существующая боковая навигация: clickable brand, Menu,
History, Cart, categories и нижняя строка Account. Account остаётся постоянным
местом управления уведомлениями. Явный logout отвязывает только текущую
browser association и не меняет browser permission или local subscription. Точный
сценарий уведомлений — в [системной feature-ноте](../40-features/Track-history-and-repeat-order.md),
а контракт shell — в [UI-контрактах front-office](../../front-office/docs/30-conventions/UI-contracts.md).

## Требования к Account и пустой History

Кнопка аккаунта сразу открывает гостю модальное окно входа. В нём проходят
ввод телефона, проверка кода и первый ввод имени. Закрытие возвращает
к исходному экрану. Вошедший покупатель видит телефон, компактную строку
«Уведомления о заказах» и выход. Строка содержит статус и общий переключатель.
«Включены» означает, что покупатель получит уведомления в текущем браузере.
При ошибке проверки или переключения сохраняется прежний статус и появляется
общее всплывающее уведомление.

Диалог имеет один источник open-состояния, видимую 44px кнопку закрытия и
возвращает фокус фактическому desktop/mobile trigger после X, Escape и
backdrop. Повторное и быстрое открытие не создаёт второй диалог; reduced motion
не использует выезд из trigger. На 479/480 и 1023/1024 px нет overflow или
скачка layout.

При загрузке истории показывается скелетон. Пустая история и ошибка загрузки
используют экран «История заказов пуста» с действием «Перейти в меню». При
ошибке также появляется уведомление. Повторная загрузка доступна через
обновление страницы средствами браузера.

Кнопка действия на время запроса блокируется. Подпись и размеры сохраняются,
ожидание обозначает шиммер. Успешный ответ открывает следующий шаг. Ошибка
показывается общим уведомлением, форма сохраняет ввод и позволяет повторить
действие. [Компонент кнопки](../../front-office/src/shared/ui/customer/btn/UiBtn.vue).
