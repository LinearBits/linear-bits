package learning

import (
	"context"
	"time"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

// ResumePortfolioProgress returns solved count, mastered count, and best
// historical activity streak (in days) for profileID.
func (r *Repository) ResumePortfolioProgress(ctx context.Context, profileID string) (solvedCount, masteredCount, bestStreakDays int, err error) {
	oid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, 0, 0, err
	}
	err = r.db.Pool().QueryRow(ctx, `
		select
		  count(*) filter (where correct > 0)::int,
		  count(*) filter (where mastered)::int,
		  coalesce((select max(run_length)::int from (
		    select count(*) as run_length from (
		      select day - row_number() over (order by day)::int as run_key
		      from (select distinct day from public.learning_activity_days
		            where profile_id = $1 and day <= current_date) activity
		    ) grouped_days group by run_key
		  ) runs), 0)
		from public.problem_progress
		where profile_id = $1`,
		oid,
	).Scan(&solvedCount, &masteredCount, &bestStreakDays)
	if err != nil {
		return 0, 0, 0, err
	}
	return solvedCount, masteredCount, bestStreakDays, nil
}

// ValueProgress is a member's saved learning, as the billing value card quotes it.
type ValueProgress struct {
	Solved, Mastered, BestStreakDays, DueReviews, ActiveDays30, OpenMistakes int
}

// ValueProgress counts a member's saved learning in one query.
func (r *Repository) ValueProgress(ctx context.Context, profileID string) (ValueProgress, error) {
	var v ValueProgress
	oid, err := database.ParseUUID(profileID)
	if err != nil {
		return v, err
	}
	err = r.db.Pool().QueryRow(ctx, `
		select
		  count(*) filter (where correct > 0)::int,
		  count(*) filter (where mastered)::int,
		  coalesce((select max(run_length)::int from (
		    select count(*) as run_length from (
		      select day - row_number() over (order by day)::int as run_key
		      from (select distinct day from public.learning_activity_days
		            where profile_id = $1 and day <= current_date) activity
		    ) grouped_days group by run_key
		  ) runs), 0),
		  (select count(*)::int from public.review_schedule where profile_id = $1 and due <= now()),
		  (select count(distinct day)::int from public.learning_activity_days
		    where profile_id = $1 and day >= current_date - 29 and day <= current_date),
		  (select count(*)::int from public.learning_mistake_journal where profile_id = $1 and resolved_at is null)
		from public.problem_progress
		where profile_id = $1`, oid,
	).Scan(&v.Solved, &v.Mastered, &v.BestStreakDays, &v.DueReviews, &v.ActiveDays30, &v.OpenMistakes)
	return v, err
}

// WeeklyLearningProgress returns total solved problems, problems solved in
// (since, until], and unresolved mistake journal entries for profileID.
func (r *Repository) WeeklyLearningProgress(ctx context.Context, profileID string, since, until time.Time) (totalSolved, solvedInWindow, openMistakes int, err error) {
	oid, err := database.ParseUUID(profileID)
	if err != nil {
		return 0, 0, 0, err
	}
	err = r.db.Pool().QueryRow(ctx, `
		with progress as (
		  select
		    count(*) filter (where correct > 0)::int as total_solved,
		    count(*) filter (
		      where correct > 0
		        and coalesce(run_passed_at, last_attempt_at) > $2
		        and coalesce(run_passed_at, last_attempt_at) <= $3
		    )::int as solved_in_window
		  from public.problem_progress
		  where profile_id = $1
		)
		select
		  progress.total_solved,
		  progress.solved_in_window,
		  (select count(*)::int from public.learning_mistake_journal where profile_id = $1 and resolved_at is null)
		from progress`,
		oid, since, until,
	).Scan(&totalSolved, &solvedInWindow, &openMistakes)
	if err != nil {
		return 0, 0, 0, err
	}
	return totalSolved, solvedInWindow, openMistakes, nil
}
