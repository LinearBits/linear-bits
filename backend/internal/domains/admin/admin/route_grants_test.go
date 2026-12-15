package admin

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A `view` grant opens a module and reads it; `manage` adds writes. The role
// predicates are named for what a handler wants, not for the level they check
// (CanManageUsers and CanManagePages are view-level), so a write handler that
// reaches for the familiar name silently authorizes a read-only operator. This
// matrix is the guard: it declares, for every mutating console route, which
// module owns it, and proves a view grant on that module does not get in.

// writeRoute is one non-GET /api/admin route.
type writeRoute struct {
	// pattern is exactly what Register hands the mux: "METHOD /api/admin/...".
	pattern string
	// module owns a grantable route. "" means a non-grantable role gate.
	module string
	// adminTierOnly distinguishes admin-tier routes from platform-owner-only routes.
	adminTierOnly bool
	// body is a payload that survives the handler's own validation, so a 403 can
	// only have come from the authorization gate and not from a 400 that ran first.
	body string
}

var writeRoutes = []writeRoute{
	// Pages & Docs.
	{pattern: "POST /api/admin/pages", module: identitykit.ModulePages, body: `{}`},
	{pattern: "PUT /api/admin/pages/{id}", module: identitykit.ModulePages, body: `{}`},
	{pattern: "DELETE /api/admin/pages/{id}", module: identitykit.ModulePages},
	{pattern: "POST /api/admin/pages/{id}/publish", module: identitykit.ModulePages},
	{pattern: "POST /api/admin/pages/{id}/unpublish", module: identitykit.ModulePages},

	// Users. The two owner-only operations share the module but refuse a
	// `manage` grant too, so they sit with the owner-only routes below.
	{pattern: "PATCH /api/admin/users/{id}", module: identitykit.ModuleUsers, body: `{"display_name":"Ada"}`},
	{pattern: "POST /api/admin/users/{id}/xp", module: identitykit.ModuleUsers, body: `{"delta":5}`},
	{pattern: "POST /api/admin/users/{id}/force-logout", module: identitykit.ModuleUsers},
	{pattern: "POST /api/admin/users/{id}/suspend", module: identitykit.ModuleUsers, body: `{"reason":"abuse"}`},
	{pattern: "POST /api/admin/users/{id}/reactivate", module: identitykit.ModuleUsers, body: `{"reason":"appeal"}`},
	{pattern: "POST /api/admin/users/{id}/notes", module: identitykit.ModuleUsers, body: `{"body":"Called about billing"}`},
	{pattern: "DELETE /api/admin/users/{id}/sessions/{sessionId}", module: identitykit.ModuleUsers},
	{pattern: "POST /api/admin/users/{id}/password-reset", module: identitykit.ModuleUsers},

	// Subscriptions & Revenue. Granting a paid plan is a further owner-only check
	// inside the handler, so this row asks for the support-level clear instead.
	{pattern: "PATCH /api/admin/users/{id}/billing",
		body: `{"plan_id":"free","subscription_status":"none"}`},
	{pattern: "POST /api/admin/users/{id}/billing/clear"},
	{pattern: "POST /api/admin/users/{id}/credits"},
	{pattern: "POST /api/admin/users/{id}/learn-tokens"},
	{pattern: "POST /api/admin/billing/grants"},
	{pattern: "POST /api/admin/billing/grants/{id}/revoke"},

	// Plans & Pricing Catalog.
	{pattern: "PUT /api/admin/billing/plans/{id}"},
	{pattern: "PUT /api/admin/billing/plans/{id}/prices/{interval}"},
	{pattern: "DELETE /api/admin/billing/plans/{id}/prices/{interval}"},
	{pattern: "PUT /api/admin/billing/plans/{id}/prices/{price_book}/{interval}"},
	{pattern: "DELETE /api/admin/billing/plans/{id}/prices/{price_book}/{interval}"},
	{pattern: "PUT /api/admin/billing/offers/{id}"},
	{pattern: "PUT /api/admin/billing/entitlements/{key}"},
	{pattern: "POST /api/admin/billing/grant-rules"},
	{pattern: "DELETE /api/admin/billing/grant-rules/{id}"},
	{pattern: "PUT /api/admin/billing/usage-limits/{key}",
		body: `{"plans":{"pro":{"mode":"unlimited"}},"reason":"route grant probe"}`},
	{pattern: "PUT /api/admin/billing/plan-features/{key}",
		body: `{"plans":{"pro":true},"reason":"route grant probe"}`},
	{pattern: "PUT /api/admin/billing/paywalls"},
	{pattern: "DELETE /api/admin/billing/paywalls/{id}"},
	{pattern: "POST /api/admin/billing/services"},
	{pattern: "PUT /api/admin/billing/token-prices/{action}"},

	// Content Studio (plan templates are catalog content).
	{pattern: "POST /api/admin/lesson-media", module: identitykit.ModuleContent},
	{pattern: "POST /api/admin/plan-templates", module: identitykit.ModuleContent},
	{pattern: "PUT /api/admin/plan-templates/order", module: identitykit.ModuleContent},
	{pattern: "PUT /api/admin/plan-templates/{id}", module: identitykit.ModuleContent},
	{pattern: "DELETE /api/admin/plan-templates/{id}", module: identitykit.ModuleContent},
	{pattern: "POST /api/admin/plan-templates/{id}/publish", module: identitykit.ModuleContent},
	{pattern: "POST /api/admin/plan-templates/{id}/archive", module: identitykit.ModuleContent},
	{pattern: "POST /api/admin/plan-templates/{id}/restore", module: identitykit.ModuleContent},

	// Database Explorer.
	{pattern: "POST /api/admin/resources/{resource}"},
	{pattern: "POST /api/admin/resources/{resource}/bulk"},
	{pattern: "PATCH /api/admin/resources/{resource}/{id}"},
	{pattern: "PUT /api/admin/resources/{resource}/{id}"},
	{pattern: "DELETE /api/admin/resources/{resource}/{id}"},

	// Interview Ops. Session edits have their own route so the module grant is
	// enough; the generic resource PATCH above stays the Database module's.
	{pattern: "PATCH /api/admin/interview/sessions/{id}", module: identitykit.ModuleInterview,
		body: `{"canvas_locked":true}`},

	// Site Config.
	{pattern: "PUT /api/admin/config/site", module: identitykit.ModuleConfig},
	{pattern: "PUT /api/admin/ai-providers", module: identitykit.ModuleConfig, body: `{"platformFallbackEnabled":false,"disabledProviders":[]}`},
	{pattern: "PUT /api/admin/learn/free-set", module: identitykit.ModuleConfig},
	// Content access is owned by Content Studio and Billing Catalog alike; the
	// content row proves a content view grant stays read-only.
	{pattern: "PUT /api/admin/learn/content-access",
		body: `{"problems":[{"problemId":"two-sum-sorted","isPro":true}],"reason":"route grant probe"}`},
	{pattern: "POST /api/admin/client-errors/{fingerprint}/triage", module: identitykit.ModuleConfig,
		body: `{"status":"resolved","note":"fixed in 1.2"}`},
	{pattern: "POST /api/admin/error-source-maps/{release}/{asset}", module: identitykit.ModuleConfig,
		body: `{"version":3,"file":"app.js","sources":[],"mappings":""}`},

	// Templates.
	{pattern: "POST /api/admin/templates/{id}/test-send", module: identitykit.ModuleTemplates},

	// Feature Flags.
	{pattern: "PATCH /api/admin/feature-flags", module: identitykit.ModuleFlags},

	// Community (orbit comment moderation).
	{pattern: "DELETE /api/admin/community/comments/{id}", module: identitykit.ModuleCommunity, body: `{"reason":"spam"}`},
	{pattern: "POST /api/admin/community/comments/{id}/restore", module: identitykit.ModuleCommunity, body: `{"reason":"spam"}`},

	// Analytics Integrations & Telemetry Alerts.
	{pattern: "PUT /api/admin/analytics/integrations/{provider}", module: identitykit.ModuleAnalytics,
		body: `{"enabled":true,"public_identifier":"G-64QKHT19SV","sample_rate":1,"consent_required":true,"debug_mode":false,"notes":"probe"}`},
	{pattern: "POST /api/admin/analytics/alert-rules", module: identitykit.ModuleAnalytics,
		body: `{"rule_key":"route_probe","title":"Route probe","metric_key":"run_quota_exhausted_count","comparator":"gt","threshold":100,"window_hours":24,"severity":"warn","enabled":true}`},
	{pattern: "DELETE /api/admin/analytics/alert-rules/{id}", module: identitykit.ModuleAnalytics},

	// Platform owner only. These are not expressible as a grant.
	{pattern: "PUT /api/admin/access/domains", body: `{"allowed_domains":["linearbits.com"]}`},
	{pattern: "POST /api/admin/comps"},
	{pattern: "POST /api/admin/comps/{id}/revoke"},
	{pattern: "POST /api/admin/comps/{id}/resend"},
	{pattern: "POST /api/admin/growth/promo-codes", body: `{"trial_days":30}`},
	{pattern: "PATCH /api/admin/growth/promo-codes/{id}", body: `{"description":"route grant probe"}`},
	{pattern: "POST /api/admin/growth/promo-codes/{id}/archive"},
	{pattern: "POST /api/admin/growth/promo-codes/{id}/restore"},
	{pattern: "PUT /api/admin/growth/referrals/settings", body: `{"enabled":false,"reason":"route grant probe"}`},
	{pattern: "POST /api/admin/growth/referrals/codes/{code}/disable", body: `{"reason":"route grant probe"}`},
	{pattern: "POST /api/admin/growth/referrals/codes/{code}/enable"},
	{pattern: "PUT /api/admin/platform-reports/daily"},
	{pattern: "POST /api/admin/platform-reports/daily/send"},
	{pattern: "POST /api/admin/users/{id}/anonymize"},
	{pattern: "POST /api/admin/users/{id}/impersonate"},
	{pattern: "POST /api/admin/system/alerts/{key}/acknowledge"},
	{pattern: "POST /api/admin/system/webhooks/{id}/dismiss"},
	{pattern: "PATCH /api/admin/modules/flags"},
	{pattern: "PATCH /api/admin/extensions/flags"},
}

