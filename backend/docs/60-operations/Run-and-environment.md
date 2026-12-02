---
title: "Запуск, безопасность и наблюдаемость"
type: operations
owner: backend
last_verified: 2026-12-03
sources:
  - ../../src/main.ts
  - ../../src/platform/config/environment.ts
  - ../../src/auth/adapters/sms-pilot.sender.ts
  - ../../Dockerfile
  - ../../scripts/initialize-database.ts
knowledge_role: operations
scope: backend
---

# Запуск, безопасность и наблюдаемость

Для local запускают PostgreSQL командой `docker compose -f compose.local.yml up -d`,
затем `npm run db:init`, `npm run seed` и `npm run start:dev`.
[Compose](../../compose.local.yml), [команды](../../package.json).

`db:init` допустим только для пустой базы. Local, test и development не хранят
данные между поддерживаемыми развёртываниями: база пересоздаётся из
`schema.sql`, после чего запускается seed. Миграций, backfill, backup/restore
и поставки staging/production в поддерживаемом пути нет.

Перед стартом проверяются `NODE_ENV`, `PORT`, `DATABASE_URL`, access-token
secret, OTP pepper, VAPID subject/public/private keys и точные `CORS_ORIGINS`.
Фиксированный OTP используется в local и development без SMSPILOT,
а также в local с публичным ключом эмулятора. Значения и проверки
определяет [environment](../../src/platform/config/environment.ts), безопасный
пример — [.env.example](../../.env.example).

HTTP middleware даёт requestId, структурный JSON-лог без query string и
метрики запросов/ошибок/readiness. Глобальный filter выдаёт безопасную ошибку;
readiness проверяет PostgreSQL. [Middleware](../../src/platform/observability/request-observability.middleware.ts),
[logger](../../src/platform/observability/observability-logger.service.ts),
[health](../../src/platform/health/health.controller.ts).

Backend доверяет forwarded адресу OTP только от private edge reverse-proxy peer;
прямой public peer использует собственный socket address, даже если прислал
`X-Forwarded-For`. Для proxy применяется ровно один hop.

Образ собирает TypeScript, запускается непривилегированным пользователем и
проверяет `/health/live`; SIGTERM закрывает приложение и прекращает новые
запросы. [Dockerfile](../../Dockerfile), [shutdown](../../src/main.ts).

## Локальная проверка СМС

В игнорируемом `backend/.env` задайте `AUTH_SMS_PROVIDER=smspilot`,
`SMS_PILOT_API_KEY` и один `SMS_PILOT_TEST_PHONE` в формате `+7XXXXXXXXXX`.
Перезапустите backend. Он отправляет запросы провайдеру только на указанный
номер, с общего имени `INFORM`.

- С публичным ключом из [документации SMSPILOT](https://smspilot.ru/apikey.php)
  запрос принимается эмулятором без доставки. При ручном входе используйте
  `AUTH_DEVELOPMENT_OTP`.
- С рабочим ключом и пополненным балансом на указанный номер приходит
  случайный шестизначный код. Введите код из СМС.

Для опубликованного стенда действует [настройка development](../../../docs/70-deployment/Environments.md#провайдер-смс).
