//go:build integration

package learning

import (
	"context"
	"os"
	"sync"
	"testing"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestTechPrepReviewRepositoryKeepsOneSchedulePerQuestion(t *testing.T) {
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
	var owner, other string
	for _, id := range []*string{&owner, &other} {
		if err := pool.QueryRow(ctx, `
insert into public.profiles (display_name, is_anonymous)
values ('Question review owner', false) returning id::text`).Scan(id); err != nil {
			t.Fatal(err)
		}
	}
	defer func() {
		_, _ = pool.Exec(context.Background(), `delete from public.profiles where id = any($1::uuid[])`, []string{owner, other})
	}()
	repo := TestRepository(database.NewDB(pool))
	now := time.Now().UTC().Truncate(time.Microsecond)
	grade := func(question string, rating, reps int, at time.Time) TechPrepReviewDTO {
		t.Helper()
		saved, err := repo.ApplyTechPrepReviewGrade(ctx, owner, techPrepReviewGrade{
			QuestionID: question, SkillID: "react", Rating: rating, Reps: reps, Now: at,
		})
		if err != nil {
			t.Fatalf("grade %s: %v", question, err)
		}
		return saved
	}

	// Several tabs send the same first grade at once: one review is recorded.
	var wg sync.WaitGroup
	for range 6 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := repo.ApplyTechPrepReviewGrade(ctx, owner, techPrepReviewGrade{
				QuestionID: "react-keys", SkillID: "react", Rating: 3, Reps: 0, Now: now,
			})
			if err != nil {
				t.Errorf("concurrent grade: %v", err)
			}
		}()
	}
	wg.Wait()
	state, err := repo.GetTechPrepState(ctx, owner)
	if err != nil || len(state.Reviews) != 1 || state.Reviews[0].Reps != 1 {
		t.Fatalf("reviews=%+v err=%v", state.Reviews, err)
	}

	second := grade("react-keys", 4, 1, now.Add(time.Hour))
	effects := grade("react-effects", 1, 0, now)
	stale := second
	stale.Reps = 1
	ahead := effects
	ahead.Reps = 5
	merged, err := repo.MergeTechPrepReviews(ctx, owner, []TechPrepReviewDTO{stale, ahead})
	if err != nil || len(merged) != 2 {
		t.Fatalf("merged=%+v err=%v", merged, err)
	}
	reps := map[string]int{}
	for _, card := range merged {
		reps[card.QuestionID] = card.Reps
	}
	if reps["react-keys"] != 2 || reps["react-effects"] != 5 {
		t.Fatalf("merge kept the wrong history: %v", reps)
	}
	if state, err := repo.GetTechPrepState(ctx, other); err != nil || len(state.Reviews) != 0 {
		t.Fatalf("another learner sees %+v err=%v", state.Reviews, err)
	}
}
