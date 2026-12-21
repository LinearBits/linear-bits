//go:build integration

package entitlement

import (
	"context"
	"fmt"
	"os"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/database/dbtest"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/jackc/pgx/v5/pgxpool"
)

var everyDayMeter = []string{
	entitlementkit.MeterSandboxRuns, entitlementkit.MeterDebugTraces, entitlementkit.MeterAIRequests,
}

func meterSums(t *testing.T, e *Engine, ctx context.Context, ownerID, meterKey string) (balance, ledger, firstClaims int) {
	t.Helper()
	pid, err := ParseUUID(ownerID)
	if err != nil {
		t.Fatal(err)
	}
	if err := e.db.Pool().QueryRow(ctx, `
select (select balance from billing.meter_balances where profile_id = $1 and meter_key = $2),
       coalesce(sum(delta), 0), count(*) filter (where reason = 'period_grant')
from billing.meter_ledger where profile_id = $1 and meter_key = $2`, pid, meterKey).Scan(&balance, &ledger, &firstClaims); err != nil {
		t.Fatal(err)
	}
	return balance, ledger, firstClaims
}

// Readers claiming one period, learners spending from it, credits landing on it
// and an offer fulfilment that holds several meters' rows at once, in the
// opposite order, all at the same time: each meter is claimed once, no spend is
// lost or doubled, and nothing deadlocks.
func TestConcurrentClaimsAndSpendsKeepOneClaimPerMeterPostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	pid, err := ParseUUID(ownerID)
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	const limit, spends, credits = 100, 12, 4
	for round := range 5 {
		period := fmt.Sprintf("day:2001-01-%02d", round+1)
		claims := make([]allowanceClaim, len(everyDayMeter))
		for i, key := range everyDayMeter {
			claims[i] = allowanceClaim{meterKey: key, periodRef: period, limit: limit}
		}
		before := map[string]int{}
		for _, key := range everyDayMeter {
			if before[key], err = e.Balance(ctx, ownerID, key, 0); err != nil {
				t.Fatal(err)
			}
		}
		var spent atomic.Int64
		var wg sync.WaitGroup
		start := make(chan struct{})
		run := func(fn func() error) {
			wg.Go(func() {
				<-start
				if err := fn(); err != nil {
					t.Error(err)
				}
			})
		}
		for range 8 {
			run(func() error {
				_, err := e.claimAllowances(ctx, ownerID, claims, nil)
				return err
			})
		}
		for i := range spends {
			for attempt := range 2 {
				run(func() error {
					if err := e.ClaimAllowance(ctx, ownerID, everyDayMeter[0], period, limit); err != nil {
						return err
					}
					r, err := e.SpendWithReceipt(ctx, ownerID, everyDayMeter[0], 1, "sandbox_run", fmt.Sprintf("%s:run:%d", period, i))
					if err == nil && !r.OK {
						return fmt.Errorf("attempt %d of spend %d was refused at %d", attempt, i, r.Balance)
					}
					if err == nil && !r.Replayed {
						spent.Add(1)
					}
					return err
				})
			}
		}
		for i := range credits {
			run(func() error {
				tx, err := e.db.Pool().Begin(ctx)
				if err != nil {
					return err
				}
				defer tx.Rollback(ctx) //nolint:errcheck
				for k := len(everyDayMeter) - 1; k >= 0; k-- {
					if err := adjustOnTx(ctx, tx, pid, everyDayMeter[k], 1, "purchase", fmt.Sprintf("%s:pack:%d", period, i), ""); err != nil {
						return err
					}
				}
				return tx.Commit(ctx)
			})
		}
		close(start)
		wg.Wait()
		if t.Failed() {
			return
		}
		if got := spent.Load(); got != spends {
			t.Fatalf("round %d charged %d spends, want %d", round, got, spends)
		}
		for _, key := range everyDayMeter {
			balance, ledger, claimed := meterSums(t, e, ctx, ownerID, key)
			if balance != ledger || claimed != round+1 {
				t.Fatalf("round %d %s: balance=%d ledger=%d claims=%d, want equal sums and %d claims",
					round, key, balance, ledger, claimed, round+1)
			}
			if balance < limit-spends || balance > limit+(round+1)*credits {
				t.Fatalf("round %d %s: balance=%d is outside what one claim can leave", round, key, balance)
			}
		}
	}
}

