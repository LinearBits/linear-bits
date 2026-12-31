#!/usr/bin/env bash
# Runs LinearBits (with the embedded ERP and till) on one machine with Docker.
#
#   self-host.sh init <owner-email>   write the private settings file, once
#   self-host.sh up                   start or update, and wait until it answers
#   self-host.sh status               what runs, whether it answers, and the newest good backup
#   self-host.sh backup [directory]   database and uploads into one folder, read back before it counts
#   self-host.sh verify <backup>      restore a backup into a scratch database and count its rows
#   self-host.sh restore <backup>     replace the live data with a backup
#   self-host.sh reset-password <email>   one-hour link to choose a new password, without email
#   self-host.sh rekey [--apply]      seal stored secrets again after APP_ENCRYPTION_KEY was replaced
#
# It also backs up by itself every night: BACKUP_FOLDER, BACKUP_TIME and
# BACKUP_KEEP in the settings file choose where, when and how many copies stay.
#
# SELF_HOST_DIR holds the settings and backups (default: ~/linearbits).
# LINEARBITS_IMAGE runs a published image instead of building this checkout.
set -euo pipefail
umask 077

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
home="${SELF_HOST_DIR:-$HOME/linearbits}"
env_file="$home/.env"
backup_marker=.linearbits-backups
chosen_backup_folder="$home/.backup-folder"

die() { printf 'self-host: %s\n' "$*" >&2; exit 1; }
say() { printf '%s\n' "$*"; }

# Runs whatever the command set as its undo, however it ends: an ERR or RETURN
# trap is skipped when a step fails inside a function, which is every step here.
undo=''
trap 'status=$?; if [ -n "$undo" ]; then "$undo" || true; fi; exit "$status"' EXIT

need() {
  for tool in "$@"; do command -v "$tool" >/dev/null 2>&1 || die "$tool is not installed"; done
}

setting() { sed -n "s/^$1=//p" "$env_file" | tail -n 1; }

# Where the nightly backup goes: the owner's BACKUP_FOLDER, else beside the settings.
backup_folder() {
  local folder
  folder="$(setting BACKUP_FOLDER)"
  printf '%s' "${folder:-$home/backups}"
}

# The nightly backup runs unless BACKUP_TIME says off.
profiles() {
  local list="${COMPOSE_PROFILES:-$(setting COMPOSE_PROFILES)}"
  [ "$(setting BACKUP_TIME)" = off ] || list="backup${list:+,$list}"
  printf '%s' "$list"
}

compose() {
  local files=(-f "$root/docker-compose.yml")
  [ ! -f "$root/docker-compose.shop.yml" ] || files+=(-f "$root/docker-compose.shop.yml")
  [ -z "$(setting LINEARBITS_IMAGE)" ] || files+=(-f "$root/scripts/self-host/docker-compose.image.yml")
  # Compose prefers the caller's environment to its settings file: a stray
  # DATABASE_URL in the shell must never point the shop at another database.
  env -i PATH="$PATH" HOME="$HOME" ${DOCKER_HOST:+DOCKER_HOST="$DOCKER_HOST"} \
    ${DOCKER_CONTEXT:+DOCKER_CONTEXT="$DOCKER_CONTEXT"} \
    ${XDG_RUNTIME_DIR:+XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR"} \
    ${DOCKER_TLS_VERIFY:+DOCKER_TLS_VERIFY="$DOCKER_TLS_VERIFY"} \
    ${DOCKER_CERT_PATH:+DOCKER_CERT_PATH="$DOCKER_CERT_PATH"} \
    COMPOSE_PROFILES="$(profiles)" BACKUP_FOLDER="$(backup_folder)" TZ="$(shop_time_zone)" \
    docker compose --project-name "$(setting COMPOSE_PROJECT_NAME)" --env-file "$env_file" "${files[@]}" "$@"
}

need_compose() {
  docker compose version >/dev/null 2>&1 \
    || die "Docker Compose is missing: install Docker Desktop, or the docker-compose-plugin package on Linux"
  docker info >/dev/null 2>&1 || die "Docker is not running: start it first"
}

require_settings() {
  need docker openssl
  need_compose
  [ -f "$env_file" ] || die "no settings yet: run 'self-host.sh init <owner-email>' first"
}

# The computer's own time zone, so that BACKUP_TIME means the shop's time.
time_zone() {
  local link
  link="$(readlink /etc/localtime 2>/dev/null || true)"
  case "$link" in
    */zoneinfo/*) printf '%s' "${link##*/zoneinfo/}" ;;
    *) cat /etc/timezone 2>/dev/null || printf UTC ;;
  esac
}

