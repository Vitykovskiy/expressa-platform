---
title: "Выпуск и совместимость версий"
type: operations
owner: root
last_verified: 2026-12-07
sources:
  - ../../.github/workflows/development-delivery.yml
  - ../../.github/workflows/staging-build.yml
  - ../../deploy/deploy.sh
knowledge_role: operations
scope: system
---

# Выпуск и совместимость версий

Для каждой выбранной среды workflow собирает из одного коммита три образа:
backend, front-office и back-office. Манифест среды фиксирует их неизменяемые
digest в `BACKEND_IMAGE`, `FRONT_IMAGE` и `BACK_IMAGE`. При выборе обеих сред
каждый комплект собирается отдельно.

Для веб-сборок `VITE_APP_ENV=development` задаёт префикс `[Dev]`, а
`VITE_APP_ENV=staging` — `[Демо]`. Префикс добавляется к названию без пробела.
Название применяется в заголовках вкладок, manifest PWA и значке в шапке
front-office. Установленные приложения обновляют подпись по правилам браузера
и операционной системы.

Push в `development` поставляет development. Слияние pull request в
[`main`](../80-conventions/Git-workflow.md#защита-main) запускает проверку сборки
образов для staging без публикации. Для явно выбранной ветки и среды
используйте ручной запуск workflow или передачу её манифеста через
`deploy/run-remote.sh`.

Перед обновлением постоянная база должна соответствовать принятому предшественнику. Совместимость предыдущего приложения с уже применёнными ревизиями устанавливают до возврата трафика. Для нового выпуска поднимают версии затронутых компонентов с lock-файлами и записывают изменения в корневой CHANGELOG. Приватный пакет корневых инструментов не имеет версии. Tag и production требуют отдельного решения. [Регламент](Operations-runbook.md).
