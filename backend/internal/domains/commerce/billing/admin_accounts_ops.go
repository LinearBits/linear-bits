package billing

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// AdminAccountBillingSummary carries billing columns for one user in admin views.
type AdminAccountBillingSummary struct {
	UserID           string
	PlanID           string
	SubStatus        string
	BillingInterval  string
	BillingPriceBook string
	StripeCustomerID string
	StripeSubID      string
	CurrentPeriodEnd *time.Time
	PastDueSince     *time.Time
}

// AdminDashboardBillingCounts holds aggregate paid subscription counts for the admin dashboard.
type AdminDashboardBillingCounts struct {
	StarterPaid    int
	ProPaid        int
	ActiveSubCount int
}

// BillingUserMatch describes how a billing filter narrows identity.users IDs.
type BillingUserMatch struct {
	Exclude bool
	UserIDs []string
}

// MatchUserIDsByBilling computes the user ID include/exclude set matching optional planID and subscription_status.
// Users without a billing.accounts row are treated as plan_id = 'free' and subscription_status = 'none'.
func MatchUserIDsByBilling(ctx context.Context, q AdminQueryer, planID, status string) (BillingUserMatch, error) {
	if planID == "" && status == "" {
		return BillingUserMatch{}, nil
	}
	matchesDefaultPlan := planID == "" || planID == "free"
	matchesDefaultStatus := status == "" || status == "none"
	if matchesDefaultPlan && matchesDefaultStatus {
		var clauses []string
		var args []any
		if planID != "" {
			args = append(args, planID)
			clauses = append(clauses, "plan_id <> $1")
		}
		if status != "" {
			args = append(args, status)
			clauses = append(clauses, "subscription_status <> $"+strconv.Itoa(len(args)))
		}
		rows, err := q.Query(ctx, `select user_id::text from billing.accounts where `+strings.Join(clauses, " or "), args...)
		if err != nil {
			return BillingUserMatch{}, err
		}
		defer rows.Close()
		ids, err := scanUUIDTexts(rows)
		return BillingUserMatch{Exclude: true, UserIDs: ids}, err
	}
	var clauses []string
	var args []any
	if planID != "" {
		args = append(args, planID)
		clauses = append(clauses, "plan_id = $1")
	}
	if status != "" {
		args = append(args, status)
		clauses = append(clauses, "subscription_status = $"+strconv.Itoa(len(args)))
	}
	rows, err := q.Query(ctx, `select user_id::text from billing.accounts where `+strings.Join(clauses, " and "), args...)
	if err != nil {
		return BillingUserMatch{}, err
	}
	defer rows.Close()
	ids, err := scanUUIDTexts(rows)
	return BillingUserMatch{Exclude: false, UserIDs: ids}, err
}

