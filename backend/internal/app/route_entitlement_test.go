package app

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	"github.com/LinearBits/linear-bits/shared/httproute"
)

// learnerDataModules own the account's learning data: every /api route they
// register outside the staff console declares the entitlement its caller
// needs, or that it needs none. A module that declares an entitlement on any
// route is held to the same rule.
var learnerDataModules = map[string]bool{
	"learning": true, "games": true, "profiles": true, "prep": true,
	"problem-canvases": true, "credentials": true, "canvas": true, "certifications": true,
}

// entitlementViolations is the deny-by-default rule: a learner-data route
// under /api/ that says nothing about the caller's plan is one nobody decided,
// and a declared entitlement must be enforced by the guard.
func entitlementViolations(routes []httproute.Route) []string {
	declaring := map[string]bool{}
	for _, route := range routes {
		if route.Options.RequiresEntitlement() {
			declaring[route.Module] = true
		}
	}
	var out []string
	for _, route := range routes {
		opts := route.Options
		if opts.RequiresEntitlement() && !route.Guarded {
			out = append(out, fmt.Sprintf("%s declares entitlement=%s but is mounted without the guard",
				route.Pattern, opts.Entitlement))
		}
		if opts.DeclaresEntitlement() || opts.Access == httproute.Staff || !strings.HasPrefix(route.Path, "/api/") {
			continue
		}
		if learnerDataModules[route.Module] || declaring[route.Module] {
			out = append(out, fmt.Sprintf(
				"%s (module %s) declares no entitlement; register it on httproute.With(mux, httproute.Entitlement(...)) or httproute.With(mux, httproute.Free())",
				route.Pattern, route.Module))
		}
	}
	return out
}

func TestEveryLearnerDataRouteDeclaresItsEntitlement(t *testing.T) {
	routes := RouteInventory()
	modules := map[string]int{}
	for _, route := range routes {
		if route.Options.DeclaresEntitlement() {
			modules[route.Module]++
		}
	}
	learnOnlyLearnerModules := map[string]bool{
		"learning": true, "games": true, "prep": true,
		"problem-canvases": true, "credentials": true, "certifications": true,
	}
	for module := range learnerDataModules {
		if !learnBuilt && learnOnlyLearnerModules[module] {
			continue
		}
		if modules[module] == 0 {
			t.Errorf("learner-data module %q declares no entitlement on any route; is it still registered?", module)
		}
	}
	for _, violation := range entitlementViolations(routes) {
		t.Error(violation)
	}
}

// A route added to a learner-data module without a declaration, or to a module
// that declares one elsewhere, is what the rule exists to catch.
func TestAnUndeclaredLearnerDataRouteFailsTheEntitlementRule(t *testing.T) {
	registry := httproute.NewRegistry(http.NewServeMux())
	registry.SetAccessGuard(accessGuard(&accessTestAuth{}, nil))
	ok := func(http.ResponseWriter, *http.Request) {}
	learning := registry.Module("learning")
	learning.HandleFunc("GET /api/forgot", ok)
	httproute.With(learning, httproute.Free()).HandleFunc("GET /api/catalog", ok)
	httproute.With(learning, httproute.Access(httproute.Staff)).HandleFunc("GET /api/admin/x", ok)
	learning.HandleFunc("GET /.well-known/x", ok)
	other := registry.Module("other")
	other.HandleFunc("GET /api/elsewhere", ok)
	optedIn := registry.Module("opted-in")
	httproute.With(optedIn, httproute.Entitlement(entitlementkit.FlagPersonalization)).HandleFunc("GET /api/saved", ok)
	optedIn.HandleFunc("GET /api/unsaid", ok)

	want := []string{
		"GET /api/forgot (module learning) declares no entitlement; register it on httproute.With(mux, httproute.Entitlement(...)) or httproute.With(mux, httproute.Free())",
		"GET /api/unsaid (module opted-in) declares no entitlement; register it on httproute.With(mux, httproute.Entitlement(...)) or httproute.With(mux, httproute.Free())",
	}
	if got := entitlementViolations(registry.Routes()); !reflect.DeepEqual(got, want) {
		t.Fatalf("violations = %q\nwant %q", got, want)
	}

	unguarded := httproute.NewRegistry(http.NewServeMux())
	httproute.With(unguarded.Module("learning"), httproute.Entitlement(entitlementkit.FlagPersonalization)).
		HandleFunc("GET /api/saved", ok)
	want = []string{"GET /api/saved declares entitlement=personalization but is mounted without the guard"}
	if got := entitlementViolations(unguarded.Routes()); !reflect.DeepEqual(got, want) {
		t.Fatalf("a registry without a guard: violations = %q\nwant %q", got, want)
	}
}

