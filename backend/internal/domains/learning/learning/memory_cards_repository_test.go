//go:build integration

package learning

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

// The API tests run against a fake store, so nothing there exercises the SQL
// or the pgx.Batch split in UpsertProblemMemoryCards (personal writes batched
// separately from scene writes — see its doc comment). These run the real
// repository against Postgres.

func memoryCardTestPool(t *testing.T) *pgxpool.Pool {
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

func memoryCardTestOwner(t *testing.T, pool *pgxpool.Pool, name string) string {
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

func testMemoryScene(note string, updatedAt time.Time) *ProblemMemorySceneDTO {
	return &ProblemMemorySceneDTO{
		Version: 1, Title: "Scene", Note: note, Background: "grid", TemplateID: "blank",
		Shapes:    []ProblemMemorySceneShapeDTO{{ID: "s1", Kind: "box", X: 1, Y: 2, Scale: 1, Rotation: 0, Color: "#fff"}},
		UpdatedAt: updatedAt,
	}
}

// TestUpsertProblemMemoryCardsBatchesPersonalAndSceneIndependently is the core
// correctness check for the pgx.Batch split: a card carrying BOTH personal and
// scene content in one call must come back with both sections merged, not just
// whichever batch happened to run last.
func TestUpsertProblemMemoryCardsBatchesPersonalAndSceneIndependently(t *testing.T) {
	pool := memoryCardTestPool(t)
	ctx := context.Background()
	owner := memoryCardTestOwner(t, pool, "Memory card batch test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)

	out, err := repo.UpsertProblemMemoryCards(ctx, owner, []ProblemMemoryCardDTO{
		{ProblemID: "personal-only", Personal: &ProblemMemoryPersonalDTO{Title: "T1", Body: "B1", UpdatedAt: now}},
		{ProblemID: "scene-only", Scene: testMemoryScene("first pass", now)},
		{
			ProblemID: "both",
			Personal:  &ProblemMemoryPersonalDTO{Title: "T3", Body: "B3", UpdatedAt: now},
			Scene:     testMemoryScene("both sections", now),
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	if len(out) != 3 {
		t.Fatalf("got %d cards, want 3", len(out))
	}

	byID := map[string]ProblemMemoryCardDTO{}
	for _, c := range out {
		byID[c.ProblemID] = c
	}

	personalOnly := byID["personal-only"]
	if personalOnly.Personal == nil || personalOnly.Personal.Title != "T1" {
		t.Fatalf("personal-only card = %+v, want personal title T1", personalOnly)
	}
	if personalOnly.Scene != nil {
		t.Fatalf("personal-only card unexpectedly has a scene: %+v", personalOnly.Scene)
	}

	sceneOnly := byID["scene-only"]
	if sceneOnly.Scene == nil || sceneOnly.Scene.Note != "first pass" {
		t.Fatalf("scene-only card = %+v, want scene note %q", sceneOnly, "first pass")
	}
	if sceneOnly.Personal != nil {
		t.Fatalf("scene-only card unexpectedly has personal content: %+v", sceneOnly.Personal)
	}

	// This is the assertion that would fail if the personal batch and the scene
	// batch clobbered each other instead of writing disjoint columns.
	both := byID["both"]
	if both.Personal == nil || both.Personal.Title != "T3" {
		t.Fatalf("both-content card lost its personal section: %+v", both)
	}
	if both.Scene == nil || both.Scene.Note != "both sections" {
		t.Fatalf("both-content card lost its scene section: %+v", both)
	}

	// Re-fetch independently via the list path to rule out the batch result
	// merely echoing request input instead of the row Postgres actually stored.
	listed, err := repo.ListProblemMemoryCards(ctx, owner, 100)
	if err != nil {
		t.Fatal(err)
	}
	if len(listed) != 3 {
		t.Fatalf("listed %d cards, want 3", len(listed))
	}
	for _, c := range listed {
		if c.ProblemID != "both" {
			continue
		}
		if c.Personal == nil || c.Personal.Title != "T3" || c.Scene == nil || c.Scene.Note != "both sections" {
			t.Fatalf("re-fetched 'both' card = %+v, want both sections persisted", c)
		}
	}
}

// TestUpsertProblemMemoryCardsMonotonicMergeSurvivesBatching confirms the
// database-level last-write-wins merge (GREATEST on *_updated_at) still works
// once writes go through pgx.Batch instead of one upsert per call.
func TestUpsertProblemMemoryCardsMonotonicMergeSurvivesBatching(t *testing.T) {
	pool := memoryCardTestPool(t)
	ctx := context.Background()
	owner := memoryCardTestOwner(t, pool, "Memory card LWW test")
	repo := TestRepository(database.NewDB(pool))

	early := time.Now().UTC().Add(-time.Hour).Truncate(time.Millisecond)
	late := early.Add(30 * time.Minute)

	if _, err := repo.UpsertProblemMemoryCards(ctx, owner, []ProblemMemoryCardDTO{
		{ProblemID: "p1", Personal: &ProblemMemoryPersonalDTO{Title: "Old", Body: "Old body", UpdatedAt: early}},
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertProblemMemoryCards(ctx, owner, []ProblemMemoryCardDTO{
		{ProblemID: "p1", Personal: &ProblemMemoryPersonalDTO{Title: "New", Body: "New body", UpdatedAt: late}},
	}); err != nil {
		t.Fatal(err)
	}
	// A stale device replaying the old edit must not undo the newer one, in a
	// batch alongside an unrelated card — proves the merge is per-row, not
	// accidentally coupled across the batch.
	out, err := repo.UpsertProblemMemoryCards(ctx, owner, []ProblemMemoryCardDTO{
		{ProblemID: "p1", Personal: &ProblemMemoryPersonalDTO{Title: "Stale", Body: "Stale body", UpdatedAt: early}},
		{ProblemID: "p2", Personal: &ProblemMemoryPersonalDTO{Title: "Fresh", Body: "Fresh body", UpdatedAt: late}},
	})
	if err != nil {
		t.Fatal(err)
	}
	byID := map[string]ProblemMemoryCardDTO{}
	for _, c := range out {
		byID[c.ProblemID] = c
	}
	if byID["p1"].Personal.Title != "New" {
		t.Fatalf("p1 title = %q, want the newer edit (New) to survive the stale replay", byID["p1"].Personal.Title)
	}
	if byID["p2"].Personal.Title != "Fresh" {
		t.Fatalf("p2 title = %q, want Fresh", byID["p2"].Personal.Title)
	}
}

// TestUpsertProblemMemoryCardsRejectsEmptyCardWithoutPartialWrites confirms a
// batch containing one invalid (no-content) card commits NOTHING — the
// validation now runs before any SQL is queued, but the caller-visible
// all-or-nothing contract must be unchanged.
func TestUpsertProblemMemoryCardsRejectsEmptyCardWithoutPartialWrites(t *testing.T) {
	pool := memoryCardTestPool(t)
	ctx := context.Background()
	owner := memoryCardTestOwner(t, pool, "Memory card rollback test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC()

	_, err := repo.UpsertProblemMemoryCards(ctx, owner, []ProblemMemoryCardDTO{
		{ProblemID: "valid-one", Personal: &ProblemMemoryPersonalDTO{Title: "T", Body: "B", UpdatedAt: now}},
		{ProblemID: "empty-card"}, // no Personal, no Scene
	})
	if err == nil {
		t.Fatal("expected an error for the content-less card")
	}

	listed, err := repo.ListProblemMemoryCards(ctx, owner, 100)
	if err != nil {
		t.Fatal(err)
	}
	if len(listed) != 0 {
		t.Fatalf("got %d cards after a rejected batch, want 0 (no partial write)", len(listed))
	}
}
