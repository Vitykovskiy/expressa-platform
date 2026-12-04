---
title: "Операционный запуск"
type: operations
owner: root
last_verified: 2026-09-14
sources:
  - ../../deploy/deploy.sh
  - ../../deploy/compose.yml
  - ../../deploy/run-remote.sh
knowledge_role: operations
scope: system
---

# Операционный запуск

Поддерживаемый запуск — `deploy.sh --environment development deploy all` через
development workflow. Скрипт читает VPS `runtime.env`, проверяет обязательные
секреты и image digest, поднимает PostgreSQL, проверяет конфигурацию backend
перед пересозданием development-базы,
выполняет `db:init` и seed, затем ждёт health backend, front-office и
back-office.

Перед development-поставкой синхронизируйте секреты
[доступа](Environments.md#доступ-к-development) и
[предустановленных администраторов](Environments.md#предустановленные-администраторы)
в GitHub Environment `development`.
Изменение файла без этой синхронизации и следующей development-поставки не
меняет учётные данные работающего стенда.
Для SMSPILOT синхронизируйте дополнительные секреты по
[инструкции провайдера СМС](Environments.md#провайдер-смс).

Пересоздание разрешено только compose-проекту `expressa-development` и его
сервису PostgreSQL. Это намеренно удаляет данные development. Миграций,
backfill, restore и отдельного E2E-стенда нет. Пользовательские потоки
принимаются вручную в работающем интерфейсе.
