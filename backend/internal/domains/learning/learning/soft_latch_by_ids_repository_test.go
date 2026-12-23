package learning

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Covers the three ...ByIDs scoped lookups added so PUT /api/progress,
// PUT /api/reviews, and PUT /api/typealong-progress (plus guest import) no
// longer re-fetch a learner's entire history just to soft-latch a handful of
// pushed rows. Handler-level tests run against a fake store and never
// exercise this SQL, so these run the real repository against Postgres.

func softLatchTestPool(t *testing.T) *pgxpool.Pool {
	t.Helper()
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
	return pool
}

func softLatchTestOwner(t *testing.T, pool *pgxpool.Pool, name string) string {
	t.Helper()
	var ownerID string
	if err := pool.QueryRow(context.Background(), `
insert into public.profiles (display_name, is_anonymous)
values ($1, false)
returning id::text`, name).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	})
	return ownerID
}

func TestListProgressByIDsReturnsOnlyRequestedRows(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Progress ByIDs test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)

	if _, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{
		{ProblemID: "p1", Attempts: 3, Correct: 2, LastAttemptAt: &now, UpdatedAt: now},
		{ProblemID: "p2", Attempts: 5, Correct: 5, LastAttemptAt: &now, UpdatedAt: now},
		{ProblemID: "p3", Attempts: 1, Correct: 0, LastAttemptAt: &now, UpdatedAt: now},
	}); err != nil {
		t.Fatal(err)
	}

	// Ask for p1, p3, and an id with no row at all.
	got, err := repo.ListProgressByIDs(ctx, owner, []string{"p1", "p3", "never-pushed"})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 {
		t.Fatalf("got %d rows, want 2 (p2 and the unknown id must be excluded): %+v", len(got), got)
	}
	byID := map[string]ProblemProgressDTO{}
	for _, row := range got {
		byID[row.ProblemID] = row
	}
	if _, ok := byID["p2"]; ok {
		t.Fatal("p2 was not requested but came back anyway")
	}
	if byID["p1"].Attempts != 3 || byID["p3"].Attempts != 1 {
		t.Fatalf("unexpected rows: %+v", byID)
	}

	if empty, err := repo.ListProgressByIDs(ctx, owner, nil); err != nil || len(empty) != 0 {
		t.Fatalf("empty id list: got %+v, err %v, want an empty, nil-error result", empty, err)
	}
}

func TestListReviewsByIDsReturnsOnlyRequestedRows(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Reviews ByIDs test")
	repo := TestRepository(database.NewDB(pool))
	due := time.Now().UTC().Add(24 * time.Hour).Truncate(time.Millisecond)

	if _, err := repo.UpsertReviews(ctx, owner, []ReviewCardDTO{
		{ProblemID: "r1", Due: due, IntervalDays: 1, Reps: 1},
		{ProblemID: "r2", Due: due, IntervalDays: 2, Reps: 2},
	}); err != nil {
		t.Fatal(err)
	}

	got, err := repo.ListReviewsByIDs(ctx, owner, []string{"r1", "never-pushed"})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].ProblemID != "r1" {
		t.Fatalf("got %+v, want exactly the r1 row", got)
	}
}

func TestListTypeAlongProgressByIDsReturnsOnlyRequestedRows(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "TypeAlong ByIDs test")
	repo := TestRepository(database.NewDB(pool))

	courseID := "softlatch-typealong-course"
	itemA := "softlatch-typealong-item-a"
	itemB := "softlatch-typealong-item-b"
	typeAlongTestPublishedItem(t, pool, courseID, itemA)
	typeAlongTestPublishedItem(t, pool, courseID, itemB)

	if _, err := repo.UpsertTypeAlongProgress(ctx, owner, []TypeAlongProgressDTO{
		{ItemID: itemA, BestProgress: 0.6},
		{ItemID: itemB, BestProgress: 0.3},
	}); err != nil {
		t.Fatal(err)
	}

	got, err := repo.ListTypeAlongProgressByIDs(ctx, owner, []string{itemA, "never-pushed"})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].ItemID != itemA {
		t.Fatalf("got %+v, want exactly the %s row", got, itemA)
	}
	if !approxEqual(got[0].BestProgress, 0.6) {
		t.Fatalf("best progress = %v, want ~0.6", got[0].BestProgress)
	}
}

func approxEqual(a, b float64) bool {
	diff := a - b
	if diff < 0 {
		diff = -diff
	}
	return diff < 1e-6
}
