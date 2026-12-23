package engagement

import (
	"context"
	"fmt"
)

type engagementSessionMetrics struct {
	Created               int     `json:"created"`
	Ended                 int     `json:"ended"`
	SessionsJoined        int     `json:"sessionsJoined"`
	UniqueParticipants    int     `json:"uniqueParticipants"`
	SessionsWithTwoOrMore int     `json:"sessionsWithTwoOrMore"`
	RepeatParticipants    int     `json:"repeatParticipants"`
	AverageEndedMinutes   float64 `json:"averageEndedMinutes"`
}

func (h *Handler) queryEngagementSessions(ctx context.Context, w engagementWindow, out *engagementReport) error {
	if err := h.requirePort("interviews", h.ports.Interviews != nil); err != nil {
		return err
	}
	testIDs, _, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return fmt.Errorf("collaboration session test profiles: %w", err)
	}
	rows, err := h.ports.Interviews.SessionMetrics(ctx, testIDs, w.From, w.To)
	if err != nil {
		return fmt.Errorf("collaboration sessions: %w", err)
	}
	for _, r := range rows {
		if r.Purpose == "study" {
			out.Collaboration = r.Metrics
		} else {
			out.Interviews = r.Metrics
		}
	}
	return nil
}
