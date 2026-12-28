package people

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type stubAuth struct {
	p             *identitykit.Profile
	code          int
	msg           string
	impersonating bool
}

func (a stubAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	if a.p == nil {
		return nil, a.code, a.msg
	}
	copied := *a.p
	return &copied, 0, ""
}

func (a stubAuth) IsImpersonating(context.Context) bool { return a.impersonating }

type stubLearn struct{ on bool }

func (s stubLearn) LearnPresence(context.Context, string) (LearnPresence, bool, error) {
	return LearnPresence{Enrolled: 2, Completed: 1, Credentials: 1}, s.on, nil
}

type stubJobs struct{}

func (stubJobs) JobsPresence(context.Context, string) (JobsPresence, bool, error) {
	return JobsPresence{
		Resumes: 1, ApplicationCount: 1,
		Applications: []CandidateApplication{{ID: "a", OrganizationName: "Acme", JobTitle: "Engineer", Stage: "new"}},
		Employers:    []EmployerMembership{{OrganizationID: "o", OrganizationName: "Acme", Role: "owner", Status: "active"}},
	}, true, nil
}

func (stubJobs) EmployerMemberships(context.Context, []string) (map[string][]EmployerMembership, bool, error) {
	return map[string][]EmployerMembership{}, true, nil
}

type stubERP struct {
	available bool
	emails    []string
}

func (s *stubERP) Available(context.Context) bool { return s.available }

func (s *stubERP) Workspaces(_ context.Context, email string) ([]ERPWorkspace, error) {
	s.emails = append(s.emails, email)
	return []ERPWorkspace{{TenantID: "t", TenantName: "Noor", Role: "tenant_admin",
		Companies: []ERPCompany{{ID: "c", Name: "Noor Shop"}}, Employees: []ERPRecord{{ID: "e", Name: "Nour"}}}}, nil
}

func (s *stubERP) AccountsForPeople(context.Context, []PersonRef) (map[string][]ERPAccount, error) {
	return map[string][]ERPAccount{}, nil
}

func serve(h *Handler, method, path string) *httptest.ResponseRecorder {
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(method, path, nil))
	return rec
}

type noopStore struct{}

func (noopStore) ListProfiles(context.Context, string, *directoryCursor, int) ([]directoryProfile, bool, error) {
	return nil, false, nil
}
func (noopStore) ProfileByID(context.Context, string) (directoryProfile, bool, error) {
	return directoryProfile{}, false, nil
}
func (noopStore) PersonalTenantID(context.Context, string) string { return "" }
func (noopStore) RecordAudit(context.Context, *identitykit.Profile, *http.Request, string, string, string) {
}

func TestMeReportsEachProductAndKeepsERPToVerifiedSessions(t *testing.T) {
	verified := time.Now()
	member := &identitykit.Profile{ID: "11111111-1111-4111-8111-111111111111", Email: "nour@example.com", EmailVerifiedAt: &verified}

	erp := &stubERP{available: true}
	h := NewHandler(nil, stubAuth{p: member}, WithStore(noopStore{}), WithSources(stubLearn{on: true}, stubJobs{}, erp))
	rec := serve(h, http.MethodGet, "/api/people/me")
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d %s", rec.Code, rec.Body)
	}
	var got Presence
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Learn == nil || got.Learn.Enrolled != 2 || got.Jobs == nil || len(got.Jobs.Applications) != 1 {
		t.Fatalf("presence = %+v", got)
	}
	if !got.ERP.Available || !got.ERP.EmailVerified || len(got.ERP.Workspaces) != 1 || len(erp.emails) != 1 {
		t.Fatalf("erp = %+v (asked for %v)", got.ERP, erp.emails)
	}

	t.Run("an unverified email matches no workspace", func(t *testing.T) {
		unverified := *member
		unverified.EmailVerifiedAt = nil
		erp := &stubERP{available: true}
		h := NewHandler(nil, stubAuth{p: &unverified}, WithStore(noopStore{}), WithSources(stubLearn{on: false}, nil, erp))
		var got Presence
		_ = json.Unmarshal(serve(h, http.MethodGet, "/api/people/me").Body.Bytes(), &got)
		if got.Learn != nil || got.Jobs != nil || !got.ERP.Available || got.ERP.EmailVerified ||
			len(got.ERP.Workspaces) != 0 || len(erp.emails) != 0 {
			t.Fatalf("presence = %+v", got)
		}
	})

	t.Run("an impersonated session sees no ERP workspace", func(t *testing.T) {
		erp := &stubERP{available: true}
		h := NewHandler(nil, stubAuth{p: member, impersonating: true}, WithStore(noopStore{}), WithSources(nil, nil, erp))
		var got Presence
		_ = json.Unmarshal(serve(h, http.MethodGet, "/api/people/me").Body.Bytes(), &got)
		if got.ERP.Available || len(erp.emails) != 0 {
			t.Fatalf("erp = %+v", got.ERP)
		}
	})

	t.Run("signed-out and guest callers are refused", func(t *testing.T) {
		if rec := serve(NewHandler(nil, stubAuth{code: http.StatusUnauthorized, msg: "missing session"}),
			http.MethodGet, "/api/people/me"); rec.Code != http.StatusUnauthorized {
			t.Fatalf("anonymous = %d", rec.Code)
		}
		guest := &identitykit.Profile{ID: "g", IsAnonymous: true}
		if rec := serve(NewHandler(nil, stubAuth{p: guest}), http.MethodGet, "/api/people/me"); rec.Code != http.StatusUnauthorized {
			t.Fatalf("guest = %d", rec.Code)
		}
	})
}

