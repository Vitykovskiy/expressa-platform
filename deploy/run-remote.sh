#!/usr/bin/env bash
set -Eeuo pipefail

target="${1:-}"
image_file="${2:-}"
mode="${3:-deploy}"
[[ "$#" -ge 2 && "$#" -le 3 && "$target" =~ ^(development|staging)$ && "$mode" =~ ^(deploy|adopt|provision|resume|repair|clean-scratch)$ && -f "$image_file" ]] ||
  { printf '%s\n' 'Usage: run-remote.sh development|staging image-env-file [deploy|adopt|provision|resume|repair|clean-scratch]' >&2; exit 64; }
umask 077
temporary_directory="$(mktemp -d)"
remote_directory=''
ssh_options=(-i "$temporary_directory/key" -o UserKnownHostsFile="$temporary_directory/known_hosts" -o StrictHostKeyChecking=yes -o BatchMode=yes)
remote() { ssh "${ssh_options[@]}" -p "$DEPLOY_PORT" "$DEPLOY_USER@$DEPLOY_HOST" "$@"; }
cleanup() {
  if [[ "$remote_directory" =~ ^/tmp/expressa-deploy\.[a-zA-Z0-9]+$ ]]; then remote "rm -rf -- $remote_directory" || true; fi
  rm -rf -- "$temporary_directory"
}
trap cleanup EXIT
printf '%s\n' "$DEPLOY_SSH_PRIVATE_KEY" > "$temporary_directory/key"
printf '%s\n' "$DEPLOY_SSH_KNOWN_HOSTS" > "$temporary_directory/known_hosts"
remote_directory="$(remote 'mktemp -d /tmp/expressa-deploy.XXXXXX')"
[[ "$remote_directory" =~ ^/tmp/expressa-deploy\.[a-zA-Z0-9]+$ ]] || exit 64
# Манифест содержит только ссылки на образы с digest.
unset DELIVERY_BACKEND_IMAGE DELIVERY_FRONT_IMAGE DELIVERY_BACK_IMAGE
while IFS='=' read -r variable digest; do
  [[ "$variable" =~ ^(BACKEND_IMAGE|FRONT_IMAGE|BACK_IMAGE)$ && "$digest" =~ ^[a-zA-Z0-9.:/_-]+@sha256:[a-f0-9]{64}$ ]] || exit 64
  printf -v "DELIVERY_$variable" '%s' "$digest"
done < "$image_file"
: "${DELIVERY_BACKEND_IMAGE:?}" "${DELIVERY_FRONT_IMAGE:?}" "${DELIVERY_BACK_IMAGE:?}"
scp -P "$DEPLOY_PORT" "${ssh_options[@]}" deploy/deploy.sh deploy/release-state.sh deploy/backup.sh deploy/compose.yml "$DEPLOY_USER@$DEPLOY_HOST:$remote_directory/"
if [[ "$mode" == clean-scratch ]]; then
  remote "bash $remote_directory/deploy.sh --environment $target clean-scratch all"
  exit 0
fi
# Обе среды получают общий начальный список через SSH stdin. Staging читает собственные настройки на VPS.
{
  printf 'export DELIVERY_%s=%q\n' BACKEND_IMAGE "$DELIVERY_BACKEND_IMAGE" FRONT_IMAGE "$DELIVERY_FRONT_IMAGE" BACK_IMAGE "$DELIVERY_BACK_IMAGE"
  for variable in ADMIN_1_NAME ADMIN_1_PHONE ADMIN_2_NAME ADMIN_2_PHONE; do
    printf 'export DELIVERY_%s=%q\n' "$variable" "${!variable:?}"
  done
  if [[ "$target" == development ]]; then
    for variable in AUTH_DEVELOPMENT_OTP VAPID_SUBJECT VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY AUTH_SMS_PROVIDER SMS_PILOT_API_KEY SMS_PILOT_TEST_PHONE; do
      printf 'export DELIVERY_%s=%q\n' "$variable" "${!variable:-}"
    done
  fi
  printf 'exec bash %q --environment %q %q all\n' "$remote_directory/deploy.sh" "$target" "$mode"
} | remote 'bash -e'
