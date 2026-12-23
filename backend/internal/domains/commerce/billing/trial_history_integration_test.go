package billing

import (
	"context"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
)

// The local trial history agrees with Stripe's rule: a subscription that never
// became trialing or active (incomplete, then incomplete_expired) and the
// cancellation recorded when it expired do not use up the trial. Anything that
// really started still does.
func TestNeverStartedSubscriptionLeavesNoTrialHistoryPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	promos := NewPromoCodeStore(pool, WithPromoProfileStore(profile.NewBillingProfileStore()))
	check := func(step string, want bool) {
		t.Helper()
		prior, err := repo.HasPriorPlanSubscription(ctx, profileID)
		if err != nil || prior != want {
			t.Fatalf("%s: HasPriorPlanSubscription = %v, %v; want %v", step, prior, err, want)
		}
		paid, err := promos.CustomerPaidBefore(ctx, profileID)
		if err != nil || paid != want {
			t.Fatalf("%s: CustomerPaidBefore = %v, %v; want %v", step, paid, err, want)
		}
	}
	event := func(status, previous string) {
		t.Helper()
		if _, err := pool.Exec(ctx, `
insert into billing.subscription_events
  (profile_id, status, previous_status, plan_id, stripe_subscription_id)
values ($1::uuid, $2, $3, 'pro', 'sub_inc')`, profileID, status, previous); err != nil {
			t.Fatal(err)
		}
	}

	// The first payment is declined: Stripe records an incomplete subscription.
	if err := repo.UpdateSubscription(ctx, profileID, "pro", "incomplete", "sub_inc", nil); err != nil {
		t.Fatal(err)
	}
	event("incomplete", "none")
	check("incomplete subscription on file", false)

	// 23 hours later it expires and the webhook clears it.
	event("canceled", "incomplete")
	if err := repo.ClearSubscription(ctx, profileID); err != nil {
		t.Fatal(err)
	}
	check("expired incomplete subscription", false)

	// A subscription that did start uses the trial, cancelled or not.
	event("canceled", "active")
	check("cancelled after it started", true)
}
