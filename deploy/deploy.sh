#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

fail() { printf 'deploy: %s\n' "$1" >&2; exit 1; }
[[ "$#" == 4 && "$1" == --environment && "$2" =~ ^(development|staging|production)$ && "$3" =~ ^(deploy|adopt|provision|provision-schema|private-first-fleet|resume|repair|clean-scratch)$ && "$4" == all ]] ||
  fail 'expected --environment development|staging|production deploy|adopt|provision|provision-schema|private-first-fleet|resume|repair|clean-scratch all'
target="$2"
mode="$3"
if [[ "$target" == production && "$mode" == adopt ]]; then
  fail 'legacy adoption is supported only in development and staging'
fi
if [[ "$mode" == provision-schema && "$target" != production ]]; then
  fail 'schema provisioning is production-only'
fi
if [[ "$mode" == private-first-fleet && "$target" != production ]]; then
  fail 'private first-fleet delivery is production-only'
fi
root="${DEPLOY_ROOT:-/srv/expressa}/$target"
scripts="$(cd -- "$(dirname -- "$0")" && pwd)"
state="$root/state"
for configuration in "$state/database.env" "$state/.deploy.lock"; do
  [[ -f "$configuration" && ! -L "$configuration" ]] || fail 'target configuration or deployment lock is missing'
done
exec 8<>"$state/.deploy.lock"
flock --exclusive --nonblock 8 || fail 'target deployment already active'
if [[ "$target" == staging ]]; then
  cutover_lock="$HOME/.expressa-staging-rollouts/staging-cutover.lock"
  [[ -f "$cutover_lock" && ! -L "$cutover_lock" ]] || fail 'staging cutover lock missing'
  exec 9<>"$cutover_lock"
  flock --exclusive --nonblock 9 || fail 'staging cutover already active'
fi
# Защищённые shell-файлы принадлежат учётной записи поставки.
set -a
if [[ "$mode" != provision-schema ]]; then
  [[ -f "$root/runtime.env" && ! -L "$root/runtime.env" ]] || fail 'target runtime configuration is missing'
  # shellcheck source=/dev/null
  source "$root/runtime.env"
fi
# shellcheck source=/dev/null
source "$state/database.env"
set +a
# shellcheck source=deploy/release-state.sh
source "$scripts/release-state.sh"
if [[ "$mode" == clean-scratch ]]; then
  pending_receipt
  scratch_context
  clean_scratch || fail 'release-owned scratch cleanup incomplete'
  printf 'Scratch cleanup complete for %s\n' "${receipt##*/}"
  exit 0
fi
export DEPLOY_ENV="$target" NODE_ENV="$target"
: "${COMPOSE_PROJECT_NAME:?}" "${DATABASE_VOLUME:?}" "${DATABASE_BINDING:?}" "${POSTGRES_DB:?}" "${POSTGRES_USER:?}"
: "${DATA_NETWORK:?}" "${APP_NETWORK:?}"
[[ "$POSTGRES_DB" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ && "$POSTGRES_USER" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]] || fail 'invalid database identifiers'
case "$POSTGRES_DB" in postgres|template0|template1) fail 'system database' ;; esac
public_edge="expressa-$target-edge"
production_sms_egress="expressa-production-sms-egress"
[[ "$COMPOSE_PROJECT_NAME" == "expressa-$target" || "$COMPOSE_PROJECT_NAME" =~ ^expressa-${target}-[a-z0-9-]+$ ]] || fail 'wrong project'
[[ "$DATABASE_VOLUME" == "${COMPOSE_PROJECT_NAME}_postgres-data" && "$DATA_NETWORK" == "${COMPOSE_PROJECT_NAME}-data" ]] || fail 'wrong database volume or network'
[[ "$APP_NETWORK" == "${COMPOSE_PROJECT_NAME}-app" || ( "$APP_NETWORK" == "${COMPOSE_PROJECT_NAME}-edge" && "$APP_NETWORK" != "$public_edge" ) ]] || fail 'private service network required'
compose() { docker compose --project-name "$COMPOSE_PROJECT_NAME" --file "$scripts/compose.yml" "$@"; }
db() { docker exec -i -e "PGOPTIONS=-c timezone=UTC" "$1" psql -XqtA -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "${2:-$POSTGRES_DB}"; }
network_ids() { docker network inspect --format '{{range $id, $_ := .Containers}}{{println $id}}{{end}}' "$1"; }
aliases() { docker inspect --format "{{with index .NetworkSettings.Networks \"$public_edge\"}}{{range .Aliases}}{{println .}}{{end}}{{end}}" "$1"; }
identity_sql="SELECT (SELECT system_identifier FROM pg_control_system()) || '/' || oid || '/' || datname FROM pg_database WHERE datname=current_database()"

