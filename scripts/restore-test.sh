#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd -- "$root"
repository=${1:-offsite}
snapshot=${2:-latest}
case "$repository" in local|offsite) ;; *) printf 'Gunakan local atau offsite.\n' >&2; exit 2 ;; esac
if [[ "$snapshot" != latest && ! "$snapshot" =~ ^[a-f0-9]{8,64}$ ]]; then
  printf 'Gunakan ID snapshot Restic atau latest.\n' >&2
  exit 2
fi

export RESTORE_DB_PASSWORD RESTORE_BOOTSTRAP_PASSWORD
RESTORE_DB_PASSWORD=$(openssl rand -hex 24)
RESTORE_BOOTSTRAP_PASSWORD=$(openssl rand -hex 24)
stack=(docker compose -p restore-test -f "$root/compose.restore-test.yml")
log=${RESTORE_TEST_LOG:-$root/.restore-test.log}
mkdir -p -- "$(dirname -- "$log")"
started=$SECONDS
owned=0

finish() {
  local rc=$?
  trap - EXIT
  if ((owned)); then
    if ! "${stack[@]}" down --volumes --remove-orphans >&2; then rc=1; fi
  fi
  local result=failed
  if ((rc == 0)); then result=ok; fi
  printf '%s restore-test %s repository=%s snapshot=%s durationSeconds=%s\n' \
    "$(date -u +%FT%TZ)" "$result" "$repository" "$snapshot" "$((SECONDS - started))" | tee -a "$log" >&2
  exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# The lock lives outside Compose so two host invocations cannot claim the same project.
exec 9>"$root/.restore-test.lock"
flock -n 9
existing_containers=$(docker ps -aq --filter label=com.docker.compose.project=restore-test)
existing_volumes=$(docker volume ls -q --filter label=com.docker.compose.project=restore-test)
existing_networks=$(docker network ls -q --filter label=com.docker.compose.project=restore-test)
if [[ -n "$existing_containers" || -n "$existing_volumes" || -n "$existing_networks" ]]; then
  printf 'Project restore-test sudah memiliki container, volume, atau network. Periksa pemiliknya sebelum melanjutkan.\n' >&2
  exit 1
fi
"${stack[@]}" build restore
owned=1
"${stack[@]}" up -d --wait db
"${stack[@]}" run --rm --no-deps restore restore "$repository" "$snapshot" drill
