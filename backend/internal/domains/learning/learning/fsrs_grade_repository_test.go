//go:build integration

package learning

import (
	"context"
	"errors"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestReviewGradeAttemptUsesGlobalRandomIdentity(t *testing.T) {
	if !strings.Contains(insertReviewGradeAttemptSQL, "on conflict (id)") {
		t.Fatalf("review-grade attempt conflict target is not global: %s", insertReviewGradeAttemptSQL)
	}
	source, err := os.ReadFile("fsrs_grade.go")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(source), "database.NewUUID()") {
		t.Fatal("review grades must mint a random UUID evidence id")
	}
	if strings.Contains(string(source), "linear-pad:review-grade:") {
		t.Fatal("deterministic review-grade attempt id helper must stay removed")
	}
}

func TestApplyReviewGradeSerializesConflictingRatings(t *testing.T) {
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

	var ownerID string
	if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('FSRS atomic grade test', false)
returning id::text`).Scan(&ownerID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = $1`, ownerID)
	}()

	repo := NewRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Millisecond)
	problemID := "fsrs-atomic-concurrency"
	contentProblemID := "fsrs-atomic-concurrency-content"
	courseID := "fsrs-atomic-course"
	if _, err := pool.Exec(ctx, `
insert into public.courses (id, title) values ($1, 'FSRS atomic course')
on conflict (id) do update set archived_at = null`, courseID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.problems (id, title, difficulty)
values ($1, 'FSRS atomic problem', 'Medium')
on conflict (id) do update set archived_at = null`, contentProblemID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
insert into public.items (id, course_id, problem_id, kind, title, published_at)
values ($2, $1, $3, 'problem', 'FSRS atomic problem', now())
on conflict (id) do update set
  course_id = excluded.course_id,
  problem_id = excluded.problem_id,
  archived_at = null,
  published_at = now()`, courseID, problemID, contentProblemID); err != nil {
		t.Fatal(err)
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.courses where id = $1`, courseID)
		_, _ = pool.Exec(context.Background(), `delete from public.problems where id = $1`, contentProblemID)
	}()
	if _, err := pool.Exec(ctx, `update public.problems set archived_at = now() where id = $1`, contentProblemID); err != nil {
		t.Fatal(err)
	}
	var eligible bool
	if err := pool.QueryRow(ctx, reviewGradeEligibleProblemSQL, problemID).Scan(&eligible); err != nil {
		t.Fatal(err)
	}
	if eligible {
		t.Fatal("item linked to archived problem remained gradeable")
	}
	if _, err := pool.Exec(ctx, `update public.problems set archived_at = null where id = $1`, contentProblemID); err != nil {
		t.Fatal(err)
	}
	if _, err := repo.UpsertReviews(ctx, ownerID, []ReviewCardDTO{{
		ProblemID: problemID, Due: now.Add(-time.Hour), IntervalDays: 1, Reps: 4,
	}}); err != nil {
		t.Fatal(err)
	}

	type outcome struct {
		rating int
		card   ReviewCardDTO
		err    error
	}
	start := make(chan struct{})
	results := make(chan outcome, 2)
	for _, rating := range []int{1, 4} {
		go func(rating int) {
			<-start
			card, _, err := repo.ApplyReviewGrade(ctx, ownerID, reviewGradeCommand{
				ProblemID: problemID, Rating: rating, Reps: 1, RatedAt: now, Now: now,
			})
			results <- outcome{rating: rating, card: card, err: err}
		}(rating)
	}
	close(start)

	var winner outcome
	successes, conflicts := 0, 0
	for range 2 {
		result := <-results
		switch {
		case result.err == nil:
			successes++
			winner = result
		case errors.Is(result.err, ErrReviewGradeConflict):
			conflicts++
		default:
			t.Fatalf("unexpected grade error: %v", result.err)
		}
	}
	if successes != 1 || conflicts != 1 {
		t.Fatalf("successes=%d conflicts=%d", successes, conflicts)
	}

	evidence, err := repo.LatestReviewGradeEvidence(ctx, ownerID, problemID)
	if err != nil {
		t.Fatal(err)
	}
	if evidence == nil || evidence.Rating != winner.rating || evidence.Reps != winner.card.Reps ||
		!evidence.Due.Equal(winner.card.Due) || evidence.IntervalDays != winner.card.IntervalDays {
		t.Fatalf("evidence=%+v winner=%+v", evidence, winner)
	}
	cards, err := repo.ListReviews(ctx, ownerID, 10)
	if err != nil {
		t.Fatal(err)
	}
	stored := reviewForProblem(cards, problemID)
	if stored == nil || stored.Reps != evidence.Reps || !stored.Due.Equal(evidence.Due) ||
		stored.IntervalDays != evidence.IntervalDays {
		t.Fatalf("stored card=%+v evidence=%+v", stored, evidence)
	}
	if stored.Reps != 5 {
		t.Fatalf("first grade did not advance the synced schedule: %+v", stored)
	}
	replayed, replayAttempt, err := repo.ApplyReviewGrade(ctx, ownerID, reviewGradeCommand{
		ProblemID: problemID, Rating: winner.rating, Reps: 1, RatedAt: now, Now: now,
	})
	if err != nil {
		t.Fatal(err)
	}
	if replayAttempt != nil {
		t.Fatalf("a replayed grade reported a newly stored attempt: %+v", replayAttempt)
	}
	if replayed.UpdatedAt.IsZero() || !replayed.UpdatedAt.Equal(stored.UpdatedAt) {
		t.Fatalf("replay updatedAt=%s stored=%s", replayed.UpdatedAt, stored.UpdatedAt)
	}
	var (
		attemptID    string
		attemptCount int
	)
	if err := pool.QueryRow(ctx, `
select coalesce(min(id::text), ''), count(*) from public.problem_attempts
where profile_id = $1 and problem_id = $2 and detail ? 'fsrsGrade'`,
		ownerID, problemID,
	).Scan(&attemptID, &attemptCount); err != nil {
		t.Fatal(err)
	}
	if attemptCount != 1 {
		t.Fatalf("grade evidence rows=%d want 1", attemptCount)
	}
	if _, err := database.ParseUUID(attemptID); err != nil {
		t.Fatalf("grade evidence id=%q is not a UUID: %v", attemptID, err)
	}
}
