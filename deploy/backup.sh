#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

fail() { printf 'backup: %s\n' "$1" >&2; exit 1; }

prepare_metrics_directory() {
  : "${BACKUP_METRICS_DIRECTORY:?}"
  local directory=$BACKUP_METRICS_DIRECTORY
  [[ "$directory" == /* && "$directory" != / && ! -L "$directory" ]] || fail 'invalid metrics directory'

  # Только каталог коллектора открыт на чтение. Новые родительские каталоги остаются закрытыми.
  # shellcheck disable=SC2174
  mkdir -p -m 0755 -- "$directory"
  [[ -w "$directory" && -x "$directory" ]] || fail 'metrics directory is not writable'

  local mode
  mode="$(stat -c '%a' -- "$directory")"
  (( (8#$mode & 0005) == 0005 )) || fail 'metrics directory must allow node-exporter to read and traverse it'

  local metric_file="$directory/expressa_backup.prom"
  [[ ! -L "$metric_file" && ( ! -e "$metric_file" || -f "$metric_file" ) ]] || fail 'invalid metrics file'
}

if [[ "$#" == 1 && "$1" == prepare-metrics ]]; then
  prepare_metrics_directory
  exit 0
fi

: "${BACKUP_ENCRYPTION_KEY_FILE:?}" "${BACKUP_INTEGRITY_KEY_FILE:?}"
for key_file in "$BACKUP_ENCRYPTION_KEY_FILE" "$BACKUP_INTEGRITY_KEY_FILE"; do
  [[ -f "$key_file" && -s "$key_file" && -r "$key_file" && ! -L "$key_file" ]] || fail 'protected key is unavailable'
done
[[ ! "$BACKUP_ENCRYPTION_KEY_FILE" -ef "$BACKUP_INTEGRITY_KEY_FILE" ]] || fail 'distinct keys are required'

# Ключ читается из защищённого файла, без передачи в аргументах процесса.
integrity_mac() {
  python3 - "$BACKUP_INTEGRITY_KEY_FILE" "$1" <<'PY'
import hashlib
import hmac
import sys

with open(sys.argv[1], "rb") as key:
    material = key.read()
    if not material.strip():
        raise SystemExit("backup: empty integrity key")
    mac = hmac.new(material, digestmod=hashlib.sha256)
with open(sys.argv[2], "rb") as encrypted:
    for chunk in iter(lambda: encrypted.read(1024 * 1024), b""):
        mac.update(chunk)
print(mac.hexdigest())
PY
}

if [[ "${1:-}" == decrypt && "$#" == 2 ]]; then
  [[ -f "$2" && ! -L "$2" && -f "$2.sha256" ]] || fail 'backup or MAC missing'
  expected="$(cat -- "$2.sha256")"
  actual="$(integrity_mac "$2")"
  [[ "$actual" =~ ^[a-f0-9]{64}$ && "$actual" == "$expected" ]] || fail 'backup MAC mismatch'
  exec openssl enc -d -aes-256-cbc -pbkdf2 -pass "file:$BACKUP_ENCRYPTION_KEY_FILE" -in "$2"
fi
[[ "$#" == 0 ]] || fail 'expected no arguments, prepare-metrics or decrypt FILE'
: "${BACKUP_DIRECTORY:?}" "${BACKUP_RETENTION_DAYS:?}"
: "${POSTGRES_CONTAINER:?}" "${POSTGRES_DB:?}" "${POSTGRES_USER:?}"
[[ "$BACKUP_DIRECTORY" == /* && "$BACKUP_DIRECTORY" != / && ! -L "$BACKUP_DIRECTORY" ]] || fail 'invalid backup directory'
[[ "$BACKUP_RETENTION_DAYS" =~ ^[1-9][0-9]*$ ]] || fail 'invalid retention'
mkdir -p -- "$BACKUP_DIRECTORY"
prepare_metrics_directory

temporary_file="$(mktemp "$BACKUP_DIRECTORY/expressa-$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")"
backup_file="$temporary_file.sql.enc"
trap 'rm -f -- "$temporary_file" "$temporary_file.mac" "${temporary_metric:-}"' EXIT
temporary_metric="$(mktemp "$BACKUP_METRICS_DIRECTORY/.backup.XXXXXX")"
docker exec "$POSTGRES_CONTAINER" pg_dump --create --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" |
  openssl enc -aes-256-cbc -pbkdf2 -salt -pass "file:$BACKUP_ENCRYPTION_KEY_FILE" -out "$temporary_file"
[[ -s "$temporary_file" ]] || fail 'empty backup'
integrity_mac "$temporary_file" > "$temporary_file.mac"
mv -- "$temporary_file.mac" "$backup_file.sha256"
mv -- "$temporary_file" "$backup_file"
printf 'expressa_backup_last_success_timestamp_seconds %s\nexpressa_backup_last_success 1\n' "$(date +%s)" > "$temporary_metric"
chmod 0644 -- "$temporary_metric"
mv -T -- "$temporary_metric" "$BACKUP_METRICS_DIRECTORY/expressa_backup.prom"
printf '%s\n' "$backup_file"