production_postgres_id() {
  # The provisioned production database may not have Compose's config-hash label.
  docker ps --no-trunc -q --filter "label=com.docker.compose.project=$COMPOSE_PROJECT_NAME" \
    --filter label=com.docker.compose.service=postgres
}

verify_database() {
  local postgres_id=$1
  local networks published_ports
  [[ "$postgres_id" =~ ^[a-f0-9]{64}$ ]] || fail 'expected one bound PostgreSQL service'
  docker volume inspect "$DATABASE_VOLUME" >/dev/null
  docker network inspect "$APP_NETWORK" "$DATA_NETWORK" "$public_edge" >/dev/null
  [[ "$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}' "$postgres_id")" == "$DATABASE_VOLUME" ]] || fail 'active volume mismatch'
  [[ "$(docker ps --no-trunc --filter "volume=$DATABASE_VOLUME" -q)" == "$postgres_id" ]] || fail 'volume does not have one active owner'
  networks="$(docker inspect --format '{{range $n, $_ := .NetworkSettings.Networks}}{{$n}}{{end}}' "$postgres_id")"
  published_ports="$(docker port "$postgres_id")"
  [[ "$networks" == "$DATA_NETWORK" && -z "$published_ports" ]] || fail 'database network is not isolated'
  [[ "$(docker network inspect --format '{{.Internal}}' "$DATA_NETWORK")" == true ]] || fail 'database network is not internal'
  [[ "$(db "$postgres_id" <<< "$identity_sql")" == "$DATABASE_BINDING" ]] || fail 'database binding changed'
  [[ "$(db "$postgres_id" <<< 'SHOW server_version_num')" =~ ^16[0-9]{4}$ ]] || fail 'expected PostgreSQL 16'
}

