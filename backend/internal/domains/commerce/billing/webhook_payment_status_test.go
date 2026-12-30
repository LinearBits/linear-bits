package billing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

func checkoutEvent(t *testing.T, eventType stripe.EventType, sess *stripe.CheckoutSession) stripe.Event {
	t.Helper()
	raw, err := json.Marshal(sess)
	if err != nil {
		t.Fatal(err)
	}
	return stripe.Event{ID: "evt_test", Type: eventType, Data: &stripe.EventData{Raw: raw}}
}

func creditPackSession(status stripe.CheckoutSessionPaymentStatus) *stripe.CheckoutSession {
	return &stripe.CheckoutSession{
		ID:                "cs_test_async",
		Mode:              stripe.CheckoutSessionModePayment,
		PaymentStatus:     status,
		ClientReferenceID: "profile-abc",
		Metadata: map[string]string{
			"kind":       "credit_pack",
			"profile_id": "profile-abc",
			"pack_id":    "pack_50",
			"credits":    "50",
		},
	}
}

// TestUnpaidCheckoutSessionIsNotFulfilled guards the free-goods hole: delayed
// payment methods complete the session before the money arrives, so fulfilling
// on completed alone granted credits for a payment that may never clear.
func TestUnpaidCheckoutSessionIsNotFulfilled(t *testing.T) {
	h := newTestHandler()
	r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)

	event := checkoutEvent(t, "checkout.session.completed",
		creditPackSession(stripe.CheckoutSessionPaymentStatusUnpaid))
	code, err := h.applyWebhookEvent(r, event)
	if err != nil || code != 0 {
		t.Fatalf("applyWebhookEvent = (%d, %v), want the event acknowledged", code, err)
	}
}

// TestAsyncPaymentSucceededFulfils is the other half: once the delayed payment
// clears, the event is applied (pad ACKs; credits are fulfilled on Jobs).
func TestAsyncPaymentSucceededFulfils(t *testing.T) {
	h := newTestHandler()
	r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)

	event := checkoutEvent(t, "checkout.session.async_payment_succeeded",
		creditPackSession(stripe.CheckoutSessionPaymentStatusPaid))
	code, err := h.applyWebhookEvent(r, event)
	if !errors.Is(err, ErrCreditsMovedToJobs) {
		t.Fatalf("applyWebhookEvent = (%d, %v), want ErrCreditsMovedToJobs", code, err)
	}
}

// TestAsyncPaymentFailedGrantsNothing covers the failure event: it must be
// acknowledged (so Stripe stops retrying) without granting anything.
func TestAsyncPaymentFailedGrantsNothing(t *testing.T) {
	h := newTestHandler()
	r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)

	event := checkoutEvent(t, "checkout.session.async_payment_failed",
		creditPackSession(stripe.CheckoutSessionPaymentStatusUnpaid))
	code, err := h.applyWebhookEvent(r, event)
	if err != nil || code != 0 {
		t.Fatalf("applyWebhookEvent = (%d, %v)", code, err)
	}
}

// TestPaidCheckoutSessionStillFulfils refuses leftover credit-pack sessions so
// Stripe retries instead of ACKing an empty grant.
func TestPaidCheckoutSessionStillFulfils(t *testing.T) {
	h := newTestHandler()
	r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)

	event := checkoutEvent(t, "checkout.session.completed",
		creditPackSession(stripe.CheckoutSessionPaymentStatusPaid))
	if code, err := h.applyWebhookEvent(r, event); !errors.Is(err, ErrCreditsMovedToJobs) {
		t.Fatalf("applyWebhookEvent = (%d, %v), want ErrCreditsMovedToJobs", code, err)
	}
}

func TestCheckoutSessionPaidRequiresMoneyOrNoPaymentRequired(t *testing.T) {
	unpaidSub := &stripe.CheckoutSession{
		Mode:          stripe.CheckoutSessionModeSubscription,
		PaymentStatus: stripe.CheckoutSessionPaymentStatusUnpaid,
	}
	if checkoutSessionPaid(unpaidSub) {
		t.Fatal("unpaid subscription checkout must not fulfill")
	}
	if !checkoutSessionPaid(&stripe.CheckoutSession{
		Mode:          stripe.CheckoutSessionModeSubscription,
		PaymentStatus: stripe.CheckoutSessionPaymentStatusNoPaymentRequired,
	}) {
		t.Fatal("no_payment_required must fulfill")
	}
}

func TestPartialRefundDoesNotRevokeWholeQuantityPurchase(t *testing.T) {
	h := newTestHandler()
	charge := &stripe.Charge{
		ID:             "ch_partial",
		Amount:         10000,
		AmountRefunded: 2500,
		PaymentIntent:  &stripe.PaymentIntent{ID: "pi_partial"},
		Metadata:       map[string]string{"profile_id": "profile-1"},
	}
	if err := h.revokeCharge(httptest.NewRequest(http.MethodPost, "/", nil), charge, "refund"); err != nil {
		t.Fatal(err)
	}
	if chargeFullyRefunded(charge) {
		t.Fatal("partial refund was classified as fully refunded")
	}
	charge.AmountRefunded = charge.Amount
	if !chargeFullyRefunded(charge) {
		t.Fatal("amount-refunded equality must classify a full refund")
	}
}

