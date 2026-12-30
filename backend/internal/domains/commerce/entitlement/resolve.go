package entitlement

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/LinearBits/linear-bits/shared/safe"
)

const (
	planFree    = planaccess.PlanFree
	planStarter = planaccess.PlanStarter
	planPro     = planaccess.PlanPro
)

// EffectivePlanID returns the plan that should gate access.
// Comp without a period end is indefinite; use EffectivePlanIDAt when a
// current_period_end is available so expired comps fall back to free.
func EffectivePlanID(planID, subscriptionStatus string) string {
	return EffectivePlanIDAt(planID, subscriptionStatus, nil, time.Now().UTC())
}

// EffectivePlanIDAt is EffectivePlanID with an optional period end; the rule
// itself lives in shared/planaccess so Jobs reads it from the same copy.
func EffectivePlanIDAt(planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) string {
	return planaccess.EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, now)
}

func (e *Engine) Resolve(ctx context.Context, opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error) {
	if e == nil || e.Registry == nil {
		return nil, fmt.Errorf("entitlement engine unavailable")
	}
	if _, err := e.Registry.Load(ctx); err != nil {
		return nil, err
	}
	if entitlementkit.Bypass(opts) {
		return e.resolveAdmin(), nil
	}
	if strings.TrimSpace(opts.ProfileID) == "" {
		return e.resolveUncached(ctx, opts)
	}
	// resolveCached checks the cache first; a second lookup here only doubled the lock and key work.
	return e.resolveCached(ctx, opts, func(loadCtx context.Context) (*entitlementkit.Resolved, error) {
		return e.resolveUncached(loadCtx, opts)
	})
}

var errResolveRetry = errors.New("entitlement resolve cache invalidated or leader canceled")

const maxResolveCacheRetries = 8

func (e *Engine) resolveCached(
	ctx context.Context,
	opts entitlementkit.ResolveOptions,
	build func(context.Context) (*entitlementkit.Resolved, error),
) (*entitlementkit.Resolved, error) {
	profileID := strings.TrimSpace(opts.ProfileID)
	if profileID == "" {
		return build(ctx)
	}
	normProfile := strings.ToLower(profileID)
	optsKey := resolveCacheKey(opts)
	bypass := entitlementkit.Bypass(opts)
	for attempt := 0; ; attempt++ {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		cached, epoch, ok := e.cachedResolveKeyed(normProfile, optsKey, bypass)
		if ok {
			return cached, nil
		}
		key := strconv.FormatUint(epoch, 10) + "|" + optsKey
		result := e.resolveLoads.DoChan(key, func() (any, error) {
			cached, current, hit := e.cachedResolveKeyed(normProfile, optsKey, bypass)
			if current != epoch {
				return nil, errResolveRetry
			}
			if hit {
				return cached, nil
			}
			resolved, err := build(ctx)
			if err != nil {
				// Stop work with its leader; live followers can start a fresh flight.
				if ctx.Err() != nil {
					return nil, errResolveRetry
				}
				return nil, err
			}
			if _, epochMismatch := e.storeResolveKeyed(normProfile, optsKey, opts, resolved, epoch, bypass); epochMismatch {
				return nil, errResolveRetry
			}
			return resolved, nil
		})
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case received := <-result:
			if errors.Is(received.Err, errResolveRetry) {
				if attempt < maxResolveCacheRetries {
					continue
				}
				resolved, err := build(ctx)
				if err != nil {
					return nil, err
				}
				return cloneResolved(resolved), nil
			}
			if received.Err != nil {
				return nil, received.Err
			}
			return cloneResolved(received.Val.(*entitlementkit.Resolved)), nil
		}
	}
}

