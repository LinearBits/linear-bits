package engagement

import (
	"context"
	"fmt"
)

func (h *Handler) queryEngagementFeatureEligibility(ctx context.Context, w engagementWindow, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
with feature(name,entitlement) as (values
  ('room_opened','problem_scenes'),('animation_started','learn'),
  ('dojo_started','dojo'),('similarity_opened','learn'),
  ('explanation_requested','learn'),('room_3d_activated','problem_scenes'),
  ('collaboration_started','canvas'),('interview_started','canvas'),
  ('schedule_viewed','scheduling'),('library_viewed','learn'),
  ('big_o_viewed','learn'),('alphabet_viewed','memorization')
), active as (
  select distinct e.profile_id,e.name,pc.id plan_id
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  join public.plan_catalog pc on pc.id=coalesce(nullif(e.plan_id_at_event,''),p.plan_id)
  where e.created_at >= $1 and e.created_at < $2 and not p.is_test and not p.is_anonymous
)
select f.name,
  count(distinct a.profile_id)::int eligible_users,
  count(distinct a.profile_id) filter (where a.name=f.name)::int eligible_adopters
from feature f left join public.plan_catalog pc on f.entitlement=any(pc.features)
left join active a on a.plan_id=pc.id
group by f.name`, w.From, w.To)
	if err != nil {
		return fmt.Errorf("feature eligibility: %w", err)
	}
	for rows.Next() {
		var name string
		var eligible, adopters int
		if err = rows.Scan(&name, &eligible, &adopters); err != nil {
			break
		}
		found := false
		for i := range out.Features {
			if out.Features[i].Name == name {
				out.Features[i].EligibleUsers = eligible
				out.Features[i].EligibleAdopters = adopters
				if out.Features[i].Action == "*" {
					found = true
				}
			}
		}
		if !found {
			out.Features = append(out.Features, engagementFeatureCount{Name: name, Action: "*", EligibleUsers: eligible, EligibleAdopters: adopters})
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("feature eligibility: %w", err)
	}
	return nil
}
