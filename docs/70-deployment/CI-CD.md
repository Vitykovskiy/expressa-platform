---
title: "CI и поставка"
type: operations
owner: root
last_verified: 2026-12-07
sources:
  - ../../.husky/pre-push
  - ../../.github/workflows/development-delivery.yml
  - ../../.github/workflows/staging-build.yml
  - ../../.github/workflows/delivery-ci.yml
  - ../../deploy/deploy.sh
knowledge_role: operations
scope: system
---

# CI и поставка

Reusable CI собирает образы приложений. Push в `development` запускает сборку и штатное обновление development через [Persistent delivery](../../.github/workflows/development-delivery.yml). Push в `main` запускает сборку образов backend, front-office в режиме `staging` и back-office. Клиентские приложения используют API по пути `/`. Обновление staging выполняется вручную. [Staging build](../../.github/workflows/staging-build.yml).

В ручном запуске `Persistent delivery` укажите ветку, среду (`development`, `staging` или `both`) и операцию. Обычная операция — `deploy`. `adopt` предназначен для существующей базы без журнала, `provision` — для заранее подготовленной пустой базы. Backend и back-office общие, у двух вариантов front-office разные digest. Для ручной поставки того же комплекта используйте сохранённые манифесты образов. [Workflow](../../.github/workflows/development-delivery.yml), [регламент](Operations-runbook.md).

`delivery-ci.yml` проверяет документацию и синтаксис поставки. Husky pre-push выполняет применимые lint, typecheck и build. До явной приёмки пользователем автоматизированные тесты запрещены. После приёмки их запускают только по прямому запросу.