provision_schema() {
  local postgres_id backend_image record data_members app_members application_projects
  : "${DATABASE_URL:?Set the database-only URL in state/database.env}"
  backend_image="${DELIVERY_BACKEND_IMAGE:?}"
  [[ "$backend_image" =~ @sha256:[a-f0-9]{64}$ ]] || fail 'invalid backend image digest'
  for record in "$state/pending-release" "$state/application-project"; do
    [[ ! -e "$record" && ! -L "$record" ]] || fail 'schema provisioning requires an unused release target'
  done
  postgres_id="$(production_postgres_id)"
  verify_database "$postgres_id"
  [[ "$(docker ps --all --no-trunc --filter "volume=$DATABASE_VOLUME" -q)" == "$postgres_id" ]] ||
    fail 'schema provisioning requires a dedicated database volume'
  verify_ingress closed || fail 'production ingress must be closed'
  data_members="$(network_ids "$DATA_NETWORK")"
  app_members="$(network_ids "$APP_NETWORK")"
  [[ "$data_members" == "$postgres_id" && -z "$app_members" ]] || fail 'schema provisioning requires empty application networks'
  application_projects="$(docker ps -a --filter label=com.docker.compose.project \
    --format '{{.Label "com.docker.compose.project"}} {{.Label "com.docker.compose.service"}}')"
  if grep -Eq "^($COMPOSE_PROJECT_NAME|expressa-production-app-[a-f0-9]{16}) (backend|front|back)$" <<< "$application_projects"; then
    fail 'schema provisioning requires no incumbent application'
  fi
  [[ "$(db "$postgres_id" <<< "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend' AND pid <> pg_backend_pid()")" == 0 ]] ||
    fail 'active database client remains'
  docker run --rm --pull never --network "$DATA_NETWORK" -e NODE_ENV -e DATABASE_URL -e DATABASE_BINDING \
    "$backend_image" dist/scripts/migrate-database.js provision-schema
}

if [[ "$mode" == provision-schema ]]; then
  provision_schema
  exit 0
fi

: "${BACKUP_DIRECTORY:?}" "${BACKUP_METRICS_DIRECTORY:?}"
: "${BACKUP_ENCRYPTION_KEY_FILE:?}" "${BACKUP_INTEGRITY_KEY_FILE:?}" "${BACKUP_RETENTION_DAYS:?}"
[[ "${BACKUP_DIRECTORY##*/}" == "$target" ]] || fail 'backup directory must be scoped to the target'
# Манифест поставки имеет приоритет над образами из прежнего runtime.env.
export BACKEND_IMAGE="${DELIVERY_BACKEND_IMAGE:?}" FRONT_IMAGE="${DELIVERY_FRONT_IMAGE:?}" BACK_IMAGE="${DELIVERY_BACK_IMAGE:?}"
for ref in "$BACKEND_IMAGE" "$FRONT_IMAGE" "$BACK_IMAGE"; do
  [[ "$ref" =~ @sha256:[a-f0-9]{64}$ ]] || fail 'invalid image digest'
done
if [[ "$target" == production ]]; then
  : "${ADMIN_1_NAME:?}" "${ADMIN_1_PHONE:?}" "${ADMIN_2_NAME:?}" "${ADMIN_2_PHONE:?}"
  [[ -z "${AUTH_DEVELOPMENT_OTP:-}${AUTH_OTP_MODE:-}${STAGING_TEST_OTP_CODE:-}${STAGING_TEST_PHONE_ALLOWLIST:-}${SMS_PILOT_TEST_PHONE:-}" ]] ||
    fail 'test OTP configuration is not allowed in production'
else
  export ADMIN_1_NAME="${DELIVERY_ADMIN_1_NAME:?}" ADMIN_1_PHONE="${DELIVERY_ADMIN_1_PHONE:?}"
  export ADMIN_2_NAME="${DELIVERY_ADMIN_2_NAME:?}" ADMIN_2_PHONE="${DELIVERY_ADMIN_2_PHONE:?}"
fi
if [[ "$target" == development ]]; then
  : "${CORS_ORIGINS:?}"
  for local_origin in 'http://127.0.0.1:5175' 'http://[::1]:5176'; do
    if [[ ",$CORS_ORIGINS," != *",$local_origin,"* ]]; then
      CORS_ORIGINS+=",$local_origin"
    fi
  done
  export CORS_ORIGINS
  export AUTH_DEVELOPMENT_OTP="${DELIVERY_AUTH_DEVELOPMENT_OTP:?}"
  export VAPID_SUBJECT="${DELIVERY_VAPID_SUBJECT:?}" VAPID_PUBLIC_KEY="${DELIVERY_VAPID_PUBLIC_KEY:?}" VAPID_PRIVATE_KEY="${DELIVERY_VAPID_PRIVATE_KEY:?}"
  export AUTH_SMS_PROVIDER="${DELIVERY_AUTH_SMS_PROVIDER:-}" SMS_PILOT_API_KEY="${DELIVERY_SMS_PILOT_API_KEY:-}" SMS_PILOT_TEST_PHONE="${DELIVERY_SMS_PILOT_TEST_PHONE:-}"
fi
export DATABASE_URL="${DATABASE_URL:-postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD:?}@postgres:5432/${POSTGRES_DB}}"
app_project="$COMPOSE_PROJECT_NAME"
if [[ -f "$state/application-project" ]]; then
  app_project="$(cat "$state/application-project")"
  [[ "$app_project" =~ ^expressa-${target}-app-[a-f0-9]{16}$ ]] || fail 'invalid active application project'
fi
app_compose() { docker compose --project-name "$app_project" --file "$scripts/compose.yml" "$@"; }
active_id() { app_compose ps -q "$1"; }
wait_health() {
  for _ in {1..60}; do
    [[ "$(docker inspect --format '{{.State.Health.Status}}' "$1")" != healthy ]] || return 0
    sleep 2
  done
  printf 'Service did not become healthy: %s\n' "$1" >&2
  return 1
}

# PostgreSQL должен уже работать на привязанном томе.
compose config -q
if [[ "$target" == production ]]; then
  postgres_id="$(production_postgres_id)"
else
  postgres_id="$(compose ps -q postgres)"
fi
verify_database "$postgres_id"
if [[ "$mode" == private-first-fleet ]]; then
  [[ "$COMPOSE_PROJECT_NAME" == expressa-production && "$APP_NETWORK" == expressa-production-app ]] ||
    fail 'private first fleet requires the canonical production project and application network'
  for origin in https://ekspressa.ru https://admin.ekspressa.ru; do
    [[ ",${CORS_ORIGINS:-}," == *",$origin,"* ]] || fail "private first fleet requires CORS origin $origin"
  done
  for record in "$state/pending-release" "$state/application-project"; do
    [[ ! -e "$record" && ! -L "$record" ]] || fail 'private first fleet requires an unused release target'
  done
  [[ "$(docker network inspect --format '{{.Internal}}' "$APP_NETWORK")" == true ]] ||
    fail 'first-fleet application network must be internal'
  data_members="$(network_ids "$DATA_NETWORK")"
  app_members="$(network_ids "$APP_NETWORK")"
  [[ "$data_members" == "$postgres_id" && -z "$app_members" ]] ||
    fail 'private first fleet requires empty application networks'
  application_projects="$(docker ps -a --filter label=com.docker.compose.project \
    --format '{{.Label "com.docker.compose.project"}} {{.Label "com.docker.compose.service"}}')"
  if grep -Eq '^expressa-production(-app-[a-f0-9]{16})? (backend|front|back)$' <<< "$application_projects"; then
    fail 'private first fleet requires no incumbent application'
  fi
  verify_ingress closed || fail 'production ingress must be closed'

  expected_schema_only="$(db "$postgres_id" <<'SQL'
SELECT (SELECT array_agg(name ORDER BY version) FROM public.schema_migrations)
         = ARRAY['0001-bootstrap.sql', '0002-close-order-intake.sql']::text[]
   AND (SELECT value FROM public.service_settings WHERE key = 'accepts_new_orders') IS FALSE
   AND NOT EXISTS (SELECT FROM public.categories)
   AND NOT EXISTS (SELECT FROM public.products)
   AND NOT EXISTS (SELECT FROM public.service_operating_settings)
   AND NOT EXISTS (SELECT FROM public.customers)
   AND NOT EXISTS (SELECT FROM public.orders);
SQL
  )"
  [[ "$expected_schema_only" == t ]] || fail 'expected a schema-only database with order intake disabled'

  compose pull backend front back
  compose run --rm --no-deps -T -e "DATABASE_BINDING=$DATABASE_BINDING" backend dist/scripts/migrate-database.js inspect

  if docker network inspect "$production_sms_egress" >/dev/null 2>&1; then
    fail 'private first-fleet egress network already exists'
  fi

  egress_id=''
  # The transactional roster command accepts the exact approved pair on retry.
  # Only the application and its egress may be removed after a startup failure.
  trap '
    if ! compose rm --stop --force backend front back; then
      printf "%s\n" "Private fleet cleanup incomplete. Inspect application containers before retrying." >&2
    fi
    if [[ -n "$egress_id" ]] && ! docker network rm "$egress_id" >/dev/null; then
      printf "%s\n" "Private fleet egress cleanup incomplete. Inspect the dedicated network before retrying." >&2
    fi
  ' EXIT
  egress_id="$(docker network create --driver bridge "$production_sms_egress")"
  compose up --detach --no-deps --no-build --pull never --wait --wait-timeout 180 backend front back

  backend_id="$(compose ps -q backend)"
  attach_production_sms_egress "$backend_id" || fail 'egress network must be reserved for the backend'

  for service in backend front back; do
    container_id="$(compose ps -q "$service")"
    networks="$(docker inspect --format '{{range $name, $_ := .NetworkSettings.Networks}}{{println $name}}{{end}}' "$container_id")"
    expected_networks="$APP_NETWORK"
    if [[ "$service" == backend ]]; then
      expected_networks+=$'\n'"$DATA_NETWORK"$'\n'"$production_sms_egress"
    fi
    published_ports="$(docker port "$container_id")"
    [[ "$networks" == "$expected_networks" && -z "$published_ports" ]] ||
      fail 'private first-fleet service has unexpected network or port bindings'
  done
  compose exec -T front wget -q --tries=1 --timeout=5 -O /dev/null http://127.0.0.1:8080/
  compose exec -T back wget -q --tries=1 --timeout=5 --header='Host: admin.ekspressa.ru' \
    -O /dev/null http://127.0.0.1:8080/
  check_smspilot_https "$backend_id" || fail 'private first-fleet SMSPilot verification failed'
  verify_ingress closed || fail 'production ingress changed'
  compose run --rm --no-deps -T -e "DATABASE_BINDING=$DATABASE_BINDING" backend \
    dist/scripts/provision-production-administrators.js
  trap - EXIT
  printf '%s\n' 'Private production fleet is healthy. Production ingress remains closed.'
  exit 0
fi
if [[ "$target" == production ]]; then
  egress_id="$(production_sms_egress_id)" || fail 'missing or invalid production SMS egress bridge'
fi
postgres_image="$(docker inspect --format '{{.Image}}' "$postgres_id")"

bundle() {
  printf '%s\n' "$target" "$COMPOSE_PROJECT_NAME" "$DATABASE_VOLUME" "$DATABASE_BINDING" "$BACKEND_IMAGE" "$FRONT_IMAGE" "$BACK_IMAGE"
}
export POSTGRES_CONTAINER="$postgres_id"
if [[ "$mode" == resume || "$mode" == repair ]]; then
  pending_receipt
  if [[ "$target" == production ]]; then
    [[ -f "$receipt/sms-egress" && ! -L "$receipt/sms-egress" ]] ||
      fail 'pending production release has no recorded SMS egress bridge'
    cmp -s <(printf '%s\n' "$egress_id") "$receipt/sms-egress" ||
      fail 'production SMS egress bridge changed since release preparation'
  fi
  if [[ "$mode" == repair ]]; then
    cmp -s <(bundle | head -4) <(head -4 "$receipt/bundle") || fail 'repair target changed'
  else
    cmp -s "$receipt/bundle" <(bundle) || fail 'resume requires the recorded target and image digests'
  fi
else
  [[ ! -e "$state/pending-release" ]] || fail 'unfinished release requires resume'
  receipt="$(mktemp -d "$state/release.XXXXXXXX")"
  bundle > "$receipt/bundle"
  printf '%s\n' "$mode" > "$receipt/mode"
  printf '%s\n' "$app_project" > "$receipt/previous-project"
  if [[ "$target" == production ]]; then
    printf '%s\n' "$egress_id" > "$receipt/sms-egress"
  fi
  openssl rand -hex 24 > "$receipt/dump-key"
  phase preparing
  basename "$receipt" > "$state/pending-release.next"
  mv -- "$state/pending-release.next" "$state/pending-release"
fi

scratch_context
own_transition=false
cleanup() {
  local status=$? stage
  trap - EXIT
  set +e
  stage="$(cat "$receipt/phase")"
  if [[ "$own_transition" == true && "$status" != 0 ]]; then
    case "$stage" in
      freezing|frozen|restoring) restore_incumbent || printf 'Recovery requires resume.\n' >&2 ;;
      migrating) wait_live_transaction && restore_incumbent || printf 'Database outcome requires resume.\n' >&2 ;;
      starting) recover_unchanged_application || printf 'Application recovery requires resume or repair.\n' >&2 ;;
    esac
  fi
  if ! clean_scratch; then
    printf 'Scratch cleanup pending for %s; use clean-scratch and resume.\n' "${receipt##*/}" >&2
    exit 1
  fi
  stage="$(cat "$receipt/phase")"
  if [[ "$stage" =~ ^(preparing|active|rolled-back)$ ]]; then
    if [[ "$stage" == active ]]; then
      [[ "$status" == 0 ]] || exit "$status"
      retire_incumbent || fail 'active release needs resume to retire the previous application'
    elif [[ "$stage" == rolled-back ]]; then
      reconcile_incumbent_owner || fail 'rolled-back release needs resume to confirm the previous application owner'
    fi
    [[ "$(cat "$state/pending-release")" == "${receipt##*/}" ]] || fail 'pending release changed'
    rm -f -- "$state/pending-release" || fail 'cannot clear the completed release'
  fi
  exit "$status"
}
trap cleanup EXIT
# После обрыва локальная копия БД может остаться с прежнего запуска этой же операции.
clean_scratch || fail 'cannot reclaim release-owned scratch resources'
mkdir -m 700 "$work"
dump_help="$(docker exec "$postgres_id" pg_dump --help)"
dump_key=()
if [[ "$dump_help" == *--restrict-key* ]]; then dump_key+=(--restrict-key="$(cat "$receipt/dump-key")"); fi
schema_digest() {
  docker exec "$1" pg_dump -s "${dump_key[@]}" -U "$POSTGRES_USER" -d "$2" | sha256sum || return 1
  db "$1" "$2" <<< 'SELECT extname,extversion FROM pg_extension ORDER BY 1'
}
security_digest() {
  db "$1" <<'SQL' | sha256sum
SELECT jsonb_build_array(pg_get_userbyid(datdba), datconnlimit, encoding, datcollate, datctype,
                         datlocprovider, daticulocale, daticurules, datcollversion, shobj_description(oid,'pg_database'))
FROM pg_database WHERE datname = current_database();
SELECT jsonb_build_array(pg_get_userbyid(a.grantor), CASE WHEN a.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END, a.privilege_type, a.is_grantable)
FROM pg_database d, LATERAL aclexplode(coalesce(d.datacl, acldefault('d', d.datdba))) a
WHERE d.datname = current_database() ORDER BY 1;
SELECT jsonb_build_array(CASE WHEN setrole=0 THEN NULL ELSE pg_get_userbyid(setrole) END, setting)
FROM pg_db_role_setting, unnest(setconfig) AS setting
WHERE setdatabase=(SELECT oid FROM pg_database WHERE datname=current_database()) ORDER BY 1;
SQL
}
if [[ "$mode" == resume || "$mode" == repair ]]; then
  stage="$(cat "$receipt/phase")"
  if [[ "$mode" == repair ]]; then
    [[ "$stage" == migrated || "$stage" == starting ]] || fail 'repair requires a committed transition before publication'
    matches_state candidate || fail 'repair database differs from the committed revision'
    verify_ingress closed || fail 'repair requires closed public routes'
    compose pull backend front back
    capture_schema_assets
    cmp -s "$work/assets.sha256" "$receipt/assets.sha256" || fail 'application repair changes the database contract'
    compose run --rm --no-deps -T -e "DATABASE_BINDING=$DATABASE_BINDING" backend dist/scripts/migrate-database.js inspect
    if [[ ! -e "$receipt/original-bundle" ]]; then cp "$receipt/bundle" "$receipt/original-bundle"; fi
    bundle > "$receipt/bundle.next"
    mv -- "$receipt/bundle.next" "$receipt/bundle"
    phase starting
    own_transition=true
    publish_candidate
    exit 0
  fi
  case "$stage" in
    preparing) exit 0 ;;
    starting)
      if matches_state predecessor && [[ -s "$receipt/previous-images" ]]; then
        recover_unchanged_application || fail 'cannot recover unchanged incumbent'
        exit 0
      fi
      matches_state candidate || fail 'unexpected candidate state' ;;
    freezing|frozen|restoring) restore_incumbent || fail 'incumbent or predecessor changed'; exit 0 ;;
    migrating)
      wait_live_transaction || fail 'cannot reconcile migration client'
      if matches_state predecessor; then restore_incumbent || fail 'cannot recover incumbent'; exit 0; fi
      matches_state candidate || fail 'unrecognized migration outcome'
      phase migrated ;;
    migrated|publishing|activating)
      matches_state candidate || fail 'candidate schema, permissions or ledger changed' ;;
    active)
      app_project="$candidate_project"
      verify_ingress public || fail 'active routes changed'
      if [[ "$target" == production ]]; then
        verify_production_sms_egress "$(active_id backend)" || fail 'active SMS egress owner changed'
      fi
      exit 0 ;;
    rolled-back) exit 0 ;;
    *) fail 'unknown release phase' ;;
  esac
  compose run --rm --no-deps -T -e "DATABASE_BINDING=$DATABASE_BINDING" backend dist/scripts/migrate-database.js inspect
  own_transition=true
  publish_candidate
  exit 0
