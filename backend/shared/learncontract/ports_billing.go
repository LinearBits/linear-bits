package learncontract

import (
	"context"
	"time"
)

// BillingEntitlementPort exposes Core Platform billing/entitlement operations
// needed by an isolated Linear Learn service without direct billing.* SQL access.
type BillingEntitlementPort interface {
	LoadCatalog(ctx context.Context, includeInactive bool) (*EntitlementCatalogSnapshot, error)
	LoadTokenPricesAll(ctx context.Context) ([]EntitlementTokenPriceDTO, error)
	AllTokenPriceActionKeys(ctx context.Context) ([]string, error)
	ResolveEntitlement(ctx context.Context, opts EntitlementResolveOptions) (*EntitlementResolved, error)
	HasOfferAccess(ctx context.Context, profileID, offerID string) (bool, error)
	AllowanceFor(ctx context.Context, opts EntitlementResolveOptions, meterKey string, now time.Time) (EntitlementAllowanceDTO, bool, error)
	AllowanceOffered(ctx context.Context, opts EntitlementResolveOptions, meterKey string) (bool, error)
	SpendAllowance(ctx context.Context, opts EntitlementResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (EntitlementAllowanceDTO, bool, bool, error)
	MeteredBalance(ctx context.Context, ownerID, key string, limit int, now time.Time) (int, error)
	MeteredSpendWithReceipt(ctx context.Context, ownerID, key string, limit int, reason, ref string, now time.Time) (EntitlementSpendReceiptDTO, error)
	MeterChargedAt(ctx context.Context, profileID, meterKey, reason, refID string) (time.Time, bool, error)
	RefundMeter(ctx context.Context, profileID, meterKey string, amount int, reason, refID string) (int, error)
	TokenStateFor(ctx context.Context, opts EntitlementResolveOptions) (TokenStateDTO, error)
	TokenWalletFor(ctx context.Context, opts EntitlementResolveOptions) (TokenWalletDTO, error)
	TokenUsageFor(ctx context.Context, profileID, periodRef string) (TokenUsageDTO, error)
	SpendForUnlock(ctx context.Context, opts EntitlementResolveOptions, actionKey, targetID string, expectedCost *int) (TokenSpendResultDTO, error)
	SpendForAction(ctx context.Context, opts EntitlementResolveOptions, actionKey, usageRef string) (TokenSpendResultDTO, error)
	HasTokenUnlock(ctx context.Context, profileID, targetKind, targetID string) (bool, time.Time, error)
	ListTokenUnlocks(ctx context.Context, profileID string) ([]TokenUnlockDTO, error)
	EnsureProblemPlanPaywall(ctx context.Context, problemID string) error
	DeleteProblemPlanPaywall(ctx context.Context, problemID string) error
	ListCanceledProProfiles(ctx context.Context, before time.Time, heldIDs []string, limit int) ([]string, error)
	ListQuotaExhaustedProfiles(ctx context.Context, now time.Time, heldIDs []string, limit int) ([]string, error)
	ListYearOfferProfileCandidates(ctx context.Context, now time.Time, held []string, limit int) ([]DripProfile, error)
	GetSiteConfigValue(ctx context.Context, key string) ([]byte, bool, error)
	IdentitySummariesByIDs(ctx context.Context, ids []string) (map[string]IdentitySummaryDTO, error)
	ProfileAnonymousStatus(ctx context.Context, id string) (exists bool, isAnonymous bool, err error)
	MLProfileRowsByIDs(ctx context.Context, ids []string) (map[string]MLProfile, error)
	MLRecentCreatedProfiles(ctx context.Context, since, asOf time.Time) (map[string]time.Time, error)
	MLDailySignupCounts(ctx context.Context, from, to time.Time) (map[string]float64, error)
}