shop_time_zone() {
  local zone
  zone="$(setting TZ)"
  printf '%s' "${zone:-$(time_zone)}"
}

# Every key the production image refuses to start without. Encrypted rows and
# sessions depend on them, so they are written once and never regenerated.
cmd_init() {
  need docker openssl base64
  local email="${1:-}"
  case "$email" in
    *@*.*) ;;
    *) die "usage: self-host.sh init <owner-email>" ;;
  esac
  [ ! -e "$env_file" ] || die "$env_file already exists; its keys protect your data, so it is never overwritten"
  mkdir -p "$home"

  local port="${APP_PORT:-8080}"
  work="$(mktemp -d)"
  remove_work() { rm -rf "$work"; }
  undo=remove_work
  b64() { openssl rand -base64 32 | tr -d '\n'; }
  hex() { openssl rand -hex "${1:-32}"; }
  pem() { awk 'NF { printf "%s\\n", $0 }' "$1"; }
  # The last 32 bytes of an Ed25519 key's DER form are the raw seed or public key.
  raw() { tail -c 32 | base64 | tr -d '\n'; }

  openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$work/jwt.pem" 2>/dev/null
  openssl pkey -in "$work/jwt.pem" -pubout -out "$work/jwt.pub"
  local role
  for role in api judge; do
    openssl genpkey -algorithm ed25519 -out "$work/$role.pem" 2>/dev/null \
      || die "this openssl cannot make Ed25519 keys; install OpenSSL 1.1.1 or newer"
  done
  local api_kid judge_kid
  api_kid="pad-api-$(hex 8)"
  judge_kid="learn-judge-$(hex 8)"

  {
    echo "# LinearBits settings. Keep a copy somewhere safe and private:"
    echo "# without these keys a backup cannot be read."
    echo "COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME:-linearbits}"
    echo "APP_PORT=$port"
    echo "POSTGRES_PORT=${POSTGRES_PORT:-55432}"
    echo "LINEARBITS_IMAGE=${LINEARBITS_IMAGE:-}"
    echo "# The nightly backup: a full path, best on another disk; a time, or off; copies kept."
    echo "BACKUP_FOLDER=${BACKUP_FOLDER:-$home/backups}"
    echo "BACKUP_TIME=${BACKUP_TIME:-02:30}"
    echo "BACKUP_KEEP=${BACKUP_KEEP:-14}"
    echo "TZ=${TZ:-$(time_zone)}"
    echo "POSTGRES_PASSWORD=$(hex 24)"
    echo "APP_DB_PASSWORD=$(hex 24)"
    echo "RLS_BYPASS_DB_PASSWORD=$(hex 24)"
    echo "PLATFORM_ADMIN_EMAIL=$email"
    echo "PLATFORM_ADMIN_DOMAIN=${email##*@}"
    echo "PLATFORM_ADMIN_PASSWORD=$(hex 12)"
    echo "JWT_SECRET=$(b64)"
    echo "JWT_PRIVATE_KEY=\"$(pem "$work/jwt.pem")\""
    echo "JWT_PUBLIC_KEY=\"$(pem "$work/jwt.pub")\""
    echo "APP_ENCRYPTION_KEY=$(hex 32)"
    echo "SECRETS_ENCRYPTION_KEY=$(b64)"
    echo "CREDENTIAL_SIGNING_KEY=$(b64)"
    echo "HOCUSPOCUS_AUTH_SECRET=$(b64)"
    echo "EDGE_PROXY_SECRET=$(b64)"
    echo "RUNNER_SESSION_SECRET=$(hex 32)"
    echo "RUN_CHALLENGE_SIGNING_KEY=$(openssl pkey -in "$work/api.pem" -outform DER | raw)"
    echo "RUN_CHALLENGE_SIGNING_KID=$api_kid"
    echo "RUN_CHALLENGE_VERIFY_KEYS=$api_kid:$(openssl pkey -in "$work/api.pem" -pubout -outform DER | raw)"
    echo "RUN_RESULT_SIGNING_KEY=$(openssl pkey -in "$work/judge.pem" -outform DER | raw)"
    echo "RUN_RESULT_SIGNING_KID=$judge_kid"
    echo "RUN_RESULT_VERIFY_KEYS=$judge_kid:$(openssl pkey -in "$work/judge.pem" -pubout -outform DER | raw)"
    echo "CODE_RUNNER_DISABLED=true"
    echo "TENANT_TOGGLEABLE_PLUGINS=${TENANT_TOGGLEABLE_PLUGINS:-*}"
    echo "MIGRATION_MODULES=${MIGRATION_MODULES:-shop}"
    echo "TRUST_PROXY_HEADERS=false"
  } >"$env_file.new"
  mv "$env_file.new" "$env_file"
  say "Settings written to $env_file (only you can read it)."
  say "The owner's first password is PLATFORM_ADMIN_PASSWORD in that file; change it after signing in."
}

