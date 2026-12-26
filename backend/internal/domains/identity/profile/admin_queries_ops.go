package profile

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// AdminProfileSummary carries identity metadata for cross-domain joins in Go.
// Billing fields default to "free" / "none" / "standard" and are overlaid from
// commerce/billing in internal/app where needed.
type AdminProfileSummary struct {
	ID               string
	Email            string
	DisplayName      string
	IsAnonymous      bool
	IsTest           bool
	IsAdmin          bool
	AdminRole        string
	EmailVerified    bool
	AccountStatus    string
	PlanID           string
	SubStatus        string
	BillingInterval  string
	BillingPriceBook string
	StripeCustomerID string
	StripeSubID      string
	CurrentPeriodEnd *time.Time
	PastDueSince     *time.Time
	RegisteredAt     *time.Time
	CreatedAt        time.Time
}

// DashboardProfileCounts holds aggregate profile counts for the admin dashboard.
type DashboardProfileCounts struct {
	UsersTotal     int
	UsersNew7d     int
	UsersPrev7d    int
	Admins         int
	ReportAdmins   int
	StarterPaid    int
	ProPaid        int
	ActiveSubCount int
}

// ProfileSummariesByIDs returns id -> AdminProfileSummary (identity fields + billing defaults) for ids.
func ProfileSummariesByIDs(ctx context.Context, q AdminQueryer, ids []string) (map[string]AdminProfileSummary, error) {
	out := make(map[string]AdminProfileSummary, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select u.id::text, coalesce(u.email, ''), coalesce(u.display_name, ''),
       u.is_anonymous, u.is_test, coalesce(ur.role in ('owner', 'admin'), false), coalesce(ur.role, ''),
       u.email_verified_at is not null, u.account_status,
       u.registered_at, u.created_at
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id
where u.id::text = any($1::text[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var s AdminProfileSummary
		s.PlanID = "free"
		s.SubStatus = "none"
		s.BillingPriceBook = "standard"
		if err := rows.Scan(
			&s.ID, &s.Email, &s.DisplayName, &s.IsAnonymous, &s.IsTest, &s.IsAdmin, &s.AdminRole,
			&s.EmailVerified, &s.AccountStatus, &s.RegisteredAt, &s.CreatedAt,
		); err != nil {
			return nil, err
		}
		out[s.ID] = s
	}
	return out, rows.Err()
}

// NonAnonProfileContactsByIDs returns email and display_name for non-anonymous IDs.
func NonAnonProfileContactsByIDs(ctx context.Context, q AdminQueryer, ids []string) (map[string]AdminProfileSummary, error) {
	out := make(map[string]AdminProfileSummary, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id::text, coalesce(email, ''), coalesce(display_name, '')
from identity.users
where id::text = any($1::text[]) and is_anonymous = false`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var s AdminProfileSummary
		if err := rows.Scan(&s.ID, &s.Email, &s.DisplayName); err != nil {
			return nil, err
		}
		out[s.ID] = s
	}
	return out, rows.Err()
}

// FindNonAnonProfileByEmail finds the first non-anonymous profile with lower(email) == email.
func FindNonAnonProfileByEmail(ctx context.Context, q AdminQueryer, email string) (id, displayName string, emailVerified, found bool, err error) {
	err = q.QueryRow(ctx, `
select id::text, coalesce(display_name, ''), email_verified_at is not null
from identity.users
where lower(coalesce(email, '')) = $1 and is_anonymous = false limit 1`, email).Scan(&id, &displayName, &emailVerified)
	if database.IsNoRows(err) {
		return "", "", false, false, nil
	}
	if err != nil {
		return "", "", false, false, err
	}
	return id, displayName, emailVerified, true, nil
}

// GetProfileEmailLower returns lower(coalesce(email, '')) and email_verified_at is not null for profileID.
func GetProfileEmailLower(ctx context.Context, q AdminQueryer, profileID string) (email string, emailVerified bool, err error) {
	err = q.QueryRow(ctx, `select lower(coalesce(email, '')), email_verified_at is not null from identity.users where id = $1::uuid`, profileID).
		Scan(&email, &emailVerified)
	return email, emailVerified, err
}

// LockReferrerForRewardTx locks a non-anonymous referrer profile for update.
func LockReferrerForRewardTx(ctx context.Context, tx pgx.Tx, referrerID string) (email, displayName string, suspended, found bool, err error) {
	var acctStatus string
	err = tx.QueryRow(ctx, `
select coalesce(p.email, ''), coalesce(p.display_name, ''), coalesce(p.account_status, '')
from identity.users p where p.id = $1::uuid and not p.is_anonymous for update of p`, referrerID).
		Scan(&email, &displayName, &acctStatus)
	if database.IsNoRows(err) {
		return "", "", false, false, nil
	}
	if err != nil {
		return "", "", false, false, err
	}
	return email, displayName, acctStatus == "suspended", true, nil
}

// ListProfilesForMetrics loads identity and role metadata for admin metrics (billing defaults overlaid in app).
func ListProfilesForMetrics(ctx context.Context, q AdminQueryer) ([]AdminProfileSummary, error) {
	rows, err := q.Query(ctx, `
select u.id::text, u.is_anonymous, u.is_test, coalesce(ur.role in ('owner', 'admin'), false), coalesce(ur.role, ''),
       u.registered_at, u.created_at
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminProfileSummary{}
	for rows.Next() {
		var s AdminProfileSummary
		s.PlanID = "free"
		s.SubStatus = "none"
		s.BillingPriceBook = "standard"
		if err := rows.Scan(&s.ID, &s.IsAnonymous, &s.IsTest, &s.IsAdmin, &s.AdminRole,
			&s.RegisteredAt, &s.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// QueryDashboardIdentityCounts runs the identity/role count query for the admin dashboard.
func QueryDashboardIdentityCounts(ctx context.Context, q AdminQueryer) (DashboardProfileCounts, error) {
	var out DashboardProfileCounts
	err := q.QueryRow(ctx, `
select
  count(*) filter (where not u.is_anonymous and not u.is_test)::int,
  count(*) filter (where not u.is_anonymous and not u.is_test and u.created_at > now()-interval '7 days')::int,
  count(*) filter (where not u.is_anonymous and not u.is_test and u.created_at > now()-interval '14 days' and u.created_at <= now()-interval '7 days')::int,
  count(*) filter (where ur.role in ('owner', 'admin'))::int,
  count(*) filter (where not u.is_test and ur.role in ('owner', 'admin'))::int
from identity.users u
left join identity.user_roles ur on ur.user_id = u.id`).Scan(
		&out.UsersTotal, &out.UsersNew7d, &out.UsersPrev7d, &out.Admins, &out.ReportAdmins,
	)
	return out, err
}

// TestOrAnonUserIDs returns the IDs of test users and anonymous users for excluding from billing aggregate counts.
func TestOrAnonUserIDs(ctx context.Context, q AdminQueryer) (testIDs, anonIDs []string, err error) {
	rows, err := q.Query(ctx, `
select id::text, is_test, is_anonymous
from identity.users
where is_test or is_anonymous`)
	if err != nil {
		return nil, nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var id string
		var isTest, isAnon bool
		if err := rows.Scan(&id, &isTest, &isAnon); err != nil {
			return nil, nil, err
		}
		if isTest {
			testIDs = append(testIDs, id)
		}
		if isAnon {
			anonIDs = append(anonIDs, id)
		}
	}
	return testIDs, anonIDs, rows.Err()
}

// SearchProfileIDs returns profile IDs whose email or display_name matches likePattern.
func SearchProfileIDs(ctx context.Context, q AdminQueryer, likePattern string) ([]string, error) {
	if likePattern == "" {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
select id::text from identity.users
where coalesce(email, '') ilike $1 escape '\' or coalesce(display_name, '') ilike $1 escape '\'`, likePattern)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// SuspendedProfileIDs returns map[id]true for suspended profiles among ids.
func SuspendedProfileIDs(ctx context.Context, q AdminQueryer, ids []string) (map[string]bool, error) {
	out := map[string]bool{}
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `select id::text from identity.users where id::text = any($1::text[]) and account_status = 'suspended'`, ids)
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
