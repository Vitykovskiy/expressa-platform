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

Local/test используют пустую базу и `db:init`. Development и staging сохраняют текущую базу и обновляют её через [поставку](../../../docs/70-deployment/Operations-runbook.md).

Перед стартом проверяются `NODE_ENV`, `PORT`, `DATABASE_URL`, access-token
secret, OTP pepper, VAPID subject/public/private keys и точные `CORS_ORIGINS`.
Фиксированный OTP используется в local и development без SMSPILOT, в staging
без SMSPILOT при `AUTH_OTP_MODE=staging_test` и в local с публичным ключом
эмулятора. Значения и проверки
определяет [environment](../../src/platform/config/environment.ts), безопасный
пример — [.env.example](../../.env.example).

HTTP middleware даёт requestId, структурный JSON-лог без query string и
метрики запросов/ошибок/readiness. Глобальный filter выдаёт безопасную ошибку;
readiness проверяет PostgreSQL. [Middleware](../../src/platform/observability/request-observability.middleware.ts),
[logger](../../src/platform/observability/observability-logger.service.ts),
[health](../../src/platform/health/health.controller.ts).

В development и staging Caddy задаёт `X-Forwarded-For` по адресу входящего
соединения. Nginx обоих офисов добавляет адрес Caddy, а на отдельном API-host
Caddy обращается к backend напрямую. Express учитывает до двух прокси из
частных сетей на этих стендах и до одного в остальных средах. Публичное
прямое соединение использует адрес сокета. Лимит OTP по источнику использует
проверенный таким образом IP-адрес клиента.
[Настройка HTTP](../../src/platform/http/http-configuration.ts).

Образ собирает TypeScript, запускается непривилегированным пользователем и
проверяет `/health/live`; SIGTERM закрывает приложение и прекращает новые
запросы. [Dockerfile](../../Dockerfile), [shutdown](../../src/main.ts).

## Локальная проверка СМС

В игнорируемом `backend/.env` задайте `AUTH_SMS_PROVIDER=smspilot`,
`SMS_PILOT_API_KEY` и один `SMS_PILOT_TEST_PHONE` в формате `+7XXXXXXXXXX`.
При запуске из терминала загрузите обновлённое окружение перед
`npm run start:dev`. Для контейнера передайте эти параметры вместе с
действующим окружением backend и пересоздайте контейнер, сохранив настройки
подключения к PostgreSQL и `CORS_ORIGINS`. Команда `docker restart`
использует параметры, с которыми контейнер был создан. После запуска проверьте
`GET /health/ready` и запросите код отдельно в каждом офисе.
Backend отправляет запросы провайдеру только на указанный номер, с общего имени
`INFORM`. Для входа в back-office у этого номера должен быть доступ сотрудника.

- С публичным ключом из [документации SMSPILOT](https://smspilot.ru/apikey.php)
  запрос принимается эмулятором без доставки. При ручном входе используйте
  `AUTH_DEVELOPMENT_OTP`.
- С рабочим ключом и пополненным балансом backend запрашивает отправку
  случайного шестизначного кода. Ответ `202` подтверждает, что SMSPILOT
  принял запрос на отправку. Доставку подтверждает получатель.

Конфигурацию опубликованных стендов описывает
[настройка SMSPILOT для development и staging](../../../docs/70-deployment/Environments.md#провайдер-смс).
