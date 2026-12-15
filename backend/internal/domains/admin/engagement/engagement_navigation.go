package engagement

import (
	"context"
	"fmt"
)

type engagementSection struct {
	ID            string `json:"id"`
	Visitors      int    `json:"visitors"`
	Views         int    `json:"views"`
	Entrances     int    `json:"entrances"`
	FirstObserved int    `json:"firstObserved"`
	LastObserved  int    `json:"lastObserved"`
	CodingAfter   int    `json:"codingAfter"`
}

type engagementPath struct {
	First  string `json:"first"`
	Second string `json:"second"`
	Third  string `json:"third"`
	Users  int    `json:"users"`
	Paths  int    `json:"paths"`
}

func (h *Handler) queryEngagementNavigationDetail(ctx context.Context, w engagementWindow, out *engagementReport) error {
	pool := h.db.Pool()
	rows, err := pool.Query(ctx, `
with screens as (
  select e.id,e.profile_id,e.session_id,e.section,e.created_at,
    row_number() over (partition by e.profile_id,e.session_id order by e.created_at,e.id) first_rank,
    row_number() over (partition by e.profile_id,e.session_id order by e.created_at desc,e.id desc) last_rank
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.name='screen_view' and e.section<>''
    and e.created_at >= $1 and e.created_at < $2
), coded as (
  select s.id from screens s where exists (
    select 1 from public.product_engagement_events e
    where e.profile_id=s.profile_id and e.session_id=s.session_id
      and e.created_at>s.created_at and e.created_at<=s.created_at+interval '1 hour'
      and (e.name='run_completed' or (e.name='editor_action' and e.action in ('run','submit')))
  )
), discovered as (
  select s.id from screens s where not exists (
    select 1 from public.product_engagement_events previous
    where previous.profile_id=s.profile_id and previous.name='screen_view'
      and previous.section=s.section and previous.created_at<s.created_at
  )
)
select s.section,count(distinct s.profile_id)::int,count(*)::int,
  count(*) filter (where s.first_rank=1)::int,
  count(distinct s.profile_id) filter (where d.id is not null)::int,
  count(*) filter (where s.last_rank=1)::int,
  count(distinct s.profile_id) filter (where c.id is not null)::int
from screens s left join coded c on c.id=s.id left join discovered d on d.id=s.id
group by s.section order by 2 desc,3 desc,1`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("navigation sections: %w", err)
	}
	for rows.Next() {
		var x engagementSection
		if err = rows.Scan(&x.ID, &x.Visitors, &x.Views, &x.Entrances,
			&x.FirstObserved, &x.LastObserved, &x.CodingAfter); err != nil {
			break
		}
		out.Sections = append(out.Sections, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("navigation sections: %w", err)
	}
	rows, err = pool.Query(ctx, `
with ordered as (
  select e.profile_id,e.session_id,e.section first,
    lead(e.section) over (partition by e.profile_id,e.session_id order by e.created_at,e.id) next_section,
    lead(e.section,2) over (partition by e.profile_id,e.session_id order by e.created_at,e.id) third_section
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.name='screen_view' and e.section<>''
    and e.created_at >= $1 and e.created_at < $2
)
select first,next_section,third_section,count(distinct profile_id)::int,count(*)::int
from ordered where next_section is not null and third_section is not null
group by first,next_section,third_section order by 5 desc,1,2,3 limit 30`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("navigation paths: %w", err)
	}
	for rows.Next() {
		var x engagementPath
		if err = rows.Scan(&x.First, &x.Second, &x.Third, &x.Users, &x.Paths); err != nil {
			break
		}
		out.NavigationPaths = append(out.NavigationPaths, x)
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("navigation paths: %w", err)
	}
	return nil
}
