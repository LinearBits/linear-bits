package entitlement

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/safe"
	"golang.org/x/sync/singleflight"
)

// pgErrUndefinedTable is SQLSTATE 42P01 — relation does not exist.
const pgErrUndefinedTable = "42P01"

const entitlementRefreshTimeout = 15 * time.Second

type catalogSnapshot struct {
	Version      string
	LoadedAt     time.Time
	Services     []Service
	Entitlements map[string]EntitlementDef
	Plans        map[string]Plan
	// PlanPriceAliases maps historical Stripe Price IDs to their plan. Aliases
	// are private webhook inputs and never appear in the public catalog.
	PlanPriceAliases map[string]string
	// PlanPriceAliasBooks preserves the market of retired prices so portal
	// sessions and webhook persistence remain isolated after a reprice.
	PlanPriceAliasBooks map[string]string
	PriceBookCountries  map[string]map[string]bool
	// PlanOrder preserves billing.plans sort_order so Catalog() never emits
	// map-iteration order (month rows must stay first for FE first-match helpers).
	PlanOrder  []string
	Offers     map[string]Offer
	GrantRules []GrantRule
	Paywalls   map[string]Paywall
	// TokenPrices holds active billing.token_prices rows keyed by action_key.
	// An absent key means the action is not purchasable with tokens, which is
	// how an operator disables a token surface.
	TokenPrices map[string]TokenPrice

	// minPlan memoizes MinPlanFor's rule scan; a snapshot is immutable once built.
	minPlan sync.Map // entitlement key -> plan id ("" when no plan rule grants it)
	// paywallRefTypes memoizes which ref types any paywall row targets, so hot
	// per-item checks can skip a whole kind of wall the catalog does not use.
	paywallRefTypesOnce sync.Once
	paywallRefTypes     map[string]bool
}

// Registry caches billing.* catalog rows with a TTL.
type Registry struct {
	db    *database.DB
	ttl   time.Duration
	mu    sync.RWMutex
	cache *catalogSnapshot
	// loader reads a fresh snapshot; nil means "read from the database". Tests
	// override it to exercise the refresh-failure path.
	loader func(context.Context) (*catalogSnapshot, error)
	// onInvalidate clears Engine resolve caches when plan/offer rules change.
	onInvalidate func()
	loads        singleflight.Group
	refreshMu    sync.Mutex
	refreshing   bool
	// generation counts Invalidate calls (guarded by mu). A load that began
	// before an invalidation must neither repopulate the cache nor be joined
	// by a caller that observed the invalidation.
	generation uint64
}

func (r *Registry) readSnapshot(ctx context.Context) (*catalogSnapshot, error) {
	if r.loader != nil {
		return r.loader(ctx)
	}
	return r.loadFromDB(ctx, false)
}

func NewRegistry(db *database.DB) *Registry {
	return &Registry{db: db, ttl: 2 * time.Minute}
}

// NewMemoryEngine builds an Engine backed by an in-memory catalog snapshot
// (no database). Intended for unit tests of paywall gating and resolve paths.
func NewMemoryEngine(paywalls []Paywall, rules []GrantRule, ents map[string]EntitlementDef) *Engine {
	pwMap := make(map[string]Paywall, len(paywalls))
	for _, p := range paywalls {
		pwMap[entitlementkit.ContentKey(p.RefType, p.RefID)] = p
	}
	if ents == nil {
		ents = map[string]EntitlementDef{}
	}
	reg := &Registry{ttl: time.Hour}
	reg.cache = &catalogSnapshot{
		LoadedAt:            time.Now().UTC(),
		Paywalls:            pwMap,
		GrantRules:          rules,
		Entitlements:        ents,
		Plans:               map[string]Plan{planFree: {}, planStarter: {}, planPro: {}},
		PlanPriceAliases:    map[string]string{},
		PlanPriceAliasBooks: map[string]string{},
		PriceBookCountries:  map[string]map[string]bool{},
		PlanOrder:           []string{planFree, planStarter, planPro},
		Offers:              map[string]Offer{},
		TokenPrices:         map[string]TokenPrice{},
	}
	e := &Engine{Registry: reg, resolveCache: map[string]resolveCacheEntry{}}
	reg.onInvalidate = func() { e.InvalidateResolveCache("") }
	return e
}

