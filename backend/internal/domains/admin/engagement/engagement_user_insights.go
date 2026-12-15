package engagement

import (
	"context"
	"fmt"
)

func (h *Handler) queryEngagementUserInsights(ctx context.Context, w engagementWindow, out *engagementOverview) error {
	err := h.db.Pool().QueryRow(ctx, `
with current_active as (
  select e.profile_id from public.product_engagement_events e where e.created_at >= $1 and e.created_at < $2
  union select d.profile_id from public.learning_activity_days d where d.first_at >= $1 and d.first_at < $2
), previous_active as (
  select e.profile_id from public.product_engagement_events e where e.created_at >= $3 and e.created_at < $1
  union select d.profile_id from public.learning_activity_days d where d.first_at >= $3 and d.first_at < $1
), recent_active as (
  select e.profile_id from public.product_engagement_events e where e.created_at >= $2::timestamptz - interval '30 days' and e.created_at < $2
  union select d.profile_id from public.learning_activity_days d where d.first_at >= $2::timestamptz - interval '30 days' and d.first_at < $2
)
select
  (select count(*)::int from current_active c join previous_active a on a.profile_id=c.profile_id
     join public.profiles p on p.id=c.profile_id where not p.is_anonymous and not p.is_test),
  (select count(*)::int from public.profiles p where not p.is_anonymous and not p.is_test
     and p.created_at < $2::timestamptz - interval '30 days'
     and not exists (select 1 from recent_active a where a.profile_id=p.id)),
  (select count(*)::int from (
    select d.profile_id from public.learning_activity_days d
    join public.profiles p on p.id=d.profile_id
    where not p.is_anonymous and not p.is_test and d.kind='run'
      and d.first_at >= $1 and d.first_at < $2
    group by d.profile_id having count(distinct d.day) >= 2
  ) consistent),
  (select count(*)::int from public.profiles p
    where not p.is_anonymous and not p.is_test and p.created_at >= $1 and p.created_at < $2
      and (exists (select 1 from public.product_engagement_events e where e.profile_id=p.id
        and e.created_at >= p.created_at + interval '1 day' and e.created_at < $2)
        or exists (select 1 from public.learning_activity_days d where d.profile_id=p.id
        and d.first_at >= p.created_at + interval '1 day' and d.first_at < $2)))
`, w.From, w.To, w.PreviousFrom).Scan(
		&out.RetainedUsers, &out.InactiveUsers30D, &out.ConsistentPracticeUsers, &out.SignupReturners,
	)
	if err != nil {
		return fmt.Errorf("engagement user insights: %w", err)
	}
	if out.ConsentedActiveUsers > 0 {
		out.SessionsPerConsentedUser = float64(out.Sessions) / float64(out.ConsentedActiveUsers)
		out.LoginsPerConsentedUser = float64(out.Logins) / float64(out.ConsentedActiveUsers)
	}
	return nil
}
