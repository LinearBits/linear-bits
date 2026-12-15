package entitlement

import (
	"context"
	"testing"
	"time"
)

// Add-on access mirrors the plan's dunning rule, so it inherited the plan's
// unbounded grace: Stripe advances the period on an unpaid renewal and the
// add-on stayed open for the whole unpaid period. Migration 347 caps an
// add-on item's period end at 14 days after it entered past_due/unpaid,
// through the same upsert the webhook uses.
func TestAddonPastDueAccessEndsFourteenDaysAfterDunningStartsPostgres(t *testing.T) {
	e, profileID, ctx := tokenIntegrationEngine(t)
	c := seedOfferRevocationCatalog(t, e, ctx, profileID)
	const day = 24 * time.Hour
	upsert := func(status string, end time.Duration) {
		t.Helper()
		at := time.Now().UTC().Add(end)
		if err := e.UpsertSubscriptionItem(ctx, SubscriptionItem{
			ProfileID: profileID, OfferID: c.addon, Quantity: 1,
			StripeSubscriptionID: "sub_addon_dunning", StripeSubscriptionItemID: "si_addon_dunning",
			Status: status, CurrentPeriodEnd: &at,
		}); err != nil {
			t.Fatal(err)
		}
	}
	open := func() bool {
		t.Helper()
		items, err := e.ListActiveAddons(ctx, profileID)
		if err != nil {
			t.Fatal(err)
		}
		for _, item := range items {
			if item.OfferID == c.addon {
				return true
			}
		}
		return false
	}
	storedEnd := func() time.Time {
		t.Helper()
		var end time.Time
		if err := e.db.Pool().QueryRow(context.Background(), `
select current_period_end from billing.subscription_items where profile_id = $1::uuid and offer_id = $2`,
			profileID, c.addon).Scan(&end); err != nil {
			t.Fatal(err)
		}
		return end
	}

	upsert("active", 30*day)
	upsert("past_due", 60*day)
	if !open() {
		t.Fatal("inside the 14 days the add-on must stay open")
	}
	if got := storedEnd(); got.Sub(time.Now().Add(14*day)).Abs() > time.Minute {
		t.Fatalf("past_due add-on period end = %v, want 14 days out, not the unpaid period", got)
	}
	if _, err := e.db.Pool().Exec(ctx, `
update billing.subscription_items set past_due_since = now() - interval '15 days'
where profile_id = $1::uuid and offer_id = $2`, profileID, c.addon); err != nil {
		t.Fatal(err)
	}
	upsert("unpaid", 90*day)
	if open() {
		t.Fatal("15 days into dunning the add-on is still open")
	}
	upsert("active", 30*day)
	if !open() || storedEnd().Sub(time.Now().Add(30*day)).Abs() > time.Minute {
		t.Fatalf("paid again: open=%v end=%v", open(), storedEnd())
	}
}
