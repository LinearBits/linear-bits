package erpbridge

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
)

// Without a runtime the bridge is still served: status routes say ERP is not
// mounted, and every route that needs the runtime answers 503 erp_not_mounted.
func TestUnmountedBridgeReportsInsteadOf404(t *testing.T) {
	h := NewHandlerWithRepo(nil, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: true, featureflags.ErpSelfServeWorkspaces: true}))
	if h.Mounted() {
		t.Fatal("a handler without a runtime must not report mounted")
	}
	mux := http.NewServeMux()
	h.Register(mux)

	for _, path := range []string{"/api/erp/status", "/api/erp/admin/overview"} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("%s = %d, want 200: %s", path, rec.Code, rec.Body.String())
		}
		var body map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("%s decode: %v", path, err)
		}
		if body["mounted"] != false || body["enabled"] != false || body["selfServeWorkspaces"] != false {
			t.Fatalf("%s = %v, want mounted=false enabled=false selfServeWorkspaces=false", path, body)
		}
	}

	for pattern, side := range erpBridgeRoutePolicy {
		if side != "closed" || strings.Contains(pattern, "/api/ext/") {
			continue
		}
		method, path, _ := strings.Cut(pattern, " ")
		path = strings.Replace(path, "{profileId}", "11111111-1111-1111-1111-111111111111", 1)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, bytes.NewBufferString(`{"token":"t"}`)))
		if rec.Code != http.StatusServiceUnavailable || rec.Header().Get("Retry-After") == "" {
			t.Errorf("%s unmounted = %d Retry-After=%q, want 503 with Retry-After", pattern, rec.Code, rec.Header().Get("Retry-After"))
		}
		if !strings.Contains(rec.Body.String(), `"error":"erp_not_mounted"`) {
			t.Errorf("%s unmounted body = %s, want erp_not_mounted", pattern, rec.Body.String())
		}
	}

	outer := http.NewServeMux()
	h.MountERPHTTP(outer)
	for _, path := range []string{"/api/v1/bootstrap/context", "/api/platform/tenants"} {
		rec := httptest.NewRecorder()
		outer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), errERPNotMounted) {
			t.Errorf("outer %s unmounted = %d %s, want 503 erp_not_mounted", path, rec.Code, rec.Body.String())
		}
	}

	if err := h.DetachPadProfile(context.Background(), "p", "a@example.com"); err != nil {
		t.Fatalf("DetachPadProfile without a runtime = %v, want nil", err)
	}
}

func TestMountedStatusReportsTheFlag(t *testing.T) {
	h := NewHandlerWithRepo(&stubRuntime{}, nil, stubSessions{}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/status", nil))
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body["mounted"] != true || body["enabled"] != true || body["moduleCount"] != float64(1) {
		t.Fatalf("status = %v, want mounted and enabled with one module", body)
	}
}

func TestDetachPadProfileDelegatesToTheRuntime(t *testing.T) {
	rt := &stubRuntime{}
	h := NewHandlerWithRepo(rt, nil, stubSessions{})
	if err := h.DetachPadProfile(context.Background(), "p1", "ada@example.com"); err != nil {
		t.Fatal(err)
	}
	if len(rt.detached) != 1 || rt.detached[0] != "p1|ada@example.com" {
		t.Fatalf("detached = %v", rt.detached)
	}
}
