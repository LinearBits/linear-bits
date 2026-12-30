//go:build integration

package admin

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/domains/identity/profile"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// A support operator could read a learner's progress, sign-in methods, mail
// log, sessions and account activity without leaving a trace. Each read now
// leaves one view row naming the operator, the learner and the block, and a
// reload inside the window adds nothing.
func TestStaffReadsOfALearnerAreAuditedOncePerWindow(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}
	const actorID = "53000000-0000-4000-8000-000000000401"
	const targetID = "53000000-0000-4000-8000-000000000402"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1 or record_id = $2`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, actorID, targetID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, actorID, targetID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous, account_status, email_verified_at)
values ($1, 'staff-view-401@linearbits.com', 'Support', false, 'active', now()),
       ($2, 'staff-view-402@example.com', 'Learner', false, 'active', now())`,
		actorID, targetID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into identity.user_roles (user_id, role) values ($1, 'support')`, actorID); err != nil {
		t.Fatal(err)
	}
	mux := http.NewServeMux()
	db := database.NewDB(pool)
	NewHandler(db, profile.NewRepository(db, nil), nil, nil, communityTestAuth{p: &identitykit.Profile{
		ID: actorID, Email: "staff-view-401@linearbits.com", AdminRole: identitykit.RoleSupport,
	}}, TestOwnership(db)).Register(mux)
	read := func(block string) {
		t.Helper()
		rec := httptest.NewRecorder()
		mux.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/admin/users/"+targetID+"/"+block, nil))
		if rec.Code != http.StatusOK {
			t.Fatalf("GET %s = %d %s", block, rec.Code, rec.Body.String())
		}
	}
	views := func(block string) int {
		t.Helper()
		var n int
		if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where actor_profile_id = $1 and record_id = $2 and resource = 'profiles' and action = 'view'
  and after_json ->> 'block' = $3`, actorID, targetID, block).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}

	for _, block := range []string{staffViewLearning, staffViewSessions, staffViewActivity} {
		read(block)
		read(block)
		if got := views(block); got != 1 {
			t.Errorf("%s read twice in the window left %d view rows, want 1", block, got)
		}
	}
	if _, err := pool.Exec(ctx, `update platform.audit_logs set created_at = now() - interval '1 hour'
where actor_profile_id = $1 and action = 'view'`, actorID); err != nil {
		t.Fatal(err)
	}
	read(staffViewLearning)
	if got := views(staffViewLearning); got != 2 {
		t.Errorf("a read after the window left %d learning view rows, want 2", got)
	}
}
