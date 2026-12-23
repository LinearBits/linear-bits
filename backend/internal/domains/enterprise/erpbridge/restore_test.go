package erpbridge

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

type recoveringRuntime struct {
	*stubRuntime
	deleted  []erp.DeletedWorkspace
	restored *erp.RestoredWorkspace
	err      error
	asked    []string
}

func (r *recoveringRuntime) DeletedWorkspacesForProfile(_ context.Context, profileID, email string) ([]erp.DeletedWorkspace, error) {
	r.asked = append(r.asked, profileID+" "+email)
	return r.deleted, nil
}

func (r *recoveringRuntime) RestoreWorkspaceForProfile(_ context.Context, profileID, email, tenantID string) (*erp.RestoredWorkspace, error) {
	r.asked = append(r.asked, profileID+" "+email+" "+tenantID)
	return r.restored, r.err
}

func TestDeletedWorkspacesAreListedAndRestoredByTheirOwner(t *testing.T) {
	const tenantID = "22222222-2222-2222-2222-222222222222"
	until := time.Date(2027, 1, 20, 0, 0, 0, 0, time.UTC)
	member := verifiedMember(false)
	serve := func(rt RuntimePort, impersonating bool, method, path, body string) *httptest.ResponseRecorder {
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: member, impersonating: impersonating}, WithFeatureGate(stubGate{featureflags.Erp: true}))
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(method, path, strings.NewReader(body)))
		return rec
	}
	rt := &recoveringRuntime{
		stubRuntime: &stubRuntime{},
		deleted:     []erp.DeletedWorkspace{{TenantID: tenantID, TenantName: "Acme", RestoreUntil: until}},
		restored:    &erp.RestoredWorkspace{TenantID: tenantID, TenantName: "Acme", LostHost: "acme"},
	}
	rec := serve(rt, false, http.MethodGet, "/api/erp/workspaces", "")
	var list struct {
		Deleted []erp.DeletedWorkspace `json:"deletedWorkspaces"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil || len(list.Deleted) != 1 || !list.Deleted[0].RestoreUntil.Equal(until) {
		t.Fatalf("list = %s (%v)", rec.Body.String(), err)
	}
	payload := `{"tenantId":"` + tenantID + `"}`
	rec = serve(rt, false, http.MethodPost, "/api/erp/workspaces/restore", payload)
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"lostHost":"acme"`) {
		t.Fatalf("restore = %d %s", rec.Code, rec.Body.String())
	}
	if want := member.ID + " " + member.Email + " " + tenantID; rt.asked[len(rt.asked)-1] != want {
		t.Fatalf("restored as %q, want %q", rt.asked[len(rt.asked)-1], want)
	}

	for _, tc := range []struct {
		err  error
		code int
	}{
		{erp.ErrDeletedWorkspaceNotFound, http.StatusNotFound},
		{&erp.ClientError{Status: http.StatusConflict, Message: "the time to restore this workspace is over"}, http.StatusConflict},
		{context.DeadlineExceeded, http.StatusInternalServerError},
	} {
		rt.err = tc.err
		if rec := serve(rt, false, http.MethodPost, "/api/erp/workspaces/restore", payload); rec.Code != tc.code {
			t.Errorf("%v = %d, want %d: %s", tc.err, rec.Code, tc.code, rec.Body.String())
		}
	}
	asked := len(rt.asked)
	if rec := serve(rt, true, http.MethodPost, "/api/erp/workspaces/restore", payload); rec.Code != http.StatusForbidden || len(rt.asked) != asked {
		t.Fatalf("a support agent restored it: %d", rec.Code)
	}
	if rec := serve(&stubRuntime{}, false, http.MethodPost, "/api/erp/workspaces/restore", payload); rec.Code != http.StatusNotFound {
		t.Fatalf("a runtime without the restore = %d", rec.Code)
	}
}
