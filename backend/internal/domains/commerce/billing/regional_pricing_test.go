package billing

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/stripe/stripe-go/v82"

	embeddeddb "github.com/LinearBits/linear-bits/db"
	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func regionalProPlan(accessIntervals ...string) entitlement.Plan {
	prices := []entitlement.PlanPrice{
		{PriceBook: PriceBookStandard, Interval: IntervalWeek, PriceCents: 700, Currency: "usd", StripePriceID: "price_std_week", Active: true, Visible: true},
		{PriceBook: PriceBookStandard, Interval: IntervalMonth, PriceCents: 1700, Currency: "usd", StripePriceID: "price_std_month", Active: true, Visible: true},
		{PriceBook: PriceBookStandard, Interval: IntervalYear, PriceCents: 7900, Currency: "usd", StripePriceID: "price_std_year", Active: true, Visible: true},
	}
	access := map[string]entitlement.PlanPrice{
		IntervalWeek:  {PriceBook: PriceBookAccess, Interval: IntervalWeek, PriceCents: 200, Currency: "usd", StripePriceID: "price_access_week", Active: true, Visible: true},
		IntervalMonth: {PriceBook: PriceBookAccess, Interval: IntervalMonth, PriceCents: 600, Currency: "usd", StripePriceID: "price_access_month", Active: true, Visible: true},
		IntervalYear:  {PriceBook: PriceBookAccess, Interval: IntervalYear, PriceCents: 3000, Currency: "usd", StripePriceID: "price_access_year", Active: true, Visible: true},
	}
	for _, interval := range accessIntervals {
		prices = append(prices, access[interval])
	}
	return entitlement.Plan{ID: PlanPro, Name: "Pro", Interval: IntervalMonth, Visible: true, Active: true, Prices: prices}
}

func trustedCountryRequest(t *testing.T, country string, trusted bool) *http.Request {
	t.Helper()
	r := httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil)
	r.Header.Set("X-LinearBits-Country", country)
	if trusted {
		r.Header.Set("X-LinearBits-Edge-Secret", "edge-test-secret")
	}
	return r
}

func TestPricingContextUsesOnlyTrustedEligibleCountries(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-test-secret")
	h := &Handler{
		regionalAccessPricing: true,
		countryPriceBookLookup: func(_ context.Context, book, country string) bool {
			return book == PriceBookAccess && country == "IN"
		},
	}
	tests := []struct {
		name, country string
		trusted       bool
		wantBook      string
		wantCountry   bool
	}{
		{"india", "IN", true, PriceBookAccess, true},
		{"united states", "US", true, PriceBookStandard, true},
		{"germany", "DE", true, PriceBookStandard, true},
		{"unknown alphabetic code", "ZZ", true, PriceBookStandard, false},
		{"direct spoof", "IN", false, PriceBookStandard, false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := h.pricingContext(trustedCountryRequest(t, tc.country, tc.trusted))
			if got.PriceBook != tc.wantBook || (got.CountryCode != nil) != tc.wantCountry {
				t.Fatalf("pricing context=%+v", got)
			}
			if got.AdaptivePricing != (tc.wantBook == PriceBookAccess) {
				t.Fatalf("adaptive_pricing=%v", got.AdaptivePricing)
			}
		})
	}
}

func TestRegionalCatalogDoesNotLeakOtherPriceBook(t *testing.T) {
	h := &Handler{}
	plan := regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)
	rows := h.appendPriceRowsForBook([]entitlement.Plan{plan}, PriceBookAccess)
	if len(rows) != 3 {
		t.Fatalf("rows=%d want 3", len(rows))
	}
	for _, row := range rows {
		if row.PriceCents == 700 || row.PriceCents == 1700 || row.PriceCents == 7900 {
			t.Fatalf("standard amount leaked into access row: %+v", row)
		}
		for _, price := range row.Prices {
			if price.PriceBook != PriceBookAccess || price.PriceCents == 1700 {
				t.Fatalf("nested price leaked across books: %+v", price)
			}
		}
	}
}

func TestAccessMissingCycleNeverFallsBackToStandard(t *testing.T) {
	plan := regionalProPlan(IntervalMonth)
	h := &Handler{engine: entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{plan})}
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	if got := h.priceIDForPlanBook(r, PlanPro, IntervalWeek, PriceBookAccess); got != "" {
		t.Fatalf("missing Access week fell back to %q", got)
	}
	if got := h.priceIDForPlanBook(r, PlanPro, IntervalMonth, PriceBookAccess); got != "price_access_month" {
		t.Fatalf("Access month=%q", got)
	}
}

func TestAccessMarketKeepsStarterOnStandardPriceBook(t *testing.T) {
	starter := entitlement.Plan{ID: PlanStarter, Name: "Starter", Interval: IntervalMonth, Visible: true, Active: true,
		Prices: []entitlement.PlanPrice{{PriceBook: PriceBookStandard, Interval: IntervalMonth, PriceCents: 200,
			Currency: "usd", StripePriceID: "price_starter", Active: true, Visible: true}}}
	h := &Handler{engine: entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{starter})}
	rows := h.appendPriceRowsForBook([]entitlement.Plan{starter}, PriceBookAccess)
	if len(rows) != 1 || rows[0].ID != PlanStarter || rows[0].PriceCents != 200 || len(rows[0].Prices) != 1 || rows[0].Prices[0].PriceBook != PriceBookStandard {
		t.Fatalf("Starter changed in Access market: %+v", rows)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	if got := h.priceIDForPlanBook(r, PlanStarter, IntervalMonth, PriceBookStandard); got != "price_starter" {
		t.Fatalf("Starter Standard price=%q", got)
	}
}

