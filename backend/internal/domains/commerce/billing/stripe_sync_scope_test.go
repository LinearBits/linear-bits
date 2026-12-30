package billing

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type accessInvalidationAuth struct{ profileIDs []string }

func (a *accessInvalidationAuth) ProfileFromRequest(
	context.Context,
	*http.Request,
) (*identitykit.Profile, int, string) {
	return nil, http.StatusUnauthorized, "missing session"
}

func (a *accessInvalidationAuth) InvalidateAuthCache(profileID string) {
	a.profileIDs = append(a.profileIDs, profileID)
}

// scopedStore records plan writes so the tests below can assert that a webhook
// about a *different* subscription never touches the profile's plan row.
type scopedStore struct {
	state        *BillingState
	updates      []scopedUpdate
	clearedCalls int
}

type scopedUpdate struct {
	profileID      string
	planID         string
	status         string
	subscriptionID string
	// periodEnd is what the write persisted. Access is decided from the pair
	// (status, periodEnd), so a test that cannot see it cannot see the effect.
	periodEnd *time.Time
}

func (s *scopedStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return s.state, nil
}

func (s *scopedStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	return s.state, nil
}

func (s *scopedStore) SaveStripeCustomerID(context.Context, string, string) error { return nil }

func (s *scopedStore) UpdateSubscription(_ context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time) error {
	s.updates = append(s.updates, scopedUpdate{profileID, planID, status, subscriptionID, periodEnd})
	return nil
}

func (s *scopedStore) ClearSubscription(context.Context, string) error {
	s.clearedCalls++
	if s.state != nil {
		s.state.PlanID = PlanFree
		s.state.SubscriptionStatus = "none"
		s.state.StripeSubscriptionID = ""
		s.state.PriceBook = PriceBookStandard
	}
	return nil
}

func (s *scopedStore) WebhookEventProcessed(context.Context, string) (bool, error) {
	return false, nil
}

func (s *scopedStore) TryRecordWebhookEvent(context.Context, string, string, string) (bool, error) {
	return true, nil
}

func (s *scopedStore) MarkWebhookEventProcessed(context.Context, string, string) error { return nil }

func (s *scopedStore) ReleaseWebhookEvent(context.Context, string, string) error { return nil }
func (s *scopedStore) ShouldApplySubscriptionEvent(context.Context, string, time.Time) (bool, error) {
	return true, nil
}
func (s *scopedStore) MarkSubscriptionEventApplied(context.Context, string, time.Time) error {
	return nil
}

func scopedRequest() *http.Request {
	return httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
}

func proSubscriberState() *BillingState {
	end := time.Now().Add(20 * 24 * time.Hour).UTC()
	return &BillingState{
		ProfileID:            "profile-1",
		PlanID:               PlanPro,
		SubscriptionStatus:   "active",
		StripeSubscriptionID: "sub_plan",
		StripeCustomerID:     "cus_1",
		CurrentPeriodEnd:     &end,
	}
}

// Server-side gates (content paywalls, premium operations) read plan and status
// from the profile the auth layer caches for 30s, while /api/billing/me re-reads
// the row. They only agree because every billing write invalidates that cache —
// so a downgrade webhook that skipped the invalidation would leave paid content
// open to a cancelled account until the entry expired.
func TestSubscriptionDowngradeInvalidatesCachedProfileAccess(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	auth := &accessInvalidationAuth{}
	h := NewHandler(store, auth, config.Config{})

	canceled := &stripe.Subscription{
		ID:       "sub_plan",
		Status:   stripe.SubscriptionStatusCanceled,
		Customer: &stripe.Customer{ID: "cus_1"},
		Items: &stripe.SubscriptionItemList{
			Data: []*stripe.SubscriptionItem{
				{Price: &stripe.Price{ID: "price_pro"}},
			},
		},
	}

	if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", canceled, time.Time{}); err != nil {
		t.Fatalf("applySubscriptionForProfile: %v", err)
	}
	if len(auth.profileIDs) != 1 || auth.profileIDs[0] != "profile-1" {
		t.Fatalf("cancellation invalidations=%v want [profile-1] — gates would serve a stale paid plan",
			auth.profileIDs)
	}
}