// auditedReadRoutes are POSTs that record a read instead of changing data: the
// Database explorer's export is assembled in the browser, and this route writes
// its audit row first. They are gated at the module's read level on purpose, so
// they are not in writeRoutes; a view grant must clear them and no grant must not.
var auditedReadRoutes = []writeRoute{
	// Gated per resource like the list it records; the sample resource is
	// profiles, whose read predicate is the Accounts module's view grant.
	{pattern: "POST /api/admin/resources/{resource}/exports",
		body: `{"format":"csv","rows":1}`},
	// Gated per surface by the read its export walks; the sample surface is the
	// Accounts list.
	{pattern: "POST /api/admin/exports", module: identitykit.ModuleUsers,
		body: `{"surface":"accounts","format":"csv","rows":1}`},
}

var routePlaceholder = regexp.MustCompile(`\{(\w+)\}`)

// routeSample fills a route's wildcards with values that satisfy each handler's
// own id validation.
func routeSample(pattern string) (method, path string) {
	method, path, _ = strings.Cut(pattern, " ")
	samples := map[string]string{
		"id":         "11111111-1111-4111-8111-111111111111",
		"resource":   "profiles",
		"interval":   "month",
		"price_book": "standard",
		"key":        "feature.sample",
		"action":     "run",
		"source":     "greenhouse",
	}
	path = routePlaceholder.ReplaceAllStringFunc(path, func(token string) string {
		if v, ok := samples[token[1:len(token)-1]]; ok {
			return v
		}
		return "sample"
	})
	return method, path
}

