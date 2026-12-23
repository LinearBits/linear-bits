package billing

import (
	"context"

	"github.com/LinearBits/linear-bits/internal/platform/database"
)

func (r *Repository) QueryBillingValueMetrics(ctx context.Context, profileID string) (BillingValueMetrics, error) {
	pid, err := database.ParseUUID(profileID)
	if err != nil {
		return BillingValueMetrics{}, err
	}
	var m BillingValueMetrics
	if err := r.db.Pool().QueryRow(ctx, `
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
where profile_id = $1`, pid).Scan(&m.SolvedProblems, &m.MasteredProblems, &m.BestStreakDays); err != nil {
		return BillingValueMetrics{}, err
	}

	if err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.review_schedule where profile_id = $1 and due <= now()`, pid).Scan(&m.DueReviews); err != nil {
		return BillingValueMetrics{}, err
	}

	if err := r.db.Pool().QueryRow(ctx, `
select count(distinct day)::int from public.learning_activity_days where profile_id = $1 and day >= current_date - 29 and day <= current_date`, pid).Scan(&m.ActiveDays30); err != nil {
		return BillingValueMetrics{}, err
	}

	if err := r.db.Pool().QueryRow(ctx, `
select count(*)::int from public.learning_mistake_journal where profile_id = $1 and resolved_at is null`, pid).Scan(&m.MistakeJournalCount); err != nil {
		return BillingValueMetrics{}, err
	}

	return m, nil
}
