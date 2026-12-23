package erpbridge

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

const memberProfileID = "44444444-4444-4444-4444-444444444444"

func adminUsersMux(rt *stubRuntime, actor *identitykit.Profile, email string, verified, found bool) *http.ServeMux {
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: actor}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	h.profileEmail = func(_ context.Context, id string) (string, bool, bool, error) {
		if id != memberProfileID {
			return "", false, false, errors.New("unexpected profile id " + id)
		}
		return email, verified, found, nil
	}
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func usersViewer() *identitykit.Profile {
	p := verifiedMember(false)
	p.AdminRole = identitykit.RoleAdmin
	p.AdminModules = map[string]string{identitykit.ModuleUsers: identitykit.GrantView}
	return p
}

func erpPlatformViewer() *identitykit.Profile {
	p := verifiedMember(false)
	p.AdminRole = identitykit.RoleAdmin
	p.AdminModules = map[string]string{identitykit.ModuleERPPlatform: identitykit.GrantView}
	return p
}

func TestAdminUserWorkspacesListsMembershipsAndPendingInvitations(t *testing.T) {
	rt := &stubRuntime{
		workspaces: []erp.WorkspaceSummary{{
			TenantID:   "22222222-2222-2222-2222-222222222222",
			TenantName: "Acme",
			Role:       "tenant_admin",
			Companies:  []erp.CompanySummary{{ID: "acme-hq", Name: "Acme HQ", Currency: "USD"}},
		}},
		invitations: []erp.WorkspaceInvitation{
			{InvitationID: "inv-joined", TenantID: "22222222-2222-2222-2222-222222222222", CompanyID: "acme-hq", TenantName: "Acme"},
			{InvitationID: "inv-new", TenantID: "33333333-3333-3333-3333-333333333333", CompanyID: "nile-hq", TenantName: "Nile Coffee", CompanyName: "Nile HQ", Role: "manager"},
		},
	}
	for name, actor := range map[string]*identitykit.Profile{"owner": verifiedMember(true), "erp-platform viewer": erpPlatformViewer()} {
		t.Run(name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			adminUsersMux(rt, actor, "Member@Example.com", true, true).ServeHTTP(rec,
				httptest.NewRequest(http.MethodGet, "/api/erp/admin/users/"+memberProfileID+"/workspaces", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
			}
			if rt.workspaceEmail != "Member@Example.com" {
				t.Fatalf("looked up %q, want the member's email", rt.workspaceEmail)
			}
			var body struct {
				Workspaces []struct {
					TenantID       string  `json:"tenantId"`
					TenantName     string  `json:"tenantName"`
					Role           string  `json:"role"`
					LastLaunchedAt *string `json:"lastLaunchedAt"`
					Companies      []struct {
						ID, Name string
					} `json:"companies"`
				} `json:"workspaces"`
				PendingInvitations []struct {
					ID, TenantName, CompanyName, Role string
				} `json:"pendingInvitations"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
				t.Fatal(err)
			}
			if len(body.Workspaces) != 1 || body.Workspaces[0].TenantName != "Acme" || body.Workspaces[0].Role != "tenant_admin" ||
				len(body.Workspaces[0].Companies) != 1 || body.Workspaces[0].Companies[0].Name != "Acme HQ" || body.Workspaces[0].LastLaunchedAt != nil {
				t.Fatalf("workspaces = %+v", body.Workspaces)
			}
			if len(body.PendingInvitations) != 1 || body.PendingInvitations[0].ID != "inv-new" || body.PendingInvitations[0].CompanyName != "Nile HQ" {
				t.Fatalf("pendingInvitations = %+v, want only the company not yet joined", body.PendingInvitations)
			}
		})
	}
}

func TestAdminUserWorkspacesRefusals(t *testing.T) {
	path := "/api/erp/admin/users/" + memberProfileID + "/workspaces"
	cases := []struct {
		name  string
		actor *identitykit.Profile
		path  string
		found bool
		want  int
	}{
		{"regular member", verifiedMember(false), path, true, http.StatusForbidden},
		{"users-module admin without the ERP grant", usersViewer(), path, true, http.StatusForbidden},
		{"guest", &identitykit.Profile{IsAnonymous: true}, path, true, http.StatusForbidden},
		{"bad id", verifiedMember(true), "/api/erp/admin/users/not-a-uuid/workspaces", true, http.StatusBadRequest},
		{"unknown account", verifiedMember(true), path, false, http.StatusNotFound},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			adminUsersMux(&stubRuntime{}, tc.actor, "m@example.com", true, tc.found).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}

// ERP accounts are matched by email only when the account proved it owns it.
func TestAdminUserWorkspacesIgnoresAnUnverifiedEmail(t *testing.T) {
	rt := &stubRuntime{workspaces: []erp.WorkspaceSummary{{TenantID: "22222222-2222-2222-2222-222222222222", TenantName: "Acme"}}}
	rec := httptest.NewRecorder()
	adminUsersMux(rt, verifiedMember(true), "m@example.com", false, true).ServeHTTP(rec,
		httptest.NewRequest(http.MethodGet, "/api/erp/admin/users/"+memberProfileID+"/workspaces", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d: %s", rec.Code, rec.Body.String())
	}
	if rt.workspaceEmail != "" {
		t.Fatalf("an unverified email was used to look up workspaces: %q", rt.workspaceEmail)
	}
	var body map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	if ws, _ := body["workspaces"].([]any); ws == nil || len(ws) != 0 || body["emailVerified"] != false {
		t.Fatalf("body = %v, want empty workspaces and emailVerified=false", body)
	}
}
