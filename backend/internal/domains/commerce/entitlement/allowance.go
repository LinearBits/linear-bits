package entitlement

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/shared/planaccess"
	"github.com/LinearBits/linear-bits/shared/telemetry"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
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

// ErrAllowanceUnavailable means the engine could not say what is left. Callers
// answer 503: an outage must neither hand out free use nor wall someone who
// still has some.
var ErrAllowanceUnavailable = errors.New("usage allowance unavailable")

// AllowancePeriods are the reset periods a usage limit can run on. The admin
// writes these to billing.entitlements.reset_period.
var AllowancePeriods = []string{"day", "week", "month", "never"}

// NormalizeAllowancePeriod maps a stored reset_period onto a period this file
// can key (shared/planaccess owns the rule).
func NormalizeAllowancePeriod(period string) string {
	return planaccess.NormalizeAllowancePeriod(period)
}

// AllowancePeriodRef is the claim prefix for now's period and when the next
// one starts (shared/planaccess owns the rule).
func AllowancePeriodRef(period string, now time.Time) (ref string, resetsAt *time.Time) {
	return planaccess.AllowancePeriodRef(period, now)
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
	if e == nil || e.db == nil {
		return fmt.Errorf("engine unavailable")
	}
	pid, err := ParseUUID(ownerID)
	if err != nil {
		return err
	}
	if err := e.reverseExpiredAdminMeterGrants(ctx, pid, meterKey); err != nil {
		return err
	}
	// The claim changes rarely, so the common call is answered by a read.
	claims, err := periodClaims(ctx, e.db.Pool(), pid, meterKey, periodRef)
	if err != nil {
		return err
	}
	if claimSettled(periodRef, claims, limit) {
		return nil
	}

	tx, err := e.db.Pool().Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck
	if _, err := tx.Exec(ctx, `
insert into billing.meter_balances (profile_id, meter_key, balance, period_ref, updated_at)
values ($1, $2, 0, '', now())
on conflict (profile_id, meter_key) do nothing`, pid, meterKey); err != nil {
		return err
	}
	var cur32 int32
	if err := tx.QueryRow(ctx, `
select balance from billing.meter_balances
where profile_id = $1 and meter_key = $2
for update`, pid, meterKey).Scan(&cur32); err != nil {
		return err
	}
	cur := int(cur32)
	if claims, err = periodClaims(ctx, tx, pid, meterKey, periodRef); err != nil {
		return err
	}
	if claimSettled(periodRef, claims, limit) {
		return nil
	}
	ref := periodRef + ":" + strconv.Itoa(limit)
	var delta int
	if len(claims) == 0 {
		funded := cur
		if cur > 0 {
			protected, err := protectedCredit(ctx, tx, pid, meterKey)
			if err != nil {
				return err
			}
			funded = cur - min(protected, cur)
		}
		delta = limit - funded
	} else {
		_, credited, _ := allowanceClaimLevel(periodRef, claims)
		delta = limit - credited
		// One limit can be claimed again after a change back; the sequence
		// keeps each claim's ref unique.
		ref += ":" + strconv.Itoa(len(claims))
	}
	if delta < 0 && len(claims) > 0 {
		protected, err := protectedCredit(ctx, tx, pid, meterKey)
		if err != nil {
			return err
		}
		funded := cur - min(protected, cur)
		delta = max(delta, -funded)
	}
	if _, _, _, err := adjustOnTxWithGrantDetailed(ctx, tx, pid, meterKey, delta, reasonPeriodGrant, ref, ref, 0); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// periodClaim is one period_grant ledger row of a period.
type periodClaim struct {
	Ref   string
	Delta int
}

type ledgerQuerier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

// periodClaims lists the period's claims in the order they were made.
func periodClaims(ctx context.Context, q ledgerQuerier, pid pgtype.UUID, meterKey, periodRef string) ([]periodClaim, error) {
	rows, err := q.Query(ctx, `
select ref_id, delta from billing.meter_ledger
where profile_id = $1 and meter_key = $2 and reason = $3
  and (ref_id = $4 or left(ref_id, length($4) + 1) = $4 || ':')
order by id`, pid, meterKey, reasonPeriodGrant, periodRef)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (periodClaim, error) {
		var c periodClaim
		err := row.Scan(&c.Ref, &c.Delta)
		return c, err
	})
}

// allowanceClaimLevel reads a period's claims: claimed is the limit the latest
// one named, credited the allowance the period has handed out. The first claim
// counts as its whole limit (it starts the period), each later one as the
// delta it applied. known is false when a ref names no limit (a legacy claim
// of the bare prefix).
func allowanceClaimLevel(periodRef string, claims []periodClaim) (claimed, credited int, known bool) {
	for i, c := range claims {
		rest, ok := strings.CutPrefix(c.Ref, periodRef+":")
		if !ok {
			return 0, 0, false
		}
		head, _, _ := strings.Cut(rest, ":")
		limit, err := strconv.Atoi(head)
		if err != nil {
			return 0, 0, false
		}
		claimed = limit
		if i == 0 {
			credited = limit
		} else {
			credited += c.Delta
		}
	}
	return claimed, credited, true
}

