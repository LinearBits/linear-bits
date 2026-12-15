package billing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestAllowReturnURL(t *testing.T) {
	h := NewHandler(nil, nil, config.Config{
		AppURL:         "https://app.example.com",
		AllowedOrigins: []string{"https://preview.example.com"},
	})

	cases := []struct {
		raw  string
		want bool
	}{
		{"", true},
		{"https://app.example.com/profile?billing=success", true},
		{"https://preview.example.com/profile", true},
		{"https://evil.example.com/phish", false},
		{"javascript:alert(1)", false},
		{"/relative", false},
	}
	for _, tc := range cases {
		if got := h.allowReturnURL(tc.raw); got != tc.want {
			t.Fatalf("allowReturnURL(%q)=%v want %v", tc.raw, got, tc.want)
		}
	}

	// APP_URL / ALLOWED_ORIGINS may carry a path; only the origin matters.
	hPath := NewHandler(nil, nil, config.Config{
		AppURL:         "https://linearpad.linearbits.com/learn",
		AllowedOrigins: []string{"https://preview.example.com/app"},
	})
	if !hPath.allowReturnURL("https://linearpad.linearbits.com/profile") {
		t.Fatal("APP_URL with path should still allow same-host return URL")
	}
	if !hPath.allowReturnURL("https://preview.example.com/profile") {
		t.Fatal("ALLOWED_ORIGINS with path should still allow same-host return URL")
	}
}

func TestHandlePortalClientErrors(t *testing.T) {
	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}

	t.Run("no stripe customer is 409", func(t *testing.T) {
		h := NewHandler(noopBillingStore{}, addonTestAuth{p: signedIn}, checkoutEnabledConfig())
		mux := http.NewServeMux()
		h.Register(mux)
		req := httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{"return_url":"https://app.example.com/profile"}`))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, req)
		if rr.Code != http.StatusConflict {
			t.Fatalf("status=%d body=%s want 409", rr.Code, rr.Body.String())
		}
		if !strings.Contains(rr.Body.String(), ErrNoBillingAccount.Error()) {
			t.Fatalf("body=%s want ErrNoBillingAccount", rr.Body.String())
		}
	})

	t.Run("disallowed return url is 400", func(t *testing.T) {
		h := NewHandler(
			portalCustomerStore{customerID: "cus_test"},
			addonTestAuth{p: signedIn},
			checkoutEnabledConfig(),
		)
		mux := http.NewServeMux()
		h.Register(mux)
		req := httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{"return_url":"https://evil.example/phish"}`))
		req.Header.Set("Content-Type", "application/json")
		rr := httptest.NewRecorder()
		mux.ServeHTTP(rr, req)
		if rr.Code != http.StatusBadRequest {
			t.Fatalf("status=%d body=%s want 400", rr.Code, rr.Body.String())
		}
		if !strings.Contains(rr.Body.String(), ErrInvalidReturnURL.Error()) {
			t.Fatalf("body=%s want ErrInvalidReturnURL", rr.Body.String())
		}
	})
}

type portalCustomerStore struct {
	customerID string
}

func (s portalCustomerStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return &BillingState{StripeCustomerID: s.customerID}, nil
}
func (portalCustomerStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	return nil, nil
}
func (portalCustomerStore) SetStripeCustomerID(context.Context, string, string) error { return nil }
func (portalCustomerStore) UpdateSubscription(context.Context, string, string, string, string, *time.Time) error {
	return nil
}
func (portalCustomerStore) ClearSubscription(context.Context, string) error { return nil }
func (portalCustomerStore) WebhookEventProcessed(context.Context, string) (bool, error) {
	return false, nil
}
func (portalCustomerStore) TryRecordWebhookEvent(context.Context, string, string, string) (bool, error) {
	return true, nil
}
func (portalCustomerStore) MarkWebhookEventProcessed(context.Context, string, string) error {
	return nil
}
func (portalCustomerStore) ReleaseWebhookEvent(context.Context, string, string) error { return nil }
func (portalCustomerStore) ShouldApplySubscriptionEvent(context.Context, string, time.Time) (bool, error) {
	return true, nil
}
func (portalCustomerStore) MarkSubscriptionEventApplied(context.Context, string, time.Time) error {
	return nil
}

func TestCheckoutRequiresConfig(t *testing.T) {
	h := NewHandler(nil, nil, config.Config{})
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)
	if rr.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d want 503", rr.Code)
	}
}

func TestCheckoutEnabledRequiresWebhook(t *testing.T) {
	h := NewHandler(nil, nil, config.Config{
		StripeSecretKey: "sk_test",
		AppURL:          "https://app.example.com",
	})
	if h.CheckoutEnabled() {
		t.Fatal("CheckoutEnabled should be false without webhook secret")
	}
	h2 := NewHandler(nil, nil, config.Config{
		StripeSecretKey:                   "sk_test",
		AppURL:                            "https://app.example.com",
		StripeWebhookSecret:               "whsec_test",
		StripePortalConfigurationStandard: "bpc_standard",
	})
	if !h2.CheckoutEnabled() {
		t.Fatal("CheckoutEnabled should not require a legacy plan price when webhook and portal infrastructure is configured")
	}
}

