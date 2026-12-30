package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type cancellationWrite struct {
	subscriptionID string
	atPeriodEnd    bool
	cancelAt       *time.Time
}

// cancellingPlanStore records the cancellation each snapshot writes.
type cancellingPlanStore struct {
	switchingPlanStore
	writes []cancellationWrite
}

func (s *cancellingPlanStore) SaveSubscriptionCancellation(_ context.Context, _, subscriptionID string, atPeriodEnd bool, cancelAt *time.Time) error {
	s.writes = append(s.writes, cancellationWrite{subscriptionID, atPeriodEnd, cancelAt})
	return nil
}

// Cancelling in the portal leaves the subscription active until the period
// runs out. The snapshot has to keep that, or the member reads as renewing.
func TestSubscriptionSnapshotRecordsAScheduledCancellation(t *testing.T) {
	store := &cancellingPlanStore{switchingPlanStore: switchingPlanStore{scopedStore{state: proSubscriberState()}}}
	h := NewHandler(store, nil, config.Config{})

	sub := activeProSubscription("sub_plan")
	sub.CancelAtPeriodEnd = true
	sub.CancelAt = time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC).Unix()
	if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", sub, time.Time{}); err != nil {
		t.Fatal(err)
	}
	// Resumed in the portal: the next snapshot clears it.
	resumed := activeProSubscription("sub_plan")
	if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", resumed, time.Time{}); err != nil {
		t.Fatal(err)
	}
	// An add-on subscription ending says nothing about the plan.
	addon := &stripe.Subscription{
		ID: "sub_addon", Status: stripe.SubscriptionStatusActive, CancelAtPeriodEnd: true,
		Customer: &stripe.Customer{ID: "cus_1"}, Metadata: map[string]string{"profile_id": "profile-1"},
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{Price: &stripe.Price{ID: "price_addon"}}}},
	}
	if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", addon, time.Time{}); err != nil {
		t.Fatal(err)
	}

	if len(store.writes) != 2 {
		t.Fatalf("cancellation writes = %+v, want one per plan snapshot", store.writes)
	}
	first, second := store.writes[0], store.writes[1]
	if first.subscriptionID != "sub_plan" || !first.atPeriodEnd || first.cancelAt == nil ||
		!first.cancelAt.Equal(time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC)) {
		t.Fatalf("cancelled snapshot wrote %+v", first)
	}
	if second.atPeriodEnd || second.cancelAt != nil {
		t.Fatalf("resumed snapshot wrote %+v, want the cancellation cleared", second)
	}
}

func TestSubscriptionEndingOnlyForARunningPlanSubscription(t *testing.T) {
	periodEnd := time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC)
	cancelAt := time.Date(2027, 1, 15, 0, 0, 0, 0, time.UTC)
	for name, tc := range map[string]struct {
		state    *BillingState
		flag     bool
		wantDate *time.Time
	}{
		"cancel at period end": {&BillingState{SubscriptionStatus: "active", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &periodEnd, CancelAtPeriodEnd: true}, true, &periodEnd},
		"stripe date wins": {&BillingState{SubscriptionStatus: "trialing", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &periodEnd, CancelAtPeriodEnd: true, CancelAt: &cancelAt}, true, &cancelAt},
		"scheduled cancel without the flag": {&BillingState{SubscriptionStatus: "active", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &periodEnd, CancelAt: &cancelAt}, false, &cancelAt},
		"renewing": {&BillingState{SubscriptionStatus: "active", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &periodEnd}, false, nil},
		"gift": {&BillingState{SubscriptionStatus: "comp", CurrentPeriodEnd: &periodEnd,
			CancelAtPeriodEnd: true}, false, nil},
		"ended": {&BillingState{SubscriptionStatus: "canceled", StripeSubscriptionID: "sub_1",
			CancelAtPeriodEnd: true, CancelAt: &cancelAt}, false, nil},
		"no state": {nil, false, nil},
	} {
		flag, date := subscriptionEnding(tc.state)
		if flag != tc.flag || (date == nil) != (tc.wantDate == nil) || (date != nil && !date.Equal(*tc.wantDate)) {
			t.Fatalf("%s: subscriptionEnding = %v, %v; want %v, %v", name, flag, date, tc.flag, tc.wantDate)
		}
	}
}

