package billing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type fakeHistoryStore struct {
	noopBillingStore
	state *BillingState
	prior bool
	err   error
}

func (f fakeHistoryStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return f.state, nil
}

func (f fakeHistoryStore) HasPriorPlanSubscription(context.Context, string) (bool, error) {
	return f.prior, f.err
}

func TestTrialDaysAfterEligibilityFailsClosed(t *testing.T) {
	t.Parallel()
	if got := trialDaysAfterEligibility(14, false, errors.New("stripe down")); got != 0 {
		t.Fatalf("lookup error must deny trial, got %d", got)
	}
	if got := trialDaysAfterEligibility(14, true, nil); got != 0 {
		t.Fatalf("prior subscription must deny trial, got %d", got)
	}
	if got := trialDaysAfterEligibility(14, false, nil); got != 14 {
		t.Fatalf("first-time subscriber must keep trial, got %d", got)
	}
	if got := trialDaysAfterEligibility(0, false, nil); got != 0 {
		t.Fatalf("no advertised trial stays 0, got %d", got)
	}
}

func TestProfileTrialEligibleReflectsLocalSubscriptionHistory(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	newUser := &identitykit.Profile{
		ID:                 "11111111-1111-4111-8111-111111111111",
		PlanID:             "free",
		SubscriptionStatus: "none",
	}

	h := NewHandler(fakeHistoryStore{prior: false}, nil, checkoutEnabledConfig())
	if !h.profileTrialEligible(ctx, newUser, &BillingState{ProfileID: newUser.ID, PlanID: "free", SubscriptionStatus: "none"}, "free") {
		t.Fatal("first-time free account must be trial_eligible")
	}

	if h.profileTrialEligible(ctx, newUser, &BillingState{ProfileID: newUser.ID, PlanID: "free", SubscriptionStatus: "canceled"}, "free") {
		t.Fatal("canceled ex-subscriber must not be trial_eligible")
	}

	hPrior := NewHandler(fakeHistoryStore{prior: true}, nil, checkoutEnabledConfig())
	if hPrior.profileTrialEligible(ctx, newUser, &BillingState{ProfileID: newUser.ID, PlanID: "free", SubscriptionStatus: "none"}, "free") {
		t.Fatal("account with prior subscription event must not be trial_eligible")
	}

	hErr := NewHandler(fakeHistoryStore{err: errors.New("db down")}, nil, checkoutEnabledConfig())
	if hErr.profileTrialEligible(ctx, newUser, &BillingState{ProfileID: newUser.ID, PlanID: "free", SubscriptionStatus: "none"}, "free") {
		t.Fatal("lookup error must fail closed to trial_eligible=false")
	}

	if h.profileTrialEligible(ctx, newUser, &BillingState{ProfileID: newUser.ID, PlanID: "pro", SubscriptionStatus: "active"}, "pro") {
		t.Fatal("active subscriber must not be trial_eligible")
	}
}

