//go:build integration

package learning

import (
	"context"
	"errors"
	"strconv"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// B3: first grades are capped per UTC day, and only a re-grade of a card that
// was already graded (and therefore due-checked) is a review rep, at most one
// per card per day.
func TestReviewRepsCountOnlyDueRegradesAndFirstGradesAreCapped(t *testing.T) {
	pool := typeAlongTestPool(t)
	owner := typeAlongTestOwner(t, pool, "Review reps")
	repo := TestRepository(database.NewDB(pool))
	ctx := context.Background()
	suffix := strconv.FormatInt(time.Now().UnixNano(), 10)
	courseID, problemID := "reps-course-"+suffix, "reps-problem-"+suffix
	t.Cleanup(func() {
		bg := context.Background()
		_, _ = pool.Exec(bg, `delete from public.items where course_id = $1`, courseID)
		_, _ = pool.Exec(bg, `delete from public.problems where id = $1`, problemID)
		_, _ = pool.Exec(bg, `delete from public.courses where id = $1`, courseID)
	})
	if _, err := pool.Exec(ctx, `insert into public.courses (id, title) values ($1, 'Reps course')`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `insert into public.problems (id, title) values ($1, 'Reps problem')`, problemID); err != nil {
		t.Fatal(err)
	}
	items := make([]string, maxFirstReviewGradesPerDay+1)
	for i := range items {
		items[i] = "reps-item-" + strconv.Itoa(i) + "-" + suffix
		if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, problem_id, kind, title, published_at)
values ($1, $2, $3, 'problem', 'Reps item', now())`, items[i], courseID, problemID); err != nil {
			t.Fatal(err)
		}
	}
	now := time.Now().UTC()
	// reps is the client's count after this grade; a repeated count is a replay.
	grade := func(itemID string, reps int, at time.Time) error {
		_, _, err := repo.ApplyReviewGrade(ctx, owner, reviewGradeCommand{
			ProblemID: itemID, Rating: 1, Reps: reps, RatedAt: at, Now: at,
		})
		return err
	}
	for _, itemID := range items[:maxFirstReviewGradesPerDay] {
		if err := grade(itemID, 1, now); err != nil {
			t.Fatal(err)
		}
	}
	if err := grade(items[maxFirstReviewGradesPerDay], 1, now); !errors.Is(err, ErrReviewFirstGradeCap) {
		t.Fatalf("first grade past the daily cap: err=%v, want ErrReviewFirstGradeCap", err)
	}
	ev, err := repo.RewardEvidence(ctx, owner, now)
	if err != nil {
		t.Fatal(err)
	}
	if ev.ReviewReps != 0 {
		t.Fatalf("first grades counted as review reps: %d", ev.ReviewReps)
	}
	// Again schedules a short relearning step; once due, the re-grade counts.
	later := now.Add(15 * time.Minute)
	if err := grade(items[0], 2, later); err != nil {
		t.Fatal(err)
	}
	if err := grade(items[0], 3, later.Add(15*time.Minute)); err != nil {
		t.Fatal(err)
	}
	ev, err = repo.RewardEvidence(ctx, owner, later)
	if err != nil {
		t.Fatal(err)
	}
	if ev.ReviewReps != 1 {
		t.Fatalf("review reps=%d, want 1 (two re-grades of one card on one day)", ev.ReviewReps)
	}
}
