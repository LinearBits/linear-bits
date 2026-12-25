package billing

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/stripe/stripe-go/v82"
)

type addonTestAuth struct {
	p *identitykit.Profile
}

func (a addonTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.p == nil {
		return nil, http.StatusUnauthorized, "sign in required"
	}
	return a.p, 0, ""
}

type addonSubStore struct {
	subID string
}

type authoritativeBillingStore struct {
	noopBillingStore
	state *BillingState
}

func (s authoritativeBillingStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	return s.state, nil
}

func (s addonSubStore) GetByProfileID(context.Context, string) (*BillingState, error) {
	if strings.TrimSpace(s.subID) == "" {
		return nil, nil
	}
	return &BillingState{StripeSubscriptionID: s.subID}, nil
}

func (addonSubStore) GetByStripeCustomerID(context.Context, string) (*BillingState, error) {
	return nil, nil
}
func (addonSubStore) SaveStripeCustomerID(context.Context, string, string) error { return nil }
func (addonSubStore) UpdateSubscription(context.Context, string, string, string, string, *time.Time) error {
	return nil
}
func (addonSubStore) ClearSubscription(context.Context, string) error { return nil }
func (addonSubStore) WebhookEventProcessed(context.Context, string) (bool, error) {
	return false, nil
}
func (addonSubStore) TryRecordWebhookEvent(context.Context, string, string, string) (bool, error) {
	return true, nil
}
func (addonSubStore) MarkWebhookEventProcessed(context.Context, string, string) error { return nil }
func (addonSubStore) ReleaseWebhookEvent(context.Context, string, string) error       { return nil }
func (addonSubStore) ShouldApplySubscriptionEvent(context.Context, string, time.Time) (bool, error) {
	return true, nil
}
func (addonSubStore) MarkSubscriptionEventApplied(context.Context, string, time.Time) error {
	return nil
}

type serializingAddonStore struct {
	addonSubStore
	calls     int
	profileID string
	eventAt   time.Time
}

func (s *serializingAddonStore) WithSubscriptionEvent(
	_ context.Context,
	profileID string,
	_ string,
	eventAt time.Time,
	apply func(Store) error,
) (bool, error) {
	s.calls++
	s.profileID = profileID
	s.eventAt = eventAt
	if err := apply(s); err != nil {
		return false, err
	}
	return true, nil
}

func checkoutEnabledConfig() config.Config {
	return config.Config{
		StripeSecretKey:                   "sk_test",
		StripeWebhookSecret:               "whsec_test",
		StripePortalConfigurationStandard: "bpc_standard",
		AppURL:                            "https://app.example.com",
	}
}

// Regional pricing is request-specific and must never enter a shared cache.
func TestEngineCatalogSetsPrivateCacheControl(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	mux := http.NewServeMux()
	h.Register(mux)

	const want = "private, no-store"
	for _, path := range []string{"/api/billing/catalog", "/api/billing/catalog/v2"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s: status=%d body=%s", path, rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != want {
			t.Fatalf("%s: Cache-Control=%q want %q", path, got, want)
		}
		if got := rec.Header().Get("Vary"); got != "X-LinearBits-Country" {
			t.Fatalf("%s: Vary=%q want X-LinearBits-Country", path, got)
		}
	}
}

func TestEngineCatalogDisablesCheckoutWithoutAnExactSellablePrice(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil))

	var body struct {
		Enabled         bool `json:"enabled"`
		CheckoutEnabled bool `json:"checkout_enabled"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Enabled || body.CheckoutEnabled {
		t.Fatalf("catalog without a sellable price enabled checkout: %+v", body)
	}
}

func TestCatalogCheckoutHonorsBillingFeatureFlag(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithFeatureGate(featureflags.StaticGate{featureflags.Billing: false})(h)
	if h.checkoutConfiguredAndEnabled(context.Background()) {
		t.Fatal("catalog reported checkout enabled while the billing feature flag was off")
	}
}

func TestBillingMeUsesAuthoritativeStateInsteadOfCachedAuthProfile(t *testing.T) {
	end := time.Now().Add(30 * 24 * time.Hour).UTC()
	store := authoritativeBillingStore{state: &BillingState{
		ProfileID:            "profile-1",
		PlanID:               PlanPro,
		SubscriptionStatus:   "active",
		StripeCustomerID:     "cus_1",
		StripeSubscriptionID: "sub_1",
		PriceBook:            PriceBookStandard,
		CurrentPeriodEnd:     &end,
	}}
	staleProfile := &identitykit.Profile{
		ID: "profile-1", PlanID: PlanFree, SubscriptionStatus: "none", IsAnonymous: false,
	}
	h := NewHandler(store, addonTestAuth{p: staleProfile}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		ProfileID          string `json:"profile_id"`
		PlanID             string `json:"plan_id"`
		SubscriptionStatus string `json:"subscription_status"`
		PortalAvailable    bool   `json:"portal_available"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.ProfileID != staleProfile.ID || body.PlanID != PlanPro || body.SubscriptionStatus != "active" || !body.PortalAvailable {
		t.Fatalf("billing response used stale auth profile: %+v", body)
	}
}

