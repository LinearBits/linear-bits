package engagement

import (
	"context"
	"fmt"
)

type engagementCoding struct {
	Executions                              int     `json:"executions"`
	SuccessfulExecutions                    int     `json:"successfulExecutions"`
	FailedExecutions                        int     `json:"failedExecutions"`
	RunnerErrors                            int     `json:"runnerErrors"`
	UngradedExecutions                      int     `json:"ungradedExecutions"`
	UniqueRunners                           int     `json:"uniqueRunners"`
	ExecutionsPerActiveUser                 float64 `json:"executionsPerActiveUser"`
	AverageReportedAttemptsBeforeFirstSolve float64 `json:"averageReportedAttemptsBeforeFirstSolve"`
	RepeatWithoutProgressUsers              int     `json:"repeatWithoutProgressUsers"`
}

func (h *Handler) queryEngagementCodingInsights(ctx context.Context, w engagementWindow, out *engagementReport) error {
	pool := h.db.Pool()
	err := pool.QueryRow(ctx, `
select count(*)::int,
       count(*) filter (where e.outcome='accepted')::int,
       count(*) filter (where e.outcome in ('wrong-answer','compile-error','runtime-error','time-limit-exceeded'))::int,
       count(*) filter (where e.outcome='internal-error')::int,
       count(*) filter (where e.outcome='ungraded')::int,
       count(distinct e.profile_id)::int
from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
where not p.is_test and not p.is_anonymous and e.name='run_completed'
  and e.created_at >= $1 and e.created_at < $2
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  and ($5='' or e.plan_id=$5)`,
		w.From, w.To, w.ProblemID, w.Pattern, w.PlanID).Scan(
		&out.Coding.Executions, &out.Coding.SuccessfulExecutions,
		&out.Coding.FailedExecutions, &out.Coding.RunnerErrors,
		&out.Coding.UngradedExecutions, &out.Coding.UniqueRunners,
	)
	if err != nil {
		return fmt.Errorf("coding executions: %w", err)
	}
	if out.Overview.ActiveUsers > 0 {
		out.Coding.ExecutionsPerActiveUser = float64(out.Coding.Executions) / float64(out.Overview.ActiveUsers)
	}
	err = pool.QueryRow(ctx, `
with first_solve as (
  select c.profile_id,c.problem_id,min(c.consumed_at) solved_at
  from public.learning_run_challenges c join public.profiles p on p.id=c.profile_id
  where not p.is_test and c.consumed_at >= $1 and c.consumed_at < $2
    and ($3='' or c.problem_id=$3)
  group by c.profile_id,c.problem_id
)
select coalesce(avg((
  select count(*)::float8 from public.problem_submissions s
  where s.profile_id=v.profile_id and s.problem_id=v.problem_id
    and s.ingested_at >= $1 and s.ingested_at <= v.solved_at
)),0)::float8 from first_solve v`, w.From, w.To, w.ProblemID).Scan(
		&out.Coding.AverageReportedAttemptsBeforeFirstSolve,
	)
	if err != nil {
		return fmt.Errorf("coding attempts before solve: %w", err)
	}
	err = pool.QueryRow(ctx, `
with repeated as (
  select e.profile_id,e.problem_id
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.name='run_completed'
    and e.outcome in ('wrong-answer','compile-error','runtime-error','time-limit-exceeded')
    and e.problem_id<>'' and e.created_at >= $1 and e.created_at < $2
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  group by e.profile_id,e.problem_id having count(*) >= 3
)
select count(distinct r.profile_id)::int from repeated r
where not exists (
  select 1 from public.product_engagement_events e
  where e.profile_id=r.profile_id and e.problem_id=r.problem_id and e.name='run_completed'
    and e.outcome='accepted' and e.created_at >= $1 and e.created_at < $2
) and not exists (
  select 1 from public.learning_run_challenges c
  where c.profile_id=r.profile_id and c.problem_id=r.problem_id
    and c.consumed_at >= $1 and c.consumed_at < $2
)`, w.From, w.To, w.ProblemID, w.Pattern).Scan(&out.Coding.RepeatWithoutProgressUsers)
	if err != nil {
		return fmt.Errorf("coding repeated failures: %w", err)
	}
	rows, err := pool.Query(ctx, `
with openers as (
  select e.profile_id,e.problem_id,min(e.created_at) first_open,
         count(distinct e.session_id) sessions
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.name='problem_opened' and e.problem_id<>''
    and e.created_at >= $1 and e.created_at < $2
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  group by e.profile_id,e.problem_id
), observed as (
  select o.problem_id,o.sessions,o.first_open <= $2::timestamptz - interval '7 days' matured,
    exists (select 1 from public.learning_run_challenges c
      where c.profile_id=o.profile_id and c.problem_id=o.problem_id
        and c.consumed_at >= o.first_open and c.consumed_at < $2) completed,
    exists (select 1 from public.product_engagement_events e
      where e.profile_id=o.profile_id and e.problem_id=o.problem_id
        and e.name in ('editor_action','run_completed') and e.created_at >= o.first_open
        and e.created_at < least(o.first_open+interval '7 days',$2))
    or exists (select 1 from public.problem_submissions s
      where s.profile_id=o.profile_id and s.problem_id=o.problem_id
        and s.ingested_at >= o.first_open and s.ingested_at < least(o.first_open+interval '7 days',$2))
    or exists (select 1 from public.learning_run_challenges c
      where c.profile_id=o.profile_id and c.problem_id=o.problem_id
        and c.consumed_at >= o.first_open and c.consumed_at < least(o.first_open+interval '7 days',$2)) followed
  from openers o
)
select problem_id,
       count(*) filter (where sessions>1)::int,
       count(*) filter (where completed)::int,
       count(*) filter (where matured)::int,
       count(*) filter (where matured and not followed)::int
from observed group by problem_id`, w.From, w.To, w.ProblemID, w.Pattern)
	if err != nil {
		return fmt.Errorf("coding opener journeys: %w", err)
	}
	byID := make(map[string]int, len(out.Problems))
	for i := range out.Problems {
		byID[out.Problems[i].ID] = i
	}
	for rows.Next() {
		var id string
		var revisits, completed, matured, abandoned int
		if err = rows.Scan(&id, &revisits, &completed, &matured, &abandoned); err != nil {
			break
		}
		if index, ok := byID[id]; ok {
			out.Problems[index].RevisitUsers = revisits
			out.Problems[index].CompletedOpeners = completed
			out.Problems[index].MaturedOpeners = matured
			out.Problems[index].AbandonedOpeners = abandoned
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("coding opener journeys: %w", err)
	}
	return nil
}