// A subscription whose prices map to no plan and whose metadata carries no
// plan_id must not rewrite a paying profile's plan to free.
func TestApplySubscriptionKeepsPlanForNonPlanSubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{})

	addon := &stripe.Subscription{
		ID:       "sub_addon",
		Status:   stripe.SubscriptionStatusActive,
		Customer: &stripe.Customer{ID: "cus_1"},
		Items: &stripe.SubscriptionItemList{
			Data: []*stripe.SubscriptionItem{
				{Price: &stripe.Price{ID: "price_unknown_addon"}},
			},
		},
	}

	if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", addon, time.Time{}); err != nil {
		t.Fatalf("applySubscriptionForProfile: %v", err)
	}

	for _, u := range store.updates {
		if u.planID == PlanFree {
			t.Fatalf("non-plan subscription downgraded the profile to free: %+v", u)
		}
	}
}

// The same webhook must not clear the plan either.
func TestClearSubscriptionIgnoresOtherSubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{})

	deleted := &stripe.Subscription{
		ID:       "sub_addon",
		Customer: &stripe.Customer{ID: "cus_1"},
		Metadata: map[string]string{"profile_id": "profile-1"},
	}

	if err := h.clearSubscription(scopedRequest(), deleted); err != nil {
		t.Fatalf("clearSubscription: %v", err)
	}
	if store.clearedCalls != 0 {
		t.Fatalf("clearSubscription cleared the plan for an unrelated subscription (%d calls)", store.clearedCalls)
	}
}

// A gifted (comp) Pro has no plan subscription recorded; cancelling an add-on
// bought on top of it must not clear the gift to Free.
func TestClearSubscriptionKeepsCompPlanWithNoRecordedSubscription(t *testing.T) {
	state := proSubscriberState()
	state.SubscriptionStatus = "comp"
	state.StripeSubscriptionID = ""
	store := &scopedStore{state: state}
	h := NewHandler(store, nil, config.Config{})

	deleted := &stripe.Subscription{
		ID:       "sub_addon",
		Customer: &stripe.Customer{ID: "cus_1"},
		Metadata: map[string]string{"profile_id": "profile-1"},
	}

	if err := h.clearSubscription(scopedRequest(), deleted); err != nil {
		t.Fatalf("clearSubscription: %v", err)
	}
	if store.clearedCalls != 0 {
		t.Fatalf("add-on cancel cleared a comp plan (%d calls)", store.clearedCalls)
	}
}

// Deleting the subscription that actually backs the plan still clears it.
func TestClearSubscriptionClearsRecordedSubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{})

	deleted := &stripe.Subscription{
		ID:       "sub_plan",
		Customer: &stripe.Customer{ID: "cus_1"},
		Metadata: map[string]string{"profile_id": "profile-1"},
	}

	if err := h.clearSubscription(scopedRequest(), deleted); err != nil {
		t.Fatalf("clearSubscription: %v", err)
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearSubscription did not clear the recorded plan subscription (%d calls)", store.clearedCalls)
	}
	if store.state.StripeSubscriptionID != "" || billingStateCanOpenPortal(store.state) {
		t.Fatalf("cleared subscription retained portal eligibility: %+v", store.state)
	}
}

// A failed invoice on an unrelated subscription must not suspend the plan.
func TestMarkInvoicePastDueIgnoresOtherSubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{})

	inv := &stripe.Invoice{
		ID:       "in_1",
		Customer: &stripe.Customer{ID: "cus_1"},
		Parent: &stripe.InvoiceParent{
			SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
				Subscription: &stripe.Subscription{ID: "sub_addon"},
			},
		},
	}

	if err := h.markInvoicePastDue(scopedRequest(), inv); err != nil {
		t.Fatalf("markInvoicePastDue: %v", err)
	}
	for _, u := range store.updates {
		if u.status == "past_due" {
			t.Fatalf("unrelated invoice failure suspended the plan: %+v", u)
		}
	}
}

