package entitlement

import (
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// newOwnedEngine is an engine on the owner ports internal/app gives the server's.
func newOwnedEngine(pool *pgxpool.Pool) *Engine {
	db := database.NewDB(pool)
	return NewEngine(db, WithCatalogSource(billing.NewCatalogStore(db)), WithProfileLocker(profile.NewBillingProfileStore()))
}
