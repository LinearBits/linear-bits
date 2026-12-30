package profile

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminTableProfiles is the canonical schema-qualified profiles table name.
const AdminTableProfiles = "identity.users"

// LatestTermsRow is the most recent identity.terms_acceptances entry for a profile.
type LatestTermsRow struct {
	Version    *string
	AcceptedAt *time.Time
	Surface    *string
}

// HasTermsAcceptancesTable reports whether identity.terms_acceptances exists.
func HasTermsAcceptancesTable(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `select to_regclass('identity.terms_acceptances') is not null`).Scan(&ok)
	return ok, err
}

// LatestTermsAcceptance returns the newest terms acceptance record for uid.
func LatestTermsAcceptance(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, uid pgtype.UUID) (LatestTermsRow, error) {
	var row LatestTermsRow
	err := q.QueryRow(ctx, `
select version, accepted_at, surface from identity.terms_acceptances
where profile_id = $1 order by accepted_at desc, id desc limit 1`, uid).
		Scan(&row.Version, &row.AcceptedAt, &row.Surface)
	if err != nil && !database.IsNoRows(err) {
		return LatestTermsRow{}, err
	}
	return row, nil
}
