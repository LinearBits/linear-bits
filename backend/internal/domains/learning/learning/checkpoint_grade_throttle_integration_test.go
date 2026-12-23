//go:build integration

package learning

import (
	"context"
	"strconv"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// B11: the cooldown is shared through Postgres (one claim wins across
// replicas), and failed attempts back it off until a pass resets it.
func TestCheckpointGradeThrottleIsSharedAndBacksOff(t *testing.T) {
	pool := typeAlongTestPool(t)
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	key := "throttle-test\x00" + strconv.FormatInt(time.Now().UnixNano(), 10)
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(),
			`delete from public.learning_checkpoint_grade_throttle where key_hash = $1`, checkpointGradeKeyHash(key))
	})
	base := 5 * time.Second
	now := time.Now().UTC()

	var wg sync.WaitGroup
	wins := make(chan bool, 8)
	for range 8 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			ok, _, err := repo.ClaimCheckpointGrade(ctx, key, now, base)
			if err != nil {
				t.Error(err)
			}
			wins <- ok
		}()
	}
	wg.Wait()
	close(wins)
	claimed := 0
	for ok := range wins {
		if ok {
			claimed++
		}
	}
	if claimed != 1 {
		t.Fatalf("concurrent claims won=%d, want 1", claimed)
	}

	at := now
	for failures := 1; failures <= 4; failures++ {
		if err := repo.RecordCheckpointGrade(ctx, key, false, at, base); err != nil {
			t.Fatal(err)
		}
		want := checkpointGradeCooldown(base, failures)
		if ok, wait, err := repo.ClaimCheckpointGrade(ctx, key, at.Add(want-time.Second), base); err != nil || ok || wait <= 0 {
			t.Fatalf("failures=%d: claim inside the %s cooldown ok=%v wait=%s err=%v", failures, want, ok, wait, err)
		}
		at = at.Add(want)
		if ok, _, err := repo.ClaimCheckpointGrade(ctx, key, at, base); err != nil || !ok {
			t.Fatalf("failures=%d: claim after the %s cooldown ok=%v err=%v", failures, want, ok, err)
		}
	}
	if err := repo.RecordCheckpointGrade(ctx, key, true, at, base); err != nil {
		t.Fatal(err)
	}
	if ok, _, err := repo.ClaimCheckpointGrade(ctx, key, at.Add(base), base); err != nil || !ok {
		t.Fatalf("a pass did not reset the backoff: ok=%v err=%v", ok, err)
	}
}

// B7: a graded pass records the checkpoint version it was made at.
func TestCheckpointPassRecordsTheVersionPassed(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Checkpoint pass version")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	now := time.Now().UTC()
	if _, err := repo.UpsertAssessments(ctx, owner, []AssessmentResultDTO{{
		CheckpointID: "cp-version", BestPct: 100, Attempts: 1, PassedAt: &now, UpdatedAt: now,
	}}); err != nil {
		t.Fatal(err)
	}
	if err := repo.RecordCheckpointPassVersion(ctx, owner, "cp-version", "7"); err != nil {
		t.Fatal(err)
	}
	var version string
	if err := pool.QueryRow(ctx, `
select coalesce(passed_content_version, '') from public.assessment_results
where profile_id = $1 and checkpoint_id = 'cp-version'`, owner).Scan(&version); err != nil || version != "7" {
		t.Fatalf("passed version=%q err=%v", version, err)
	}
}