// claimSettled reports whether the period needs no claim at limit: its latest
// claim was at limit, or a legacy claim holds it.
func claimSettled(periodRef string, claims []periodClaim, limit int) bool {
	if len(claims) == 0 {
		return false
	}
	claimed, _, known := allowanceClaimLevel(periodRef, claims)
	return !known || claimed == limit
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
	if opts.ProfileID == "" || (a.Limit == 0 && e.db == nil) {
		return a, true, nil
	}
	if err := e.ClaimAllowance(ctx, opts.ProfileID, meterKey, ref, a.Limit); err != nil {
		return entitlementkit.Allowance{}, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	bal, err := e.Balance(ctx, opts.ProfileID, meterKey, 0)
	if err != nil {
		return entitlementkit.Allowance{}, false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	a.Remaining = max(bal, 0)
	return a, true, nil
}

// AllowancesFor is the batched equivalent of calling AllowanceFor across
// multiple period meters. It reuses an already-resolved entitlement snapshot
// when provided, checks expired admin grants and period claims in one query
// each, claims only unsettled meters, and reads all balances in one batch.
func (e *Engine) AllowancesFor(ctx context.Context, opts entitlementkit.ResolveOptions, resolved *entitlementkit.Resolved, meterKeys []string, now time.Time) (map[string]entitlementkit.Allowance, error) {
	out := make(map[string]entitlementkit.Allowance, len(meterKeys))
	if e == nil || e.Registry == nil || len(meterKeys) == 0 {
		return out, nil
	}
	snap, err := e.Registry.Load(ctx)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	if resolved == nil {
		resolved, err = e.Resolve(ctx, opts)
		if err != nil {
			return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
		}
		if resolved == nil {
			return nil, ErrAllowanceUnavailable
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
		if opts.ProfileID == "" || (a.Limit == 0 && e.db == nil) {
			out[meterKey] = a
			continue
		}
		pending = append(pending, pendingMeter{key: meterKey, ref: ref, a: a})
	}
	if len(pending) == 0 {
		return out, nil
	}
	if e.db == nil {
		return nil, fmt.Errorf("%w: engine unavailable", ErrAllowanceUnavailable)
	}
	pid, err := ParseUUID(opts.ProfileID)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	keys := make([]string, len(pending))
	refs := make([]string, len(pending))
	initialZeros := make(map[string]int, len(pending))
	for i, item := range pending {
		keys[i] = item.key
		refs[i] = item.ref
		initialZeros[item.key] = 0
	}
	if err := e.reverseExpiredAdminMeterGrantsMany(ctx, pid, keys); err != nil {
		return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	claimsByMeter, err := periodClaimsMany(ctx, e.db.Pool(), pid, keys, refs)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	for _, item := range pending {
		if claimSettled(item.ref, claimsByMeter[item.key], item.a.Limit) {
			continue
		}
		if err := e.ClaimAllowance(ctx, opts.ProfileID, item.key, item.ref, item.a.Limit); err != nil {
			return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
		}
	}
	bals, err := e.Balances(ctx, opts.ProfileID, initialZeros)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	for _, item := range pending {
		a := item.a
		a.Remaining = max(bals[item.key], 0)
		out[item.key] = a
	}
	return out, nil
}

func (e *Engine) reverseExpiredAdminMeterGrantsMany(ctx context.Context, pid pgtype.UUID, meterKeys []string) error {
	rows, err := e.db.Pool().Query(ctx, `
select g.id::text, g.entitlement_key from billing.grants g
where g.profile_id = $1 and g.entitlement_key = any($2::text[]) and g.source_kind = $3
  and g.revoked_at is null and g.expires_at <= now()
  and exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
      and l.reason = 'admin_grant' and l.ref_id = 'admin-grant:' || g.id::text and l.delta > 0)
  and not exists (
    select 1 from billing.meter_ledger l
    where l.profile_id = g.profile_id and l.meter_key = g.entitlement_key
      and l.reason = 'admin_grant_revoke' and l.ref_id = 'admin-grant:' || g.id::text)`,
		pid, meterKeys, GrantAdmin)
	if err != nil {
		return err
	}
	type expiredGrant struct {
		id       string
		meterKey string
	}
	expired, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (expiredGrant, error) {
		var g expiredGrant
		err := row.Scan(&g.id, &g.meterKey)
		return g, err
	})
	if err != nil {
		return err
	}
	for _, g := range expired {
		if err := e.reverseExpiredAdminMeterGrant(ctx, pid, g.meterKey, g.id); err != nil {
			return err
		}
	}
	return nil
}

func periodClaimsMany(ctx context.Context, q ledgerQuerier, pid pgtype.UUID, meterKeys, periodRefs []string) (map[string][]periodClaim, error) {
	rows, err := q.Query(ctx, `
select l.meter_key, l.ref_id, l.delta
from unnest($2::text[], $3::text[]) as p(meter_key, period_ref)
join billing.meter_ledger l
  on l.profile_id = $1
 and l.meter_key = p.meter_key
 and l.reason = $4
 and (l.ref_id = p.period_ref or left(l.ref_id, length(p.period_ref) + 1) = p.period_ref || ':')
order by l.id`, pid, meterKeys, periodRefs, reasonPeriodGrant)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make(map[string][]periodClaim, len(meterKeys))
	for rows.Next() {
		var meterKey string
		var c periodClaim
		if err := rows.Scan(&meterKey, &c.Ref, &c.Delta); err != nil {
			return nil, err
		}
		out[meterKey] = append(out[meterKey], c)
	}
	return out, rows.Err()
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
	if opts.ProfileID == "" || (a.Limit == 0 && e.db == nil) {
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
	if opts.ProfileID == "" || e.db == nil {
		return false, nil
	}
	bal, err := e.Balance(ctx, opts.ProfileID, meterKey, 0)
	if err != nil {
		return false, fmt.Errorf("%w: %w", ErrAllowanceUnavailable, err)
	}
	return bal > 0, nil
}
