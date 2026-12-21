#!/usr/bin/env bash
# Read-only preflight for the constraints that the 20261221 hardening
# migrations validate on existing rows. A row that breaks one stops the
# release migration, so count them first, right before the release: the live
# server can still write such a row. Prints counts, never row contents.
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required." >&2
  exit 1
fi

# row_security = off makes a role that cannot see every row fail here, instead
# of passing on the rows it can see. CHECK accepts NULL, hence IS FALSE.
result="$(psql "$DATABASE_URL" -X -qAt -F ' ' -v ON_ERROR_STOP=1 <<'SQL'
begin read only;
set local row_security = off;
set local search_path to public, kernel, commerce, supply, finance, people, crm_ops, analytics, automation;
with rules(name, relation, columns, rule) as (values
  ('company_accounts_currency_check', 'billing.company_accounts', '{currency}',
    $$currency IS NULL OR currency ~ '^[a-z]{3}$'$$),
  ('company_accounts_unit_cents_check', 'billing.company_accounts', '{unit_cents}',
    $$unit_cents IS NULL OR unit_cents > 0$$),
  ('company_accounts_subscription_status_check', 'billing.company_accounts', '{subscription_status}',
    $$subscription_status ~ '^[a-z_]{1,40}$'$$),
  ('company_accounts_price_pair_check', 'billing.company_accounts', '{unit_cents,currency}',
    $$(unit_cents IS NULL) = (currency IS NULL)$$),
  ('company_accounts_auto_join_domain_nonempty_check', 'billing.company_accounts', '{auto_join_domain}',
    $$auto_join_domain IS NULL OR length(auto_join_domain) > 0$$),
  ('company_invitations_accept_revoke_exclusive_check', 'billing.company_invitations', '{accepted_at,revoked_at}',
    $$accepted_at IS NULL OR revoked_at IS NULL$$),
  ('company_invitations_expires_after_created_check', 'billing.company_invitations', '{expires_at,created_at}',
    $$expires_at > created_at$$),
  ('mcp_oauth_clients_secret_required_check', 'public.mcp_oauth_clients', '{token_endpoint_auth_method,client_secret_hash}',
    $$token_endpoint_auth_method = 'none' OR length(btrim(client_secret_hash)) > 0$$),
  ('mcp_external_servers_secret_required_check', 'public.mcp_external_servers', '{auth_type,secret_enc}',
    $$auth_type = 'none' OR secret_enc IS NOT NULL$$),
  ('interview_sessions_status_check', 'public.interview_sessions', '{status}',
    $$status IN ('active', 'ended')$$),
  ('pos_modifier_groups_min_max_check', 'pos_modifier_groups', '{max_select,min_select}',
    $$max_select IS NULL OR max_select >= min_select$$)
), present as (
  select rules.*, to_regclass(relation) as target, (
    select count(*) from pg_attribute
    where attrelid = to_regclass(relation) and not attisdropped
      and attname = any (columns::text[])
  ) = cardinality(columns::text[]) as ready
  from rules
)
select case
  when ready then format('select count(*), %L from %s where (%s) is false', name || ' on ' || target, target, rule)
  else format('select %L, %L', 'absent', name || ' on ' || relation)
end
from present order by relation, name
\gexec
commit;
SQL
)"

checked=0
broken=0
while read -r count what; do
  checked=$((checked + 1))
  case "$count" in
    0) echo "ok      $what" ;;
    absent) echo "absent  $what (the release creates it, so no rows to check)" ;;
    [1-9]*) echo "BROKEN  $what: $count row(s)"; broken=$((broken + 1)) ;;
    *) echo "Unexpected answer from the database: $count $what" >&2; exit 1 ;;
  esac
done <<<"$result"

if ((checked != 11)); then
  echo "Hardening row preflight failed: $checked of 11 rules were checked." >&2
  exit 1
fi
if ((broken > 0)); then
  echo "Hardening row preflight failed: $broken rule(s) broken. Fix those rows before the release migrates." >&2
  exit 1
fi
echo "Hardening row preflight passed."