// routeServing returns the inventory route a request for method and path
// reaches, the way the API mux picks it.
func routeServing(t *testing.T, routes map[string]httproute.Route, mux *http.ServeMux, method, path string) httproute.Route {
	t.Helper()
	_, pattern := mux.Handler(httptest.NewRequest(method, path, nil))
	route, ok := routes[pattern]
	if !ok {
		t.Fatalf("%s %s reaches no registered route", method, path)
	}
	return route
}

// Saved learning is the Pro benefit; practice, removal, and reading back what
// is already stored stay free.
func TestRoutesSeparateSavedStateFromFreePractice(t *testing.T) {
	routes := map[string]httproute.Route{}
	mux := http.NewServeMux()
	noop := http.HandlerFunc(func(http.ResponseWriter, *http.Request) {})
	for _, route := range RouteInventory() {
		routes[route.Pattern] = route
		mux.Handle(route.Pattern, noop)
	}
	for _, tc := range []struct {
		method, path string
		pro          bool
		learnOnly    bool
	}{
		{http.MethodGet, "/api/progress", false, true},
		{http.MethodGet, "/api/bookmarks", false, true},
		{http.MethodPatch, "/api/bookmarks", false, true},
		{http.MethodGet, "/api/problem-tags", false, true},
		{http.MethodPatch, "/api/problem-tags", false, true},
		{http.MethodPut, "/api/notes", true, true},
		{http.MethodDelete, "/api/notes/problem", false, true},
		{http.MethodPost, "/api/learning/mistake-journal", true, true},
		{http.MethodGet, "/api/learning/scratch-pads", true, true},
		{http.MethodPut, "/api/learning/scratch-pads", true, true},
		{http.MethodGet, "/api/learning/run-history", true, true},
		{http.MethodPut, "/api/learning/run-history", true, true},
		{http.MethodGet, "/api/learning/typealong-records", true, true},
		{http.MethodPut, "/api/learning/typealong-records", true, true},
		{http.MethodDelete, "/api/learning/mistake-journal/1", false, true},
		{http.MethodPost, "/api/enrollments/course/complete", true, true},
		{http.MethodPut, "/api/memory-room-choices", true, true},
		{http.MethodGet, "/api/learning/recommendations", true, true},
		{http.MethodGet, "/api/learning/daily", false, true},
		{http.MethodPost, "/api/learning/daily/complete", true, true},
		{http.MethodGet, "/api/learning/rewards", true, true},
		{http.MethodPost, "/api/learning/rewards/recompute", true, true},
		{http.MethodPost, "/api/learning/ai", false, true}, // metered by ai_requests instead
		{http.MethodPost, "/api/learning/run-challenges", false, true},
		{http.MethodPost, "/api/learning/verify-run-v2", false, true},
		{http.MethodPost, "/api/certifications/cert/claim", true, true},
		{http.MethodPost, "/api/credentials", true, true},
		{http.MethodGet, "/api/credentials", false, true},
		{http.MethodPost, "/api/interviews/interview/attest", true, true},
		{http.MethodGet, "/api/credentials/public/slug", false, true},
		{http.MethodPost, "/api/credentials/id/revoke", false, true},
		{http.MethodGet, "/api/content/catalog", false, true},
		{http.MethodGet, "/api/learning/similar", false, true},
		{http.MethodPost, "/api/learning/ml/insights/knowledge_trace", true, true},
		{http.MethodPost, "/api/learning/ml/tools/codelang", false, true},
		{http.MethodPost, "/api/learning/grade-checkpoint", false, true},
		{http.MethodPost, "/api/learning/recall-dojo/problem/grade", false, true},
		{http.MethodPost, "/api/learning/run-token", false, true},
		{http.MethodPut, "/api/memory-scene-preferences", true, true},
		{http.MethodGet, "/api/problem-canvases", true, true},
		{http.MethodGet, "/api/problem-canvases/two-sum", true, true},
		{http.MethodPut, "/api/problem-canvases/two-sum", true, true},
		{http.MethodDelete, "/api/problem-canvases/two-sum", false, true},
		{http.MethodGet, "/api/memory-scene-preferences", true, true},
		{http.MethodPut, "/api/content-reactions/scene/two-sum:s1", false, true},
		{http.MethodGet, "/api/prep-plans/templates", false, true},
		{http.MethodGet, "/api/prep-plans", true, true},
		{http.MethodGet, "/api/coaching/educators", false, true},
		{http.MethodPut, "/api/coaching/sharing/educator", true, true},
		{http.MethodGet, "/api/coaching/sharing", false, true},
		{http.MethodDelete, "/api/coaching/sharing/educator", false, true},
		{http.MethodGet, "/api/assignments", true, true},
		{http.MethodPatch, "/api/assignments/id", true, true},
		{http.MethodGet, "/api/educator/learners/id", true, true},
		{http.MethodPost, "/api/educator/learners/id/notes", true, true},
		{http.MethodPut, "/api/educator/notes/id", true, true},
		{http.MethodDelete, "/api/educator/notes/id", false, true},
		{http.MethodGet, "/api/profiles/me/integrations", false, false},
		{http.MethodPut, "/api/profiles/me/integrations/ai/openai", false, false},
		{http.MethodPatch, "/api/profiles/me/integrations/ai/runtime", false, false},
		{http.MethodPatch, "/api/profiles/me/integrations/storage/runtime", true, false},
		{http.MethodGet, "/api/profiles/me/settings", false, false},
		{http.MethodPut, "/api/profiles/me/settings", true, false},
	} {
		if !learnBuilt && tc.learnOnly {
			continue
		}
		route := routeServing(t, routes, mux, tc.method, tc.path)
		if got := route.Options.RequiresEntitlement(); got != tc.pro {
			t.Errorf("%s %s (%s): needs an entitlement=%t, want %t", tc.method, tc.path, route.Pattern, got, tc.pro)
		}
	}

	// What else the guard reads from a declaration, on the routes that have it.
	for _, tc := range []struct {
		method, path string
		want         httproute.Options
		learnOnly    bool
	}{
		{http.MethodPost, "/api/credentials", httproute.Options{
			Entitlement: entitlementkit.FlagPersonalization, PaidOperation: "verified credential issuance requires Pro"}, true},
		{http.MethodPost, "/api/interviews/interview/attest", httproute.Options{
			Entitlement: entitlementkit.FlagPersonalization, PaidOperation: "verified credential issuance requires Pro"}, true},
		{http.MethodPost, "/api/certifications/cert/claim", httproute.Options{
			Entitlement: entitlementkit.FlagPersonalization, PaidOperation: "verified credential issuance requires Pro",
			Allowance: entitlementkit.MeterCertificateClaims}, true},
		{http.MethodPost, "/api/learning/ml/insights/knowledge_trace", httproute.Options{
			Entitlement: entitlementkit.FlagPersonalization, PaidOperation: "hosted model insights require Pro"}, true},
		{http.MethodPut, "/api/profiles/me/settings", httproute.Options{
			Entitlement: entitlementkit.FlagPersonalization, Waiver: profile.FreeSettingsWaiver}, false},
		{http.MethodPut, "/api/notes", httproute.Options{Entitlement: entitlementkit.FlagPersonalization}, true},
	} {
		if !learnBuilt && tc.learnOnly {
			continue
		}
		got := routeServing(t, routes, mux, tc.method, tc.path).Options
		// Who may call the route is the access rule's to check, not this test's.
		got.Access = httproute.AccessUndeclared
		if got != tc.want {
			t.Errorf("%s %s declares %+v, want %+v", tc.method, tc.path, got, tc.want)
		}
	}
}

