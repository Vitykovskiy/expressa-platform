---
title: "Наблюдаемость"
type: operations
owner: root
last_verified: 2026-08-16
sources:
  - ../../backend/src/platform/observability/request-observability.middleware.ts
  - ../../backend/src/platform/observability/observability-metrics.service.ts
  - ../../deploy/ops-compose.yml
knowledge_role: operations
scope: system
---

# Наблюдаемость

Backend выдаёт `/health/live` для процесса, `/health/ready` после PostgreSQL и
непрефиксный `/metrics` для Prometheus. Каждый scrape `/metrics` выполняет
`SELECT 1` через существующий PostgreSQL boundary и публикует
`expressa_backend_readiness`: `1` при успехе, `0` при ошибке. Compose проверяет readiness backend после миграций и до подключения к внешней сети. [Health controller](../../backend/src/platform/health/health.controller.ts),
[метрики](../../backend/src/platform/observability/observability-metrics.service.ts),
[Compose](../../deploy/compose.yml), [deploy](../../deploy/deploy.sh).

Middleware выдаёт/принимает корректный `x-request-id`, пишет JSON request event;
filter добавляет requestId в безопасный error envelope. Метрики считают HTTP по
шаблону пути и классу статуса, API errors, неуспешные OTP request/verify,
отказы readiness, новые заказы и переходы заказа. [Middleware](../../backend/src/platform/observability/request-observability.middleware.ts),
[filter](../../backend/src/platform/observability/unified-exception.filter.ts),
[metrics](../../backend/src/platform/observability/observability-metrics.service.ts).

`deploy/ops-compose.yml` запускается отдельно для одной среды и подключается к
её edge-сети. Поставка закрепляет имя `backend` на edge-сети этой среды за активным API для сбора метрик по `backend:3000/metrics`. Compose содержит закреплённые образы Prometheus, Grafana, Alertmanager
и node-exporter. Grafana получает readiness PostgreSQL, 5xx, OTP failures,
заказов и резервных копий. Prometheus вызывает alerts при недоступности backend,
росте 5xx и отсутствии суточной копии. Alert readiness срабатывает при backend
down, отсутствии gauge либо значении `0`.

## Каталог метрик резервного копирования

Перед первым запуском ops Compose задайте `DEPLOY_ENV`, `GRAFANA_ADMIN_PASSWORD`
и абсолютный `BACKUP_METRICS_DIRECTORY` из привязки среды. Выполните
`bash deploy/backup.sh prepare-metrics` с экспортированным
`BACKUP_METRICS_DIRECTORY` от пользователя, который запускает копирование.
Скрипт создаёт выделенный каталог с режимом `0755` и проверяет, что пользователь
может писать, а node-exporter сможет читать каталог после монтирования.
Поставка выполняет эту же подготовку до остановки приложений. Compose
монтирует готовый каталог только для чтения.

Если каталог уже существует, до обновления проверьте, что конечный путь
принадлежит пользователю резервного копирования, является обычным каталогом
и содержит только метрики. Владелец может открыть доступ node-exporter командой
`chmod o+rx -- "$BACKUP_METRICS_DIRECTORY"` только для этого каталога.
Если Compose раньше создал каталог с другим владельцем, администратор
восстанавливает владельца только этого каталога. Повторите `prepare-metrics`.
Следующее резервирование заменит прежний `expressa_backup.prom` файлом с режимом
`0644`. [Скрипт резервирования](../../deploy/backup.sh).

## Конфигурация и состояние Alertmanager

Политика оператора требует, чтобы `ALERTMANAGER_CONFIG_FILE` указывал
на абсолютный обычный файл
`/etc/expressa/alertmanager/alertmanager.yml`, принадлежащий `expressa` с
режимом `0600`. Используйте обычный файл без симлинка. Адрес получателя и
учётные данные хранятся в этом файле на хосте.

Задайте `ALERTMANAGER_UID="$(id -u expressa)"` и
`ALERTMANAGER_GID="$(id -g expressa)"` в окружении Compose. Это числовые UID и
GID непривилегированного владельца конфигурации. Создайте отдельный
абсолютный `ALERTMANAGER_STORAGE_DIRECTORY` для этой среды, принадлежащий
`expressa` с режимом `0700`. Compose монтирует готовый файл конфигурации только
для чтения, а каталог состояния монтирует в `/alertmanager`. Alertmanager
создаёт `/alertmanager/data` при первом запуске и пишет туда под тем же UID
и GID.

При переходе со старого Compose сохраните состояние до пересоздания
контейнера. Запомните его ID, остановите только Alertmanager и от имени
`expressa` скопируйте содержимое его `/alertmanager` в новый пустой каталог
состояния командой
`docker cp "$previous_alertmanager:/alertmanager/." "$ALERTMANAGER_STORAGE_DIRECTORY"`,
где `previous_alertmanager` содержит записанный ID. Проверьте, что прежние
`data/nflog` и `data/silences` сохранили свои пути внутри нового каталога,
если эти файлы были в исходном хранилище. Пользователь `expressa` должен
иметь возможность читать и изменять копию. Сохраните исходное хранилище до
проверки запуска с новым монтированием. [Ops Compose](../../deploy/ops-compose.yml),
[alerts](../../deploy/prometheus/alerts.yml),
[dashboard](../../deploy/grafana/dashboards/expressa-operations.json).

Автоматический workflow проверки операций не поддерживается. Проверку
наблюдаемости и Alertmanager оператор выполняет вручную в development; её
результат не является E2E-gate или подтверждением постоянного хранения данных.
