//go:build integration

package billing

import (
	"context"
	"testing"
	"time"
)

// Refunding the charge that paid for the current period ends access, but Stripe
// still calls the subscription active, so the next sync used to write it back.
// The recorded marker holds the refunded period shut and nothing else.
func TestRefundedPeriodStaysRevokedAcrossSyncsPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	periodEnd := time.Now().UTC().Add(10 * 24 * time.Hour).Truncate(time.Second)

	reset := func() {
		t.Helper()
		if _, err := pool.Exec(ctx, `
update billing.accounts
set plan_id='pro', subscription_status='active', stripe_subscription_id='sub_refunded',
    current_period_end=$2, access_revoked_through=null
where user_id=$1::uuid`, profileID, periodEnd); err != nil {
			t.Fatal(err)
		}
	}
	state := func() (status string, end time.Time) {
		t.Helper()
		if err := pool.QueryRow(ctx,
			`select subscription_status, current_period_end from billing.accounts where user_id=$1::uuid`, profileID,
		).Scan(&status, &end); err != nil {
			t.Fatal(err)
		}
		return status, end
	}
	// The two writers every sync goes through.
	syncs := map[string]func(plan, status, sub string, end time.Time) error{
		"UpdateSubscription": func(plan, status, sub string, end time.Time) error {
			return repo.UpdateSubscription(ctx, profileID, plan, status, sub, &end)
		},
		"UpdateSubscriptionWithPriceBook": func(plan, status, sub string, end time.Time) error {
			return repo.UpdateSubscriptionWithPriceBook(ctx, profileID, plan, status, sub, &end, "standard", "month")
		},
	}

	for name, sync := range syncs {
		t.Run(name, func(t *testing.T) {
			reset()
			if err := repo.RevokePeriodAccess(ctx, profileID, periodEnd); err != nil {
				t.Fatal(err)
			}
			// The refund's own write.
			now := time.Now().UTC()
			if err := repo.UpdateSubscription(ctx, profileID, "pro", "past_due", "sub_refunded", &now); err != nil {
				t.Fatal(err)
			}

			// Stripe says active for the same period: the refund must hold.
			if err := sync("pro", "active", "sub_refunded", periodEnd); err != nil {
				t.Fatal(err)
			}
			if status, end := state(); status != "past_due" || end.After(time.Now().Add(time.Second)) {
				t.Fatalf("same-period sync gave back the refunded period: %s until %v", status, end)
			}
			if err := sync("pro", "trialing", "sub_refunded", periodEnd); err != nil {
				t.Fatal(err)
			}
			if status, _ := state(); status != "past_due" {
				t.Fatalf("a trialing report reopened the refunded period: %s", status)
			}

			// Anything that is a new purchase, or a real end, takes effect.
			for label, c := range map[string]struct {
				plan, status, sub string
				end               time.Time
				want              string
			}{
				"renewal":      {"pro", "active", "sub_refunded", periodEnd.Add(30 * 24 * time.Hour), "active"},
				"plan change":  {"starter", "active", "sub_refunded", periodEnd, "active"},
				"new sub":      {"pro", "active", "sub_new", periodEnd, "active"},
				"cancellation": {"pro", "canceled", "sub_refunded", periodEnd, "canceled"},
			} {
				// Put the refunded state back before each case.
				if _, err := pool.Exec(ctx, `
update billing.accounts set plan_id='pro', subscription_status='past_due',
  stripe_subscription_id='sub_refunded', current_period_end=now() where user_id=$1::uuid`, profileID); err != nil {
					t.Fatal(err)
				}
				if err := sync(c.plan, c.status, c.sub, c.end); err != nil {
					t.Fatal(err)
				}
				if status, _ := state(); status != c.want {
					t.Errorf("%s: status = %s, want %s", label, status, c.want)
				}
			}

			// A new subscription is synced more than once (created, checkout,
			// renewals, reconciler). The marker belonged to the refunded one, so
			// the second write must not re-revoke the new paid plan.
			if _, err := pool.Exec(ctx, `
update billing.accounts set plan_id='pro', subscription_status='past_due',
  stripe_subscription_id='sub_refunded', current_period_end=now() where user_id=$1::uuid`, profileID); err != nil {
				t.Fatal(err)
			}
			for i := 0; i < 2; i++ {
				if err := sync("pro", "active", "sub_next", periodEnd); err != nil {
					t.Fatal(err)
				}
				if status, _ := state(); status != "active" {
					t.Fatalf("sync %d of a new subscription re-revoked it: %s", i+1, status)
				}
			}
		})
	}
}
