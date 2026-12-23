package engagement

import (
	"context"
	"fmt"
	"time"
)

func (h *Handler) queryEngagementScheduling(ctx context.Context, w engagementWindow) (engagementScheduling, error) {
	if err := h.requirePort("scheduling", h.ports.Scheduling != nil); err != nil {
		return engagementScheduling{}, err
	}
	testIDs, _, err := h.loadTestProfileIDs(ctx)
	if err != nil {
		return engagementScheduling{}, fmt.Errorf("engagement scheduling test profiles: %w", err)
	}
	out, err := h.ports.Scheduling.SchedulingStats(ctx, testIDs, w.From, w.To, time.Now().UTC())
	if err != nil {
		return out, fmt.Errorf("engagement scheduling: %w", err)
	}
	return out, nil
}