// /api/billing/me carries the cancellation so the billing page can say when
// the plan ends instead of offering "Cancel plan" again.
func TestBillingMeReportsAPlanSetToEnd(t *testing.T) {
	viewer := &identitykit.Profile{ID: "55555555-5555-4555-8555-555555555555", PlanID: "pro", SubscriptionStatus: "active"}
	periodEnd := time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC)
	plans := []entitlement.Plan{
		{ID: "free", Name: "Free", Interval: "month", Visible: true, Active: true},
		{ID: "pro", Name: "Pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true},
	}
	read := func(state *BillingState) map[string]any {
		t.Helper()
		h := NewHandler(fakeHistoryStore{state: state, prior: true}, addonTestAuth{p: viewer}, checkoutEnabledConfig())
		WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("GET /api/billing/me = %d %s", rec.Code, rec.Body.String())
		}
		var body map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatal(err)
		}
		return body
	}

	ending := read(&BillingState{
		ProfileID: viewer.ID, PlanID: "pro", SubscriptionStatus: "active", StripeCustomerID: "cus_1",
		StripeSubscriptionID: "sub_1", CurrentPeriodEnd: &periodEnd, CancelAtPeriodEnd: true,
	})
	if ending["cancel_at_period_end"] != true || ending["cancel_at"] != "2026-12-01T10:31:00Z" {
		t.Fatalf("ending plan: cancel_at_period_end=%v cancel_at=%v", ending["cancel_at_period_end"], ending["cancel_at"])
	}

	renewing := read(&BillingState{
		ProfileID: viewer.ID, PlanID: "pro", SubscriptionStatus: "active", StripeCustomerID: "cus_1",
		StripeSubscriptionID: "sub_1", CurrentPeriodEnd: &periodEnd,
	})
	if renewing["cancel_at_period_end"] != false || renewing["cancel_at"] != nil {
		t.Fatalf("renewing plan: cancel_at_period_end=%v cancel_at=%v", renewing["cancel_at_period_end"], renewing["cancel_at"])
	}

	// A fully refunded current period reads past_due; /me has to say refunded,
	// or the page tells the member their card failed.
	refundedAt := time.Date(2026, 11, 16, 9, 0, 0, 0, time.UTC)
	refunded := read(&BillingState{
		ProfileID: viewer.ID, PlanID: "pro", SubscriptionStatus: "past_due", StripeCustomerID: "cus_1",
		StripeSubscriptionID: "sub_1", CurrentPeriodEnd: &refundedAt, AccessRevokedThrough: &periodEnd,
	})
	if refunded["refunded_period_end"] != "2026-12-01T10:31:00Z" {
		t.Fatalf("refunded plan: refunded_period_end=%v", refunded["refunded_period_end"])
	}
	if renewing["refunded_period_end"] != nil {
		t.Fatalf("renewing plan: refunded_period_end=%v", renewing["refunded_period_end"])
	}
}

// The refund marker outlives its period (it is cleared only when another
// subscription is recorded), so only a period that has not run past it counts.
func TestRefundedPlanPeriodEndOnlyForTheRefundedPeriod(t *testing.T) {
	through := time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC)
	refundedAt := time.Date(2026, 11, 16, 9, 0, 0, 0, time.UTC)
	renewedEnd := through.AddDate(0, 1, 0)
	for name, tc := range map[string]struct {
		state *BillingState
		want  *time.Time
	}{
		"refunded period": {&BillingState{SubscriptionStatus: "past_due", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &refundedAt, AccessRevokedThrough: &through}, &through},
		"renewed since": {&BillingState{SubscriptionStatus: "active", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &renewedEnd, AccessRevokedThrough: &through}, nil},
		"real dunning after a renewal": {&BillingState{SubscriptionStatus: "past_due", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &renewedEnd, AccessRevokedThrough: &through}, nil},
		"never refunded": {&BillingState{SubscriptionStatus: "past_due", StripeSubscriptionID: "sub_1",
			CurrentPeriodEnd: &refundedAt}, nil},
		"cleared plan": {&BillingState{SubscriptionStatus: "none", AccessRevokedThrough: &through,
			CurrentPeriodEnd: &refundedAt}, nil},
		"no state": {nil, nil},
	} {
		got := refundedPlanPeriodEnd(tc.state)
		if (got == nil) != (tc.want == nil) || (got != nil && !got.Equal(*tc.want)) {
			t.Fatalf("%s: refundedPlanPeriodEnd = %v, want %v", name, got, tc.want)
		}
	}
}

