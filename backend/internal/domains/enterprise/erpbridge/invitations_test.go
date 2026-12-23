package erpbridge

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

func invitationMux(rt *stubRuntime, p *identitykit.Profile) *http.ServeMux {
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: p}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)
	return mux
}

func TestWorkspaceListIncludesInvitationsToCompaniesNotYetJoined(t *testing.T) {
	rt := &stubRuntime{
		workspaces: []erp.WorkspaceSummary{{
			TenantID:   "22222222-2222-2222-2222-222222222222",
			TenantName: "Acme",
			Companies:  []erp.CompanySummary{{ID: "acme-hq", Name: "Acme HQ"}},
		}},
		invitations: []erp.WorkspaceInvitation{
			{InvitationID: "inv-joined", TenantID: "22222222-2222-2222-2222-222222222222", CompanyID: "acme-hq", TenantName: "Acme"},
			{InvitationID: "inv-branch", TenantID: "22222222-2222-2222-2222-222222222222", CompanyID: "acme-branch", TenantName: "Acme"},
			{InvitationID: "inv-new", TenantID: "33333333-3333-3333-3333-333333333333", CompanyID: "nile-hq", TenantName: "Nile Coffee", Role: "manager", ExpiresAt: time.Now().Add(time.Hour)},
		},
	}
	rec := httptest.NewRecorder()
	invitationMux(rt, verifiedMember(false)).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/workspaces", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	var body struct {
		Invitations []erp.WorkspaceInvitation `json:"invitations"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	var got []string
	for _, inv := range body.Invitations {
		got = append(got, inv.InvitationID)
	}
	if strings.Join(got, ",") != "inv-branch,inv-new" {
		t.Fatalf("invitations = %v, want the companies the member cannot open yet", got)
	}
}

func TestAcceptInvitationUsesTheVerifiedPadEmail(t *testing.T) {
	rt := &stubRuntime{accepted: &erp.AcceptInvitationResult{ERPUserID: "erp-u1", TenantID: "33333333-3333-3333-3333-333333333333", CompanyID: "comp-9"}}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/erp/invitations/accept", bytes.NewBufferString(`{"invitationId":"inv-new"}`))
	invitationMux(rt, verifiedMember(false)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if rt.acceptReq.Email != "ada@example.com" || rt.acceptReq.InvitationID != "inv-new" {
		t.Fatalf("accept request = %+v, want the session's verified email", rt.acceptReq)
	}
	var body map[string]string
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	if body["tenantId"] != "33333333-3333-3333-3333-333333333333" || body["companyId"] != "comp-9" {
		t.Fatalf("body = %v", body)
	}
}

func TestAcceptInvitationRefusals(t *testing.T) {
	cases := []struct {
		name    string
		profile *identitykit.Profile
		body    string
		err     error
		want    int
	}{
		{"unverified member", &identitykit.Profile{Email: "u@example.com"}, `{"invitationId":"inv"}`, nil, http.StatusForbidden},
		{"missing id", verifiedMember(false), `{}`, nil, http.StatusBadRequest},
		{"unknown field", verifiedMember(false), `{"invitationId":"inv","email":"other@example.com"}`, nil, http.StatusBadRequest},
		{"expired or foreign", verifiedMember(false), `{"invitationId":"inv"}`, erp.ErrInvitationNotFound, http.StatusNotFound},
		{"account in another workspace", verifiedMember(false), `{"invitationId":"inv"}`, &erp.ClientError{Status: http.StatusConflict, Message: "elsewhere"}, http.StatusConflict},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rt := &stubRuntime{acceptErr: tc.err}
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/erp/invitations/accept", bytes.NewBufferString(tc.body))
			invitationMux(rt, tc.profile).ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.want, rec.Body.String())
			}
		})
	}
}