func (e *Engine) resolveUncached(ctx context.Context, opts entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error) {
	effective := EffectivePlanIDAt(opts.PlanID, opts.SubscriptionStatus, opts.CurrentPeriodEnd, time.Now().UTC())
	out := &entitlementkit.Resolved{
		EffectivePlan: effective,
		Flags:         map[string]bool{},
		Limits:        map[string]int{},
		Content:       map[string]bool{},
	}
	snap, err := e.Registry.Snapshot(ctx)
	if err != nil {
		return nil, err
	}
	applySnapshotRules(snap, out, RuleSourcePlan, effective, 1)
	var (
		addons []SubscriptionItem
		grants []Grant
	)
	g, _ := safe.NewErrGroup(ctx)
	g.Go("entitlement.addons", func(gCtx context.Context) error {
		var err error
		addons, err = e.listActiveAddons(gCtx, opts.ProfileID)
		return err
	})
	g.Go("entitlement.grants", func(gCtx context.Context) error {
		var err error
		grants, err = e.listActiveGrants(gCtx, opts.ProfileID)
		return err
	})
	if err := g.Wait(); err != nil {
		return nil, err
	}
	for _, item := range addons {
		noteResolvedExpiry(out, item.CurrentPeriodEnd)
		applySnapshotRules(snap, out, RuleSourceOffer, item.OfferID, max(1, item.Quantity))
	}
	for _, g := range grants {
		noteResolvedExpiry(out, g.ExpiresAt)
		applyGrantWithSnapshot(snap, out, g)
	}
	return out, nil
}

func noteResolvedExpiry(out *entitlementkit.Resolved, candidate *time.Time) {
	if out == nil || candidate == nil {
		return
	}
	t := candidate.UTC()
	if out.EarliestExpiry == nil || t.Before(*out.EarliestExpiry) {
		out.EarliestExpiry = &t
	}
}

func (e *Engine) resolveAdmin() *entitlementkit.Resolved {
	out := &entitlementkit.Resolved{
		EffectivePlan: planPro,
		Flags:         map[string]bool{},
		Limits:        map[string]int{},
		Content:       map[string]bool{},
	}
	// AllFlags, never a local copy: the literal that used to live here fell two
	// keys behind billing.Feature*, so admins lost printable_packs and
	// timed_assessments while every Pro subscriber kept them.
	for _, key := range entitlementkit.AllFlags {
		out.Flags[key] = true
	}
	// AllMeters, never a local copy — the same drift that cost admins two flags
	// would otherwise cost them a meter allowance.
	for _, meter := range entitlementkit.AllMeters {
		out.Limits[meter] = entitlementkit.Unlimited
	}
	return out
}

func applyRules(ctx context.Context, reg *Registry, out *entitlementkit.Resolved, sourceKind, sourceID string) {
	if reg == nil || out == nil {
		return
	}
	// The request context, not Background: when an Invalidate empties the
	// cache between Load and here, Snapshot reloads, and that reload must die
	// with the request that asked for it.
	snap, _ := reg.Snapshot(ctx)
	applySnapshotRules(snap, out, sourceKind, sourceID, 1)
}

func applySnapshotRules(snap *catalogSnapshot, out *entitlementkit.Resolved, sourceKind, sourceID string, quantity int) {
	if snap == nil {
		return
	}
	if out.Flags == nil {
		out.Flags = map[string]bool{}
	}
	if out.Limits == nil {
		out.Limits = map[string]int{}
	}
	if out.Content == nil {
		out.Content = map[string]bool{}
	}
	for _, rule := range snap.GrantRules {
		if rule.SourceKind != sourceKind || rule.SourceID != sourceID {
			continue
		}
		if rule.ContentRefType != "" || rule.ContentRefID != "" {
			k := entitlementkit.ContentKey(rule.ContentRefType, rule.ContentRefID)
			out.Content[k] = true
			continue
		}
		if rule.EntitlementKey == "" {
			continue
		}
		def, ok := snap.Entitlements[rule.EntitlementKey]
		if !ok {
			continue
		}
		if def.Kind == "flag" {
			out.Flags[rule.EntitlementKey] = true
			continue
		}
		if def.Kind != "meter" {
			continue
		}
		if rule.Amount == nil {
			out.Limits[rule.EntitlementKey] = entitlementkit.Unlimited
			continue
		}
		cur := out.Limits[rule.EntitlementKey]
		add := *rule.Amount
		if cur == entitlementkit.Unlimited {
			continue
		}
		if add == entitlementkit.Unlimited {
			out.Limits[rule.EntitlementKey] = entitlementkit.Unlimited
			continue
		}
		out.Limits[rule.EntitlementKey] = cur + add*quantity
	}
}

func knownMeterKey(key string) bool {
	return slices.Contains(entitlementkit.AllMeters, key)
}