// Migration 344: the cancellation is stored on the plan subscription it
// belongs to, read back with the billing state, and dropped with the
// subscription.
func TestSubscriptionCancellationIsStoredAndClearedPostgres(t *testing.T) {
	repo, _, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	periodEnd := time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC)
	cancelAt := time.Date(2026, 12, 1, 10, 31, 0, 0, time.UTC)
	if err := repo.UpdateSubscriptionWithPriceBook(ctx, profileID, PlanPro, "active", "sub_plan", &periodEnd, PriceBookStandard, "month"); err != nil {
		t.Fatal(err)
	}
	read := func(step string) *BillingState {
		t.Helper()
		state, err := repo.GetByProfileID(ctx, profileID)
		if err != nil || state == nil {
			t.Fatalf("%s: GetByProfileID = %v, %v", step, state, err)
		}
		return state
	}
	if state := read("renewing"); state.CancelAtPeriodEnd || state.CancelAt != nil {
		t.Fatalf("a new subscription reads as ending: %+v", state)
	}

	// Another subscription (an add-on) cannot mark the plan as ending.
	if err := repo.SaveSubscriptionCancellation(ctx, profileID, "sub_addon", true, &cancelAt); err != nil {
		t.Fatal(err)
	}
	if state := read("add-on cancelled"); state.CancelAtPeriodEnd || state.CancelAt != nil {
		t.Fatalf("an add-on's cancellation marked the plan: %+v", state)
	}

	if err := repo.SaveSubscriptionCancellation(ctx, profileID, "sub_plan", true, &cancelAt); err != nil {
		t.Fatal(err)
	}
	state := read("plan cancelled")
	if !state.CancelAtPeriodEnd || state.CancelAt == nil || !state.CancelAt.Equal(cancelAt) {
		t.Fatalf("cancellation not stored: %+v", state)
	}
	if byCustomer, err := repo.GetByStripeCustomerID(ctx, "no-such-customer"); err != nil || byCustomer != nil {
		t.Fatalf("GetByStripeCustomerID(unknown) = %v, %v", byCustomer, err)
	}

	if err := repo.ClearSubscription(ctx, profileID); err != nil {
		t.Fatal(err)
	}
	if state := read("cleared"); state.CancelAtPeriodEnd || state.CancelAt != nil || state.StripeSubscriptionID != "" {
		t.Fatalf("a cleared subscription kept its cancellation: %+v", state)
	}
}

// Two writers ending one subscription (support's cancel, Stripe's deletion
// webhook) both reach the clear. Only the one that finds the subscription still
// on file is told it cleared it, so the "has ended" mail goes out once; another
// subscription id never clears the plan.
func TestClearPlanSubscriptionReportsOnlyTheWriterThatClearedItPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status, stripe_subscription_id, current_period_end, billing_interval, subscription_cancel_at_period_end)
values ($1::uuid, 'pro', 'active', 'sub_once', now() + interval '20 days', 'month', true)
on conflict (user_id) do update
set plan_id = 'pro', subscription_status = 'active', stripe_subscription_id = 'sub_once',
    current_period_end = now() + interval '20 days', billing_interval = 'month',
    subscription_cancel_at_period_end = true`, profileID); err != nil {
		t.Fatal(err)
	}
	if cleared, err := repo.ClearPlanSubscription(ctx, profileID, "sub_other"); err != nil || cleared {
		t.Fatalf("another subscription's clear = (%v, %v), want (false, nil)", cleared, err)
	}
	if state, err := repo.GetByProfileID(ctx, profileID); err != nil || state == nil ||
		state.StripeSubscriptionID != "sub_once" || state.PlanID != PlanPro {
		t.Fatalf("another subscription's clear touched the plan: %+v err=%v", state, err)
	}
	if cleared, err := repo.ClearPlanSubscription(ctx, profileID, "sub_once"); err != nil || !cleared {
		t.Fatalf("first clear = (%v, %v), want (true, nil)", cleared, err)
	}
	if cleared, err := repo.ClearPlanSubscription(ctx, profileID, "sub_once"); err != nil || cleared {
		t.Fatalf("second clear = (%v, %v), want (false, nil): only one writer may confirm", cleared, err)
	}
	state, err := repo.GetByProfileID(ctx, profileID)
	if err != nil || state == nil {
		t.Fatalf("GetByProfileID = %v, %v", state, err)
	}
	if state.PlanID != PlanFree || state.SubscriptionStatus != "none" || state.StripeSubscriptionID != "" ||
		state.CurrentPeriodEnd != nil || state.CancelAtPeriodEnd {
		t.Fatalf("after clear: %+v", state)
	}
}