func TestPortalStillHandlesExistingAccountsWithoutWebhookSecret(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, config.Config{
		StripeSecretKey:                   "sk_test",
		AppURL:                            "https://app.example.com",
		StripePortalConfigurationStandard: "bpc_standard",
	})
	if h.CheckoutEnabled() {
		t.Fatal("new checkout must stay closed without webhook verification")
	}
	if !h.portalConfiguredForState(context.Background(), &BillingState{PlanID: PlanPro, PriceBook: PriceBookStandard}) {
		t.Fatal("the existing Pro portal should remain configured without a webhook secret")
	}
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{"return_url":"https://app.example.com/profile"}`))
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), ErrNoBillingAccount.Error()) {
		t.Fatalf("portal status=%d body=%s; want account-specific response", rec.Code, rec.Body.String())
	}
}

func TestProPortalAvailabilityRequiresItsConfiguration(t *testing.T) {
	store := authoritativeBillingStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "active",
		StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: PriceBookStandard,
	}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, config.Config{
		StripeSecretKey:     "sk_test",
		StripeWebhookSecret: "whsec_test",
		AppURL:              "https://app.example.com",
	})
	h.SetEngine(entitlement.NewMemoryEngine(nil, nil, nil))
	mux := http.NewServeMux()
	h.Register(mux)

	me := httptest.NewRecorder()
	mux.ServeHTTP(me, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if me.Code != http.StatusOK {
		t.Fatalf("billing me status=%d body=%s", me.Code, me.Body.String())
	}
	var body struct {
		PortalAvailable bool `json:"portal_available"`
	}
	if err := json.Unmarshal(me.Body.Bytes(), &body); err != nil || body.PortalAvailable {
		t.Fatalf("portal availability=%v err=%v; want false", body.PortalAvailable, err)
	}

	portal := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{"return_url":"https://app.example.com/profile"}`))
	mux.ServeHTTP(portal, req)
	if portal.Code != http.StatusServiceUnavailable || !strings.Contains(portal.Body.String(), ErrBillingNotConfigured.Error()) {
		t.Fatalf("portal status=%d body=%s; want missing configuration", portal.Code, portal.Body.String())
	}
}

// Every Pro subscriber manages their card and cancels through the Standard
// portal configuration: createPortalSession refuses a Pro account without one
// (ErrBillingNotConfigured, a 503 at the route). Selling Pro in an environment
// that has the Stripe key, webhook secret and app URL but not that configuration
// would start subscriptions nobody can update or cancel, which turns into
// disputes, so checkout stays closed until it is set.
func TestCheckoutEnabledRequiresTheStandardPortalConfiguration(t *testing.T) {
	cfg := config.Config{
		StripeSecretKey:     "sk_test",
		AppURL:              "https://app.example.com",
		StripeWebhookSecret: "whsec_test",
	}
	if NewHandler(nil, nil, cfg).CheckoutEnabled() {
		t.Fatal("checkout opened without STRIPE_PORTAL_CONFIGURATION_STANDARD; Pro subscribers could not open the portal")
	}
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	if !NewHandler(nil, nil, cfg).CheckoutEnabled() {
		t.Fatal("checkout stayed closed with every prerequisite configured")
	}
}

func TestCreditsCheckoutRequiresConfig(t *testing.T) {
	h := NewHandler(nil, nil, config.Config{
		StripeSecretKey: "sk_test",
		AppURL:          "https://app.example.com",
	})
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/credits/checkout", nil)
	rr := httptest.NewRecorder()
	mux.ServeHTTP(rr, req)
	if rr.Code != http.StatusServiceUnavailable {
		t.Fatalf("credits checkout status=%d want 503 without webhook", rr.Code)
	}
}

func TestCheckoutBlocksWhenLiveCatalogPriceCannotBeVerified(t *testing.T) {
	previous := catalogCache.Load()
	plans := []Plan{{ID: PlanPro, Name: "Pro", PriceCents: 1700, Interval: IntervalMonth}}
	catalogCache.Store(&plans)
	t.Cleanup(func() { catalogCache.Store(previous) })

	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: signedIn}, checkoutEnabledConfig())
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/billing/checkout",
		strings.NewReader(`{"plan_id":"pro","interval":"month"}`),
	)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d body=%s want 503", rec.Code, rec.Body.String())
	}
	if rec.Header().Get("Retry-After") != "60" {
		t.Fatalf("Retry-After=%q want 60", rec.Header().Get("Retry-After"))
	}
	if !strings.Contains(rec.Body.String(), "live billing price is temporarily unavailable") {
		t.Fatalf("body=%s want live-price error", rec.Body.String())
	}
}

func TestCheckoutRejectsUnknownKindBeforePlanFallback(t *testing.T) {
	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: signedIn}, checkoutEnabledConfig())
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", strings.NewReader(`{"kind":"unexpected","plan_id":"pro","interval":"month"}`))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest || !strings.Contains(rec.Body.String(), "invalid checkout kind") {
		t.Fatalf("status=%d body=%s want invalid checkout kind", rec.Code, rec.Body.String())
	}
}

// /api/billing/me is per-account data and must never be cached — a shared cache
// could serve one user's plan/limits to another, and browser caching would hide
// a just-applied webhook or resync.
func TestBillingMeIsNotPubliclyCached(t *testing.T) {
	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: signedIn}, checkoutEnabledConfig())
	h.SetEngine(entitlement.NewMemoryEngine(nil, nil, nil))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	if got := rec.Header().Get("Cache-Control"); got != "no-store" {
		t.Fatalf("Cache-Control=%q want no-store on per-account /me", got)
	}
}

func TestTypedErrors(t *testing.T) {
	if !errors.Is(ErrInvalidPlan, ErrInvalidPlan) {
		t.Fatal("ErrInvalidPlan identity")
	}
	if errors.Is(ErrInvalidPlan, ErrNoBillingAccount) {
		t.Fatal("errors should differ")
	}
}