// A failed invoice on the plan subscription still moves it to past_due.
func TestMarkInvoicePastDueAppliesToPlanSubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	auth := &accessInvalidationAuth{}
	h := NewHandler(store, auth, config.Config{})

	inv := &stripe.Invoice{
		ID:       "in_2",
		Customer: &stripe.Customer{ID: "cus_1"},
		Parent: &stripe.InvoiceParent{
			SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
				Subscription: &stripe.Subscription{ID: "sub_plan"},
			},
		},
	}

	if err := h.markInvoicePastDue(scopedRequest(), inv); err != nil {
		t.Fatalf("markInvoicePastDue: %v", err)
	}
	found := false
	for _, u := range store.updates {
		if u.status == "past_due" {
			found = true
		}
	}
	if !found {
		t.Fatal("plan-subscription invoice failure did not move the plan to past_due")
	}
	if len(auth.profileIDs) != 1 || auth.profileIDs[0] != "profile-1" {
		t.Fatalf("billing downgrade invalidations=%v want [profile-1]", auth.profileIDs)
	}
}

func TestMarkInvoicePastDueRecordsSubscriptionTransition(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	spy := &supportOpsStoreSpy{}
	h := NewHandler(store, nil, config.Config{})
	WithSupportOpsStore(spy)(h)

	inv := &stripe.Invoice{
		ID:       "in_transition",
		Customer: &stripe.Customer{ID: "cus_1"},
		Parent: &stripe.InvoiceParent{
			SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
				Subscription: &stripe.Subscription{ID: "sub_plan"},
			},
		},
	}
	if err := h.markInvoicePastDue(scopedRequest(), inv); err != nil {
		t.Fatalf("markInvoicePastDue: %v", err)
	}
	if len(spy.subEvents) != 1 {
		t.Fatalf("subEvents = %+v, want 1 transition event", spy.subEvents)
	}
	ev := spy.subEvents[0]
	if ev.ProfileID != "profile-1" || ev.PreviousStatus != "active" || ev.Status != "past_due" || ev.StripeSubscriptionID != "sub_plan" {
		t.Fatalf("unexpected transition event: %+v", ev)
	}
}

func TestDeletedPlanSubscriptionInvalidatesProfileAccess(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	auth := &accessInvalidationAuth{}
	h := NewHandler(store, auth, config.Config{})
	deleted := &stripe.Subscription{
		ID:       "sub_plan",
		Customer: &stripe.Customer{ID: "cus_1"},
		Metadata: map[string]string{"profile_id": "profile-1"},
	}

	if err := h.clearSubscriptionForEvent(scopedRequest(), deleted, time.Time{}); err != nil {
		t.Fatal(err)
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearedCalls=%d want 1", store.clearedCalls)
	}
	if len(auth.profileIDs) != 1 || auth.profileIDs[0] != "profile-1" {
		t.Fatalf("billing clear invalidations=%v want [profile-1]", auth.profileIDs)
	}
}

// A free profile that buys only an add-on must not have that subscription
// recorded as its plan subscription — doing so made every later plan checkout
// fail with 409 already-subscribed.
func TestApplySubscriptionKeepsPlanRowEmptyForAddonOnlyProfile(t *testing.T) {
	store := &scopedStore{state: &BillingState{
		ProfileID:        "profile-1",
		PlanID:           PlanFree,
		StripeCustomerID: "cus_1",
	}}
	h := NewHandler(store, nil, config.Config{})

	addon := &stripe.Subscription{
		ID:       "sub_addon",
		Status:   stripe.SubscriptionStatusActive,
		Customer: &stripe.Customer{ID: "cus_1"},
		Items: &stripe.SubscriptionItemList{
			Data: []*stripe.SubscriptionItem{
				{Price: &stripe.Price{ID: "price_unknown_addon"}},
			},
		},
	}

	if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", addon, time.Time{}); err != nil {
		t.Fatalf("applySubscriptionForProfile: %v", err)
	}
	for _, u := range store.updates {
		if u.subscriptionID == "sub_addon" {
			t.Fatalf("add-on subscription was recorded as the plan subscription: %+v", u)
		}
	}
}

