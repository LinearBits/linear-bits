package erpbridge

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"maps"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/featureflags"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
	erp "github.com/LinearBits/linear-bits/shared/erpcontract"
)

type stubGate map[featureflags.Key]bool

func (g stubGate) FeatureEnabled(_ context.Context, key featureflags.Key) bool {
	if v, ok := g[key]; ok {
		return v
	}
	return false
}

type stubSessions struct {
	profile       *identitykit.Profile
	status        int
	msg           string
	impersonating bool
}

func (s stubSessions) ProfileFromRequest(_ context.Context, _ *http.Request) (*identitykit.Profile, int, string) {
	return s.profile, s.status, s.msg
}

func (s stubSessions) IsImpersonating(_ context.Context) bool {
	return s.impersonating
}

type stubRuntime struct {
	checkedSignIn    erp.SignIn
	checkedUser      string
	checkedIP        string
	checkedUsers     map[string]string
	signInErr        error
	signInErrFor     map[string]error
	profileCerts     []erp.EmployeeCertificationRecord
	importIP         string
	handler          http.Handler
	workspaces       []erp.WorkspaceSummary
	tenants          []erp.TenantOverview
	tenantsErr       error
	provisioned      *erp.ProvisionWorkspaceResult
	provisionErr     error
	healthErr        error
	invitations      []erp.WorkspaceInvitation
	accepted         *erp.AcceptInvitationResult
	acceptErr        error
	acceptReq        erp.AcceptInvitationRequest
	tokenInvitation  *erp.TokenInvitation
	tokenErr         error
	tokenEmail       string
	tokenAcceptReq   erp.AcceptInvitationByTokenRequest
	workspaceEmail   string
	workspaceProfile string
	presence         []erp.PersonWorkspace
	certTenant       string
	certEmployee     string
	certCompanies    []string
	detached         []string
	detachErr        error
	mu               sync.Mutex
	synced           []erp.LearnCourseProgress
	syncErr          func(erp.LearnCourseProgress) error
	linkedProfiles   []string
	openAssignments  []erp.LearnAssignment
	importReq        erp.ImportLearnCoursesRequest
	importErr        error
	posted           []erp.PlatformRevenueEvent
	postErr          func(erp.PlatformRevenueEvent) error
	revenueReadyErr  error
}

