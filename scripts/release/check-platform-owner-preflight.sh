#!/usr/bin/env bash
# Read-only preflight for the single platform owner constraint
# (003_identity_and_access.sql) on an existing Pad database.
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" || -z "${PLATFORM_ADMIN_EMAIL:-}" ]]; then
  echo "DATABASE_URL and PLATFORM_ADMIN_EMAIL are required." >&2
  exit 1
fi

status="$(psql "$DATABASE_URL" -X -qAt -v ON_ERROR_STOP=1 \
  -v platform_admin_email="$PLATFORM_ADMIN_EMAIL" <<'SQL'
begin read only;
with configured as (
  select lower(btrim(:'platform_admin_email')) as email
), privileged as (
  select count(*) as count
  from identity.users as users
  left join identity.user_roles as roles on roles.user_id = users.id
  where roles.role in ('owner', 'admin')
), selected as (
  select count(*) as count
  from identity.users as users
  left join identity.user_roles as roles on roles.user_id = users.id
  cross join configured
  where lower(users.email) = configured.email
    and users.account_status = 'active'
    and users.is_anonymous = false
    and users.email_verified_at is not null
    and roles.role in ('owner', 'admin')
)
select case
  when configured.email !~ '^[^@[:space:]]+@linearbits[.]com$' then 'invalid_config'
  when selected.count = 1 then 'ready'
  when privileged.count = 0 then 'no_existing_owner'
  else 'owner_mismatch'
end
from configured, privileged, selected;
commit;
SQL
)"

if [[ "$status" != "ready" ]]; then
  echo "Platform owner preflight failed: $status (no identities shown)." >&2
  exit 1
fi
echo "Platform owner preflight passed: one configured verified active owner (no identities shown)."
