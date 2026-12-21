package admin

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// entitlementEngine is the narrow contract admin needs from the commerce
// entitlement engine. Satisfied by *entitlement.Engine in internal/app.
type entitlementEngine interface {
	CreditsAdjuster
	Resolve(ctx context.Context, opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error)
	InvalidateResolveCache(profileID string)
	InvalidateCatalog()
	CatalogAllWithRules(ctx context.Context) (*entitlementkit.Catalog, []entitlementkit.GrantRule, error)
	CatalogAllWithRulesAndPaywalls(ctx context.Context) (*entitlementkit.Catalog, []entitlementkit.GrantRule, []entitlementkit.Paywall, error)
	Entitlement(ctx context.Context, key string) (entitlementkit.EntitlementDef, bool)
	TokenPricesAll(ctx context.Context) ([]entitlementkit.TokenPrice, error)
	TokenStateFor(ctx context.Context, opts entitlementkit.ResolveOptions) (entitlementkit.TokenState, error)
	ListLedger(ctx context.Context, profileID, meterKey string, limit int) ([]entitlementkit.LedgerEntry, error)
	ListTokenUnlocks(ctx context.Context, profileID string) ([]entitlementkit.TokenUnlock, error)
	AdjustLearnTokensWithAudit(
		ctx context.Context,
		profileID string,
		delta int,
		reason, refID string,
		auditFn func(context.Context, audit.Executor, int) error,
	) (balance int, sufficient bool, err error)
	AdminCreateGrantWithAudit(
		ctx context.Context,
		p entitlementkit.AdminCreateGrantParams,
		auditFn entitlementkit.AdminGrantAudit,
	) (entitlementkit.AdminGrantMutation, error)
	AdminRevokeGrant(
		ctx context.Context,
		grantID, actorProfileID, reason string,
		auditFn entitlementkit.AdminGrantAudit,
	) (entitlementkit.AdminGrantMutation, error)
	Balances(ctx context.Context, profileID string, initial map[string]int) (map[string]int, error)
	MonthlyApplyCreditsForPlanAt(ctx context.Context, planID, subscriptionStatus string, periodEnd *time.Time) int
}
