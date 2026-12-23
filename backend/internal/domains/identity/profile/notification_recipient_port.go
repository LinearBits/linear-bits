package profile

import (
	"context"
	"strings"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// NotificationProfileStatus is the minimal profile state notificationemail
// checks when reevaluating a queued outbox delivery.
type NotificationProfileStatus struct {
	Email         string
	EmailVerified bool
	Eligible      bool
}

// ResolveNotificationRecipientEmail returns the lowercased trimmed email for an
// active, non-anonymous profile with a non-empty address.
func ResolveNotificationRecipientEmail(ctx context.Context, q database.DBTX, profileID string) (string, bool, error) {
	var toAddress string
	err := q.QueryRow(ctx, `
		select lower(btrim(p.email))
		from public.profiles p
		where p.id=$1::uuid
		  and not p.is_anonymous
		  and p.account_status = 'active'
		  and nullif(btrim(p.email), '') is not null`,
		profileID,
	).Scan(&toAddress)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return toAddress, true, nil
}

// FilterEligibleNotificationRecipients returns the subset of profileIDs that are
// active, non-anonymous, and have a non-empty email address.
func FilterEligibleNotificationRecipients(ctx context.Context, q database.DBTX, profileIDs []string) (map[string]bool, error) {
	out := make(map[string]bool, len(profileIDs))
	if len(profileIDs) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
		select p.id::text
		from public.profiles p
		where p.id = any($1::uuid[])
		  and p.account_status = 'active'
		  and not p.is_anonymous
		  and nullif(btrim(p.email), '') is not null`,
		profileIDs,
	)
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

// CheckNotificationRecipientEligibility checks whether profileID is active,
// non-anonymous, and still owns expectedEmail (case-insensitive, trimmed).
func CheckNotificationRecipientEligibility(
	ctx context.Context,
	q database.DBTX,
	profileID, expectedEmail string,
) (NotificationProfileStatus, error) {
	var st NotificationProfileStatus
	err := q.QueryRow(ctx, `
		select lower(btrim(p.email)), p.email_verified_at is not null
		from public.profiles p
		where p.id=$1::uuid
		  and not p.is_anonymous
		  and p.account_status = 'active'
		  and nullif(btrim(p.email), '') is not null`,
		profileID,
	).Scan(&st.Email, &st.EmailVerified)
	if database.IsNoRows(err) {
		return NotificationProfileStatus{}, nil
	}
	if err != nil {
		return NotificationProfileStatus{}, err
	}
	st.Eligible = st.Email == strings.ToLower(strings.TrimSpace(expectedEmail))
	return st, nil
}
