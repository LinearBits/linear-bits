package engagement

import (
	"context"
	"fmt"
)

func (h *Handler) queryEngagementPlans(ctx context.Context, w engagementWindow, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
with plans as (
  select p.id,p.owner_profile_id,p.source_template_id,p.created_at,p.updated_at,
         count(i.item_id)::int item_count,
         count(i.item_id) filter (where i.completed)::int completed_items
  from public.prep_plans p
  join public.profiles owner on owner.id=p.owner_profile_id and not owner.is_test and not owner.is_anonymous
  left join public.prep_plan_items i on i.plan_id=p.id
  where p.source_template_id is not null and p.created_at < $2
    and ($3='' or p.source_template_id=$3 or p.id::text=$3)
  group by p.id
), event_counts as (
  select p.source_template_id,
    count(*) filter (where e.name='plan_viewed')::int detail_views,
    count(*) filter (where e.name='plan_run_started')::int run_starts,
    count(*) filter (where e.name='plan_run_finished')::int run_finishes,
    count(distinct (e.profile_id,e.plan_id,e.problem_id)) filter (where e.name='plan_item_completed')::int item_completions
  from public.product_engagement_events e join plans p on p.id::text=e.plan_id
  where e.created_at >= $1 and e.created_at < $2
    and e.name in ('plan_viewed','plan_run_started','plan_run_finished','plan_item_completed')
  group by p.source_template_id
), template_views as (
  select e.plan_id template_id,count(*)::int views,count(distinct e.profile_id)::int viewers
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and e.name='plan_template_viewed'
    and e.created_at >= $1 and e.created_at < $2
  group by e.plan_id
), returners as (
  select x.source_template_id,count(*)::int users from (
    select p.source_template_id,e.profile_id
    from public.product_engagement_events e join plans p on p.id::text=e.plan_id
    where e.name='plan_run_started' and e.created_at >= $1 and e.created_at < $2
    group by p.source_template_id,e.profile_id having count(distinct e.session_id)>1
  ) x group by x.source_template_id
), solves as (
  select p.source_template_id,count(distinct (p.owner_profile_id,i.item_id))::int verified_problems
  from plans p join public.prep_plan_items i on i.plan_id=p.id
  join public.learning_run_challenges c on c.profile_id=p.owner_profile_id and c.problem_id=i.item_id
    and c.consumed_at >= greatest(p.created_at,$1::timestamptz) and c.consumed_at < $2
  group by p.source_template_id
)
select t.id,t.title,
       coalesce(max(tv.views),0)::int,coalesce(max(tv.viewers),0)::int,
       coalesce(max(ec.detail_views),0)::int,
       count(distinct p.owner_profile_id) filter (where p.created_at >= $1 and p.created_at < $2)::int,
       count(distinct p.owner_profile_id) filter (where p.updated_at >= $1 and p.updated_at < $2 and p.completed_items<p.item_count)::int,
       count(*) filter (where p.item_count>0 and p.completed_items=p.item_count)::int,
       coalesce(sum(p.completed_items),0)::int,
       coalesce(max(s.verified_problems),0)::int,
       coalesce(avg(case when p.item_count>0 then p.completed_items::float8/p.item_count*100 end),0)::float8,
       count(distinct p.owner_profile_id) filter (where p.item_count>0 and p.completed_items<p.item_count
         and p.updated_at < $2::timestamptz - interval '30 days'
         and p.created_at < $2::timestamptz - interval '30 days')::int,
       count(distinct p.owner_profile_id)::int,
       coalesce(max(ec.run_starts),0)::int,coalesce(max(ec.run_finishes),0)::int,
       coalesce(max(ec.item_completions),0)::int,coalesce(max(ret.users),0)::int
from public.plan_templates t left join plans p on p.source_template_id=t.id
left join event_counts ec on ec.source_template_id=t.id
left join template_views tv on tv.template_id=t.id
left join returners ret on ret.source_template_id=t.id
left join solves s on s.source_template_id=t.id
where t.published_at is not null and t.archived_at is null
  and ($3='' or t.id=$3 or p.id::text=$3)
group by t.id,t.title
order by 6 desc,3 desc,1`, w.From, w.To, w.PlanID)
	if err != nil {
		return fmt.Errorf("learning plans: %w", err)
	}
	for rows.Next() {
		var x engagementPlan
		if err = rows.Scan(&x.ID, &x.Title, &x.Views, &x.Viewers, &x.DetailViews, &x.Starts,
			&x.ActiveFollowers, &x.Completions, &x.CompletedItems, &x.VerifiedPlanProblems, &x.AverageProgressPct,
			&x.AbandonedFollowers, &x.Users, &x.RunStarts, &x.RunFinishes,
			&x.ItemCompletionsInPeriod, &x.ReturningFollowers); err != nil {
			break
		}
		out.Plans = append(out.Plans, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("learning plans: %w", err)
	}
	return nil
}