# /healthz answers while the server behind it is still starting, or failing to.
answers() {
  local port body
  port="$(setting APP_PORT)"
  body="$(curl -fsS -m 5 "http://127.0.0.1:$port/readyz" 2>/dev/null)" || return 1
  case "$body" in *'"ok":true'*) return 0 ;; *) return 1 ;; esac
}

wait_until_up() {
  local i
  for i in $(seq 1 "${SELF_HOST_WAIT:-300}"); do
    if answers; then say "LinearBits answers at http://localhost:$(setting APP_PORT)"; return 0; fi
    sleep 1
  done
  compose ps
  compose logs --tail 40 app
  die "the app did not answer in time; its last messages are above"
}

# Docker replaces a file it cannot see with an empty folder. The database would
# then be made without its accounts, and would never start properly after that.
require_shared_folder() {
  [ -f "$root/scripts/docker/postgres-init-roles.sh" ] \
    || die "the shop folder is incomplete: scripts/docker/postgres-init-roles.sh is missing"
  compose run --rm --no-deps -T --entrypoint test postgres -f /docker-entrypoint-initdb.d/01-init-roles.sh \
    || die "Docker cannot read $root: move the shop folder into your home folder, or share it in Docker's file sharing settings"
}

# A folder that was set up before and has lost its marker is the empty mount
# point of a disk that is not plugged in: a copy there would stay on this computer.
require_backup_disk() {
  [ -e "$1/$backup_marker" ] || [ "$(cat "$chosen_backup_folder" 2>/dev/null)" != "$1" ] \
    || die "the backup folder $1 is not the one set up before: plug the disk in. If you emptied or replaced it, delete $chosen_backup_folder and run 'self-host.sh up' again"
}