// NewMemoryEngineWithTokenPrices builds an in-memory catalog whose token
// actions are priced, for tests outside this package that exercise spend
// surfaces. Without prices every spend is a 404, which is the correct default
// but makes the priced path unreachable.
func NewMemoryEngineWithTokenPrices(
	rules []GrantRule, ents map[string]EntitlementDef, prices []TokenPrice,
) *Engine {
	return NewMemoryEngineWithPaywallsAndTokenPrices(nil, rules, ents, prices)
}

// NewMemoryEngineWithPaywallsAndTokenPrices is the in-memory catalog for tests
// that need both halves of the shipped economy at once: content walls and a
// priced token meter. A wall alone leaves the meter off, which reads every
// problem as free to a signed-in account; prices alone leave nothing to gate.
func NewMemoryEngineWithPaywallsAndTokenPrices(
	paywalls []Paywall, rules []GrantRule, ents map[string]EntitlementDef, prices []TokenPrice,
) *Engine {
	e := NewMemoryEngine(paywalls, rules, ents)
	e.Registry.mu.Lock()
	for _, tp := range prices {
		e.Registry.cache.TokenPrices[tp.ActionKey] = tp
	}
	e.Registry.mu.Unlock()
	return e
}

// NewMemoryEngineWithPlans builds the focused in-memory catalog used by
// billing contract tests that need exact price-book rows.
func NewMemoryEngineWithPlans(plans []Plan) *Engine {
	return NewMemoryEngineWithPlanAliases(plans, nil, nil)
}

// NewMemoryEngineWithPlanAliases builds a focused in-memory catalog with
// historical Stripe Price mappings for webhook and portal contract tests.
func NewMemoryEngineWithPlanAliases(plans []Plan, aliases, aliasBooks map[string]string) *Engine {
	e := NewMemoryEngine(nil, nil, nil)
	e.Registry.mu.Lock()
	e.Registry.cache.Plans = map[string]Plan{}
	e.Registry.cache.PlanOrder = make([]string, 0, len(plans))
	for _, plan := range plans {
		e.Registry.cache.Plans[plan.ID] = plan
		e.Registry.cache.PlanOrder = append(e.Registry.cache.PlanOrder, plan.ID)
	}
	for priceID, planID := range aliases {
		e.Registry.cache.PlanPriceAliases[priceID] = planID
	}
	for priceID, priceBook := range aliasBooks {
		e.Registry.cache.PlanPriceAliasBooks[priceID] = priceBook
	}
	e.Registry.mu.Unlock()
	return e
}

// Snapshot is the current catalog. After Invalidate (every admin catalog
// save) the cache is empty, and it used to stay empty until the background
// refresh: policy checks such as CodeExecutionPolicyState read that as "catalog
// unknown" and answered 503 to every run for up to a TTL after a save. An empty
// cache is now reloaded here, through the same singleflight as Load.
func (r *Registry) Snapshot(ctx context.Context) (*catalogSnapshot, error) {
	if r == nil {
		return nil, nil
	}
	r.mu.RLock()
	snap := r.cache
	r.mu.RUnlock()
	if snap != nil || (r.db == nil && r.loader == nil) {
		return snap, nil
	}
	if ctx == nil {
		ctx = context.Background()
	}
	return r.Load(ctx)
}

func (r *Registry) Version(ctx context.Context) string {
	snap, _ := r.Snapshot(ctx)
	if snap == nil {
		return ""
	}
	return snap.Version
}

func (r *Registry) Invalidate() {
	if r == nil {
		return
	}
	r.mu.Lock()
	r.cache = nil
	r.generation++
	r.mu.Unlock()
	// Plan/offer rule edits change every Resolve result.
	if r.onInvalidate != nil {
		r.onInvalidate()
	}
}

func (r *Registry) StartRefresh(ctx context.Context) {
	if r == nil || (r.db == nil && r.loader == nil) {
		return
	}
	if _, err := r.Load(ctx); err != nil {
		slog.Warn("entitlement: load catalog failed", "error", err)
	}
	safe.Go(ctx, "entitlement.registry.refresh", func(ctx context.Context) {
		for {
			if err := safe.SleepContext(ctx, jitteredRefreshDelay(r.ttl)); err != nil {
				return
			}
			if _, err := r.Load(ctx); err != nil {
				slog.Warn("entitlement: refresh catalog failed", "error", err)
			}
		}
	})
}

