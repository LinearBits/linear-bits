package billing

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/config"
	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/stripe/stripe-go/v82"
)

// flagRefusalBody is the only message requireCheckoutEnabled writes. Asserting
// it (with Retry-After) instead of the bare 503 is what makes these guards
// falsifiable: an unconfigured handler 503s on its own with
// ErrBillingNotConfigured / ErrCreditsMovedToJobs and no Retry-After, so a
// status-only assertion stays green even with every flag check deleted.
const flagRefusalBody = "billing checkout temporarily unavailable"

// newFlagGateMux builds the handler every case in this file shares: no Stripe
// config at all, a signed-out authenticator, and only the release gate varying.
// The empty config is deliberate — it is the state in which the status code
// alone carries no information, so the discriminators have to do the work.
func newFlagGateMux(gate featureflags.StaticGate) *http.ServeMux {
	h := NewHandler(nil, addonTestAuth{}, config.Config{})
	WithFeatureGate(gate)(h)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func assertBody(t *testing.T, rec *httptest.ResponseRecorder, want string) {
	t.Helper()
	if !strings.Contains(rec.Body.String(), want) {
		t.Fatalf("body=%q want it to contain %q", rec.Body.String(), want)
	}
}

// TestBillingFlagClosesEveryChargingRoute pins the money path: every route that
// can start a Stripe charge or mutate a paid subscription upward must answer
// the flag refusal — not merely some 503 — while `billing` is off.
func TestBillingFlagClosesEveryChargingRoute(t *testing.T) {
	for _, tc := range []struct {
		name   string
		method string
		path   string
	}{
		{"plan checkout", http.MethodPost, "/api/billing/checkout"},
		{"credit pack checkout", http.MethodPost, "/api/billing/credits/checkout"},
		// The addon route reaches live Stripe twice: attach-to-existing-sub and
		// a fresh offer Checkout session. It shipped ungated behind a pure
		// config predicate and charged cards after the kill switch was pulled.
		{"addon purchase", http.MethodPost, "/api/billing/addons"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := newFlagGateMux(featureflags.StaticGate{featureflags.Billing: false})
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(`{}`)))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if got := rec.Header().Get("Retry-After"); got != "60" {
				t.Fatalf("Retry-After=%q want 60 (body=%s)", got, rec.Body.String())
			}
			assertBody(t, rec, flagRefusalBody)
		})
	}
}

// TestBillingFlagOnLetsTheRouteRefuseOnItsOwnTerms is the control half. Same
// empty config, gate flipped on: each route must now answer with its OWN
// refusal and no Retry-After. Without this, "503" above would be unfalsifiable
// — the credits route 503s unconditionally and has no success path at all.
func TestBillingFlagOnLetsTheRouteRefuseOnItsOwnTerms(t *testing.T) {
	for _, tc := range []struct {
		name   string
		method string
		path   string
		want   string
	}{
		{"plan checkout", http.MethodPost, "/api/billing/checkout", ErrBillingNotConfigured.Error()},
		{"addon purchase", http.MethodPost, "/api/billing/addons", ErrBillingNotConfigured.Error()},
		{"credit pack checkout", http.MethodPost, "/api/billing/credits/checkout", ErrCreditsMovedToJobs.Error()},
	} {
		t.Run(tc.name, func(t *testing.T) {
			mux := newFlagGateMux(featureflags.StaticGate{featureflags.Billing: true})
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(`{}`)))
			if rec.Code != http.StatusServiceUnavailable {
				t.Fatalf("status=%d body=%s", rec.Code, rec.Body.String())
			}
			if got := rec.Header().Get("Retry-After"); got != "" {
				t.Fatalf("Retry-After=%q want empty — this refusal is not the flag refusal", got)
			}
			assertBody(t, rec, tc.want)
			if strings.Contains(rec.Body.String(), flagRefusalBody) {
				t.Fatalf("flag refusal leaked with the gate on: %s", rec.Body.String())
			}
		})
	}
}