# The marker tells the nightly backup that this is the owner's folder, not the
# empty one Docker makes when the disk is not plugged in.
prepare_backup_folder() {
  local folder
  [ "$(setting BACKUP_TIME)" != off ] || return 0
  folder="$(backup_folder)"
  case "$folder" in
    /*) ;;
    *) die "BACKUP_FOLDER in $env_file must be a full path, starting with /" ;;
  esac
  require_backup_disk "$folder"
  if [ ! -e "$folder/$backup_marker" ]; then
    [ "$folder" = "$home/backups" ] || [ -d "${folder%/*}/" ] \
      || die "the backup folder $folder cannot be made: ${folder%/*} is not there. Plug the disk in, or change BACKUP_FOLDER in $env_file"
    mkdir -p "$folder" && : >"$folder/$backup_marker" \
      || die "the backup folder $folder cannot be written to"
  fi
  if [ "$folder" = "$home/backups" ]; then rm -f "$chosen_backup_folder"; else printf '%s' "$folder" >"$chosen_backup_folder"; fi
}

# A disk plugged in after the service started is only seen after a restart.
reach_backup_folder() {
  [ "$(setting BACKUP_TIME)" != off ] || return 0
  compose exec -T backup test -f "/backups/$backup_marker" 2>/dev/null || compose restart backup
}

cmd_up() {
  require_settings
  need curl
  require_shared_folder
  prepare_backup_folder
  if [ -n "$(setting LINEARBITS_IMAGE)" ]; then
    compose up -d --no-build
  else
    need node
    if [ -f "$root/.release-deps/manifest.json" ]; then
      rm -rf "$root/.release-deps"
    fi
    node "$root/scripts/stage-release-dependencies.mjs" --target shop --dest "$root"
    compose up -d --build
  fi
  wait_until_up
  reach_backup_folder
}

cmd_status() {
  require_settings
  need curl
  compose ps
  if answers; then say "The app answers."; else die "the app does not answer"; fi
  newest_backup
}

newest_backup() {
  local age
  age="$(pg psql -v ON_ERROR_STOP=1 -U "$(db_user)" -d "$(db_name)" -qAt -F ' ' <<'SQL' || true
SET search_path TO erp, public;
SELECT floor(extract(epoch FROM now() - finished_at) / 3600), location FROM backup_runs WHERE ok ORDER BY finished_at DESC LIMIT 1;
SQL
)"
  if [ -z "$age" ]; then
    say "No good backup has been made yet."
  else
    say "The newest good backup is ${age%% *} hours old: ${age#* }"
  fi
}

pg() { compose exec -T postgres "$@"; }
db_user() { pg printenv POSTGRES_USER | tr -d '\r'; }
db_name() { pg printenv POSTGRES_DB | tr -d '\r'; }

cmd_backup() {
  require_settings
  local parent="${1:-$(backup_folder)}" stamp avail_kb started
  stamp="$(date +%Y%m%d-%H%M%S)"
  started="$(date +%s)"
  target="$parent/$stamp"
  require_backup_disk "$parent"
  mkdir -p "$parent"
  [ ! -e "$target" ] || die "$target already exists"
  if command -v df >/dev/null 2>&1; then
    avail_kb="$(df -Pk "$parent" 2>/dev/null | awk 'NR==2 { print $4 }')"
    case "$avail_kb" in
      '' | *[!0-9]*) ;;
      *) [ "$avail_kb" -ge 524288 ] || die "less than 512 MB free on $parent; free disk space before backing up" ;;
    esac
  fi
  mkdir "$target.partial"
  scratch="verify_$(date +%s)_$$"
  remove_partial() { rm -rf "$target.partial"; drop_scratch || true; }
  undo=remove_partial
  pg pg_dump -U "$(db_user)" -d "$(db_name)" -Fc >"$target.partial/database.dump"
  pg pg_restore --list <"$target.partial/database.dump" >/dev/null || die "the dump cannot be read back"
  compose run --rm --no-deps -T --entrypoint tar app -C /app/uploads -cf - . >"$target.partial/uploads.tar"
  (cd "$target.partial" && openssl dgst -sha256 -r database.dump uploads.tar >checksums.txt)
  check_backup "$target.partial"
  restore_into "$target.partial" "$scratch"
  mv "$target.partial" "$target"
  record_backup "$started" "$(cat "$target"/* | wc -c | tr -d ' ')" "$target"
  say "Backup written to $target. It reads back, and holds:"
  count_rows "$scratch"
  say "Copy that folder, and $env_file, to another device."
}

# The app warns when the newest good backup is too old, so it has to hear of this one.
record_backup() {
  pg psql -v ON_ERROR_STOP=1 -v started="$1" -v size="$2" -v location="$3" -U "$(db_user)" -d "$(db_name)" -q <<'SQL' \
    || say "The backup is good, but the app could not be told about it." >&2
SET search_path TO erp, public;
INSERT INTO backup_runs (source, started_at, finished_at, ok, read_back, size_bytes, location)
VALUES ('manual', to_timestamp(:'started'::bigint), now(), true, true, :'size'::bigint, :'location');
SQL
}

drop_scratch() { pg dropdb -U "$(db_user)" --if-exists "$scratch" >/dev/null 2>&1; }

# Normalizes both raw hex (`openssl dgst -sha256 -r`) and legacy
# `SHA2-256(file)= hash` / `SHA256(file)= hash` lines for macOS/Linux portability.
normalize_checksums() {
  awk '
    /^SHA2?-?256\([^)]+\)= [0-9a-fA-F]+$/ {
      file = $0
      sub(/^SHA2?-?256\(/, "", file)
      sub(/\)= .*$/, "", file)
      print tolower($NF) "  " file
      next
    }
    NF >= 2 {
      file = $2
      sub(/^\*/, "", file)
      print tolower($1) "  " file
    }
  '
}

