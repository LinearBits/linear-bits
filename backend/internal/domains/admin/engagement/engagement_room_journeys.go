package engagement

import (
	"context"
	"fmt"
)

func (h *Handler) queryEngagementRoomJourneys(ctx context.Context, w engagementWindow, out *engagementReport) error {
	rows, err := h.db.Pool().Query(ctx, `
with visits as (
  select e.profile_id,e.problem_id,min(e.created_at) first_room
  from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
  where not p.is_test and not p.is_anonymous and e.name='room_opened' and e.problem_id<>''
    and e.created_at >= $1 and e.created_at < $2
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or exists (select 1 from public.problem_tags pt where pt.problem_id=e.problem_id and pt.tag_id=$4))
  group by e.profile_id,e.problem_id
), observed as (
  select v.problem_id,
    exists (select 1 from public.product_engagement_events e
      where e.profile_id=v.profile_id and e.problem_id=v.problem_id
        and e.name='editor_action' and e.action in ('run','submit')
        and e.created_at > v.first_room and e.created_at < least(v.first_room+interval '7 days',$2)) to_coding,
    exists (select 1 from public.learning_run_challenges c
      where c.profile_id=v.profile_id and c.problem_id=v.problem_id
        and c.consumed_at > v.first_room and c.consumed_at < least(v.first_room+interval '7 days',$2)) to_solve
  from visits v
)
select problem_id,count(*) filter (where to_coding)::int,count(*) filter (where to_solve)::int
from observed group by problem_id`, w.From, w.To, w.ProblemID, w.Pattern)
	if err != nil {
		return fmt.Errorf("room learning journeys: %w", err)
	}
	byID := make(map[string]int, len(out.Rooms))
	for i := range out.Rooms {
		byID[out.Rooms[i].ID] = i
	}
	for rows.Next() {
		var id string
		var coding, solves int
		if err = rows.Scan(&id, &coding, &solves); err != nil {
			break
		}
		if index, ok := byID[id]; ok {
			out.Rooms[index].CodingAfterRoomUsers = coding
			out.Rooms[index].VerifiedSolvesAfterRoom = solves
		}
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("room learning journeys: %w", err)
	}
	return nil
}
