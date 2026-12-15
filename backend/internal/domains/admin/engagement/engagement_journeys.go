package engagement

import (
	"context"
	"fmt"
	"time"
)

type engagementDay struct {
	Day            string `json:"day"`
	ActiveUsers    int    `json:"activeUsers"`
	NewUsers       int    `json:"newUsers"`
	VerifiedSolves int    `json:"verifiedSolves"`
	Feedback       int    `json:"feedback"`
}

type engagementFunnelStep struct {
	Step  string `json:"step"`
	Users int    `json:"users"`
}

type engagementCohort struct {
	Week         string `json:"week"`
	Users        int    `json:"users"`
	FirstRun7d   *int   `json:"firstRun7d"`
	FirstSolve7d *int   `json:"firstSolve7d"`
	Week1        *int   `json:"week1"`
	Week2        *int   `json:"week2"`
	Week3        *int   `json:"week3"`
}

func (h *Handler) queryEngagementJourneys(ctx context.Context, w engagementWindow, out *engagementReport) error {
	out.Daily, out.Funnel, out.Cohorts = []engagementDay{}, []engagementFunnelStep{}, []engagementCohort{}
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
with calendar as (
  -- UTC days, like every bucket below; date_trunc on a timestamptz would use the session zone.
  select generate_series(date_trunc('day',$1::timestamptz at time zone 'UTC'),
    date_trunc('day',($2::timestamptz - interval '1 microsecond') at time zone 'UTC'), interval '1 day')::date as day
), activity as (
  select (e.created_at at time zone 'UTC')::date as day, e.profile_id
  from public.product_engagement_events e where e.created_at >= $1 and e.created_at < $2
  union
  select d.day, d.profile_id from public.learning_activity_days d
  where d.first_at >= $1 and d.first_at < $2
), active as (
  select a.day, count(distinct a.profile_id)::int n
  from activity a join public.profiles p on p.id=a.profile_id
  where not p.is_test and not p.is_anonymous group by a.day
), signups as (
  select (p.created_at at time zone 'UTC')::date as day, count(*)::int n
  from public.profiles p where not p.is_test and not p.is_anonymous
    and p.created_at >= $1 and p.created_at < $2 group by 1
), solves as (
  select (c.consumed_at at time zone 'UTC')::date as day, count(distinct (c.profile_id,c.problem_id))::int n
  from public.learning_run_challenges c join public.profiles p on p.id=c.profile_id
  where not p.is_test and c.consumed_at >= $1 and c.consumed_at < $2 group by 1
), feedback as (
  select (f.created_at at time zone 'UTC')::date as day, count(*)::int n
  from crm_ops.tickets f where f.ticket_origin = 'product_feedback' and not f.is_internal and f.created_at >= $1 and f.created_at < $2 group by 1
)
select c.day, coalesce(a.n,0), coalesce(s.n,0), coalesce(v.n,0), coalesce(f.n,0)
from calendar c left join active a using (day) left join signups s using (day)
left join solves v using (day) left join feedback f using (day) order by c.day`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement daily: %w", err)
	}
	for rows.Next() {
		var x engagementDay
		var day time.Time
		if err = rows.Scan(&day, &x.ActiveUsers, &x.NewUsers, &x.VerifiedSolves, &x.Feedback); err != nil {
			break
		}
		x.Day = day.Format("2006-01-02")
		out.Daily = append(out.Daily, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement daily: %w", err)
	}
	var roomViewed, roomAnswered, doneViewed, appEntry, firstProblem, firstRun, firstSolve int
	err = pool.QueryRow(ctx, `
with entrants as (
  select e.profile_id,min(e.created_at) at
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and e.name='onboarding_step_view' and e.action='room'
    and e.created_at >= $1 and e.created_at < $2
  group by e.profile_id
)
select count(*)::int, count(room_done.at)::int, count(done_view.at)::int,
       count(app_entry.at)::int, count(first_problem.at)::int,
       count(first_run.at)::int, count(first_solve.at)::int
from entrants entrant
left join lateral (
  select min(e.created_at) at from public.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='onboarding_room_complete'
    and e.created_at >= entrant.at and e.created_at < $2
) room_done on true
left join lateral (
  select min(e.created_at) at from public.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='onboarding_step_view' and e.action='done'
    and e.created_at >= room_done.at and e.created_at < $2
) done_view on true
left join lateral (
  select min(e.created_at) at from public.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='screen_view' and e.section not in ('','onboarding')
    and e.created_at >= done_view.at and e.created_at < $2
) app_entry on true
left join lateral (
  select min(e.created_at) at from public.product_engagement_events e
  where e.profile_id=entrant.profile_id and e.name='problem_opened'
    and e.created_at >= app_entry.at and e.created_at < $2
) first_problem on true
left join lateral (
  select min(d.first_at) at from public.learning_activity_days d
  where d.profile_id=entrant.profile_id and d.kind='run' and d.first_at >= first_problem.at and d.first_at < $2
) first_run on true
left join lateral (
  select min(c.consumed_at) at from public.learning_run_challenges c
  where c.profile_id=entrant.profile_id and c.consumed_at >= first_run.at and c.consumed_at < $2
) first_solve on true
`, w.From, w.To).Scan(
		&roomViewed, &roomAnswered, &doneViewed, &appEntry, &firstProblem, &firstRun, &firstSolve,
	)
	if err != nil {
		return fmt.Errorf("engagement funnel: %w", err)
	}
	out.Funnel = []engagementFunnelStep{
		{Step: "Onboarding room viewed", Users: roomViewed},
		{Step: "Room recall answered", Users: roomAnswered},
		{Step: "Finish screen viewed", Users: doneViewed},
		{Step: "Entered app", Users: appEntry},
		{Step: "First problem opened", Users: firstProblem},
		{Step: "First code run", Users: firstRun},
		{Step: "First verified solve", Users: firstSolve},
	}
	rows, err = pool.Query(ctx, `
with cohort as (
  select p.id,p.created_at,date_trunc('week', p.created_at at time zone 'UTC')::date as week
  from public.profiles p where not p.is_test and not p.is_anonymous
    and p.created_at >= $1::timestamptz - interval '7 weeks' and p.created_at < $2
), activity as (
  select e.profile_id, (e.created_at at time zone 'UTC')::date as day
  from public.product_engagement_events e where e.created_at >= $1::timestamptz - interval '7 weeks' and e.created_at < $2
  union
  select d.profile_id, d.day from public.learning_activity_days d
  where d.day >= ($1::timestamptz - interval '7 weeks')::date and d.first_at < $2
)
select c.week, count(distinct c.id)::int,
 case when c.week + 14 <= ($2::timestamptz at time zone 'UTC')::date then count(distinct c.id) filter (where activation.ran)::int end,
 case when c.week + 14 <= ($2::timestamptz at time zone 'UTC')::date then count(distinct c.id) filter (where activation.solved)::int end,
 case when c.week + 14 <= ($2::timestamptz at time zone 'UTC')::date then count(distinct c.id) filter (where a.day >= c.week+7 and a.day < c.week+14)::int end,
 case when c.week + 21 <= ($2::timestamptz at time zone 'UTC')::date then count(distinct c.id) filter (where a.day >= c.week+14 and a.day < c.week+21)::int end,
 case when c.week + 28 <= ($2::timestamptz at time zone 'UTC')::date then count(distinct c.id) filter (where a.day >= c.week+21 and a.day < c.week+28)::int end
from cohort c left join activity a on a.profile_id=c.id and a.day >= c.week and a.day < c.week+28
left join lateral (
  select
    exists (select 1 from public.learning_activity_days d where d.profile_id=c.id and d.kind='run'
      and d.first_at >= c.created_at and d.first_at < least(c.created_at+interval '7 days',$2)) ran,
    exists (select 1 from public.learning_run_challenges v where v.profile_id=c.id
      and v.consumed_at >= c.created_at and v.consumed_at < least(c.created_at+interval '7 days',$2)) solved
) activation on true
group by c.week order by c.week desc limit 12`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement cohorts: %w", err)
	}
	for rows.Next() {
		var x engagementCohort
		var week time.Time
		if err = rows.Scan(&week, &x.Users, &x.FirstRun7d, &x.FirstSolve7d,
			&x.Week1, &x.Week2, &x.Week3); err != nil {
			break
		}
		x.Week = week.Format("2006-01-02")
		out.Cohorts = append(out.Cohorts, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement cohorts: %w", err)
	}
	return nil
}