// TestBillingFlagLeavesRecoveryRoutesOpen pins the other half of the policy: a
// freeze must never trap an existing customer. Addon removal must run to
// COMPLETION with `billing` off, not merely reach the next refusal — an
// assertion that stops at 401 would stay green against a gate inserted after
// requireSignedIn, which is the exact shape R1 had. (The portal's
// position-independent pin is
// TestBillingFreezeStripsPriceChangeFromPortalButKeepsCancellation, which
// drives a signed-in Pro portal open through to a Stripe session.)
func TestBillingFlagLeavesRecoveryRoutesOpen(t *testing.T) {
	h := NewHandler(noopBillingStore{}, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, config.Config{})
	WithEngine(entitlement.NewMemoryEngine(nil, nil, nil))(h)
	WithFeatureGate(featureflags.StaticGate{featureflags.Billing: false})(h)
	mux := http.NewServeMux()
	h.Register(mux)

	// "cancel failed" is written by cancelStripeAddon, i.e. AFTER requireSignedIn
	// and after the engine-nil check — the two places a misplaced gate could
	// hide behind. Reaching it proves the freeze does not close this route at
	// any depth. (The memory engine has no database, so the real cancellation
	// cannot complete here; the discriminator is which refusal we get.)
	remove := httptest.NewRecorder()
	mux.ServeHTTP(remove, httptest.NewRequest(http.MethodDelete, "/api/billing/addons/extra_seat", nil))
	if remove.Code != http.StatusBadGateway || !strings.Contains(remove.Body.String(), "cancel failed") {
		t.Fatalf("DELETE addon status=%d body=%s want 502 \"cancel failed\" — a freeze must not close cancellation at any depth",
			remove.Code, remove.Body.String())
	}
	if remove.Header().Get("Retry-After") != "" || strings.Contains(remove.Body.String(), flagRefusalBody) {
		t.Fatalf("billing flag blocked addon cancellation: %s", remove.Body.String())
	}

	// Signed-out callers still get 401 here rather than the flag refusal: the
	// removal path has no gate to reach in front of auth.
	anon := NewHandler(noopBillingStore{}, addonTestAuth{}, config.Config{})
	WithFeatureGate(featureflags.StaticGate{featureflags.Billing: false})(anon)
	anonMux := http.NewServeMux()
	anon.Register(anonMux)
	rec := httptest.NewRecorder()
	anonMux.ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/billing/addons/extra_seat", nil))
	if rec.Code != http.StatusUnauthorized || strings.Contains(rec.Body.String(), flagRefusalBody) {
		t.Fatalf("signed-out DELETE addon status=%d body=%s want 401 without the flag refusal", rec.Code, rec.Body.String())
	}
}

// ---------------------------------------------------------------------------
// Portal freeze guard (R1 residual): /api/billing/portal stays OPEN during a
// freeze so a customer can always change a card or cancel, but the Pro portal
// configuration this service pins allows subscription PRICE updates
// (regional_readiness.go: DefaultAllowedUpdates == [price] over the Pro
// product's three cycle prices). That is a live upgrade path — weekly -> annual
// bills a proration immediately — so with `billing` off the session must be
// created against a configuration that has subscription updates disabled.
// ---------------------------------------------------------------------------

// portalFreezeStripe is the Stripe stub every case below shares. It answers the
// calls a Pro portal open can make and records what was asked for.
type portalFreezeStripe struct {
	sessionConfiguration string // configuration= sent to POST /v1/billing_portal/sessions
	created              []url.Values
	fetched              []string
	listed               int      // GET /v1/billing_portal/configurations — the twin lookup
	deactivated          []string // POST /v1/billing_portal/configurations/{id} with active=false
	// twins is what the Stripe ACCOUNT already holds before this process starts:
	// frozen configuration id, keyed by the live configuration id its
	// `linearbits_frozen_from` metadata names. A previous process, or another
	// replica, left them there during an earlier freeze.
	twins map[string]string
	// createLeavesUpdatesOn makes POST /configurations answer with an object
	// that still allows price updates — a twin that must never reach a customer.
	createLeavesUpdatesOn bool
	// twinsAllowPriceUpdates does the same for the tagged objects the account
	// already holds: correctly tagged, but no longer price-locked.
	twinsAllowPriceUpdates bool
	// twinsStaleFingerprint tags the held twins as frozen from an older
	// version of the live configuration.
	twinsStaleFingerprint bool
	// liveExtras is merged into the live configuration GET answers with.
	liveExtras map[string]any
}