fi
compose pull backend front back
capture_schema_assets
cp "$work/assets.sha256" "$receipt/assets.sha256"
compose run --rm --no-deps -T -e "DATABASE_BINDING=$DATABASE_BINDING" backend dist/scripts/migrate-database.js inspect
: "${MINIMUM_FREE_BYTES:?}"
[[ "$MINIMUM_FREE_BYTES" =~ ^[1-9][0-9]*$ ]] || fail 'invalid free space reserve'
mkdir -p "$BACKUP_DIRECTORY"
bash "$scripts/backup.sh" prepare-metrics
docker_root="$(docker info --format '{{.DockerRootDir}}')"
backup_path="$(realpath -e "$BACKUP_DIRECTORY")"
volume_path="$(docker volume inspect --format '{{.Mountpoint}}' "$DATABASE_VOLUME")"
for storage in "$docker_root" "$volume_path"; do
  [[ "$backup_path" != "$storage" && "$backup_path" != "$storage/"* ]] || fail 'backup must be outside Docker and its active volume'
done
db_bytes="$(db "$postgres_id" <<< 'SELECT pg_database_size(current_database())')"
for directory in "$docker_root" "$BACKUP_DIRECTORY" "$work"; do
  free_bytes="$(df -P -B1 "$directory" | awk 'END {print $4}')"
  (( free_bytes >= 3 * db_bytes + MINIMUM_FREE_BYTES )) || fail 'insufficient disk capacity'