func TestBillingMeHidesPortalForCustomerOnlyPreWebhookState(t *testing.T) {
	store := authoritativeBillingStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: PlanFree, SubscriptionStatus: "none",
		StripeCustomerID: "cus_1", PriceBook: PriceBookStandard,
	}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
	}
	var body struct {
		PortalAvailable bool `json:"portal_available"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.PortalAvailable {
		t.Fatal("customer-only pre-webhook state exposed the billing portal")
	}
}

// A meter whose ledger read fails used to be silently dropped from `balances`,
// and the client's `?? 0` turned that absence into "quota exhausted" — so a
// database blip locked paying learners out of features they still had. Resolve
// itself succeeded here, so flags and limits stay authoritative.
func TestBillingMeReportsUnreadableMeterBalancesAsUnavailable(t *testing.T) {
	limit, zero := 500, 0
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: PlanPro, EntitlementKey: entitlementkit.MeterAIRequests, Amount: &limit},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: PlanPro, EntitlementKey: entitlementkit.MeterSandboxRuns, Amount: &zero},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterAIRequests:  {Key: entitlementkit.MeterAIRequests, Kind: "meter", Active: true},
		entitlementkit.MeterSandboxRuns: {Key: entitlementkit.MeterSandboxRuns, Kind: "meter", Active: true},
	})
	store := authoritativeBillingStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "active",
		StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: PriceBookStandard,
	}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	WithEngine(engine)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("a meter outage took down the whole billing snapshot: status=%d body=%s",
			rec.Code, rec.Body.String())
	}
	var body struct {
		Limits              map[string]int `json:"limits"`
		Balances            map[string]int `json:"balances"`
		UnavailableBalances []string       `json:"unavailable_balances"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Limits[entitlementkit.MeterAIRequests] != limit {
		t.Fatalf("limits lost the meter: %+v", body.Limits)
	}
	if _, ok := body.Balances[entitlementkit.MeterAIRequests]; ok {
		t.Fatalf("an unreadable balance was reported as a number: %+v", body.Balances)
	}
	if balance, ok := body.Balances[entitlementkit.MeterSandboxRuns]; !ok || balance != 0 {
		t.Fatalf("the readable sandbox balance was lost: %+v", body.Balances)
	}
	if len(body.UnavailableBalances) != 1 || body.UnavailableBalances[0] != entitlementkit.MeterAIRequests {
		t.Fatalf("unavailable_balances = %v, want [%s]",
			body.UnavailableBalances, entitlementkit.MeterAIRequests)
	}
}

func TestBillingUsageDoesNotReportZeroOnUnreadableMeter(t *testing.T) {
	limit := 500
	engine := entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{{
		SourceKind: entitlement.RuleSourcePlan, SourceID: PlanPro,
		EntitlementKey: entitlementkit.MeterAIRequests, Amount: &limit,
	}}, map[string]entitlement.EntitlementDef{
		entitlementkit.MeterAIRequests: {Key: entitlementkit.MeterAIRequests, Kind: "meter"},
	})
	store := authoritativeBillingStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "active",
	}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	WithEngine(engine)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/usage", nil))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("unreadable usage reported a balance: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestBillingUsageDoesNotReportEmptyHistoryOnLedgerFailure(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/usage", nil))
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("unreadable ledger reported an empty history: status=%d body=%s", rec.Code, rec.Body.String())
	}
}