func TestEligibleCountryStarterExpectedStandardDoesNotConflict(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-test-secret")
	var metadataBook string
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/checkout/sessions" {
			http.NotFound(w, r)
			return
		}
		if r.Method == http.MethodGet {
			emptyStripeListHandler(r.URL.Path).ServeHTTP(w, r)
			return
		}
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		metadataBook = r.Form.Get("metadata[price_book]")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"cs_starter","url":"https://checkout.stripe.test/starter"}`))
	}))
	starter := entitlement.Plan{ID: PlanStarter, Name: "Starter", Interval: IntervalMonth, Visible: true, Active: true,
		Prices: []entitlement.PlanPrice{{PriceBook: PriceBookStandard, Interval: IntervalMonth, PriceCents: 200,
			Currency: "usd", StripePriceID: "price_starter", Active: true, Visible: true}}}
	store := &scopedStore{state: &BillingState{ProfileID: "profile-1", StripeCustomerID: "cus_1"}}
	cfg := checkoutEnabledConfig()
	cfg.RegionalAccessPricingEnabled = true
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, cfg)
	h.countryPriceBookLookup = func(context.Context, string, string) bool { return true }
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{starter}))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", strings.NewReader(
		`{"plan_id":"starter","interval":"month","expected_price_book":"standard"}`))
	req.Header.Set("X-LinearBits-Country", "IN")
	req.Header.Set("X-LinearBits-Edge-Secret", "edge-test-secret")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK || metadataBook != PriceBookStandard {
		t.Fatalf("status=%d metadata_book=%q body=%s", rec.Code, metadataBook, rec.Body.String())
	}
}

func TestCheckoutRejectsChangedPriceBook(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-test-secret")
	cfg := checkoutEnabledConfig()
	cfg.RegionalAccessPricingEnabled = true
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, cfg)
	h.countryPriceBookLookup = func(context.Context, string, string) bool { return true }
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", strings.NewReader(
		`{"plan_id":"pro","interval":"month","expected_price_book":"standard"}`))
	req.Header.Set("X-LinearBits-Country", "IN")
	req.Header.Set("X-LinearBits-Edge-Secret", "edge-test-secret")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "pricing_changed") {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestCheckoutRejectsStaleQuoteWithinSamePriceBook(t *testing.T) {
	createdPrices := make(chan string, 3)
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			emptyStripeListHandler(r.URL.Path).ServeHTTP(w, r)
			return
		}
		if r.URL.Path != "/v1/checkout/sessions" {
			http.NotFound(w, r)
			return
		}
		if err := r.ParseForm(); err != nil {
			http.Error(w, "invalid test request", http.StatusBadRequest)
			return
		}
		createdPrices <- r.Form.Get("line_items[0][price]")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"cs_pro","url":"https://checkout.stripe.test/pro"}`))
	}))
	store := &scopedStore{state: &BillingState{ProfileID: "profile-1", StripeCustomerID: "cus_1"}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	plan := regionalProPlan(IntervalWeek)
	for i := range plan.Prices {
		if plan.Prices[i].Interval == IntervalWeek && plan.Prices[i].PriceBook == PriceBookStandard {
			plan.Prices[i].Currency = "eur"
		}
	}
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{plan}))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	post := func(quote string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", strings.NewReader(
			`{"plan_id":"pro","interval":"week","expected_price_book":"standard","expected_price":`+quote+`}`))
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, req)
		return rec
	}
	catalog := httptest.NewRecorder()
	mux.ServeHTTP(catalog, httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil))
	var data entitlement.Catalog
	if err := json.Unmarshal(catalog.Body.Bytes(), &data); err != nil || catalog.Code != http.StatusOK {
		t.Fatalf("status=%d err=%v", catalog.Code, err)
	}
	currencies := map[string]string{}
	for _, row := range data.Plans {
		if row.ID == PlanPro {
			currencies[row.Interval] = row.Currency
		}
	}
	if currencies[IntervalWeek] != "eur" || currencies[IntervalMonth] != "usd" {
		t.Fatalf("catalog cycle currencies = %v", currencies)
	}
	for _, quote := range []string{`{"price_cents":600,"currency":"eur"}`, `{"price_cents":700,"currency":"usd"}`} {
		rec := post(quote)
		if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), "pricing_changed") || len(createdPrices) != 0 {
			t.Fatalf("stale quote opened checkout: status=%d sessions=%d body=%s", rec.Code, len(createdPrices), rec.Body.String())
		}
	}
	if rec := post(`{"price_cents":700,"currency":"eur"}`); rec.Code != http.StatusOK || len(createdPrices) != 1 {
		t.Fatalf("current quote: status=%d sessions=%d body=%s", rec.Code, len(createdPrices), rec.Body.String())
	}
	if price := <-createdPrices; price != "price_std_week" {
		t.Fatalf("current quote created price %q", price)
	}
}

// Only the Standard portal gates checkout as a whole. A missing or shared Access
// portal used to switch off every checkout worldwide; it now withholds only
// Access-book Pro, which accessPriceBookReady refuses without distinct portals.
func TestRegionalLaunchGatesOnlyAccessCheckoutOnTheAccessPortal(t *testing.T) {
	cfg := checkoutEnabledConfig()
	cfg.RegionalAccessPricingEnabled = true
	cfg.StripePortalConfigurationStandard = "" // the shared config carries one; this case has neither
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, cfg)
	if h.CheckoutEnabled() {
		t.Fatal("checkout enabled without a Standard portal configuration")
	}
	plans := []entitlement.Plan{regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)}
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	for name, access := range map[string]string{"missing": "", "shared": "bpc_standard"} {
		cfg.StripePortalConfigurationAccess = access
		h := NewHandler(noopBillingStore{}, addonTestAuth{}, cfg)
		if !h.CheckoutEnabled() {
			t.Fatalf("%s Access portal disabled Standard checkout worldwide", name)
		}
		if h.accessPriceBookReady(context.Background(), plans) {
			t.Fatalf("%s Access portal still sold Access-book Pro", name)
		}
	}
	cfg.StripePortalConfigurationAccess = "bpc_access"
	if !NewHandler(noopBillingStore{}, addonTestAuth{}, cfg).CheckoutEnabled() {
		t.Fatal("checkout stayed disabled with both distinct portal configurations")
	}
}

