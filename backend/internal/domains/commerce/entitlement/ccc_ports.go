package entitlement

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

var (
	// ErrCatalogSourceUnavailable is returned when a DB-backed engine or registry
	// is invoked without its billing CatalogSource port configured.
	ErrCatalogSourceUnavailable = errors.New("entitlement: catalog source is not configured")
	// ErrProfileLockerUnavailable is returned when an admin grant write is
	// invoked without its identity/profile ProfileLocker port configured.
	ErrProfileLockerUnavailable = errors.New("entitlement: profile locker is not configured")
)

// CatalogSource is the single-owner commerce/billing port entitlement uses to
// read billing.* catalog tables without referencing them directly.
type CatalogSource interface {
	LoadCatalog(ctx context.Context, includeInactive bool) (*entitlementkit.CatalogSnapshot, error)
	LoadTokenPricesAll(ctx context.Context) ([]TokenPrice, error)
	EntitlementKind(ctx context.Context, q database.DBTX, key string) (string, bool, error)
	EntitlementKinds(ctx context.Context, q database.DBTX, keys []string) (map[string]string, error)
	OfferKind(ctx context.Context, q database.DBTX, offerID string) (string, bool, error)
	AllTokenPriceActionKeys(ctx context.Context, q database.DBTX) ([]string, error)
}

// ProfileLocker locks an identity.users row FOR UPDATE inside the caller's tx.
type ProfileLocker interface {
	LockProfileForUpdate(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error)
}

// EngineOption configures optional cross-domain ports on Engine.
type EngineOption func(*Engine)

// WithCatalogSource wires commerce/billing's CatalogSource port into Engine.
func WithCatalogSource(src CatalogSource) EngineOption {
	return func(e *Engine) {
		e.catalogSource = src
		if e.Registry != nil {
			e.Registry.attachCatalogSource(src)
		}
	}
}

// WithProfileLocker wires identity/profile's ProfileLocker port into Engine.
func WithProfileLocker(locker ProfileLocker) EngineOption {
	return func(e *Engine) {
		e.profileLocker = locker
	}
}

// HasPurchaseHistory reports whether uid has any row in billing.purchases.
func HasPurchaseHistory(ctx context.Context, q database.DBTX, uid pgtype.UUID) (bool, error) {
	var paid bool
	err := q.QueryRow(ctx, `select exists (select 1 from billing.purchases where profile_id = $1::uuid)`, uid).Scan(&paid)
	return paid, err
}

// ListBillableAddonSubscriptionIDs returns distinct Stripe subscriptions that
// still carry a non-terminal recurring add-on for uid.
func ListBillableAddonSubscriptionIDs(ctx context.Context, q database.DBTX, uid pgtype.UUID) ([]string, error) {
	rows, err := q.Query(ctx, `
select distinct stripe_subscription_id
from billing.subscription_items
where profile_id = $1::uuid
  and coalesce(stripe_subscription_id, '') <> ''
  and status not in ('canceled', 'incomplete_expired')
order by stripe_subscription_id`, uid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]string, 0, 2)
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		out = append(out, id)
	}
	return out, rows.Err()
}
