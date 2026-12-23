package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
)

// readinessStripe serves the six Pro prices at the given amounts and both
// portal configurations, each narrowed to its own book.
func readinessStripe(amounts map[string]int, gate <-chan struct{}) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if gate != nil {
			<-gate
		}
		w.Header().Set("Content-Type", "application/json")
		if strings.HasPrefix(r.URL.Path, "/v1/prices/") {
			id := strings.TrimPrefix(r.URL.Path, "/v1/prices/")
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
	}
}

func catalogAmounts(plan entitlement.Plan) map[string]int {
	out := map[string]int{}
	for _, price := range plan.Prices {
		out[price.StripePriceID] = price.PriceCents
	}
	return out
}

func readinessHandler(plans []entitlement.Plan) *Handler {
	cfg := checkoutEnabledConfig()
	cfg.StripePortalConfigurationStandard = "bpc_standard"
	cfg.StripePortalConfigurationAccess = "bpc_access"
	h := NewHandler(noopBillingStore{}, nil, cfg)
	WithEngine(entitlement.NewMemoryEngineWithPlans(plans))(h)
	return h
}

// Readiness checked Stripe against hard-coded $7/$17/$79 and $2/$6/$30, so a
// reprice in the catalog (with matching Stripe Prices) withheld Access Pro until
// a code change. The catalog row is now the amount Stripe must charge.
func TestRegionalReadinessFollowsCatalogAmounts(t *testing.T) {
	repriced := regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)
	for i := range repriced.Prices {
		if repriced.Prices[i].PriceBook == PriceBookStandard && repriced.Prices[i].Interval == IntervalMonth {
			repriced.Prices[i].PriceCents = 1900
		}
	}
	installStripeTestBackend(t, readinessStripe(catalogAmounts(repriced), nil))
	plans := []entitlement.Plan{repriced}
	if !readinessHandler(plans).accessPriceBookReady(context.Background(), plans) {
		t.Fatal("a consistent reprice withheld Access Pro")
	}

	drifted := catalogAmounts(repriced)
	drifted["price_std_month"] = 1700
	installStripeTestBackend(t, readinessStripe(drifted, nil))
	if readinessHandler(plans).accessPriceBookReady(context.Background(), plans) {
		t.Fatal("Stripe charging a different amount than the catalog passed readiness")
	}

	notCheaper := regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)
	for i := range notCheaper.Prices {
		if notCheaper.Prices[i].PriceBook == PriceBookAccess && notCheaper.Prices[i].Interval == IntervalYear {
			notCheaper.Prices[i].PriceCents = 7900
		}
	}
	installStripeTestBackend(t, readinessStripe(catalogAmounts(notCheaper), nil))
	plans = []entitlement.Plan{notCheaper}
	if readinessHandler(plans).accessPriceBookReady(context.Background(), plans) {
		t.Fatal("an Access price no cheaper than Standard passed readiness")
	}
}

func TestRegionalReadinessRechecksWhenStandardPricesChange(t *testing.T) {
	plan := regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)
	installStripeTestBackend(t, readinessStripe(catalogAmounts(plan), nil))
	h := readinessHandler([]entitlement.Plan{plan})
	if !h.accessPriceBookReady(t.Context(), []entitlement.Plan{plan}) {
		t.Fatal("initial fixture is not ready")
	}
	for i := range plan.Prices {
		if plan.Prices[i].PriceBook == PriceBookStandard && plan.Prices[i].Interval == IntervalMonth {
			plan.Prices[i].PriceCents = 1
		}
	}
	if h.accessPriceBookReady(t.Context(), []entitlement.Plan{plan}) {
		t.Fatal("old validation accepted the access tier after Standard dropped below it")
	}
}

// An expired good verdict used to make the next public catalog GET wait on all
// eight Stripe reads under one shared 7s budget; a slow Stripe then stripped
// Access Pro. The last good verdict now serves while the refresh runs.
func TestRegionalReadinessServesLastGoodVerdictWhileRefreshing(t *testing.T) {
	plan := regionalProPlan(IntervalWeek, IntervalMonth, IntervalYear)
	plans := []entitlement.Plan{plan}
	installStripeTestBackend(t, readinessStripe(catalogAmounts(plan), nil))
	h := readinessHandler(plans)
	if !h.accessPriceBookReady(context.Background(), plans) {
		t.Fatal("initial readiness failed")
	}

	gate := make(chan struct{})
	installStripeTestBackend(t, readinessStripe(catalogAmounts(plan), gate))
	h.stripe = newStripeAPI("sk_test")
	h.accessReadiness.mu.Lock()
	h.accessReadiness.expiresAt = time.Time{}
	h.accessReadiness.mu.Unlock()

	start := time.Now()
	ready := h.accessPriceBookReady(context.Background(), plans)
	elapsed := time.Since(start)
	close(gate)
	if !ready || elapsed > time.Second {
		t.Fatalf("ready=%v after %s, want the last good verdict at once", ready, elapsed)
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		h.accessReadiness.mu.Lock()
		refreshed := h.accessReadiness.expiresAt.After(time.Now())
		h.accessReadiness.mu.Unlock()
		if refreshed {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("background refresh never recorded a verdict")
		}
		time.Sleep(10 * time.Millisecond)
	}
}
