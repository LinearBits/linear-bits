package admin

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type roleAuth struct {
	role   string
	email  string
	grants map[string]string
}

func (a roleAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return &identitykit.Profile{
		ID:           "00000000-0000-0000-0000-000000000001",
		Email:        a.email,
		AdminRole:    a.role,
		IsAdmin:      a.role == identitykit.RoleOwner,
		AdminModules: a.grants,
	}, 0, ""
}

func (roleAuth) StartImpersonation(context.Context, string) error { return nil }

func accessMux(role, email string, grants ...map[string]string) *http.ServeMux {
	mux := http.NewServeMux()
	auth := roleAuth{role: role, email: email}
	if len(grants) > 0 {
		auth.grants = grants[0]
	}
	NewHandler(nil, nil, nil, nil, auth).Register(mux)
	return mux
}

// The grid is the mechanism that hands out access, so it cannot itself be
// something a granted admin can reach — otherwise every other restriction is
// decorative, because the restricted operator could simply grant themselves
// the rest of it.
func TestAccessPolicyIsOwnerOnly(t *testing.T) {
	t.Parallel()
	for _, role := range []string{identitykit.RoleAdmin, identitykit.RoleSupport, identitykit.RoleEditor} {
		t.Run(role, func(t *testing.T) {
			mux := accessMux(role, role+"@linearbits.com")
			for _, req := range []*http.Request{
				httptest.NewRequest(http.MethodGet, "/api/admin/access", nil),
				httptest.NewRequest(http.MethodPut, "/api/admin/access/domains",
					strings.NewReader(`{"allowed_domains":["evil.io"]}`)),
			} {
				rec := httptest.NewRecorder()
				mux.ServeHTTP(rec, req)
				if rec.Code != http.StatusForbidden {
					t.Errorf("%s %s = %d, want 403; body=%s",
						req.Method, req.URL.Path, rec.Code, rec.Body.String())
				}
			}
		})
	}
}

// Changing a role or a grant is the owner's alone. A `users` grant lets an
// operator rename and suspend accounts; it must not let them mint a colleague
// into the console.
func TestOnlyOwnerCanChangeAdminAccessOnAUser(t *testing.T) {
	t.Parallel()
	// Granted `users:manage` — so this operator clears the outer user-management
	// gate and is refused specifically for trying to change admin access.
	staff := map[string]string{identitykit.ModuleUsers: identitykit.GrantManage}
	for _, body := range []string{
		`{"admin_role":"admin"}`,
		`{"is_admin":true}`,
		`{"admin_modules":{"database":"manage"}}`,
	} {
		rec := httptest.NewRecorder()
		accessMux(identitykit.RoleAdmin, "staff@linearbits.com", staff).ServeHTTP(rec,
			httptest.NewRequest(http.MethodPatch,
				"/api/admin/users/11111111-1111-4111-8111-111111111111",
				strings.NewReader(body)))
		if rec.Code != http.StatusForbidden {
			t.Errorf("PATCH %s = %d, want 403; body=%s", body, rec.Code, rec.Body.String())
		}
		if !strings.Contains(rec.Body.String(), "platform owner") {
			t.Errorf("PATCH %s body=%s, want the owner reason", body, rec.Body.String())
		}
	}
}

func TestRequestedAdminAccessUsesTheRoleWhenBothFieldsArePresent(t *testing.T) {
	t.Parallel()
	owner, support := identitykit.RoleOwner, identitykit.RoleSupport
	legacyTrue, legacyFalse := true, false
	for _, tc := range []struct {
		name        string
		currentRole string
		currentFlag bool
		role        *string
		isAdmin     *bool
		wantRole    string
		wantFlag    bool
	}{
		{"owner with false flag", identitykit.RoleSupport, false, &owner, &legacyFalse, identitykit.RoleOwner, true},
		{"support with true flag", identitykit.RoleOwner, true, &support, &legacyTrue, identitykit.RoleSupport, false},
		{"legacy true", "", false, nil, &legacyTrue, identitykit.RoleAdmin, false},
		{"legacy false", identitykit.RoleOwner, true, nil, &legacyFalse, "", false},
		{"no access change", identitykit.RoleSupport, false, nil, nil, identitykit.RoleSupport, false},
		{"normalise owner flag", identitykit.RoleOwner, false, nil, nil, identitykit.RoleOwner, true},
		{"normalise support flag", identitykit.RoleSupport, true, nil, nil, identitykit.RoleSupport, false},
		{"legacy flag normalizes to scoped admin", "", true, nil, nil, identitykit.RoleAdmin, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			gotRole, gotFlag := requestedAdminAccess(tc.currentRole, tc.currentFlag, tc.role, tc.isAdmin)
			if gotRole != tc.wantRole || gotFlag != tc.wantFlag {
				t.Fatalf("role=%q is_admin=%t, want role=%q is_admin=%t",
					gotRole, gotFlag, tc.wantRole, tc.wantFlag)
			}
		})
	}
}