func TestBillingUsageUnlimitedMeterHasUnlimitedBalance(t *testing.T) {
	meter := billingUsageMeter(entitlementkit.Unlimited, 0)
	if meter["balance"] != entitlementkit.Unlimited || meter["limit"] != entitlementkit.Unlimited || meter["used"] != 0 {
		t.Fatalf("unlimited meter was reported as a finite balance: %+v", meter)
	}
}

func TestHandleAddAddonMapsAttachErrors(t *testing.T) {
	signedIn := &identitykit.Profile{ID: "profile-1", IsAnonymous: false}

	tests := []struct {
		name       string
		engine     *entitlement.Engine
		body       string
		wantStatus int
	}{
		{
			name:       "invalid credit pack",
			engine:     entitlement.NewMemoryEngine(nil, nil, nil),
			body:       `{"offer_id":"unknown-offer","quantity":1}`,
			wantStatus: http.StatusBadRequest,
		},
		{
			name:       "billing not configured",
			engine:     nil,
			body:       `{"offer_id":"any-offer","quantity":1}`,
			wantStatus: http.StatusServiceUnavailable,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			h := NewHandler(addonSubStore{subID: "sub_active"}, addonTestAuth{p: signedIn}, checkoutEnabledConfig())
			if tc.engine != nil {
				WithEngine(tc.engine)(h)
			}

			mux := http.NewServeMux()
			h.Register(mux)
			req := httptest.NewRequest(http.MethodPost, "/api/billing/addons", strings.NewReader(tc.body))
			req.Header.Set("Content-Type", "application/json")
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)

			if rec.Code != tc.wantStatus {
				t.Fatalf("status=%d want=%d body=%s", rec.Code, tc.wantStatus, rec.Body.String())
			}
		})
	}
}

func TestHandleAddAddonSerializesAttachForProfile(t *testing.T) {
	store := &serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}}
	h := NewHandler(
		store,
		addonTestAuth{p: &identitykit.Profile{ID: "profile-1", IsAnonymous: false}},
		checkoutEnabledConfig(),
	)
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	req := httptest.NewRequest(
		http.MethodPost,
		"/api/billing/addons",
		strings.NewReader(`{"offer_id":"unknown-offer","quantity":1}`),
	)
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d want=%d body=%s", rec.Code, http.StatusBadRequest, rec.Body.String())
	}
	// Validation and Stripe I/O now run outside WithSubscriptionEvent under
	// the in-process per-profile addon lock, so a rejected offer opens no DB tx.
	if store.calls != 0 {
		t.Fatalf("serializer calls=%d want=0 for rejected offer before DB write", store.calls)
	}
	if h.addonLocks.size() != 0 {
		t.Fatalf("idle addonLocks size=%d want=0", h.addonLocks.size())
	}

	// Local DB persistence still serializes through WithSubscriptionEvent
	// without advancing webhook freshness.
	_ = h.persistAddonSubscriptionItem(context.Background(), "profile-1", entitlement.SubscriptionItem{
		ProfileID: "profile-1", OfferID: "addon_1",
	})
	if store.calls != 1 {
		t.Fatalf("serializer calls=%d want=1", store.calls)
	}
	if store.profileID != "profile-1" {
		t.Fatalf("serialized profile=%q want profile-1", store.profileID)
	}
	if !store.eventAt.IsZero() {
		t.Fatalf("addon attach must not advance webhook freshness: eventAt=%s", store.eventAt)
	}
}

