package billing

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func TestLegacyInvoiceSubscriptionID(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		want string
	}{
		{"bare id", `{"id":"in_1","subscription":"sub_legacy"}`, "sub_legacy"},
		{"expanded", `{"id":"in_1","subscription":{"id":"sub_obj","object":"subscription"}}`, "sub_obj"},
		{"null", `{"id":"in_1","subscription":null}`, ""},
		{"absent", `{"id":"in_1"}`, ""},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := legacyInvoiceSubscriptionID(json.RawMessage(tc.raw)); got != tc.want {
				t.Fatalf("got %q want %q", got, tc.want)
			}
		})
	}
}

func TestInvoicePaymentFailedUsesLegacySubscription(t *testing.T) {
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{}) // no secret → no live invoice.Get
	raw, err := json.Marshal(map[string]any{
		"id":           "in_legacy",
		"object":       "invoice",
		"customer":     "cus_1",
		"subscription": "sub_plan",
	})
	if err != nil {
		t.Fatal(err)
	}
	event := stripe.Event{
		ID:   "evt_inv",
		Type: "invoice.payment_failed",
		Data: &stripe.EventData{Raw: raw},
	}
	code, err := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), event)
	if err != nil || code != 0 {
		t.Fatalf("applyWebhookEvent = (%d, %v)", code, err)
	}
	found := false
	for _, u := range store.updates {
		if u.status == "past_due" {
			found = true
		}
	}
	if !found {
		t.Fatalf("legacy subscription invoice did not past-due plan: %+v", store.updates)
	}
}

func TestSubscriptionPeriodEndPrefersPlanPriceItem(t *testing.T) {
	h := withProPriceCatalog(NewHandler(&scopedStore{}, nil, config.Config{}))
	addonEnd := time.Unix(1000, 0).UTC()
	planEnd := time.Unix(2000, 0).UTC()
	sub := &stripe.Subscription{
		ID: "sub_1",
		Items: &stripe.SubscriptionItemList{
			Data: []*stripe.SubscriptionItem{
				{CurrentPeriodEnd: addonEnd.Unix(), Price: &stripe.Price{ID: "price_addon"}},
				{CurrentPeriodEnd: planEnd.Unix(), Price: &stripe.Price{ID: "price_pro"}},
			},
		},
	}
	got := h.subscriptionPeriodEnd(httptest.NewRequest(http.MethodPost, "/", nil), sub)
	if got == nil || !got.Equal(planEnd) {
		t.Fatalf("periodEnd=%v want %v", got, planEnd)
	}
}

func TestPaidSubscriptionCheckoutMissingSubErrors(t *testing.T) {
	h := newTestHandler()
	err := h.applyCheckoutSession(httptest.NewRequest(http.MethodPost, "/", nil), &stripe.CheckoutSession{
		ID:                "cs_paid",
		Mode:              stripe.CheckoutSessionModeSubscription,
		PaymentStatus:     stripe.CheckoutSessionPaymentStatusPaid,
		ClientReferenceID: "profile-1",
		Metadata:          map[string]string{"plan_id": "pro"},
	})
	if err == nil {
		t.Fatal("expected error for subscription checkout without subscription id")
	}
}

func TestResolveResyncSubscriptionIDFromBody(t *testing.T) {
	h := NewHandler(&scopedStore{state: &BillingState{ProfileID: "p1"}}, nil, config.Config{})
	id, err := h.resolveResyncSubscriptionID(
		httptest.NewRequest(http.MethodPost, "/", nil),
		&BillingState{ProfileID: "p1"},
		adminResyncRequest{SubscriptionID: "sub_from_body"},
	)
	if err != nil || id != "sub_from_body" {
		t.Fatalf("id=%q err=%v", id, err)
	}
}

func TestResolveResyncSubscriptionIDRequiresHint(t *testing.T) {
	h := withProPriceCatalog(NewHandler(&scopedStore{}, nil, config.Config{}))
	_, err := h.resolveResyncSubscriptionID(
		httptest.NewRequest(http.MethodPost, "/", nil),
		&BillingState{ProfileID: "p1"},
		adminResyncRequest{},
	)
	if err == nil {
		t.Fatal("expected conflict when no subscription ids available")
	}
}

func TestAttachInvoiceSubscriptionNoopWhenPresent(t *testing.T) {
	inv := &stripe.Invoice{
		Parent: &stripe.InvoiceParent{
			SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
				Subscription: &stripe.Subscription{ID: "sub_existing"},
			},
		},
	}
	attachInvoiceSubscription(inv, "sub_other")
	if got := invoiceSubscriptionID(inv); got != "sub_existing" {
		t.Fatalf("got %q", got)
	}
}

// stripeAPIDown answers every Stripe call with a server error, so a refresh
// fails the same way on every machine instead of reaching the live API.
func stripeAPIDown(t *testing.T) {
	t.Helper()
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, `{"error":{"type":"api_error","message":"unavailable"}}`, http.StatusInternalServerError)
	}))
}

func TestChargeRefundRefreshFailureRetriesWithoutPI(t *testing.T) {
	stripeAPIDown(t)
	h := NewHandler(&scopedStore{}, nil, config.Config{StripeSecretKey: "sk_test"})
	raw, err := json.Marshal(map[string]any{
		"id":     "ch_thin",
		"object": "charge",
	})
	if err != nil {
		t.Fatal(err)
	}
	event := stripe.Event{
		ID:   "evt_refund",
		Type: "charge.refunded",
		Data: &stripe.EventData{Raw: raw},
	}
	// refreshCharge fails against the stubbed Stripe API; without a
	// PaymentIntent hint the handler must fail closed so Stripe retries.
	code, applyErr := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), event)
	if code != http.StatusBadGateway || applyErr == nil {
		t.Fatalf("applyWebhookEvent = (%d, %v); want 502 + error", code, applyErr)
	}
}

