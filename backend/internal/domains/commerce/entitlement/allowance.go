package entitlement

import (
	"context"
	"fmt"
	"maps"
	"slices"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/postgres"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/telemetry"
)

// Period allowances: the one shape every "N per day/week/month" usage limit
// shares.
//
// A plan's allowance is its grant-rule amount for a meter entitlement (NULL is
// Unlimited, a missing rule is "this plan has no allowance"), and the period
// is the entitlement's reset_period. Both are rows the admin Billing Catalog
// edits, so an operator retunes "5 runs a day" into "30 runs a week" without a
// deploy: the next request claims the new period at the new amount.
//
// Claims are keyed by period AND amount, exactly as the AI and sandbox-run
// meters always did (their day refs are byte-identical to the ones built here,
// so switching them onto this helper keeps today's claims). A period's first
// claim starts its allowance; a later claim at another amount moves the
// balance by the difference only: a raise mid-period adds what was added, never
// a refill of what was spent, and a lowering takes back what is left of the
// larger allowance.

var ErrAllowanceUnavailable = entitlementkit.ErrAllowanceUnavailable

var AllowancePeriods = entitlementkit.AllowancePeriods

func NormalizeAllowancePeriod(period string) string {
	return entitlementkit.NormalizeAllowancePeriod(period)
}

func AllowancePeriodRef(period string, now time.Time) (ref string, resetsAt *time.Time) {
	return entitlementkit.AllowancePeriodRef(period, now)
}

// ClaimAllowance brings meterKey's allowance for the period behind periodRef
// to limit. The period's first claim tops the balance up to limit and trims
// allowance carried over from a larger one. A later claim at another limit (an
// upgrade, a downgrade, an add-on or a catalog edit inside the period) moves the
// balance by the difference from what the period already credited: never a
// refill of spent allowance, and a lowering stops at zero allowance left, never
// touching purchased or granted credit. A legacy claim of the bare prefix
// (amount unknown) holds for its period. Expired admin meter grants are taken
// back first, so what is spent next is only what is still owed.
func (e *Engine) ClaimAllowance(ctx context.Context, ownerID, meterKey, periodRef string, limit int) error {
	if limit < 0 {
		return nil
	}
	_, err := e.claimAllowances(ctx, ownerID, []allowanceClaim{{meterKey: meterKey, periodRef: periodRef, limit: limit}}, nil)
	return err
}

// allowanceClaim is what one meter's period should be claimed at.
type allowanceClaim struct {
	meterKey, periodRef string
	limit               int
}

