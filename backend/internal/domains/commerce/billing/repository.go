package billing

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing/sqlcgen"
	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// BillingState aliases billingkit.BillingState so admin and billing share one snapshot type.
type BillingState = billingkit.BillingState

type Repository struct {
	db                     *database.DB
	q                      *sqlcgen.Queries
	dbtx                   database.DBTX
	profiles               ProfileStore
	subscriptionItems      SubscriptionItemsStore
	subscriptionEventSlots chan struct{}
}

func NewRepository(db *database.DB, opts ...RepositoryOption) *Repository {
	maxConcurrent := int(db.Pool().Config().MaxConns / 2)
	if maxConcurrent < 1 {
		maxConcurrent = 1
	}
	r := &Repository{
		db: db, q: sqlcgen.New(db.Pool()), dbtx: db.Pool(),
		subscriptionEventSlots: make(chan struct{}, maxConcurrent),
	}
	for _, opt := range opts {
		if opt != nil {
			opt(r)
		}
	}
	return r
}

func (r *Repository) GetByProfileID(ctx context.Context, profileID string) (*BillingState, error) {
	if r.profiles == nil {
		return nil, ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	return (accountsStore{}).getByUserID(ctx, r.dbtx, r.profiles, uid)
}

func (r *Repository) GetByStripeCustomerID(ctx context.Context, customerID string) (*BillingState, error) {
	if r.profiles == nil {
		return nil, ErrProfileStoreUnavailable
	}
	return (accountsStore{}).getByStripeCustomerID(ctx, r.dbtx, customerID)
}

func (r *Repository) SaveStripeCustomerID(ctx context.Context, profileID, customerID string) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	saved, current, found, err := (accountsStore{}).saveStripeCustomerID(ctx, r.dbtx, r.profiles, uid, customerID)
	if err != nil {
		return err
	}
	if saved {
		return nil
	}
	if !found {
		return fmt.Errorf("%w: %s", ErrBillingProfileNotFound, profileID)
	}
	if strings.TrimSpace(current) == strings.TrimSpace(customerID) {
		return nil
	}
	return ErrStripeCustomerConflict
}

// UpdateSubscription updates plan/status. Empty subscriptionID and nil periodEnd
// preserve the existing columns (COALESCE in SQL). Pass a non-nil periodEnd to
// set it; callers that need an explicit clear use a dedicated UPDATE.
func (r *Repository) UpdateSubscription(ctx context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return (accountsStore{}).updateSubscription(ctx, r.dbtx, uid, planID, status, subscriptionID, periodEnd)
}

// UpdateSubscriptionWithPriceBook persists the Stripe subscription, its
// portal-routing market and its billing cycle in one statement. Webhooks use
// this production path so no committed snapshot can pair an Access subscription
// with Standard portal, or a plan with the wrong cycle.
func (r *Repository) UpdateSubscriptionWithPriceBook(ctx context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time, priceBook, interval string) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	found, err := (accountsStore{}).updateSubscriptionWithPriceBook(ctx, r.dbtx, r.profiles, uid, planID, status, subscriptionID, periodEnd, priceBook, interval)
	if err != nil {
		return err
	}
	if !found {
		return fmt.Errorf("%w: %s", ErrBillingProfileNotFound, profileID)
	}
	return nil
}

// RevokePeriodAccess records that the charge that paid for the period ending at
// through was fully refunded. Until a sync reports a later period, another plan
// or another subscription, the profile stays past_due with the period ended.
func (r *Repository) RevokePeriodAccess(ctx context.Context, profileID string, through time.Time) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return (accountsStore{}).revokePeriodAccess(ctx, r.dbtx, uid, through)
}

func (r *Repository) ClearSubscription(ctx context.Context, profileID string) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return (accountsStore{}).clearSubscription(ctx, r.dbtx, uid)
}

// ClearPlanSubscription is ClearSubscription for one subscription: it clears
// the plan only while subscriptionID is still the profile's recorded plan
// subscription, and reports whether this call did.
func (r *Repository) ClearPlanSubscription(ctx context.Context, profileID, subscriptionID string) (bool, error) {
	if r.profiles == nil {
		return false, ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	subscriptionID = strings.TrimSpace(subscriptionID)
	if subscriptionID == "" {
		return false, nil
	}
	return (accountsStore{}).clearPlanSubscription(ctx, r.dbtx, uid, subscriptionID)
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
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return (accountsStore{}).saveSubscriptionCancellation(ctx, r.dbtx, uid, subscriptionID, atPeriodEnd, cancelAt)
}

func (r *Repository) SaveSubscriptionPriceBook(ctx context.Context, profileID, priceBook string) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	return (accountsStore{}).saveSubscriptionPriceBook(ctx, r.dbtx, uid, priceBook)
}

// ShouldApplySubscriptionEvent reports whether eventAt is strictly newer than
// the last applied subscription webhook for this profile.
func (r *Repository) ShouldApplySubscriptionEvent(ctx context.Context, profileID string, eventAt time.Time) (bool, error) {
	if r.profiles == nil {
		return false, ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return false, err
	}
	if eventAt.IsZero() {
		return true, nil
	}
	last, found, err := (accountsStore{}).stripeSubscriptionEventAt(ctx, r.dbtx, r.profiles, uid)
	if err != nil {
		return false, err
	}
	if !found || !last.Valid {
		return true, nil
	}
	return eventAt.UTC().After(last.Time.UTC()), nil
}

// MarkSubscriptionEventApplied records the Stripe event time for freshness checks.
func (r *Repository) MarkSubscriptionEventApplied(ctx context.Context, profileID string, eventAt time.Time) error {
	if r.profiles == nil {
		return ErrProfileStoreUnavailable
	}
	uid, err := database.ParseUUID(profileID)
	if err != nil {
		return err
	}
	if eventAt.IsZero() {
		return nil
	}
	return (accountsStore{}).markSubscriptionEventApplied(ctx, r.dbtx, uid, eventAt)
}