func TestHandlerCopiesShareRegionalReadinessCache(t *testing.T) {
	h := NewHandler(noopBillingStore{}, nil, checkoutEnabledConfig())
	copy := *h
	if h.accessReadiness == nil || copy.accessReadiness != h.accessReadiness {
		t.Fatal("Handler copies must share one initialized regional readiness cache")
	}
}

func TestAccessCatalogFailsClosedWithoutPortalReadiness(t *testing.T) {
	t.Setenv("EDGE_PROXY_SECRET", "edge-test-secret")
	cfg := checkoutEnabledConfig()
	cfg.RegionalAccessPricingEnabled = true
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, cfg)
	h.countryPriceBookLookup = func(context.Context, string, string) bool { return true }
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{
		{ID: PlanFree, Name: "Free", Visible: true, Active: true},
		regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear),
	}))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	req := trustedCountryRequest(t, "IN", true)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	var body entitlement.Catalog
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.PricingContext == nil || body.PricingContext.PriceBook != PriceBookAccess || body.CheckoutEnabled {
		t.Fatalf("catalog readiness=%+v", body)
	}
	for _, plan := range body.Plans {
		if plan.ID == PlanPro {
			t.Fatal("unvalidated Access Pro remained advertised")
		}
	}
}

func TestRegionalStripeValidationRejectsWrongAmount(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"price_bad","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":199,"type":"recurring","product":"prod_pro","recurring":{"interval":"week","interval_count":1,"usage_type":"licensed"}}`))
	}))
	_, err := newStripeAPI("sk_test").validateStripePriceSet(context.Background(), []RegionalPriceCandidate{{
		Interval: IntervalWeek, PriceCents: 200, StripePriceID: "price_bad",
	}}, "")
	if err == nil {
		t.Fatal("wrong Stripe amount passed readiness validation")
	}
}

func TestRegionalStripeValidationRejectsMeteredPrice(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"price_metered","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":200,"type":"recurring","product":"prod_pro","recurring":{"interval":"week","interval_count":1,"usage_type":"metered"}}`))
	}))
	_, err := newStripeAPI("sk_test").validateStripePriceSet(context.Background(), []RegionalPriceCandidate{{
		Interval: IntervalWeek, PriceCents: 200, StripePriceID: "price_metered",
	}}, "")
	if err == nil {
		t.Fatal("metered Stripe Price passed fixed-price validation")
	}
}