done
for key in "$BACKUP_ENCRYPTION_KEY_FILE" "$BACKUP_INTEGRITY_KEY_FILE"; do
  [[ -s "$key" && -r "$key" && ! -L "$key" ]] || fail 'backup key missing'
done
docker volume create --label "$scratch_label" "$scratch_volume" >/dev/null
[[ "$(docker volume inspect --format '{{index .Labels "io.expressa.release"}}' "$scratch_volume")" == "$release_key" ]] || fail 'scratch volume owner changed'
docker run -d --name "$reference" --label "$scratch_label" --network none \
  --mount "type=volume,src=$scratch_volume,dst=/var/lib/postgresql/data" \
  -e POSTGRES_HOST_AUTH_METHOD=trust -e "POSTGRES_USER=$POSTGRES_USER" -e POSTGRES_DB=postgres "$postgres_image" >/dev/null
for _ in {1..45}; do
  docker exec "$reference" pg_isready -h 127.0.0.1 -U "$POSTGRES_USER" -d postgres >/dev/null && break
  sleep 1
done
# Для изолированного восстановления достаточно имён ролей. Глобальные пароли и полномочия не копируются.
db "$postgres_id" <<< "SELECT format('CREATE ROLE %I NOLOGIN;',rolname) FROM pg_roles WHERE rolname !~ '^pg_' AND rolname <> current_user" |
  db "$reference" postgres >/dev/null 2>&1 || fail 'cannot prepare recovery roles'
