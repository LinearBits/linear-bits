package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type unknownPlanTestAuth struct {
	actor *identitykit.Profile
}

func (a unknownPlanTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.actor, 0, ""
}

func (unknownPlanTestAuth) StartImpersonation(context.Context, string) error { return nil }

func TestHandlePatchUserBillingRejectsUnknownPlanID(t *testing.T) {
	t.Parallel()
	h := &Handler{auth: unknownPlanTestAuth{actor: &identitykit.Profile{
		ID: "52000000-0000-4000-8000-000000000101", Email: "owner@linearbits.com", IsAdmin: true, AdminRole: identitykit.RoleOwner,
	}}}
	mux := http.NewServeMux()
	mux.HandleFunc("PATCH /api/admin/users/{id}/billing", h.handlePatchUserBilling)

	req := httptest.NewRequest(
		http.MethodPatch,
		"/api/admin/users/52000000-0000-4000-8000-000000000102/billing",
		strings.NewReader(`{"plan_id":"proo","subscription_status":"active"}`),
	)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d body=%s, want 400", rec.Code, rec.Body.String())
	}
}
