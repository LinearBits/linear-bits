package billing

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
)

// ErrProfileStoreUnavailable is returned when a billing store is invoked
// without its identity/profile ProfileStore port configured.
var ErrProfileStoreUnavailable = errors.New("billing: profile store is not configured")

// ProfileStore is the single-owner identity/profile port commerce/billing uses
// for all public.profiles reads and writes. Every method accepts database.DBTX
// so transactional updates keep full atomicity inside a single pgx.Tx.
type ProfileStore interface {
	GetBillingStateByProfileID(ctx context.Context, q database.DBTX, uid pgtype.UUID) (*billingkit.BillingState, error)
	GetBillingStateByStripeCustomerID(ctx context.Context, q database.DBTX, customerID string) (*billingkit.BillingState, error)
	SaveStripeCustomerID(ctx context.Context, q database.DBTX, uid pgtype.UUID, customerID string) (saved bool, current string, found bool, err error)
	UpdateSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID, planID, status, subscriptionID string, periodEnd *time.Time) error
	UpdateSubscriptionWithPriceBook(ctx context.Context, q database.DBTX, uid pgtype.UUID, planID, status, subscriptionID string, periodEnd *time.Time, priceBook, interval string) (bool, error)
	RevokePeriodAccess(ctx context.Context, q database.DBTX, uid pgtype.UUID, through time.Time) error
	ClearSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID) error
	ClearPlanSubscription(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string) (bool, error)
	SaveSubscriptionCancellation(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string, atPeriodEnd bool, cancelAt *time.Time) error
	SaveSubscriptionPriceBook(ctx context.Context, q database.DBTX, uid pgtype.UUID, priceBook string) error
	StripeSubscriptionEventAt(ctx context.Context, q database.DBTX, uid pgtype.UUID) (pgtype.Timestamptz, bool, error)
	MarkSubscriptionEventApplied(ctx context.Context, q database.DBTX, uid pgtype.UUID, eventAt time.Time) error
	LockSubscriptionEvent(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string) (last, mark pgtype.Timestamptz, found bool, err error)
	AdvanceSubscriptionEventMarks(ctx context.Context, q database.DBTX, uid pgtype.UUID, subscriptionID string, eventAt time.Time) error
	ListStaleSubscriptions(ctx context.Context, q database.DBTX, quietSince time.Time, limit int) ([]billingkit.StaleSubscription, error)
	DeferSubscriptionReconcile(ctx context.Context, q database.DBTX, uid pgtype.UUID, base, maxDelay time.Duration) error
	ClearSubscriptionReconcileRetry(ctx context.Context, q database.DBTX, uid pgtype.UUID) error
	BillingSubscriptionSnapshot(ctx context.Context, q database.DBTX, uid pgtype.UUID) (subID, status string, found bool, err error)
	BillingInterval(ctx context.Context, q database.DBTX, uid pgtype.UUID) (string, error)
	ProfileExists(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error)
	ProfileContactsByIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]billingkit.ProfileContact, error)
	ActiveProfileIDs(ctx context.Context, q database.DBTX, ids []string) (map[string]bool, error)
	FindVerifiedProfileByEmail(ctx context.Context, q database.DBTX, ids []string, lowerEmail string) (string, bool, error)
}

// RepositoryOption configures optional Repository dependencies.
type RepositoryOption func(*Repository)

// WithProfileStore injects the identity/profile port for public.profiles access.
func WithProfileStore(store ProfileStore) RepositoryOption {
	return func(r *Repository) { r.profiles = store }
}

// CompanyStoreOption configures optional CompanyStore dependencies.
type CompanyStoreOption func(*CompanyStore)

// WithCompanyProfileStore injects the identity/profile port for company roster queries.
func WithCompanyProfileStore(store ProfileStore) CompanyStoreOption {
	return func(s *CompanyStore) { s.profiles = store }
}

// PromoCodeStoreOption configures optional PromoCodeStore dependencies.
type PromoCodeStoreOption func(*PromoCodeStore)

// WithPromoProfileStore injects the identity/profile port for promo eligibility queries.
func WithPromoProfileStore(store ProfileStore) PromoCodeStoreOption {
	return func(s *PromoCodeStore) { s.profiles = store }
}

// PurchaseHistoryFunc reports whether uid has any billing.purchases row.
type PurchaseHistoryFunc func(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error)

// SubscriptionItemsStore lists active recurring add-on Stripe subscriptions
// owned by commerce/entitlement.
type SubscriptionItemsStore interface {
	ListBillableAddonSubscriptionIDs(ctx context.Context, q database.DBTX, uid pgtype.UUID) ([]string, error)
}

// WithSubscriptionItemsStore wires commerce/entitlement's subscription item lookup.
func WithSubscriptionItemsStore(store SubscriptionItemsStore) RepositoryOption {
	return func(r *Repository) { r.subscriptionItems = store }
}

// WithPromoPurchaseHistory wires commerce/entitlement's purchase history lookup.
func WithPromoPurchaseHistory(fn PurchaseHistoryFunc) PromoCodeStoreOption {
	return func(s *PromoCodeStore) { s.purchases = fn }
}

// EraseUnclaimedCompanyInvitationsByEmail deletes open company invitations
// matching verifiedEmail inside the account-erasure transaction before
// public.profiles clears the account's email address.
func EraseUnclaimedCompanyInvitationsByEmail(ctx context.Context, db interface {
	Exec(ctx context.Context, sql string, args ...any) (pgconn.CommandTag, error)
}, verifiedEmail string) error {
	email := strings.ToLower(strings.TrimSpace(verifiedEmail))
	if email == "" {
		return nil
	}
	_, err := db.Exec(ctx, `
delete from billing.company_invitations
 where accepted_at is null and lower(email) = $1`, email)
	return err
}
