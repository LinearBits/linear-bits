package entitlement

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

func tokenTestEngine(t *testing.T, freeAllowance int, capPeriods int) *Engine {
	t.Helper()
	rules := []GrantRule{
		{SourceKind: RuleSourcePlan, SourceID: planPro, EntitlementKey: entitlementkit.MeterLearnTokens},
	}
	if freeAllowance > 0 {
		amount := freeAllowance
		rules = append(rules, GrantRule{
			SourceKind: RuleSourcePlan, SourceID: planFree,
			EntitlementKey: entitlementkit.MeterLearnTokens, Amount: &amount,
		})
	}
	return NewMemoryEngine(nil, rules, map[string]EntitlementDef{
		entitlementkit.MeterLearnTokens: {
			Key: entitlementkit.MeterLearnTokens, Kind: "meter", Unit: "token",
			ResetPeriod: "month", Rollover: true, RolloverCapPeriods: capPeriods,
		},
	})
}

func TestTokenPeriodKeysFollowTheCalendarMonthInUTC(t *testing.T) {
	for _, tc := range []struct {
		name      string
		now       time.Time
		wantRef   string
		wantEnd   time.Time
		wantFloor bool
	}{
		{
			name:    "mid month",
			now:     time.Date(2026, time.August, 12, 9, 30, 0, 0, time.UTC),
			wantRef: "month:2026-08",
			wantEnd: time.Date(2026, time.September, 1, 0, 0, 0, 0, time.UTC),
		},
		{
			name:    "december rolls the year",
			now:     time.Date(2026, time.December, 31, 23, 0, 0, 0, time.UTC),
			wantRef: "month:2026-12",
			wantEnd: time.Date(2027, time.January, 1, 0, 0, 0, 0, time.UTC),
			// One hour of access is not what a token buys.
			wantFloor: true,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := TokenPeriodRef(tc.now); got != tc.wantRef {
				t.Fatalf("period ref = %q, want %q", got, tc.wantRef)
			}
			if got := TokenPeriodEnd(tc.now); !got.Equal(tc.wantEnd) {
				t.Fatalf("period end = %s, want %s", got, tc.wantEnd)
			}
			expiry := TokenUnlockExpiry(tc.now)
			if expiry.Before(tc.wantEnd) {
				t.Fatalf("expiry %s must never precede the period end %s", expiry, tc.wantEnd)
			}
			floored := expiry.After(tc.wantEnd)
			if floored != tc.wantFloor {
				t.Fatalf("expiry %s floored=%v, want floored=%v", expiry, floored, tc.wantFloor)
			}
			if tc.wantFloor && expiry.Sub(tc.now) < entitlementkit.TokenUnlockMinWindow {
				t.Fatalf("expiry %s is shorter than the minimum window", expiry)
			}
		})
	}
}

func TestRolloverDeltaKeepsTheRemainderUpToTheCeiling(t *testing.T) {
	for _, tc := range []struct {
		name                        string
		current, allowance, ceiling int
		want                        int
	}{
		{name: "empty balance takes the full allowance", allowance: 10, ceiling: 30, want: 10},
		{name: "unspent tokens accumulate", current: 10, allowance: 10, ceiling: 30, want: 10},
		{name: "partial headroom is trimmed", current: 25, allowance: 10, ceiling: 30, want: 5},
		{name: "at the ceiling earns nothing", current: 30, allowance: 10, ceiling: 30, want: 0},
		{name: "over the ceiling is never clawed back", current: 42, allowance: 10, ceiling: 30, want: 0},
		{name: "zero ceiling is uncapped", current: 500, allowance: 10, want: 10},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := rolloverDelta(tc.current, tc.allowance, tc.ceiling); got != tc.want {
				t.Fatalf("rolloverDelta(%d, %d, %d) = %d, want %d",
					tc.current, tc.allowance, tc.ceiling, got, tc.want)
			}
		})
	}
}

