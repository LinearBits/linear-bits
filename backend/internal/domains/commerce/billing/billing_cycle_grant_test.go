package billing

import (
	"context"
	"fmt"
	"testing"
	"time"
)

// A mid-cycle upgrade raises the meter to the new allowance once; repeated
// syncs at one limit stay idempotent, a downgrade never claws back inside its
// cycle, and the next cycle claims only the lower allowance.
func TestBillingCycleMeterUpgradeTopsUpOncePostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()

	serviceID := "cycle-grant-service-" + profileID
	meterKey := "cycle_grant_meter_" + profileID
	if _, err := pool.Exec(ctx, `insert into billing.services (id, name) values ($1, 'Cycle grant service')`, serviceID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into billing.entitlements (key, service_id, kind, reset_period, display_name)
values ($1, $2, 'meter', 'billing_cycle', 'Cycle grant meter')`, meterKey, serviceID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from billing.accounts where user_id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from identity.users where id = $1::uuid`, profileID)
		_, _ = pool.Exec(bg, `delete from billing.entitlements where key = $1`, meterKey)
		_, _ = pool.Exec(bg, `delete from billing.services where id = $1`, serviceID)
	})

	engine := newOwnedEngine(repo.db)
	spends := 0
	spend := func(n int) {
		t.Helper()
		spends++
		if res, err := engine.Spend(ctx, profileID, meterKey, n, "test", fmt.Sprintf("spend-%d", spends)); err != nil || !res.OK {
			t.Fatalf("spend %d: res=%+v err=%v", spends, res, err)
		}
	}
	grant := func(limit int, end time.Time, want int) {
		t.Helper()
		if err := grantBillingCycleMeter(ctx, engine, profileID, meterKey, limit, end); err != nil {
			t.Fatal(err)
		}
		bal, err := engine.Balance(ctx, profileID, meterKey, 0)
		if err != nil || bal != want {
			t.Fatalf("after grant at limit %d: balance=%d err=%v, want %d", limit, bal, err, want)
		}
	}

	end := time.Date(2026, 11, 14, 0, 0, 0, 0, time.UTC)
	grant(5, end, 5)
	spend(3)
	grant(5, end, 2) // same limit, same cycle: idempotent
	grant(200, end, 200)
	spend(1)
	grant(200, end, 199)
	grant(5, end, 199) // downgrade: no claw-back

	// A cycle claimed under the pre-limit ref keeps that claim. Claiming it at 5
	// also brings the 199 left from the larger allowance down to 5.
	legacyEnd := end.AddDate(0, 1, 0)
	if _, err := engine.GrantPeriod(ctx, profileID, meterKey, 5, fmt.Sprintf("cycle:%d", legacyEnd.Unix())); err != nil {
		t.Fatal(err)
	}
	spend(3)
	grant(200, legacyEnd, 2)

	// Spending the upgraded allowance and then downgrading inside the same
	// cycle must not mint the lower allowance on top.
	downEnd := end.AddDate(0, 2, 0)
	grant(200, downEnd, 200)
	spend(200)
	grant(5, downEnd, 0)
	grant(200, downEnd, 0)

	// What is left of a larger allowance does not carry into a lower cycle.
	nextEnd := end.AddDate(0, 3, 0)
	grant(200, nextEnd, 200)
	spend(50)
	grant(5, nextEnd.AddDate(0, 1, 0), 5)
}