// guardEngine is a catalog where personalization is active and granted by the
// paid plan and by the legacy Starter plan; Free holds freeClaims certificate
// claims.
func guardEngine(freeClaims int) *entitlement.Engine {
	return entitlement.NewMemoryEngine(nil, []entitlement.GrantRule{
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "pro", EntitlementKey: entitlementkit.FlagPersonalization},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "starter", EntitlementKey: entitlementkit.FlagPersonalization},
		{SourceKind: entitlement.RuleSourcePlan, SourceID: "free", EntitlementKey: entitlementkit.MeterCertificateClaims, Amount: &freeClaims},
	}, map[string]entitlement.EntitlementDef{
		entitlementkit.FlagPersonalization:    {Key: entitlementkit.FlagPersonalization, Kind: "flag", Active: true},
		entitlementkit.MeterCertificateClaims: {Key: entitlementkit.MeterCertificateClaims, Kind: "meter", Active: true},
	})
}

func guarded(auth identitykit.Authenticator, engine *entitlement.Engine, opts ...httproute.Option) (http.Handler, *bool) {
	var declared httproute.Options
	for _, opt := range opts {
		opt(&declared)
	}
	reached := new(bool)
	guard := entitlementGuard(auth, func() *entitlement.Engine { return engine }, declared)
	return guard(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		*reached = true
		w.WriteHeader(http.StatusNoContent)
	})), reached
}