func scanUUIDTexts(rows pgx.Rows) ([]string, error) {
	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// AccountBillingSummariesByIDs loads billing summaries keyed by user_id.
func AccountBillingSummariesByIDs(ctx context.Context, q AdminQueryer, ids []string) (map[string]AdminAccountBillingSummary, error) {
	out := make(map[string]AdminAccountBillingSummary, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select user_id::text, coalesce(plan_id, 'free'), coalesce(subscription_status, 'none'),
       coalesce(billing_interval, ''), coalesce(billing_price_book, 'standard'),
       coalesce(stripe_customer_id, ''), coalesce(stripe_subscription_id, ''),
       current_period_end, past_due_since
from billing.accounts
where user_id::text = any($1::text[])`, ids)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var s AdminAccountBillingSummary
		if err := rows.Scan(
			&s.UserID, &s.PlanID, &s.SubStatus, &s.BillingInterval,
			&s.BillingPriceBook, &s.StripeCustomerID, &s.StripeSubID,
			&s.CurrentPeriodEnd, &s.PastDueSince,
		); err != nil {
			return nil, err
		}
		out[s.UserID] = s
	}
	return out, rows.Err()
}

// GetAccountBillingState returns plan_id, subscription_status, and current_period_end for profileID.
func GetAccountBillingState(ctx context.Context, q AdminQueryer, profileID string) (planID, status string, periodEnd *time.Time, err error) {
	err = q.QueryRow(ctx, `
select coalesce(plan_id, 'free'), coalesce(subscription_status, 'none'), current_period_end
from billing.accounts where user_id = $1::uuid`, profileID).Scan(&planID, &status, &periodEnd)
	if database.IsNoRows(err) {
		return "free", "none", nil, nil
	}
	return planID, status, periodEnd, err
}

// ApplyCompBillingTx sets plan_id, subscription_status='comp', current_period_end=until.
func ApplyCompBillingTx(ctx context.Context, tx pgx.Tx, profileID, planID string, until time.Time) error {
	_, err := tx.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, current_period_end)
values ($1::uuid, $2, 'comp', $3)
on conflict (user_id) do update
set plan_id = excluded.plan_id,
    subscription_status = 'comp',
    current_period_end = excluded.current_period_end,
    updated_at = now()`, profileID, planID, until)
	return err
}

// UpdateCompPeriodEndTx updates current_period_end on an active comp account.
func UpdateCompPeriodEndTx(ctx context.Context, tx pgx.Tx, profileID string, newEnd time.Time) error {
	_, err := tx.Exec(ctx, `
update billing.accounts
set current_period_end = $2, updated_at = now()
where user_id = $1::uuid and subscription_status = 'comp'`, profileID, newEnd)
	return err
}

// EndCompBillingTx resets a comp account back to free/none.
func EndCompBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	_, err := tx.Exec(ctx, `
update billing.accounts
set plan_id = 'free', subscription_status = 'none', current_period_end = null, updated_at = now()
where user_id = $1::uuid and subscription_status = 'comp'`, profileID)
	return err
}

// BillingAccountAuditSnapshot returns the JSON snapshot of billing columns on billing.accounts.
func BillingAccountAuditSnapshot(ctx context.Context, tx pgx.Tx, profileID string, lock bool) (json.RawMessage, bool, error) {
	lockClause := ""
	if lock {
		lockClause = " for update"
	}
	var raw []byte
	err := tx.QueryRow(ctx, `
select jsonb_build_object(
  'profile_id', user_id::text,
  'plan_id', plan_id,
  'subscription_status', subscription_status,
  'stripe_customer_id', stripe_customer_id,
  'stripe_subscription_id', stripe_subscription_id,
  'current_period_end', current_period_end
)
from billing.accounts
where user_id = $1::uuid`+lockClause, profileID).Scan(&raw)
	if database.IsNoRows(err) {
		defaultSnap, _ := json.Marshal(map[string]any{
			"profile_id":             profileID,
			"plan_id":                "free",
			"subscription_status":    "none",
			"stripe_customer_id":     nil,
			"stripe_subscription_id": nil,
			"current_period_end":     nil,
		})
		return defaultSnap, false, nil
	}
	return json.RawMessage(raw), err == nil, err
}

// GetAccountStripeBilling returns stripe_subscription_id and subscription_status.
func GetAccountStripeBilling(ctx context.Context, tx pgx.Tx, profileID string) (subID, status string, err error) {
	err = tx.QueryRow(ctx, `
select coalesce(stripe_subscription_id, ''), coalesce(subscription_status, 'none')
from billing.accounts where user_id = $1::uuid`, profileID).Scan(&subID, &status)
	if database.IsNoRows(err) {
		return "", "none", nil
	}
	return subID, status, err
}

// UpdateAccountBillingOverrideTx upserts plan_id, subscription_status, and optionally current_period_end.
func UpdateAccountBillingOverrideTx(ctx context.Context, tx pgx.Tx, profileID, planID, status string, clearPeriodEnd bool, periodEnd *time.Time) error {
	var insertEnd *time.Time
	if !clearPeriodEnd {
		insertEnd = periodEnd
	}
	_, err := tx.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, current_period_end)
