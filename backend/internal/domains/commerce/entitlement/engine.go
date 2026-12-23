package entitlement

import (
	"context"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"golang.org/x/sync/singleflight"
)

// Engine resolves entitlements and spends meters.
type Engine struct {
	db            *database.DB
	hasLedger     bool
	Registry      *Registry
	catalogSource CatalogSource
	profileLocker ProfileLocker

	resolveCacheMu sync.RWMutex
	resolveCache   map[string]resolveCacheEntry
	// Invalidations separate new readers from flights that started before a grant changed.
	resolveEpoch          uint64
	resolveSerial         uint64
	profileEpochs         map[string]uint64
	resolveLoads          singleflight.Group
	resolvePruneScheduled bool
	resolveNextPruneAt    time.Time
}

func NewEngine(db *database.DB, opts ...EngineOption) *Engine {
	e := &Engine{db: db, hasLedger: true, Registry: NewRegistry(db), resolveCache: map[string]resolveCacheEntry{}}
	for _, opt := range opts {
		if opt != nil {
			opt(e)
		}
	}
	e.Registry.onInvalidate = func() { e.InvalidateResolveCache("") }
	return e
}

func (e *Engine) StartRefresh(ctx context.Context) {
	if e == nil || e.Registry == nil {
		return
	}
	e.Registry.StartRefresh(ctx)
}

func (e *Engine) Wait() {
	if e == nil || e.Registry == nil {
		return
	}
	e.Registry.Wait()
}

func (e *Engine) HasFlag(ctx context.Context, opts entitlementkit.ResolveOptions, flag string) bool {
	res, err := e.Resolve(ctx, opts)
	if err != nil || res == nil {
		return false
	}
	return res.HasFlag(flag)
}

func (e *Engine) MeterLimit(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string) int {
	res, err := e.Resolve(ctx, opts)
	if err != nil || res == nil {
		return 0
	}
	return res.MeterLimit(meterKey)
}

func (e *Engine) MeterBalance(ctx context.Context, profileID, meterKey string, initialGrant int) (int, error) {
	return e.Balance(ctx, profileID, meterKey, initialGrant)
}

func (e *Engine) HasContent(ctx context.Context, opts entitlementkit.ResolveOptions, refType, refID string) bool {
	res, err := e.Resolve(ctx, opts)
	if err != nil || res == nil {
		return false
	}
	return res.HasContent(refType, refID)
}

// MonthlyApplyCreditsForPlan returns the resolved job_applies limit for a plan status pair.
func (e *Engine) MonthlyApplyCreditsForPlan(ctx context.Context, planID, subscriptionStatus string) int {
	return e.MonthlyApplyCreditsForPlanAt(ctx, planID, subscriptionStatus, nil)
}

// MonthlyApplyCreditsForPlanAt respects an optional comp period end.
func (e *Engine) MonthlyApplyCreditsForPlanAt(ctx context.Context, planID, subscriptionStatus string, periodEnd *time.Time) int {
	if e == nil || e.Registry == nil {
		return fallbackMonthlyAppliesAt(planID, subscriptionStatus, periodEnd)
	}
	if _, err := e.Registry.Load(ctx); err != nil {
		return fallbackMonthlyAppliesAt(planID, subscriptionStatus, periodEnd)
	}
	res := PlanOnlyResolveAt(e.Registry, planID, subscriptionStatus, periodEnd, time.Now().UTC())
	if lim, ok := res.Limits[entitlementkit.MeterJobApplies]; ok {
		if lim == entitlementkit.Unlimited {
			return 999999
		}
		return lim
	}
	return fallbackMonthlyAppliesAt(planID, subscriptionStatus, periodEnd)
}

func (e *Engine) MonthlyApplyCreditsForProfile(ctx context.Context, opts entitlementkit.ResolveOptions) int {
	if e == nil {
		return fallbackMonthlyAppliesAt(opts.PlanID, opts.SubscriptionStatus, opts.CurrentPeriodEnd)
	}
	res, err := e.Resolve(ctx, opts)
	if err != nil || res == nil {
		return fallbackMonthlyAppliesAt(opts.PlanID, opts.SubscriptionStatus, opts.CurrentPeriodEnd)
	}
	if lim, ok := res.Limits[entitlementkit.MeterJobApplies]; ok {
		if lim == entitlementkit.Unlimited {
			return 999999
		}
		return lim
	}
	return fallbackMonthlyAppliesAt(opts.PlanID, opts.SubscriptionStatus, opts.CurrentPeriodEnd)
}

func fallbackMonthlyAppliesAt(planID, subscriptionStatus string, periodEnd *time.Time) int {
	switch EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, time.Now().UTC()) {
	case planPro:
		return 200
	case planStarter, planFree:
		return 5
	default:
		return 0
	}
}
