package erpbridge

import (
	"bytes"
	"errors"
	"go/ast"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

// Every route registered by erpbridge.Handler must appear in exactly one of
// these two policy maps so adding a new route without recording its flag-off
// behavior fails tests immediately.
var erpBridgeRoutePolicy = map[string]string{
	"GET /api/erp/status":                             "open",
	"GET /api/erp/host-context":                       "closed",
	"GET /api/erp/workspaces":                         "closed",
	"POST /api/erp/workspaces":                        "closed",
	"POST /api/erp/workspaces/restore":                "closed",
	"POST /api/erp/invitations/accept":                "closed",
	"GET /api/erp/invitations/by-token":               "closed",
	"POST /api/erp/invitations/accept-token":          "closed",
	"GET /api/erp/admin/overview":                     "open",
	"GET /api/erp/admin/users/{profileId}/workspaces": "closed",
	"POST /api/erp/training/learn-courses":            "closed",
	"GET /api/erp/certifications":                     "closed",
}

func TestEveryERPBridgeRouteHasRecordedReleasePolicy(t *testing.T) {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "handler.go", nil, 0)
	if err != nil {
		t.Fatalf("parse handler.go: %v", err)
	}
	seen := map[string]bool{}
	for _, decl := range file.Decls {
		fn, ok := decl.(*ast.FuncDecl)
		if !ok || fn.Body == nil || fn.Name.Name != "Register" {
			continue
		}
		ast.Inspect(fn.Body, func(n ast.Node) bool {
			call, ok := n.(*ast.CallExpr)
			if !ok {
				return true
			}
			sel, ok := call.Fun.(*ast.SelectorExpr)
			if !ok || sel.Sel.Name != "HandleFunc" || len(call.Args) == 0 {
				return true
			}
			lit, ok := call.Args[0].(*ast.BasicLit)
			if !ok || lit.Kind != token.STRING {
				t.Fatalf("%s registers a non-literal route pattern", fn.Name.Name)
			}
			pattern, err := strconv.Unquote(lit.Value)
			if err != nil {
				t.Fatalf("unquote pattern %s: %v", lit.Value, err)
			}
			seen[pattern] = true
			if _, listed := erpBridgeRoutePolicy[pattern]; !listed {
				t.Fatalf("route %q in %s has no entry in erpBridgeRoutePolicy", pattern, fn.Name.Name)
			}
			return true
		})
	}
	for pattern := range erpBridgeRoutePolicy {
		if !seen[pattern] {
			t.Fatalf("erpBridgeRoutePolicy lists %q which is no longer registered", pattern)
		}
	}
}

func TestERPFlagOffEnforcesPolicyOnAllBridgeAndOuterRoutes(t *testing.T) {
	rt := &stubRuntime{
		workspaces: []erp.WorkspaceSummary{{TenantID: "22222222-2222-2222-2222-222222222222", TenantName: "Acme"}},
		provisioned: &erp.ProvisionWorkspaceResult{
			ERPUserID: "u1", TenantID: "22222222-2222-2222-2222-222222222222", CompanyID: "c1", Host: "acme", StoreName: "Acme",
		},
	}
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: false, featureflags.ErpSelfServeWorkspaces: true}))

	apiMux := http.NewServeMux()
	h.Register(apiMux)

	for pattern, side := range erpBridgeRoutePolicy {
		parts := strings.SplitN(pattern, " ", 2)
		method, path := parts[0], parts[1]
		var body *bytes.Buffer
		if method == http.MethodPost {
			body = bytes.NewBufferString(`{"storeName":"Acme","host":"acme","tenantId":"22222222-2222-2222-2222-222222222222"}`)
		} else {
			body = bytes.NewBuffer(nil)
		}
		rec := httptest.NewRecorder()
		apiMux.ServeHTTP(rec, httptest.NewRequest(method, path, body))
		if side == "closed" {
			if rec.Code != http.StatusServiceUnavailable {
				t.Errorf("%s when erp=false: status=%d, want 503", pattern, rec.Code)
			}
			if rec.Header().Get("Retry-After") != "60" {
				t.Errorf("%s when erp=false: Retry-After=%q, want 60", pattern, rec.Header().Get("Retry-After"))
			}
		} else if rec.Code != http.StatusOK {
			t.Errorf("%s when erp=false: status=%d, want 200", pattern, rec.Code)
		}
	}

	outer := http.NewServeMux()
	h.MountERPHTTP(outer)
	for _, path := range []string{"/api/v1/auth/me", "/api/platform/tenants", "/openapi.json", "/docs", "/docs/", "/workerz", "/startupz", "/metrics"} {
		rec := httptest.NewRecorder()
		outer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") != "60" {
			t.Errorf("outer %s when erp=false: status=%d Retry-After=%q, want 503 / 60", path, rec.Code, rec.Header().Get("Retry-After"))
		}
	}
}

func TestProvisionErrorsSanitizeInternalFailures(t *testing.T) {
	t.Run("typed 4xx client error forwards safe message", func(t *testing.T) {
		rt := &stubRuntime{provisionErr: &erp.ClientError{Status: http.StatusConflict, Message: "workspace host is already taken"}}
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
		mux := http.NewServeMux()
		h.Register(mux)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/erp/workspaces", bytes.NewBufferString(`{"storeName":"Shop","host":"shop"}`)))
		if rec.Code != http.StatusConflict {
			t.Fatalf("status = %d, want 409", rec.Code)
		}
		if !strings.Contains(rec.Body.String(), "workspace host is already taken") {
			t.Fatalf("unexpected body: %s", rec.Body.String())
		}
	})

	t.Run("raw internal DB error never leaks SQL details", func(t *testing.T) {
		rt := &stubRuntime{provisionErr: errors.New(`pq: invalid input syntax for type uuid: "secret"`)}
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
		mux := http.NewServeMux()
		h.Register(mux)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/erp/workspaces", bytes.NewBufferString(`{"storeName":"Shop","host":"shop"}`)))
		if rec.Code != http.StatusInternalServerError {
			t.Fatalf("status = %d, want 500", rec.Code)
		}
		if strings.Contains(rec.Body.String(), "uuid") || strings.Contains(rec.Body.String(), "secret") {
			t.Fatalf("leaked internal error detail: %s", rec.Body.String())
		}
	})
}