// Regression test (F007): clearSubscriptionForEvent must fetch the Stripe
// subscription BEFORE entering WithSubscriptionEvent so network I/O never
// holds Postgres row locks or pool connections.
func TestClearSubscriptionForEventPrefetchesStripeOutsideTransaction(t *testing.T) {
	store := &serializingAddonStore{addonSubStore: addonSubStore{subID: "sub_active"}}
	var stripeHits int
	var serializerCallsDuringStripe int
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet && r.URL.Path == "/v1/subscriptions/sub_active" {
			stripeHits++
			serializerCallsDuringStripe = store.calls
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id":       "sub_active",
				"object":   "subscription",
				"status":   "canceled",
				"metadata": map[string]string{"profile_id": "profile-1"},
			})
			return
		}
		http.Error(w, "unexpected request", http.StatusBadRequest)
	}))
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, checkoutEnabledConfig())
	sub := &stripe.Subscription{
		ID:       "sub_active",
		Metadata: map[string]string{"profile_id": "profile-1"},
	}
	req := httptest.NewRequest(http.MethodPost, "/api/billing/webhook", nil)
	if err := h.clearSubscriptionForEvent(req, sub, time.Now().UTC()); err != nil {
		t.Fatalf("clearSubscriptionForEvent: %v", err)
	}
	if stripeHits != 1 {
		t.Fatalf("stripeHits = %d, want 1", stripeHits)
	}
	if serializerCallsDuringStripe != 0 {
		t.Fatalf("WithSubscriptionEvent was already entered (%d calls) during Stripe GET", serializerCallsDuringStripe)
	}
	if store.calls != 1 {
		t.Fatalf("WithSubscriptionEvent calls = %d, want 1", store.calls)
	}
}

