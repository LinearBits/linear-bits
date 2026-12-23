package billing

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/jackc/pgx/v5/pgtype"
)

// BillingState aliases billingkit.BillingState so admin and billing share one snapshot type.
type BillingState = billingkit.BillingState

type Repository struct {
	db                     *database.DB
	q                      *postgres.Queries
	dbtx                   postgres.DBTX
	subscriptionEventSlots chan struct{}
}

func NewRepository(db *database.DB) *Repository {
	maxConcurrent := int(db.Pool().Config().MaxConns / 2)
	if maxConcurrent < 1 {
		maxConcurrent = 1
	}
	return &Repository{
		db: db, q: db.Q, dbtx: db.Pool(),
		subscriptionEventSlots: make(chan struct{}, maxConcurrent),
	}
}

// billingStateSelect is GetBillingByProfileID plus the cancellation columns of
// migration 344, read in the same statement.
const billingStateSelect = `
select id::text, plan_id, subscription_status, billing_price_book,
       stripe_customer_id, stripe_subscription_id, current_period_end,
       subscription_cancel_at_period_end, subscription_cancel_at,
       access_revoked_through, company_access_until
from public.profiles`

func (r *Repository) scanBillingState(ctx context.Context, where string, arg any) (*BillingState, error) {
	var (
		id, planID, status, priceBook string
		customerID, subscriptionID    pgtype.Text
		periodEnd, cancelAt           pgtype.Timestamptz
		revokedThrough, companyUntil  pgtype.Timestamptz
		cancelAtPeriodEnd             bool
	)
	err := r.dbtx.QueryRow(ctx, billingStateSelect+where, arg).Scan(
		&id, &planID, &status, &priceBook, &customerID, &subscriptionID, &periodEnd,
		&cancelAtPeriodEnd, &cancelAt, &revokedThrough, &companyUntil,
	)
	if database.IsNoRows(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	state := billingFromRow(id, planID, status, priceBook, customerID, subscriptionID, periodEnd)
	state.CancelAtPeriodEnd = cancelAtPeriodEnd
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

func (r *Repository) GetByProfileID(ctx context.Context, profileID string) (*BillingState, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	return r.scanBillingState(ctx, ` where id = $1::uuid`, uid)
}

func (r *Repository) GetByStripeCustomerID(ctx context.Context, customerID string) (*BillingState, error) {
	return r.scanBillingState(ctx, ` where stripe_customer_id = $1`, customerID)
}

func (r *Repository) SaveStripeCustomerID(ctx context.Context, profileID, customerID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	rows, err := r.q.SetStripeCustomerID(ctx, postgres.SetStripeCustomerIDParams{
		StripeCustomerID: pgtype.Text{String: customerID, Valid: true},
		ID:               uid,
	})
	if err != nil {
		return err
	}
	if rows == 1 {
		return nil
	}

	// The immutable-customer guard intentionally makes a conflicting update a
	// no-op. A plain :exec call cannot distinguish that from success, so verify
	// the binding before any checkout or webhook continues with the candidate.
	var current pgtype.Text
	err = r.dbtx.QueryRow(ctx,
		`select stripe_customer_id from public.profiles where id = $1::uuid`, uid,
	).Scan(&current)
	if database.IsNoRows(err) {
		return fmt.Errorf("%w: %s", ErrBillingProfileNotFound, profileID)
	}
	if err != nil {
		return err
	}
	if current.Valid && strings.TrimSpace(current.String) == strings.TrimSpace(customerID) {
		return nil
	}
	return ErrStripeCustomerConflict
}

// UpdateSubscription updates plan/status. Empty subscriptionID and nil periodEnd
// preserve the existing columns (COALESCE in SQL). Pass a non-nil periodEnd to
// set it; callers that need an explicit clear use a dedicated UPDATE.
func (r *Repository) UpdateSubscription(ctx context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	params := postgres.UpdateSubscriptionParams{
		PlanID:             NormalizePlanID(planID),
		SubscriptionStatus: status,
		ID:                 uid,
	}
	if subscriptionID != "" {
		params.StripeSubscriptionID = pgtype.Text{String: subscriptionID, Valid: true}
	}
	if periodEnd != nil {
		params.CurrentPeriodEnd = pgtype.Timestamptz{Time: *periodEnd, Valid: true}
	}
	return r.q.UpdateSubscription(ctx, params)
}

// UpdateSubscriptionWithPriceBook persists the Stripe subscription, its
// portal-routing market and its billing cycle in one statement. Webhooks use
// this production path so no committed snapshot can pair an Access subscription
// with Standard portal, or a plan with the wrong cycle.
func (r *Repository) UpdateSubscriptionWithPriceBook(ctx context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time, priceBook, interval string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	priceBook, ok := normalizePriceBook(priceBook)
	if !ok {
		return fmt.Errorf("invalid billing price book")
	}
	var subscription pgtype.Text
	if subscriptionID != "" {
		subscription = pgtype.Text{String: subscriptionID, Valid: true}
	}
	var period pgtype.Timestamptz
	if periodEnd != nil {
		period = pgtype.Timestamptz{Time: *periodEnd, Valid: true}
	}
	// An unknown interval is stored as null, never coerced to 'month'. Revenue
	// reporting counts nulls separately; a guessed 'month' would be
	// indistinguishable from a real monthly subscriber and would overstate an
	// annual one by 2.6x.
	var cycle pgtype.Text
	switch interval {
	case "week", "month", "year":
		cycle = pgtype.Text{String: interval, Valid: true}
	}
	tag, err := r.dbtx.Exec(ctx, `
update public.profiles
set plan_id=$2,
    -- A sync of the same subscription and plan inside a fully refunded period
    -- stays past_due with the period already ended (migration 254).
    subscription_status=case when (
      access_revoked_through is not null
      and $3::text in ('active', 'trialing', 'past_due')
      and plan_id = $2
      and stripe_subscription_id is not distinct from coalesce($4, stripe_subscription_id)
      and coalesce($5, current_period_end) <= access_revoked_through
    ) then 'past_due' else $3 end,
    -- The refund marker belongs to the subscription it revoked (see
    -- UpdateSubscription in db/queries/billing.sql).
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
where id=$1::uuid`, uid, NormalizePlanID(planID), status, subscription, period, priceBook, cycle)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("%w: %s", ErrBillingProfileNotFound, profileID)
	}
	return nil
}

// RevokePeriodAccess records that the charge that paid for the period ending at
// through was fully refunded. Until a sync reports a later period, another plan
// or another subscription, the profile stays past_due with the period ended.
func (r *Repository) RevokePeriodAccess(ctx context.Context, profileID string, through time.Time) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.dbtx.Exec(ctx, `
update public.profiles
set access_revoked_through = $2, updated_at = now()
where id = $1::uuid`, uid, through.UTC())
	return err
}

