package profile

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgtype"
)

// subscriptionEventMarkRetention bounds the per-subscription marks a profile row
// carries. Stripe stops retrying a webhook after three days, so a mark this old
// can no longer meet an event it would have to reject.
const subscriptionEventMarkRetention = "90 days"

// BillingProfileStore provides single-owner public.profiles reads and writes
// for commerce/billing. Every method accepts a database.DBTX so callers can
// execute against a pool or inside an existing pgx.Tx without splitting
// transaction boundaries.
type BillingProfileStore struct{}

// NewBillingProfileStore returns the stateless billing profile store.
func NewBillingProfileStore() BillingProfileStore { return BillingProfileStore{} }

const billingStateSelect = `
select id::text, plan_id, subscription_status, billing_price_book,
       stripe_customer_id, stripe_subscription_id, current_period_end,
       subscription_cancel_at_period_end, subscription_cancel_at,
       access_revoked_through, company_access_until
from public.profiles`

func scanBillingState(ctx context.Context, q database.DBTX, where string, arg any) (*billingkit.BillingState, error) {
	var (
		id, planID, status, priceBook string
		customerID, subscriptionID    pgtype.Text
		periodEnd, cancelAt           pgtype.Timestamptz
		revokedThrough, companyUntil  pgtype.Timestamptz
		cancelAtPeriodEnd             bool
	)
	err := q.QueryRow(ctx, billingStateSelect+where, arg).Scan(
		&id, &planID, &status, &priceBook, &customerID, &subscriptionID, &periodEnd,
		&cancelAtPeriodEnd, &cancelAt, &revokedThrough, &companyUntil,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	state := &billingkit.BillingState{
		ProfileID:          id,
		PlanID:             billingkit.NormalizePlanID(planID),
		SubscriptionStatus: status,
		PriceBook:          billingkit.PriceBookStandard,
		CancelAtPeriodEnd:  cancelAtPeriodEnd,
	}
	if normalized, ok := billingkit.NormalizePriceBook(priceBook); ok {
		state.PriceBook = normalized
	}
	if customerID.Valid {
		state.StripeCustomerID = customerID.String
	}
	if subscriptionID.Valid {
		state.StripeSubscriptionID = subscriptionID.String
	}
	if periodEnd.Valid {
		t := periodEnd.Time
		state.CurrentPeriodEnd = &t
	}
	if cancelAt.Valid {
		t := cancelAt.Time
		state.CancelAt = &t
	}
	if revokedThrough.Valid {
		t := revokedThrough.Time
		state.AccessRevokedThrough = &t
	}
	if companyUntil.Valid {
		t := companyUntil.Time
		state.CompanyAccessUntil = &t
	}
	return state, nil
}

// GetBillingStateByProfileID reads the billing snapshot for uid.
func (BillingProfileStore) GetBillingStateByProfileID(ctx context.Context, q database.DBTX, uid pgtype.UUID) (*billingkit.BillingState, error) {
	return scanBillingState(ctx, q, ` where id = $1::uuid`, uid)
}

// GetBillingStateByStripeCustomerID reads the billing snapshot for customerID.
func (BillingProfileStore) GetBillingStateByStripeCustomerID(ctx context.Context, q database.DBTX, customerID string) (*billingkit.BillingState, error) {
	return scanBillingState(ctx, q, ` where stripe_customer_id = $1`, customerID)
}

// SaveStripeCustomerID binds customerID if unset or already matching. When
// saved is false and found is true, current holds the existing customer ID.
func (BillingProfileStore) SaveStripeCustomerID(ctx context.Context, q database.DBTX, uid pgtype.UUID, customerID string) (saved bool, current string, found bool, err error) {
	rows, err := sqlcgen.New(q).SetStripeCustomerID(ctx, sqlcgen.SetStripeCustomerIDParams{
		StripeCustomerID: pgtype.Text{String: customerID, Valid: true},
		ID:               uid,
	})
	if err != nil {
		return false, "", false, err
	}
	if rows == 1 {
		return true, customerID, true, nil
	}
	var existing pgtype.Text
	err = q.QueryRow(ctx, `select stripe_customer_id from public.profiles where id = $1::uuid`, uid).Scan(&existing)
	if database.IsNoRows(err) {
		return false, "", false, nil
	}
	if err != nil {
		return false, "", false, err
	}
	return false, existing.String, existing.Valid, nil
}

// UpdateSubscription updates plan/status with COALESCE preservation semantics.
func (BillingProfileStore) UpdateSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID, planID, status, subscriptionID string, periodEnd *time.Time) error {
	params := sqlcgen.UpdateSubscriptionParams{
		PlanID:             billingkit.NormalizePlanID(planID),
		SubscriptionStatus: status,
		ID:                 uid,
	}
	if subscriptionID != "" {
		params.StripeSubscriptionID = pgtype.Text{String: subscriptionID, Valid: true}
	}
	if periodEnd != nil {
		params.CurrentPeriodEnd = pgtype.Timestamptz{Time: *periodEnd, Valid: true}
	}
	return sqlcgen.New(q).UpdateSubscription(ctx, params)
}

