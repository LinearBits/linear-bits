//go:build integration

package learning

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// A dashboard recommendation impression is queued as a learning event with
// correct=false. It is not a wrong answer, so the mistakes list (which every
// page boot reads) must not carry it.
func TestListMistakesSkipsRecommendationEvents(t *testing.T) {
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
	var owner string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous) values ('mistakes impressions', false) returning id::text`).Scan(&owner); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1::uuid`, owner)
	}()
	if _, err := pool.Exec(ctx, `
insert into public.problem_attempts (id, profile_id, problem_id, kind, correct, detail, created_at) values
  (gen_random_uuid(), $1::uuid, 'two-sum-sorted', 'quiz', false, '{"learningEvent":{"recommendationAction":"impression"}}'::jsonb, now() - interval '3 seconds'),
  (gen_random_uuid(), $1::uuid, 'two-sum-sorted', 'quiz', false, '{"learningEvent":{"recommendationAction":"started"}}'::jsonb, now() - interval '2 seconds'),
  (gen_random_uuid(), $1::uuid, 'two-sum-sorted', 'quiz', false, '{"learningEvent":{"prompt":"Which pointer moves?"}}'::jsonb, now() - interval '1 second')`,
		owner); err != nil {
		t.Fatal(err)
	}

	repo := TestRepository(database.NewDB(pool))
	mistakes, err := repo.ListMistakes(ctx, owner, 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(mistakes) != 1 {
		t.Fatalf("ListMistakes returned %d rows, want only the real wrong answer", len(mistakes))
	}
	page, err := repo.ListMistakesPage(ctx, owner, nil, 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(page) != 1 {
		t.Fatalf("ListMistakesPage returned %d rows, want only the real wrong answer", len(page))
	}
	before, err := repo.ListMistakesBefore(ctx, owner, time.Now().Add(time.Minute), 50)
	if err != nil {
		t.Fatal(err)
	}
	if len(before) != 1 {
		t.Fatalf("ListMistakesBefore returned %d rows, want only the real wrong answer", len(before))
	}
}