func TestTokenAllowanceReadsThePlanAndTheCap(t *testing.T) {
	ctx := context.Background()
	e := tokenTestEngine(t, 10, 3)

	res, err := e.Resolve(ctx, entitlementkit.ResolveOptions{
		ProfileID: "p-free", PlanID: planFree, SubscriptionStatus: "none",
	})
	if err != nil {
		t.Fatal(err)
	}
	allowance, ceiling, unlimited := e.tokenAllowance(ctx, res)
	if unlimited {
		t.Fatal("a free account must not resolve to unlimited tokens")
	}
	if allowance != 10 || ceiling != 30 {
		t.Fatalf("allowance=%d ceiling=%d, want 10 and 30", allowance, ceiling)
	}

	// A paid plan's grant rule carries a nil amount, which resolves to
	// Unlimited. This is the seam a future metered plan changes with a number
	// in the grant rule and no code edit at all.
	paid, err := e.Resolve(ctx, entitlementkit.ResolveOptions{
		ProfileID: "p-pro", PlanID: planPro, SubscriptionStatus: "active",
	})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, unlimited := e.tokenAllowance(ctx, paid); !unlimited {
		t.Fatalf("a paid plan must hold unlimited tokens: limits=%v", paid.Limits)
	}
}

func TestTokenStateForPaidPlansSkipsTheLedgerEntirely(t *testing.T) {
	ctx := context.Background()
	// No database is wired, so any ledger read would fail. That is the
	// assertion: an unlimited account must never touch the meter.
	e := tokenTestEngine(t, 10, 3)

	for _, tc := range []struct {
		name string
		opts entitlementkit.ResolveOptions
	}{
		{name: "pro", opts: entitlementkit.ResolveOptions{
			ProfileID: "p-pro", PlanID: planPro, SubscriptionStatus: "active",
		}},
		{name: "admin", opts: entitlementkit.ResolveOptions{ProfileID: "p-admin", IsAdmin: true}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			state, err := e.TokenStateFor(ctx, tc.opts)
			if err != nil {
				t.Fatal(err)
			}
			if !state.Unlimited {
				t.Fatalf("state = %+v, want unlimited", state)
			}
			if state.PeriodRef == "" || state.PeriodEnd.IsZero() {
				t.Fatalf("period must still be reported: %+v", state)
			}
		})
	}
}

func TestTokenPricesComeFromTheRegistryAndSortStably(t *testing.T) {
	ctx := context.Background()
	e := tokenTestEngine(t, 10, 3)
	e.Registry.mu.Lock()
	e.Registry.cache.TokenPrices = map[string]TokenPrice{
		entitlementkit.TokenActionDojoSession: {
			ActionKey: entitlementkit.TokenActionDojoSession, TargetKind: entitlementkit.TokenTargetDojo,
			Cost: 5, DisplayName: "Open a dojo session",
		},
		entitlementkit.TokenActionProblemUnlock: {
			ActionKey: entitlementkit.TokenActionProblemUnlock, TargetKind: entitlementkit.TokenTargetProblem,
			Cost: 1, DisplayName: "Unlock a premium problem",
		},
	}
	e.Registry.mu.Unlock()

	prices := e.Registry.TokenPrices(ctx)
	if len(prices) != 2 || prices[0].ActionKey != entitlementkit.TokenActionDojoSession {
		t.Fatalf("prices = %+v, want dojo first by action key", prices)
	}

	dojo, ok := e.Registry.TokenPriceFor(ctx, entitlementkit.TokenActionDojoSession)
	if !ok || dojo.Cost != 5 {
		t.Fatalf("dojo price = %+v ok=%v", dojo, ok)
	}
	// An absent key is how a deactivated row reads, and it must not fall back
	// to a guessed cost.
	if _, ok := e.Registry.TokenPriceFor(ctx, "retired_action"); ok {
		t.Fatal("an unknown action must not resolve to a price")
	}
}

type rolloverLockTx struct {
	pgx.Tx
	balance     int32
	activeGrant *time.Time
	steps       []string
}

type rolloverRow struct {
	scanFn func(dest ...any) error
}

func (r rolloverRow) Scan(dest ...any) error { return r.scanFn(dest...) }

