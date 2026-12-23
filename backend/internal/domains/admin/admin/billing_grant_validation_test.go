package admin

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestAdminGrantBodyValidationRules(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	handler := NewHandler(nil, nil, nil, nil, billingAdminAuth{})
	handler.SetEntitlementEngine(entitlement.NewUnavailableEngine())
	handler.Register(mux)
	for _, test := range []struct {
		name string
		body string
	}{
		{"missing profile", `{"entitlement_key":"ai_requests","amount":5,"reason":"support"}`},
		{"missing entitlement", `{"profile_id":"11111111-1111-4111-8111-111111111111","amount":5,"reason":"support"}`},
		{"missing reason", `{"profile_id":"11111111-1111-4111-8111-111111111111","entitlement_key":"ai_requests","amount":5}`},
		{"fractional amount", `{"profile_id":"11111111-1111-4111-8111-111111111111","entitlement_key":"ai_requests","amount":1.5,"reason":"support"}`},
		{"oversized amount", `{"profile_id":"11111111-1111-4111-8111-111111111111","entitlement_key":"ai_requests","amount":2147483648,"reason":"support"}`},
		// A replacing grant that is already over would revoke the live one.
		{"expiry in the past", `{"profile_id":"11111111-1111-4111-8111-111111111111","entitlement_key":"premium_content","reason":"support","expires_at":"2020-01-01T00:00:00Z"}`},
	} {
		t.Run(test.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(http.MethodPost, "/api/admin/billing/grants", strings.NewReader(test.body))
			mux.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusBadRequest {
				t.Fatalf("status=%d, want 400: %s", recorder.Code, recorder.Body.String())
			}
		})
	}
}

func TestAdminGrantRoutesReportUnavailableWithoutEngine(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, billingAdminAuth{}).Register(mux)
	for _, test := range []struct {
		path string
		body string
	}{
		{"/api/admin/billing/grants", `{"profile_id":"11111111-1111-4111-8111-111111111111","entitlement_key":"premium_content","reason":"support"}`},
		{"/api/admin/billing/grants/11111111-1111-4111-8111-111111111111/revoke", `{"reason":"support"}`},
	} {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodPost, test.path, strings.NewReader(test.body))
		mux.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusServiceUnavailable {
			t.Errorf("%s status=%d, want 503: %s", test.path, recorder.Code, recorder.Body.String())
		}
	}
}

func TestManualGrantLifecycleRequiresFullAdmin(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, supportAdminAuth{}).Register(mux)
	for _, request := range []*http.Request{
		httptest.NewRequest(http.MethodGet, "/api/admin/billing/grants", nil),
		httptest.NewRequest(http.MethodPost,
			"/api/admin/billing/grants/11111111-1111-4111-8111-111111111111/revoke",
			strings.NewReader(`{"reason":"support request"}`)),
	} {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusForbidden {
			t.Errorf("%s %s status=%d, want 403", request.Method, request.URL.Path, recorder.Code)
		}
	}
}

// Every catalog write used to fall out of the handler with a bare return when
// the engine or database was missing, and net/http answered that with an empty
// 200 — a write that never happened, reported as one that did.
func TestCatalogWritesReportUnavailableWithoutEngine(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, billingAdminAuth{}).Register(mux)
	for _, test := range []struct {
		method string
		path   string
		body   string
	}{
		{http.MethodPut, "/api/admin/billing/plans/pro", `{"name":"Pro"}`},
		{http.MethodPut, "/api/admin/billing/plans/pro/prices/standard/month", `{}`},
		{http.MethodDelete, "/api/admin/billing/plans/pro/prices/standard/month", ``},
		{http.MethodPut, "/api/admin/billing/offers/pack", `{}`},
		{http.MethodPut, "/api/admin/billing/entitlements/ai", `{}`},
		{http.MethodPost, "/api/admin/billing/grant-rules", `{}`},
		{http.MethodDelete, "/api/admin/billing/grant-rules/1", ``},
		{http.MethodPut, "/api/admin/billing/paywalls", `{}`},
		{http.MethodDelete, "/api/admin/billing/paywalls/1", ``},
		{http.MethodPost, "/api/admin/billing/services", `{}`},
		{http.MethodPut, "/api/admin/billing/usage-limits/sandbox_runs", `{}`},
		{http.MethodGet, "/api/admin/billing/usage-limits", ``},
	} {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(test.method, test.path, strings.NewReader(test.body))
		mux.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusServiceUnavailable ||
			!strings.Contains(recorder.Body.String(), "billing catalog unavailable") {
			t.Errorf("%s %s status=%d body=%q, want 503 billing catalog unavailable",
				test.method, test.path, recorder.Code, recorder.Body.String())
		}
	}
}

// The revocation reason limit is 500 characters, not 500 bytes: a byte count
// refused a 300-character reason written in a non-Latin script.
func TestRevokeGrantReasonLimitCountsCharacters(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	handler := NewHandler(nil, nil, nil, nil, billingAdminAuth{})
	handler.SetEntitlementEngine(entitlement.NewUnavailableEngine())
	handler.Register(mux)
	post := func(reason string) *httptest.ResponseRecorder {
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost,
			"/api/admin/billing/grants/11111111-1111-4111-8111-111111111111/revoke",
			strings.NewReader(`{"reason":"`+reason+`"}`)))
		return recorder
	}
	// Past validation the engine has no database, so anything but 400 means the
	// reason was accepted.
	if rec := post(strings.Repeat("ع", 300)); rec.Code == http.StatusBadRequest {
		t.Fatalf("300-character reason refused: %s", rec.Body.String())
	}
	if rec := post(strings.Repeat("ع", 501)); rec.Code != http.StatusBadRequest {
		t.Fatalf("501-character reason status=%d, want 400", rec.Code)
	}
	// NUL is dropped before the reason is measured, so it never counts.
	if rec := post(strings.Repeat("ع", 500) + `\u0000`); rec.Code == http.StatusBadRequest {
		t.Fatalf("500 characters plus a NUL refused: %s", rec.Body.String())
	}
}

