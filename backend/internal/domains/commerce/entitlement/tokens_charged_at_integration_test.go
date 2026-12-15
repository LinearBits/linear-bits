//go:build integration

package entitlement

import (
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// A run token's window is pinned to the debit's own time, so a replay has to
// report when the ORIGINAL charge landed. Reading the clock instead would hand
// every retry a fresh window, which is the free-run hole the pin closes.
func TestSpendForActionReportsTheOriginalChargeTimeOnReplay(t *testing.T) {
	e, ownerID, ctx := legacyPricedTokenEngine(t)
	opts := freeTokenOptions(ownerID)
	const ref = "code_run:charge-time-1"

	before := time.Now().UTC().Add(-time.Second)
	first, err := e.SpendForAction(ctx, opts, entitlementkit.TokenActionCodeRun, ref)
	if err != nil || first.AlreadyUnlocked {
		t.Fatalf("first spend = %+v err=%v, want a fresh charge", first, err)
	}
	if first.ChargedAt.Before(before) || first.ChargedAt.After(time.Now().UTC().Add(time.Second)) {
		t.Fatalf("ChargedAt = %v, want the moment of the debit", first.ChargedAt)
	}

	// The window passing looks like the ledger row getting older.
	pid, err := ParseUUID(ownerID)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := e.db.Pool().Exec(ctx, `
update billing.meter_ledger set created_at = created_at - interval '1 hour'
where profile_id = $1 and meter_key = $2 and ref_id = $3`, pid, entitlementkit.MeterLearnTokens, ref); err != nil {
		t.Fatal(err)
	}
	replay, err := e.SpendForAction(ctx, opts, entitlementkit.TokenActionCodeRun, ref)
	if err != nil || !replay.AlreadyUnlocked || replay.Balance != first.Balance {
		t.Fatalf("replay = %+v err=%v, want the same charge recognised for free", replay, err)
	}
	if want := first.ChargedAt.Add(-time.Hour); !replay.ChargedAt.Equal(want) {
		t.Fatalf("replay ChargedAt = %v, want %v: it must follow the ledger row, not the clock",
			replay.ChargedAt, want)
	}

	// Nothing is debited on an unlimited plan, so there is no charge to date.
	pro := entitlementkit.ResolveOptions{ProfileID: ownerID, PlanID: "pro", SubscriptionStatus: "active"}
	free, err := e.SpendForAction(ctx, pro, entitlementkit.TokenActionCodeRun, "code_run:charge-time-2")
	if err != nil || !free.Unlimited || !free.ChargedAt.IsZero() {
		t.Fatalf("unlimited spend = %+v err=%v, want unlimited with no ChargedAt", free, err)
	}
}