func applyGrantWithSnapshot(snap *catalogSnapshot, out *entitlementkit.Resolved, g Grant) {
	if out == nil {
		return
	}
	if g.ContentRefType != "" && g.ContentRefID != "" {
		if out.Content == nil {
			out.Content = map[string]bool{}
		}
		out.Content[entitlementkit.ContentKey(g.ContentRefType, g.ContentRefID)] = true
		return
	}
	if g.EntitlementKey == "" {
		return
	}
	var def EntitlementDef
	var hasDef bool
	if snap != nil && len(snap.Entitlements) > 0 {
		def, hasDef = snap.Entitlements[g.EntitlementKey]
		if !hasDef {
			return
		}
	}
	if g.Amount == nil || (hasDef && def.Kind == "flag") {
		// Admin meter grants keep Amount nil and credit the ledger separately.
		// Treating those rows as Flags[meter]=true would turn a credit top-up
		// into a boolean feature unlock.
		if knownMeterKey(g.EntitlementKey) || (hasDef && def.Kind == "meter") {
			return
		}
		if out.Flags == nil {
			out.Flags = map[string]bool{}
		}
		out.Flags[g.EntitlementKey] = true
		return
	}
	if out.Limits == nil {
		out.Limits = map[string]int{}
	}
	cur := out.Limits[g.EntitlementKey]
	add := *g.Amount
	if cur == entitlementkit.Unlimited || add == entitlementkit.Unlimited {
		out.Limits[g.EntitlementKey] = entitlementkit.Unlimited
		return
	}
	out.Limits[g.EntitlementKey] = cur + add
}

func AddonStatusGrantsAccess(status string) bool {
	return entitlementkit.AddonStatusGrantsAccess(status)
}

// ListActiveAddons returns the recurring subscription items that grant access now.
func (e *Engine) ListActiveAddons(ctx context.Context, profileID string) ([]SubscriptionItem, error) {
	return e.listActiveAddons(ctx, profileID)
}

// HasOfferAccess reports whether the profile has an active addon or a completed
// (not refunded) one-time purchase for offerID.
func (e *Engine) HasOfferAccess(ctx context.Context, profileID, offerID string) bool {
	offerID = strings.TrimSpace(offerID)
	if e == nil || offerID == "" || strings.TrimSpace(profileID) == "" {
		return false
	}
	// One round trip: catalog gating calls this once per offer-gated course or
	// topic, and loading the whole add-on list each time only to find one offer
	// doubled the queries.
	return e.hasActiveAddonOrPurchase(ctx, profileID, offerID)
}

// hasActiveAddonOrPurchase checks the active add-on item and the one-time
// purchase for offerID in one round trip. A recurring add-on also leaves a
// purchase row (the checkout is kept as history), but its access lives and ends
// with its subscription item, so those purchase rows never grant here. The
// offer's kind is read from billing, not from the cached catalog: the cache
// leaves out retired offers and can be minutes old.
func (e *Engine) hasActiveAddonOrPurchase(ctx context.Context, profileID, offerID string) bool {
	if !e.hasLedger || e.catalogSource == nil {
		return false
	}
	pid, err := ParseUUID(profileID)
	if err != nil {
		return false
	}
	var (
		addon, purchased bool
		kind             string
	)
	err = database.Together(ctx, e.db.Pool(),
		func(q database.DBTX) error {
			return q.QueryRow(ctx, `
select exists (
  select 1 from billing.subscription_items
  where profile_id = $1 and offer_id = $2 and status = any($3::text[])
    and current_period_end > now()
), exists (
  select 1 from billing.purchases
  where profile_id = $1 and offer_id = $2
    and status = 'completed'
)`, pid, offerID, entitlementkit.AddonAccessStatuses()).Scan(&addon, &purchased)
		},
		func(q database.DBTX) (err error) {
			kind, _, err = e.catalogSource.OfferKind(ctx, q, offerID)
			return err
		},
	)
	return err == nil && (addon || (purchased && kind != OfferAddonRecurring))
}

func (e *Engine) listActiveAddons(ctx context.Context, profileID string) ([]SubscriptionItem, error) {
	if e == nil || !e.hasLedger || strings.TrimSpace(profileID) == "" {
		return nil, nil
	}
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	return activeAddons(ctx, e.db.Pool(), pid)
}