func (s *portalFreezeStripe) install(t *testing.T) {
	t.Helper()
	installStripeTestBackend(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if err := r.ParseForm(); err != nil {
			t.Fatal(err)
		}
		w.Header().Set("Content-Type", "application/json")
		const configurations = "/v1/billing_portal/configurations"
		switch {
		case r.Method == http.MethodPost && r.URL.Path == configurations:
			form := url.Values{}
			for k, v := range r.Form {
				form[k] = append([]string(nil), v...)
			}
			s.created = append(s.created, form)
			update := s.createLeavesUpdatesOn ||
				form.Get("features[subscription_update][enabled]") == "true"
			_, _ = w.Write(portalConfigurationJSON("bpc_frozen", update))
		case r.Method == http.MethodGet && r.URL.Path == configurations:
			s.listed++
			_, _ = w.Write(s.twinListJSON())
		case r.Method == http.MethodPost && strings.HasPrefix(r.URL.Path, configurations+"/"):
			id := strings.TrimPrefix(r.URL.Path, configurations+"/")
			if r.Form.Get("active") == "false" {
				s.deactivated = append(s.deactivated, id)
			}
			_, _ = w.Write(portalConfigurationJSON(id, false))
		case strings.HasPrefix(r.URL.Path, configurations+"/"):
			id := strings.TrimPrefix(r.URL.Path, configurations+"/")
			s.fetched = append(s.fetched, id)
			_, _ = w.Write(s.liveConfigurationJSON(id))
		default:
			s.sessionConfiguration = r.Form.Get("configuration")
			_, _ = w.Write([]byte(`{"id":"bps_1","url":"https://billing.stripe.test/portal"}`))
		}
	}))
}

// twinListJSON answers GET /v1/billing_portal/configurations with the frozen
// twins the account already holds, each carrying the metadata tag that names
// the live configuration it was frozen from.
func (s *portalFreezeStripe) twinListJSON() []byte {
	data := make([]any, 0, len(s.twins))
	for live, frozen := range s.twins {
		var object map[string]any
		if err := json.Unmarshal(portalConfigurationJSON(frozen, s.twinsAllowPriceUpdates), &object); err != nil {
			panic(err)
		}
		var liveConfiguration stripe.BillingPortalConfiguration
		if err := json.Unmarshal(s.liveConfigurationJSON(live), &liveConfiguration); err != nil {
			panic(err)
		}
		fingerprint := frozenPortalFingerprint(&liveConfiguration)
		if s.twinsStaleFingerprint {
			fingerprint = "stale"
		}
		object["metadata"] = map[string]string{
			frozenPortalSourceMetadataKey: live, frozenPortalFingerprintMetadataKey: fingerprint,
		}
		data = append(data, object)
	}
	payload, _ := json.Marshal(map[string]any{
		"object": "list", "has_more": false, "url": "/v1/billing_portal/configurations",
		"data": data,
	})
	return payload
}

func (s *portalFreezeStripe) liveConfigurationJSON(id string) []byte {
	if len(s.liveExtras) == 0 {
		return portalConfigurationJSON(id, true)
	}
	var object map[string]any
	if err := json.Unmarshal(portalConfigurationJSON(id, true), &object); err != nil {
		panic(err)
	}
	for k, v := range s.liveExtras {
		object[k] = v
	}
	payload, _ := json.Marshal(object)
	return payload
}

// portalConfigurationJSON mirrors the real Pro configuration: cancellation
// always on, price updates on only when `update` is true.
func portalConfigurationJSON(id string, update bool) []byte {
	features := map[string]any{
		"subscription_cancel":   map[string]any{"enabled": true},
		"payment_method_update": map[string]any{"enabled": true},
		"invoice_history":       map[string]any{"enabled": true},
	}
	if update {
		features["subscription_update"] = map[string]any{
			"enabled": true, "default_allowed_updates": []string{"price"},
			"products": []any{map[string]any{"product": "prod_pro",
				"prices": []string{"price_std_week", "price_std_month", "price_std_year"}}},
		}
	} else {
		features["subscription_update"] = map[string]any{"enabled": false}
	}
	payload, _ := json.Marshal(map[string]any{"id": id, "active": true, "features": features})
	return payload
}

func newPortalFreezeMux(t *testing.T, billingOn bool) *http.ServeMux {
	return newPortalFreezeMuxForPlan(t, billingOn, PlanPro)
}

