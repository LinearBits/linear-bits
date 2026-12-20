package learning

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// The daily sandbox-run allowance (migration 279).
//
// Running code is the paid service, but a learner who can never run anything
// never reaches the first green test that makes the plan worth paying for. A
// Free account therefore holds a small per-UTC-day allowance on the
// sandbox_runs meter; Pro and Starter spend larger allowances on the same
// meter. Debug traces are separate: they need the debug_trace flag (Pro) and
// spend the debug_traces meter (run_token_debug.go).
//
// The limit is the plan's grant-rule amount, read through the entitlement
// engine, so an operator retunes it from the admin Billing Catalog without a
// deploy. A catalog without a sandbox_runs rule (a rolling deploy ahead of the
// migration) is not a zero allowance: the caller falls back to the flag-only
// verdict, which is the pre-279 behaviour.

const (
	reasonSandboxRun = "sandbox_run"
	reasonDebugTrace = "debug_trace"
)

// ErrRunQuotaUnavailable means the entitlement engine could not say how many
// runs this learner has left. Handlers answer 503 rather than guessing: an
// outage must neither hand out free runs nor wall a learner who has some.
var ErrRunQuotaUnavailable = errors.New("run quota unavailable")

// RunQuota is what a metered viewer sees of their allowance.
type RunQuota struct {
	Unlimited bool
	Limit     int
	Remaining int
	ChargedAt time.Time
	Replayed  bool
	// Period is the sandbox_runs reset period the admin chose: day, week,
	// month or never.
	Period string
	// ResetsAt is when a fresh allowance is claimable; zero for "never".
	ResetsAt time.Time
}

func (q RunQuota) body() map[string]any {
	if q.Unlimited {
		return map[string]any{"unlimited": true}
	}
	body := map[string]any{
		"unlimited": false,
		"limit":     q.Limit,
		"remaining": q.Remaining,
		"period":    q.periodOrDay(),
	}
	if !q.ResetsAt.IsZero() {
		body["resets_at"] = q.ResetsAt
	}
	return body
}

func (q RunQuota) periodOrDay() string {
	if q.Period == "" {
		return "day"
	}
	return q.Period
}

// runQuotaMeter is the day-meter seam. The engine-backed meter is the only
// production implementation; tests inject an in-memory one because the
// entitlement engine's meters are Postgres rows.
type runQuotaMeter interface {
	// remaining claims today's allowance if it has not been claimed and
	// reports what is left of it.
	remaining(ctx context.Context, ownerID string, limit int, now time.Time) (int, error)
	// spend takes one run off today's allowance. The ref makes a retry of the
	// same run free: the ledger refuses to debit the same ref twice.
	spend(ctx context.Context, ownerID string, limit int, now time.Time, ref string) (runQuotaSpend, error)
}

type runQuotaSpend struct {
	Remaining int
	Allowed   bool
	ChargedAt time.Time
	Replayed  bool
}

// SetRunQuotaMeter overrides the meter the engine would otherwise back. Tests
// only; call it after SetEntitlementEngine, which installs the engine meter.
func (h *Handler) SetRunQuotaMeter(m runQuotaMeter) {
	h.runQuota = m
}

type engineRunQuotaMeter struct{ e *entitlement.Engine }

func (m engineRunQuotaMeter) remaining(ctx context.Context, ownerID string, limit int, now time.Time) (int, error) {
	return m.e.MeteredAllowance(ctx, entitlementkit.MeterSandboxRuns, now).Balance(ctx, ownerID, limit)
}

func (m engineRunQuotaMeter) spend(ctx context.Context, ownerID string, limit int, now time.Time, ref string) (runQuotaSpend, error) {
	meter := m.e.MeteredAllowance(ctx, entitlementkit.MeterSandboxRuns, now)
	res, err := meter.SpendWithReceipt(ctx, ownerID, limit, reasonSandboxRun, ref)
	if err != nil {
		return runQuotaSpend{}, err
	}
	return runQuotaSpend{Remaining: res.Balance, Allowed: res.OK, ChargedAt: res.ChargedAt, Replayed: res.Replayed}, nil
}

// runQuotaWindow is the period and its reset instant for now.
func (h *Handler) runQuotaWindow(ctx context.Context, now time.Time) (string, time.Time) {
	meter := h.engine.MeteredAllowance(ctx, entitlementkit.MeterSandboxRuns, now)
	return meter.Period, meter.ResetsAt
}

// runLimitFor resolves this viewer's daily run allowance. known is false when
// the catalog grants the plan no sandbox_runs rule at all, which a caller
// treats as "no allowance exists" rather than "an allowance of zero".
func (h *Handler) runLimitFor(ctx context.Context, p *identitykit.Profile) (limit int, known bool, err error) {
	if h.engine == nil {
		return 0, false, nil
	}
	resolved, err := h.engine.Resolve(ctx, tokenResolveOptions(p))
	if err != nil {
		return 0, false, fmt.Errorf("%w: %w", ErrRunQuotaUnavailable, err)
	}
	if resolved == nil {
		return 0, false, ErrRunQuotaUnavailable
	}
	limit, ok := resolved.Limits[entitlementkit.MeterSandboxRuns]
	return limit, ok, nil
}

// runQuotaFor reports the allowance without spending from it. ok is false
// when no allowance exists for this plan (see runLimitFor).
func (h *Handler) runQuotaFor(ctx context.Context, p *identitykit.Profile, now time.Time) (quota RunQuota, ok bool, err error) {
	limit, known, err := h.runLimitFor(ctx, p)
	if err != nil || !known {
		return RunQuota{}, false, err
	}
	if limit == entitlementkit.Unlimited {
		return RunQuota{Unlimited: true}, true, nil
	}
	if h.runQuota == nil {
		return RunQuota{}, false, ErrRunQuotaUnavailable
	}
	period, resetsAt := h.runQuotaWindow(ctx, now)
	remaining := 0
	if limit > 0 {
		remaining, err = h.runQuota.remaining(ctx, p.ID, limit, now)
		if err != nil {
			return RunQuota{}, false, fmt.Errorf("%w: %w", ErrRunQuotaUnavailable, err)
		}
	}
	return RunQuota{Limit: limit, Remaining: max(remaining, 0), Period: period, ResetsAt: resetsAt}, true, nil
}

// spendRunQuota takes one run for nonce off today's allowance. allowed is
// false with the post-check quota when the allowance is spent. ok is false
// when no allowance exists for this plan.
func (h *Handler) spendRunQuota(ctx context.Context, p *identitykit.Profile, nonce string, now time.Time) (quota RunQuota, allowed, ok bool, err error) {
	limit, known, err := h.runLimitFor(ctx, p)
	if err != nil || !known {
		return RunQuota{}, false, false, err
	}
	if limit == entitlementkit.Unlimited {
		return RunQuota{Unlimited: true}, true, true, nil
	}
	period, resetsAt := h.runQuotaWindow(ctx, now)
	quota = RunQuota{Limit: limit, Period: period, ResetsAt: resetsAt}
	if limit <= 0 {
		return quota, false, true, nil
	}
	if h.runQuota == nil {
		return RunQuota{}, false, false, ErrRunQuotaUnavailable
	}
	spend, err := h.runQuota.spend(ctx, p.ID, limit, now, "run:"+nonce)
	if err != nil {
		return RunQuota{}, false, false, fmt.Errorf("%w: %w", ErrRunQuotaUnavailable, err)
	}
	quota.Remaining = max(spend.Remaining, 0)
	quota.ChargedAt = spend.ChargedAt
	quota.Replayed = spend.Replayed
	return quota, spend.Allowed, true, nil
}