func TestRegionalStripeValidationRejectsVariableAmountMechanisms(t *testing.T) {
	for _, tc := range []struct {
		name, extra string
	}{
		{"quantity transform", `,"transform_quantity":{"divide_by":10,"round":"up"}`},
		{"custom unit amount", `,"custom_unit_amount":{"enabled":true}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write([]byte(`{"id":"price_variable","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":200,"type":"recurring","product":"prod_pro","recurring":{"interval":"week","interval_count":1,"usage_type":"licensed"}` + tc.extra + `}`))
			}))
			_, err := newStripeAPI("sk_test").validateStripePriceSet(context.Background(), []RegionalPriceCandidate{{
				Interval: IntervalWeek, PriceCents: 200, StripePriceID: "price_variable",
			}}, "")
			if err == nil {
				t.Fatalf("%s passed fixed-price validation", tc.name)
			}
		})
	}
}

func TestStandardMutationRejectsActiveAccessOnDifferentProduct(t *testing.T) {
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/v1/prices/") {
			id := strings.TrimPrefix(r.URL.Path, "/v1/prices/")
			prices := map[string]struct {
				amount   int
				interval string
			}{
				"price_std_week": {700, "week"}, "price_std_month": {1700, "month"}, "price_std_year": {7900, "year"},
				"price_access_week": {200, "week"}, "price_access_month": {600, "month"}, "price_access_year": {3000, "year"},
			}
			price := prices[id]
			product := "prod_pro"
			if strings.Contains(id, "access") {
				product = "prod_other"
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"id":"` + id + `","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":` +
				strconv.Itoa(price.amount) + `,"type":"recurring","product":"` + product + `","recurring":{"interval":"` + price.interval + `","interval_count":1,"usage_type":"licensed"}}`))
			return
		}
		if strings.HasSuffix(r.URL.Path, "/bpc_standard") {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"id":"bpc_standard","active":true,"features":{"subscription_cancel":{"enabled":true},"subscription_update":{"enabled":true,"default_allowed_updates":["price"],"products":[{"product":"prod_pro","prices":["price_std_week","price_std_month","price_std_year"]}]}}}`))
			return
		}
		http.NotFound(w, r)
	}))
	cfg := checkoutEnabledConfig()
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(noopBillingStore{}, nil, cfg)
	plans := []entitlement.Plan{regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)}
	err := h.ValidateStandardPriceBook(context.Background(), regionalPriceCandidates(plans, PriceBookStandard), regionalPriceCandidates(plans, PriceBookAccess))
	if err == nil {
		t.Fatal("Standard mutation accepted active Access Prices on another product")
	}
}

func TestPortalValidationRejectsCrossBookPrice(t *testing.T) {
	configuration := &stripe.BillingPortalConfiguration{Active: true, Features: &stripe.BillingPortalConfigurationFeatures{
		SubscriptionCancel: &stripe.BillingPortalConfigurationFeaturesSubscriptionCancel{Enabled: true},
		SubscriptionUpdate: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdate{Enabled: true,
			DefaultAllowedUpdates: []stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdate{
				stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdatePrice,
			},
			Products: []*stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProduct{{
				Product: "prod_pro", Prices: []string{"price_std_week", "price_std_month", "price_std_year", "price_access_month"},
			}},
		},
	}}
	if err := validatePortalPriceIsolation(configuration, "prod_pro", []string{"price_std_month", "price_std_week", "price_std_year"}); err == nil {
		t.Fatal("portal accepted a cross-book Pro price")
	}
}

func TestPortalValidationRejectsExtraProduct(t *testing.T) {
	configuration := &stripe.BillingPortalConfiguration{Active: true, Features: &stripe.BillingPortalConfigurationFeatures{
		SubscriptionCancel: &stripe.BillingPortalConfigurationFeaturesSubscriptionCancel{Enabled: true},
		SubscriptionUpdate: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdate{Enabled: true,
			DefaultAllowedUpdates: []stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdate{
				stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdatePrice,
			},
			Products: []*stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProduct{
				{Product: "prod_pro", Prices: []string{"price_std_month", "price_std_week", "price_std_year"}},
				{Product: "prod_other", Prices: []string{"price_other"}},
			},
		},
	}}
	if err := validatePortalPriceIsolation(configuration, "prod_pro", []string{"price_std_month", "price_std_week", "price_std_year"}); err == nil {
		t.Fatal("portal accepted an extra switchable product")
	}
}

func TestPortalValidationRequiresCancellation(t *testing.T) {
	configuration := &stripe.BillingPortalConfiguration{Active: true, Features: &stripe.BillingPortalConfigurationFeatures{
		SubscriptionUpdate: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdate{Enabled: true,
			DefaultAllowedUpdates: []stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdate{
				stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdatePrice,
			},
			Products: []*stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProduct{{
				Product: "prod_pro", Prices: []string{"price_std_month", "price_std_week", "price_std_year"},
			}},
		},
	}}
	if err := validatePortalPriceIsolation(configuration, "prod_pro", []string{"price_std_month", "price_std_week", "price_std_year"}); err == nil {
		t.Fatal("portal without subscription cancellation passed validation")
	}
}

func TestPortalValidationRequiresPriceUpdates(t *testing.T) {
	configuration := &stripe.BillingPortalConfiguration{Active: true, Features: &stripe.BillingPortalConfigurationFeatures{
		SubscriptionCancel: &stripe.BillingPortalConfigurationFeaturesSubscriptionCancel{Enabled: true},
		SubscriptionUpdate: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdate{Enabled: true,
			Products: []*stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProduct{{
				Product: "prod_pro", Prices: []string{"price_std_month", "price_std_week", "price_std_year"},
			}},
		},
	}}
	if err := validatePortalPriceIsolation(configuration, "prod_pro", []string{"price_std_month", "price_std_week", "price_std_year"}); err == nil {
		t.Fatal("portal without subscription price updates passed validation")
	}
}

func TestPortalValidationRejectsExtraUpdateTypes(t *testing.T) {
	configuration := &stripe.BillingPortalConfiguration{Active: true, Features: &stripe.BillingPortalConfigurationFeatures{
		SubscriptionCancel: &stripe.BillingPortalConfigurationFeaturesSubscriptionCancel{Enabled: true},
		SubscriptionUpdate: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdate{Enabled: true,
			DefaultAllowedUpdates: []stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdate{
				stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdatePrice,
				stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdateQuantity,
			},
			Products: []*stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProduct{{
				Product: "prod_pro", Prices: []string{"price_std_month", "price_std_week", "price_std_year"},
			}},
		},
	}}
	if err := validatePortalPriceIsolation(configuration, "prod_pro", []string{"price_std_month", "price_std_week", "price_std_year"}); err == nil {
		t.Fatal("portal with quantity updates passed price-only validation")
	}
}

func TestPortalValidationRejectsAdjustableQuantity(t *testing.T) {
	configuration := &stripe.BillingPortalConfiguration{Active: true, Features: &stripe.BillingPortalConfigurationFeatures{
		SubscriptionCancel: &stripe.BillingPortalConfigurationFeaturesSubscriptionCancel{Enabled: true},
		SubscriptionUpdate: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdate{Enabled: true,
			DefaultAllowedUpdates: []stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdate{
				stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateDefaultAllowedUpdatePrice,
			},
			Products: []*stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProduct{{
				Product: "prod_pro", Prices: []string{"price_std_month", "price_std_week", "price_std_year"},
				AdjustableQuantity: &stripe.BillingPortalConfigurationFeaturesSubscriptionUpdateProductAdjustableQuantity{Enabled: true},
			}},
		},
	}}
	if err := validatePortalPriceIsolation(configuration, "prod_pro", []string{"price_std_month", "price_std_week", "price_std_year"}); err == nil {
		t.Fatal("portal with adjustable subscription quantity passed price-only validation")
	}
}

func TestPortalStateRequiresPersistedSubscriptionSnapshot(t *testing.T) {
	base := BillingState{
		PlanID: PlanPro, StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1",
		PriceBook: PriceBookStandard, SubscriptionStatus: "active",
	}
	for _, tc := range []struct {
		name  string
		state BillingState
		want  bool
	}{
		{"active Standard", base, true},
		{"active Access", func() BillingState { s := base; s.PriceBook = PriceBookAccess; return s }(), true},
		{"trialing", func() BillingState { s := base; s.SubscriptionStatus = "trialing"; return s }(), true},
		{"past due", func() BillingState { s := base; s.SubscriptionStatus = "past_due"; return s }(), true},
		{"unpaid", func() BillingState { s := base; s.SubscriptionStatus = "unpaid"; return s }(), true},
		{"customer only", func() BillingState { s := base; s.StripeSubscriptionID = ""; return s }(), false},
		{"missing price book", func() BillingState { s := base; s.PriceBook = ""; return s }(), false},
		{"canceled stale id", func() BillingState { s := base; s.SubscriptionStatus = "canceled"; return s }(), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := billingStateCanOpenPortal(&tc.state); got != tc.want {
				t.Fatalf("portal eligibility=%v want %v for %+v", got, tc.want, tc.state)
			}
		})
	}
}

func TestCustomerOnlyPreWebhookCannotOpenPortal(t *testing.T) {
	cfg := checkoutEnabledConfig()
	cfg.RegionalAccessPricingEnabled = true
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	store := &scopedStore{state: &BillingState{
		ProfileID: "profile-1", StripeCustomerID: "cus_1", PriceBook: PriceBookStandard,
	}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, cfg)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if rec.Code != http.StatusConflict || !strings.Contains(rec.Body.String(), ErrNoBillingAccount.Error()) {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestAccessCheckoutAndFreshAdminStripeContract(t *testing.T) {
	received := map[string]map[string]string{}
	readinessReads := 0
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/v1/prices/") {
			readinessReads++
			id := strings.TrimPrefix(r.URL.Path, "/v1/prices/")
			prices := map[string]struct {
				amount   int
				interval string
			}{
				"price_std_week": {700, "week"}, "price_std_month": {1700, "month"}, "price_std_year": {7900, "year"},
				"price_access_week": {200, "week"}, "price_access_month": {600, "month"}, "price_access_year": {3000, "year"},
			}
			price, ok := prices[id]
			if !ok {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"id":"` + id + `","object":"price","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":` +
				strconv.Itoa(price.amount) + `,"type":"recurring","product":"prod_pro","recurring":{"interval":"` + price.interval + `","interval_count":1,"usage_type":"licensed"}}`))
			return
		}
		if strings.HasPrefix(r.URL.Path, "/v1/billing_portal/configurations/") {
			readinessReads++
			id := strings.TrimPrefix(r.URL.Path, "/v1/billing_portal/configurations/")
			priceIDs := []string{"price_std_week", "price_std_month", "price_std_year"}
			if id == "bpc_access" {
				priceIDs = []string{"price_access_week", "price_access_month", "price_access_year"}
			}
			payload, _ := json.Marshal(map[string]any{"id": id, "active": true, "features": map[string]any{
				"subscription_cancel": map[string]any{"enabled": true},
				"subscription_update": map[string]any{"enabled": true, "default_allowed_updates": []string{"price"}, "products": []any{map[string]any{"product": "prod_pro", "prices": priceIDs}}},
			}})
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(payload)
			return
		}
		if r.URL.Path != "/v1/checkout/sessions" {
			http.NotFound(w, r)
			return
		}
		if r.Method == http.MethodGet {
			emptyStripeListHandler(r.URL.Path).ServeHTTP(w, r)
			return
		}
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		priceID := r.Form.Get("line_items[0][price]")
		received[priceID] = map[string]string{
			"adaptive":         r.Form.Get("adaptive_pricing[enabled]"),
			"address":          r.Form.Get("billing_address_collection"),
			"customer_address": r.Form.Get("customer_update[address]"),
			"customer_name":    r.Form.Get("customer_update[name]"),
			"book":             r.Form.Get("metadata[price_book]"),
			"country":          r.Form.Get("metadata[pricing_country]"),
			"sub_book":         r.Form.Get("subscription_data[metadata][price_book]"),
			"sub_country":      r.Form.Get("subscription_data[metadata][pricing_country]"),
			"idempotency":      r.Header.Get("Idempotency-Key"),
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"cs_access","url":"https://checkout.stripe.test/access"}`))
	}))

	store := &scopedStore{state: &BillingState{ProfileID: "profile-1", StripeCustomerID: "cus_1"}}
	cfg := checkoutEnabledConfig()
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(store, nil, cfg)
	plans := []entitlement.Plan{regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)}
	WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)
	r := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	r.Header.Set("Idempotency-Key", "client-intent")
	_, _, _, err := h.createCheckoutSessionForBook(r, &identitykit.Profile{ID: "profile-1"},
		PlanPro, IntervalMonth, "", "", "hosted", PriceBookAccess, "IN", "")
	if err != nil {
		t.Fatal(err)
	}
	accessReceived := received["price_access_month"]
	for key, want := range map[string]string{
		"adaptive": "true", "address": "auto", "customer_address": "auto", "customer_name": "auto",
		"book": PriceBookAccess, "country": "IN", "sub_book": PriceBookAccess,
		"sub_country": "IN",
	} {
		if accessReceived[key] != want {
			t.Errorf("%s=%q want %q", key, accessReceived[key], want)
		}
	}
	wantKey := stripeCheckoutIdempotencyKey(r, "profile-1", "plan:pro:access:month:hosted")
	if accessReceived["idempotency"] != wantKey || wantKey == stripeCheckoutIdempotencyKey(r, "profile-1", "plan:pro:standard:month:hosted") {
		t.Fatalf("idempotency=%q want=%q", accessReceived["idempotency"], wantKey)
	}
	r2 := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", nil)
	r2.Header.Set("Idempotency-Key", "standard-intent")
	if _, _, _, err := h.createCheckoutSession(r2, &identitykit.Profile{ID: "profile-1"}, PlanPro, IntervalMonth, "", "", "hosted"); err != nil {
		t.Fatal(err)
	}
	if got := received["price_std_month"]["adaptive"]; got != "false" {
		t.Fatalf("Standard adaptive_pricing=%q want false", got)
	}
	beforeFreshValidation := readinessReads
	accessCandidates := regionalPriceCandidates(plans, PriceBookAccess)
	standardCandidates := regionalPriceCandidates(plans, PriceBookStandard)
	if err := h.ValidateRegionalAccessPriceBook(context.Background(), accessCandidates, standardCandidates); err != nil {
		t.Fatal(err)
	}
	if err := h.ValidateRegionalAccessPriceBook(context.Background(), accessCandidates, standardCandidates); err != nil {
		t.Fatal(err)
	}
	if got := readinessReads - beforeFreshValidation; got != 16 {
		t.Fatalf("fresh Access activation reads=%d want 16", got)
	}
	beforeStandardValidation := readinessReads
	if err := h.ValidateStandardPriceBook(context.Background(), regionalPriceCandidates(plans, PriceBookStandard), accessCandidates); err != nil {
		t.Fatal(err)
	}
	if got := readinessReads - beforeStandardValidation; got != 8 {
		t.Fatalf("fresh Standard mutation with active Access reads=%d want 8", got)
	}
}

func TestFreshAdminAccessValidationUsesProvidedStandardSnapshot(t *testing.T) {
	standard := []RegionalPriceCandidate{
		{Interval: IntervalWeek, PriceCents: 700, StripePriceID: "price_tx_std_week"},
		{Interval: IntervalMonth, PriceCents: 1700, StripePriceID: "price_tx_std_month"},
		{Interval: IntervalYear, PriceCents: 7900, StripePriceID: "price_tx_std_year"},
	}
	access := []RegionalPriceCandidate{
		{Interval: IntervalWeek, PriceCents: 200, StripePriceID: "price_tx_access_week"},
		{Interval: IntervalMonth, PriceCents: 600, StripePriceID: "price_tx_access_month"},
		{Interval: IntervalYear, PriceCents: 3000, StripePriceID: "price_tx_access_year"},
	}
	prices := map[string]RegionalPriceCandidate{}
	for _, candidate := range append(append([]RegionalPriceCandidate{}, standard...), access...) {
		prices[candidate.StripePriceID] = candidate
	}
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/v1/prices/") {
			id := strings.TrimPrefix(r.URL.Path, "/v1/prices/")
			candidate, ok := prices[id]
			if !ok {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"id":"` + id + `","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":` +
				strconv.Itoa(candidate.PriceCents) + `,"type":"recurring","product":"prod_tx","recurring":{"interval":"` + candidate.Interval + `","interval_count":1,"usage_type":"licensed"}}`))
			return
		}
		if strings.HasPrefix(r.URL.Path, "/v1/billing_portal/configurations/") {
			id := strings.TrimPrefix(r.URL.Path, "/v1/billing_portal/configurations/")
			candidates := standard
			if id == "bpc_access" {
				candidates = access
			}
			priceIDs := candidateIDs(candidates)
			payload, _ := json.Marshal(map[string]any{"id": id, "active": true, "features": map[string]any{
				"subscription_cancel": map[string]any{"enabled": true},
				"subscription_update": map[string]any{"enabled": true, "default_allowed_updates": []string{"price"}, "products": []any{map[string]any{"product": "prod_tx", "prices": priceIDs}}},
			}})
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(payload)
			return
		}
		http.NotFound(w, r)
	}))

	cfg := checkoutEnabledConfig()
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(noopBillingStore{}, nil, cfg)
	stale := regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)
	for i := 0; i < 3; i++ {
		stale.Prices[i].StripePriceID = "price_stale_" + stale.Prices[i].Interval
	}
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{stale}))(h)
	if err := h.ValidateRegionalAccessPriceBook(context.Background(), access, standard); err != nil {
		t.Fatal(err)
	}
}

