package engagement

import (
	"context"
	"fmt"
)

type engagementFeatureJourney struct {
	Name                string `json:"name"`
	Contexts            int    `json:"contexts"`
	ProblemLinked       int    `json:"problemLinked"`
	LaterAttempts       int    `json:"laterAttempts"`
	LaterVerifiedSolves int    `json:"laterVerifiedSolves"`
	ReturningUsers      int    `json:"returningUsers"`
	CompletedContexts   int    `json:"completedContexts"`
}

type engagementFeatureResource struct {
	Name              string `json:"name"`
	Context           string `json:"context"`
	Action            string `json:"action"`
	ContentID         string `json:"contentId"`
	Uses              int    `json:"uses"`
	Users             int    `json:"users"`
	LaterProblemUsers int    `json:"laterProblemUsers"`
	LaterRunUsers     int    `json:"laterRunUsers"`
}

func (h *Handler) queryEngagementFeatureJourneys(ctx context.Context, w engagementWindow, out *engagementReport) error {
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
with first_use as (
  select e.profile_id,e.session_id,e.name,e.problem_id,e.room_id,e.content_id,
         min(e.created_at) used_at
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $2
    and e.name in ('room_opened','animation_started','dojo_started','similarity_opened',
      'explanation_requested','room_3d_activated','library_viewed','big_o_viewed','alphabet_viewed')
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
    and ($5='' or e.plan_id=$5)
  group by e.profile_id,e.session_id,e.name,e.problem_id,e.room_id,e.content_id
), observed as (
  select f.name,f.problem_id,
    exists (select 1 from public.product_engagement_events e
      where e.profile_id=f.profile_id and e.name='editor_action' and e.action in ('run','submit')
        and e.created_at > f.used_at and e.created_at < $2
        and ((f.problem_id<>'' and e.problem_id=f.problem_id and e.created_at < f.used_at+interval '7 days')
          or (f.problem_id='' and e.session_id=f.session_id and e.created_at < f.used_at+interval '1 hour'))) attempted,
    exists (select 1 from public.learning_run_challenges c
      where f.problem_id<>'' and c.profile_id=f.profile_id and c.problem_id=f.problem_id
        and c.consumed_at > f.used_at and c.consumed_at < least(f.used_at+interval '7 days',$2)) solved,
    exists (select 1 from public.product_engagement_events e
      where e.profile_id=f.profile_id and e.session_id=f.session_id
        and e.name=case when f.name='animation_started' then 'animation_completed'
                        when f.name='dojo_started' then 'dojo_completed' else '' end
        and (f.problem_id='' or e.problem_id=f.problem_id)
        and e.created_at >= f.used_at and e.created_at < $2) completed
  from first_use f
), repeat_users as (
  select name,count(*)::int users from (
    select name,profile_id from first_use group by name,profile_id
    having count(distinct session_id)>1
  ) r group by name
)
select o.name,count(*)::int,count(*) filter (where o.problem_id<>'')::int,
       count(*) filter (where o.attempted)::int,count(*) filter (where o.solved)::int,
       count(*) filter (where o.completed)::int,
       coalesce(max(r.users),0)::int
from observed o left join repeat_users r on r.name=o.name
group by o.name order by 2 desc,o.name`, w.From, w.To, w.ProblemID, w.Pattern, w.PlanID)
	if err != nil {
		return fmt.Errorf("feature follow-up journeys: %w", err)
	}
	for rows.Next() {
		var x engagementFeatureJourney
		if err = rows.Scan(&x.Name, &x.Contexts, &x.ProblemLinked,
			&x.LaterAttempts, &x.LaterVerifiedSolves, &x.CompletedContexts,
			&x.ReturningUsers); err != nil {
			break
		}
		out.FeatureJourneys = append(out.FeatureJourneys, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("feature follow-up journeys: %w", err)
	}
	rows, err = pool.Query(ctx, `
with observed as (
  select e.name,e.action,
    case when e.name='room_3d_activated' then e.content_id else '' end context,
    case when e.name='room_3d_activated' then e.room_id
         when e.problem_id<>'' then e.problem_id else e.content_id end subject,
    e.profile_id,
    exists (select 1 from public.product_engagement_events next
      where next.profile_id=e.profile_id and next.session_id=e.session_id and next.name='problem_opened'
        and next.created_at>e.created_at and next.created_at<least(e.created_at+interval '1 hour',$2)) later_problem,
    exists (select 1 from public.product_engagement_events next
      where next.profile_id=e.profile_id and next.session_id=e.session_id
        and (next.name='run_completed' or (next.name='editor_action' and next.action in ('run','submit')))
        and next.created_at>e.created_at and next.created_at<least(e.created_at+interval '1 hour',$2)) later_run
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $2
    and e.name in ('room_opened','animation_started','dojo_started','similarity_opened',
      'similar_problem_opened','explanation_requested','room_3d_activated',
      'library_viewed','big_o_viewed','alphabet_viewed')
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
    and ($5='' or e.plan_id=$5)
), counted as (
  select name,context,action,subject,count(*)::int uses,count(distinct profile_id)::int users,
    count(distinct profile_id) filter (where later_problem)::int later_problem_users,
    count(distinct profile_id) filter (where later_run)::int later_run_users
  from observed where subject<>'' group by name,context,action,subject
), ranked as (
  select *,row_number() over (partition by name,context,action order by uses desc,subject) row_rank
  from counted
)
select name,context,action,subject,uses,users,later_problem_users,later_run_users
from ranked where row_rank<=30 order by name,row_rank`, w.From, w.To, w.ProblemID, w.Pattern, w.PlanID)
	if err != nil {
		return fmt.Errorf("feature resource popularity: %w", err)
	}
	for rows.Next() {
		var x engagementFeatureResource
		if err = rows.Scan(&x.Name, &x.Context, &x.Action, &x.ContentID,
			&x.Uses, &x.Users, &x.LaterProblemUsers, &x.LaterRunUsers); err != nil {
			break
		}
		out.FeatureResources = append(out.FeatureResources, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("feature resource popularity: %w", err)
	}
	return nil
}