// UpdateSubscriptionWithPriceBook persists subscription, price book, and cycle
// in one UPDATE statement. Returns found=false when no profile row matched uid.
func (BillingProfileStore) UpdateSubscriptionWithPriceBook(ctx context.Context, q database.DBTX, uid pgtype.UUID, planID, status, subscriptionID string, periodEnd *time.Time, priceBook, interval string) (bool, error) {
	priceBook, ok := billingkit.NormalizePriceBook(priceBook)
	if !ok {
		return false, fmt.Errorf("invalid billing price book")
	}
	var subscription pgtype.Text
	if subscriptionID != "" {
		subscription = pgtype.Text{String: subscriptionID, Valid: true}
	}
	var period pgtype.Timestamptz
	if periodEnd != nil {
		period = pgtype.Timestamptz{Time: *periodEnd, Valid: true}
	}
	var cycle pgtype.Text
	switch interval {
	case "week", "month", "year":
		cycle = pgtype.Text{String: interval, Valid: true}
	}
	tag, err := q.Exec(ctx, `
update public.profiles
set plan_id=$2,
    subscription_status=case when (
      access_revoked_through is not null
      and $3::text in ('active', 'trialing', 'past_due')
      and plan_id = $2
      and stripe_subscription_id is not distinct from coalesce($4, stripe_subscription_id)
      and coalesce($5, current_period_end) <= access_revoked_through
    ) then 'past_due' else $3 end,
    access_revoked_through=case
      when $4::text is not null and $4::text is distinct from stripe_subscription_id then null
      else access_revoked_through
    end,
    stripe_subscription_id=coalesce($4, stripe_subscription_id),
    current_period_end=case
      when (
      access_revoked_through is not null
      and $3::text in ('active', 'trialing', 'past_due')
      and plan_id = $2
      and stripe_subscription_id is not distinct from coalesce($4, stripe_subscription_id)
      and coalesce($5, current_period_end) <= access_revoked_through
    )
        then least(coalesce($5, current_period_end), now())
      else coalesce($5, current_period_end)
    end,
    billing_price_book=$6,
    billing_interval=coalesce($7, billing_interval),
    updated_at=now()
where id=$1::uuid`, uid, billingkit.NormalizePlanID(planID), status, subscription, period, priceBook, cycle)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() > 0, nil
}

// RevokePeriodAccess marks a refunded period ending at through.
func (BillingProfileStore) RevokePeriodAccess(ctx context.Context, q database.DBTX, uid pgtype.UUID, through time.Time) error {
	_, err := q.Exec(ctx, `
update public.profiles
set access_revoked_through = $2, updated_at = now()
where id = $1::uuid`, uid, through.UTC())
	return err
}

// ClearSubscription resets the profile's plan subscription columns to free.
func (BillingProfileStore) ClearSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID) error {
	return sqlcgen.New(q).ClearSubscription(ctx, uid)
}