func TestPortalConfigurationRetrievalExpandsSubscriptionProducts(t *testing.T) {
	const expectedExpansion = "features.subscription_update.products"
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/billing_portal/configurations/bpc_expand" {
			http.NotFound(w, r)
			return
		}
		products := []any{}
		if r.URL.Query().Get("expand[0]") == expectedExpansion {
			products = []any{map[string]any{
				"product": "prod_pro",
				"prices":  []string{"price_week", "price_month", "price_year"},
			}}
		}
		payload, _ := json.Marshal(map[string]any{
			"id":     "bpc_expand",
			"active": true,
			"features": map[string]any{
				"subscription_update": map[string]any{"products": products},
			},
		})
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(payload)
	}))

	configuration, err := newStripeAPI("sk_test").getPortalConfiguration(context.Background(), "bpc_expand")
	if err != nil {
		t.Fatal(err)
	}
	if configuration.Features == nil || configuration.Features.SubscriptionUpdate == nil ||
		len(configuration.Features.SubscriptionUpdate.Products) != 1 {
		t.Fatalf("portal product allowlist was not expanded: %+v", configuration.Features)
	}
}

type priceBookCaptureStore struct {
	*scopedStore
	book string
}

type combinedPriceBookStore struct {
	*scopedStore
	book          string
	interval      string
	combinedCalls int
}

