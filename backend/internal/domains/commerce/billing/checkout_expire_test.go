package billing

import (
	"encoding/json"
	"net/http"
	"slices"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// checkoutSessionJSON is one Checkout Session as Stripe's list returns it.
func checkoutSessionJSON(id, mode string, created int64, metadata map[string]string) map[string]any {
	return map[string]any{
		"id": id, "object": "checkout.session", "status": "open", "mode": mode,
		"created": created, "customer": "cus_dup", "metadata": metadata,
	}
}

func duplicateCheckoutMux(t *testing.T) *http.ServeMux {
	t.Helper()
	viewer := &identitykit.Profile{ID: "33333333-3333-4333-8333-333333333333", PlanID: "free", SubscriptionStatus: "none"}
	plans := []entitlement.Plan{
		{ID: "free", Name: "Free", Interval: "month", Visible: true, Active: true},
		{
			ID: "pro", Name: "Pro", PriceCents: 1700, Interval: "month", Visible: true, Active: true,
			Prices: []entitlement.PlanPrice{{
				Interval: IntervalMonth, PriceBook: PriceBookStandard, PriceCents: 1700, Currency: "usd",
				StripePriceID: "price_mo", Visible: true, Active: true,
			}},
		},
	}
	store := fakeHistoryStore{state: &BillingState{
		ProfileID: viewer.ID, PlanID: "free", SubscriptionStatus: "none", StripeCustomerID: "cus_dup",
	}}
	h := NewHandler(store, addonTestAuth{p: viewer}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

// Two Checkouts opened before either completed (two tabs, two devices) could
// both be paid. Opening a plan Checkout now closes the customer's older open
// plan Checkouts, and only those.
func TestPlanCheckoutExpiresTheCustomersOlderOpenPlanCheckouts(t *testing.T) {
	var (
		mu       sync.Mutex
		expired  []string
		listedBy string
	)
	planMeta := map[string]string{"profile_id": "33333333-3333-4333-8333-333333333333", "plan_id": "pro"}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/checkout/sessions":
			body, _ := json.Marshal(map[string]any{
				"id": "cs_new", "object": "checkout.session", "url": "https://checkout.stripe.test/new",
				"status": "open", "mode": "subscription", "created": 2000, "metadata": planMeta,
			})
			_, _ = w.Write(body)
		case r.Method == http.MethodGet && r.URL.Path == "/v1/checkout/sessions":
			mu.Lock()
			listedBy = r.URL.Query().Get("customer") + "/" + r.URL.Query().Get("status")
			mu.Unlock()
			body, _ := json.Marshal(map[string]any{
				"object": "list", "url": "/v1/checkout/sessions", "has_more": false,
				"data": []any{
					checkoutSessionJSON("cs_new", "subscription", 2000, planMeta),
					checkoutSessionJSON("cs_old_plan", "subscription", 1000, planMeta),
					checkoutSessionJSON("cs_old_offer", "payment", 1000, map[string]string{"offer_id": "credits_10"}),
					checkoutSessionJSON("cs_old_addon", "subscription", 1000, map[string]string{"offer_id": "addon_ai"}),
					// Opened by a racing request after this one: the newest stays open.
					checkoutSessionJSON("cs_newer_plan", "subscription", 3000, planMeta),
					// Same second: neither request can tell which is newer, so neither closes it.
					checkoutSessionJSON("cs_same_second", "subscription", 2000, planMeta),
				},
			})
			_, _ = w.Write(body)
		case r.Method == http.MethodPost && r.URL.Path == "/v1/checkout/sessions/cs_old_plan/expire":
			mu.Lock()
			expired = append(expired, "cs_old_plan")
			mu.Unlock()
			_, _ = w.Write([]byte(`{"id":"cs_old_plan","object":"checkout.session","status":"expired"}`))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))

	code, body := postCheckout(t, duplicateCheckoutMux(t), `{"plan_id":"pro","interval":"month"}`)
	if code != http.StatusOK || body["session_id"] != "cs_new" {
		t.Fatalf("checkout = %d %v", code, body)
	}
	detachedStripeSweeps.Wait()
	mu.Lock()
	defer mu.Unlock()
	if listedBy != "cus_dup/open" {
		t.Fatalf("listed open sessions for %q, want this customer's open ones", listedBy)
	}
	if !slices.Equal(expired, []string{"cs_old_plan"}) {
		t.Fatalf("expired %v, want only the older open plan checkout", expired)
	}
}

// The sweep is best effort: Stripe refusing it never blocks the new Checkout,
// and the duplicate-subscription alert stays the backstop.
func TestPlanCheckoutOpensWhenOlderCheckoutsCannotBeListed(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/checkout/sessions":
			_, _ = w.Write([]byte(`{"id":"cs_new","object":"checkout.session","url":"https://checkout.stripe.test/new","created":2000}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v1/checkout/sessions":
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))

	if code, body := postCheckout(t, duplicateCheckoutMux(t), `{"plan_id":"pro","interval":"month"}`); code != http.StatusOK || body["url"] != "https://checkout.stripe.test/new" {
		t.Fatalf("checkout = %d %v, want the new session despite the failed sweep", code, body)
	}
	detachedStripeSweeps.Wait()
}

// The sweep runs after the response: a Stripe list that hangs must not hold
// back the session the customer is waiting for.
func TestPlanCheckoutRespondsBeforeTheOlderCheckoutSweep(t *testing.T) {
	release := make(chan struct{})
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/v1/checkout/sessions":
			_, _ = w.Write([]byte(`{"id":"cs_new","object":"checkout.session","url":"https://checkout.stripe.test/new","created":2000}`))
		case r.Method == http.MethodGet && r.URL.Path == "/v1/checkout/sessions":
			<-release
			_, _ = w.Write([]byte(`{"object":"list","url":"/v1/checkout/sessions","has_more":false,"data":[]}`))
		default:
			t.Errorf("unexpected Stripe call: %s %s", r.Method, r.URL.Path)
			http.NotFound(w, r)
		}
	}))

	start := time.Now()
	code, body := postCheckout(t, duplicateCheckoutMux(t), `{"plan_id":"pro","interval":"month"}`)
	elapsed := time.Since(start)
	close(release)
	detachedStripeSweeps.Wait()
	if code != http.StatusOK || body["session_id"] != "cs_new" || elapsed > 2*time.Second {
		t.Fatalf("checkout = %d %v after %s, want the session before the sweep finished", code, body, elapsed)
	}
}
