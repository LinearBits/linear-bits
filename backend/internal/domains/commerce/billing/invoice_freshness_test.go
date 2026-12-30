package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/platform/config"
)

type invoiceFreshnessStore struct {
	noopBillingStore
	updates int
}

func (s *invoiceFreshnessStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	return &BillingState{
		ProfileID:            "profile-1",
		PlanID:               "pro",
		SubscriptionStatus:   "active",
		StripeSubscriptionID: "sub-1",
	}, nil
}

func (s *invoiceFreshnessStore) UpdateSubscription(
	context.Context,
	string,
	string,
	string,
	string,
	*time.Time,
) error {
	s.updates++
	return nil
}

func TestPaidOrVoidInvoiceFailureCannotRegressSubscription(t *testing.T) {
	for _, status := range []stripe.InvoiceStatus{stripe.InvoiceStatusPaid, stripe.InvoiceStatusVoid} {
		t.Run(string(status), func(t *testing.T) {
			store := &invoiceFreshnessStore{}
			h := &Handler{repo: store}
			req := httptest.NewRequest("POST", "/api/billing/webhook", nil)
			inv := &stripe.Invoice{
				ID:       "in-1",
				Status:   status,
				Customer: &stripe.Customer{ID: "cus-1"},
				Parent: &stripe.InvoiceParent{SubscriptionDetails: &stripe.InvoiceParentSubscriptionDetails{
					Subscription: &stripe.Subscription{ID: "sub-1"},
				}},
			}

			if err := h.markInvoicePastDue(req, inv); err != nil {
				t.Fatal(err)
			}
			if store.updates != 0 {
				t.Fatalf("updates = %d, want 0", store.updates)
			}
		})
	}
}

type serializedInvoiceStore struct{ *scopedStore }

func (s *serializedInvoiceStore) WithSubscriptionEvent(
	_ context.Context,
	_ string,
	_ string,
	_ time.Time,
	apply func(Store) error,
) (bool, error) {
	if err := apply(s); err != nil {
		return false, err
	}
	return true, nil
}

func installStripeTestBackend(t *testing.T, handler http.Handler) {
	t.Helper()
	server := httptest.NewServer(handler)
	old := stripe.GetBackend(stripe.APIBackend)
	backend := stripe.GetBackendWithConfig(stripe.APIBackend, &stripe.BackendConfig{
		URL:               stripe.String(server.URL),
		MaxNetworkRetries: stripe.Int64(0),
	})
	stripe.SetBackend(stripe.APIBackend, backend)
	t.Cleanup(func() {
		stripe.SetBackend(stripe.APIBackend, old)
		server.Close()
	})
}

func invoiceFailureEvent(t *testing.T) stripe.Event {
	t.Helper()
	raw, err := json.Marshal(map[string]any{
		"id":       "in_stale",
		"object":   "invoice",
		"status":   "open",
		"customer": "cus_1",
	})
	if err != nil {
		t.Fatal(err)
	}
	return stripe.Event{
		ID:      "evt_invoice_stale",
		Type:    "invoice.payment_failed",
		Created: time.Now().Add(-time.Minute).Unix(),
		Data:    &stripe.EventData{Raw: raw},
	}
}

