package billing

import (
	"encoding/json"
	"net/http"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
)

// checkoutSessionsListHandler answers Stripe's List Checkout Sessions call
// (used by chargeGrantRefs and chargeSubscriptionID to resolve a charge's
// PaymentIntent back to the session that created it) with a single session
// carrying the given subscription id.
func checkoutSessionsListHandler(sessionID, subscriptionID string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		session := map[string]any{"id": sessionID, "object": "checkout.session"}
		if subscriptionID != "" {
			session["subscription"] = map[string]any{"id": subscriptionID, "object": "subscription"}
		}
		body, err := json.Marshal(map[string]any{
			"object":   "list",
			"url":      "/v1/checkout/sessions",
			"has_more": false,
			"data":     []any{session},
		})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_, _ = w.Write(body)
	}
}

// emptyStripeListHandler answers any Stripe List call with a page of zero
// results, e.g. a Checkout Session list for a renewal charge that never went
// through a session, or an Invoice Payment list for a one-off charge.
func emptyStripeListHandler(url string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		body, err := json.Marshal(map[string]any{
			"object": "list", "url": url, "has_more": false, "data": []any{},
		})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_, _ = w.Write(body)
	}
}

// invoicePaymentsListHandler answers Stripe's List Invoice Payments call
// (chargeSubscriptionID's primary lookup, which resolves renewal charges a
// Checkout Session search cannot) with a single payment pointing at invoiceID.
// The invoice reference is unexpanded, matching Stripe's default response
// shape: only ID is populated, so the caller must re-fetch it.
func invoicePaymentsListHandler(invoiceID string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		payment := map[string]any{
			"id": "inpay_1", "object": "invoice_payment",
			"invoice": map[string]any{"id": invoiceID, "object": "invoice"},
		}
		body, err := json.Marshal(map[string]any{
			"object": "list", "url": "/v1/invoice_payments", "has_more": false,
			"data": []any{payment},
		})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_, _ = w.Write(body)
	}
}

// invoiceGetHandler answers Stripe's Retrieve Invoice call with a subscription
// invoice's parent linkage, the shape refreshInvoice/invoiceSubscriptionID
// read the subscription id from.
func invoiceGetHandler(invoiceID, subscriptionID string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		body, err := json.Marshal(map[string]any{
			"id": invoiceID, "object": "invoice",
			"parent": map[string]any{
				"type": "subscription_details",
				"subscription_details": map[string]any{
					"subscription": map[string]any{"id": subscriptionID, "object": "subscription"},
				},
			},
		})
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_, _ = w.Write(body)
	}
}

// canceledSubscriptionJSON is a full-enough canceled Subscription body that
// applySubscriptionSnapshot never needs a second fetch (it only re-fetches
// when Items is empty).
func canceledSubscriptionJSON(id, profileID string) []byte {
	body, _ := json.Marshal(map[string]any{
		"id": id, "object": "subscription", "status": "canceled",
		"customer": "cus_1",
		"metadata": map[string]string{"profile_id": profileID},
		"items": map[string]any{
			"object": "list",
			"data": []any{map[string]any{
				"id": "si_plan", "object": "subscription_item",
				"current_period_end": 4102444800,
				"price":              map[string]any{"id": "price_pro", "object": "price"},
			}},
		},
	})
	return body
}

func disputedCharge() *stripe.Charge {
	return &stripe.Charge{
		ID:            "ch_disputed",
		PaymentIntent: &stripe.PaymentIntent{ID: "pi_disputed"},
		Metadata:      map[string]string{"profile_id": "profile-1"},
	}
}

func fullyRefundedCharge() *stripe.Charge {
	return &stripe.Charge{
		ID:             "ch_refunded",
		Amount:         1700,
		AmountRefunded: 1700,
		PaymentIntent:  &stripe.PaymentIntent{ID: "pi_refunded"},
		Metadata:       map[string]string{"profile_id": "profile-1"},
	}
}

func TestDisputedChargeCancelsPlanSubscriptionAndClearsLocalState(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/invoice_payments":
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
		case r.URL.Path == "/v1/checkout/sessions":
			checkoutSessionsListHandler("cs_1", "sub_plan").ServeHTTP(w, r)
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodDelete:
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(canceledSubscriptionJSON("sub_plan", "profile-1"))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), disputedCharge(), "dispute"); err != nil {
		t.Fatal(err)
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearedCalls = %d, want 1 (dispute must cancel the plan subscription at Stripe and clear local state)", store.clearedCalls)
	}
}

