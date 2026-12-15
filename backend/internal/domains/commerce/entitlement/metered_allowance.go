package entitlement

import (
	"context"
	"strings"
	"time"
)

type allowanceLedger interface {
	ClaimAllowance(context.Context, string, string, string, int) error
	Balance(context.Context, string, string, int) (int, error)
	Spend(context.Context, string, string, int, string, string) (SpendResult, error)
	SpendWithReceipt(context.Context, string, string, int, string, string) (SpendReceipt, error)
}

// MeteredAllowance applies an already resolved limit. Unlike SpendAllowance,
// it leaves the caller's debit reference intact across period boundaries.
type MeteredAllowance struct {
	ledger   allowanceLedger
	key      string
	ref      string
	Period   string
	ResetsAt time.Time
}

func (e *Engine) MeterAllowancePeriod(ctx context.Context, key string) string {
	if e != nil && e.Registry != nil {
		if def, ok := e.Registry.Entitlement(ctx, key); ok && strings.TrimSpace(def.ResetPeriod) != "" {
			return NormalizeAllowancePeriod(def.ResetPeriod)
		}
	}
	return "day"
}

func (e *Engine) MeteredAllowance(ctx context.Context, key string, now time.Time) MeteredAllowance {
	period := e.MeterAllowancePeriod(ctx, key)
	ref, end := AllowancePeriodRef(period, now)
	m := MeteredAllowance{ledger: e, key: key, ref: ref, Period: period}
	if end != nil {
		m.ResetsAt = *end
	}
	return m
}

func (m MeteredAllowance) claim(ctx context.Context, owner string, limit int) error {
	return m.ledger.ClaimAllowance(ctx, owner, m.key, m.ref, limit)
}

func (m MeteredAllowance) Balance(ctx context.Context, owner string, limit int) (int, error) {
	if err := m.claim(ctx, owner, limit); err != nil {
		return 0, err
	}
	return m.ledger.Balance(ctx, owner, m.key, 0)
}

func (m MeteredAllowance) Spend(ctx context.Context, owner string, limit int, reason, ref string) (SpendResult, error) {
	if err := m.claim(ctx, owner, limit); err != nil {
		return SpendResult{}, err
	}
	return m.ledger.Spend(ctx, owner, m.key, 1, reason, ref)
}

func (m MeteredAllowance) SpendWithReceipt(ctx context.Context, owner string, limit int, reason, ref string) (SpendReceipt, error) {
	if err := m.claim(ctx, owner, limit); err != nil {
		return SpendReceipt{}, err
	}
	return m.ledger.SpendWithReceipt(ctx, owner, m.key, 1, reason, ref)
}