func (s *combinedPriceBookStore) UpdateSubscriptionWithPriceBook(_ context.Context, _, _, _, _ string, _ *time.Time, book, interval string) error {
	s.combinedCalls++
	s.book = book
	s.interval = interval
	return nil
}

func (s *priceBookCaptureStore) SaveSubscriptionPriceBook(_ context.Context, _ string, book string) error {
	s.book = book
	return nil
}

func TestWebhookPersistsMetadataPriceBook(t *testing.T) {
	for _, tc := range []struct {
		name, priceID string
		metadata      map[string]string
		want          string
	}{
		{"access metadata", "price_unresolved", map[string]string{"plan_id": PlanPro, "price_book": PriceBookAccess}, PriceBookAccess},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &priceBookCaptureStore{scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}}}
			h := NewHandler(store, nil, config.Config{})
			sub := &stripe.Subscription{
				ID: "sub_1", Status: stripe.SubscriptionStatusActive, Metadata: tc.metadata,
				Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
					Price: &stripe.Price{ID: tc.priceID}, CurrentPeriodEnd: time.Now().Add(30 * 24 * time.Hour).Unix(),
				}}},
			}
			if err := h.applySubscriptionSnapshot(scopedRequest(), "profile-1", sub); err != nil {
				t.Fatal(err)
			}
			if store.book != tc.want {
				t.Fatalf("stored price book=%q want %q", store.book, tc.want)
			}
		})
	}
}

func TestRegionalSelectionOffStillResolvesAccessAliasWebhook(t *testing.T) {
	h := NewHandler(noopBillingStore{}, nil, config.Config{RegionalAccessPricingEnabled: false})
	WithEngine(entitlement.NewMemoryEngineWithPlanAliases(nil,
		map[string]string{"price_access_retired": PlanPro},
		map[string]string{"price_access_retired": PriceBookAccess},
	))(h)
	sub := &stripe.Subscription{ID: "sub_1", Status: stripe.SubscriptionStatusActive,
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
			Price: &stripe.Price{ID: "price_access_retired"}, CurrentPeriodEnd: time.Now().Add(30 * 24 * time.Hour).Unix(),
		}}},
	}
	planID, priceBook, matched := h.resolveSubscriptionPlanAndPriceBook(scopedRequest(), sub)
	if !matched || planID != PlanPro || priceBook != PriceBookAccess {
		t.Fatalf("retired Access price resolved plan=%q book=%q matched=%v", planID, priceBook, matched)
	}
}

