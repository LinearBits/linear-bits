package entitlement

import (
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// Balances must answer exactly what one Balance call per meter would: missing
// rows start at their initial grant (and are persisted), existing rows read back.
func TestBalancesMatchesPerMeterBalance(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)

	got, err := e.Balances(ctx, ownerID, map[string]int{entitlementkit.MeterJobApplies: 5, entitlementkit.MeterLearnTokens: 0})
	if err != nil {
		t.Fatal(err)
	}
	if got[entitlementkit.MeterJobApplies] != 5 || got[entitlementkit.MeterLearnTokens] != 0 {
		t.Fatalf("first read = %v, want job_applies=5 learn_tokens=0", got)
	}
	// The rows now exist, so a different initial grant must not change them.
	again, err := e.Balances(ctx, ownerID, map[string]int{entitlementkit.MeterJobApplies: 9, entitlementkit.MeterLearnTokens: 3})
	if err != nil {
		t.Fatal(err)
	}
	for key, want := range got {
		single, err := e.Balance(ctx, ownerID, key, 0)
		if err != nil {
			t.Fatal(err)
		}
		if again[key] != want || single != want {
			t.Fatalf("%s: Balances=%d Balance=%d, want %d", key, again[key], single, want)
		}
	}
}

// A period claim never carries a larger allowance over: after a downgrade the
// allowance-funded part of the balance comes down to the new plan's amount,
// while purchased and admin-granted credits stay whole.
func TestPeriodClaimTrimsAllowanceCarryoverButNotPaidCreditsPostgres(t *testing.T) {
	e, ownerID, ctx := tokenIntegrationEngine(t)
	balance := func() int {
		t.Helper()
		b, err := e.Balance(ctx, ownerID, entitlementkit.MeterSandboxRuns, 0)
		if err != nil {
			t.Fatal(err)
		}
		return b
	}
	claim := func(day string, limit, want int) {
		t.Helper()
		if err := e.ClaimAllowance(ctx, ownerID, entitlementkit.MeterSandboxRuns, "day:"+day, limit); err != nil {
			t.Fatal(err)
		}
		if got := balance(); got != want {
			t.Fatalf("claim %s at %d: balance=%d, want %d", day, limit, got, want)
		}
	}
	spend := func(n int, ref string) {
		t.Helper()
		if res, err := e.Spend(ctx, ownerID, entitlementkit.MeterSandboxRuns, n, "sandbox_run", ref); err != nil || !res.OK {
			t.Fatalf("spend %d: %+v err=%v", n, res, err)
		}
	}
	credit := func(n int, reason, ref string) {
		t.Helper()
		if _, err := e.Refund(ctx, ownerID, entitlementkit.MeterSandboxRuns, n, reason, ref); err != nil {
			t.Fatal(err)
		}
	}

	claim("2001-01-01", 100, 100)
	spend(10, "run:a")
	claim("2001-01-01", 20, 10) // same-day downgrade: 10 of the 20 already used
	claim("2001-01-02", 20, 20) // the next day is the lower plan's allowance

	credit(30, "purchase", "cs_trim_pack")
	credit(5, "admin_grant", "admin-grant:trim")
	claim("2001-01-03", 100, 135) // upgrade: 100 allowance on top of 35 protected credit
	credit(30, "purchase", "cs_trim_pack_two")
	if got := balance(); got != 165 {
		t.Fatalf("after a second pack: balance=%d, want 165", got)
	}
	// 165 on hand; at most 65 of it (two packs and the grant) is not allowance.
	claim("2001-01-04", 20, 85)
	// A refunded pack stops protecting its credits once they are clawed back.
	if err := e.ReverseMeterGrant(ctx, ownerID, entitlementkit.MeterSandboxRuns, "cs_trim_pack_two", "refund"); err != nil {
		t.Fatal(err)
	}
	if got := balance(); got != 55 {
		t.Fatalf("after the refund: balance=%d, want 55", got)
	}
	claim("2001-01-05", 20, 55) // 35 protected + 20 allowance: nothing to trim
	spend(50, "run:b")
	claim("2001-01-06", 20, 25) // new allowance plus the remaining 5 protected credits
}
