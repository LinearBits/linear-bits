//go:build integration

package content

import (
	"context"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestItemPublishingAndAuditCommitTogether(t *testing.T) {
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

	const actorID = "53000000-0000-4000-8000-000000000178"
	const missingActorID = "not-a-uuid"
	const courseID = "audit-publish-course-178"
	const topicID = "audit-publish-topic-178"
	const itemID = "audit-publish-item-178"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where record_id = $1 or actor_profile_id = $2`, itemID, actorID)
		_, _ = pool.Exec(ctx, `delete from learn.courses where id = $1`, courseID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id = $1`, actorID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'content-admin@example.com', 'Content Admin', false)`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'admin')`, actorID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx,
		`insert into learn.courses (id, title) values ($1, 'Audit Publish Course')`, courseID,
	); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx,
		`insert into learn.topics (id, course_id, title) values ($1, $2, 'Audit Publish Topic')`, topicID, courseID,
	); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into learn.items (
  id, course_id, topic_id, kind, title, curriculum_role, required_for_completion, lesson_body
) values (
  $1, $2, $3, 'reading', 'Audit Publish Item', 'reference', false,
  '[{"type":"paragraph","text":"Publish audit proof."}]'::jsonb
)`, itemID, courseID, topicID); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	rollbackReq := httptest.NewRequest("POST", "/api/content/items/"+itemID+"/publish", nil)
	rollbackReq.Header.Set("X-Request-ID", "content-publish-rollback-178")
	item, err := repo.UpdateItemPublishedWithAudit(ctx, &identitykit.Profile{
		ID: missingActorID, Email: "missing@example.com", AdminRole: "owner",
	}, rollbackReq, itemID, true)
	if err == nil || item != nil {
		t.Fatalf("missing actor publish=%+v err=%v", item, err)
	}
	var published bool
	if err := pool.QueryRow(ctx, `select published_at is not null from learn.items where id = $1`, itemID).Scan(&published); err != nil || published {
		t.Fatalf("published after audit rollback=%v err=%v", published, err)
	}

	actor := &identitykit.Profile{
		ID: actorID, Email: "content-admin@example.com", IsAdmin: true, AdminRole: "owner",
	}
	publishReq := httptest.NewRequest("POST", "/api/content/items/"+itemID+"/publish", nil)
	publishReq.Header.Set("X-Request-ID", "content-publish-178")
	item, err = repo.UpdateItemPublishedWithAudit(ctx, actor, publishReq, itemID, true)
	if err != nil || item == nil || !item.Published {
		t.Fatalf("publish=%+v err=%v", item, err)
	}
	unpublishReq := httptest.NewRequest("POST", "/api/content/items/"+itemID+"/unpublish", nil)
	unpublishReq.Header.Set("X-Request-ID", "content-unpublish-178")
	item, err = repo.UpdateItemPublishedWithAudit(ctx, actor, unpublishReq, itemID, false)
	if err != nil || item == nil || item.Published {
		t.Fatalf("unpublish=%+v err=%v", item, err)
	}

	var auditRows int
	if err := pool.QueryRow(ctx, `
select count(*) from platform.audit_logs
where actor_profile_id = $1 and resource = 'items' and record_id = $2
  and action in ('publish', 'unpublish')
  and before_json is not null and after_json is not null
  and metadata ->> 'request_id' in ('content-publish-178', 'content-unpublish-178')`, actorID, itemID).Scan(&auditRows); err != nil || auditRows != 2 {
		t.Fatalf("audit rows=%d err=%v", auditRows, err)
	}
}