func member(plan string) *accessTestAuth {
	return &accessTestAuth{profile: &identitykit.Profile{ID: plan + "-member", PlanID: plan, SubscriptionStatus: "active"}}
}

// The guard answers what the URL-list middleware answered: who must sign in,
// who must upgrade and with which message, and when a Free allowance or staff
// bypass stands in for the entitlement.
func TestEntitlementGuardAnswersEachCaller(t *testing.T) {
	saved := httproute.Entitlement(entitlementkit.FlagPersonalization)
	issuance := httproute.PaidOperation("verified credential issuance requires Pro")
	claims := httproute.Allowance(entitlementkit.MeterCertificateClaims)
	owner := &accessTestAuth{profile: &identitykit.Profile{ID: "owner", AdminRole: identitykit.RoleOwner}}
	for _, tc := range []struct {
		name       string
		auth       identitykit.Authenticator
		freeClaims int
		opts       []httproute.Option
		status     int
		body       string
	}{
		{"anonymous", &accessTestAuth{code: http.StatusUnauthorized, msg: "missing session"}, 0,
			[]httproute.Option{saved}, http.StatusUnauthorized, "missing session"},
		{"guest", &accessTestAuth{profile: &identitykit.Profile{ID: "guest", IsAnonymous: true}}, 0,
			[]httproute.Option{saved}, http.StatusUnauthorized, "sign in required"},
		{"no authenticator", nil, 0, []httproute.Option{saved}, http.StatusUnauthorized, "missing session"},
		{"free", member("free"), 0, []httproute.Option{saved}, http.StatusPaymentRequired, "upgrade required"},
		{"pro", member("pro"), 0, []httproute.Option{saved}, http.StatusNoContent, ""},
		{"starter", member("starter"), 0, []httproute.Option{saved}, http.StatusNoContent, ""},
		{"starter on a paid operation", member("starter"), 0, []httproute.Option{saved, issuance},
			http.StatusPaymentRequired, "verified credential issuance requires Pro"},
		{"free on a paid operation", member("free"), 0, []httproute.Option{saved, issuance},
			http.StatusPaymentRequired, "verified credential issuance requires Pro"},
		{"pro on a paid operation", member("pro"), 0, []httproute.Option{saved, issuance}, http.StatusNoContent, ""},
		{"staff on a paid operation", owner, 0, []httproute.Option{saved, issuance}, http.StatusNoContent, ""},
		{"free with a claims allowance", member("free"), 2, []httproute.Option{saved, issuance, claims}, http.StatusNoContent, ""},
		{"free without a claims allowance", member("free"), 0, []httproute.Option{saved, issuance, claims},
			http.StatusPaymentRequired, "verified credential issuance requires Pro"},
		{"an allowance on a route that does not meter it", member("free"), 2, []httproute.Option{saved},
			http.StatusPaymentRequired, "upgrade required"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			handler, reached := guarded(tc.auth, guardEngine(tc.freeClaims), tc.opts...)
			rec := httptest.NewRecorder()
			handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/x", nil))
			if rec.Code != tc.status || *reached != (tc.status == http.StatusNoContent) {
				t.Fatalf("status=%d reached=%t body=%s, want %d", rec.Code, *reached, rec.Body.String(), tc.status)
			}
			if tc.body != "" {
				var prob struct {
					Status int    `json:"status"`
					Detail string `json:"detail"`
					Error  string `json:"error"`
				}
				if err := json.Unmarshal(rec.Body.Bytes(), &prob); err != nil {
					t.Fatalf("body=%s, invalid problem JSON: %v", rec.Body.String(), err)
				}
				if prob.Status != tc.status || prob.Detail != tc.body || prob.Error != tc.body {
					t.Fatalf("body=%s, want status=%d error/detail=%q", rec.Body.String(), tc.status, tc.body)
				}
			}
		})
	}
}

