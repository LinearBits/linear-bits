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
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/stripe/stripe-go/v82"
)

// noopBillingStore satisfies Store with no-ops; applyCreditPackCheckoutSession
// never touches the store when the session already carries a profile id and
// no Stripe customer, so this is enough to exercise it in isolation.
type noopBillingStore struct{}

func (noopBillingStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return nil, nil
}
func (noopBillingStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	return nil, nil
}
func (noopBillingStore) SetStripeCustomerID(context.Context, string, string) error { return nil }
func (noopBillingStore) UpdateSubscription(context.Context, string, string, string, string, *time.Time) error {
	return nil
}
func (noopBillingStore) ClearSubscription(context.Context, string) error { return nil }
func (noopBillingStore) WebhookEventProcessed(context.Context, string) (bool, error) {
	return false, nil
}
func (noopBillingStore) TryRecordWebhookEvent(context.Context, string, string, string) (bool, error) {
	return true, nil
}
func (noopBillingStore) MarkWebhookEventProcessed(context.Context, string, string) error { return nil }
func (noopBillingStore) ReleaseWebhookEvent(context.Context, string, string) error       { return nil }
func (noopBillingStore) ShouldApplySubscriptionEvent(context.Context, string, time.Time) (bool, error) {
	return true, nil
}
func (noopBillingStore) MarkSubscriptionEventApplied(context.Context, string, time.Time) error {
	return nil
}

func newTestHandler() *Handler {
	return NewHandler(noopBillingStore{}, nil, config.Config{})
}

func TestApplyCreditPackCheckoutSessionDoesNotGrantOnPad(t *testing.T) {
	h := newTestHandler()

	sess := &stripe.CheckoutSession{
		ID:                "cs_test_123",
		Mode:              stripe.CheckoutSessionModePayment,
		ClientReferenceID: "profile-abc",
		Metadata: map[string]string{
			"kind":       "credit_pack",
			"profile_id": "profile-abc",
			"pack_id":    "pack_50",
			"credits":    "50",
		},
	}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
	if err := h.applyCheckoutSession(req, sess); !errors.Is(err, ErrCreditsMovedToJobs) {
		t.Fatalf("applyCheckoutSession: %v, want ErrCreditsMovedToJobs", err)
	}
}

func TestBoundOfferQuantity(t *testing.T) {
	if got := boundOfferQuantity(0, 0); got != 1 {
		t.Fatalf("default => %d", got)
	}
	if got := boundOfferQuantity(50, 0); got != 50 {
		t.Fatalf("50 => %d", got)
	}
	if got := boundOfferQuantity(101, 0); got != 0 {
		t.Fatalf("over hard max => %d want 0", got)
	}
	if got := boundOfferQuantity(10, 5); got != 0 {
		t.Fatalf("over offer max => %d want 0", got)
	}
	if got := boundOfferQuantity(3, 5); got != 3 {
		t.Fatalf("within offer max => %d", got)
	}
}

func TestApplyCreditPackCheckoutSessionMissingProfileID(t *testing.T) {
	h := newTestHandler()

	sess := &stripe.CheckoutSession{
		ID:       "cs_test_no_profile",
		Mode:     stripe.CheckoutSessionModePayment,
		Metadata: map[string]string{"kind": "credit_pack", "credits": "10"},
	}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
	if err := h.applyCheckoutSession(req, sess); err == nil {
		t.Fatal("expected error for missing profile_id")
	}
}

func TestCreditPackCatalogRespectsConfiguredPriceIDs(t *testing.T) {
	packs := CreditPackCatalog("price_50")
	if len(packs) != 1 {
		t.Fatalf("expected 1 pack, got %d", len(packs))
	}
	pack := packs[0]
	if pack.ID != "pack_50" {
		t.Fatalf("pack id = %q, want pack_50", pack.ID)
	}
	if pack.Credits != 50 {
		t.Fatalf("pack credits = %d, want 50", pack.Credits)
	}
	if pack.PriceCents != 500 {
		t.Fatalf("pack price_cents = %d, want 500", pack.PriceCents)
	}
	if pack.PriceID != "price_50" {
		t.Fatalf("pack priceID = %q, want price_50", pack.PriceID)
	}
	// An unconfigured pack (no price ID) is not purchasable.
	if got := CreditPackCatalog("")[0].PriceID; got != "" {
		t.Fatalf("unconfigured pack priceID = %q, want empty", got)
	}
}