func (t *rolloverLockTx) Exec(_ context.Context, sql string, _ ...any) (pgconn.CommandTag, error) {
	lower := strings.ToLower(sql)
	switch {
	case strings.Contains(lower, "insert into billing.meter_balances"):
		t.steps = append(t.steps, "ensure_balance")
	case strings.Contains(lower, "update billing.meter_balances"):
		t.steps = append(t.steps, "debit_balance")
	case strings.Contains(lower, "insert into billing.grants"):
		t.steps = append(t.steps, "insert_grant")
	default:
		t.steps = append(t.steps, "exec_other")
	}
	return pgconn.CommandTag{}, nil
}

func (t *rolloverLockTx) QueryRow(_ context.Context, sql string, _ ...any) pgx.Row {
	lower := strings.ToLower(sql)
	switch {
	case strings.Contains(lower, "from billing.meter_balances") && strings.Contains(lower, "for update"):
		t.steps = append(t.steps, "lock_balance")
		return rolloverRow{scanFn: func(dest ...any) error {
			*dest[0].(*int32) = t.balance
			return nil
		}}
	case strings.Contains(lower, "from billing.grants"):
		t.steps = append(t.steps, "check_grant")
		return rolloverRow{scanFn: func(dest ...any) error {
			if t.activeGrant == nil {
				return pgx.ErrNoRows
			}
			exp := *t.activeGrant
			*dest[0].(**time.Time) = &exp
			return nil
		}}
	case strings.Contains(lower, "from billing.meter_ledger"):
		t.steps = append(t.steps, "check_ledger")
		return rolloverRow{scanFn: func(dest ...any) error {
			*dest[0].(*bool) = false
			return nil
		}}
	case strings.Contains(lower, "insert into billing.meter_ledger"):
		t.steps = append(t.steps, "insert_ledger")
		return rolloverRow{scanFn: func(dest ...any) error {
			*dest[0].(*bool) = true
			return nil
		}}
	default:
		t.steps = append(t.steps, "query_other")
		return rolloverRow{scanFn: func(...any) error { return pgx.ErrNoRows }}
	}
}

// Regression test (F015): when a concurrent request across a UTC month rollover
// already inserted an active GrantToken grant before this transaction acquired
// the meter_balances FOR UPDATE lock, debitUnlockOnTx must return AlreadyUnlocked
// without writing a second ledger debit or grant.
func TestDebitUnlockOnTxSkipsDoubleDebitAcrossMonthRollover(t *testing.T) {
	grantExp := time.Date(2027, 1, 3, 23, 59, 0, 0, time.UTC)
	tx := &rolloverLockTx{balance: 7, activeGrant: &grantExp}
	pid := pgtype.UUID{Bytes: [16]byte{1}, Valid: true}
	price := TokenPrice{ActionKey: entitlementkit.TokenActionProblemUnlock, TargetKind: entitlementkit.TokenTargetProblem, Cost: 3}

	bal, exp, already, okSpend, applied, err := debitUnlockOnTx(
		context.Background(), tx, pid, price, "two-sum", "2027-01", grantExp.Add(24*time.Hour),
	)
	if err != nil {
		t.Fatalf("debitUnlockOnTx: %v", err)
	}
	if !already || !okSpend || applied || bal != 7 || !exp.Equal(grantExp) {
		t.Fatalf("got bal=%d exp=%v already=%v ok=%v applied=%v, want bal=7 exp=%v already=true ok=true applied=false",
			bal, exp, already, okSpend, applied, grantExp)
	}
	wantSteps := []string{"ensure_balance", "lock_balance", "check_grant"}
	if len(tx.steps) != len(wantSteps) {
		t.Fatalf("steps = %v, want %v (must lock balance, re-check grant, and stop before ledger/debit)", tx.steps, wantSteps)
	}
	for i := range wantSteps {
		if tx.steps[i] != wantSteps[i] {
			t.Fatalf("steps[%d] = %q, want %q (all=%v)", i, tx.steps[i], wantSteps[i], tx.steps)
		}
	}
}
