package auth

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// VerifiedEmailIdentitiesByPairs checks in a single batch query which
// (profileID, email) pairs have a matching verified auth_identities row.
func VerifiedEmailIdentitiesByPairs(
	ctx context.Context,
	q database.DBTX,
	profileIDs, emails []string,
) (map[string]bool, error) {
	out := make(map[string]bool, len(profileIDs))
	if len(profileIDs) == 0 || len(profileIDs) != len(emails) {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select distinct u.profile_id::text
from unnest($1::uuid[], $2::text[]) as u(profile_id, email)
join identity.auth_identities i on i.profile_id = u.profile_id
where i.email_verified
  and lower(btrim(i.email)) = lower(btrim(u.email))`, profileIDs, emails)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out[id] = true
	}
	return out, rows.Err()
}