// A checkout event Stripe is still retrying can land after support refunded the
// charge. charge.refunded then had no grant to revoke, so fulfilling the offer
// now would hand it out for money already returned. The refreshed session's
// charge is what says so.
func TestOfferCheckoutRefundedBeforeFulfilmentGrantsNothing(t *testing.T) {
	for _, tc := range []struct {
		name     string
		charge   map[string]any
		reversed bool
	}{
		{name: "paid", charge: map[string]any{"amount": 500, "amount_refunded": 0}},
		{name: "fully refunded", charge: map[string]any{"amount": 500, "amount_refunded": 500, "refunded": true}, reversed: true},
		{name: "disputed", charge: map[string]any{"amount": 500, "disputed": true}, reversed: true},
		{name: "partially refunded", charge: map[string]any{"amount": 500, "amount_refunded": 100}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			expanded := false
			installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != http.MethodGet || r.URL.Path != "/v1/checkout/sessions/cs_offer" {
					t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
					http.NotFound(w, r)
					return
				}
				for key, values := range r.URL.Query() {
					if strings.HasPrefix(key, "expand") && slices.Contains(values, "payment_intent.latest_charge") {
						expanded = true
					}
				}
				charge := map[string]any{"id": "ch_offer", "object": "charge"}
				for k, v := range tc.charge {
					charge[k] = v
				}
				w.Header().Set("Content-Type", "application/json")
				_ = json.NewEncoder(w).Encode(map[string]any{
					"id": "cs_offer", "object": "checkout.session", "mode": "payment",
					"payment_status": "paid", "client_reference_id": "profile-abc",
					"metadata": map[string]string{
						"kind": "pack_one_time", "offer_id": "pack_x", "profile_id": "profile-abc",
					},
					"payment_intent": map[string]any{
						"id": "pi_offer", "object": "payment_intent", "latest_charge": charge,
					},
				})
			}))
			// No engine: reaching fulfilment fails with ErrBillingNotConfigured,
			// which is how the paid case proves the reversed ones never got there.
			h := NewHandler(noopBillingStore{}, nil, config.Config{StripeSecretKey: "sk_test"})
			r := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
			event := checkoutEvent(t, "checkout.session.completed", &stripe.CheckoutSession{ID: "cs_offer"})

			code, err := h.applyWebhookEvent(r, event)
			if !expanded {
				t.Fatal("session refresh did not expand payment_intent.latest_charge")
			}
			if tc.reversed {
				if err != nil || code != 0 {
					t.Fatalf("applyWebhookEvent = (%d, %v), want a reversed payment acknowledged without fulfilment", code, err)
				}
				return
			}
			if !errors.Is(err, ErrBillingNotConfigured) {
				t.Fatalf("applyWebhookEvent = (%d, %v), want fulfilment attempted", code, err)
			}
		})
	}
}

type staleInvoiceStore struct {
	noopBillingStore
	state        BillingState
	lastEventAt  time.Time
	updateCalls  int
	markedEvents []time.Time
}

func (s *staleInvoiceStore) GetByStripeCustomerID(_ context.Context, customerID string) (*BillingState, error) {
	if customerID != s.state.StripeCustomerID {
		return nil, nil
	}
	cp := s.state
	return &cp, nil
}

func (s *staleInvoiceStore) ShouldApplySubscriptionEvent(_ context.Context, _ string, eventAt time.Time) (bool, error) {
	return s.lastEventAt.IsZero() || !eventAt.Before(s.lastEventAt), nil
}

func (s *staleInvoiceStore) MarkSubscriptionEventApplied(_ context.Context, _ string, eventAt time.Time) error {
	s.lastEventAt = eventAt
	s.markedEvents = append(s.markedEvents, eventAt)
	return nil
}

func (s *staleInvoiceStore) UpdateSubscription(_ context.Context, _, planID, status, subID string, periodEnd *time.Time) error {
	s.updateCalls++
	s.state.PlanID = planID
	s.state.SubscriptionStatus = status
	s.state.StripeSubscriptionID = subID
	s.state.CurrentPeriodEnd = periodEnd
	return nil
}

func TestStaleInvoicePaymentFailedDoesNotOverwriteNewerActiveSubscription(t *testing.T) {
	newerAt := time.Unix(2_000, 0).UTC()
	store := &staleInvoiceStore{
		state: BillingState{
			ProfileID:            "profile-1",
			PlanID:               "pro",
			SubscriptionStatus:   "active",
			StripeCustomerID:     "cus_active",
			StripeSubscriptionID: "sub_active",
		},
		lastEventAt: newerAt,
	}
	h := NewHandler(store, nil, config.Config{})
	invRaw, err := json.Marshal(&stripe.Invoice{
		ID:       "in_stale_fail",
		Status:   stripe.InvoiceStatusOpen,
		Customer: &stripe.Customer{ID: "cus_active"},
		Parent: &stripe.InvoiceParent{
			SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
				Subscription: &stripe.Subscription{ID: "sub_active"},
			},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	staleEvt := stripe.Event{
		ID:      "evt_stale_fail",
		Type:    "invoice.payment_failed",
		Created: 1_500,
		Data:    &stripe.EventData{Raw: invRaw},
	}
	code, err := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil), staleEvt)
	if err != nil || code != 0 {
		t.Fatalf("stale applyWebhookEvent = (%d, %v)", code, err)
	}
	if store.state.SubscriptionStatus != "active" || store.updateCalls != 0 {
		t.Fatalf("stale invoice.payment_failed downgraded active subscription: status=%q updates=%d", store.state.SubscriptionStatus, store.updateCalls)
	}

	freshEvt := staleEvt
	freshEvt.ID = "evt_fresh_fail"
	freshEvt.Created = 2_500
	code, err = h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil), freshEvt)
	if err != nil || code != 0 {
		t.Fatalf("fresh applyWebhookEvent = (%d, %v)", code, err)
	}
	if store.state.SubscriptionStatus != "past_due" || store.updateCalls != 1 {
		t.Fatalf("fresh invoice.payment_failed did not apply: status=%q updates=%d", store.state.SubscriptionStatus, store.updateCalls)
	}
}
