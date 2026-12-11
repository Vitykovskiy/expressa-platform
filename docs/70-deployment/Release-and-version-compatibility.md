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

Релиз содержит backend, back-office и две сборки front-office одного коммита. Для клиентских сборок задают `VITE_APP_ENV=development` и `VITE_APP_ENV=staging`. Манифесты поставки содержат неизменяемые digest. Push в `development` поставляет development. Слияние pull request в [`main`](../80-conventions/Git-workflow.md#защита-main) запускает проверку сборки образов для staging. Эта проверка не публикует комплект образов. Для явно выбранной ветки и среды используйте ручной запуск workflow или передачу её манифеста через `deploy/run-remote.sh`. Для обеих сред используйте один собранный комплект.

Перед обновлением постоянная база должна соответствовать принятому предшественнику. Совместимость предыдущего приложения с уже применёнными ревизиями устанавливают до возврата трафика. Для нового выпуска поднимают версии затронутых компонентов с lock-файлами и записывают изменения в корневой CHANGELOG. Приватный пакет корневых инструментов не имеет версии. Tag и production требуют отдельного решения. [Регламент](Operations-runbook.md).