// ActiveAddonsRead is ListActiveAddons as one read of a batch.
func (e *Engine) ActiveAddonsRead(ctx context.Context, profileID string, addons *[]SubscriptionItem) database.Read {
	return func(q database.DBTX) error {
		pid, err := database.ParseUUID(profileID)
		if err != nil {
			return err
		}
		*addons, err = activeAddons(ctx, q, pid)
		return err
	}
}

func activeAddons(ctx context.Context, q database.DBTX, pid pgtype.UUID) ([]SubscriptionItem, error) {
	rows, err := q.Query(ctx, `
select id::text, profile_id::text, offer_id, quantity,
       coalesce(stripe_subscription_item_id,''), status, current_period_end
from billing.subscription_items
where profile_id = $1 and status = any($2::text[])
  and current_period_end > now()`, pid, entitlementkit.AddonAccessStatuses())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]SubscriptionItem, 0)
	for rows.Next() {
		var item SubscriptionItem
		var periodEnd *time.Time
		if err := rows.Scan(&item.ID, &item.ProfileID, &item.OfferID, &item.Quantity, &item.StripeSubscriptionItemID, &item.Status, &periodEnd); err != nil {
			return nil, err
		}
		item.CurrentPeriodEnd = periodEnd
		out = append(out, item)
	}
	return out, rows.Err()
}

func (e *Engine) listActiveGrants(ctx context.Context, profileID string) ([]Grant, error) {
	if e == nil || !e.hasLedger || strings.TrimSpace(profileID) == "" {
		return nil, nil
	}
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return nil, err
	}
	rows, err := e.db.Pool().Query(ctx, `
select id::text, profile_id::text, source_kind, coalesce(source_id,''),
       coalesce(entitlement_key,''), coalesce(content_ref_type,''), coalesce(content_ref_id,''),
       amount, starts_at, expires_at
from billing.grants
where profile_id = $1
  and revoked_at is null
  and starts_at <= now()
  and (expires_at is null or expires_at > now())`, pid)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]Grant, 0)
	for rows.Next() {
		var g Grant
		var amount *int32
		var starts, expires *time.Time
		if err := rows.Scan(&g.ID, &g.ProfileID, &g.SourceKind, &g.SourceID, &g.EntitlementKey,
			&g.ContentRefType, &g.ContentRefID, &amount, &starts, &expires); err != nil {
			return nil, err
		}
		if amount != nil {
			v := int(*amount)
			g.Amount = &v
		}
		g.StartsAt = starts
		g.ExpiresAt = expires
		out = append(out, g)
	}
	return out, rows.Err()
}

// ResolveProfile resolves entitlements for a signed-in profile row.
func (e *Engine) ResolveProfile(ctx context.Context, p *identitykit.Profile) (*entitlementkit.Resolved, error) {
	if p == nil {
		return nil, fmt.Errorf("profile required")
	}
	return e.Resolve(ctx, entitlementkit.ResolveOptions{
		ProfileID:          p.ID,
		PlanID:             p.PlanID,
		SubscriptionStatus: p.SubscriptionStatus,
		CurrentPeriodEnd:   p.CurrentPeriodEnd,
		IsAdmin:            p.HasStaffEntitlements(),
	})
}

// PlanOnlyResolve resolves catalog rules for a plan without per-user grants.
func PlanOnlyResolve(ctx context.Context, reg *Registry, planID, subscriptionStatus string) *entitlementkit.Resolved {
	return PlanOnlyResolveAt(ctx, reg, planID, subscriptionStatus, nil, time.Now().UTC())
}

// PlanOnlyResolveAt is PlanOnlyResolve with an optional comp period end.
func PlanOnlyResolveAt(ctx context.Context, reg *Registry, planID, subscriptionStatus string, periodEnd *time.Time, now time.Time) *entitlementkit.Resolved {
	effective := EffectivePlanIDAt(planID, subscriptionStatus, periodEnd, now)
	out := &entitlementkit.Resolved{
		EffectivePlan: effective,
		Flags:         map[string]bool{},
		Limits:        map[string]int{},
		Content:       map[string]bool{},
	}
	applyRules(ctx, reg, out, RuleSourcePlan, effective)
	return out
}
