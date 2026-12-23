package engagement

import (
	"context"
	"fmt"
)

func (h *Handler) queryEngagementReport(ctx context.Context, w engagementWindow) (engagementReport, error) {
	out := engagementReport{
		Window: w,
		Events: []engagementEventCount{}, Features: []engagementFeatureCount{}, FeatureJourneys: []engagementFeatureJourney{}, FeatureResources: []engagementFeatureResource{}, Problems: []engagementProblem{},
		Rooms: []engagementRoom{}, Plans: []engagementPlan{}, Patterns: []engagementPattern{}, Navigation: []engagementNavigation{},
		Sections: []engagementSection{}, NavigationPaths: []engagementPath{},
		Definitions: map[string]string{
			"activeUsers":    "Signed-in, non-test accounts with consented engagement or server-recorded learning activity in the period.",
			"sessions":       "Distinct signed-in, non-test browser sessions with consented engagement events; duration is the interval between their first and last recorded events.",
			"attempts":       "Learner-reported graded submissions. Only verifiedSolves comes from consumed judge challenges.",
			"retention":      "The preceding period uses the same duration immediately before the selected period.",
			"featureShare":   "Eligible adopters divided by consented active learners with plan access in the selected period. New events record plan at arrival; legacy events use the current plan. Plan catalog changes are not versioned.",
			"eventRetention": "Consented engagement events default to 90-day retention, configurable from 30 to 365 days; older windows may have incomplete event-based measures.",
		},
	}
	pool := h.db.Pool()
	err := pool.QueryRow(ctx, `
with active as (
  select e.profile_id from public.product_engagement_events e where e.created_at >= $1 and e.created_at < $2
  union select d.profile_id from public.learning_activity_days d where d.first_at >= $1 and d.first_at < $2
), previous as (
  select e.profile_id from public.product_engagement_events e where e.created_at >= $3 and e.created_at < $1
  union select d.profile_id from public.learning_activity_days d where d.first_at >= $3 and d.first_at < $1
), sessions as (
  select e.profile_id, e.session_id, min(e.created_at) started, max(e.created_at) ended
  from public.product_engagement_events e
  join public.profiles p on p.id=e.profile_id and not p.is_test and not p.is_anonymous
  where e.created_at >= $1 and e.created_at < $2
  group by e.profile_id, e.session_id
), recent as (
  select e.profile_id, e.created_at occurred_at from public.product_engagement_events e where e.created_at >= $2 - interval '30 days' and e.created_at < $2
  union all select d.profile_id, d.first_at from public.learning_activity_days d where d.first_at >= $2 - interval '30 days' and d.first_at < $2
)
select
 (select count(*) from public.profiles p where not p.is_anonymous and not p.is_test and p.created_at < $2),
 (select count(*) from public.profiles p where not p.is_anonymous and not p.is_test and p.created_at >= $1 and p.created_at < $2),
 (select count(*) from public.profiles p where not p.is_anonymous and not p.is_test and p.created_at >= $3 and p.created_at < $1),
 (select count(*) from active a join public.profiles p on p.id=a.profile_id where not p.is_anonymous and not p.is_test),
 (select count(distinct e.profile_id) from public.product_engagement_events e join public.profiles p on p.id=e.profile_id where not p.is_anonymous and not p.is_test and e.created_at >= $1 and e.created_at < $2),
 (select count(*) from previous a join public.profiles p on p.id=a.profile_id where not p.is_anonymous and not p.is_test),
 (select count(*) from active a join public.profiles p on p.id=a.profile_id where not p.is_anonymous and not p.is_test and p.created_at < $1),
 (select count(distinct r.profile_id) from recent r join public.profiles p on p.id=r.profile_id where not p.is_anonymous and not p.is_test and r.occurred_at >= $2 - interval '1 day'),
 (select count(distinct r.profile_id) from recent r join public.profiles p on p.id=r.profile_id where not p.is_anonymous and not p.is_test and r.occurred_at >= $2 - interval '7 days'),
 (select count(distinct r.profile_id) from recent r join public.profiles p on p.id=r.profile_id where not p.is_anonymous and not p.is_test),
 (select count(*) from sessions),
 coalesce((select avg(extract(epoch from ended-started)/60) from sessions), 0),
 (select count(*) from public.product_engagement_events e join public.profiles p on p.id=e.profile_id where not p.is_test and e.name='sign_in' and e.created_at >= $1 and e.created_at < $2)
`, w.From, w.To, w.PreviousFrom).Scan(
		&out.Overview.RegisteredUsers, &out.Overview.NewUsers, &out.Overview.PreviousNewUsers,
		&out.Overview.ActiveUsers, &out.Overview.ConsentedActiveUsers, &out.Overview.PreviousActiveUsers, &out.Overview.ReturningUsers,
		&out.Overview.DAU, &out.Overview.WAU, &out.Overview.MAU,
		&out.Overview.Sessions, &out.Overview.ObservedSessionMinutes, &out.Overview.Logins,
	)
	if err != nil {
		return out, fmt.Errorf("engagement overview: %w", err)
	}
	if err := h.queryEngagementUserInsights(ctx, w, &out.Overview); err != nil {
		return out, err
	}
	if err := h.queryEngagementTrends(ctx, w, &out); err != nil {
		return out, err
	}
	out.Scheduling, err = h.queryEngagementScheduling(ctx, w)
	if err != nil {
		return out, fmt.Errorf("engagement scheduling: %w", err)
	}
	if err := h.queryEngagementSessions(ctx, w, &out); err != nil {
		return out, err
	}

	rows, err := pool.Query(ctx, `
select e.name, e.feature, e.action, e.outcome, count(*)::int, count(distinct e.profile_id)::int, count(distinct e.session_id)::int
from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $2
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  and ($5='' or e.plan_id=$5)
group by e.name, e.feature, e.action, e.outcome order by 5 desc, 1, 2, 3, 4`,
		w.From, w.To, w.ProblemID, w.Pattern, w.PlanID)
	if err != nil {
		return out, fmt.Errorf("engagement events: %w", err)
	}
	for rows.Next() {
		var x engagementEventCount
		if err = rows.Scan(&x.Name, &x.Feature, &x.Action, &x.Outcome, &x.Uses, &x.Users, &x.Sessions); err != nil {
			break
		}
		out.Events = append(out.Events, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("engagement events: %w", err)
	}
	rows, err = pool.Query(ctx, `
select e.name, coalesce(e.action,'*'), count(*)::int, count(distinct e.profile_id)::int
from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $2
  and ($3='' or e.problem_id=$3)
  and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  and ($5='' or e.plan_id=$5)
group by grouping sets ((e.name,e.action),(e.name)) order by 3 desc`, w.From, w.To, w.ProblemID, w.Pattern, w.PlanID)
	if err != nil {
		return out, fmt.Errorf("engagement features: %w", err)
	}
	for rows.Next() {
		var x engagementFeatureCount
		if err = rows.Scan(&x.Name, &x.Action, &x.Uses, &x.Users); err != nil {
			break
		}
		out.Features = append(out.Features, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("engagement features: %w", err)
	}
	if err := h.queryEngagementFeatureJourneys(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementFeatureEligibility(ctx, w, &out); err != nil {
		return out, err
	}
	rows, err = pool.Query(ctx, `
with selected_pattern as (
 select distinct e.problem_id from public.product_engagement_events e
 where e.pattern=$4 and e.problem_id<>'' and e.created_at >= $1 and e.created_at < $2
 union select pt.problem_id from public.problem_tags pt where pt.tag_id=$4
), opened as (
 select e.problem_id id, count(*)::int opens, count(distinct e.profile_id)::int visitors
 from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
 where not p.is_test and e.name='problem_opened' and e.problem_id<>'' and e.created_at >= $1 and e.created_at < $2
   and ($3='' or e.problem_id=$3) and ($4='' or e.problem_id in (select problem_id from selected_pattern))
 group by e.problem_id
), attempts as (
 select s.problem_id id, count(*)::int attempts,
   count(*) filter (where s.verdict='accepted')::int reported_passes,
   count(*) filter (where s.verdict<>'accepted')::int failed
 from public.problem_submissions s join public.profiles p on p.id=s.profile_id
 where not p.is_test and s.ingested_at >= $1 and s.ingested_at < $2 and ($3='' or s.problem_id=$3)
   and ($4='' or s.problem_id in (select problem_id from selected_pattern))
 group by s.problem_id
), solves as (
 select c.problem_id id, count(distinct c.profile_id)::int solved
 from public.learning_run_challenges c join public.profiles p on p.id=c.profile_id
 where not p.is_test and c.consumed_at >= $1 and c.consumed_at < $2 and ($3='' or c.problem_id=$3)
   and ($4='' or c.problem_id in (select problem_id from selected_pattern))
 group by c.problem_id
)
select coalesce(o.id,a.id,s.id), coalesce(o.opens,0), coalesce(o.visitors,0),
 coalesce(a.attempts,0), coalesce(a.reported_passes,0), coalesce(a.failed,0), coalesce(s.solved,0)
from opened o full join attempts a on a.id=o.id full join solves s on s.id=coalesce(o.id,a.id)
order by coalesce(a.attempts,0) desc, coalesce(o.opens,0) desc, 1`,
		w.From, w.To, w.ProblemID, w.Pattern)
	if err != nil {
		return out, fmt.Errorf("engagement problems: %w", err)
	}
	for rows.Next() {
		var x engagementProblem
		if err = rows.Scan(&x.ID, &x.Opens, &x.UniqueVisitors, &x.Attempts, &x.ReportedPasses, &x.FailedAttempts, &x.VerifiedSolves); err != nil {
			break
		}
		out.Problems = append(out.Problems, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("engagement problems: %w", err)
	}
	if err := h.queryEngagementCodingInsights(ctx, w, &out); err != nil {
		return out, err
	}

	rows, err = pool.Query(ctx, `
with catalog as (
  select distinct s.item_id id from public.memory_room_specs s
  join public.items i on i.id=s.item_id and i.published_at is not null and i.archived_at is null
  where ($3='' or s.item_id=$3)
    and ($4='' or exists (select 1 from public.problem_tags pt where pt.problem_id=s.item_id and pt.tag_id=$4))
), observed as (
  select e.problem_id id, max(e.room_id) scene_id,
    count(*) filter (where e.name='room_opened')::int visits,
    count(distinct e.profile_id) filter (where e.name='room_opened')::int visitors,
    (count(*) filter (where e.name='room_opened') - count(distinct e.profile_id) filter (where e.name='room_opened'))::int repeats,
    count(*) filter (where e.name='room_interaction')::int interactions
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.problem_id<>'' and e.created_at >= $1 and e.created_at < $2
    and e.name in ('room_opened','room_interaction')
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  group by e.problem_id
)
select coalesce(c.id,o.id),coalesce(o.scene_id,''),coalesce(o.visits,0),coalesce(o.visitors,0),
       coalesce(o.repeats,0),coalesce(o.interactions,0)
from catalog c full join observed o on o.id=c.id
order by coalesce(o.visitors,0) desc,coalesce(o.visits,0) desc,coalesce(c.id,o.id)`, w.From, w.To, w.ProblemID, w.Pattern)
	if err != nil {
		return out, fmt.Errorf("engagement rooms: %w", err)
	}
	for rows.Next() {
		var x engagementRoom
		if err = rows.Scan(&x.ID, &x.SceneID, &x.Visits, &x.UniqueVisitors, &x.RepeatVisits, &x.Interactions); err != nil {
			break
		}
		out.Rooms = append(out.Rooms, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("engagement rooms: %w", err)
	}
	if err := h.queryEngagementRoomJourneys(ctx, w, &out); err != nil {
		return out, err
	}

	if err := h.queryEngagementPlans(ctx, w, &out); err != nil {
		return out, err
	}

	rows, err = pool.Query(ctx, `
with pattern_events as (
  select e.profile_id,e.name,e.action,e.pattern
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and e.pattern<>'' and e.created_at >= $1 and e.created_at < $2
    and ($3='' or e.pattern=$3) and ($4='' or e.problem_id=$4)
  union all
  select e.profile_id,e.name,e.action,pt.tag_id
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  join public.problem_tags pt on pt.problem_id=e.problem_id
  where not p.is_test and e.pattern='' and e.created_at >= $1 and e.created_at < $2
    and pt.tag_id=any(array['bfs','dfs','2-coloring','union-find','topological-sort',
      'shortest-path','dijkstra','mst','binary-search','two-pointers','sliding-window',
      'sorting','dp','greedy','backtracking']::text[])
    and ($3='' or pt.tag_id=$3) and ($4='' or e.problem_id=$4)
)
select pattern, count(distinct profile_id)::int,
 count(*) filter (where name='problem_opened')::int,
 count(*) filter (where name='editor_action' and action in ('run','submit'))::int
from pattern_events group by pattern order by 2 desc, 3 desc, 1`, w.From, w.To, w.Pattern, w.ProblemID)
	if err != nil {
		return out, fmt.Errorf("engagement patterns: %w", err)
	}
	for rows.Next() {
		var x engagementPattern
		if err = rows.Scan(&x.ID, &x.Users, &x.Opens, &x.Attempts); err != nil {
			break
		}
		out.Patterns = append(out.Patterns, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("engagement patterns: %w", err)
	}

	rows, err = pool.Query(ctx, `
with path as (
 select e.profile_id, e.session_id, e.section as target,
 lag(e.section) over (partition by e.profile_id,e.session_id order by e.created_at,e.id) as source
 from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
 where not p.is_test and e.name='screen_view' and e.section<>'' and e.created_at >= $1 and e.created_at < $2
)
select source, target, count(distinct profile_id)::int, count(*)::int
from path where source is not null and source<>target
group by source,target order by 4 desc, 1,2 limit 30`, w.From, w.To)
	if err != nil {
		return out, fmt.Errorf("engagement navigation: %w", err)
	}
	for rows.Next() {
		var x engagementNavigation
		if err = rows.Scan(&x.From, &x.To, &x.Users, &x.Moves); err != nil {
			break
		}
		out.Navigation = append(out.Navigation, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return out, fmt.Errorf("engagement navigation: %w", err)
	}
	if err := h.queryEngagementNavigationDetail(ctx, w, &out); err != nil {
		return out, err
	}
	out.Feedback, err = h.queryFeedbackAnalysis(ctx, w)
	if err != nil {
		return out, err
	}
	out.Email, err = h.queryEngagementEmailMetrics(ctx, w)
	if err != nil {
		return out, err
	}
	if err := h.queryEngagementJourneys(ctx, w, &out); err != nil {
		return out, err
	}
	if err := h.queryEngagementMonetization(ctx, w, &out); err != nil {
		return out, err
	}
	return out, nil
}
