#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

local_repo=/backup/repo
stage=/backup/stage
offsite=${RESTIC_OFFSITE_REPOSITORY:-}
host=${BACKUP_HOST:-riko-blog}

log() {
  printf '%s %s\n' "$(date -u +%FT%TZ)" "$*" >&2
}

require_password() {
  : "${RESTIC_PASSWORD:?Set RESTIC_PASSWORD}"
}

database() {
  : "${DATABASE_URL:?Set DATABASE_URL}"
}

record() {
  local operation=$1 outcome=$2 elapsed=$3 remote=false
  if [[ -n $offsite ]]; then remote=true; fi
  psql "$DATABASE_URL" -Xq --set ON_ERROR_STOP=1 \
    --set "key=backup.$operation" --set "outcome=$outcome" --set "elapsed=$elapsed" --set "remote=$remote" <<'SQL'
INSERT INTO site_settings (key, value) VALUES (
  :'key',
  jsonb_build_object(
    'status', :'outcome',
    'finishedAt', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'durationSeconds', :'elapsed'::int,
    'offsiteConfigured', :'remote'::boolean
  )
)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
SQL
}

notify() {
  local operation=$1
  if [[ ${BACKUP_ALERT_URL:-} == https://* ]]; then
    if ! curl --fail --silent --max-time 15 -o /dev/null --json "{\"event\":\"$operation\",\"status\":\"failed\",\"service\":\"riko-blog\"}" \
      "$BACKUP_ALERT_URL"; then log "Pengiriman notifikasi gagal."; fi
  fi
}

finish() {
  local operation=$1 result=$2 started=$3 state=ok
  if ((result != 0)); then state=failed; fi
  if ! record "$operation" "$state" "$((SECONDS - started))"; then
    log "Status $operation gagal ditulis ke database."
    state=failed
  fi
  log "$operation $state."
  if [[ $state == failed ]]; then notify "$operation"; return 1; fi
}

check_repositories() {
  restic --repo "$local_repo" check
  if [[ -n $offsite ]]; then restic --repo "$offsite" check; fi
}

complete_backup() {
  local status=$1
  trap - EXIT
  rm -f -- "$stage/database.dump"
  if [[ -n ${manifest:-} ]]; then rm -f -- "$manifest"; fi
  finish lastRun "$status" "$started"
  exit "$status"
}

run_backup() {
  lock
  started=$SECONDS
  trap 'complete_backup "$?"' EXIT
  mkdir -p "$stage"
  pg_dump --dbname="$DATABASE_URL" --format=custom --file="$stage/database.dump"
  pg_restore --list "$stage/database.dump" >/dev/null

  local snapshot attempt
  attempt=run-$(date -u +%Y%m%dT%H%M%S)-$RANDOM
  manifest=$(mktemp)
  restic --repo "$local_repo" backup --json --host "$host" --tag "$attempt" "$stage/database.dump" /uploads >"$manifest"
  snapshot=$(jq -er 'select(.message_type == "summary") | .snapshot_id' "$manifest")
  rm -f -- "$manifest"
  # An interrupted capture never appears as the latest completed backup.
  restic --repo "$local_repo" tag --add blog "$snapshot"
  snapshot=$(restic --repo "$local_repo" snapshots --json --host "$host" --tag "$attempt,blog" | jq -er '.[0].id')
  if [[ -n $offsite ]]; then
    RESTIC_FROM_PASSWORD=$RESTIC_PASSWORD restic --repo "$offsite" copy --from-repo "$local_repo" "$snapshot"
  fi
  log "Snapshot $snapshot tersimpan."

  prune_repository "$local_repo"
  if [[ -n $offsite ]]; then prune_repository "$offsite"; fi
}

prune_repository() {
  restic --repo "$1" forget --host "$host" --tag blog \
    --group-by host --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
}

complete_check() {
  local status=$1
  trap - EXIT
  finish lastCheck "$status" "$started"
  exit "$status"
}

run_check() {
  lock
  started=$SECONDS
  trap 'complete_check "$?"' EXIT
  check_repositories
}

repository_for() {
  case "$1" in
    local) printf '%s\n' "$local_repo" ;;
    offsite) printf '%s\n' "${offsite:?Set RESTIC_OFFSITE_REPOSITORY}" ;;
    *) log "Gunakan local atau offsite."; return 2 ;;
  esac
}

