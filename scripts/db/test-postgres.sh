test_postgres_bin=''
test_postgres_data=''
test_postgres_port=''

test_postgres_has_native() {
  local directory="$1" tool version
  [[ -n "$directory" ]] || return 1
  for tool in postgres initdb pg_ctl psql createdb; do
    [[ -x "$directory/$tool" ]] || return 1
  done
  version="$("$directory/postgres" --version)" || return 1
  [[ "$version" =~ ^postgres\ \(PostgreSQL\)\ 18([.[:space:]]|$) ]]
}

test_postgres_select() {
  local candidate
  local -a candidates=()
  if [[ -n "${LINEAR_TEST_POSTGRES_BIN:-}" ]]; then
    if ! test_postgres_has_native "$LINEAR_TEST_POSTGRES_BIN"; then
      echo 'LINEAR_TEST_POSTGRES_BIN must contain PostgreSQL 18 server and client tools.' >&2
      return 1
    fi
    candidates=("$LINEAR_TEST_POSTGRES_BIN")
  else
    if candidate="$(command -v postgres)"; then candidates+=("${candidate%/*}"); fi
    candidates+=(/opt/homebrew/opt/postgresql@18/bin /usr/local/opt/postgresql@18/bin /usr/lib/postgresql/18/bin)
  fi
  for candidate in "${candidates[@]}"; do
    if test_postgres_has_native "$candidate"; then
      test_postgres_bin="$(cd "$candidate" && pwd -P)"
      export PATH="$test_postgres_bin:$PATH"
      return 0
    fi
  done
  if ! command -v docker >/dev/null || ! docker info >/dev/null 2>&1; then
    echo 'Install native PostgreSQL 18 or start Docker for the disposable test database.' >&2
    return 1
  fi
}

test_postgres_start_native() {
  local state="$1" user="$2" password="$3" database="$4" socket_dir="${5:-}"
  local log="$state/postgres-start.log"
  # With no locale set, macOS PostgreSQL 18 refuses to start ("postmaster became
  # multithreaded during startup") and initdb falls back to SQL_ASCII.
  local locale="${LC_ALL:-${LANG:-C.UTF-8}}"
  test_postgres_data="$state/postgres-data"
  test_postgres_port="$(node --input-type=module -e '
    import { createServer } from "node:net";
    const server = createServer().listen(0, "127.0.0.1", () => {
      console.log(server.address().port);
      server.close();
    });
  ')" || return 1
  (umask 077; printf '%s\n' "$password" >"$state/postgres-password") || return 1
  if ! LC_ALL="$locale" "$test_postgres_bin/initdb" --auth-host=scram-sha-256 --auth-local=peer \
    --username="$user" --pwfile="$state/postgres-password" -D "$test_postgres_data" >"$log" 2>&1; then
    tail -20 "$log" >&2
    return 1
  fi
  rm -f -- "$state/postgres-password" || return 1
  if [[ -n "$socket_dir" ]]; then
    [[ "$socket_dir" =~ ^/tmp/linear-jobs\.[a-zA-Z0-9]+$ && -O "$socket_dir" && -d "$socket_dir" ]] || return 1
    # Only the invoking OS account may assume these roles, on these two fixtures.
    local owner
    owner="$(id -un)" || return 1
    [[ "$owner" =~ ^[a-zA-Z0-9_.-]+$ && ( "$user" == pad_test || "$user" == postgres ) ]] || return 1
    printf 'jobs_fixture %s %s\njobs_fixture %s legacy_privacy_fixture_runtime\n' "$owner" "$user" "$owner" >>"$test_postgres_data/pg_ident.conf" || return 1
    {
      echo "local legacy_jobs_privacy_fixture,primary_jobs_privacy_fixture $user,legacy_privacy_fixture_runtime peer map=jobs_fixture"
      cat "$test_postgres_data/pg_hba.conf"
    } >"$test_postgres_data/fixture_hba.conf" || return 1
    mv "$test_postgres_data/fixture_hba.conf" "$test_postgres_data/pg_hba.conf" || return 1
  fi
  cat >>"$test_postgres_data/postgresql.conf" <<CONFIG || return 1
listen_addresses = '127.0.0.1'
port = $test_postgres_port
unix_socket_directories = '$socket_dir'
unix_socket_permissions = 0700
shared_buffers = '64MB'
CONFIG
  if ! LC_ALL="$locale" "$test_postgres_bin/pg_ctl" -D "$test_postgres_data" -l "$log" -w start >"$state/pg-ctl.log" 2>&1; then
    tail -20 "$log" "$state/pg-ctl.log" >&2
    return 1
  fi
  env -i PATH="$PATH" PGPASSWORD="$password" PGSSLMODE=disable \
    "$test_postgres_bin/createdb" --no-password -h 127.0.0.1 -p "$test_postgres_port" -U "$user" "$database"
}

test_postgres_jobs_fixtures() {
  local socket_dir="$1" user="$2" password="$3" fixture
  for fixture in legacy_jobs_privacy_fixture primary_jobs_privacy_fixture; do
    PGPASSWORD="$password" PGSSLMODE=disable "$test_postgres_bin/createdb" -w -h 127.0.0.1 -p "$test_postgres_port" -U "$user" "$fixture" || return 1
  done
  local socket_query="host=$socket_dir&port=$test_postgres_port&sslmode=disable"
  export TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL="postgres://$user@/legacy_jobs_privacy_fixture?$socket_query"
  export TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL="postgres://$user@/primary_jobs_privacy_fixture?$socket_query"
}

test_postgres_stop_native() {
  [[ -n "$test_postgres_data" && -f "$test_postgres_data/postmaster.pid" ]] || return 0
  "$test_postgres_bin/pg_ctl" -D "$test_postgres_data" -w -m fast stop >/dev/null
}