// probeRoute sends one request and reports the status. A handler that clears
// authorization runs on a mux wired to no database, so it ends in a nil
// dereference rather than a status: that counts as "got in", never as a refusal.
func probeRoute(mux *http.ServeMux, route writeRoute) (code int, panicked any) {
	defer func() {
		if r := recover(); r != nil {
			code, panicked = 0, r
		}
	}()
	method, path := routeSample(route.pattern)
	body := route.body
	if body == "" {
		body = `{}`
	}
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec.Code, nil
}

func describeProbe(code int, panicked any) string {
	if panicked != nil {
		return fmt.Sprintf("a request that reached the handler body (panic: %v)", panicked)
	}
	return fmt.Sprintf("status %d", code)
}

func grantEveryModule(level string) map[string]string {
	all := make(map[string]string, len(identitykit.AdminModuleIDs))
	for _, id := range identitykit.AdminModuleIDs {
		all[id] = level
	}
	return all
}

// A read-only grant on the module that owns a write route must not open it.
func TestViewOnlyGrantIsRefusedByEveryMutatingRoute(t *testing.T) {
	t.Setenv("JOBS_SERVICE_TOKEN", "")
	for _, route := range writeRoutes {
		if route.adminTierOnly {
			continue
		}
		t.Run(route.pattern, func(t *testing.T) {
			grants := grantEveryModule(identitykit.GrantManage)
			if route.module != "" {
				grants = map[string]string{route.module: identitykit.GrantView}
			}
			mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", grants)
			code, panicked := probeRoute(mux, route)
			if code != http.StatusForbidden {
				t.Errorf("%s with %s = %s, want 403", route.pattern, grantLabel(route.module),
					describeProbe(code, panicked))
			}
		})
	}
}

func grantLabel(module string) string {
	if module == "" {
		return "manage on every module"
	}
	return module + ":view"
}