// ClearPlanSubscription clears subscription columns only while subscriptionID
// is still recorded on the profile row.
func (BillingProfileStore) ClearPlanSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string) (bool, error) {
	tag, err := q.Exec(ctx, `
update public.profiles
set plan_id = 'free',
    subscription_status = 'none',
    stripe_subscription_id = null,
    current_period_end = null,
    access_revoked_through = null,
    billing_price_book = 'standard',
    billing_interval = null,
    subscription_cancel_at_period_end = false,
    subscription_cancel_at = null,
    updated_at = now()
where id = $1::uuid and stripe_subscription_id = $2`, uid, strings.TrimSpace(subscriptionID))
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// SaveSubscriptionCancellation updates cancellation fields when subscriptionID matches.
func (BillingProfileStore) SaveSubscriptionCancellation(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string, atPeriodEnd bool, cancelAt *time.Time) error {
	var at pgtype.Timestamptz
	if cancelAt != nil {
		at = pgtype.Timestamptz{Time: cancelAt.UTC(), Valid: true}
	}
	_, err := q.Exec(ctx, `
update public.profiles
set subscription_cancel_at_period_end = $3, subscription_cancel_at = $4
where id = $1::uuid
  and stripe_subscription_id = $2
  and (subscription_cancel_at_period_end is distinct from $3
       or subscription_cancel_at is distinct from $4)`,
		uid, strings.TrimSpace(subscriptionID), atPeriodEnd, at)
	return err
}

// SaveSubscriptionPriceBook updates billing_price_book for uid.
func (BillingProfileStore) SaveSubscriptionPriceBook(ctx context.Context, q database.DBTX, uid pgtype.UUID, priceBook string) error {
	priceBook, ok := billingkit.NormalizePriceBook(priceBook)
	if !ok {
		return fmt.Errorf("invalid billing price book")
	}
	_, err := q.Exec(ctx, `
update public.profiles
set billing_price_book = $2, updated_at = now()
where id = $1::uuid`, uid, priceBook)
	return err
}

// StripeSubscriptionEventAt returns the last applied subscription webhook timestamp.
func (BillingProfileStore) StripeSubscriptionEventAt(ctx context.Context, q database.DBTX, uid pgtype.UUID) (pgtype.Timestamptz, bool, error) {
	var last pgtype.Timestamptz
	err := q.QueryRow(ctx, `select stripe_subscription_event_at from public.profiles where id = $1::uuid`, uid).Scan(&last)
	if database.IsNoRows(err) {
		return pgtype.Timestamptz{}, false, nil
	}
	return last, true, err
}

// MarkSubscriptionEventApplied records the Stripe event timestamp if newer.
func (BillingProfileStore) MarkSubscriptionEventApplied(ctx context.Context, q database.DBTX, uid pgtype.UUID, eventAt time.Time) error {
	_, err := q.Exec(ctx, `
update public.profiles
set stripe_subscription_event_at = $2, updated_at = now()
where id = $1::uuid
  and (stripe_subscription_event_at is null or stripe_subscription_event_at < $2)`,
		uid, eventAt.UTC())
	return err
}

// LockSubscriptionEvent locks the profile row FOR NO KEY UPDATE and returns
// its profile-wide and per-subscription event watermarks.
func (BillingProfileStore) LockSubscriptionEvent(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string) (last, mark pgtype.Timestamptz, found bool, err error) {
	err = q.QueryRow(ctx, `
select stripe_subscription_event_at,
       (stripe_subscription_event_marks ->> $2::text)::timestamptz
from public.profiles
where id = $1::uuid
for no key update`, uid, subscriptionID).Scan(&last, &mark)
	if database.IsNoRows(err) {
		return pgtype.Timestamptz{}, pgtype.Timestamptz{}, false, nil
	}
	return last, mark, err == nil, err
}

// AdvanceSubscriptionEventMarks advances the profile-wide and optional
// per-subscription watermarks inside the caller's transaction.
func (BillingProfileStore) AdvanceSubscriptionEventMarks(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string, eventAt time.Time) error {
	if _, err := q.Exec(ctx, `
update public.profiles
set stripe_subscription_event_at = greatest(stripe_subscription_event_at, $2::timestamptz),
    updated_at = now()
where id = $1::uuid`, uid, eventAt.UTC()); err != nil {
		return err
	}
	if subscriptionID == "" {
		return nil
	}
	_, err := q.Exec(ctx, `
update public.profiles
set stripe_subscription_event_marks = (
      select coalesce(jsonb_object_agg(m.key, m.value), '{}'::jsonb)
      from jsonb_each(stripe_subscription_event_marks) as m
      where m.key <> $3::text
        and (m.value #>> '{}')::timestamptz > $2::timestamptz - interval '`+subscriptionEventMarkRetention+`'
    ) || jsonb_build_object($3::text, $2::timestamptz)
where id = $1::uuid`, uid, eventAt.UTC(), subscriptionID)
	return err
}

// ListStaleSubscriptions returns profiles whose active Stripe subscription
// has emitted no webhook since quietSince.
func (BillingProfileStore) ListStaleSubscriptions(ctx context.Context, q database.DBTX, quietSince time.Time, limit int) ([]billingkit.StaleSubscription, error) {
	rows, err := q.Query(ctx, `
select id::text, stripe_subscription_id
from public.profiles
where coalesce(stripe_subscription_id, '') <> ''
  and subscription_status in ('active', 'trialing', 'past_due', 'unpaid')
  and (stripe_subscription_event_at is null or stripe_subscription_event_at < $1)
  and (stripe_reconcile_retry_at is null or stripe_reconcile_retry_at <= now())
order by stripe_reconcile_retry_at asc nulls first,
  stripe_subscription_event_at asc nulls first
limit $2`, quietSince, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]billingkit.StaleSubscription, 0, limit)
	for rows.Next() {
		var row billingkit.StaleSubscription
		if err := rows.Scan(&row.ProfileID, &row.SubscriptionID); err != nil {
			return nil, err
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

// DeferSubscriptionReconcile backs a profile row off after a failed re-read.
func (BillingProfileStore) DeferSubscriptionReconcile(ctx context.Context, q database.DBTX, uid pgtype.UUID, base, maxDelay time.Duration) error {
	_, err := q.Exec(ctx, `
update public.profiles
set stripe_reconcile_failures = stripe_reconcile_failures + 1,
    stripe_reconcile_retry_at = now() + least(
      make_interval(secs => $2::double precision * power(2, least(stripe_reconcile_failures, 30))),
      make_interval(secs => $3::double precision))
where id = $1::uuid`, uid, base.Seconds(), maxDelay.Seconds())
	return err
}

// ClearSubscriptionReconcileRetry clears backoff after a successful re-read.
func (BillingProfileStore) ClearSubscriptionReconcileRetry(ctx context.Context, q database.DBTX, uid pgtype.UUID) error {
	_, err := q.Exec(ctx, `
update public.profiles
set stripe_reconcile_retry_at = null, stripe_reconcile_failures = 0
where id = $1::uuid
  and (stripe_reconcile_retry_at is not null or stripe_reconcile_failures <> 0)`, uid)
	return err
}

// BillingSubscriptionSnapshot returns the profile row's subscription id and status.
func (BillingProfileStore) BillingSubscriptionSnapshot(ctx context.Context, q database.DBTX, uid pgtype.UUID) (subID, status string, found bool, err error) {
	err = q.QueryRow(ctx, `
select coalesce(stripe_subscription_id, ''), coalesce(subscription_status, '')
from public.profiles
where id = $1::uuid`, uid).Scan(&subID, &status)
	if database.IsNoRows(err) {
		return "", "", false, nil
	}
	return subID, status, err == nil, err
}

// BillingInterval returns the profile row's billing_interval column.
func (BillingProfileStore) BillingInterval(ctx context.Context, q database.DBTX, uid pgtype.UUID) (string, error) {
	var interval string
	err := q.QueryRow(ctx, `select coalesce(billing_interval, '') from public.profiles where id = $1::uuid`, uid).Scan(&interval)
	if database.IsNoRows(err) {
		return "", nil
	}
	return interval, err
}

// ProfileExists reports whether a profile row exists for uid.
func (BillingProfileStore) ProfileExists(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error) {
	var exists bool
	err := q.QueryRow(ctx, `select exists (select 1 from public.profiles where id = $1::uuid)`, uid).Scan(&exists)
	return exists, err
}

// ProfileContactsByIDs returns display_name and email for the given profile IDs.
func (BillingProfileStore) ProfileContactsByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]billingkit.ProfileContact, error) {
	out := make(map[string]billingkit.ProfileContact, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id::text, coalesce(display_name, ''), coalesce(email, '')
from public.profiles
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

// ActiveProfileIDs returns the subset of ids that are not suspended.
func (BillingProfileStore) ActiveProfileIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]bool, error) {
	out := make(map[string]bool, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	rows, err := q.Query(ctx, `
select id::text
from public.profiles
where id = any($1::uuid[])
  and suspended_at is null
  and account_status <> 'suspended'`, ids)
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
from public.profiles
where id = any($1::uuid[])
  and lower(email) = $2
  and email_verified_at is not null
limit 1`, ids, strings.ToLower(strings.TrimSpace(lowerEmail))).Scan(&id)
	if database.IsNoRows(err) {
		return "", false, nil
	}
	return id, err == nil, err
}
