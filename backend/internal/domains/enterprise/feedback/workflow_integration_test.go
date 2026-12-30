//go:build integration

package feedback

import (
	"context"
	"errors"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/audit"
	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/LinearBits/linear-bits/internal/platform/identitykit"
)

func TestWorkflowRepositoryAgainstPostgres(t *testing.T) {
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

	const actorID = "51000000-0000-4000-8000-000000000302"
	const reporterID = "51000000-0000-4000-8000-000000000303"
	cleanup := func() {
		_, _ = pool.Exec(ctx, `delete from platform.audit_logs where actor_profile_id = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from platform.feedback_tickets where (reporter_profile_id = $1 or description like 'wf302 %')`, reporterID)
		_, _ = pool.Exec(ctx, `delete from platform.feedback_saved_replies where created_by = $1`, actorID)
		_, _ = pool.Exec(ctx, `delete from identity.user_roles where user_id in ($1, $2)`, actorID, reporterID)
		_, _ = pool.Exec(ctx, `delete from identity.users where id in ($1, $2)`, actorID, reporterID)
	}
	cleanup()
	t.Cleanup(cleanup)
	if _, err := pool.Exec(ctx, `
insert into identity.users (id, email, display_name, is_anonymous)
values ($1, 'wf-admin@example.com', 'WF Admin', false),
       ($2, 'wf-reporter@example.com', 'WF Reporter', false)`, actorID, reporterID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into identity.user_roles (user_id, role) values ($1, 'admin')`, actorID); err != nil {
		t.Fatal(err)
	}
	actor := &identitykit.Profile{ID: actorID, Email: "wf-admin@example.com", AdminRole: "admin"}
	repo := NewRepository(database.NewDB(pool))
	req := httptest.NewRequest("PATCH", "/api/admin/feedback/x", nil)
	meta := audit.RequestMetaFromRequest(req)

	create := func(msg string) Item {
		t.Helper()
		n, err := normalize(SubmitInput{
			Kind: "bug", Message: "wf302 " + msg, App: "pad",
			Target: &TargetInput{Type: "problem", ID: "two-sum", Label: "Two Sum"},
		})
		if err != nil {
			t.Fatal(err)
		}
		pid := reporterID
		it, err := repo.Create(ctx, n, &pid, "ua", "127.0.0.1")
		if err != nil {
			t.Fatal(err)
		}
		return it
	}
	parent := create("parent report")
	child := create("child report")
	if parent.TargetType != "problem" || parent.TargetID != "two-sum" || parent.Tags == nil {
		t.Fatalf("created %+v", parent)
	}

	tags := []string{"Runner", "copy"}
	updated, err := repo.UpdateWithAdminAudit(ctx, parent.ID, Patch{Tags: &tags}, actor, meta)
	if err != nil || updated == nil || len(updated.Tags) != 2 || updated.Tags[0] != "runner" {
		t.Fatalf("tag update=%+v err=%v", updated, err)
	}

	rows, total, err := repo.List(ctx, ListFilter{Tag: "runner", TargetType: "problem", TargetID: "two-sum"})
	if err != nil || total != 1 || rows[0].ID != parent.ID {
		t.Fatalf("filtered list total=%d err=%v", total, err)
	}

	if _, err := repo.Merge(ctx, parent.ID, parent.Reference, actor, meta); !errors.Is(err, errMergeTarget) {
		t.Fatalf("self merge err=%v", err)
	}
	merged, err := repo.Merge(ctx, child.ID, parent.Reference, actor, meta)
	if err != nil || merged == nil || merged.Status != "duplicate" || merged.DuplicateOfReference != parent.Reference {
		t.Fatalf("merge=%+v err=%v", merged, err)
	}
	got, err := repo.Get(ctx, parent.ID)
	if err != nil || got.DuplicateCount != 1 {
		t.Fatalf("parent duplicate count=%+v err=%v", got, err)
	}
	dups, err := repo.Duplicates(ctx, parent.ID)
	if err != nil || len(dups) != 1 || dups[0].ID != child.ID {
		t.Fatalf("duplicates=%v err=%v", dups, err)
	}

	// Rating: only the reporter's own closed ticket.
	if it, err := repo.Rate(ctx, parent.ID, reporterID, 5, ""); err != nil || it != nil {
		t.Fatalf("open ticket rated: %+v err=%v", it, err)
	}
	if it, err := repo.Rate(ctx, child.ID, actorID, 5, ""); err != nil || it != nil {
		t.Fatalf("someone else's ticket rated: %+v err=%v", it, err)
	}
	rated, err := repo.Rate(ctx, child.ID, reporterID, 4, "quick")
	if err != nil || rated == nil || rated.CSAT == nil || *rated.CSAT != 4 {
		t.Fatalf("rate=%+v err=%v", rated, err)
	}

	// Re-opening a duplicate un-merges it.
	open := "triaged"
	reopened, err := repo.UpdateWithAdminAudit(ctx, child.ID, Patch{Status: &open}, actor, meta)
	if err != nil || reopened.DuplicateOf != nil {
		t.Fatalf("reopen=%+v err=%v", reopened, err)
	}

	activity, err := repo.Activity(ctx, *reopened)
	if err != nil || len(activity) < 4 {
		t.Fatalf("activity=%+v err=%v", activity, err)
	}
	labelled := false
	for _, ev := range activity {
		for _, c := range ev.Changes {
			if c.Field == "Merged into" && c.To == parent.Reference {
				labelled = true
			}
		}
	}
	if !labelled {
		t.Fatalf("merge change not labelled with the parent reference: %+v", activity)
	}

	stats, err := repo.Stats(ctx)
	if err != nil || stats.CSAT.Count < 1 || len(stats.TopTargets) == 0 {
		t.Fatalf("stats=%+v err=%v", stats, err)
	}
	if counts, err := repo.TagCounts(ctx, 50); err != nil || len(counts) == 0 {
		t.Fatalf("tags=%v err=%v", counts, err)
	}
	if rows, err := repo.Export(ctx, ListFilter{TargetType: "problem", TargetID: "two-sum"}); err != nil || len(rows) < 2 {
		t.Fatalf("export=%d err=%v", len(rows), err)
	}

	saved, err := repo.SaveReply(ctx, "", "Thanks", "Hi {{name}}", actorID)
	if err != nil || saved == nil {
		t.Fatalf("save reply=%+v err=%v", saved, err)
	}
	if err := repo.MarkSavedReplyUsed(ctx, saved.ID); err != nil {
		t.Fatal(err)
	}
	if edited, err := repo.SaveReply(ctx, saved.ID, "Thanks!", "Hello", actorID); err != nil || edited.Title != "Thanks!" || edited.UseCount != 1 {
		t.Fatalf("edit reply=%+v err=%v", edited, err)
	}
	if list, err := repo.SavedReplies(ctx); err != nil || len(list) == 0 {
		t.Fatalf("list replies=%v err=%v", list, err)
	}
	if ok, err := repo.DeleteSavedReply(ctx, saved.ID); err != nil || !ok {
		t.Fatalf("delete reply ok=%v err=%v", ok, err)
	}
}