// The other half of the contract, and the check that this table names the right
// module: `manage` on the owning module must clear the gate. Without it a typo in
// the table (or a gate tightened past the module) would still look like a refusal.
func TestManageGrantClearsTheGateOfItsOwnModule(t *testing.T) {
	t.Setenv("JOBS_SERVICE_TOKEN", "")
	for _, route := range writeRoutes {
		if route.module == "" {
			continue
		}
		t.Run(route.pattern, func(t *testing.T) {
			mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
				map[string]string{route.module: identitykit.GrantManage})
			code, panicked := probeRoute(mux, route)
			if panicked == nil && code == http.StatusForbidden {
				t.Errorf("%s with %s:manage = 403, want the request to reach the handler",
					route.pattern, route.module)
			}
		})
	}
}

// The legacy roles never consult the grid, so every non-grantable route must
// refuse them regardless of whether its gate admits admins or only the owner.
func TestNonGrantableRoutesRefuseTheLegacyRoles(t *testing.T) {
	for _, role := range []string{identitykit.RoleSupport, identitykit.RoleEditor} {
		for _, route := range writeRoutes {
			if route.module != "" {
				continue
			}
			mux := accessMux(role, role+"@linearbits.com")
			if code, panicked := probeRoute(mux, route); code != http.StatusForbidden {
				t.Errorf("%s as %s = %s, want 403", route.pattern, role, describeProbe(code, panicked))
			}
		}
	}
}

func TestAdminTierRoutesPermitAdminsWithoutModuleGrants(t *testing.T) {
	for _, route := range writeRoutes {
		if !route.adminTierOnly {
			continue
		}
		t.Run(route.pattern, func(t *testing.T) {
			if route.module != "" {
				t.Fatal("admin-tier route must not name a grantable module")
			}
			mux := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", map[string]string{})
			if code, panicked := probeRoute(mux, route); panicked == nil && code == http.StatusForbidden {
				t.Errorf("%s as ungranted admin = 403, want the request to reach the handler", route.pattern)
			}
		})
	}
}

// An audited read is gated like the read it records: a view grant on its module
// gets through, and an operator without that module does not.
func TestAuditedReadRoutesFollowTheReadGrant(t *testing.T) {
	for _, route := range auditedReadRoutes {
		t.Run(route.pattern, func(t *testing.T) {
			if route.module == "" {
				viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com", grantEveryModule(identitykit.GrantManage))
				if code, _ := probeRoute(viewer, route); code != http.StatusForbidden {
					t.Fatalf("%s with every grant = %d, want 403", route.pattern, code)
				}
				return
			}
			viewer := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
				map[string]string{route.module: identitykit.GrantView})
			if code, panicked := probeRoute(viewer, route); panicked == nil && code == http.StatusForbidden {
				t.Errorf("%s with %s:view = 403, want the request to reach the handler",
					route.pattern, route.module)
			}
			other := identitykit.ModuleFlags
			if route.module == other {
				other = identitykit.ModuleUsers
			}
			outsider := accessMux(identitykit.RoleAdmin, "staff@linearbits.com",
				map[string]string{other: identitykit.GrantManage})
			if code, panicked := probeRoute(outsider, route); code != http.StatusForbidden {
				t.Errorf("%s without a %s grant = %s, want 403", route.pattern, route.module,
					describeProbe(code, panicked))
			}
		})
	}
}

var registeredWriteRoute = regexp.MustCompile(`HandleFunc\("((?:POST|PUT|PATCH|DELETE) /api/admin/[^"]+)"`)

// A route registered without a row above would ship with no proof of which
// grant level it needs, which is exactly how the page and user writes shipped on
// the read predicate. New mutating routes must be declared here.
func TestEveryMutatingAdminRouteIsInTheGrantMatrix(t *testing.T) {
	files, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	registered := map[string]bool{}
	for _, name := range files {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		src, err := os.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		for _, m := range registeredWriteRoute.FindAllSubmatch(src, -1) {
			registered[string(m[1])] = true
		}
	}
	if len(registered) == 0 {
		t.Fatal("found no mutating /api/admin routes; the registration pattern has drifted from the code")
	}
	declared := map[string]bool{}
	for _, route := range append(append([]writeRoute{}, writeRoutes...), auditedReadRoutes...) {
		if declared[route.pattern] {
			t.Errorf("%s is declared twice", route.pattern)
		}
		declared[route.pattern] = true
	}
	var missing, stale []string
	for pattern := range registered {
		if !declared[pattern] {
			missing = append(missing, pattern)
		}
	}
	for pattern := range declared {
		if !registered[pattern] {
			stale = append(stale, pattern)
		}
	}
	sort.Strings(missing)
	sort.Strings(stale)
	if len(missing) > 0 {
		t.Errorf("mutating routes missing from writeRoutes (declare their owning module):\n  %s",
			strings.Join(missing, "\n  "))
	}
	if len(stale) > 0 {
		t.Errorf("writeRoutes lists routes that are no longer registered:\n  %s", strings.Join(stale, "\n  "))
	}
}
