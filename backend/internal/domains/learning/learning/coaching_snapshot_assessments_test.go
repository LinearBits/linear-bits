package learning

import (
	"context"
	"slices"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// recall-dojo:<hash> rows are server bookkeeping for Recall Dojo stages (the
// hash is reversible against the 381 known games and the score is a partial
// stage count) and mock:<plan> rows name a prep plan, not a catalog item. The
// learner-facing assessment list and the rewards queries already leave the Dojo
// rows out; the educator snapshot lists whatever is in the table, so it showed
// them as completed items and as assessment evidence.
func TestLearnerSnapshotListsCatalogAssessmentsOnly(t *testing.T) {
	pool := softLatchTestPool(t)
	ctx := context.Background()
	learner := softLatchTestOwner(t, pool, "Educator snapshot assessment test")
	now := time.Now().UTC().Truncate(time.Millisecond)
	for _, row := range []struct {
		id     string
		pct    int
		passed bool
	}{
		{"arrays-checkpoint", 100, true},
		{"strings-checkpoint", 50, false},
		{"recall-dojo:9f2c01d4aa", 100, true},
		{"recall-dojo:0b7e55c1de", 40, false},
		{"mock:two-pointers-week", 80, true},
	} {
		var passedAt *time.Time
		if row.passed {
			passedAt = &now
		}
		if _, err := pool.Exec(ctx, `
insert into public.assessment_results (profile_id, checkpoint_id, best_pct, attempts, passed_at, updated_at)
values ($1, $2, $3, 1, $4, $5)`, learner, row.id, row.pct, passedAt, now); err != nil {
			t.Fatal(err)
		}
	}

	repo := TestRepository(database.NewDB(pool))
	snapshot, err := repo.learnerSnapshot(ctx,
		CoachingPeer{ID: learner, DisplayName: "Assessment learner"},
		LearnerSharing{Scopes: []string{"assessments"}})
	if err != nil {
		t.Fatal(err)
	}

	if want := []string{"arrays-checkpoint"}; !slices.Equal(snapshot.CompletedItemIDs, want) {
		t.Errorf("completedItemIds = %v, want %v", snapshot.CompletedItemIDs, want)
	}
	var evidence []string
	for _, e := range snapshot.EvidenceTimeline {
		evidence = append(evidence, e.ID)
	}
	slices.Sort(evidence)
	if want := []string{"assessment:arrays-checkpoint", "assessment:strings-checkpoint"}; !slices.Equal(evidence, want) {
		t.Errorf("assessment evidence = %v, want %v", evidence, want)
	}
}