func TestApplySubscriptionSkipsHydrationWhenMetadataHasProfile(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{})
	sub := &stripe.Subscription{
		ID:       "sub_addon",
		Status:   stripe.SubscriptionStatusActive,
		Customer: &stripe.Customer{ID: "cus_1"},
		Metadata: map[string]string{"profile_id": "profile-1"},
		Items: &stripe.SubscriptionItemList{
			Data: []*stripe.SubscriptionItem{
				{Price: &stripe.Price{ID: "price_unknown_addon"}},
			},
		},
	}
	if err := h.applySubscription(scopedRequest(), sub, time.Time{}); err != nil {
		t.Fatalf("applySubscription hydrated Stripe despite metadata profile_id: %v", err)
	}
}

// switchingPlanStore is scopedStore whose plan writes land on its state, so a
// test can see which subscription the profile ends up recording.
type switchingPlanStore struct{ scopedStore }

func (s *switchingPlanStore) UpdateSubscription(ctx context.Context, profileID, planID, status, subscriptionID string, periodEnd *time.Time) error {
	_ = s.scopedStore.UpdateSubscription(ctx, profileID, planID, status, subscriptionID, periodEnd)
	s.state.PlanID, s.state.SubscriptionStatus = planID, status
	if subscriptionID != "" {
		s.state.StripeSubscriptionID = subscriptionID
	}
	return nil
}

func activeProSubscription(id string) *stripe.Subscription {
	return &stripe.Subscription{
		ID:       id,
		Status:   stripe.SubscriptionStatusActive,
		Customer: &stripe.Customer{ID: "cus_1"},
		Metadata: map[string]string{"profile_id": "profile-1", "plan_id": PlanPro},
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{
			{Price: &stripe.Price{ID: "price_pro"}, CurrentPeriodEnd: time.Now().Add(30 * 24 * time.Hour).Unix()},
		}},
	}
}

// Two Checkouts opened before either completed both start a plan subscription.
// The second one taking over a profile whose first is still billing is a
// double charge nobody else would notice, so it pages.
func TestSecondBillingPlanSubscriptionPagesTheOperator(t *testing.T) {
	for name, tc := range map[string]struct {
		state     *BillingState
		incoming  string
		wantAlert bool
	}{
		"second live subscription":      {proSubscriberState(), "sub_duplicate", true},
		"same subscription renewing":    {proSubscriberState(), "sub_plan", false},
		"first subscription after none": {&BillingState{ProfileID: "profile-1", PlanID: PlanFree, SubscriptionStatus: "none"}, "sub_new", false},
		"resubscribe after cancel": {&BillingState{
			ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "canceled", StripeSubscriptionID: "sub_old",
		}, "sub_new", false},
	} {
		t.Run(name, func(t *testing.T) {
			store := &switchingPlanStore{scopedStore{state: tc.state}}
			h := NewHandler(store, nil, config.Config{})
			sink := &capturingAlertSink{}
			WithAlertSink(sink)(h)

			if err := h.applySubscriptionForProfile(scopedRequest(), "profile-1", activeProSubscription(tc.incoming), time.Time{}); err != nil {
				t.Fatal(err)
			}
			if store.state.StripeSubscriptionID != tc.incoming {
				t.Fatalf("recorded subscription = %q, want %q", store.state.StripeSubscriptionID, tc.incoming)
			}
			if !tc.wantAlert {
				if len(sink.keys) != 0 {
					t.Fatalf("unexpected alerts: %v", sink.keys)
				}
				return
			}
			if len(sink.keys) != 1 || sink.keys[0] != "billing.duplicate_subscription.profile-1" || sink.severity[0] != "critical" {
				t.Fatalf("alerts = %v / %v", sink.keys, sink.severity)
			}
			if !strings.Contains(sink.messages[0], "sub_plan") || !strings.Contains(sink.messages[0], "sub_duplicate") {
				t.Fatalf("message must name both subscriptions: %q", sink.messages[0])
			}
		})
	}
}