func TestDeletedSubscriptionRefreshFailureRetriesWithoutHints(t *testing.T) {
	stripeAPIDown(t)
	h := NewHandler(&scopedStore{}, nil, config.Config{StripeSecretKey: "sk_test"})
	raw, err := json.Marshal(map[string]any{
		"id":     "sub_thin",
		"object": "subscription",
	})
	if err != nil {
		t.Fatal(err)
	}
	event := stripe.Event{
		ID:   "evt_del",
		Type: "customer.subscription.deleted",
		Data: &stripe.EventData{Raw: raw},
	}
	code, applyErr := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), event)
	if code != http.StatusBadGateway || applyErr == nil {
		t.Fatalf("applyWebhookEvent = (%d, %v); want 502 + error", code, applyErr)
	}
}

func TestSubscriptionHasClearHints(t *testing.T) {
	if subscriptionHasClearHints(&stripe.Subscription{ID: "sub_1"}) {
		t.Fatal("id-only should not count as clear hints")
	}
	if !subscriptionHasClearHints(&stripe.Subscription{
		ID:       "sub_1",
		Customer: &stripe.Customer{ID: "cus_1"},
	}) {
		t.Fatal("customer id should count")
	}
	if !subscriptionHasClearHints(&stripe.Subscription{
		ID:       "sub_1",
		Metadata: map[string]string{"profile_id": "p1"},
	}) {
		t.Fatal("profile metadata should count")
	}
}

func TestChargeHasRevokeHints(t *testing.T) {
	if chargeHasRevokeHints(&stripe.Charge{ID: "ch_1"}) {
		t.Fatal("id-only charge should not revoke without PI")
	}
	if !chargeHasRevokeHints(&stripe.Charge{
		ID:            "ch_1",
		PaymentIntent: &stripe.PaymentIntent{ID: "pi_1"},
	}) {
		t.Fatal("payment intent should count")
	}
}

func TestAssertResyncSubscriptionOwned(t *testing.T) {
	h := withProPriceCatalog(NewHandler(&scopedStore{}, nil, config.Config{}))
	state := &BillingState{ProfileID: "p1", StripeCustomerID: "cus_1"}
	if err := h.assertResyncSubscriptionOwned(state, &stripe.Subscription{
		ID:       "sub_1",
		Customer: &stripe.Customer{ID: "cus_other"},
	}); err == nil {
		t.Fatal("expected ownership conflict")
	}
	if err := h.assertResyncSubscriptionOwned(state, &stripe.Subscription{
		ID:       "sub_1",
		Metadata: map[string]string{"profile_id": "p2"},
	}); err == nil {
		t.Fatal("expected profile metadata conflict")
	}
	if err := h.assertResyncSubscriptionOwned(state, &stripe.Subscription{
		ID:       "sub_1",
		Customer: &stripe.Customer{ID: "cus_1"},
	}); err != nil {
		t.Fatalf("same customer should pass: %v", err)
	}
	if err := h.assertResyncSubscriptionOwned(
		&BillingState{ProfileID: "p1"},
		&stripe.Subscription{ID: "sub_unowned", Customer: &stripe.Customer{ID: "cus_other"}},
	); err == nil {
		t.Fatal("unbound target accepted a metadata-less subscription")
	}
	if err := h.assertResyncSubscriptionOwned(
		&BillingState{ProfileID: "p1"},
		&stripe.Subscription{ID: "sub_owned", Metadata: map[string]string{"profile_id": "p1"}},
	); err != nil {
		t.Fatalf("matching profile metadata should prove ownership: %v", err)
	}
}

func TestValidateResyncCheckoutOwnership(t *testing.T) {
	state := &BillingState{ProfileID: "p1"}
	if err := validateResyncCheckoutOwnership(state, &stripe.CheckoutSession{
		ID:                "cs_owned",
		ClientReferenceID: "p1",
		Customer:          &stripe.Customer{ID: "cus_1"},
	}); err != nil {
		t.Fatalf("matching profile checkout should pass: %v", err)
	}
	if err := validateResyncCheckoutOwnership(state, &stripe.CheckoutSession{
		ID:       "cs_unowned",
		Customer: &stripe.Customer{ID: "cus_1"},
	}); err == nil {
		t.Fatal("metadata-less checkout was attached to an unbound target")
	}
	if err := validateResyncCheckoutOwnership(state, &stripe.CheckoutSession{
		ID:                "cs_wrong",
		ClientReferenceID: "p2",
		Customer:          &stripe.Customer{ID: "cus_1"},
	}); err == nil {
		t.Fatal("cross-profile checkout was accepted")
	}
}

// withProPriceCatalog gives h a catalog whose Standard Pro month cycle is
// Stripe price "price_pro", the only way a webhook price resolves to Pro.
func withProPriceCatalog(h *Handler) *Handler {
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{{
		ID: PlanPro, Visible: true, Active: true,
		Prices: []entitlement.PlanPrice{{
			PriceBook: PriceBookStandard, Interval: IntervalMonth, PriceCents: 1700,
			Currency: "usd", StripePriceID: "price_pro", Active: true, Visible: true,
		}},
	}}))(h)
	return h
}
