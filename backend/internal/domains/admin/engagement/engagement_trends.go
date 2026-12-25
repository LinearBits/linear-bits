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
	if err := h.requirePort("learning", h.ports.Learning != nil); err != nil {
		return err
	}
	testIDs, _, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("engagement trends test profiles: %w", err)
	}
	rows, err := h.db.Pool().Query(ctx, `
select
 e.profile_id::text,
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
from platform.product_engagement_events e
where e.created_at >= $1 and e.created_at < $3
group by e.profile_id`,
		w.PreviousFrom, w.From, w.To)
	if err != nil {
		return fmt.Errorf("engagement trends: %w", err)
	}
	type trendRow struct {
		profileID     string
		runs, prevRun int
		room, prevRm  int
		feat, prevFt  int
	}
	list := []trendRow{}
	idSet := map[string]bool{}
	for rows.Next() {
		var r trendRow
		if err = rows.Scan(&r.profileID, &r.runs, &r.prevRun, &r.room, &r.prevRm, &r.feat, &r.prevFt); err != nil {
			break
		}
		list = append(list, r)
		idSet[r.profileID] = true
	}
	if err == nil {
		err = rows.Err()
	}
	rows.Close()
	if err != nil {
		return fmt.Errorf("engagement trends: %w", err)
	}
	meta, err := h.loadProfileMetaMap(ctx, idSet)
	if err != nil {
		return fmt.Errorf("engagement trends profiles: %w", err)
	}
	for _, r := range list {
		m, ok := meta[r.profileID]
		if !ok || m.IsTest || m.IsAnonymous {
			continue
		}
		out.Trends.CodeRuns += r.runs
		out.Trends.PreviousCodeRuns += r.prevRun
		out.Trends.RoomVisits += r.room
		out.Trends.PreviousRoomVisits += r.prevRm
		out.Trends.FeatureActivations += r.feat
		out.Trends.PreviousActivations += r.prevFt
	}

	solves, err := h.ports.Learning.VerifiedSolves(ctx, testIDs, w.PreviousFrom, w.To, "")
	if err != nil {
		return fmt.Errorf("verified solve trends: %w", err)
	}
	type solveKey struct{ profileID, problemID string }
	currSolves := map[solveKey]bool{}
	prevSolves := map[solveKey]bool{}
	for _, s := range solves {
		k := solveKey{profileID: s.ProfileID, problemID: s.ProblemID}
		if !s.ConsumedAt.Before(w.From) {
			currSolves[k] = true
		} else {
			prevSolves[k] = true
		}
	}
	out.Trends.VerifiedSolves = len(currSolves)
	out.Trends.PreviousVerifiedSolves = len(prevSolves)
	return nil
}
