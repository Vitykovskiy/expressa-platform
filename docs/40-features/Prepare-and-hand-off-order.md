---
title: "Приготовление и выдача заказа"
type: feature
owner: root
last_verified: 2026-10-09
sources:
  - ../50-interfaces/Back-office-UI.md
  - ../30-domain/Order-lifecycle.md
  - ../30-domain/Order-snapshots.md
knowledge_role: requirements
scope: system
---

# Приготовление и выдача заказа

Сотрудник находит заказ, проверяет сохранённый состав, сумму и историю,
выполняет следующее допустимое действие. Стадии CREATED,
ACCEPTED, PREPARING, READY, ISSUED принадлежат
[жизненному циклу](../30-domain/Order-lifecycle.md).
[Снимок заказа](../30-domain/Order-snapshots.md) не подменяется текущим меню.

Оплата на кассе при получении. Выдача переводит READY в ISSUED.
После сбоя записи сотрудник может повторить действие. При конфликте стадии
уведомление предлагает обновить заказ. После сбоя чтения очередь скрыта,
доступно повторное чтение. [Действия с заказом](../50-interfaces/Back-office-UI.md#заказы).

[Контракт UI](../50-interfaces/Back-office-UI.md) и
[API](../50-interfaces/Back-office-API.md) определяют результат и обмен.
Сценарий не требует прежней карточки, панели, маршрута или компонента:
новая композиция выбирается по [ADR-011](../20-architecture/ADR/ADR-011-back-office-clean-slate.md).