reference_runner() {
  local database=$1 operation=$2
  shift 2
  local binding variable
  local -a runtime_flags=()
  binding="$(db "$reference" "$database" <<< "$identity_sql")" || return 1
  for variable in NODE_ENV CORS_ORIGINS AUTH_ACCESS_TOKEN_SECRET AUTH_OTP_PEPPER VAPID_SUBJECT VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY \
    ADMIN_1_NAME ADMIN_1_PHONE ADMIN_2_NAME ADMIN_2_PHONE AUTH_DEVELOPMENT_OTP AUTH_OTP_MODE STAGING_TEST_OTP_CODE STAGING_TEST_PHONE_ALLOWLIST \
    AUTH_SMS_PROVIDER SMS_PILOT_API_KEY SMS_PILOT_TEST_PHONE SMS_RU_API_ID SMS_RU_SENDER ADOPTION_STAFF_IDS ADOPTION_NEW_ADMIN_SLOTS; do
    runtime_flags+=(-e "$variable")
  done
  docker run --rm --name "$scratch_prefix-runner" --label "$scratch_label" --network "container:$reference" "${runtime_flags[@]}" -e PORT=3000 \
    -e "DATABASE_URL=postgresql://$POSTGRES_USER@127.0.0.1:5432/$database" -e "DATABASE_BINDING=$binding" -e "ATTESTED_DATABASE=$binding" \
    "$BACKEND_IMAGE" dist/scripts/migrate-database.js "$operation" "$@"
}
docker exec "$reference" createdb -U "$POSTGRES_USER" expressa_schema_reference
if [[ "$mode" == adopt ]]; then
  [[ "${ADOPTION_SOURCE_COMMIT:-}" == a0ab8659839a88302f4466ba34f8a152f9d9be2f ]] || fail 'unconfirmed legacy release provenance'
  db "$reference" expressa_schema_reference < "$work/migrations/0001-bootstrap.sql" > /dev/null
