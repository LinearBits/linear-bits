package credential

import (
	"context"
	"errors"
	"net/http"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

const adminCredentialID = "30000000-0000-4000-8000-000000000001"

type adminCredentialFakeStore struct {
	*fakeStore
	rows         []AdminCredential
	total        int
	filter       AdminCredentialFilter
	revokedID    string
	revokeReason string
	revokeErr    error
}

func (s *adminCredentialFakeStore) AdminListCredentials(_ context.Context, filter AdminCredentialFilter) ([]AdminCredential, int, error) {
	s.filter = filter
	return s.rows, s.total, nil
}

func (s *adminCredentialFakeStore) AdminRevokeCredential(
	_ context.Context,
	id, reason string,
	_ *identitykit.Profile,
	_ audit.RequestMeta,
) (*AdminCredential, error) {
	s.revokedID = id
	s.revokeReason = reason
	if s.revokeErr != nil {
		return nil, s.revokeErr
	}
	return &AdminCredential{ID: id, Status: StatusRevoked, RevocationReason: reason}, nil
}

func adminCredentialHandler(role string, store *adminCredentialFakeStore) *Handler {
	return NewHandler(store, fakeAuth{profile: &identitykit.Profile{
		ID: "10000000-0000-4000-8000-000000000001", AdminRole: role, IsAdmin: role == "owner",
	}})
}

func TestAdminCredentialListRequiresFullAdminAndAppliesFilters(t *testing.T) {
	store := &adminCredentialFakeStore{fakeStore: &fakeStore{}, rows: []AdminCredential{{ID: adminCredentialID}}, total: 1}
	for _, role := range []string{"support", "editor"} {
		rec := do(adminCredentialHandler(role, store), http.MethodGet, "/api/admin/credentials", "")
		if rec.Code != http.StatusForbidden {
			t.Fatalf("%s list status = %d, want 403", role, rec.Code)
		}
	}
	rec := do(
		adminCredentialHandler("owner", store),
		http.MethodGet,
		"/api/admin/credentials?q=foundations&status=issued&_start=10&_end=30",
		"",
	)
	if rec.Code != http.StatusOK {
		t.Fatalf("admin list status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if store.filter.Query != "foundations" || store.filter.Status != StatusIssued || store.filter.Offset != 10 || store.filter.Limit != 20 {
		t.Fatalf("list filter = %+v", store.filter)
	}
	if rec.Header().Get("Cache-Control") != "no-store" || rec.Header().Get("X-Total-Count") != "1" {
		t.Fatalf("list headers = %v", rec.Header())
	}
}

func TestAdminCredentialRevokeRequiresReasonAndSurfacesConflict(t *testing.T) {
	store := &adminCredentialFakeStore{fakeStore: &fakeStore{}}
	h := adminCredentialHandler("owner", store)
	path := "/api/admin/credentials/" + adminCredentialID + "/revoke"
	if rec := do(h, http.MethodPost, path, `{"reason":""}`); rec.Code != http.StatusBadRequest {
		t.Fatalf("blank reason status = %d, want 400", rec.Code)
	}
	for _, body := range []string{
		`{"reason":"compromise","unexpected":true}`,
		`{"reason":"compromise"}{"reason":"second"}`,
	} {
		if rec := do(h, http.MethodPost, path, body); rec.Code != http.StatusBadRequest {
			t.Fatalf("invalid body status = %d, want 400", rec.Code)
		}
	}
	rec := do(h, http.MethodPost, path, `{"reason":"Signing key compromise"}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("revoke status = %d, body = %s", rec.Code, rec.Body.String())
	}
	if store.revokedID != adminCredentialID || store.revokeReason != "Signing key compromise" {
		t.Fatalf("revoke call = id %q reason %q", store.revokedID, store.revokeReason)
	}
	store.revokeErr = ErrAdminCredentialNotRevocable
	if rec := do(h, http.MethodPost, path, `{"reason":"again"}`); rec.Code != http.StatusConflict {
		t.Fatalf("second revoke status = %d, want 409", rec.Code)
	}
	store.revokeErr = errors.New("database down")
	if rec := do(h, http.MethodPost, path, `{"reason":"retry"}`); rec.Code != http.StatusInternalServerError {
		t.Fatalf("database failure status = %d, want 500", rec.Code)
	}
}
