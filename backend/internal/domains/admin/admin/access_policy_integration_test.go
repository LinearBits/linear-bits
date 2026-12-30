//go:build integration

package admin

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

type accessTestAuth struct{ actor *identitykit.Profile }

func (a accessTestAuth) ProfileFromRequest(context.Context, *http.Request) (*identitykit.Profile, int, string) {
	return a.actor, 0, ""
}

func (accessTestAuth) StartImpersonation(context.Context, string) error { return nil }

func TestOnlyCanonicalOwnerGrantsScopedCompanyAdminIntegration(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const ownerID = "57000000-0000-4000-8000-000000000335"
	const staffID = "57000000-0000-4000-8000-000000000336"
	const outsideID = "57000000-0000-4000-8000-000000000337"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id in ($2, $3)`, ownerID, staffID, outsideID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2, $3)`, ownerID, staffID, outsideID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2, $3)`, ownerID, staffID, outsideID)
	}()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $4, 'Owner', false, now()),
       ($2, 'staff@linearbits.com', 'Staff', false, null),
       ($3, 'outside@example.com', 'Outside', false, now())`, ownerID, staffID, outsideID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'owner')`, ownerID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	NewHandler(db, profile.NewRepository(db, nil), nil, nil, accessTestAuth{actor: &identitykit.Profile{
		ID: ownerID, Email: ownerEmail, IsAdmin: true, AdminRole: identitykit.RoleOwner,
	}}, TestOwnership(db)).Register(mux)
	patch := func(id, body string) int {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/admin/users/"+id, strings.NewReader(body)))
		return rec.Code
	}
	if code := patch(staffID, `{"admin_role":"owner"}`); code != http.StatusForbidden {
		t.Fatalf("second owner grant status=%d, want 403", code)
	}
	if code := patch(outsideID, `{"admin_role":"admin","admin_modules":{"content":"view"}}`); code != http.StatusForbidden {
		t.Fatalf("outside-domain grant status=%d, want 403", code)
	}
	// A company-domain address nobody proved is only a spelling.
	if code := patch(staffID, `{"admin_role":"admin","admin_modules":{"content":"view"}}`); code != http.StatusForbidden {
		t.Fatalf("unverified company admin grant status=%d, want 403", code)
	}
	if _, err := pool.Exec(ctx, `update identity.users set email_verified_at = now() where id = $1`, staffID); err != nil {
		t.Fatal(err)
	}
	if code := patch(staffID, `{"admin_role":"admin","admin_modules":{"content":"view"}}`); code != http.StatusOK {
		t.Fatalf("company admin grant status=%d, want 200", code)
	}
	if code := patch(staffID, `{"admin_modules":{"billing":"view"}}`); code != http.StatusForbidden {
		t.Fatalf("revenue grant status=%d, want 403", code)
	}
	var role string
	var grants []byte
	if err := pool.QueryRow(ctx, `select role, granted_modules from identity.user_roles where user_id = $1`, staffID).Scan(&role, &grants); err != nil {
		t.Fatal(err)
	}
	var saved map[string]string
	if err := json.Unmarshal(grants, &saved); err != nil {
		t.Fatal(err)
	}
	if role != identitykit.RoleAdmin || len(saved) != 1 || saved[identitykit.ModuleContent] != identitykit.GrantView {
		t.Fatalf("staff access role=%q grants=%s", role, grants)
	}
}

func TestListUsersFiltersStaffBeforePagination(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	fixtures := []struct {
		id    string
		email string
		role  string
	}{
		{id: "53000000-0000-4000-8000-000000000250", email: "access-filter-learner@linearbits.com"},
		{id: "53000000-0000-4000-8000-000000000251", email: "access-filter-support@linearbits.com", role: identitykit.RoleSupport},
		{id: "53000000-0000-4000-8000-000000000252", email: "access-filter-admin@linearbits.com", role: identitykit.RoleAdmin},
	}
	inserted := []string{}
	defer func() {
		for _, id := range inserted {
			_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, id)
			_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, id)
		}
	}()
	for _, fixture := range fixtures {
		if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $2, 'Filter fixture', false, now())`, fixture.id, fixture.email); err != nil {
			t.Fatal(err)
		}
		if fixture.role != "" {
			if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, $2)`, fixture.id, fixture.role); err != nil {
				t.Fatal(err)
			}
		}
		inserted = append(inserted, fixture.id)
	}
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	actor := &identitykit.Profile{Email: ownerEmail, IsAdmin: true, AdminRole: identitykit.RoleOwner}
	mux := http.NewServeMux()
	NewHandler(database.NewDB(pool), nil, nil, nil, accessTestAuth{actor: actor}, TestOwnership(database.NewDB(pool))).Register(mux)
	for _, tc := range []struct {
		filter string
		want   int
	}{
		{filter: "false", want: 1},
		{filter: "true", want: 2},
	} {
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet,
			"/api/admin/users?email=access-filter-&is_admin="+tc.filter+"&_end=1", nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("staff=%s: status=%d body=%s", tc.filter, rec.Code, rec.Body.String())
		}
		var body struct {
			Rows  []identitykit.Profile `json:"rows"`
			Total int                   `json:"total"`
		}
		if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
			t.Fatal(err)
		}
		if body.Total != tc.want || len(body.Rows) != 1 {
			t.Fatalf("staff=%s: total=%d rows=%d", tc.filter, body.Total, len(body.Rows))
		}
		if tc.filter == "true" && body.Rows[0].Email == fixtures[0].email {
			t.Fatal("staff search included a learner")
		}
		if tc.filter == "false" && body.Rows[0].Email != fixtures[0].email {
			t.Fatalf("learner search returned %q", body.Rows[0].Email)
		}
	}
}

func TestAdminUserDetailIncludesModuleGrants(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const actorID = "53000000-0000-4000-8000-000000000253"
	const targetID = "53000000-0000-4000-8000-000000000254"
	ownerEmail := identitykit.ConfiguredPlatformAdminEmail()
	if ownerEmail == "" {
		ownerEmail = identitykit.PlatformAdminEmail
	}
	defer func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id = $2`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, actorID, targetID)
	}()
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, email_verified_at)
values ($1, $3, 'Owner', false, now()),
       ($2, 'access-detail-staff@linearbits.com', 'Staff', false, now())`, actorID, targetID, ownerEmail); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role, granted_modules)
values ($1, 'owner', '{}'::jsonb),
       ($2, 'admin', '{"content":"manage"}'::jsonb)`, actorID, targetID); err != nil {
		t.Fatal(err)
	}
	db := database.NewDB(pool)
	mux := http.NewServeMux()
	NewHandler(db, profile.NewRepository(db, nil), nil, nil, accessTestAuth{actor: &identitykit.Profile{
		ID: actorID, Email: ownerEmail, AdminRole: identitykit.RoleOwner, IsAdmin: true,
	}}, TestOwnership(db)).Register(mux)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+targetID, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("status=%d, want 200: %s", rec.Code, rec.Body.String())
	}
	var detail struct {
		ID           string            `json:"id"`
		AdminRole    string            `json:"admin_role"`
		AdminModules map[string]string `json:"admin_modules"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &detail); err != nil {
		t.Fatal(err)
	}
	if detail.ID != targetID || detail.AdminRole != identitykit.RoleAdmin || detail.AdminModules["content"] != "manage" {
		t.Fatalf("detail=%+v, want admin with content manage", detail)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodPatch, "/api/admin/users/"+targetID,
		strings.NewReader(`{"admin_role":"admin","admin_modules":{"content":"view"}}`)))
	if rec.Code != http.StatusOK {
		t.Fatalf("patch status=%d, want 200: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &detail); err != nil {
		t.Fatal(err)
	}
	if detail.AdminModules["content"] != "view" {
		t.Fatalf("patch detail grants=%v, want content view", detail.AdminModules)
	}
	rec = httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+targetID, nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("saved detail status=%d, want 200: %s", rec.Code, rec.Body.String())
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &detail); err != nil {
		t.Fatal(err)
	}
	if detail.AdminModules["content"] != "view" {
		t.Fatalf("saved detail grants=%v, want content view", detail.AdminModules)
	}
}