fi
predecessor="$(db "$postgres_id" <<< "SELECT to_regclass('public.schema_migrations') IS NOT NULL")"
if [[ "$mode" == deploy ]]; then
  [[ "$predecessor" == t ]] || fail 'first update requires explicit provision or supported legacy adoption'
  prefix="$(db "$postgres_id" <<< 'SELECT max(version) FROM public.schema_migrations')"
  [[ "$prefix" =~ ^[1-9][0-9]*$ ]] || fail 'invalid applied migration prefix'
  reference_runner expressa_schema_reference provision "$prefix"
else
  [[ "$predecessor" == f ]] || fail 'database is already versioned'
fi
schema_digest "$reference" expressa_schema_reference > "$work/expected"
schema_digest "$postgres_id" "$POSTGRES_DB" > "$receipt/predecessor.schema"
cmp -s "$work/expected" "$receipt/predecessor.schema" || fail 'unexpected predecessor schema or ledger'
ledger "$postgres_id" > "$receipt/predecessor.ledger"
security_digest "$postgres_id" > "$receipt/predecessor.security"
if [[ "$mode" == provision ]]; then
  verify_ingress closed || fail 'new environment already has public routes'
else
  verify_ingress public || fail 'unexpected incumbent route ownership'
fi
private_members="$(network_ids "$APP_NETWORK")"
for id in $private_members; do
  [[ "$id" == "$(active_id backend)" || "$id" == "$(active_id front)" || "$id" == "$(active_id back)" ]] || fail 'unknown application network member'
