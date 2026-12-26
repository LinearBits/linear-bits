package auth

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// HasVerifiedEmailIdentity reports whether profileID owns a verified
// auth_identities row matching email (case-insensitive, trimmed).
func HasVerifiedEmailIdentity(ctx context.Context, q database.DBTX, profileID, email string) (bool, error) {
	uid, ok := database.ResourceUUID(profileID)
	if !ok {
		return false, nil
	}
	normalized := strings.ToLower(strings.TrimSpace(email))
	if normalized == "" {
		return false, nil
	}
	var verified bool
	err := q.QueryRow(ctx, `
select exists (
  select 1
  from identity.auth_identities i
  where i.profile_id = $1
    and i.email_verified
    and lower(btrim(i.email)) = $2
)`, uid, normalized).Scan(&verified)
	return verified, err
}

// VerifiedEmailIdentityProfileIDs returns the subset of emailsByProfile keys
// whose profile owns a verified auth_identities row matching the mapped email.
func VerifiedEmailIdentityProfileIDs(
	ctx context.Context, q database.DBTX, emailsByProfile map[string]string,
) (map[string]bool, error) {
	out := make(map[string]bool, len(emailsByProfile))
	if len(emailsByProfile) == 0 {
		return out, nil
	}
	ids := make([]string, 0, len(emailsByProfile))
	emails := make([]string, 0, len(emailsByProfile))
	for id, email := range emailsByProfile {
		normalized := strings.ToLower(strings.TrimSpace(email))
		if normalized == "" {
			continue
		}
		ids = append(ids, id)
		emails = append(emails, normalized)
	}
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select distinct i.profile_id::text
from unnest($1::uuid[], $2::text[]) as req(profile_id, email)
join identity.auth_identities i
  on i.profile_id = req.profile_id
 and i.email_verified
 and lower(btrim(i.email)) = req.email`, ids, emails)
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

// FreeAccessConfigMatches reports whether platform.site_config holds the
// canonical freeAccess row matching guestTasteCount.
func FreeAccessConfigMatches(ctx context.Context, q database.DBTX, guestTasteCount int) (bool, error) {
	var ok bool
	err := q.QueryRow(ctx, `
select exists (
  select 1
  from platform.site_config sc
  where sc.key = 'freeAccess'
    and sc.value @> jsonb_build_object(
      'enabled', true,
      'guestTasteCount', $1::int,
      'templateId', 'free-practice',
      'keepStarterProblems', false
    )
)`, guestTasteCount).Scan(&ok)
	return ok, err
}
