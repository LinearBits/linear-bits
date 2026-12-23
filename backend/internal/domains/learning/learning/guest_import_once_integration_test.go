//go:build integration

package learning

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// B2: one guest import per account, and the import's latches run against the
// rows stored at commit time.
func TestGuestImportIsOncePerAccountAndLatchesInsideTheTransaction(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Guest import once")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	now := time.Now().UTC()
	snapshot := GuestSnapshot{
		Progress: []ProblemProgressDTO{{ProblemID: "guest-once-problem", Attempts: 10000, Correct: 10000, LastAttemptAt: &now}},
		Reviews:  []ReviewCardDTO{{ProblemID: "guest-once-problem", Due: now.Add(time.Hour), IntervalDays: 1, Reps: 9999}},
	}
	if _, _, err := repo.ImportGuestSnapshotWithReplay(ctx, owner, snapshot, "first-import-key", strings.Repeat("a", 64), map[string]any{}); err != nil {
		t.Fatal(err)
	}
	var attempts, reps int
	if err := pool.QueryRow(ctx, `select attempts from public.problem_progress where profile_id = $1 and problem_id = 'guest-once-problem'`, owner).Scan(&attempts); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `select reps from public.review_schedule where profile_id = $1 and problem_id = 'guest-once-problem'`, owner).Scan(&reps); err != nil {
		t.Fatal(err)
	}
	if attempts >= 10000 || reps >= 9999 {
		t.Fatalf("import skipped the soft latches: attempts=%d reps=%d", attempts, reps)
	}
	if _, _, err := repo.ImportGuestSnapshotWithReplay(ctx, owner, snapshot, "second-import-key", strings.Repeat("b", 64), map[string]any{}); !errors.Is(err, ErrGuestImportAlreadyUsed) {
		t.Fatalf("second import with a fresh key: err=%v, want ErrGuestImportAlreadyUsed", err)
	}
	if _, replayed, err := repo.ImportGuestSnapshotWithReplay(ctx, owner, snapshot, "first-import-key", strings.Repeat("a", 64), map[string]any{}); err != nil || replayed == nil {
		t.Fatalf("replay of the first import: replayed=%v err=%v", replayed, err)
	}
}
