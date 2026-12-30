package billing

import (
	"net/http"
	"net/http/httptest"
	"sync"
	"testing"

	"github.com/stripe/stripe-go/v82"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// deadlineRecordingBackend notes every Stripe call made without a deadline.
type deadlineRecordingBackend struct {
	stripe.Backend
	mu      sync.Mutex
	calls   []string
	unbound []string
}

func (b *deadlineRecordingBackend) record(method, path string, params *stripe.Params) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.calls = append(b.calls, method+" "+path)
	if params == nil || params.Context == nil {
		b.unbound = append(b.unbound, method+" "+path)
		return
	}
	if _, ok := params.Context.Deadline(); !ok {
		b.unbound = append(b.unbound, method+" "+path)
	}
}

func (b *deadlineRecordingBackend) Call(method, path, key string, params stripe.ParamsContainer, v stripe.LastResponseSetter) error {
	var p *stripe.Params
	if params != nil {
		p = params.GetParams()
	}
	b.record(method, path, p)
	return b.Backend.Call(method, path, key, params, v)
}

func (b *deadlineRecordingBackend) CallRaw(method, path, key string, body []byte, params *stripe.Params, v stripe.LastResponseSetter) error {
	b.record(method, path, params)
	return b.Backend.CallRaw(method, path, key, body, params, v)
}

func installDeadlineRecorder(t *testing.T, handler http.Handler) *deadlineRecordingBackend {
	t.Helper()
	installStripeTestBackend(t, handler)
	rec := &deadlineRecordingBackend{Backend: stripe.GetBackend(stripe.APIBackend)}
	stripe.SetBackend(stripe.APIBackend, rec)
	return rec
}

// Checkout, customer creation, the trial-history lookup and the portal each
// waited on the request context alone (the SDK's 80s default), holding a
// request goroutine and a reserved promo slot through a Stripe latency spike.
func TestCheckoutAndPortalStripeCallsAreBounded(t *testing.T) {
	rec := installDeadlineRecorder(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/customers":
			_, _ = w.Write([]byte(`{"id":"cus_new","object":"customer"}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v1/subscriptions":
			_, _ = w.Write([]byte(`{"object":"list","url":"/v1/subscriptions","has_more":false,"data":[]}`))
		case r.Method == http.MethodPost && r.URL.Path == "/v1/checkout/sessions":
			_, _ = w.Write([]byte(`{"id":"cs_new","object":"checkout.session","url":"https://checkout.stripe.test/new","created":2000}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v1/checkout/sessions":
			_, _ = w.Write([]byte(`{"object":"list","url":"/v1/checkout/sessions","has_more":false,"data":[]}`))
		case r.Method == http.MethodPost && r.URL.Path == "/v1/billing_portal/sessions":
			_, _ = w.Write([]byte(`{"id":"bps_1","url":"https://billing.stripe.test/portal"}`))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	viewer := &identitykit.Profile{ID: "44444444-4444-4444-8444-444444444444", PlanID: "free", SubscriptionStatus: "none"}
	plans := []entitlement.Plan{{
		ID: "pro", Name: "Pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true,
		Prices: []entitlement.PlanPrice{{
			Interval: IntervalMonth, PriceBook: PriceBookStandard, PriceCents: 1700, Currency: "usd",
			StripePriceID: "price_mo", Visible: true, Active: true, TrialDays: 7,
		}},
	}}
	h := NewHandler(fakeHistoryStore{}, addonTestAuth{p: viewer}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)
	mux := http.NewServeMux()
	h.Register(mux)

	if code, body := postCheckout(t, mux, `{"plan_id":"pro","interval":"month"}`); code != http.StatusOK {
		t.Fatalf("checkout = %d %v", code, body)
	}
	detachedStripeSweeps.Wait()

	portal := NewHandler(&scopedStore{state: &BillingState{
		ProfileID: viewer.ID, PlanID: PlanStarter, SubscriptionStatus: "active",
		StripeCustomerID: "cus_new", StripeSubscriptionID: "sub_1", PriceBook: PriceBookStandard,
	}}, nil, checkoutEnabledConfig())
	if _, err := portal.createPortalSession(httptest.NewRequest(http.MethodPost, "/api/billing/portal", nil), viewer, ""); err != nil {
		t.Fatal(err)
	}

	rec.mu.Lock()
	defer rec.mu.Unlock()
	if len(rec.calls) < 5 {
		t.Fatalf("calls = %v, want customer, trial history, checkout, sweep and portal", rec.calls)
	}
	if len(rec.unbound) != 0 {
		t.Fatalf("Stripe calls without a deadline: %v", rec.unbound)
	}
}