values ($1::uuid, $2, $3, $4)
on conflict (user_id) do update
set plan_id = excluded.plan_id,
    subscription_status = excluded.subscription_status,
    current_period_end = case when $5 then null when $6::timestamptz is not null then $6 else billing.accounts.current_period_end end,
    past_due_since = case when excluded.subscription_status in ('past_due', 'unpaid') then billing.accounts.past_due_since else null end,
    access_revoked_through = case
      when excluded.subscription_status in ('active', 'trialing') then null
      when excluded.subscription_status = 'comp' and (
        (case when $5 then null when $6::timestamptz is not null then $6 else billing.accounts.current_period_end end) is null
        or (case when $5 then null when $6::timestamptz is not null then $6 else billing.accounts.current_period_end end) > billing.accounts.access_revoked_through
      ) then null
      else billing.accounts.access_revoked_through
    end,
    updated_at = now()`, profileID, planID, status, insertEnd, clearPeriodEnd, periodEnd)
	return err
}

// ClearAccountBillingTx clears stripe_subscription_id and resets plan/status to free/none.
func ClearAccountBillingTx(ctx context.Context, tx pgx.Tx, profileID string) error {
	_, err := tx.Exec(ctx, `
update billing.accounts
set plan_id = 'free', subscription_status = 'none', stripe_subscription_id = null, current_period_end = null, updated_at = now()
where user_id = $1::uuid`, profileID)
	return err
}

// ListPastDueAccounts returns all billing.accounts rows with subscription_status = 'past_due'.
func ListPastDueAccounts(ctx context.Context, q AdminQueryer) ([]AdminAccountBillingSummary, error) {
	rows, err := q.Query(ctx, `
select user_id::text, coalesce(plan_id, ''), coalesce(billing_interval, ''),
       current_period_end, past_due_since, coalesce(stripe_customer_id, '')
from billing.accounts
where subscription_status = 'past_due'`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AdminAccountBillingSummary{}
	for rows.Next() {
		var s AdminAccountBillingSummary
		s.SubStatus = "past_due"
		if err := rows.Scan(&s.UserID, &s.PlanID, &s.BillingInterval, &s.CurrentPeriodEnd, &s.PastDueSince, &s.StripeCustomerID); err != nil {
			return nil, err
		}
		out = append(out, s)
	}
	return out, rows.Err()
}

// ListAccountsForMetrics loads billing metadata keyed by user_id for admin metrics.
func ListAccountsForMetrics(ctx context.Context, q AdminQueryer) (map[string]AdminAccountBillingSummary, error) {
	rows, err := q.Query(ctx, `
select user_id::text, coalesce(plan_id, 'free'), coalesce(subscription_status, 'none'),
       coalesce(billing_interval, ''), coalesce(billing_price_book, 'standard'),
       current_period_end
from billing.accounts`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]AdminAccountBillingSummary{}
	for rows.Next() {
		var s AdminAccountBillingSummary
		if err := rows.Scan(&s.UserID, &s.PlanID, &s.SubStatus, &s.BillingInterval, &s.BillingPriceBook, &s.CurrentPeriodEnd); err != nil {
			return nil, err
		}
		out[s.UserID] = s
	}
	return out, rows.Err()
}

// QueryDashboardBillingCounts counts paid starter, paid pro, and active non-anon accounts excluding testIDs/anonIDs.
func QueryDashboardBillingCounts(ctx context.Context, q AdminQueryer, testIDs, anonIDs []string) (AdminDashboardBillingCounts, error) {
	var out AdminDashboardBillingCounts
	if testIDs == nil {
		testIDs = []string{}
	}
	if anonIDs == nil {
		anonIDs = []string{}
	}
	err := q.QueryRow(ctx, `
select
  count(*) filter (where plan_id='starter' and subscription_status in ('active','trialing','comp')
    and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now()))
    and not (user_id::text = any($1::text[])))::int,
  count(*) filter (where plan_id='pro' and subscription_status in ('active','trialing','comp')
    and (subscription_status <> 'comp' or (current_period_end is null or current_period_end > now()))
    and not (user_id::text = any($1::text[])))::int,
  count(*) filter (where subscription_status='active'
    and not (user_id::text = any($1::text[]))
    and not (user_id::text = any($2::text[])))::int
from billing.accounts`, testIDs, anonIDs).Scan(&out.StarterPaid, &out.ProPaid, &out.ActiveSubCount)
	return out, err
}
