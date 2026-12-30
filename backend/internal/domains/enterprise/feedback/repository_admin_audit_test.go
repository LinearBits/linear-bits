//go:build integration

package feedback

import (
	"context"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestFeedbackDeleteAndAuditCommitTogether(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	const actorID = "51000000-0000-4000-8000-000000000178"
	const missingActorID = "not-a-uuid"
	var feedbackID string
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where reference = 'AUDIT-178'`)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'feedback-admin@example.com', 'Feedback Admin', false)`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'admin')`, actorID); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `
insert into platform.feedback_tickets (status, priority, reference, subject, description)
values ('new', 'normal', 'AUDIT-178', 'Remove private report', 'This report must be removed.')
returning id::text`).Scan(&feedbackID); err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("DELETE", "/api/admin/feedback/"+feedbackID, nil)
	req.Header.Set("X-Request-ID", "feedback-delete-178")
	meta := audit.RequestMetaFromRequest(req)
	repo := NewRepository(database.NewDB(pool))
	high := "high"
	updateReq := httptest.NewRequest("PATCH", "/api/admin/feedback/"+feedbackID, nil)
	updateReq.Header.Set("X-Request-ID", "feedback-update-178")
	updateMeta := audit.RequestMetaFromRequest(updateReq)
	if item, err := repo.UpdateWithAdminAudit(ctx, feedbackID, Patch{Priority: &high}, &identitykit.Profile{
		ID: missingActorID, Email: "missing@example.com", AdminRole: "owner",
	}, updateMeta); err == nil || item != nil {
		t.Fatalf("missing actor update=%+v err=%v", item, err)
	}
	var priority string
	if err := pool.QueryRow(ctx,
		`select priority from platform.feedback_tickets where id = $1`, feedbackID,
	).Scan(&priority); err != nil || priority != "normal" {
		t.Fatalf("priority after audit rollback=%q err=%v", priority, err)
	}
	actor := &identitykit.Profile{
		ID: actorID, Email: "feedback-admin@example.com", AdminRole: "owner",
	}
	if item, err := repo.UpdateWithAdminAudit(
		ctx, strings.ToUpper(feedbackID), Patch{Priority: &high}, actor, updateMeta,
	); err != nil || item == nil || item.Priority != high {
		t.Fatalf("update=%+v err=%v", item, err)
	}

	deleted, err := repo.DeleteWithAdminAudit(ctx, feedbackID, &identitykit.Profile{
		ID: missingActorID, Email: "missing@example.com", AdminRole: "owner",
	}, meta)
	if err == nil || deleted {
		t.Fatalf("missing actor delete=%v err=%v", deleted, err)
	}
	var exists bool
	if err := pool.QueryRow(ctx,
		`select exists(select 1 from platform.feedback_tickets where id = $1)`, feedbackID,
	).Scan(&exists); err != nil || !exists {
		t.Fatalf("feedback after audit rollback exists=%v err=%v", exists, err)
	}

	// The id is spelled as a client may send it; the audit rows below must
	// still be found under the canonical id the activity timeline reads by.
	deleted, err = repo.DeleteWithAdminAudit(ctx, strings.ToUpper(feedbackID), actor, meta)
	if err != nil || !deleted {
		t.Fatalf("delete=%v err=%v", deleted, err)
	}
	var auditRows int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where actor_profile_id = $1 and resource = 'product_feedback' and record_id = $2
  and action = 'delete' and before_json is not null and metadata ->> 'request_id' = 'feedback-delete-178'`,
		actorID, feedbackID,
	).Scan(&auditRows); err != nil || auditRows != 1 {
		t.Fatalf("audit rows=%d err=%v", auditRows, err)
	}
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where actor_profile_id = $1 and resource = 'product_feedback' and record_id = $2
  and action = 'update' and before_json is not null and after_json is not null
  and metadata ->> 'request_id' = 'feedback-update-178'`, actorID, feedbackID).Scan(&auditRows); err != nil || auditRows != 1 {
		t.Fatalf("update audit rows=%d err=%v", auditRows, err)
	}
}