func (s *stubRuntime) Handler() http.Handler {
	if s.handler != nil {
		return s.handler
	}
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"erp":"ok"}`))
	})
}

func (s *stubRuntime) CheckHealth(context.Context) error { return s.healthErr }
func (s *stubRuntime) Modules() []erp.DomainModuleInfo {
	return []erp.DomainModuleInfo{{ID: "sales", Title: "Sales", Core: true}}
}
func (s *stubRuntime) Status(context.Context) erp.RuntimeStatus {
	return erp.RuntimeStatus{
		Mounted:         true,
		DatabaseMode:    "shared",
		MigrationsTable: erp.MigrationsLedger,
		Healthy:         s.healthErr == nil,
		ModuleCount:     1,
		CoreModuleCount: 1,
		Modules:         s.Modules(),
	}
}
func (s *stubRuntime) Close(context.Context) error { return nil }
func (s *stubRuntime) ListWorkspacesForEmail(_ context.Context, email string) ([]erp.WorkspaceSummary, error) {
	s.workspaceEmail = email
	return s.workspaces, nil
}
func (s *stubRuntime) ListWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]erp.WorkspaceSummary, error) {
	s.workspaceProfile = profileID
	return s.ListWorkspacesForEmail(ctx, verifiedEmail)
}
func (s *stubRuntime) CanCreateWorkspaceForProfile(context.Context, string, string) (bool, error) {
	return true, nil
}
func (s *stubRuntime) WorkspaceCreationQuotaForProfile(context.Context, string, string) (erp.WorkspaceCreationQuota, error) {
	return erp.WorkspaceCreationQuota{Owned: 0, Limit: 5, CanCreate: true, BaseDomain: "localhost"}, nil
}
func (s *stubRuntime) ResolveWorkspaceHost(_ context.Context, host string) (*erp.WorkspaceHostInfo, error) {
	return &erp.WorkspaceHostInfo{Matched: false, BaseDomain: "localhost"}, nil
}
func (s *stubRuntime) ListAllTenants(context.Context, int) ([]erp.TenantOverview, error) {
	if s.tenantsErr != nil {
		return nil, s.tenantsErr
	}
	return s.tenants, nil
}
func (s *stubRuntime) ProvisionWorkspaceForPadUser(context.Context, erp.ProvisionWorkspaceRequest) (*erp.ProvisionWorkspaceResult, error) {
	return s.provisioned, s.provisionErr
}
func (s *stubRuntime) ListInvitationsForEmail(context.Context, string) ([]erp.WorkspaceInvitation, error) {
	return s.invitations, nil
}
func (s *stubRuntime) AcceptInvitationForEmail(_ context.Context, req erp.AcceptInvitationRequest) (*erp.AcceptInvitationResult, error) {
	s.acceptReq = req
	return s.accepted, s.acceptErr
}
func (s *stubRuntime) InvitationForToken(_ context.Context, _ string, email string) (*erp.TokenInvitation, error) {
	s.tokenEmail = email
	return s.tokenInvitation, s.tokenErr
}
func (s *stubRuntime) AcceptInvitationByTokenForEmail(_ context.Context, req erp.AcceptInvitationByTokenRequest) (*erp.AcceptInvitationResult, error) {
	s.tokenAcceptReq = req
	return s.accepted, s.acceptErr
}
func (s *stubRuntime) InvalidateSessionForEmail(string)                       {}
func (s *stubRuntime) SyncPadProfile(context.Context, string, string, string) {}
func (s *stubRuntime) WorkspacesLeftWithoutAdmin(context.Context, string, string) ([]string, error) {
	return nil, nil
}

func (s *stubRuntime) DetachPadProfile(_ context.Context, profileID, email string) error {
	s.detached = append(s.detached, profileID+"|"+email)
	return s.detachErr
}
func (s *stubRuntime) SyncLearnCourseProgress(_ context.Context, p erp.LearnCourseProgress) (erp.LearnSyncResult, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.synced = append(s.synced, p)
	if s.syncErr != nil {
		return erp.LearnSyncResult{}, s.syncErr(p)
	}
	return erp.LearnSyncResult{Matched: 1}, nil
}
func (s *stubRuntime) syncedCourses() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]string, 0, len(s.synced))
	for _, p := range s.synced {
		out = append(out, p.CourseID)
	}
	return out
}
func (s *stubRuntime) LearnLinkedProfileIDs(context.Context) ([]string, error) {
	return s.linkedProfiles, nil
}
func (s *stubRuntime) OpenLearnAssignments(_ context.Context, after erp.LearnAssignment, limit int) ([]erp.LearnAssignment, error) {
	out := []erp.LearnAssignment{}
	for _, a := range s.openAssignments {
		if a.ProfileID > after.ProfileID || (a.ProfileID == after.ProfileID && a.CourseID > after.CourseID) {
			out = append(out, a)
		}
		if len(out) == limit {
			break
		}
	}
	return out, nil
}
func (s *stubRuntime) ImportLearnCourses(ctx context.Context, req erp.ImportLearnCoursesRequest) (*erp.ImportLearnCoursesResult, error) {
	s.importReq, s.importIP = req, erp.ClientIPFrom(ctx)
	if s.importErr != nil {
		return nil, s.importErr
	}
	out := &erp.ImportLearnCoursesResult{}
	for _, c := range req.Courses {
		out.Courses = append(out.Courses, erp.ImportedLearnCourse{LearnCourseID: c.ID, CourseCode: erp.LearnCourseCode(c.ID), Name: c.Title, Created: true})
	}
	return out, nil
}
func (s *stubRuntime) PostPlatformRevenue(_ context.Context, ev erp.PlatformRevenueEvent) (*erp.PlatformRevenuePosting, error) {
	s.posted = append(s.posted, ev)
	if s.postErr != nil {
		if err := s.postErr(ev); err != nil {
			return nil, err
		}
	}
	return &erp.PlatformRevenuePosting{InvoiceID: "inv-" + ev.StripeObjectID, InvoiceNumber: "INV-" + ev.Kind}, nil
}
func (s *stubRuntime) PlatformRevenueReady(context.Context, string, string) error {
	return s.revenueReadyErr
}

func (s *stubRuntime) WorkspacePresenceForEmail(context.Context, string) ([]erp.PersonWorkspace, error) {
	return s.presence, nil
}

func (s *stubRuntime) CheckSignIn(ctx context.Context, tenantID, erpUserID string) error {
	s.checkedSignIn, s.checkedUser, s.checkedIP = erp.SignInFrom(ctx), erpUserID, erp.ClientIPFrom(ctx)
	if s.checkedUsers == nil {
		s.checkedUsers = map[string]string{}
	}
	s.checkedUsers[tenantID] = erpUserID
	if err, ok := s.signInErrFor[tenantID]; ok {
		return err
	}
	return s.signInErr
}

func (s *stubRuntime) AccountsForPeople(context.Context, []erp.PersonRef) (map[string][]erp.PersonAccount, error) {
	return nil, nil
}

func (s *stubRuntime) AdministeredCompanies(context.Context, string) ([]erp.AdministeredCompany, error) {
	return nil, nil
}

func (s *stubRuntime) UpsertJobsPosting(context.Context, erp.JobsPostingMirror) (string, error) {
	return "", nil
}

func (s *stubRuntime) UpsertJobsApplication(context.Context, erp.JobsApplicationMirror) (*erp.JobsApplicationMirrorResult, error) {
	return nil, nil
}

func (s *stubRuntime) HiredJobsApplications(context.Context, string, []string) ([]string, error) {
	return nil, nil
}

func (s *stubRuntime) JobsApplicationForEvent(context.Context, string, string) (string, bool, error) {
	return "", false, nil
}

func (s *stubRuntime) SearchWorkspaceEntities(ctx context.Context, _, _, _, _ string, _ int) ([]erp.ERPSearchHit, error) {
	s.checkedSignIn = erp.SignInFrom(ctx)
	return nil, nil
}

func (s *stubRuntime) SyncEmployeeCertification(context.Context, erp.EmployeeCertificationSync) (int, error) {
	return 0, nil
}

func (s *stubRuntime) ListEmployeeCertificationsForProfile(context.Context, string) ([]erp.EmployeeCertificationRecord, error) {
	return s.profileCerts, nil
}

func (s *stubRuntime) ListWorkspaceEmployeeCertifications(_ context.Context, tenantID, employeeID string, companyIDs []string) ([]erp.EmployeeCertificationRecord, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.certTenant, s.certEmployee, s.certCompanies = tenantID, employeeID, companyIDs
	return nil, nil
}

func verifiedMember(owner bool) *identitykit.Profile {
	now := time.Now().UTC()
	p := &identitykit.Profile{
		ID:              "11111111-1111-1111-1111-111111111111",
		DisplayName:     "Ada",
		Email:           "ada@example.com",
		EmailVerifiedAt: &now,
	}
	if owner {
		p.AdminRole = identitykit.RoleOwner
	}
	return p
}

func TestOuterMountGatesOnERPFeatureFlag(t *testing.T) {
	rt := &stubRuntime{}
	h := NewHandlerWithRepo(rt, nil, stubSessions{}, WithFeatureGate(stubGate{featureflags.Erp: false}))
	outer := http.NewServeMux()
	h.MountERPHTTP(outer)

	rec := httptest.NewRecorder()
	outer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/public/ping", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 when erp flag off, got %d", rec.Code)
	}
	if rec.Header().Get("Retry-After") != "60" {
		t.Fatalf("expected Retry-After: 60, got %q", rec.Header().Get("Retry-After"))
	}

	h.flags = stubGate{featureflags.Erp: true}
	rec = httptest.NewRecorder()
	outer.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/public/ping", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 when erp flag on, got %d", rec.Code)
	}
}

func TestBridgeSecurityGuards(t *testing.T) {
	rt := &stubRuntime{
		workspaces: []erp.WorkspaceSummary{{TenantID: "22222222-2222-2222-2222-222222222222", TenantName: "Acme"}},
	}

	t.Run("guest refused", func(t *testing.T) {
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: &identitykit.Profile{IsAnonymous: true}}, WithFeatureGate(stubGate{featureflags.Erp: true}))
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/workspaces", nil))
		if rec.Code != http.StatusUnauthorized {
			t.Fatalf("guest status = %d, want 401", rec.Code)
		}
	})

	t.Run("unverified member refused", func(t *testing.T) {
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: &identitykit.Profile{Email: "u@example.com"}}, WithFeatureGate(stubGate{featureflags.Erp: true}))
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/workspaces", nil))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("unverified status = %d, want 403", rec.Code)
		}
	})

	t.Run("impersonating refused", func(t *testing.T) {
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true), impersonating: true}, WithFeatureGate(stubGate{featureflags.Erp: true}))
		mux := http.NewServeMux()
		h.Register(mux)
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/workspaces", nil))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("impersonating status = %d, want 403", rec.Code)
		}
	})

	t.Run("non-owner refused admin overview and self-serve when flag off", func(t *testing.T) {
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(false)}, WithFeatureGate(stubGate{featureflags.Erp: true, featureflags.ErpSelfServeWorkspaces: false}))
		mux := http.NewServeMux()
		h.Register(mux)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/erp/workspaces", bytes.NewBufferString(`{"storeName":"Shop","host":"shop"}`)))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("self-serve off status = %d, want 403", rec.Code)
		}

		rec = httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/admin/overview", nil))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("non-owner admin overview = %d, want 403", rec.Code)
		}
	})

	t.Run("verified member lists workspaces without handoff", func(t *testing.T) {
		h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(false)}, WithFeatureGate(stubGate{featureflags.Erp: true, featureflags.ErpSelfServeWorkspaces: true}))
		mux := http.NewServeMux()
		h.Register(mux)

		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/workspaces", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("workspaces status = %d, body=%s", rec.Code, rec.Body.String())
		}
		var payload map[string]any
		if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
			t.Fatal(err)
		}
		if payload["canCreateWorkspace"] != true {
			t.Fatalf("expected canCreateWorkspace=true, got %v", payload["canCreateWorkspace"])
		}
		if _, hasURL := payload["erpFrontendUrl"]; hasURL {
			t.Fatalf("unexpected legacy erpFrontendUrl in payload: %v", payload)
		}
	})
}

func TestERPReadinessDelegation(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	var nilHandler *Handler
	if err := nilHandler.CheckHealth(ctx); err == nil {
		t.Fatal("nil handler CheckHealth = nil, want non-nil error")
	}

	healthBoom := errors.New("erp pool down")
	h := NewHandlerWithRepo(&stubRuntime{healthErr: healthBoom}, nil, stubSessions{})
	if err := h.CheckHealth(ctx); !errors.Is(err, healthBoom) {
		t.Fatalf("CheckHealth = %v, want %v", err, healthBoom)
	}
}

func TestPadSessionResolverMapsTheLinearBitsSession(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
	if NewPadSessionResolver(nil) != nil {
		t.Fatal("a resolver without sessions must be nil so ERP signs nobody in")
	}

	resolve := NewPadSessionResolver(stubSessions{status: http.StatusUnauthorized, msg: "no session"})
	if id, status, _ := resolve(req.Context(), req); id != nil || status != http.StatusUnauthorized {
		t.Fatalf("no session = %+v %d", id, status)
	}

	resolve = NewPadSessionResolver(stubSessions{profile: verifiedMember(true), impersonating: true})
	id, _, _ := resolve(req.Context(), req)
	if id == nil || !id.IsPlatformOwner || !id.EmailVerified || !id.IsImpersonating || id.Email == "" {
		t.Fatalf("owner identity = %+v", id)
	}
	if denied := id.AccessError(); denied == nil || denied.Status != http.StatusForbidden {
		t.Fatalf("impersonating owner AccessError = %+v, want 403", denied)
	}

	resolve = NewPadSessionResolver(stubSessions{profile: verifiedMember(false)})
	if id, _, _ := resolve(req.Context(), req); id == nil || id.IsPlatformOwner || id.CanViewERPPlatform || id.AccessError() != nil {
		t.Fatalf("member identity = %+v", id)
	}

	delegated := verifiedMember(false)
	delegated.AdminRole = identitykit.RoleAdmin
	delegated.AdminModules = map[string]string{identitykit.ModuleERPPlatform: identitykit.GrantView}
	resolve = NewPadSessionResolver(stubSessions{profile: delegated})
	if id, _, _ := resolve(req.Context(), req); id == nil || id.IsPlatformOwner || !id.CanViewERPPlatform || id.CanManageERPPlatform || !id.HasPlatformAccess() || id.HasPlatformManageAccess() {
		t.Fatalf("delegated viewer identity = %+v", id)
	}

	// Delegated viewer opens /api/erp/admin/overview (canManage=false), while regular member gets 403.
	h := NewHandlerWithRepo(&stubRuntime{}, nil, stubSessions{profile: delegated}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/admin/overview", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("delegated erp-platform viewer overview = %d (%s), want 200", rec.Code, rec.Body.String())
	}
	var ov map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &ov); err != nil || ov["canManage"] != false || ov["isPlatformOwner"] != false {
		t.Fatalf("delegated overview payload = %+v, err=%v", ov, err)
	}
}

func TestCertificationsRefusesImpersonation(t *testing.T) {
	h := NewHandlerWithRepo(&stubRuntime{}, nil, stubSessions{profile: verifiedMember(true), impersonating: true}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)

	for _, path := range []string{
		"/api/erp/certifications",
		"/api/erp/certifications?tenant_id=11111111-1111-1111-1111-111111111111",
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, path, nil))
		if rec.Code != http.StatusForbidden {
			t.Fatalf("GET %s while impersonating: status=%d (%s), want 403", path, rec.Code, rec.Body.String())
		}
	}
}

// A company administrator lists the certifications of the companies they
// administer, not the workspace's other companies; a workspace administrator
// lists every company's.
func TestCertificationsScopeToAdministeredCompanies(t *testing.T) {
	const tenantID = "11111111-1111-1111-1111-111111111111"
	workspace := func(role string, companies ...erp.CompanySummary) []erp.PersonWorkspace {
		return []erp.PersonWorkspace{{WorkspaceSummary: erp.WorkspaceSummary{TenantID: tenantID, Role: role, Companies: companies}}}
	}
	cases := []struct {
		name      string
		presence  []erp.PersonWorkspace
		companies []string
	}{
		{
			"company admin of A, cashier in B",
			workspace("company_admin", erp.CompanySummary{ID: "co-a", Role: "company_admin"}, erp.CompanySummary{ID: "co-b", Role: "cashier"}),
			[]string{"co-a"},
		},
		{
			"tenant admin",
			workspace("tenant_admin", erp.CompanySummary{ID: "co-a", Role: "tenant_admin"}, erp.CompanySummary{ID: "co-b", Role: "tenant_admin"}),
			nil,
		},
		{
			"multiple administered companies",
			workspace("member", erp.CompanySummary{ID: "co-a", Role: "company_admin"}, erp.CompanySummary{ID: "co-b", Role: "admin"}, erp.CompanySummary{ID: "co-c", Role: "cashier"}),
			[]string{"co-a", "co-b"},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rt := &stubRuntime{presence: tc.presence}
			h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(false)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/certifications?tenant_id="+tenantID, nil))
			if rec.Code != http.StatusOK {
				t.Fatalf("status=%d (%s), want 200", rec.Code, rec.Body.String())
			}
			if rt.certTenant != tenantID || !slices.Equal(rt.certCompanies, tc.companies) || (tc.companies == nil) != (rt.certCompanies == nil) {
				t.Fatalf("listed tenant=%q companies=%#v, want %#v", rt.certTenant, rt.certCompanies, tc.companies)
			}
		})
	}
}

func TestCertificationsRestrictMembersToLinkedEmployees(t *testing.T) {
	const tenantID = "11111111-1111-1111-1111-111111111111"
	for _, tc := range []struct {
		name                            string
		linked, requested, wantEmployee string
		status                          int
	}{
		{"default employee", "self", "", "self", http.StatusOK},
		{"own employee", "self", "self", "self", http.StatusOK},
		{"other employee", "self", "other", "", http.StatusForbidden},
		{"empty ID cannot remove the employee filter", " ", "", "", http.StatusForbidden},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rt := &stubRuntime{presence: []erp.PersonWorkspace{{
				WorkspaceSummary: erp.WorkspaceSummary{
					TenantID: tenantID, Role: "company_admin",
					Companies: []erp.CompanySummary{{ID: " ", Role: "company_admin"}, {ID: "co-a", Role: "cashier"}},
				},
				Employees: []erp.MemberRecord{{ID: tc.linked}},
			}}}
			h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(false)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
			mux := http.NewServeMux()
			h.Register(mux)
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/certifications?tenant_id="+tenantID+"&employee_id="+tc.requested, nil))
			if rec.Code != tc.status || rt.certEmployee != tc.wantEmployee || len(rt.certCompanies) != 0 || (tc.status != http.StatusOK && rt.certTenant != "") {
				t.Fatalf("status=%d, tenant=%q, employee=%q, companies=%v", rec.Code, rt.certTenant, rt.certEmployee, rt.certCompanies)
			}
		})
	}
}

type signedInSessions struct {
	stubSessions
	signedInAt time.Time
	method     string
}

func (s signedInSessions) SessionSignedInAt(context.Context) (time.Time, bool) {
	return s.signedInAt, !s.signedInAt.IsZero()
}

func (s signedInSessions) SessionSignInMethod(context.Context) string { return s.method }

// The host's own routes into a workspace tell the runtime how the member signed
// in, so the workspace's sign-in rules hold there too.
func TestHostRoutesCarryTheSignInIntoTheWorkspace(t *testing.T) {
	const tenantID = "22222222-2222-2222-2222-222222222222"
	at := time.Date(2026, 12, 15, 9, 30, 0, 0, time.UTC)
	want := erp.SignIn{Method: erp.SignInPassword, At: at}
	rt := &stubRuntime{presence: []erp.PersonWorkspace{{WorkspaceSummary: erp.WorkspaceSummary{TenantID: tenantID, Role: "owner", ERPUserID: "user-1"}}}}
	h := NewHandlerWithRepo(rt, nil, signedInSessions{stubSessions: stubSessions{profile: verifiedMember(false)}, signedInAt: at, method: erp.SignInPassword}, WithFeatureGate(stubGate{featureflags.Erp: true}))

	if _, err := h.SearchWorkspaceEntities(context.Background(), "p", "ada@example.com", tenantID, "acme", 5); err != nil || rt.checkedSignIn != want {
		t.Fatalf("search carried %+v (%v), want %+v", rt.checkedSignIn, err, want)
	}

	mux := http.NewServeMux()
	h.Register(mux)
	list := func() *httptest.ResponseRecorder {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/erp/certifications?tenant_id="+tenantID, nil)
		req.RemoteAddr = "203.0.113.7:4321"
		mux.ServeHTTP(rec, req)
		return rec
	}
	rt.checkedSignIn = erp.SignIn{}
	if rec := list(); rec.Code != http.StatusOK || rt.checkedSignIn != want || rt.checkedUser != "user-1" || rt.checkedIP != "203.0.113.7" {
		t.Fatalf("certifications: %d, checked %+v for %q from %q", rec.Code, rt.checkedSignIn, rt.checkedUser, rt.checkedIP)
	}
	rt.certTenant, rt.signInErr = "", &erp.ClientError{Status: http.StatusForbidden, Message: "sign in with Google"}
	if rec := list(); rec.Code != http.StatusForbidden || !strings.Contains(rec.Body.String(), "sign in with Google") || rt.certTenant != "" {
		t.Fatalf("a refused sign-in was answered %d %s", rec.Code, rec.Body.String())
	}
}

// A member's own list across workspaces leaves out the workspaces that refuse
// this request, so a workspace that opens only from its own networks is not
// read from outside them.
func TestOwnCertificationsLeaveOutWorkspacesThatRefuseTheCaller(t *testing.T) {
	const openTenant, shutTenant, leftTenant = "22222222-2222-2222-2222-222222222222", "33333333-3333-3333-3333-333333333333", "44444444-4444-4444-4444-444444444444"
	at := time.Date(2026, 12, 15, 9, 30, 0, 0, time.UTC)
	rt := &stubRuntime{
		workspaces: []erp.WorkspaceSummary{{TenantID: openTenant, ERPUserID: "user-open"}, {TenantID: shutTenant, ERPUserID: "user-shut"}},
		profileCerts: []erp.EmployeeCertificationRecord{
			{ID: "cert-open-1", TenantID: openTenant}, {ID: "cert-shut", TenantID: shutTenant},
			{ID: "cert-open-2", TenantID: openTenant}, {ID: "cert-left", TenantID: leftTenant},
		},
		signInErrFor: map[string]error{shutTenant: &erp.ClientError{Status: http.StatusForbidden, Message: "This workspace opens only from the networks its owner allows."}},
	}
	sessions := signedInSessions{stubSessions: stubSessions{profile: verifiedMember(false)}, signedInAt: at, method: erp.SignInGoogle}
	mux := http.NewServeMux()
	NewHandlerWithRepo(rt, nil, sessions, WithFeatureGate(stubGate{featureflags.Erp: true})).Register(mux)
	list := func() (int, []string) {
		rec := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/api/erp/certifications", nil)
		req.RemoteAddr = "198.51.100.9:4321"
		mux.ServeHTTP(rec, req)
		var out struct {
			Certifications []erp.EmployeeCertificationRecord `json:"certifications"`
		}
		_ = json.Unmarshal(rec.Body.Bytes(), &out)
		ids := []string{}
		for _, c := range out.Certifications {
			ids = append(ids, c.ID)
		}
		return rec.Code, ids
	}

	code, ids := list()
	if code != http.StatusOK || strings.Join(ids, ",") != "cert-open-1,cert-open-2,cert-left" {
		t.Fatalf("listed %d %v, want the open workspaces' records only", code, ids)
	}
	if rt.checkedIP != "198.51.100.9" || rt.checkedSignIn != (erp.SignIn{Method: erp.SignInGoogle, At: at}) {
		t.Fatalf("checked %+v from %q", rt.checkedSignIn, rt.checkedIP)
	}
	// Each workspace is asked as the member's account there, and as nobody
	// where they have none.
	if want := map[string]string{openTenant: "user-open", shutTenant: "user-shut", leftTenant: ""}; !maps.Equal(rt.checkedUsers, want) {
		t.Fatalf("asked as %v, want %v", rt.checkedUsers, want)
	}

	rt.signInErrFor[openTenant] = errors.New("settings unavailable")
	if code, ids := list(); code != http.StatusInternalServerError || len(ids) != 0 {
		t.Fatalf("a workspace whose rules cannot be read answered %d %v, want 500 and nothing", code, ids)
	}
}

func TestPadSessionResolverCarriesTheSignInTime(t *testing.T) {
	req := httptest.NewRequest(http.MethodGet, "/api/v1/auth/me", nil)
	at := time.Date(2026, 12, 15, 9, 30, 0, 0, time.UTC)
	resolve := NewPadSessionResolver(signedInSessions{stubSessions: stubSessions{profile: verifiedMember(true)}, signedInAt: at, method: erp.SignInGoogle})
	if id, _, _ := resolve(req.Context(), req); id == nil || !id.SignedInAt.Equal(at) || id.SignInMethod != erp.SignInGoogle {
		t.Fatalf("identity = %+v, want SignedInAt %v by Google", id, at)
	}
	legacy := stubSessions{profile: verifiedMember(true)}
	for _, sessions := range []SessionResolver{legacy, signedInSessions{stubSessions: legacy}} {
		resolve = NewPadSessionResolver(sessions)
		if id, _, _ := resolve(req.Context(), req); id == nil || !id.SignedInAt.IsZero() || id.SignInMethod != "" {
			t.Fatalf("%T must leave an unknown sign-in unset", sessions)
		}
	}
}

type entitySignInStub struct {
	stubRuntime
	listWorkspacesSignIn erp.SignIn
	seenSignIns          []erp.SignIn
}

func (s *entitySignInStub) ListWorkspacesForProfile(ctx context.Context, profileID, verifiedEmail string) ([]erp.WorkspaceSummary, error) {
	s.listWorkspacesSignIn = erp.SignInFrom(ctx)
	return s.stubRuntime.ListWorkspacesForProfile(ctx, profileID, verifiedEmail)
}

func (s *entitySignInStub) ListWorkspaceEntities(ctx context.Context, _, _, _, _ string) ([]erp.ERPEntityDescriptor, error) {
	s.seenSignIns = append(s.seenSignIns, erp.SignInFrom(ctx))
	return nil, nil
}
func (s *entitySignInStub) DescribeWorkspaceEntity(ctx context.Context, _, _, _, _, _ string) (*erp.ERPEntitySchema, error) {
	s.seenSignIns = append(s.seenSignIns, erp.SignInFrom(ctx))
	return &erp.ERPEntitySchema{}, nil
}
func (s *entitySignInStub) ListWorkspaceRecords(ctx context.Context, _, _ string, _ erp.ERPEntityListParams) (*erp.ERPEntityListResult, error) {
	s.seenSignIns = append(s.seenSignIns, erp.SignInFrom(ctx))
	return &erp.ERPEntityListResult{}, nil
}
func (s *entitySignInStub) GetWorkspaceRecord(ctx context.Context, _, _, _, _, _, _ string) (*erp.ERPEntityRecordResult, error) {
	s.seenSignIns = append(s.seenSignIns, erp.SignInFrom(ctx))
	return &erp.ERPEntityRecordResult{}, nil
}
func (s *entitySignInStub) CreateWorkspaceRecord(ctx context.Context, _, _ string, _ erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error) {
	s.seenSignIns = append(s.seenSignIns, erp.SignInFrom(ctx))
	return &erp.ERPEntityRecordResult{}, nil
}
func (s *entitySignInStub) UpdateWorkspaceRecord(ctx context.Context, _, _ string, _ erp.ERPEntityWriteParams) (*erp.ERPEntityRecordResult, error) {
	s.seenSignIns = append(s.seenSignIns, erp.SignInFrom(ctx))
	return &erp.ERPEntityRecordResult{}, nil
}

func TestEntityPortAndMemberWorkspacesPropagateSignIn(t *testing.T) {
	at := time.Date(2026, 12, 26, 8, 15, 0, 0, time.UTC)
	want := erp.SignIn{Method: erp.SignInGoogle, At: at}
	rt := &entitySignInStub{}
	sessions := signedInSessions{stubSessions: stubSessions{profile: verifiedMember(true)}, signedInAt: at, method: erp.SignInGoogle}
	h := NewHandlerWithRepo(rt, nil, sessions, WithFeatureGate(stubGate{featureflags.Erp: true}))
	ctx := context.Background()

	if _, err := h.MemberWorkspaces(ctx, "p-1", "a@example.com"); err != nil {
		t.Fatal(err)
	}
	if rt.listWorkspacesSignIn != want {
		t.Fatalf("MemberWorkspaces sign-in = %+v, want %+v", rt.listWorkspacesSignIn, want)
	}
	if _, err := h.ListWorkspaceEntities(ctx, "p-1", "a@example.com", "t-1", "c-1"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.DescribeWorkspaceEntity(ctx, "p-1", "a@example.com", "t-1", "c-1", "Invoice"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.ListWorkspaceRecords(ctx, "p-1", "a@example.com", erp.ERPEntityListParams{}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.GetWorkspaceRecord(ctx, "p-1", "a@example.com", "t-1", "c-1", "Invoice", "1"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.CreateWorkspaceRecord(ctx, "p-1", "a@example.com", erp.ERPEntityWriteParams{}); err != nil {
		t.Fatal(err)
	}
	if _, err := h.UpdateWorkspaceRecord(ctx, "p-1", "a@example.com", erp.ERPEntityWriteParams{}); err != nil {
		t.Fatal(err)
	}
	if len(rt.seenSignIns) != 6 {
		t.Fatalf("seenSignIns count = %d, want 6", len(rt.seenSignIns))
	}
	for i, got := range rt.seenSignIns {
		if got != want {
			t.Fatalf("entity op %d sign-in = %+v, want %+v", i, got, want)
		}
	}
}

func TestAdminOverviewReportsTenantListFailure(t *testing.T) {
	rt := &stubRuntime{tenantsErr: errors.New("tenant query timeout")}
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/admin/overview", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var out erpAdminOverviewResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if out.TenantsAvailable || out.TenantsError == "" {
		t.Fatalf("expected tenantsAvailable=false with tenantsError, got %+v", out)
	}

	rt.tenantsErr = nil
	rt.tenants = []erp.TenantOverview{{TenantType: "organization"}}
	recOK := httptest.NewRecorder()
	mux.ServeHTTP(recOK, httptest.NewRequest(http.MethodGet, "/api/erp/admin/overview", nil))
	var okOut erpAdminOverviewResponse
	if err := json.Unmarshal(recOK.Body.Bytes(), &okOut); err != nil {
		t.Fatal(err)
	}
	if !okOut.TenantsAvailable || okOut.TenantsError != "" || okOut.TenantSummary.Organization != 1 {
		t.Fatalf("unexpected healthy overview: %+v", okOut)
	}
}

type platformWorkspaceStubRuntime struct {
	stubRuntime
	platformWS     *erp.WorkspaceSummary
	quota          erp.WorkspaceCreationQuota
	lastIdentity   *erp.PadIdentity
	lastProvision  erp.ProvisionWorkspaceRequest
}

func (s *platformWorkspaceStubRuntime) EnsurePlatformWorkspace(_ context.Context, id *erp.PadIdentity) (*erp.WorkspaceSummary, error) {
	s.lastIdentity = id
	return s.platformWS, nil
}

func (s *platformWorkspaceStubRuntime) WorkspaceCreationQuotaForIdentity(_ context.Context, id *erp.PadIdentity) (erp.WorkspaceCreationQuota, error) {
	s.lastIdentity = id
	return s.quota, nil
}

func (s *platformWorkspaceStubRuntime) ProvisionWorkspaceForPadUser(_ context.Context, req erp.ProvisionWorkspaceRequest) (*erp.ProvisionWorkspaceResult, error) {
	s.lastProvision = req
	return s.provisioned, s.provisionErr
}

func TestListWorkspacesPrependsPlatformWorkspaceAndUnlimitedOwnerQuota(t *testing.T) {
	rt := &platformWorkspaceStubRuntime{
		stubRuntime: stubRuntime{
			workspaces: []erp.WorkspaceSummary{{TenantID: "t-shop", TenantName: "My Shop", Role: "tenant_admin"}},
		},
		platformWS: &erp.WorkspaceSummary{
			TenantID:   "00000000-0000-4000-8000-000000000001",
			TenantName: "LinearBits Platform",
			TenantType: "system",
			Role:       "tenant_admin",
		},
		quota: erp.WorkspaceCreationQuota{Owned: 7, Limit: 0, CanCreate: true, Unlimited: true, BaseDomain: "localhost"},
	}
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)

	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/erp/workspaces", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	var out workspaceDirectoryDTO
	if err := json.Unmarshal(rec.Body.Bytes(), &out); err != nil {
		t.Fatal(err)
	}
	if len(out.Workspaces) != 2 || out.Workspaces[0].TenantID != "00000000-0000-4000-8000-000000000001" {
		t.Fatalf("expected LinearBits Platform prepended, got %+v", out.Workspaces)
	}
	if !out.CanCreateWorkspace || out.MaxOwnedWorkspaces != 0 || out.OwnedWorkspaceCount != 7 {
		t.Fatalf("expected unlimited owner quota, got canCreate=%v owned=%d max=%d", out.CanCreateWorkspace, out.OwnedWorkspaceCount, out.MaxOwnedWorkspaces)
	}
}

func TestProvisionWorkspaceForwardsEnabledModulesAndOwnerFlag(t *testing.T) {
	rt := &platformWorkspaceStubRuntime{
		stubRuntime: stubRuntime{
			provisioned: &erp.ProvisionWorkspaceResult{TenantID: "t-new", CompanyID: "c-new", Host: "noor-shop", StoreName: "Noor Shop", Status: "provisioned"},
		},
	}
	h := NewHandlerWithRepo(rt, nil, stubSessions{profile: verifiedMember(true)}, WithFeatureGate(stubGate{featureflags.Erp: true}))
	mux := http.NewServeMux()
	h.Register(mux)

	body := bytes.NewBufferString(`{"storeName":"Noor Shop","host":"noor-shop","industry":"retail","enabledModules":["loyalty","promotions"]}`)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/api/erp/workspaces", body))
	if rec.Code != http.StatusCreated {
		t.Fatalf("status = %d body=%s", rec.Code, rec.Body.String())
	}
	if !rt.lastProvision.IsPlatformOwner {
		t.Fatal("expected IsPlatformOwner=true for platform owner")
	}
	if !slices.Equal(rt.lastProvision.EnabledModules, []string{"loyalty", "promotions"}) {
		t.Fatalf("EnabledModules = %v, want [loyalty promotions]", rt.lastProvision.EnabledModules)
	}
}