// The claim is worked out before the row is locked, so anything that moved the
// meter in between must stop it and have it worked out again.
func TestClaimIsWorkedOutAgainWhenTheMeterMovedPostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	pid, err := ParseUUID(ownerID)
	if err != nil {
		t.Fatal(err)
	}
	meter := entitlementkit.MeterSandboxRuns
	if err := e.ClaimAllowance(ctx, ownerID, meter, "day:2001-01-01", 20); err != nil {
		t.Fatal(err)
	}
	moves := map[string]func(ref string) error{
		"spend": func(ref string) error {
			_, err := e.Spend(ctx, ownerID, meter, 3, "sandbox_run", ref)
			return err
		},
		"credit and spend of the same size": func(ref string) error {
			if _, err := e.Refund(ctx, ownerID, meter, 3, "purchase", ref); err != nil {
				return err
			}
			_, err := e.Spend(ctx, ownerID, meter, 3, "sandbox_run", ref)
			return err
		},
		"another claim": func(string) error {
			return e.ClaimAllowance(ctx, ownerID, meter, "day:2001-01-03", 20)
		},
	}
	for name, move := range moves {
		claim := allowanceClaim{meterKey: meter, periodRef: "day:2001-01-02:" + name, limit: 50}
		state, err := readMeterState(ctx, e.db.Pool(), pid, claim.meterKey, claim.periodRef)
		if err != nil {
			t.Fatal(err)
		}
		if err := move("move:" + name); err != nil {
			t.Fatal(err)
		}
		before, _, _ := meterSums(t, e, ctx, ownerID, meter)
		if _, claimed, err := e.claimUnchanged(ctx, pid, claim, state); err != nil || claimed {
			t.Fatalf("%s: claimed=%v err=%v, want the stale claim refused", name, claimed, err)
		}
		if after, ledger, _ := meterSums(t, e, ctx, ownerID, meter); after != before || ledger != before {
			t.Fatalf("%s: a refused claim moved the balance from %d to %d (ledger %d)", name, before, after, ledger)
		}
		if state, err = readMeterState(ctx, e.db.Pool(), pid, claim.meterKey, claim.periodRef); err != nil {
			t.Fatal(err)
		}
		delta, _ := claimStep(claim, state.claims, state.balance, state.protected)
		balance, err := e.claimLocked(ctx, pid, claim)
		if err != nil || balance != before+delta {
			t.Fatalf("%s: claimed to %d err=%v, want %d", name, balance, err, before+delta)
		}
	}
}

func TestConcurrentDebitsStopAtTheBalancePostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	meter := entitlementkit.MeterSandboxRuns
	if err := e.ClaimAllowance(ctx, ownerID, meter, "day:2001-01-01", 10); err != nil {
		t.Fatal(err)
	}
	var charged, refused atomic.Int64
	times := make([]time.Time, 8)
	var wg sync.WaitGroup
	for i := range 8 {
		wg.Go(func() {
			r, err := e.SpendWithReceipt(ctx, ownerID, meter, 3, "sandbox_run", fmt.Sprintf("run:%d", i))
			switch {
			case err != nil:
				t.Error(err)
			case r.OK:
				charged.Add(1)
			default:
				refused.Add(1)
			}
		})
	}
	wg.Wait()
	balance, ledger, _ := meterSums(t, e, ctx, ownerID, meter)
	if charged.Load() != 3 || refused.Load() != 5 || balance != 1 || ledger != 1 {
		t.Fatalf("charged=%d refused=%d balance=%d ledger=%d, want 3, 5, 1, 1", charged.Load(), refused.Load(), balance, ledger)
	}

	if err := e.ClaimAllowance(ctx, ownerID, meter, "day:2001-01-02", 10); err != nil {
		t.Fatal(err)
	}
	var fresh atomic.Int64
	for i := range times {
		wg.Go(func() {
			r, err := e.SpendWithReceipt(ctx, ownerID, meter, 7, "sandbox_run", "run:same")
			if err != nil || !r.OK || r.Balance != 3 {
				t.Errorf("same-ref spend = %+v err=%v, want OK at 3 left", r, err)
			}
			if !r.Replayed {
				fresh.Add(1)
			}
			times[i] = r.ChargedAt
		})
	}
	wg.Wait()
	if fresh.Load() != 1 {
		t.Fatalf("%d of the same-ref spends reported a fresh charge, want 1", fresh.Load())
	}
	for _, at := range times {
		if at.IsZero() || !at.Equal(times[0]) {
			t.Fatalf("charge times %v, want one shared by every retry", times)
		}
	}
}

func TestMeterRoundTripsPostgres(t *testing.T) {
	_, ownerID, ctx := tokenIntegrationEngine(t)
	cfg, err := pgxpool.ParseConfig(os.Getenv("TEST_DATABASE_URL"))
	if err != nil {
		t.Fatal(err)
	}
	cfg.MaxConns = 1
	trips := dbtest.CountRoundTrips(cfg)
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	e := NewEngine(database.NewDB(pool))
	opts := entitlementkit.ResolveOptions{ProfileID: ownerID, PlanID: "free"}
	day := 0
	owed := func() []allowanceClaim {
		day++
		claims := make([]allowanceClaim, len(everyDayMeter))
		for i, key := range everyDayMeter {
			claims[i] = allowanceClaim{meterKey: key, periodRef: fmt.Sprintf("day:2001-%d", day), limit: 20}
		}
		return claims
	}
	settled := owed()
	run := 0
	for name, c := range map[string]struct {
		do   func() error
		want int
	}{
		"settled allowances": {func() error { _, err := e.claimAllowances(ctx, ownerID, settled, nil); return err }, 1},
		"three owed claims":  {func() error { _, err := e.claimAllowances(ctx, ownerID, owed(), nil); return err }, 2 + 3},
		"debit": {func() error {
			run++
			_, err := e.SpendWithReceipt(ctx, ownerID, everyDayMeter[0], 1, "sandbox_run", fmt.Sprintf("trip:%d", run))
			return err
		}, 1},
		"token wallet": {func() error { _, err := e.TokenWalletFor(ctx, opts); return err }, 1},
	} {
		for range 2 {
			if err := c.do(); err != nil {
				t.Fatalf("%s: %v", name, err)
			}
		}
		if got := trips.During(func() { err = c.do() }); err != nil || got != c.want {
			t.Errorf("%s took %d round trips err=%v, want %d", name, got, err, c.want)
		}
	}
}