func newPortalFreezeMuxForPlan(t *testing.T, billingOn bool, planID string) *http.ServeMux {
	t.Helper()
	store := &scopedStore{state: &BillingState{
		ProfileID: "profile-1", PlanID: planID, SubscriptionStatus: "active",
		StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: PriceBookStandard,
	}}
	h := NewHandler(store, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, config.Config{
		StripeSecretKey: "sk_test", StripeWebhookSecret: "whsec_test", AppURL: "https://app.test",
		StripePortalConfigurationStandard: "bpc_standard", StripePortalConfigurationAccess: "bpc_access",
	})
	WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{regionalProPlan()}))(h)
	WithFeatureGate(featureflags.StaticGate{featureflags.Billing: billingOn})(h)
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestBillingFreezePinsStarterPortalToFrozenStandard(t *testing.T) {
	stub := &portalFreezeStripe{}
	stub.install(t)
	mux := newPortalFreezeMuxForPlan(t, false, PlanStarter)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "billing.stripe.test/portal") {
		t.Fatalf("starter portal status=%d body=%s want 200 with a session URL", rec.Code, rec.Body.String())
	}
	if stub.sessionConfiguration == "" {
		t.Fatal("starter portal used Stripe default configuration while billing was frozen")
	}
	if stub.sessionConfiguration == "bpc_standard" {
		t.Fatal("starter portal used the live price-changing configuration while billing was frozen")
	}
}

func TestBillingFreezeStripsPriceChangeFromPortalButKeepsCancellation(t *testing.T) {
	stub := &portalFreezeStripe{}
	stub.install(t)
	mux := newPortalFreezeMux(t, false)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))

	// Recovery half: the portal still opens. A freeze must never trap a payer.
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "billing.stripe.test/portal") {
		t.Fatalf("portal status=%d body=%s want 200 with a session URL", rec.Code, rec.Body.String())
	}
	// Money half: the session must NOT run on the price-changing Pro configuration.
	if stub.sessionConfiguration == "bpc_standard" {
		t.Fatalf("portal session used %q — the configuration this service pins to allow "+
			"weekly->annual price updates — while `billing` was off", stub.sessionConfiguration)
	}
	if len(stub.created) != 1 {
		t.Fatalf("frozen portal configurations created=%d want 1", len(stub.created))
	}
	frozen := stub.created[0]
	if got := frozen.Get("features[subscription_update][enabled]"); got != "false" {
		t.Fatalf("frozen configuration subscription_update enabled=%q want false", got)
	}
	for _, keep := range []string{
		"features[subscription_cancel][enabled]",
		"features[payment_method_update][enabled]",
		"features[invoice_history][enabled]",
	} {
		if got := frozen.Get(keep); got != "true" {
			t.Fatalf("frozen configuration %s=%q want true — cancelling and card changes must survive a freeze", keep, got)
		}
	}
	if stub.sessionConfiguration != "bpc_frozen" {
		t.Fatalf("portal session configuration=%q want the frozen one", stub.sessionConfiguration)
	}

	// The frozen twin is memoized: a second portal open during the same freeze
	// reuses it rather than littering the Stripe account with configurations.
	again := httptest.NewRecorder()
	mux.ServeHTTP(again, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if again.Code != http.StatusOK {
		t.Fatalf("second portal open status=%d body=%s", again.Code, again.Body.String())
	}
	if len(stub.created) != 1 || stub.sessionConfiguration != "bpc_frozen" {
		t.Fatalf("second open created=%d configuration=%q want 1 and bpc_frozen", len(stub.created), stub.sessionConfiguration)
	}
}

// Control half: with the gate on, nothing is created and the portal runs on the
// validated Pro configuration exactly as before.
func TestBillingFlagOnLeavesPortalOnTheProConfiguration(t *testing.T) {
	stub := &portalFreezeStripe{}
	stub.install(t)
	rec := httptest.NewRecorder()
	newPortalFreezeMux(t, true).ServeHTTP(rec,
		httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("portal status=%d body=%s", rec.Code, rec.Body.String())
	}
	if stub.sessionConfiguration != "bpc_standard" {
		t.Fatalf("portal session configuration=%q want bpc_standard", stub.sessionConfiguration)
	}
	if len(stub.created) != 0 {
		t.Fatalf("created %d portal configurations with the gate on; want 0", len(stub.created))
	}
}

