package admin_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	adminapi "github.com/LinearBits/linear-bits/internal/domains/admin/admin"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type boundaryAuth struct {
	role string
}

func (a boundaryAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{
		ID:        "00000000-0000-0000-0000-000000000001",
		Email:     a.role + "@example.com",
		AdminRole: a.role,
		IsAdmin:   a.role == "owner" || a.role == "admin",
	}, 0, ""
}

func (boundaryAuth) StartImpersonation(context.Context, string) error { return nil }

func boundaryMux(role string) *http.ServeMux {
	mux := http.NewServeMux()
	adminapi.NewHandler(nil, nil, nil, nil, boundaryAuth{role: role}).Register(mux)
	return mux
}

func TestGenericResourceMutationsRequireFullAdmin(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name   string
		role   string
		method string
		path   string
		body   string
	}{
		{"support create profile", "support", http.MethodPost, "/api/admin/resources/profiles", `{}`},
		{"support patch profile", "support", http.MethodPatch, "/api/admin/resources/profiles/00000000-0000-0000-0000-000000000002", `{}`},
		{"support put profile", "support", http.MethodPut, "/api/admin/resources/profiles/00000000-0000-0000-0000-000000000002", `{}`},
		{"support delete profile", "support", http.MethodDelete, "/api/admin/resources/profiles/00000000-0000-0000-0000-000000000002", ""},
		{"support bulk delete profiles", "support", http.MethodPost, "/api/admin/resources/profiles/bulk", `{"op":"delete","ids":["00000000-0000-0000-0000-000000000002"]}`},
		{"support reveal profile field", "support", http.MethodGet, "/api/admin/resources/profiles/00000000-0000-0000-0000-000000000002/reveal/email", ""},
		{"editor delete course", "editor", http.MethodDelete, "/api/admin/resources/courses/course-a", ""},
		{"editor patch course", "editor", http.MethodPatch, "/api/admin/resources/courses/course-a", `{"title":"Changed"}`},
		{"editor suspend user", "editor", http.MethodPost, "/api/admin/users/00000000-0000-0000-0000-000000000002/suspend", `{"reason":"review"}`},
		{"editor reactivate user", "editor", http.MethodPost, "/api/admin/users/00000000-0000-0000-0000-000000000002/reactivate", `{"reason":"review complete"}`},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			rec := httptest.NewRecorder()
			boundaryMux(tc.role).ServeHTTP(rec, req)
			if rec.Code != http.StatusForbidden {
				t.Fatalf("status = %d, want 403; body=%s", rec.Code, rec.Body.String())
			}
		})
	}
}

func TestResourceCatalogPreservesRoleReadsButNeverAdvertisesWrites(t *testing.T) {
	t.Parallel()
	type catalogResource struct {
		Name      string `json:"name"`
		CanCreate bool   `json:"canCreate"`
		CanEdit   bool   `json:"canEdit"`
		CanDelete bool   `json:"canDelete"`
	}
	for _, tc := range []struct {
		role       string
		visible    string
		notVisible []string
	}{
		// The raw profiles table carries billing state, so since migration 335 it
		// is the Database module's alone. Support still lists the feedback table,
		// which the explorer gates on the users permission it holds.
		{role: "support", visible: "product_feedback", notVisible: []string{"profiles", "courses"}},
		{role: "editor", visible: "courses", notVisible: []string{"profiles"}},
	} {
		t.Run(tc.role, func(t *testing.T) {
			rec := httptest.NewRecorder()
			boundaryMux(tc.role).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/resources", nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status = %d, want 200; body=%s", rec.Code, rec.Body.String())
			}
			var payload struct {
				Resources []catalogResource `json:"resources"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
				t.Fatalf("decode catalog: %v", err)
			}
			seen := map[string]catalogResource{}
			for _, resource := range payload.Resources {
				seen[resource.Name] = resource
				if resource.CanCreate || resource.CanEdit || resource.CanDelete {
					t.Errorf("%s catalog advertises a generic mutation: %+v", tc.role, resource)
				}
			}
			if _, ok := seen[tc.visible]; !ok {
				t.Errorf("%s catalog missing readable resource %q", tc.role, tc.visible)
			}
			for _, hidden := range tc.notVisible {
				if _, ok := seen[hidden]; ok {
					t.Errorf("%s catalog leaked unreadable resource %q", tc.role, hidden)
				}
			}
		})
	}
}

func TestResourceCatalogAdvertisesWritesToFullAdmin(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	boundaryMux("owner").ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/resources", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; body=%s", rec.Code, rec.Body.String())
	}
	var payload struct {
		Resources []struct {
			Name      string `json:"name"`
			CanCreate bool   `json:"canCreate"`
			CanEdit   bool   `json:"canEdit"`
			CanDelete bool   `json:"canDelete"`
		} `json:"resources"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode catalog: %v", err)
	}
	for _, resource := range payload.Resources {
		if resource.Name != "courses" {
			continue
		}
		if !resource.CanCreate || !resource.CanEdit || !resource.CanDelete {
			t.Fatalf("admin catalog does not advertise course mutations: %+v", resource)
		}
		return
	}
	t.Fatal("admin catalog missing courses")
}

func TestOperationalHistoryAndClientErrorsRequireFullAdmin(t *testing.T) {
	t.Parallel()
	for _, role := range []string{"support", "editor"} {
		for _, path := range []string{
			"/api/admin/audit",
			"/api/admin/client-errors",
			"/api/admin/client-errors/fingerprint-a",
		} {
			name := role + " " + path
			t.Run(name, func(t *testing.T) {
				t.Parallel()
				rec := httptest.NewRecorder()
				boundaryMux(role).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
				if rec.Code != http.StatusForbidden {
					t.Fatalf("status = %d, want 403; body=%s", rec.Code, rec.Body.String())
				}
			})
		}
	}
}