func TestRetiredApplyCreditPackIsNotAdvertisedOrSold(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	h.creditPack50 = "price_retired_pack"
	h.SetEngine(entitlement.NewMemoryEngine(nil, nil, nil))
	mux := http.NewServeMux()
	h.Register(mux)

	listed := httptest.NewRecorder()
	mux.ServeHTTP(listed, httptest.NewRequest(http.MethodGet, "/api/billing/credits/packs", nil))
	var catalog struct {
		Packs []json.RawMessage `json:"packs"`
	}
	if listed.Code != http.StatusOK || json.Unmarshal(listed.Body.Bytes(), &catalog) != nil || catalog.Packs == nil || len(catalog.Packs) != 0 {
		t.Fatalf("retired credit-pack catalog status=%d body=%s", listed.Code, listed.Body.String())
	}

	checkout := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/billing/checkout", strings.NewReader(`{"kind":"offer","id":"pack_50"}`))
	req.Header.Set("Content-Type", "application/json")
	mux.ServeHTTP(checkout, req)
	if checkout.Code != http.StatusServiceUnavailable || !strings.Contains(checkout.Body.String(), ErrCreditsMovedToJobs.Error()) {
		t.Fatalf("retired pack checkout status=%d body=%s", checkout.Code, checkout.Body.String())
	}
}

func TestOfferMovedToJobsChecksGrantRules(t *testing.T) {
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourceOffer, SourceID: "jobs-pack", EntitlementKey: entitlementkit.MeterJobApplies},
		{SourceKind: entitlement.RuleSourceOffer, SourceID: "learn-pack", EntitlementKey: entitlementkit.MeterSandboxRuns},
	}, nil)
	for _, tc := range []struct {
		id   string
		want bool
	}{
		{"pack_50", true},
		{"jobs-pack", true},
		{"learn-pack", false},
	} {
		got, err := offerMovedToJobs(context.Background(), engine.Registry, tc.id)
		if err != nil || got != tc.want {
			t.Errorf("offerMovedToJobs(%q) = %v, %v; want %v", tc.id, got, err, tc.want)
		}
	}
}

func TestJobsCreditOffersStayOutOfCatalogAndCheckoutPostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	seed := func(kind, meter string) string {
		t.Helper()
		var id string
		if err := pool.QueryRow(ctx, `
insert into billing.offers (id, kind, title, price_cents, stripe_price_id)
values ('test_' || gen_random_uuid()::text, $1, 'Test offer', 500,
        'price_test_' || gen_random_uuid()::text)
returning id`, kind).Scan(&id); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() {
			_, _ = pool.Exec(context.Background(), `delete from billing.grant_rules where source_kind = 'offer' and source_id = $1`, id)
			_, _ = pool.Exec(context.Background(), `delete from billing.offers where id = $1`, id)
		})
		if _, err := pool.Exec(ctx, `
insert into billing.grant_rules (source_kind, source_id, entitlement_key, amount)
values ('offer', $1, $2, 5)`, id, meter); err != nil {
			t.Fatal(err)
		}
		return id
	}
	jobsPack := seed(entitlement.OfferPackOneTime, entitlementkit.MeterJobApplies)
	jobsAddon := seed(entitlement.OfferAddonRecurring, entitlementkit.MeterJobApplies)
	learnPack := seed(entitlement.OfferPackOneTime, entitlementkit.MeterSandboxRuns)

	h := NewHandler(repo, addonTestAuth{p: &identitykit.Profile{ID: profileID}}, checkoutEnabledConfig())
	h.SetEngine(entitlement.NewEngine(database.NewDB(pool)))
	mux := http.NewServeMux()
	h.Register(mux)
	listed := httptest.NewRecorder()
	mux.ServeHTTP(listed, httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil))
	if listed.Code != http.StatusOK {
		t.Fatalf("catalog status=%d body=%s", listed.Code, listed.Body.String())
	}
	var catalog entitlement.Catalog
	if err := json.Unmarshal(listed.Body.Bytes(), &catalog); err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, offer := range catalog.Offers {
		seen[offer.ID] = true
	}
	if seen[jobsPack] || seen[jobsAddon] || !seen[learnPack] {
		t.Fatalf("offer catalog exposes Jobs credits or hides Learn offer: jobsPack=%v jobsAddon=%v learnPack=%v", seen[jobsPack], seen[jobsAddon], seen[learnPack])
	}

	for _, route := range []struct {
		path string
		body map[string]any
	}{
		{"/api/billing/checkout", map[string]any{"kind": "offer", "id": jobsPack}},
		{"/api/billing/addons", map[string]any{"offer_id": jobsAddon}},
	} {
		body, err := json.Marshal(route.body)
		if err != nil {
			t.Fatal(err)
		}
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodPost, route.path, strings.NewReader(string(body)))
		req.Header.Set("Content-Type", "application/json")
		mux.ServeHTTP(rec, req)
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), ErrCreditsMovedToJobs.Error()) {
			t.Errorf("%s Jobs credit offer status=%d body=%s", route.path, rec.Code, rec.Body.String())
		}
	}
}