done
backend_id="$(active_id backend)"
if [[ "$target" == production ]]; then
  if [[ "$mode" == provision ]]; then
    sms_egress_members="$(network_ids "$egress_id")" || fail 'cannot inspect provision SMS egress bridge'
    [[ -z "$backend_id" && -z "$sms_egress_members" ]] ||
      fail 'production provision requires an empty dedicated SMS egress bridge'
  else
    verify_production_sms_egress "$backend_id" || fail 'incumbent SMS egress owner changed'
  fi
fi
data_members="$(network_ids "$DATA_NETWORK")"
for id in $data_members; do
  [[ "$id" == "$postgres_id" || "$id" == "$backend_id" ]] || fail 'unknown database network member'
done
record_fleet "$receipt/previous-images"
if [[ "$mode" == provision && -s "$receipt/previous-images" ]]; then fail 'new target already has application containers'; fi
if [[ "$mode" == adopt ]]; then
  printf '%s\n' "$ADOPTION_SOURCE_COMMIT" "${ADOPTION_STAFF_IDS:?}" "${ADOPTION_NEW_ADMIN_SLOTS:-}" > "$receipt/principal-disposition"
fi
[[ -z "$(docker ps -aq --filter "label=com.docker.compose.project=$candidate_project")" ]] || fail 'candidate application project already exists'
phase freezing
own_transition=true
app_compose stop front back backend
verify_ingress closed
[[ "$(network_ids "$DATA_NETWORK")" == "$postgres_id" ]] || fail 'database writer still connected'
[[ "$(db "$postgres_id" <<< "SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND backend_type='client backend' AND pid <> pg_backend_pid()")" == 0 ]] || fail 'active database client remains'
matches_state predecessor || fail 'predecessor changed since preflight'
phase frozen
backup_file="$(bash "$scripts/backup.sh")"
printf '%s\n' "$backup_file" > "$receipt/backup"
bash "$scripts/backup.sh" decrypt "$backup_file" | db "$reference" postgres >/dev/null 2>&1 || fail 'backup verification or restore failed'
schema_digest "$reference" "$POSTGRES_DB" > "$work/restored"
schema_digest "$postgres_id" "$POSTGRES_DB" > "$work/captured"
cmp -s "$work/restored" "$work/captured" || fail 'restored schema differs from source'
security_digest "$reference" > "$work/restored-security"
cmp -s "$work/restored-security" "$receipt/predecessor.security" || fail 'restored database permissions or settings differ'
# Полная сверка резервной копии включает каждое прежнее поле и каждую строку.
backup_rows() {
  local instance=$1 table tables
  tables="$(db "$instance" <<< "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")" || return 1
  for table in $tables; do
    [[ "$table" =~ ^[a-z_][a-z0-9_]*$ ]] || return 1
    db "$instance" <<< "SELECT '$table:' || encode(sha256(convert_to(to_jsonb(r)::text, 'UTF8')), 'hex') FROM public.$table r" || return 1
  done | LC_ALL=C sort
}
backup_rows "$postgres_id" > "$work/source"
backup_rows "$reference" > "$work/copy"
cmp -s "$work/source" "$work/copy" || fail 'restored data differs from source'
printf 'verified\n' > "$receipt/backup-restore"
docker exec "$reference" createdb -U "$POSTGRES_USER" expressa_expected_release
{ printf 'CREATE EXTENSION pgcrypto WITH SCHEMA public;\n'; cat "$work/schema.sql" "$work/ledger.sql"; } | db "$reference" expressa_expected_release >/dev/null
schema_digest "$reference" expressa_expected_release > "$receipt/candidate.schema"
reference_runner "$POSTGRES_DB" "$mode"
schema_digest "$reference" "$POSTGRES_DB" > "$work/rehearsed.schema"
cmp -s "$receipt/candidate.schema" "$work/rehearsed.schema" || fail 'upgraded schema differs from release contract'
ledger "$reference" > "$receipt/candidate.ledger"
phase migrating
compose run --rm --no-deps -T --name "$COMPOSE_PROJECT_NAME-release-migration" -e "DATABASE_BINDING=$DATABASE_BINDING" \
  -e "ATTESTED_DATABASE=$DATABASE_BINDING" -e ADOPTION_STAFF_IDS -e ADOPTION_NEW_ADMIN_SLOTS backend dist/scripts/migrate-database.js "$mode"
matches_state candidate || fail 'active schema, permissions or ledger differs from rehearsal'
phase migrated
publish_candidate