func TestProCheckoutTrialAndBillingMeEligibility(t *testing.T) {
	viewer := &identitykit.Profile{
		ID:                 "11111111-1111-4111-8111-111111111111",
		PlanID:             "free",
		SubscriptionStatus: "none",
	}
	plans := []entitlement.Plan{
		{ID: "free", Name: "Free", Interval: "month", Visible: true, Active: true},
		{
			ID: "pro", Name: "Pro", PriceCents: 1700, Interval: "month", TrialDays: 7,
			Visible: true, Active: true,
			Prices: []entitlement.PlanPrice{
				{Interval: IntervalWeek, PriceBook: PriceBookStandard, PriceCents: 700, Currency: "usd", StripePriceID: "price_wk", TrialDays: 0, Visible: true, Active: true},
				{Interval: IntervalMonth, PriceBook: PriceBookStandard, PriceCents: 1700, Currency: "usd", StripePriceID: "price_mo", TrialDays: 7, Visible: true, Active: true},
				{Interval: IntervalYear, PriceBook: PriceBookStandard, PriceCents: 7900, Currency: "usd", StripePriceID: "price_yr", TrialDays: 7, Visible: true, Active: true},
			},
		},
	}

	var listSubsStatus = http.StatusOK
	var lastPaymentMethodCollection string
	var lastTrialDays string
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/v1/subscriptions":
			if listSubsStatus != http.StatusOK {
				w.WriteHeader(listSubsStatus)
				_, _ = w.Write([]byte(`{"error":{"type":"api_error","message":"boom"}}`))
				return
			}
			_, _ = w.Write([]byte(`{"object":"list","data":[],"has_more":false}`))
		case "/v1/checkout/sessions":
			if r.Method == http.MethodGet {
				emptyStripeListHandler(r.URL.Path).ServeHTTP(w, r)
				return
			}
			if err := r.ParseForm(); err != nil {
				t.Fatal(err)
			}
			lastPaymentMethodCollection = r.Form.Get("payment_method_collection")
			lastTrialDays = r.Form.Get("subscription_data[trial_period_days]")
			_, _ = w.Write([]byte(`{"id":"cs_trial","url":"https://checkout.stripe.test/trial"}`))
		default:
			http.NotFound(w, r)
		}
	}))

	newMux := func(prior bool) *http.ServeMux {
		store := fakeHistoryStore{
			state: &BillingState{
				ProfileID:          viewer.ID,
				PlanID:             "free",
				SubscriptionStatus: "none",
				StripeCustomerID:   "cus_trial_1",
			},
			prior: prior,
		}
		h := NewHandler(store, addonTestAuth{p: viewer}, checkoutEnabledConfig())
		WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)
		mux := http.NewServeMux()
		h.Register(mux)
		return mux
	}

	// 1. New customer: /api/billing/me reports trial_eligible=true and checkout starts a 7-day card-required trial.
	mux := newMux(false)
	meRec := httptest.NewRecorder()
	mux.ServeHTTP(meRec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if meRec.Code != http.StatusOK {
		t.Fatalf("GET /api/billing/me status = %d", meRec.Code)
	}
	var meBody map[string]any
	if err := json.Unmarshal(meRec.Body.Bytes(), &meBody); err != nil {
		t.Fatal(err)
	}
	if meBody["trial_eligible"] != true {
		t.Fatalf("new customer trial_eligible = %v, want true", meBody["trial_eligible"])
	}

	code, _ := postCheckout(t, mux, `{"plan_id":"pro","interval":"month"}`)
	if code != http.StatusOK {
		t.Fatalf("checkout status = %d, want 200", code)
	}
	if lastPaymentMethodCollection != "always" || lastTrialDays != "7" {
		t.Fatalf("got payment_method_collection=%q trial_period_days=%q, want always and 7",
			lastPaymentMethodCollection, lastTrialDays)
	}

	// 2. Returning ex-subscriber: /api/billing/me reports trial_eligible=false and checkout omits trial_period_days.
	returningMux := newMux(true)
	meRec2 := httptest.NewRecorder()
	returningMux.ServeHTTP(meRec2, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	var meBody2 map[string]any
	_ = json.Unmarshal(meRec2.Body.Bytes(), &meBody2)
	if meBody2["trial_eligible"] != false {
		t.Fatalf("returning customer trial_eligible = %v, want false", meBody2["trial_eligible"])
	}

	lastPaymentMethodCollection, lastTrialDays = "", ""
	code, _ = postCheckout(t, returningMux, `{"plan_id":"pro","interval":"month"}`)
	if code != http.StatusOK {
		t.Fatalf("returning checkout status = %d, want 200", code)
	}
	if lastTrialDays != "" {
		t.Fatalf("returning customer got trial_period_days=%q, want none", lastTrialDays)
	}

	// 3. Stripe lookup failure refuses checkout with 503 instead of silently dropping the 7-day trial.
	listSubsStatus = http.StatusInternalServerError
	code, _ = postCheckout(t, mux, `{"plan_id":"pro","interval":"month"}`)
	if code != http.StatusServiceUnavailable {
		t.Fatalf("checkout on Stripe eligibility lookup failure = %d, want 503", code)
	}
}

// A subscription whose first payment never went through never trialed or
// billed. Stripe's check (customerEverSubscribed) already skips it; the local
// one counted the incomplete subscription on file, so a declined first card
// cost a genuine new subscriber the advertised trial.
func TestNeverStartedSubscriptionDoesNotSpendTheTrial(t *testing.T) {
	ctx := context.Background()
	viewer := &identitykit.Profile{ID: "44444444-4444-4444-8444-444444444444", PlanID: "free", SubscriptionStatus: "none"}
	h := NewHandler(fakeHistoryStore{}, nil, checkoutEnabledConfig())
	for _, tc := range []struct {
		name  string
		state *BillingState
		spent bool
	}{
		{"incomplete on file", &BillingState{StripeSubscriptionID: "sub_inc", SubscriptionStatus: "incomplete"}, false},
		{"expired incomplete on file", &BillingState{StripeSubscriptionID: "sub_inc", SubscriptionStatus: "incomplete_expired"}, false},
		{"active", &BillingState{StripeSubscriptionID: "sub_1", SubscriptionStatus: "active"}, true},
		{"past due", &BillingState{StripeSubscriptionID: "sub_1", SubscriptionStatus: "past_due"}, true},
		{"subscription with an unknown status", &BillingState{StripeSubscriptionID: "sub_1", SubscriptionStatus: "paused"}, true},
	} {
		got, err := h.localEverSubscribed(ctx, viewer, tc.state)
		if err != nil || got != tc.spent {
			t.Fatalf("%s: localEverSubscribed = %v, %v; want %v", tc.name, got, err, tc.spent)
		}
	}
	if !h.profileTrialEligible(ctx, viewer, &BillingState{
		ProfileID: viewer.ID, PlanID: "free", SubscriptionStatus: "incomplete", StripeSubscriptionID: "sub_inc",
	}, "free") {
		t.Fatal("a declined first payment must leave the account trial eligible")
	}
}