func TestWebhookUsesAtomicSubscriptionPriceBookStore(t *testing.T) {
	store := &combinedPriceBookStore{scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}}}
	h := NewHandler(store, nil, config.Config{})
	sub := &stripe.Subscription{ID: "sub_1", Status: stripe.SubscriptionStatusActive,
		Metadata: map[string]string{"plan_id": PlanPro, "price_book": PriceBookAccess},
		Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
			Price: &stripe.Price{ID: "price_unresolved"}, CurrentPeriodEnd: time.Now().Add(30 * 24 * time.Hour).Unix(),
		}}},
	}
	if err := h.applySubscriptionSnapshot(scopedRequest(), "profile-1", sub); err != nil {
		t.Fatal(err)
	}
	if store.combinedCalls != 1 || store.book != PriceBookAccess || len(store.updates) != 0 {
		t.Fatalf("combined_calls=%d book=%q legacy_updates=%d", store.combinedCalls, store.book, len(store.updates))
	}
}

// The cycle has to reach the same single write as the plan and the price book.
// Reporting could not previously tell a weekly subscriber from an annual one and
// valued both at the standard monthly price.
func TestWebhookPersistsTheBillingCycle(t *testing.T) {
	for _, tc := range []struct {
		name     string
		price    *stripe.Price
		expected string
	}{
		{"annual", &stripe.Price{ID: "price_year", Recurring: &stripe.PriceRecurring{
			Interval: stripe.PriceRecurringIntervalYear, IntervalCount: 1}}, "year"},
		{"weekly", &stripe.Price{ID: "price_week", Recurring: &stripe.PriceRecurring{
			Interval: stripe.PriceRecurringIntervalWeek, IntervalCount: 1}}, "week"},
		{"monthly", &stripe.Price{ID: "price_month", Recurring: &stripe.PriceRecurring{
			Interval: stripe.PriceRecurringIntervalMonth, IntervalCount: 1}}, "month"},
		// No recurring block, and a multi-month cycle plan_prices does not sell.
		// Both store null rather than guessing: an unknown counted as monthly is
		// indistinguishable from a real monthly subscriber in the revenue tile.
		{"one-off", &stripe.Price{ID: "price_once"}, ""},
		{"quarterly", &stripe.Price{ID: "price_quarter", Recurring: &stripe.PriceRecurring{
			Interval: stripe.PriceRecurringIntervalMonth, IntervalCount: 3}}, ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			store := &combinedPriceBookStore{scopedStore: &scopedStore{state: &BillingState{ProfileID: "profile-1"}}}
			h := NewHandler(store, nil, config.Config{})
			sub := &stripe.Subscription{ID: "sub_1", Status: stripe.SubscriptionStatusActive,
				Metadata: map[string]string{"plan_id": PlanPro, "price_book": PriceBookStandard},
				Items: &stripe.SubscriptionItemList{Data: []*stripe.SubscriptionItem{{
					Price: tc.price, CurrentPeriodEnd: time.Now().Add(30 * 24 * time.Hour).Unix(),
				}}},
			}
			if err := h.applySubscriptionSnapshot(scopedRequest(), "profile-1", sub); err != nil {
				t.Fatal(err)
			}
			if store.interval != tc.expected {
				t.Fatalf("stored interval %q, want %q", store.interval, tc.expected)
			}
		})
	}
}

func TestPortalUsesSubscriberPriceBookConfigurationWhenRegionalSelectionOff(t *testing.T) {
	for _, tc := range []struct{ book, configuration string }{
		{PriceBookStandard, "bpc_standard"}, {PriceBookAccess, "bpc_access"},
	} {
		t.Run(tc.book, func(t *testing.T) {
			var got string
			configurationChecks := 0
			installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/v1/billing_portal/configurations/") {
					configurationChecks++
					id := strings.TrimPrefix(r.URL.Path, "/v1/billing_portal/configurations/")
					prices := []string{"price_std_week", "price_std_month", "price_std_year"}
					if id == "bpc_access" {
						prices = []string{"price_access_week", "price_access_month", "price_access_year"}
					}
					payload, _ := json.Marshal(map[string]any{"id": id, "active": true, "features": map[string]any{
						"subscription_cancel": map[string]any{"enabled": true},
						"subscription_update": map[string]any{"enabled": true, "default_allowed_updates": []string{"price"}, "products": []any{map[string]any{"product": "prod_pro", "prices": prices}}},
					}})
					w.Header().Set("Content-Type", "application/json")
					_, _ = w.Write(payload)
					return
				}
				if err := r.ParseForm(); err != nil {
					t.Fatal(err)
				}
				got = r.Form.Get("configuration")
				w.Header().Set("Content-Type", "application/json")
				_, _ = w.Write([]byte(`{"id":"bps_1","url":"https://billing.stripe.test/portal"}`))
			}))
			store := &scopedStore{state: &BillingState{
				ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "active",
				StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: tc.book,
			}}
			h := NewHandler(store, nil, config.Config{
				StripeSecretKey: "sk_test", AppURL: "https://app.test", StripePortalConfigurationStandard: "bpc_standard",
				StripePortalConfigurationAccess: "bpc_access", RegionalAccessPricingEnabled: false,
			})
			WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{
				regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear),
			}))(h)
			if _, err := h.createPortalSession(httptest.NewRequest(http.MethodPost, "/api/billing/portal", nil),
				&identitykit.Profile{ID: "profile-1"}, ""); err != nil {
				t.Fatal(err)
			}
			if got != tc.configuration || configurationChecks != 1 {
				t.Fatalf("configuration=%q want %q checks=%d", got, tc.configuration, configurationChecks)
			}
		})
	}
}

