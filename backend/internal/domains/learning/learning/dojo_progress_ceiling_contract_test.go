package learning

import (
	"context"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// DB-backed contract test for the F-02 regression: Go validation
// (progressCorrectCeiling) allows a Dojo/Pattern-Game row's `correct` to
// exceed `attempts` (total stars, up to 3 per completed level), but until
// migration 200 the problem_progress CHECK constraint still enforced
// correct <= attempts unconditionally — so the very first multi-star Dojo
// completion 500ed on insert. Handler-level tests mock the store and never
// hit this constraint at all, which is exactly how this shipped once already.
func TestUpsertProgressAllowsDojoCorrectAboveAttempts(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Dojo progress ceiling test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)

	if _, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{
		{ProblemID: "dojo:two-sum", Attempts: 1, Correct: 3, LastAttemptAt: &now, UpdatedAt: now},
	}); err != nil {
		t.Fatalf("first-time dojo completion with correct > attempts must be accepted: %v", err)
	}

	got, err := repo.ListProgressByIDs(ctx, owner, []string{"dojo:two-sum"})
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Attempts != 1 || got[0].Correct != 3 {
		t.Fatalf("got %+v, want exactly one row with attempts=1 correct=3", got)
	}

	// The relaxation is Dojo-specific: an ordinary problem id must still be
	// rejected for correct > attempts, at the DB layer, not just in Go.
	if _, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{
		{ProblemID: "two-sum", Attempts: 1, Correct: 3, LastAttemptAt: &now, UpdatedAt: now},
	}); err == nil {
		t.Fatal("expected the DB constraint to reject correct > attempts for a non-dojo problem id")
	}
}