func (r *Repository) ClearSubscription(ctx context.Context, profileID string) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return r.q.ClearSubscription(ctx, uid)
}

// ClearPlanSubscription is ClearSubscription for one subscription: it clears
// the plan only while subscriptionID is still the profile's recorded plan
// subscription, and reports whether this call did. Two writers ending the same
// subscription (support's cancel and Stripe's deletion webhook) both reach the
// clear; the row lock lets exactly one of them see it on file, so only that one
// confirms the cancellation to the customer. The columns are ClearSubscription's
// (db/queries/billing.sql).
func (r *Repository) ClearPlanSubscription(ctx context.Context, profileID, subscriptionID string) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	subscriptionID = strings.TrimSpace(subscriptionID)
	if subscriptionID == "" {
		return false, nil
	}
	tag, err := r.dbtx.Exec(ctx, `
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
where id = $1::uuid and stripe_subscription_id = $2`, uid, subscriptionID)
	if err != nil {
		return false, err
	}
	return tag.RowsAffected() == 1, nil
}

// planSubscriptionClearer is ClearPlanSubscription, optional on Store so the
// focused test fakes keep compiling; the Postgres repository implements it.
type planSubscriptionClearer interface {
	ClearPlanSubscription(ctx context.Context, profileID, subscriptionID string) (bool, error)
}

var _ planSubscriptionClearer = (*Repository)(nil)

// SaveSubscriptionCancellation records whether the profile's plan subscription
// is set to end (Stripe's cancel_at_period_end and cancel_at). It writes only
// while subscriptionID is the recorded plan subscription, so an add-on
// subscription's cancellation can never mark the plan as ending.
func (r *Repository) SaveSubscriptionCancellation(ctx context.Context, profileID, subscriptionID string, atPeriodEnd bool, cancelAt *time.Time) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	var at pgtype.Timestamptz
	if cancelAt != nil {
		at = pgtype.Timestamptz{Time: cancelAt.UTC(), Valid: true}
	}
	_, err = r.dbtx.Exec(ctx, `
update public.profiles
set subscription_cancel_at_period_end = $3, subscription_cancel_at = $4
where id = $1::uuid
  and stripe_subscription_id = $2
  and (subscription_cancel_at_period_end is distinct from $3
       or subscription_cancel_at is distinct from $4)`,
		uid, strings.TrimSpace(subscriptionID), atPeriodEnd, at)
	return err
}

func (r *Repository) SaveSubscriptionPriceBook(ctx context.Context, profileID, priceBook string) error {
	priceBook, ok := normalizePriceBook(priceBook)
	if !ok {
		return fmt.Errorf("invalid billing price book")
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	_, err = r.dbtx.Exec(ctx, `
update public.profiles
set billing_price_book = $2, updated_at = now()
where id = $1::uuid`, uid, priceBook)
	return err
}

// ShouldApplySubscriptionEvent reports whether eventAt is strictly newer than
// the last applied subscription webhook for this profile.
func (r *Repository) ShouldApplySubscriptionEvent(ctx context.Context, profileID string, eventAt time.Time) (bool, error) {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	if eventAt.IsZero() {
		return true, nil
	}
	var last pgtype.Timestamptz
	err = r.dbtx.QueryRow(ctx,
		`select stripe_subscription_event_at from public.profiles where id = $1::uuid`, uid,
	).Scan(&last)
	if database.IsNoRows(err) {
		return true, nil
	}
	if err != nil {
		return false, err
	}
	if !last.Valid {
		return true, nil
	}
	return eventAt.UTC().After(last.Time.UTC()), nil
}

// MarkSubscriptionEventApplied records the Stripe event time for freshness checks.
func (r *Repository) MarkSubscriptionEventApplied(ctx context.Context, profileID string, eventAt time.Time) error {
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	if eventAt.IsZero() {
		return nil
	}
	_, err = r.dbtx.Exec(ctx, `
update public.profiles
set stripe_subscription_event_at = $2, updated_at = now()
where id = $1::uuid
  and (stripe_subscription_event_at is null or stripe_subscription_event_at < $2)`,
		uid, eventAt.UTC())
	return err
}
