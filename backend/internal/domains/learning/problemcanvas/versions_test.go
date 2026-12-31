package problemcanvas

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/domains/commerce/entitlement"
	"github.com/LinearBits/linear-bits/internal/platform/entitlementkit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type versionFixture struct {
	*memStore
	captures int
	ownerID  string
}

func (v *versionFixture) listVersions(context.Context, string, string) ([]versionSummary, error) {
	return []versionSummary{}, nil
}
func (v *versionFixture) getVersion(_ context.Context, owner, item string, t time.Time) (*canvasVersion, error) {
	if owner != v.ownerID || item != "two-sum" {
		return nil, nil
	}
	return &canvasVersion{versionSummary: versionSummary{CanvasUpdatedAt: t, CapturedAt: t}, Doc: []byte("saved")}, nil
}
func (v *versionFixture) captureVersion(_ context.Context, owner, item string) (*versionSummary, error) {
	if owner != v.ownerID || item != "two-sum" {
		return nil, nil
	}
	v.captures++
	return &versionSummary{CanvasUpdatedAt: v.clock, CapturedAt: v.clock}, nil
}
func (v *versionFixture) deleteVersion(_ context.Context, owner, item string, _ time.Time) (bool, error) {
	return owner == v.ownerID && item == "two-sum", nil
}

func TestStudyCanvasHistoryOwnerReadsAndPilotGatesWrites(t *testing.T) {
	repo := &versionFixture{memStore: newMemStore(), ownerID: signedInID}
	engine := entitlement.NewMemoryEngine(nil, nil, nil)
	const path = "/api/problem-canvases/two-sum/versions"
	req := func(p *identitykit.Profile, enabled bool, method, url string) *httptest.ResponseRecorder {
		h := NewHandler(repo, stubAuth{p: p})
		h.ConfigureVersionHistory(engine, enabled)
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, url, nil))
		return rec
	}
	pro := &identitykit.Profile{ID: signedInID, PlanID: "pro", SubscriptionStatus: "active"}
	free := &identitykit.Profile{ID: signedInID, PlanID: "free"}
	if r := req(pro, false, http.MethodPost, path); r.Code != 404 {
		t.Fatalf("default off: %d %s", r.Code, r.Body)
	}
	if r := req(nil, true, http.MethodPost, path); r.Code != 401 {
		t.Fatalf("guest capture: %d %s", r.Code, r.Body)
	}
	if r := req(free, true, http.MethodPost, path); r.Code != 402 {
		t.Fatalf("Free capture: %d %s", r.Code, r.Body)
	}
	if r := req(pro, true, http.MethodPost, "/api/problem-canvases/another/versions"); r.Code != 404 {
		t.Fatalf("arbitrary item capture: %d %s", r.Code, r.Body)
	}
	if r := req(pro, true, http.MethodPost, path); r.Code != 201 || repo.captures != 1 {
		t.Fatalf("Pro capture: %d %s, %d writes", r.Code, r.Body, repo.captures)
	}
	version := path + "/2026-10-24T12:00:00Z"
	if r := req(free, false, http.MethodGet, version); r.Code != 200 || !strings.Contains(r.Body.String(), `"update":"c2F2ZWQ="`) {
		t.Fatalf("downgraded data export: %d %s", r.Code, r.Body)
	}
	if r := req(&identitykit.Profile{ID: "other", PlanID: "pro"}, true, http.MethodGet, version); r.Code != 404 {
		t.Fatalf("other user's version: %d %s", r.Code, r.Body)
	}
	if r := req(free, false, http.MethodDelete, version); r.Code != 204 {
		t.Fatalf("downgraded deletion: %d %s", r.Code, r.Body)
	}
}

type failingCaptureEngine struct {
	*entitlement.Engine
}

func (failingCaptureEngine) Resolve(context.Context, entitlementkit.ResolveOptions) (*entitlementkit.Resolved, error) {
	return nil, errors.New("plan service down")
}

func TestStudyCanvasListVersionsReturns503OnPlanOutage(t *testing.T) {
	repo := &versionFixture{memStore: newMemStore(), ownerID: signedInID}
	h := NewHandler(repo, stubAuth{p: &identitykit.Profile{ID: signedInID, PlanID: "pro", SubscriptionStatus: "active"}})
	h.ConfigureVersionHistory(failingCaptureEngine{Engine: entitlement.NewMemoryEngine(nil, nil, nil)}, true)
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/problem-canvases/two-sum/versions", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d body=%s, want 503", rec.Code, rec.Body.String())
	}
}