// An operator hiding one Pro cycle, or a cycle losing its Stripe id, fails
// portal validation. That used to refuse POST /api/billing/portal for every Pro
// member — nobody could cancel. With billing ON the portal must still open, on
// the cancel-only twin, and page an operator; a complete catalog is unchanged.
func TestPortalFallsBackToFrozenTwinWhenProCatalogIsIncomplete(t *testing.T) {
	for _, tc := range []struct {
		name       string
		breakWeek  func(*entitlement.PlanPrice)
		wantConfig string
		wantAlert  bool
	}{
		{name: "complete catalog", breakWeek: func(*entitlement.PlanPrice) {}, wantConfig: "bpc_standard"},
		{name: "hidden cycle", breakWeek: func(p *entitlement.PlanPrice) { p.Visible = false }, wantConfig: "bpc_frozen", wantAlert: true},
		{name: "missing stripe id", breakWeek: func(p *entitlement.PlanPrice) { p.StripePriceID = "" }, wantConfig: "bpc_frozen", wantAlert: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			stub := &portalFreezeStripe{}
			stub.install(t)
			plan := regionalProPlan()
			tc.breakWeek(&plan.Prices[0])
			h := NewHandler(&scopedStore{state: &BillingState{
				ProfileID: "profile-1", PlanID: PlanPro, SubscriptionStatus: "active",
				StripeCustomerID: "cus_1", StripeSubscriptionID: "sub_1", PriceBook: PriceBookStandard,
			}}, addonTestAuth{p: &identitykit.Profile{ID: "profile-1"}}, config.Config{
				StripeSecretKey: "sk_test", StripeWebhookSecret: "whsec_test", AppURL: "https://app.test",
				StripePortalConfigurationStandard: "bpc_standard",
			})
			WithEngine(entitlement.NewMemoryEngineWithPlans([]entitlement.Plan{plan}))(h)
			WithFeatureGate(featureflags.StaticGate{featureflags.Billing: true})(h)
			sink := &capturingAlertSink{}
			WithAlertSink(sink)(h)
			mux := http.NewServeMux()
			h.Register(mux)

			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
			if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "billing.stripe.test/portal") {
				t.Fatalf("portal status=%d body=%s want 200 with a session URL", rec.Code, rec.Body.String())
			}
			if stub.sessionConfiguration != tc.wantConfig {
				t.Fatalf("portal session configuration=%q want %q", stub.sessionConfiguration, tc.wantConfig)
			}
			if !tc.wantAlert {
				if len(stub.created) != 0 || len(sink.keys) != 0 {
					t.Fatalf("complete catalog created=%d alerts=%v want none", len(stub.created), sink.keys)
				}
				return
			}
			if len(stub.created) != 1 || stub.created[0].Get("features[subscription_update][enabled]") != "false" ||
				stub.created[0].Get("features[subscription_cancel][enabled]") != "true" {
				t.Fatalf("fallback twin created=%v want one cancel-only configuration", stub.created)
			}
			if len(sink.keys) != 1 || sink.keys[0] != "billing.portal_validation.standard" {
				t.Fatalf("alerts=%v want one billing.portal_validation.standard", sink.keys)
			}
		})
	}
}

// TestBillingFreezeReusesTheFrozenTwinTheAccountAlreadyHolds is the leak guard.
// The in-process memo above only makes "one twin per live configuration" true
// for ONE process: every restart, and every replica, used to create another
// real Stripe billing-portal configuration for the length of a freeze. The
// `linearbits_frozen_from` tag exists to close that loop, so it must be read
// back before anything is created.
func TestBillingFreezeReusesTheFrozenTwinTheAccountAlreadyHolds(t *testing.T) {
	stub := &portalFreezeStripe{twins: map[string]string{"bpc_standard": "bpc_frozen_earlier_process"}}
	stub.install(t)
	mux := newPortalFreezeMux(t, false)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "billing.stripe.test/portal") {
		t.Fatalf("portal status=%d body=%s want 200 with a session URL", rec.Code, rec.Body.String())
	}
	if len(stub.created) != 0 {
		t.Fatalf("created %d portal configurations though the account already holds the twin for "+
			"bpc_standard; want 0 — every restart during a freeze would otherwise mint another real "+
			"Stripe object (created=%v)", len(stub.created), stub.created)
	}
	if stub.sessionConfiguration != "bpc_frozen_earlier_process" {
		t.Fatalf("portal session configuration=%q want the twin already tagged linearbits_frozen_from=bpc_standard",
			stub.sessionConfiguration)
	}
	if stub.listed == 0 {
		t.Fatal("nothing ever listed portal configurations, so the metadata tag was never read back")
	}

	// The lookup is a cache miss path, not a per-open cost: the second open in
	// this process answers from the memo without listing again.
	listedOnce := stub.listed
	again := httptest.NewRecorder()
	mux.ServeHTTP(again, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if again.Code != http.StatusOK || stub.sessionConfiguration != "bpc_frozen_earlier_process" {
		t.Fatalf("second open status=%d configuration=%q", again.Code, stub.sessionConfiguration)
	}
	if stub.listed != listedOnce || len(stub.created) != 0 {
		t.Fatalf("second open listed=%d (want %d) created=%d (want 0) — the in-process memo must sit in front of the lookup",
			stub.listed, listedOnce, len(stub.created))
	}
}