check_backup() {
  local backup="$1" expected actual
  [ -f "$backup/database.dump" ] && [ -f "$backup/uploads.tar" ] && [ -f "$backup/checksums.txt" ] \
    || die "$backup is not a complete backup"
  expected="$(normalize_checksums <"$backup/checksums.txt")"
  actual="$(cd "$backup" && openssl dgst -sha256 -r database.dump uploads.tar | normalize_checksums)"
  [ -n "$expected" ] && [ "$expected" = "$actual" ] \
    || die "$backup is damaged: its checksums do not match"
  if command -v tar >/dev/null 2>&1; then
    tar -tf "$backup/uploads.tar" >/dev/null 2>&1 || die "$backup is damaged: uploads.tar cannot be read"
  fi
}

restore_into() {
  local backup="$1" database="$2"
  pg createdb -U "$(db_user)" "$database"
  pg pg_restore -U "$(db_user)" -d "$database" --exit-on-error <"$backup/database.dump"
}

count_rows() {
  pg psql -v ON_ERROR_STOP=1 -U "$(db_user)" -d "$1" -At -F ' ' -c \
    "SELECT 'companies', count(*) FROM erp.companies
     UNION ALL SELECT 'products', count(*) FROM erp.products
     UNION ALL SELECT 'sales', count(*) FROM erp.sales
     UNION ALL SELECT 'journals', count(*) FROM erp.journals"
}

cmd_verify() {
  require_settings
  local backup="${1:-}"
  [ -n "$backup" ] || die "usage: self-host.sh verify <backup>"
  check_backup "$backup"
  scratch="verify_$(date +%s)_$$"
  undo=drop_scratch
  restore_into "$backup" "$scratch"
  say "The backup restores. It holds:"
  count_rows "$scratch"
}

cmd_restore() {
  require_settings
  need curl
  local backup="${1:-}" answer='' app_user bypass_user role
  [ -n "$backup" ] || die "usage: self-host.sh restore <backup>"
  check_backup "$backup"
  if [ "${SELF_HOST_YES:-}" != 1 ]; then
    printf 'Replace the live data with %s? Work since that backup will no longer be shown. Type yes: ' "$backup"
    read -r answer || true
    [ "$answer" = yes ] || die "nothing was changed"
  fi
  live="$(db_name)"
  app_user="$(pg printenv APP_DB_USER | tr -d '\r')"
  bypass_user="$(pg printenv RLS_BYPASS_DB_USER | tr -d '\r')"
  next="${live}_restoring_$(date +%s)_$$"
  old="${live}_before_$(date +%Y%m%d_%H%M%S)"
  for role in "$app_user" "$bypass_user"; do
    [ "$(pg psql -v ON_ERROR_STOP=1 -v role="$role" -U "$(db_user)" -d postgres -qAt \
      <<<"SELECT count(*) FROM pg_roles WHERE rolname = :'role'")" = 1 ] \
      || die "database role $role does not exist; initialize this host with matching role names before restoring"
  done
  # Everything is restored beside the live data first, so a damaged or partial
  # backup leaves the shop as it was.
  swapped=0
  undo=undo_restore
  restore_into "$backup" "$next"
  in_uploads 'rm -rf .restoring && mkdir .restoring && tar -C .restoring -xf -' <"$backup/uploads.tar"
  compose stop app
  swapped=1
  pg psql -v ON_ERROR_STOP=1 -U "$(db_user)" -d postgres \
    -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$live' AND pid <> pg_backend_pid()" \
    -c "ALTER DATABASE \"$live\" RENAME TO \"$old\"" \
    -c "ALTER DATABASE \"$next\" RENAME TO \"$live\"" >/dev/null
  pg psql -v ON_ERROR_STOP=1 -U "$(db_user)" -d "$live" -q \
    -c "GRANT CONNECT, TEMP ON DATABASE \"$live\" TO \"$app_user\", \"$bypass_user\""
  in_uploads 'find . -mindepth 1 -maxdepth 1 ! -name .restoring -exec rm -rf {} + \
    && find .restoring -mindepth 1 -maxdepth 1 -exec mv {} . \; && rmdir .restoring' </dev/null
  undo=''
  compose up -d --no-build app
  wait_until_up
  keep_backup_history || true
  say "Restored. The data from before is kept in the database $old."
}