// claimAllowances is ClaimAllowance for several meters. It returns their
// balances and those of alsoBalances (a meter with no row is left out), and
// runs alongside in the same round trip. Claims change rarely, so the common
// call is that one read.
func (e *Engine) claimAllowances(
	ctx context.Context, ownerID string, wanted []allowanceClaim, alsoBalances []string,
	alongside ...database.Read,
) (map[string]int, error) {
	if e == nil || !e.hasLedger {
		return nil, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(ownerID)
	if err != nil {
		return nil, err
	}
	keys := make([]string, len(wanted))
	refs := make([]string, len(wanted))
	for i, claim := range wanted {
		keys[i], refs[i] = claim.meterKey, claim.periodRef
	}
	var (
		expired  []expiredMeterGrant
		claims   map[string][]periodClaim
		balances map[string]int
	)
	standing := []database.Read{
		func(q postgres.DBTX) (err error) {
			claims, err = periodClaimsMany(ctx, q, pid, keys, refs)
			return err
		},
		func(q postgres.DBTX) (err error) {
			balances, err = meterBalances(ctx, q, pid, append(slices.Clone(keys), alsoBalances...))
			return err
		},
	}
	reads := append([]database.Read{func(q postgres.DBTX) (err error) {
		expired, err = expiredAdminMeterGrants(ctx, q, pid, keys)
		return err
	}}, standing...)
	if err := database.Together(ctx, e.db.Pool(), append(reads, alongside...)...); err != nil {
		return nil, err
	}
	if len(expired) > 0 {
		if err := e.reverseExpiredAdminMeterGrants(ctx, pid, expired); err != nil {
			return nil, err
		}
		if err := database.Together(ctx, e.db.Pool(), standing...); err != nil {
			return nil, err
		}
	}
	var owed []allowanceClaim
	for _, claim := range wanted {
		if !claimSettled(claim.periodRef, claims[claim.meterKey], claim.limit) {
			owed = append(owed, claim)
		}
	}
	if len(owed) > 0 {
		if err := e.claimOwed(ctx, pid, owed, balances); err != nil {
			return nil, err
		}
	}
	// What ran alongside was read before these ledger rows were written.
	if len(expired) > 0 || len(owed) > 0 {
		if err := database.Together(ctx, e.db.Pool(), alongside...); err != nil {
			return nil, err
		}
	}
	return balances, nil
}

// allowanceShape resolves the viewer's limit and the meter's period. known is
// false when the plan has no rule for the meter at all, or the meter is
// switched off in the catalog — the caller decides what "no allowance" means
// for its surface (usually: fall back to the flag gate it had before). A
// catalog that cannot be loaded is ErrAllowanceUnavailable, never "no
// allowance": CountAllowance reads that as unlimited.
func (e *Engine) allowanceShape(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string) (entitlementkit.Allowance, bool, error) {
	if e == nil || e.Registry == nil {
		return entitlementkit.Allowance{}, false, nil
	}
	snap, err := e.Registry.Load(ctx)
	if err != nil {
		return entitlementkit.Allowance{}, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	def, defined := snap.Entitlements[meterKey]
	if !defined || !def.Active || def.Kind != "meter" {
		return entitlementkit.Allowance{}, false, nil
	}
	resolved, err := e.Resolve(ctx, opts)
	if err != nil {
		return entitlementkit.Allowance{}, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	if resolved == nil {
		return entitlementkit.Allowance{}, false, ErrAllowanceUnavailable
	}
	limit, ok := resolved.Limits[meterKey]
	if !ok {
		return entitlementkit.Allowance{}, false, nil
	}
	a := entitlementkit.Allowance{Key: meterKey, Period: NormalizeAllowancePeriod(def.ResetPeriod)}
	if limit == entitlementkit.Unlimited {
		a.Unlimited = true
		return a, true, nil
	}
	a.Limit = max(limit, 0)
	return a, true, nil
}

// AllowanceFor reports the viewer's allowance without spending from it,
// claiming the current period's grant if it has not been claimed. Remaining is
// the whole balance, so purchased or granted credit counts even on a plan
// whose allowance is 0.
func (e *Engine) AllowanceFor(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, now time.Time) (entitlementkit.Allowance, bool, error) {
	a, known, err := e.allowanceShape(ctx, opts, meterKey)
	if err != nil || !known || a.Unlimited {
		return a, known, err
	}
	ref, resetsAt := AllowancePeriodRef(a.Period, now)
	a.ResetsAt = resetsAt
	// Without a ledger (an in-memory catalog) there is no balance to report.
	if opts.ProfileID == "" || (a.Limit == 0 && !e.hasLedger) {
		return a, true, nil
	}
	balances, err := e.claimAllowances(ctx, opts.ProfileID, []allowanceClaim{{meterKey: meterKey, periodRef: ref, limit: a.Limit}}, nil)
	if err != nil {
		return entitlementkit.Allowance{}, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	a.Remaining = max(balances[meterKey], 0)
	return a, true, nil
}

// AllowancesFor is the batched equivalent of calling AllowanceFor across
// multiple period meters. It reuses an already-resolved entitlement snapshot
// when provided and claims only unsettled meters.
func (e *Engine) AllowancesFor(ctx context.Context, opts entitlementkit.ResolveOptions, resolved *entitlementkit.Resolved, meterKeys []string, now time.Time) (map[string]entitlementkit.Allowance, error) {
	if len(meterKeys) == 0 {
		return map[string]entitlementkit.Allowance{}, nil
	}
	allowances, _, err := e.allowancesAlongside(ctx, opts, resolved, meterKeys, nil, now)
	return allowances, err
}

// allowancesAlongside is AllowancesFor that also returns the balances it read,
// alsoBalances among them, and runs alongside in the same round trip.
func (e *Engine) allowancesAlongside(
	ctx context.Context, opts entitlementkit.ResolveOptions, resolved *entitlementkit.Resolved, meterKeys, alsoBalances []string, now time.Time,
	alongside ...database.Read,
) (allowances map[string]entitlementkit.Allowance, balances map[string]int, err error) {
	out := make(map[string]entitlementkit.Allowance, len(meterKeys))
	if e == nil || e.Registry == nil {
		return out, nil, nil
	}
	snap, err := e.Registry.Load(ctx)
	if err != nil {
		return nil, nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	if resolved == nil {
		resolved, err = e.Resolve(ctx, opts)
		if err != nil {
			return nil, nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
		}
		if resolved == nil {
			return nil, nil, ErrAllowanceUnavailable
		}
	}
	type pendingMeter struct {
		key string
		ref string
		a   entitlementkit.Allowance
	}
	pending := make([]pendingMeter, 0, len(meterKeys))
	seen := make(map[string]struct{}, len(meterKeys))
	for _, meterKey := range meterKeys {
		if _, dup := seen[meterKey]; dup {
			continue
		}
		seen[meterKey] = struct{}{}
		def, defined := snap.Entitlements[meterKey]
		if !defined || !def.Active || def.Kind != "meter" {
			continue
		}
		limit, ok := resolved.Limits[meterKey]
		if !ok {
			continue
		}
		a := entitlementkit.Allowance{Key: meterKey, Period: NormalizeAllowancePeriod(def.ResetPeriod)}
		if limit == entitlementkit.Unlimited {
			a.Unlimited = true
			out[meterKey] = a
			continue
		}
		a.Limit = max(limit, 0)
		ref, resetsAt := AllowancePeriodRef(a.Period, now)
		a.ResetsAt = resetsAt
		if opts.ProfileID == "" || (a.Limit == 0 && !e.hasLedger) {
			out[meterKey] = a
			continue
		}
		pending = append(pending, pendingMeter{key: meterKey, ref: ref, a: a})
	}
	if len(pending) == 0 && len(alsoBalances) == 0 && len(alongside) == 0 {
		return out, nil, nil
	}
	wanted := make([]allowanceClaim, len(pending))
	for i, item := range pending {
		wanted[i] = allowanceClaim{meterKey: item.key, periodRef: item.ref, limit: item.a.Limit}
	}
	balances, err = e.claimAllowances(ctx, opts.ProfileID, wanted, alsoBalances, alongside...)
	if err != nil {
		return nil, nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	for _, item := range pending {
		a := item.a
		a.Remaining = max(balances[item.key], 0)
		out[item.key] = a
	}
	return out, balances, nil
}

// AccountBalances is AllowancesFor over periodKeys and Balances over the rest
// of initial, in one round trip with alongside. A period meter that has no
// allowance is reported as a balance, so initial must name every period meter.
func (e *Engine) AccountBalances(
	ctx context.Context, opts entitlementkit.ResolveOptions, resolved *entitlementkit.Resolved,
	periodKeys []string, initial map[string]int, now time.Time, alongside ...database.Read,
) (allowances map[string]entitlementkit.Allowance, balances map[string]int, err error) {
	if e == nil || e.Registry == nil {
		return nil, nil, fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(opts.ProfileID)
	if err != nil {
		return nil, nil, err
	}
	allowances, read, err := e.allowancesAlongside(
		ctx, opts, resolved, periodKeys, slices.Collect(maps.Keys(initial)), now, alongside...)
	if err != nil {
		return nil, nil, err
	}
	rest := maps.Clone(initial)
	for key := range allowances {
		delete(rest, key)
	}
	balances, err = e.openMissingBalances(ctx, pid, read, rest)
	return allowances, balances, err
}

// SpendAllowance takes amount off the viewer's allowance for meterKey. The
// spendRef makes a retry of the same action free within one period: the
// ledger refuses to debit one ref twice, and the period ref is appended so the
// same action next period pays again. allowed is false (with the post-check
// allowance) when the period's allowance is spent; known is false when no
// allowance applies. A plan allowance of 0 still spends purchased or granted
// credit already in the balance.
func (e *Engine) SpendAllowance(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, amount int, reason, spendRef string, now time.Time) (a entitlementkit.Allowance, allowed, known bool, err error) {
	a, known, err = e.allowanceShape(ctx, opts, meterKey)
	if err != nil || !known {
		return a, false, known, err
	}
	if a.Unlimited {
		return a, true, true, nil
	}
	ref, resetsAt := AllowancePeriodRef(a.Period, now)
	a.ResetsAt = resetsAt
	if opts.ProfileID == "" || (a.Limit == 0 && !e.hasLedger) {
		return a, false, true, nil
	}
	if err := e.ClaimAllowance(ctx, opts.ProfileID, meterKey, ref, a.Limit); err != nil {
		telemetry.EntitlementEvent(ctx, "quota_claim", "", meterKey, "failure")
		return entitlementkit.Allowance{}, false, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	res, err := e.SpendWithReceipt(ctx, opts.ProfileID, meterKey, amount, reason, spendRef+"@"+ref)
	if err != nil {
		telemetry.EntitlementEvent(ctx, "quota_spend", "", meterKey, "failure")
		return entitlementkit.Allowance{}, false, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	a.Remaining = max(res.Balance, 0)
	a.ChargedAt = res.ChargedAt
	a.Replayed = res.Replayed
	if !res.OK {
		telemetry.EntitlementEvent(ctx, "quota_exhausted", "", meterKey, "denied", "limit", a.Limit, "period", a.Period)
	}
	return a, res.OK, true, nil
}

// CountAllowance is the shape for standing limits — "at most N boards" —
// where the count is the number of rows the viewer owns, not a ledger. It
// answers whether one more fits.
func (e *Engine) CountAllowance(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string, current int) (a entitlementkit.Allowance, allowed, known bool, err error) {
	a, known, err = e.allowanceShape(ctx, opts, meterKey)
	if err != nil || !known {
		return a, !known && err == nil, known, err
	}
	a.Period = "never"
	if a.Unlimited {
		return a, true, true, nil
	}
	a.Remaining = max(a.Limit-current, 0)
	allowed = current < a.Limit
	if !allowed {
		telemetry.EntitlementEvent(ctx, "quota_standing_limit_reached", "", meterKey, "denied", "limit", a.Limit, "current", current)
	}
	return a, allowed, true, nil
}

// AllowanceOffered reports whether the viewer's plan grants any of meterKey
// (Unlimited or an amount above 0), or the viewer holds a balance of it
// (purchased or granted credit), without claiming or spending. A Pro wall
// uses it to let a Free taster through to the route that meters it.
func (e *Engine) AllowanceOffered(ctx context.Context, opts entitlementkit.ResolveOptions, meterKey string) (bool, error) {
	a, known, err := e.allowanceShape(ctx, opts, meterKey)
	if err != nil || !known {
		return false, err
	}
	if a.Unlimited || a.Limit > 0 {
		return true, nil
	}
	if opts.ProfileID == "" || !e.hasLedger {
		return false, nil
	}
	bal, err := e.Balance(ctx, opts.ProfileID, meterKey, 0)
	if err != nil {
		return false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	return bal > 0, nil
}
