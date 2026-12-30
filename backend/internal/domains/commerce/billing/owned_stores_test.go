package billing

import (
	"context"

	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// The stores below run on the owner ports internal/app gives the server's.

type entitlementItems struct{}

func (entitlementItems) ListBillableAddonSubscriptionIDs(ctx context.Context, q database.DBTX, uid pgtype.UUID) ([]string, error) {
	return entitlement.ListBillableAddonSubscriptionIDs(ctx, q, uid)
}

func newOwnedRepository(db *database.DB) *Repository {
	return NewRepository(db, WithProfileStore(profile.NewBillingProfileStore()), WithSubscriptionItemsStore(entitlementItems{}))
}

func newOwnedPromoCodeStore(pool *pgxpool.Pool) PromoCodes {
	return NewPromoCodeStore(pool,
		WithPromoProfileStore(profile.NewBillingProfileStore()),
		WithPromoPurchaseHistory(entitlement.HasPurchaseHistory),
	)
}

func newOwnedEngine(db *database.DB) *entitlement.Engine {
	return entitlement.NewEngine(db,
		entitlement.WithCatalogSource(NewCatalogStore(db)),
		entitlement.WithProfileLocker(profile.NewBillingProfileStore()),
	)
}