func TestDirectoryNeedsTheUsersGrant(t *testing.T) {
	for _, tc := range []struct {
		name   string
		caller *identitykit.Profile
		status int
		want   string
	}{
		{"member", &identitykit.Profile{ID: "m"}, http.StatusForbidden, "admin required"},
		{"editor", &identitykit.Profile{ID: "e", AdminRole: identitykit.RoleEditor}, http.StatusForbidden, "forbidden"},
		{"admin without the users grant", &identitykit.Profile{ID: "a", AdminRole: identitykit.RoleAdmin}, http.StatusForbidden, "forbidden"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, path := range []string{"/api/admin/people", "/api/admin/people/11111111-1111-4111-8111-111111111111"} {
				rec := serve(NewHandler(nil, stubAuth{p: tc.caller}), http.MethodGet, path)
				var prob struct {
					Status int    `json:"status"`
					Detail string `json:"detail"`
					Error  string `json:"error"`
				}
				if err := json.Unmarshal(rec.Body.Bytes(), &prob); err != nil || rec.Code != tc.status || prob.Status != tc.status || prob.Detail != tc.want || prob.Error != tc.want {
					t.Fatalf("%s = %d %s, want %d %q", path, rec.Code, rec.Body, tc.status, tc.want)
				}
			}
		})
	}

	users := &identitykit.Profile{ID: "u", AdminRole: identitykit.RoleAdmin, AdminModules: map[string]string{identitykit.ModuleUsers: identitykit.GrantView}}
	if rec := serve(NewHandler(nil, stubAuth{p: users}), http.MethodGet, "/api/admin/people/not-a-uuid"); rec.Code != http.StatusBadRequest {
		t.Fatalf("a malformed id = %d, want 400", rec.Code)
	}
	if rec := serve(NewHandler(nil, stubAuth{p: users}), http.MethodGet, "/api/admin/people?cursor=bad!"); rec.Code != http.StatusBadRequest {
		t.Fatalf("a malformed cursor = %d, want 400", rec.Code)
	}
	if canViewERPWorkspaces(users) {
		t.Fatal("the Users grant alone must not reveal ERP workspaces")
	}
	if !canViewERPWorkspaces(&identitykit.Profile{AdminRole: identitykit.RoleOwner}) {
		t.Fatal("the owner reads ERP workspaces")
	}
}

func TestDirectoryCursorRoundTrips(t *testing.T) {
	at := time.Date(2026, 11, 30, 10, 0, 0, 123456789, time.UTC)
	cursor := encodeCursor(directoryCursor{createdAt: at, id: "11111111-1111-4111-8111-111111111111"})
	got, err := decodeCursor(cursor)
	if err != nil || got == nil || !got.createdAt.Equal(at) || got.id != "11111111-1111-4111-8111-111111111111" {
		t.Fatalf("decoded %+v, %v", got, err)
	}
	for _, bad := range []string{"!!", "bm8tc2VwYXJhdG9y", encodeCursor(directoryCursor{createdAt: at, id: "x"})} {
		if _, err := decodeCursor(bad); err == nil {
			t.Fatalf("cursor %q decoded", bad)
		}
	}
	if got := escapeLike(`50%_off\`); got != `50\%\_off\\` {
		t.Fatalf("escapeLike = %q", got)
	}
}