// Only the platform owner may give their own account access or credit, the rule
// paid billing overrides and comps already follow. A billing manager can still
// grant other accounts and take credit off their own.
func TestBillingManagerCannotGrantTheirOwnAccount(t *testing.T) {
	t.Parallel()
	const self = "00000000-0000-0000-0000-000000000001" // roleAuth's profile id
	const other = "11111111-1111-4111-8111-111111111111"
	newMux := func(role string) *http.ServeMux {
		mux := http.NewServeMux()
		handler := NewHandler(nil, nil, nil, &fakeCreditsAdjuster{balance: 50},
			roleAuth{role: role, email: role + "@linearbits.com",
				grants: map[string]string{identitykit.ModuleBilling: identitykit.GrantManage}})
		handler.SetEntitlementEngine(entitlement.NewUnavailableEngine())
		handler.Register(mux)
		return mux
	}
	post := func(mux *http.ServeMux, path, body string) (code int) {
		defer func() {
			// Past the gate the handler runs with no database behind it.
			if recover() != nil {
				code = 0
			}
		}()
		recorder := httptest.NewRecorder()
		mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, path, strings.NewReader(body)))
		return recorder.Code
	}
	const grants = "/api/admin/billing/grants"
	grantBody := func(target string) string {
		return `{"profile_id":"` + target + `","entitlement_key":"premium_content","reason":"support"}`
	}
	type call struct{ path, body string }
	selfGrants := []call{
		{grants, grantBody(self)},
		{grants, grantBody(strings.ToUpper(self))},
		{grants, grantBody(strings.ReplaceAll(self, "-", ""))},
		{"/api/admin/users/" + self + "/credits", `{"delta":5,"reason":"comp"}`},
		{"/api/admin/users/" + strings.ReplaceAll(self, "-", "") + "/credits", `{"delta":5,"reason":"comp"}`},
		{"/api/admin/users/" + self + "/learn-tokens", `{"delta":5,"reason":"comp"}`},
	}
	manager := newMux(identitykit.RoleAdmin)
	for _, c := range selfGrants {
		if code := post(manager, c.path, c.body); code != http.StatusForbidden {
			t.Errorf("billing manager self-grant %s = %d, want 403", c.path, code)
		}
	}
	for _, c := range []call{
		{grants, grantBody(other)},
		{"/api/admin/users/" + self + "/credits", `{"delta":-5,"reason":"correction"}`},
		{"/api/admin/users/" + self + "/learn-tokens", `{"delta":-5,"reason":"correction"}`},
	} {
		if code := post(manager, c.path, c.body); code != http.StatusForbidden {
			t.Errorf("billing-granted admin %s = %d, want 403", c.path, code)
		}
	}
	owner := newMux(identitykit.RoleOwner)
	for _, c := range selfGrants {
		if code := post(owner, c.path, c.body); code == http.StatusForbidden {
			t.Errorf("owner self-grant %s = 403, want it allowed", c.path)
		}
	}
}

func TestAccountBillingReadsRequirePlatformOwner(t *testing.T) {
	t.Parallel()
	const id = "11111111-1111-4111-8111-111111111111"
	mux := accessMux(identitykit.RoleAdmin, "viewer@linearbits.com",
		map[string]string{identitykit.ModuleBilling: identitykit.GrantView})
	for _, path := range []string{
		"/api/admin/users/" + id + "/billing",
		"/api/admin/users/" + id + "/credits",
		"/api/admin/users/" + id + "/learn-tokens",
	} {
		code, panicked := probeRoute(mux, writeRoute{pattern: "GET " + path})
		if panicked != nil || code != http.StatusForbidden {
			t.Errorf("GET %s with billing:view = %d (panic=%v), want 403", path, code, panicked)
		}
	}
	outsider := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
		map[string]string{identitykit.ModuleUsers: identitykit.GrantManage})
	for _, path := range []string{"/billing", "/credits", "/learn-tokens"} {
		if code, _ := probeRoute(outsider, writeRoute{pattern: "GET /api/admin/users/" + id + path}); code != http.StatusForbidden {
			t.Errorf("GET %s without a billing grant = %d, want 403", path, code)
		}
	}
}

// A typo in the status box must not reach profiles.subscription_status, where
// the resolver and the checkout double-subscription guard would read it as
// neither paying nor free.
func TestPatchUserBillingRejectsAnUnknownStatus(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, billingAdminAuth{}).Register(mux)
	for _, status := range []string{"actve", "cancelled", "free"} {
		recorder := httptest.NewRecorder()
		request := httptest.NewRequest(http.MethodPatch,
			"/api/admin/users/11111111-1111-4111-8111-111111111111/billing",
			strings.NewReader(`{"plan_id":"free","subscription_status":"`+status+`"}`))
		mux.ServeHTTP(recorder, request)
		if recorder.Code != http.StatusBadRequest {
			t.Errorf("%s: status=%d, want 400: %s", status, recorder.Code, recorder.Body.String())
		}
	}
}