func TestPortalKeepsStandardNonProOnStripeDefaultConfiguration(t *testing.T) {
	var configuration string
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/v1/billing_portal/configurations/") {
			t.Fatal("non-Pro portal fetched a Pro price-book configuration")
		}
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		configuration = r.Form.Get("configuration")
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"id":"bps_legacy","url":"https://billing.stripe.test/portal"}`))
	}))
	store := &scopedStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: PlanStarter, SubscriptionStatus: "active",
		StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: PriceBookStandard,
	}}
	h := NewHandler(store, nil, config.Config{
		StripeSecretKey: "sk_test", AppURL: "https://app.test", StripePortalConfigurationStandard: "bpc_standard",
		StripePortalConfigurationAccess: "bpc_access", RegionalAccessPricingEnabled: true,
	})
	if _, err := h.createPortalSession(httptest.NewRequest(http.MethodPost, "/api/billing/portal", nil),
		&identitykit.Profile{ID: "profile-1"}, ""); err != nil {
		t.Fatal(err)
	}
	if configuration != "" {
		t.Fatalf("non-Pro portal configuration=%q want Stripe default", configuration)
	}
}

func TestPortalRejectsImpossibleAccessNonProState(t *testing.T) {
	store := &scopedStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: PlanStarter, SubscriptionStatus: "active",
		StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: PriceBookAccess,
	}}
	h := NewHandler(store, nil, config.Config{AppURL: "https://app.test", StripePortalConfigurationAccess: "bpc_access"})
	if _, err := h.createPortalSession(httptest.NewRequest(http.MethodPost, "/api/billing/portal", nil),
		&identitykit.Profile{ID: "profile-1"}, ""); !errors.Is(err, ErrBillingNotConfigured) {
		t.Fatalf("Access non-Pro portal error=%v", err)
	}
}

func TestRegionalAccessMigrationCountrySnapshot(t *testing.T) {
	schemaBody, err := embeddeddb.Migrations.ReadFile("migrations/billing/001_billing_schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	seedBody, err := embeddeddb.Migrations.ReadFile("migrations/billing/002_billing_defaults.sql")
	if err != nil {
		t.Fatal(err)
	}
	schemaSQL := string(schemaBody)
	seedSQL := string(seedBody)
	matches := regexp.MustCompile(`'access', '([A-Z]{2})', 'FY2027', '(?:low_income|lower_middle_income)'`).FindAllStringSubmatch(seedSQL, -1)
	if len(matches) != 72 {
		t.Fatalf("FY2027 countries=%d want 72", len(matches))
	}
	if !strings.Contains(seedSQL, "'access', 'IN', 'FY2027', 'lower_middle_income'") {
		t.Fatal("seed migration is missing India or FY2027 source version")
	}
	for _, contract := range []string{
		"plan_prices_access_sort_order_check",
		"plan_prices_standard_pro_sort_order_check",
		"validate_stripe_price_catalog_collision",
		"validate_plan_price_alias_catalog_collision",
		"Regional Access Stripe Price IDs collide with billing offers",
	} {
		if !strings.Contains(schemaSQL, contract) {
			t.Fatalf("billing schema migration missing guard %q", contract)
		}
	}
	for _, priceRow := range []string{
		"VALUES ('pro', 'week', 200, 'usd', NULL, 0, 100",
		"VALUES ('pro', 'month', 600, 'usd', NULL, 0, 101",
		"VALUES ('pro', 'year', 3000, 'usd', NULL, 0, 102",
	} {
		if !strings.Contains(seedSQL, priceRow) {
			t.Fatalf("seed migration missing Regional Access price row %q", priceRow)
		}
	}
	duplicateCheck := map[string]bool{}
	for _, match := range matches {
		code := match[1]
		if duplicateCheck[code] {
			t.Fatalf("duplicate country %s", code)
		}
		duplicateCheck[code] = true
	}
}

func TestRegionalReadinessRefreshIsSingleflight(t *testing.T) {
	var reads atomic.Int32
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		reads.Add(1)
		// Slow enough that every concurrent caller arrives while the refresh is in flight.
		time.Sleep(20 * time.Millisecond)
		w.Header().Set("Content-Type", "application/json")
		if strings.HasPrefix(r.URL.Path, "/v1/prices/") {
			id := strings.TrimPrefix(r.URL.Path, "/v1/prices/")
			amounts := map[string]int{
				"price_std_week": 700, "price_std_month": 1700, "price_std_year": 7900,
				"price_access_week": 200, "price_access_month": 600, "price_access_year": 3000,
			}
			interval := id[strings.LastIndex(id, "_")+1:]
			_, _ = w.Write([]byte(`{"id":"` + id + `","object":"price","active":true,"billing_scheme":"per_unit","currency":"usd","unit_amount":` +
				strconv.Itoa(amounts[id]) + `,"type":"recurring","product":"prod_pro","recurring":{"interval":"` + interval + `","interval_count":1,"usage_type":"licensed"}}`))
			return
		}
		id := strings.TrimPrefix(r.URL.Path, "/v1/billing_portal/configurations/")
		priceIDs := []string{"price_std_week", "price_std_month", "price_std_year"}
		if id == "bpc_access" {
			priceIDs = []string{"price_access_week", "price_access_month", "price_access_year"}
		}
		payload, _ := json.Marshal(map[string]any{"id": id, "active": true, "features": map[string]any{
			"subscription_cancel": map[string]any{"enabled": true},
			"subscription_update": map[string]any{"enabled": true, "default_allowed_updates": []string{"price"}, "products": []any{map[string]any{"product": "prod_pro", "prices": priceIDs}}},
		}})
		_, _ = w.Write(payload)
	}))
	cfg := checkoutEnabledConfig()
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(noopBillingStore{}, nil, cfg)
	plans := []entitlement.Plan{regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)}
	WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)

	var wg sync.WaitGroup
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if !h.accessPriceBookReady(context.Background(), plans) {
				t.Error("access price book not ready")
			}
		}()
	}
	wg.Wait()
	// One validation round is 6 price reads + 2 portal reads.
	if got := reads.Load(); got != 8 {
		t.Fatalf("stripe reads = %d for 8 concurrent misses, want one round of 8", got)
	}
}

func TestPricingContextReportsAutomaticTax(t *testing.T) {
	h := &Handler{}
	r := httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil)
	t.Setenv("STRIPE_AUTOMATIC_TAX", "")
	if h.pricingContext(r).AutomaticTax {
		t.Fatal("automatic_tax=true with the switch unset")
	}
	t.Setenv("STRIPE_AUTOMATIC_TAX", "true")
	if !h.pricingContext(r).AutomaticTax {
		t.Fatal("automatic_tax=false with STRIPE_AUTOMATIC_TAX=true")
	}
}
