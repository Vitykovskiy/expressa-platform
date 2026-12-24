---
title: "Структура runtime"
type: architecture
owner: front-office
last_verified: 2026-12-20
sources:
  - ../../src/app/router.ts
  - ../../src/app/useAppUpdate.ts
  - ../../src/app/push-notifications.ts
  - ../../vite.config.ts
knowledge_role: implementation
scope: front-office
---

# Структура runtime

`app` создаёт Vue, Pinia, маршрутизатор, bootstrap сессии и PWA; `pages`
связывают маршрут с действиями; `widgets` собирают оболочку; `features` владеют
экранной логикой; `entities` владеют меню и корзиной; `shared` владеет HTTP,
настройкой и повторно используемым UI. [Источники: App](../../src/app/App.vue),
[router](../../src/app/router.ts).

При новом запуске [service worker](../../src/app/push-notifications.ts)
сначала запрашивает актуальный HTML. При отсутствии связи или ошибке 5xx
он использует сохранённую оболочку, если она доступна. Для первого перехода
со старого worker может понадобиться закрыть все окна приложения и открыть
его снова. Активация нового кеша сама по себе не перезагружает другие окна.

[Проверка сборки](../../src/app/useAppUpdate.ts) сверяет метку HTML с
`/build.json` по [правилам обновления](../../../docs/70-deployment/Release-and-version-compatibility.md#обновление-открытых-приложений).
[App](../../src/app/App.vue) и [страницы](../../src/shared/useUpdateBlocker.ts)
откладывают переключение при вводе данных, настройке товара, наличии комментария,
выборе времени, оформлении, повторе и отмене заказа. При неизвестном результате
оформления сохраняется исходная попытка. Автоматической повторной отправки нет.
Текущие URL и запись истории сохраняют маршрут и категорию меню.

Зависимости направлены вниз: `app -> pages -> widgets -> features -> entities -> shared`.

Заказ не является сущностью `entities`: его запрос и ответ принадлежат
`features/checkout` и `shared/api/orders.api`; страница читает завершённое
checkout-состояние. [Источники: store](../../src/features/checkout/checkout.store.ts),
[страница](../../src/pages/OrderPage.vue).

Проверка границ: [typecheck и тесты](../40-testing/Verification.md).

Карта раздела: [архитектура](INDEX.md).