// A customer who cancels and then disputes can have the dispute land before
// the deletion event is applied. Stripe refuses the second cancel; that used to
// fail the dispute event, which kept it retrying and its alert unsent, while
// the profile stayed on the plan. An already-ended subscription is cleared.
func TestDisputeOfAlreadyCanceledPlanSubscriptionStillClearsIt(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/invoice_payments":
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
		case r.URL.Path == "/v1/checkout/sessions":
			checkoutSessionsListHandler("cs_1", "sub_plan").ServeHTTP(w, r)
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodDelete:
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"error":{"type":"invalid_request_error","message":"A canceled subscription can only update its cancellation_details."}}`))
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodGet:
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(canceledSubscriptionJSON("sub_plan", "profile-1"))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), disputedCharge(), "dispute"); err != nil {
		t.Fatalf("dispute of an already-canceled subscription failed: %v", err)
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearedCalls = %d, want 1", store.clearedCalls)
	}
}

// A cancel Stripe refuses for any other reason still fails the event so it is
// retried: the subscription is live and must not stay billing a disputer.
func TestDisputeCancelFailureOnLiveSubscriptionIsRetried(t *testing.T) {
	periodStart := time.Now().Add(-time.Hour).UTC().Truncate(time.Second)
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/invoice_payments":
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
		case r.URL.Path == "/v1/checkout/sessions":
			checkoutSessionsListHandler("cs_1", "sub_plan").ServeHTTP(w, r)
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodDelete:
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodGet:
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(activeSubscriptionJSON("sub_plan", periodStart, periodStart.Add(30*24*time.Hour)))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), disputedCharge(), "dispute"); err == nil {
		t.Fatal("a failed cancel of a live subscription was swallowed")
	}
	if store.clearedCalls != 0 {
		t.Fatalf("clearedCalls = %d, want 0 while the subscription is still live", store.clearedCalls)
	}
}

func TestRenewalChargeDisputeCancelsPlanSubscriptionViaInvoicePayment(t *testing.T) {
	// A renewal charge's PaymentIntent was never attached to a Checkout
	// Session — only the Invoice Payments -> Invoice -> Subscription path can
	// resolve it. Regression coverage for the bug where chargeSubscriptionID
	// only tried the Checkout Session lookup and silently failed to revoke
	// access for every charge after a subscriber's first.
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/invoice_payments":
			invoicePaymentsListHandler("in_renewal").ServeHTTP(w, r)
		case r.URL.Path == "/v1/invoices/in_renewal":
			invoiceGetHandler("in_renewal", "sub_plan").ServeHTTP(w, r)
		case r.URL.Path == "/v1/checkout/sessions":
			emptyStripeListHandler("/v1/checkout/sessions").ServeHTTP(w, r)
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodDelete:
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(canceledSubscriptionJSON("sub_plan", "profile-1"))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), disputedCharge(), "dispute"); err != nil {
		t.Fatal(err)
	}
	if store.clearedCalls != 1 {
		t.Fatalf("clearedCalls = %d, want 1 (a renewal charge's dispute must still cancel the plan subscription)", store.clearedCalls)
	}
}

// A refund that cannot be dated to a period (the charge carries no timestamp)
// is not known to be the current period's, so it only marks the period unpaid
// and keeps the grace; TestFullRefundOfTheCurrentPeriodsChargeEndsProAccess
// covers the dated case that ends access.
func TestFullyRefundedChargeMarksPlanSubscriptionPastDue(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/invoice_payments" {
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
			return
		}
		if r.URL.Path == "/v1/checkout/sessions" {
			checkoutSessionsListHandler("cs_1", "sub_plan").ServeHTTP(w, r)
			return
		}
		t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
		http.NotFound(w, r)
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), fullyRefundedCharge(), "refund"); err != nil {
		t.Fatal(err)
	}
	if len(store.updates) != 1 {
		t.Fatalf("updates = %+v, want exactly one past_due write", store.updates)
	}
	got := store.updates[0]
	if got.profileID != "profile-1" || got.planID != PlanPro || got.status != "past_due" || got.subscriptionID != "sub_plan" {
		t.Fatalf("update = %+v, want profile-1/pro/past_due/sub_plan", got)
	}
}

func TestChargeSubscriptionRevocationSkipsAnAddOnSubscription(t *testing.T) {
	// The Checkout Session behind this charge activated a DIFFERENT
	// subscription (an add-on) than the one recorded as the profile's plan —
	// revocation must leave the plan untouched.
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/invoice_payments" {
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
			return
		}
		if r.URL.Path == "/v1/checkout/sessions" {
			checkoutSessionsListHandler("cs_addon", "sub_addon").ServeHTTP(w, r)
			return
		}
		t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
		http.NotFound(w, r)
	}))
	store := &scopedStore{state: proSubscriberState()} // StripeSubscriptionID: "sub_plan"
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), disputedCharge(), "dispute"); err != nil {
		t.Fatal(err)
	}
	if len(store.updates) != 0 || store.clearedCalls != 0 {
		t.Fatalf("an add-on subscription's dispute must not touch the plan: updates=%+v clearedCalls=%d",
			store.updates, store.clearedCalls)
	}
}

func TestChargeWithNoResolvableSubscriptionTouchesNoPlanState(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/v1/invoice_payments" {
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
			return
		}
		if r.URL.Path == "/v1/checkout/sessions" {
			checkoutSessionsListHandler("cs_1", "").ServeHTTP(w, r) // no subscription on the session
			return
		}
		t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
		http.NotFound(w, r)
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	if err := h.revokeCharge(scopedRequest(), fullyRefundedCharge(), "refund"); err != nil {
		t.Fatal(err)
	}
	if len(store.updates) != 0 || store.clearedCalls != 0 {
		t.Fatalf("a one-off charge with no subscription must not touch the plan: updates=%+v clearedCalls=%d",
			store.updates, store.clearedCalls)
	}
}

// activeSubscriptionJSON is the plan subscription as Stripe reports it now: an
// active Pro item whose current period began at periodStart.
func activeSubscriptionJSON(id string, periodStart, periodEnd time.Time) []byte {
	body, _ := json.Marshal(map[string]any{
		"id": id, "object": "subscription", "status": "active",
		"customer": "cus_1",
		"items": map[string]any{
			"object": "list",
			"data": []any{map[string]any{
				"id": "si_plan", "object": "subscription_item",
				"current_period_start": periodStart.Unix(),
				"current_period_end":   periodEnd.Unix(),
				"price":                map[string]any{"id": "price_pro", "object": "price"},
			}},
		},
	})
	return body
}

// refundedPlanChargeBackend answers the lookups a full refund of a charge on
// the profile's plan subscription makes: which subscription the charge funded,
// then that subscription's current period.
func refundedPlanChargeBackend(t *testing.T, periodStart, periodEnd time.Time) http.Handler {
	t.Helper()
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/invoice_payments":
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
		case r.URL.Path == "/v1/checkout/sessions":
			checkoutSessionsListHandler("cs_1", "sub_plan").ServeHTTP(w, r)
		case r.URL.Path == "/v1/subscriptions/sub_plan" && r.Method == http.MethodGet:
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(activeSubscriptionJSON("sub_plan", periodStart, periodEnd))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	})
}

// A full refund of the charge that paid for the period the subscriber is in
// takes back the money for the access they are using. The write used to keep the
// period end, and past_due keeps the plan until the period end, so the buyer
// kept Pro for the whole period they had been refunded for.
func TestFullRefundOfTheCurrentPeriodsChargeEndsProAccess(t *testing.T) {
	periodStart := time.Now().Add(-10 * 24 * time.Hour).UTC().Truncate(time.Second)
	periodEnd := periodStart.Add(30 * 24 * time.Hour)
	installStripeTestBackend(t, refundedPlanChargeBackend(t, periodStart, periodEnd))
	state := proSubscriberState()
	state.CurrentPeriodEnd = &periodEnd
	store := &scopedStore{state: state}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	// A renewal, charged just after the current period began.
	charge := fullyRefundedCharge()
	charge.Created = periodStart.Add(time.Hour).Unix()
	if err := h.revokeCharge(scopedRequest(), charge, "refund"); err != nil {
		t.Fatal(err)
	}

	if len(store.updates) != 1 {
		t.Fatalf("updates = %+v, want exactly one write", store.updates)
	}
	got := store.updates[0]
	if got.status != "past_due" || store.clearedCalls != 0 {
		t.Fatalf("update = %+v cleared=%d: a refund marks the period unpaid, it does not cancel "+
			"the subscription", got, store.clearedCalls)
	}
	if got.periodEnd == nil {
		t.Fatal("the write carried no period end; past_due with none resolves to free only by accident")
	}
	// What a request a moment from now is served, by both copies of the rule.
	at := time.Now().UTC().Add(time.Second)
	if plan := EffectivePlanIDAt(got.planID, got.status, got.periodEnd, at); plan != PlanFree {
		t.Errorf("billing.EffectivePlanIDAt = %q after a full refund (period end %v), want %q",
			plan, got.periodEnd, PlanFree)
	}
	if plan := entitlement.EffectivePlanIDAt(got.planID, got.status, got.periodEnd, at); plan != PlanFree {
		t.Errorf("entitlement.EffectivePlanIDAt = %q after a full refund (period end %v), want %q",
			plan, got.periodEnd, PlanFree)
	}
}

// Refunding an OLD charge says nothing about the period the subscriber is in
// now, which they have paid for. Cutting their access over it would punish a
// customer for support tidying up a duplicate from months ago, so only a charge
// from the current period ends access. It must not touch the plan at all:
// past_due told the paying member their card had failed and started the
// 14-day dunning clock (migration 347) on a period they had paid for.
func TestRefundOfAnEarlierPeriodsChargeLeavesTheCurrentPeriodOpen(t *testing.T) {
	periodStart := time.Now().Add(-10 * 24 * time.Hour).UTC().Truncate(time.Second)
	periodEnd := periodStart.Add(30 * 24 * time.Hour)
	installStripeTestBackend(t, refundedPlanChargeBackend(t, periodStart, periodEnd))
	state := proSubscriberState()
	state.CurrentPeriodEnd = &periodEnd
	store := &scopedStore{state: state}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	charge := fullyRefundedCharge()
	charge.Created = periodStart.Add(-30 * 24 * time.Hour).Unix() // the previous period's renewal
	if err := h.revokeCharge(scopedRequest(), charge, "refund"); err != nil {
		t.Fatal(err)
	}

	if len(store.updates) != 0 || store.clearedCalls != 0 {
		t.Fatalf("a refund of an earlier period wrote plan state %+v (cleared=%d); the current period is paid for",
			store.updates, store.clearedCalls)
	}
	for _, got := range store.updates {
		if got.periodEnd == nil || !got.periodEnd.Equal(periodEnd) {
			t.Fatalf("update = %+v moved the period end off %v for a refund of an earlier period", got, periodEnd)
		}
		at := time.Now().UTC().Add(time.Second)
		if plan := EffectivePlanIDAt(got.planID, got.status, got.periodEnd, at); plan != PlanPro {
			t.Fatalf("EffectivePlanIDAt = %q, want %q: the current period is still paid for", plan, PlanPro)
		}
	}
}

// Ending access hangs on Stripe's answer about the current period. If that read
// fails the event must fail with it, so Stripe retries: swallowing the error and
// writing the old grace would silently leave the refunded buyer on Pro.
func TestFullRefundFailsClosedWhenTheSubscriptionCannotBeRead(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/v1/invoice_payments":
			emptyStripeListHandler("/v1/invoice_payments").ServeHTTP(w, r)
		case r.URL.Path == "/v1/checkout/sessions":
			checkoutSessionsListHandler("cs_1", "sub_plan").ServeHTTP(w, r)
		default:
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
		}
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	charge := fullyRefundedCharge()
	charge.Created = time.Now().Add(-time.Hour).Unix()
	if err := h.revokeCharge(scopedRequest(), charge, "refund"); err == nil {
		t.Fatal("revokeCharge swallowed a failed subscription read; Stripe would never retry the refund")
	}
	if len(store.updates) != 0 {
		t.Fatalf("a refund that could not be assessed still wrote %+v", store.updates)
	}
}
