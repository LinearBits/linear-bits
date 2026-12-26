package auth

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AbandonedGuestAuthExclusionSQL holds the auth-owned predicates that prevent
// abandoned-guest purging from deleting any profile with a linked sign-in
// identity or a recent native sign-in code (cutoff is $1, profile alias is p).
const AbandonedGuestAuthExclusionSQL = `and not exists (select 1 from identity.auth_identities i where i.profile_id = p.id)
   and not exists (select 1 from identity.auth_native_exchange_codes c
                    where c.profile_id = p.id and c.created_at >= $1)`

// currentTermsVersionSQL resolves the published terms version from
// platform.site_config: the `legalTerms` block of siteLayout (what the Config
// workbench edits and /api/config/site publishes), falling back to the legacy
// standalone legalTerms row, then '1'.
const currentTermsVersionSQL = `coalesce(
    (select nullif(btrim(value->'legalTerms'->>'version'), '') from platform.site_config where key = 'siteLayout'),
    (select nullif(btrim(value->>'version'), '') from platform.site_config where key = 'legalTerms'),
    '1')`

// CurrentTermsVersion reads the published terms version ("1" when unset) from
// platform.site_config.
func CurrentTermsVersion(ctx context.Context, q database.DBTX) (string, error) {
	var version string
	err := q.QueryRow(ctx, `select `+currentTermsVersionSQL).Scan(&version)
	return version, err
}