restore_snapshot() {
  local repository snapshot=${2:-latest}
  repository=$(repository_for "$1")
  case "$snapshot" in
    latest) ;;
    *)
      [[ $snapshot =~ ^[a-f0-9]{8,64}$ ]] || return 2
      restic --repo "$repository" snapshots --json "$snapshot" |
        jq -e 'any(.[]; (.tags // []) | index("blog") != null)' >/dev/null
      ;;
  esac
  mkdir -p /backup/recovery
  target=$(mktemp -d /backup/recovery/restore.XXXXXXXX)
  keep_target=false
  trap 'if [[ $keep_target == false ]]; then rm -rf -- "$target"; fi' EXIT
  restic --repo "$repository" restore "$snapshot" --host "$host" --tag blog --target "$target" --verify >&2
  [[ -s "$target$stage/database.dump" && -d "$target/uploads" ]]
  case "$3" in
    database) cat "$target$stage/database.dump" ;;
    uploads) tar -C "$target/uploads" -cf - . ;;
    stage) keep_target=true; printf '%s\n' "$target" ;;
    drill) restore_database "$target$stage/database.dump" "$target/uploads" ;;
    *) return 2 ;;
  esac
}

restore_database() {
  local dump=$1 uploads=$2
  database
  pg_restore --dbname="$DATABASE_URL" --no-owner --no-privileges --exit-on-error --single-transaction "$dump"
  psql "$DATABASE_URL" -XqAt --set ON_ERROR_STOP=1 <<'SQL'
SELECT count(*) FROM posts;
SELECT count(*) FROM media;
SELECT count(*) FROM drizzle.__drizzle_migrations;
SQL
  local paths file
  paths=$(psql "$DATABASE_URL" -XqAt --set ON_ERROR_STOP=1 <<'SQL'
SELECT storage_path FROM media WHERE status = 'ready'
UNION
SELECT poster_path FROM media WHERE status = 'ready' AND poster_path IS NOT NULL
UNION
SELECT variant.value FROM media CROSS JOIN LATERAL jsonb_each_text(variants) AS variant WHERE status = 'ready';
SQL
  )
  while IFS= read -r file; do
    [[ -n $file ]] || continue
    if [[ ! $file =~ ^[a-zA-Z0-9_/-]+\.[a-zA-Z0-9]+$ || ! -s "$uploads/$file" ]]; then
      log "Salah satu aset siap pakai tidak ditemukan pada snapshot."
      return 1
    fi
  done <<< "$paths"
  log "Dump, skema Drizzle, dan aset siap pakai lolos verifikasi."
}

lock() {
  exec 9>/backup/.operation.lock
  flock -w 1800 9
}

schedule() {
  require_password
  : "${offsite:?Set RESTIC_OFFSITE_REPOSITORY}"
  database
  : > /tmp/backup-scheduler
  while true; do
    local day hour
    day=$(TZ=Asia/Jakarta date +%F)
    hour=$(TZ=Asia/Jakarta date +%H)
    if ((10#$hour >= 2)) && [[ $(cat /backup/.last-attempt 2>/dev/null || true) != "$day" ]]; then
      if ! "$0" run; then log "Backup terjadwal gagal. Jalankan ulang setelah penyebab diperbaiki."; fi
      printf '%s\n' "$day" > /backup/.last-attempt
    fi
    if [[ $(TZ=Asia/Jakarta date +%u) == 7 ]] && ((10#$hour >= 2)) &&
      [[ $(cat /backup/.last-check 2>/dev/null || true) != "$day" ]]; then
      if ! "$0" check; then log "Pemeriksaan mingguan gagal."; fi
      printf '%s\n' "$day" > /backup/.last-check
    fi
    sleep 30
  done
}

case "${1:-schedule}" in
  schedule) schedule ;;
  init)
    require_password
    lock
    if [[ ! -f "$local_repo/config" ]]; then restic --repo "$local_repo" init; fi
    if [[ -n $offsite && ${2:-} == offsite ]]; then
      RESTIC_FROM_PASSWORD=$RESTIC_PASSWORD restic --repo "$offsite" init --from-repo "$local_repo" --copy-chunker-params
    fi
    ;;
  run) require_password; database; run_backup ;;
  check) require_password; database; run_check ;;
  snapshots) require_password; restic --repo "$(repository_for "${2:-local}")" snapshots --host "$host" --tag blog ;;
  restore) require_password; lock; restore_snapshot "${2:-local}" "${3:-latest}" "${4:-drill}" ;;
  *) log "Perintah: schedule, init, run, check, snapshots, restore."; exit 2 ;;
esac
