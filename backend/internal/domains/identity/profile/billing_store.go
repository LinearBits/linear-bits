package profile

import (
	"context"
	"strings"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// BillingProfileStore provides single-owner identity.users reads and locks
// for commerce/billing and commerce/entitlement.
type BillingProfileStore struct{}

// NewBillingProfileStore returns the stateless identity profile port store.
func NewBillingProfileStore() BillingProfileStore { return BillingProfileStore{} }

// LockProfileForUpdate locks the identity.users row inside the caller's
// transaction and reports whether the row exists.
func (BillingProfileStore) LockProfileForUpdate(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error) {
	var exists int
	err := q.QueryRow(ctx, `select 1 from identity.users where id = $1 for update`, uid).Scan(&exists)
	if database.IsNoRows(err) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// SearchProfileIDs returns profile IDs whose display_name or email matches the
// already LIKE-escaped pattern escapedQuery.
func (BillingProfileStore) SearchProfileIDs(ctx context.Context, q database.DBTX, escapedQuery string) ([]string, error) {
	rows, err := q.Query(ctx, `
select id::text
from identity.users
where display_name ilike '%' || $1 || '%'
   or email ilike '%' || $1 || '%'`, escapedQuery)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}

// ProfileExists reports whether uid names an existing identity.users row.
func (BillingProfileStore) ProfileExists(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error) {
	var exists bool
	err := q.QueryRow(ctx, `select exists (select 1 from identity.users where id = $1::uuid)`, uid).Scan(&exists)
	return exists, err
}

// ProfileContactsByIDs returns DisplayName and Email keyed by profile ID.
func (BillingProfileStore) ProfileContactsByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]billingkit.ProfileContact, error) {
	out := make(map[string]billingkit.ProfileContact, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id::text, coalesce(display_name, ''), coalesce(email, '')
from identity.users
where id = any($1::uuid[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var c billingkit.ProfileContact
		if err := rows.Scan(&id, &c.DisplayName, &c.Email); err != nil {
			return nil, err
		}
		out[id] = c
	}
	return out, rows.Err()
}

// ActiveProfileIDs returns the subset of ids whose account_status = 'active' and suspended_at is null.
func (BillingProfileStore) ActiveProfileIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id::text
from identity.users
where id = any($1::uuid[]) and account_status = 'active' and suspended_at is null`, ids)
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

// FindVerifiedProfileByEmail returns the ID of a profile in ids whose
// verified email matches lowerEmail.
func (BillingProfileStore) FindVerifiedProfileByEmail(ctx context.Context, q database.DBTX, ids []string, lowerEmail string) (string, bool, error) {
	if len(ids) == 0 {
		return "", false, nil
	}
	var id string
	err := q.QueryRow(ctx, `
select id::text
from identity.users
where id = any($1::uuid[])
  and lower(email) = $2
  and email_verified_at is not null
limit 1`, ids, strings.ToLower(strings.TrimSpace(lowerEmail))).Scan(&id)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	return id, err == nil, err
}
