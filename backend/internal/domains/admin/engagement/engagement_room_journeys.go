package engagement

import (
	"context"
	"fmt"
	"time"
)

func (h *Handler) queryEngagementRoomJourneys(ctx context.Context, w engagementWindow, out *engagementReport) error {
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	testIDs, _, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("room learning journeys test profiles: %w", err)
	}
	patternProblemIDs, err := h.loadPatternProblemIDs(ctx, w.Pattern)
	if err != nil {
		return fmt.Errorf("room learning journeys pattern catalog: %w", err)
	}
	rows, err := h.db.Pool().Query(ctx, `
with visits as (
  select e.profile_id, e.problem_id, min(e.created_at) first_room
  from platform.product_engagement_events e
  where e.name='room_opened' and e.problem_id<>''
    and e.created_at >= $1 and e.created_at < $2
    and ($3='' or e.problem_id=$3)
    and ($4='' or e.pattern=$4 or e.problem_id = any($5::text[]))
  group by e.profile_id, e.problem_id
)
select v.profile_id::text, v.problem_id, v.first_room,
  exists (select 1 from platform.product_engagement_events e
    where e.profile_id=v.profile_id and e.problem_id=v.problem_id
      and e.name='editor_action' and e.action in ('run','submit')
      and e.created_at > v.first_room and e.created_at < least(v.first_room+interval '7 days',$2)) to_coding
from visits v`, w.From, w.To, w.ProblemID, w.Pattern, patternProblemIDs)
	if err != nil {
		return fmt.Errorf("room learning journeys: %w", err)
	}
	type visit struct {
		profileID, problemID string
		firstRoom            time.Time
		toCoding             bool
	}
	visits := []visit{}
	idSet := map[string]bool{}
	for rows.Next() {
		var v visit
		if err = rows.Scan(&v.profileID, &v.problemID, &v.firstRoom, &v.toCoding); err != nil {
			break
		}
		visits = append(visits, v)
		idSet[v.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("room learning journeys: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("room learning journeys profiles: %w", err)
	}
	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.From, w.To, w.ProblemID)
	if err != nil {
		return fmt.Errorf("room learning journeys solves: %w", err)
	}
	type pair struct{ profileID, problemID string }
	solveTimes := map[pair][]time.Time{}
	for _, s := range solves {
		p := pair{s.ProfileID, s.ProblemID}
		solveTimes[p] = append(solveTimes[p], s.ConsumedAt)
	}
	byID := make(map[string]int, len(out.Rooms))
	for i := range out.Rooms {
		byID[out.Rooms[i].ID] = i
	}
	for _, v := range visits {
		m, ok := meta[v.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		index, ok := byID[v.problemID]
		if !ok {
			continue
		}
		if v.toCoding {
			out.Rooms[index].CodingAfterRoomUsers++
		}
		end := v.firstRoom.Add(7 * 24 * time.Hour)
		if w.To.Before(end) {
			end = w.To
		}
		for _, at := range solveTimes[pair{v.profileID, v.problemID}] {
			if at.After(v.firstRoom) && at.Before(end) {
				out.Rooms[index].VerifiedSolvesAfterRoom++
				break
			}
		}
	}
	return nil
}