// TestBillingFreezeRejectsATaggedTwinThatStillAllowsPriceChanges pins that the
// metadata tag is a hint, not a promise: a tagged configuration is only reused
// once it has been proved price-locked, exactly as a freshly created one is.
func TestBillingFreezeRejectsATaggedTwinThatStillAllowsPriceChanges(t *testing.T) {
	stub := &portalFreezeStripe{
		twins:                  map[string]string{"bpc_standard": "bpc_tampered"},
		twinsAllowPriceUpdates: true,
	}
	stub.install(t)
	mux := newPortalFreezeMux(t, false)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("portal status=%d body=%s want 200", rec.Code, rec.Body.String())
	}
	if stub.sessionConfiguration == "bpc_tampered" {
		t.Fatal("reused a tagged configuration that still allows price updates — the tag was trusted over the object")
	}
	if len(stub.created) != 1 || stub.sessionConfiguration != "bpc_frozen" {
		t.Fatalf("created=%d configuration=%q want a fresh, validated twin", len(stub.created), stub.sessionConfiguration)
	}
}

// TestBillingFreezeDeactivatesATwinItCannotValidate closes the second half of
// the leak: a creation that comes back wrong used to be left behind, so a
// persistent validation fault minted one orphan configuration per portal open.
func TestBillingFreezeDeactivatesATwinItCannotValidate(t *testing.T) {
	stub := &portalFreezeStripe{createLeavesUpdatesOn: true}
	stub.install(t)
	mux := newPortalFreezeMux(t, false)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	// Safety property first: an unvalidatable twin must fail the portal open
	// rather than fall back to the price-changing configuration.
	if rec.Code != http.StatusBadGateway {
		t.Fatalf("portal status=%d body=%s want 502", rec.Code, rec.Body.String())
	}
	if stub.sessionConfiguration == "bpc_standard" {
		t.Fatal("fell back to the price-changing Pro configuration when the twin did not validate")
	}
	if len(stub.deactivated) != 1 || stub.deactivated[0] != "bpc_frozen" {
		t.Fatalf("deactivated=%v want [bpc_frozen] — an orphan must not survive a failed validation",
			stub.deactivated)
	}
}

// A twin frozen from an older live configuration (other return URL, branding,
// cancel mode) was reused forever, and every twin dropped the live portal's
// customer updates and cancellation reasons.
func TestBillingFreezeRecreatesAStaleTwinAndCopiesLiveFeatures(t *testing.T) {
	stub := &portalFreezeStripe{
		twins:                 map[string]string{"bpc_standard": "bpc_frozen_old"},
		twinsStaleFingerprint: true,
		liveExtras: map[string]any{
			"default_return_url": "https://app.test/billing",
			"features": map[string]any{
				"subscription_cancel": map[string]any{"enabled": true, "mode": "at_period_end",
					"cancellation_reason": map[string]any{"enabled": true, "options": []string{"too_expensive", "other"}}},
				"customer_update":       map[string]any{"enabled": true, "allowed_updates": []string{"email", "address"}},
				"payment_method_update": map[string]any{"enabled": true},
				"invoice_history":       map[string]any{"enabled": true},
				"subscription_update":   map[string]any{"enabled": true, "default_allowed_updates": []string{"price"}},
			},
		},
	}
	stub.install(t)
	mux := newPortalFreezeMux(t, false)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/billing/portal", strings.NewReader(`{}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("portal status=%d body=%s", rec.Code, rec.Body.String())
	}
	if stub.sessionConfiguration == "bpc_frozen_old" || len(stub.created) != 1 {
		t.Fatalf("configuration=%q created=%d: a twin of an older live configuration was reused",
			stub.sessionConfiguration, len(stub.created))
	}
	form := stub.created[0]
	for key, want := range map[string]string{
		"features[customer_update][enabled]":                             "true",
		"features[customer_update][allowed_updates][0]":                  "email",
		"features[subscription_cancel][cancellation_reason][enabled]":    "true",
		"features[subscription_cancel][cancellation_reason][options][1]": "other",
		"default_return_url": "https://app.test/billing",
	} {
		if got := form.Get(key); got != want {
			t.Errorf("%s = %q, want %q", key, got, want)
		}
	}
	if form.Get("metadata["+frozenPortalFingerprintMetadataKey+"]") == "" {
		t.Fatal("new twin carries no fingerprint, so the next process could not tell it is current")
	}
}