func TestAdminDetailEchoesClearedRoleAndGrants(t *testing.T) {
	t.Parallel()
	raw, err := json.Marshal(adminDetail(identitykit.Profile{}, ""))
	if err != nil {
		t.Fatal(err)
	}
	var payload struct {
		AdminRole    *string           `json:"admin_role"`
		AdminModules map[string]string `json:"admin_modules"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		t.Fatal(err)
	}
	if payload.AdminRole == nil || *payload.AdminRole != "" || payload.AdminModules == nil || len(payload.AdminModules) != 0 {
		t.Fatalf("incomplete cleared access echo: %s", raw)
	}
}

func TestDefaultAdminDomainsWithoutDatabase(t *testing.T) {
	t.Parallel()
	handler := NewHandler(nil, nil, nil, nil, roleAuth{role: identitykit.RoleOwner, email: "owner@linearbits.com"})
	domains, err := handler.allowedAdminDomains(context.Background())
	if err != nil || len(domains) != 1 || domains[0] != "linearbits.com" {
		t.Fatalf("fallback domains=%v err=%v, want [linearbits.com]", domains, err)
	}
}

func TestOwnerCannotReadAccessPolicyWithoutDatabase(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	accessMux(identitykit.RoleOwner, "owner@linearbits.com").ServeHTTP(rec,
		httptest.NewRequest(http.MethodGet, "/api/admin/access", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status = %d, want 503; body=%s", rec.Code, rec.Body.String())
	}
}

func TestOwnerCannotReadUserDetailWithoutDatabase(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	accessMux(identitykit.RoleOwner, "owner@linearbits.com").ServeHTTP(rec,
		httptest.NewRequest(http.MethodGet,
			"/api/admin/users/11111111-1111-4111-8111-111111111111", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Fatalf("status=%d, want 503: %s", rec.Code, rec.Body.String())
	}
}

func TestAdminUserDetailRejectsMalformedID(t *testing.T) {
	t.Parallel()
	mux := http.NewServeMux()
	NewHandler(database.NewDB(nil), nil, nil, nil, billingAdminAuth{}).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users/not-a-uuid", nil))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status=%d, want 400: %s", rec.Code, rec.Body.String())
	}
}

func TestDomainListCannotBeChanged(t *testing.T) {
	t.Parallel()
	rec := httptest.NewRecorder()
	accessMux(identitykit.RoleOwner, "admin@linearbits.com").ServeHTTP(rec,
		httptest.NewRequest(http.MethodPut, "/api/admin/access/domains",
			strings.NewReader(`{"allowed_domains":["example.com"]}`)))
	if rec.Code != http.StatusForbidden {
		t.Fatalf("status=%d, want 403: %s", rec.Code, rec.Body.String())
	}
}

// The grid's module ids are a contract shared with
// packages/shared/src/permissions.ts. A module added on one side only would
// render a checkbox that grants nothing, or gate a route nobody can be given.
func TestAdminModuleIDsAreUniqueAndKnown(t *testing.T) {
	t.Parallel()
	seen := map[string]bool{}
	for _, id := range identitykit.AdminModuleIDs {
		if seen[id] {
			t.Fatalf("duplicate module id %q", id)
		}
		seen[id] = true
		if !identitykit.IsAdminModuleID(id) {
			t.Fatalf("%q is not recognised by IsAdminModuleID", id)
		}
	}
	if identitykit.IsAdminModuleID("everything") {
		t.Fatal("unknown ids must not be grantable")
	}
}

// The domain gate must not strand an account it no longer admits. Demoting an
// off-domain admin to support, or removing their access outright, has to stay
// possible — otherwise editing the domain list freezes exactly the people you
// edited it to exclude.
func TestAdminRankOrdersPromotionsAgainstDemotions(t *testing.T) {
	t.Parallel()
	cases := []struct {
		from, to string
		promotes bool
	}{
		{"", identitykit.RoleSupport, true},
		{"", identitykit.RoleAdmin, true},
		{identitykit.RoleSupport, identitykit.RoleAdmin, true},
		{identitykit.RoleAdmin, identitykit.RoleOwner, true},
		// Demotions and sideways moves are never gated.
		{identitykit.RoleOwner, identitykit.RoleAdmin, false},
		{identitykit.RoleAdmin, identitykit.RoleSupport, false},
		{identitykit.RoleAdmin, "", false},
		{identitykit.RoleSupport, identitykit.RoleEditor, false},
		{identitykit.RoleSupport, identitykit.RoleSupport, false},
		// A grants-only edit leaves the role alone, so it is not a promotion.
		{identitykit.RoleAdmin, identitykit.RoleAdmin, false},
	}
	for _, tc := range cases {
		got := adminRank(tc.to) > adminRank(tc.from)
		if got != tc.promotes {
			t.Errorf("%q -> %q: promotes = %v, want %v", tc.from, tc.to, got, tc.promotes)
		}
	}
}

// An explicitly empty allow-list is the owner's way of freezing admin promotion
// ("A stored-but-empty list is an explicit operator choice to admit nobody"), and
// AdminEmailAllowed already fails closed on it. The gate that calls it used to be
// skipped for an empty list, so the freeze let every address through.
func TestPromotionIsRefusedWhenTheAllowListIsEmpty(t *testing.T) {
	t.Parallel()
	for _, domains := range [][]string{{}, nil} {
		err := promotionDomainError(identitykit.RoleSupport, identitykit.RoleAdmin, "someone@linearbits.com", domains)
		if err == nil {
			t.Fatalf("promotion with allow-list %#v was allowed", domains)
		}
		// handlePatchUser turns this refusal into the 403 the operator reads.
		var refusal *userPatchError
		if !errors.As(err, &refusal) || refusal.status != http.StatusForbidden {
			t.Fatalf("err = %#v, want a 403 user-patch refusal", err)
		}
		if !strings.Contains(err.Error(), "not an allowed admin domain") {
			t.Fatalf("err = %q, want the allowed-domain refusal", err)
		}
		if !strings.Contains(err.Error(), "empty") {
			t.Fatalf("err = %q, want it to say the list is empty rather than end in a blank list", err)
		}
	}
}

func TestPromotionDomainGate(t *testing.T) {
	t.Parallel()
	company := []string{"linearbits.com"}
	cases := []struct {
		name               string
		current, next      string
		email              string
		domains            []string
		wantRefusalMention string // "" means allowed
	}{
		{"new admin on the company domain", "", identitykit.RoleAdmin, "ada@linearbits.com", company, ""},
		{"new admin on another domain", "", identitykit.RoleAdmin, "ada@gmail.com", company, "ada@gmail.com"},
		{"support raised to admin off-domain", identitykit.RoleSupport, identitykit.RoleAdmin, "ada@gmail.com", company, "ada@gmail.com"},
		{"admin raised to owner off-domain", identitykit.RoleAdmin, identitykit.RoleOwner, "ada@gmail.com", company, "ada@gmail.com"},
		{"no address at all", "", identitykit.RoleSupport, "", company, "no email address"},
		{"subdomains do not inherit", "", identitykit.RoleAdmin, "ada@mail.linearbits.com", company, "ada@mail.linearbits.com"},
		// The gate only fires on a raise: an account that lost eligibility must
		// stay demotable, and a sideways move is not a promotion.
		{"demote off-domain admin to support", identitykit.RoleAdmin, identitykit.RoleSupport, "ada@gmail.com", company, ""},
		{"remove off-domain admin access", identitykit.RoleAdmin, "", "ada@gmail.com", company, ""},
		{"support to editor", identitykit.RoleSupport, identitykit.RoleEditor, "ada@gmail.com", company, ""},
		{"edit that leaves the role alone", identitykit.RoleAdmin, identitykit.RoleAdmin, "ada@gmail.com", company, ""},
		// With the list emptied, demotion is still allowed; only raising is frozen.
		{"demote with an empty list", identitykit.RoleAdmin, identitykit.RoleSupport, "ada@gmail.com", []string{}, ""},
		{"edit with an empty list", identitykit.RoleAdmin, identitykit.RoleAdmin, "ada@gmail.com", []string{}, ""},
	}
	for _, tc := range cases {
		err := promotionDomainError(tc.current, tc.next, tc.email, tc.domains)
		switch {
		case tc.wantRefusalMention == "" && err != nil:
			t.Errorf("%s: refused (%v), want allowed", tc.name, err)
		case tc.wantRefusalMention != "" && err == nil:
			t.Errorf("%s: allowed, want refused", tc.name)
		case tc.wantRefusalMention != "" && !strings.Contains(err.Error(), tc.wantRefusalMention):
			t.Errorf("%s: err = %q, want it to name %q", tc.name, err, tc.wantRefusalMention)
		}
	}
}

func TestResolveUserPatchDisplayNameAndGrantInvariants(t *testing.T) {
	t.Parallel()
	newName := "Ada Lovelace"

	t.Run("display_name-only patch on legacy admin preserves role and does not force-logout", func(t *testing.T) {
		owner := &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner, IsAdmin: true}
		res, err := resolveUserPatch(
			owner,
			userPatchTargetState{
				id:      "legacy-admin",
				isAdmin: true,
				role:    "",
				display: "Ada",
				status:  "active",
				email:   "ada@gmail.com",
				grants:  map[string]string{},
			},
			nil, nil, nil, &newName, nil,
		)
		if err != nil {
			t.Fatalf("unexpected error on display_name-only patch: %v", err)
		}
		if res.newDisplay != newName || res.roleChanged || res.grantsChanged || res.newIsAdmin != true || res.newRole != "" {
			t.Fatalf("unexpected resolved patch: %+v", res)
		}
	})

	t.Run("grants-only patch does not mark roleChanged even when legacy is_admin flag is normalized", func(t *testing.T) {
		owner := &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner, IsAdmin: true}
		grants := map[string]string{identitykit.ModuleUsers: identitykit.GrantView}
		res, err := resolveUserPatch(
			owner,
			userPatchTargetState{
				id:      "scoped-admin",
				isAdmin: true,
				role:    identitykit.RoleAdmin,
				display: "Ada",
				status:  "active",
				email:   "ada@linearbits.com",
				grants:  map[string]string{},
			},
			nil, nil, &grants, nil, []string{"linearbits.com"},
		)
		if err != nil {
			t.Fatalf("unexpected error on grants-only patch: %v", err)
		}
		if res.roleChanged || !res.grantsChanged {
			t.Fatalf("want roleChanged=false grantsChanged=true, got %+v", res)
		}
	})

	t.Run("promotion needs a verified address even on the company domain", func(t *testing.T) {
		owner := &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner, IsAdmin: true}
		role := identitykit.RoleAdmin
		target := userPatchTargetState{
			id: "staff-1", display: "Ada", status: "active", email: "ada@linearbits.com",
			grants: map[string]string{},
		}
		_, err := resolveUserPatch(owner, target, nil, &role, nil, nil, []string{"linearbits.com"})
		var refusal *userPatchError
		if !errors.As(err, &refusal) || refusal.status != http.StatusForbidden || !strings.Contains(err.Error(), "verified") {
			t.Fatalf("unverified promotion err = %#v, want a 403 naming verification", err)
		}
		target.emailVerified = true
		if _, err := resolveUserPatch(owner, target, nil, &role, nil, nil, []string{"linearbits.com"}); err != nil {
			t.Fatalf("verified promotion refused: %v", err)
		}
	})

	t.Run("display name is normalized and cannot be blanked", func(t *testing.T) {
		owner := &identitykit.Profile{ID: "owner-1", AdminRole: identitykit.RoleOwner, IsAdmin: true}
		target := userPatchTargetState{id: "member-1", display: "Ada", status: "active", grants: map[string]string{}}
		blank := " \t\n "
		_, err := resolveUserPatch(owner, target, nil, nil, nil, &blank, nil)
		var refusal *userPatchError
		if !errors.As(err, &refusal) || refusal.status != http.StatusBadRequest {
			t.Fatalf("blank name err = %#v, want 400", err)
		}
		long := "  " + strings.Repeat("x", identitykit.MaxDisplayNameRunes+50) + "\n"
		res, err := resolveUserPatch(owner, target, nil, nil, nil, &long, nil)
		if err != nil {
			t.Fatal(err)
		}
		if res.newDisplay != strings.Repeat("x", identitykit.MaxDisplayNameRunes) {
			t.Fatalf("long name stored as %d runes, want %d", len([]rune(res.newDisplay)), identitykit.MaxDisplayNameRunes)
		}
	})

	t.Run("lower-ranked operator cannot patch a higher-ranked admin", func(t *testing.T) {
		support := &identitykit.Profile{ID: "support-1", AdminRole: identitykit.RoleSupport}
		_, err := resolveUserPatch(
			support,
			userPatchTargetState{
				id:      "owner-1",
				isAdmin: true,
				role:    identitykit.RoleOwner,
				display: "Owner",
				status:  "active",
				email:   "owner@linearbits.com",
			},
			nil, nil, nil, &newName, nil,
		)
		var refusal *userPatchError
		if !errors.As(err, &refusal) || refusal.status != http.StatusForbidden {
			t.Fatalf("err = %#v, want 403 userPatchError", err)
		}
	})
}
