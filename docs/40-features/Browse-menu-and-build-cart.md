---
title: "Просмотр меню и сбор корзины"
type: feature
owner: root
implementation_status: current
last_verified: 2026-12-22
sources:
  - ../../front-office/docs/30-features/Menu-and-configuration.md
knowledge_role: implementation
scope: system
---

# Просмотр меню и сбор корзины

Описание по исходникам; runtime и визуальная приёмка этой редакцией не подтверждены.

Гость открывает front-office, получает `GET /api/v3/public/menu`, выбирает
категорию и конфигурирует товар; готовая позиция добавляется в локальную корзину.
Экран покрывает loading/error/empty и недоступные варианты. [Front menu](../../front-office/docs/30-features/Menu-and-configuration.md),
[маршрут](../../front-office/src/app/router.ts), [API](../../backend/openapi/openapi.json).

В [списке категорий](../50-interfaces/Front-office-UI.md#установка-из-меню)
покупатель может установить «Экспрессу» или закрыть подсказку и сразу
выбирать товары. Из Telegram можно скопировать публичную ссылку на меню.
Ссылка не переносит корзину или авторизацию между браузерами.

Корзина объединяет одинаковые конфигурации до 30 единиц в строке. На устройстве
сохраняются только идентификаторы товара, порции, добавок и количество.
Когда покупатель открывает корзину или меняет позицию, приложение запрашивает
актуальное меню. При недоступности порции можно выбрать другую, сохранив
подходящие опции. Сервер повторно проверяет цену и доступность при
`POST /api/v3/orders`. [Cart/checkout](../../front-office/docs/30-features/Cart-and-checkout.md),
[orders](../../backend/docs/30-domains/Orders.md).