func TestConfiguredInvoiceRefreshFailureRetriesInsteadOfUsingStaleEvent(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusServiceUnavailable)
		_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"temporarily unavailable"}}`))
	}))
	store := &scopedStore{state: proSubscriberState()}
	h := NewHandler(store, nil, config.Config{StripeSecretKey: "sk_test"})

	code, err := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), invoiceFailureEvent(t))
	if code != http.StatusBadGateway || err == nil {
		t.Fatalf("applyWebhookEvent = (%d, %v); want retryable 502", code, err)
	}
	if len(store.updates) != 0 {
		t.Fatalf("stale invoice event changed billing state: %+v", store.updates)
	}
}

func TestConfiguredInvoiceFailureAppliesCurrentSubscriptionSnapshot(t *testing.T) {
	subFetches := 0
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/v1/invoices/in_stale":
			_, _ = w.Write([]byte(`{
  "id":"in_stale","object":"invoice","status":"open","customer":"cus_1",
  "parent":{"type":"subscription_details","subscription_details":{"subscription":"sub_plan"}}
}`))
		case "/v1/subscriptions/sub_plan":
			subFetches++
			_, _ = w.Write([]byte(`{
  "id":"sub_plan","object":"subscription","status":"active","customer":"cus_1",
  "metadata":{"profile_id":"profile-1"},
  "items":{"object":"list","data":[{
    "id":"si_plan","object":"subscription_item","current_period_end":4102444800,
    "price":{"id":"price_pro","object":"price"}
  }]}
}`))
		default:
			http.NotFound(w, r)
		}
	}))
	store := &serializedInvoiceStore{scopedStore: &scopedStore{state: proSubscriberState()}}
	h := NewHandler(store, nil, config.Config{
		StripeSecretKey: "sk_test",
	})

	code, err := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), invoiceFailureEvent(t))
	if code != 0 || err != nil {
		t.Fatalf("applyWebhookEvent = (%d, %v)", code, err)
	}
	if subFetches != 2 {
		t.Fatalf("subscription fetches = %d, want pre-lock + in-lock refresh", subFetches)
	}
	if len(store.updates) != 1 || store.updates[0].status != "active" {
		t.Fatalf("current active subscription was not authoritative: %+v", store.updates)
	}
}

// A failed apply hands the claim back and Stripe retries the event, so the
// customer mail and the ops alert must wait for the apply: otherwise every
// retry mails and alerts again.
func TestInvoiceFailureNotifiesOnlyAfterApplySucceeds(t *testing.T) {
	const openInvoice = `{
  "id":"in_stale","object":"invoice","status":"open","customer":"cus_1","amount_due":4900,"currency":"usd",
  "parent":{"type":"subscription_details","subscription_details":{"subscription":"sub_plan"}}
}`
	const activeSub = `{
  "id":"sub_plan","object":"subscription","status":"past_due","customer":"cus_1",
  "metadata":{"profile_id":"profile-1"},
  "items":{"object":"list","data":[{
    "id":"si_plan","object":"subscription_item","current_period_end":4102444800,
    "price":{"id":"price_pro","object":"price"}
  }]}
}`
	cases := []struct {
		name      string
		invoice   string
		subOK     bool
		wantCode  int
		wantMails int
	}{
		{name: "apply fails", invoice: openInvoice, subOK: false, wantCode: http.StatusBadGateway, wantMails: 0},
		{name: "apply succeeds", invoice: openInvoice, subOK: true, wantCode: 0, wantMails: 1},
		{
			name:      "no subscription",
			invoice:   `{"id":"in_stale","object":"invoice","status":"open","customer":"cus_1","amount_due":4900,"currency":"usd"}`,
			wantCode:  0,
			wantMails: 1,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				switch r.URL.Path {
				case "/v1/invoices/in_stale":
					_, _ = w.Write([]byte(tc.invoice))
				case "/v1/subscriptions/sub_plan":
					if !tc.subOK {
						w.WriteHeader(http.StatusServiceUnavailable)
						_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"temporarily unavailable"}}`))
						return
					}
					_, _ = w.Write([]byte(activeSub))
				default:
					http.NotFound(w, r)
				}
			}))
			store := &serializedInvoiceStore{scopedStore: &scopedStore{state: proSubscriberState()}}
			h := NewHandler(store, addonTestAuth{}, checkoutEnabledConfig())
			WithSupportOpsStore(&supportOpsStoreSpy{email: "billing@example.com"})(h)
			mailer := &capturingMailer{}
			WithLifecycleMailer(mailer)(h)

			code, err := h.applyWebhookEvent(httptest.NewRequest(http.MethodPost, "/", nil), invoiceFailureEvent(t))
			if code != tc.wantCode || (tc.wantCode == 0) != (err == nil) {
				t.Fatalf("applyWebhookEvent = (%d, %v); want code %d", code, err, tc.wantCode)
			}
			if len(mailer.sent) != tc.wantMails {
				t.Fatalf("payment-failed mails = %d, want %d", len(mailer.sent), tc.wantMails)
			}
		})
	}
}
