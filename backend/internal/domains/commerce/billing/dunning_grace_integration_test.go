package billing

import (
	"context"
	"testing"
	"time"
)

// past_due kept the plan until current_period_end, but Stripe advances the
// period when it bills a renewal, paid or not: the grace was the whole unpaid
// period and rolled forward with every renewal Stripe attempted. Migration 347
// caps the stored period end at 14 days after dunning started, for every
// writer, until Stripe reports the subscription active again.
func TestPastDueAccessEndsFourteenDaysAfterDunningStartsPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	at := func(d time.Duration) *time.Time {
		v := time.Now().UTC().Add(d)
		return &v
	}
	read := func(step string) (*time.Time, *time.Time, string) {
		t.Helper()
		var end, since *time.Time
		var status string
		if err := pool.QueryRow(ctx, `
select current_period_end, past_due_since, subscription_status from billing.accounts where user_id = $1::uuid`,
			profileID).Scan(&end, &since, &status); err != nil {
			t.Fatalf("%s: %v", step, err)
		}
		return end, since, status
	}
	plan := func(status string, end *time.Time) string {
		return EffectivePlanIDAt("pro", status, end, time.Now().UTC())
	}
	near := func(got *time.Time, want time.Time) bool {
		return got != nil && got.Sub(want).Abs() < time.Minute
	}
	const day = 24 * time.Hour

	if err := repo.UpdateSubscription(ctx, profileID, "pro", "active", "sub_dunning", at(30*day)); err != nil {
		t.Fatal(err)
	}
	if end, since, _ := read("active"); !near(end, time.Now().Add(30*day)) || since != nil {
		t.Fatalf("active: end=%v since=%v", end, since)
	}

	// The renewal fails; Stripe has already moved the period a month on.
	if err := repo.UpdateSubscription(ctx, profileID, "pro", "past_due", "sub_dunning", at(60*day)); err != nil {
		t.Fatal(err)
	}
	end, since, status := read("past_due")
	if since == nil || !near(end, since.Add(14*day)) || !near(end, time.Now().Add(14*day)) {
		t.Fatalf("past_due: end=%v since=%v, want the end 14 days after dunning started", end, since)
	}
	if got := plan(status, end); got != PlanPro {
		t.Fatalf("inside the 14 days the plan = %s, want pro", got)
	}
	anchor := *since

	// Every later snapshot of the same subscription keeps the same deadline,
	// and so does the move to unpaid.
	for _, s := range []string{"past_due", "unpaid"} {
		if err := repo.UpdateSubscription(ctx, profileID, "pro", s, "sub_dunning", at(90*day)); err != nil {
			t.Fatal(err)
		}
		end, since, _ = read(s)
		if since == nil || !since.Equal(anchor) || !near(end, anchor.Add(14*day)) {
			t.Fatalf("%s resync: end=%v since=%v, want the original deadline %v", s, end, since, anchor.Add(14*day))
		}
	}

	// Fifteen days into dunning the account reads as Free, whatever period end
	// Stripe reports.
	if _, err := pool.Exec(ctx, `
update billing.accounts set past_due_since = now() - interval '15 days' where user_id = $1::uuid`, profileID); err != nil {
		t.Fatal(err)
	}
	if err := repo.UpdateSubscription(ctx, profileID, "pro", "past_due", "sub_dunning", at(120*day)); err != nil {
		t.Fatal(err)
	}
	end, _, status = read("past_due after 14 days")
	if got := plan(status, end); got != PlanFree {
		t.Fatalf("15 days into dunning the plan = %s (end %v), want free", got, end)
	}

	// Stripe collects: active again, the real period end, the clock cleared.
	if err := repo.UpdateSubscription(ctx, profileID, "pro", "active", "sub_dunning", at(30*day)); err != nil {
		t.Fatal(err)
	}
	end, since, status = read("recovered")
	if since != nil || !near(end, time.Now().Add(30*day)) || plan(status, end) != PlanPro {
		t.Fatalf("recovered: end=%v since=%v status=%s", end, since, status)
	}

	// A refunded period (migration 254) still ends at once.
	if err := repo.UpdateSubscription(ctx, profileID, "pro", "past_due", "sub_dunning", at(0)); err != nil {
		t.Fatal(err)
	}
	end, _, status = read("refunded")
	if got := plan(status, end); got != PlanFree {
		t.Fatalf("refunded period plan = %s, want free", got)
	}

	// The raw price-book writer the webhook uses is bound the same way.
	if err := repo.UpdateSubscription(ctx, profileID, "pro", "active", "sub_dunning", at(30*day)); err != nil {
		t.Fatal(err)
	}
	if err := repo.UpdateSubscriptionWithPriceBook(ctx, profileID, "pro", "past_due", "sub_dunning", at(365*day), "standard", "year"); err != nil {
		t.Fatal(err)
	}
	if end, _, _ = read("annual past_due"); !near(end, time.Now().Add(14*day)) {
		t.Fatalf("annual renewal failure: end=%v, want 14 days, not the unpaid year", end)
	}
}