var errCatalogGenerationChanged = errors.New("catalog changed during refresh")

func (r *Registry) Load(ctx context.Context) (*catalogSnapshot, error) {
	for {
		snap, err := r.load(ctx)
		if err != errCatalogGenerationChanged {
			return snap, err
		}
		if err := ctx.Err(); err != nil {
			return nil, err
		}
	}
}

func (r *Registry) load(ctx context.Context) (*catalogSnapshot, error) {
	if r == nil {
		return nil, fmt.Errorf("registry unavailable")
	}
	r.mu.RLock()
	stale := r.cache
	if stale != nil && time.Now().Before(stale.LoadedAt.Add(r.ttl)) {
		r.mu.RUnlock()
		return stale, nil
	}
	r.mu.RUnlock()

	if r.db == nil && r.loader == nil {
		if stale != nil {
			return stale, nil
		}
		return nil, fmt.Errorf("database unavailable")
	}

	// Register/join the singleflight while refreshMu is held. That closes the
	// scheduling gap where a cold follower could observe "loading", be paused,
	// and register only after the first flight had already completed.
	r.refreshMu.Lock()
	r.mu.RLock()
	current := r.cache
	generation := r.generation
	fresh := current != nil && time.Now().Before(current.LoadedAt.Add(r.ttl))
	r.mu.RUnlock()
	if fresh {
		r.refreshMu.Unlock()
		return current, nil
	}
	stale = current
	if r.refreshing && stale != nil {
		r.refreshMu.Unlock()
		return stale, nil
	}
	r.refreshing = true
	loaded := r.startCatalogLoad(ctx)
	r.refreshMu.Unlock()

	var result singleflight.Result
	select {
	case <-ctx.Done():
		result.Err = ctx.Err()
	case result = <-loaded:
	}
	r.mu.RLock()
	superseded := r.generation != generation
	r.mu.RUnlock()
	if superseded {
		return nil, errCatalogGenerationChanged
	}
	if result.Err != nil {
		// Serve the last good catalog rather than nothing: an empty catalog reads
		// as "no entitlements" downstream, so a transient DB blip would paywall
		// users who have already paid.
		if stale == nil {
			r.mu.RLock()
			stale = r.cache
			r.mu.RUnlock()
		}
		if stale != nil {
			slog.Warn("entitlement: catalog refresh failed, serving stale snapshot",
				"error", result.Err, "loaded_at", stale.LoadedAt)
			return stale, nil
		}
		return nil, result.Err
	}
	return result.Val.(*catalogSnapshot), nil
}

func (r *Registry) startCatalogLoad(ctx context.Context) <-chan singleflight.Result {
	r.mu.RLock()
	generation := r.generation
	r.mu.RUnlock()
	return r.loads.DoChan("catalog:"+strconv.FormatUint(generation, 10), func() (any, error) {
		defer func() {
			r.refreshMu.Lock()
			r.refreshing = false
			r.refreshMu.Unlock()
		}()
		loadCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), entitlementRefreshTimeout)
		defer cancel()
		snap, err := r.readSnapshot(loadCtx)
		if err != nil {
			return nil, err
		}
		r.mu.Lock()
		if r.generation == generation {
			r.cache = snap
		}
		r.mu.Unlock()
		return snap, nil
	})
}

func jitteredRefreshDelay(base time.Duration) time.Duration {
	if base <= 0 {
		return time.Millisecond
	}
	spread := base / 10
	if spread <= 0 {
		return base
	}
	return base + time.Duration(rand.Int64N(int64(spread)+1))
}

func (r *Registry) Catalog(ctx context.Context) (*Catalog, error) {
	snap, err := r.Load(ctx)
	if err != nil {
		return nil, err
	}
	return catalogFromSnapshot(snap), nil
}

// CatalogAll reads a fresh catalog that also carries deactivated rows. Used only
// by the admin console so a row an operator flips to inactive stays visible and
// recoverable. The read is uncached — the shared snapshot that every public
// caller sees keeps holding active rows only.
func (r *Registry) CatalogAll(ctx context.Context) (*Catalog, error) {
	if r == nil {
		return nil, fmt.Errorf("registry unavailable")
	}
	if r.db == nil {
		// Memory/test registry: no second source to read, serve the cached one.
		return r.Catalog(ctx)
	}
	snap, err := r.loadFromDB(ctx, true)
	if err != nil {
		return nil, err
	}
	return catalogFromSnapshot(snap), nil
}

