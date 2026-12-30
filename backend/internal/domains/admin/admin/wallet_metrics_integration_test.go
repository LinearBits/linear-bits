//go:build integration

package admin

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/billing"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
)

// The wallet funnel is the one report an operator reads before touching the
// allowance, so its counts have to be exactly the population they claim: a
// member who never claimed a wallet is not "at zero", a test account is not a
// member, and a spender who converted this month is still a spender.
func TestWalletMetricsCountThePeriodsWalletsSpendersAndLevels(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	engine := entitlement.NewEngine(db, entitlement.WithCatalogSource(billing.NewCatalogStore(db)), entitlement.WithProfileLocker(profile.NewBillingProfileStore()))
	handler := NewHandler(db, nil, nil, nil, metricsTestAuth{}, TestOwnership(db))

	// The funnel is cached for a few minutes; this test reads it before and after
	// changing the population, so each read has to be cold.
	resetAnalyticsMetricsCaches()
	t.Cleanup(resetAnalyticsMetricsCaches)
	before, err := handler.walletMetrics(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if before.Allowance <= 0 {
		t.Fatalf("allowance = %d, want the free plan's configured grant", before.Allowance)
	}

	newMember := func(name string, test bool) string {
		var id string
		if err := pool.QueryRow(ctx, `
insert into identity.users (display_name, is_anonymous, is_test)
values ($1, false, $2)
returning id::text`, name, test).Scan(&id); err != nil {
			t.Fatal(err)
		}
		if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status)
values ($1, 'free', 'none')`, id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from billing.meter_ledger where profile_id = $1`, id)
			_, _ = pool.Exec(context.Background(), `delete from billing.meter_balances where profile_id = $1`, id)
			_, _ = pool.Exec(context.Background(), `delete from billing.accounts where user_id = $1`, id)
			_, _ = pool.Exec(context.Background(), `delete from identity.users where id = $1`, id)
		})
		return id
	}
	opts := func(id string) entitlementkit.ResolveOptions {
		return entitlementkit.ResolveOptions{ProfileID: id, PlanID: "free"}
	}

	// A member who claimed a wallet and spent nothing; one who spent a little;
	// one drained to zero by an operator; and a test account that spent a lot.
	idle := newMember("wallet metrics idle", false)
	spender := newMember("wallet metrics spender", false)
	drained := newMember("wallet metrics drained", false)
	tester := newMember("wallet metrics tester", true)
	for _, id := range []string{idle, spender, drained, tester} {
		if _, err := engine.TokenStateFor(ctx, opts(id)); err != nil {
			t.Fatal(err)
		}
	}
	// Historical spending remains reportable after learning actions become free.
	var unlockCost, runCost int
	if err := pool.QueryRow(ctx, `select cost from billing.token_prices where action_key = $1`,
		entitlementkit.TokenActionProblemUnlock).Scan(&unlockCost); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select cost from billing.token_prices where action_key = $1`,
		entitlementkit.TokenActionCodeRun).Scan(&runCost); err != nil {
		t.Fatal(err)
	}
	for _, debit := range []struct {
		profileID, action, refID string
		cost                     int
	}{
		{spender, entitlementkit.TokenActionProblemUnlock, "metrics-unlock", unlockCost},
		{spender, entitlementkit.TokenActionCodeRun, "metrics-run", runCost},
		{tester, entitlementkit.TokenActionProblemUnlock, "metrics-test", unlockCost},
	} {
		if _, err := pool.Exec(ctx, `
insert into billing.meter_ledger (profile_id, meter_key, delta, reason, ref_id, period_ref)
values ($1, $2, $3, $4, $5, $6)`, debit.profileID, entitlementkit.MeterLearnTokens,
			-debit.cost, debit.action, debit.refID, entitlement.TokenPeriodRef(time.Now().UTC())); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := engine.AdjustLearnTokens(ctx, drained, -before.Allowance, "admin_revoke", "metrics-drain"); err != nil {
		t.Fatal(err)
	}

	resetAnalyticsMetricsCaches()
	after, err := handler.walletMetrics(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if got := after.Members - before.Members; got != 3 {
		t.Fatalf("members grew by %d, want 3 (the test account is not a member)", got)
	}
	if got := after.WalletsClaimed - before.WalletsClaimed; got != 3 {
		t.Fatalf("claimed wallets grew by %d, want 3", got)
	}
	if got := after.Spenders - before.Spenders; got != 1 {
		t.Fatalf("spenders grew by %d, want 1 (a correction is not a spend)", got)
	}
	if got := after.Empty - before.Empty; got != 1 {
		t.Fatalf("empty wallets grew by %d, want 1", got)
	}
	if after.Low < after.Critical || after.Critical < after.Empty {
		t.Fatalf("levels must be cumulative, got low=%d critical=%d empty=%d", after.Low, after.Critical, after.Empty)
	}
	if got := after.SpentTokens - before.SpentTokens; got != unlockCost+runCost {
		t.Fatalf("spent grew by %d, want %d (one unlock and one run, no test spend)", got, unlockCost+runCost)
	}
	byAction := map[string]walletSpendByAction{}
	for _, row := range after.ByAction {
		byAction[row.ActionKey] = row
	}
	if byAction[entitlementkit.TokenActionCodeRun].Count < 1 || byAction[entitlementkit.TokenActionProblemUnlock].Count < 1 {
		t.Fatalf("byAction = %+v, want the run and the unlock", after.ByAction)
	}
}
