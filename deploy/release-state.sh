#!/usr/bin/env bash
# Подключается deploy.sh под блокировкой среды. Указатель хранится до доказанного исхода операции.
declare receipt public_edge target postgres_id identity_sql work state app_project candidate_project
declare production_sms_egress egress_id
declare reference schema_container scratch_prefix scratch_label scratch_volume release_key

pending_receipt() {
  local pending
  pending="$(cat "$state/pending-release")"
  [[ "$pending" =~ ^release\.[[:alnum:]]+$ ]] || fail 'invalid recovery receipt'
  receipt="$state/$pending"
  [[ -d "$receipt" && ! -L "$receipt" ]] || fail 'invalid receipt directory'
}

scratch_context() {
  cmp -s <(printf '%s\n' "$target" "$COMPOSE_PROJECT_NAME" "$DATABASE_VOLUME" "$DATABASE_BINDING") <(head -4 "$receipt/bundle") ||
    fail 'scratch receipt does not match the protected database binding'
  release_key="$(printf '%s\n' "$target" "$DATABASE_BINDING" "${receipt##*/}" | sha256sum | cut -c1-16)"
  candidate_project="expressa-$target-app-$release_key"
  scratch_prefix="expressa-$target-scratch-$release_key"
  scratch_label="io.expressa.release=$release_key"
  schema_container="$scratch_prefix-schema"
  reference="$scratch_prefix-postgres"
  scratch_volume="$scratch_prefix-pgdata"
  work="$receipt/work"
  [[ ! -L "$work" ]] || fail 'invalid scratch directory'
}

phase() {
  printf '%s\n' "$1" > "$receipt/phase.next" || return 1
  mv -- "$receipt/phase.next" "$receipt/phase"
}

# Имена выводятся из среды, привязки базы и защищённой записи выпуска.
# Метка проверяется отдельно: совпадение имени само по себе не разрешает удаление.
clean_scratch() {
  local name containers volumes owner members
  containers="$(docker ps -a --format '{{.Names}}')" || return 1
  for name in "$scratch_prefix-runner" "$schema_container" "$reference"; do
    grep -Fxq -- "$name" <<< "$containers" || continue
    owner="$(docker inspect --format '{{index .Config.Labels "io.expressa.release"}}' "$name")" || return 1
    [[ "$owner" == "$release_key" ]] || return 1
    docker rm -f "$name" >/dev/null || return 1
  done
  volumes="$(docker volume ls --format '{{.Name}}')" || return 1
  if grep -Fxq -- "$scratch_volume" <<< "$volumes"; then
    [[ "$scratch_volume" != "$DATABASE_VOLUME" ]] || return 1
    owner="$(docker volume inspect --format '{{index .Labels "io.expressa.release"}}' "$scratch_volume")" || return 1
    [[ "$owner" == "$release_key" ]] || return 1
    members="$(docker ps -aq --filter "volume=$scratch_volume")" || return 1
    [[ -z "$members" ]] || return 1
    docker volume rm "$scratch_volume" >/dev/null || return 1
  fi
  [[ "$receipt" == "$state"/release.* && "${receipt##*/}" =~ ^release\.[[:alnum:]]+$ &&
     "$work" == "$receipt/work" && ! -L "$receipt" && ! -L "$work" ]] || return 1
  rm -rf -- "$work"
}

capture_schema_assets() {
  local volumes
  volumes="$(docker image inspect --format '{{if .Config.Volumes}}declared{{end}}' "$BACKEND_IMAGE")"
  [[ -z "$volumes" ]] || fail 'unexpected anonymous application volume'
  docker create --name "$schema_container" --label "$scratch_label" "$BACKEND_IMAGE" >/dev/null
  docker cp "$schema_container:/app/schema.sql" "$work/schema.sql"
  docker cp "$schema_container:/app/migration-ledger.sql" "$work/ledger.sql"
  docker cp "$schema_container:/app/migration-preservation.sql" "$work/preservation.sql"
  docker cp "$schema_container:/app/migrations" "$work/migrations"
  local -a additional_assets=()
  if [[ "$target" == production ]]; then
    docker cp "$schema_container:/app/schema-only" "$work/schema-only"
    additional_assets=(schema-only/0002-close-order-intake.sql)
  fi
  (cd "$work" && LC_ALL=C sha256sum schema.sql ledger.sql preservation.sql migrations/*.sql "${additional_assets[@]}") > "$work/assets.sha256"
}

production_sms_egress_id() {
  local network
  network="$(docker network inspect --format '{{.Id}} {{.Driver}} {{.Scope}} {{.Internal}}' "$production_sms_egress")" || return 1
  [[ "$network" =~ ^([a-f0-9]{64})\ bridge\ local\ false$ ]] || return 1
  printf '%s\n' "${BASH_REMATCH[1]}"
}

verify_production_sms_egress() {
  local backend=$1 members
  [[ "$backend" =~ ^[a-f0-9]{64}$ ]] || return 1
  members="$(network_ids "$egress_id")" || return 1
  [[ "$members" == "$backend" ]]
}

attach_production_sms_egress() {
  local backend=$1 members
  [[ "$backend" =~ ^[a-f0-9]{64}$ ]] || return 1
  members="$(network_ids "$egress_id")" || return 1
  if [[ -z "$members" ]]; then
    docker network connect --gw-priority 1 "$egress_id" "$backend" || return 1
  fi
  verify_production_sms_egress "$backend"
}

check_smspilot_https() {
  # Verify TLS without the API key or an SMS request.
  docker exec "$1" /nodejs/bin/node -e '
    fetch("https://smspilot.ru/api.php", {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    }).catch(() => {
      console.error("SMSPilot HTTPS endpoint is unreachable");
      process.exitCode = 1;
    });
  '
}

owners_of_alias() {
  local wanted=$1 member names members
  members="$(network_ids "$public_edge")" || return 1
  for member in $members; do
    names="$(aliases "$member")" || return 1
    if grep -Fxq -- "$wanted" <<< "$names"; then printf '%s\n' "$member"; fi
  done
}

verify_ingress() {
  local visibility=$1 service owners id
  for service in backend front back; do
    owners="$(owners_of_alias "$target-$service")" || return 1
    if [[ "$visibility" == public ]]; then
      id="$(app_compose ps --all -q "$service")" || return 1
      [[ -n "$id" && "$owners" == "$id" ]] || return 1
    else
      [[ -z "$owners" ]] || return 1
    fi
  done
}

record_fleet() {
  local file=$1 service id
  : > "$file"
  for service in backend front back; do
    id="$(active_id "$service")"
    [[ -n "$id" ]] || continue
    printf '%s %s %s\n' "$service" "$id" "$(docker inspect --format '{{.Config.Image}}' "$id")" >> "$file"
    aliases "$id" > "$file.$service.aliases"
  done
}

ledger() {
  local instance=$1 exists
  exists="$(db "$instance" <<< "SELECT to_regclass('public.schema_migrations') IS NOT NULL")" || return 1
  if [[ "$exists" == t ]]; then
    db "$instance" <<< 'SELECT version,name,checksum FROM public.schema_migrations ORDER BY version'
  else
    printf 'unversioned\n'
  fi
}

matches_state() {
  local prefix=$1
  [[ "$(db "$postgres_id" <<< "$identity_sql")" == "$DATABASE_BINDING" ]] || return 1
  schema_digest "$postgres_id" "$POSTGRES_DB" > "$work/observed.schema" || return 1
  ledger "$postgres_id" > "$work/observed.ledger" || return 1
  security_digest "$postgres_id" > "$work/observed.security" || return 1
  cmp -s "$receipt/$prefix.schema" "$work/observed.schema" &&
    cmp -s "$receipt/$prefix.ledger" "$work/observed.ledger" &&
    cmp -s "$receipt/predecessor.security" "$work/observed.security"
}

persist_application_project() {
  local pointer="$state/application-project"
  if [[ "$app_project" == "$COMPOSE_PROJECT_NAME" ]]; then
    # До первого переключения приложения выбираются по проекту базы.
    rm -f -- "$pointer"
    return
  fi
  [[ "$app_project" =~ ^expressa-${target}-app-[a-f0-9]{16}$ ]] || return 1
  printf '%s\n' "$app_project" > "$pointer.next" || return 1
  mv -- "$pointer.next" "$pointer"
}

reconcile_incumbent_owner() {
  local visibility=closed
  app_project="$(cat "$receipt/previous-project")" || return 1
  [[ -f "$receipt/previous-images" ]] || return 1
  if [[ -s "$receipt/previous-images" ]]; then visibility=public; fi
  verify_ingress "$visibility" || return 1
  if [[ "$target" == production && "$visibility" == public ]]; then
    verify_production_sms_egress "$(active_id backend)" || return 1
  fi
  persist_application_project
}

restore_incumbent() {
  local service id image saved present current
  matches_state predecessor || return 1
  while read -r service id image; do
    [[ "$(docker inspect --format '{{.Config.Image}}' "$id")" == "$image" ]] || return 1
    current="$(owners_of_alias "$target-$service")" || return 1
    [[ -z "$current" || "$current" == "$id" ]] || return 1
  done < "$receipt/previous-images"
  phase restoring || return 1
  while read -r service id image; do
    docker start "$id" >/dev/null || return 1
    wait_health "$id" || return 1
    if [[ "$target" == production && "$service" == backend ]]; then
      # An SMS provider outage must not prevent restoring the incumbent.
      attach_production_sms_egress "$id" || return 1
    fi
    present="$(aliases "$id")" || return 1
    if [[ -z "$present" ]]; then
      local -a flags=()
      while IFS= read -r saved; do
        if [[ -n "$saved" ]]; then flags+=(--alias "$saved"); fi
      done < "$receipt/previous-images.$service.aliases"
      docker network connect "${flags[@]}" "$public_edge" "$id" || return 1
      present="$(aliases "$id")" || return 1
    fi
    while IFS= read -r saved; do
      [[ -z "$saved" ]] || grep -Fxq -- "$saved" <<< "$present" || return 1
    done < "$receipt/previous-images.$service.aliases"
  done < "$receipt/previous-images"
  reconcile_incumbent_owner || return 1
  phase rolled-back || return 1
}

recover_unchanged_application() {
  local member service members
  matches_state predecessor || return 1
  verify_ingress closed || return 1
  [[ -s "$receipt/previous-images" && "$candidate_project" != "$(cat "$receipt/previous-project")" ]] || return 1
  members="$(docker ps -aq --filter "label=com.docker.compose.project=$candidate_project")" || return 1
  for member in $members; do
    service="$(docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}' "$member")" || return 1
    [[ "$service" =~ ^(backend|front|back)$ ]] || return 1
  done
  for member in $members; do docker rm -f "$member" >/dev/null || return 1; done
  restore_incumbent
}

retire_incumbent() {
  local service id image owner previous running remaining
  previous="$(cat "$receipt/previous-project")" || return 1
  [[ "$previous" != "$candidate_project" ]] || return 1
  while read -r service id image; do
    [[ "$service" =~ ^(backend|front|back)$ ]] || return 1
    remaining="$(docker ps -a --no-trunc -q --filter "id=$id")" || return 1
    [[ -n "$remaining" ]] || continue
    [[ "$remaining" == "$id" ]] || return 1
    owner="$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}} {{index .Config.Labels "com.docker.compose.service"}} {{.Config.Image}}' "$id")" || return 1
    running="$(docker inspect --format '{{.State.Running}}' "$id")" || return 1
    [[ "$owner" == "$previous $service $image" && "$running" == false ]] || return 1
    docker rm "$id" >/dev/null || return 1
  done < "$receipt/previous-images"
}

wait_live_transaction() {
  local runner="$COMPOSE_PROJECT_NAME-release-migration"
  if docker inspect "$runner" >/dev/null 2>&1; then
    docker wait "$runner" >/dev/null || ! docker inspect "$runner" >/dev/null 2>&1 || return 1
  fi
  db "$postgres_id" <<< 'SELECT pg_advisory_xact_lock(7249002)' >/dev/null
}

validate_candidate_fleet() {
  local service id image actual
  [[ "$(wc -l < "$receipt/candidate-images")" -eq 3 ]] || fail 'incomplete candidate fleet'
  while read -r service id image; do
    case "$service" in backend) actual=$BACKEND_IMAGE ;; front) actual=$FRONT_IMAGE ;; back) actual=$BACK_IMAGE ;; *) fail 'unknown candidate service' ;; esac
    [[ "$image" == "$actual" && "$(app_compose ps --all -q "$service")" == "$id" ]] || fail 'candidate identity changed'
  done < "$receipt/candidate-images"
}

detach_stopped_candidate() {
  local service id image member
  validate_candidate_fleet
  while read -r service id image; do
    member="$(docker inspect --format "{{with index .NetworkSettings.Networks \"$public_edge\"}}yes{{end}}" "$id")"
    if [[ "$member" == yes ]]; then docker network disconnect "$public_edge" "$id"; fi
  done < "$receipt/candidate-images"
  verify_ingress closed || fail 'candidate routes could not be closed'
}

publish_candidate() {
  local stage service id image backend owners name
  app_project="$candidate_project"
  [[ "$app_project" != "$(cat "$receipt/previous-project")" ]] || fail 'candidate must have its own project'
  stage="$(cat "$receipt/phase")"
  if [[ "$stage" == publishing || "$stage" == activating ]]; then
    validate_candidate_fleet
    backend="$(app_compose ps --all -q backend)"
    if [[ "$(docker inspect --format '{{.State.Running}}' "$backend")" != true ]]; then
      # После перезапуска Docker поднимаем тот же выпуск с закрытыми маршрутами и текущей базой.
      detach_stopped_candidate
      phase starting
      stage=starting
    fi
  fi
  if [[ "$stage" == migrated || "$stage" == starting ]]; then
    verify_ingress closed || fail 'candidate startup requires closed ingress'
    phase starting
    app_compose up -d --no-deps --force-recreate backend front back
    for service in backend front back; do wait_health "$(active_id "$service")"; done
    if [[ "$target" == production ]]; then
      backend="$(active_id backend)"
      attach_production_sms_egress "$backend" || fail 'candidate does not exclusively own SMS egress'
      # Publish the healthy UIs even when the external SMS provider is unavailable.
      if ! check_smspilot_https "$backend"; then
        printf '%s\n' 'SMSPilot HTTPS check failed. Verify TLS from the active backend after deployment.' >&2
      fi
    fi
    for service in front back; do
      docker exec "$(active_id "$service")" wget -q -O /dev/null http://127.0.0.1:8080/
      docker exec "$(active_id "$service")" wget -q -O /dev/null http://127.0.0.1:8080/api/v3/public/menu
    done
    record_fleet "$receipt/candidate-images"
    docker update --restart=no "$(active_id backend)" >/dev/null
    phase publishing
  fi

  validate_candidate_fleet
  backend="$(app_compose ps --all -q backend)"
  if [[ "$target" == production ]]; then
    verify_production_sms_egress "$backend" || fail 'candidate SMS egress owner changed'
  fi
  # Все HTTP-команды записи идут через backend. Заморозка процесса действует и для прокси обоих офисов.
  if [[ "$(cat "$receipt/phase")" == publishing ]]; then
    if [[ "$(docker inspect --format '{{.State.Paused}}' "$backend")" != true ]]; then docker pause "$backend" >/dev/null; fi
    while read -r service id image; do
      owners="$(owners_of_alias "$target-$service")"
      [[ -z "$owners" || "$owners" == "$id" ]] || fail 'foreign ingress owner'
      if [[ "$service" == backend ]]; then
        name="$(owners_of_alias backend)"
        [[ -z "$name" || "$name" == "$id" ]] || fail 'foreign monitoring alias'
      fi
      if [[ -z "$owners" ]]; then
        local -a flags=(--alias "$target-$service")
        if [[ "$service" == backend ]]; then flags+=(--alias backend); fi
        docker network connect "${flags[@]}" "$public_edge" "$id"
      fi
    done < "$receipt/candidate-images"
    verify_ingress public || fail 'candidate routes incomplete'
    [[ "$(owners_of_alias backend)" == "$backend" ]] || fail 'monitoring alias missing'
    printf 'possible\n' > "$receipt/writes-after-activation"
    phase activating
  fi
  # После снятия паузы возможны подтверждённые записи. Повтор только завершает публикацию.
  verify_ingress public || fail 'activation routes changed'
  if [[ "$(docker inspect --format '{{.State.Paused}}' "$backend")" == true ]]; then docker unpause "$backend" >/dev/null; fi
  [[ "$(docker inspect --format '{{.State.Running}}' "$backend")" == true ]] || fail 'backend stopped during activation'
  docker update --restart=unless-stopped "$backend" >/dev/null
  persist_application_project
  phase active
  if ! find "$BACKUP_DIRECTORY" -type f \( -name 'expressa-*.sql.enc' -o -name 'expressa-*.sql.enc.sha256' \) -mtime +"$BACKUP_RETENTION_DAYS" -delete; then
    printf 'Backup retention incomplete; release is active.\n' >&2
  fi
  printf 'Release receipt: %s\n' "$receipt"
}
