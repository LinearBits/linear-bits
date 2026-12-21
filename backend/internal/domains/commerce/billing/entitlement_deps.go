package billing

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// entitlementEngine is the narrow contract billing needs from the commerce
// entitlement engine. Satisfied by *entitlement.Engine in internal/app.
type entitlementEngine interface {
	Resolve(ctx context.Context, opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error)
	InvalidateResolveCache(profileID string)
	HasRegistry() bool
	Catalog(ctx context.Context) (*entitlementkit.Catalog, error)
	Entitlement(ctx context.Context, key string) (entitlementkit.EntitlementDef, bool)
	Offer(ctx context.Context, id string) (entitlementkit.Offer, bool)
	OfferGrantRules(ctx context.Context, offerID string) ([]entitlementkit.GrantRule, error)
	Plan(ctx context.Context, id string) (entitlementkit.Plan, bool)
	PlanIDForStripePrice(ctx context.Context, priceID string) (string, bool)
	PriceBookForStripePrice(ctx context.Context, priceID string) (string, bool)
	CountryEligibleForPriceBook(ctx context.Context, priceBook, countryCode string) bool
	AllowanceFor(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, now time.Time) (entitlementkit.Allowance, bool, error)
	AllowancesFor(ctx context.Context, opts entitlementkit.ResolveOptions, resolved *entitlementkit.Resolved, meterKeys []string, now time.Time) (map[string]entitlementkit.Allowance, error)
	AccountBalances(ctx context.Context, opts entitlementkit.ResolveOptions, resolved *entitlementkit.Resolved, periodKeys []string, initial map[string]int, now time.Time, alongside ...database.Read) (map[string]entitlementkit.Allowance, map[string]int, error)
	Balances(ctx context.Context, profileID string, initial map[string]int) (map[string]int, error)
	LedgerRead(ctx context.Context, profileID, meterKey string, limit int, ledger *[]entitlementkit.LedgerEntry) database.Read
	ListPurchases(ctx context.Context, profileID string, limit int) ([]entitlementkit.Purchase, error)
	RecordPurchase(ctx context.Context, p entitlementkit.Purchase) (string, error)
	FulfillOffer(ctx context.Context, profileID, offerID, stripeRef string, quantity int) error
	GetSubscriptionItem(ctx context.Context, profileID, offerID string) (*entitlementkit.SubscriptionItem, error)
	ActiveAddonsRead(ctx context.Context, profileID string, addons *[]entitlementkit.SubscriptionItem) database.Read
	ListActiveAddons(ctx context.Context, profileID string) ([]entitlementkit.SubscriptionItem, error)
	UpsertSubscriptionItem(ctx context.Context, item entitlementkit.SubscriptionItem) error
	CancelSubscriptionItem(ctx context.Context, profileID, offerID string) error
	CancelSubscriptionItemsForStripeSubExcept(ctx context.Context, profileID, stripeSubID string, keep []string) error
	RevokeGrantsByStripeRef(ctx context.Context, profileID, stripeRef string) (int64, error)
	MarkPurchasesRefunded(ctx context.Context, profileID, stripeSessionID string) (int64, error)
	ReverseMeterGrantsByRef(ctx context.Context, profileID, refID, reason string) error
	ReverseMeterGrant(ctx context.Context, profileID, meterKey, refID, reason string) error
	PeriodGrantRefs(ctx context.Context, profileID, meterKey, refPrefix string) ([]string, error)
	GrantPeriod(ctx context.Context, profileID, meterKey string, target int, periodRef string) (bool, error)
}
