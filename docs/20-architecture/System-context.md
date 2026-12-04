---
title: "Контекст системы"
type: architecture
owner: root
last_verified: 2026-08-11
sources:
  - ../../backend/openapi/openapi.json
  - ../../deploy/compose.yml
knowledge_role: implementation
scope: system
---

# Контекст системы

Customer использует front-office, сотрудник — back-office; оба клиента обращаются
к backend HTTP API. Backend хранит данные в PostgreSQL; поддерживаемый путь
включает local, test, development и staging. [API](../../backend/openapi/openapi.json),
[auth configuration](../../backend/src/auth/auth.module.ts).

Поставка собирает backend, front-office, back-office и PostgreSQL как отдельные
контейнеры. [Compose](../../deploy/compose.yml), [постоянные базы](ADR/ADR-020-persistent-deployment.md).
