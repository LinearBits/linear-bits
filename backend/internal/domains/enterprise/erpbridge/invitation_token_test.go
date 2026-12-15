package erpbridge

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

func TestInvitationByTokenDescribesTheLinkForTheSignedInMember(t *testing.T) {
	expires := time.Date(2026, 12, 6, 0, 0, 0, 0, time.UTC)
	rt := &stubRuntime{tokenInvitation: &erp.TokenInvitation{
		InvitationID: "inv-1",
		TenantID:     "33333333-3333-3333-3333-333333333333",
		TenantName:   "Nile Coffee",
		CompanyName:  "Nile HQ",
		InvitedEmail: "ada@example.com",
		Role:         "manager",
		Status:       erp.InvitationStatusPending,
		EmailMatches: true,
		ExpiresAt:    expires,
	}}
	rec := httptest.NewRecorder()
	invitationMux(rt, verifiedMember(false)).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/invitations/by-token?token=abc", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	if rt.tokenEmail != "ada@example.com" {
		t.Fatalf("looked up with %q, want the session's verified email", rt.tokenEmail)
	}
	var body map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"tenantName": "Nile Coffee", "companyName": "Nile HQ", "invitedEmail": "ada@example.com",
		"emailMatches": true, "status": "pending", "role": "manager",
	}
	for k, v := range want {
		if body[k] != v {
			t.Fatalf("%s = %v, want %v (body %v)", k, body[k], v, body)
		}
	}
	if _, leaked := body["tenantId"]; leaked {
		t.Fatalf("by-token must not name the workspace id: %v", body)
	}
}

func TestInvitationByTokenRefusals(t *testing.T) {
	cases := []struct {
		name    string
		profile *identitykit.Profile
		url     string
		err     error
		want    int
		code    string
	}{
		{"guest", &identitykit.Profile{IsAnonymous: true}, "/api/erp/invitations/by-token?token=abc", nil, http.StatusUnauthorized, ""},
		{"unverified", &identitykit.Profile{Email: "u@example.com"}, "/api/erp/invitations/by-token?token=abc", nil, http.StatusForbidden, ""},
		{"no token", verifiedMember(false), "/api/erp/invitations/by-token", nil, http.StatusBadRequest, ""},
		{"unknown token", verifiedMember(false), "/api/erp/invitations/by-token?token=abc", erp.ErrInvitationNotFound, http.StatusNotFound, "not_found"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rt := &stubRuntime{tokenErr: tc.err}
			rec := httptest.NewRecorder()
			invitationMux(rt, tc.profile).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.url, nil))
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.want, rec.Body.String())
			}
			if tc.code != "" {
				var body map[string]string
				_ = json.Unmarshal(rec.Body.Bytes(), &body)
				if body["error"] != tc.code {
					t.Fatalf("error = %q, want %q", body["error"], tc.code)
				}
			}
		})
	}
}

func TestAcceptInvitationTokenJoinsWithTheVerifiedPadEmail(t *testing.T) {
	rt := &stubRuntime{accepted: &erp.AcceptInvitationResult{ERPUserID: "erp-u1", TenantID: "33333333-3333-3333-3333-333333333333", CompanyID: "comp-9"}}
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/erp/invitations/accept-token", bytes.NewBufferString(`{"token":" abc "}`))
	invitationMux(rt, verifiedMember(false)).ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200: %s", rec.Code, rec.Body.String())
	}
	got := rt.tokenAcceptReq
	if got.Email != "ada@example.com" || got.Token != "abc" || got.ProfileID != verifiedMember(false).ID {
		t.Fatalf("accept request = %+v, want the session's verified email and the trimmed token", got)
	}
	var body map[string]string
	_ = json.Unmarshal(rec.Body.Bytes(), &body)
	if body["tenantId"] != "33333333-3333-3333-3333-333333333333" || body["companyId"] != "comp-9" {
		t.Fatalf("body = %v, want the shape of POST /api/erp/invitations/accept", body)
	}
}

func TestAcceptInvitationTokenRefusals(t *testing.T) {
	cases := []struct {
		name    string
		profile *identitykit.Profile
		body    string
		err     error
		want    int
		code    string
	}{
		{"unverified member", &identitykit.Profile{Email: "u@example.com"}, `{"token":"abc"}`, nil, http.StatusForbidden, ""},
		{"missing token", verifiedMember(false), `{}`, nil, http.StatusBadRequest, ""},
		{"unknown field", verifiedMember(false), `{"token":"abc","email":"other@example.com"}`, nil, http.StatusBadRequest, ""},
		{"unknown token", verifiedMember(false), `{"token":"abc"}`, erp.ErrInvitationNotFound, http.StatusNotFound, "not_found"},
		{"expired", verifiedMember(false), `{"token":"abc"}`, erp.ErrInvitationExpired, http.StatusGone, "expired"},
		{"sent to another address", verifiedMember(false), `{"token":"abc"}`, erp.ErrInvitationEmailMismatch, http.StatusForbidden, "email_mismatch"},
		{"already accepted", verifiedMember(false), `{"token":"abc"}`, erp.ErrInvitationAccepted, http.StatusConflict, "already_accepted"},
		{"account in another workspace", verifiedMember(false), `{"token":"abc"}`, &erp.ClientError{Status: http.StatusConflict, Message: "elsewhere"}, http.StatusConflict, "elsewhere"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rt := &stubRuntime{acceptErr: tc.err}
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodPost, "/api/erp/invitations/accept-token", bytes.NewBufferString(tc.body))
			invitationMux(rt, tc.profile).ServeHTTP(rec, req)
			if rec.Code != tc.want {
				t.Fatalf("status = %d, want %d: %s", rec.Code, tc.want, rec.Body.String())
			}
			if tc.code != "" {
				var body map[string]string
				_ = json.Unmarshal(rec.Body.Bytes(), &body)
				if body["error"] != tc.code {
					t.Fatalf("error = %q, want %q", body["error"], tc.code)
				}
			}
		})
	}
}
