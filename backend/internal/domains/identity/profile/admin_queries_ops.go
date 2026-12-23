package profile

import (
	"context"
	"encoding/json"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5"
)

// AdminProfileSummary carries identity/billing metadata for cross-domain joins in Go.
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

// ProfileSummariesByIDs returns id -> AdminProfileSummary for ids.
func ProfileSummariesByIDs(ctx context.Context, q AdminQueryer, ids []string) (map[string]AdminProfileSummary, error) {
	out := make(map[string]AdminProfileSummary, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id::text, coalesce(email, ''), coalesce(display_name, ''),
       is_anonymous, is_test, is_admin, coalesce(admin_role, ''),
       email_verified_at is not null, account_status,
       coalesce(plan_id, ''), coalesce(subscription_status, ''),
       coalesce(billing_interval, ''), coalesce(billing_price_book, ''),
       coalesce(stripe_customer_id, ''), coalesce(stripe_subscription_id, ''),
       current_period_end, past_due_since, registered_at, created_at
from public.profiles
where id::text = any($1::text[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var s AdminProfileSummary
		if err := rows.Scan(
			&s.ID, &s.Email, &s.DisplayName, &s.IsAnonymous, &s.IsTest, &s.IsAdmin, &s.AdminRole,
			&s.EmailVerified, &s.AccountStatus, &s.PlanID, &s.SubStatus, &s.BillingInterval,
			&s.BillingPriceBook, &s.StripeCustomerID, &s.StripeSubID,
			&s.CurrentPeriodEnd, &s.PastDueSince, &s.RegisteredAt, &s.CreatedAt,
		); err != nil {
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
from public.profiles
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
	err = q.QueryRow(ctx, `select lower(coalesce(email, '')), email_verified_at is not null from public.profiles where id = $1::uuid`, profileID).
		Scan(&email, &emailVerified)
	return email, emailVerified, err
}

// GetProfileBillingState returns plan_id, subscription_status, current_period_end, and lower(email).
func GetProfileBillingState(ctx context.Context, q AdminQueryer, profileID string) (email, planID, status string, periodEnd *time.Time, err error) {
	err = q.QueryRow(ctx, `select lower(coalesce(email, '')), coalesce(plan_id, ''), coalesce(subscription_status, ''), current_period_end from public.profiles where id = $1::uuid`, profileID).
		Scan(&email, &planID, &status, &periodEnd)
	return email, planID, status, periodEnd, err
}

// ApplyCompBillingTx sets plan_id, subscription_status='comp', current_period_end=until.
func ApplyCompBillingTx(ctx context.Context, tx pgx.Tx, profileID, planID string, until time.Time) error {
	_, err := tx.Exec(ctx, `update public.profiles set plan_id = $2, subscription_status = 'comp', current_period_end = $3, updated_at = now() where id = $1::uuid`,
		profileID, planID, until)
	return err
}

// UpdateCompPeriodEndTx updates current_period_end on an active comp profile.
func UpdateCompPeriodEndTx(ctx context.Context, tx pgx.Tx, profileID string, newEnd time.Time) error {
	_, err := tx.Exec(ctx, `update public.profiles set current_period_end = $2, updated_at = now() where id = $1::uuid and subscription_status = 'comp'`,
		profileID, newEnd)
	return err
}

// EndCompBillingTx resets a comp profile back to free/none.
func EndCompBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	_, err := tx.Exec(ctx, `update public.profiles set plan_id = 'free', subscription_status = 'none', current_period_end = null, updated_at = now() where id = $1::uuid and subscription_status = 'comp'`,
		profileID)
	return err
}

// BillingProfileAuditSnapshot returns the JSON snapshot of billing columns on public.profiles.
func BillingProfileAuditSnapshot(ctx context.Context, tx pgx.Tx, profileID string, lock bool) (json.RawMessage, bool, error) {
	lockClause := ""
	if lock {
		lockClause = " for update"
	}
	var raw []byte
	err := tx.QueryRow(ctx, `
select jsonb_build_object(
  'profile_id', id::text,
  'plan_id', plan_id,
  'subscription_status', subscription_status,
  'stripe_customer_id', stripe_customer_id,
  'stripe_subscription_id', stripe_subscription_id,
  'current_period_end', current_period_end
)
from public.profiles
where id = $1::uuid`+lockClause, profileID).Scan(&raw)
	if database.IsNoRows(err) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return json.RawMessage(raw), true, nil
}

// GetProfileStripeBilling returns stripe_subscription_id and subscription_status.
func GetProfileStripeBilling(ctx context.Context, tx pgx.Tx, profileID string) (subID, status string, err error) {
	err = tx.QueryRow(ctx, `select coalesce(stripe_subscription_id, ''), coalesce(subscription_status, '') from public.profiles where id = $1::uuid`, profileID).
		Scan(&subID, &status)
	return subID, status, err
}

// UpdateProfileBillingOverrideTx updates plan_id, subscription_status, and optionally current_period_end.
func UpdateProfileBillingOverrideTx(ctx context.Context, tx pgx.Tx, profileID, planID, status string, clearPeriodEnd bool, periodEnd *time.Time) error {
	_, err := tx.Exec(ctx, `
update public.profiles
set plan_id = $2,
    subscription_status = $3,
    current_period_end = case
      when $4::boolean then null
      when $5::timestamptz is not null then $5::timestamptz
      else current_period_end
    end,
    updated_at = now()
where id = $1::uuid`, profileID, planID, status, clearPeriodEnd, periodEnd)
	return err
}

// ClearProfileBillingTx resets billing columns to free/none and nulls stripe_subscription_id.
func ClearProfileBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	_, err := tx.Exec(ctx, `
update public.profiles
set plan_id = 'free', subscription_status = 'none', stripe_subscription_id = null, current_period_end = null, updated_at = now()
where id = $1::uuid`, profileID)
	return err
}

// LockReferrerForRewardTx locks a non-anonymous referrer profile inside tx.
func LockReferrerForRewardTx(ctx context.Context, tx pgx.Tx, referrerID string) (email, displayName string, suspended, found bool, err error) {
	err = tx.QueryRow(ctx, `
select lower(coalesce(p.email, '')), coalesce(p.display_name, ''), p.account_status = 'suspended'
from public.profiles p where p.id = $1::uuid and not p.is_anonymous for update of p`, referrerID).
		Scan(&email, &displayName, &suspended)
	if database.IsNoRows(err) {
		return "", "", false, false, nil
	}
	if err != nil {
		return "", "", false, false, err
	}
	return email, displayName, suspended, true, nil
}

// ListPastDueProfiles returns all non-anonymous profiles with subscription_status = 'past_due'.
func ListPastDueProfiles(ctx context.Context, q AdminQueryer) ([]AdminProfileSummary, error) {
	rows, err := q.Query(ctx, `
select id::text, coalesce(email, ''), coalesce(display_name, ''), coalesce(plan_id, ''),
       coalesce(billing_interval, ''), current_period_end, past_due_since, coalesce(stripe_customer_id, '')
from public.profiles
where is_anonymous = false and subscription_status = 'past_due'`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminProfileSummary{}
	for rows.Next() {
		var s AdminProfileSummary
		if err := rows.Scan(&s.ID, &s.Email, &s.DisplayName, &s.PlanID, &s.BillingInterval, &s.CurrentPeriodEnd, &s.PastDueSince, &s.StripeCustomerID); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// ListProfilesForMetrics returns compact rows for all non-test profiles (for in-Go cohort/ops/funnel aggregation).
func ListProfilesForMetrics(ctx context.Context, q AdminQueryer) ([]AdminProfileSummary, error) {
	rows, err := q.Query(ctx, `
select id::text, is_anonymous, is_test, is_admin, coalesce(admin_role, ''),
       coalesce(plan_id, ''), coalesce(subscription_status, ''),
       coalesce(billing_interval, ''), coalesce(billing_price_book, ''),
       current_period_end, registered_at, created_at
from public.profiles`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminProfileSummary{}
	for rows.Next() {
		var s AdminProfileSummary
		if err := rows.Scan(&s.ID, &s.IsAnonymous, &s.IsTest, &s.IsAdmin, &s.AdminRole,
			&s.PlanID, &s.SubStatus, &s.BillingInterval, &s.BillingPriceBook,
			&s.CurrentPeriodEnd, &s.RegisteredAt, &s.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// DashboardProfileCounts holds the profile aggregate counts for /api/admin/metrics.
type DashboardProfileCounts struct {
	UsersTotal   int
	UsersNew7d   int
	UsersPrev7d  int
	Admins       int
	ReportAdmins int
	Starter      int
	Pro          int
	ActivePaying int
}

// QueryDashboardProfileCounts returns profile aggregate counts for dashboard and platform reports.
func QueryDashboardProfileCounts(ctx context.Context, q AdminQueryer) (DashboardProfileCounts, error) {
	var out DashboardProfileCounts
	err := q.QueryRow(ctx, `
select
  count(*) filter (where is_anonymous=false and not is_test)::int,
  count(*) filter (where is_anonymous=false and not is_test and created_at > now()-interval '7 days')::int,
  count(*) filter (where is_anonymous=false and not is_test and created_at > now()-interval '14 days' and created_at <= now()-interval '7 days')::int,
  count(*) filter (where is_admin=true or admin_role='admin')::int,
  count(*) filter (where not is_test and (admin_role in ('owner', 'admin') or (is_admin and coalesce(admin_role, '')='')))::int,
  count(*) filter (where plan_id='starter' and subscription_status in ('active','trialing','comp')
    and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now())) and not is_test)::int,
  count(*) filter (where plan_id='pro' and subscription_status in ('active','trialing','comp')
    and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now())) and not is_test)::int,
  count(*) filter (where is_anonymous=false and not is_test and subscription_status='active')::int
from public.profiles`).Scan(
		&out.UsersTotal, &out.UsersNew7d, &out.UsersPrev7d, &out.Admins, &out.ReportAdmins,
		&out.Starter, &out.Pro, &out.ActivePaying,
	)
	return out, err
}

// SearchProfileIDs returns profile IDs whose email or display_name matches likePattern.
func SearchProfileIDs(ctx context.Context, q AdminQueryer, likePattern string) ([]string, error) {
	if likePattern == "" {
		return nil, nil
	}
	rows, err := q.Query(ctx, `
select id::text from public.profiles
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

// SuspendedProfileIDs returns the subset of ids whose account_status is 'suspended'.
func SuspendedProfileIDs(ctx context.Context, q AdminQueryer, ids []string) (map[string]bool, error) {
	out := map[string]bool{}
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `select id::text from public.profiles where id::text = any($1::text[]) and account_status = 'suspended'`, ids)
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
