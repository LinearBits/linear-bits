//go:build integration

package notificationemail

import (
	"context"
	"os"
	"testing"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Dedupe keys name an event ("review-digest:<date>", "course.completed:<id>"),
// not a recipient, so a key shared by two learners must queue for both and
// still collapse a repeat for the same learner.
func TestEnqueueDedupesPerRecipientNotAcrossLearnersPostgres(t *testing.T) {
	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL not set")
	}
	ctx := ContextWithRecipientPort(context.Background(), testRecipients)
	pool, err := pgxpool.New(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if err := database.Migrate(ctx, pool); err != nil {
		t.Fatal(err)
	}

	first, second := uuid.NewString(), uuid.NewString()
	for i, id := range []string{first, second} {
		if _, err := pool.Exec(ctx, `
insert into public.profiles (id, email, display_name, is_anonymous, plan_id, subscription_status)
values ($1, $2, 'Outbox dedupe', false, 'free', 'none')`,
			id, "outbox-dedupe-"+[]string{"a", "b"}[i]+"-"+id[:8]+"@example.com"); err != nil {
			t.Fatal(err)
		}
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = any($1::uuid[])`, []string{first, second})
	}()

	key := "outbox-dedupe-regression:" + uuid.NewString()
	enqueue := func(profileID string) bool {
		t.Helper()
		queued, err := Enqueue(ctx, pool, Params{
			ProfileID: profileID,
			Workspace: WorkspaceCandidate,
			Event:     "reply",
			DedupeKey: key,
			Subject:   "A reply is waiting",
			Body:      "Open LinearBits to read it.",
		}, nil)
		if err != nil {
			t.Fatal(err)
		}
		return queued
	}

	if !enqueue(first) {
		t.Fatal("first learner's email was not queued")
	}
	if !enqueue(second) {
		t.Fatal("second learner's email was dropped by the first learner's dedupe key")
	}
	if enqueue(first) {
		t.Fatal("a repeat for the same learner and key was queued twice")
	}

	var rows int
	if err := pool.QueryRow(ctx, `select count(*)::int from kernel.notification_email_outbox where dedupe_key = $1`, key).Scan(&rows); err != nil {
		t.Fatal(err)
	}
	if rows != 2 {
		t.Fatalf("outbox rows for the shared key = %d, want one per learner (2)", rows)
	}
}
