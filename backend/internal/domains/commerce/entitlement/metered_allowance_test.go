package entitlement

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

type rejectedAllowanceLedger struct {
	allowanceLedger
	err error
}

func (l rejectedAllowanceLedger) ClaimAllowance(context.Context, string, string, string, int) error {
	return l.err
}

func TestMeteredAllowanceStopsAtFailedClaim(t *testing.T) {
	ctx := context.Background()
	denied := errors.New("claim failed")
	now := time.Date(2026, 12, 31, 23, 59, 59, 0, time.UTC)
	for _, key := range []string{entitlementkit.MeterAIRequests, entitlementkit.MeterSandboxRuns} {
		m := (&Engine{}).MeteredAllowance(ctx, key, now)
		if m.Period != "day" || m.ref != "day:2026-12-31" || !m.ResetsAt.Equal(now.Add(time.Second)) {
			t.Fatalf("missing catalog default: %+v", m)
		}
		m.ledger = rejectedAllowanceLedger{err: denied}
		if _, err := m.Balance(ctx, "owner", 2); !errors.Is(err, denied) {
			t.Fatalf("%s balance: %v", key, err)
		}
		if _, err := m.Spend(ctx, "owner", 2, "test", "a"); !errors.Is(err, denied) {
			t.Fatalf("%s spend: %v", key, err)
		}
		if _, err := m.SpendWithReceipt(ctx, "owner", 2, "test", "a"); !errors.Is(err, denied) {
			t.Fatalf("%s receipt: %v", key, err)
		}
	}
}

func TestMeteredAllowanceKeepsSpendReferenceWhenLimitChanges(t *testing.T) {
	e, owner, ctx := tokenIntegrationEngine(t)
	now := time.Date(2026, 12, 31, 23, 59, 59, 0, time.UTC)
	for _, key := range []string{entitlementkit.MeterAIRequests, entitlementkit.MeterSandboxRuns} {
		t.Run(key, func(t *testing.T) {
			m := e.MeteredAllowance(ctx, key, now)
			first, err := m.Spend(ctx, owner, 2, "test", "same")
			if err != nil || !first.OK || first.Balance != 1 {
				t.Fatalf("first=%+v err=%v", first, err)
			}
			again, err := m.Spend(ctx, owner, 4, "test", "same")
			if err != nil || !again.OK || again.Balance != 3 {
				t.Fatalf("raised replay=%+v err=%v", again, err)
			}
			next := e.MeteredAllowance(ctx, key, now.Add(time.Second))
			replayed, err := next.SpendWithReceipt(ctx, owner, 4, "test", "same")
			if err != nil || !replayed.OK || !replayed.Replayed || replayed.ChargedAt.IsZero() || replayed.Balance != 4 {
				t.Fatalf("next period replay=%+v err=%v", replayed, err)
			}
		})
	}
}
