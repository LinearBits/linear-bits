package admin

import (
	"context"
	"encoding/json"
	"time"

	"github.com/jackc/pgx/v5"

	billingkit "github.com/LinearBits/linear-bits/internal/platform/billingkit"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type H1AdminAccessRow struct {
	ID           string
	Email        string
	DisplayName  string
	AdminRole    string
	IsAdmin      bool
	ModulesRaw   []byte
	AccountReady bool
	CreatedAt    string
}

type H1AccountTarget struct {
	Status        string
	DisplayName   string
	Email         *string
	EmailVerified bool
	IsAdmin       bool
	IsAnonymous   bool
	AdminRole     string
	HadEmail      bool
	HadUsername   bool
	ModulesRaw    []byte
	HasPassword   bool
}

type H1LatestTermsRow struct {
	Version    *string
	AcceptedAt *time.Time
	Surface    *string
}

type H1ProfileSummary struct {
	ID               string
	Email            string
	DisplayName      string
	IsAnonymous      bool
	IsTest           bool
	IsAdmin          bool
	AdminRole        string
	EmailVerified    bool
	AccountStatus    string
	PlanID           string
	SubStatus        string
	BillingInterval  string
	BillingPriceBook string
	StripeCustomerID string
	StripeSubID      string
	CurrentPeriodEnd *time.Time
	PastDueSince     *time.Time
	RegisteredAt     *time.Time
	CreatedAt        time.Time
}

type H1DashboardProfileCounts struct {
	UsersTotal   int
	UsersNew7d   int
	UsersPrev7d  int
	Admins       int
	ReportAdmins int
	Starter      int
	Pro          int
	ActivePaying int
}

// H1EntitlementPort wraps domains/commerce/entitlement.
type H1EntitlementPort interface {
	ListAdminGrants(ctx context.Context, whereSQL string, args []any, offset, limit int) ([]H1GrantRow, int, error)
	ListUserGrants(ctx context.Context, profileID, tsFormat string, limit int) ([]H1UserHistoryGrantRow, error)
	ListUserMeterLedger(ctx context.Context, profileID, tsFormat string, limit int) ([]H1UserHistoryLedgerRow, error)
	HasPurchaseForProfile(ctx context.Context, tx pgx.Tx, profileID string) (bool, error)
	HitLimitProfileIDs(ctx context.Context, candidateIDs []string, meterKey, reason string) ([]string, error)
	QueryRunQuotaStats(ctx context.Context, memberIDs []string, meterKey, reason string, dayStart, weekStart time.Time) (H1RunQuotaStats, error)
	QueryWalletPeriodStats(ctx context.Context, memberIDs []string, periodRef, meterKey string, lowThresh, critThresh int, pricedActions []string) (H1WalletPeriodStats, error)
}

type H1UserHistoryGrantRow struct {
	ID             string
	SourceKind     string
	Reason         string
	EntitlementKey string
	ContentRefType string
	ContentRefID   string
	GrantAmount    *int
	StartsAt       string
	ExpiresAt      *string
	RevokedAt      *string
	State          string
}

type H1UserHistoryLedgerRow struct {
	ID        int64
	MeterKey  string
	Delta     int
	Reason    string
	RefID     string
	PeriodRef string
	CreatedAt string
}

type H1GrantRow struct {
	ID                  string
	ProfileID           string
	SourceKind          string
	Reason              string
	EntitlementKey      string
	ContentRefType      string
	ContentRefID        string
	GrantAmount         int
	MeterAmount         int
	StartsAt            time.Time
	ExpiresAt           *time.Time
	RevokedAt           *time.Time
	RevocationReason    string
	RevokedByProfileID  string
	CreatedAt           time.Time
	State               string
	HasPositiveMeterRef bool
	ReversedMeterAmount int
}

type H1RunQuotaStats struct {
	RanToday  int
	RunsToday int
	HitLimit  int
	WeekIDs   []string
}

type H1WalletActionSpend struct {
	ActionKey string
	Calls     int
	Tokens    int
	Users     int
}

type H1WalletPeriodStats struct {
	Wallets     int
	Spenders    int
	Low         int
	Critical    int
	Empty       int
	SpendTotal  int
	SpendMedian int
	SpendP90    int
	SpendMax    int
	SpenderIDs  []string
	ByAction    []H1WalletActionSpend
}

// H1BillingPort wraps domains/commerce/billing.
type H1BillingPort interface {
	MatchUserIDsByBilling(ctx context.Context, planID, status string) (exclude bool, userIDs []string, err error)
	ListAdminPlanPrices(ctx context.Context) ([]H1PlanPrice, error)
	LoadProPriceCandidates(ctx context.Context, tx pgx.Tx, priceBook string, includeInactive bool) ([]billingkit.RegionalPriceCandidate, error)
	HasActiveAccessBook(ctx context.Context, tx pgx.Tx) (bool, error)
	HasStripePriceCollisionForPlanPrice(ctx context.Context, tx pgx.Tx, stripeID, planID, priceBook, interval string) (bool, error)
	HasStripePriceCollisionForOffer(ctx context.Context, tx pgx.Tx, stripeID, offerID string) (bool, error)
	PlanPriceJSONTx(ctx context.Context, tx pgx.Tx, planID, priceBook, interval string, lock bool) (json.RawMessage, error)
	UpsertPlanPriceRowTx(ctx context.Context, tx pgx.Tx, p H1PlanPrice) error
	UpdateAccessBookActiveTx(ctx context.Context, tx pgx.Tx, planID string, active bool) error
	AccessBookCompleteness(ctx context.Context, tx pgx.Tx, planID string) (rows, configured, distinctIDs int, err error)
	DeletePlanPriceRowTx(ctx context.Context, tx pgx.Tx, planID, priceBook, interval string) error
	UpsertPlanTx(ctx context.Context, tx pgx.Tx, id string, body H1PlanPatch) (before, after json.RawMessage, err error)
	UpsertOfferTx(ctx context.Context, tx pgx.Tx, id string, body entitlementkit.Offer) (before, after json.RawMessage, err error)
	UpsertEntitlementTx(ctx context.Context, tx pgx.Tx, key string, def entitlementkit.EntitlementDef, rolloverCapPeriods *int) (before, after json.RawMessage, err error)
	UpsertServiceTx(ctx context.Context, tx pgx.Tx, body entitlementkit.Service) (before, after json.RawMessage, err error)
	UpdateTokenPriceTx(ctx context.Context, tx pgx.Tx, action string, body H1TokenPricePatch) (before, after json.RawMessage, found bool, err error)
	ListTokenPriceActionKeys(ctx context.Context) ([]string, error)
	KnownPlanIDs(ctx context.Context, tx pgx.Tx, planIDs []string) ([]string, error)
	EntitlementKindsByKeys(ctx context.Context, keys []string) (map[string]string, error)
	UpsertGrantRuleTx(ctx context.Context, tx pgx.Tx, body entitlementkit.GrantRule, amount any) (int64, error)
	GrantRuleJSONTx(ctx context.Context, tx pgx.Tx, id int64, lock bool) (json.RawMessage, error)
	DeleteGrantRuleTx(ctx context.Context, tx pgx.Tx, id int64) (sourceKind, key, contentRef string, err error)
	EntitlementKindForUpdate(ctx context.Context, tx pgx.Tx, key string) (string, bool, error)
	EntitlementKind(ctx context.Context, tx pgx.Tx, key string) (string, bool, error)
	UpdateEntitlementActiveTx(ctx context.Context, tx pgx.Tx, key string, active bool) error
	UpdateEntitlementUsageMetaTx(ctx context.Context, tx pgx.Tx, key string, period *string, active *bool) error
	PlanFeatureSnapshotTx(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error)
	UsageLimitSnapshotTx(ctx context.Context, tx pgx.Tx, key string) (json.RawMessage, error)
	WritePlanOrOfferGrantCellTx(ctx context.Context, tx pgx.Tx, sourceKind, sourceID, key string, deleteCell bool, amount any) (bool, error)
	SyncPlanCatalogFeatureTx(ctx context.Context, tx pgx.Tx, planID, key string, included bool) error
	PaidPlansMissingFreeFeature(ctx context.Context, tx pgx.Tx, key string) ([]string, error)
	PaidPlansBelowFreeAllowance(ctx context.Context, tx pgx.Tx, key string, unlimitedRank int) ([]string, error)
	FreePlanRuleAmount(ctx context.Context, entitlementKey string) (int, error)
	UpsertPaywallTx(ctx context.Context, tx pgx.Tx, body entitlementkit.Paywall) (id int64, before, after json.RawMessage, err error)
	DeletePaywallTx(ctx context.Context, tx pgx.Tx, id int64) (json.RawMessage, error)
	ListContentPaywalls(ctx context.Context) ([]H1ContentPaywallRow, error)
	LockContentPaywallsTx(ctx context.Context, tx pgx.Tx, courseIDs, problemIDs []string) ([]H1ContentPaywallRow, error)
	InsertPlanPaywallNoConflictTx(ctx context.Context, tx pgx.Tx, refType, refID, entitlement string) (bool, H1ContentPaywallRow, error)
	DeletePlanPaywallIfExactTx(ctx context.Context, tx pgx.Tx, refType, refID, entitlement string) (bool, error)
	GetAdminPromoCode(ctx context.Context, q interface {
		QueryRow(context.Context, string, ...any) pgx.Row
	}, id string) (H1PromoCodeRow, bool, error)
	ListAdminPromoCodes(ctx context.Context, searchText, likePattern string, limit int) ([]H1PromoCodeRow, error)
	FindPromoIDByOperationRef(ctx context.Context, ref string) (string, bool, error)
	InsertPromoCodeTx(ctx context.Context, tx pgx.Tx, spec H1PromoCodeSpec, actorID string, opRef *string) (string, error)
	LockPromoCodeForUpdate(ctx context.Context, tx pgx.Tx, id string) (H1PromoCodeSpec, bool, error)
	UpdatePromoCodeTx(ctx context.Context, tx pgx.Tx, id string, s H1PromoCodeSpec) error
	UpdatePromoCodeArchivedTx(ctx context.Context, tx pgx.Tx, id string, archive bool) (string, bool, error)
	ListPromoRedemptions(ctx context.Context, id string, offset, limit int) ([]H1PromoRedemptionRow, int, bool, error)
	ListUserPromoRedemptions(ctx context.Context, profileID, tsFormat string, limit int) ([]H1UserHistoryPromoRow, error)
	LoadPromoOverviewStats(ctx context.Context, start, now time.Time, days int) (started, trialing, converted, canceled, expired int, series []H1PromoSeriesPoint, err error)
	ListActiveCycleMonthlyCents(ctx context.Context) (map[H1CyclePriceKey]int, error)
	InsertSubscriptionEventTx(ctx context.Context, tx pgx.Tx, profileID, status, prevStatus, planID, prevPlan, subID string) error
	ListRefundLedger(ctx context.Context, whereSQL string, args []any, tsFormat string, offset, limit int) ([]H1RefundLedgerRow, []H1RefundCurrencyTotal, int, error)
	ListSubscriptionEvents(ctx context.Context, whereSQL string, args []any, tsFormat string, offset, limit int) ([]H1SubscriptionEventRow, int, error)
	ListUserSubscriptionEvents(ctx context.Context, profileID, tsFormat string, limit int) ([]H1SubscriptionEventRow, error)
	RecentSubscriptionEventTypes(ctx context.Context) ([]string, error)
	LatestPastDueAnchorByProfiles(ctx context.Context, profileIDs []string) (map[string]time.Time, error)
	PayingDailyDeltas(ctx context.Context, nonTestNonAnonIDs []string, days int) (time.Time, map[string]int, error)
	HasStripeWebhookEventsTable(ctx context.Context) (bool, error)
	StripeWebhookDismissColumnsExist(ctx context.Context) (bool, error)
	QueryStripeWebhookMetrics(ctx context.Context, backlogMinutes int) (H1WebhookMetrics, error)
	ListStripeWebhookEvents(ctx context.Context, hasDismiss bool, status, likePattern string, offset, limit int) ([]H1StripeWebhookRow, int, map[string]int64, error)
	LockStripeWebhookForUpdate(ctx context.Context, tx pgx.Tx, eventID string) (status string, processedAt, dismissedAt *time.Time, found bool, err error)
	DismissStripeWebhookTx(ctx context.Context, tx pgx.Tx, eventID string, actorID any) (H1StripeWebhookRow, error)
	HasEverPaidSubscriptionEvent(ctx context.Context, tx pgx.Tx, profileID string) (bool, error)
	ConvertedReferralClaimProfileIDs(ctx context.Context, claimantIDs []string, claimTimes []time.Time) (map[string]bool, error)
	QueryFunnelBillingStats(ctx context.Context, signupIDs []string, signupTimes []time.Time, nonTestNonAnonIDs []string, since time.Time) (H1FunnelBillingStats, error)
	CountConvertedPaidSince(ctx context.Context, profileIDs []string, since time.Time) (int, error)
	ProEventTimesByProfiles(ctx context.Context, profileIDs []string) (map[string][]time.Time, error)
	QueryOpsTrialStats(ctx context.Context, nonTestIDs []string) (H1OpsTrialStats, error)
	QueryDailyBillingActivity(ctx context.Context, start, end time.Time, testProfileIDs []string) (H1DailyBillingActivity, error)
}

type H1PlanPrice struct {
	PlanID, PriceBook, Interval, Currency, StripePriceID string
	PriceCents, TrialDays, SortOrder                     int
	Visible, Active                                      bool
}

type H1PlanPatch struct {
	Name, Currency, Interval, Description *string
	Highlight, Visible, Active            *bool
	SortOrder                             *int
}

type H1TokenPricePatch struct {
	Cost                     *int
	Active                   *bool
	DisplayName, Description *string
}

type H1PromoCodeSpec struct {
	Code, Description string
	TrialDays         int
	PlanIDs           []string
	Intervals         []string
	NewCustomersOnly  bool
	MaxRedemptions    *int
	PerCustomerLimit  int
	StartsAt          *time.Time
	ExpiresAt         *time.Time
	Active            bool
	Campaign          *string
}

type H1UserHistoryPromoRow struct {
	Code, PlanID, Interval, Status, StartedAt string
	TrialDays                                 int
	ConvertedAt, CanceledAt                   *string
}

type H1PromoSeriesPoint struct {
	Date                                   string
	Started, Trialing, Converted, Canceled int
}

type H1RefundLedgerRow struct {
	ID, ProfileID, Currency, Reason, Note, Status, ActorEmail, StripeRefundID, StripeChargeID, CreatedAt string
	AmountCents                                                                                          int
}

type H1RefundCurrencyTotal struct {
	Currency    string
	Count       int
	AmountCents int64
}

type H1SubscriptionEventRow struct {
	ID                                                                                                                            int64
	ProfileID, Status, PreviousStatus, PlanID, PreviousPlan, StripeSubscriptionID, CancelReason, CancelNote, SaveOffer, CreatedAt string
}

type H1StripeWebhookRow struct {
	EventID, EventType, Status, Error string
	ProcessedAt, DismissedAt          *time.Time
	DismissedBy                       *string
}

type H1ContentPaywallRow struct {
	RefType     string
	RefID       string
	Entitlement string
	Offer       string
	Preview     bool
}

type H1PromoCodeRow struct {
	ID               string
	Code             string
	Description      string
	TrialDays        int
	PlanIDs          []string
	Intervals        []string
	NewCustomersOnly bool
	MaxRedemptions   *int
	PerCustomerLimit int
	StartsAt         *time.Time
	ExpiresAt        *time.Time
	Active           bool
	Campaign         *string
	CreatedAt        time.Time
	UpdatedAt        time.Time
	ArchivedAt       *time.Time
	CreatedByID      *string
	Started          int
	Trialing         int
	Converted        int
	Canceled         int
	Expired          int
	Held             int
}

type H1PromoRedemptionRow struct {
	ID                string
	ProfileID         string
	PlanID            string
	Interval          string
	TrialDays         int
	Status            string
	StartedAt         time.Time
	TrialStartedAt    *time.Time
	ConvertedAt       *time.Time
	CanceledAt        *time.Time
	CheckoutSessionID *string
}

type H1CyclePriceKey struct {
	PlanID    string
	Interval  string
	PriceBook string
}

type H1WebhookMetrics struct {
	Unprocessed int
	Backlog     int
	LagSeconds  *float64
}

type H1FunnelBillingStats struct {
	CheckoutStarted int
	Purchased       int
	PayingAtStart   int
	Canceled        int
	CancelReasons   map[string]int
}

type H1OpsTrialStats struct {
	Canceled30d     int
	TrialsSettled   int
	TrialsConverted int
}

type H1DailyBillingActivity struct {
	NewTrials         int
	TrialConversions  int
	Cancellations     int
	RefundCount       int
	RefundAmountCents int64
	NonUSDRefundCount int
}
