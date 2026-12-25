---
title: "ADR-022. Единая версия Expressa"
type: adr
status: accepted
owner: root
last_verified: 2026-12-25
sources:
  - ../../../backend/package.json
  - ../../../front-office/package.json
  - ../../../back-office/package.json
  - ../../70-deployment/Release-and-version-compatibility.md
knowledge_role: decision
scope: system
---

# ADR-022. Единая версия Expressa

## Контекст

При выпуске админки `1.7.0` клиент и сервер сохранили номер `1.6.0`.
По номеру в аккаунте нельзя было понять, получил ли клиент новый выпуск.

## Решение

Начиная с `1.7.0`, все три приложения получают один номер выпуска по SemVer.
Это заменяет независимую нумерацию из Q-REL-001 и
[ADR-001](ADR-001-Root-repository-structure.md). Каждый компонент по-прежнему
читает версию из собственного `package.json` и собирается отдельно.

В аккаунте клиент показывает собственную версию и версию сервера из API.
До завершения обновления они могут различаться. Повторную сборку того же
выпуска PWA распознаёт по уникальному ID сборки.
[Порядок выпуска и обновления](../../70-deployment/Release-and-version-compatibility.md).