// CatalogAllWithRules is CatalogAll plus the grant rules read in the same
// uncached load, so an admin matrix pairs each row with rules from one read
// instead of mixing a fresh catalog with a TTL-cached rule set.
func (r *Registry) CatalogAllWithRules(ctx context.Context) (*Catalog, []GrantRule, error) {
	cat, rules, _, err := r.CatalogAllWithRulesAndPaywalls(ctx)
	return cat, rules, err
}

// CatalogAllWithRulesAndPaywalls is CatalogAll plus the grant rules and
// paywalls read in the same uncached load.
func (r *Registry) CatalogAllWithRulesAndPaywalls(ctx context.Context) (*Catalog, []GrantRule, []Paywall, error) {
	if r == nil {
		return nil, nil, nil, fmt.Errorf("registry unavailable")
	}
	var snap *catalogSnapshot
	var err error
	if r.db == nil {
		snap, err = r.Load(ctx)
	} else {
		snap, err = r.loadFromDB(ctx, true)
	}
	if err != nil {
		return nil, nil, nil, err
	}
	paywalls := make([]Paywall, 0, len(snap.Paywalls))
	for _, p := range snap.Paywalls {
		paywalls = append(paywalls, p)
	}
	sort.Slice(paywalls, func(i, j int) bool { return paywalls[i].ID < paywalls[j].ID })
	return catalogFromSnapshot(snap), append([]GrantRule(nil), snap.GrantRules...), paywalls, nil
}

func catalogFromSnapshot(snap *catalogSnapshot) *Catalog {
	out := &Catalog{
		Services:     append([]Service(nil), snap.Services...),
		Entitlements: make([]EntitlementDef, 0, len(snap.Entitlements)),
		Plans:        make([]Plan, 0, len(snap.PlanOrder)),
		Offers:       make([]Offer, 0, len(snap.Offers)),
	}
	for _, e := range snap.Entitlements {
		out.Entitlements = append(out.Entitlements, e)
	}
	for _, id := range snap.PlanOrder {
		p, ok := snap.Plans[id]
		if !ok {
			continue
		}
		plan := p
		if plan.ID == "" {
			plan.ID = id
		}
		plan.Features = planFlagFeatures(snap, id)
		plan.Allowances = planMeterAllowances(snap, id)
		out.Plans = append(out.Plans, plan)
	}
	for _, o := range snap.Offers {
		out.Offers = append(out.Offers, o)
	}
	// Both come from maps; without a sort the admin's sort_order is lost and
	// every load returns a different order.
	sort.Slice(out.Entitlements, func(i, j int) bool { return out.Entitlements[i].Key < out.Entitlements[j].Key })
	sort.Slice(out.Offers, func(i, j int) bool {
		if out.Offers[i].SortOrder != out.Offers[j].SortOrder {
			return out.Offers[i].SortOrder < out.Offers[j].SortOrder
		}
		return out.Offers[i].ID < out.Offers[j].ID
	})
	return out
}

// planFlagFeatures returns flag entitlement keys granted by a plan (for FE catalogs).
func planFlagFeatures(snap *catalogSnapshot, planID string) []string {
	if snap == nil {
		return nil
	}
	out := make([]string, 0)
	seen := map[string]bool{}
	for _, rule := range snap.GrantRules {
		if rule.SourceKind != RuleSourcePlan || rule.SourceID != planID {
			continue
		}
		if rule.EntitlementKey == "" || rule.ContentRefType != "" {
			continue
		}
		ent, ok := snap.Entitlements[rule.EntitlementKey]
		if !ok || ent.Kind != "flag" || !ent.Active || seen[rule.EntitlementKey] {
			continue
		}
		seen[rule.EntitlementKey] = true
		out = append(out, rule.EntitlementKey)
	}
	return out
}

