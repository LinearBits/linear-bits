//go:build integration

package feedback

import (
	"context"
	"errors"
	"net/http/httptest"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

// An update reports the status it replaced, and refuses a stale revision.
func TestTriageUpdateRevisionAndPreviousStatusPostgres(t *testing.T) {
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
	const actorID = "51000000-0000-4000-8000-000000000363"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where description like 'triage363 %'`)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'triage363@example.com', 'Triage', false)`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'admin')`, actorID); err != nil {
		t.Fatal(err)
	}
	actor := &identitykit.Profile{ID: actorID, AdminRole: "admin"}
	repo := NewRepository(database.NewDB(pool))
	req := httptest.NewRequest("PATCH", "/api/admin/feedback/x", nil)
	meta := audit.RequestMetaFromRequest(req)
	n, err := normalize(SubmitInput{Kind: "bug", Message: "triage363 report", App: "pad"})
	if err != nil {
		t.Fatal(err)
	}
	created, err := repo.Create(ctx, n, nil, "ua", "127.0.0.1")
	if err != nil {
		t.Fatal(err)
	}

	resolved := "resolved"
	first, err := repo.UpdateWithAdminAudit(ctx, created.ID, Patch{Status: &resolved, ExpectedUpdatedAt: &created.UpdatedAt}, actor, meta)
	if err != nil || first == nil || first.PreviousStatus != "new" || first.Status != "resolved" {
		t.Fatalf("first update=%+v err=%v", first, err)
	}
	again, err := repo.UpdateWithAdminAudit(ctx, created.ID, Patch{Status: &resolved}, actor, meta)
	if err != nil || again == nil || again.PreviousStatus != "resolved" {
		t.Fatalf("re-save=%+v err=%v", again, err)
	}

	tags := []string{"billing"}
	stale := created.UpdatedAt.Add(-time.Second)
	if _, err := repo.UpdateWithAdminAudit(ctx, created.ID, Patch{Tags: &tags, ExpectedUpdatedAt: &stale}, actor, meta); !errors.Is(err, errFeedbackStale) {
		t.Fatalf("stale update err=%v, want errFeedbackStale", err)
	}
	// CSAT measures customers: a staff internal task cannot be rated.
	if _, err := pool.Exec(ctx, `update platform.feedback_tickets set reporter_profile_id = $2 where id = $1`, created.ID, actorID); err != nil {
		t.Fatal(err)
	}
	if rated, err := repo.Rate(ctx, created.ID, actorID, 5, ""); err != nil || rated == nil {
		t.Fatalf("customer report rating=%+v err=%v", rated, err)
	}
	internal := true
	again, err = repo.UpdateWithAdminAudit(ctx, created.ID, Patch{Internal: &internal}, actor, meta)
	if err != nil || again == nil {
		t.Fatalf("mark internal=%+v err=%v", again, err)
	}
	if rated, err := repo.Rate(ctx, created.ID, actorID, 1, ""); err != nil || rated != nil {
		t.Fatalf("internal task rating=%+v err=%v, want refused", rated, err)
	}
	current := again.UpdatedAt.Truncate(time.Millisecond)
	if out, err := repo.UpdateWithAdminAudit(ctx, created.ID, Patch{Tags: &tags, ExpectedUpdatedAt: &current}, actor, meta); err != nil || out == nil || len(out.Tags) != 1 {
		t.Fatalf("current-revision update=%+v err=%v", out, err)
	}
}

func TestScrubRequestMetadataPostgres(t *testing.T) {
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
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where description like 'scrub363 %'`)
	}
	cleanup()
	t.Cleanup(cleanup)
	repo := NewRepository(database.NewDB(pool))
	ids := map[string]string{}
	for _, msg := range []string{"old", "new"} {
		n, err := normalize(SubmitInput{Kind: "bug", Message: "scrub363 " + msg, App: "pad"})
		if err != nil {
			t.Fatal(err)
		}
		it, err := repo.Create(ctx, n, nil, "Mozilla/5.0", "203.0.113.9")
		if err != nil {
			t.Fatal(err)
		}
		ids[msg] = it.ID
	}
	if _, err := pool.Exec(ctx, `update platform.feedback_tickets set created_at = now() - interval '120 days' where id = $1`, ids["old"]); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.ScrubRequestMetadataOlderThan(ctx, time.Now().Add(-90*24*time.Hour), 100); err != nil {
		t.Fatal(err)
	}
	for msg, wantIP := range map[string]string{"old": "", "new": "203.0.113.9"} {
		var ip, ua string
		if err := pool.QueryRow(ctx, `select client_ip, user_agent from platform.feedback_tickets where id = $1`, ids[msg]).Scan(&ip, &ua); err != nil {
			t.Fatal(err)
		}
		if ip != wantIP || (wantIP == "") != (ua == "") {
			t.Fatalf("%s report ip=%q ua=%q", msg, ip, ua)
		}
	}
}
