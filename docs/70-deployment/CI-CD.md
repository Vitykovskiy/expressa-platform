---
title: "CI и поставка"
type: operations
owner: root
last_verified: 2026-12-16
sources:
  - ../../.husky/pre-push
  - ../../.github/workflows/development-delivery.yml
  - ../../.github/workflows/staging-build.yml
  - ../../.github/workflows/production-delivery.yml
  - ../../.github/workflows/delivery-ci.yml
  - ../../deploy/deploy.sh
knowledge_role: operations
scope: system
---

# CI и поставка

Reusable CI собирает образы приложений. Push в `development` запускает сборку и штатное обновление development через [Persistent delivery](../../.github/workflows/development-delivery.yml). Push в `main` запускает сборку образов backend, front-office в режиме `staging` и back-office. Клиентские приложения используют API по пути `/`. Обновление staging выполняется вручную. [Staging build](../../.github/workflows/staging-build.yml).

`delivery-ci.yml` проверяет документацию и синтаксис поставки. Husky pre-push выполняет применимые lint, typecheck и build. До явной приёмки пользователем автоматизированные тесты запрещены. После приёмки их запускают только по прямому запросу.

## Ручное обновление демо-стенда

После разрешения на поставку выберите в ручном запуске `Persistent delivery`
ветку `development`, `target=staging` и `mode=deploy` для обычного обновления.
Перед запуском сверьте исходную ревизию, workflow и вызываемые им сборки,
отсутствие автоматизированных тестов и настройки отдельного GitHub Environment
`staging`. Версия workflow в `development` выбирает окружение через
`matrix.target`. В опубликованной версии по умолчанию на `main` жёстко задано
окружение `development` даже для `target=staging`. Эту версию нельзя запускать
для демо. [Workflow в development](https://github.com/Vitykovskiy/expressa-platform/blob/development/.github/workflows/development-delivery.yml) · [Workflow в main](https://github.com/Vitykovskiy/expressa-platform/blob/main/.github/workflows/development-delivery.yml)

Для поставки уже собранных образов используйте проверенный манифест
`deploy-images-staging-<SHA>` и явную цель `staging` в
`deploy/run-remote.sh`. Загрузите SSH и остальные параметры только из
защищённых настроек staging. Операции `adopt` для существующей базы без
журнала и `provision` для заранее подготовленной пустой базы применяются
по [регламенту](Operations-runbook.md#выбор-операции).

## Настройки сервера поставки

[Карта SSH для оператора](Access-and-deployment-state.md#подключение-по-ssh)
описывает ручной вход. В CI пользователь поставки — `expressa-deploy`.
Development и staging размещены на Timeweb, production — на FirstVDS.
Workflow получает адрес сервера, ключ поставки и `known_hosts` из целевого
окружения. Алиасы рабочего компьютера и ключ root в него не передают.

Храните SSH-секреты каждого стенда в его GitHub Environment. В версии
`Persistent delivery` из `development` выбор `both` использует два
соответствующих окружения. Перед любым запуском сверьте, какое окружение
указано в выбранной версии workflow. Отсутствующее поле в окружении не
должно подменяться секретом репозитория или организации.

| Секрет                        | Назначение                                                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EXPRESSA_VPS_HOST`           | DNS-имя или IP сервера. IPv6-адрес указывается без скобок.                                                                                             |
| `EXPRESSA_VPS_PORT`           | Порт SSH.                                                                                                                                              |
| `EXPRESSA_VPS_DEPLOY_USER`    | Учётная запись поставки.                                                                                                                               |
| `EXPRESSA_VPS_DEPLOY_SSH_KEY` | Приватный ключ пользователя поставки.                                                                                                                  |
| `EXPRESSA_VPS_KNOWN_HOSTS`    | Строка `known_hosts` с ключом нужного сервера, сверенным через доверенную консоль. Для порта, отличного от `22`, имя в строке имеет вид `[host]:port`. |

При смене сервера подготовьте ресурсы стенда по [регламенту](Operations-runbook.md)
и обновите SSH-настройки выбранного окружения. Сборка отправляет образы через
SSH в реестр этого сервера на `127.0.0.1:5000`. Приложения и привязка базы читают
[свои файлы на сервере](Access-and-deployment-state.md).

## Production

The [Production delivery](../../.github/workflows/production-delivery.yml)
workflow selects pushes to `refs/heads/production` and uses GitHub Environment
`production`. It checks out the event commit, labels each image
with that commit and records the SHA, three image digests and both migration
sets in the release artifact. Both offices build with `VITE_APP_ENV=production`.

The release policy requires GitHub Environment `production` to allow only the
exact `production` branch and to require an explicit reviewer approval for
every deployment job, with administrator bypass disabled. The environment
approval releases the job and its secrets. Merge the
[`main` pull request](../80-conventions/Git-workflow.md#защита-main-и-production)
under the branch rules, then verify the resulting `production` commit and
approve only the deployment job for that commit.
[GitHub deployment protections](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)

### Private first launch

Prepare and verify the [schema-only database](Production-environment-requirements.md#schema-only-initialization)
before dispatch. Set both [production origins](Production-environment-requirements.md#production-hosts-and-sms)
in `runtime.env`. Keep `EXPRESSA_PRODUCTION_ENABLED` unset. Cancel any ordinary
push run waiting for approval before starting the private run. In **Production
delivery**, select branch `production` and mode `private-first-fleet`. Verify the
run's commit and approve the `Production / private-first-fleet` job in the
protected environment.

The job checks the bound database, migration ledger, empty business tables
and disabled order intake. It starts the API and both offices without published
ports and keeps production ingress closed. Only the backend joins a separate
outbound bridge. The job checks SMSPilot HTTPS reachability without passing
the key or sending an SMS, and provisions only the two approved administrator
accounts in one transaction. An exact existing pair can be accepted on retry.

The job checks both office roots inside the containers and sends
`Host: admin.ekspressa.ru` to the private admin endpoint. This does not verify
browser HTTPS for that hostname. If startup fails, it attempts to remove only
the application services and their outbound bridge. Inspect these resources
before retrying an interrupted run.

Keep `EXPRESSA_PRODUCTION_ENABLED` unset while the
fleet is private. A production push or manual `deploy` uses the ordinary
update path, which requires a versioned database and an incumbent application
fleet with production routes. For an interrupted ordinary release, use the
recorded artifact and the [recovery procedure](Operations-runbook.md#прерывание).
[Current production status](Access-and-deployment-state.md#статус-production)

For manual dispatch, GitHub requires the workflow on the default branch. The
production job still selects the exact `production` ref.
[GitHub manual dispatch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch)

### Isolated release rehearsal

Use a disposable Linux VM or dedicated Docker daemon with no shared
development or staging resources. Export the selected source revision into a
clean directory. For a local candidate, record its base commit and SHA-256 of
every applied overlay file. Omit dotenv files, private keys and local build
outputs from the export. When transferring the export from macOS to Linux,
use `COPYFILE_DISABLE=1 tar --no-xattrs` to keep AppleDouble metadata out of
the migration directory. Run the following commands from that source directory
with a loopback registry already available in the isolated daemon.

```bash
export RELEASE_REF='<source commit or recorded candidate identifier>'
export RELEASE_REGISTRY='127.0.0.1:55400/expressa'
export RELEASE_PLATFORM='linux/arm64'

docker build --platform "$RELEASE_PLATFORM" -t "$RELEASE_REGISTRY/backend:$RELEASE_REF" backend
docker build --platform "$RELEASE_PLATFORM" --build-arg VITE_APP_ENV=production \
  --build-arg VITE_API_BASE_URL=/ -t "$RELEASE_REGISTRY/front-office:$RELEASE_REF" front-office
docker build --platform "$RELEASE_PLATFORM" --build-arg VITE_APP_ENV=production \
  --build-arg VITE_API_BASE_URL=/ -t "$RELEASE_REGISTRY/back-office:$RELEASE_REF" back-office

for service in backend front-office back-office; do
  docker push "$RELEASE_REGISTRY/$service:$RELEASE_REF"
done

image_digest() {
  docker image inspect --format '{{index .RepoDigests 0}}' "$RELEASE_REGISTRY/$1:$RELEASE_REF"
}
printf 'BACKEND_IMAGE=%s\nFRONT_IMAGE=%s\nBACK_IMAGE=%s\n' \
  "$(image_digest backend)" "$(image_digest front-office)" "$(image_digest back-office)" \
  > release-images.env
(
  cd backend
  sha256sum migrations/*.sql schema-only/*.sql
) > release-migrations.sha256
```

Record the target Linux architecture with the image digests. The recorded
ARM64 archive covers schema-only initialization and private Compose startup.
Its ordinary production `inspect` and `deploy` commands fail environment
validation. A VPS release requires separately reviewed production migration
validation, a first-fleet cutover, and images built from the approved source
for the verified VPS architecture. Keep the rehearsal evidence local.

Connect the backend digest to a new isolated PostgreSQL 16 database through the
[schema-only procedure](Production-environment-requirements.md#schema-only-initialization).
For a **local rehearsal only**, use a separate Compose override to publish
backend port `3000` and both office ports `8080` on three distinct
`127.0.0.1` ports inside the isolated daemon. Set the three digest references,
the isolated Compose project, network and volume bindings and synthetic
runtime values in a temporary Compose env file. Set both
`DEPLOY_ENV=production` and `NODE_ENV=production` there. Keep the PostgreSQL
port and public ingress closed.

```yaml
services:
  backend:
    ports: ["127.0.0.1:55413:3000"]
  front:
    ports: ["127.0.0.1:55411:8080"]
  back:
    ports: ["127.0.0.1:55412:8080"]
```

Save the override as `smoke-compose.yml` outside the tracked source. With the
schema initialized and the database already running, start the three local
services. Use the same project name as the bound database.
Compose waits up to 180 seconds for the application health checks before
running the HTTP probes. [Docker Compose startup options](https://docs.docker.com/reference/cli/docker/compose/up/).

```bash
docker compose --env-file "$SMOKE_ENV_FILE" --project-name "$SMOKE_PROJECT" \
  -f deploy/compose.yml -f "$SMOKE_OVERRIDE_FILE" \
  up -d --no-deps --wait --wait-timeout 180 backend front back &&
curl -fsS http://127.0.0.1:55413/health/live &&
curl -fsS http://127.0.0.1:55413/health/ready &&
curl -fsS http://127.0.0.1:55411/api/v3/public/menu &&
curl -fsS http://127.0.0.1:55412/api/v3/public/menu
```

Open both office roots on their respective loopback ports. Check the rendered
customer and staff screens without authentication. Recheck the ledger and zero
business counts after the requests, and stop the disposable environment.