// planMeterAllowances returns the active meters a plan grants with their
// amount and period (for FE pricing and upsell copy).
func planMeterAllowances(snap *catalogSnapshot, planID string) map[string]PlanAllowance {
	if snap == nil {
		return nil
	}
	out := map[string]PlanAllowance{}
	for _, rule := range snap.GrantRules {
		if rule.SourceKind != RuleSourcePlan || rule.SourceID != planID {
			continue
		}
		if rule.EntitlementKey == "" || rule.ContentRefType != "" || rule.ContentRefID != "" {
			continue
		}
		ent, ok := snap.Entitlements[rule.EntitlementKey]
		if !ok || ent.Kind != "meter" || !ent.Active {
			continue
		}
		limit := entitlementkit.Unlimited
		if rule.Amount != nil && *rule.Amount != entitlementkit.Unlimited {
			limit = *rule.Amount
		}
		out[rule.EntitlementKey] = PlanAllowance{Limit: limit, Period: ent.ResetPeriod}
	}
	return out
}

func (r *Registry) Entitlement(ctx context.Context, key string) (EntitlementDef, bool) {
	snap, err := r.Load(ctx)
	if err != nil {
		return EntitlementDef{}, false
	}
	e, ok := snap.Entitlements[key]
	return e, ok
}

func (r *Registry) Offer(ctx context.Context, id string) (Offer, bool) {
	snap, err := r.Load(ctx)
	if err != nil {
		return Offer{}, false
	}
	o, ok := snap.Offers[id]
	return o, ok
}

func (r *Registry) Plan(ctx context.Context, id string) (Plan, bool) {
	snap, err := r.Load(ctx)
	if err != nil {
		return Plan{}, false
	}
	p, ok := snap.Plans[id]
	return p, ok
}

// PlanIDForStripePrice resolves a historical Stripe Price ID retained after a
// reprice. Checkout never uses this map; it exists only for webhook and
// subscription reverse lookup.
func (r *Registry) PlanIDForStripePrice(ctx context.Context, priceID string) (string, bool) {
	priceID = strings.TrimSpace(priceID)
	if priceID == "" {
		return "", false
	}
	snap, err := r.Load(ctx)
	if err != nil {
		return "", false
	}
	planID, ok := snap.PlanPriceAliases[priceID]
	return planID, ok
}

// PriceBookForStripePrice resolves the market for a retired Stripe Price ID.
func (r *Registry) PriceBookForStripePrice(ctx context.Context, priceID string) (string, bool) {
	priceID = strings.TrimSpace(priceID)
	if priceID == "" {
		return "", false
	}
	snap, err := r.Load(ctx)
	if err != nil {
		return "", false
	}
	priceBook, ok := snap.PlanPriceAliasBooks[priceID]
	return priceBook, ok
}

// CountryEligibleForPriceBook checks the reviewed, versioned country snapshot.
func (r *Registry) CountryEligibleForPriceBook(ctx context.Context, priceBook, countryCode string) bool {
	snap, err := r.Load(ctx)
	if err != nil {
		return false
	}
	countries := snap.PriceBookCountries[strings.ToLower(strings.TrimSpace(priceBook))]
	return countries != nil && countries[strings.ToUpper(strings.TrimSpace(countryCode))]
}

func (r *Registry) PaywallFor(ctx context.Context, refType, refID string) (Paywall, bool) {
	snap, err := r.Load(ctx)
	if err != nil {
		return Paywall{}, false
	}
	p, ok := snap.Paywalls[entitlementkit.ContentKey(refType, refID)]
	return p, ok
}

// HasPaywallRefType reports whether any paywall row targets refType
// ("course", "item", …). An unreadable registry answers true, so a caller that
// skips work on false never skips a wall it could not see.
func (r *Registry) HasPaywallRefType(ctx context.Context, refType string) bool {
	snap, err := r.Load(ctx)
	if err != nil || snap == nil {
		return true
	}
	snap.paywallRefTypesOnce.Do(func() {
		snap.paywallRefTypes = map[string]bool{}
		for _, pw := range snap.Paywalls {
			snap.paywallRefTypes[pw.RefType] = true
		}
	})
	return snap.paywallRefTypes[refType]
}

func (r *Registry) RulesFor(ctx context.Context, sourceKind, sourceID string) []GrantRule {
	snap, err := r.Load(ctx)
	if err != nil {
		return nil
	}
	out := make([]GrantRule, 0)
	for _, rule := range snap.GrantRules {
		if rule.SourceKind == sourceKind && rule.SourceID == sourceID {
			out = append(out, rule)
		}
	}
	return out
}