// A period allowance is claimed by the route that spends it, so the ledger
// balance on a new UTC day is still yesterday's leftover until the first run:
// /me reported 0 sandbox runs to a learner with a fresh daily allowance. A standing count
// (booking links) has no ledger at all, and /usage read its zero balance as
// every link used.
func TestBillingMeAndUsageReportThePeriodAllowancePostgres(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status) values ($1::uuid, 'pro', 'active')
on conflict (user_id) do update set plan_id='pro', subscription_status='active'`, profileID); err != nil {
		t.Fatal(err)
	}
	engine := newOwnedEngine(repo.db)
	opts := entitlementkit.ResolveOptions{ProfileID: profileID, PlanID: PlanPro, SubscriptionStatus: "active"}
	yesterday := time.Now().UTC().AddDate(0, 0, -1)
	spent, known, err := engine.AllowanceFor(ctx, opts, entitlementkit.MeterSandboxRuns, yesterday)
	if err != nil || !known || spent.Limit != 100 {
		t.Fatalf("pro sandbox_runs allowance = %+v known=%v err=%v", spent, known, err)
	}
	if _, allowed, _, err := engine.SpendAllowance(ctx, opts, entitlementkit.MeterSandboxRuns, spent.Limit,
		"test", "yesterday", yesterday); err != nil || !allowed {
		t.Fatalf("spend yesterday's allowance: allowed=%v err=%v", allowed, err)
	}

	h := NewHandler(repo, addonTestAuth{p: &identitykit.Profile{ID: profileID}}, checkoutEnabledConfig())
	WithEngine(engine)(h)
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/me", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("/me status=%d body=%s", rec.Code, rec.Body.String())
	}
	var me struct {
		Balances            map[string]int `json:"balances"`
		UnavailableBalances []string       `json:"unavailable_balances"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &me); err != nil {
		t.Fatal(err)
	}
	if got := me.Balances[entitlementkit.MeterSandboxRuns]; got != spent.Limit {
		t.Fatalf("/me sandbox_runs = %d, want today's fresh %d", got, spent.Limit)
	}
	if _, ok := me.Balances[entitlementkit.MeterBookingLinks]; ok {
		t.Fatalf("/me reported a balance for a standing count: %+v", me.Balances)
	}

	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/usage", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("/usage status=%d body=%s", rec.Code, rec.Body.String())
	}
	var usage struct {
		Meters map[string]map[string]int `json:"meters"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &usage); err != nil {
		t.Fatal(err)
	}
	if runs := usage.Meters[entitlementkit.MeterSandboxRuns]; runs["used"] != 0 || runs["balance"] != spent.Limit {
		t.Fatalf("/usage sandbox_runs = %+v, want none used today", runs)
	}
	if links, ok := usage.Meters[entitlementkit.MeterBookingLinks]; ok {
		t.Fatalf("/usage reported booking links from an empty ledger: %+v", links)
	}
}

func TestBillingShowsHostedResumeDraftsOnlyToEligibleAccounts(t *testing.T) {
	repo, pool, profileID := billingIntegrationRepository(t)
	ctx := context.Background()
	if _, err := pool.Exec(ctx, `
insert into billing.accounts (user_id, plan_id, subscription_status) values ($1::uuid, 'pro', 'active')
on conflict (user_id) do update set plan_id='pro', subscription_status='active'`, profileID); err != nil {
		t.Fatal(err)
	}
	engine := newOwnedEngine(repo.db)
	const meter = entitlementkit.MeterHostedResumeDrafts
	opts := entitlementkit.ResolveOptions{ProfileID: profileID, PlanID: PlanPro, SubscriptionStatus: "active"}
	now := time.Now().UTC()
	lastMonth := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC).AddDate(0, 0, -1)
	if _, allowed, _, err := engine.SpendAllowance(ctx, opts, meter, 20, "test", "prior-month", lastMonth); err != nil || !allowed {
		t.Fatalf("spend previous month's drafts: allowed=%v err=%v", allowed, err)
	}

	h := NewHandler(repo, addonTestAuth{p: &identitykit.Profile{ID: profileID}}, checkoutEnabledConfig())
	WithEngine(engine)(h)
	mux := http.NewServeMux()
	h.Register(mux)
	get := func(path string) []byte {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s status=%d body=%s", path, rec.Code, rec.Body.String())
		}
		return rec.Body.Bytes()
	}
	for _, path := range []string{"/api/billing/catalog", "/api/billing/me", "/api/billing/usage"} {
		if strings.Contains(string(get(path)), meter) {
			t.Fatalf("%s advertised a disabled pilot", path)
		}
	}
	WithHostedResumeDraftUsage(func(ctx context.Context, p *identitykit.Profile) *entitlementkit.Allowance {
		allowance, known, err := engine.AllowanceFor(ctx, opts, meter, now)
		if p.ID != profileID || !known || err != nil {
			t.Fatalf("read hosted drafts: profile=%s allowance=%+v err=%v", p.ID, allowance, err)
		}
		return &allowance
	})(h)
	if strings.Contains(string(get("/api/billing/catalog")), meter) {
		t.Fatal("public catalog advertised a configured pilot")
	}
	var me struct {
		Limits   map[string]int `json:"limits"`
		Balances map[string]int `json:"balances"`
	}
	if err := json.Unmarshal(get("/api/billing/me"), &me); err != nil || me.Limits[meter] != 20 || me.Balances[meter] != 20 {
		t.Fatalf("configured pilot billing state = %+v, err=%v", me, err)
	}
	var usage struct {
		Meters map[string]map[string]int `json:"meters"`
		Meta   map[string]struct {
			Period   string    `json:"period"`
			ResetsAt time.Time `json:"resets_at"`
		} `json:"meter_meta"`
	}
	if err := json.Unmarshal(get("/api/billing/usage?meter="+meter), &usage); err != nil {
		t.Fatal(err)
	}
	got, meta := usage.Meters[meter], usage.Meta[meter]
	reset := time.Date(now.Year(), now.Month()+1, 1, 0, 0, 0, 0, time.UTC)
	if got["used"] != 0 || got["balance"] != 20 || got["limit"] != 20 || meta.Period != "month" || !meta.ResetsAt.Equal(reset) {
		t.Fatalf("configured pilot usage = %v, meta=%+v, want a fresh monthly allowance", got, meta)
	}
}

// A hidden plan's month row was still listed although checkout refuses it.
func TestEngineCatalogOmitsHiddenPlanMonthRow(t *testing.T) {
	starter := entitlement.Plan{ID: PlanStarter, Name: "Starter", Interval: IntervalMonth, Visible: false, Active: true,
		Prices: []entitlement.PlanPrice{{PriceBook: PriceBookStandard, Interval: IntervalMonth, PriceCents: 700,
			Currency: "usd", StripePriceID: "price_starter", Active: true, Visible: true}}}
	h := NewHandler(noopBillingStore{}, addonTestAuth{}, checkoutEnabledConfig())
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{starter, regionalProPlan()}))(h)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/billing/catalog", nil))
	var cat entitlement.Catalog
	if err := json.Unmarshal(rec.Body.Bytes(), &cat); err != nil || rec.Code != http.StatusOK {
		t.Fatalf("status=%d err=%v body=%s", rec.Code, err, rec.Body.String())
	}
	sawPro := false
	for _, p := range cat.Plans {
		if p.ID == PlanStarter {
			t.Fatalf("hidden plan listed: %+v", p)
		}
		sawPro = sawPro || p.ID == PlanPro
	}
	if !sawPro {
		t.Fatalf("visible Pro missing: %+v", cat.Plans)
	}
}
