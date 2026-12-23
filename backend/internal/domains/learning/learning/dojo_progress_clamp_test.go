package learning

import (
	"context"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// A Dojo aggregate row keeps total stars in `correct` (up to three per level in
// `attempts`). The insert path allows that; the update path used to clamp
// `correct` back to `attempts`, so the second push of every Dojo row lowered the
// stored star total.
func TestUpsertProgressKeepsDojoStarsAboveAttemptsOnUpdate(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	owner := softLatchTestOwner(t, pool, "Dojo progress update test")
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)

	push := func(attempts, correct int) {
		t.Helper()
		if _, err := repo.UpsertProgress(ctx, owner, []ProblemProgressDTO{
			{ProblemID: "dojo:two-sum", Attempts: attempts, Correct: correct, LastAttemptAt: &now, UpdatedAt: now},
			{ProblemID: "two-sum", Attempts: attempts, Correct: attempts, LastAttemptAt: &now, UpdatedAt: now},
		}); err != nil {
			t.Fatal(err)
		}
	}
	push(1, 3)
	push(2, 6)

	got, err := repo.ListProgressByIDs(ctx, owner, []string{"dojo:two-sum", "two-sum"})
	if err != nil {
		t.Fatal(err)
	}
	byID := map[string]ProblemProgressDTO{}
	for _, row := range got {
		byID[row.ProblemID] = row
	}
	if row := byID["dojo:two-sum"]; row.Attempts != 2 || row.Correct != 6 {
		t.Fatalf("dojo row after two pushes = %+v, want attempts=2 correct=6", row)
	}
	// Ordinary problems stay held to correct <= attempts.
	if row := byID["two-sum"]; row.Attempts != 2 || row.Correct != 2 {
		t.Fatalf("problem row after two pushes = %+v, want attempts=2 correct=2", row)
	}
}