func TestEntitlementGuardFailsClosedWithoutCatalog(t *testing.T) {
	engine := entitlement.NewMemoryEngine(nil, nil, nil)
	handler, reached := guarded(member("free"), engine, httproute.Entitlement(entitlementkit.FlagPersonalization))

	preMigration := httptest.NewRecorder()
	handler.ServeHTTP(preMigration, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if preMigration.Code != http.StatusNoContent || !*reached {
		t.Fatalf("pre-migration catalog: status=%d downstream=%t", preMigration.Code, *reached)
	}
	*reached = false
	engine.Registry.Invalidate()

	protected := httptest.NewRecorder()
	handler.ServeHTTP(protected, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if protected.Code != http.StatusServiceUnavailable || *reached {
		t.Fatalf("missing catalog: status=%d downstream=%t", protected.Code, *reached)
	}

	noEngine, reached := guarded(member("pro"), nil, httproute.Entitlement(entitlementkit.FlagPersonalization))
	rec := httptest.NewRecorder()
	noEngine.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/progress", nil))
	if rec.Code != http.StatusServiceUnavailable || *reached {
		t.Fatalf("no engine: status=%d downstream=%t", rec.Code, *reached)
	}
}

// A Free account saving its theme or language got 402; only the document-sized
// learning entries in the settings blob are the Pro benefit.
func TestEntitlementGuardWaivesOnlyFreeSettings(t *testing.T) {
	engine := entitlement.NewMemoryEngine(nil, nil, nil)
	engine.Registry.Invalidate() // the guard fails closed (503) whenever it applies
	var got string
	declared := httproute.Options{Entitlement: entitlementkit.FlagPersonalization, Waiver: profile.FreeSettingsWaiver}
	handler := entitlementGuard(member("free"), func() *entitlement.Engine { return engine }, declared)(
		http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			body, _ := io.ReadAll(r.Body)
			got = string(body)
			w.WriteHeader(http.StatusNoContent)
		}))
	for _, tc := range []struct {
		body  string
		gated bool
	}{
		{`{"theme":"dark","programmingLanguage":"go"}`, false},
		{`{"density":"compact","roomsStudio":{}}`, true},
		{`{"learnProfile":{"role":"swe"},"expectedRevisions":{"learnProfile":2}}`, true},
		// Jobs prefs and saved searches belong to the Jobs product, not saved learning.
		{`{"jobs":{"savedSearches":[]}}`, false},
		{`{"jobs":{"savedSearches":[]},"expectedRevisions":{"jobs":3}}`, false},
		{`{"jobs":{},"expectedRevisions":{"roomsStudio":3}}`, true},
		{`{"jobs":{},"expectedRevisions":"bad"}`, true},
		{`not json`, true},
		{`{}`, true},
		{`{"theme":"` + strings.Repeat("x", maxPeekSettingsBytes) + `"}`, true},
	} {
		got = ""
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodPut, "/api/profiles/me/settings", strings.NewReader(tc.body)))
		if gated := rec.Code == http.StatusServiceUnavailable; gated != tc.gated {
			t.Fatalf("PUT settings %.40q: status=%d, gated=%t want %t", tc.body, rec.Code, gated, tc.gated)
		}
		if !tc.gated && got != tc.body {
			t.Fatalf("handler read %q, want the original body %q", got, tc.body)
		}
	}
}

// A declaration nothing enforces must not reach production as an open route.
func TestEntitlementGuardRefusesWhatItCannotEnforce(t *testing.T) {
	for name, declared := range map[string]httproute.Options{
		"another flag":    {Entitlement: entitlementkit.FlagCanvas},
		"unknown waiver":  {Entitlement: entitlementkit.FlagPersonalization, Waiver: "everything"},
		"unknown flag":    {Entitlement: "made-up"},
		"an empty waiver": {Entitlement: entitlementkit.FlagPersonalization, Waiver: ""},
	} {
		func() {
			defer func() {
				if recovered := recover(); (recovered != nil) != (name != "an empty waiver") {
					t.Errorf("%s: panicked=%v", name, recovered)
				}
			}()
			entitlementGuard(nil, nil, declared)
		}()
	}
}
