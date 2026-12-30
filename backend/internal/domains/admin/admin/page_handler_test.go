package admin

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type pageRoleAuth struct {
	role string
}

func (a pageRoleAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{AdminRole: a.role}, 0, ""
}

func (pageRoleAuth) StartImpersonation(context.Context, string) error { return nil }

func TestEditorCannotDeletePages(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, pageRoleAuth{role: "editor"}).Register(mux)

	recorder := httptest.NewRecorder()
	mux.ServeHTTP(
		recorder,
		httptest.NewRequest(http.MethodDelete, "/api/admin/pages/00000000-0000-0000-0000-000000000001", nil),
	)
	if recorder.Code != http.StatusForbidden {
		t.Fatalf("editor delete status = %d, want %d", recorder.Code, http.StatusForbidden)
	}
}

func TestGenericPagesResourceCannotBypassValidatedMutations(t *testing.T) {
	t.Parallel()
	def := adminResourceByName["pages"]
	if !def.ReadOnly {
		t.Fatal("generic pages resource must remain read-only")
	}
}

func TestPagePublicationRoutesRejectInvalidIDsBeforeDatabaseAccess(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, pageRoleAuth{role: "editor"}).Register(mux)

	for _, action := range []string{"publish", "unpublish"} {
		t.Run(action, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			mux.ServeHTTP(
				recorder,
				httptest.NewRequest(http.MethodPost, "/api/admin/pages/not-a-uuid/"+action, nil),
			)
			if recorder.Code != http.StatusBadRequest {
				t.Fatalf("%s status = %d, want %d", action, recorder.Code, http.StatusBadRequest)
			}
		})
	}
}

func TestPageDetailRejectsInvalidIDBeforeDatabaseAccess(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, pageRoleAuth{role: "editor"}).Register(mux)

	recorder := httptest.NewRecorder()
	mux.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/api/admin/pages/not-a-uuid", nil))
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("detail status = %d, want %d", recorder.Code, http.StatusBadRequest)
	}
}

func TestPageRevisionMutationsRejectMissingOrMalformedRevisionBeforeDatabaseAccess(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(nil, nil, nil, nil, pageRoleAuth{role: "owner"}).Register(mux)
	id := "00000000-0000-0000-0000-000000000001"
	cases := []struct {
		name   string
		method string
		path   string
		body   string
	}{
		{name: "delete missing", method: http.MethodDelete, path: "/api/admin/pages/" + id, body: `{}`},
		{name: "publish missing", method: http.MethodPost, path: "/api/admin/pages/" + id + "/publish", body: `{}`},
		{name: "unpublish malformed", method: http.MethodPost, path: "/api/admin/pages/" + id + "/unpublish", body: `{"expected_updated_at":"not-a-time"}`},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			request := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			mux.ServeHTTP(recorder, request)
			if recorder.Code != http.StatusBadRequest {
				t.Fatalf("status = %d, want %d", recorder.Code, http.StatusBadRequest)
			}
		})
	}
}

func TestWritePageMutationErrorClassifiesFailures(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name string
		err  error
		want int
	}{
		{name: "invalid input", err: pageInputErrorf("invalid page"), want: http.StatusBadRequest},
		{name: "duplicate", err: &pgconn.PgError{Code: "23505"}, want: http.StatusConflict},
		{name: "database failure", err: errors.New("database unavailable"), want: http.StatusInternalServerError},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			writePageMutationError(recorder, tc.err, "update")
			if recorder.Code != tc.want {
				t.Fatalf("status = %d, want %d", recorder.Code, tc.want)
			}
		})
	}
}