# The restored data only knows the backups made before it.
keep_backup_history() {
  local tables='SET search_path TO erp, public'
  pg psql -v ON_ERROR_STOP=1 -U "$(db_user)" -d "$old" -qAt -c "$tables" -c 'COPY backup_runs TO STDOUT' 2>/dev/null \
    | pg psql -v ON_ERROR_STOP=1 -U "$(db_user)" -d "$live" -q -c "$tables" -c 'CREATE TEMP TABLE kept (LIKE backup_runs)' \
      -c 'COPY kept FROM STDIN' -c 'INSERT INTO backup_runs SELECT * FROM kept ON CONFLICT DO NOTHING' 2>/dev/null
}

in_uploads() {
  compose run --rm --no-deps -T --entrypoint sh --workdir /app/uploads app -ec "$1"
}

undo_restore() {
  say "The restore failed; putting the shop back as it was." >&2
  if [ "$swapped" = 1 ] && database_exists "$old"; then
    pg psql -U "$(db_user)" -d postgres \
      -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname IN ('$live', '$old') AND pid <> pg_backend_pid()" >/dev/null 2>&1
    if database_exists "$live"; then
      pg psql -U "$(db_user)" -d postgres -c "ALTER DATABASE \"$live\" RENAME TO \"$next\"" >/dev/null
    fi
    pg psql -U "$(db_user)" -d postgres -c "ALTER DATABASE \"$old\" RENAME TO \"$live\"" >/dev/null
  fi
  pg dropdb -U "$(db_user)" --if-exists "$next" >/dev/null 2>&1
  in_uploads 'rm -rf .restoring' </dev/null >/dev/null 2>&1
  if [ "$swapped" = 1 ]; then compose up -d --no-build app >/dev/null 2>&1; fi
}

database_exists() {
  [ "$(pg psql -v name="$1" -U "$(db_user)" -d postgres -qAt \
    <<<"SELECT count(*) FROM pg_database WHERE datname = :'name'")" = 1 ]
}

# The same single-use link the app would email; only its hash is stored.
cmd_reset_password() {
  require_settings
  local email="${1:-}" token hash made
  [ -n "$email" ] || die "usage: self-host.sh reset-password <email>"
  token="$(openssl rand -hex 32)"
  hash="$(printf %s "$token" | openssl dgst -sha256 | sed 's/^.*= *//')"
  made="$(pg psql -v ON_ERROR_STOP=1 -v email="$email" -v hash="$hash" -U "$(db_user)" -d "$(db_name)" -qAt <<'SQL'
WITH person AS (
  SELECT id FROM identity.users
  WHERE lower(email) = lower(:'email') AND account_status = 'active' AND NOT is_anonymous
), retired AS (
  UPDATE identity.password_reset_tokens SET used_at = now()
  WHERE profile_id IN (SELECT id FROM person) AND used_at IS NULL
)
INSERT INTO identity.password_reset_tokens (profile_id, token_hash, expires_at, user_agent)
SELECT id, :'hash', now() + interval '1 hour', 'self-host.sh' FROM person
RETURNING 1;
SQL
)"
  [ "$made" = 1 ] || die "no active account uses $email"
  say "Open this link within an hour to choose a new password. It works once:"
  say "http://localhost:$(setting APP_PORT)/reset-password?token=$token"
}

# docs/SECRETS_ENCRYPTION_KEY_ROTATION.md. Without --apply it only counts.
cmd_rekey() {
  require_settings
  compose exec -T app /app/bin/erp-rekey-secrets "$@"
}

command="${1:-}"
[ $# -eq 0 ] || shift
case "$command" in
  init | up | status | backup | verify | restore | rekey) "cmd_$command" "$@" ;;
  reset-password) cmd_reset_password "$@" ;;
  *) sed -n '2,17p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 2 ;;
esac
