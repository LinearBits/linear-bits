package engagement

import (
	"context"
	"fmt"
)

type engagementTrends struct {
	CodeRuns               int `json:"codeRuns"`
	PreviousCodeRuns       int `json:"previousCodeRuns"`
	RoomVisits             int `json:"roomVisits"`
	PreviousRoomVisits     int `json:"previousRoomVisits"`
	FeatureActivations     int `json:"featureActivations"`
	PreviousActivations    int `json:"previousActivations"`
	VerifiedSolves         int `json:"verifiedSolves"`
	PreviousVerifiedSolves int `json:"previousVerifiedSolves"`
}

func (h *Handler) queryEngagementTrends(ctx context.Context, w engagementWindow, out *engagementReport) error {
	err := h.db.Pool().QueryRow(ctx, `
select
 count(*) filter (where e.name='run_completed' and e.created_at >= $2)::int,
 count(*) filter (where e.name='run_completed' and e.created_at < $2)::int,
 count(*) filter (where e.name='room_opened' and e.created_at >= $2)::int,
 count(*) filter (where e.name='room_opened' and e.created_at < $2)::int,
 count(*) filter (where e.name in ('animation_started','dojo_started','similarity_opened',
   'explanation_requested','room_3d_activated','library_viewed','big_o_viewed','alphabet_viewed')
   and e.created_at >= $2)::int,
 count(*) filter (where e.name in ('animation_started','dojo_started','similarity_opened',
   'explanation_requested','room_3d_activated','library_viewed','big_o_viewed','alphabet_viewed')
   and e.created_at < $2)::int
from public.product_engagement_events e join public.profiles p on p.id=e.profile_id
where not p.is_test and not p.is_anonymous and e.created_at >= $1 and e.created_at < $3`,
		w.PreviousFrom, w.From, w.To).Scan(
		&out.Trends.CodeRuns, &out.Trends.PreviousCodeRuns,
		&out.Trends.RoomVisits, &out.Trends.PreviousRoomVisits,
		&out.Trends.FeatureActivations, &out.Trends.PreviousActivations,
	)
	if err != nil {
		return fmt.Errorf("engagement trends: %w", err)
	}
	err = h.db.Pool().QueryRow(ctx, `
select count(distinct (c.profile_id,c.problem_id)) filter (where c.consumed_at >= $2)::int,
       count(distinct (c.profile_id,c.problem_id)) filter (where c.consumed_at < $2)::int
from public.learning_run_challenges c join public.profiles p on p.id=c.profile_id
where not p.is_test and c.consumed_at >= $1 and c.consumed_at < $3`,
		w.PreviousFrom, w.From, w.To).Scan(
		&out.Trends.VerifiedSolves, &out.Trends.PreviousVerifiedSolves,
	)
	if err != nil {
		return fmt.Errorf("verified solve trends: %w", err)
	}
	return nil
}
